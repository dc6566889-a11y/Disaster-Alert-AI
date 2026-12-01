import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import {
  EMERGENCY_TOPICS,
  HELPLINE_DIRECTORY,
  getOfflineSafetyProtocol,
} from '../utils/disasterLogic';

interface OfflineProtocolsDialogProps {
  open: boolean;
  mode: 'protocols' | 'helpline';
  onClose: () => void;
  onAskProtocol: (prompt: string) => void;
}

export function OfflineProtocolsDialog({
  open,
  mode,
  onClose,
  onAskProtocol,
}: OfflineProtocolsDialogProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020611]/80 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-in jarvis-panel max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-cyan-400/20 pb-4">
          <div>
            <h2 id="modal-title" className="font-display text-lg font-bold tracking-wide text-white">
              {mode === 'helpline'
                ? 'India Emergency Helpline 112'
                : 'Offline Disaster Safety Protocols'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {mode === 'helpline'
                ? 'Immediate life-safety contact numbers across India'
                : 'Built-in safety checklists available even without network access'}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg border border-cyan-400/25 bg-[#040B18] text-slate-300 transition-colors hover:border-cyan-300/60 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {mode === 'helpline' ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-cyan-400/35 bg-cyan-950/35 p-4">
              <p className="text-xs font-semibold text-cyan-300">
                Primary National Emergency Number
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-3xl font-bold tabular-nums text-white">
                    112
                  </p>
                  <p className="text-sm text-slate-300">
                    All-in-one Police, Fire, and Medical Emergency Response
                  </p>
                </div>
                <a
                  href="tel:112"
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-cyan-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.28)] transition-colors hover:bg-cyan-300"
                >
                  Dial 112 Now
                </a>
              </div>
            </div>

            <div className="divide-y divide-cyan-500/15 rounded-lg border border-cyan-400/20 bg-[#040B18]/90 px-4">
              {HELPLINE_DIRECTORY.map((entry) => (
                <div
                  key={entry.number}
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-100">
                      {entry.service}
                    </p>
                    <p className="text-xs text-slate-400">{entry.scope}</p>
                  </div>
                  <a
                    href={`tel:${entry.number}`}
                    className="font-mono text-base font-bold tabular-nums text-cyan-300 hover:text-cyan-200 hover:underline"
                  >
                    {entry.number}
                  </a>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {EMERGENCY_TOPICS.map((topic) => (
              <div
                key={topic.id}
                className="rounded-lg border border-cyan-400/20 bg-[#040B18]/90 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-cyan-300">
                      {topic.label}
                    </h3>
                    <p className="text-xs text-slate-400">{topic.sublabel}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAskProtocol(topic.prompt);
                    }}
                    className="min-h-[34px] cursor-pointer whitespace-nowrap rounded-md border border-cyan-400/30 bg-cyan-950/40 px-3 py-1 text-xs font-medium text-cyan-100 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/50"
                  >
                    Ask AI Assistant
                  </button>
                </div>
                <pre className="mt-3 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
                  {getOfflineSafetyProtocol(topic.prompt, 'hinglish')}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
