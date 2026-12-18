import { apiRequest } from "./apiClient";

const COMMENTS_PATH = "/comment";

export const COMMENT_CREATED_EVENT = "thoughtbook:comment-created";
export const COMMENT_DELETED_EVENT = "thoughtbook:comment-deleted";

export async function getComments(postId, options = {}) {
  const response = await apiRequest(
    `${COMMENTS_PATH}/${encodeURIComponent(postId)}`,
    options,
  );
  const comments = Array.isArray(response) ? response : response?.result;

  if (!Array.isArray(comments)) {
    throw new Error("The comments response was not in the expected format.");
  }

  return comments;
}

export function createComment(postId, commentText, options = {}) {
  return apiRequest(`${COMMENTS_PATH}/${encodeURIComponent(postId)}`, {
    ...options,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    body: JSON.stringify({ comment_text: commentText }),
  });
}

export function deleteComment(commentId, options = {}) {
  return apiRequest(
    `${COMMENTS_PATH}/delete_comment/${encodeURIComponent(commentId)}`,
    { ...options, method: "DELETE" },
  );
}
