import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GOMTI_STATION,
  INDIAN_RIVER_STATIONS,
  buildLiveRiverFallbackReply,
  formatRiverContextForAI,
  getDefaultRiverForLocation,
  isRiverQuery,
  normalizeFloodApiResponse,
  resolveRiverStationForQuery,
} from './riverLogic';
import { DEFAULT_LOCATION } from './weatherLogic';

test('resolveRiverStationForQuery resolves Gomti stretches and major Indian rivers', () => {
  assert.equal(resolveRiverStationForQuery('Gomti river ka live water level batao')?.id, 'gomti-lucknow');
  assert.equal(resolveRiverStationForQuery('Sitapur mein Gomti nadi ka flow')?.id, 'gomti-sitapur');
  assert.equal(resolveRiverStationForQuery('Sultanpur gomti river status')?.id, 'gomti-sultanpur');
  assert.equal(resolveRiverStationForQuery('Yamuna Delhi water level')?.id, 'yamuna-delhi');
  assert.equal(resolveRiverStationForQuery('Ganga Varanasi discharge')?.id, 'ganga-varanasi');
  assert.equal(resolveRiverStationForQuery('Ayodhya Saryu nadi')?.id, 'saryu-ayodhya');
  assert.equal(resolveRiverStationForQuery('What is photosynthesis?'), null);
});

test('isRiverQuery detects river and water-level queries across languages', () => {
  assert.equal(isRiverQuery('Gomti river ka live water level kya hai?'), true);
  assert.equal(isRiverQuery('गोमती नदी का जल स्तर बताओ'), true);
  assert.equal(isRiverQuery('Yamuna nadi ka discharge kitna hai'), true);
  assert.equal(isRiverQuery('Who won yesterday match?'), false);
});

test('getDefaultRiverForLocation picks Gomti Sitapur for Sitapur default city and falls back cleanly', () => {
  const sitapurRiver = getDefaultRiverForLocation(DEFAULT_LOCATION);
  assert.equal(sitapurRiver.id, 'gomti-sitapur');

  const customRiver = getDefaultRiverForLocation({
    id: 'jaipur-rj',
    name: 'Jaipur',
    district: 'Jaipur',
    state: 'Rajasthan',
    country: 'India',
    latitude: 26.9124,
    longitude: 75.7873,
  });
  assert.equal(customRiver.id, 'local-jaipur-rj');
  assert.equal(customRiver.latitude, 26.9124);
});

test('normalizeFloodApiResponse computes live discharge, trend, peak, and flood status', () => {
  const mockPayload = {
    latitude: 26.825005,
    longitude: 81.025024,
    daily: {
      time: [
        '2026-11-28',
        '2026-11-29',
        '2026-11-30',
        '2026-12-01',
        '2026-12-02',
        '2026-12-03',
      ],
      river_discharge: [30.0, 32.0, 34.0, 48.5, 55.2, 52.0],
      river_discharge_max: [30.5, 32.4, 34.8, 49.0, 56.1, 53.0],
      river_discharge_min: [29.5, 31.6, 33.1, 47.9, 54.0, 51.0],
      river_discharge_median: [30.0, 32.0, 34.0, 48.5, 55.2, 52.0],
      river_discharge_p75: [30.2, 32.1, 34.3, 48.8, 55.6, 52.4],
    },
  };

  const normalized = normalizeFloodApiResponse(
    mockPayload,
    DEFAULT_GOMTI_STATION,
    '2026-12-01T04:00:00.000Z',
  );

  assert.equal(normalized.todayDate, '2026-12-01');
  assert.equal(normalized.currentDischargeM3s, 48.5);
  assert.equal(normalized.yesterdayDischargeM3s, 34.0);
  assert.equal(normalized.forecastPeakM3s, 55.2);
  assert.equal(normalized.forecastPeakDate, '2026-12-02');
  assert.equal(normalized.trend, 'rising');
  assert.equal(normalized.statusLevel, 'normal');
  assert.equal(normalized.statusLabel, 'Normal Flow');

  const highFloodStation = INDIAN_RIVER_STATIONS.find((s) => s.id === 'gomti-sitapur')!;
  const floodNormalized = normalizeFloodApiResponse(
    {
      daily: {
        time: ['2026-11-30', '2026-12-01', '2026-12-02'],
        river_discharge: [200, 260, 290],
      },
    },
    highFloodStation,
    '2026-12-01T04:00:00.000Z',
  );
  assert.equal(floodNormalized.statusLevel, 'flood_watch');
  assert.equal(floodNormalized.statusLabel, 'Flood Watch');

  const aiCtx = formatRiverContextForAI([normalized]);
  assert.match(aiCtx, /48\.5 m3\/s/);
  assert.match(aiCtx, /Gomti River/);
});
