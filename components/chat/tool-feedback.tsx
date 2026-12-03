"use client";

import { AlertCircle, SearchX } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import type { ToolFailure } from "@/lib/tool-result";

/** Shown while a tool call is being prepared or is running. */
export function ToolRunning({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
    >
      <Spinner className="size-3.5" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

const TITLES: Record<ToolFailure["kind"], string> = {
  not_found: "Not found",
  invalid: "That didn't work",
  unavailable: "The store is not responding",
};

/** Explains a failed or empty tool result instead of hiding it. */
export function ToolFailureNotice({ failure }: { failure: ToolFailure }) {
  const Icon = failure.kind === "not_found" ? SearchX : AlertCircle;
  return (
    <Alert variant={failure.kind === "unavailable" ? "destructive" : "default"}>
      <Icon aria-hidden="true" />
      <AlertTitle>{TITLES[failure.kind]}</AlertTitle>
      <AlertDescription>{failure.message}</AlertDescription>
    </Alert>
  );
}

export function ToolErrorNotice({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertCircle aria-hidden="true" />
      <AlertTitle>Something went wrong</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
