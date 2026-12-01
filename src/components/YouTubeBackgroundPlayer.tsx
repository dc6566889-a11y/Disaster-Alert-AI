import React, { useEffect, useRef } from 'react';
import { isValidYouTubeVideoId } from '../utils/songLogic';

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YouTubePlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YouTubePlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        },
      ) => YouTubePlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YouTubePlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

interface YouTubeBackgroundPlayerProps {
  videoId: string | null;
  playCommandSeq: number;
  isPlayingDesired: boolean;
  seekRequest: { seconds: number; seq: number } | null;
  showVideo: boolean;
  onStateUpdate: (playing: boolean, ended?: boolean) => void;
  onProgress: (currentTime: number, duration: number) => void;
  onEmbedError: (errorCode: number) => void;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export function YouTubeBackgroundPlayer({
  videoId,
  playCommandSeq,
  isPlayingDesired,
  seekRequest,
  showVideo,
  onStateUpdate,
  onProgress,
  onEmbedError,
}: YouTubeBackgroundPlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const loadedVideoIdRef = useRef<string | null>(null);

  const onStateUpdateRef = useRef(onStateUpdate);
  const onProgressRef = useRef(onProgress);
  const onEmbedErrorRef = useRef(onEmbedError);
  useEffect(() => {
    onStateUpdateRef.current = onStateUpdate;
    onProgressRef.current = onProgress;
    onEmbedErrorRef.current = onEmbedError;
  }, [onEmbedError, onProgress, onStateUpdate]);

  useEffect(() => {
    if (!videoId || !isValidYouTubeVideoId(videoId)) {
      if (playerRef.current && playerReadyRef.current) {
        try {
          playerRef.current.stopVideo();
        } catch {
          // Ignore stop error
        }
      }
      loadedVideoIdRef.current = null;
      return;
    }

    let cancelled = false;

    void loadYouTubeIframeApi().then(() => {
      if (cancelled || !hostRef.current || !window.YT?.Player) return;

      if (!playerRef.current) {
        loadedVideoIdRef.current = videoId;
        playerRef.current = new window.YT.Player(hostRef.current, {
          height: '100%',
          width: '100%',
          videoId,
          playerVars: {
            autoplay: 1,
            controls: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              playerReadyRef.current = true;
              ev.target.playVideo();
            },
            onStateChange: (ev) => {
              const states = window.YT?.PlayerState;
              const playingState = states?.PLAYING ?? 1;
              const pausedState = states?.PAUSED ?? 2;
              const endedState = states?.ENDED ?? 0;

              if (ev.data === playingState) {
                onStateUpdateRef.current(true, false);
              } else if (ev.data === pausedState) {
                onStateUpdateRef.current(false, false);
              } else if (ev.data === endedState) {
                onStateUpdateRef.current(false, true);
              }
            },
            onError: (ev) => {
              onEmbedErrorRef.current(ev.data);
            },
          },
        });
      } else if (playerReadyRef.current) {
        loadedVideoIdRef.current = videoId;
        playerRef.current.loadVideoById(videoId);
        playerRef.current.playVideo();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [videoId, playCommandSeq]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !playerReadyRef.current || !videoId) return;
    try {
      if (isPlayingDesired) {
        player.playVideo();
      } else {
        player.pauseVideo();
      }
    } catch {
      // Ignore YT control timing race
    }
  }, [isPlayingDesired, videoId]);

  useEffect(() => {
    if (!seekRequest || !playerRef.current || !playerReadyRef.current) return;
    try {
      playerRef.current.seekTo(seekRequest.seconds, true);
    } catch {
      // Ignore seek timing error
    }
  }, [seekRequest]);

  useEffect(() => {
    if (!videoId) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || !playerReadyRef.current) return;
      try {
        const cur = player.getCurrentTime?.() ?? 0;
        const dur = player.getDuration?.() ?? 0;
        if (Number.isFinite(cur) && Number.isFinite(dur)) {
          onProgressRef.current(cur, dur);
        }
      } catch {
        // Ignore polling race
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [videoId]);

  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore cleanup error
      }
      playerRef.current = null;
      playerReadyRef.current = false;
    };
  }, []);

  if (!videoId || !isValidYouTubeVideoId(videoId)) {
    return null;
  }

  return (
    <div
      className={
        showVideo
          ? 'mt-3 aspect-video w-full overflow-hidden rounded-lg border border-cyan-400/35 bg-black'
          : 'pointer-events-none fixed bottom-0 right-0 h-px w-px overflow-hidden opacity-[0.01]'
      }
      aria-hidden={!showVideo}
    >
      <div ref={hostRef} className="h-full w-full" />
    </div>
  );
}
