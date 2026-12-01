import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CloudRain,
  Compass,
  Droplets,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react';
import {
  IMD_API_REFERENCE_URL,
  PRESET_INDIAN_LOCATIONS,
  isWeatherDataStale,
  type ImdSeverityLevel,
  type ImdWarningStatus,
  type LiveWeatherData,
  type LocalHazardRisk,
  type WeatherLocation,
} from '../utils/weatherLogic';
import type { LiveRiverData, RiverFloodStatusLevel, RiverStationPreset } from '../utils/riverLogic';
import { WeatherVisualIcon } from './WeatherVisualIcon';

interface WeatherDashboardProps {
  location: WeatherLocation;
  weather: LiveWeatherData | null;
  imd: ImdWarningStatus | null;
  risk: LocalHazardRisk;
  isLoading: boolean;
  weatherError: string | null;
  lastRefreshedAt: string | null;
  onSelectLocation: (loc: WeatherLocation) => void;
  onRefreshWeather: () => void;
  onUseBrowserGeolocation: () => Promise<void>;
  onAskSmartBriefing: (prompt: string) => void;
  isLocating: boolean;
  geoMessage: string | null;
  riverData: LiveRiverData | null;
  riverStations: RiverStationPreset[];
  selectedRiverId: string;
  isLoadingRiver: boolean;
  riverError: string | null;
  onSelectRiver: (riverId: string) => void;
  onRefreshRiver: () => void;
}

function formatRefreshTimestamp(iso: string | null): string {
  if (!iso) return 'Not yet refreshed';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function formatObservationTime(obsIso: string, timezone: string): string {
  if (!obsIso) return 'Unknown';
  const [datePart, timePart] = obsIso.split('T');
  if (!timePart) return `${obsIso} (${timezone})`;
  return `${datePart} ${timePart} IST`;
}

function getImdSeverityStyles(severity: ImdSeverityLevel): {
  border: string;
  text: string;
  label: string;
} {
  switch (severity) {
    case 'Red':
      return {
        border: 'border-red-500/50 bg-red-950/45',
        text: 'text-red-300',
        label: 'Red Warning (Severe)',
      };
    case 'Orange':
      return {
        border: 'border-amber-400/45 bg-amber-950/35',
        text: 'text-amber-300',
        label: 'Orange Warning (Be Prepared)',
      };
    case 'Yellow':
      return {
        border: 'border-yellow-400/45 bg-yellow-950/30',
        text: 'text-yellow-300',
        label: 'Yellow Watch (Be Updated)',
      };
    case 'Green':
      return {
        border: 'border-emerald-400/40 bg-emerald-950/30',
        text: 'text-emerald-300',
        label: 'Green (No Warning)',
      };
    default:
      return {
        border: 'border-cyan-400/25 bg-[#040B18]',
        text: 'text-slate-200',
        label: 'Advisory Notice',
      };
  }
}

function getRiverStatusStyles(level: RiverFloodStatusLevel): {
  border: string;
  text: string;
} {
  switch (level) {
    case 'high_alert':
      return {
        border: 'border-red-500/50 bg-red-950/45',
        text: 'text-red-300',
      };
    case 'flood_watch':
      return {
        border: 'border-amber-400/50 bg-amber-950/35',
        text: 'text-amber-300',
      };
    case 'elevated':
      return {
        border: 'border-yellow-400/45 bg-yellow-950/30',
        text: 'text-yellow-300',
      };
    default:
      return {
        border: 'border-emerald-400/40 bg-emerald-950/30',
        text: 'text-emerald-300',
      };
  }
}

export function WeatherDashboard({
  location,
  weather,
  imd,
  risk,
  isLoading,
  weatherError,
  lastRefreshedAt,
  onSelectLocation,
  onRefreshWeather,
  onUseBrowserGeolocation,
  onAskSmartBriefing,
  isLocating,
  geoMessage,
  riverData,
  riverStations,
  selectedRiverId,
  isLoadingRiver,
  riverError,
  onSelectRiver,
  onRefreshRiver,
}: WeatherDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<WeatherLocation[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/locations?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'City search failed');
        }
        if (!cancelled) {
          setSearchResults(Array.isArray(data.locations) ? data.locations : []);
          setShowDropdown(true);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchError(err instanceof Error ? err.message : 'Unable to search cities.');
          setSearchResults([]);
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleChooseLocation = (loc: WeatherLocation) => {
    setShowDropdown(false);
    setSearchQuery('');
    onSelectLocation(loc);
  };

  const isStale = Boolean(weather && (weatherError || isWeatherDataStale(weather.fetchedAt)));

  return (
    <section
      id="weather"
      aria-labelledby="weather-dashboard-heading"
      className="jarvis-panel mb-6 rounded-xl p-4 sm:p-6"
    >
      {/* Location Selector & Live Controls Header */}
      <div className="flex flex-col gap-4 border-b border-cyan-400/20 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2
              id="weather-dashboard-heading"
              className="flex items-center gap-2 font-display text-lg font-bold tracking-wide text-white"
            >
              <MapPin className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              <span>
                {location.name}, {location.state}
              </span>
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              {location.latitude.toFixed(3)}°N, {location.longitude.toFixed(3)}°E
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            District: <span className="font-medium text-slate-200">{location.district}</span>
            <span aria-hidden="true"> · </span>
            Data source: <span className="font-medium text-cyan-300">Open-Meteo Forecast Model</span>
            <span aria-hidden="true"> · </span>
            Last refreshed:{' '}
            <span data-testid="weather-last-refreshed" className="font-mono tabular-nums text-slate-200">
              {formatRefreshTimestamp(lastRefreshedAt)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* City Search Box */}
          <div ref={searchBoxRef} className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-none">
            <label htmlFor="citySearchInput" className="sr-only">
              Search Indian city or district
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="citySearchInput"
                type="text"
                value={searchQuery}
                onFocus={() => setShowDropdown(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="Search Indian city (Sitapur, Lucknow...)"
                className="min-h-[40px] w-full rounded-lg border border-cyan-400/25 bg-[#040B18] pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/30"
              />
            </div>

            {showDropdown && (searchQuery.trim().length >= 2 || searchResults.length === 0) && (
              <div
                role="listbox"
                aria-label="Matching Indian cities"
                className="absolute left-0 right-0 top-[44px] z-30 max-h-64 overflow-y-auto rounded-lg border border-cyan-400/35 bg-[#071226] p-1 shadow-2xl"
              >
                {searchQuery.trim().length < 2 ? (
                  PRESET_INDIAN_LOCATIONS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      role="option"
                      aria-selected={preset.id === location.id}
                      onClick={() => handleChooseLocation(preset)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2 text-left text-xs text-slate-200 hover:bg-cyan-500/15 hover:text-cyan-200"
                    >
                      <span className="font-medium">{preset.name}</span>
                      <span className="text-slate-400">{preset.state}</span>
                    </button>
                  ))
                ) : isSearching ? (
                  <p className="px-3 py-2 text-xs text-slate-400">Searching Indian cities...</p>
                ) : searchError ? (
                  <p className="px-3 py-2 text-xs text-red-300">{searchError}</p>
                ) : searchResults.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-slate-400">No matching Indian cities found.</p>
                ) : (
                  searchResults.map((resLoc) => (
                    <button
                      key={resLoc.id}
                      type="button"
                      role="option"
                      aria-selected={resLoc.id === location.id}
                      onClick={() => handleChooseLocation(resLoc)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs text-slate-200 hover:bg-cyan-500/15 hover:text-cyan-200"
                    >
                      <span className="truncate font-medium">{resLoc.name}</span>
                      <span className="shrink-0 text-slate-400">
                        {resLoc.district !== resLoc.name ? `${resLoc.district}, ` : ''}
                        {resLoc.state}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void onUseBrowserGeolocation()}
            disabled={isLocating}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-3 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/45 disabled:opacity-60"
          >
            <LocateFixed className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span>{isLocating ? 'Locating...' : 'Use My Location'}</span>
          </button>

          <button
            type="button"
            onClick={onRefreshWeather}
            disabled={isLoading}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-[0_0_14px_rgba(34,211,238,0.22)] transition-colors hover:bg-cyan-300 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh Weather</span>
          </button>
        </div>
      </div>

      {/* Quick Preset City Bar */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs font-medium text-slate-400">Quick locations:</span>
        {PRESET_INDIAN_LOCATIONS.slice(0, 6).map((preset) => {
          const active =
            preset.name.toLowerCase() === location.name.toLowerCase() &&
            preset.state.toLowerCase() === location.state.toLowerCase();
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectLocation(preset)}
              aria-pressed={active}
              className={`min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_0_12px_rgba(34,211,238,0.22)]'
                  : 'border border-cyan-400/20 bg-[#040B18]/85 text-slate-300 hover:border-cyan-400/45 hover:bg-cyan-950/40 hover:text-cyan-200'
              }`}
            >
              {preset.name}
            </button>
          );
        })}
      </div>

      {geoMessage && (
        <p role="status" className="mt-2.5 text-xs font-medium text-cyan-300">
          {geoMessage}
        </p>
      )}

      {weatherError && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/50 bg-red-950/45 px-3.5 py-2.5 text-xs text-red-200"
        >
          <span>
            Live Open-Meteo weather could not be retrieved ({weatherError}).
            {weather ? ' Displaying last fetched cached readings (stale).' : ''}
          </span>
          <button
            type="button"
            onClick={onRefreshWeather}
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-cyan-400 px-2.5 py-1 font-bold text-slate-950 hover:bg-cyan-300"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Weather & Official IMD Grid */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Live Current Weather Card (Open-Meteo) */}
        <div className="rounded-lg border border-cyan-400/20 bg-[#040B18]/85 p-4 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-cyan-300">
                Open-Meteo Live Weather
                {isStale ? ' · Stale cache' : ''}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Observed:{' '}
                <span className="font-mono tabular-nums text-slate-200">
                  {weather ? formatObservationTime(weather.observationTime, weather.timezone) : '—'}
                </span>
              </p>
            </div>
            <span className="text-xs text-slate-400">Auto-refresh 5m</span>
          </div>

          {isLoading && !weather ? (
            <div className="mt-5 space-y-3" aria-label="Loading live weather">
              <div className="h-10 w-36 animate-pulse rounded bg-cyan-950/60" />
              <div className="grid grid-cols-2 gap-2.5">
                <div className="h-14 animate-pulse rounded bg-cyan-950/60" />
                <div className="h-14 animate-pulse rounded bg-cyan-950/60" />
                <div className="h-14 animate-pulse rounded bg-cyan-950/60" />
                <div className="h-14 animate-pulse rounded bg-cyan-950/60" />
              </div>
            </div>
          ) : weather ? (
            <div key={`${location.id}-${weather.observationTime}`} className="animate-fade-slide-up">
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/15 pb-4">
                <div className="flex items-center gap-3">
                  <WeatherVisualIcon weatherCode={weather.current.weatherCode} className="h-12 w-12 shrink-0" />
                  <div>
                    <p
                      data-testid="live-temp-value"
                      className="font-mono text-4xl font-bold tracking-tight tabular-nums text-white"
                    >
                      {weather.current.temperatureC.toFixed(1)} °C
                    </p>
                    <p className="mt-1 text-sm font-semibold text-cyan-300">
                      {weather.current.condition}
                    </p>
                  </div>
                </div>
                <div className="text-right text-xs text-slate-400">
                  <p className="flex items-center justify-end gap-1">
                    <Thermometer className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    <span>
                      Feels like{' '}
                      <span className="font-mono font-semibold tabular-nums text-slate-100">
                        {weather.current.apparentTemperatureC.toFixed(1)} °C
                      </span>
                    </span>
                  </p>
                  {weather.daily7Days[0] && (
                    <p className="mt-1 font-mono tabular-nums text-slate-300">
                      Min {weather.daily7Days[0].tempMinC.toFixed(0)} °C · Max{' '}
                      {weather.daily7Days[0].tempMaxC.toFixed(0)} °C
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2">
                <div className="rounded-md border border-cyan-400/18 bg-[#071326]/95 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Droplets className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    <span>Humidity</span>
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    {weather.current.humidityPercent} %
                  </p>
                </div>

                <div className="rounded-md border border-cyan-400/18 bg-[#071326]/95 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-xs text-slate-400">
                    <CloudRain className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    <span>Precip / Rain</span>
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    {weather.current.precipitationMm.toFixed(1)} mm ·{' '}
                    {weather.current.rainMm.toFixed(1)} mm
                  </p>
                </div>

                <div className="rounded-md border border-cyan-400/18 bg-[#071326]/95 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Wind className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    <span>Wind Speed</span>
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    {weather.current.windSpeedKmh.toFixed(1)} km/h
                  </p>
                </div>

                <div className="rounded-md border border-cyan-400/18 bg-[#071326]/95 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Compass className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    <span>Wind Direction</span>
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    {weather.current.windDirectionLabel}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-300">
              Live Open-Meteo weather data is unavailable right now. Click Refresh Weather to try again.
            </p>
          )}
        </div>

        {/* Official IMD District Warning Card */}
        <div
          data-testid="imd-warning-card"
          className="flex flex-col justify-between rounded-lg border border-cyan-400/20 bg-[#040B18]/85 p-4 lg:col-span-7"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/15 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold tracking-wide text-white">
                  Official IMD District Warnings &amp; Nowcast
                </h3>
              </div>
              <span className="text-xs text-slate-400">
                Source: IMD (<span className="font-mono text-slate-300">api.imd.gov.in</span>)
              </span>
            </div>

            {!imd ? (
              <p className="mt-3 text-xs text-slate-400">Checking IMD district status...</p>
            ) : imd.status === 'ok' ? (
              <div className="mt-3 space-y-2.5">
                <p className="text-xs text-slate-300">{imd.message}</p>
                {imd.warnings.length > 0 ? (
                  <div className="space-y-2">
                    {imd.warnings.map((w, idx) => {
                      const styles = getImdSeverityStyles(w.severity);
                      return (
                        <div
                          key={`${w.kind}-${idx}`}
                          className={`rounded-md border px-3 py-2.5 ${styles.border}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className={`font-bold ${styles.text}`}>
                              {styles.label} · {w.district}
                            </span>
                            <span className="font-mono tabular-nums text-slate-300">
                              Issued: {w.issueTime || 'N/A'} · {w.validUpto}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-slate-100">{w.message}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-md border border-emerald-400/40 bg-emerald-950/30 px-3 py-2.5 text-xs text-emerald-200">
                    Green (No Warning) — No active severe weather warning or nowcast listed for{' '}
                    <span className="font-semibold text-white">{imd.district}</span> district.
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                <div className="rounded-md border border-amber-400/45 bg-amber-950/30 px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                    <span>
                      {imd.status === 'credentials_required'
                        ? `Official IMD Warnings Not Connected for ${imd.district} District`
                        : `Official IMD Endpoint Unavailable for ${imd.district} District`}
                    </span>
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{imd.message}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {imd.configurationGuide}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Note: Open-Meteo model forecasts are NOT official IMD warnings.
                  </span>
                  <a
                    href={IMD_API_REFERENCE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-cyan-300 hover:text-cyan-200 hover:underline"
                  >
                    IMD API Reference
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Today's Hourly Forecast Strip */}
          {weather && weather.hourlyToday.length > 0 && (
            <div className="mt-4 border-t border-cyan-400/15 pt-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">Today&apos;s Hourly Forecast</span>
                <span className="text-slate-400">Temp (°C) · Precip (mm / %)</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {weather.hourlyToday.slice(0, 8).map((slot) => (
                  <div
                    key={slot.time}
                    className="min-w-[96px] shrink-0 rounded-md border border-cyan-400/18 bg-[#071326]/95 px-2.5 py-2 text-xs transition-transform duration-150 hover:-translate-y-0.5 hover:border-cyan-400/45"
                  >
                    <p className="font-mono tabular-nums text-slate-400">{slot.label}</p>
                    <p className="mt-1 font-mono text-sm font-bold tabular-nums text-white">
                      {slot.temperatureC.toFixed(1)} °C
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-cyan-300" title={slot.condition}>
                      {slot.condition}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-300">
                      {slot.precipitationMm.toFixed(1)} mm
                      {slot.precipitationProbability !== null
                        ? ` · ${slot.precipitationProbability}%`
                        : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Smart Local Hazard Briefing Strip */}
      <div
        data-testid="smart-hazard-summary"
        className={`mt-4 flex flex-col gap-3 rounded-lg border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
          risk.level === 'severe'
            ? 'border-red-500/50 bg-red-950/45'
            : risk.level === 'watch'
              ? 'border-amber-400/45 bg-amber-950/35'
              : risk.level === 'advisory'
                ? 'border-yellow-400/45 bg-yellow-950/30'
                : 'border-cyan-400/25 bg-[#040B18]/85'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`font-semibold ${
                risk.level === 'severe'
                  ? 'text-red-300'
                  : risk.level === 'watch'
                    ? 'text-amber-300'
                    : risk.level === 'advisory'
                      ? 'text-yellow-300'
                      : 'text-emerald-300'
              }`}
            >
              {risk.badgeText}
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="font-medium text-white">{risk.headline}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{risk.summary}</p>
        </div>

        <button
          type="button"
          onClick={() => onAskSmartBriefing(risk.briefingPrompt)}
          className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-[0_0_14px_rgba(34,211,238,0.22)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-cyan-300 active:translate-y-0"
        >
          <span>AI Risk Briefing</span>
        </button>
      </div>

      {/* 7-Day Forecast Table */}
      {weather && weather.daily7Days.length > 0 && (
        <div className="mt-4 rounded-lg border border-cyan-400/20 bg-[#040B18]/85 p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold tracking-wide text-white">
              7-Day Forecast ({location.name})
            </h3>
            <span className="text-xs text-slate-400">Open-Meteo Daily Outlook</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {weather.daily7Days.map((day) => (
              <div
                key={day.date}
                className="rounded-md border border-cyan-400/18 bg-[#071326]/95 px-3 py-2.5 text-xs transition-transform duration-150 hover:-translate-y-0.5 hover:border-cyan-400/45"
              >
                <p className="font-semibold text-slate-100">{day.dayLabel}</p>
                <p className="truncate text-[11px] font-medium text-cyan-300" title={day.condition}>
                  {day.condition}
                </p>
                <p className="mt-1.5 font-mono font-bold tabular-nums text-white">
                  {day.tempMaxC.toFixed(0)}° / {day.tempMinC.toFixed(0)}°C
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-300">
                  Rain {day.precipitationMm.toFixed(1)} mm
                  {day.precipitationProbabilityMax !== null
                    ? ` (${day.precipitationProbabilityMax}%)`
                    : ''}
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                  Wind {day.windSpeedMaxKmh.toFixed(0)} km/h
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live River & Gomti Flood Watch Card */}
      <div
        data-testid="river-telemetry-card"
        className="mt-4 rounded-lg border border-cyan-400/25 bg-[#040B18]/85 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/15 pb-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-sm font-bold tracking-wide text-white">
              <Waves className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              <span>Live River &amp; Gomti Water Flow Monitor</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Source: <span className="font-medium text-cyan-300">Open-Meteo GloFAS v4 Flood API</span>
              <span aria-hidden="true"> · </span>
              Discharge in <span className="font-mono text-slate-200">m³/s</span> &amp; 7-day flood watch
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefreshRiver}
              disabled={isLoadingRiver}
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-cyan-400/25 bg-cyan-950/35 px-2.5 py-1 text-xs font-semibold text-cyan-100 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/45 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingRiver ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh River</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onAskSmartBriefing(
                  riverData
                    ? `${riverData.station.riverName} (${riverData.station.stationLabel}) ka live water level, discharge aur flood status kya hai?`
                    : 'Gomti River ka live water flow, discharge aur flood status kya hai?',
                )
              }
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md bg-cyan-400 px-3 py-1 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-300"
            >
              <span>Ask River Status</span>
            </button>
          </div>
        </div>

        {/* River Station Quick Switcher */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-400">Stations:</span>
          {riverStations.slice(0, 8).map((st) => {
            const active = selectedRiverId === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectRiver(st.id)}
                aria-pressed={active}
                className={`min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-cyan-400 text-slate-950'
                    : 'border border-cyan-400/20 bg-[#071326]/95 text-slate-300 hover:border-cyan-400/45 hover:text-cyan-200'
                }`}
              >
                {st.riverName.replace(' River', '')} · {st.city}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onSelectRiver('local')}
            aria-pressed={selectedRiverId === 'local'}
            className={`min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              selectedRiverId === 'local'
                ? 'bg-cyan-400 text-slate-950'
                : 'border border-cyan-400/20 bg-[#071326]/95 text-slate-300 hover:border-cyan-400/45 hover:text-cyan-200'
            }`}
          >
            Local ({location.name})
          </button>
        </div>

        {riverError && (
          <p role="alert" className="mt-3 text-xs text-red-300">
            River telemetry temporarily unavailable ({riverError}).
          </p>
        )}

        {isLoadingRiver && !riverData ? (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="h-16 animate-pulse rounded-md bg-cyan-950/60" />
            <div className="h-16 animate-pulse rounded-md bg-cyan-950/60" />
            <div className="h-16 animate-pulse rounded-md bg-cyan-950/60" />
            <div className="h-16 animate-pulse rounded-md bg-cyan-950/60" />
          </div>
        ) : riverData ? (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border border-cyan-400/18 bg-[#071326]/95 px-3 py-2.5">
              <p className="text-xs text-slate-400">
                {riverData.station.riverName} · {riverData.station.stationLabel}
              </p>
              <p
                data-testid="river-discharge-value"
                className="mt-1 font-mono text-xl font-bold tabular-nums text-white"
              >
                {riverData.currentDischargeM3s.toFixed(2)} m³/s
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                Date: {riverData.todayDate}
              </p>
            </div>

            <div className="rounded-md border border-cyan-400/18 bg-[#071326]/95 px-3 py-2.5">
              <p className="text-xs text-slate-400">3-Day Flow Trend</p>
              <p className="mt-1 flex items-center gap-1.5 font-mono text-lg font-bold capitalize tabular-nums text-cyan-200">
                {riverData.trend === 'rising' ? (
                  <ArrowUpRight className="h-4 w-4 text-amber-300" aria-hidden="true" />
                ) : riverData.trend === 'falling' ? (
                  <ArrowDownRight className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                ) : (
                  <ArrowRight className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                )}
                <span>{riverData.trend}</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                Delta: {riverData.trendDeltaPercent >= 0 ? '+' : ''}
                {riverData.trendDeltaPercent}%
              </p>
            </div>

            <div className="rounded-md border border-cyan-400/18 bg-[#071326]/95 px-3 py-2.5">
              <p className="text-xs text-slate-400">7-Day Forecast Peak</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                {riverData.forecastPeakM3s.toFixed(2)} m³/s
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                Peak date: {riverData.forecastPeakDate}
              </p>
            </div>

            <div
              className={`rounded-md border px-3 py-2.5 ${getRiverStatusStyles(riverData.statusLevel).border}`}
            >
              <p className="text-xs text-slate-300">Flood Watch Status</p>
              <p
                data-testid="river-status-label"
                className={`mt-1 text-base font-bold ${getRiverStatusStyles(riverData.statusLevel).text}`}
              >
                {riverData.statusLabel}
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-300">
                Watch ≥ {riverData.station.floodWatchM3s} m³/s
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
