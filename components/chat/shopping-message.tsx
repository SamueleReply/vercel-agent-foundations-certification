"use client";

import type { UIMessage } from "ai";
import { MessageResponse } from "@/components/ai-elements/message";
import { CategoriesList } from "@/components/chat/categories-list";
import { ProductDetail } from "@/components/chat/product-detail";
import { ProductResults } from "@/components/chat/product-results";
import { ReturnStatus } from "@/components/chat/return-status";
import {
  ToolErrorNotice,
  ToolFailureNotice,
  ToolRunning,
} from "@/components/chat/tool-feedback";
import type { ShoppingUITools } from "@/lib/tools";

export type ShoppingMessage = UIMessage<unknown, never, ShoppingUITools>;
type Part = ShoppingMessage["parts"][number];

/** Renders one part of an assistant message: text or a generative-UI tool result. */
export function ShoppingPart({ part }: { part: Part }) {
  switch (part.type) {
    case "text":
      return part.text ? <MessageResponse>{part.text}</MessageResponse> : null;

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

    case "tool-getProductDetails":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Looking up the product…" />;
      }
      return part.output.ok ? (
        <ProductDetail product={part.output.product} />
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

    case "tool-returnOrder":
      if (part.state === "output-error") {
        return <ToolErrorNotice message={part.errorText} />;
      }
      if (part.state !== "output-available") {
        return <ToolRunning label="Filing your return…" />;
      }
      return part.output.ok ? (
        <ReturnStatus
          orderId={part.output.orderId}
          state={part.output.state}
          itemCount={part.output.itemCount}
          orderTotal={part.output.orderTotal}
          currency={part.output.currency}
        />
      ) : (
        <ToolFailureNotice failure={part.output} />
      );

    default:
      return null;
  }
}
