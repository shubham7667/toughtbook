import {
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { getFollowStatus, getUserFollowCounts } from "../../api/followApi";
import { useAuth } from "../context/AuthContext";
import FollowContext from "./followContextValue";

function normalizeStatus(data) {
  const status = typeof data === "string" ? data : data?.status;
  if (!["follow", "requested", "following"].includes(status)) {
    throw new Error("The follow status response was not in the expected format.");
  }
  return status;
}

function normalizeCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count) || count < 0) {
    throw new Error("The follow count response was not in the expected format.");
  }
  return count;
}

export function FollowProvider({ children }) {
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id ?? null;
  const [statuses, setStatuses] = useState({});
  const [loadingStatuses, setLoadingStatuses] = useState({});
  const [counts, setCounts] = useState({});
  const [loadingCounts, setLoadingCounts] = useState({});
  const statusCache = useRef(new Map());
  const countCache = useRef(new Map());
  const statusRequests = useRef(new Map());
  const countRequests = useRef(new Map());

  const setCachedCount = useCallback((userId, nextCounts) => {
    const key = String(userId);
    countCache.current.set(key, nextCounts);
    setCounts((current) => ({ ...current, [key]: nextCounts }));
  }, []);

  const adjustCachedCount = useCallback((userId, field, amount) => {
    if (userId == null) return;
    const key = String(userId);
    const current = countCache.current.get(key);
    if (!current) return;
    setCachedCount(key, {
      ...current,
      [field]: Math.max(0, current[field] + amount),
    });
  }, [setCachedCount]);

  const setFollowStatus = useCallback((userId, nextStatus, previousStatus) => {
    if (userId == null) return;
    const key = String(userId);
    const previous = previousStatus ?? statusCache.current.get(key);
    statusCache.current.set(key, nextStatus);
    setStatuses((current) => ({ ...current, [key]: nextStatus }));

    const followingDelta =
      Number(nextStatus === "following") - Number(previous === "following");
    if (followingDelta !== 0) {
      adjustCachedCount(key, "followers", followingDelta);
      adjustCachedCount(currentUserId, "following", followingDelta);
    }
  }, [adjustCachedCount, currentUserId]);

  const loadFollowStatus = useCallback((userId, force = false) => {
    const key = String(userId);
    if (!force && statusCache.current.has(key)) {
      return Promise.resolve(statusCache.current.get(key));
    }
    if (statusRequests.current.has(key)) return statusRequests.current.get(key);

    setLoadingStatuses((current) => ({ ...current, [key]: true }));
    const request = getFollowStatus(userId)
      .then((data) => {
        const status = normalizeStatus(data);
        statusCache.current.set(key, status);
        setStatuses((current) => ({ ...current, [key]: status }));
        return status;
      })
      .finally(() => {
        statusRequests.current.delete(key);
        setLoadingStatuses((current) => ({ ...current, [key]: false }));
      });
    statusRequests.current.set(key, request);
    return request;
  }, []);

  const loadFollowCounts = useCallback((userId, force = false) => {
    const key = String(userId);
    if (!force && countCache.current.has(key)) {
      return Promise.resolve(countCache.current.get(key));
    }
    if (countRequests.current.has(key)) return countRequests.current.get(key);

    setLoadingCounts((current) => ({ ...current, [key]: true }));
    const request = getUserFollowCounts(userId)
      .then(([followers, following]) => {
        const nextCounts = {
          followers: normalizeCount(followers),
          following: normalizeCount(following),
        };
        setCachedCount(key, nextCounts);
        return nextCounts;
      })
      .finally(() => {
        countRequests.current.delete(key);
        setLoadingCounts((current) => ({ ...current, [key]: false }));
      });
    countRequests.current.set(key, request);
    return request;
  }, [setCachedCount]);

  const refreshFollowCounts = useCallback(
    (userId) => loadFollowCounts(userId, true),
    [loadFollowCounts],
  );

  const value = useMemo(() => ({
    statuses,
    loadingStatuses,
    counts,
    loadingCounts,
    currentUserId,
    setFollowStatus,
    loadFollowStatus,
    loadFollowCounts,
    refreshFollowCounts,
  }), [
    statuses,
    loadingStatuses,
    counts,
    loadingCounts,
    currentUserId,
    setFollowStatus,
    loadFollowStatus,
    loadFollowCounts,
    refreshFollowCounts,
  ]);

  return <FollowContext.Provider value={value}>{children}</FollowContext.Provider>;
}
