export function downsampleTo16kHz(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000,
): Float32Array {
  if (inputSampleRate <= targetSampleRate || input.length === 0) {
    return input;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.floor(input.length / ratio);
  if (outputLength === 0) {
    return new Float32Array(0);
  }

  const output = new Float32Array(outputLength);
  const usePreFilter = ratio >= 2;

  for (let i = 0; i < outputLength; i++) {
    const exactIndex = i * ratio;
    const idx0 = Math.floor(exactIndex);
    const idx1 = Math.min(idx0 + 1, input.length - 1);
    const frac = exactIndex - idx0;

    if (usePreFilter) {
      // Lightweight 3-tap low-pass smoothing around the sample point to reduce aliasing
      const prev = input[Math.max(0, idx0 - 1)];
      const curr = input[idx0];
      const next = input[idx1];
      const next2 = input[Math.min(idx1 + 1, input.length - 1)];
      const s0 = 0.25 * prev + 0.5 * curr + 0.25 * next;
      const s1 = 0.25 * curr + 0.5 * next + 0.25 * next2;
      output[i] = s0 + (s1 - s0) * frac;
    } else {
      output[i] = input[idx0] + (input[idx1] - input[idx0]) * frac;
    }
  }

  return output;
}

export function float32ToInt16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);

  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    const scaled = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    const int16 = Math.max(-32768, Math.min(32767, scaled));
    view.setInt16(i * 2, int16, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64Int16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLength = binary.length;
  const sampleCount = Math.floor(byteLength / 2);
  if (sampleCount === 0) {
    return new Float32Array(0);
  }

  const bytes = new Uint8Array(sampleCount * 2);
  for (let i = 0; i < sampleCount * 2; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const view = new DataView(bytes.buffer);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    float32[i] = int16 < 0 ? int16 / 32768 : int16 / 32767;
  }
  return float32;
}

export function applyStartupFadeIn(samples: Float32Array, fadeSampleCount = 48): Float32Array {
  if (samples.length === 0 || fadeSampleCount <= 0) {
    return samples;
  }
  const count = Math.min(samples.length, fadeSampleCount);
  for (let i = 0; i < count; i++) {
    samples[i] *= i / count;
  }
  return samples;
}

export function parsePcmSampleRate(mimeType?: string, fallbackRate = 24000): number {
  if (!mimeType) return fallbackRate;
  const match = /rate=(\d+)/i.exec(mimeType);
  if (!match) return fallbackRate;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed) || parsed < 8000 || parsed > 96000) {
    return fallbackRate;
  }
  return parsed;
}

export function computeNextChunkStartTime(
  now: number,
  scheduledEnd: number,
  isStreamActive: boolean,
  initialLeadSeconds = 0.018,
): number {
  if (!isStreamActive || scheduledEnd <= now) {
    return now + initialLeadSeconds;
  }
  return scheduledEnd;
}

export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return Math.min(1, rms * 3.5);
}

export interface LiveLocationParams {
  name?: string;
  district?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
}

export function buildLiveWsUrl(
  protocol: string,
  host: string,
  voiceId: string,
  language: string,
  location?: LiveLocationParams,
  memories?: string[],
): string {
  const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({
    voice: voiceId,
    language,
  });
  if (location) {
    if (location.name) params.set('locationName', location.name);
    if (location.district) params.set('district', location.district);
    if (location.state) params.set('state', location.state);
    if (typeof location.latitude === 'number' && Number.isFinite(location.latitude)) {
      params.set('lat', String(location.latitude));
    }
    if (typeof location.longitude === 'number' && Number.isFinite(location.longitude)) {
      params.set('lon', String(location.longitude));
    }
  }
  if (Array.isArray(memories) && memories.length > 0) {
    const packed: string[] = [];
    let totalChars = 0;
    for (const raw of memories) {
      const clean = raw.replace(/\s+/g, ' ').trim();
      if (!clean) continue;
      if (totalChars + clean.length > 1400) break;
      packed.push(clean);
      totalChars += clean.length;
    }
    if (packed.length > 0) {
      params.set('memories', JSON.stringify(packed));
    }
  }
  return `${wsProtocol}//${host}/live?${params.toString()}`;
}

export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const GEMINI_TTS_API_VERSION = 'v1beta';

export const GEMINI_LIVE_MODEL = 'gemini-3.8-live';
export const GEMINI_LIVE_API_VERSION = 'v1beta';

export const LIVE_INPUT_SAMPLE_RATE = 16000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24000;

export type LiveConnectionState = 'idle' | 'connecting' | 'connected' | 'error';
export type LiveTurnPhase = 'listening' | 'thinking' | 'speaking';
export type LiveStatusLabel =
  | 'Disconnected'
  | 'Connecting'
  | 'Listening'
  | 'Thinking'
  | 'Speaking'
  | 'Error';

export function deriveLiveStatusLabel(
  connectionState: LiveConnectionState,
  turnPhase: LiveTurnPhase | boolean,
): LiveStatusLabel {
  if (connectionState === 'connecting') return 'Connecting';
  if (connectionState === 'error') return 'Error';
  if (connectionState === 'idle') return 'Disconnected';
  if (typeof turnPhase === 'boolean') {
    return turnPhase ? 'Speaking' : 'Listening';
  }
  if (turnPhase === 'speaking') return 'Speaking';
  if (turnPhase === 'thinking') return 'Thinking';
  return 'Listening';
}

export function buildTtsGenerateContentRequest(
  text: string,
  voiceName: string,
  stylePrompt?: string,
) {
  const part = stylePrompt
    ? { text, speechMetadata: { style: stylePrompt } }
    : { text };
  return {
    model: GEMINI_TTS_MODEL,
    contents: [
      {
        role: 'user' as const,
        parts: [part],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName,
          },
        },
      },
    },
  };
}

export function buildLiveSetupConfig(voiceName: string, systemInstruction: string) {
  return {
    apiVersion: GEMINI_LIVE_API_VERSION,
    model: GEMINI_LIVE_MODEL,
    config: {
      responseModalities: ['AUDIO'] as string[],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName,
          },
        },
      },
      realtimeInputConfig: {
        automaticActivityDetection: {
          disabled: false,
          startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
          endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
          prefixPaddingMs: 40,
          silenceDurationMs: 220,
        },
        activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction,
    },
  };
}
