import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_LIVE_API_VERSION,
  GEMINI_LIVE_MODEL,
  GEMINI_TTS_MODEL,
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
  applyStartupFadeIn,
  base64Int16ToFloat32,
  buildLiveSetupConfig,
  buildLiveWsUrl,
  buildTtsGenerateContentRequest,
  computeNextChunkStartTime,
  computeRmsLevel,
  deriveLiveStatusLabel,
  downsampleTo16kHz,
  float32ToInt16Base64,
  parsePcmSampleRate,
} from './liveAudio';

test('float32ToInt16Base64 and base64Int16ToFloat32 roundtrip audio samples cleanly', () => {
  const input = new Float32Array([0, 0.5, -0.5, 1, -1]);
  const b64 = float32ToInt16Base64(input);
  const decoded = base64Int16ToFloat32(b64);

  assert.equal(decoded.length, input.length);
  assert.ok(Math.abs(decoded[0] - 0) < 0.001);
  assert.ok(Math.abs(decoded[1] - 0.5) < 0.001);
  assert.ok(Math.abs(decoded[2] - -0.5) < 0.001);
  assert.ok(Math.abs(decoded[3] - 1) < 0.001);
  assert.ok(Math.abs(decoded[4] - -1) < 0.001);
});

test('float32ToInt16Base64 clamps out-of-range values without overflow', () => {
  const input = new Float32Array([2.5, -3.0]);
  const decoded = base64Int16ToFloat32(float32ToInt16Base64(input));
  assert.ok(decoded[0] <= 1.0 && decoded[0] > 0.99);
  assert.ok(decoded[1] >= -1.0 && decoded[1] <= -0.99);
});

test('downsampleTo16kHz smoothly resamples 48kHz and 44.1kHz audio and preserves 16kHz', () => {
  const audio48k = new Float32Array(4800).fill(0.25);
  const downsampled48 = downsampleTo16kHz(audio48k, 48000, 16000);
  assert.equal(downsampled48.length, 1600);
  assert.ok(Math.abs(downsampled48[10] - 0.25) < 0.001);

  // Fractional rate 44.1kHz -> 16kHz linear interpolation preserves smooth ramp without step jitter
  const ramp44k = new Float32Array(4410);
  for (let i = 0; i < ramp44k.length; i++) {
    ramp44k[i] = i / ramp44k.length;
  }
  const downsampled44 = downsampleTo16kHz(ramp44k, 44100, 16000);
  assert.equal(downsampled44.length, 1600);
  for (let i = 10; i < 1590; i++) {
    assert.ok(downsampled44[i] >= downsampled44[i - 1] - 1e-6);
  }

  const audio16k = new Float32Array(1600).fill(0.5);
  const unchanged = downsampleTo16kHz(audio16k, 16000, 16000);
  assert.equal(unchanged.length, 1600);
});

test('applyStartupFadeIn ramps first samples from zero to avoid speaker clicks', () => {
  const samples = new Float32Array(100).fill(0.8);
  applyStartupFadeIn(samples, 20);
  assert.equal(samples[0], 0);
  assert.ok(samples[10] > 0.35 && samples[10] < 0.45);
  assert.ok(Math.abs(samples[20] - 0.8) < 1e-6);
});

test('parsePcmSampleRate extracts sample rate from mimeType with safe fallback', () => {
  assert.equal(parsePcmSampleRate('audio/pcm;rate=24000'), 24000);
  assert.equal(parsePcmSampleRate('audio/l16; rate=16000'), 16000);
  assert.equal(parsePcmSampleRate('audio/pcm'), 24000);
  assert.equal(parsePcmSampleRate(undefined, 24000), 24000);
});

test('computeNextChunkStartTime schedules immediate first chunk and zero-gap continuous chunks', () => {
  const firstStart = computeNextChunkStartTime(10.0, 0, false, 0.018);
  assert.ok(Math.abs(firstStart - 10.018) < 1e-6);

  const nextStart = computeNextChunkStartTime(10.01, 10.12, true, 0.018);
  assert.equal(nextStart, 10.12);

  const jitterRecovered = computeNextChunkStartTime(10.2, 10.12, true, 0.018);
  assert.ok(Math.abs(jitterRecovered - 10.218) < 1e-6);
});

test('computeRmsLevel returns bounded [0, 1] level', () => {
  assert.equal(computeRmsLevel(new Float32Array(0)), 0);
  assert.equal(computeRmsLevel(new Float32Array([0, 0, 0])), 0);
  const loud = computeRmsLevel(new Float32Array([1, -1, 1, -1]));
  assert.equal(loud, 1);
});

test('buildLiveWsUrl chooses ws or wss based on page protocol', () => {
  assert.equal(
    buildLiveWsUrl('https:', 'example.com', 'Charon', 'hinglish'),
    'wss://example.com/live?voice=Charon&language=hinglish',
  );
  assert.equal(
    buildLiveWsUrl('http:', 'localhost:3000', 'Kore', 'auto'),
    'ws://localhost:3000/live?voice=Kore&language=auto',
  );
  const withLoc = buildLiveWsUrl('https:', 'example.com', 'Charon', 'hinglish', {
    name: 'Sitapur',
    district: 'Sitapur',
    state: 'Uttar Pradesh',
    latitude: 27.56192,
    longitude: 80.68265,
  });
  assert.match(withLoc, /locationName=Sitapur/);
  assert.match(withLoc, /lat=27\.56192/);
  assert.match(withLoc, /lon=80\.68265/);
  assert.doesNotMatch(withLoc, /memories=/);

  const withMemories = buildLiveWsUrl(
    'https:',
    'example.com',
    'Charon',
    'hinglish',
    undefined,
    ['Name is Rohan', 'Blood group O+'],
  );
  const parsedUrl = new URL(withMemories);
  assert.deepEqual(JSON.parse(parsedUrl.searchParams.get('memories') || '[]'), [
    'Name is Rohan',
    'Blood group O+',
  ]);
});

test('buildTtsGenerateContentRequest builds valid TTS request and optional speechMetadata style', () => {
  const req = buildTtsGenerateContentRequest('Flood safety alert: dial 112.', 'Charon');
  assert.equal(req.model, GEMINI_TTS_MODEL);
  assert.deepEqual(req.contents, [
    {
      role: 'user',
      parts: [{ text: 'Flood safety alert: dial 112.' }],
    },
  ]);
  assert.equal('speechMetadata' in req.contents[0].parts[0], false);
  assert.deepEqual(req.config, {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: 'Charon',
        },
      },
    },
  });

  const styledReq = buildTtsGenerateContentRequest(
    'Surakshit rahein.',
    'Charon',
    'Warm Indian male voice, calm medium pace',
  );
  assert.deepEqual(styledReq.contents[0].parts[0], {
    text: 'Surakshit rahein.',
    speechMetadata: { style: 'Warm Indian male voice, calm medium pace' },
  });
});

test('buildLiveSetupConfig configures supported Live API model, low-latency VAD, and transcription', () => {
  const setup = buildLiveSetupConfig('Charon', 'Be concise.');
  assert.equal(setup.apiVersion, GEMINI_LIVE_API_VERSION);
  assert.equal(setup.model, GEMINI_LIVE_MODEL);
  assert.equal(LIVE_INPUT_SAMPLE_RATE, 16000);
  assert.equal(LIVE_OUTPUT_SAMPLE_RATE, 24000);
  assert.deepEqual(setup.config.responseModalities, ['AUDIO']);
  assert.deepEqual(setup.config.speechConfig, {
    voiceConfig: {
      prebuiltVoiceConfig: {
        voiceName: 'Charon',
      },
    },
  });
  assert.deepEqual(setup.config.realtimeInputConfig, {
    automaticActivityDetection: {
      disabled: false,
      startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
      endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
      prefixPaddingMs: 40,
      silenceDurationMs: 220,
    },
    activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
  });
  assert.deepEqual(setup.config.inputAudioTranscription, {});
  assert.deepEqual(setup.config.outputAudioTranscription, {});
  assert.equal(setup.config.systemInstruction, 'Be concise.');
});

test('deriveLiveStatusLabel maps connection and Listening/Thinking/Speaking phases to exact UI labels', () => {
  assert.equal(deriveLiveStatusLabel('idle', 'listening'), 'Disconnected');
  assert.equal(deriveLiveStatusLabel('connecting', 'listening'), 'Connecting');
  assert.equal(deriveLiveStatusLabel('connected', 'listening'), 'Listening');
  assert.equal(deriveLiveStatusLabel('connected', 'thinking'), 'Thinking');
  assert.equal(deriveLiveStatusLabel('connected', 'speaking'), 'Speaking');
  assert.equal(deriveLiveStatusLabel('connected', true), 'Speaking');
  assert.equal(deriveLiveStatusLabel('error', 'listening'), 'Error');
});
