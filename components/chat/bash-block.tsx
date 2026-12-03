"use client";

import { AlertCircle, CheckCircle2, ChevronDown, TerminalSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Spinner } from "@/components/ui/spinner";
import type { ToolResult } from "@/lib/tool-result";
import type { BashResult } from "@/lib/admin-sandbox";

type Props =
  | { state: "running"; command: string; description?: string }
  | {
      state: "done";
      command: string;
      description?: string;
      result: ToolResult<BashResult>;
    }
  | { state: "error"; command: string; description?: string; message: string };

/** Command activity from the admin sandbox: running, output, or failure. */
export function BashBlock(props: Props) {
  const { command, description } = props;

  let status: "running" | "ok" | "failed" = "running";
  let output = "";
  let detail = "";
  if (props.state === "error") {
    status = "failed";
    output = props.message;
    detail = "Error";
  } else if (props.state === "done") {
    const r = props.result;
    if (!r.ok) {
      status = "failed";
      output = r.message;
      detail = "Sandbox unavailable";
    } else {
      status = r.exitCode === 0 ? "ok" : "failed";
      output = [r.stdout, r.stderr].filter(Boolean).join("\n").trimEnd();
      detail = r.timedOut
        ? "Timed out"
        : `exit ${r.exitCode} · ${(r.durationMs / 1000).toFixed(1)}s`;
    }
  }

  return (
    <Collapsible
      defaultOpen={status !== "ok"}
      className="rounded-lg border border-border bg-muted/30"
    >
      <CollapsibleTrigger className="group flex w-full items-center gap-2 px-3 py-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-ring">
        <TerminalSquare className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-medium">
          {description || "Running a calculation in the sandbox"}
        </span>
        {status === "running" ? (
          <Badge variant="secondary" className="gap-1">
            <Spinner className="size-3" aria-hidden="true" />
            Running
          </Badge>
        ) : status === "ok" ? (
          <Badge variant="secondary" className="gap-1">
            <CheckCircle2 className="size-3" aria-hidden="true" />
            {detail}
          </Badge>
        ) : (
          <Badge variant="destructive" className="gap-1">
            <AlertCircle className="size-3" aria-hidden="true" />
            {detail}
          </Badge>
        )}
        <ChevronDown
          className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-180"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="space-y-2 border-t border-border p-3 font-mono text-xs">
          <pre
            aria-label="Command"
            className="overflow-x-auto whitespace-pre-wrap break-words text-muted-foreground"
          >
            $ {command}
          </pre>
          {status === "running" ? (
            <p role="status" className="text-muted-foreground">
              Waiting for output…
            </p>
          ) : (
            <pre
              aria-label="Output"
              className={
                status === "failed"
                  ? "max-h-64 overflow-auto whitespace-pre-wrap break-words text-destructive"
                  : "max-h-64 overflow-auto whitespace-pre-wrap break-words"
              }
            >
              {output || "(no output)"}
            </pre>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
