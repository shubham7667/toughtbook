import { Archive, ArchiveRestore, Volume2, VolumeX } from "lucide-react";
import { useState } from "react";

function ConversationAvatar({ userName, profilePicture }) {
  const [imageFailed, setImageFailed] = useState(false);
  const validProfilePicture =
    typeof profilePicture === "string" && profilePicture.trim();

  return (
    <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
      {userName.charAt(0).toUpperCase() || "?"}
      {validProfilePicture && !imageFailed && (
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

function isEnabled(value) {
  return value === true || Number(value) === 1;
}

function formatTimestamp(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getPreview(conversation) {
  if (conversation.deleted_at != null) return "Message deleted";
  if (conversation.created_at == null) return "No messages yet";
  return conversation.message_text ?? "";
}

export default function ConversationListItem({
  conversation,
  selected,
  onSelect,
  onAction,
  actionPending,
}) {
  const userName = conversation.user_name?.trim() || "Unknown user";
  const profilePicture = conversation.user_profile_pic;
  const unreadCount = Number(conversation.unread_messages);
  const hasUnreadMessages =
    Number.isFinite(unreadCount) && unreadCount > 0;
  const archived = isEnabled(conversation.is_archived);
  const muted = isEnabled(conversation.is_muted);
  const timestamp = formatTimestamp(conversation.created_at);

  return (
    <div
      className={`flex items-center gap-1 ${
        selected ? "bg-indigo-50/80" : "bg-white hover:bg-slate-50"
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect?.(conversation)}
        aria-pressed={selected}
        className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
      >
        <ConversationAvatar
          key={String(profilePicture ?? "")}
          userName={userName}
          profilePicture={profilePicture}
        />

        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold text-slate-900">
              {userName}
            </span>
            {timestamp && (
              <time className="shrink-0 text-[11px] text-slate-400">
                {timestamp}
              </time>
            )}
          </span>

          <span className="mt-1 flex items-center justify-between gap-2">
            <span className="truncate text-sm text-slate-500">
              {getPreview(conversation)}
            </span>
            {hasUnreadMessages && (
              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-semibold text-white">
                {unreadCount}
              </span>
            )}
          </span>

          {(archived || muted) && (
            <span className="mt-1.5 flex gap-1.5">
              {archived && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                  Archived
                </span>
              )}
              {muted && (
                <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700">
                  Muted
                </span>
              )}
            </span>
          )}
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-0.5 pr-2">
        <button
          type="button"
          onClick={() =>
            onAction?.(conversation, archived ? "unarchive" : "archive")
          }
          disabled={actionPending}
          aria-label={`${archived ? "Unarchive" : "Archive"} conversation with ${userName}`}
          title={archived ? "Unarchive conversation" : "Archive conversation"}
          className="rounded-md p-2 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:cursor-wait disabled:opacity-50"
        >
          {archived ? (
            <ArchiveRestore aria-hidden="true" size={16} />
          ) : (
            <Archive aria-hidden="true" size={16} />
          )}
        </button>
        <button
          type="button"
          onClick={() => onAction?.(conversation, muted ? "unmute" : "mute")}
          disabled={actionPending}
          aria-label={`${muted ? "Unmute" : "Mute"} conversation with ${userName}`}
          title={muted ? "Unmute conversation" : "Mute conversation"}
          className="rounded-md p-2 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:cursor-wait disabled:opacity-50"
        >
          {muted ? (
            <Volume2 aria-hidden="true" size={16} />
          ) : (
            <VolumeX aria-hidden="true" size={16} />
          )}
        </button>
      </div>
    </div>
  );
}
