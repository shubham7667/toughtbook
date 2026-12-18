import { useEffect, useRef, useState } from "react";
import { Feather, Send, X } from "lucide-react";
import { getApiErrorMessage } from "./apiErrors";
import { API_URL } from "../../api/apiClient";

function Avatar({ user }) {
  const name = user?.USER_NAME || "You";
  const picture = user?.USER_PROFILE_PIC;

  return picture ? (
    <img
      src={picture}
      alt={`${name}'s profile`}
      className="h-9 w-9 rounded-full object-cover"
    />
  ) : (
    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700">
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export default function ThoughtComposer({ currentUser, onPostCreated, onClose }) {
  const [thought, setThought] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const textareaRef = useRef(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const content = thought.trim();
    if (!content || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/thought/post`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thought: content }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Your thought could not be published.");
      }

      await onPostCreated();
      onClose();
    } catch (submitError) {
      console.error("Failed to publish thought:", submitError);
      setError(
        getApiErrorMessage(submitError, "Your thought could not be published."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="composer-title"
        className="w-full max-w-[500px] overflow-hidden rounded-[20px] border border-white/60 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.2)]"
      >
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Feather size={16} />
            </span>
            <h2 id="composer-title" className="text-sm font-semibold text-slate-900">
              Create a thought
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={17} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="p-5">
          <div className="flex items-start gap-3">
            <Avatar user={currentUser} />
            <label className="min-w-0 flex-1">
              <span className="sr-only">Write a thought</span>
              <textarea
                ref={textareaRef}
                value={thought}
                onChange={(event) => setThought(event.target.value)}
                placeholder="Write something worth sharing…"
                maxLength={5000}
                rows={5}
                className="min-h-[132px] w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-sm leading-6 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:bg-white focus:ring-4 focus:ring-indigo-50"
              />
            </label>
          </div>

          {error && (
            <p className="ml-12 mt-2 text-sm text-rose-600" role="alert">
              {error}
            </p>
          )}

          <footer className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <span className="text-xs tabular-nums text-slate-400">
              {thought.length}/5,000
            </span>
            <button
              type="submit"
              disabled={!thought.trim() || submitting}
              className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              {submitting ? "Sharing…" : "Share thought"}
              <Send size={14} />
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
