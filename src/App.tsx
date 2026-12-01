import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X, Youtube } from 'lucide-react';
import { ChatWorkspace } from './components/ChatWorkspace';
import { EmergencySidebar } from './components/EmergencySidebar';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { JarvisBackground } from './components/JarvisBackground';
import { LiveModePanel } from './components/LiveModePanel';
import { MemoryPanel } from './components/MemoryPanel';
import { OfflineProtocolsDialog } from './components/OfflineProtocolsDialog';
import { SongLibraryPanel } from './components/SongLibraryPanel';
import { TopBar } from './components/TopBar';
import { VoicePanel } from './components/VoicePanel';
import { WeatherDashboard } from './components/WeatherDashboard';
import {
  INITIAL_WELCOME_MESSAGE,
  classifyDisasterQuery,
  getOfflineSafetyProtocol,
  resolveVoiceOption,
  validatePrompt,
  type ChatMessage,
  type LanguageMode,
  type VoiceOption,
} from './utils/disasterLogic';
import {
  preparePhotoFileForUpload,
  type AttachedPhoto,
} from './utils/imageLogic';
import {
  addMemoryNote,
  extractRememberDirective,
  isMemorySaved,
  loadStoredMemories,
  loadStoredMessages,
  loadStoredPreferences,
  removeMemoryNote,
  saveStoredMemories,
  saveStoredMessages,
  saveStoredPreferences,
  type MemoryNote,
} from './utils/memoryLogic';
import {
  DEFAULT_PRESET_SONGS,
  deriveSongTitleFromFilename,
  detectSongRequest,
  pickSongToPlay,
  type SongTrackMeta,
  type YouTubeVideoItem,
} from './utils/songLogic';
import {
  deleteStoredSong,
  loadAllStoredSongs,
  saveStoredSong,
} from './utils/songStorage';
import {
  clearAccessToken,
  getAuthToken,
  googleSignIn,
  initAuth,
  logout,
  refreshAuthToken,
  setAutoCaptureEnabled,
} from './utils/youtubeAuth';
import {
  DEFAULT_LOCATION,
  assessLocalHazardRisk,
  getSmartFollowUpPrompts,
  type ImdWarningStatus,
  type LiveWeatherData,
  type WeatherLocation,
} from './utils/weatherLogic';
import {
  DEFAULT_RIVER_ID,
  INDIAN_RIVER_STATIONS,
  type LiveRiverData,
  type RiverStationPreset,
} from './utils/riverLogic';

function formatTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createInitialMessages(): ChatMessage[] {
  return [
    {
      id: 'welcome-msg',
      role: 'ai',
      text: INITIAL_WELCOME_MESSAGE,
      category: 'greeting',
      source: 'gemini',
      timestamp: formatTime(),
    },
  ];
}

export default function App() {
  const initialPrefs = useMemo(() => loadStoredPreferences(), []);

  const [memories, setMemories] = useState<MemoryNote[]>(() => loadStoredMemories());
  const [memoryNotice, setMemoryNotice] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(
    () => loadStoredMessages() ?? createInitialMessages(),
  );
  const [inputValue, setInputValue] = useState('');
  const [attachedPhoto, setAttachedPhoto] = useState<AttachedPhoto | null>(null);
  const [isPreparingPhoto, setIsPreparingPhoto] = useState(false);
  const [language, setLanguage] = useState<LanguageMode>(() => initialPrefs.language ?? 'auto');
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [selectedVoice, setSelectedVoice] = useState(() => initialPrefs.voiceId ?? '');
  const [voiceStatus, setVoiceStatus] = useState('Connecting to voice service...');
  const [isLoadingVoices, setIsLoadingVoices] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(() => initialPrefs.autoSpeak ?? true);
  const [interactionMode, setInteractionMode] = useState<'text' | 'live'>('text');
  const [autoStartLive, setAutoStartLive] = useState(false);

  const [dialogMode, setDialogMode] = useState<'protocols' | 'helpline' | null>(null);

  const [selectedLocation, setSelectedLocation] = useState<WeatherLocation>(
    () => initialPrefs.location ?? DEFAULT_LOCATION,
  );
  const [weather, setWeather] = useState<LiveWeatherData | null>(null);
  const [imdStatus, setImdStatus] = useState<ImdWarningStatus | null>(null);
  const [isLoadingWeather, setIsLoadingWeather] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [selectedRiverId, setSelectedRiverId] = useState<string>(DEFAULT_RIVER_ID);
  const [riverData, setRiverData] = useState<LiveRiverData | null>(null);
  const [riverStations, setRiverStations] = useState<RiverStationPreset[]>(INDIAN_RIVER_STATIONS);
  const [isLoadingRiver, setIsLoadingRiver] = useState(true);
  const [riverError, setRiverError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const speakRequestIdRef = useRef(0);
  const weatherFetchIdRef = useRef(0);
  const riverFetchIdRef = useRef(0);
  const memoryNoticeTimerRef = useRef<number | null>(null);

  const [songTracks, setSongTracks] = useState<SongTrackMeta[]>(() =>
    DEFAULT_PRESET_SONGS.map((s) => ({ ...s })),
  );
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isSongPlaying, setIsSongPlaying] = useState(false);
  const [songCurrentTime, setSongCurrentTime] = useState(0);
  const [songDuration, setSongDuration] = useState(0);
  const [songStatus, setSongStatus] = useState<string | null>(null);

  const [youtubeConnected, setYoutubeConnected] = useState(false);
  const [accountLabel, setAccountLabel] = useState<string | null>(null);
  const [youtubeChannelTitle, setYoutubeChannelTitle] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [autoCaptureAccount, setAutoCaptureAccount] = useState<boolean>(
    () => initialPrefs.autoCaptureAccount ?? true,
  );
  const [isAutoCapturedSession, setIsAutoCapturedSession] = useState(false);
  const [authBanner, setAuthBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
    showSignIn?: boolean;
  } | null>(null);
  const [isSearchingYouTube, setIsSearchingYouTube] = useState(false);
  const [youtubeQueue, setYoutubeQueue] = useState<YouTubeVideoItem[]>([]);
  const [youtubeQueueIndex, setYoutubeQueueIndex] = useState(0);
  const [ytPlayCommandSeq, setYtPlayCommandSeq] = useState(0);
  const [ytIsPlaying, setYtIsPlaying] = useState(false);
  const [ytCurrentTime, setYtCurrentTime] = useState(0);
  const [ytDuration, setYtDuration] = useState(0);
  const [ytSeekRequest, setYtSeekRequest] = useState<{ seconds: number; seq: number } | null>(
    null,
  );
  const [ytShowVideo, setYtShowVideo] = useState(false);

  const songAudioRef = useRef<HTMLAudioElement | null>(null);
  const songUrlsRef = useRef<Map<string, string>>(new Map());
  const songFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadSlotRef = useRef<string | undefined>(undefined);
  const ytQueueRef = useRef<YouTubeVideoItem[]>([]);
  const ytQueueIndexRef = useRef(0);
  const authBannerTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadAllStoredSongs().then((records) => {
      if (cancelled) return;
      const merged: SongTrackMeta[] = DEFAULT_PRESET_SONGS.map((preset) => ({ ...preset }));

      for (const rec of records) {
        const objectUrl = URL.createObjectURL(rec.blob);
        const existingUrl = songUrlsRef.current.get(rec.id);
        if (existingUrl) URL.revokeObjectURL(existingUrl);
        songUrlsRef.current.set(rec.id, objectUrl);

        const idx = merged.findIndex((t) => t.id === rec.id);
        const meta: SongTrackMeta = {
          id: rec.id,
          title: rec.title,
          artist: rec.artist,
          isPresetSlot: rec.isPresetSlot,
          hasAudio: true,
          fileName: rec.fileName,
          mimeType: rec.mimeType,
          sizeBytes: rec.sizeBytes,
          addedAt: rec.addedAt,
        };
        if (idx >= 0) {
          merged[idx] = meta;
        } else {
          merged.push(meta);
        }
      }
      setSongTracks(merged);
    });

    return () => {
      cancelled = true;
      songAudioRef.current?.pause();
      songUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      songUrlsRef.current.clear();
    };
  }, []);

  const loadYouTubeProfile = useCallback(async (token: string) => {
    try {
      const res = await fetch('/api/youtube/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { channelTitle?: string | null };
      if (data.channelTitle) {
        setYoutubeChannelTitle(data.channelTitle);
      }
    } catch {
      // Optional channel label lookup; non-fatal
    }
  }, []);

  const showAuthBanner = useCallback(
    (
      next: { type: 'success' | 'error' | 'info'; message: string; showSignIn?: boolean } | null,
      autoHideMs?: number,
    ) => {
      if (authBannerTimerRef.current) {
        window.clearTimeout(authBannerTimerRef.current);
        authBannerTimerRef.current = null;
      }
      setAuthBanner(next);
      if (next && autoHideMs) {
        authBannerTimerRef.current = window.setTimeout(() => {
          setAuthBanner(null);
          authBannerTimerRef.current = null;
        }, autoHideMs);
      }
    },
    [],
  );

  useEffect(() => {
    void setAutoCaptureEnabled(autoCaptureAccount);
  }, [autoCaptureAccount]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token, meta) => {
        const label = user.displayName || user.email || 'Google Account';
        setYoutubeConnected(true);
        setIsAutoCapturedSession(Boolean(meta?.autoCaptured));
        setAccountLabel(label);
        void loadYouTubeProfile(token);
        if (meta?.autoCaptured) {
          setSongStatus(`Account auto-captured (${label}) — YouTube ready.`);
          setAuthBanner((prev) => (prev?.showSignIn ? null : prev));
        }
      },
      (user) => {
        setYoutubeConnected(false);
        setIsAutoCapturedSession(false);
        setYoutubeChannelTitle(null);
        const label = user ? user.displayName || user.email || null : null;
        setAccountLabel(label);
        if (user && !autoCaptureAccount) {
          showAuthBanner({
            type: 'info',
            message: `Google account (${label || 'saved'}) detected — reconnect karne ke liye "Sign in with Google" par click karein ya Auto-capture ON karein.`,
            showSignIn: true,
          });
        }
      },
    );
    return () => {
      unsubscribe();
      if (authBannerTimerRef.current) {
        window.clearTimeout(authBannerTimerRef.current);
      }
    };
  }, [autoCaptureAccount, loadYouTubeProfile, showAuthBanner]);

  useEffect(() => {
    saveStoredMemories(memories);
  }, [memories]);

  useEffect(() => {
    saveStoredMessages(messages);
  }, [messages]);

  useEffect(() => {
    saveStoredPreferences({
      language,
      voiceId: selectedVoice || undefined,
      autoSpeak,
      location: selectedLocation,
      autoCaptureAccount,
    });
  }, [autoCaptureAccount, autoSpeak, language, selectedLocation, selectedVoice]);

  const showMemoryNotice = useCallback((notice: string) => {
    setMemoryNotice(notice);
    if (memoryNoticeTimerRef.current) {
      window.clearTimeout(memoryNoticeTimerRef.current);
    }
    memoryNoticeTimerRef.current = window.setTimeout(() => {
      setMemoryNotice(null);
      memoryNoticeTimerRef.current = null;
    }, 3200);
  }, []);

  const handleAddMemory = useCallback(
    (rawText: string, source: MemoryNote['source'] = 'manual') => {
      const result = addMemoryNote(memories, rawText, source);
      if (result.added && result.note) {
        setMemories(result.notes);
        showMemoryNotice(`Remembered: "${result.note.text}"`);
      } else if (result.duplicate) {
        showMemoryNotice('That detail is already in your Remembered Details.');
      }
      return result;
    },
    [memories, showMemoryNotice],
  );

  const handleRemoveMemory = useCallback((id: string) => {
    setMemories((prev) => removeMemoryNote(prev, id));
  }, []);

  const handleClearMemories = useCallback(() => {
    setMemories([]);
    showMemoryNotice('Cleared all remembered details.');
  }, [showMemoryNotice]);

  const checkMemorySaved = useCallback(
    (text: string) => isMemorySaved(memories, text),
    [memories],
  );

  const memoryTexts = useMemo(() => memories.map((m) => m.text), [memories]);

  const stopSongPlayback = useCallback(() => {
    if (songAudioRef.current) {
      songAudioRef.current.pause();
      songAudioRef.current.currentTime = 0;
    }
    setIsSongPlaying(false);
    setSongCurrentTime(0);
  }, []);

  const stopVoice = useCallback(() => {
    speakRequestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setIsSpeaking(false);
    setVoiceStatus('Voice stopped');
  }, []);

  const stopYouTubePlayback = useCallback(() => {
    ytQueueRef.current = [];
    ytQueueIndexRef.current = 0;
    setYoutubeQueue([]);
    setYoutubeQueueIndex(0);
    setYtIsPlaying(false);
    setYtCurrentTime(0);
    setYtDuration(0);
  }, []);

  const handlePlaySongTrack = useCallback(
    async (track: SongTrackMeta) => {
      const url = songUrlsRef.current.get(track.id);
      if (!url) {
        setSongStatus(`Upload audio file for "${track.title}" first.`);
        return;
      }

      stopVoice();
      stopYouTubePlayback();
      if (!songAudioRef.current) {
        songAudioRef.current = new Audio();
      }
      const player = songAudioRef.current;
      player.pause();
      player.src = url;
      player.currentTime = 0;

      player.onloadedmetadata = () => {
        setSongDuration(Number.isFinite(player.duration) ? player.duration : 0);
      };
      player.ontimeupdate = () => {
        setSongCurrentTime(player.currentTime || 0);
      };
      player.onended = () => {
        setIsSongPlaying(false);
        setSongCurrentTime(0);
        setSongStatus(`Finished playing "${track.title}".`);
      };
      player.onerror = () => {
        setIsSongPlaying(false);
        setSongStatus(`Unable to play "${track.title}" audio file.`);
      };

      setCurrentTrackId(track.id);
      setSongDuration(0);
      setSongCurrentTime(0);
      try {
        await player.play();
        setIsSongPlaying(true);
        setSongStatus(`Playing: ${track.title}`);
      } catch {
        setIsSongPlaying(false);
        setSongStatus(`Loaded "${track.title}" — click Play in Music Player to listen.`);
      }
    },
    [stopVoice, stopYouTubePlayback],
  );

  const handleToggleSongPlayPause = useCallback(() => {
    const player = songAudioRef.current;
    if (!player || !currentTrackId) return;
    if (isSongPlaying) {
      player.pause();
      setIsSongPlaying(false);
    } else {
      stopVoice();
      void player
        .play()
        .then(() => setIsSongPlaying(true))
        .catch(() => setIsSongPlaying(false));
    }
  }, [currentTrackId, isSongPlaying, stopVoice]);

  const handleSeekSong = useCallback((seconds: number) => {
    if (!songAudioRef.current) return;
    songAudioRef.current.currentTime = Math.max(0, seconds);
    setSongCurrentTime(seconds);
  }, []);

  const handleRequestSongUpload = useCallback((slotTrackId?: string) => {
    pendingUploadSlotRef.current = slotTrackId;
    if (songFileInputRef.current) {
      songFileInputRef.current.value = '';
      songFileInputRef.current.click();
    }
  }, []);

  const handleSongFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      const targetSlotId = pendingUploadSlotRef.current;
      pendingUploadSlotRef.current = undefined;
      if (!file) return;

      const existingSlot = targetSlotId
        ? songTracks.find((t) => t.id === targetSlotId)
        : undefined;

      const trackId = existingSlot ? existingSlot.id : `song-${Date.now()}`;
      const title = existingSlot
        ? existingSlot.title
        : deriveSongTitleFromFilename(file.name);
      const nextMeta: SongTrackMeta = {
        id: trackId,
        title,
        artist: existingSlot ? 'Uploaded audio ready' : 'Custom uploaded song',
        isPresetSlot: Boolean(existingSlot?.isPresetSlot),
        hasAudio: true,
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
        sizeBytes: file.size,
        addedAt: new Date().toISOString(),
      };

      const objectUrl = URL.createObjectURL(file);
      const prevUrl = songUrlsRef.current.get(trackId);
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      songUrlsRef.current.set(trackId, objectUrl);

      setSongTracks((prev) => {
        const idx = prev.findIndex((t) => t.id === trackId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = nextMeta;
          return updated;
        }
        return [...prev, nextMeta];
      });

      await saveStoredSong(nextMeta, file, file.name);
      setSongStatus(`Uploaded "${title}"! Playing now...`);
      void handlePlaySongTrack(nextMeta);
    },
    [handlePlaySongTrack, songTracks],
  );

  const handleRemoveSongTrack = useCallback(
    async (track: SongTrackMeta) => {
      if (currentTrackId === track.id) {
        stopSongPlayback();
        setCurrentTrackId(null);
      }
      const prevUrl = songUrlsRef.current.get(track.id);
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
        songUrlsRef.current.delete(track.id);
      }
      await deleteStoredSong(track.id);

      setSongTracks((prev) => {
        if (track.isPresetSlot) {
          return prev.map((t) =>
            t.id === track.id
              ? {
                  ...t,
                  hasAudio: false,
                  fileName: undefined,
                  mimeType: undefined,
                  sizeBytes: undefined,
                }
              : t,
          );
        }
        return prev.filter((t) => t.id !== track.id);
      });
      setSongStatus(
        track.isPresetSlot
          ? `Removed audio for "${track.title}".`
          : `Deleted "${track.title}" from library.`,
      );
    },
    [currentTrackId, stopSongPlayback],
  );

  const activeYouTubeVideo = youtubeQueue[youtubeQueueIndex] ?? null;

  const searchAndPlayYouTubeSong = useCallback(
    async (query: string): Promise<{ ok: boolean; video?: YouTubeVideoItem; error?: string; needsAuth?: boolean }> => {
      let token = await getAuthToken();
      if (!token) {
        setYoutubeConnected(false);
        return {
          ok: false,
          needsAuth: true,
          error: 'Please sign in with Google to connect your YouTube account first.',
        };
      }

      setIsSearchingYouTube(true);
      setSongStatus(`Searching YouTube for "${query}"...`);

      try {
        let res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        let data = (await res.json()) as {
          videos?: YouTubeVideoItem[];
          error?: string;
          needsAuth?: boolean;
        };

        if (res.status === 401 || data.needsAuth) {
          const refreshed = await refreshAuthToken();
          if (refreshed) {
            token = refreshed;
            res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            data = (await res.json()) as {
              videos?: YouTubeVideoItem[];
              error?: string;
              needsAuth?: boolean;
            };
          }
        }

        if (res.status === 401 || data.needsAuth) {
          clearAccessToken();
          setYoutubeConnected(false);
          setSongStatus('Google session expired — click Sign in with Google to reconnect YouTube.');
          return {
            ok: false,
            needsAuth: true,
            error: data.error || 'Google session expired. Please sign in again.',
          };
        }

        if (!res.ok) {
          const msg = data.error || `YouTube search failed (${res.status}).`;
          setSongStatus(msg);
          return { ok: false, error: msg };
        }

        const videos = Array.isArray(data.videos) ? data.videos : [];
        if (videos.length === 0) {
          const msg = `No playable YouTube match found for "${query}".`;
          setSongStatus(msg);
          return { ok: false, error: msg };
        }

        stopVoice();
        stopSongPlayback();
        setCurrentTrackId(null);

        ytQueueRef.current = videos;
        ytQueueIndexRef.current = 0;
        setYoutubeQueue(videos);
        setYoutubeQueueIndex(0);
        setYtCurrentTime(0);
        setYtDuration(0);
        setYtIsPlaying(true);
        setYtPlayCommandSeq((n) => n + 1);
        setSongStatus(`Playing on YouTube (background): ${videos[0].title}`);

        return { ok: true, video: videos[0] };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach YouTube search.';
        setSongStatus(msg);
        return { ok: false, error: msg };
      } finally {
        setIsSearchingYouTube(false);
      }
    },
    [stopSongPlayback, stopVoice],
  );

  const handleToggleAutoCapture = useCallback(
    (enabled: boolean) => {
      setAutoCaptureAccount(enabled);
      void setAutoCaptureEnabled(enabled);
      setSongStatus(
        enabled
          ? 'Auto-capture enabled — aapka Google account reload par automatically connected rahega.'
          : 'Auto-capture off — ab page close hone ke baad dobara sign in karna hoga.',
      );
    },
    [],
  );

  const handleGoogleSignIn = useCallback(
    async (pendingSongQuery?: string, options?: { forceAccountSelect?: boolean }) => {
      if (isSigningIn) return;
      setIsSigningIn(true);
      setErrorBanner(null);
      showAuthBanner({
        type: 'info',
        message: 'Google Sign-In window open ho rahi hai — apna account select karke YouTube access Allow karein...',
      });

      try {
        const { user, accessToken } = await googleSignIn(options);
        const label = user.displayName || user.email || 'Google Account';
        setYoutubeConnected(true);
        setIsAutoCapturedSession(false);
        setAccountLabel(label);
        setSongStatus('YouTube account connected & auto-saved! Ab baar-baar sign in nahi karna padega.');
        showAuthBanner(
          {
            type: 'success',
            message: `YouTube connected (${label})! Account automatically save ho gaya hai — reload par dobara sign in nahi karna padega.`,
          },
          7000,
        );
        void loadYouTubeProfile(accessToken);

        if (pendingSongQuery && pendingSongQuery.trim()) {
          const res = await searchAndPlayYouTubeSong(pendingSongQuery.trim());
          if (res.ok && res.video) {
            setMessages((prev) => [
              ...prev,
              {
                id: `ai-${Date.now()}`,
                role: 'ai',
                text: `YouTube connected! Abhi background mein play kar raha hoon: "${res.video!.title}" (${res.video!.channelTitle}).`,
                category: 'general',
                source: 'gemini',
                timestamp: formatTime(),
              },
            ]);
          }
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.';
        setSongStatus(message);
        showAuthBanner({
          type: 'error',
          message,
          showSignIn: true,
        });
      } finally {
        setIsSigningIn(false);
      }
    },
    [isSigningIn, loadYouTubeProfile, searchAndPlayYouTubeSong, showAuthBanner],
  );

  const handleGoogleSignOut = useCallback(async () => {
    stopYouTubePlayback();
    await logout();
    setYoutubeConnected(false);
    setIsAutoCapturedSession(false);
    setAccountLabel(null);
    setYoutubeChannelTitle(null);
    setSongStatus('Disconnected Google / YouTube account.');
    showAuthBanner(
      {
        type: 'info',
        message: 'Google / YouTube account disconnected.',
      },
      4000,
    );
  }, [showAuthBanner, stopYouTubePlayback]);

  const handleNextYtMatch = useCallback(() => {
    const queue = ytQueueRef.current;
    if (queue.length <= 1) return;
    const nextIdx = (ytQueueIndexRef.current + 1) % queue.length;
    ytQueueIndexRef.current = nextIdx;
    setYoutubeQueueIndex(nextIdx);
    setYtCurrentTime(0);
    setYtDuration(0);
    setYtIsPlaying(true);
    setYtPlayCommandSeq((n) => n + 1);
    setSongStatus(`Playing on YouTube (background): ${queue[nextIdx].title}`);
  }, []);

  const handleYtEmbedError = useCallback(
    (errorCode: number) => {
      const queue = ytQueueRef.current;
      const nextIdx = ytQueueIndexRef.current + 1;
      if (nextIdx < queue.length) {
        ytQueueIndexRef.current = nextIdx;
        setYoutubeQueueIndex(nextIdx);
        setYtCurrentTime(0);
        setYtDuration(0);
        setYtIsPlaying(true);
        setYtPlayCommandSeq((n) => n + 1);
        setSongStatus(
          `Video unavailable for embed (${errorCode}) — switching to: ${queue[nextIdx].title}`,
        );
      } else {
        setYtIsPlaying(false);
        setSongStatus(
          `Unable to embed that track directly (error ${errorCode}) — click "Open on YouTube" above.`,
        );
      }
    },
    [],
  );

  const handleShouldHandleLiveSong = useCallback(
    (promptText: string): boolean => {
      const detection = detectSongRequest(promptText, songTracks);
      return detection.isSongRequest;
    },
    [songTracks],
  );

  const handleLiveSongCommand = useCallback(
    async (promptText: string): Promise<string | null> => {
      const songAction = pickSongToPlay(
        detectSongRequest(promptText, songTracks),
        songTracks,
        youtubeConnected,
      );
      if (songAction.action === 'play') {
        void handlePlaySongTrack(songAction.track);
        return `Abhi play kar raha hoon: ${songAction.track.title} (Music & Song Player mein control available hai).`;
      }
      if (songAction.action === 'youtube') {
        const res = await searchAndPlayYouTubeSong(songAction.query);
        if (res.ok && res.video) {
          return `YouTube background mein play ho raha hai: ${res.video.title} (${res.video.channelTitle}).`;
        }
        return res.error || `Could not play "${songAction.query}" on YouTube.`;
      }
      if (songAction.action === 'needs_youtube_auth') {
        return `"${songAction.query || 'Yeh song'}" YouTube background mein chalane ke liye Music & Song Player ya top bar mein "Sign in with Google" par click karke apna YouTube account connect karein.`;
      }
      if (songAction.action === 'needs_upload') {
        return `"${songAction.track.title}" play karne ke liye Google se sign in karke YouTube connect karein, ya Music & Song Player mein MP3 upload karein.`;
      }
      return null;
    },
    [handlePlaySongTrack, searchAndPlayYouTubeSong, songTracks, youtubeConnected],
  );

  const loadVoices = useCallback(async () => {
    setIsLoadingVoices(true);
    setVoiceStatus('Loading voices...');

    try {
      const response = await fetch('/api/voices');
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Voice service error');
      }

      const loadedVoices: VoiceOption[] = Array.isArray(data.voices) ? data.voices : [];
      setVoices(loadedVoices);

      if (loadedVoices.length > 0) {
        setSelectedVoice((prev) =>
          loadedVoices.some((v) => v.voice_id === prev)
            ? prev
            : loadedVoices[0].voice_id,
        );
        setVoiceStatus('Voices loaded successfully');
      } else {
        setVoiceStatus('No voices available');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load voices';
      setVoiceStatus(message);
    } finally {
      setIsLoadingVoices(false);
    }
  }, []);

  const fetchWeatherForLocation = useCallback(
    async (loc: WeatherLocation, forceRefresh = false) => {
      const fetchId = ++weatherFetchIdRef.current;
      setIsLoadingWeather(true);
      if (!forceRefresh) {
        setWeatherError(null);
      }

      try {
        const params = new URLSearchParams({
          id: loc.id,
          name: loc.name,
          district: loc.district,
          state: loc.state,
          lat: String(loc.latitude),
          lon: String(loc.longitude),
        });
        if (forceRefresh) {
          params.set('refresh', '1');
        }
        const response = await fetch(`/api/weather?${params.toString()}`);
        const data = await response.json();

        if (fetchId !== weatherFetchIdRef.current) return;

        if (data?.imd) {
          setImdStatus(data.imd as ImdWarningStatus);
        }

        if (!response.ok || !data?.weather) {
          throw new Error(data?.error || 'Weather API request failed');
        }

        const liveData = data.weather as LiveWeatherData;
        setWeather(liveData);
        setWeatherError(null);
        setLastRefreshedAt(liveData.fetchedAt || new Date().toISOString());
      } catch (error) {
        if (fetchId !== weatherFetchIdRef.current) return;
        setWeatherError(
          error instanceof Error ? error.message : 'Unable to fetch live weather.',
        );
      } finally {
        if (fetchId === weatherFetchIdRef.current) {
          setIsLoadingWeather(false);
        }
      }
    },
    [],
  );

  const fetchRiverStatus = useCallback(
    async (riverId: string, loc: WeatherLocation, forceRefresh = false) => {
      const fetchId = ++riverFetchIdRef.current;
      setIsLoadingRiver(true);
      if (!forceRefresh) {
        setRiverError(null);
      }

      try {
        const params = new URLSearchParams();
        if (riverId === 'local') {
          params.set('locId', loc.id);
          params.set('name', loc.name);
          params.set('district', loc.district);
          params.set('state', loc.state);
          params.set('lat', String(loc.latitude));
          params.set('lon', String(loc.longitude));
        } else {
          params.set('id', riverId);
        }
        if (forceRefresh) {
          params.set('refresh', '1');
        }

        const response = await fetch(`/api/river?${params.toString()}`);
        const data = await response.json();
        if (fetchId !== riverFetchIdRef.current) return;

        if (Array.isArray(data?.stations) && data.stations.length > 0) {
          setRiverStations(data.stations as RiverStationPreset[]);
        }

        if (!response.ok || !data?.river) {
          throw new Error(data?.error || 'River telemetry request failed');
        }

        setRiverData(data.river as LiveRiverData);
        setRiverError(null);
      } catch (err) {
        if (fetchId !== riverFetchIdRef.current) return;
        setRiverError(
          err instanceof Error ? err.message : 'Unable to load live river telemetry.',
        );
      } finally {
        if (fetchId === riverFetchIdRef.current) {
          setIsLoadingRiver(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void fetchWeatherForLocation(selectedLocation, false);
    const intervalId = window.setInterval(() => {
      void fetchWeatherForLocation(selectedLocation, true);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, [fetchWeatherForLocation, selectedLocation]);

  useEffect(() => {
    void fetchRiverStatus(selectedRiverId, selectedLocation, false);
    const intervalId = window.setInterval(() => {
      void fetchRiverStatus(selectedRiverId, selectedLocation, true);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, [fetchRiverStatus, selectedLocation, selectedRiverId]);

  const handleSelectLocation = useCallback((loc: WeatherLocation) => {
    setGeoMessage(null);
    setWeather(null);
    setSelectedLocation(loc);
  }, []);

  const handleUseBrowserGeolocation = useCallback(async () => {
    if (!navigator.geolocation) {
      setGeoMessage('Browser geolocation is not supported here. Search your city above instead.');
      return;
    }

    setIsLocating(true);
    setGeoMessage('Requesting your permission to detect current location...');

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        });
      });

      const lat = Number(position.coords.latitude.toFixed(5));
      const lon = Number(position.coords.longitude.toFixed(5));
      const revRes = await fetch(`/api/locations/reverse?lat=${lat}&lon=${lon}`);
      const revData = await revRes.json();

      if (!revRes.ok || !revData?.location) {
        throw new Error(revData?.error || 'Could not resolve your city from coordinates.');
      }

      const detected = revData.location as WeatherLocation;
      setWeather(null);
      setSelectedLocation(detected);
      setGeoMessage(`Using your detected location: ${detected.name}, ${detected.state}.`);
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err) {
        const code = Number((err as { code: unknown }).code);
        if (code === 1) {
          setGeoMessage('Location permission denied. Keeping your manually selected city.');
        } else if (code === 2) {
          setGeoMessage('Location position unavailable right now. Please select a city manually.');
        } else if (code === 3) {
          setGeoMessage('Location lookup timed out. Please try again or search a city.');
        } else {
          setGeoMessage('Unable to detect your location. Please select a city manually.');
        }
      } else {
        setGeoMessage(
          err instanceof Error ? err.message : 'Unable to detect your location.',
        );
      }
    } finally {
      setIsLocating(false);
    }
  }, []);

  useEffect(() => {
    loadVoices();
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, [loadVoices]);

  const speak = useCallback(
    async (text: string, voiceOverride?: string) => {
      const voiceId = voiceOverride || selectedVoice;
      if (!voiceId) {
        setVoiceStatus('Please select a voice');
        return;
      }

      if (songAudioRef.current && !songAudioRef.current.paused) {
        songAudioRef.current.pause();
        setIsSongPlaying(false);
      }
      stopVoice();
      const requestId = speakRequestIdRef.current;

      try {
        setVoiceStatus('Generating voice...');

        const response = await fetch('/api/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voice_id: voiceId,
          }),
        });

        if (requestId !== speakRequestIdRef.current) return;

        if (!response.ok) {
          let errMsg = 'Voice generation failed';
          try {
            const errJson = await response.json();
            if (errJson?.error) errMsg = errJson.error;
          } catch {
            // Keep default message if response is non-JSON
          }
          throw new Error(errMsg);
        }

        const blob = await response.blob();
        if (requestId !== speakRequestIdRef.current) return;

        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;

        const audio = new Audio(url);
        audioRef.current = audio;

        audio.onended = () => {
          if (audioUrlRef.current) {
            URL.revokeObjectURL(audioUrlRef.current);
            audioUrlRef.current = null;
          }
          audioRef.current = null;
          setIsSpeaking(false);
          setVoiceStatus('Voice finished');
        };

        audio.onerror = () => {
          setIsSpeaking(false);
          setVoiceStatus('Audio playback error');
        };

        setIsSpeaking(true);
        setVoiceStatus('Playing voice...');
        await audio.play();
      } catch (error) {
        if (requestId !== speakRequestIdRef.current) return;
        setIsSpeaking(false);
        setVoiceStatus(error instanceof Error ? error.message : 'Voice generation failed');
      }
    },
    [selectedVoice, stopVoice],
  );

  const handleAttachPhoto = useCallback(async (file: File) => {
    setErrorBanner(null);
    setIsPreparingPhoto(true);
    try {
      const prepared = await preparePhotoFileForUpload(file);
      setAttachedPhoto(prepared);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to attach selected photo.');
    } finally {
      setIsPreparingPhoto(false);
    }
  }, []);

  const handleRemoveAttachedPhoto = useCallback(() => {
    setAttachedPhoto(null);
  }, []);

  const handleSendMessage = useCallback(
    async (overrideQuestion?: string) => {
      if (isSending) return;

      const photoToSend = typeof overrideQuestion === 'string' ? null : attachedPhoto;
      const raw = typeof overrideQuestion === 'string' ? overrideQuestion : inputValue;
      const validation = validatePrompt(raw, Boolean(photoToSend));
      if (!validation.valid) {
        setErrorBanner(validation.error || 'Please enter a valid question.');
        return;
      }

      setErrorBanner(null);
      setLastFailedQuestion(null);

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: validation.text,
        timestamp: formatTime(),
        ...(photoToSend
          ? {
              imagePreviewUrl: photoToSend.previewUrl,
              imageName: photoToSend.fileName,
            }
          : {}),
      };

      setMessages((prev) => [...prev, userMessage]);
      if (typeof overrideQuestion !== 'string') {
        setInputValue('');
        if (photoToSend) {
          setAttachedPhoto(null);
        }
      }
      setIsSending(true);

      const rememberMatch = extractRememberDirective(validation.text);
      let activeMemories = memories;
      if (rememberMatch.matched && rememberMatch.fact) {
        const res = addMemoryNote(memories, rememberMatch.fact, 'auto');
        if (res.added && res.note) {
          activeMemories = res.notes;
          setMemories(res.notes);
          showMemoryNotice(`Remembered: "${res.note.text}"`);
        }
      }

      if (!photoToSend) {
        const songAction = pickSongToPlay(
          detectSongRequest(validation.text, songTracks),
          songTracks,
          youtubeConnected,
        );

        if (songAction.action === 'play') {
          void handlePlaySongTrack(songAction.track);
          const playMsg: ChatMessage = {
            id: `ai-${Date.now()}`,
            role: 'ai',
            text: `Abhi play kar raha hoon: ${songAction.track.title} — aap Music & Song Player se play, pause ya seek kar sakte hain.`,
            category: 'general',
            source: 'gemini',
            timestamp: formatTime(),
          };
          setMessages((prev) => [...prev, playMsg]);
          setIsSending(false);
          return;
        }

        if (songAction.action === 'youtube') {
          const ytRes = await searchAndPlayYouTubeSong(songAction.query);
          const ytMsg: ChatMessage = ytRes.ok && ytRes.video
            ? {
                id: `ai-${Date.now()}`,
                role: 'ai',
                text: `YouTube background mein play ho raha hai: "${ytRes.video.title}" (${ytRes.video.channelTitle}). Aap Music & Song Player se pause, seek, ya mini video dekh sakte hain.`,
                category: 'general',
                source: 'gemini',
                timestamp: formatTime(),
              }
            : {
                id: `ai-${Date.now()}`,
                role: 'ai',
                text: ytRes.error || `YouTube par "${songAction.query}" play nahi ho paya.`,
                category: 'general',
                source: 'gemini',
                timestamp: formatTime(),
                ...(ytRes.needsAuth ? { youtubeAuthAction: { songQuery: songAction.query } } : {}),
              };
          setMessages((prev) => [...prev, ytMsg]);
          setIsSending(false);
          return;
        }

        if (songAction.action === 'needs_youtube_auth') {
          const authMsg: ChatMessage = {
            id: `ai-${Date.now()}`,
            role: 'ai',
            text: `"${songAction.query || 'Yeh song'}" YouTube background mein chalane ke liye neeche button se apna Google account connect karein — sign in hote hi yeh gaana turant chal jayega!`,
            category: 'general',
            source: 'gemini',
            timestamp: formatTime(),
            youtubeAuthAction: {
              songQuery: songAction.query ?? undefined,
            },
          };
          setMessages((prev) => [...prev, authMsg]);
          setIsSending(false);
          return;
        }

        if (songAction.action === 'needs_upload') {
          const needsUploadMsg: ChatMessage = {
            id: `ai-${Date.now()}`,
            role: 'ai',
            text: `"${songAction.track.title}" play karne ke liye aap apna Google account connect karke seedhe YouTube se chala sakte hain, ya "${songAction.track.title}" ki audio file upload karein.`,
            category: 'general',
            source: 'gemini',
            timestamp: formatTime(),
            uploadAction: {
              trackId: songAction.track.id,
              trackTitle: songAction.track.title,
            },
          };
          setMessages((prev) => [...prev, needsUploadMsg]);
          setIsSending(false);
          if (autoSpeak && selectedVoice) {
            void speak(needsUploadMsg.text);
          }
          return;
        }
      }

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: validation.text,
            language,
            location: selectedLocation,
            history: messages.slice(-12).map((m) => ({ role: m.role, text: m.text })),
            memories: activeMemories.map((m) => m.text),
            songs: songTracks.map((t) => ({ title: t.title, hasAudio: t.hasAudio })),
            youtubeConnected,
            ...(photoToSend
              ? {
                  image: {
                    mimeType: photoToSend.mimeType,
                    data: photoToSend.base64Data,
                  },
                }
              : {}),
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Unable to generate emergency guidance.');
        }

        const replyText: string = data.reply;
        const aiMessage: ChatMessage = {
          id: `ai-${Date.now()}`,
          role: 'ai',
          text: replyText,
          category: data.category || classifyDisasterQuery(validation.text),
          source: 'gemini',
          timestamp: formatTime(),
          ...(Array.isArray(data.sources) && data.sources.length > 0
            ? { sources: data.sources }
            : {}),
        };

        setMessages((prev) => [...prev, aiMessage]);

        if (autoSpeak && selectedVoice) {
          void speak(replyText);
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Assistant request failed.';
        setErrorBanner(message);
        setLastFailedQuestion(validation.text);
      } finally {
        setIsSending(false);
      }
    },
    [
      attachedPhoto,
      autoSpeak,
      handlePlaySongTrack,
      inputValue,
      isSending,
      language,
      memories,
      messages,
      searchAndPlayYouTubeSong,
      selectedLocation,
      selectedVoice,
      showMemoryNotice,
      songTracks,
      speak,
      youtubeConnected,
    ],
  );

  const handleUseOfflineFallback = useCallback(() => {
    if (!lastFailedQuestion) return;
    const protocolText = getOfflineSafetyProtocol(lastFailedQuestion, language);
    const offlineMessage: ChatMessage = {
      id: `offline-${Date.now()}`,
      role: 'ai',
      text: protocolText,
      category: classifyDisasterQuery(lastFailedQuestion),
      source: 'offline',
      timestamp: formatTime(),
    };
    setMessages((prev) => [...prev, offlineMessage]);
    setErrorBanner(null);
    setLastFailedQuestion(null);
  }, [language, lastFailedQuestion]);

  const handleClearChat = useCallback(() => {
    stopVoice();
    setMessages(createInitialMessages());
    setErrorBanner(null);
    setLastFailedQuestion(null);
  }, [stopVoice]);

  const handleCopyMessage = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(id);
      setTimeout(() => setCopiedMessageId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  }, []);

  const localRisk = useMemo(
    () => assessLocalHazardRisk(selectedLocation, weather, imdStatus),
    [selectedLocation, weather, imdStatus],
  );

  const lastAiCategory = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'ai' && messages[i].category && messages[i].category !== 'greeting') {
        return messages[i].category;
      }
    }
    return undefined;
  }, [messages]);

  const smartFollowUps = useMemo(
    () => getSmartFollowUpPrompts(selectedLocation, weather, localRisk, lastAiCategory, language),
    [selectedLocation, weather, localRisk, lastAiCategory, language],
  );

  const handleSmartRiskBriefing = useCallback(
    (prompt: string) => {
      setAutoStartLive(false);
      setInteractionMode('text');
      void handleSendMessage(prompt);
      const target = document.getElementById('assistant');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [handleSendMessage],
  );

  return (
    <div className="relative min-h-screen overflow-x-hidden jarvis-canvas text-slate-100">
      <JarvisBackground />

      <div className="relative z-10">
        <TopBar
          onOpenEmergencyModal={() => setDialogMode('helpline')}
          onOpenProtocolsModal={() => setDialogMode('protocols')}
          youtubeConnected={youtubeConnected}
          accountLabel={youtubeChannelTitle || accountLabel}
          isSigningIn={isSigningIn}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onGoogleSignOut={() => void handleGoogleSignOut()}
        />

        <main className="mx-auto max-w-[1200px] px-4 py-5 sm:px-6 lg:px-8">
        {authBanner && (
          <div
            role={authBanner.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            data-testid="youtube-auth-banner"
            className={`animate-fade-slide-up mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm ${
              authBanner.type === 'error'
                ? 'border-red-400/50 bg-red-950/65 text-red-100'
                : authBanner.type === 'success'
                  ? 'border-emerald-400/50 bg-emerald-950/55 text-emerald-100'
                  : 'border-cyan-400/40 bg-cyan-950/55 text-cyan-100'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {authBanner.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
              ) : authBanner.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : (
                <Youtube className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
              )}
              <span className="font-medium leading-snug">{authBanner.message}</span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {authBanner.showSignIn && !youtubeConnected && (
                <GoogleSignInButton
                  onClick={() => void handleGoogleSignIn()}
                  disabled={isSigningIn}
                  label={isSigningIn ? 'Connecting...' : 'Sign in with Google'}
                  compact
                />
              )}
              <button
                type="button"
                onClick={() => showAuthBanner(null)}
                aria-label="Dismiss notification"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/25 text-slate-300 transition-colors hover:bg-black/45 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Hero Context Header */}
        <div className="mb-5 border-b border-cyan-400/20 pb-4">
          <p className="text-xs font-semibold tracking-wider text-cyan-300">
            Iconic AI · Created by Akarshit Dixit · Hindi · English · Hinglish
          </p>
          <h1 className="mt-1 max-w-3xl text-balance font-display text-2xl font-bold tracking-wide text-white sm:text-[28px]">
            Immediate safety guidance for floods, earthquakes, fire, and severe weather
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-300">
            Ask a safety question in Hindi, English, or Hinglish, or choose a quick protocol below.
            For active life-threatening emergencies in India, dial{' '}
            <span className="font-mono font-semibold tabular-nums text-cyan-300">112</span>.
          </p>
        </div>

        {/* Live Weather, 7-Day Forecast, Live River & Official IMD District Warnings */}
        <WeatherDashboard
          location={selectedLocation}
          weather={weather}
          imd={imdStatus}
          risk={localRisk}
          isLoading={isLoadingWeather}
          weatherError={weatherError}
          lastRefreshedAt={lastRefreshedAt}
          onSelectLocation={handleSelectLocation}
          onRefreshWeather={() => void fetchWeatherForLocation(selectedLocation, true)}
          onUseBrowserGeolocation={handleUseBrowserGeolocation}
          onAskSmartBriefing={handleSmartRiskBriefing}
          isLocating={isLocating}
          geoMessage={geoMessage}
          riverData={riverData}
          riverStations={riverStations}
          selectedRiverId={selectedRiverId}
          isLoadingRiver={isLoadingRiver}
          riverError={riverError}
          onSelectRiver={setSelectedRiverId}
          onRefreshRiver={() => void fetchRiverStatus(selectedRiverId, selectedLocation, true)}
        />

        {/* Two-Column Command Layout */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {interactionMode === 'live' ? (
              <LiveModePanel
                selectedVoice={selectedVoice}
                selectedVoiceName={resolveVoiceOption(selectedVoice).name}
                activeLocation={selectedLocation}
                language={language}
                onLanguageChange={setLanguage}
                onSwitchToText={() => {
                  setAutoStartLive(false);
                  setInteractionMode('text');
                }}
                autoStart={autoStartLive}
                onAutoStartConsumed={() => setAutoStartLive(false)}
                smartPrompts={smartFollowUps}
                memories={memoryTexts}
                onRememberText={(text, source) => void handleAddMemory(text, source ?? 'chat')}
                isMemorySaved={checkMemorySaved}
                onShouldHandleLiveSong={handleShouldHandleLiveSong}
                onHandleLiveSongPrompt={handleLiveSongCommand}
              />
            ) : (
              <ChatWorkspace
                messages={messages}
                inputValue={inputValue}
                onInputChange={setInputValue}
                onSendMessage={handleSendMessage}
                onClearChat={handleClearChat}
                onSpeakMessage={(text) => void speak(text)}
                onUseOfflineFallback={handleUseOfflineFallback}
                language={language}
                onLanguageChange={setLanguage}
                isSending={isSending}
                errorBanner={errorBanner}
                lastFailedQuestion={lastFailedQuestion}
                copiedMessageId={copiedMessageId}
                onCopyMessage={handleCopyMessage}
                smartFollowUps={smartFollowUps}
                onRememberText={(text) => void handleAddMemory(text, 'chat')}
                isMemorySaved={checkMemorySaved}
                memoryNotice={memoryNotice}
                onRequestSongUpload={handleRequestSongUpload}
                onConnectYouTubeForSong={(songQuery) => void handleGoogleSignIn(songQuery)}
                isSigningIn={isSigningIn}
                attachedPhoto={attachedPhoto}
                onAttachPhoto={(file) => void handleAttachPhoto(file)}
                onRemoveAttachedPhoto={handleRemoveAttachedPhoto}
                isPreparingPhoto={isPreparingPhoto}
                onSwitchToLive={() => {
                  stopVoice();
                  setAutoStartLive(false);
                  setInteractionMode('live');
                }}
                onStartLiveMode={() => {
                  stopVoice();
                  setAutoStartLive(true);
                  setInteractionMode('live');
                }}
              />
            )}
          </div>

          <aside aria-label="Voice controls, saved memories, music player, and emergency helplines" className="space-y-6 lg:col-span-4">
            <VoicePanel
              voices={voices}
              selectedVoice={selectedVoice}
              onSelectVoice={setSelectedVoice}
              voiceStatus={voiceStatus}
              isLoadingVoices={isLoadingVoices}
              isSpeaking={isSpeaking}
              autoSpeak={autoSpeak}
              onToggleAutoSpeak={setAutoSpeak}
              onRefreshVoices={() => void loadVoices()}
              onStopVoice={stopVoice}
            />

            <MemoryPanel
              memories={memories}
              onAddMemory={(text) => handleAddMemory(text, 'manual')}
              onRemoveMemory={handleRemoveMemory}
              onClearMemories={handleClearMemories}
            />

            <SongLibraryPanel
              tracks={songTracks}
              currentTrackId={currentTrackId}
              isPlaying={isSongPlaying}
              currentTime={songCurrentTime}
              duration={songDuration}
              songStatus={songStatus}
              onPlayTrack={(track) => void handlePlaySongTrack(track)}
              onTogglePlayPause={handleToggleSongPlayPause}
              onStopPlayback={stopSongPlayback}
              onSeek={handleSeekSong}
              onRequestUpload={handleRequestSongUpload}
              onRemoveTrack={(track) => void handleRemoveSongTrack(track)}
              youtubeConnected={youtubeConnected}
              accountLabel={accountLabel}
              youtubeChannelTitle={youtubeChannelTitle}
              isSigningIn={isSigningIn}
              autoCaptureEnabled={autoCaptureAccount}
              isAutoCapturedSession={isAutoCapturedSession}
              onToggleAutoCapture={handleToggleAutoCapture}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onSwitchGoogleAccount={() =>
                void handleGoogleSignIn(undefined, { forceAccountSelect: true })
              }
              onGoogleSignOut={() => void handleGoogleSignOut()}
              onPlayYouTubeQuery={(q) => void searchAndPlayYouTubeSong(q)}
              isSearchingYouTube={isSearchingYouTube}
              activeYouTubeVideo={activeYouTubeVideo}
              youtubeResultsCount={youtubeQueue.length}
              ytPlayCommandSeq={ytPlayCommandSeq}
              ytIsPlaying={ytIsPlaying}
              ytCurrentTime={ytCurrentTime}
              ytDuration={ytDuration}
              ytSeekRequest={ytSeekRequest}
              ytShowVideo={ytShowVideo}
              onToggleYtShowVideo={() => setYtShowVideo((v) => !v)}
              onToggleYtPlayPause={() => setYtIsPlaying((p) => !p)}
              onNextYtMatch={handleNextYtMatch}
              onStopYtPlayback={stopYouTubePlayback}
              onSeekYt={(seconds) =>
                setYtSeekRequest((prev) => ({ seconds, seq: (prev?.seq ?? 0) + 1 }))
              }
              onYtStateUpdate={(playing, ended) => {
                setYtIsPlaying(playing);
                if (ended) {
                  setSongStatus('YouTube playback finished.');
                }
              }}
              onYtProgress={(cur, dur) => {
                setYtCurrentTime(cur);
                setYtDuration(dur);
              }}
              onYtEmbedError={handleYtEmbedError}
            />

            <EmergencySidebar
              onOpenProtocolsModal={() => setDialogMode('protocols')}
            />
          </aside>
        </div>

        <input
          ref={songFileInputRef}
          type="file"
          accept="audio/*"
          onChange={(e) => void handleSongFileSelected(e)}
          aria-label="Upload song audio file"
          className="hidden"
        />
      </main>

      <footer className="mt-10 border-t border-cyan-400/20 bg-[#040B18]/90 py-6 text-center text-xs text-slate-400">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6 lg:px-8">
          <span>
            Iconic AI · Created by Akarshit Dixit · India Emergency Helpline{' '}
            <span className="font-mono font-semibold tabular-nums text-slate-200">112</span>
          </span>
          <span className="font-semibold text-cyan-300">Powered by Devansh Shukla</span>
        </div>
      </footer>

        <OfflineProtocolsDialog
          open={dialogMode !== null}
          mode={dialogMode === 'helpline' ? 'helpline' : 'protocols'}
          onClose={() => setDialogMode(null)}
          onAskProtocol={(prompt) => void handleSendMessage(prompt)}
        />
      </div>
    </div>
  );
}
