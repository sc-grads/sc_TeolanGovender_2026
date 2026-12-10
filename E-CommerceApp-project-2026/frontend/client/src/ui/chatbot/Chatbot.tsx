import { useState, useEffect, useRef, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  FiMessageCircle,
  FiMaximize2,
  FiMinimize2,
  FiArrowDown,
} from "react-icons/fi";

import { IoClose, IoSend } from "react-icons/io5";

import { config } from "../../../config";
import { type ProductProps } from "../../../type";
import AIProductCard from "./AIProductCard";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  products?: ProductProps[];
}

interface HistoryMessageItem {
  role?: unknown;
  content?: unknown;
  products?: unknown;
}

interface SseEvent {
  event: string;
  data: string;
}

const WELCOME_MESSAGE: Message = {
  id: "welcome-message",
  role: "assistant",
  content:
    "Hi there! 👋 Welcome to TechTraders. I'm your AI shopping assistant. How can I help you today?",
};

let messageIdCounter = 0;
const createMessageId = (prefix: string): string => {
  messageIdCounter += 1;
  return `${prefix}-${Date.now()}-${messageIdCounter}`;
};

const isValidProduct = (item: unknown): item is ProductProps => {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Record<string, unknown>;
  const hasValidId =
    (typeof candidate.product_id === "number" && Number.isFinite(candidate.product_id)) ||
    (typeof candidate.product_id === "string" && candidate.product_id.trim().length > 0);
  const hasValidName =
    typeof candidate.name === "string" && candidate.name.trim().length > 0;
  return hasValidId && hasValidName;
};

const sanitizeProducts = (rawProducts: unknown): ProductProps[] => {
  if (!Array.isArray(rawProducts)) return [];
  return rawProducts.filter(isValidProduct);
};

const parseSseBlock = (block: string): SseEvent | null => {
  let eventName = "message";
  const dataLines: string[] = [];
  let hasDataField = false;

  const lines = block.split(/\r?\n/);
  for (const line of lines) {
    if (!line || line.startsWith(":")) {
      // Ignore empty lines and SSE comment lines.
      continue;
    }

    const colonIndex = line.indexOf(":");
    if (colonIndex === -1) {
      continue;
    }

    const field = line.slice(0, colonIndex);
    let value = line.slice(colonIndex + 1);
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }

    if (field === "event") {
      eventName = value.trim() || "message";
    } else if (field === "data") {
      hasDataField = true;
      dataLines.push(value);
    }
  }

  if (!hasDataField) {
    return null;
  }

  return {
    event: eventName,
    data: dataLines.join("\n"),
  };
};

const Chatbot = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);

  const [messages, setMessages] = useState<Message[]>([
    WELCOME_MESSAGE,
  ]);

  const activeSendRequestRef = useRef<number>(0);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const handleMessagesScroll = () => {
    const container = messagesContainerRef.current;

    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight;

    setShowScrollButton(distanceFromBottom > 100);
  };

  const scrollToBottom = () => {
    const container = messagesContainerRef.current;

    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  };

  // Get the correct conversation storage information.
  const getConversationDetails = () => {
    const accessToken = localStorage.getItem("access_token");

    let userId = "unknown";

    if (accessToken) {
      const storedUser = localStorage.getItem("user");

      if (storedUser) {
        try {
          userId =
            JSON.parse(storedUser).user_id?.toString() || "unknown";
        } catch {
          console.error("Could not read stored user information.");
        }
      }
    }

    const conversationKey = accessToken
      ? `chatbot_conversation_user_${userId}`
      : "chatbot_guest_conversation_id";

    return {
      accessToken,
      conversationKey,
      conversationId: localStorage.getItem(conversationKey),
      guestToken: accessToken
        ? null
        : localStorage.getItem("chatbot_guest_token"),
    };
  };

  // Restore conversation history when the chatbot opens.
  useEffect(() => {
    if (!isOpen) return;

    const abortController = new AbortController();
    let cancelled = false;

    const loadConversation = async () => {
      const {
        accessToken,
        conversationId,
        guestToken,
      } = getConversationDetails();

      if (!conversationId) {
        if (!cancelled) {
          setMessages([WELCOME_MESSAGE]);
          setIsHistoryLoading(false);
        }
        return;
      }

      setIsHistoryLoading(true);

      try {
        const headers: HeadersInit = {};

        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        } else if (guestToken) {
          headers["X-Guest-Token"] = guestToken;
        }

        const response = await fetch(
          `${config.baseUrl}/chat/history?conversation_id=${encodeURIComponent(conversationId)}`,
          {
            method: "GET",
            headers,
            signal: abortController.signal,
          }
        );

        let data: unknown = null;
        try {
          data = await response.json();
        } catch {
          throw new Error("Received an invalid history response from the server.");
        }

        const parsedPayload =
          data && typeof data === "object"
            ? (data as { message?: unknown; messages?: unknown })
            : null;

        if (!response.ok) {
          const serverMessage =
            typeof parsedPayload?.message === "string" && parsedPayload.message.trim()
              ? parsedPayload.message
              : "Unable to restore conversation history.";
          throw new Error(serverMessage);
        }

        if (cancelled) return;

        const rawMessages = Array.isArray(parsedPayload?.messages)
          ? (parsedPayload.messages as HistoryMessageItem[])
          : [];

        const restoredMessages: Message[] = [];
        for (let index = 0; index < rawMessages.length; index += 1) {
          const item = rawMessages[index];
          if (!item || typeof item !== "object") continue;

          if (item.role !== "user" && item.role !== "assistant") continue;
          if (typeof item.content !== "string") continue;

          if (
            index === 0 &&
            item.role === "assistant" &&
            item.content.trim() === WELCOME_MESSAGE.content.trim()
          ) {
            continue;
          }

          restoredMessages.push({
            id: `history-${conversationId}-${index}`,
            role: item.role,
            content: item.content,
            products:
              item.role === "assistant"
                ? sanitizeProducts(item.products)
                : undefined,
          });
        }

        setMessages(
          restoredMessages.length > 0
            ? restoredMessages
            : [WELCOME_MESSAGE]
        );
      } catch (error) {
        if (abortController.signal.aborted || cancelled) return;

        console.error("Conversation history error:", error);

        setMessages([
          WELCOME_MESSAGE,
          {
            id: createMessageId("history-error"),
            role: "assistant",
            content:
              error instanceof Error
                ? `I couldn't restore your previous conversation: ${error.message}`
                : "I couldn't restore your previous conversation.",
            products: [],
          },
        ]);
      } finally {
        if (!cancelled) {
          setIsHistoryLoading(false);
        }
      }
    };

    loadConversation();

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [isOpen]);

  // Send a message to the backend.
  const handleSend = async (e: FormEvent) => {
    e.preventDefault();

    const userMessage = message.trim();

    if (!userMessage || isLoading || isHistoryLoading) return;

    const requestId = activeSendRequestRef.current + 1;
    activeSendRequestRef.current = requestId;

    setMessage("");
    setIsLoading(true);

    const userMsgId = createMessageId("user");
    const assistantMsgId = createMessageId("assistant");

    // Display the user's message and an empty assistant slot immediately.
    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: "user",
        content: userMessage,
      },
      {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        products: [],
      },
    ]);

    const isCurrentRequest = () => activeSendRequestRef.current === requestId;

    try {
      const details = getConversationDetails();

      const body: {
        message: string;
        conversation_id?: number;
        guest_token?: string;
      } = {
        message: userMessage,
      };

      if (details.conversationId) {
        const parsedConvId = Number(details.conversationId);
        if (Number.isFinite(parsedConvId) && parsedConvId > 0) {
          body.conversation_id = parsedConvId;
        }
      }

      if (details.guestToken) {
        body.guest_token = details.guestToken;
      }

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };

      if (details.accessToken) {
        headers["Authorization"] = `Bearer ${details.accessToken}`;
      }

      const response = await fetch(`${config.baseUrl}/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        const errorMessage =
          errorData &&
          typeof errorData === "object" &&
          typeof (errorData as { message?: unknown }).message === "string"
            ? (errorData as { message: string }).message
            : "Failed to communicate with the chatbot.";

        throw new Error(errorMessage);
      }

      if (!response.body) {
        throw new Error("Streaming is not supported by this response.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let streamFinished = false;
      let streamErrorMessage: string | null = null;

      // Update the existing assistant message as tokens or product metadata arrive.
      const updateAssistant = (
        contentAppend?: string,
        products?: ProductProps[]
      ) => {
        if (!isCurrentRequest()) return;

        setMessages((prev) =>
          prev.map((item) =>
            item.id === assistantMsgId
              ? {
                  ...item,
                  content:
                    contentAppend !== undefined
                      ? item.content + contentAppend
                      : item.content,
                  products: products !== undefined ? products : item.products,
                }
              : item
          )
        );
      };

      const processEvent = (block: string) => {
        if (streamFinished || streamErrorMessage || !isCurrentRequest()) return;

        const parsedEvent = parseSseBlock(block);
        if (!parsedEvent) return;

        const hasData = parsedEvent.data.trim().length > 0;
        let record: Record<string, unknown> | null = null;

        if (hasData) {
          try {
            const parsedJson: unknown = JSON.parse(parsedEvent.data);
            if (parsedJson && typeof parsedJson === "object") {
              record = parsedJson as Record<string, unknown>;
            }
          } catch (parseErr) {
            console.warn("Malformed SSE JSON payload ignored:", parseErr);
            return;
          }
        }

        switch (parsedEvent.event) {
          case "metadata": {
            if (!record) return;

            if (record.conversation_id !== undefined && record.conversation_id !== null) {
              localStorage.setItem(
                details.conversationKey,
                String(record.conversation_id)
              );
            }

            if (typeof record.guest_token === "string" && record.guest_token.length > 0) {
              localStorage.setItem(
                "chatbot_guest_token",
                record.guest_token
              );
            }

            updateAssistant(undefined, sanitizeProducts(record.products));
            break;
          }

          case "token": {
            if (!record) return;

            if (typeof record.content === "string" && record.content.length > 0) {
              updateAssistant(record.content);
            }
            break;
          }

          case "done": {
            streamFinished = true;
            break;
          }

          case "error": {
            streamErrorMessage =
              record && typeof record.message === "string" && record.message.trim()
                ? record.message
                : "An error occurred while generating the response.";
            break;
          }

          default:
            break;
        }
      };

      while (!streamFinished && !streamErrorMessage) {
        const { value, done } = await reader.read();

        if (!isCurrentRequest()) {
          await reader.cancel().catch(() => undefined);
          return;
        }

        if (done) {
          buffer += decoder.decode();
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";

        for (const eventBlock of events) {
          processEvent(eventBlock);
          if (streamFinished || streamErrorMessage) break;
        }
      }

      // Flush any trailing event block if the stream ended without a trailing blank line.
      if (!streamFinished && !streamErrorMessage && buffer.trim() && isCurrentRequest()) {
        processEvent(buffer);
      }

      if (streamErrorMessage) {
        throw new Error(streamErrorMessage);
      }

      if (!streamFinished) {
        throw new Error("The response stream ended unexpectedly.");
      }
    } catch (error) {
      if (!isCurrentRequest()) return;

      console.error("Chatbot error:", error);

      const fallbackMessage =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Something went wrong. Please try again.";

      setMessages((prev) =>
        prev.map((item) =>
          item.id === assistantMsgId
            ? {
                ...item,
                content: fallbackMessage,
                products: [],
              }
            : item
        )
      );
    } finally {
      if (isCurrentRequest()) {
        setIsLoading(false);
      }
    }
  };

  return (
    <>
      {/* Floating chatbot button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Open AI shopping assistant"
          className="fixed bottom-6 right-6 z-[100] flex h-16 w-16 items-center justify-center rounded-full bg-darkText text-white shadow-xl transition-all duration-300 hover:scale-110 hover:bg-skyText"
        >
          <FiMessageCircle className="text-3xl" />
        </button>
      )}

      {/* Chat window */}
      {isOpen && (
        <div
          className={`fixed z-[100] flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl transition-all duration-300
            ${
              isExpanded
                ? "inset-4 md:inset-10"
                : "bottom-6 right-4 left-4 h-[550px] sm:left-auto sm:h-[550px] sm:w-[380px]"
            }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-darkText px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15">
                <FiMessageCircle className="text-xl" />
              </div>

              <div>
                <h3 className="font-semibold">TechTraders AI</h3>
                <p className="text-xs text-white/70">
                  Your personal shopping assistant
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                aria-label={isExpanded ? "Minimise chat" : "Expand chat"}
                className="text-xl text-white/80 hover:text-white"
              >
                {isExpanded ? <FiMinimize2 /> : <FiMaximize2 />}
              </button>

              <button
                onClick={() => setIsOpen(false)}
                aria-label="Close chat"
                className="text-2xl text-white/80 hover:text-white"
              >
                <IoClose />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="relative min-h-0 flex-1">
            <div
              ref={messagesContainerRef}
              onScroll={handleMessagesScroll}
              className="h-full space-y-4 overflow-y-auto bg-gray-50 p-4"
            >
              {messages.map((item) => {
                const validProducts =
                  item.role === "assistant" ? sanitizeProducts(item.products) : [];

                return (
                  <div
                    key={item.id}
                    className={`flex ${
                      item.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div className="max-w-[95%] min-w-0">
                      {/* AI or user explanation/message bubble */}
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          item.role === "user"
                            ? "ml-auto max-w-full rounded-br-sm whitespace-pre-wrap bg-darkText text-white"
                            : "max-w-full rounded-bl-sm border border-gray-200 bg-white text-gray-800 shadow-sm"
                        }`}
                      >
                        {item.role === "assistant" ? (
                          <div
                            className="
                              break-words
                              [&_p]:mb-3
                              [&_p:last-child]:mb-0
                              [&_strong]:font-semibold
                              [&_h1]:mb-2
                              [&_h1]:mt-3
                              [&_h1]:text-base
                              [&_h1]:font-bold
                              [&_h2]:mb-2
                              [&_h2]:mt-3
                              [&_h2]:text-base
                              [&_h2]:font-bold
                              [&_h3]:mb-2
                              [&_h3]:mt-3
                              [&_h3]:font-semibold
                              [&_ul]:mb-3
                              [&_ul]:list-disc
                              [&_ul]:space-y-1
                              [&_ul]:pl-5
                              [&_ol]:mb-3
                              [&_ol]:list-decimal
                              [&_ol]:space-y-1
                              [&_ol]:pl-5
                              [&_li]:pl-1
                              [&_a]:text-sky-600
                              [&_a]:underline
                              [&_blockquote]:my-3
                              [&_blockquote]:border-l-4
                              [&_blockquote]:border-gray-300
                              [&_blockquote]:pl-3
                              [&_blockquote]:italic
                              [&_code]:rounded
                              [&_code]:bg-gray-100
                              [&_code]:px-1
                              [&_code]:py-0.5
                              [&_code]:text-xs
                              [&_pre]:my-3
                              [&_pre]:overflow-x-auto
                              [&_pre]:rounded-lg
                              [&_pre]:bg-gray-900
                              [&_pre]:p-3
                              [&_pre]:text-white
                              [&_pre_code]:bg-transparent
                              [&_pre_code]:p-0
                              [&_table]:w-full
                              [&_table]:border-collapse
                              [&_th]:border
                              [&_th]:border-gray-200
                              [&_th]:bg-gray-100
                              [&_th]:p-2
                              [&_th]:text-left
                              [&_td]:border
                              [&_td]:border-gray-200
                              [&_td]:p-2
                            "
                          >
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                a: ({ ...props }) => (
                                  <a
                                    {...props}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  />
                                ),
                                table: ({ ...props }) => (
                                  <div className="my-3 overflow-x-auto">
                                    <table {...props} />
                                  </div>
                                ),
                              }}
                            >
                              {item.content}
                            </ReactMarkdown>
                          </div>
                        ) : (
                          item.content
                        )}
                      </div>

                      {/* Structured product cards separated beneath the assistant response */}
                      {item.role === "assistant" && validProducts.length > 0 && (
                        <div className="mt-2.5">
                          <p className="mb-1.5 px-1 text-[11px] font-medium uppercase tracking-wide text-gray-500">
                            Catalogue items
                          </p>
                          <div className="flex gap-3 overflow-x-auto pb-3">
                            {validProducts.map((product) => (
                              <div
                                key={product.product_id}
                                className="w-64 shrink-0"
                              >
                                <AIProductCard product={product} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {(isLoading || isHistoryLoading) && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-sm border border-gray-200 bg-white px-4 py-3 text-sm text-gray-500 shadow-sm">
                    {isHistoryLoading
                      ? "Loading conversation..."
                      : "Thinking..."}
                  </div>
                </div>
              )}
            </div>

            {/* Scroll to bottom button */}
            {showScrollButton && (
              <button
                type="button"
                onClick={scrollToBottom}
                aria-label="Scroll to latest message"
                title="Scroll to latest message"
                className="absolute bottom-5 right-5 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-gray-300 text-darkText shadow-lg transition-all duration-200 hover:scale-110 hover:bg-gray-200">
                <FiArrowDown className="text-xl" />
              </button>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-gray-200 bg-white p-4"
          >
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ask me anything..."
              disabled={isLoading || isHistoryLoading}
              className="min-w-0 flex-1 rounded-full border border-gray-300 px-4 py-3 text-sm text-gray-800 outline-none transition focus:border-skyText focus:ring-1 focus:ring-skyText"
            />

            <button
              type="submit"
              disabled={!message.trim() || isLoading || isHistoryLoading}
              aria-label="Send message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-darkText text-white transition hover:bg-skyText disabled:cursor-not-allowed disabled:opacity-40"
            >
              <IoSend className="text-lg" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

export default Chatbot;