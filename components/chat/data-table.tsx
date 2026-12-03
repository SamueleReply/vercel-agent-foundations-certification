"use client";

import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type Column<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  align?: "right";
};

/** Compact preview table for back-office rows shown inside the chat. */
export function DataTable<T>({
  caption,
  columns,
  rows,
  note,
  empty,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  note?: string;
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <p
        role="status"
        className="rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
      >
        {empty}
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      <div className="overflow-hidden rounded-lg border border-border">
        <Table className="text-xs">
          <caption className="sr-only">{caption}</caption>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead
                  key={c.header}
                  scope="col"
                  className={cn("h-8 px-2", c.align === "right" && "text-right")}
                >
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, i) => (
              <TableRow key={i}>
                {columns.map((c) => (
                  <TableCell
                    key={c.header}
                    className={cn("px-2 py-1.5", c.align === "right" && "text-right tabular-nums")}
                  >
                    {c.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
