import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, stepCountIs, type UIMessage } from "ai";
import { getWritable } from "workflow";
import { SHOPPING_INSTRUCTIONS } from "@/lib/agent";
import { SHOPPING_MODEL } from "@/lib/models";
import { shoppingTools } from "@/lib/tools";

/**
 * One workflow run per user turn. The client owns the conversation and sends
 * the full `UIMessage[]` with each request. Model calls and tool executions
 * run as durable steps (retried on transient failure); the output is written
 * to the run's persistent stream, which the client can reattach to.
 */
export async function chatWorkflow(messages: UIMessage[]) {
  "use workflow";

  const agent = new WorkflowAgent({
    model: SHOPPING_MODEL,
    instructions: SHOPPING_INSTRUCTIONS,
    tools: shoppingTools,
    stopWhen: stepCountIs(8),
  });

  await agent.stream({
    messages: await convertToModelMessages(messages),
    writable: getWritable<ModelCallStreamPart>(),
  });
}
