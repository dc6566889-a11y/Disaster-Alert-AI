import React from 'react';
import { getWeatherVisualKind } from '../utils/weatherLogic';

interface WeatherVisualIconProps {
  weatherCode: number;
  className?: string;
}

export function WeatherVisualIcon({ weatherCode, className = 'h-12 w-12' }: WeatherVisualIconProps) {
  const kind = getWeatherVisualKind(weatherCode);

  if (kind === 'clear') {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <g className="animate-sun-spin">
          <circle
            cx="24"
            cy="24"
            r="16.5"
            stroke="#22D3EE"
            strokeWidth="1.6"
            strokeDasharray="3 5"
            strokeLinecap="round"
            opacity="0.85"
          />
        </g>
        <circle cx="24" cy="24" r="9.5" fill="#F59E0B" />
        <circle cx="24" cy="24" r="6.2" fill="#FDE68A" opacity="0.65" />
      </svg>
    );
  }

  if (kind === 'partly_cloudy') {
    return (
      <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
        <g className="animate-sun-spin">
          <circle
            cx="19"
            cy="18"
            r="10"
            stroke="#22D3EE"
            strokeWidth="1.4"
            strokeDasharray="2.5 4.5"
            strokeLinecap="round"
            opacity="0.8"
          />
        </g>
        <circle cx="19" cy="18" r="6.2" fill="#F59E0B" />
        <g className="animate-cloud-drift">
          <path
            d="M16.5 34h17.2a5.3 5.3 0 0 0 .8-10.5A7.5 7.5 0 0 0 20 21.8a6 6 0 0 0-3.5 12.2Z"
            fill="#CBD5E1"
            stroke="#38BDF8"
            strokeWidth="1"
            opacity="0.94"
          />
        </g>
      </svg>
    );
  }

  if (kind === 'cloudy') {
    return (
      <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
        <g className="animate-cloud-drift">
          <path
            d="M14 33h20.5a5.5 5.5 0 0 0 .9-10.9A8 8 0 0 0 19.7 20a6.5 6.5 0 0 0-5.7 13Z"
            fill="#94A3B8"
          />
          <path
            d="M11.5 36h17a4.2 4.2 0 0 0 .6-8.3 6 6 0 0 0-11.4-1.3A5 5 0 0 0 11.5 36Z"
            fill="#E2E8F0"
            stroke="#38BDF8"
            strokeWidth="0.9"
            opacity="0.9"
          />
        </g>
      </svg>
    );
  }

  if (kind === 'fog') {
    return (
      <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
        <path
          d="M14 25h20a4.5 4.5 0 0 0 .7-8.9A6.8 6.8 0 0 0 21.5 14a5.5 5.5 0 0 0-7.5 11Z"
          fill="#94A3B8"
          opacity="0.88"
        />
        <g className="animate-mist-drift">
          <line x1="10" y1="30" x2="35" y2="30" stroke="#67E8F9" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="14" y1="35.5" x2="39" y2="35.5" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  if (kind === 'rain') {
    return (
      <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
        <g className="animate-cloud-drift">
          <path
            d="M14 27h20.5a5 5 0 0 0 .8-9.9 7.5 7.5 0 0 0-14.4-2A6 6 0 0 0 14 27Z"
            fill="#94A3B8"
            stroke="#38BDF8"
            strokeWidth="0.9"
          />
        </g>
        <line
          x1="17"
          y1="30"
          x2="15"
          y2="36"
          stroke="#22D3EE"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="animate-rain-fall"
        />
        <line
          x1="24"
          y1="30"
          x2="22"
          y2="36"
          stroke="#22D3EE"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="animate-rain-fall"
          style={{ animationDelay: '320ms' }}
        />
        <line
          x1="31"
          y1="30"
          x2="29"
          y2="36"
          stroke="#22D3EE"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="animate-rain-fall"
          style={{ animationDelay: '640ms' }}
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
      <g className="animate-cloud-drift">
        <path
          d="M13.5 26h21a5 5 0 0 0 .8-9.9 7.5 7.5 0 0 0-14.4-2A6 6 0 0 0 13.5 26Z"
          fill="#64748B"
          stroke="#38BDF8"
          strokeWidth="0.9"
        />
      </g>
      <path
        d="M25.5 26.5 20.5 34h4.2l-1.7 6.5 6.8-8.5h-4.3l1.8-5.5Z"
        fill="#FBBF24"
        className="animate-lightning-flash"
      />
      <line
        x1="16"
        y1="30"
        x2="14"
        y2="36"
        stroke="#22D3EE"
        strokeWidth="2"
        strokeLinecap="round"
        className="animate-rain-fall"
      />
      <line
        x1="33"
        y1="30"
        x2="31"
        y2="36"
        stroke="#22D3EE"
        strokeWidth="2"
        strokeLinecap="round"
        className="animate-rain-fall"
        style={{ animationDelay: '450ms' }}
      />
    </svg>
  );
}
