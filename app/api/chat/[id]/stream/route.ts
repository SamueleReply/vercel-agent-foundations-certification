import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";
import { toUIMessageStream } from "@/lib/ui-stream";

/**
 * Reattach to the stream of an existing run (page refresh, dropped
 * connection). Never starts new work: it only reads what the run has
 * already produced, from `startIndex` onwards.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const startIndexParam = new URL(request.url).searchParams.get("startIndex");
  const parsed = startIndexParam ? Number.parseInt(startIndexParam, 10) : NaN;
  const startIndex = Number.isNaN(parsed) ? undefined : parsed;

  const run = getRun(id);
  if (!(await run.exists)) {
    return Response.json({ error: "Run not found." }, { status: 404 });
  }

  const readable = run.getReadable({ startIndex });
  const tailIndex = await readable.getTailIndex();

  return createUIMessageStreamResponse({
    stream: toUIMessageStream(readable),
    headers: { "x-workflow-stream-tail-index": String(tailIndex) },
  });
}
