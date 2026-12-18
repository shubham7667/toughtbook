import { useRef, useState } from "react";
import {
  Bookmark,
  Clock3,
  Heart,
  LoaderCircle,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Share2,
} from "lucide-react";
import { likePost, unlikePost } from "../../api/likeApi";
import { getApiErrorMessage } from "./apiErrors";
import PostComments from "./PostComments";

function Avatar({ name, picture }) {
  return picture ? (
    <img
      src={picture}
      alt={`${name}'s profile`}
      className="h-9 w-9 rounded-full object-cover"
    />
  ) : (
    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700">
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

function formatTime(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const elapsed = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function getLikedState(value) {
  if (value === true || value === 1 || value === "1") return true;
  if (value === false || value === 0 || value === "0") return false;
  return null;
}

export default function FeedPostCard({
  post,
  currentUser,
  onLikeRequestStart,
  onLikeCountChange,
}) {
  const [liked, setLiked] = useState(() => getLikedState(post.liked_by_me));
  const [localLikeCount, setLocalLikeCount] = useState(() => {
    const rawValue = post.like_count ?? post.likes_count;
    const value = rawValue == null ? Number.NaN : Number(rawValue);
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  });
  const [likeLoading, setLikeLoading] = useState(false);
  const [likeError, setLikeError] = useState("");
  const likeRequestInFlight = useRef(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [commentsExpanded, setCommentsExpanded] = useState(false);
  const [commentCount, setCommentCount] = useState(
    () => post.comments_count ?? post.comment_count,
  );
  const [shareMessage, setShareMessage] = useState("");

  const thought = post.thought || post.caption || post.content || "";
  const userName =
    post.user_name ||
    post.USER_NAME ||
    currentUser?.USER_NAME ||
    "ThoughtBook member";
  const profilePicture =
    post.user_profile_pic ||
    post.USER_PROFILE_PIC ||
    currentUser?.USER_PROFILE_PIC;
  const timestamp = formatTime(post.created_at || post.createdAt);
  const location = post.location || post.place;
  const mediaUrl = post.media_url || post.image_url || post.video_url;
  const isVideo =
    post.media_type === "video" ||
    Boolean(post.video_url) ||
    /\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl || "");
  const postLikeCount = Number(post.like_count ?? post.likes_count);
  const likeCount =
    Number.isSafeInteger(postLikeCount) && postLikeCount >= 0
      ? postLikeCount
      : localLikeCount;
  const commentsCount = commentCount;

  const toggleLike = async () => {
    if (
      liked === null ||
      likeRequestInFlight.current ||
      post.post_id == null
    ) {
      return;
    }

    const nextLiked = !liked;
    const requestRevision = onLikeRequestStart?.(post.post_id);
    likeRequestInFlight.current = true;
    setLikeLoading(true);
    setLikeError("");

    try {
      const response = nextLiked
        ? await likePost(post.post_id)
        : await unlikePost(post.post_id);
      const nextLikeCount = Number(response?.like_count);

      setLiked(nextLiked);
      if (Number.isSafeInteger(nextLikeCount) && nextLikeCount >= 0) {
        if (onLikeCountChange) {
          onLikeCountChange(post.post_id, nextLikeCount, requestRevision);
        } else {
          setLocalLikeCount(nextLikeCount);
        }
      } else {
        setLocalLikeCount(null);
        setLikeError("Your like was updated, but its count could not be loaded.");
      }
    } catch (error) {
      setLikeError(getApiErrorMessage(error, "Unable to update your like."));
    } finally {
      likeRequestInFlight.current = false;
      setLikeLoading(false);
    }
  };

  const sharePost = async () => {
    setShareMessage("");
    try {
      if (navigator.share) {
        await navigator.share({ title: userName, text: thought });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(thought);
        setShareMessage("Thought copied to clipboard.");
      } else {
        throw new Error("Sharing is not supported in this browser.");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        setShareMessage(error.message || "Unable to share this thought.");
      }
    }
  };

  return (
    <article className="overflow-hidden rounded-[18px] border border-slate-200/80 bg-white shadow-[0_4px_18px_rgba(30,41,59,0.035)] transition duration-200 hover:shadow-[0_8px_24px_rgba(30,41,59,0.07)]">
      <header className="flex items-center gap-2.5 px-3.5 pb-2.5 pt-3.5 sm:px-4">
        <Avatar name={userName} picture={profilePicture} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h3 className="truncate text-[13px] font-semibold text-slate-900">
              {userName}
            </h3>
            {timestamp ? (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400"
                  title={new Date(post.created_at || post.createdAt).toLocaleString()}
                >
                  <Clock3 size={12} />
                  {timestamp}
                </span>
              </>
            ) : (
              <span className="text-[11px] text-slate-400">Thought</span>
            )}
          </div>
          {location && (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
              <MapPin size={12} />
              {location}
            </p>
          )}
        </div>
        <button
          type="button"
          className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          aria-label="More post options"
          title="More options"
        >
          <MoreHorizontal size={17} />
        </button>
      </header>

      {thought && (
        <div className="px-3.5 pb-3.5 sm:px-4">
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
            {thought}
          </p>
        </div>
      )}

      {mediaUrl && (
        <div className="flex max-h-[620px] items-center justify-center overflow-hidden bg-slate-950">
          {isVideo ? (
            <video
              src={mediaUrl}
              className="max-h-[620px] w-full object-contain"
              controls
              playsInline
            />
          ) : (
            <img
              src={mediaUrl}
              alt={thought ? `Image shared by ${userName}` : `Post shared by ${userName}`}
              className="max-h-[620px] w-full object-contain"
              loading="lazy"
            />
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-1 border-t border-slate-100 px-2.5 py-1.5 sm:px-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleLike}
            disabled={liked === null || likeLoading || post.post_id == null}
            aria-pressed={liked === null ? undefined : liked}
            aria-label={
              liked === null
                ? "Like status unavailable; refresh the page"
                : `${liked ? "Unlike" : "Like"} thought; ${likeCount ?? "unknown"} likes`
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 ${
              liked ? "text-rose-600" : "text-slate-500 hover:text-rose-600"
            }`}
          >
            {likeLoading ? (
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Heart
                size={16}
                fill={liked ? "currentColor" : "none"}
                className={liked ? "animate-[pulse_0.25s_ease-out]" : ""}
                aria-hidden="true"
              />
            )}
            <span aria-label={`${likeCount ?? "Unknown"} likes`}>
              {likeCount ?? "—"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCommentsExpanded((current) => !current)}
            aria-expanded={commentsExpanded}
            aria-controls={`post-comments-${post.post_id}`}
            aria-label={`${commentsExpanded ? "Hide" : "Show"} comments${
              commentsCount != null ? ` (${commentsCount})` : ""
            }`}
            disabled={post.post_id == null}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600"
          >
            <MessageCircle size={16} aria-hidden="true" />
            {commentsCount != null && (
              <span aria-label={`${commentsCount} comments`}>{commentsCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={sharePost}
            aria-label="Share thought"
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600"
          >
            <Share2 size={15} aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => setBookmarked((current) => !current)}
          aria-pressed={bookmarked}
          aria-label={bookmarked ? "Remove bookmark" : "Bookmark thought"}
          className={`rounded-full p-1.5 transition hover:bg-amber-50 ${
            bookmarked ? "text-amber-600" : "text-slate-400 hover:text-amber-600"
          }`}
        >
          <Bookmark size={16} fill={bookmarked ? "currentColor" : "none"} />
        </button>
      </div>

      <div id={`post-comments-${post.post_id}`}>
        <PostComments
          postId={post.post_id}
          expanded={commentsExpanded}
          initialCount={commentsCount}
          onCountChange={setCommentCount}
        />
      </div>

      {(likeError ||
        (liked === null && post.post_id != null) ||
        shareMessage) && (
        <div
          className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] text-slate-500"
          aria-live="polite"
        >
          {likeError && <p className="text-rose-700" role="alert">{likeError}</p>}
          {liked === null && post.post_id != null && (
            <p className={likeError ? "mt-1" : ""}>
              Like status is unavailable. Refresh to try again.
            </p>
          )}
          {shareMessage && (
            <p className={likeError || liked === null ? "mt-1" : ""}>
              {shareMessage}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
