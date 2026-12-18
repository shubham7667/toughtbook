import { createContext, useContext, useEffect, useState } from "react";
import { API_URL } from "../../api/apiClient";
import { LIKE_UPDATED_EVENT } from "../../api/likeApi";
import { NOTIFICATION_RECEIVED_EVENT } from "../../api/notificationsApi";
import {
  COMMENT_CREATED_EVENT,
  COMMENT_DELETED_EVENT,
} from "../../api/commentApi";
import {
  MESSAGING_NEW_MESSAGE_EVENT,
  MESSAGING_SOCKET_CONNECTED_EVENT,
} from "../../api/messagingApi";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const currentUser = user?.user ?? user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    window.addEventListener("auth:unauthorized", handleUnauthorized);

    const fetchUser = async () => {
      try {
        const response = await fetch(`${API_URL}/me`, {
          credentials: "include",
        });

        if (!response.ok) {
          setUser(null);
          return;
        }

        const data = await response.json();
        setUser(data);
      } catch (error) {
        console.error("Failed to fetch user:", error);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
    return () => window.removeEventListener("auth:unauthorized", handleUnauthorized);
  }, []);

  useEffect(() => {
    if (loading || currentUserId == null) return undefined;

    const websocketUrl = new URL(API_URL);
    websocketUrl.protocol = websocketUrl.protocol === "https:" ? "wss:" : "ws:";
    websocketUrl.pathname = `${websocketUrl.pathname.replace(/\/$/, "")}/ws`;

    let active = true;
    let reconnectTimeout;
    let socket;

    const connect = () => {
      if (!active) return;

      try {
        socket = new WebSocket(websocketUrl.toString());
      } catch (error) {
        console.error("Failed to create WebSocket connection:", error);
        reconnectTimeout = window.setTimeout(connect, 3000);
        return;
      }

      socket.onopen = () => {
        console.info("ThoughtBook WebSocket connected.");
        window.dispatchEvent(new Event(MESSAGING_SOCKET_CONNECTED_EVENT));
      };
      socket.onmessage = (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch (error) {
          console.warn("Ignoring malformed WebSocket message:", error);
          return;
        }

        if (data?.event === "new_message") {
          const message = data.data;
          const messageId = Number(message?.message_id);
          const conversationId = Number(message?.conversation_id);
          const senderId = Number(message?.sender_id);

          if (
            Number.isSafeInteger(messageId) &&
            messageId > 0 &&
            Number.isSafeInteger(conversationId) &&
            conversationId > 0 &&
            Number.isSafeInteger(senderId) &&
            senderId > 0 &&
            typeof message?.message_text === "string"
          ) {
            window.dispatchEvent(
              new CustomEvent(MESSAGING_NEW_MESSAGE_EVENT, {
                detail: {
                  ...message,
                  message_id: messageId,
                  conversation_id: conversationId,
                  sender_id: senderId,
                },
              }),
            );
          }
        }

        if (data?.event === "like_updated") {
          const postId = Number(data.post_id);
          const likeCount = Number(data.like_count);

          if (
            Number.isSafeInteger(postId) &&
            postId > 0 &&
            Number.isSafeInteger(likeCount) &&
            likeCount >= 0
          ) {
            window.dispatchEvent(
              new CustomEvent(LIKE_UPDATED_EVENT, {
                detail: { post_id: postId, like_count: likeCount },
              }),
            );
          }
        }

        if (data?.event === "comment_created") {
          const postId = Number(data.post_id);
          if (
            Number.isSafeInteger(postId) &&
            postId > 0 &&
            data.comment?.id != null
          ) {
            window.dispatchEvent(
              new CustomEvent(COMMENT_CREATED_EVENT, {
                detail: { post_id: postId, comment: data.comment },
              }),
            );
          }
        }

        if (data?.event === "comment_deleted") {
          const postId = Number(data.post_id);
          const commentId = Number(data.comment_id);
          if (
            Number.isSafeInteger(postId) &&
            postId > 0 &&
            Number.isSafeInteger(commentId) &&
            commentId > 0
          ) {
            window.dispatchEvent(
              new CustomEvent(COMMENT_DELETED_EVENT, {
                detail: { post_id: postId, comment_id: commentId },
              }),
            );
          }
        }

        if (data?.event === "notification_created") {
          window.dispatchEvent(new Event(NOTIFICATION_RECEIVED_EVENT));
        }
      };
      socket.onerror = () => {
        console.error("WebSocket connection failed.");
      };
      socket.onclose = (event) => {
        console.info("ThoughtBook WebSocket disconnected.", event.code);
        if (active && event.code !== 1008) {
          reconnectTimeout = window.setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      active = false;
      window.clearTimeout(reconnectTimeout);
      socket?.close();
    };
  }, [currentUserId, loading]);

  return (
    <AuthContext.Provider value={{ user, setUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}