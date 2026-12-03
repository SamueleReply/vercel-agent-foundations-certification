import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";
import { isAdminRequest } from "@/lib/admin-request";
import { toUIMessageStream } from "@/lib/ui-stream";

/** Reattach to an admin run's stream. Admin-only, and admin runs only. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await params;
  const startIndexParam = new URL(request.url).searchParams.get("startIndex");
  const parsed = startIndexParam ? Number.parseInt(startIndexParam, 10) : NaN;
  const startIndex = Number.isNaN(parsed) ? undefined : parsed;

  const run = getRun(id);
  if (!(await run.exists) || !(await run.workflowName).includes("adminChatWorkflow")) {
    return Response.json({ error: "Run not found." }, { status: 404 });
  }

  const readable = run.getReadable({ startIndex });
  const tailIndex = await readable.getTailIndex();

  return createUIMessageStreamResponse({
    stream: toUIMessageStream(readable),
    headers: { "x-workflow-stream-tail-index": String(tailIndex) },
  });
}
