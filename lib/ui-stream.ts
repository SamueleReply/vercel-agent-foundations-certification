import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import type { UIMessageChunk } from "ai";

/**
 * Converts a run's durable model-call stream into AI SDK UI message chunks.
 * `@ai-sdk/workflow` and `ai` resolve to two patch versions of
 * `@ai-sdk/provider`, which makes the chunk types nominally different even
 * though they are structurally identical; the cast is confined to this helper.
 */
export function toUIMessageStream(
  readable: ReadableStream<any>,
): ReadableStream<UIMessageChunk> {
  return readable.pipeThrough(
    createModelCallToUIChunkTransform(),
  ) as unknown as ReadableStream<UIMessageChunk>;
}
