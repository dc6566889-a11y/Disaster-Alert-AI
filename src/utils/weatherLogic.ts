import type { HazardCategory, LanguageMode } from './disasterLogic';

export interface WeatherLocation {
  id: string;
  name: string;
  district: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  source?: 'default' | 'preset' | 'search' | 'geolocation';
}

export interface CurrentWeatherMetrics {
  temperatureC: number;
  apparentTemperatureC: number;
  humidityPercent: number;
  precipitationMm: number;
  rainMm: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windDirectionLabel: string;
  weatherCode: number;
  condition: string;
}

export interface HourlyForecastPoint {
  time: string;
  label: string;
  temperatureC: number;
  precipitationMm: number;
  precipitationProbability: number | null;
  weatherCode: number;
  condition: string;
}

export interface DailyForecastPoint {
  date: string;
  dayLabel: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationMm: number;
  precipitationProbabilityMax: number | null;
  windSpeedMaxKmh: number;
  weatherCode: number;
  condition: string;
}

export interface LiveWeatherData {
  location: WeatherLocation;
  source: string;
  observationTime: string;
  fetchedAt: string;
  timezone: string;
  current: CurrentWeatherMetrics;
  hourlyToday: HourlyForecastPoint[];
  daily7Days: DailyForecastPoint[];
}

export type ImdSeverityLevel = 'Red' | 'Orange' | 'Yellow' | 'Green' | 'Unknown';

export interface ImdDistrictWarningItem {
  kind: 'district_warning' | 'district_nowcast';
  district: string;
  severity: ImdSeverityLevel;
  issueTime: string;
  validUpto: string;
  message: string;
  codes: string[];
}

export interface ImdWarningStatus {
  status: 'ok' | 'credentials_required' | 'unavailable';
  source: string;
  referenceUrl: string;
  district: string;
  fetchedAt: string;
  warnings: ImdDistrictWarningItem[];
  message: string;
  configurationGuide: string;
}

export const DEFAULT_LOCATION: WeatherLocation = {
  id: 'sitapur-up',
  name: 'Sitapur',
  district: 'Sitapur',
  state: 'Uttar Pradesh',
  country: 'India',
  latitude: 27.56192,
  longitude: 80.68265,
  source: 'default',
};

export const PRESET_INDIAN_LOCATIONS: WeatherLocation[] = [
  DEFAULT_LOCATION,
  {
    id: 'lucknow-up',
    name: 'Lucknow',
    district: 'Lucknow',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 26.8467,
    longitude: 80.9462,
    source: 'preset',
  },
  {
    id: 'kanpur-up',
    name: 'Kanpur',
    district: 'Kanpur Nagar',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 26.4499,
    longitude: 80.3319,
    source: 'preset',
  },
  {
    id: 'varanasi-up',
    name: 'Varanasi',
    district: 'Varanasi',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 25.3176,
    longitude: 82.9739,
    source: 'preset',
  },
  {
    id: 'ayodhya-up',
    name: 'Ayodhya',
    district: 'Ayodhya',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 26.7922,
    longitude: 82.1998,
    source: 'preset',
  },
  {
    id: 'new-delhi-dl',
    name: 'New Delhi',
    district: 'New Delhi',
    state: 'Delhi',
    country: 'India',
    latitude: 28.6139,
    longitude: 77.209,
    source: 'preset',
  },
  {
    id: 'patna-br',
    name: 'Patna',
    district: 'Patna',
    state: 'Bihar',
    country: 'India',
    latitude: 25.5941,
    longitude: 85.1376,
    source: 'preset',
  },
  {
    id: 'mumbai-mh',
    name: 'Mumbai',
    district: 'Mumbai',
    state: 'Maharashtra',
    country: 'India',
    latitude: 19.076,
    longitude: 72.8777,
    source: 'preset',
  },
];

export const IMD_API_REFERENCE_URL = 'https://api.imd.gov.in/public/api_reference.html';

export const IMD_SERVER_CONFIG_GUIDE =
  'To enable official IMD district alerts, register at api.imd.gov.in, whitelist your server static IP, and set IMD_API_KEY and IMD_BEARER_TOKEN on the server (Settings > Secrets).';

export function validateCoordinates(
  latRaw: unknown,
  lonRaw: unknown,
): { valid: true; latitude: number; longitude: number } | { valid: false; error: string } {
  const latitude = typeof latRaw === 'number' ? latRaw : Number(latRaw);
  const longitude = typeof lonRaw === 'number' ? lonRaw : Number(lonRaw);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return { valid: false, error: 'Invalid latitude or longitude coordinates.' };
  }

  return {
    valid: true,
    latitude: Number(latitude.toFixed(5)),
    longitude: Number(longitude.toFixed(5)),
  };
}

export function describeWmoWeatherCode(code: number): string {
  switch (code) {
    case 0:
      return 'Clear sky';
    case 1:
      return 'Mainly clear';
    case 2:
      return 'Partly cloudy';
    case 3:
      return 'Overcast';
    case 45:
      return 'Fog';
    case 48:
      return 'Depositing rime fog';
    case 51:
      return 'Light drizzle';
    case 53:
      return 'Moderate drizzle';
    case 55:
      return 'Dense drizzle';
    case 56:
    case 57:
      return 'Freezing drizzle';
    case 61:
      return 'Slight rain';
    case 63:
      return 'Moderate rain';
    case 65:
      return 'Heavy rain';
    case 66:
    case 67:
      return 'Freezing rain';
    case 71:
    case 73:
    case 75:
    case 77:
      return 'Snowfall';
    case 80:
      return 'Slight rain showers';
    case 81:
      return 'Moderate rain showers';
    case 82:
      return 'Violent rain showers';
    case 85:
    case 86:
      return 'Snow showers';
    case 95:
      return 'Thunderstorm';
    case 96:
    case 99:
      return 'Thunderstorm with hail';
    default:
      return `Weather code ${code}`;
  }
}

export function formatWindDirection(degrees: number): string {
  if (!Number.isFinite(degrees)) return 'N/A';
  const normalized = ((degrees % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(normalized / 45) % 8;
  return `${dirs[index]} (${Math.round(normalized)}°)`;
}

function formatHourLabel(isoLocal: string): string {
  const timePart = isoLocal.split('T')[1] || isoLocal;
  const [hhStr, mmStr] = timePart.split(':');
  const hh = Number(hhStr);
  const mm = mmStr || '00';
  if (!Number.isFinite(hh)) return isoLocal;
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${mm} ${period}`;
}

function formatDayLabel(dateStr: string, index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function normalizeOpenMeteoResponse(
  raw: unknown,
  location: WeatherLocation,
  fetchedAtIso: string,
): LiveWeatherData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Open-Meteo returned an invalid payload.');
  }

  const data = raw as {
    timezone?: string;
    current?: {
      time?: string;
      temperature_2m?: number;
      relative_humidity_2m?: number;
      apparent_temperature?: number;
      precipitation?: number;
      rain?: number;
      weather_code?: number;
      wind_speed_10m?: number;
      wind_direction_10m?: number;
    };
    hourly?: {
      time?: string[];
      temperature_2m?: number[];
      precipitation_probability?: Array<number | null>;
      precipitation?: number[];
      weather_code?: number[];
    };
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_sum?: number[];
      precipitation_probability_max?: Array<number | null>;
      wind_speed_10m_max?: number[];
    };
  };

  if (!data.current || typeof data.current.temperature_2m !== 'number') {
    throw new Error('Open-Meteo response missing current temperature readings.');
  }

  const obsTime = data.current.time || fetchedAtIso;
  const obsHourPrefix = obsTime.slice(0, 13);

  const hourlyTimes = Array.isArray(data.hourly?.time) ? data.hourly.time : [];
  let startHourIdx = hourlyTimes.findIndex((t) => t.slice(0, 13) >= obsHourPrefix);
  if (startHourIdx < 0) startHourIdx = 0;

  const hourlyToday: HourlyForecastPoint[] = [];
  for (let i = startHourIdx; i < Math.min(hourlyTimes.length, startHourIdx + 12); i++) {
    const code = Number(data.hourly?.weather_code?.[i] ?? 0);
    hourlyToday.push({
      time: hourlyTimes[i],
      label: formatHourLabel(hourlyTimes[i]),
      temperatureC: Number(data.hourly?.temperature_2m?.[i] ?? 0),
      precipitationMm: Number(data.hourly?.precipitation?.[i] ?? 0),
      precipitationProbability:
        typeof data.hourly?.precipitation_probability?.[i] === 'number'
          ? Number(data.hourly.precipitation_probability[i])
          : null,
      weatherCode: code,
      condition: describeWmoWeatherCode(code),
    });
  }

  const dailyTimes = Array.isArray(data.daily?.time) ? data.daily.time : [];
  const daily7Days: DailyForecastPoint[] = dailyTimes.slice(0, 7).map((date, i) => {
    const code = Number(data.daily?.weather_code?.[i] ?? 0);
    return {
      date,
      dayLabel: formatDayLabel(date, i),
      tempMaxC: Number(data.daily?.temperature_2m_max?.[i] ?? 0),
      tempMinC: Number(data.daily?.temperature_2m_min?.[i] ?? 0),
      precipitationMm: Number(data.daily?.precipitation_sum?.[i] ?? 0),
      precipitationProbabilityMax:
        typeof data.daily?.precipitation_probability_max?.[i] === 'number'
          ? Number(data.daily.precipitation_probability_max[i])
          : null,
      windSpeedMaxKmh: Number(data.daily?.wind_speed_10m_max?.[i] ?? 0),
      weatherCode: code,
      condition: describeWmoWeatherCode(code),
    };
  });

  const currentCode = Number(data.current.weather_code ?? 0);
  const windDeg = Number(data.current.wind_direction_10m ?? 0);

  return {
    location,
    source: 'Open-Meteo Forecast Model',
    observationTime: obsTime,
    fetchedAt: fetchedAtIso,
    timezone: data.timezone || 'Asia/Kolkata',
    current: {
      temperatureC: Number(data.current.temperature_2m),
      apparentTemperatureC: Number(data.current.apparent_temperature ?? data.current.temperature_2m),
      humidityPercent: Number(data.current.relative_humidity_2m ?? 0),
      precipitationMm: Number(data.current.precipitation ?? 0),
      rainMm: Number(data.current.rain ?? 0),
      windSpeedKmh: Number(data.current.wind_speed_10m ?? 0),
      windDirectionDeg: windDeg,
      windDirectionLabel: formatWindDirection(windDeg),
      weatherCode: currentCode,
      condition: describeWmoWeatherCode(currentCode),
    },
    hourlyToday,
    daily7Days,
  };
}

export function isWeatherDataStale(
  fetchedAtIso: string | null | undefined,
  nowMs = Date.now(),
  maxAgeMs = 15 * 60 * 1000,
): boolean {
  if (!fetchedAtIso) return true;
  const ts = Date.parse(fetchedAtIso);
  if (!Number.isFinite(ts)) return true;
  return nowMs - ts > maxAgeMs;
}

export const IMD_WARNING_CODE_LABELS: Record<string, string> = {
  '1': 'No Warning',
  '2': 'Heavy Rain',
  '3': 'Heavy Snow',
  '4': 'Thunderstorm & Lightning, Squall',
  '5': 'Hailstorm',
  '6': 'Dust Storm',
  '7': 'Dust Raising Winds',
  '8': 'Strong Surface Winds',
  '9': 'Heat Wave',
  '10': 'Hot Day',
  '11': 'Warm Night',
  '12': 'Cold Wave',
  '13': 'Cold Day',
  '14': 'Ground Frost',
  '15': 'Fog',
  '16': 'Very Heavy Rain',
  '17': 'Extremely Heavy Rain',
};

export function mapImdWarningColor(colorCode: string | number | undefined): ImdSeverityLevel {
  switch (String(colorCode ?? '').trim()) {
    case '1':
      return 'Red';
    case '2':
      return 'Orange';
    case '3':
      return 'Yellow';
    case '4':
      return 'Green';
    default:
      return 'Unknown';
  }
}

export function mapImdNowcastColor(colorCode: string | number | undefined): ImdSeverityLevel {
  switch (String(colorCode ?? '').trim()) {
    case '1':
      return 'Green';
    case '2':
      return 'Yellow';
    case '3':
      return 'Orange';
    case '4':
      return 'Red';
    default:
      return 'Unknown';
  }
}

export function normalizeDistrictKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bdistrict\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

export function decodeImdWarningCodes(codeCsv: string | undefined): string[] {
  if (!codeCsv) return [];
  return String(codeCsv)
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => IMD_WARNING_CODE_LABELS[c] || `Code ${c}`);
}

export function parseImdApiRecords(
  districtWarningsRaw: unknown,
  districtNowcastsRaw: unknown,
  targetDistrict: string,
  fetchedAtIso: string,
): ImdWarningStatus {
  const targetKey = normalizeDistrictKey(targetDistrict);
  const warnings: ImdDistrictWarningItem[] = [];

  if (Array.isArray(districtWarningsRaw)) {
    for (const row of districtWarningsRaw) {
      if (!row || typeof row !== 'object') continue;
      const rec = row as Record<string, string | number | undefined>;
      const rowDistrict = String(rec.District ?? '');
      if (!rowDistrict || normalizeDistrictKey(rowDistrict) !== targetKey) continue;

      const codes = decodeImdWarningCodes(rec.Day_1 !== undefined ? String(rec.Day_1) : undefined);
      const severity = mapImdWarningColor(rec.Day1_Color);
      const issueDate = String(rec.Date ?? '').trim();
      const issueUtc = String(rec.UTC ?? '').trim();
      warnings.push({
        kind: 'district_warning',
        district: rowDistrict,
        severity,
        issueTime: [issueDate, issueUtc ? `${issueUtc} UTC` : ''].filter(Boolean).join(' '),
        validUpto: 'Day 1 District Outlook (24h)',
        message: codes.length > 0 ? codes.join(', ') : 'No active warning text returned.',
        codes,
      });
    }
  }

  if (Array.isArray(districtNowcastsRaw)) {
    for (const row of districtNowcastsRaw) {
      if (!row || typeof row !== 'object') continue;
      const rec = row as Record<string, string | number | undefined>;
      const rowDistrict = String(rec.Station ?? rec.District ?? '');
      if (!rowDistrict || normalizeDistrictKey(rowDistrict) !== targetKey) continue;

      const severity = mapImdNowcastColor(rec.color);
      const dateStr = String(rec.Date ?? '').trim();
      const toi = String(rec.toi ?? '').trim();
      const validUpto = String(rec.Vupto ?? '').trim();
      const message = String(rec.message ?? '').trim() || 'Nowcast observation issued.';

      warnings.push({
        kind: 'district_nowcast',
        district: rowDistrict,
        severity,
        issueTime: [dateStr, toi ? `${toi} IST` : ''].filter(Boolean).join(' '),
        validUpto: validUpto ? `Valid until ${validUpto} IST` : 'Short-range nowcast',
        message,
        codes: [],
      });
    }
  }

  return {
    status: 'ok',
    source: 'India Meteorological Department (api.imd.gov.in)',
    referenceUrl: IMD_API_REFERENCE_URL,
    district: targetDistrict,
    fetchedAt: fetchedAtIso,
    warnings,
    message:
      warnings.length > 0
        ? `${warnings.length} official IMD record(s) found for ${targetDistrict}.`
        : `No active IMD warnings or nowcasts listed for ${targetDistrict} in the current bulletin.`,
    configurationGuide: IMD_SERVER_CONFIG_GUIDE,
  };
}

export function isWeatherQuery(text: string): boolean {
  const q = text.toLowerCase();
  return (
    q.includes('mausam') ||
    q.includes('weather') ||
    q.includes('temperature') ||
    q.includes('temp') ||
    q.includes('forecast') ||
    q.includes('humidity') ||
    q.includes('wind') ||
    q.includes('hawa') ||
    q.includes('baarish') ||
    q.includes('barish') ||
    q.includes('rain') ||
    q.includes('garmi') ||
    q.includes('sardi') ||
    q.includes('thandi') ||
    q.includes('imd') ||
    q.includes('alert') ||
    q.includes('warning') ||
    q.includes('मौसम') ||
    q.includes('बारिश') ||
    q.includes('तापमान') ||
    q.includes('हवा') ||
    q.includes('चेतावनी') ||
    q.includes('आज का')
  );
}

export function formatWeatherContextForAI(
  location: WeatherLocation,
  weather: LiveWeatherData | null,
  imd: ImdWarningStatus | null,
  weatherError?: string | null,
): string {
  const lines: string[] = [
    `ACTIVE USER LOCATION: ${location.name}, ${location.district} district, ${location.state}, ${location.country} (lat ${location.latitude}, lon ${location.longitude}).`,
  ];

  if (weather) {
    const c = weather.current;
    const todayDaily = weather.daily7Days[0];
    const nextHours = weather.hourlyToday
      .slice(0, 6)
      .map(
        (h) =>
          `${h.label}: ${h.temperatureC}°C, ${h.condition}, rain ${h.precipitationMm} mm${h.precipitationProbability !== null ? ` (${h.precipitationProbability}% chance)` : ''}`,
      )
      .join(' | ');
    const nextDays = weather.daily7Days
      .slice(0, 7)
      .map(
        (d) =>
          `${d.dayLabel} (${d.date}): ${d.tempMinC}–${d.tempMaxC}°C, ${d.condition}, rain ${d.precipitationMm} mm${d.precipitationProbabilityMax !== null ? ` (${d.precipitationProbabilityMax}%)` : ''}, max wind ${d.windSpeedMaxKmh} km/h`,
      )
      .join(' | ');

    lines.push(
      `LIVE OPEN-METEO FORECAST DATA (connected and live, observation time ${weather.observationTime} ${weather.timezone}, fetched ${weather.fetchedAt}):`,
      `- Current: ${c.temperatureC}°C (feels like ${c.apparentTemperatureC}°C), condition: ${c.condition}, humidity: ${c.humidityPercent}%, precipitation: ${c.precipitationMm} mm, rain: ${c.rainMm} mm, wind: ${c.windSpeedKmh} km/h ${c.windDirectionLabel}.`,
      todayDaily
        ? `- Today summary: min ${todayDaily.tempMinC}°C / max ${todayDaily.tempMaxC}°C, total precipitation ${todayDaily.precipitationMm} mm, max wind ${todayDaily.windSpeedMaxKmh} km/h.`
        : '',
      nextHours ? `- Upcoming hours today: ${nextHours}` : '',
      nextDays ? `- 7-day forecast: ${nextDays}` : '',
    );
  } else {
    lines.push(
      `LIVE OPEN-METEO WEATHER STATUS: Unavailable right now (${weatherError || 'weather API could not be retrieved'}). Honestly inform the user that live weather data could not be retrieved right now and do NOT invent temperatures or forecasts.`,
    );
  }

  if (imd) {
    if (imd.status === 'ok') {
      if (imd.warnings.length > 0) {
        const formatted = imd.warnings
          .map(
            (w) =>
              `[${w.severity}] ${w.district} (${w.issueTime || 'time N/A'}, ${w.validUpto}): ${w.message}`,
          )
          .join(' | ');
        lines.push(`OFFICIAL IMD WARNINGS (${imd.source}): ${formatted}`);
      } else {
        lines.push(
          `OFFICIAL IMD WARNINGS (${imd.source}): Connected. ${imd.message}`,
        );
      }
    } else {
      lines.push(
        `OFFICIAL IMD WARNINGS (${imd.source}): NOT connected (${imd.message}). Do NOT fabricate any IMD alert; clearly distinguish Open-Meteo model forecasts from official IMD warnings.`,
      );
    }
  }

  return lines.filter(Boolean).join('\n');
}

export function formatLiveWeatherContextForAI(
  location: WeatherLocation,
  weather: LiveWeatherData | null,
  imd: ImdWarningStatus | null,
  weatherError?: string | null,
): string {
  const lines: string[] = [
    `ACTIVE LOCATION: ${location.name}, ${location.district} district, ${location.state}, ${location.country}.`,
  ];

  if (weather) {
    const c = weather.current;
    const today = weather.daily7Days[0];
    const tomorrow = weather.daily7Days[1];
    lines.push(
      `LIVE OPEN-METEO WEATHER (observation ${weather.observationTime} ${weather.timezone}): Current temperature ${c.temperatureC} degrees Celsius (feels like ${c.apparentTemperatureC} degrees Celsius), condition ${c.condition}, humidity ${c.humidityPercent} percent, precipitation ${c.precipitationMm} mm, rain ${c.rainMm} mm, wind ${c.windSpeedKmh} km per hour from ${c.windDirectionLabel}.`,
    );
    if (today) {
      lines.push(
        `Today outlook: minimum ${today.tempMinC} degrees Celsius, maximum ${today.tempMaxC} degrees Celsius, total rain ${today.precipitationMm} mm, max wind ${today.windSpeedMaxKmh} km per hour.`,
      );
    }
    if (tomorrow) {
      lines.push(
        `Tomorrow outlook: ${tomorrow.tempMinC} to ${tomorrow.tempMaxC} degrees Celsius, ${tomorrow.condition}, rain ${tomorrow.precipitationMm} mm.`,
      );
    }
  } else {
    lines.push(
      `LIVE WEATHER UNAVAILABLE: ${weatherError || 'Open-Meteo weather could not be retrieved right now'}. Inform the user honestly without inventing numbers.`,
    );
  }

  if (imd) {
    if (imd.status === 'ok') {
      if (imd.warnings.length > 0) {
        const summary = imd.warnings
          .map((w) => `${w.severity} alert for ${w.district}: ${w.message}`)
          .join('; ');
        lines.push(`OFFICIAL IMD WARNINGS: ${summary}.`);
      } else {
        lines.push(`OFFICIAL IMD WARNINGS: Connected, no active IMD warnings for ${location.district}.`);
      }
    } else {
      lines.push(
        `OFFICIAL IMD WARNINGS: Not connected (${imd.message}). Do not invent any IMD warning; distinguish Open-Meteo model forecast from official IMD alerts.`,
      );
    }
  }

  return lines.join('\n');
}

export type WeatherVisualKind =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'rain'
  | 'storm';

export function getWeatherVisualKind(weatherCode: number): WeatherVisualKind {
  if (weatherCode >= 95) return 'storm';
  if (
    (weatherCode >= 51 && weatherCode <= 67) ||
    (weatherCode >= 80 && weatherCode <= 82)
  ) {
    return 'rain';
  }
  if (weatherCode === 45 || weatherCode === 48) return 'fog';
  if (weatherCode === 3) return 'cloudy';
  if (weatherCode === 1 || weatherCode === 2) return 'partly_cloudy';
  return 'clear';
}

export type HazardRiskLevel = 'normal' | 'advisory' | 'watch' | 'severe';

export interface LocalHazardRisk {
  level: HazardRiskLevel;
  badgeText: string;
  headline: string;
  summary: string;
  recommendedTopic: HazardCategory;
  briefingPrompt: string;
  factors: string[];
}

export function assessLocalHazardRisk(
  location: WeatherLocation,
  weather: LiveWeatherData | null,
  imd: ImdWarningStatus | null,
): LocalHazardRisk {
  const factors: string[] = [];

  if (imd?.status === 'ok' && imd.warnings.length > 0) {
    const hasRed = imd.warnings.some((w) => w.severity === 'Red');
    const hasOrange = imd.warnings.some((w) => w.severity === 'Orange');
    const topWarning = imd.warnings[0];
    factors.push(`IMD ${topWarning.severity}: ${topWarning.message}`);

    if (hasRed || hasOrange) {
      return {
        level: hasRed ? 'severe' : 'watch',
        badgeText: hasRed ? 'Severe IMD Alert' : 'IMD Watch Alert',
        headline: `${topWarning.severity} official warning active for ${location.district}`,
        summary: topWarning.message,
        recommendedTopic: 'rain_storm',
        briefingPrompt: `${location.name} (${location.district}) mein abhi official IMD ${topWarning.severity} warning (${topWarning.message}) active hai. Mujhe turant kya safety steps aur emergency tayari rakhni chahiye?`,
        factors,
      };
    }
  }

  if (!weather) {
    return {
      level: 'normal',
      badgeText: 'Awaiting Data',
      headline: `Waiting for live weather data in ${location.name}`,
      summary: 'Connect or refresh live weather to compute real-time local hazard checks.',
      recommendedTopic: 'weather',
      briefingPrompt: `${location.name} ke liye emergency safety checklist batayein.`,
      factors,
    };
  }

  const c = weather.current;
  const next6Hours = weather.hourlyToday.slice(0, 6);
  const peakHourlyRainMm = next6Hours.reduce(
    (max, h) => Math.max(max, h.precipitationMm),
    0,
  );
  const peakHourlyProb = next6Hours.reduce(
    (max, h) => Math.max(max, h.precipitationProbability ?? 0),
    0,
  );
  const todayMaxWind = weather.daily7Days[0]?.windSpeedMaxKmh ?? c.windSpeedKmh;

  factors.push(`${c.temperatureC.toFixed(1)}°C (feels ${c.apparentTemperatureC.toFixed(1)}°C)`);
  factors.push(`${c.precipitationMm.toFixed(1)} mm rain`);
  factors.push(`${c.windSpeedKmh.toFixed(1)} km/h ${c.windDirectionLabel}`);

  if (c.weatherCode >= 95 || c.windSpeedKmh >= 50 || todayMaxWind >= 55 || c.precipitationMm >= 25) {
    return {
      level: 'severe',
      badgeText: 'High Weather Risk',
      headline: `Severe weather hazard detected near ${location.name}`,
      summary: `${c.condition} with ${c.windSpeedKmh.toFixed(0)} km/h winds and ${c.precipitationMm.toFixed(1)} mm rain. Stay indoors away from trees and power lines.`,
      recommendedTopic: c.precipitationMm >= 25 ? 'flood' : 'rain_storm',
      briefingPrompt: `${location.name} mein abhi ${c.condition}, ${c.windSpeedKmh.toFixed(1)} km/h hawa aur ${c.precipitationMm.toFixed(1)} mm baarish hai. Turant safety steps aur emergency planning batayein.`,
      factors,
    };
  }

  if (
    c.precipitationMm >= 8 ||
    peakHourlyRainMm >= 6 ||
    peakHourlyProb >= 70 ||
    c.windSpeedKmh >= 32 ||
    todayMaxWind >= 38
  ) {
    return {
      level: 'watch',
      badgeText: 'Rain / Wind Watch',
      headline: `Wet or gusty conditions expected in ${location.name}`,
      summary: `Upcoming hours show up to ${peakHourlyRainMm.toFixed(1)} mm/hr rain (${peakHourlyProb}% chance) and gusts near ${Math.max(c.windSpeedKmh, todayMaxWind).toFixed(0)} km/h.`,
      recommendedTopic: 'rain_storm',
      briefingPrompt: `${location.name} mein aane wale ghanton mein baarish (${peakHourlyProb}% chance) aur tez hawa ka chance hai. Kya precautions rakhein?`,
      factors,
    };
  }

  if (c.temperatureC >= 40 || c.apparentTemperatureC >= 42) {
    return {
      level: 'advisory',
      badgeText: 'Heat Advisory',
      headline: `High heat stress conditions in ${location.name}`,
      summary: `Temperature ${c.temperatureC.toFixed(1)}°C (feels like ${c.apparentTemperatureC.toFixed(1)}°C). Avoid peak afternoon sun and hydrate often.`,
      recommendedTopic: 'weather',
      briefingPrompt: `${location.name} mein ${c.temperatureC.toFixed(1)}°C garmi hai (feels like ${c.apparentTemperatureC.toFixed(1)}°C). Heatstroke se bachav ke practical steps batayein.`,
      factors,
    };
  }

  if (c.temperatureC <= 6 || c.weatherCode === 45 || c.weatherCode === 48) {
    const isFog = c.weatherCode === 45 || c.weatherCode === 48;
    return {
      level: 'advisory',
      badgeText: isFog ? 'Fog Visibility Advisory' : 'Cold Wave Advisory',
      headline: isFog
        ? `Fog & low visibility alert in ${location.name}`
        : `Cold weather advisory in ${location.name}`,
      summary: isFog
        ? `Current condition reports ${c.condition} at ${c.temperatureC.toFixed(1)}°C. Use fog lamps and drive slowly.`
        : `Temperature dropped to ${c.temperatureC.toFixed(1)}°C. Wear layered warm clothing and protect vulnerable family members.`,
      recommendedTopic: 'weather',
      briefingPrompt: `${location.name} mein abhi ${c.condition} aur ${c.temperatureC.toFixed(1)}°C taapman hai. Travel aur health safety tips batayein.`,
      factors,
    };
  }

  return {
    level: 'normal',
    badgeText: 'Normal Conditions',
    headline: `No severe weather hazard detected in ${location.name}`,
    summary: `Live Open-Meteo readings show ${c.condition.toLowerCase()} at ${c.temperatureC.toFixed(1)}°C with ${c.humidityPercent}% humidity and low wind (${c.windSpeedKmh.toFixed(1)} km/h).`,
    recommendedTopic: 'weather',
    briefingPrompt: `${location.name} ke liye aaj ka weather briefing aur 7-day outlook summary batayein.`,
    factors,
  };
}

export interface SmartFollowUpPrompt {
  id: string;
  label: string;
  prompt: string;
}

export function getSmartFollowUpPrompts(
  location: WeatherLocation,
  weather: LiveWeatherData | null,
  risk: LocalHazardRisk | null,
  lastCategory?: HazardCategory,
  language: LanguageMode = 'auto',
): SmartFollowUpPrompt[] {
  const isEnglish = language === 'english';
  const isHindi = language === 'hindi';
  const city = location.name;

  const suggestions: SmartFollowUpPrompt[] = [];

  if (risk && (risk.level === 'severe' || risk.level === 'watch' || risk.level === 'advisory')) {
    suggestions.push({
      id: 'local-risk-brief',
      label: isEnglish ? `${city} Risk Brief` : isHindi ? `${city} जोखिम सलाह` : `${city} Risk Briefing`,
      prompt: risk.briefingPrompt,
    });
  }

  switch (lastCategory) {
    case 'flood':
      suggestions.push(
        {
          id: 'flood-bag',
          label: isEnglish ? 'Emergency Go-Bag' : isHindi ? 'आपातकालीन बैग' : 'Emergency Go-Bag Kit',
          prompt: isEnglish
            ? 'What essential items should I pack in an emergency flood evacuation kit?'
            : 'Flood evacuation ke liye emergency go-bag mein kya zaroori samaan rakhna chahiye?',
        },
        {
          id: 'flood-electric',
          label: isEnglish ? 'Power & Water Safety' : isHindi ? 'बिजली व पानी सुरक्षा' : 'Bijli & Water Safety',
          prompt: isEnglish
            ? 'How do I stay safe from electrical hazards and contaminated water during flooding?'
            : 'Baadh mein bijli ke khatre aur saaf peene ke paani ki suraksha kaise karein?',
        },
      );
      break;
    case 'earthquake':
      suggestions.push(
        {
          id: 'aftershock',
          label: isEnglish ? 'Aftershock Checklist' : isHindi ? 'आफ्टरशॉक सुरक्षा' : 'Aftershock Safety',
          prompt: isEnglish
            ? 'What should we inspect after an earthquake before re-entering our home?'
            : 'Bhukamp ke baad aftershocks aur ghar ke andar jaane se pehle kya check karein?',
        },
        {
          id: 'family-plan',
          label: isEnglish ? 'Family Contact Plan' : isHindi ? 'परिवार सुरक्षा योजना' : 'Family Emergency Plan',
          prompt: isEnglish
            ? 'How should a family prepare an emergency communication and meeting plan?'
            : 'Parivar ke liye quick emergency contact aur meeting plan kaise banayein?',
        },
      );
      break;
    case 'fire':
      suggestions.push(
        {
          id: 'smoke-escape',
          label: isEnglish ? 'Smoke Escape Steps' : isHindi ? 'धुएं से बचाव' : 'Smoke Escape Steps',
          prompt: isEnglish
            ? 'What if smoke blocks the main exit during a building fire?'
            : 'Agar aag ke dauran dhuein se main raasta band ho jaaye toh kya karein?',
        },
        {
          id: 'burn-firstaid',
          label: isEnglish ? 'First Aid & 101' : isHindi ? 'प्राथमिक उपचार' : 'Burn First Aid',
          prompt: isEnglish
            ? 'What basic first aid should be given for minor burns or smoke inhalation while waiting for 108?'
            : '108 ambulance aane tak halka jalne ya dhuein ke asar par kya first aid dein?',
        },
      );
      break;
    case 'weather':
    case 'rain_storm':
      suggestions.push(
        {
          id: 'week-outlook',
          label: isEnglish ? `7-Day Rain & Temp (${city})` : isHindi ? `7-दिन मौसम (${city})` : `7-Day Outlook (${city})`,
          prompt: isEnglish
            ? `Summarize the 7-day temperature and rain risk for ${city} and suggest outdoor precautions.`
            : `${city} ke aane wale 7 dino mein taapman, fog ya baarish ka kya haal rahega?`,
        },
        {
          id: 'evening-weather',
          label: isEnglish ? 'Tonight Conditions' : isHindi ? 'आज रात का मौसम' : 'Aaj Raat ka Mausam',
          prompt: isEnglish
            ? `What are tonight's temperature and wind conditions in ${city}?`
            : `${city} mein aaj shaam aur raat ko taapman aur hawa kaisi rahegi?`,
        },
      );
      break;
    default:
      suggestions.push(
        {
          id: 'city-weather-now',
          label: isEnglish ? `${city} Live Weather` : isHindi ? `${city} का मौसम` : `${city} Live Mausam`,
          prompt: isEnglish
            ? `How is the live weather and forecast in ${city} today?`
            : `${city} mein aaj ka mausam kaisa hai aur aage kya forecast hai?`,
        },
        {
          id: 'kit-72h',
          label: isEnglish ? '72-Hour Safety Kit' : isHindi ? '72-घंटे सुरक्षा किट' : '72-Hour Safety Kit',
          prompt: isEnglish
            ? 'List a practical 72-hour household disaster preparedness kit for India.'
            : 'Ghar mein 72-hour disaster emergency safety kit kaise taiyaar karein?',
        },
      );
      break;
  }

  if (weather && suggestions.length < 3) {
    suggestions.push({
      id: 'travel-advisory',
      label: isEnglish ? `Travel Safety (${city})` : isHindi ? 'यात्रा सावधानी' : 'Travel Precautions',
      prompt: isEnglish
        ? `Based on ${city}'s current weather (${weather.current.condition}, ${weather.current.temperatureC}°C), is there any travel or outdoor precaution?`
        : `${city} ke abhi ke mausam (${weather.current.condition}, ${weather.current.temperatureC}°C) ke hisaab se travel ya bahar jaane mein kya savdhani rakhein?`,
    });
  }

  return suggestions.slice(0, 3);
}

export function buildLiveWeatherFallbackReply(
  location: WeatherLocation,
  weather: LiveWeatherData | null,
  imd: ImdWarningStatus | null,
  language: LanguageMode = 'auto',
): string | null {
  if (!weather) return null;
  const c = weather.current;
  const today = weather.daily7Days[0];
  const imdLine =
    imd?.status === 'ok'
      ? imd.warnings.length > 0
        ? `IMD Alerts: ${imd.warnings.map((w) => `${w.severity} (${w.message})`).join(', ')}`
        : `IMD: No active warnings for ${location.district}`
      : 'IMD: Official IMD district alerts require server IMD credentials.';

  if (language === 'english') {
    return [
      `Live Weather Report for ${location.name}, ${location.state} (Open-Meteo, ${weather.observationTime}):`,
      `1. Temperature: ${c.temperatureC.toFixed(1)} °C (Feels like ${c.apparentTemperatureC.toFixed(1)} °C) · ${c.condition}`,
      `2. Humidity & Rain: ${c.humidityPercent}% humidity · ${c.precipitationMm.toFixed(1)} mm precipitation`,
      `3. Wind: ${c.windSpeedKmh.toFixed(1)} km/h ${c.windDirectionLabel}`,
      today
        ? `4. Today Range: ${today.tempMinC.toFixed(0)}–${today.tempMaxC.toFixed(0)} °C · Max wind ${today.windSpeedMaxKmh.toFixed(0)} km/h`
        : '',
      `5. ${imdLine}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `${location.name}, ${location.state} ka Live Mausam (Open-Meteo, ${weather.observationTime}):`,
    `1. Temperature: ${c.temperatureC.toFixed(1)} °C (Feels like ${c.apparentTemperatureC.toFixed(1)} °C) · ${c.condition}`,
    `2. Humidity & Baarish: ${c.humidityPercent}% humidity · ${c.precipitationMm.toFixed(1)} mm rain`,
    `3. Hawa (Wind): ${c.windSpeedKmh.toFixed(1)} km/h ${c.windDirectionLabel}`,
    today
      ? `4. Aaj ka Range: Min ${today.tempMinC.toFixed(0)} °C / Max ${today.tempMaxC.toFixed(0)} °C`
      : '',
    `5. ${imdLine}`,
  ]
    .filter(Boolean)
    .join('\n');
}

