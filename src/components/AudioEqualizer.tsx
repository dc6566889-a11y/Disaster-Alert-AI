import React from 'react';

interface AudioEqualizerProps {
  mode: 'idle' | 'listening' | 'thinking' | 'speaking';
  level?: number;
  barCount?: number;
  className?: string;
}

const DEFAULT_DELAYS = [0, 140, 280, 100, 220, 340, 180];

export function AudioEqualizer({
  mode,
  level = 0,
  barCount = 5,
  className = '',
}: AudioEqualizerProps) {
  const clampedLevel = Math.max(0, Math.min(1, level));

  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-5 items-end gap-[3px] ${className}`}
    >
      {Array.from({ length: barCount }).map((_, index) => {
        const delay = DEFAULT_DELAYS[index % DEFAULT_DELAYS.length];
        const barFactor = 0.55 + ((index % 3) * 0.22);

        if (mode === 'speaking') {
          return (
            <span
              key={index}
              className="animate-voice-bar block h-4 w-[3px] rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.65)]"
              style={{ animationDelay: `${delay}ms` }}
            />
          );
        }

        if (mode === 'thinking') {
          return (
            <span
              key={index}
              className="animate-voice-bar block h-3.5 w-[3px] rounded-full bg-sky-400"
              style={{
                animationDelay: `${index * 110}ms`,
                animationDuration: '1050ms',
              }}
            />
          );
        }

        if (mode === 'listening') {
          const dynamicScale = Math.max(0.25, Math.min(1, 0.28 + clampedLevel * 1.35 * barFactor));
          return (
            <span
              key={index}
              className="block h-4 w-[3px] origin-bottom rounded-full bg-emerald-400 transition-transform duration-75"
              style={{ transform: `scaleY(${dynamicScale.toFixed(2)})` }}
            />
          );
        }

        return (
          <span
            key={index}
            className="block h-4 w-[3px] origin-bottom rounded-full bg-slate-700"
            style={{ transform: 'scaleY(0.25)' }}
          />
        );
      })}
    </span>
  );
}
