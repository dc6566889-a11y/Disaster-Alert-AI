import React from 'react';
import { RefreshCw, Square, Volume2 } from 'lucide-react';
import type { VoiceOption } from '../utils/disasterLogic';
import { AudioEqualizer } from './AudioEqualizer';

interface VoicePanelProps {
  voices: VoiceOption[];
  selectedVoice: string;
  onSelectVoice: (voiceId: string) => void;
  voiceStatus: string;
  isLoadingVoices: boolean;
  isSpeaking: boolean;
  autoSpeak: boolean;
  onToggleAutoSpeak: (enabled: boolean) => void;
  onRefreshVoices: () => void;
  onStopVoice: () => void;
}

export function VoicePanel({
  voices,
  selectedVoice,
  onSelectVoice,
  voiceStatus,
  isLoadingVoices,
  isSpeaking,
  autoSpeak,
  onToggleAutoSpeak,
  onRefreshVoices,
  onStopVoice,
}: VoicePanelProps) {
  return (
    <section
      aria-labelledby="voice-panel-heading"
      className="jarvis-panel rounded-xl p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="voice-panel-heading"
          className="flex items-center gap-2 font-display text-base font-semibold tracking-wide text-white"
        >
          <Volume2 className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>AI Voice Briefing</span>
        </h2>
        <div className="flex items-center gap-2">
          {isSpeaking && <AudioEqualizer mode="speaking" barCount={4} />}
          <span className={`text-xs font-medium ${isSpeaking ? 'text-cyan-300' : 'text-slate-400'}`}>
            {isSpeaking ? 'Audio active' : 'Ready'}
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <label
            htmlFor="voiceSelect"
            className="mb-1.5 block text-xs font-medium text-slate-300"
          >
            Select responder voice
          </label>
          <select
            id="voiceSelect"
            value={selectedVoice}
            onChange={(e) => onSelectVoice(e.target.value)}
            disabled={isLoadingVoices || voices.length === 0}
            className="min-h-[44px] w-full rounded-lg border border-cyan-400/25 bg-[#040B18] px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/30 disabled:opacity-60"
          >
            {voices.length === 0 ? (
              <option value="">
                {isLoadingVoices ? 'Loading voices...' : 'No voices available'}
              </option>
            ) : (
              voices.map((voice) => (
                <option key={voice.voice_id} value={voice.voice_id}>
                  {voice.name}
                </option>
              ))
            )}
          </select>
        </div>

        <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-lg border border-cyan-400/20 bg-[#040B18]/85 px-3 py-2 text-sm text-slate-200">
          <span>Auto-speak AI replies</span>
          <input
            type="checkbox"
            checked={autoSpeak}
            onChange={(e) => onToggleAutoSpeak(e.target.checked)}
            className="h-4 w-4 accent-cyan-400"
          />
        </label>

        <p
          id="status"
          role="status"
          aria-live="polite"
          className="text-xs leading-relaxed text-cyan-300"
        >
          {voiceStatus}
        </p>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onRefreshVoices}
            disabled={isLoadingVoices}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-3 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoadingVoices ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh voices</span>
          </button>

          <button
            type="button"
            onClick={onStopVoice}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-cyan-400 px-3 py-2 text-xs font-bold text-slate-950 shadow-[0_0_14px_rgba(34,211,238,0.22)] transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Stop voice</span>
          </button>
        </div>
      </div>
    </section>
  );
}
