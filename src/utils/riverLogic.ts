import type { WeatherLocation } from './weatherLogic';

export type RiverFloodStatusLevel = 'normal' | 'elevated' | 'flood_watch' | 'high_alert';
export type RiverFlowTrend = 'rising' | 'steady' | 'falling';

export interface RiverStationPreset {
  id: string;
  riverName: string;
  stationLabel: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  /** Indicative seasonal discharge thresholds (m^3/s) for status classification */
  elevatedM3s: number;
  floodWatchM3s: number;
  highAlertM3s: number;
  aliases: string[];
}

export interface RiverDailyFlowPoint {
  date: string;
  label: string;
  dischargeM3s: number;
  maxM3s: number | null;
  minM3s: number | null;
  medianM3s: number | null;
  p75M3s: number | null;
  isForecast: boolean;
}

export interface LiveRiverData {
  station: RiverStationPreset;
  source: string;
  fetchedAt: string;
  todayDate: string;
  currentDischargeM3s: number;
  yesterdayDischargeM3s: number | null;
  forecastPeakM3s: number;
  forecastPeakDate: string;
  trend: RiverFlowTrend;
  trendDeltaPercent: number;
  statusLevel: RiverFloodStatusLevel;
  statusLabel: string;
  gridLatitude: number;
  gridLongitude: number;
  dailySeries: RiverDailyFlowPoint[];
  telemetryNote: string;
}

export const DEFAULT_RIVER_ID = 'gomti-lucknow';

export const INDIAN_RIVER_STATIONS: RiverStationPreset[] = [
  {
    id: 'gomti-lucknow',
    riverName: 'Gomti River',
    stationLabel: 'Lucknow (Gomti Barrage)',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    latitude: 26.825005,
    longitude: 81.025024,
    elevatedM3s: 160,
    floodWatchM3s: 420,
    highAlertM3s: 800,
    aliases: ['gomti', 'gomti river', 'gomti nadi', 'gomti barrage', 'gomti lucknow', 'lucknow river'],
  },
  {
    id: 'gomti-sitapur',
    riverName: 'Gomti River',
    stationLabel: 'Sitapur / Naimisharanya',
    city: 'Sitapur',
    state: 'Uttar Pradesh',
    latitude: 27.325005,
    longitude: 80.475006,
    elevatedM3s: 80,
    floodWatchM3s: 220,
    highAlertM3s: 450,
    aliases: ['gomti sitapur', 'sitapur river', 'neemsar', 'naimisharanya'],
  },
  {
    id: 'gomti-sultanpur',
    riverName: 'Gomti River',
    stationLabel: 'Sultanpur',
    city: 'Sultanpur',
    state: 'Uttar Pradesh',
    latitude: 26.275002,
    longitude: 82.07501,
    elevatedM3s: 240,
    floodWatchM3s: 550,
    highAlertM3s: 950,
    aliases: ['gomti sultanpur', 'sultanpur river'],
  },
  {
    id: 'gomti-jaunpur',
    riverName: 'Gomti River',
    stationLabel: 'Jaunpur',
    city: 'Jaunpur',
    state: 'Uttar Pradesh',
    latitude: 25.775002,
    longitude: 82.67502,
    elevatedM3s: 280,
    floodWatchM3s: 650,
    highAlertM3s: 1100,
    aliases: ['gomti jaunpur', 'jaunpur river'],
  },
  {
    id: 'ganga-varanasi',
    riverName: 'Ganga River',
    stationLabel: 'Varanasi (Kashi)',
    city: 'Varanasi',
    state: 'Uttar Pradesh',
    latitude: 25.325005,
    longitude: 83.025024,
    elevatedM3s: 5500,
    floodWatchM3s: 12000,
    highAlertM3s: 20000,
    aliases: ['ganga', 'ganges', 'ganga varanasi', 'varanasi river', 'kashi'],
  },
  {
    id: 'ganga-prayagraj',
    riverName: 'Ganga River',
    stationLabel: 'Prayagraj (Sangam)',
    city: 'Prayagraj',
    state: 'Uttar Pradesh',
    latitude: 25.375,
    longitude: 81.875,
    elevatedM3s: 5000,
    floodWatchM3s: 11000,
    highAlertM3s: 18500,
    aliases: ['ganga prayagraj', 'prayagraj', 'allahabad', 'sangam'],
  },
  {
    id: 'ganga-kanpur',
    riverName: 'Ganga River',
    stationLabel: 'Kanpur Barrage',
    city: 'Kanpur',
    state: 'Uttar Pradesh',
    latitude: 26.425003,
    longitude: 80.375,
    elevatedM3s: 2200,
    floodWatchM3s: 5500,
    highAlertM3s: 9500,
    aliases: ['ganga kanpur', 'kanpur river'],
  },
  {
    id: 'yamuna-delhi',
    riverName: 'Yamuna River',
    stationLabel: 'Delhi (Old Railway Bridge)',
    city: 'New Delhi',
    state: 'Delhi',
    latitude: 28.675003,
    longitude: 77.17502,
    elevatedM3s: 650,
    floodWatchM3s: 1500,
    highAlertM3s: 2600,
    aliases: ['yamuna', 'jamuna', 'yamuna delhi', 'delhi river'],
  },
  {
    id: 'saryu-ayodhya',
    riverName: 'Saryu / Ghaghara River',
    stationLabel: 'Ayodhya',
    city: 'Ayodhya',
    state: 'Uttar Pradesh',
    latitude: 26.775002,
    longitude: 82.225006,
    elevatedM3s: 3200,
    floodWatchM3s: 7000,
    highAlertM3s: 11500,
    aliases: ['saryu', 'sarayu', 'ghaghara', 'ghaghra', 'ayodhya river'],
  },
  {
    id: 'brahmaputra-guwahati',
    riverName: 'Brahmaputra River',
    stationLabel: 'Guwahati',
    city: 'Guwahati',
    state: 'Assam',
    latitude: 26.175003,
    longitude: 91.67502,
    elevatedM3s: 18000,
    floodWatchM3s: 32000,
    highAlertM3s: 45000,
    aliases: ['brahmaputra', 'guwahati river', 'assam river'],
  },
  {
    id: 'narmada-bharuch',
    riverName: 'Narmada River',
    stationLabel: 'Bharuch',
    city: 'Bharuch',
    state: 'Gujarat',
    latitude: 21.725006,
    longitude: 72.975006,
    elevatedM3s: 2500,
    floodWatchM3s: 6500,
    highAlertM3s: 12000,
    aliases: ['narmada', 'bharuch'],
  },
  {
    id: 'godavari-rajahmundry',
    riverName: 'Godavari River',
    stationLabel: 'Rajahmundry',
    city: 'Rajahmundry',
    state: 'Andhra Pradesh',
    latitude: 17.025002,
    longitude: 81.67502,
    elevatedM3s: 5500,
    floodWatchM3s: 15000,
    highAlertM3s: 26000,
    aliases: ['godavari', 'rajahmundry'],
  },
  {
    id: 'kaveri-trichy',
    riverName: 'Kaveri River',
    stationLabel: 'Tiruchirappalli',
    city: 'Tiruchirappalli',
    state: 'Tamil Nadu',
    latitude: 10.825005,
    longitude: 78.67502,
    elevatedM3s: 900,
    floodWatchM3s: 2400,
    highAlertM3s: 4500,
    aliases: ['kaveri', 'cauvery', 'trichy', 'tiruchirappalli'],
  },
];

export const DEFAULT_GOMTI_STATION = INDIAN_RIVER_STATIONS[0];

export function getRiverPresetById(id: string | null | undefined): RiverStationPreset | null {
  if (!id) return null;
  const clean = id.trim().toLowerCase();
  return INDIAN_RIVER_STATIONS.find((s) => s.id === clean) ?? null;
}

export function resolveRiverStationForQuery(query: string): RiverStationPreset | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  const exactId = getRiverPresetById(q);
  if (exactId) return exactId;

  // Specific Gomti stretches first before generic "gomti"
  if (q.includes('gomti') || q.includes('गोमती')) {
    if (q.includes('sitapur') || q.includes('neemsar') || q.includes('naimish') || q.includes('सीतापुर')) {
      return INDIAN_RIVER_STATIONS.find((s) => s.id === 'gomti-sitapur') ?? DEFAULT_GOMTI_STATION;
    }
    if (q.includes('sultanpur') || q.includes('सुल्तानपुर')) {
      return INDIAN_RIVER_STATIONS.find((s) => s.id === 'gomti-sultanpur') ?? DEFAULT_GOMTI_STATION;
    }
    if (q.includes('jaunpur') || q.includes('जौनपुर')) {
      return INDIAN_RIVER_STATIONS.find((s) => s.id === 'gomti-jaunpur') ?? DEFAULT_GOMTI_STATION;
    }
    return DEFAULT_GOMTI_STATION;
  }

  for (const station of INDIAN_RIVER_STATIONS) {
    if (
      station.aliases.some((alias) => q.includes(alias)) ||
      q.includes(station.city.toLowerCase())
    ) {
      return station;
    }
  }
  return null;
}

export function getDefaultRiverForLocation(location: WeatherLocation): RiverStationPreset {
  const byCity = resolveRiverStationForQuery(`${location.name} ${location.district}`);
  if (byCity) return byCity;

  return {
    id: `local-${location.id}`,
    riverName: `${location.name} Nearest River Grid`,
    stationLabel: `${location.name}, ${location.state}`,
    city: location.name,
    state: location.state,
    latitude: location.latitude,
    longitude: location.longitude,
    elevatedM3s: 150,
    floodWatchM3s: 450,
    highAlertM3s: 900,
    aliases: [location.name.toLowerCase()],
  };
}

export function isRiverQuery(text: string): boolean {
  const q = text.toLowerCase();
  return (
    q.includes('gomti') ||
    q.includes('गोमती') ||
    q.includes('river') ||
    q.includes('nadi') ||
    q.includes('नदी') ||
    q.includes('water level') ||
    q.includes('water lavel') ||
    q.includes('pani ka star') ||
    q.includes('paani ka star') ||
    q.includes('jal star') ||
    q.includes('jalstar') ||
    q.includes('जल स्तर') ||
    q.includes('जलस्तर') ||
    q.includes('discharge') ||
    q.includes('barrage') ||
    q.includes('dam ') ||
    q.includes('ganga') ||
    q.includes('गंगा') ||
    q.includes('yamuna') ||
    q.includes('यमुना') ||
    q.includes('saryu') ||
    q.includes('ghaghara') ||
    q.includes('brahmaputra') ||
    q.includes('narmada') ||
    q.includes('godavari') ||
    q.includes('kaveri') ||
    q.includes('cauvery')
  );
}

function getTodayIsoInIndia(nowMs = Date.now()): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(new Date(nowMs));
}

function formatRiverDayLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Today';
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function classifyRiverStatus(
  dischargeM3s: number,
  forecastPeakM3s: number,
  station: RiverStationPreset,
): { level: RiverFloodStatusLevel; label: string } {
  const effective = Math.max(dischargeM3s, forecastPeakM3s * 0.92);
  if (effective >= station.highAlertM3s) {
    return { level: 'high_alert', label: 'High Flood Alert' };
  }
  if (effective >= station.floodWatchM3s) {
    return { level: 'flood_watch', label: 'Flood Watch' };
  }
  if (effective >= station.elevatedM3s) {
    return { level: 'elevated', label: 'Elevated Flow' };
  }
  return { level: 'normal', label: 'Normal Flow' };
}

export function normalizeFloodApiResponse(
  raw: unknown,
  station: RiverStationPreset,
  fetchedAtIso: string,
): LiveRiverData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Open-Meteo Flood API returned an invalid payload.');
  }

  const data = raw as {
    latitude?: number;
    longitude?: number;
    daily?: {
      time?: string[];
      river_discharge?: Array<number | null>;
      river_discharge_max?: Array<number | null>;
      river_discharge_min?: Array<number | null>;
      river_discharge_median?: Array<number | null>;
      river_discharge_p75?: Array<number | null>;
    };
  };

  const times = Array.isArray(data.daily?.time) ? data.daily.time : [];
  const discharges = Array.isArray(data.daily?.river_discharge) ? data.daily.river_discharge : [];
  if (times.length === 0 || discharges.length === 0) {
    throw new Error('Open-Meteo Flood API response missing daily river discharge series.');
  }

  const fetchedMs = Date.parse(fetchedAtIso);
  const todayStr = getTodayIsoInIndia(Number.isFinite(fetchedMs) ? fetchedMs : Date.now());
  let todayIdx = times.findIndex((t) => t === todayStr);
  if (todayIdx < 0) {
    todayIdx = Math.min(3, times.length - 1);
  }

  const dailySeries: RiverDailyFlowPoint[] = times.map((date, idx) => {
    const val = discharges[idx];
    const dischargeM3s = typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(2)) : 0;
    const rawMax = data.daily?.river_discharge_max?.[idx];
    const rawMin = data.daily?.river_discharge_min?.[idx];
    const rawMed = data.daily?.river_discharge_median?.[idx];
    const rawP75 = data.daily?.river_discharge_p75?.[idx];
    return {
      date,
      label: formatRiverDayLabel(date, times[todayIdx] || todayStr),
      dischargeM3s,
      maxM3s: typeof rawMax === 'number' && Number.isFinite(rawMax) ? Number(rawMax.toFixed(2)) : null,
      minM3s: typeof rawMin === 'number' && Number.isFinite(rawMin) ? Number(rawMin.toFixed(2)) : null,
      medianM3s: typeof rawMed === 'number' && Number.isFinite(rawMed) ? Number(rawMed.toFixed(2)) : null,
      p75M3s: typeof rawP75 === 'number' && Number.isFinite(rawP75) ? Number(rawP75.toFixed(2)) : null,
      isForecast: idx > todayIdx,
    };
  });

  const currentPoint = dailySeries[todayIdx];
  const yesterdayPoint = todayIdx > 0 ? dailySeries[todayIdx - 1] : null;
  const baselinePoint = dailySeries[Math.max(0, todayIdx - 2)] ?? yesterdayPoint;

  const forwardPoints = dailySeries.slice(todayIdx);
  let forecastPeak = currentPoint;
  for (const pt of forwardPoints) {
    if (pt.dischargeM3s > forecastPeak.dischargeM3s) {
      forecastPeak = pt;
    }
  }

  const curVal = currentPoint.dischargeM3s;
  const baseVal = baselinePoint ? baselinePoint.dischargeM3s : curVal;
  const diff = curVal - baseVal;
  const deltaPercent =
    baseVal > 0 ? Number(((diff / baseVal) * 100).toFixed(1)) : 0;

  let trend: RiverFlowTrend = 'steady';
  const minSignificantDelta = Math.max(0.5, baseVal * 0.04);
  if (diff >= minSignificantDelta) {
    trend = 'rising';
  } else if (diff <= -minSignificantDelta) {
    trend = 'falling';
  }

  const status = classifyRiverStatus(curVal, forecastPeak.dischargeM3s, station);

  return {
    station,
    source: 'Open-Meteo GloFAS v4 Flood API',
    fetchedAt: fetchedAtIso,
    todayDate: currentPoint.date,
    currentDischargeM3s: curVal,
    yesterdayDischargeM3s: yesterdayPoint ? yesterdayPoint.dischargeM3s : null,
    forecastPeakM3s: forecastPeak.dischargeM3s,
    forecastPeakDate: forecastPeak.date,
    trend,
    trendDeltaPercent: deltaPercent,
    statusLevel: status.level,
    statusLabel: status.label,
    gridLatitude: typeof data.latitude === 'number' ? data.latitude : station.latitude,
    gridLongitude: typeof data.longitude === 'number' ? data.longitude : station.longitude,
    dailySeries,
    telemetryNote:
      'Live river flow/discharge (m3/s) and 7-day flood trend from GloFAS hydrological model. Official CWC physical gauge height in meters above MSL is checked via live search when available.',
  };
}

export function formatRiverContextForAI(
  rivers: LiveRiverData[],
  riverError?: string | null,
): string {
  if (rivers.length === 0) {
    return `LIVE RIVER & FLOOD TELEMETRY: Temporarily unavailable (${riverError || 'Open-Meteo Flood API unreachable'}). Check Google Search grounding or inform the user honestly without inventing river numbers.`;
  }

  const lines = [
    'LIVE RIVER & GOMTI FLOOD TELEMETRY (Connected live via Open-Meteo GloFAS v4 Flood API):',
  ];

  for (const r of rivers) {
    const forecastSummary = r.dailySeries
      .filter((d) => d.date >= r.todayDate)
      .slice(0, 5)
      .map((d) => `${d.label}: ${d.dischargeM3s} m3/s`)
      .join(' | ');

    lines.push(
      `- ${r.station.riverName} — ${r.station.stationLabel} (${r.station.city}, ${r.station.state}, GloFAS grid ${r.gridLatitude.toFixed(3)},${r.gridLongitude.toFixed(3)}):`,
      `  Current Discharge (${r.todayDate}): ${r.currentDischargeM3s} m3/s | Flood Status: ${r.statusLabel} | 3-Day Trend: ${r.trend} (${r.trendDeltaPercent >= 0 ? '+' : ''}${r.trendDeltaPercent}%) | 7-Day Peak: ${r.forecastPeakM3s} m3/s on ${r.forecastPeakDate}.`,
      `  Thresholds for this reach: Elevated >= ${r.station.elevatedM3s} m3/s, Flood Watch >= ${r.station.floodWatchM3s} m3/s, High Alert >= ${r.station.highAlertM3s} m3/s.`,
      forecastSummary ? `  5-Day Flow Outlook: ${forecastSummary}` : '',
    );
  }

  lines.push(
    'IMPORTANT METRIC DISTINCTION: These live numbers are hydrological river discharge in cubic meters per second (m3/s), NOT CWC physical gauge meters (m above MSL). State the live m3/s flow, trend, and flood watch status clearly; if the user asks for CWC meter gauge height, use Google Search results if available and never fabricate meter numbers.',
  );

  return lines.filter(Boolean).join('\n');
}

export function formatLiveRiverVoiceContext(rivers: LiveRiverData[]): string {
  if (rivers.length === 0) return '';
  return rivers
    .map(
      (r) =>
        `${r.station.riverName} at ${r.station.stationLabel}: live river discharge is ${r.currentDischargeM3s} cubic meters per second on ${r.todayDate}, status is ${r.statusLabel}, trend is ${r.trend}, 7-day peak ${r.forecastPeakM3s} cubic meters per second.`,
    )
    .join(' ');
}

export function buildLiveRiverFallbackReply(
  rivers: LiveRiverData[],
  language: 'auto' | 'hinglish' | 'hindi' | 'english' = 'auto',
): string | null {
  if (rivers.length === 0) return null;
  const primary = rivers[0];
  const s = primary.station;

  if (language === 'english') {
    const lines = [
      `Live ${s.riverName} Status (${s.stationLabel}, ${s.state}):`,
      `1. Current Discharge (${primary.todayDate}): ${primary.currentDischargeM3s.toFixed(2)} m3/s`,
      `2. Flood Watch Status: ${primary.statusLabel} (Watch threshold >= ${s.floodWatchM3s} m3/s)`,
      `3. 3-Day Trend: ${primary.trend} (${primary.trendDeltaPercent >= 0 ? '+' : ''}${primary.trendDeltaPercent}%)`,
      `4. 7-Day Forecast Peak: ${primary.forecastPeakM3s.toFixed(2)} m3/s on ${primary.forecastPeakDate}`,
      `Note: Live river flow telemetry (m3/s) is from Open-Meteo GloFAS v4. For CWC physical gauge meters or emergencies, dial 112.`,
    ];
    return lines.join('\n');
  }

  if (language === 'hindi') {
    return [
      `${s.riverName} लाइव जल प्रवाह रिपोर्ट (${s.stationLabel}, ${s.state}):`,
      `1. आज का लाइव डिस्चार्ज (${primary.todayDate}): ${primary.currentDischargeM3s.toFixed(2)} m3/s`,
      `2. बाढ़ स्थिति (Flood Status): ${primary.statusLabel} (चेतावनी स्तर >= ${s.floodWatchM3s} m3/s)`,
      `3. 3-दिन का ट्रेंड: ${primary.trend} (${primary.trendDeltaPercent >= 0 ? '+' : ''}${primary.trendDeltaPercent}%)`,
      `4. अगले 7 दिनों का अधिकतम अनुमान: ${primary.forecastPeakM3s.toFixed(2)} m3/s (${primary.forecastPeakDate})`,
      `नोट: यह लाइव नदी प्रवाह डेटा (m3/s) Open-Meteo GloFAS v4 से जुड़ा है। किसी भी आपात स्थिति में 112 पर कॉल करें।`,
    ].join('\n');
  }

  return [
    `${s.riverName} Live Water Flow Report (${s.stationLabel}, ${s.state}):`,
    `1. Aaj ka Live Discharge (${primary.todayDate}): ${primary.currentDischargeM3s.toFixed(2)} m3/s`,
    `2. Flood Status: ${primary.statusLabel} (Flood Watch >= ${s.floodWatchM3s} m3/s)`,
    `3. 3-Day Flow Trend: ${primary.trend} (${primary.trendDeltaPercent >= 0 ? '+' : ''}${primary.trendDeltaPercent}%)`,
    `4. 7-Day Forecast Peak: ${primary.forecastPeakM3s.toFixed(2)} m3/s (${primary.forecastPeakDate})`,
    `Note: Yeh live river discharge telemetry Open-Meteo GloFAS v4 se connected hai (meter gauge reading ke liye CWC bulletin dekhein). Emergency mein 112 call karein.`,
  ].join('\n');
}
