import { apiRequest } from "./apiClient";

export const MESSAGING_NEW_MESSAGE_EVENT = "thoughtbook:new-message";
export const MESSAGING_SOCKET_CONNECTED_EVENT =
  "thoughtbook:messaging-socket-connected";
export const MESSAGING_ACTIVE_CONVERSATION_EVENT =
  "thoughtbook:active-conversation-changed";
export const MESSAGING_CONVERSATIONS_REFRESH_EVENT =
  "thoughtbook:conversations-refresh-requested";
export const MESSAGING_UNREAD_COUNT_CHANGED_EVENT =
  "thoughtbook:messages-unread-count-changed";

export function getConversations(options = {}) {
  return apiRequest("/messaging/conversations", options);
}

export function sumUnreadMessages(conversations) {
  return conversations.reduce((total, conversation) => {
    const unreadMessages = Number(conversation.unread_messages);
    return (
      total +
      (Number.isSafeInteger(unreadMessages) && unreadMessages > 0
        ? unreadMessages
        : 0)
    );
  }, 0);
}

export function searchUsers(searchTerm, options = {}) {
  const query = typeof searchTerm === "string" ? searchTerm.trim() : "";
  if (!query) {
    return Promise.resolve(null);
  }

  return apiRequest(
    `/search_users?user_name=${encodeURIComponent(query)}`,
    options,
  );
}

export function createConversation(userId, options = {}) {
  return apiRequest("/messaging/conversations", {
    ...options,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    body: JSON.stringify({ user_id: userId }),
  });
}

export function getMessages(conversationId, options = {}) {
  const conversationPath = encodeURIComponent(conversationId);
  return apiRequest(
    `/messaging/conversations/${conversationPath}/messages`,
    options,
  );
}

export function sendMessage(
  conversationId,
  messageText,
  replyToMessageId = null,
  options = {},
) {
  const conversationPath = encodeURIComponent(conversationId);
  return apiRequest(
    `/messaging/conversations/${conversationPath}/messages`,
    {
      ...options,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      body: JSON.stringify({
        message_text: messageText,
        reply_to_message_id: replyToMessageId,
      }),
    },
  );
}

export function markMessageDelivered(conversationId, messageId, options = {}) {
  const conversationPath = encodeURIComponent(conversationId);
  const messagePath = encodeURIComponent(messageId);
  return apiRequest(
    `/messaging/conversations/${conversationPath}/messages/${messagePath}/delivered`,
    {
      ...options,
      method: "PATCH",
    },
  );
}

export function markMessageRead(conversationId, messageId, options = {}) {
  const conversationPath = encodeURIComponent(conversationId);
  const messagePath = encodeURIComponent(messageId);
  return apiRequest(
    `/messaging/conversations/${conversationPath}/messages/${messagePath}/read`,
    {
      ...options,
      method: "PATCH",
    },
  );
}

export function deleteMessage(conversationId, messageId, options = {}) {
  const conversationPath = encodeURIComponent(conversationId);
  const messagePath = encodeURIComponent(messageId);
  return apiRequest(
    `/messaging/conversations/${conversationPath}/messages/${messagePath}`,
    {
      ...options,
      method: "DELETE",
    },
  );
}

function updateConversation(conversationId, action, options = {}) {
  const conversationPath = encodeURIComponent(conversationId);
  return apiRequest(
    `/messaging/conversations/${conversationPath}/${action}`,
    {
      ...options,
      method: "PATCH",
    },
  );
}

export function archiveConversation(conversationId, options = {}) {
  return updateConversation(conversationId, "archive", options);
}

export function unarchiveConversation(conversationId, options = {}) {
  return updateConversation(conversationId, "unarchive", options);
}

export function muteConversation(conversationId, options = {}) {
  return updateConversation(conversationId, "mute", options);
}

export function unmuteConversation(conversationId, options = {}) {
  return updateConversation(conversationId, "unmute", options);
}
