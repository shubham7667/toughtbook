export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include",
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError(
        "Could not connect to ThoughtBook. Check the backend connection and try again.",
        0,
      );
    }
    throw error;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    if (response.ok) {
      data = null;
    }
  }

  if (response.status === 401) {
    window.dispatchEvent(new Event("auth:unauthorized"));
  }

  if (!response.ok) {
    throw new ApiError(
      data?.detail || `Request failed with status ${response.status}.`,
      response.status,
    );
  }

  return data;
}
