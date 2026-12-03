import { FatalError, RetryableError } from "workflow";
import { ApiRequestError } from "@/lib/api";

/**
 * Every tool returns a discriminated union so the model (and the chat UI)
 * can tell a real result from an empty one or a failure, and never has to
 * guess whether something succeeded.
 */
export type ToolFailure = {
  ok: false;
  /** `not_found` and `invalid` are the caller's problem; `unavailable` is ours. */
  kind: "not_found" | "invalid" | "unavailable";
  message: string;
};

export type ToolSuccess<T> = { ok: true } & T;
export type ToolResult<T> = ToolSuccess<T> | ToolFailure;

/** Last line of defence: never let a configured secret reach a tool result. */
function redact(text: string): string {
  let out = text;
  for (const secret of [process.env.BYPASS_SECRET, process.env.ADMIN_PASSWORD]) {
    if (secret) out = out.split(secret).join("[redacted]");
  }
  return out;
}

export function failure(
  kind: ToolFailure["kind"],
  message: string,
): ToolFailure {
  return { ok: false, kind, message: redact(message) };
}

/**
 * Call from inside a `"use step"` function. Client errors become a
 * `FatalError` (retrying cannot help); network and 5xx errors become a
 * `RetryableError` so the workflow runtime retries the step.
 */
export function rethrowForRetry(err: unknown): never {
  if (err instanceof ApiRequestError) {
    if (err.status === 404) throw new FatalError(`not_found:${err.message}`);
    if (err.status >= 400 && err.status < 500 && err.status !== 429) {
      throw new FatalError(`invalid:${err.message}`);
    }
    throw new RetryableError(err.message, { retryAfter: "2s" });
  }
  throw err instanceof Error ? err : new Error(String(err));
}

/**
 * Runs a step from workflow-level code and converts whatever it finally
 * throws (after the runtime exhausted its retries) into a `ToolFailure`.
 */
export async function guard<T>(
  run: () => Promise<ToolResult<T>>,
  what: string,
): Promise<ToolResult<T>> {
  try {
    return await run();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.startsWith("not_found:")) {
      return failure("not_found", message.slice("not_found:".length));
    }
    if (message.startsWith("invalid:")) {
      return failure("invalid", message.slice("invalid:".length));
    }
    return failure(
      "unavailable",
      `The store service could not complete "${what}" right now. Nothing was changed.`,
    );
  }
}
