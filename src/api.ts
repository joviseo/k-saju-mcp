/**
 * Shared call layer: MCP tools and the REST API both call these functions
 * after validating input with the zod schemas in schemas.ts.
 */

import { CITIES } from './constants.js';
import {
  AnnualFortuneArgs,
  CompatibilityArgs,
  SajuChartArgs,
  TrueSolarTimeArgs,
  ZiweiChartArgs,
} from './schemas.js';
import { calculateCompatibility } from './compatibility.js';
import {
  ENGINE_NAME,
  ENGINE_VERSION,
  CALENDAR_ENGINE,
  computeAnnualFortune,
  computeNatal,
  calculateSajuChart,
  normalizeInput,
  resolveBirthClock,
  timeCorrectionOut,
} from './saju.js';
import { calculateZiweiChart, ZIWEI_ENGINE } from './ziwei.js';
import { computeTrueSolarTime, formatDate, formatTime, parseDate, parseTime, resolveLocation, clockFromParts } from './time.js';

export const TOOL_NAMES = [
  'calculate_saju_chart',
  'calculate_true_solar_time',
  'calculate_compatibility',
  'calculate_ziwei_chart',
  'get_annual_fortune_pillar',
] as const;

export function runCalculateSajuChart(args: SajuChartArgs) {
  return calculateSajuChart(args);
}

export function runCalculateCompatibility(args: CompatibilityArgs) {
  return calculateCompatibility(args);
}

export function runCalculateZiweiChart(args: ZiweiChartArgs) {
  return calculateZiweiChart(args);
}

export function runGetAnnualFortunePillar(args: AnnualFortuneArgs) {
  const year = args.year ?? 2027;
  const core = args.birth ? computeNatal({ ...args.birth, annualYear: year }) : undefined;
  return computeAnnualFortune(year, core);
}

export function runCalculateTrueSolarTime(args: TrueSolarTimeArgs) {
  const normalized = normalizeInput({
    calendar: 'solar',
    date: args.date,
    time: args.time,
    gender: 'male',
    city: args.city,
    longitude: args.longitude,
    timezoneOffsetMinutes: args.timezoneOffsetMinutes,
    applyTrueSolarTime: args.applyTrueSolarTime,
    ziHourPolicy: 'jo',
  });
  const resolved = resolveBirthClock(normalized);
  const tc = timeCorrectionOut({
    trueSolar: resolved.trueSolar,
    correctionApplied: resolved.correctionApplied,
    normalized,
    location: resolved.location,
    localClockMs: resolved.localClockMs,
  });
  const utcDate = new Date(resolved.trueSolar.utcMs);
  const startOfYear = Date.UTC(utcDate.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((resolved.trueSolar.utcMs - startOfYear) / 86400000) + 1;
  return {
    meta: {
      engine: ENGINE_NAME,
      version: ENGINE_VERSION,
      deterministic: true,
      llmUsed: false as const,
    },
    ...tc,
    utcInstant: utcDate.toISOString().replace('.000Z', 'Z'),
    dayOfYear,
    formula: {
      ko: '진태양시 = 표준시 + 경도보정(4분 × (출생지 경도 − 표준시 경계 경도)) + 균시차(EoT, NOAA 근사식)',
      en: 'True solar time = civil time + 4 min × (birth longitude − standard meridian) + equation of time (NOAA approximation)',
    },
  };
}

export function listCities() {
  return Object.values(CITIES).map((c) => ({
    key: c.key,
    ko: c.ko,
    en: c.en,
    country: c.country,
    longitude: c.longitude,
    utcOffsetMinutes: c.utcOffsetMinutes,
  }));
}

export const ENGINE_INFO = {
  name: ENGINE_NAME,
  version: ENGINE_VERSION,
  calendarEngine: CALENDAR_ENGINE,
  ziweiEngine: ZIWEI_ENGINE,
  deterministic: true,
  llmUsed: false,
} as const;

/** Kept for callers that want a bare true-solar-time computation without validation. */
export function quickTrueSolarTime(date: string, time: string, longitude: number, tzOffsetMinutes = 540) {
  const d = parseDate(date);
  const t = parseTime(time);
  const civil = clockFromParts(d, t, 0);
  const r = computeTrueSolarTime(civil, tzOffsetMinutes, longitude);
  return {
    trueSolarTime: `${formatDate(r.trueSolarClockMs)} ${formatTime(r.trueSolarClockMs, true)}`,
    longitudeCorrectionMinutes: r.longitudeCorrectionMinutes,
    equationOfTimeMinutes: r.equationOfTimeMinutes,
    totalCorrectionMinutes: r.totalCorrectionMinutes,
  };
}

export { resolveLocation };
