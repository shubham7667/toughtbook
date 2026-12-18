import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  LoaderCircle,
  Trash2,
  UserRound,
} from "lucide-react";
import { Navigate } from "react-router-dom";
import Nav from "./nav";
import LeftSidebar from "./left_sidebar";
import { useAuth } from "../context/AuthContext";
import {
  deleteNotification,
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_RECEIVED_EVENT,
  parseUnreadNotificationCount,
  publishUnreadNotificationCount,
} from "../../api/notificationsApi";

const PAGE_SIZE = 20;

const notificationMessages = {
  new_follower: "started following you.",
  follow_request: "sent you a follow request.",
  follow_accepted: "accepted your follow request.",
  post_like: "liked your post.",
  post_comment: "commented on your post.",
};

function isUnread(notification) {
  return Number(notification.is_read) === 0;
}

function formatRelativeTime(value) {
  const timestampValue =
    typeof value === "string"
      ? value.trim().replace(" ", "T")
      : value;
  const hasTimezone =
    typeof timestampValue === "string" &&
    /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestampValue);
  const timestamp = new Date(
    typeof timestampValue === "string" && !hasTimezone
      ? `${timestampValue}Z`
      : timestampValue,
  ).getTime();
  if (!Number.isFinite(timestamp)) return "Recently";

  const difference = Math.round((timestamp - Date.now()) / 1000);
  if (difference > -60 && difference < 60) return "Just now";

  const units = [
    ["year", 60 * 60 * 24 * 365],
    ["month", 60 * 60 * 24 * 30],
    ["week", 60 * 60 * 24 * 7],
    ["day", 60 * 60 * 24],
    ["hour", 60 * 60],
    ["minute", 60],
  ];
  const relativeTime = new Intl.RelativeTimeFormat(undefined, {
    numeric: "auto",
  });

  for (const [unit, seconds] of units) {
    if (Math.abs(difference) >= seconds) {
      return relativeTime.format(Math.round(difference / seconds), unit);
    }
  }

  return "Just now";
}

function validateNotificationPage(data) {
  if (
    !Array.isArray(data) ||
    data.some((notification) => !notification || notification.notification_id == null)
  ) {
    throw new Error("The notifications response was not in the expected format.");
  }
  return data;
}

function NotificationAvatar({ notification }) {
  const [imageFailed, setImageFailed] = useState(false);

  if (notification.user_profile_pic && !imageFailed) {
    return (
      <img
        src={notification.user_profile_pic}
        alt=""
        onError={() => setImageFailed(true)}
        className="h-11 w-11 shrink-0 rounded-full bg-slate-100 object-cover"
      />
    );
  }

  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
      {notification.user_name ? (
        <span className="text-sm font-semibold">
          {notification.user_name.charAt(0).toUpperCase()}
        </span>
      ) : (
        <UserRound size={19} aria-hidden="true" />
      )}
    </span>
  );
}

function NotificationSkeleton() {
  return (
    <div
      className="flex animate-pulse items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4"
      aria-hidden="true"
    >
      <div className="h-11 w-11 rounded-full bg-slate-100" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-3/4 rounded bg-slate-100" />
        <div className="h-2.5 w-20 rounded bg-slate-100" />
      </div>
    </div>
  );
}

function NotificationCard({
  notification,
  busy,
  deleteDisabled,
  error,
  onMarkRead,
  onDelete,
}) {
  const unread = isUnread(notification);
  const userName = notification.user_name || "Someone";
  const message =
    notificationMessages[notification.notification_type] ||
    "sent you a notification.";

  return (
    <li
      className={`rounded-2xl border p-4 transition-colors sm:px-5 ${
        unread
          ? "border-indigo-100 bg-indigo-50/55"
          : "border-slate-200/80 bg-white"
      }`}
    >
      <div className="flex items-start gap-3">
        <NotificationAvatar notification={notification} />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="break-words text-sm leading-6 text-slate-700">
            <span className="font-semibold text-slate-950">{userName}</span>{" "}
            {message}
          </p>
          <time
            dateTime={notification.created_at || undefined}
            className="mt-1 block text-xs text-slate-500"
          >
            {formatRelativeTime(notification.created_at)}
          </time>
          {error && (
            <p className="mt-2 text-xs text-rose-600" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {unread ? (
            <button
              type="button"
              onClick={() => onMarkRead(notification)}
              disabled={busy}
              aria-label={`Mark ${userName}'s notification as read`}
              title="Mark as read"
              className="rounded-full p-2 text-slate-500 transition hover:bg-white hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-wait disabled:opacity-50"
            >
              {busy ? (
                <LoaderCircle size={17} className="animate-spin" />
              ) : (
                <Check size={17} />
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onDelete(notification)}
            disabled={busy || deleteDisabled}
            aria-label={`Delete ${userName}'s notification`}
            title="Delete notification"
            className="rounded-full p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-200 disabled:cursor-wait disabled:opacity-50"
          >
            {busy ? (
              <LoaderCircle size={17} className="animate-spin" />
            ) : (
              <Trash2 size={16} />
            )}
          </button>
          {unread && (
            <span
              className="ml-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600"
              aria-label="Unread"
              title="Unread"
            />
          )}
        </div>
      </div>
    </li>
  );
}

export default function NotificationsPage() {
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState("");
  const [countError, setCountError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyNotificationIds, setBusyNotificationIds] = useState(() => new Set());
  const [actionErrors, setActionErrors] = useState({});
  const [listRetry, setListRetry] = useState(0);
  const [countRetry, setCountRetry] = useState(0);
  const scrollContainerRef = useRef(null);
  const sentinelRef = useRef(null);
  const nextOffsetRef = useRef(0);
  const unreadCountRef = useRef(0);
  const countRevisionRef = useRef(0);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const busyNotificationIdsRef = useRef(new Set());
  const loadingMoreControllerRef = useRef(null);

  const updateUnreadCount = useCallback((count) => {
    const parsedCount = parseUnreadNotificationCount(count);
    countRevisionRef.current += 1;
    unreadCountRef.current = parsedCount;
    setUnreadCount(parsedCount);
    setCountError("");
    publishUnreadNotificationCount(parsedCount);
  }, []);

  useEffect(() => {
    if (auth?.loading || currentUserId == null) return undefined;
    let active = true;
    const controller = new AbortController();

    getNotifications(PAGE_SIZE, 0, { signal: controller.signal })
      .then((data) => {
        const page = validateNotificationPage(data);
        if (!active) return;

        setNotifications(page);
        nextOffsetRef.current = PAGE_SIZE;
        const moreAvailable = page.length === PAGE_SIZE;
        hasMoreRef.current = moreAvailable;
        setHasMore(moreAvailable);
        setInitialError("");
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          console.error("Failed to load notifications:", error);
          setInitialError(error.message || "Unable to load notifications.");
        }
      })
      .finally(() => {
        if (active) setInitialLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [auth?.loading, currentUserId, listRetry]);

  useEffect(() => {
    const handleNotificationReceived = () => {
      setListRetry((retry) => retry + 1);
      setCountRetry((retry) => retry + 1);
    };

    window.addEventListener(NOTIFICATION_RECEIVED_EVENT, handleNotificationReceived);
    return () => {
      window.removeEventListener(NOTIFICATION_RECEIVED_EVENT, handleNotificationReceived);
    };
  }, []);

  useEffect(() => {
    if (auth?.loading || currentUserId == null) return undefined;
    let active = true;
    const controller = new AbortController();
    const revisionAtStart = countRevisionRef.current;

    getUnreadNotificationCount({ signal: controller.signal })
      .then((data) => {
        const count = parseUnreadNotificationCount(data);
        if (active && revisionAtStart === countRevisionRef.current) {
          updateUnreadCount(count);
        }
      })
      .catch((error) => {
        if (
          active &&
          revisionAtStart === countRevisionRef.current &&
          error.name !== "AbortError"
        ) {
          console.error("Failed to load unread notification count:", error);
          setCountError(error.message || "Unable to load the unread count.");
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [auth?.loading, countRetry, currentUserId, updateUnreadCount]);

  const loadMoreNotifications = useCallback(async () => {
    if (!hasMoreRef.current || loadingMoreRef.current) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreError("");
    const offset = nextOffsetRef.current;
    const controller = new AbortController();
    loadingMoreControllerRef.current = controller;

    try {
      const data = await getNotifications(PAGE_SIZE, offset, {
        signal: controller.signal,
      });
      const page = validateNotificationPage(data);
      setNotifications((current) => {
        const existingIds = new Set(
          current.map((notification) => String(notification.notification_id)),
        );
        const uniquePage = page.filter((notification) => {
          const id = String(notification.notification_id);
          if (existingIds.has(id)) return false;
          existingIds.add(id);
          return true;
        });
        return [...current, ...uniquePage];
      });

      const moreAvailable = page.length === PAGE_SIZE;
      hasMoreRef.current = moreAvailable;
      setHasMore(moreAvailable);
      nextOffsetRef.current = offset + PAGE_SIZE;
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Failed to load more notifications:", error);
        setMoreError(error.message || "Unable to load more notifications.");
      }
    } finally {
      loadingMoreRef.current = false;
      loadingMoreControllerRef.current = null;
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollContainerRef.current;
    if (
      !sentinel ||
      !root ||
      !hasMore ||
      initialLoading ||
      loadingMore ||
      initialError ||
      moreError ||
      typeof IntersectionObserver === "undefined"
    ) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) loadMoreNotifications();
      },
      { root, rootMargin: "220px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    hasMore,
    initialError,
    initialLoading,
    loadMoreNotifications,
    loadingMore,
    moreError,
  ]);

  useEffect(
    () => () => loadingMoreControllerRef.current?.abort(),
    [],
  );

  const beginNotificationAction = (notificationId) => {
    const id = String(notificationId);
    if (busyNotificationIdsRef.current.has(id)) return false;
    const next = new Set(busyNotificationIdsRef.current);
    next.add(id);
    busyNotificationIdsRef.current = next;
    setBusyNotificationIds(next);
    return true;
  };

  const endNotificationAction = (notificationId) => {
    const next = new Set(busyNotificationIdsRef.current);
    next.delete(String(notificationId));
    busyNotificationIdsRef.current = next;
    setBusyNotificationIds(next);
  };

  const handleMarkRead = async (notification) => {
    const id = String(notification.notification_id);
    if (!isUnread(notification) || markingAll || !beginNotificationAction(id)) return;
    setActionErrors((current) => ({ ...current, [id]: "" }));

    try {
      const changedRows = await markNotificationRead(id);
      if (Number(changedRows) === 0) {
        throw new Error("This notification could not be marked as read. Refresh and try again.");
      }
      setNotifications((current) =>
        current.map((item) =>
          String(item.notification_id) === id ? { ...item, is_read: 1 } : item,
        ),
      );
      updateUnreadCount(Math.max(0, unreadCountRef.current - 1));
    } catch (error) {
      console.error("Failed to mark notification as read:", error);
      setActionErrors((current) => ({
        ...current,
        [id]: error.message || "Unable to mark this notification as read.",
      }));
    } finally {
      endNotificationAction(id);
    }
  };

  const handleDelete = async (notification) => {
    const id = String(notification.notification_id);
    if (markingAll || loadingMore || !beginNotificationAction(id)) return;
    setActionErrors((current) => ({ ...current, [id]: "" }));

    try {
      const deletedRows = await deleteNotification(id);
      if (Number(deletedRows) === 0) {
        throw new Error("This notification could not be deleted. Refresh and try again.");
      }
      setNotifications((current) =>
        current.filter((item) => String(item.notification_id) !== id),
      );
      nextOffsetRef.current = Math.max(0, nextOffsetRef.current - 1);
      if (isUnread(notification)) {
        updateUnreadCount(Math.max(0, unreadCountRef.current - 1));
      }
    } catch (error) {
      console.error("Failed to delete notification:", error);
      setActionErrors((current) => ({
        ...current,
        [id]: error.message || "Unable to delete this notification.",
      }));
    } finally {
      endNotificationAction(id);
    }
  };

  const handleMarkAllRead = async () => {
    if (
      unreadCountRef.current === 0 ||
      markingAll ||
      busyNotificationIdsRef.current.size > 0
    ) {
      return;
    }

    setMarkingAll(true);
    setActionErrors({});
    try {
      await markAllNotificationsRead();
      setNotifications((current) =>
        current.map((notification) => ({ ...notification, is_read: 1 })),
      );
      updateUnreadCount(0);
    } catch (error) {
      console.error("Failed to mark all notifications as read:", error);
      setActionErrors((current) => ({
        ...current,
        all: error.message || "Unable to mark all notifications as read.",
      }));
    } finally {
      setMarkingAll(false);
    }
  };

  const retryInitialLoad = () => {
    setInitialLoading(true);
    setInitialError("");
    setListRetry((current) => current + 1);
  };

  const retryUnreadCount = () => {
    setCountError("");
    setCountRetry((current) => current + 1);
  };

  const supportsIntersectionObserver =
    typeof window !== "undefined" && "IntersectionObserver" in window;

  if (!auth?.loading && currentUserId == null) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-dvh bg-[#f7f8fc] text-slate-900">
      <Nav />
      <div className="mx-auto flex h-[calc(100dvh-64px)] max-w-[1600px]">
        <LeftSidebar heightClass="h-full" activeItem="" />
        <main
          ref={scrollContainerRef}
          className="min-w-0 flex-1 overflow-y-auto px-4 pb-8 pt-6 sm:px-7 lg:px-10"
        >
          <div className="mx-auto max-w-[820px]">
            <header className="mb-6 flex flex-col gap-4 border-b border-slate-200/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-indigo-600">
                  Your activity
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
                  Notifications
                </h1>
                <p className="mt-1.5 text-sm text-slate-500">
                  Stay updated with your activity.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      unreadCount > 0 ? "bg-indigo-600" : "bg-emerald-500"
                    }`}
                  />
                  {unreadCount > 0
                    ? `${unreadCount} unread`
                    : "All caught up"}
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    disabled={markingAll || busyNotificationIds.size > 0}
                    className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 disabled:cursor-wait disabled:opacity-60"
                  >
                    {markingAll ? (
                      <LoaderCircle size={14} className="animate-spin" />
                    ) : (
                      <CheckCheck size={14} />
                    )}
                    Mark all as read
                  </button>
                )}
              </div>
            </header>

            {countError && (
              <div
                className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-800"
                role="alert"
              >
                <span>{countError}</span>
                <button
                  type="button"
                  onClick={retryUnreadCount}
                  className="font-semibold underline underline-offset-2"
                >
                  Retry
                </button>
              </div>
            )}

            {actionErrors.all && (
              <p className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
                {actionErrors.all}
              </p>
            )}

            {initialLoading ? (
              <div className="space-y-3" aria-label="Loading notifications">
                {[0, 1, 2, 3].map((item) => (
                  <NotificationSkeleton key={item} />
                ))}
              </div>
            ) : initialError ? (
              <div className="rounded-2xl border border-rose-100 bg-white px-6 py-10 text-center">
                <p className="text-sm text-rose-700" role="alert">{initialError}</p>
                <button
                  type="button"
                  onClick={retryInitialLoad}
                  className="mt-4 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200"
                >
                  Try again
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <Bell size={24} aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  No notifications yet
                </h2>
                <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-500">
                  When someone interacts with you, you&apos;ll see their updates here.
                </p>
              </div>
            ) : (
              <>
                <ul className="space-y-3" aria-label="Notifications">
                  {notifications.map((notification) => {
                    const id = String(notification.notification_id);
                    return (
                      <NotificationCard
                        key={id}
                        notification={notification}
                        busy={markingAll || busyNotificationIds.has(id)}
                        deleteDisabled={loadingMore}
                        error={actionErrors[id]}
                        onMarkRead={handleMarkRead}
                        onDelete={handleDelete}
                      />
                    );
                  })}
                </ul>

                {hasMore && (
                  <div className="mt-4" aria-live="polite">
                    <div ref={sentinelRef} className="h-px" aria-hidden="true" />
                    {loadingMore && (
                      <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
                        <LoaderCircle size={15} className="animate-spin" />
                        Loading more notifications…
                      </div>
                    )}
                    {moreError && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3">
                        <p className="text-sm text-rose-700" role="alert">{moreError}</p>
                        <button
                          type="button"
                          onClick={loadMoreNotifications}
                          className="text-sm font-semibold text-rose-700 hover:text-rose-900"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                    {!supportsIntersectionObserver && !loadingMore && !moreError && (
                      <button
                        type="button"
                        onClick={loadMoreNotifications}
                        className="w-full rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-600 transition hover:border-indigo-200 hover:text-indigo-700"
                      >
                        Load more
                      </button>
                    )}
                  </div>
                )}
                {!hasMore && !loadingMore && (
                  <p className="py-5 text-center text-xs text-slate-400">
                    You&apos;re all caught up.
                  </p>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
