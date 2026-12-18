import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  MESSAGING_ACTIVE_CONVERSATION_EVENT,
  MESSAGING_CONVERSATIONS_REFRESH_EVENT,
} from "../../api/messagingApi";
import LeftSidebar from "../pages/left_sidebar";
import Nav from "../pages/nav";
import ChatWindow from "./ChatWindow";
import ConversationList from "./ConversationList";

export default function MessagingPage() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [mobileView, setMobileView] = useState("list");
  const openConversationId = location.state?.openConversationId ?? null;
  const openConversationRequestId =
    location.state?.openConversationRequestId ?? null;

  const selectConversation = useCallback(
    (conversation) => {
      setSelectedConversation(conversation);
      setMobileView("chat");
      window.dispatchEvent(
        new CustomEvent(MESSAGING_CONVERSATIONS_REFRESH_EVENT),
      );
      if (openConversationId != null) {
        navigate(
          `${location.pathname}${location.search}${location.hash}`,
          { replace: true, state: null },
        );
      }
    },
    [
      location.hash,
      location.pathname,
      location.search,
      navigate,
      openConversationId,
    ],
  );

  useEffect(() => {
    const desktopMedia = window.matchMedia("(min-width: 1024px)");
    const publishActiveConversation = () => {
      const conversationId = selectedConversation?.conversation_id;
      const isVisible =
        conversationId != null &&
        (desktopMedia.matches || mobileView === "chat");

      window.dispatchEvent(
        new CustomEvent(MESSAGING_ACTIVE_CONVERSATION_EVENT, {
          detail: {
            conversation_id: isVisible ? conversationId : null,
          },
        }),
      );
    };

    publishActiveConversation();
    desktopMedia.addEventListener("change", publishActiveConversation);
    return () => {
      desktopMedia.removeEventListener("change", publishActiveConversation);
      window.dispatchEvent(
        new CustomEvent(MESSAGING_ACTIVE_CONVERSATION_EVENT, {
          detail: { conversation_id: null },
        }),
      );
    };
  }, [mobileView, selectedConversation?.conversation_id]);

  if (auth?.loading) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center bg-[#f7f8fc] text-sm text-slate-500"
        role="status"
      >
        Loading your account…
      </div>
    );
  }

  if (currentUserId == null) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="h-dvh overflow-hidden bg-[#f7f8fc] text-slate-900">
      <Nav />
      <div className="mx-auto flex h-[calc(100dvh-64px)] min-h-0 max-w-[1600px] overflow-hidden">
        <LeftSidebar heightClass="h-full" activeItem="Messages" />
        <main className="min-h-0 min-w-0 flex-1 overflow-hidden p-3 pb-20 sm:p-5 lg:p-6">
          <section className="mx-auto flex h-full min-h-0 max-w-[1440px] overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <aside
              aria-label="Conversation list"
              className={`min-h-0 w-full flex-col border-r border-slate-200/80 lg:flex lg:w-[360px] lg:shrink-0 ${
                mobileView === "list" ? "flex" : "hidden"
              }`}
            >
              <ConversationList
                selectedConversationId={selectedConversation?.conversation_id}
                onSelectConversation={selectConversation}
                openConversationId={openConversationId}
                openConversationRequestId={openConversationRequestId}
              />
            </aside>

            <section
              aria-label="Selected conversation"
              className={`min-h-0 min-w-0 flex-1 flex-col ${
                mobileView === "chat" ? "flex" : "hidden"
              } lg:flex`}
            >
              <div className="border-b border-slate-200/80 px-3 py-2 lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileView("list")}
                  className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                >
                  <ArrowLeft aria-hidden="true" size={17} />
                  Back to conversations
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <ChatWindow conversation={selectedConversation} />
              </div>
            </section>
          </section>
        </main>
      </div>
    </div>
  );
}
