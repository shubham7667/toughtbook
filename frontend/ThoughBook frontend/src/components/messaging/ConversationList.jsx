import { useEffect, useRef, useState } from "react";
import { LoaderCircle, MessageCircle, Plus, RefreshCw } from "lucide-react";
import {
  archiveConversation,
  createConversation,
  getConversations,
  MESSAGING_CONVERSATIONS_REFRESH_EVENT,
  MESSAGING_NEW_MESSAGE_EVENT,
  MESSAGING_SOCKET_CONNECTED_EVENT,
  MESSAGING_UNREAD_COUNT_CHANGED_EVENT,
  muteConversation,
  sumUnreadMessages,
  unarchiveConversation,
  unmuteConversation,
} from "../../api/messagingApi";
import ConversationListItem from "./ConversationListItem";
import UserDiscovery from "./UserDiscovery";

const CONVERSATION_ACTIONS = {
  archive: archiveConversation,
  unarchive: unarchiveConversation,
  mute: muteConversation,
  unmute: unmuteConversation,
};

function publishUnreadCount(conversationList) {
  window.dispatchEvent(
    new CustomEvent(MESSAGING_UNREAD_COUNT_CHANGED_EVENT, {
      detail: { count: sumUnreadMessages(conversationList) },
    }),
  );
}

export default function ConversationList({
  selectedConversationId,
  onSelectConversation,
  openConversationId,
  openConversationRequestId,
}) {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [showUserDiscovery, setShowUserDiscovery] = useState(false);
  const actionInFlightRef = useRef(false);
  const userSelectionInFlightRef = useRef(false);
  const latestConversationRequestRef = useRef(0);
  const handledOpenRequestRef = useRef(null);
  const [selectionPendingUserId, setSelectionPendingUserId] = useState(null);
  const [selectionError, setSelectionError] = useState("");
  const [selectionRetry, setSelectionRetry] = useState(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    let refreshTimeout;

    const refreshConversations = async (signal, showLoading = false) => {
      const requestId = ++latestConversationRequestRef.current;
      if (showLoading) setLoading(true);

      try {
        const response = await getConversations({ signal });
        if (response?.status !== true || !Array.isArray(response?.result)) {
          throw new Error("The conversations response was not in the expected format.");
        }

        if (active && requestId === latestConversationRequestRef.current) {
          setConversations(response.result);
          setError("");
          publishUnreadCount(response.result);
        }
      } catch (requestError) {
        if (
          active &&
          requestId === latestConversationRequestRef.current &&
          requestError.name !== "AbortError"
        ) {
          setError(
            requestError.message ||
              (showLoading
                ? "Unable to load conversations."
                : "Unable to refresh conversations."),
          );
          if (!showLoading) {
            console.error("Failed to refresh conversations:", requestError);
          }
        }
      } finally {
        if (active && requestId === latestConversationRequestRef.current) {
          setLoading(false);
        }
      }
    };

    const scheduleConversationRefresh = () => {
      window.clearTimeout(refreshTimeout);
      refreshTimeout = window.setTimeout(
        () => void refreshConversations(),
        100,
      );
    };

    window.addEventListener(
      MESSAGING_NEW_MESSAGE_EVENT,
      scheduleConversationRefresh,
    );
    window.addEventListener(
      MESSAGING_SOCKET_CONNECTED_EVENT,
      scheduleConversationRefresh,
    );
    window.addEventListener(
      MESSAGING_CONVERSATIONS_REFRESH_EVENT,
      scheduleConversationRefresh,
    );
    void refreshConversations(controller.signal, true);

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(refreshTimeout);
      window.removeEventListener(
        MESSAGING_NEW_MESSAGE_EVENT,
        scheduleConversationRefresh,
      );
      window.removeEventListener(
        MESSAGING_SOCKET_CONNECTED_EVENT,
        scheduleConversationRefresh,
      );
      window.removeEventListener(
        MESSAGING_CONVERSATIONS_REFRESH_EVENT,
        scheduleConversationRefresh,
      );
    };
  }, [retryCount]);

  useEffect(() => {
    if (
      openConversationId == null ||
      openConversationRequestId == null ||
      loading ||
      String(handledOpenRequestRef.current) ===
        String(openConversationRequestId)
    ) {
      return;
    }

    const conversation = conversations.find(
      (item) =>
        item.conversation_id != null &&
        String(item.conversation_id) === String(openConversationId),
    );
    if (!conversation) return;

    handledOpenRequestRef.current = openConversationRequestId;
    onSelectConversation?.(conversation);
  }, [
    conversations,
    loading,
    onSelectConversation,
    openConversationId,
    openConversationRequestId,
  ]);

  const handleConversationAction = async (conversation, action) => {
    const actionHandler = CONVERSATION_ACTIONS[action];
    if (!actionHandler || actionInFlightRef.current) return;

    actionInFlightRef.current = true;
    setPendingAction({
      conversationId: String(conversation.conversation_id),
      action,
    });
    setActionError("");

    try {
      const response = await actionHandler(conversation.conversation_id);
      if (response?.status !== true) {
        throw new Error(
          response?.message || "The conversation action was not confirmed.",
        );
      }
      setRetryCount((count) => count + 1);
    } catch (requestError) {
      setActionError(
        requestError.message || "Unable to update this conversation.",
      );
    } finally {
      actionInFlightRef.current = false;
      setPendingAction(null);
    }
  };

  const handleUserSelection = async (
    user,
    existingConversationId = null,
  ) => {
    if (!user || user.user_id == null || userSelectionInFlightRef.current) {
      return;
    }

    userSelectionInFlightRef.current = true;
    setSelectionPendingUserId(String(user.user_id));
    setSelectionError("");
    setSelectionRetry({ user, conversationId: existingConversationId });

    let conversationId = existingConversationId;
    let conversationListRequestId = null;
    try {
      if (conversationId == null) {
        const createResponse = await createConversation(user.user_id);
        if (createResponse?.status !== true || createResponse.result == null) {
          throw new Error(
            createResponse?.message || "Unable to start this conversation.",
          );
        }
        conversationId = createResponse.result;
      }

      setSelectionRetry({ user, conversationId });
      const requestId = ++latestConversationRequestRef.current;
      conversationListRequestId = requestId;
      const response = await getConversations();
      if (requestId !== latestConversationRequestRef.current) {
        throw new Error(
          "The conversation list changed while opening. Try again.",
        );
      }
      if (response?.status !== true || !Array.isArray(response?.result)) {
        throw new Error(
          "The conversations response was not in the expected format.",
        );
      }

      setConversations(response.result);
      publishUnreadCount(response.result);
      setError("");
      const conversation = response.result.find(
        (item) =>
          item.conversation_id != null &&
          String(item.conversation_id) === String(conversationId),
      );
      if (!conversation) {
        setSelectionError(
          "The conversation is not in your list yet. Try again to refresh it.",
        );
        return;
      }

      setSelectionRetry(null);
      setSelectionError("");
      setShowUserDiscovery(false);
      onSelectConversation?.(conversation);
    } catch (requestError) {
      console.error("Failed to create or open conversation:", requestError);
      setSelectionError(
        requestError.message || "Unable to open this conversation.",
      );
      setSelectionRetry({ user, conversationId });
    } finally {
      userSelectionInFlightRef.current = false;
      setSelectionPendingUserId(null);
      if (
        conversationListRequestId === latestConversationRequestRef.current
      ) {
        setLoading(false);
      }
    }
  };

  const retryUserSelection = () => {
    if (selectionRetry) {
      void handleUserSelection(
        selectionRetry.user,
        selectionRetry.conversationId,
      );
    }
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setRetryCount((count) => count + 1);
  };

  const openUserDiscovery = () => setShowUserDiscovery(true);

  if (showUserDiscovery) {
    return (
      <UserDiscovery
        onClose={() => setShowUserDiscovery(false)}
        onSelectUser={(user) => {
          void handleUserSelection(user);
        }}
        selectionPending={selectionPendingUserId != null}
        selectionPendingUserId={selectionPendingUserId}
        selectionError={selectionError}
        onRetrySelection={retryUserSelection}
      />
    );
  }

  return (
    <section
      aria-label="Conversations"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-white"
    >
      <header className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Messages
          </h1>
          <p className="mt-1 text-sm text-slate-500">Your conversations</p>
        </div>
        <button
          type="button"
          onClick={openUserDiscovery}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200"
        >
          <Plus aria-hidden="true" size={16} />
          New Message
        </button>
      </header>

      {actionError && (
        <p className="bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
          {actionError}
        </p>
      )}

      {loading ? (
        <div
          className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-500"
          role="status"
        >
          <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
          Loading conversations…
        </div>
      ) : error && conversations.length === 0 ? (
        <div
          className="flex flex-1 flex-col items-center justify-center px-6 text-center"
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
      ) : conversations.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <MessageCircle aria-hidden="true" size={22} />
          </span>
          <p className="mt-4 text-sm font-semibold text-slate-800">
            No conversations yet
          </p>
          <p className="mt-1 max-w-xs text-sm text-slate-500">
            Your messages will appear here.
          </p>
          <button
            type="button"
            onClick={openUserDiscovery}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200"
          >
            <Plus aria-hidden="true" size={16} />
            New Message
          </button>
        </div>
      ) : (
        <>
          {error && (
            <div
              className="flex items-center justify-between gap-3 bg-amber-50 px-4 py-2 text-xs text-amber-800"
              role="alert"
            >
              <span>Conversation updates failed: {error}</span>
              <button
                type="button"
                onClick={retry}
                className="shrink-0 font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}
          <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
            {conversations.map((conversation) => (
              <li key={String(conversation.conversation_id)}>
                <ConversationListItem
                  conversation={conversation}
                  selected={
                    selectedConversationId != null &&
                    String(selectedConversationId) ===
                      String(conversation.conversation_id)
                  }
                  onSelect={onSelectConversation}
                  onAction={handleConversationAction}
                  actionPending={
                    pendingAction?.conversationId ===
                    String(conversation.conversation_id)
                  }
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
