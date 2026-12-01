import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCATION,
  describeWmoWeatherCode,
  formatWeatherContextForAI,
  formatWindDirection,
  isWeatherDataStale,
  isWeatherQuery,
  mapImdNowcastColor,
  mapImdWarningColor,
  normalizeDistrictKey,
  normalizeOpenMeteoResponse,
  parseImdApiRecords,
  validateCoordinates,
} from './weatherLogic';

test('DEFAULT_LOCATION is Sitapur, Uttar Pradesh, India', () => {
  assert.equal(DEFAULT_LOCATION.name, 'Sitapur');
  assert.equal(DEFAULT_LOCATION.district, 'Sitapur');
  assert.equal(DEFAULT_LOCATION.state, 'Uttar Pradesh');
  assert.equal(DEFAULT_LOCATION.country, 'India');
});

test('validateCoordinates accepts valid lat/lon and rejects out-of-range or NaN values', () => {
  const ok = validateCoordinates('27.56192', '80.68265');
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.latitude, 27.56192);
    assert.equal(ok.longitude, 80.68265);
  }

  assert.equal(validateCoordinates(95, 80).valid, false);
  assert.equal(validateCoordinates(27, -200).valid, false);
  assert.equal(validateCoordinates('abc', 80).valid, false);
});

test('describeWmoWeatherCode and formatWindDirection map WMO codes and compass angles', () => {
  assert.equal(describeWmoWeatherCode(0), 'Clear sky');
  assert.equal(describeWmoWeatherCode(65), 'Heavy rain');
  assert.equal(describeWmoWeatherCode(95), 'Thunderstorm');
  assert.equal(formatWindDirection(0), 'N (0°)');
  assert.equal(formatWindDirection(302), 'NW (302°)');
  assert.equal(formatWindDirection(90), 'E (90°)');
});

test('normalizeOpenMeteoResponse extracts current weather, upcoming hourly slots, and 7-day forecast', () => {
  const sampleRaw = {
    timezone: 'Asia/Kolkata',
    current: {
      time: '2026-11-26T11:15',
      temperature_2m: 22.9,
      relative_humidity_2m: 55,
      apparent_temperature: 23.5,
      precipitation: 0,
      rain: 0,
      weather_code: 0,
      wind_speed_10m: 4.0,
      wind_direction_10m: 302,
    },
    hourly: {
      time: ['2026-11-26T10:00', '2026-11-26T11:00', '2026-11-26T12:00', '2026-11-26T13:00'],
      temperature_2m: [21.0, 22.8, 24.1, 25.0],
      precipitation_probability: [0, 5, 10, 15],
      precipitation: [0, 0, 0.2, 0.4],
      weather_code: [0, 0, 2, 61],
    },
    daily: {
      time: [
        '2026-11-26',
        '2026-11-27',
        '2026-11-28',
        '2026-11-29',
        '2026-11-30',
        '2026-12-01',
        '2026-12-02',
      ],
      weather_code: [0, 1, 2, 3, 61, 63, 0],
      temperature_2m_max: [26, 25, 24, 24, 22, 21, 25],
      temperature_2m_min: [12, 11, 11, 12, 13, 12, 11],
      precipitation_sum: [0, 0, 0, 0, 4.5, 12.2, 0],
      precipitation_probability_max: [0, 5, 10, 15, 65, 80, 5],
      wind_speed_10m_max: [8, 9, 10, 11, 14, 18, 7],
    },
  };

  const normalized = normalizeOpenMeteoResponse(
    sampleRaw,
    DEFAULT_LOCATION,
    '2026-11-26T05:45:00.000Z',
  );

  assert.equal(normalized.current.temperatureC, 22.9);
  assert.equal(normalized.current.apparentTemperatureC, 23.5);
  assert.equal(normalized.current.humidityPercent, 55);
  assert.equal(normalized.current.windSpeedKmh, 4.0);
  assert.equal(normalized.current.windDirectionLabel, 'NW (302°)');
  assert.equal(normalized.current.condition, 'Clear sky');
  assert.equal(normalized.hourlyToday.length, 3);
  assert.equal(normalized.hourlyToday[0].time, '2026-11-26T11:00');
  assert.equal(normalized.daily7Days.length, 7);
  assert.equal(normalized.daily7Days[0].dayLabel, 'Today');
  assert.equal(normalized.daily7Days[4].precipitationMm, 4.5);
});

test('isWeatherDataStale flags old or missing timestamps accurately', () => {
  const now = Date.parse('2026-11-26T06:00:00.000Z');
  assert.equal(isWeatherDataStale('2026-11-26T05:55:00.000Z', now, 15 * 60 * 1000), false);
  assert.equal(isWeatherDataStale('2026-11-26T05:30:00.000Z', now, 15 * 60 * 1000), true);
  assert.equal(isWeatherDataStale(null, now), true);
});

test('parseImdApiRecords filters district warnings and nowcasts using official IMD color & warning codes', () => {
  assert.equal(normalizeDistrictKey('Sītāpur District'), 'sitapur');
  assert.equal(mapImdWarningColor('1'), 'Red');
  assert.equal(mapImdWarningColor('2'), 'Orange');
  assert.equal(mapImdNowcastColor('4'), 'Red');
  assert.equal(mapImdNowcastColor('1'), 'Green');

  const warningsRaw = [
    {
      District: 'SITAPUR',
      Date: '2026-11-26',
      UTC: '0600',
      Day_1: '4,8',
      Day1_Color: '2',
    },
    {
      District: 'LUCKNOW',
      Date: '2026-11-26',
      UTC: '0600',
      Day_1: '1',
      Day1_Color: '4',
    },
  ];
  const nowcastsRaw = [
    {
      Station: 'Sitapur',
      Date: '2026-11-26',
      toi: '1130',
      Vupto: '1430',
      color: '3',
      message: 'Moderate Thunderstorm with gusty wind 41-61 kmph',
    },
  ];

  const parsed = parseImdApiRecords(warningsRaw, nowcastsRaw, 'Sitapur', '2026-11-26T06:05:00Z');
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.warnings.length, 2);
  assert.equal(parsed.warnings[0].severity, 'Orange');
  assert.match(parsed.warnings[0].message, /Thunderstorm & Lightning/i);
  assert.equal(parsed.warnings[1].kind, 'district_nowcast');
  assert.equal(parsed.warnings[1].severity, 'Orange');
  assert.equal(parsed.warnings[1].validUpto, 'Valid until 1430 IST');
});

test('isWeatherQuery detects Hindi, Hinglish, and English weather questions', () => {
  assert.equal(isWeatherQuery('Aaj ka mausam kaisa hai?'), true);
  assert.equal(isWeatherQuery('आज मौसम कैसा रहेगा?'), true);
  assert.equal(isWeatherQuery('Will it rain in Lucknow today?'), true);
  assert.equal(isWeatherQuery('Earthquake safety steps'), false);
});

test('formatWeatherContextForAI preserves honest live availability and error reporting', () => {
  const errContext = formatWeatherContextForAI(DEFAULT_LOCATION, null, null, 'Upstream timeout');
  assert.match(errContext, /Sitapur/i);
  assert.match(errContext, /Upstream timeout/);
  assert.match(errContext, /could not be retrieved/i);
});

test('formatLiveWeatherContextForAI builds concise spoken weather context for Live Mode', async () => {
  const { formatLiveWeatherContextForAI } = await import('./weatherLogic');
  const sample = normalizeOpenMeteoResponse(
    {
      timezone: 'Asia/Kolkata',
      current: {
        time: '2026-11-26T11:30',
        temperature_2m: 23.2,
        relative_humidity_2m: 54,
        apparent_temperature: 23.8,
        precipitation: 0,
        rain: 0,
        weather_code: 0,
        wind_speed_10m: 4.4,
        wind_direction_10m: 310,
      },
      hourly: { time: [], temperature_2m: [], precipitation_probability: [], precipitation: [], weather_code: [] },
      daily: {
        time: ['2026-11-26'],
        weather_code: [0],
        temperature_2m_max: [24],
        temperature_2m_min: [13],
        precipitation_sum: [0],
        precipitation_probability_max: [0],
        wind_speed_10m_max: [8],
      },
    },
    DEFAULT_LOCATION,
    '2026-11-26T06:00:00Z',
  );
  const liveCtx = formatLiveWeatherContextForAI(DEFAULT_LOCATION, sample, null, null);
  assert.match(liveCtx, /Sitapur/);
  assert.match(liveCtx, /23\.2 degrees Celsius/);
  assert.doesNotMatch(liveCtx, /\|/);
});

test('getWeatherVisualKind maps WMO weather codes to visual categories', async () => {
  const { getWeatherVisualKind } = await import('./weatherLogic');
  assert.equal(getWeatherVisualKind(0), 'clear');
  assert.equal(getWeatherVisualKind(2), 'partly_cloudy');
  assert.equal(getWeatherVisualKind(3), 'cloudy');
  assert.equal(getWeatherVisualKind(45), 'fog');
  assert.equal(getWeatherVisualKind(63), 'rain');
  assert.equal(getWeatherVisualKind(95), 'storm');
});

test('assessLocalHazardRisk computes accurate risk levels from Open-Meteo metrics and IMD alerts', async () => {
  const { assessLocalHazardRisk, getSmartFollowUpPrompts } = await import('./weatherLogic');
  const clearWeather = normalizeOpenMeteoResponse(
    {
      timezone: 'Asia/Kolkata',
      current: {
        time: '2026-11-27T13:30',
        temperature_2m: 23.7,
        relative_humidity_2m: 55,
        apparent_temperature: 24.5,
        precipitation: 0,
        rain: 0,
        weather_code: 0,
        wind_speed_10m: 2.0,
        wind_direction_10m: 45,
      },
      hourly: { time: [], temperature_2m: [], precipitation_probability: [], precipitation: [], weather_code: [] },
      daily: {
        time: ['2026-11-27'],
        weather_code: [0],
        temperature_2m_max: [24],
        temperature_2m_min: [13],
        precipitation_sum: [0],
        precipitation_probability_max: [0],
        wind_speed_10m_max: [6],
      },
    },
    DEFAULT_LOCATION,
    '2026-11-27T08:00:00Z',
  );

  const normalRisk = assessLocalHazardRisk(DEFAULT_LOCATION, clearWeather, null);
  assert.equal(normalRisk.level, 'normal');
  assert.match(normalRisk.badgeText, /Normal/i);

  const stormWeather = {
    ...clearWeather,
    current: {
      ...clearWeather.current,
      weather_code: 95,
      weatherCode: 95,
      condition: 'Thunderstorm',
      windSpeedKmh: 58,
      precipitationMm: 18,
    },
  };
  const severeRisk = assessLocalHazardRisk(DEFAULT_LOCATION, stormWeather, null);
  assert.equal(severeRisk.level, 'severe');
  assert.match(severeRisk.headline, /Severe weather hazard/i);

  const redImd = parseImdApiRecords(
    [{ District: 'Sitapur', Date: '2026-11-27', UTC: '0600', Day_1: '16', Day1_Color: '1' }],
    [],
    'Sitapur',
    '2026-11-27T08:00:00Z',
  );
  const imdRisk = assessLocalHazardRisk(DEFAULT_LOCATION, clearWeather, redImd);
  assert.equal(imdRisk.level, 'severe');
  assert.match(imdRisk.badgeText, /IMD/i);

  const followUps = getSmartFollowUpPrompts(DEFAULT_LOCATION, clearWeather, severeRisk, 'flood', 'hinglish');
  assert.equal(followUps.length, 3);
  assert.equal(followUps[0].id, 'local-risk-brief');
});

