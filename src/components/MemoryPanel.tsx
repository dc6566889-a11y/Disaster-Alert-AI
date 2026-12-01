import React, { useState } from 'react';
import { Bookmark, Plus, Trash2 } from 'lucide-react';
import type { MemoryNote } from '../utils/memoryLogic';

interface MemoryPanelProps {
  memories: MemoryNote[];
  onAddMemory: (text: string) => { added: boolean; duplicate?: boolean; error?: string };
  onRemoveMemory: (id: string) => void;
  onClearMemories: () => void;
}

export function MemoryPanel({
  memories,
  onAddMemory,
  onRemoveMemory,
  onClearMemories,
}: MemoryPanelProps) {
  const [draft, setDraft] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAddMemory(draft);
    if (res.added) {
      setDraft('');
      setFeedback('Saved! AI will remember this across chats and reloads.');
      window.setTimeout(() => setFeedback(null), 2600);
    } else if (res.duplicate) {
      setFeedback('This detail is already remembered.');
    } else if (res.error) {
      setFeedback(res.error);
    }
  };

  return (
    <section
      aria-labelledby="memory-panel-heading"
      className="jarvis-panel rounded-xl p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="memory-panel-heading"
          className="flex items-center gap-2 font-display text-base font-semibold tracking-wide text-white"
        >
          <Bookmark className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>Remembered Details</span>
        </h2>
        <span className="font-mono text-xs font-medium tabular-nums text-cyan-300">
          {memories.length} saved
        </span>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        Saved in this browser and automatically remembered in Text Chat &amp; Live Voice.
      </p>

      <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
        <label htmlFor="memoryInput" className="sr-only">
          Add a detail for Iconic AI to remember
        </label>
        <input
          id="memoryInput"
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (feedback) setFeedback(null);
          }}
          placeholder="e.g. Mera naam Rohan hai, Blood O+"
          maxLength={240}
          className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-cyan-400/25 bg-[#040B18] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/30"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-[0_0_14px_rgba(34,211,238,0.22)] transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Remember</span>
        </button>
      </form>

      {feedback && (
        <p role="status" aria-live="polite" className="mt-2 text-xs font-medium text-cyan-300">
          {feedback}
        </p>
      )}

      {memories.length === 0 ? (
        <p className="mt-3 rounded-lg border border-cyan-400/20 bg-[#040B18]/85 px-3 py-2.5 text-xs leading-relaxed text-slate-300">
          No saved details yet. Add a note above, click{' '}
          <span className="font-semibold text-cyan-200">Remember</span> on any message, or type{' '}
          <span className="font-semibold text-cyan-200">&quot;Yaad rakho...&quot;</span> in chat.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          <ul
            aria-label="Saved memories list"
            className="max-h-[210px] space-y-1.5 overflow-y-auto pr-0.5"
          >
            {memories.map((note) => (
              <li
                key={note.id}
                className="animate-fade-slide-up flex items-start justify-between gap-2 rounded-lg border border-cyan-400/20 bg-[#040B18]/85 px-3 py-2 text-xs text-slate-200"
              >
                <span className="min-w-0 flex-1 break-words leading-relaxed">{note.text}</span>
                <button
                  type="button"
                  onClick={() => onRemoveMemory(note.id)}
                  aria-label={`Forget memory: ${note.text}`}
                  title="Forget this detail"
                  className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-slate-400 transition-colors hover:bg-red-950/60 hover:text-red-300 focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <div className="flex justify-end pt-0.5">
            <button
              type="button"
              onClick={onClearMemories}
              className="cursor-pointer text-xs font-medium text-slate-400 transition-colors hover:text-red-300 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              Clear all memories
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
