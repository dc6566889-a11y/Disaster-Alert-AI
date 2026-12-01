import React, { useState } from 'react';
import { AlertTriangle, BookOpen, Check, Copy, PhoneCall } from 'lucide-react';
import {
  HELPLINE_DIRECTORY,
  OFFICIAL_DATA_NOTICE,
} from '../utils/disasterLogic';

interface EmergencySidebarProps {
  onOpenProtocolsModal: () => void;
}

export function EmergencySidebar({ onOpenProtocolsModal }: EmergencySidebarProps) {
  const [copiedNumber, setCopiedNumber] = useState<string | null>(null);

  const handleCopyNumber = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedNumber(num);
      setTimeout(() => setCopiedNumber(null), 1800);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  return (
    <div className="space-y-6">
      {/* Emergency Helplines */}
      <section
        id="helplines"
        aria-labelledby="helpline-heading"
        className="jarvis-panel rounded-xl p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="helpline-heading"
            className="flex items-center gap-2 font-display text-base font-semibold tracking-wide text-cyan-100"
          >
            <PhoneCall className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>Emergency Helplines</span>
          </h2>
          <span className="font-mono text-xs font-medium text-cyan-300/75">India</span>
        </div>

        <div className="mt-4 divide-y divide-cyan-500/15">
          {HELPLINE_DIRECTORY.map((item) => {
            const isCopied = copiedNumber === item.number;
            return (
              <div
                key={item.number}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-100">
                    {item.service}
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    {item.urgent ? (
                      <>
                        <span className="font-semibold text-cyan-300">Primary</span>
                        <span aria-hidden="true"> · </span>
                      </>
                    ) : null}
                    {item.scope}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={`tel:${item.number}`}
                    className={`inline-flex min-h-[36px] items-center rounded-md px-2.5 py-1 font-mono text-sm font-bold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                      item.urgent
                        ? 'bg-cyan-400 text-slate-950 shadow-[0_0_14px_rgba(34,211,238,0.25)] hover:bg-cyan-300'
                        : 'border border-cyan-400/25 bg-[#040B18] text-cyan-200 hover:border-cyan-300/60 hover:bg-cyan-950/50'
                    }`}
                  >
                    {item.number}
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopyNumber(item.number)}
                    aria-label={`Copy helpline number ${item.number}`}
                    className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-md border border-cyan-400/20 bg-[#040B18] text-slate-300 transition-colors hover:border-cyan-300/50 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
                  >
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Official Data Disclosure & Offline Reference */}
      <section
        id="data-notice"
        aria-labelledby="data-notice-heading"
        className="jarvis-panel rounded-xl p-5"
      >
        <h2
          id="data-notice-heading"
          className="flex items-center gap-2 font-display text-base font-semibold tracking-wide text-cyan-100"
        >
          <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span>Emergency Information Notice</span>
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          {OFFICIAL_DATA_NOTICE}
        </p>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
          Always verify active alerts with IMD (India Meteorological Department),
          NDMA, and local district authorities before acting.
        </p>

        <button
          type="button"
          onClick={onOpenProtocolsModal}
          className="mt-4 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-cyan-400/35 bg-cyan-950/35 px-4 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
        >
          <BookOpen className="h-4 w-4 text-cyan-300" aria-hidden="true" />
          <span>View Offline Safety Protocols</span>
        </button>
      </section>
    </div>
  );
}
