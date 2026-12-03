import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, stepCountIs, type UIMessage } from "ai";
import { getWritable, RetryableError } from "workflow";
import { readMemory } from "@/lib/admin-sandbox";
import { buildAdminInstructions } from "@/lib/admin-agent";
import { createAdminTools } from "@/lib/admin-tools";
import { ADMIN_MODEL } from "@/lib/models";

/**
 * Application code reads the memory file from the admin sandbox at the start
 * of each conversation turn. A missing file is simply an empty memory.
 */
async function loadAdminContext(): Promise<{ memory: string; today: string }> {
  "use step";
  try {
    return {
      memory: await readMemory(),
      today: new Date().toISOString().slice(0, 10),
    };
  } catch (err) {
    throw new RetryableError(
      err instanceof Error ? err.message : "Could not read admin memory",
      { retryAfter: "2s" },
    );
  }
}
loadAdminContext.maxRetries = 3;

async function loadAdminContextSafely() {
  try {
    return await loadAdminContext();
  } catch {
    // The sandbox being unreachable must not take the whole chat down: carry
    // on with an empty memory (the agent is told nothing has been saved).
    return { memory: "", today: new Date().toISOString().slice(0, 10) };
  }
}

export async function adminChatWorkflow(messages: UIMessage[]) {
  "use workflow";

  const { memory, today } = await loadAdminContextSafely();

  const agent = new WorkflowAgent({
    model: ADMIN_MODEL,
    instructions: buildAdminInstructions({ today, memory }),
    tools: createAdminTools(today),
    stopWhen: stepCountIs(14),
  });

  await agent.stream({
    messages: await convertToModelMessages(messages),
    writable: getWritable<ModelCallStreamPart>(),
  });
}
