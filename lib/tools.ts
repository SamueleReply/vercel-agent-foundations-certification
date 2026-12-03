/**
 * Tools for the customer-facing shopping agent.
 *
 * Every tool body is a `"use step"` function, so the workflow runtime retries
 * transient failures. The tool `execute` wrappers run at workflow level and
 * turn a final failure into a typed `ToolFailure` instead of crashing the
 * conversation or inventing a success.
 */
import { tool, type InferUITools } from "ai";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { z } from "zod";
import {
  getCategories,
  getOrder,
  getProductById,
  getProducts,
  getProductStock,
} from "@/lib/api";
import {
  failure,
  guard,
  rethrowForRetry,
  type ToolResult,
} from "@/lib/tool-result";
import type { Category, Product, StockInfo } from "@/lib/types";
import { returnWorkflow } from "@/lib/workflows/return-flow";

/** What the model and the chat UI get to see about a product. */
export type ProductSummary = {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Integer cents. Format with `formatPrice`. */
  price: number;
  currency: string;
  category: string;
  image: string | null;
  tags: string[];
};

export type ProductDetails = ProductSummary & {
  images: string[];
  stock: { inStock: boolean; lowStock: boolean; quantity: number } | null;
};

function summarize(p: Product): ProductSummary {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    price: p.price,
    currency: p.currency,
    category: p.category,
    image: p.images[0] ?? null,
    tags: p.tags,
  };
}

// --- getAllCategories -------------------------------------------------------

async function getAllCategoriesStep(): Promise<
  ToolResult<{ categories: Category[] }>
> {
  "use step";
  try {
    return { ok: true, categories: await getCategories() };
  } catch (err) {
    rethrowForRetry(err);
  }
}
getAllCategoriesStep.maxRetries = 3;

// --- searchProducts ---------------------------------------------------------

type SearchInput = { query?: string; category?: string; limit: number };

async function searchProductsStep(
  input: SearchInput,
): Promise<
  ToolResult<{
    products: ProductSummary[];
    query: string | null;
    category: string | null;
  }>
> {
  "use step";
  try {
    const query = input.query?.trim() || undefined;
    let category = input.category?.trim().toLowerCase() || undefined;

    if (category) {
      // Valid filters come from the store, not from a hardcoded list.
      const categories = await getCategories();
      const known = categories.find(
        (c) => c.slug.toLowerCase() === category || c.name.toLowerCase() === category,
      );
      if (!known) {
        return failure(
          "invalid",
          `Unknown category "${input.category}". Valid categories: ${categories
            .map((c) => c.slug)
            .join(", ")}.`,
        );
      }
      category = known.slug;
    }

    const products = await getProducts({
      search: query,
      category,
      limit: input.limit,
    });
    return {
      ok: true,
      products: products.map(summarize),
      query: query ?? null,
      category: category ?? null,
    };
  } catch (err) {
    rethrowForRetry(err);
  }
}
searchProductsStep.maxRetries = 3;

// --- getProductDetails ------------------------------------------------------

async function getProductDetailsStep(
  idOrSlug: string,
): Promise<ToolResult<{ product: ProductDetails }>> {
  "use step";
  try {
    const product = await getProductById(idOrSlug);
    let stock: StockInfo | null = null;
    try {
      stock = await getProductStock(product.id);
    } catch {
      // Stock is a nice-to-have: still show the product, say stock is unknown.
    }
    return {
      ok: true,
      product: {
        ...summarize(product),
        images: product.images,
        stock: stock
          ? {
              inStock: stock.inStock,
              lowStock: stock.lowStock,
              quantity: stock.stock,
            }
          : null,
      },
    };
  } catch (err) {
    rethrowForRetry(err);
  }
}
getProductDetailsStep.maxRetries = 3;

// --- returnOrder ------------------------------------------------------------

type ReturnAccepted = {
  orderId: string;
  runId: string | null;
  /** `already_filing` when a return for this order was started earlier. */
  state: "started" | "already_filing";
  itemCount: number;
  orderTotal: number;
  currency: string;
};

async function startReturnStep(input: {
  orderId: string;
  reason: string;
}): Promise<ToolResult<ReturnAccepted>> {
  "use step";
  try {
    const order = await getOrder(input.orderId);
    if (order.status === "cancelled") {
      return failure(
        "invalid",
        `Order ${order.id} was cancelled, so there is nothing to return.`,
      );
    }
    if (order.items.length === 0) {
      return failure("invalid", `Order ${order.id} has no items to return.`);
    }

    const base = {
      orderId: order.id,
      itemCount: order.items.reduce((n, i) => n + i.quantity, 0),
      orderTotal: order.total,
      currency: order.currency,
    };

    try {
      // One return per order at a time: the hook token makes a duplicate
      // request resolve to the run that already owns it.
      const run = await start(
        returnWorkflow,
        [
          {
            orderId: order.id,
            reason: input.reason,
            items: order.items.map((i) => ({
              productId: i.productId,
              quantity: i.quantity,
            })),
          },
        ],
        { experimental_hook: { token: `return:${order.id}` } },
      );
      return { ok: true, ...base, runId: run.runId, state: "started" };
    } catch (err) {
      if (HookConflictError.is(err)) {
        return {
          ok: true,
          ...base,
          runId: err.conflictingRunId ?? null,
          state: "already_filing",
        };
      }
      throw err;
    }
  } catch (err) {
    rethrowForRetry(err);
  }
}
startReturnStep.maxRetries = 3;

// --- Tool definitions -------------------------------------------------------

export const shoppingTools = {
  getAllCategories: tool({
    description:
      "List the store's current product categories. Call this before filtering by category so you only use valid category slugs.",
    inputSchema: z.object({}),
    execute: async () =>
      guard(() => getAllCategoriesStep(), "listing categories"),
  }),

  searchProducts: tool({
    description:
      "Search the product catalog by free text and/or category. Call with no arguments to browse the whole catalog. Returns matching products with price, image and slug.",
    inputSchema: z.object({
      query: z
        .string()
        .max(100)
        .optional()
        .describe("Free-text search, e.g. 'bottle' or 'black hoodie'."),
      category: z
        .string()
        .max(50)
        .optional()
        .describe("A category slug from getAllCategories."),
      limit: z
        .number()
        .int()
        .min(1)
        .max(24)
        .default(8)
        .describe("Maximum number of products to return."),
    }),
    execute: async (input) =>
      guard(() => searchProductsStep(input), "searching products"),
  }),

  getProductDetails: tool({
    description:
      "Get the full details for one product: description, price, images and stock. Accepts a product id or slug.",
    inputSchema: z.object({
      idOrSlug: z
        .string()
        .min(1)
        .max(100)
        .describe("Product id or slug, e.g. 'bottle_001'."),
    }),
    execute: async ({ idOrSlug }) =>
      guard(() => getProductDetailsStep(idOrSlug), "loading the product"),
  }),

  returnOrder: tool({
    description:
      "File a return for an order. Needs the order id and the customer's reason. Notifies the customer, pre-authorizes the refund and files the return in the background; this tool answers as soon as the return has been started. Only call it after the customer gave an order id and a reason.",
    inputSchema: z.object({
      orderId: z.string().trim().min(1).max(100).describe("The order id."),
      reason: z
        .string()
        .trim()
        .min(3)
        .max(500)
        .describe("Why the customer is returning the order."),
    }),
    execute: async (input) =>
      guard(() => startReturnStep(input), "filing the return"),
  }),
};

export type ShoppingTools = typeof shoppingTools;
export type ShoppingUITools = InferUITools<ShoppingTools>;
