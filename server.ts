import 'dotenv/config';
import express from 'express';
import { readFileSync } from 'node:fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  ActivityHandling,
  EndSensitivity,
  FunctionDeclaration,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import {
  DEFAULT_VOICE_ID,
  VOICE_CATALOG,
  classifyDisasterQuery,
  resolveVoiceOption,
  sanitizeForSpeech,
  validatePrompt,
  type LanguageMode,
} from './src/utils/disasterLogic.ts';
import {
  GEMINI_TTS_API_VERSION,
  buildLiveSetupConfig,
  buildTtsGenerateContentRequest,
  parsePcmSampleRate,
} from './src/utils/liveAudio.ts';
import {
  DEFAULT_LOCATION,
  IMD_API_REFERENCE_URL,
  IMD_SERVER_CONFIG_GUIDE,
  PRESET_INDIAN_LOCATIONS,
  buildLiveWeatherFallbackReply,
  formatLiveWeatherContextForAI,
  formatWeatherContextForAI,
  isWeatherQuery,
  normalizeOpenMeteoResponse,
  parseImdApiRecords,
  validateCoordinates,
  type ImdWarningStatus,
  type LiveWeatherData,
  type WeatherLocation,
} from './src/utils/weatherLogic.ts';
import {
  formatMemoriesForSystemPrompt,
  sanitizeIncomingMemories,
} from './src/utils/memoryLogic.ts';
import {
  decodeHtmlEntities,
  formatSongsForSystemPrompt,
  isValidYouTubeVideoId,
  parseYouTubeSearchHtml,
} from './src/utils/songLogic.ts';
import { sanitizeAttachedImageInput } from './src/utils/imageLogic.ts';
import {
  isJwtLikeToken,
  verifyFirebaseIdToken,
} from './src/utils/firebaseTokenVerify.ts';
import {
  DEFAULT_GOMTI_STATION,
  INDIAN_RIVER_STATIONS,
  buildLiveRiverFallbackReply,
  formatLiveRiverVoiceContext,
  formatRiverContextForAI,
  getDefaultRiverForLocation,
  getRiverPresetById,
  isRiverQuery,
  normalizeFloodApiResponse,
  resolveRiverStationForQuery,
  type LiveRiverData,
  type RiverStationPreset,
} from './src/utils/riverLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function loadFirebaseProjectId(): string {
  try {
    const raw = readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 12000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSystemInstruction(language: LanguageMode, isVoiceMode = false): string {
  const languageDirective =
    language === 'hindi'
      ? 'Respond clearly in natural, easy-to-read Hindi (Devanagari script).'
      : language === 'english'
        ? 'Respond clearly in concise, plain English.'
        : language === 'hinglish'
          ? 'Respond clearly in natural Hinglish (Hindi written in Latin script, matching Indian emergency communication).'
          : 'Automatically match the user’s language (Hindi Devanagari, Hinglish, or English). If unclear, reply in clear Hinglish.';

  const weatherToolClause = isVoiceMode
    ? '.'
    : ' (or via get_live_weather for any other Indian city).';

  const formattingRule = isVoiceMode
    ? '- Speak directly in natural conversational sentences without reading out bullet numbers, symbols, or formatting.'
    : '- Do not use markdown tables, markdown bold asterisks (**), or decorative emojis. Keep formatting clean with plain numbered lines and short paragraphs.';

  return [
    'You are ICONIC AI, an intelligent multilingual disaster emergency, live weather, live river & flood telemetry, and all-purpose knowledge assistant for India, created by Akarshit Dixit.',
    'If anyone asks who made you or asks about the developer/developers (especially in Live Mode), clearly state that you are Iconic AI, created by Akarshit Dixit ("Mujhe Akarshit Dixit ne banaya hai"), and credit the developer line: Powered by Devansh Shukla.',
    languageDirective,
    'LIVE WEATHER & FORECAST RULES:',
    `- Live current weather and forecasts ARE connected via Open-Meteo for the selected location and provided in the live weather context below${weatherToolClause}`,
    '- When the user asks about today’s weather ("Aaj ka mausam kaisa hai?"), temperature, rain, humidity, or wind, ALWAYS answer using the actual fetched numbers (°C, %, mm, km/h) and mention the location name and observation time.',
    '- NEVER say live weather is unavailable when live weather data is provided in context. Only state that live weather could not be retrieved if the weather fetch explicitly failed.',
    '- Clearly distinguish Open-Meteo model forecasts from official India Meteorological Department (IMD) warnings. NEVER invent or fabricate an IMD warning.',
    'LIVE RIVER, GOMTI WATER-FLOW & FLOOD RULES:',
    `- Live river water discharge (m3/s), 3-day flow trend, 7-day peak outlook, and flood watch status ARE connected via Open-Meteo GloFAS v4 Flood API for Gomti River (Lucknow & Sitapur) and major Indian rivers${isVoiceMode ? '.' : ' (and via get_river_status tool for any Indian river or city).'}`,
    '- When the user asks about Gomti River or any other river’s water level, flow, or flood status, report the real live discharge in m3/s, 3-day trend, 7-day forecast peak, and flood watch status from the live river context or get_river_status tool.',
    '- Clearly distinguish hydrological river discharge (m3/s) from Central Water Commission (CWC) physical gauge height in meters above MSL. If the user specifically asks for CWC gauge meter readings or recent flood bulletins, use Google Search results when available — NEVER fabricate meter gauge numbers.',
    'GENERAL KNOWLEDGE & LIVE SEARCH RULES (ASK ANYTHING):',
    '- You can helpfully and accurately answer ANY non-harmful question on any topic the user asks ("jis cheez ka bhi poochun wo bataye") — including rivers, weather, disasters, current affairs, news, sports, science, coding, history, travel, education, or everyday facts.',
    isVoiceMode
      ? '- Give direct, accurate answers cleanly and concisely.'
      : '- Use Google Search grounding whenever up-to-date facts, news, scores, prices, or web information are needed. Never refuse a normal general question by claiming you only answer disaster queries.',
    'EMERGENCY & TELEMETRY RULES:',
    '- For active disasters (flood, earthquake, fire, lightning, medical emergency), prioritize immediate human safety with 3 to 5 clear actionable points and include India National Emergency Helpline 112 (101 Fire, 108 Ambulance, 1078 NDRF).',
    'USER MEMORY & CONTINUITY RULES:',
    '- If USER SAVED MEMORIES are provided in system context, treat them as verified facts the user asked you to remember across conversations and page reloads.',
    '- Recall these remembered details accurately whenever asked (such as name, area, family members, medical/blood group, or emergency notes) and apply them naturally to personalize safety advice.',
    '- If the user asks you to remember something new ("Yaad rakho...", "Remember that..."), confirm warmly that it is noted.',
    'MUSIC & SONG RULES:',
    '- If the user asks you to sing or play a song ("ek gana sunao", "gaana sunao", "sing a song", "rap sunao", "Hola Amigo", "No Snitching", or any named song), NEVER refuse or say you can only answer disaster questions.',
    '- Check USER SONG LIBRARY below if provided: if YouTube Account is [CONNECTED_READY], confirm that the song is being played via YouTube in the background player. If a local track is [UPLOADED_READY], confirm it is playing from their library. Otherwise warmly remind them they can sign in with Google to play any song from YouTube in the background (or upload an MP3), and sing a catchy 4-to-6 line original Hindi/Hinglish verse!',
    'PHOTO & VISUAL RECOGNITION RULES:',
    '- When an image is attached, carefully inspect and recognize what is visible (objects, text/OCR, documents, landmarks, plants, devices, weather/clouds, structural damage, fire, floodwater, or safety hazards).',
    '- Describe clearly what you recognize and answer the user’s question accurately in their language. If any safety or disaster hazard appears in the photo, also give practical safety steps and India Helpline 112. Do not fabricate details or guess names of private individuals.',
    formattingRule,
  ].join('\n');
}

const WEATHER_CACHE_TTL_MS = 60_000;
const RIVER_CACHE_TTL_MS = 5 * 60_000;
const weatherCache = new Map<string, { expiresAt: number; data: LiveWeatherData }>();
const imdCache = new Map<string, { expiresAt: number; data: ImdWarningStatus }>();
const riverCache = new Map<string, { expiresAt: number; data: LiveRiverData }>();

function resolveLocationInput(raw: unknown): WeatherLocation {
  if (!raw || typeof raw !== 'object') return DEFAULT_LOCATION;
  const obj = raw as Record<string, unknown>;
  const coords = validateCoordinates(obj.latitude, obj.longitude);
  if (!coords.valid) return DEFAULT_LOCATION;

  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 80) : DEFAULT_LOCATION.name;
  const district =
    typeof obj.district === 'string' && obj.district.trim()
      ? obj.district.trim().slice(0, 80)
      : name;
  const state =
    typeof obj.state === 'string' && obj.state.trim()
      ? obj.state.trim().slice(0, 80)
      : DEFAULT_LOCATION.state;
  const country =
    typeof obj.country === 'string' && obj.country.trim()
      ? obj.country.trim().slice(0, 60)
      : 'India';

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : `${coords.latitude},${coords.longitude}`,
    name,
    district,
    state,
    country,
    latitude: coords.latitude,
    longitude: coords.longitude,
  };
}

async function fetchOpenMeteoWeather(
  location: WeatherLocation,
  forceRefresh = false,
): Promise<LiveWeatherData> {
  const cacheKey = `${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}`;
  const cached = weatherCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, location };
  }

  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m,wind_direction_10m',
    hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
    forecast_days: '7',
    timezone: 'Asia/Kolkata',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const response = await fetch(url, {
    headers: { 'User-Agent': 'IconicAI-DisasterAlert/1.0' },
    signal: AbortSignal.timeout(8500),
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo returned HTTP ${response.status}`);
  }

  const rawJson = await response.json();
  const normalized = normalizeOpenMeteoResponse(rawJson, location, new Date().toISOString());
  weatherCache.set(cacheKey, {
    expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    data: normalized,
  });
  return normalized;
}

async function fetchOpenMeteoRiver(
  station: RiverStationPreset,
  forceRefresh = false,
): Promise<LiveRiverData> {
  const cacheKey = `${station.id}:${station.latitude.toFixed(3)},${station.longitude.toFixed(3)}`;
  const cached = riverCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, station };
  }

  const params = new URLSearchParams({
    latitude: String(station.latitude),
    longitude: String(station.longitude),
    daily:
      'river_discharge,river_discharge_mean,river_discharge_median,river_discharge_max,river_discharge_min,river_discharge_p25,river_discharge_p75',
    past_days: '3',
    forecast_days: '7',
    cell_selection: 'nearest',
  });

  const url = `https://flood-api.open-meteo.com/v1/flood?${params.toString()}`;
  const response = await fetch(url, {
    headers: { 'User-Agent': 'IconicAI-DisasterAlert/1.0' },
    signal: AbortSignal.timeout(8500),
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo Flood API returned HTTP ${response.status}`);
  }

  const rawJson = await response.json();
  const normalized = normalizeFloodApiResponse(rawJson, station, new Date().toISOString());
  riverCache.set(cacheKey, {
    expiresAt: Date.now() + RIVER_CACHE_TTL_MS,
    data: normalized,
  });
  return normalized;
}

async function fetchImdWarnings(
  district: string,
  forceRefresh = false,
): Promise<ImdWarningStatus> {
  const cleanDistrict = (district || DEFAULT_LOCATION.district).trim();
  const cacheKey = cleanDistrict.toLowerCase();
  const cached = imdCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const fetchedAt = new Date().toISOString();
  const apiKey = process.env.IMD_API_KEY?.trim();
  const bearerToken = process.env.IMD_BEARER_TOKEN?.trim();

  if (!apiKey) {
    const res: ImdWarningStatus = {
      status: 'credentials_required',
      source: 'India Meteorological Department (api.imd.gov.in)',
      referenceUrl: IMD_API_REFERENCE_URL,
      district: cleanDistrict,
      fetchedAt,
      warnings: [],
      message:
        'Official IMD API credentials are not configured on the server. Open-Meteo model forecasts are shown separately.',
      configurationGuide: IMD_SERVER_CONFIG_GUIDE,
    };
    return res;
  }

  const headers: Record<string, string> = {
    'X-API-KEY': apiKey,
    Accept: 'application/json',
    'User-Agent': 'IconicAI-DisasterAlert/1.0',
  };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  try {
    const [warnRes, nowcastRes] = await Promise.all([
      fetch('https://api.imd.gov.in/api/v1/districtwarning', {
        headers,
        signal: AbortSignal.timeout(8000),
      }),
      fetch('https://api.imd.gov.in/api/v1/districtnowcast', {
        headers,
        signal: AbortSignal.timeout(8000),
      }),
    ]);

    if (warnRes.status === 401 || warnRes.status === 403) {
      let detail = `HTTP ${warnRes.status}`;
      try {
        const body = (await warnRes.json()) as { error?: string; message?: string };
        if (body?.error || body?.message) {
          detail = `${detail}: ${body.error || body.message}`;
        }
      } catch {
        // Non-JSON upstream error
      }
      return {
        status: 'credentials_required',
        source: 'India Meteorological Department (api.imd.gov.in)',
        referenceUrl: IMD_API_REFERENCE_URL,
        district: cleanDistrict,
        fetchedAt,
        warnings: [],
        message: `IMD API authorization required (${detail}). Verify your IMD_API_KEY, IMD_BEARER_TOKEN, and registered static server IP.`,
        configurationGuide: IMD_SERVER_CONFIG_GUIDE,
      };
    }

    if (!warnRes.ok && !nowcastRes.ok) {
      throw new Error(`IMD API returned HTTP ${warnRes.status}`);
    }

    const warningsRaw = warnRes.ok ? await warnRes.json() : [];
    const nowcastsRaw = nowcastRes.ok ? await nowcastRes.json() : [];
    const parsed = parseImdApiRecords(warningsRaw, nowcastsRaw, cleanDistrict, fetchedAt);

    imdCache.set(cacheKey, {
      expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
      data: parsed,
    });
    return parsed;
  } catch (error) {
    return {
      status: 'unavailable',
      source: 'India Meteorological Department (api.imd.gov.in)',
      referenceUrl: IMD_API_REFERENCE_URL,
      district: cleanDistrict,
      fetchedAt,
      warnings: [],
      message: `Unable to reach IMD warning endpoint (${error instanceof Error ? error.message : 'network error'}).`,
      configurationGuide: IMD_SERVER_CONFIG_GUIDE,
    };
  }
}

async function geocodeIndianLocations(query: string): Promise<WeatherLocation[]> {
  const clean = query.trim();
  if (!clean) return PRESET_INDIAN_LOCATIONS;

  const params = new URLSearchParams({
    name: clean,
    count: '8',
    language: 'en',
    countryCode: 'IN',
  });

  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, {
    headers: { 'User-Agent': 'IconicAI-DisasterAlert/1.0' },
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) {
    throw new Error(`Location search failed (HTTP ${response.status})`);
  }

  const data = (await response.json()) as {
    results?: Array<{
      id?: number;
      name?: string;
      latitude?: number;
      longitude?: number;
      admin1?: string;
      admin2?: string;
      country?: string;
    }>;
  };

  const results = Array.isArray(data.results) ? data.results : [];
  return results
    .filter((r) => typeof r.name === 'string' && typeof r.latitude === 'number' && typeof r.longitude === 'number')
    .map((r) => {
      const districtRaw = (r.admin2 || r.name || '').replace(/\s+district$/i, '').trim();
      return {
        id: String(r.id ?? `${r.latitude},${r.longitude}`),
        name: r.name as string,
        district: districtRaw || (r.name as string),
        state: r.admin1 || 'India',
        country: r.country || 'India',
        latitude: Number((r.latitude as number).toFixed(5)),
        longitude: Number((r.longitude as number).toFixed(5)),
        source: 'search' as const,
      };
    });
}

async function reverseGeocodeIndianLocation(
  latitude: number,
  longitude: number,
): Promise<WeatherLocation> {
  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      lat: String(latitude),
      lon: String(longitude),
      zoom: '10',
      addressdetails: '1',
    });
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
      headers: {
        'User-Agent': 'IconicAI-DisasterAlert/1.0',
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (response.ok) {
      const data = (await response.json()) as {
        name?: string;
        address?: {
          city?: string;
          town?: string;
          village?: string;
          suburb?: string;
          county?: string;
          state_district?: string;
          state?: string;
          country?: string;
        };
      };
      const addr = data.address || {};
      const placeName =
        addr.city || addr.town || addr.village || addr.suburb || data.name || 'Your Location';
      const district = (addr.state_district || addr.county || placeName)
        .replace(/\s+district$/i, '')
        .trim();
      return {
        id: `geo-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
        name: placeName,
        district: district || placeName,
        state: addr.state || 'India',
        country: addr.country || 'India',
        latitude,
        longitude,
        source: 'geolocation',
      };
    }
  } catch {
    // Fall back gracefully to coordinate label
  }

  return {
    id: `geo-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
    name: `Location (${latitude.toFixed(2)}°N, ${longitude.toFixed(2)}°E)`,
    district: 'Unknown District',
    state: 'India',
    country: 'India',
    latitude,
    longitude,
    source: 'geolocation',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/voices', (_req, res) => {
    res.json({ voices: VOICE_CATALOG });
  });

function isQuotaExhaustedError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  return /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(raw);
}

function classifyGeminiHttpStatus(error: unknown): number {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (isQuotaExhaustedError(error)) return 429;
  if (/404|NOT_FOUND/i.test(raw)) return 404;
  if (/403|PERMISSION_DENIED|API_KEY_INVALID|401/i.test(raw)) return 403;
  return 500;
}

function formatGeminiError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : fallback;
  if (raw.includes('GEMINI_API_KEY')) {
    return 'AI service key is not configured. Check Settings > Secrets or use Offline Safety Protocols.';
  }
  if (isQuotaExhaustedError(error)) {
    return 'Daily Gemini API quota exhausted or rate limit reached. Please wait or switch to Offline Safety Protocols, and check your quota in Settings > Secrets.';
  }
  if (/404|NOT_FOUND|not supported/i.test(raw)) {
    return 'Selected Gemini model is currently unavailable for this request. Please retry or use Offline Safety Protocols.';
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return 'Gemini API key permission error. Please verify GEMINI_API_KEY in Settings > Secrets.';
  }
  try {
    const parsed = JSON.parse(raw);
    const msg = parsed?.error?.message;
    if (typeof msg === 'string' && msg.trim()) {
      return `AI assistant temporarily unavailable: ${msg}`;
    }
  } catch {
    // Not raw JSON
  }
  return `AI assistant unavailable: ${raw.slice(0, 160)}`;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

  app.get('/api/locations', async (req, res) => {
    const query = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
    if (!query || query.length < 2) {
      return res.json({ locations: PRESET_INDIAN_LOCATIONS });
    }
    try {
      const locations = await geocodeIndianLocations(query);
      return res.json({ locations });
    } catch (error) {
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Unable to search Indian cities.',
      });
    }
  });

  app.get('/api/locations/reverse', async (req, res) => {
    const coords = validateCoordinates(req.query?.lat, req.query?.lon);
    if (!coords.valid) {
      return res.status(400).json({ error: coords.error });
    }
    const location = await reverseGeocodeIndianLocation(coords.latitude, coords.longitude);
    return res.json({ location });
  });

  app.get('/api/weather', async (req, res) => {
    const hasCoords = req.query?.lat !== undefined || req.query?.lon !== undefined;
    let targetLocation = DEFAULT_LOCATION;

    if (hasCoords) {
      const coords = validateCoordinates(req.query?.lat, req.query?.lon);
      if (!coords.valid) {
        return res.status(400).json({ error: coords.error });
      }
      targetLocation = resolveLocationInput({
        id: typeof req.query?.id === 'string' ? req.query.id : undefined,
        name: typeof req.query?.name === 'string' ? req.query.name : 'Selected Location',
        district: typeof req.query?.district === 'string' ? req.query.district : undefined,
        state: typeof req.query?.state === 'string' ? req.query.state : 'India',
        country: 'India',
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
    }

    const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';

    const [weatherResult, imdResult] = await Promise.allSettled([
      fetchOpenMeteoWeather(targetLocation, forceRefresh),
      fetchImdWarnings(targetLocation.district, forceRefresh),
    ]);

    const imd: ImdWarningStatus =
      imdResult.status === 'fulfilled'
        ? imdResult.value
        : {
            status: 'unavailable',
            source: 'India Meteorological Department (api.imd.gov.in)',
            referenceUrl: IMD_API_REFERENCE_URL,
            district: targetLocation.district,
            fetchedAt: new Date().toISOString(),
            warnings: [],
            message: 'Unable to query IMD warnings right now.',
            configurationGuide: IMD_SERVER_CONFIG_GUIDE,
          };

    if (weatherResult.status === 'fulfilled') {
      return res.json({
        ok: true,
        location: targetLocation,
        weather: weatherResult.value,
        imd,
        weatherError: null,
      });
    }

    const errMessage =
      weatherResult.reason instanceof Error
        ? weatherResult.reason.message
        : 'Unable to fetch live weather from Open-Meteo.';

    return res.status(502).json({
      ok: false,
      location: targetLocation,
      weather: null,
      imd,
      error: errMessage,
    });
  });

  app.get('/api/imd-warnings', async (req, res) => {
    const district =
      typeof req.query?.district === 'string' && req.query.district.trim()
        ? req.query.district.trim().slice(0, 80)
        : DEFAULT_LOCATION.district;
    const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
    const imd = await fetchImdWarnings(district, forceRefresh);
    return res.json({ imd });
  });

  app.get('/api/river', async (req, res) => {
    const stationIdParam = typeof req.query?.id === 'string' ? req.query.id.trim() : '';
    const riverQueryParam =
      typeof req.query?.river === 'string'
        ? req.query.river.trim()
        : typeof req.query?.q === 'string'
          ? req.query.q.trim()
          : '';
    const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';

    let targetStation: RiverStationPreset | null = null;

    if (stationIdParam) {
      targetStation = getRiverPresetById(stationIdParam);
    }
    if (!targetStation && riverQueryParam) {
      targetStation = resolveRiverStationForQuery(riverQueryParam);
      if (!targetStation) {
        try {
          const matches = await geocodeIndianLocations(riverQueryParam);
          if (matches[0]) {
            targetStation = getDefaultRiverForLocation(matches[0]);
          }
        } catch {
          // Fall back to Gomti preset below
        }
      }
    }

    if (!targetStation && (req.query?.lat !== undefined || req.query?.lon !== undefined)) {
      const coords = validateCoordinates(req.query?.lat, req.query?.lon);
      if (!coords.valid) {
        return res.status(400).json({ error: coords.error });
      }
      const loc = resolveLocationInput({
        id: typeof req.query?.locId === 'string' ? req.query.locId : undefined,
        name: typeof req.query?.name === 'string' ? req.query.name : 'Selected Location',
        district: typeof req.query?.district === 'string' ? req.query.district : undefined,
        state: typeof req.query?.state === 'string' ? req.query.state : 'India',
        country: 'India',
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      targetStation = getDefaultRiverForLocation(loc);
    }

    if (!targetStation) {
      targetStation = DEFAULT_GOMTI_STATION;
    }

    try {
      const river = await fetchOpenMeteoRiver(targetStation, forceRefresh);
      return res.json({
        ok: true,
        river,
        stations: INDIAN_RIVER_STATIONS,
      });
    } catch (error) {
      return res.status(502).json({
        ok: false,
        station: targetStation,
        stations: INDIAN_RIVER_STATIONS,
        error:
          error instanceof Error
            ? error.message
            : 'Unable to fetch live river telemetry from Open-Meteo Flood API.',
      });
    }
  });

  function extractBearerToken(req: express.Request): string | null {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    const token = authHeader.slice(7).trim();
    return token.length > 10 ? token : null;
  }

  async function verifyGoogleAccessToken(token: string): Promise<{
    valid: boolean;
    name: string | null;
    email: string | null;
  }> {
    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(7000),
      });

      if (userInfoRes.ok) {
        const info = (await userInfoRes.json()) as {
          name?: string;
          email?: string;
          sub?: string;
        };
        return {
          valid: true,
          name: typeof info.name === 'string' && info.name.trim() ? info.name.trim() : null,
          email: typeof info.email === 'string' && info.email.trim() ? info.email.trim() : null,
        };
      }

      if (userInfoRes.status === 401) {
        return { valid: false, name: null, email: null };
      }

      // If profile/email scope wasn't returned on userinfo, verify token validity via POST body
      const tokenInfoRes = await fetch('https://oauth2.googleapis.com/tokeninfo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ access_token: token }),
        signal: AbortSignal.timeout(7000),
      });
      if (tokenInfoRes.ok) {
        const info = (await tokenInfoRes.json()) as { email?: string };
        return {
          valid: true,
          name: null,
          email: typeof info.email === 'string' && info.email.trim() ? info.email.trim() : null,
        };
      }
    } catch {
      // Network failure during token check
    }
    return { valid: false, name: null, email: null };
  }

  async function fetchYouTubeWebSearchFallback(searchQuery: string) {
    const url = new URL('https://www.youtube.com/results');
    url.searchParams.set('search_query', searchQuery);

    const ytHtmlRes = await fetch(url.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(9000),
    });

    if (!ytHtmlRes.ok) {
      throw new Error(`YouTube search page returned HTTP ${ytHtmlRes.status}`);
    }

    const html = await ytHtmlRes.text();
    return parseYouTubeSearchHtml(html, searchQuery, 6);
  }

  app.get('/api/youtube/me', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        error: 'Sign in with Google to link your YouTube account.',
        needsAuth: true,
      });
    }

    try {
      if (isJwtLikeToken(token)) {
        const verified = await verifyFirebaseIdToken(token, FIREBASE_PROJECT_ID);
        if (!verified) {
          return res.status(401).json({
            error: 'Google session expired. Please click Sign in with Google again.',
            needsAuth: true,
          });
        }
        return res.json({
          channelId: null,
          channelTitle: verified.name || verified.email || 'YouTube Connected',
          email: verified.email,
          authMode: 'auto-captured',
        });
      }

      const ytRes = await fetch(
        'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        },
      );

      if (ytRes.status === 401) {
        return res.status(401).json({
          error: 'Google session expired. Please click Sign in with Google again.',
          needsAuth: true,
        });
      }

      if (ytRes.status === 403) {
        const verified = await verifyGoogleAccessToken(token);
        if (!verified.valid) {
          return res.status(401).json({
            error: 'Google session expired. Please click Sign in with Google again.',
            needsAuth: true,
          });
        }
        return res.json({
          channelId: null,
          channelTitle: verified.name || verified.email || 'YouTube Connected',
          apiFallback: true,
        });
      }

      const data = (await ytRes.json()) as {
        error?: { message?: string; errors?: Array<{ reason?: string }> };
        items?: Array<{
          id?: string;
          snippet?: {
            title?: string;
            thumbnails?: { default?: { url?: string } };
          };
        }>;
      };

      if (!ytRes.ok) {
        const msg = data?.error?.message || `YouTube API returned HTTP ${ytRes.status}`;
        return res.status(ytRes.status).json({ error: msg });
      }

      const first = Array.isArray(data.items) ? data.items[0] : undefined;
      return res.json({
        channelId: first?.id ?? null,
        channelTitle: first?.snippet?.title ?? null,
      });
    } catch (error) {
      return res.status(502).json({
        error:
          error instanceof Error ? error.message : 'Unable to reach YouTube right now.',
      });
    }
  });

  app.get('/api/youtube/search', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        error: 'Please sign in with Google first to search and play songs on YouTube.',
        needsAuth: true,
      });
    }

    const rawQuery = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery || rawQuery.length > 120) {
      return res.status(400).json({ error: 'Please provide a valid song name to search.' });
    }

    const searchQuery = /\b(song|music|audio|lyrical|track|official|gana)\b/i.test(rawQuery)
      ? rawQuery
      : `${rawQuery} song`;

    try {
      if (isJwtLikeToken(token)) {
        const verified = await verifyFirebaseIdToken(token, FIREBASE_PROJECT_ID);
        if (!verified) {
          return res.status(401).json({
            error: 'Google YouTube access expired. Please click Sign in with Google again.',
            needsAuth: true,
          });
        }
        const fallbackVideos = await fetchYouTubeWebSearchFallback(searchQuery);
        return res.json({ videos: fallbackVideos, source: 'youtube-web-fallback' });
      }

      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        videoEmbeddable: 'true',
        maxResults: '6',
        q: searchQuery,
      });

      const ytRes = await fetch(
        `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8500),
        },
      );

      if (ytRes.status === 401) {
        return res.status(401).json({
          error: 'Google YouTube access expired. Please click Sign in with Google again.',
          needsAuth: true,
        });
      }

      if (ytRes.status === 403) {
        const verified = await verifyGoogleAccessToken(token);
        if (!verified.valid) {
          return res.status(401).json({
            error: 'Google YouTube access expired. Please click Sign in with Google again.',
            needsAuth: true,
          });
        }
        const fallbackVideos = await fetchYouTubeWebSearchFallback(searchQuery);
        return res.json({ videos: fallbackVideos, source: 'youtube-web-fallback' });
      }

      const data = (await ytRes.json()) as {
        error?: { message?: string };
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            thumbnails?: {
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
        }>;
      };

      if (!ytRes.ok) {
        const msg = data?.error?.message || `YouTube search failed (HTTP ${ytRes.status})`;
        return res.status(ytRes.status).json({ error: msg });
      }

      const items = Array.isArray(data.items) ? data.items : [];
      const videos = items
        .filter((item) => isValidYouTubeVideoId(item.id?.videoId))
        .map((item) => {
          const rawThumb =
            item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url;
          const safeThumb =
            typeof rawThumb === 'string' && rawThumb.startsWith('https://')
              ? rawThumb
              : undefined;
          return {
            videoId: item.id!.videoId!,
            title: decodeHtmlEntities(item.snippet?.title || rawQuery),
            channelTitle: decodeHtmlEntities(item.snippet?.channelTitle || 'YouTube'),
            thumbnailUrl: safeThumb,
          };
        });

      if (videos.length === 0) {
        const fallbackVideos = await fetchYouTubeWebSearchFallback(searchQuery);
        return res.json({ videos: fallbackVideos, source: 'youtube-web-fallback' });
      }

      return res.json({ videos });
    } catch (error) {
      return res.status(502).json({
        error:
          error instanceof Error ? error.message : 'Unable to search YouTube right now.',
      });
    }
  });

  const getLiveWeatherTool: FunctionDeclaration = {
    name: 'get_live_weather',
    description:
      'Fetch live current weather, hourly forecast, 7-day forecast from Open-Meteo, and official IMD district warning status for a requested Indian city or district.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        locationName: {
          type: Type.STRING,
          description: 'Indian city or district name, e.g. Sitapur, Lucknow, Varanasi, Delhi',
        },
      },
      required: ['locationName'],
    },
  };

  const getRiverStatusTool: FunctionDeclaration = {
    name: 'get_river_status',
    description:
      'Fetch live river discharge (m3/s), 3-day trend, 7-day peak outlook, and flood watch status from Open-Meteo GloFAS v4 for Gomti River (Lucknow, Sitapur, Sultanpur, Jaunpur), Ganga, Yamuna, Saryu/Ghaghara, Brahmaputra, Narmada, Godavari, Kaveri, or any Indian city.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        riverOrCity: {
          type: Type.STRING,
          description:
            'River name or Indian city/station, e.g. Gomti Lucknow, Gomti Sitapur, Yamuna Delhi, Ganga Varanasi, Saryu Ayodhya',
        },
      },
      required: ['riverOrCity'],
    },
  };

  function extractGroundingSources(response: {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  }): Array<{ title: string; uri: string }> {
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (!Array.isArray(chunks)) return [];
    const seen = new Set<string>();
    const sources: Array<{ title: string; uri: string }> = [];
    for (const chunk of chunks) {
      const uri = chunk?.web?.uri?.trim();
      const title = chunk?.web?.title?.trim();
      if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
      seen.add(uri);
      sources.push({
        title: title || uri,
        uri,
      });
      if (sources.length >= 4) break;
    }
    return sources;
  }

  app.post('/api/chat', async (req, res) => {
    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question : '';
    const language = (['auto', 'hinglish', 'hindi', 'english'].includes(req.body?.language)
      ? req.body.language
      : 'auto') as LanguageMode;
    const activeLocation = resolveLocationInput(req.body?.location);

    const imageCheck = sanitizeAttachedImageInput(req.body?.image);
    if (!imageCheck.ok) {
      return res.status(400).json({ error: imageCheck.error });
    }
    const attachedImage = imageCheck.image;

    const validation = validatePrompt(rawQuestion, Boolean(attachedImage));
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const category = classifyDisasterQuery(validation.text);

    try {
      const localRiverPreset = getDefaultRiverForLocation(activeLocation);
      const queriedRiverPreset = resolveRiverStationForQuery(validation.text);
      const riverStationsToPreload: RiverStationPreset[] = [DEFAULT_GOMTI_STATION];
      if (localRiverPreset.id !== DEFAULT_GOMTI_STATION.id) {
        riverStationsToPreload.push(localRiverPreset);
      }
      if (
        queriedRiverPreset &&
        !riverStationsToPreload.some((s) => s.id === queriedRiverPreset.id)
      ) {
        riverStationsToPreload.push(queriedRiverPreset);
      }

      const [weatherRes, imdRes, ...riverSettled] = await Promise.allSettled([
        fetchOpenMeteoWeather(activeLocation, false),
        fetchImdWarnings(activeLocation.district, false),
        ...riverStationsToPreload.map((st) => fetchOpenMeteoRiver(st, false)),
      ]);

      const activeWeather = weatherRes.status === 'fulfilled' ? weatherRes.value : null;
      const activeWeatherErr =
        weatherRes.status === 'rejected'
          ? weatherRes.reason instanceof Error
            ? weatherRes.reason.message
            : 'Open-Meteo weather fetch failed'
          : null;
      const activeImd = imdRes.status === 'fulfilled' ? imdRes.value : null;
      const weatherContextBlock = formatWeatherContextForAI(
        activeLocation,
        activeWeather,
        activeImd,
        activeWeatherErr,
      );

      const loadedRivers: LiveRiverData[] = [];
      let riverLoadErr: string | null = null;
      for (const rRes of riverSettled) {
        if (rRes.status === 'fulfilled') {
          loadedRivers.push(rRes.value);
        } else if (!riverLoadErr) {
          riverLoadErr =
            rRes.reason instanceof Error ? rRes.reason.message : 'River telemetry fetch failed';
        }
      }
      const riverContextBlock = formatRiverContextForAI(loadedRivers, riverLoadErr);

      const ai = createGeminiClient();
      const savedMemories = sanitizeIncomingMemories(req.body?.memories);
      const memoryContextBlock = formatMemoriesForSystemPrompt(savedMemories);
      const songsContextBlock = formatSongsForSystemPrompt(
        req.body?.songs,
        Boolean(req.body?.youtubeConnected),
      );
      const historyItems: unknown[] = Array.isArray(req.body?.history)
        ? req.body.history.slice(-12)
        : [];
      const historyContext = historyItems
        .filter(
          (item: unknown): item is { role: 'user' | 'ai'; text: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: string }).role === 'user' || (item as { role?: string }).role === 'ai') &&
            typeof (item as { text?: string }).text === 'string',
        )
        .map(
          (item: { role: 'user' | 'ai'; text: string }) =>
            `${item.role === 'user' ? 'User' : 'Assistant'}: ${item.text.slice(0, 400)}`,
        )
        .join('\n');

      const promptContents = historyContext
        ? `Recent conversation:\n${historyContext}\n\nCurrent user question:\n${validation.text}`
        : validation.text;

      const fullSystemInstruction = [
        buildSystemInstruction(language),
        memoryContextBlock,
        songsContextBlock,
        weatherContextBlock,
        riverContextBlock,
      ]
        .filter(Boolean)
        .join('\n\n');

      const chatTools = [
        { googleSearch: {} },
        { functionDeclarations: [getLiveWeatherTool, getRiverStatusTool] },
      ];
      const chatToolConfig = { includeServerSideToolInvocations: true };

      const userParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = attachedImage
        ? [
            {
              inlineData: {
                mimeType: attachedImage.mimeType,
                data: attachedImage.data,
              },
            },
            { text: promptContents },
          ]
        : [{ text: promptContents }];

      let responseText: string | undefined;
      let groundedSources: Array<{ title: string; uri: string }> = [];

      const runChatGeneration = async (useGoogleSearch: boolean) => {
        const activeTools = useGoogleSearch
          ? chatTools
          : [{ functionDeclarations: [getLiveWeatherTool, getRiverStatusTool] }];
        const activeConfig = {
          systemInstruction: fullSystemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: activeTools,
          abortSignal: AbortSignal.timeout(12000),
          ...(useGoogleSearch ? { toolConfig: chatToolConfig } : {}),
        };

        const response1 = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [{ role: 'user', parts: userParts }],
          config: activeConfig,
        });

        const prevContent = response1.candidates?.[0]?.content;
        const calls = Array.isArray(response1.functionCalls)
          ? response1.functionCalls.filter(
              (fc) => fc.name === 'get_live_weather' || fc.name === 'get_river_status',
            )
          : [];

        if (calls.length > 0 && prevContent) {
          const functionResponseParts = await Promise.all(
            calls.map(async (fc) => {
              if (fc.name === 'get_river_status') {
                const requestedRiver =
                  typeof fc.args?.riverOrCity === 'string'
                    ? fc.args.riverOrCity.trim()
                    : 'Gomti Lucknow';
                let payload: Record<string, unknown>;
                try {
                  let station = resolveRiverStationForQuery(requestedRiver);
                  if (!station) {
                    const matches = await geocodeIndianLocations(requestedRiver);
                    station = matches[0]
                      ? getDefaultRiverForLocation(matches[0])
                      : DEFAULT_GOMTI_STATION;
                  }
                  const rData = await fetchOpenMeteoRiver(station, false);
                  payload = {
                    ok: true,
                    context: formatRiverContextForAI([rData]),
                  };
                } catch (toolErr) {
                  payload = {
                    ok: false,
                    error:
                      toolErr instanceof Error
                        ? toolErr.message
                        : 'Unable to fetch river telemetry for that location.',
                  };
                }
                return {
                  functionResponse: {
                    id: fc.id,
                    name: 'get_river_status',
                    response: payload,
                  },
                };
              }

              const requestedName =
                typeof fc.args?.locationName === 'string'
                  ? fc.args.locationName.trim()
                  : activeLocation.name;

              let toolResponsePayload: Record<string, unknown>;
              try {
                const matchedLocations = await geocodeIndianLocations(requestedName);
                const resolvedLoc = matchedLocations[0] || activeLocation;
                const [fetchedW, fetchedI] = await Promise.allSettled([
                  fetchOpenMeteoWeather(resolvedLoc, false),
                  fetchImdWarnings(resolvedLoc.district, false),
                ]);
                const wData = fetchedW.status === 'fulfilled' ? fetchedW.value : null;
                const wErr =
                  fetchedW.status === 'rejected'
                    ? fetchedW.reason instanceof Error
                      ? fetchedW.reason.message
                      : 'Weather fetch failed'
                    : null;
                const iData = fetchedI.status === 'fulfilled' ? fetchedI.value : null;

                toolResponsePayload = {
                  context: formatWeatherContextForAI(resolvedLoc, wData, iData, wErr),
                  ok: Boolean(wData),
                };
              } catch (toolErr) {
                toolResponsePayload = {
                  ok: false,
                  error:
                    toolErr instanceof Error
                      ? toolErr.message
                      : 'Unable to fetch weather for that location.',
                };
              }
              return {
                functionResponse: {
                  id: fc.id,
                  name: 'get_live_weather',
                  response: toolResponsePayload,
                },
              };
            }),
          );

          const response2 = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [
              { role: 'user', parts: userParts },
              prevContent,
              {
                role: 'user',
                parts: functionResponseParts,
              },
            ],
            config: activeConfig,
          });
          return {
            text: response2.text?.trim(),
            sources: extractGroundingSources(response2),
          };
        }

        return {
          text: response1.text?.trim(),
          sources: extractGroundingSources(response1),
        };
      };

      const isTransientModelOverload = (err: unknown): boolean => {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        return /503|UNAVAILABLE|high demand|overloaded|try again later|timed out|abort/i.test(msg);
      };

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          let result: { text: string | undefined; sources: Array<{ title: string; uri: string }> };
          try {
            result = await runChatGeneration(true);
          } catch (searchErr) {
            if (isTransientModelOverload(searchErr)) {
              throw searchErr;
            }
            const searchMsg = searchErr instanceof Error ? searchErr.message : String(searchErr ?? '');
            console.warn('[ChatAPI] Hybrid googleSearch attempt failed, retrying with function tools:', searchMsg.slice(0, 260));
            result = await runChatGeneration(false);
          }
          responseText = result.text;
          groundedSources = result.sources;
          break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err ?? '');
          console.error('[ChatAPI] Gemini attempt error:', msg.slice(0, 300));
          const isTransient = isTransientModelOverload(err) && !isQuotaExhaustedError(err);
          if (!isTransient || attempt === 1) {
            if (!attachedImage) {
              if ((isRiverQuery(validation.text) || category === 'gomti_river') && loadedRivers.length > 0) {
                const directRivers = queriedRiverPreset
                  ? loadedRivers.filter((r) => r.station.id === queriedRiverPreset.id)
                  : loadedRivers;
                const fallbackText = buildLiveRiverFallbackReply(
                  directRivers.length > 0 ? directRivers : loadedRivers,
                  language,
                );
                if (fallbackText) {
                  responseText = fallbackText;
                  break;
                }
              }
              if (isWeatherQuery(validation.text) && activeWeather) {
                const weatherFallback = buildLiveWeatherFallbackReply(
                  activeLocation,
                  activeWeather,
                  activeImd,
                  language,
                );
                if (weatherFallback) {
                  responseText = weatherFallback;
                  break;
                }
              }
            }
            throw err;
          }
          await sleep(500);
        }
      }

      if (!responseText) {
        return res.status(502).json({ error: 'Assistant returned an empty response. Please try again.' });
      }

      return res.json({
        reply: responseText,
        category,
        model: 'gemini-4-hydrogen',
        ...(groundedSources.length > 0 ? { sources: groundedSources } : {}),
      });
    } catch (error) {
      return res.status(classifyGeminiHttpStatus(error)).json({
        error: formatGeminiError(error, 'Unable to reach AI safety assistant.'),
      });
    }
  });

function wrapPcmToWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1, bitDepth = 16): Buffer {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function createGeminiClientWithVersion(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

  const ttsAudioCache = new Map<string, Buffer>();
  const TTS_CACHE_MAX = 24;

  app.post('/api/speak', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const requestedVoice =
      typeof req.body?.voice_id === 'string' ? req.body.voice_id : DEFAULT_VOICE_ID;

    const cleanText = sanitizeForSpeech(rawText);
    if (!cleanText) {
      return res.status(400).json({ error: 'No readable text provided for speech synthesis.' });
    }

    const selectedEntry = resolveVoiceOption(requestedVoice);
    const cacheKey = `${selectedEntry.prebuiltVoice}:${cleanText}`;
    const cachedWav = ttsAudioCache.get(cacheKey);
    if (cachedWav) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', cachedWav.length.toString());
      return res.send(cachedWav);
    }

    try {
      const ai = createGeminiClientWithVersion(GEMINI_TTS_API_VERSION);
      const ttsRequest = buildTtsGenerateContentRequest(
        cleanText,
        selectedEntry.prebuiltVoice,
        selectedEntry.stylePrompt,
      );

      const response = await ai.models.generateContent(ttsRequest);
      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        return res.status(502).json({
          error: 'Voice generation returned no audio data. Please try again.',
        });
      }

      let audioBuffer: Buffer = Buffer.from(inlineData.data, 'base64');
      const mimeType = (inlineData.mimeType || '').toLowerCase();
      const hasRiffHeader =
        audioBuffer.length >= 4 && audioBuffer.subarray(0, 4).toString('ascii') === 'RIFF';

      if (!hasRiffHeader && (mimeType.includes('l16') || mimeType.includes('pcm') || mimeType === '')) {
        audioBuffer = wrapPcmToWav(audioBuffer);
      }

      if (ttsAudioCache.size >= TTS_CACHE_MAX) {
        const firstKey = ttsAudioCache.keys().next().value;
        if (firstKey) ttsAudioCache.delete(firstKey);
      }
      ttsAudioCache.set(cacheKey, audioBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', audioBuffer.length.toString());
      return res.send(audioBuffer);
    } catch (error) {
      return res.status(classifyGeminiHttpStatus(error)).json({
        error: formatGeminiError(error, 'Voice synthesis unavailable.'),
      });
    }
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/live' });

  async function connectLiveSession(
    prebuiltVoice: string,
    systemInstruction: string,
    callbacks: {
      onmessage: (message: LiveServerMessage) => void;
      onerror: (err: unknown) => void;
      onclose: (event?: { code?: number; reason?: string }) => void;
    },
  ): Promise<Awaited<ReturnType<GoogleGenAI['live']['connect']>>> {
    const setup = buildLiveSetupConfig(prebuiltVoice, systemInstruction);
    const ai = createGeminiClientWithVersion(setup.apiVersion);

    const session = await new Promise<Awaited<ReturnType<GoogleGenAI['live']['connect']>>>(
      (resolve, reject) => {
        let settled = false;
        let setupCompleted = false;
        let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
        let setupFallbackTimer: ReturnType<typeof setTimeout> | null = null;

        const resolveIfReady = () => {
          if (!settled && setupCompleted && liveSession) {
            settled = true;
            if (setupFallbackTimer) {
              clearTimeout(setupFallbackTimer);
              setupFallbackTimer = null;
            }
            resolve(liveSession);
          }
        };

        ai.live
          .connect({
            model: setup.model,
            config: {
              ...setup.config,
              responseModalities: [Modality.AUDIO],
              realtimeInputConfig: {
                automaticActivityDetection: {
                  disabled: false,
                  startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
                  endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                  prefixPaddingMs: 40,
                  silenceDurationMs: 220,
                },
                activityHandling: ActivityHandling.START_OF_ACTIVITY_INTERRUPTS,
              },
            },
            callbacks: {
              onopen: () => {
                // Wait for setupComplete from Gemini Live before flushing turns
              },
              onmessage: (msg) => {
                if (msg.setupComplete !== undefined) {
                  setupCompleted = true;
                  resolveIfReady();
                }
                callbacks.onmessage(msg);
              },
              onerror: (err: unknown) => {
                if (setupFallbackTimer) {
                  clearTimeout(setupFallbackTimer);
                  setupFallbackTimer = null;
                }
                const msg =
                  err instanceof Error
                    ? err.message
                    : typeof err === 'object' && err !== null && 'message' in err
                      ? String((err as { message: unknown }).message)
                      : 'Live connection error';
                if (!settled) {
                  settled = true;
                  reject(new Error(msg));
                } else {
                  callbacks.onerror(err);
                }
              },
              onclose: (event?: { code?: number; reason?: string }) => {
                if (setupFallbackTimer) {
                  clearTimeout(setupFallbackTimer);
                  setupFallbackTimer = null;
                }
                if (!settled) {
                  settled = true;
                  reject(new Error(event?.reason || `Closed (${event?.code ?? 'unknown'})`));
                } else {
                  callbacks.onclose(event);
                }
              },
            },
          })
          .then((s) => {
            liveSession = s;
            resolveIfReady();
            setupFallbackTimer = setTimeout(() => {
              if (!settled && liveSession) {
                settled = true;
                resolve(liveSession);
              }
            }, 3500);
          })
          .catch((err) => {
            if (setupFallbackTimer) {
              clearTimeout(setupFallbackTimer);
              setupFallbackTimer = null;
            }
            if (!settled) {
              settled = true;
              reject(err);
            }
          });
      },
    );

    console.log(`[LiveAPI] Connected using ${setup.apiVersion} / ${setup.model}`);
    return session;
  }

  wss.on('connection', async (clientWs, req) => {
    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let suppressAudioUntilNextTurn = false;
    let turnDoneSentForTurn = false;
    let earlyTurnCompleteCount = 0;
    let hasEmittedTurnOutput = false;
    let lastTextTurnPrompt: string | null = null;
    let emptyTurnRetryCount = 0;
    let clientClosed = false;
    const pendingTextPrompts: string[] = [];

    clientWs.on('message', (rawData) => {
      try {
        const parsed = JSON.parse(rawData.toString());
        if (parsed?.type === 'audio' && typeof parsed.data === 'string') {
          lastTextTurnPrompt = null;
          if (session) {
            session.sendRealtimeInput({
              audio: { data: parsed.data, mimeType: 'audio/pcm;rate=16000' },
            });
          }
        } else if (parsed?.type === 'text' && typeof parsed.text === 'string' && parsed.text.trim()) {
          const cleanText = parsed.text.trim();
          suppressAudioUntilNextTurn = false;
          turnDoneSentForTurn = false;
          hasEmittedTurnOutput = false;
          lastTextTurnPrompt = cleanText;
          emptyTurnRetryCount = 0;
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'thinking' }));
          }
          if (session) {
            session.sendClientContent({
              turns: [{ role: 'user', parts: [{ text: cleanText }] }],
              turnComplete: true,
            });
          } else {
            pendingTextPrompts.push(cleanText);
          }
        } else if (parsed?.type === 'interrupt') {
          suppressAudioUntilNextTurn = true;
          lastTextTurnPrompt = null;
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'interrupted' }));
          }
        } else if (parsed?.type === 'memories') {
          const nextMemories = sanitizeIncomingMemories(parsed.memories);
          const nextMemoryBlock = formatMemoriesForSystemPrompt(nextMemories);
          if (session && nextMemoryBlock) {
            session.sendClientContent({
              turns: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Context update — keep these updated user saved memories in mind for future turns (no reply needed right now):\n${nextMemoryBlock}`,
                    },
                  ],
                },
              ],
              turnComplete: false,
            });
          }
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', () => {
      clientClosed = true;
      try {
        session?.close();
      } catch {
        // Ignore cleanup error
      }
      session = null;
    });

    try {
      const requestUrl = new URL(req.url || '/live', `http://${req.headers.host || 'localhost'}`);
      const requestedVoice = requestUrl.searchParams.get('voice') || DEFAULT_VOICE_ID;
      const requestedLang = requestUrl.searchParams.get('language') || 'auto';
      const language = (['auto', 'hinglish', 'hindi', 'english'].includes(requestedLang)
        ? requestedLang
        : 'auto') as LanguageMode;

      const latParam = requestUrl.searchParams.get('lat');
      const lonParam = requestUrl.searchParams.get('lon');
      const activeLocation =
        latParam && lonParam
          ? resolveLocationInput({
              name: requestUrl.searchParams.get('locationName'),
              district: requestUrl.searchParams.get('district'),
              state: requestUrl.searchParams.get('state'),
              latitude: Number(latParam),
              longitude: Number(lonParam),
            })
          : DEFAULT_LOCATION;

      const selectedEntry = resolveVoiceOption(requestedVoice);

      const localRiverPreset = getDefaultRiverForLocation(activeLocation);
      const riverStationsToFetch =
        localRiverPreset.id === DEFAULT_GOMTI_STATION.id
          ? [DEFAULT_GOMTI_STATION]
          : [DEFAULT_GOMTI_STATION, localRiverPreset];

      const weatherRace = Promise.race([
        Promise.allSettled([
          fetchOpenMeteoWeather(activeLocation, false),
          fetchImdWarnings(activeLocation.district, false),
          ...riverStationsToFetch.map((st) => fetchOpenMeteoRiver(st, false)),
        ]),
        sleep(2400).then(() => null),
      ]);
      const settledWeather = await weatherRace;
      const weatherRes = settledWeather ? settledWeather[0] : null;
      const imdRes = settledWeather ? settledWeather[1] : null;
      const riverSettled = settledWeather ? settledWeather.slice(2) : [];
      const liveWeather =
        weatherRes && weatherRes.status === 'fulfilled'
          ? (weatherRes.value as LiveWeatherData)
          : null;
      const liveWeatherErr =
        weatherRes && weatherRes.status === 'rejected'
          ? weatherRes.reason instanceof Error
            ? weatherRes.reason.message
            : 'Open-Meteo weather fetch failed'
          : !settledWeather
            ? 'Live weather lookup timed out during voice session start'
            : null;
      const liveImd =
        imdRes && imdRes.status === 'fulfilled'
          ? (imdRes.value as ImdWarningStatus)
          : null;
      const weatherContextBlock = formatLiveWeatherContextForAI(
        activeLocation,
        liveWeather,
        liveImd,
        liveWeatherErr,
      );

      const liveRivers: LiveRiverData[] = [];
      for (const rRes of riverSettled) {
        if (rRes.status === 'fulfilled') {
          liveRivers.push(rRes.value as LiveRiverData);
        }
      }
      const riverVoiceContext = formatLiveRiverVoiceContext(liveRivers);

      let initialMemories: string[] = [];
      const rawMemoriesParam = requestUrl.searchParams.get('memories');
      if (rawMemoriesParam) {
        try {
          initialMemories = sanitizeIncomingMemories(JSON.parse(rawMemoriesParam));
        } catch {
          initialMemories = [];
        }
      }
      const memoryContextBlock = formatMemoriesForSystemPrompt(initialMemories);

      const sysInstruction = [
        buildSystemInstruction(language, true),
        memoryContextBlock,
        weatherContextBlock,
        riverVoiceContext ? `LIVE RIVER TELEMETRY: ${riverVoiceContext}` : '',
        'VOICE DELIVERY, PACE & PRONUNCIATION RULES:',
        '- Speak as a natural, deep, warm, calm, and reassuring Indian male safety assistant (not robotic and never imitating any celebrity).',
        '- Speak at a clear, steady, medium pace with natural pauses between sentences so every word is effortless to follow. Never rush.',
        '- Use a calm yet urgent, decisive tone when giving active emergency actions, and a warm, helpful tone for weather and general safety.',
        '- Pronounce Hindi, Hinglish, and English words with authentic, crystal-clear Indian diction and natural intonation.',
        '- Start speaking immediately with the direct answer (or urgent safety action / current weather temperature & condition) in the first sentence, followed by 2-3 brief spoken details.',
      ]
        .filter(Boolean)
        .join('\n');

      const connectedSession = await connectLiveSession(selectedEntry.prebuiltVoice, sysInstruction, {
        onmessage: (message: LiveServerMessage) => {
          if (clientWs.readyState !== WebSocket.OPEN) return;
          const content = message.serverContent;
          if (!content) return;

          const parts = content.modelTurn?.parts ?? [];

          if (content.inputTranscription?.text) {
            suppressAudioUntilNextTurn = false;
            turnDoneSentForTurn = false;
            lastTextTurnPrompt = null;
            clientWs.send(
              JSON.stringify({
                type: 'input_transcript',
                text: content.inputTranscription.text,
              }),
            );
          }

          if (content.interrupted) {
            suppressAudioUntilNextTurn = false;
            turnDoneSentForTurn = false;
            hasEmittedTurnOutput = false;
            lastTextTurnPrompt = null;
            clientWs.send(JSON.stringify({ type: 'interrupted' }));
          }

          if (!suppressAudioUntilNextTurn) {
            if (content.outputTranscription?.text) {
              if (content.outputTranscription.text.trim().length > 0) {
                hasEmittedTurnOutput = true;
              }
              clientWs.send(
                JSON.stringify({
                  type: 'output_transcript',
                  text: content.outputTranscription.text,
                }),
              );
            }
            for (const part of parts) {
              if (part.inlineData?.data) {
                hasEmittedTurnOutput = true;
                const sampleRate = parsePcmSampleRate(part.inlineData.mimeType, 24000);
                clientWs.send(
                  JSON.stringify({
                    type: 'audio',
                    data: part.inlineData.data,
                    sampleRate,
                  }),
                );
              }
            }
          }

          if (content.generationComplete && hasEmittedTurnOutput && !turnDoneSentForTurn) {
            turnDoneSentForTurn = true;
            if (!content.turnComplete) {
              earlyTurnCompleteCount += 1;
            }
            suppressAudioUntilNextTurn = false;
            lastTextTurnPrompt = null;
            clientWs.send(JSON.stringify({ type: 'turn_complete' }));
          }

          if (content.turnComplete) {
            if (turnDoneSentForTurn) {
              if (!content.generationComplete && earlyTurnCompleteCount > 0) {
                earlyTurnCompleteCount -= 1;
              }
              suppressAudioUntilNextTurn = false;
              turnDoneSentForTurn = false;
              hasEmittedTurnOutput = false;
              lastTextTurnPrompt = null;
              return;
            }

            if (earlyTurnCompleteCount > 0 && !hasEmittedTurnOutput) {
              earlyTurnCompleteCount -= 1;
              return;
            }

            if (
              !hasEmittedTurnOutput &&
              !suppressAudioUntilNextTurn &&
              lastTextTurnPrompt &&
              emptyTurnRetryCount < 2 &&
              session
            ) {
              emptyTurnRetryCount += 1;
              const retryPrompt =
                emptyTurnRetryCount === 1
                  ? `Please speak your answer aloud now: ${lastTextTurnPrompt}`
                  : lastTextTurnPrompt;
              const useRealtimeFallback = emptyTurnRetryCount === 2;
              setTimeout(() => {
                if (session && !clientClosed && clientWs.readyState === WebSocket.OPEN) {
                  if (useRealtimeFallback) {
                    session.sendRealtimeInput({ text: retryPrompt });
                  } else {
                    session.sendClientContent({
                      turns: [{ role: 'user', parts: [{ text: retryPrompt }] }],
                      turnComplete: true,
                    });
                  }
                }
              }, 120);
              return;
            }

            clientWs.send(JSON.stringify({ type: 'turn_complete' }));
            suppressAudioUntilNextTurn = false;
            turnDoneSentForTurn = false;
            hasEmittedTurnOutput = false;
            lastTextTurnPrompt = null;
          }
        },
        onerror: (err: unknown) => {
          const msg =
            err instanceof Error
              ? err.message
              : typeof err === 'object' && err !== null && 'message' in err
                ? String((err as { message: unknown }).message)
                : JSON.stringify(err) || 'Live session error.';
          console.error('[LiveAPI] onerror:', msg);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'error', error: msg }));
          }
        },
        onclose: (event?: { code?: number; reason?: string }) => {
          console.log('[LiveAPI] onclose:', event?.code, event?.reason);
          if (clientWs.readyState === WebSocket.OPEN) {
            if (event?.reason) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  error: `Live session closed (${event.code ?? ''}): ${event.reason}`,
                }),
              );
            }
            clientWs.close();
          }
        },
      });

      if (clientClosed || clientWs.readyState !== WebSocket.OPEN) {
        try {
          connectedSession.close();
        } catch {
          // Ignore cleanup error
        }
        return;
      }

      session = connectedSession;

      const setupInfo = buildLiveSetupConfig(selectedEntry.prebuiltVoice, sysInstruction);
      clientWs.send(
        JSON.stringify({
          type: 'ready',
          model: setupInfo.model,
          voice: selectedEntry.prebuiltVoice,
        }),
      );

      while (pendingTextPrompts.length > 0) {
        const queued = pendingTextPrompts.shift();
        if (queued) {
          session.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: queued }] }],
            turnComplete: true,
          });
        }
      }
    } catch (error) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            error: formatGeminiError(error, 'Unable to start Live Voice session.'),
          }),
        );
        clientWs.close();
      }
      return;
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Iconic AI server running at http://localhost:${PORT}`);
  });
}

startServer();
