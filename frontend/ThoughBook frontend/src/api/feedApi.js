import { apiRequest } from "./apiClient";

export async function getFriendsFeed(options = {}) {
  const posts = await apiRequest("/feed", options);
  if (!Array.isArray(posts)) {
    throw new Error("The Friends Feed response was not in the expected format.");
  }

  return [...posts].sort(
    (first, second) => Number(second.post_id) - Number(first.post_id),
  );
}
