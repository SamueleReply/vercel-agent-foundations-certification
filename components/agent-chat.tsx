"use client";

/** Storefront chat: the customer-facing shopping agent. */
import { DurableChat } from "@/components/chat/durable-chat";
import {
  ShoppingPart,
  type ShoppingMessage,
} from "@/components/chat/shopping-message";

export function AgentChat() {
  return (
    <DurableChat<ShoppingMessage>
      api="/api/chat"
      storageKey="ship-it-shop:shopping"
      renderPart={(part) => <ShoppingPart part={part} />}
      suggestions={[
        "What categories do you have?",
        "Show me something for my desk",
        "I'd like to return an order",
      ]}
      emptyTitle="How can I help?"
      emptyDescription="Ask about products, check an item, or return an order."
      placeholder="Ask about products or returns…"
      inputLabel="Message the shopping assistant"
      errorText="The assistant couldn't finish that reply. Nothing was changed."
    />
  );
}
