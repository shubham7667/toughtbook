import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Send, Trash2 } from "lucide-react";
import {
  COMMENT_CREATED_EVENT,
  COMMENT_DELETED_EVENT,
  createComment,
  deleteComment,
  getComments,
} from "../../api/commentApi";
import { getApiErrorMessage } from "./apiErrors";
import { useAuth } from "../context/AuthContext";

function getUserId(user) {
  return user?.USER_ID ?? user?.user_id ?? user?.id;
}

function getDisplayName(user) {
  return user?.user_name ?? user?.USER_NAME ?? "ThoughtBook member";
}

function mergeComments(existing, incoming) {
  const byId = new Map();
  for (const comment of existing) {
    if (comment?.id != null) byId.set(String(comment.id), comment);
  }
  for (const comment of incoming) {
    if (comment?.id != null) byId.set(String(comment.id), comment);
  }
  return [...byId.values()];
}

function formatCommentTime(value) {
  if (!value) return "Just now";
  const timestampValue =
    typeof value === "string" ? value.trim().replace(" ", "T") : value;
  const hasTimezone =
    typeof timestampValue === "string" &&
    /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestampValue);
  const date = new Date(
    typeof timestampValue === "string" && !hasTimezone
      ? `${timestampValue}Z`
      : timestampValue,
  );
  return Number.isNaN(date.getTime())
    ? "Just now"
    : date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
}

export default function PostComments({
  postId,
  expanded,
  initialCount,
  onCountChange,
}) {
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = getUserId(currentUser);
  const [comments, setComments] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const deletedIds = useRef(new Set());
  const loadedRef = useRef(false);
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);
  const postKey = String(postId);

  const loadComments = useCallback(async () => {
    if (postId == null || loadedRef.current || loadingRef.current) return;

    loadingRef.current = true;
    setLoading(true);
    setLoadError("");
    try {
      const fetchedComments = await getComments(postId);
      if (!mountedRef.current) return;
      const visibleComments = fetchedComments.filter(
        (comment) => !deletedIds.current.has(String(comment.id)),
      );
      setComments((current) => mergeComments(visibleComments, current));
      loadedRef.current = true;
      setLoaded(true);
    } catch (error) {
      if (mountedRef.current) {
        setLoadError(getApiErrorMessage(error, "Unable to load comments."));
      }
    } finally {
      loadingRef.current = false;
      if (mountedRef.current) setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (expanded) loadComments();
  }, [expanded, loadComments]);

  useEffect(() => {
    if (loaded) onCountChange?.(comments.length);
  }, [comments.length, loaded, onCountChange]);

  useEffect(() => {
    const handleCommentCreated = (event) => {
      const { post_id: eventPostId, comment } = event.detail ?? {};
      if (
        String(eventPostId) !== postKey ||
        comment?.id == null ||
        deletedIds.current.has(String(comment.id))
      ) {
        return;
      }
      setComments((current) => mergeComments(current, [comment]));
    };
    const handleCommentDeleted = (event) => {
      const { post_id: eventPostId, comment_id: commentId } = event.detail ?? {};
      if (String(eventPostId) !== postKey || commentId == null) return;

      deletedIds.current.add(String(commentId));
      setComments((current) =>
        current.filter((comment) => String(comment.id) !== String(commentId)),
      );
    };

    window.addEventListener(COMMENT_CREATED_EVENT, handleCommentCreated);
    window.addEventListener(COMMENT_DELETED_EVENT, handleCommentDeleted);
    return () => {
      window.removeEventListener(COMMENT_CREATED_EVENT, handleCommentCreated);
      window.removeEventListener(COMMENT_DELETED_EVENT, handleCommentDeleted);
    };
  }, [postKey]);

  const submit = async (event) => {
    event.preventDefault();
    const commentText = draft.trim();
    if (!commentText || commentText.length > 500 || submitting) return;

    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await createComment(postId, commentText);
      const commentId = response?.comment_id;
      if (commentId != null) {
        const optimisticComment = {
          id: commentId,
          comment: commentText,
          user_id: currentUserId,
          user_name: getDisplayName(currentUser),
          user_profile_pic:
            currentUser?.user_profile_pic ?? currentUser?.USER_PROFILE_PIC,
          created_at: new Date().toISOString(),
        };
        setComments((current) =>
          current.some((comment) => String(comment.id) === String(commentId))
            ? current
            : [...current, optimisticComment],
        );
      } else {
        await loadComments();
      }
      setDraft("");
    } catch (error) {
      setSubmitError(getApiErrorMessage(error, "Unable to submit your comment."));
    } finally {
      setSubmitting(false);
    }
  };

  const removeComment = async (commentId) => {
    setDeletingId(commentId);
    setSubmitError("");
    try {
      await deleteComment(commentId);
      deletedIds.current.add(String(commentId));
      setComments((current) =>
        current.filter((comment) => String(comment.id) !== String(commentId)),
      );
    } catch (error) {
      setSubmitError(getApiErrorMessage(error, "Unable to delete this comment."));
    } finally {
      setDeletingId(null);
    }
  };

  const shownCount = loaded ? comments.length : initialCount;

  return (
    <section
      aria-label="Comments"
      hidden={!expanded}
      className="border-t border-slate-100 bg-slate-50/50 px-3.5 py-3.5 sm:px-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-xs font-semibold text-slate-700">Comments</h4>
        {shownCount != null && (
          <span className="text-[11px] text-slate-400">
            {shownCount} {Number(shownCount) === 1 ? "comment" : "comments"}
          </span>
        )}
      </div>

      {loading && (
        <p className="flex items-center gap-2 py-2 text-xs text-slate-500" role="status">
          <LoaderCircle size={14} className="animate-spin" />
          Loading comments…
        </p>
      )}
      {loadError && (
        <div className="mb-3 rounded-xl border border-rose-100 bg-white px-3 py-2.5">
          <p className="text-xs text-rose-700" role="alert">{loadError}</p>
          <button
            type="button"
            onClick={loadComments}
            className="mt-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            Try again
          </button>
        </div>
      )}

      {loaded && !comments.length && !loadError && (
        <p className="py-2 text-xs text-slate-500">No comments yet. Start the conversation.</p>
      )}

      {comments.length > 0 && (
        <ul className="mb-3 max-h-72 space-y-3 overflow-y-auto">
          {comments.map((comment) => {
            const name = comment.user_name || "ThoughtBook member";
            const isOwner =
              currentUserId != null &&
              String(comment.user_id) === String(currentUserId);
            return (
              <li key={comment.id} className="flex items-start gap-2.5">
                {comment.user_profile_pic ? (
                  <img
                    src={comment.user_profile_pic}
                    alt={`${name}'s profile`}
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700"
                  >
                    {name.charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1 rounded-xl bg-white px-3 py-2">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-xs font-semibold text-slate-800">{name}</span>
                    <time
                      className="text-[10px] text-slate-400"
                      dateTime={comment.created_at || undefined}
                    >
                      {formatCommentTime(comment.created_at)}
                    </time>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-slate-600">
                    {comment.comment}
                  </p>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => removeComment(comment.id)}
                    disabled={deletingId != null}
                    aria-label="Delete comment"
                    title="Delete comment"
                    className="rounded-full p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  >
                    {String(deletingId) === String(comment.id) ? (
                      <LoaderCircle size={14} className="animate-spin" />
                    ) : (
                      <Trash2 size={14} />
                    )}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={submit} className="space-y-2">
        <label htmlFor={`comment-input-${postKey}`} className="sr-only">
          Write a comment
        </label>
        <textarea
          id={`comment-input-${postKey}`}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setSubmitError("");
          }}
          maxLength={500}
          rows={2}
          placeholder="Write a comment…"
          className="h-20 w-full resize-none overflow-y-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:ring-4 focus:ring-indigo-50"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] text-slate-400">{draft.length}/500</span>
          <button
            type="submit"
            disabled={!draft.trim() || draft.length > 500 || submitting}
            className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <LoaderCircle size={13} className="animate-spin" />
            ) : (
              <Send size={13} />
            )}
            {submitting ? "Sending…" : "Submit"}
          </button>
        </div>
        {submitError && <p className="text-xs text-rose-700" role="alert">{submitError}</p>}
      </form>
    </section>
  );
}
