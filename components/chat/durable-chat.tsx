"use client";

/**
 * Shared chat shell for both agents.
 *
 * Built on the AI SDK (`useChat`) with the starter's chat primitives
 * (`components/ai-elements`, shadcn/ui based). Messages stream from a durable
 * workflow; if the connection drops or the page is refreshed,
 * `WorkflowChatTransport` reattaches to the run that is already working
 * instead of starting it again. Each agent passes its own endpoint, storage
 * keys and part renderer, so the two conversations never share state.
 */
import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { RotateCcw } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type DurableChatConfig<M extends UIMessage> = {
  /** POST endpoint that starts a run; `${api}/{runId}/stream` reattaches. */
  api: string;
  /** Prefix for the sessionStorage keys, unique per agent. */
  storageKey: string;
  renderPart: (part: M["parts"][number], role: M["role"]) => ReactNode;
  suggestions: string[];
  emptyTitle: string;
  emptyDescription: string;
  placeholder: string;
  inputLabel: string;
  errorText: string;
};

function readStored<M extends UIMessage>(keys: {
  messages: string;
  run: string;
}): { messages: M[]; runId: string | null } {
  try {
    const raw = sessionStorage.getItem(keys.messages);
    const messages = raw ? (JSON.parse(raw) as M[]) : [];
    return {
      messages: Array.isArray(messages) ? messages : [],
      runId: sessionStorage.getItem(keys.run),
    };
  } catch {
    return { messages: [], runId: null };
  }
}

export function DurableChat<M extends UIMessage>(config: DurableChatConfig<M>) {
  const keys = {
    messages: `${config.storageKey}:messages`,
    run: `${config.storageKey}:run-id`,
  };
  // Session storage is only readable in the browser, so restore after mount
  // and only then mount the chat (avoids a hydration mismatch).
  const [restored, setRestored] =
    useState<ReturnType<typeof readStored<M>> | null>(null);
  const [session, setSession] = useState(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setRestored(readStored<M>(keys)), []);

  const startOver = useCallback(() => {
    sessionStorage.removeItem(keys.messages);
    sessionStorage.removeItem(keys.run);
    setRestored({ messages: [], runId: null });
    setSession((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!restored) return null;

  return (
    <ChatSession<M>
      key={session}
      config={config}
      keys={keys}
      initialMessages={restored.messages}
      activeRunId={restored.runId}
      onStartOver={startOver}
    />
  );
}

function ChatSession<M extends UIMessage>({
  config,
  keys,
  initialMessages,
  activeRunId,
  onStartOver,
}: {
  config: DurableChatConfig<M>;
  keys: { messages: string; run: string };
  initialMessages: M[];
  activeRunId: string | null;
  onStartOver: () => void;
}) {
  const [input, setInput] = useState("");

  const transport = useMemo(
    () =>
      new WorkflowChatTransport<M>({
        api: config.api,
        onChatSendMessage: (response) => {
          const runId = response.headers.get("x-workflow-run-id");
          if (runId) sessionStorage.setItem(keys.run, runId);
        },
        onChatEnd: () => sessionStorage.removeItem(keys.run),
        prepareReconnectToStreamRequest: ({ api, ...rest }) => {
          const runId = sessionStorage.getItem(keys.run);
          if (!runId) throw new Error("No active run to reconnect to.");
          return {
            ...rest,
            api: `${config.api}/${encodeURIComponent(runId)}/stream`,
          };
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const { messages, sendMessage, status, error, regenerate, clearError } =
    useChat<M>({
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
      sessionStorage.setItem(keys.messages, json);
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
              title={config.emptyTitle}
              description={config.emptyDescription}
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
                      <div key={i}>{config.renderPart(part, m.role)}</div>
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
                <span>{config.errorText}</span>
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
            {config.suggestions.map((s) => (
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
              placeholder={config.placeholder}
              aria-label={config.inputLabel}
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
