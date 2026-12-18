import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import {
  cancelFollowRequest,
  getSentFollowRequests,
  sendFollowRequest,
  unfollowUser,
} from "../../api/followApi";
import { useFollowSystem } from "./useFollowSystem";

const buttonStyles = {
  follow: "bg-indigo-600 text-white hover:bg-indigo-700 focus:ring-indigo-100",
  requested: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus:ring-slate-100",
  following: "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus:ring-indigo-100",
};

export default function FollowButton({
  userId,
  initialStatus,
  preferInitialStatus = false,
  refreshStatus = false,
  onStatusChange,
  className = "",
}) {
  const {
    statuses,
    loadingStatuses,
    loadFollowStatus,
    setFollowStatus,
  } = useFollowSystem();
  const key = userId == null ? null : String(userId);
  const cachedStatus = key == null ? null : statuses[key];
  const [localStatus, setLocalStatus] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadedStatusKey, setLoadedStatusKey] = useState(null);
  const status =
    localStatus ||
    (preferInitialStatus
      ? initialStatus || cachedStatus
      : cachedStatus || initialStatus);
  const loadingStatus =
    Boolean(key && loadingStatuses[key]) ||
    (!status && !error) ||
    (refreshStatus && key != null && loadedStatusKey !== key);

  useEffect(() => {
    if (
      key == null ||
      initialStatus ||
      (!refreshStatus && cachedStatus) ||
      loadedStatusKey === key
    ) return undefined;
    let active = true;
    loadFollowStatus(key, refreshStatus)
      .catch((loadError) => {
        if (active) setError(loadError.message || "Unable to load follow status.");
      })
      .finally(() => {
        if (active) setLoadedStatusKey(key);
      });

    return () => {
      active = false;
    };
  }, [cachedStatus, initialStatus, key, loadedStatusKey, loadFollowStatus, refreshStatus]);

  const updateStatus = async (nextStatus, successMessage) => {
    setFollowStatus(key, nextStatus, status);
    setLocalStatus(nextStatus);
    setNotice(successMessage);
    if (onStatusChange) await onStatusChange(nextStatus);
  };

  const handleClick = async () => {
    if (processing || loadingStatus || key == null || !status) return;
    setError("");
    setNotice("");

    if (status === "following" && !window.confirm("Unfollow this user?")) return;

    setProcessing(true);
    try {
      if (status === "follow") {
        const result = await sendFollowRequest(key);
        const nextStatus =
          result?.status === "accepted"
            ? "following"
            : result?.status === "pending"
              ? "requested"
              : null;
        if (!nextStatus) {
          throw new Error("The follow response was not in the expected format.");
        }
        await updateStatus(
          nextStatus,
          nextStatus === "following" ? "You are now following this user." : "Follow request sent.",
        );
      } else if (status === "requested") {
        const requests = await getSentFollowRequests();
        if (!Array.isArray(requests)) {
          throw new Error("The sent requests response was not in the expected format.");
        }
        const request = requests.find(
          (item) => String(item.following_id) === key,
        );
        if (!request?.follow_id) {
          throw new Error("Your pending request could not be found. Refresh and try again.");
        }
        await cancelFollowRequest(request.follow_id);
        await updateStatus("follow", "Follow request cancelled.");
      } else if (status === "following") {
        await unfollowUser(key);
        window.dispatchEvent(
          new CustomEvent("thoughtbook:unfollowed", {
            detail: { userId: key },
          }),
        );
        await updateStatus("follow", "You unfollowed this user.");
      } else {
        throw new Error("Unknown follow status.");
      }
    } catch (actionError) {
      console.error("Follow action failed:", actionError);
      setError(actionError.message || "Unable to update follow status.");
    } finally {
      setProcessing(false);
    }
  };

  const retryStatus = () => {
    if (key == null || processing) return;
    setError("");
    loadFollowStatus(key, true).catch((loadError) => {
      setError(loadError.message || "Unable to load follow status.");
    });
  };

  if (key == null) return null;

  const label = processing
    ? "Working…"
    : loadingStatus
      ? "Loading…"
      : !status
        ? "Try again"
      : status === "requested"
        ? "Requested"
        : status === "following"
          ? "Following"
          : "Follow";

  return (
    <div className={`inline-flex flex-col items-start ${className}`}>
      <button
        type="button"
        onClick={status ? handleClick : retryStatus}
        disabled={processing || loadingStatus}
        aria-label={`${label} ${processing ? "" : "user"}`.trim()}
        aria-busy={processing || loadingStatus}
        className={`inline-flex min-w-24 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:opacity-60 ${
          buttonStyles[status] || buttonStyles.follow
        }`}
      >
        {(processing || loadingStatus) && <LoaderCircle size={14} className="animate-spin" />}
        {label}
      </button>
      {(error || notice) && (
        <span
          className={`mt-1.5 max-w-48 text-[11px] leading-4 ${
            error ? "text-rose-600" : "text-emerald-700"
          }`}
          role={error ? "alert" : "status"}
        >
          {error || notice}
        </span>
      )}
    </div>
  );
}
