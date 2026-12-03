"use client";

import type { UIMessage } from "ai";
import { BookmarkCheck } from "lucide-react";
import { MessageResponse } from "@/components/ai-elements/message";
import { BashBlock } from "@/components/chat/bash-block";
import { CategoriesList } from "@/components/chat/categories-list";
import { DataTable } from "@/components/chat/data-table";
import { ProductResults } from "@/components/chat/product-results";
import {
  ToolErrorNotice,
  ToolFailureNotice,
  ToolRunning,
} from "@/components/chat/tool-feedback";
import { Badge } from "@/components/ui/badge";
import { formatPrice } from "@/lib/format";
import type { AdminUITools } from "@/lib/admin-tools";

export type AdminMessage = UIMessage<unknown, never, AdminUITools>;
type Part = AdminMessage["parts"][number];

const day = (iso: string) => iso.slice(0, 10);

function Saved({ label }: { label: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      Full data saved in the sandbox ({label}) for calculations.
    </p>
  );
}

export function AdminPart({ part }: { part: Part }) {
  switch (part.type) {
    case "text":
      return part.text ? <MessageResponse>{part.text}</MessageResponse> : null;

    case "tool-bash": {
      const command = part.input?.command ?? "";
      const description = part.input?.description;
      if (part.state === "output-error") {
        return (
          <BashBlock
            state="error"
            command={command}
            description={description}
            message={part.errorText}
          />
        );
      }
      if (part.state !== "output-available") {
        return (
          <BashBlock state="running" command={command} description={description} />
        );
      }
      return (
        <BashBlock
          state="done"
          command={command}
          description={description}
          result={part.output}
        />
      );
    }

    case "tool-saveMemory":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Saving to memory…" />;
      }
      return part.output.ok ? (
        <Badge variant="secondary" className="gap-1.5">
          <BookmarkCheck className="size-3" aria-hidden="true" />
          {part.output.saved ? "Saved to memory" : "Already in memory"}
        </Badge>
      ) : (
        <ToolFailureNotice failure={part.output} />
      );

    case "tool-searchProducts":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Searching the catalog…" />;
      }
      return part.output.ok ? (
        <ProductResults
          products={part.output.products}
          query={part.output.query}
          category={part.output.category}
        />
      ) : (
        <ToolFailureNotice failure={part.output} />
      );

    case "tool-getAllCategories":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Checking the categories…" />;
      }
      return part.output.ok ? (
        <CategoriesList categories={part.output.categories} />
      ) : (
        <ToolFailureNotice failure={part.output} />
      );

    case "tool-getSupportTickets":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Loading support tickets…" />;
      }
      if (!part.output.ok) return <ToolFailureNotice failure={part.output} />;
      return (
        <div className="space-y-1.5">
          <DataTable
            caption="Support tickets"
            empty="No support tickets match those filters."
            rows={part.output.tickets}
            note={`Showing ${part.output.tickets.length} of ${part.output.total} tickets, ${day(part.output.range.from)} to ${day(part.output.range.to)}.`}
            columns={[
              { header: "Subject", cell: (t) => t.subject },
              { header: "Status", cell: (t) => t.status },
              { header: "Priority", cell: (t) => t.priority },
              { header: "Category", cell: (t) => t.category },
              { header: "Assignee", cell: (t) => t.assignee ?? "—" },
              { header: "Opened", cell: (t) => day(t.createdAt) },
            ]}
          />
          <Saved label={part.output.file} />
        </div>
      );

    case "tool-getReturnsHistory":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Loading returns…" />;
      }
      if (!part.output.ok) return <ToolFailureNotice failure={part.output} />;
      return (
        <div className="space-y-1.5">
          <DataTable
            caption="Returns"
            empty="No returns match those filters."
            rows={part.output.returns}
            note={`Showing ${part.output.returns.length} of ${part.output.total} returns, ${day(part.output.range.from)} to ${day(part.output.range.to)}.`}
            columns={[
              { header: "Return", cell: (r) => r.id },
              { header: "Order", cell: (r) => r.orderId },
              { header: "Status", cell: (r) => r.status },
              { header: "Decision", cell: (r) => r.decision ?? "—" },
              {
                header: "Refund",
                align: "right",
                cell: (r) =>
                  r.refundAmount === null ? "—" : formatPrice(r.refundAmount),
              },
            ]}
          />
          <Saved label={part.output.file} />
        </div>
      );

    case "tool-getInventoryStock":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Loading inventory…" />;
      }
      if (!part.output.ok) return <ToolFailureNotice failure={part.output} />;
      return (
        <div className="space-y-1.5">
          <DataTable
            caption="Inventory"
            empty="No inventory entries match those filters."
            rows={part.output.stock}
            note={[
              `Showing ${part.output.stock.length} of ${part.output.total} fetched entries.`,
              part.output.pagination?.hasNextPage
                ? `More pages exist (page ${part.output.pagination.page} of ${part.output.pagination.totalPages}).`
                : null,
              part.output.truncatedAtPageCap
                ? "Stopped at the page limit."
                : null,
            ]
              .filter(Boolean)
              .join(" ")}
            columns={[
              { header: "Product", cell: (s) => s.product.name },
              { header: "Category", cell: (s) => s.product.category },
              { header: "Stock", align: "right", cell: (s) => s.stock },
              {
                header: "Level",
                cell: (s) =>
                  !s.inStock ? "Out of stock" : s.lowStock ? "Low" : "OK",
              },
            ]}
          />
          <Saved label={part.output.file} />
        </div>
      );

    case "tool-getSalesAnalytics":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Loading sales…" />;
      }
      if (!part.output.ok) return <ToolFailureNotice failure={part.output} />;
      return (
        <div className="space-y-1.5">
          <DataTable
            caption="Sales by product"
            empty="No sales in that date range."
            rows={part.output.sales}
            note={`${day(part.output.summary.from)} to ${day(part.output.summary.to)} · ${part.output.summary.totals.unitsSold} units · ${formatPrice(part.output.summary.totals.revenue, part.output.summary.currency)} revenue · showing ${part.output.sales.length} of ${part.output.rows} products.`}
            columns={[
              { header: "Product", cell: (s) => s.product.name },
              { header: "Units", align: "right", cell: (s) => s.unitsSold },
              { header: "Orders", align: "right", cell: (s) => s.ordersCount },
              {
                header: "Revenue",
                align: "right",
                cell: (s) => formatPrice(s.revenue, s.currency),
              },
            ]}
          />
          <Saved label={part.output.file} />
        </div>
      );

    default:
      return null;
  }
}
