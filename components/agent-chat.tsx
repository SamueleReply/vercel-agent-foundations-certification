"use client";

/**
 * Storefront chat for the shopping agent.
 *
 * Built on the AI SDK (`useChat`) with the starter's chat primitives
 * (`components/ai-elements`, shadcn/ui based) and shadcn/ui components for
 * tool results. Messages stream from a durable workflow; if the connection
 * drops or the page is refreshed, `WorkflowChatTransport` reattaches to the
 * run that is already working instead of starting it again.
 */
import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import {
  ShoppingPart,
  type ShoppingMessage,
} from "@/components/chat/shopping-message";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

const MESSAGES_KEY = "ship-it-shop:chat:messages";
const RUN_KEY = "ship-it-shop:chat:run-id";

const SUGGESTIONS = [
  "What categories do you have?",
  "Show me something for my desk",
  "I'd like to return an order",
];

function readStored(): { messages: ShoppingMessage[]; runId: string | null } {
  try {
    const raw = sessionStorage.getItem(MESSAGES_KEY);
    const messages = raw ? (JSON.parse(raw) as ShoppingMessage[]) : [];
    return {
      messages: Array.isArray(messages) ? messages : [],
      runId: sessionStorage.getItem(RUN_KEY),
    };
  } catch {
    return { messages: [], runId: null };
  }
}

export function AgentChat() {
  // Session storage is only readable in the browser, so restore after mount
  // and only then mount the chat (avoids a hydration mismatch).
  const [restored, setRestored] =
    useState<ReturnType<typeof readStored> | null>(null);
  const [session, setSession] = useState(0);

  useEffect(() => setRestored(readStored()), []);

  const startOver = useCallback(() => {
    sessionStorage.removeItem(MESSAGES_KEY);
    sessionStorage.removeItem(RUN_KEY);
    setRestored({ messages: [], runId: null });
    setSession((s) => s + 1);
  }, []);

  if (!restored) return null;

  return (
    <ChatSession
      key={session}
      initialMessages={restored.messages}
      activeRunId={restored.runId}
      onStartOver={startOver}
    />
  );
}

function ChatSession({
  initialMessages,
  activeRunId,
  onStartOver,
}: {
  initialMessages: ShoppingMessage[];
  activeRunId: string | null;
  onStartOver: () => void;
}) {
  const [input, setInput] = useState("");

  const transport = useMemo(
    () =>
      new WorkflowChatTransport<ShoppingMessage>({
        api: "/api/chat",
        onChatSendMessage: (response) => {
          const runId = response.headers.get("x-workflow-run-id");
          if (runId) sessionStorage.setItem(RUN_KEY, runId);
        },
        onChatEnd: () => sessionStorage.removeItem(RUN_KEY),
        prepareReconnectToStreamRequest: ({ api, ...rest }) => {
          const runId = sessionStorage.getItem(RUN_KEY);
          if (!runId) throw new Error("No active run to reconnect to.");
          return {
            ...rest,
            api: `/api/chat/${encodeURIComponent(runId)}/stream`,
          };
        },
      }),
    [],
  );

  const { messages, sendMessage, status, error, regenerate, clearError } =
    useChat<ShoppingMessage>({
      messages: initialMessages,
      resume: activeRunId !== null,
      transport,
    });

  // Persist the conversation, but not while an answer is mid-stream: after a
  // refresh the stream is replayed from its start, so storing the partial
  // assistant message would show it twice.
  const lastSaved = useRef<string>("");
  useEffect(() => {
    if (status === "streaming") return;
    const json = JSON.stringify(messages);
    if (json === lastSaved.current) return;
    lastSaved.current = json;
    try {
      sessionStorage.setItem(MESSAGES_KEY, json);
    } catch {
      // Storage full or unavailable: the chat still works, it just won't survive a refresh.
    }
  }, [messages, status]);

  const busy = status === "submitted" || status === "streaming";

  // A run can end without producing anything (e.g. the model provider is
  // unreachable). Surface that instead of leaving a silent, empty reply.
  const sentRef = useRef(false);
  const [emptyReply, setEmptyReply] = useState(false);
  useEffect(() => {
    if (status !== "ready" || !sentRef.current) return;
    sentRef.current = false;
    const lastMessage = messages[messages.length - 1];
    const hasReply =
      lastMessage?.role === "assistant" &&
      lastMessage.parts.some(
        (p) => (p.type === "text" && p.text.trim()) || p.type.startsWith("tool-"),
      );
    setEmptyReply(!hasReply);
  }, [status, messages]);

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busy) return;
      clearError();
      setEmptyReply(false);
      sentRef.current = true;
      void sendMessage({ text: trimmed });
    },
    [busy, clearError, sendMessage],
  );

  const handleSubmit = (message: PromptInputMessage) => {
    send(message.text ?? "");
    setInput("");
  };

  const last = messages[messages.length - 1];
  const waitingForFirstToken =
    busy && (!last || last.role === "user" || last.parts.length === 0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState
              title="How can I help?"
              description="Ask about products, check an item, or return an order."
            />
          ) : (
            messages.map((m) => (
              <Message key={m.id} from={m.role}>
                <MessageContent>
                  {m.parts.map((part, i) =>
                    m.role === "user" ? (
                      part.type === "text" ? (
                        <span key={i}>{part.text}</span>
                      ) : null
                    ) : (
                      <ShoppingPart key={i} part={part} />
                    ),
                  )}
                </MessageContent>
              </Message>
            ))
          )}
          {waitingForFirstToken && (
            <Message from="assistant">
              <MessageContent>
                <div
                  role="status"
                  className="flex items-center gap-2 text-sm text-muted-foreground"
                >
                  <Spinner className="size-4" aria-hidden="true" />
                  Thinking…
                </div>
              </MessageContent>
            </Message>
          )}
          {(error || emptyReply) && (
            <Alert variant="destructive">
              <AlertDescription className="flex items-center justify-between gap-3">
                <span>
                  The assistant couldn&apos;t finish that reply. Nothing was
                  changed.
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    clearError();
                    setEmptyReply(false);
                    sentRef.current = true;
                    void regenerate();
                  }}
                >
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="flex flex-col gap-2 border-t p-3">
        {messages.length === 0 ? (
          <Suggestions>
            {SUGGESTIONS.map((s) => (
              <Suggestion key={s} suggestion={s} onClick={send} />
            ))}
          </Suggestions>
        ) : (
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={onStartOver}
              disabled={busy}
              className="h-7 gap-1.5 text-xs text-muted-foreground"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              New conversation
            </Button>
          </div>
        )}
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
              placeholder="Ask about products or returns…"
              aria-label="Message the shopping assistant"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools />
            <PromptInputSubmit
              status={busy ? "streaming" : "ready"}
              disabled={busy || !input.trim()}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
