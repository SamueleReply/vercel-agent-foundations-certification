import { createUIMessageStreamResponse, type UIMessage } from "ai";
import { toUIMessageStream } from "@/lib/ui-stream";
import { start } from "workflow/api";
import { chatWorkflow } from "@/lib/workflows/chat-flow";

export const maxDuration = 300;

const MAX_MESSAGES = 60;

export async function POST(request: Request) {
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

  const run = await start(chatWorkflow, [messages]);

  return createUIMessageStreamResponse({
    stream: toUIMessageStream(run.readable),
    headers: { "x-workflow-run-id": run.runId },
  });
}
