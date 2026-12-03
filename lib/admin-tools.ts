/**
 * Tools for the employee-facing store admin agent. Never imported by the
 * shopping agent.
 *
 * Data tools are read-only. Besides a preview for the model and the chat,
 * each one saves the FULL fetched data into the admin sandbox
 * (`/vercel/sandbox/data/*.json`) so aggregates and joins can be computed by
 * code with the `bash` tool instead of by the model.
 */
import { tool, type InferUITools } from "ai";
import { z } from "zod";
import {
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
} from "@/lib/api";
import {
  appendMemory,
  runBash,
  saveDataFile,
  type BashResult,
} from "@/lib/admin-sandbox";
import {
  guard,
  rethrowForRetry,
  type ToolResult,
} from "@/lib/tool-result";
import { shoppingTools } from "@/lib/tools";
import type {
  BackOfficeDateRangeMeta,
  BackOfficeSalesMeta,
  PaginationMeta,
  ProductSalesRow,
  Return,
  StockEntry,
  SupportTicket,
} from "@/lib/types";

/** How many rows the model/UI get inline; the sandbox file has all of them. */
const PREVIEW_ROWS = 15;
const MAX_PAGES = 20;

const dateInput = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Use YYYY-MM-DD or ISO 8601.")
  .describe("YYYY-MM-DD or ISO 8601.");

function shortId() {
  return Math.random().toString(36).slice(2, 6);
}

type Fetched<T, M> = {
  rows: T[];
  total: number;
  /** Path of the full data inside the sandbox. */
  file: string;
  meta: M;
};

async function save<T, M>(
  name: string,
  rows: T[],
  meta: M,
): Promise<Fetched<T, M>> {
  const file = await saveDataFile(`${name}-${shortId()}`, { meta, rows });
  return { rows, total: rows.length, file, meta };
}

// --- Support tickets ---------------------------------------------------------

const ticketsInput = z.object({
  from: dateInput.optional(),
  to: dateInput.optional(),
  status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  category: z
    .enum([
      "shipping",
      "returns",
      "product_quality",
      "sizing",
      "billing",
      "payment",
      "account",
      "other",
    ])
    .optional(),
  assignee: z.string().max(60).optional().describe("Staff username."),
  limit: z.number().int().min(1).max(500).default(100),
});

async function getSupportTicketsStep(
  input: z.infer<typeof ticketsInput>,
): Promise<
  ToolResult<{
    tickets: SupportTicket[];
    total: number;
    file: string;
    range: BackOfficeDateRangeMeta;
  }>
> {
  "use step";
  try {
    const { data, meta } = await getBackOfficeSupportTickets(input);
    const saved = await save("support-tickets", data, meta);
    return {
      ok: true,
      tickets: saved.rows.slice(0, PREVIEW_ROWS),
      total: saved.total,
      file: saved.file,
      range: meta,
    };
  } catch (err) {
    rethrowForRetry(err);
  }
}
getSupportTicketsStep.maxRetries = 3;

// --- Returns -----------------------------------------------------------------

const returnsInput = z.object({
  from: dateInput.optional(),
  to: dateInput.optional(),
  status: z.enum(["pending", "processing", "completed"]).optional(),
  decision: z.enum(["approved", "rejected", "needs_info"]).optional(),
  limit: z.number().int().min(1).max(500).default(100),
});

async function getReturnsHistoryStep(
  input: z.infer<typeof returnsInput>,
): Promise<
  ToolResult<{
    returns: Return[];
    total: number;
    file: string;
    range: BackOfficeDateRangeMeta;
  }>
> {
  "use step";
  try {
    const { data, meta } = await getBackOfficeReturns(input);
    const saved = await save("returns", data, meta);
    return {
      ok: true,
      returns: saved.rows.slice(0, PREVIEW_ROWS),
      total: saved.total,
      file: saved.file,
      range: meta,
    };
  } catch (err) {
    rethrowForRetry(err);
  }
}
getReturnsHistoryStep.maxRetries = 3;

// --- Inventory ---------------------------------------------------------------

const stockInput = z.object({
  productIds: z.array(z.string().max(100)).max(50).optional(),
  lowStock: z
    .boolean()
    .optional()
    .describe("true: only products with 1-5 units. false: exclude them."),
  inStock: z
    .boolean()
    .optional()
    .describe("true: only products with stock. false: only sold-out ones."),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(200).default(50),
  allPages: z
    .boolean()
    .default(false)
    .describe(
      "Fetch every page (up to a safety cap) so the sandbox file has the full inventory.",
    ),
});

async function getInventoryStockStep(
  input: z.infer<typeof stockInput>,
): Promise<
  ToolResult<{
    stock: StockEntry[];
    total: number;
    file: string;
    pagination: PaginationMeta | null;
    truncatedAtPageCap: boolean;
  }>
> {
  "use step";
  try {
    const { allPages, ...params } = input;
    const first = await getBackOfficeStock(params);
    let rows = first.data;
    let pagination = first.meta.pagination ?? null;
    let truncatedAtPageCap = false;

    if (allPages) {
      let fetched = 1;
      while (pagination?.hasNextPage) {
        if (fetched >= MAX_PAGES) {
          truncatedAtPageCap = true;
          break;
        }
        const next = await getBackOfficeStock({
          ...params,
          page: pagination.page + 1,
        });
        rows = rows.concat(next.data);
        pagination = next.meta.pagination ?? null;
        fetched += 1;
      }
    }

    const saved = await save("inventory", rows, { pagination });
    return {
      ok: true,
      stock: saved.rows.slice(0, PREVIEW_ROWS),
      total: saved.total,
      file: saved.file,
      pagination,
      truncatedAtPageCap,
    };
  } catch (err) {
    rethrowForRetry(err);
  }
}
getInventoryStockStep.maxRetries = 3;

// --- Sales -------------------------------------------------------------------

const salesInput = z.object({
  from: dateInput.optional(),
  to: dateInput.optional(),
  productId: z.string().max(100).optional(),
});

async function getSalesAnalyticsStep(
  input: z.infer<typeof salesInput>,
): Promise<
  ToolResult<{
    sales: ProductSalesRow[];
    rows: number;
    file: string;
    summary: BackOfficeSalesMeta;
  }>
> {
  "use step";
  try {
    const { data, meta } = await getBackOfficeSales(input);
    const saved = await save("sales", data, meta);
    return {
      ok: true,
      sales: saved.rows.slice(0, PREVIEW_ROWS),
      rows: saved.total,
      file: saved.file,
      summary: meta,
    };
  } catch (err) {
    rethrowForRetry(err);
  }
}
getSalesAnalyticsStep.maxRetries = 3;

// --- Sandbox: bash and memory -------------------------------------------------

async function bashStep(input: {
  command: string;
}): Promise<ToolResult<BashResult>> {
  "use step";
  try {
    const result = await runBash(input.command);
    return { ok: true, ...result };
  } catch (err) {
    rethrowForRetry(err);
  }
}
bashStep.maxRetries = 2;

const MEMORY_KINDS = ["preference", "correction", "context"] as const;

async function saveMemoryStep(input: {
  kind: (typeof MEMORY_KINDS)[number];
  note: string;
  today: string;
}): Promise<ToolResult<{ saved: boolean; line: string }>> {
  "use step";
  try {
    const note = input.note.replace(/\s+/g, " ").trim();
    const line = `- [${input.today}] (${input.kind}) ${note}`;
    const { saved } = await appendMemory(line);
    return { ok: true, saved, line };
  } catch (err) {
    rethrowForRetry(err);
  }
}
saveMemoryStep.maxRetries = 3;

// --- Tool definitions ---------------------------------------------------------

export function createAdminTools(today: string) {
  return {
    // Catalog context, shared read-only with the shopping agent's catalog tools.
    searchProducts: shoppingTools.searchProducts,
    getAllCategories: shoppingTools.getAllCategories,

    getSupportTickets: tool({
      description:
        "Support tickets, filterable by date range, status, priority, category, assignee and limit. Returns a preview plus the total; the full list is saved in the sandbox (see `file`) for bash analysis.",
      inputSchema: ticketsInput,
      execute: async (input) =>
        guard(() => getSupportTicketsStep(input), "loading support tickets"),
    }),

    getReturnsHistory: tool({
      description:
        "Historical returns with their order and refund info, filterable by date range, status, decision and limit. Returns a preview plus the total; the full list is saved in the sandbox (see `file`).",
      inputSchema: returnsInput,
      execute: async (input) =>
        guard(() => getReturnsHistoryStep(input), "loading returns"),
    }),

    getInventoryStock: tool({
      description:
        "Inventory levels, filterable by product ids, low stock and availability, with pagination. Set allPages to pull the whole inventory. Preview inline; full data saved in the sandbox (see `file`).",
      inputSchema: stockInput,
      execute: async (input) =>
        guard(() => getInventoryStockStep(input), "loading inventory"),
    }),

    getSalesAnalytics: tool({
      description:
        "Units sold, order counts and revenue (integer cents) per product for a date range, optionally for one product. Preview inline; full data saved in the sandbox (see `file`).",
      inputSchema: salesInput,
      execute: async (input) =>
        guard(() => getSalesAnalyticsStep(input), "loading sales"),
    }),

    bash: tool({
      description:
        "Run a bash command in the isolated admin sandbox (Node.js 24, python3, jq, standard Unix tools; no internet is needed). Use it for ALL arithmetic, aggregation and joins over the saved data files in /vercel/sandbox/data/*.json. Print only what you need. Commands time out after 60s.",
      inputSchema: z.object({
        command: z.string().min(1).max(6000).describe("The bash command."),
        description: z
          .string()
          .max(120)
          .optional()
          .describe("One short line saying what this command computes."),
      }),
      execute: async ({ command }) =>
        guard(() => bashStep({ command }), "running the command"),
    }),

    saveMemory: tool({
      description:
        "Save one short, durable fact for future conversations: an employee preference, a correction to something you got wrong, or business context. Never save secrets, passwords or personal data about customers.",
      inputSchema: z.object({
        kind: z.enum(MEMORY_KINDS),
        note: z
          .string()
          .trim()
          .min(3)
          .max(400)
          .describe("One self-contained sentence."),
      }),
      execute: async ({ kind, note }) =>
        guard(() => saveMemoryStep({ kind, note, today }), "saving memory"),
    }),
  };
}

export type AdminTools = ReturnType<typeof createAdminTools>;
export type AdminUITools = InferUITools<AdminTools>;
