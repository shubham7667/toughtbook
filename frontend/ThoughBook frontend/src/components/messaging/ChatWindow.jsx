import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LoaderCircle,
  MessageCircle,
  Reply,
  RefreshCw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteMessage,
  getMessages,
  MESSAGING_CONVERSATIONS_REFRESH_EVENT,
  MESSAGING_NEW_MESSAGE_EVENT,
  MESSAGING_SOCKET_CONNECTED_EVENT,
  markMessageDelivered,
  markMessageRead,
  sendMessage,
} from "../../api/messagingApi";
import { useAuth } from "../context/AuthContext";

function mergeMessages(...messageLists) {
  const messagesById = new Map();

  for (const list of messageLists) {
    for (const message of list) {
      const key =
        message.message_id != null
          ? `message:${String(message.message_id)}`
          : `client:${String(message.client_id)}`;
      messagesById.set(key, { ...messagesById.get(key), ...message });
    }
  }

  return [...messagesById.values()].sort((first, second) => {
    const firstTime = Date.parse(first.created_at ?? "");
    const secondTime = Date.parse(second.created_at ?? "");
    if (Number.isFinite(firstTime) && Number.isFinite(secondTime)) {
      const timeDifference = firstTime - secondTime;
      if (timeDifference !== 0) return timeDifference;
    }

    const firstId = Number(first.message_id);
    const secondId = Number(second.message_id);
    if (Number.isSafeInteger(firstId) && Number.isSafeInteger(secondId)) {
      return firstId - secondId;
    }
    return String(first.client_id ?? "").localeCompare(
      String(second.client_id ?? ""),
    );
  });
}

const EMPTY_MESSAGES = [];

function formatMessageTimestamp(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function MessageAvatar({
  name,
  picture,
  sizeClassName = "h-8 w-8",
  textSizeClassName = "text-xs",
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const displayName =
    typeof name === "string" && name.trim() ? name.trim() : "Unknown user";
  const profilePicture =
    typeof picture === "string" && picture.trim() ? picture : null;

  return (
    <span
      aria-hidden="true"
      className={`relative flex ${sizeClassName} shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 ${textSizeClassName} font-bold text-indigo-700`}
    >
      {displayName.charAt(0).toUpperCase() || "?"}
      {profilePicture && !imageFailed && (
        <img
          src={profilePicture}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      )}
    </span>
  );
}

function MessageRow({
  message,
  currentUserId,
  repliedToMessage,
  registerNode,
  onReply,
  onDelete,
  isDeleting,
}) {
  const isOwnMessage =
    currentUserId != null &&
    String(message.sender_id) === String(currentUserId);
  const senderName =
    message.user_name?.trim() || (isOwnMessage ? "You" : "Unknown user");
  const senderPicture = message.user_profile_pic;
  const timestamp = formatMessageTimestamp(message.created_at);
  const isDeleted = message.deleted_at != null;
  const receiptStatus =
    isOwnMessage && !message.pending
      ? message.read_at
        ? "Read"
        : message.delivered_at
          ? "Delivered"
          : "Sent"
      : null;

  return (
    <li
      ref={
        message.message_id != null
          ? (node) => registerNode(message.message_id, node)
          : undefined
      }
      data-message-id={message.message_id ?? undefined}
      className={`flex items-end gap-2 ${
        isOwnMessage ? "justify-end" : "justify-start"
      }`}
    >
      {!isOwnMessage && (
        <MessageAvatar
          key={String(senderPicture ?? "")}
          name={senderName}
          picture={senderPicture}
        />
      )}
      <article
        className={`flex max-w-[80%] flex-col sm:max-w-[70%] ${
          isOwnMessage ? "items-end" : "items-start"
        }`}
      >
        <p
          className={`mb-1 px-1 text-xs font-medium ${
            isOwnMessage ? "text-right text-indigo-700" : "text-slate-600"
          }`}
        >
          {senderName}
        </p>
        {message.reply_to_message_id != null && (
          <div
            className={`mb-1.5 max-w-full rounded-lg border-l-2 px-2.5 py-1.5 text-xs ${
              isOwnMessage
                ? "border-indigo-300 bg-indigo-500/30 text-indigo-50"
                : "border-slate-300 bg-slate-100 text-slate-600"
            }`}
          >
            <p className="font-semibold">
              {repliedToMessage?.user_name || "Original message"}
            </p>
            <p className="truncate">
              {repliedToMessage == null
                ? "Original message unavailable"
                : repliedToMessage.deleted_at != null
                  ? "This message was deleted."
                  : repliedToMessage.message_text}
            </p>
          </div>
        )}
        <div
          className={`rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
            isOwnMessage
              ? "rounded-br-md bg-indigo-600 text-white"
              : "rounded-bl-md border border-slate-200 bg-white text-slate-800"
          }`}
        >
          {isDeleted ? (
            <p className="italic opacity-80">This message was deleted.</p>
          ) : (
            <p className="whitespace-pre-wrap break-words">
              {message.message_text}
            </p>
          )}
        </div>
        {message.pending ? (
          <span className="mt-1 block px-1 text-[11px] text-slate-400">
            Sending…
          </span>
        ) : timestamp || receiptStatus ? (
          <div
            className={`mt-1 flex gap-2 px-1 text-[11px] text-slate-400 ${
              isOwnMessage ? "justify-end" : ""
            }`}
          >
            {timestamp && (
              <time dateTime={message.created_at}>{timestamp}</time>
            )}
            {receiptStatus && <span>{receiptStatus}</span>}
          </div>
        ) : null}
        {!isDeleted && (onReply || onDelete) && (
          <div
            className={`mt-1 flex gap-2 text-[11px] ${
              isOwnMessage ? "justify-end" : "justify-start"
            }`}
          >
            {onReply && message.message_id != null && (
              <button
                type="button"
                onClick={() => onReply(message)}
                className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                aria-label={`Reply to ${senderName}`}
              >
                <Reply aria-hidden="true" size={13} />
                Reply
              </button>
            )}
            {onDelete && isOwnMessage && message.message_id != null && (
              <button
                type="button"
                onClick={() => onDelete(message)}
                disabled={isDeleting}
                className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-slate-500 hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-400"
                aria-label={`Delete message from ${senderName}`}
              >
                {isDeleting ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="animate-spin"
                    size={13}
                  />
                ) : (
                  <Trash2 aria-hidden="true" size={13} />
                )}
                {isDeleting ? "Deleting…" : "Delete"}
              </button>
            )}
          </div>
        )}
      </article>
      {isOwnMessage && (
        <MessageAvatar
          key={String(senderPicture ?? "")}
          name={senderName}
          picture={senderPicture}
        />
      )}
    </li>
  );
}

export default function ChatWindow({ conversation }) {
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;
  const conversationId = conversation?.conversation_id ?? null;
  const participantName =
    conversation?.user_name?.trim() || "Unknown user";
  const participantPicture = conversation?.user_profile_pic;
  const [retryCount, setRetryCount] = useState(0);
  const [syncCount, setSyncCount] = useState(0);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [messageActionIssue, setMessageActionIssue] = useState({
    conversationKey: null,
    message: "",
  });
  const [receiptIssue, setReceiptIssue] = useState({
    conversationKey: null,
    message: "",
  });
  const [replySelection, setReplySelection] = useState({
    conversationKey: null,
    messageId: null,
  });
  const [deletingMessageId, setDeletingMessageId] = useState(null);
  const [liveState, setLiveState] = useState({
    conversationKey: null,
    messages: [],
  });
  const [history, setHistory] = useState({
    requestKey: null,
    conversationKey: null,
    status: "idle",
    messages: [],
    error: "",
  });
  const bottomRef = useRef(null);
  const messageScrollRef = useRef(null);
  const messageNodesRef = useRef(new Map());
  const sendInFlightRef = useRef(false);
  const deleteInFlightRef = useRef(new Set());
  const receiptAttemptsRef = useRef(new Set());
  const clientMessageCounterRef = useRef(0);
  const updateLiveMessages = useCallback((targetConversationId, update) => {
    const conversationKey = String(targetConversationId);
    setLiveState((current) => {
      const existing =
        current.conversationKey === conversationKey ? current.messages : [];
      return {
        conversationKey,
        messages: update(existing),
      };
    });
  }, []);
  const registerMessageNode = useCallback((messageId, node) => {
    const key = String(messageId);
    if (node) {
      messageNodesRef.current.set(key, node);
    } else {
      messageNodesRef.current.delete(key);
    }
  }, []);
  const conversationKey =
    conversationId == null ? null : String(conversationId);
  const messageActionError =
    messageActionIssue.conversationKey === conversationKey
      ? messageActionIssue.message
      : "";
  const receiptError =
    receiptIssue.conversationKey === conversationKey
      ? receiptIssue.message
      : "";
  const requestKey =
    conversationKey == null
      ? null
      : `${conversationKey}:${retryCount}:${syncCount}`;
  const hasConversationHistory =
    conversationKey != null && history.conversationKey === conversationKey;
  const currentLiveMessages =
    liveState.conversationKey === conversationKey
      ? liveState.messages
      : EMPTY_MESSAGES;
  const messages = useMemo(
    () =>
      mergeMessages(
        currentLiveMessages,
        hasConversationHistory ? history.messages : [],
      ),
    [currentLiveMessages, hasConversationHistory, history.messages],
  );
  const messagesById = useMemo(
    () =>
      new Map(
        messages
          .filter((message) => message.message_id != null)
          .map((message) => [String(message.message_id), message]),
      ),
    [messages],
  );
  const selectedReplyId =
    replySelection.conversationKey === conversationKey
      ? replySelection.messageId
      : null;
  const selectedReplyMessage =
    selectedReplyId == null
      ? null
      : messagesById.get(String(selectedReplyId)) ?? null;
  const historyIsLoaded =
    conversationKey != null &&
    history.conversationKey === conversationKey &&
    history.requestKey === requestKey &&
    history.status === "loaded";
  const loading =
    requestKey != null && history.requestKey !== requestKey && messages.length === 0;
  const syncing =
    requestKey != null && history.requestKey !== requestKey && messages.length > 0;
  const error =
    history.requestKey === requestKey && history.status === "error"
      ? history.error
      : "";

  const markReceipt = useCallback(
    async (message, receiptType) => {
      if (conversationId == null || message.message_id == null) return;

      const field = receiptType === "delivered" ? "delivered_at" : "read_at";
      if (message[field] != null) return;

      const attemptKey = `${conversationKey}:${message.message_id}:${receiptType}`;
      if (receiptAttemptsRef.current.has(attemptKey)) return;
      receiptAttemptsRef.current.add(attemptKey);

      try {
        const response =
          receiptType === "delivered"
            ? await markMessageDelivered(conversationId, message.message_id)
            : await markMessageRead(conversationId, message.message_id);
        if (response?.status !== true || response.result == null) {
          throw new Error(
            response?.message ||
              `The ${receiptType} receipt was not confirmed by the server.`,
          );
        }

        setHistory((current) => {
          if (current.conversationKey !== conversationKey) return current;
          return {
            ...current,
            messages: current.messages.map((item) =>
              String(item.message_id) === String(message.message_id)
                ? { ...item, [field]: response.result }
                : item,
            ),
          };
        });
        setLiveState((current) => {
          if (current.conversationKey !== conversationKey) return current;
          return {
            ...current,
            messages: current.messages.map((item) =>
              String(item.message_id) === String(message.message_id)
                ? { ...item, [field]: response.result }
                : item,
            ),
          };
        });
        setReceiptIssue({ conversationKey, message: "" });
        if (receiptType === "read") {
          window.dispatchEvent(
            new CustomEvent(MESSAGING_CONVERSATIONS_REFRESH_EVENT, {
              detail: { conversation_id: conversationId },
            }),
          );
        }
      } catch (requestError) {
        console.error(`Failed to update ${receiptType} receipt:`, requestError);
        setReceiptIssue({
          conversationKey,
          message:
            requestError.message ||
            `Unable to update the ${receiptType} receipt.`,
        });
      }
    },
    [conversationId, conversationKey],
  );

  useEffect(() => {
    if (conversationId == null || requestKey == null) return undefined;

    const controller = new AbortController();
    let active = true;

    getMessages(conversationId, { signal: controller.signal })
      .then((response) => {
        if (response?.status !== true || !Array.isArray(response?.result)) {
          throw new Error(
            response?.message ||
              "The messages response was not in the expected format.",
          );
        }

        for (const message of response.result) {
          if (
            currentUserId != null &&
            String(message.sender_id) !== String(currentUserId) &&
            message.delivered_at == null
          ) {
            void markReceipt(message, "delivered");
          }
        }

        if (active) {
          setHistory({
            requestKey,
            conversationKey,
            status: "loaded",
            messages: response.result,
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active && requestError.name !== "AbortError") {
          setHistory((current) => ({
            requestKey,
            conversationKey,
            status: "error",
            messages:
              current.conversationKey === conversationKey
                ? current.messages
                : [],
            error: requestError.message || "Unable to load messages.",
          }));
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [conversationId, conversationKey, currentUserId, markReceipt, requestKey]);

  useEffect(() => {
    if (
      !historyIsLoaded ||
      conversationId == null ||
      currentUserId == null ||
      typeof IntersectionObserver === "undefined"
    ) {
      return undefined;
    }

    const root = messageScrollRef.current;
    if (root == null) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (document.visibilityState !== "visible") return;

        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.6) {
            continue;
          }

          const message = messagesById.get(entry.target.dataset.messageId);
          if (
            message &&
            String(message.sender_id) !== String(currentUserId) &&
            message.read_at == null
          ) {
            void markReceipt(message, "read");
          }
        }
      },
      { root, threshold: 0.6 },
    );

    const observeUnreadMessages = () => {
      observer.disconnect();
      for (const message of messages) {
        if (
          message.message_id == null ||
          message.read_at != null ||
          String(message.sender_id) === String(currentUserId)
        ) {
          continue;
        }
        const node = messageNodesRef.current.get(String(message.message_id));
        if (node) observer.observe(node);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        observeUnreadMessages();
      }
    };

    observeUnreadMessages();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      observer.disconnect();
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange,
      );
    };
  }, [
    conversationId,
    currentUserId,
    historyIsLoaded,
    markReceipt,
    messages,
    messagesById,
  ]);

  useEffect(() => {
    if (messages.length > 0) {
      bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }, [messages]);

  useEffect(() => {
    if (conversationId == null) return undefined;

    const handleNewMessage = (event) => {
      const message = event.detail;
      if (
        String(message?.conversation_id) !== String(conversationId) ||
        message?.message_id == null ||
        typeof message.message_text !== "string"
      ) {
        return;
      }

      const isOwnMessage =
        currentUserId != null &&
        String(message.sender_id) === String(currentUserId);
      const currentUserName =
        currentUser?.user_name?.trim() || "You";
      const currentUserPicture = currentUser?.user_profile_pic;
      const receivedMessage = {
        ...message,
        created_at: message.created_at || new Date().toISOString(),
        user_name:
          message.user_name ||
          (isOwnMessage ? currentUserName : participantName),
        user_profile_pic:
          message.user_profile_pic ||
          (isOwnMessage ? currentUserPicture : participantPicture),
      };

      updateLiveMessages(conversationId, (current) =>
        mergeMessages(current, [receivedMessage]),
      );

      if (!message.local) setSyncCount((count) => count + 1);
    };

    const handleSocketConnected = () => {
      setSyncCount((count) => count + 1);
    };

    window.addEventListener(MESSAGING_NEW_MESSAGE_EVENT, handleNewMessage);
    window.addEventListener(
      MESSAGING_SOCKET_CONNECTED_EVENT,
      handleSocketConnected,
    );
    return () => {
      window.removeEventListener(MESSAGING_NEW_MESSAGE_EVENT, handleNewMessage);
      window.removeEventListener(
        MESSAGING_SOCKET_CONNECTED_EVENT,
        handleSocketConnected,
      );
    };
  }, [
    conversationId,
    currentUser,
    currentUserId,
    participantName,
    participantPicture,
    updateLiveMessages,
  ]);

  const handleDeleteMessage = async (message) => {
    if (
      conversationId == null ||
      message.message_id == null ||
      deleteInFlightRef.current.has(String(message.message_id))
    ) {
      return;
    }

    if (!window.confirm("Delete this message?")) return;

    const messageId = String(message.message_id);
    deleteInFlightRef.current.add(messageId);
    setDeletingMessageId(messageId);
    setMessageActionIssue({ conversationKey, message: "" });

    try {
      const response = await deleteMessage(conversationId, message.message_id);
      if (response?.status !== true || response.result == null) {
        throw new Error(
          response?.message ||
            "The message deletion was not confirmed by the server.",
        );
      }

      const deletedAt = response.result;
      setHistory((current) => {
        if (current.conversationKey !== conversationKey) return current;
        return {
          ...current,
          messages: current.messages.map((item) =>
            String(item.message_id) === messageId
              ? { ...item, deleted_at: deletedAt, message_text: null }
              : item,
          ),
        };
      });
      setLiveState((current) => {
        if (current.conversationKey !== conversationKey) return current;
        return {
          ...current,
          messages: current.messages.map((item) =>
            String(item.message_id) === messageId
              ? { ...item, deleted_at: deletedAt, message_text: null }
              : item,
          ),
        };
      });
      setSyncCount((count) => count + 1);
    } catch (requestError) {
      setMessageActionIssue({
        conversationKey,
        message:
          requestError.message || "Unable to delete this message.",
      });
    } finally {
      deleteInFlightRef.current.delete(messageId);
      setDeletingMessageId(null);
    }
  };

  const retry = () => setRetryCount((count) => count + 1);
  const handleSend = async (event) => {
    event.preventDefault();
    const messageText = draft.trim();
    if (!messageText || conversationId == null || sendInFlightRef.current) {
      return;
    }
    if (selectedReplyMessage?.deleted_at != null) {
      setSendError("The original message was deleted and cannot be replied to.");
      return;
    }

    sendInFlightRef.current = true;
    setSending(true);
    setSendError("");
    setDraft("");

    const clientId = `pending-${Date.now()}-${++clientMessageCounterRef.current}`;
    const pendingMessage = {
      client_id: clientId,
      message_id: null,
      conversation_id: conversationId,
      sender_id: currentUserId,
      message_text: messageText,
      reply_to_message_id: selectedReplyId,
      created_at: new Date().toISOString(),
      user_name: "You",
      deleted_at: null,
      pending: true,
    };
    updateLiveMessages(conversationId, (current) =>
      mergeMessages(current, [pendingMessage]),
    );

    try {
      const response = await sendMessage(
        conversationId,
        messageText,
        selectedReplyId,
      );
      const messageId = Number(response?.result?.message_id);
      if (
        response?.status !== true ||
        !Number.isSafeInteger(messageId) ||
        messageId <= 0
      ) {
        throw new Error(
          response?.message || "The sent message response was not valid.",
        );
      }

      const sentMessage = {
        ...pendingMessage,
        message_id: messageId,
        pending: false,
      };
      delete sentMessage.client_id;
      updateLiveMessages(conversationId, (current) =>
        mergeMessages(
          current.filter((message) => message.client_id !== clientId),
          [sentMessage],
        ),
      );
      window.dispatchEvent(
        new CustomEvent(MESSAGING_NEW_MESSAGE_EVENT, {
          detail: { ...sentMessage, local: true },
        }),
      );
      setReplySelection({ conversationKey, messageId: null });
      setSyncCount((count) => count + 1);
    } catch (requestError) {
      updateLiveMessages(conversationId, (current) =>
        current.filter((message) => message.client_id !== clientId),
      );
      setDraft(messageText);
      setSendError(requestError.message || "Unable to send this message.");
    } finally {
      sendInFlightRef.current = false;
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Chat"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-slate-50"
    >
      {conversation == null ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <MessageCircle aria-hidden="true" className="text-indigo-400" size={30} />
          <p className="mt-3 text-sm font-medium text-slate-600">
            Select a conversation to view messages.
          </p>
        </div>
      ) : (
        <>
          <header className="flex items-center gap-3 border-b border-slate-200/80 bg-white px-4 py-3.5 sm:px-6">
            <MessageAvatar
              key={String(participantPicture ?? "")}
              name={participantName}
              picture={participantPicture}
              sizeClassName="h-10 w-10"
              textSizeClassName="text-sm"
            />
            <h2 className="truncate text-sm font-semibold text-slate-900">
              {participantName}
            </h2>
          </header>

          <div className="relative min-h-0 flex-1">
            {loading ? (
              <div
                className="flex h-full items-center justify-center gap-2 text-sm text-slate-500"
                role="status"
              >
                <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
                Loading messages…
              </div>
            ) : error && messages.length === 0 ? (
              <div
                className="flex h-full flex-col items-center justify-center px-6 text-center"
                role="alert"
              >
                <p className="text-sm font-medium text-slate-700">{error}</p>
                <button
                  type="button"
                  onClick={retry}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100"
                >
                  <RefreshCw aria-hidden="true" size={15} />
                  Try again
                </button>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <MessageCircle aria-hidden="true" className="text-indigo-400" size={30} />
                <p className="mt-3 text-sm font-medium text-slate-600">
                  No messages in this conversation yet.
                </p>
              </div>
            ) : (
              <div
                aria-label="Messages"
                ref={messageScrollRef}
                className="h-full overflow-y-auto px-4 py-5 sm:px-6"
              >
                {messageActionError && (
                  <p className="mb-3 text-center text-xs text-red-600" role="alert">
                    {messageActionError}
                  </p>
                )}
                {receiptError && (
                  <p className="mb-3 text-center text-xs text-amber-700" role="alert">
                    {receiptError}
                  </p>
                )}
                {error && (
                  <p className="mb-3 text-center text-xs text-amber-700" role="status">
                    {error} New messages will still appear.
                  </p>
                )}
                {syncing && (
                  <p className="mb-3 flex items-center justify-center gap-2 text-xs text-slate-500" role="status">
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={14} />
                    Syncing message history…
                  </p>
                )}
                <ol className="mx-auto flex max-w-3xl flex-col gap-4">
                  {messages.map((message) => (
                    <MessageRow
                      key={
                        message.message_id != null
                          ? String(message.message_id)
                          : message.client_id
                      }
                      message={message}
                      currentUserId={currentUserId}
                      repliedToMessage={
                        message.reply_to_message_id == null
                          ? null
                          : messagesById.get(
                              String(message.reply_to_message_id),
                            )
                      }
                      registerNode={registerMessageNode}
                      onReply={(replyMessage) => {
                        setReplySelection({
                          conversationKey,
                          messageId: replyMessage.message_id,
                        });
                      }}
                      onDelete={handleDeleteMessage}
                      isDeleting={
                        deletingMessageId === String(message.message_id)
                      }
                    />
                  ))}
                  <li ref={bottomRef} aria-hidden="true" />
                </ol>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSend}
            className="border-t border-slate-200 bg-white px-4 py-3 sm:px-6"
          >
            {selectedReplyId != null && (
              <div className="mx-auto mb-3 flex max-w-3xl items-start justify-between gap-3 rounded-lg border-l-2 border-indigo-500 bg-indigo-50 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-indigo-800">
                    Replying to {selectedReplyMessage?.user_name || "message"}
                  </p>
                  <p className="truncate text-xs text-slate-600">
                    {selectedReplyMessage == null
                      ? "Original message unavailable"
                      : selectedReplyMessage.deleted_at != null
                        ? "This message was deleted."
                        : selectedReplyMessage.message_text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setReplySelection({ conversationKey, messageId: null })
                  }
                  aria-label="Cancel reply"
                  className="rounded p-1 text-slate-500 hover:bg-indigo-100 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                >
                  <X aria-hidden="true" size={16} />
                </button>
              </div>
            )}
            {sendError && (
              <p className="mb-2 text-sm text-red-600" role="alert">
                {sendError}
              </p>
            )}
            <div className="mx-auto flex max-w-3xl items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (sendError) setSendError("");
                }}
                maxLength={500}
                aria-label="Write a message"
                placeholder="Write a message…"
                className="min-w-0 flex-1 rounded-full border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
              />
              <button
                type="submit"
                disabled={
                  sending ||
                  !draft.trim() ||
                  selectedReplyMessage?.deleted_at != null
                }
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
                ) : (
                  <Send aria-hidden="true" size={16} />
                )}
                <span>Send</span>
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
