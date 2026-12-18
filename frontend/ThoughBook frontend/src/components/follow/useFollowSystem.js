import { useContext, useEffect, useState } from "react";
import FollowContext from "./followContextValue";

export function useFollowSystem() {
  const context = useContext(FollowContext);
  if (!context) {
    throw new Error("useFollowSystem must be used within a FollowProvider.");
  }
  return context;
}

export function useFollowCounts(userId) {
  const { counts, loadingCounts, loadFollowCounts } = useFollowSystem();
  const key = userId == null ? null : String(userId);
  const count = key ? counts[key] : null;
  const isLoading = key ? Boolean(loadingCounts[key]) : false;
  const [loadError, setLoadError] = useState({ key: null, message: "" });

  useEffect(() => {
    if (key == null || count || isLoading || loadError.key === key) {
      return undefined;
    }

    let active = true;
    loadFollowCounts(key).catch((error) => {
      if (active) {
        setLoadError({
          key,
          message: error.message || "Unable to load follow counts.",
        });
      }
    });

    return () => {
      active = false;
    };
  }, [count, isLoading, key, loadError.key, loadFollowCounts]);

  return {
    counts: count,
    loading: isLoading,
    error: loadError.key === key ? loadError.message : "",
  };
}
