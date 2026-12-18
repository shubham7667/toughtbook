import { apiRequest } from "./apiClient";

export const LIKE_UPDATED_EVENT = "thoughtbook:like-updated";

export function likePost(postId, options = {}) {
  return apiRequest(`/likes/${encodeURIComponent(postId)}`, {
    ...options,
    method: "POST",
  });
}

export function unlikePost(postId, options = {}) {
  return apiRequest(`/delete_like/${encodeURIComponent(postId)}`, {
    ...options,
    method: "DELETE",
  });
}
