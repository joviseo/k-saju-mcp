/**
 * Time handling: civil time → true solar time (진태양시) → calendar-engine clock.
 *
 * Two facts drive this module:
 *  1. 진태양시 = 표준시 + 경도차(4분/도) + 균시차(Equation of Time).
 *  2. lunar-typescript computes solar terms (절기) and lunar dates on a
 *     China Standard Time (UTC+8) clock. Any civil time in another zone must be
 *     converted to UTC first and then to UTC+8 before it is handed to the engine.
 *     When true-solar correction is applied we shift that engine clock by the
 *     same correction, which is the usual Korean 만세력 convention.
 *
 * All "clock" values below are milliseconds since the Unix epoch interpreted as
 * a floating local clock (i.e. Date.UTC(...) of the wall-clock fields). Host
 * timezone never affects the result.
 */

import { BRANCHES, CITIES, CityPreset } from './constants.js';

export const ENGINE_UTC_OFFSET_MINUTES = 480; // lunar-typescript's internal clock (UTC+8)

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export interface TimeParts {
  hour: number; // 0-23
  minute: number; // 0-59
}

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

export function parseDate(value: string): DateParts {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) throw new InputError(`date must be formatted YYYY-MM-DD (got "${value}")`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2100) throw new InputError('year must be between 1900 and 2100');
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    throw new InputError(`invalid calendar date "${value}"`);
  }
  return { year, month, day };
}

export function parseTime(value: string): TimeParts {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) throw new InputError(`time must be formatted HH:mm (got "${value}")`);
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) throw new InputError(`invalid time "${value}"`);
  return { hour, minute };
}

export function clockFromParts(d: DateParts, t: TimeParts, second = 0): number {
  return Date.UTC(d.year, d.month - 1, d.day, t.hour, t.minute, second);
}

export function partsFromClock(ms: number): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const dt = new Date(ms);
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    hour: dt.getUTCHours(),
    minute: dt.getUTCMinutes(),
    second: dt.getUTCSeconds(),
  };
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatDate(ms: number): string {
  const p = partsFromClock(ms);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function formatTime(ms: number, withSeconds = false): string {
  const p = partsFromClock(ms);
  const base = `${pad2(p.hour)}:${pad2(p.minute)}`;
  return withSeconds ? `${base}:${pad2(p.second)}` : base;
}

export function formatDateTime(ms: number, withSeconds = true): string {
  const time = formatTime(ms, withSeconds);
  return `${formatDate(ms)} ${time}`;
}

/** "+09:00", "-05:00" … */
export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  return `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

export function formatIsoWithOffset(clockMs: number, offsetMinutes: number): string {
  const p = partsFromClock(clockMs);
  return (
    `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}` +
    formatUtcOffset(offsetMinutes)
  );
}

export function timezoneLabel(offsetMinutes: number): string {
  if (offsetMinutes === 540) return 'KST (UTC+9, Asia/Seoul)';
  if (offsetMinutes === 480) return 'CST (UTC+8)';
  if (offsetMinutes === 0) return 'UTC';
  return `UTC${formatUtcOffset(offsetMinutes)}`;
}

function isLeapYearUTC(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * NOAA / Meeus equation of time (apparent solar time − mean solar time), minutes.
 * Positive = sundial ahead of clock. Range roughly −14.2 (Feb) … +16.4 (Nov).
 */
export function equationOfTimeMinutes(utcMs: number): number {
  const dt = new Date(utcMs);
  const year = dt.getUTCFullYear();
  const startOfYear = Date.UTC(year, 0, 1);
  const dayOfYear = Math.floor((utcMs - startOfYear) / 86400000) + 1;
  const daysInYear = isLeapYearUTC(year) ? 366 : 365;
  const hourUTC = dt.getUTCHours() + dt.getUTCMinutes() / 60 + dt.getUTCSeconds() / 3600;
  const gamma = ((2 * Math.PI) / daysInYear) * (dayOfYear - 1 + (hourUTC - 12) / 24);
  const eot =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  // Avoid negative zero in JSON output.
  return Math.abs(eot) < 5e-9 ? 0 : eot;
}

export interface LocationResolution {
  supplied: boolean;
  city?: CityPreset;
  longitude: number | null;
  timezoneOffsetMinutes: number;
  standardMeridianDegrees: number;
  timezoneLabel: string;
}

export function resolveLocation(opts: {
  city?: string | null;
  longitude?: number | null;
  timezoneOffsetMinutes?: number | null;
}): LocationResolution {
  let city: CityPreset | undefined;
  if (opts.city) {
    const key = opts.city.trim().toLowerCase();
    city = CITIES[key];
    if (!city) {
      throw new InputError(
        `unknown city preset "${opts.city}". Known cities: ${Object.keys(CITIES).join(', ')}`,
      );
    }
  }
  const tz =
    opts.timezoneOffsetMinutes != null
      ? opts.timezoneOffsetMinutes
      : city
        ? city.utcOffsetMinutes
        : 540;
  if (!Number.isFinite(tz) || tz < -720 || tz > 840) {
    throw new InputError('timezoneOffsetMinutes must be between -720 and 840');
  }
  let longitude: number | null = null;
  if (opts.longitude != null) {
    if (!Number.isFinite(opts.longitude) || opts.longitude < -180 || opts.longitude > 180) {
      throw new InputError('longitude must be between -180 and 180 (east positive)');
    }
    longitude = opts.longitude;
  } else if (city) {
    longitude = city.longitude;
  }
  return {
    supplied: longitude != null,
    city,
    longitude,
    timezoneOffsetMinutes: tz,
    standardMeridianDegrees: tz / 4,
    timezoneLabel: timezoneLabel(tz),
  };
}

export interface TrueSolarTimeBreakdown {
  civilClockMs: number;
  utcMs: number;
  timezoneOffsetMinutes: number;
  standardMeridianDegrees: number;
  longitudeDegrees: number | null;
  longitudeCorrectionMinutes: number;
  equationOfTimeMinutes: number;
  totalCorrectionMinutes: number;
  trueSolarClockMs: number;
  shiftedDay: boolean;
}

/**
 * Core true-solar-time computation.
 *  - If no longitude is given, longitude correction is 0 (only equation of time).
 *  - `applied` only decides whether the correction is fed to the calendar engine;
 *    the breakdown is always computed.
 */
export function computeTrueSolarTime(
  civilClockMs: number,
  timezoneOffsetMinutes: number,
  longitudeDegrees: number | null,
): TrueSolarTimeBreakdown {
  const utcMs = civilClockMs - timezoneOffsetMinutes * 60000;
  const standardMeridian = timezoneOffsetMinutes / 4;
  const longitudeCorrection = longitudeDegrees == null ? 0 : 4 * (longitudeDegrees - standardMeridian);
  const eot = equationOfTimeMinutes(utcMs);
  const total = longitudeCorrection + eot;
  const trueSolarClockMs = civilClockMs + Math.round(total * 60000);
  return {
    civilClockMs,
    utcMs,
    timezoneOffsetMinutes,
    standardMeridianDegrees: standardMeridian,
    longitudeDegrees,
    longitudeCorrectionMinutes: longitudeCorrection,
    equationOfTimeMinutes: eot,
    totalCorrectionMinutes: total,
    trueSolarClockMs,
    shiftedDay: formatDate(trueSolarClockMs) !== formatDate(civilClockMs),
  };
}

/**
 * Convert a civil clock to the clock lunar-typescript expects (UTC+8 based),
 * optionally shifting by the true-solar correction (minutes).
 */
export function civilToEngineClock(
  civilClockMs: number,
  timezoneOffsetMinutes: number,
  correctionMinutes: number,
): number {
  return civilClockMs - timezoneOffsetMinutes * 60000 + ENGINE_UTC_OFFSET_MINUTES * 60000 + Math.round(correctionMinutes * 60000);
}

/**
 * Convert a UTC+8 engine timestamp (from lunar-typescript's jieqi table) to
 * a KST wall-clock string, for display to Korean users.
 */
export function cstToKstIso(engineMsAsCst: number): string {
  // engineMsAsCst is the naive CST wall clock expressed as UTC-epoch ms.
  const kstClock = engineMsAsCst + 60000; // CST → KST is +1 hour
  return formatIsoWithOffset(kstClock, 540);
}

/** Branch index (0=子 … 11=亥) for a wall-clock hour (23:00–00:59 → 子). */
export function hourBranchIndex(hour: number): number {
  return Math.floor(((hour % 24) + 1) % 24 / 2);
}

export function hourBranchInfo(hour: number) {
  return BRANCHES[hourBranchIndex(hour)];
}

/** iztro time index: 0 = 早子(00:00-00:59), 1 = 丑 … 11 = 亥, 12 = 晚子(23:00-23:59). */
export function iztroTimeIndex(hour: number): number {
  return hour === 23 ? 12 : Math.floor((hour + 1) / 2);
}
