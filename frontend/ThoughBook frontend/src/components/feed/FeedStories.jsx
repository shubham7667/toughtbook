import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  LoaderCircle,
  Play,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { getApiErrorMessage } from "./apiErrors";
import { API_URL } from "../../api/apiClient";

const STORY_DURATION = 7000;

async function storyRequest(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The stories service returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(data.detail || "The stories request could not be completed.");
  }

  return data;
}

function Avatar({ name, picture, size = "h-12 w-12" }) {
  const initial = name?.trim?.()?.charAt(0)?.toUpperCase() || "?";

  return picture ? (
    <img
      src={picture}
      alt={`${name || "User"}'s profile`}
      className={`${size} rounded-full object-cover`}
    />
  ) : (
    <div
      aria-label={`${name || "User"}'s profile`}
      className={`${size} flex items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700`}
    >
      {initial}
    </div>
  );
}

function formatStoryDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function StoryViewer({ group, isOwnStory, onClose, onViewed, onDeleted }) {
  const [storyIndex, setStoryIndex] = useState(0);
  const [storyDetail, setStoryDetail] = useState(null);
  const [viewers, setViewers] = useState([]);
  const [viewersLoading, setViewersLoading] = useState(isOwnStory);
  const [videoProgress, setVideoProgress] = useState(0);
  const [viewError, setViewError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [viewerListOpen, setViewerListOpen] = useState(false);
  const story = group.stories[storyIndex];
  const storyId = story?.story_id;
  const displayedStory = storyDetail?.story_id === storyId ? storyDetail : story;

  const goToStory = useCallback((index) => {
    if (index >= 0 && index < group.stories.length) {
      setStoryIndex(index);
      setStoryDetail(null);
      setViewers([]);
      setViewError("");
      setDetailError("");
      setDeleteError("");
      setViewerListOpen(false);
      setViewersLoading(isOwnStory);
      setVideoProgress(0);
    }
  }, [group.stories.length, isOwnStory]);

  const goToNextStory = useCallback(() => {
    if (storyIndex < group.stories.length - 1) {
      goToStory(storyIndex + 1);
    } else {
      onClose();
    }
  }, [goToStory, group.stories.length, onClose, storyIndex]);

  useEffect(() => {
    if (!storyId) return undefined;
    let active = true;
    onViewed(storyId);

    storyRequest(`/particular_story/${storyId}`)
      .then((data) => {
        if (active && data.story) setStoryDetail(data.story);
      })
      .catch((error) => {
        if (active) {
          setDetailError(getApiErrorMessage(error, "Unable to load this story."));
        }
      });

    if (isOwnStory) {
      storyRequest(`/story_viewers/${storyId}`)
        .then((data) => {
          if (active) {
            if (!Array.isArray(data.viewers)) {
              throw new Error("The story viewers response was not in the expected format.");
            }
            setViewers(data.viewers);
          }
        })
        .catch((error) => {
          if (active) {
            setViewError(getApiErrorMessage(error, "Unable to load story viewers."));
          }
        })
        .finally(() => {
          if (active) setViewersLoading(false);
        });
    } else {
      storyRequest(`/story_views/${storyId}`, { method: "POST" })
        .catch((error) => {
          if (active) {
            setViewError(getApiErrorMessage(error, "Could not record this story view."));
          }
        });
    }

    return () => {
      active = false;
    };
  }, [isOwnStory, onViewed, storyId]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") goToNextStory();
      if (event.key === "ArrowLeft") goToStory(Math.max(storyIndex - 1, 0));
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goToNextStory, goToStory, onClose, storyIndex]);

  useEffect(() => {
    if (!story || displayedStory.media_type === "video") return undefined;
    const timer = window.setTimeout(goToNextStory, STORY_DURATION);
    return () => window.clearTimeout(timer);
  }, [displayedStory.media_type, goToNextStory, story]);

  const deleteCurrentStory = async () => {
    if (!window.confirm("Delete this story? This can't be undone.")) return;

    setDeleting(true);
    setDeleteError("");
    try {
      await storyRequest(`/delete_story/${storyId}`, { method: "DELETE" });
      onDeleted(storyId);
    } catch (error) {
      setDeleteError(getApiErrorMessage(error, "Unable to delete this story."));
    } finally {
      setDeleting(false);
    }
  };

  if (!story) return null;

  const isVideo = displayedStory.media_type === "video";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${group.userName}'s story`}
      onClick={onClose}
    >
      <div
        className="relative flex h-[min(760px,94dvh)] w-full max-w-[410px] flex-col overflow-hidden rounded-[22px] bg-slate-950 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="absolute inset-x-4 top-3 z-20 flex gap-1.5">
          {group.stories.map((item, index) => (
            <div key={item.story_id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/35">
              <div
                className={`h-full rounded-full bg-white ${
                  index < storyIndex
                    ? "w-full"
                    : index === storyIndex
                      ? isVideo
                        ? ""
                        : "w-0 animate-[story-progress_7s_linear_forwards]"
                      : "w-0"
                }`}
                style={index === storyIndex && isVideo ? { width: `${videoProgress}%` } : undefined}
              />
            </div>
          ))}
        </div>

        <div className="absolute inset-x-4 top-7 z-20 flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar
              name={group.userName}
              picture={group.profilePicture}
              size="h-9 w-9"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{group.userName}</p>
              <p className="text-xs text-white/65">
                {formatStoryDate(displayedStory.created_at)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-black/25 p-2 text-white transition hover:bg-black/50 focus:outline-none focus:ring-2 focus:ring-white/70"
            aria-label="Close story"
          >
            <X size={19} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center">
          {isVideo ? (
            <video
              key={storyId}
              src={displayedStory.media_url}
              className="max-h-full w-full object-contain"
              controls
              autoPlay
              playsInline
              onTimeUpdate={(event) => {
                const { currentTime, duration } = event.currentTarget;
                if (duration) setVideoProgress((currentTime / duration) * 100);
              }}
              onEnded={goToNextStory}
            />
          ) : (
            <img
              key={storyId}
              src={displayedStory.media_url}
              alt={displayedStory.caption || `${group.userName}'s story`}
              className="max-h-full w-full object-contain"
            />
          )}
        </div>

        {(displayedStory.caption || detailError || viewError || deleteError || isOwnStory) && (
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/80 via-black/55 to-transparent px-4 pb-4 pt-12">
            {displayedStory.caption && (
              <p className="mb-3 text-center text-sm font-medium leading-6 text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.8)]">
                {displayedStory.caption}
              </p>
            )}
            {isOwnStory && (
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setViewerListOpen((open) => !open)}
                  aria-expanded={viewerListOpen}
                  className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/25"
                >
                  <Eye size={15} />
                  {viewers.length} {viewers.length === 1 ? "view" : "views"}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={deleteCurrentStory}
                  className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-2 text-xs font-medium text-white transition hover:bg-rose-500/80 disabled:opacity-60"
                >
                  {deleting ? <LoaderCircle size={15} className="animate-spin" /> : <Trash2 size={15} />}
                  Delete
                </button>
              </div>
            )}
            {viewerListOpen && isOwnStory && (
              <div className="mt-3 max-h-32 overflow-y-auto rounded-xl bg-black/45 p-2.5">
                {viewersLoading ? (
                  <p className="text-center text-xs text-white/70">Loading viewers…</p>
                ) : viewers.length ? (
                  <ul className="space-y-2">
                    {viewers.map((viewer) => (
                      <li key={viewer.user_id} className="flex items-center gap-2.5">
                        <Avatar
                          name={viewer.user_name}
                          picture={viewer.user_profile_pic}
                          size="h-7 w-7"
                        />
                        <span className="truncate text-xs text-white">{viewer.user_name}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-center text-xs text-white/70">No views yet</p>
                )}
              </div>
            )}
            {(detailError || viewError || deleteError) && (
              <p className="mt-2 text-center text-xs text-rose-200" role="alert">
                {deleteError || viewError || detailError}
              </p>
            )}
          </div>
        )}

        {storyIndex > 0 && (
          <button
            type="button"
            onClick={() => goToStory(storyIndex - 1)}
            className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/25 p-2 text-white transition hover:bg-black/50"
            aria-label="Previous story"
          >
            <ChevronLeft size={22} />
          </button>
        )}
        {storyIndex < group.stories.length - 1 && (
          <button
            type="button"
            onClick={goToNextStory}
            className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/25 p-2 text-white transition hover:bg-black/50"
            aria-label="Next story"
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>
    </div>
  );
}

function UploadStoryDialog({ file, caption, setCaption, uploading, error, onFileChange, onClose, onUpload }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-story-title"
      onClick={onClose}
    >
      <form
        className="w-full max-w-md rounded-[22px] border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
        onSubmit={onUpload}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="upload-story-title" className="text-lg font-semibold tracking-tight text-slate-950">
              Share a moment
            </h2>
            <p className="mt-1 text-sm text-slate-500">Stories are available for 24 hours.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            aria-label="Close upload dialog"
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <label className="mt-5 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-3 transition hover:border-indigo-200 hover:bg-indigo-50/50">
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-slate-800">{file.name}</span>
            <span className="mt-0.5 block text-xs text-slate-500">Choose a different image or video</span>
          </span>
          <Upload size={17} className="shrink-0 text-indigo-600" />
          <input
            type="file"
            accept="image/*,video/*"
            className="sr-only"
            onChange={onFileChange}
            aria-label="Choose a different image or video"
          />
        </label>

        <label className="mt-4 block">
          <span className="text-xs font-medium text-slate-700">Caption <span className="font-normal text-slate-400">· optional</span></span>
          <textarea
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Add a thought to this moment…"
            className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:ring-4 focus:ring-indigo-50"
          />
        </label>

        {error && <p className="mt-3 text-sm text-rose-600" role="alert">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="rounded-full px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading && <LoaderCircle size={15} className="animate-spin" />}
            {uploading ? "Sharing…" : "Share story"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function FeedStories({ currentUser }) {
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [activeGroup, setActiveGroup] = useState(null);
  const [seenStoryIds, setSeenStoryIds] = useState(() => new Set());
  const [selectedFile, setSelectedFile] = useState(null);
  const [caption, setCaption] = useState("");
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const storiesRef = useRef(null);
  const fileInputRef = useRef(null);
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;
  const currentUserName = currentUser?.USER_NAME || "Your story";
  const currentUserPicture = currentUser?.USER_PROFILE_PIC;

  const loadStories = useCallback(async () => {
    try {
      const data = await storyRequest("/get_user_stories");
      if (!Array.isArray(data.stories)) {
        throw new Error("The stories response was not in the expected format.");
      }
      setStories(data.stories);
      setError("");
      return true;
    } catch (loadError) {
      console.error("Failed to load stories:", loadError);
      setError(getApiErrorMessage(loadError, "Unable to load stories."));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    storyRequest("/get_user_stories")
      .then((data) => {
        if (!Array.isArray(data.stories)) {
          throw new Error("The stories response was not in the expected format.");
        }
        if (active) {
          setStories(data.stories);
          setError("");
        }
      })
      .catch((loadError) => {
        if (active) {
          console.error("Failed to load stories:", loadError);
          setError(getApiErrorMessage(loadError, "Unable to load stories."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleUnfollow = (event) => {
    const unfollowedUserId = String(event.detail?.userId ?? "");
    const ownUserId = currentUserId == null ? null : String(currentUserId);
    if (!unfollowedUserId || unfollowedUserId === ownUserId) return;

    setStories((previous) =>
      previous.filter(
        (story) => String(story.user_id) !== unfollowedUserId,
      ),
    );
    setActiveGroup((current) =>
      current && String(current.userId) === unfollowedUserId ? null : current,
    );
    };

    window.addEventListener("thoughtbook:unfollowed", handleUnfollow);
    return () => window.removeEventListener("thoughtbook:unfollowed", handleUnfollow);
  }, [currentUserId]);

  const groups = useMemo(() => {
    const grouped = new Map();
    stories.forEach((story) => {
      const userId = String(story.user_id);
      if (!grouped.has(userId)) {
        grouped.set(userId, {
          userId,
          userName: story.user_name || "ThoughtBook member",
          profilePicture: story.user_profile_pic,
          stories: [],
        });
      }
      grouped.get(userId).stories.push(story);
    });

    const ownId = currentUserId == null ? null : String(currentUserId);
    if (ownId && !grouped.has(ownId)) {
      grouped.set(ownId, {
        userId: ownId,
        userName: currentUserName,
        profilePicture: currentUserPicture,
        stories: [],
      });
    }

    return Array.from(grouped.values()).sort((first, second) => {
      if (first.userId === ownId) return -1;
      if (second.userId === ownId) return 1;
      return 0;
    });
  }, [stories, currentUserId, currentUserName, currentUserPicture]);

  const markAsSeen = useCallback((storyId) => {
    setSeenStoryIds((previous) => {
      const next = new Set(previous);
      next.add(String(storyId));
      return next;
    });
  }, []);

  const openUploadDialog = () => {
    setUploadError("");
    fileInputRef.current?.click();
  };

  const handleFileSelection = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      setUploadError("Choose an image or video to share.");
      return;
    }
    setSelectedFile(file);
    setCaption("");
    setUploadError("");
    setUploadDialogOpen(true);
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setUploadError("");

    try {
      const formData = new FormData();
      formData.append("media", selectedFile);
      if (caption.trim()) formData.append("caption", caption.trim());
      await storyRequest("/stories/upload", {
        method: "POST",
        body: formData,
      });
      setUploadDialogOpen(false);
      setSelectedFile(null);
      setCaption("");
      await loadStories();
    } catch (uploadFailure) {
      console.error("Failed to upload story:", uploadFailure);
      setUploadError(getApiErrorMessage(uploadFailure, "Unable to upload this story."));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = useCallback((storyId) => {
    setStories((previous) => previous.filter((story) => String(story.story_id) !== String(storyId)));
    setActiveGroup(null);
  }, []);

  const retryStories = () => {
    setLoading(true);
    loadStories();
  };

  return (
    <>
      <section
        id="stories"
        aria-label="Stories"
        className="overflow-hidden rounded-[18px] border border-slate-200/80 bg-white p-3.5 shadow-[0_4px_18px_rgba(30,41,59,0.035)] sm:p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-slate-900">Stories</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">Small moments from your circle</p>
          </div>
          <div className="flex items-center gap-1">
            {currentUserId != null && (
              <button
                type="button"
                onClick={openUploadDialog}
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
              >
                <Plus size={14} />
                <span className="hidden sm:inline">Add story</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => storiesRef.current?.scrollBy({ left: -240, behavior: "smooth" })}
              className="hidden rounded-full border border-slate-200 p-1.5 text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 sm:inline-flex"
              aria-label="Scroll stories left"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => storiesRef.current?.scrollBy({ left: 240, behavior: "smooth" })}
              className="hidden rounded-full border border-slate-200 p-1.5 text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 sm:inline-flex"
              aria-label="Scroll stories right"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex gap-3 overflow-hidden pb-1" aria-label="Loading stories">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="flex w-[60px] shrink-0 flex-col items-center gap-1.5">
                <div className="h-[56px] w-[56px] animate-pulse rounded-full bg-slate-100" />
                <div className="h-2 w-11 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3">
            <p className="text-sm text-rose-700" role="alert">{error}</p>
            <button
              type="button"
              onClick={retryStories}
              className="text-sm font-semibold text-rose-700 hover:text-rose-900"
            >
              Try again
            </button>
          </div>
        ) : (
          <div
            ref={storiesRef}
            className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-1"
          >
            {groups.map((group) => {
              const isOwn = currentUserId != null && String(currentUserId) === group.userId;
              const isSeen =
                group.stories.length > 0 &&
                group.stories.every((story) => seenStoryIds.has(String(story.story_id)));
              const hasStories = group.stories.length > 0;

              return (
                <button
                  type="button"
                  key={group.userId}
                  onClick={() => {
                    if (hasStories) {
                      setActiveGroup({ ...group, isOwn });
                    } else if (isOwn) {
                      openUploadDialog();
                    }
                  }}
                  className="group flex w-[60px] shrink-0 snap-start flex-col items-center gap-1.5 text-center"
                  aria-label={
                    hasStories
                      ? `View ${group.userName}'s ${group.stories.length} ${group.stories.length === 1 ? "story" : "stories"}`
                      : "Add a story"
                  }
                >
                  <span
                    className={`relative flex h-[58px] w-[58px] items-center justify-center rounded-full p-[2px] transition duration-200 group-hover:scale-[1.03] ${
                      isSeen
                        ? "bg-slate-200"
                        : hasStories
                          ? "bg-gradient-to-tr from-indigo-500 via-violet-600 to-indigo-800"
                          : "bg-slate-200"
                    }`}
                  >
                    <span className="flex h-full w-full items-center justify-center rounded-full bg-white p-[2px]">
                      <Avatar
                        name={group.userName}
                        picture={group.profilePicture}
                        size="h-full w-full"
                      />
                    </span>
                    {isOwn && !hasStories && (
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-white shadow-sm">
                        <Plus size={13} strokeWidth={2.5} />
                      </span>
                    )}
                    {hasStories && group.stories[0]?.media_type === "video" && (
                      <span className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white">
                        <Play size={8} fill="currentColor" />
                      </span>
                    )}
                  </span>
                  <span className="w-full truncate text-[10px] font-medium text-slate-600">
                    {isOwn ? "Your story" : group.userName}
                  </span>
                </button>
              );
            })}
            {!groups.length && (
              <p className="px-1 py-2 text-xs text-slate-500">No stories yet. Share a moment to get things started.</p>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={handleFileSelection}
          aria-label="Choose a photo or video for your story"
        />
        {uploadError && !uploadDialogOpen && (
          <p className="mt-2 text-[11px] text-rose-600" role="alert">{uploadError}</p>
        )}
      </section>

      {activeGroup && (
        <StoryViewer
          group={activeGroup}
          isOwnStory={activeGroup.isOwn}
          onClose={() => setActiveGroup(null)}
          onViewed={markAsSeen}
          onDeleted={handleDelete}
        />
      )}
      {uploadDialogOpen && selectedFile && (
        <UploadStoryDialog
          file={selectedFile}
          caption={caption}
          setCaption={setCaption}
          uploading={uploading}
          error={uploadError}
          onFileChange={handleFileSelection}
          onClose={() => {
            if (!uploading) setUploadDialogOpen(false);
          }}
          onUpload={handleUpload}
        />
      )}
    </>
  );
}
