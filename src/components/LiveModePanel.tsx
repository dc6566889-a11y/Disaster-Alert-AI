import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Hand,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  RotateCw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DEFAULT_VOICE_ID, type LanguageMode } from '../utils/disasterLogic';
import { extractRememberDirective } from '../utils/memoryLogic';
import type { SmartFollowUpPrompt, WeatherLocation } from '../utils/weatherLogic';
import { AudioEqualizer } from './AudioEqualizer';
import {
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
  type LiveConnectionState,
  type LiveTurnPhase,
  applyStartupFadeIn,
  base64Int16ToFloat32,
  buildLiveWsUrl,
  computeNextChunkStartTime,
  computeRmsLevel,
  deriveLiveStatusLabel,
  downsampleTo16kHz,
  float32ToInt16Base64,
} from '../utils/liveAudio';

interface LiveTurn {
  id: string;
  speaker: 'You' | 'Iconic AI';
  text: string;
}

interface LiveModePanelProps {
  selectedVoice: string;
  selectedVoiceName: string;
  activeLocation: WeatherLocation;
  language: LanguageMode;
  onLanguageChange: (lang: LanguageMode) => void;
  onSwitchToText: () => void;
  autoStart?: boolean;
  onAutoStartConsumed?: () => void;
  smartPrompts?: SmartFollowUpPrompt[];
  memories?: string[];
  onRememberText?: (text: string, source?: 'chat' | 'auto') => void;
  isMemorySaved?: (text: string) => boolean;
  onShouldHandleLiveSong?: (text: string) => boolean;
  onHandleLiveSongPrompt?: (text: string) => Promise<string | null>;
}

const LANGUAGE_OPTIONS: { id: LanguageMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'english', label: 'English' },
];

const MIC_WORKLET_CODE = `
class LiveMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._targetFrames = Math.max(256, Math.round(sampleRate * 0.03)); // ~30ms low-latency frames
    this._buffer = new Float32Array(this._targetFrames);
    this._offset = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channel = input[0];
    let i = 0;
    while (i < channel.length) {
      const remaining = this._targetFrames - this._offset;
      const toCopy = Math.min(remaining, channel.length - i);
      this._buffer.set(channel.subarray(i, i + toCopy), this._offset);
      this._offset += toCopy;
      i += toCopy;
      if (this._offset >= this._targetFrames) {
        const chunk = this._buffer.slice(0);
        this.port.postMessage(chunk, [chunk.buffer]);
        this._offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('live-mic-processor', LiveMicProcessor);
`;

function formatMicrophoneError(err: unknown): string {
  if (!(err instanceof Error)) {
    return 'Unable to access microphone — check browser permissions or type below.';
  }
  switch (err.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Microphone permission denied. Allow microphone access in browser settings or type below.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone hardware detected — you can type prompts below in Live Mode.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Microphone is currently in use by another app — close it and click Reconnect.';
    default:
      return `Microphone unavailable (${err.message || err.name}) — type below to continue.`;
  }
}

export function LiveModePanel({
  selectedVoice,
  selectedVoiceName,
  activeLocation,
  language,
  onLanguageChange,
  onSwitchToText,
  autoStart = false,
  onAutoStartConsumed,
  smartPrompts = [],
  memories = [],
  onRememberText,
  isMemorySaved,
  onShouldHandleLiveSong,
  onHandleLiveSongPrompt,
}: LiveModePanelProps) {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('idle');
  const [turnPhase, setTurnPhase] = useState<LiveTurnPhase>('listening');
  const [statusMessage, setStatusMessage] = useState(
    'Click START LIVE MODE or tap the microphone to begin a real-time conversation.',
  );
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [micAvailable, setMicAvailable] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [liveTurns, setLiveTurns] = useState<LiveTurn[]>([]);
  const [liveTextInput, setLiveTextInput] = useState('');

  // Refs for real-time audio/WS callbacks to prevent stale closures
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const workletUrlRef = useRef<string | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMicMutedRef = useRef(isMicMuted);
  const isSpeakerMutedRef = useRef(isSpeakerMuted);
  const connectionStateRef = useRef<LiveConnectionState>('idle');
  const turnPhaseRef = useRef<LiveTurnPhase>('listening');
  const manualStopRef = useRef(false);
  const suppressIncomingAudioRef = useRef(false);
  const hasAutoStartedRef = useRef(false);
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null);
  const memoriesRef = useRef<string[]>(memories);
  const onRememberTextRef = useRef(onRememberText);
  const onShouldHandleLiveSongRef = useRef(onShouldHandleLiveSong);
  const onHandleLiveSongPromptRef = useRef(onHandleLiveSongPrompt);
  const pendingVoiceUserTextRef = useRef('');

  useEffect(() => {
    memoriesRef.current = memories;
    if (
      connectionStateRef.current === 'connected' &&
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN
    ) {
      wsRef.current.send(JSON.stringify({ type: 'memories', memories }));
    }
  }, [memories]);

  useEffect(() => {
    onRememberTextRef.current = onRememberText;
  }, [onRememberText]);

  useEffect(() => {
    onShouldHandleLiveSongRef.current = onShouldHandleLiveSong;
  }, [onShouldHandleLiveSong]);

  useEffect(() => {
    onHandleLiveSongPromptRef.current = onHandleLiveSongPrompt;
  }, [onHandleLiveSongPrompt]);

  const setConnectionStateSync = useCallback((next: LiveConnectionState) => {
    connectionStateRef.current = next;
    setConnectionState(next);
  }, []);

  const setTurnPhaseSync = useCallback((next: LiveTurnPhase) => {
    turnPhaseRef.current = next;
    setTurnPhase(next);
  }, []);

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
  }, [isMicMuted]);

  const stopAllPlayback = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      src.onended = null;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped source
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setTurnPhaseSync('listening');
  }, [setTurnPhaseSync]);

  useEffect(() => {
    isSpeakerMutedRef.current = isSpeakerMuted;
    if (outputGainRef.current && outputCtxRef.current) {
      outputGainRef.current.gain.setTargetAtTime(
        isSpeakerMuted ? 0 : 0.95,
        outputCtxRef.current.currentTime,
        0.01,
      );
    }
    if (isSpeakerMuted) {
      stopAllPlayback();
    }
  }, [isSpeakerMuted, stopAllPlayback]);

  useEffect(() => {
    const el = transcriptContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [liveTurns]);

  const appendOrUpdateTurn = useCallback((speaker: 'You' | 'Iconic AI', chunk: string) => {
    if (!chunk) return;
    setLiveTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text}${chunk}`,
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `${speaker}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          speaker,
          text: chunk.trimStart(),
        },
      ];
    });
  }, []);

  const playPcmChunk = useCallback(
    (base64Audio: string, sampleRate = LIVE_OUTPUT_SAMPLE_RATE) => {
      if (isSpeakerMutedRef.current) return;
      const outputCtx = outputCtxRef.current;
      const outputTarget = compressorRef.current ?? outputGainRef.current ?? outputCtx?.destination;
      if (!outputCtx || !outputTarget) return;

      if (outputCtx.state === 'suspended') {
        void outputCtx.resume().catch(() => {
          setStatusMessage('Audio playback paused by browser — click anywhere or Reconnect.');
        });
      }

      const float32 = base64Int16ToFloat32(base64Audio);
      if (float32.length === 0) return;

      const wasStreamActive = activeSourcesRef.current.size > 0;
      const now = outputCtx.currentTime;
      const hadGap = !wasStreamActive || nextStartTimeRef.current <= now;
      if (hadGap) {
        applyStartupFadeIn(float32, 64);
      }

      const buffer = outputCtx.createBuffer(1, float32.length, sampleRate);
      buffer.getChannelData(0).set(float32);

      const source = outputCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(outputTarget);

      const startAt = computeNextChunkStartTime(
        now,
        nextStartTimeRef.current,
        wasStreamActive,
        0.018,
      );
      nextStartTimeRef.current = startAt + buffer.duration;

      activeSourcesRef.current.add(source);
      setTurnPhaseSync('speaking');

      source.onended = () => {
        activeSourcesRef.current.delete(source);
        try {
          source.disconnect();
        } catch {
          // Ignore disconnect error
        }
        if (activeSourcesRef.current.size === 0 && turnPhaseRef.current === 'speaking') {
          setTurnPhaseSync('listening');
        }
      };

      source.start(startAt);
    },
    [setTurnPhaseSync],
  );

  const cleanupSession = useCallback(() => {
    stopAllPlayback();

    if (workletNodeRef.current) {
      workletNodeRef.current.port.onmessage = null;
      try {
        workletNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      workletNodeRef.current = null;
    }

    if (workletUrlRef.current) {
      URL.revokeObjectURL(workletUrlRef.current);
      workletUrlRef.current = null;
    }

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      processorRef.current = null;
    }

    if (muteGainRef.current) {
      try {
        muteGainRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      muteGainRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      sourceNodeRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }

    if (compressorRef.current) {
      try {
        compressorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      compressorRef.current = null;
    }

    if (outputGainRef.current) {
      try {
        outputGainRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      outputGainRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      const staleWs = wsRef.current;
      wsRef.current = null;
      staleWs.onopen = null;
      staleWs.onmessage = null;
      staleWs.onerror = null;
      staleWs.onclose = null;
      try {
        staleWs.close();
      } catch {
        // Ignore close error
      }
    }

    setMicLevel(0);
    setTurnPhaseSync('listening');
  }, [setTurnPhaseSync, stopAllPlayback]);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      cleanupSession();
    };
  }, [cleanupSession]);

  const attachMicCapture = useCallback(
    async (micStream: MediaStream, ws: WebSocket) => {
      const inputCtx = new AudioContext({
        sampleRate: LIVE_INPUT_SAMPLE_RATE,
        latencyHint: 'interactive',
      });
      inputCtxRef.current = inputCtx;
      if (inputCtx.state === 'suspended') {
        await inputCtx.resume();
      }

      const source = inputCtx.createMediaStreamSource(micStream);
      sourceNodeRef.current = source;

      // Zero-gain sink keeps Web Audio nodes active without echoing mic audio to speakers
      const muteGain = inputCtx.createGain();
      muteGain.gain.value = 0;
      muteGainRef.current = muteGain;

      const emitPcmFrame = (rawChannel: Float32Array) => {
        if (isMicMutedRef.current || wsRef.current !== ws || ws.readyState !== WebSocket.OPEN) {
          setMicLevel(0);
          return;
        }
        const pcm16k = downsampleTo16kHz(rawChannel, inputCtx.sampleRate, LIVE_INPUT_SAMPLE_RATE);
        if (pcm16k.length === 0) return;

        const level = computeRmsLevel(pcm16k);
        setMicLevel(level);

        // Immediate client-side barge-in when user speaks clearly while AI audio is playing
        if (level > 0.14 && activeSourcesRef.current.size > 0) {
          suppressIncomingAudioRef.current = true;
          stopAllPlayback();
          ws.send(JSON.stringify({ type: 'interrupt' }));
        }

        const base64Audio = float32ToInt16Base64(pcm16k);
        ws.send(JSON.stringify({ type: 'audio', data: base64Audio }));
      };

      if (inputCtx.audioWorklet) {
        try {
          const blob = new Blob([MIC_WORKLET_CODE], { type: 'application/javascript' });
          const workletUrl = URL.createObjectURL(blob);
          workletUrlRef.current = workletUrl;
          await inputCtx.audioWorklet.addModule(workletUrl);

          if (wsRef.current !== ws) return;

          const workletNode = new AudioWorkletNode(inputCtx, 'live-mic-processor');
          workletNodeRef.current = workletNode;
          workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
            if (event.data instanceof Float32Array) {
              emitPcmFrame(event.data);
            }
          };

          source.connect(workletNode);
          workletNode.connect(muteGain);
          muteGain.connect(inputCtx.destination);
          return;
        } catch {
          // Fall back cleanly to ScriptProcessorNode if AudioWorklet is blocked by CSP/runtime
        }
      }

      const processor = inputCtx.createScriptProcessor(1024, 1, 1);
      processorRef.current = processor;
      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(inputCtx.destination);

      processor.onaudioprocess = (event) => {
        emitPcmFrame(event.inputBuffer.getChannelData(0));
      };
    },
    [stopAllPlayback],
  );

  const startLiveSession = useCallback(
    async (forceRestart = false) => {
      if (
        !forceRestart &&
        (connectionStateRef.current === 'connecting' || connectionStateRef.current === 'connected')
      ) {
        return;
      }

      manualStopRef.current = false;
      suppressIncomingAudioRef.current = false;
      cleanupSession();
      setConnectionStateSync('connecting');
      setTurnPhaseSync('listening');
      setStatusMessage('Requesting microphone access and connecting to Gemini Live API...');
      setIsMicMuted(false);
      setLiveTurns([]);

      try {
        const outputCtx = new AudioContext({
          sampleRate: LIVE_OUTPUT_SAMPLE_RATE,
          latencyHint: 'interactive',
        });
        outputCtxRef.current = outputCtx;
        if (outputCtx.state === 'suspended') {
          await outputCtx.resume().catch(() => undefined);
        }

        // Clean headroom + gentle compressor for natural vocal warmth without clipping or crackling
        const compressor = outputCtx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 24;
        compressor.ratio.value = 2.2;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.16;

        const outputGain = outputCtx.createGain();
        outputGain.gain.value = isSpeakerMutedRef.current ? 0 : 0.95;

        compressor.connect(outputGain);
        outputGain.connect(outputCtx.destination);

        compressorRef.current = compressor;
        outputGainRef.current = outputGain;
        nextStartTimeRef.current = outputCtx.currentTime;

        const wsUrl = buildLiveWsUrl(
          window.location.protocol,
          window.location.host,
          selectedVoice || DEFAULT_VOICE_ID,
          language,
          {
            name: activeLocation.name,
            district: activeLocation.district,
            state: activeLocation.state,
            latitude: activeLocation.latitude,
            longitude: activeLocation.longitude,
          },
          memoriesRef.current,
        );
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        let micStream: MediaStream | null = null;
        let micErrorNote = '';
        let wsOpened = false;
        let micResolved = false;

        const maybeAttachMic = () => {
          if (wsRef.current !== ws || !wsOpened || !micResolved) return;
          if (micStream && ws.readyState === WebSocket.OPEN) {
            void attachMicCapture(micStream, ws).catch((err) => {
              setMicAvailable(false);
              setStatusMessage(
                `Audio input error (${err instanceof Error ? err.message : 'capture failed'}). Type below or click Reconnect.`,
              );
            });
          }
        };

        ws.onopen = () => {
          if (wsRef.current !== ws) return;
          wsOpened = true;
          maybeAttachMic();
          setStatusMessage('Connecting to Gemini Live voice session...');
        };

        if (navigator.mediaDevices?.getUserMedia) {
          void navigator.mediaDevices
            .getUserMedia({
              audio: {
                channelCount: 1,
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            })
            .then((stream) => {
              if (manualStopRef.current || wsRef.current !== ws) {
                stream.getTracks().forEach((track) => track.stop());
                return;
              }
              micStream = stream;
              mediaStreamRef.current = stream;
              setMicAvailable(true);
              micResolved = true;
              maybeAttachMic();
            })
            .catch((err) => {
              if (wsRef.current !== ws) return;
              setMicAvailable(false);
              micErrorNote = formatMicrophoneError(err);
              micResolved = true;
              if (connectionStateRef.current === 'connected') {
                setStatusMessage(micErrorNote);
              }
            });
        } else {
          setMicAvailable(false);
          micErrorNote = 'Microphone API unavailable — type below to talk in Live Mode.';
          micResolved = true;
        }

        ws.onmessage = (event) => {
          if (wsRef.current !== ws) return;
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'ready') {
              setConnectionStateSync('connected');
              setTurnPhaseSync('listening');
              setStatusMessage(
                micStream
                  ? `Listening (${activeLocation.name}) — speak naturally in Hindi, Hinglish, or English.`
                  : micErrorNote,
              );
            } else if (msg.type === 'audio' && typeof msg.data === 'string') {
              if (!suppressIncomingAudioRef.current) {
                const rate =
                  typeof msg.sampleRate === 'number' && msg.sampleRate >= 8000
                    ? msg.sampleRate
                    : LIVE_OUTPUT_SAMPLE_RATE;
                playPcmChunk(msg.data, rate);
              }
            } else if (msg.type === 'thinking') {
              suppressIncomingAudioRef.current = false;
              if (activeSourcesRef.current.size === 0) {
                setTurnPhaseSync('thinking');
              }
            } else if (msg.type === 'input_transcript' && typeof msg.text === 'string') {
              suppressIncomingAudioRef.current = false;
              pendingVoiceUserTextRef.current = `${pendingVoiceUserTextRef.current}${msg.text}`;
              appendOrUpdateTurn('You', msg.text);
              if (activeSourcesRef.current.size === 0) {
                setTurnPhaseSync('thinking');
              }
            } else if (msg.type === 'output_transcript' && typeof msg.text === 'string') {
              if (pendingVoiceUserTextRef.current.trim()) {
                const spoken = pendingVoiceUserTextRef.current;
                pendingVoiceUserTextRef.current = '';
                const directive = extractRememberDirective(spoken);
                if (directive.matched && directive.fact) {
                  onRememberTextRef.current?.(directive.fact, 'auto');
                }
                if (onShouldHandleLiveSongRef.current?.(spoken)) {
                  suppressIncomingAudioRef.current = true;
                  stopAllPlayback();
                  ws.send(JSON.stringify({ type: 'interrupt' }));
                  void onHandleLiveSongPromptRef.current?.(spoken).then((reply) => {
                    if (reply) {
                      appendOrUpdateTurn('Iconic AI', reply);
                    }
                  });
                  return;
                }
              }
              if (!suppressIncomingAudioRef.current) {
                appendOrUpdateTurn('Iconic AI', msg.text);
              }
            } else if (msg.type === 'interrupted') {
              suppressIncomingAudioRef.current = false;
              stopAllPlayback();
            } else if (msg.type === 'turn_complete') {
              if (pendingVoiceUserTextRef.current.trim()) {
                const spoken = pendingVoiceUserTextRef.current;
                pendingVoiceUserTextRef.current = '';
                const directive = extractRememberDirective(spoken);
                if (directive.matched && directive.fact) {
                  onRememberTextRef.current?.(directive.fact, 'auto');
                }
                if (onShouldHandleLiveSongRef.current?.(spoken)) {
                  suppressIncomingAudioRef.current = true;
                  stopAllPlayback();
                  void onHandleLiveSongPromptRef.current?.(spoken).then((reply) => {
                    if (reply) {
                      appendOrUpdateTurn('Iconic AI', reply);
                    }
                  });
                }
              }
              suppressIncomingAudioRef.current = false;
              if (activeSourcesRef.current.size === 0) {
                setTurnPhaseSync('listening');
              }
            } else if (msg.type === 'error') {
              setStatusMessage(msg.error || 'Live audio stream encountered an error.');
              setConnectionStateSync('error');
            }
          } catch {
            // Ignore malformed WS frame
          }
        };

        ws.onerror = () => {
          if (wsRef.current !== ws) return;
          setConnectionStateSync('error');
          setStatusMessage('Audio stream connection failed. Check your network and click Reconnect.');
        };

        ws.onclose = () => {
          if (wsRef.current !== ws) return;
          if (manualStopRef.current) {
            setConnectionStateSync('idle');
            setStatusMessage('Live Mode disconnected. Click START LIVE MODE anytime.');
          } else if (connectionStateRef.current !== 'error') {
            setConnectionStateSync('idle');
            setStatusMessage('Live audio stream closed unexpectedly. Click Reconnect to resume.');
          }
          cleanupSession();
        };
      } catch (error) {
        cleanupSession();
        setConnectionStateSync('error');
        setStatusMessage(
          error instanceof Error
            ? `Failed to initialize Live audio stream: ${error.message}`
            : 'Failed to start Live Mode.',
        );
      }
    },
    [
      activeLocation.district,
      activeLocation.latitude,
      activeLocation.longitude,
      activeLocation.name,
      activeLocation.state,
      appendOrUpdateTurn,
      attachMicCapture,
      cleanupSession,
      language,
      playPcmChunk,
      selectedVoice,
      setConnectionStateSync,
      setTurnPhaseSync,
      stopAllPlayback,
    ],
  );

  const prevLocationIdRef = useRef(activeLocation.id);
  useEffect(() => {
    if (prevLocationIdRef.current !== activeLocation.id) {
      prevLocationIdRef.current = activeLocation.id;
      if (connectionStateRef.current === 'connected') {
        void startLiveSession(true);
      }
    }
  }, [activeLocation.id, startLiveSession]);

  useEffect(() => {
    if (autoStart && !hasAutoStartedRef.current) {
      hasAutoStartedRef.current = true;
      onAutoStartConsumed?.();
      void startLiveSession(true);
    } else if (!autoStart) {
      hasAutoStartedRef.current = false;
    }
  }, [autoStart, onAutoStartConsumed, startLiveSession]);

  const endLiveSession = useCallback(() => {
    manualStopRef.current = true;
    cleanupSession();
    setConnectionStateSync('idle');
    setStatusMessage('Live Mode disconnected. Click START LIVE MODE anytime.');
  }, [cleanupSession, setConnectionStateSync]);

  const reconnectLiveSession = useCallback(() => {
    void startLiveSession(true);
  }, [startLiveSession]);

  const interruptAiSpeech = useCallback(() => {
    suppressIncomingAudioRef.current = true;
    stopAllPlayback();
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'interrupt' }));
    }
    setStatusMessage('AI interrupted — Listening for your voice or next prompt.');
  }, [stopAllPlayback]);

  const sendDirectLivePrompt = useCallback(
    (promptText: string) => {
      const text = promptText.trim();
      if (!text || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      const directive = extractRememberDirective(text);
      if (directive.matched && directive.fact) {
        onRememberTextRef.current?.(directive.fact, 'auto');
      }
      if (onShouldHandleLiveSongRef.current?.(text)) {
        suppressIncomingAudioRef.current = true;
        stopAllPlayback();
        wsRef.current.send(JSON.stringify({ type: 'interrupt' }));
        appendOrUpdateTurn('You', text);
        setTurnPhaseSync('listening');
        void onHandleLiveSongPromptRef.current?.(text).then((reply) => {
          if (reply) {
            appendOrUpdateTurn('Iconic AI', reply);
          }
        });
        return;
      }
      if (turnPhaseRef.current === 'speaking') {
        suppressIncomingAudioRef.current = true;
        stopAllPlayback();
        wsRef.current.send(JSON.stringify({ type: 'interrupt' }));
      }
      suppressIncomingAudioRef.current = false;
      setTurnPhaseSync('thinking');
      wsRef.current.send(JSON.stringify({ type: 'text', text }));
      appendOrUpdateTurn('You', text);
    },
    [appendOrUpdateTurn, setTurnPhaseSync, stopAllPlayback],
  );

  const sendLiveTextPrompt = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!liveTextInput.trim()) return;
      sendDirectLivePrompt(liveTextInput);
      setLiveTextInput('');
    },
    [liveTextInput, sendDirectLivePrompt],
  );

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const isAiSpeaking = isConnected && turnPhase === 'speaking';
  const statusLabel = deriveLiveStatusLabel(connectionState, turnPhase);

  const handleLargeMicClick = () => {
    if (isConnecting) return;
    if (!isConnected) {
      void startLiveSession();
      return;
    }
    if (micAvailable) {
      setIsMicMuted((m) => !m);
    }
  };

  return (
    <section
      id="assistant"
      aria-label="Live Voice Conversation"
      className="jarvis-panel flex flex-col rounded-xl p-4 sm:p-6"
    >
      {/* Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/20 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Assistant interaction mode"
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/20 bg-[#040B18] p-1"
          >
            <button
              type="button"
              onClick={() => {
                if (isConnected || isConnecting) endLiveSession();
                onSwitchToText();
              }}
              aria-pressed={false}
              className="min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold text-slate-300 transition-colors hover:bg-cyan-500/15 hover:text-cyan-200"
            >
              Text Chat
            </button>
            <button
              type="button"
              aria-pressed={true}
              className="min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-cyan-400 px-3 py-1 text-xs font-bold text-slate-950"
            >
              Live Mode
            </button>
          </div>

          <div
            role="group"
            aria-label="Response language preference"
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/20 bg-[#040B18] p-1"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isConnected || isConnecting}
                  onClick={() => onLanguageChange(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'border border-cyan-400/40 bg-cyan-500/25 text-cyan-200'
                      : 'text-slate-300 hover:bg-cyan-500/15 hover:text-cyan-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <span className="text-xs font-medium text-slate-300">
          {activeLocation.name} · Voice: <span className="text-cyan-300">{selectedVoiceName}</span>
        </span>
      </div>

      {/* Live Control Surface with Holographic J.A.R.V.I.S. Arc-Reactor Microphone Core */}
      <div className="mt-4 rounded-lg border border-cyan-400/25 bg-[#040B18]/90 p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              {/* Concentric Holographic HUD Calibration Rings */}
              <svg
                viewBox="0 0 120 120"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <g
                  className="animate-hud-ccw"
                  style={{ transformOrigin: '60px 60px' }}
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="55"
                    fill="none"
                    stroke={isConnected && isMicMuted ? '#F87171' : '#22D3EE'}
                    strokeWidth="1.5"
                    strokeOpacity={isConnected ? '0.65' : '0.35'}
                    strokeDasharray="16 6 4 6"
                  />
                </g>
                <g
                  className="animate-hud-cw"
                  style={{ transformOrigin: '60px 60px' }}
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke={
                      isAiSpeaking
                        ? '#38BDF8'
                        : isConnected && !isMicMuted
                          ? '#34D399'
                          : '#22D3EE'
                    }
                    strokeWidth="2"
                    strokeOpacity={isConnected ? '0.85' : '0.45'}
                    strokeDasharray="24 10 8 10"
                  />
                </g>
                <circle
                  cx="60"
                  cy="60"
                  r="39"
                  fill="none"
                  stroke="#0891B2"
                  strokeWidth="1"
                  strokeOpacity="0.45"
                />
              </svg>

              {isConnected && (isAiSpeaking || (micAvailable && !isMicMuted)) && (
                <span
                  aria-hidden="true"
                  className={`animate-live-ring pointer-events-none absolute inset-2 rounded-full border-2 ${
                    isAiSpeaking ? 'border-cyan-400/80' : 'border-emerald-400/80'
                  }`}
                />
              )}

              <button
                type="button"
                onClick={handleLargeMicClick}
                disabled={isConnecting || (isConnected && !micAvailable)}
                aria-label={
                  !isConnected
                    ? 'Start live mode microphone'
                    : isMicMuted
                      ? 'Unmute live microphone'
                      : 'Mute live microphone'
                }
                style={{
                  transform:
                    isConnected && !isMicMuted
                      ? `scale(${1 + Math.min(0.08, micLevel * 0.14)})`
                      : undefined,
                }}
                className={`relative z-10 flex h-[68px] w-[68px] shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-60 ${
                  isConnected && !isMicMuted && micAvailable
                    ? 'border-cyan-300 bg-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.5)] hover:bg-cyan-300'
                    : isConnected && isMicMuted
                      ? 'border-red-400 bg-red-950/70 text-red-200 shadow-[0_0_16px_rgba(248,113,113,0.3)] hover:bg-red-900/70'
                      : 'border-cyan-400/60 bg-[#081730] text-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.2)] hover:border-cyan-300 hover:bg-cyan-950/70'
                }`}
              >
                {isConnected && isMicMuted ? (
                  <MicOff className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <Mic className="h-7 w-7" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Live Status:
                </span>
                <span
                  data-testid="live-status-label"
                  className={`text-sm font-bold ${
                    statusLabel === 'Speaking'
                      ? 'text-cyan-300'
                      : statusLabel === 'Thinking'
                        ? 'text-sky-300'
                        : statusLabel === 'Listening'
                          ? 'text-emerald-300'
                          : statusLabel === 'Connecting'
                            ? 'text-cyan-200'
                            : statusLabel === 'Error'
                              ? 'text-red-300'
                              : 'text-slate-200'
                  }`}
                >
                  {statusLabel}
                </span>
                {isConnected && (
                  <AudioEqualizer
                    mode={
                      isAiSpeaking
                        ? 'speaking'
                        : turnPhase === 'thinking'
                          ? 'thinking'
                          : !isMicMuted
                            ? 'listening'
                            : 'idle'
                    }
                    level={micLevel}
                    barCount={6}
                  />
                )}
                {isConnected && isMicMuted && (
                  <span className="text-xs font-medium text-red-300">(Mic Muted)</span>
                )}
              </div>

              <p role="status" aria-live="polite" className="mt-1 text-sm text-slate-200">
                {statusMessage}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 sm:flex-nowrap sm:justify-end">
            {!isConnected && !isConnecting ? (
              <button
                type="button"
                onClick={() => void startLiveSession()}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950 shadow-[0_0_18px_rgba(34,211,238,0.3)] transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>START LIVE MODE</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={endLiveSession}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-red-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
              >
                <PhoneOff className="h-4 w-4" aria-hidden="true" />
                <span>END LIVE MODE</span>
              </button>
            )}

            <button
              type="button"
              onClick={reconnectLiveSession}
              disabled={isConnecting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-3.5 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:border-cyan-300/60 hover:bg-cyan-900/45 disabled:opacity-50"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reconnect</span>
            </button>
          </div>
        </div>

        {/* Secondary Live Audio Controls */}
        {isConnected && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-cyan-400/20 pt-3">
            {micAvailable && (
              <button
                type="button"
                onClick={() => setIsMicMuted((m) => !m)}
                aria-label={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:border-cyan-300/60 hover:bg-cyan-900/45"
              >
                {isMicMuted ? (
                  <>
                    <MicOff className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    <span>Unmute Mic</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                    <span>Mute Mic</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsSpeakerMuted((s) => !s)}
              aria-label={isSpeakerMuted ? 'Unmute speaker' : 'Mute speaker'}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:border-cyan-300/60 hover:bg-cyan-900/45"
            >
              {isSpeakerMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>Unmute Audio</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                  <span>Mute Audio</span>
                </>
              )}
            </button>

            {isAiSpeaking && (
              <button
                type="button"
                onClick={interruptAiSpeech}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-400/50 bg-amber-950/45 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/55"
              >
                <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Interrupt AI</span>
              </button>
            )}
          </div>
        )}

        {/* Real Audio Input Level Meter */}
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
            <span>Microphone input level</span>
            <span className="font-mono tabular-nums text-cyan-300">{Math.round(micLevel * 100)}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-sky-400 transition-[width] duration-75"
              style={{ width: `${Math.round(micLevel * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Live Speech & Response Transcription Log */}
      <div
        ref={transcriptContainerRef}
        role="log"
        aria-live="polite"
        aria-label="Live voice transcript"
        className="mt-4 h-[220px] space-y-2.5 overflow-y-auto rounded-lg border border-cyan-400/20 bg-[#040B18]/90 p-4"
      >
        {liveTurns.length === 0 ? (
          <p className="text-sm leading-relaxed text-slate-300">
            Click <span className="font-semibold text-cyan-300">START LIVE MODE</span> and speak directly in Hindi, Hinglish, or English. Your speech transcription and Iconic AI’s spoken replies will appear here in real time.
          </p>
        ) : (
          liveTurns.map((turn) => {
            const isUserTurn = turn.speaker === 'You';
            const rememberTarget = isUserTurn
              ? extractRememberDirective(turn.text).fact ?? turn.text
              : turn.text;
            const alreadyRemembered = Boolean(isUserTurn && isMemorySaved?.(rememberTarget));

            return (
              <div
                key={turn.id}
                className={`animate-fade-slide-up rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                  isUserTurn
                    ? 'ml-auto max-w-[85%] border border-cyan-400/40 bg-gradient-to-br from-cyan-500/25 to-sky-600/25 text-cyan-50'
                    : 'mr-auto max-w-[90%] border border-cyan-400/20 bg-[#0A1830]/95 text-slate-100'
                }`}
              >
                <div className="mb-0.5 flex items-center justify-between gap-3">
                  <p
                    className={`text-xs font-medium ${
                      isUserTurn ? 'text-cyan-200' : 'text-slate-400'
                    }`}
                  >
                    {turn.speaker}
                  </p>
                  {isUserTurn && onRememberText && (
                    <button
                      type="button"
                      onClick={() => onRememberText(rememberTarget, 'chat')}
                      disabled={alreadyRemembered}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                        alreadyRemembered
                          ? 'cursor-default text-emerald-300'
                          : 'cursor-pointer text-cyan-300 hover:bg-cyan-400/15 hover:text-white'
                      }`}
                    >
                      {alreadyRemembered ? (
                        <>
                          <BookmarkCheck className="h-3 w-3" aria-hidden="true" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="h-3 w-3" aria-hidden="true" />
                          <span>Remember</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <p className="whitespace-pre-wrap">{turn.text}</p>
              </div>
            );
          })
        )}
      </div>

      {/* Smart Live Quick Prompts */}
      {isConnected && smartPrompts.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-400">Quick speak prompts:</span>
          {smartPrompts.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => sendDirectLivePrompt(item.prompt)}
              className="min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-md border border-cyan-400/25 bg-cyan-950/35 px-2.5 py-1 text-xs font-medium text-cyan-200 transition-all duration-150 hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-cyan-900/45 active:translate-y-0"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Live Text Prompt Input when connected */}
      <form onSubmit={sendLiveTextPrompt} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="liveTextInput" className="sr-only">
          Send a text message into the active live voice session
        </label>
        <input
          id="liveTextInput"
          type="text"
          value={liveTextInput}
          onChange={(e) => setLiveTextInput(e.target.value)}
          disabled={!isConnected}
          placeholder={
            isConnected
              ? 'Type a prompt into Live Mode (optional)...'
              : 'Start Live Mode above to speak or send live prompts...'
          }
          className="min-h-[44px] flex-1 rounded-lg border border-cyan-400/25 bg-[#040B18] px-4 py-2 text-sm text-slate-100 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!isConnected || !liveTextInput.trim()}
          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-4 py-2 text-xs font-semibold text-cyan-100 hover:border-cyan-300/60 hover:bg-cyan-900/45 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Send to Live</span>
        </button>
      </form>

      {/* Live Mode Developer Credit */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-cyan-400/20 pt-3 text-xs text-slate-400">
        <span>Live Mode · Gemini Real-Time Voice</span>
        <span className="font-medium text-slate-300">
          Developers: Created by Akarshit Dixit ·{' '}
          <span className="font-semibold text-cyan-300">Powered by Devansh Shukla</span>
        </span>
      </div>
    </section>
  );
}
