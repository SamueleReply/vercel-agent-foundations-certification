import { createUIMessageStreamResponse, type UIMessage } from "ai";
import { start } from "workflow/api";
import { isAdminRequest } from "@/lib/admin-request";
import { toUIMessageStream } from "@/lib/ui-stream";
import { adminChatWorkflow } from "@/lib/workflows/admin-chat-flow";

export const maxDuration = 300;

const MAX_MESSAGES = 60;

export async function POST(request: Request) {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  let messages: UIMessage[];
  try {
    const body = (await request.json()) as { messages?: unknown };
    if (
      !Array.isArray(body.messages) ||
      body.messages.length === 0 ||
      body.messages.length > MAX_MESSAGES
    ) {
      return Response.json({ error: "Invalid messages." }, { status: 400 });
    }
    messages = body.messages as UIMessage[];
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const run = await start(adminChatWorkflow, [messages]);

  return createUIMessageStreamResponse({
    stream: toUIMessageStream(run.readable),
    headers: { "x-workflow-run-id": run.runId },
  });
}
