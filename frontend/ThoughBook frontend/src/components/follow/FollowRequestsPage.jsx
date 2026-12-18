import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Check, LoaderCircle, UserRound, X } from "lucide-react";
import {
  acceptFollowRequest,
  cancelFollowRequest,
  getPendingFollowRequests,
  getSentFollowRequests,
  rejectFollowRequest,
} from "../../api/followApi";
import { NOTIFICATION_RECEIVED_EVENT } from "../../api/notificationsApi";
import { useAuth } from "../context/AuthContext";
import { useFollowSystem } from "./useFollowSystem";
import Nav from "../pages/nav";
import LeftSidebar from "../pages/left_sidebar";

function RequestAvatar({ picture }) {
  return picture ? (
    <img src={picture} alt="" className="h-11 w-11 rounded-full object-cover" />
  ) : (
    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
      <UserRound size={19} />
    </span>
  );
}

function RequestSkeleton() {
  return (
    <div className="flex animate-pulse items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="h-11 w-11 rounded-full bg-slate-100" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-32 rounded bg-slate-100" />
        <div className="h-2.5 w-20 rounded bg-slate-100" />
      </div>
    </div>
  );
}

export default function FollowRequestsPage() {
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;
  const { refreshFollowCounts, setFollowStatus } = useFollowSystem();
  const [activeTab, setActiveTab] = useState("received");
  const [reloadIndex, setReloadIndex] = useState(0);
  const [loadResult, setLoadResult] = useState({
    key: null,
    requests: [],
    error: "",
  });
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [processingId, setProcessingId] = useState(null);
  const loadKey = `${activeTab}:${reloadIndex}`;
  const loading = loadResult.key !== loadKey;
  const requests = loading ? [] : loadResult.requests;
  const error = actionError || (loading ? "" : loadResult.error);

  useEffect(() => {
    if (auth?.loading || currentUserId == null) return undefined;
    let active = true;
    const fetchRequests = activeTab === "received"
      ? getPendingFollowRequests
      : getSentFollowRequests;
    fetchRequests()
      .then((data) => {
        if (!Array.isArray(data)) {
          throw new Error("The follow requests response was not in the expected format.");
        }
        if (active) setLoadResult({ key: loadKey, requests: data, error: "" });
      })
      .catch((loadError) => {
        console.error("Failed to load follow requests:", loadError);
        if (active) {
          setLoadResult({
            key: loadKey,
            requests: [],
            error: loadError.message || "Unable to load follow requests.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [activeTab, auth?.loading, currentUserId, loadKey]);

  useEffect(() => {
    const handleNotificationReceived = () => {
      setReloadIndex((current) => current + 1);
    };

    window.addEventListener(NOTIFICATION_RECEIVED_EVENT, handleNotificationReceived);
    return () => {
      window.removeEventListener(NOTIFICATION_RECEIVED_EVENT, handleNotificationReceived);
    };
  }, []);

  const processIncoming = async (request, action) => {
    setProcessingId(request.follow_id);
    setActionError("");
    setSuccess("");
    try {
      if (action === "accept") {
        await acceptFollowRequest(request.follow_id);
      } else {
        await rejectFollowRequest(request.follow_id);
      }
      setLoadResult((current) => ({
        ...current,
        requests: current.requests.filter(
          (item) => item.follow_id !== request.follow_id,
        ),
      }));
      setSuccess(
        action === "accept" ? "Follow request accepted." : "Follow request rejected.",
      );

      if (action === "accept" && currentUserId != null) {
        try {
          await refreshFollowCounts(currentUserId);
        } catch (refreshError) {
          console.error("Accepted request, but could not refresh counts:", refreshError);
          setActionError("Request accepted, but follower counts could not be refreshed.");
        }
      }
    } catch (actionError) {
      console.error(`Failed to ${action} follow request:`, actionError);
      setActionError(actionError.message || `Unable to ${action} this request.`);
    } finally {
      setProcessingId(null);
    }
  };

  const cancelRequest = async (request) => {
    setProcessingId(request.follow_id);
    setActionError("");
    setSuccess("");
    try {
      await cancelFollowRequest(request.follow_id);
      setLoadResult((current) => ({
        ...current,
        requests: current.requests.filter(
          (item) => item.follow_id !== request.follow_id,
        ),
      }));
      setFollowStatus(request.following_id, "follow", "requested");
      setSuccess("Follow request cancelled.");
    } catch (actionError) {
      console.error("Failed to cancel follow request:", actionError);
      setActionError(actionError.message || "Unable to cancel this request.");
    } finally {
      setProcessingId(null);
    }
  };

  const isReceived = activeTab === "received";

  if (!auth?.loading && currentUserId == null) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-dvh bg-[#f7f8fc] text-slate-900">
      <Nav />
      <div className="mx-auto flex h-[calc(100dvh-64px)] max-w-[1600px]">
        <LeftSidebar heightClass="h-full" activeItem="Follow requests" />
        <main className="min-w-0 flex-1 overflow-y-auto px-4 pb-8 pt-6 sm:px-7">
          <section className="mx-auto max-w-[760px]">
            <header className="mb-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-indigo-600">
                Your circle
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
                Follow requests
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Manage people who want to connect with you.
              </p>
            </header>

            <div className="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Follow requests">
              {[
                ["received", "Received"],
                ["sent", "Sent"],
              ].map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => {
                    setActiveTab(tab);
                    setSuccess("");
                    setActionError("");
                  }}
                  className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    activeTab === tab
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
                {error}
                {!actionError && !loading && (
                  <button
                    type="button"
                    onClick={() => setReloadIndex((current) => current + 1)}
                    className="ml-2 font-semibold underline underline-offset-2"
                  >
                    Try again
                  </button>
                )}
              </div>
            )}
            {success && (
              <p className="mb-4 text-sm font-medium text-emerald-700" role="status">
                {success}
              </p>
            )}

            <div className="space-y-3">
              {loading ? (
                <>
                  <RequestSkeleton />
                  <RequestSkeleton />
                  <RequestSkeleton />
                </>
              ) : error && requests.length === 0 ? null : requests.length ? (
                requests.map((request) => {
                  const personId = isReceived
                    ? request.follower_id
                    : request.following_id;
                  const name =
                    request.user_name || request.USER_NAME || "ThoughtBook member";
                  const picture =
                    request.user_profile_pic || request.USER_PROFILE_PIC;
                  const busy = processingId === request.follow_id;

                  return (
                    <article
                      key={request.follow_id}
                      className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_3px_14px_rgba(30,41,59,0.03)] sm:flex-row sm:items-center"
                    >
                      <Link
                        to={`/profile/${encodeURIComponent(personId)}`}
                        className="flex min-w-0 flex-1 items-center gap-3"
                      >
                        <RequestAvatar picture={picture} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-900">{name}</span>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            {isReceived ? "Wants to follow you" : "Requested to follow"}
                          </span>
                        </span>
                      </Link>
                      {isReceived ? (
                        <div className="flex items-center gap-2 sm:justify-end">
                          <button
                            type="button"
                            onClick={() => processIncoming(request, "reject")}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
                          >
                            {busy ? <LoaderCircle size={14} className="animate-spin" /> : <X size={14} />}
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => processIncoming(request, "accept")}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                          >
                            {busy ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}
                            Accept
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 sm:justify-end">
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                            Requested
                          </span>
                          <button
                            type="button"
                            onClick={() => cancelRequest(request)}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60"
                          >
                            {busy && <LoaderCircle size={14} className="animate-spin" />}
                            Cancel request
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                    <UserRound size={20} />
                  </span>
                  <h2 className="mt-3 text-sm font-semibold text-slate-800">
                    {isReceived ? "No new requests" : "No pending requests"}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {isReceived
                      ? "New follow requests will appear here."
                      : "Requests you send to private profiles will appear here."}
                  </p>
                </div>
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
