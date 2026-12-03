"use client";

/** Admin chat: the employee-facing store operations agent. */
import { AdminPart, type AdminMessage } from "@/components/chat/admin-message";
import { DurableChat } from "@/components/chat/durable-chat";

export function AdminAgentChat() {
  return (
    <DurableChat<AdminMessage>
      api="/api/admin/chat"
      storageKey="ship-it-shop:admin"
      renderPart={(part) => <AdminPart part={part} />}
      suggestions={[
        "Show me low-stock items",
        "What were yesterday's top sellers?",
        "Summarize this week's revenue",
        "Which products have the highest return rate?",
        "Which top sellers are low on stock?",
      ]}
      emptyTitle="Store operations"
      emptyDescription="Ask about support tickets, returns, inventory or sales. I can calculate in a sandbox and remember your preferences."
      placeholder="Ask the admin agent…"
      inputLabel="Message the admin agent"
      errorText="The admin agent couldn't finish that reply. No store data was changed."
    />
  );
}
