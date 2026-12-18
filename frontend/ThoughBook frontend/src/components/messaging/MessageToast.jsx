import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  getConversations,
  MESSAGING_ACTIVE_CONVERSATION_EVENT,
  MESSAGING_NEW_MESSAGE_EVENT,
} from "../../api/messagingApi";
import { useAuth } from "../context/AuthContext";

const TOAST_DURATION_MS = 7000;
const MAX_REMEMBERED_MESSAGE_IDS = 1000;

export default function MessageToast() {
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;
  const navigate = useNavigate();
  const [toasts, setToasts] = useState([]);
  const seenMessageIdsRef = useRef(new Set());
  const activeConversationIdRef = useRef(null);
  const timersRef = useRef(new Map());
  const conversationLookupRef = useRef({
    byId: new Map(),
    request: null,
  });

  const dismissToast = useCallback((messageId) => {
    const timer = timersRef.current.get(messageId);
    if (timer != null) {
      window.clearTimeout(timer);
      timersRef.current.delete(messageId);
    }
    setToasts((current) =>
      current.filter((toast) => toast.messageId !== messageId),
    );
  }, []);

  const resolveSenderName = useCallback(async (conversationId) => {
    const lookup = conversationLookupRef.current;
    const key = String(conversationId);
    if (lookup.byId.has(key)) return lookup.byId.get(key);

    if (!lookup.request) {
      let request;
      request = getConversations()
        .then((response) => {
          if (response?.status !== true || !Array.isArray(response.result)) {
            throw new Error(
              response?.message ||
                "The conversations response was not in the expected format.",
            );
          }

          for (const conversation of response.result) {
            if (conversation?.conversation_id == null) continue;
            const name =
              typeof conversation.user_name === "string"
                ? conversation.user_name.trim()
                : "";
            lookup.byId.set(
              String(conversation.conversation_id),
              name || null,
            );
          }
        })
        .finally(() => {
          if (lookup.request === request) lookup.request = null;
        });
      lookup.request = request;
    }

    await lookup.request;
    return lookup.byId.get(key) ?? null;
  }, []);

  useEffect(() => {
    const handleActiveConversation = (event) => {
      const conversationId = event.detail?.conversation_id;
      activeConversationIdRef.current =
        conversationId == null ? null : String(conversationId);
    };

    window.addEventListener(
      MESSAGING_ACTIVE_CONVERSATION_EVENT,
      handleActiveConversation,
    );
    return () =>
      window.removeEventListener(
        MESSAGING_ACTIVE_CONVERSATION_EVENT,
        handleActiveConversation,
      );
  }, []);

  useEffect(() => {
    if (currentUserId == null) return undefined;

    let active = true;
    const handleNewMessage = async (event) => {
      const message = event.detail;
      const messageId = Number(message?.message_id);
      const conversationId = Number(message?.conversation_id);
      const senderId = Number(message?.sender_id);
      const authenticatedUserId = Number(currentUserId);

      if (
        message?.local === true ||
        !Number.isSafeInteger(messageId) ||
        messageId <= 0 ||
        !Number.isSafeInteger(conversationId) ||
        conversationId <= 0 ||
        !Number.isSafeInteger(senderId) ||
        senderId <= 0 ||
        senderId === authenticatedUserId ||
        typeof message?.message_text !== "string"
      ) {
        return;
      }

      const messageKey = String(messageId);
      const seenMessageIds = seenMessageIdsRef.current;
      if (seenMessageIds.has(messageKey)) return;
      seenMessageIds.add(messageKey);
      if (seenMessageIds.size > MAX_REMEMBERED_MESSAGE_IDS) {
        seenMessageIds.delete(seenMessageIds.values().next().value);
      }

      const conversationKey = String(conversationId);
      if (activeConversationIdRef.current === conversationKey) return;

      let senderName = null;
      try {
        senderName = await resolveSenderName(conversationId);
      } catch (error) {
        console.error("Failed to resolve incoming message sender:", error);
      }

      if (
        !active ||
        activeConversationIdRef.current === conversationKey
      ) {
        return;
      }

      const toast = {
        messageId: messageKey,
        conversationId,
        senderName,
        messagePreview: message.message_text.trim(),
      };
      setToasts((current) => [...current, toast]);
      timersRef.current.set(
        messageKey,
        window.setTimeout(
          () => dismissToast(messageKey),
          TOAST_DURATION_MS,
        ),
      );
    };

    window.addEventListener(MESSAGING_NEW_MESSAGE_EVENT, handleNewMessage);
    return () => {
      active = false;
      window.removeEventListener(
        MESSAGING_NEW_MESSAGE_EVENT,
        handleNewMessage,
      );
    };
  }, [currentUserId, dismissToast, navigate, resolveSenderName]);

  useEffect(
    () => () => {
      for (const timer of timersRef.current.values()) {
        window.clearTimeout(timer);
      }
      timersRef.current.clear();
    },
    [],
  );

  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Message notifications"
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-20 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3"
      role="region"
    >
      {toasts.map((toast) => {
        const senderLabel = toast.senderName || "Sender unavailable";
        return (
          <article
            key={toast.messageId}
            className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-indigo-100 bg-white p-3.5 shadow-xl shadow-slate-900/10"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <MessageCircle aria-hidden="true" size={19} />
            </span>
            <button
              type="button"
              onClick={() => {
                dismissToast(toast.messageId);
                navigate("/messages", {
                  state: {
                    openConversationId: toast.conversationId,
                    openConversationRequestId: toast.messageId,
                  },
                });
              }}
              className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <span className="block truncate text-sm font-semibold text-slate-900">
                {senderLabel}
              </span>
              <span className="mt-0.5 block truncate text-sm text-slate-600">
                {toast.messagePreview || "New message"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => dismissToast(toast.messageId)}
              aria-label={`Dismiss message from ${senderLabel}`}
              className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X aria-hidden="true" size={16} />
            </button>
          </article>
        );
      })}
    </div>
  );
}
