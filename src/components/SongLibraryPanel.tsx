import React, { useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  LogOut,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  SkipForward,
  Square,
  Trash2,
  Upload,
  Youtube,
} from 'lucide-react';
import {
  formatTrackDuration,
  isValidYouTubeVideoId,
  type SongTrackMeta,
  type YouTubeVideoItem,
} from '../utils/songLogic';
import { AudioEqualizer } from './AudioEqualizer';
import { GoogleSignInButton } from './GoogleSignInButton';
import { YouTubeBackgroundPlayer } from './YouTubeBackgroundPlayer';

interface SongLibraryPanelProps {
  tracks: SongTrackMeta[];
  currentTrackId: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  songStatus: string | null;
  onPlayTrack: (track: SongTrackMeta) => void;
  onTogglePlayPause: () => void;
  onStopPlayback: () => void;
  onSeek: (seconds: number) => void;
  onRequestUpload: (slotTrackId?: string) => void;
  onRemoveTrack: (track: SongTrackMeta) => void;
  // Google Account + YouTube Background Playback props
  youtubeConnected: boolean;
  accountLabel: string | null;
  youtubeChannelTitle: string | null;
  isSigningIn: boolean;
  autoCaptureEnabled: boolean;
  isAutoCapturedSession: boolean;
  onToggleAutoCapture: (enabled: boolean) => void;
  onGoogleSignIn: () => void;
  onSwitchGoogleAccount: () => void;
  onGoogleSignOut: () => void;
  onPlayYouTubeQuery: (query: string) => void;
  isSearchingYouTube: boolean;
  activeYouTubeVideo: YouTubeVideoItem | null;
  youtubeResultsCount: number;
  ytPlayCommandSeq: number;
  ytIsPlaying: boolean;
  ytCurrentTime: number;
  ytDuration: number;
  ytSeekRequest: { seconds: number; seq: number } | null;
  ytShowVideo: boolean;
  onToggleYtShowVideo: () => void;
  onToggleYtPlayPause: () => void;
  onNextYtMatch: () => void;
  onStopYtPlayback: () => void;
  onSeekYt: (seconds: number) => void;
  onYtStateUpdate: (playing: boolean, ended?: boolean) => void;
  onYtProgress: (currentTime: number, duration: number) => void;
  onYtEmbedError: (errorCode: number) => void;
}

export function SongLibraryPanel({
  tracks,
  currentTrackId,
  isPlaying,
  currentTime,
  duration,
  songStatus,
  onPlayTrack,
  onTogglePlayPause,
  onStopPlayback,
  onSeek,
  onRequestUpload,
  onRemoveTrack,
  youtubeConnected,
  accountLabel,
  youtubeChannelTitle,
  isSigningIn,
  autoCaptureEnabled,
  isAutoCapturedSession,
  onToggleAutoCapture,
  onGoogleSignIn,
  onSwitchGoogleAccount,
  onGoogleSignOut,
  onPlayYouTubeQuery,
  isSearchingYouTube,
  activeYouTubeVideo,
  youtubeResultsCount,
  ytPlayCommandSeq,
  ytIsPlaying,
  ytCurrentTime,
  ytDuration,
  ytSeekRequest,
  ytShowVideo,
  onToggleYtShowVideo,
  onToggleYtPlayPause,
  onNextYtMatch,
  onStopYtPlayback,
  onSeekYt,
  onYtStateUpdate,
  onYtProgress,
  onYtEmbedError,
}: SongLibraryPanelProps) {
  const [ytQueryInput, setYtQueryInput] = useState('');
  const readyCount = tracks.filter((t) => t.hasAudio).length;
  const activeTrack = tracks.find((t) => t.id === currentTrackId) || null;
  const safeWatchUrl =
    activeYouTubeVideo && isValidYouTubeVideoId(activeYouTubeVideo.videoId)
      ? `https://www.youtube.com/watch?v=${activeYouTubeVideo.videoId}`
      : null;

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = ytQueryInput.trim();
    if (!q) return;
    onPlayYouTubeQuery(q);
    setYtQueryInput('');
  };

  return (
    <section
      aria-labelledby="song-library-heading"
      className="jarvis-panel rounded-xl p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="song-library-heading"
          className="flex items-center gap-2 font-display text-base font-semibold tracking-wide text-white"
        >
          <Music2 className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>Music &amp; Song Player</span>
        </h2>
        <span className="font-mono text-xs font-medium tabular-nums text-cyan-300">
          {youtubeConnected ? 'YouTube Ready' : `${readyCount}/${tracks.length} ready`}
        </span>
      </div>

      {/* Google / YouTube Account Connection Box */}
      <div className="mt-3 rounded-lg border border-cyan-400/25 bg-[#040B18]/90 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Youtube className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-100">
                {youtubeConnected
                  ? youtubeChannelTitle
                    ? `YouTube: ${youtubeChannelTitle}`
                    : `Connected: ${accountLabel || 'Google Account'}`
                  : 'Connect YouTube Account'}
              </p>
              <p className="text-[11px] leading-snug text-slate-400">
                {youtubeConnected
                  ? isAutoCapturedSession
                    ? 'Account auto-captured — baar-baar sign in nahi karna padega'
                    : 'Ask any song by name in Chat or Live Mode to play in background'
                  : 'Ek baar sign in karein — account automatically capture ho jayega'}
              </p>
            </div>
          </div>

          {youtubeConnected ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onSwitchGoogleAccount}
                disabled={isSigningIn}
                className="inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-950/40 px-2.5 py-1 text-[11px] font-medium text-cyan-200 transition-colors hover:border-cyan-300/60 hover:text-white disabled:opacity-50"
              >
                <span>{isSigningIn ? 'Switching...' : 'Switch ID'}</span>
              </button>
              <button
                type="button"
                onClick={onGoogleSignOut}
                className="inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 rounded-md border border-cyan-400/25 bg-[#0A1830] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-300/60 hover:text-white"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <GoogleSignInButton
              onClick={onGoogleSignIn}
              disabled={isSigningIn}
              label={isSigningIn ? 'Connecting...' : 'Sign in with Google'}
              compact
            />
          )}
        </div>

        <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-2 rounded-md border border-cyan-400/15 bg-[#061224]/80 px-2.5 py-1.5 text-[11px]">
          <span className="text-slate-300">
            Auto-capture account (stay signed in)
          </span>
          <span className="flex items-center gap-2">
            <span
              className={`font-mono text-[10px] font-semibold ${
                autoCaptureEnabled ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {autoCaptureEnabled ? 'ON' : 'OFF'}
            </span>
            <input
              type="checkbox"
              checked={autoCaptureEnabled}
              onChange={(e) => onToggleAutoCapture(e.target.checked)}
              aria-label="Auto-capture Google account across reloads"
              className="h-3.5 w-3.5 cursor-pointer accent-cyan-400"
            />
          </span>
        </label>

        {youtubeConnected && (
          <form onSubmit={handleQuickSearchSubmit} className="mt-2.5 flex items-center gap-1.5">
            <label htmlFor="yt-quick-song" className="sr-only">
              Search and play a song on YouTube
            </label>
            <input
              id="yt-quick-song"
              type="text"
              value={ytQueryInput}
              onChange={(e) => setYtQueryInput(e.target.value)}
              placeholder="Play any song on YouTube (e.g. Kesariya)..."
              disabled={isSearchingYouTube}
              className="min-h-[34px] min-w-0 flex-1 rounded-md border border-cyan-400/25 bg-[#061224] px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSearchingYouTube || !ytQueryInput.trim()}
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-md bg-cyan-400 px-2.5 py-1 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-300 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSearchingYouTube ? '...' : 'Play'}</span>
            </button>
          </form>
        )}
      </div>

      {/* Active Background YouTube Player Card */}
      {activeYouTubeVideo && (
        <div className="animate-fade-slide-up mt-3 rounded-lg border border-cyan-400/40 bg-cyan-950/35 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {ytIsPlaying && <AudioEqualizer mode="speaking" barCount={4} />}
                <p className="truncate text-xs font-semibold text-cyan-200">
                  {ytIsPlaying ? 'YouTube Background Playing' : 'YouTube Paused'}
                </p>
              </div>
              <p className="mt-0.5 truncate text-xs font-medium text-white">
                {activeYouTubeVideo.title}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {activeYouTubeVideo.channelTitle}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onToggleYtPlayPause}
                aria-label={ytIsPlaying ? 'Pause YouTube song' : 'Resume YouTube song'}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-cyan-400 text-slate-950 transition-colors hover:bg-cyan-300"
              >
                {ytIsPlaying ? (
                  <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                )}
              </button>
              {youtubeResultsCount > 1 && (
                <button
                  type="button"
                  onClick={onNextYtMatch}
                  aria-label="Try next YouTube result"
                  title="Next YouTube match"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-cyan-400/30 bg-[#040B18] text-cyan-200 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/40"
                >
                  <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={onStopYtPlayback}
                aria-label="Stop YouTube playback"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-cyan-400/30 bg-[#040B18] text-cyan-200 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/40"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums text-slate-300">
              {formatTrackDuration(ytCurrentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={ytDuration > 0 ? Math.floor(ytDuration) : 100}
              value={ytDuration > 0 ? Math.min(Math.floor(ytCurrentTime), Math.floor(ytDuration)) : 0}
              onChange={(e) => onSeekYt(Number(e.target.value))}
              aria-label="YouTube playback progress"
              className="h-1.5 w-full cursor-pointer accent-cyan-400"
            />
            <span className="font-mono text-[11px] tabular-nums text-slate-300">
              {formatTrackDuration(ytDuration)}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleYtShowVideo}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-cyan-300 hover:text-cyan-200"
            >
              {ytShowVideo ? (
                <>
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  <span>Hide Video (Keep Background Audio)</span>
                </>
              ) : (
                <>
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  <span>Show Mini Video</span>
                </>
              )}
            </button>

            {safeWatchUrl && (
              <a
                href={safeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300 hover:text-white"
              >
                <span>Open on YouTube</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          <YouTubeBackgroundPlayer
            videoId={activeYouTubeVideo.videoId}
            playCommandSeq={ytPlayCommandSeq}
            isPlayingDesired={ytIsPlaying}
            seekRequest={ytSeekRequest}
            showVideo={ytShowVideo}
            onStateUpdate={onYtStateUpdate}
            onProgress={onYtProgress}
            onEmbedError={onYtEmbedError}
          />
        </div>
      )}

      {/* Active Local Uploaded Audio Player */}
      {activeTrack && (
        <div className="animate-fade-slide-up mt-3 rounded-lg border border-cyan-400/35 bg-cyan-950/35 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {isPlaying && <AudioEqualizer mode="speaking" barCount={4} />}
                <p className="truncate text-xs font-semibold text-cyan-200">
                  {isPlaying ? 'Now Playing' : 'Paused'}: {activeTrack.title}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onTogglePlayPause}
                aria-label={isPlaying ? `Pause ${activeTrack.title}` : `Resume ${activeTrack.title}`}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-cyan-400 text-slate-950 transition-colors hover:bg-cyan-300"
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={onStopPlayback}
                aria-label="Stop song playback"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-cyan-400/30 bg-[#040B18] text-cyan-200 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/40"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums text-slate-300">
              {formatTrackDuration(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration > 0 ? Math.floor(duration) : 100}
              value={duration > 0 ? Math.min(Math.floor(currentTime), Math.floor(duration)) : 0}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Song playback progress"
              className="h-1.5 w-full cursor-pointer accent-cyan-400"
            />
            <span className="font-mono text-[11px] tabular-nums text-slate-300">
              {formatTrackDuration(duration)}
            </span>
          </div>
        </div>
      )}

      {songStatus && (
        <p role="status" aria-live="polite" className="mt-2.5 text-xs font-medium text-cyan-300">
          {songStatus}
        </p>
      )}

      {/* Track List */}
      <ul aria-label="Song library tracks" className="mt-3 space-y-2">
        {tracks.map((track) => {
          const isCurrent = track.id === currentTrackId;
          const isTrackPlaying = isCurrent && isPlaying;

          return (
            <li
              key={track.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                isCurrent
                  ? 'border-cyan-400/50 bg-cyan-950/35'
                  : 'border-cyan-400/20 bg-[#040B18]/85'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-100">{track.title}</p>
                <p className="truncate text-[11px] text-slate-400">
                  {track.hasAudio
                    ? track.fileName || 'Uploaded audio ready'
                    : youtubeConnected
                      ? 'Plays via YouTube or local upload'
                      : 'No audio uploaded yet'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {track.hasAudio ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        isCurrent ? onTogglePlayPause() : onPlayTrack(track)
                      }
                      aria-label={
                        isTrackPlaying ? `Pause ${track.title}` : `Play ${track.title}`
                      }
                      className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md bg-cyan-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors hover:bg-cyan-300"
                    >
                      {isTrackPlaying ? (
                        <>
                          <Pause className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestUpload(track.id)}
                      aria-label={`Replace audio for ${track.title}`}
                      title="Replace audio file"
                      className="inline-flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-md border border-cyan-400/25 bg-[#040B18] text-cyan-200 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/40"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveTrack(track)}
                      aria-label={`Remove audio for ${track.title}`}
                      title={track.isPresetSlot ? 'Remove uploaded audio' : 'Delete song'}
                      className="inline-flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-md border border-cyan-400/20 bg-[#040B18] text-slate-400 transition-colors hover:border-red-400/50 hover:bg-red-950/60 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <div className="flex items-center gap-1">
                    {youtubeConnected && (
                      <button
                        type="button"
                        onClick={() => onPlayYouTubeQuery(track.title)}
                        aria-label={`Play ${track.title} on YouTube`}
                        className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md bg-cyan-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors hover:bg-cyan-300"
                      >
                        <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                        <span>YouTube</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRequestUpload(track.id)}
                      aria-label={`Upload audio for ${track.title}`}
                      className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-950/35 px-2.5 py-1 text-[11px] font-semibold text-cyan-100 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/45"
                    >
                      <Upload className="h-3 w-3" aria-hidden="true" />
                      <span>Upload</span>
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() => onRequestUpload(undefined)}
        className="mt-3 inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-3 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
      >
        <Plus className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
        <span>Upload Another Song (MP3 / WAV / M4A)</span>
      </button>
    </section>
  );
}
