/**
 * Core Four Pillars (사주팔자) computation.
 *
 * Engine: lunar-typescript (6tail) — deterministic calendar / BaZi maths.
 * Nothing here calls an LLM or a network service.
 *
 * Two clocks are used on purpose:
 *  - CST frame (the instant expressed in UTC+8, the frame lunar-typescript's
 *    solar-term and lunar tables are built on) decides year/month pillars
 *    (절기 경계) and is astronomically exact for every timezone.
 *  - Local corrected clock (civil time + 진태양시 correction) decides the day
 *    and hour pillars, because 일주·시주 follow the local sky and calendar day.
 */

import { EightChar, Lunar, Solar } from 'lunar-typescript';
import {
  BRANCH_THREE_HARMONIES,
  BRANCHES,
  BRANCH_CLASHES,
  BRANCH_SIX_HARMONIES,
  ELEMENTS,
  ELEMENT_ORDER,
  ElementKey,
  STEMS,
  STEM_CLASHES,
  STEM_HARMONIES,
  TWELVE_STAGES,
  TWELVE_STAGE_BY_STEM,
  TEN_GODS,
  StageKey,
  TenGodKey,
  YinYang,
  findBranchIndex,
  findStemIndex,
} from './constants.js';
import {
  InputError,
  clockFromParts,
  computeTrueSolarTime,
  formatDate,
  formatIsoWithOffset,
  formatTime,
  parseDate,
  parseTime,
  partsFromClock,
  resolveLocation,
  TrueSolarTimeBreakdown,
  LocationResolution,
  ENGINE_UTC_OFFSET_MINUTES,
} from './time.js';

export const ENGINE_NAME = 'k-saju-mcp';
export const ENGINE_VERSION = '0.1.0';
export const CALENDAR_ENGINE = 'lunar-typescript 1.8.8';
export const DEFAULT_ANNUAL_YEAR = 2027;

export interface BirthInput {
  calendar?: 'solar' | 'lunar';
  date: string;
  time: string;
  gender: 'male' | 'female';
  lunarLeapMonth?: boolean;
  city?: string;
  longitude?: number;
  timezoneOffsetMinutes?: number;
  applyTrueSolarTime?: boolean;
  ziHourPolicy?: 'jo' | 'ya';
}

export interface SajuChartInput extends BirthInput {
  annualYear?: number;
}

export interface NormalizedInput {
  calendar: 'solar' | 'lunar';
  date: string;
  time: string;
  gender: 'male' | 'female';
  lunarLeapMonth: boolean;
  city: string | null;
  longitude: number | null;
  timezoneOffsetMinutes: number;
  applyTrueSolarTime: boolean;
  ziHourPolicy: 'jo' | 'ya';
  annualYear: number;
}

export interface StemOut {
  ko: string;
  hanja: string;
  en: string;
  element: { key: ElementKey; ko: string; en: string; hanja: string };
  yinYang: YinYang;
  yinYangKo: string;
}

export interface BranchOut extends StemOut {
  zodiac: { ko: string; en: string };
  hours: string;
}

export interface TenGodOut {
  key: TenGodKey;
  ko: string;
  en: string;
  hanja: string;
}

export interface HiddenStemOut {
  stem: StemOut;
  tenGod: TenGodOut;
}

export interface PillarOut {
  label: { ko: string; en: string; hanja: string };
  ganZhi: { ko: string; hanja: string; en: string };
  gan: StemOut;
  zhi: BranchOut;
  tenGod: { gan: TenGodOut; zhi: HiddenStemOut[] };
  hiddenStems: HiddenStemOut[];
  twelveStage: { key: string; ko: string; en: string; hanja: string };
  xun: { hanja: string; ko: string };
  xunKong: { hanja: string; ko: string; en: string };
}

export interface FiveElementsSummary {
  surface: Record<ElementKey, number>;
  withHiddenStems: Record<ElementKey, number>;
  yinYang: { yang: number; yin: number };
  dominant: string[];
  lacking: string[];
}

const STEM_KO_BY_HANJA: Record<string, string> = Object.fromEntries(STEMS.map((s) => [s.hanja, s.ko]));
const BRANCH_KO_BY_HANJA: Record<string, string> = Object.fromEntries(BRANCHES.map((b) => [b.hanja, b.ko]));
const STEM_EN_BY_HANJA: Record<string, string> = Object.fromEntries(STEMS.map((s) => [s.hanja, s.en]));
const BRANCH_EN_BY_HANJA: Record<string, string> = Object.fromEntries(BRANCHES.map((b) => [b.hanja, b.en]));

const PILLAR_LABELS: Record<'year' | 'month' | 'day' | 'time', { ko: string; en: string; hanja: string }> = {
  year: { ko: '년주', en: 'Year Pillar', hanja: '年柱' },
  month: { ko: '월주', en: 'Month Pillar', hanja: '月柱' },
  day: { ko: '일주', en: 'Day Pillar', hanja: '日柱' },
  time: { ko: '시주', en: 'Hour Pillar', hanja: '時柱' },
};

/** Translate a 2-character gan-zhi (e.g. "乙亥") into KO/Hanja/EN. */
export function ganZhiOut(ganZhi: string): { ko: string; hanja: string; en: string } {
  const gan = ganZhi.charAt(0);
  const zhi = ganZhi.charAt(1);
  const koGan = STEM_KO_BY_HANJA[gan];
  const koZhi = BRANCH_KO_BY_HANJA[zhi];
  const enGan = STEM_EN_BY_HANJA[gan];
  const enZhi = BRANCH_EN_BY_HANJA[zhi];
  if (!koGan || !koZhi || !enGan || !enZhi) throw new Error(`Unknown gan-zhi "${ganZhi}"`);
  return { ko: `${koGan}${koZhi}`, hanja: ganZhi, en: `${enGan}-${enZhi}` };
}

export function stemOut(hanja: string): StemOut {
  const idx = findStemIndex(hanja);
  const s = STEMS[idx];
  const el = ELEMENTS[s.element];
  return {
    ko: s.ko,
    hanja: s.hanja,
    en: s.en,
    element: { key: el.key, ko: el.ko, en: el.en, hanja: el.hanja },
    yinYang: s.yinYang,
    yinYangKo: s.yinYang === 'yang' ? '양' : '음',
  };
}

export function branchOut(hanja: string): BranchOut {
  const idx = findBranchIndex(hanja);
  const b = BRANCHES[idx];
  const el = ELEMENTS[b.element];
  return {
    ko: b.ko,
    hanja: b.hanja,
    en: b.en,
    element: { key: el.key, ko: el.ko, en: el.en, hanja: el.hanja },
    yinYang: b.yinYang,
    yinYangKo: b.yinYang === 'yang' ? '양' : '음',
    zodiac: b.zodiac,
    hours: b.hours,
  };
}

export function tenGodOut(key: TenGodKey): TenGodOut {
  const t = TEN_GODS[key];
  return { key: t.key, ko: t.ko, en: t.en, hanja: t.hanja };
}

const GENERATES_MAP: Record<ElementKey, ElementKey> = {
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
  metal: 'water',
  water: 'wood',
};
const OVERCOMES_MAP: Record<ElementKey, ElementKey> = {
  wood: 'earth',
  earth: 'water',
  water: 'fire',
  fire: 'metal',
  metal: 'wood',
};

/**
 * Ten-god of `targetStem` seen from `dayMasterStem` — the same rule the engine
 * uses for pillar stems, implemented here so mixed-clock pillars stay consistent.
 */
export function tenGodOf(dayMasterStemIdx: number, targetStemIdx: number): TenGodKey {
  const dm = STEMS[dayMasterStemIdx];
  const tg = STEMS[targetStemIdx];
  const samePolarity = dm.yinYang === tg.yinYang;
  const dmEl = dm.element;
  const tgEl = tg.element;
  if (dmEl === tgEl) return samePolarity ? 'bijian' : 'jiecai';
  if (GENERATES_MAP[dmEl] === tgEl) return samePolarity ? 'shishen' : 'shangguan';
  if (OVERCOMES_MAP[dmEl] === tgEl) return samePolarity ? 'piancai' : 'zhengcai';
  if (OVERCOMES_MAP[tgEl] === dmEl) return samePolarity ? 'pianguan' : 'zhengguan';
  return samePolarity ? 'pianyin' : 'zhengyin';
}

export function twelveStageOf(dayStemHanja: string, branchIdx: number) {
  const key: StageKey = TWELVE_STAGE_BY_STEM[dayStemHanja][branchIdx];
  const st = TWELVE_STAGES[key];
  return { key: st.key, ko: st.ko, en: st.en, hanja: st.hanja };
}

/** Raw strings pulled from the engine for one pillar. */
interface RawPillar {
  gan: string;
  zhi: string;
  hideGan: string[];
  xun: string;
  xunKong: string;
}

function rawYear(ec: EightChar): RawPillar {
  return { gan: ec.getYearGan(), zhi: ec.getYearZhi(), hideGan: ec.getYearHideGan(), xun: ec.getYearXun(), xunKong: ec.getYearXunKong() };
}
function rawMonth(ec: EightChar): RawPillar {
  return { gan: ec.getMonthGan(), zhi: ec.getMonthZhi(), hideGan: ec.getMonthHideGan(), xun: ec.getMonthXun(), xunKong: ec.getMonthXunKong() };
}
function rawDay(ec: EightChar): RawPillar {
  return { gan: ec.getDayGan(), zhi: ec.getDayZhi(), hideGan: ec.getDayHideGan(), xun: ec.getDayXun(), xunKong: ec.getDayXunKong() };
}
function rawTime(ec: EightChar): RawPillar {
  return { gan: ec.getTimeGan(), zhi: ec.getTimeZhi(), hideGan: ec.getTimeHideGan(), xun: ec.getTimeXun(), xunKong: ec.getTimeXunKong() };
}

function mapPillar(key: 'year' | 'month' | 'day' | 'time', raw: RawPillar, dayStemIdx: number): PillarOut {
  const gan = stemOut(raw.gan);
  const zhi = branchOut(raw.zhi);
  const zhiIdx = findBranchIndex(raw.zhi);
  const hiddenStems: HiddenStemOut[] = raw.hideGan.map((h) => {
    const hIdx = findStemIndex(h);
    return { stem: stemOut(h), tenGod: tenGodOut(tenGodOf(dayStemIdx, hIdx)) };
  });
  const ganGodKey: TenGodKey = key === 'day' ? 'dayMaster' : tenGodOf(dayStemIdx, findStemIndex(raw.gan));
  return {
    label: PILLAR_LABELS[key],
    ganZhi: ganZhiOut(raw.gan + raw.zhi),
    gan,
    zhi,
    tenGod: { gan: tenGodOut(ganGodKey), zhi: hiddenStems },
    hiddenStems,
    twelveStage: twelveStageOf(STEMS[dayStemIdx].hanja, zhiIdx),
    xun: {
      hanja: raw.xun,
      ko: `${STEM_KO_BY_HANJA[raw.xun.charAt(0)] ?? raw.xun.charAt(0)}${BRANCH_KO_BY_HANJA[raw.xun.charAt(1)] ?? raw.xun.charAt(1)}`,
    },
    xunKong: {
      hanja: raw.xunKong,
      ko: raw.xunKong
        .split('')
        .map((c) => BRANCH_KO_BY_HANJA[c] ?? c)
        .join(''),
      en: raw.xunKong
        .split('')
        .map((c) => BRANCH_EN_BY_HANJA[c] ?? c)
        .join('-'),
    },
  };
}

export function normalizeInput(input: SajuChartInput): NormalizedInput {
  const calendar = input.calendar ?? 'solar';
  if (calendar !== 'solar' && calendar !== 'lunar') throw new InputError('calendar must be "solar" or "lunar"');
  if (input.gender !== 'male' && input.gender !== 'female') throw new InputError('gender must be "male" or "female"');
  const ziHourPolicy = input.ziHourPolicy ?? 'jo';
  if (ziHourPolicy !== 'jo' && ziHourPolicy !== 'ya') throw new InputError('ziHourPolicy must be "jo" or "ya"');
  const annualYear = input.annualYear ?? DEFAULT_ANNUAL_YEAR;
  if (!Number.isInteger(annualYear) || annualYear < 1900 || annualYear > 2200) {
    throw new InputError('annualYear must be an integer between 1900 and 2200');
  }
  return {
    calendar,
    date: input.date,
    time: input.time,
    gender: input.gender,
    lunarLeapMonth: input.lunarLeapMonth ?? false,
    city: input.city ?? null,
    longitude: input.longitude ?? null,
    timezoneOffsetMinutes: input.timezoneOffsetMinutes ?? 540,
    applyTrueSolarTime: input.applyTrueSolarTime ?? true,
    ziHourPolicy,
    annualYear,
  };
}

export interface LunarDateInfo {
  year: number;
  month: number; // negative means leap month (engine convention)
  day: number;
  isLeapMonth: boolean;
  ko: string;
  hanja: string;
}

export interface ResolvedClocks {
  location: LocationResolution;
  civilClockMs: number;
  trueSolar: TrueSolarTimeBreakdown;
  correctionAppliedMinutes: number;
  correctionApplied: boolean;
  /** civil + (applied) true-solar correction: decides day & hour pillars */
  localClockMs: number;
  localParts: { year: number; month: number; day: number; hour: number; minute: number; second: number };
  /** the instant expressed on the engine's UTC+8 clock: decides year/month pillars */
  cstClockMs: number;
  cstParts: { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

export interface NatalCore extends ResolvedClocks {
  normalized: NormalizedInput;
  lunar: LunarDateInfo;
  pillars: Record<'year' | 'month' | 'day' | 'time', PillarOut>;
  dayMasterStemIdx: number;
  dayMaster: StemOut;
  fiveElements: FiveElementsSummary;
  eightCharLocal: EightChar; // day / hour (local clock)
  eightCharCst: EightChar; // year / month (astronomical frame)
  gender: 'male' | 'female';
  ziHourPolicy: 'jo' | 'ya';
}

function emptyElementCounts(): Record<ElementKey, number> {
  return { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
}

/** Resolve civil time, true-solar correction and both engine clocks. Shared by saju and ziwei. */
export function resolveBirthClock(normalized: NormalizedInput): ResolvedClocks {
  const location = resolveLocation({
    city: normalized.city,
    longitude: normalized.longitude,
    timezoneOffsetMinutes: normalized.timezoneOffsetMinutes,
  });
  const d = parseDate(normalized.date);
  const t = parseTime(normalized.time);
  let civilDate = d;
  if (normalized.calendar === 'lunar') {
    const monthArg = normalized.lunarLeapMonth ? -d.month : d.month;
    let lunar: Lunar;
    try {
      lunar = Lunar.fromYmdHms(d.year, monthArg, d.day, t.hour, t.minute, 0);
    } catch (err) {
      throw new InputError(`invalid lunar date "${normalized.date}": ${(err as Error).message}`);
    }
    const solar = lunar.getSolar();
    civilDate = { year: solar.getYear(), month: solar.getMonth(), day: solar.getDay() };
  }
  const civilClockMs = clockFromParts(civilDate, t, 0);
  const trueSolar = computeTrueSolarTime(civilClockMs, location.timezoneOffsetMinutes, location.longitude);
  const correctionApplied = normalized.applyTrueSolarTime && location.supplied;
  const correctionAppliedMinutes = correctionApplied ? trueSolar.totalCorrectionMinutes : 0;

  const localClockMs = civilClockMs + Math.round(correctionAppliedMinutes * 60000);
  const cstClockMs =
    civilClockMs - location.timezoneOffsetMinutes * 60000 + ENGINE_UTC_OFFSET_MINUTES * 60000;

  return {
    location,
    civilClockMs,
    trueSolar,
    correctionAppliedMinutes,
    correctionApplied,
    localClockMs,
    localParts: partsFromClock(localClockMs),
    cstClockMs,
    cstParts: partsFromClock(cstClockMs),
  };
}

export function computeNatal(input: SajuChartInput): NatalCore {
  const normalized = normalizeInput(input);
  const resolved = resolveBirthClock(normalized);
  const cst = resolved.cstParts;
  const loc = resolved.localParts;

  // Astronomical frame (UTC+8) → year/month pillars.
  const cstLunar = Solar.fromYmdHms(cst.year, cst.month, cst.day, cst.hour, cst.minute, cst.second).getLunar();
  const ecCst = cstLunar.getEightChar();
  // Local corrected clock → day/hour pillars and the lunar date shown to the user.
  const localLunar = Solar.fromYmdHms(loc.year, loc.month, loc.day, loc.hour, loc.minute, loc.second).getLunar();
  const ecLocal = localLunar.getEightChar();
  ecLocal.setSect(normalized.ziHourPolicy === 'jo' ? 1 : 2);

  const raw = {
    year: rawYear(ecCst),
    month: rawMonth(ecCst),
    day: rawDay(ecLocal),
    time: rawTime(ecLocal),
  };
  const dayStemIdx = findStemIndex(raw.day.gan);

  const pillars: Record<'year' | 'month' | 'day' | 'time', PillarOut> = {
    year: mapPillar('year', raw.year, dayStemIdx),
    month: mapPillar('month', raw.month, dayStemIdx),
    day: mapPillar('day', raw.day, dayStemIdx),
    time: mapPillar('time', raw.time, dayStemIdx),
  };

  // ── Five elements ────────────────────────────────────────────────────────
  const surface = emptyElementCounts();
  const withHidden = emptyElementCounts();
  let yang = 0;
  let yin = 0;
  for (const key of ['year', 'month', 'day', 'time'] as const) {
    const r = raw[key];
    const ganIdx = findStemIndex(r.gan);
    const zhiIdx = findBranchIndex(r.zhi);
    surface[STEMS[ganIdx].element] += 1;
    surface[BRANCHES[zhiIdx].element] += 1;
    withHidden[STEMS[ganIdx].element] += 1;
    withHidden[BRANCHES[zhiIdx].element] += 1;
    if (STEMS[ganIdx].yinYang === 'yang') yang += 1;
    else yin += 1;
    if (BRANCHES[zhiIdx].yinYang === 'yang') yang += 1;
    else yin += 1;
    for (const h of r.hideGan) withHidden[STEMS[findStemIndex(h)].element] += 1;
  }
  const maxSurface = Math.max(...ELEMENT_ORDER.map((e) => surface[e]));
  const dominant = ELEMENT_ORDER.filter((e) => surface[e] === maxSurface).map((e) => ELEMENTS[e].en);
  const lacking = ELEMENT_ORDER.filter((e) => surface[e] === 0 && withHidden[e] === 0).map((e) => ELEMENTS[e].en);

  const fiveElements: FiveElementsSummary = {
    surface,
    withHiddenStems: withHidden,
    yinYang: { yang, yin },
    dominant,
    lacking,
  };

  const civilSolar = Solar.fromYmdHms(
    partsFromClock(resolved.civilClockMs).year,
    partsFromClock(resolved.civilClockMs).month,
    partsFromClock(resolved.civilClockMs).day,
    12,
    0,
    0,
  );
  const civilLunar = civilSolar.getLunar();
  const m = civilLunar.getMonth();
  const lYear = civilLunar.getYear();
  const lDay = civilLunar.getDay();
  const absMonth = Math.abs(m);
  const isLeap = m < 0;
  const lunar: LunarDateInfo = {
    year: lYear,
    month: m,
    day: lDay,
    isLeapMonth: isLeap,
    ko: `음력 ${lYear}년 ${isLeap ? '윤' : ''}${absMonth}월 ${lDay}일`,
    hanja: civilLunar.toString(),
  };

  return {
    ...resolved,
    normalized,
    lunar,
    pillars,
    dayMasterStemIdx: dayStemIdx,
    dayMaster: stemOut(raw.day.gan),
    fiveElements,
    eightCharLocal: ecLocal,
    eightCharCst: ecCst,
    gender: normalized.gender,
    ziHourPolicy: normalized.ziHourPolicy,
  };
}

export interface TimeCorrectionOut {
  applied: boolean;
  civilTime: string; // ISO with offset
  timezone: string;
  standardMeridianDegrees: number;
  longitudeDegrees: number | null;
  city: string | null;
  longitudeCorrectionMinutes: number;
  equationOfTimeMinutes: number;
  totalCorrectionMinutes: number;
  appliedCorrectionMinutes: number;
  localClockTime: string; // clock used for day/hour pillars
  trueSolarTime: string; // "YYYY-MM-DD HH:mm:ss"
  trueSolarDate: string;
  trueSolarTimeOfDay: string;
  dateShifted: boolean;
  trueSolarHourBranch: { ko: string; hanja: string; en: string; hours: string };
  explanation: { ko: string; en: string };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function timeCorrectionOut(
  core: Pick<NatalCore, 'trueSolar' | 'correctionApplied' | 'normalized' | 'location' | 'localClockMs'>,
): TimeCorrectionOut {
  const { trueSolar, correctionApplied, normalized, location, localClockMs } = core;
  const hour = partsFromClock(trueSolar.trueSolarClockMs).hour;
  const idx = Math.floor((((hour % 24) + 1) % 24) / 2);
  const b = BRANCHES[idx];
  const lon = trueSolar.longitudeDegrees;
  const lonTextKo =
    lon == null
      ? '출생지(경도)가 주어지지 않아 경도 보정은 0분으로 두었습니다.'
      : `출생지 경도 ${lon}°, 표준시 경계 ${location.standardMeridianDegrees}° → 경도 보정 ${round2(trueSolar.longitudeCorrectionMinutes)}분`;
  const eotKo = `균시차(Equation of Time) ${round2(trueSolar.equationOfTimeMinutes)}분`;
  const totalKo = `합계 보정 ${round2(trueSolar.totalCorrectionMinutes)}분 → 진태양시 ${formatDate(trueSolar.trueSolarClockMs)} ${formatTime(trueSolar.trueSolarClockMs, true)}`;
  const lonTextEn =
    lon == null
      ? 'No birthplace longitude was given, so longitude correction is 0 minutes.'
      : `Longitude ${lon}° vs. standard meridian ${location.standardMeridianDegrees}° → longitude correction ${round2(trueSolar.longitudeCorrectionMinutes)} min`;
  const eotEn = `Equation of Time ${round2(trueSolar.equationOfTimeMinutes)} min`;
  const totalEn = `Total correction ${round2(trueSolar.totalCorrectionMinutes)} min → true solar time ${formatDate(trueSolar.trueSolarClockMs)} ${formatTime(trueSolar.trueSolarClockMs, true)}`;

  return {
    applied: correctionApplied,
    civilTime: formatIsoWithOffset(trueSolar.civilClockMs, location.timezoneOffsetMinutes),
    timezone: location.timezoneLabel,
    standardMeridianDegrees: trueSolar.standardMeridianDegrees,
    longitudeDegrees: lon,
    city: normalized.city,
    longitudeCorrectionMinutes: round2(trueSolar.longitudeCorrectionMinutes),
    equationOfTimeMinutes: round2(trueSolar.equationOfTimeMinutes),
    totalCorrectionMinutes: round2(trueSolar.totalCorrectionMinutes),
    appliedCorrectionMinutes: round2(correctionApplied ? trueSolar.totalCorrectionMinutes : 0),
    localClockTime: `${formatDate(localClockMs)} ${formatTime(localClockMs, true)}`,
    trueSolarTime: `${formatDate(trueSolar.trueSolarClockMs)} ${formatTime(trueSolar.trueSolarClockMs, true)}`,
    trueSolarDate: formatDate(trueSolar.trueSolarClockMs),
    trueSolarTimeOfDay: formatTime(trueSolar.trueSolarClockMs, true),
    dateShifted: trueSolar.shiftedDay,
    trueSolarHourBranch: { ko: b.ko, hanja: b.hanja, en: b.en, hours: b.hours },
    explanation: {
      ko: `${lonTextKo}. ${eotKo}. ${totalKo}. ${correctionApplied ? '보정한 진태양시를 일주·시주에 적용했습니다(연주·월주는 절입 시점 기준).' : '보정값은 계산했지만 이번 요청에서는 적용하지 않았습니다.'}`,
      en: `${lonTextEn}. ${eotEn}. ${totalEn}. ${correctionApplied ? 'The corrected true solar time is used for the day and hour pillars (year/month pillars follow the solar-term instant).' : 'The correction was computed but NOT applied for this request.'}`,
    },
  };
}

export interface MajorLuckPillar {
  index: number;
  ganZhi: { ko: string; hanja: string; en: string };
  gan: StemOut;
  zhi: BranchOut;
  tenGod: TenGodOut;
  branchTenGod: TenGodOut;
  twelveStage: { key: string; ko: string; en: string; hanja: string };
  startYear: number;
  endYear: number;
  startAgeNominal: number;
  endAgeNominal: number;
  startAgeActual: number;
  endAgeActual: number;
}

export interface MajorLuckOut {
  direction: 'forward' | 'backward';
  directionBasis: { ko: string; en: string };
  startAfter: { years: number; months: number; days: number; hours: number };
  startSolarDate: string;
  startAgeNominal: number;
  pillars: MajorLuckPillar[];
  method: { ko: string; en: string };
}

/** Main hidden stem (본기) index of each branch: 子癸 丑己 寅甲 卯乙 辰戊 巳丙 午丁 未己 申庚 酉辛 戌戊 亥壬 */
const BRANCH_MAIN_STEM: number[] = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8];

export function computeMajorLuck(core: NatalCore): MajorLuckOut {
  const genderCode = core.gender === 'male' ? 1 : 0;
  const yun = core.eightCharLocal.getYun(genderCode, 1);
  const all = yun.getDaYun(9);
  const birthYear = core.localParts.year;
  const pillars: MajorLuckPillar[] = [];
  for (const dy of all) {
    const idx = dy.getIndex();
    if (idx === 0) continue; // index 0 is the period before the first luck pillar
    const gz = dy.getGanZhi();
    if (!gz || gz.length < 2) continue;
    const ganIdx = findStemIndex(gz.charAt(0));
    const zhiIdx = findBranchIndex(gz.charAt(1));
    const startYear = dy.getStartYear();
    const endYear = dy.getEndYear();
    pillars.push({
      index: idx,
      ganZhi: ganZhiOut(gz),
      gan: stemOut(gz.charAt(0)),
      zhi: branchOut(gz.charAt(1)),
      tenGod: tenGodOut(tenGodOf(core.dayMasterStemIdx, ganIdx)),
      branchTenGod: tenGodOut(tenGodOf(core.dayMasterStemIdx, BRANCH_MAIN_STEM[zhiIdx])),
      twelveStage: twelveStageOf(core.dayMaster.hanja, zhiIdx),
      startYear,
      endYear,
      startAgeNominal: dy.getStartAge(),
      endAgeNominal: dy.getEndAge(),
      startAgeActual: startYear - birthYear,
      endAgeActual: endYear - birthYear,
    });
    if (pillars.length >= 8) break;
  }
  const yearYang = core.pillars.year.gan.yinYang === 'yang';
  const forward = yun.isForward();
  return {
    direction: forward ? 'forward' : 'backward',
    directionBasis: {
      ko: forward
        ? `${core.gender === 'male' ? '남성' : '여성'} + ${yearYang ? '양간' : '음간'} 연도 → 순행(앞으로 흐르는 대운)`
        : `${core.gender === 'male' ? '남성' : '여성'} + ${yearYang ? '양간' : '음간'} 연도 → 역행(거꾸로 흐르는 대운)`,
      en: forward
        ? `${core.gender} born in a ${yearYang ? 'yang' : 'yin'} year → forward sequence`
        : `${core.gender} born in a ${yearYang ? 'yang' : 'yin'} year → backward sequence`,
    },
    startAfter: {
      years: yun.getStartYear(),
      months: yun.getStartMonth(),
      days: yun.getStartDay(),
      hours: yun.getStartHour(),
    },
    startSolarDate: (() => {
      const s = yun.getStartSolar();
      return `${s.getYear()}-${String(s.getMonth()).padStart(2, '0')}-${String(s.getDay()).padStart(2, '0')}`;
    })(),
    startAgeNominal: pillars.length > 0 ? pillars[0].startAgeNominal : 1,
    pillars,
    method: {
      ko: '전통 3일=1년법: 출생 시각에서 가장 가까운 절기까지의 시간을 3일=1년으로 환산 (lunar-typescript getYun, sect 1)',
      en: 'Traditional 3-days = 1-year method: distance from birth to the nearest solar term, converted at 3 days = 1 year (lunar-typescript getYun, sect 1)',
    },
  };
}

interface JieQiOut {
  chinaStandardTime: string;
  kst: string;
  kstIso: string;
  cstMs: number;
  kstMs: number;
}

function jieQiSolarOut(solar: Solar): JieQiOut {
  const cstMs = Date.UTC(solar.getYear(), solar.getMonth() - 1, solar.getDay(), solar.getHour(), solar.getMinute(), solar.getSecond());
  const pad = (n: number) => String(n).padStart(2, '0');
  const cst = `${solar.getYear()}-${pad(solar.getMonth())}-${pad(solar.getDay())} ${pad(solar.getHour())}:${pad(solar.getMinute())}:${pad(solar.getSecond())}`;
  const kst = new Date(cstMs + 3600000);
  const kstStr = `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())} ${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}:${pad(kst.getUTCSeconds())}`;
  return {
    chinaStandardTime: cst,
    kst: `${kstStr} KST (UTC+9)`,
    kstIso: `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}T${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}:${pad(kst.getUTCSeconds())}+09:00`,
    cstMs,
    kstMs: cstMs + 3600000,
  };
}

const MONTH_JIEQI: Array<{ key: string; ko: string; hanja: string }> = [
  { key: '立春', ko: '입춘', hanja: '立春' },
  { key: '惊蛰', ko: '경칩', hanja: '驚蟄' },
  { key: '清明', ko: '청명', hanja: '清明' },
  { key: '立夏', ko: '입하', hanja: '立夏' },
  { key: '芒种', ko: '망종', hanja: '芒種' },
  { key: '小暑', ko: '소서', hanja: '小暑' },
  { key: '立秋', ko: '입추', hanja: '立秋' },
  { key: '白露', ko: '백로', hanja: '白露' },
  { key: '寒露', ko: '한로', hanja: '寒露' },
  { key: '立冬', ko: '입동', hanja: '立冬' },
  { key: '大雪', ko: '대설', hanja: '大雪' },
  { key: 'XIAO_HAN', ko: '소한', hanja: '小寒' },
];

/** Month-branch stems for a year stem (五虎遁), starting at 寅月. */
function monthStemForYearStem(yearStemIdx: number, monthOffsetFromYin: number): number {
  const first = (yearStemIdx % 5) * 2 + 2; // 甲/己→丙, 乙/庚→戊, 丙/辛→庚, 丁/壬→壬, 戊/癸→甲
  return (first + monthOffsetFromYin) % 10;
}

function jieQiTableFor(year: number): Record<string, Solar> {
  const lunar = Solar.fromYmdHms(year, 6, 15, 12, 0, 0).getLunar();
  return lunar.getJieQiTable() as unknown as Record<string, Solar>;
}

export interface AnnualFortuneOut {
  year: number;
  ganZhi: { ko: string; hanja: string; en: string };
  stem: StemOut;
  branch: BranchOut;
  elementRelation: { ko: string; en: string };
  yinYangKo: string;
  liChun: { name: { ko: string; hanja: string }; start: JieQiOut; nextLiChun: JieQiOut };
  monthlyPillars: Array<{
    month: number; // 1 = 寅月 … 12 = 丑月
    branch: { ko: string; hanja: string; en: string };
    ganZhi: { ko: string; hanja: string; en: string };
    startsAtJieQi: { ko: string; hanja: string };
    startsAt: JieQiOut;
  }>;
  natal?: {
    dayMaster: StemOut;
    tenGod: TenGodOut;
    twelveStage: { key: string; ko: string; en: string; hanja: string };
    nominalAge: number;
    annualBranchVsDayBranch: { relation: 'clash' | 'sixHarmony' | 'none'; ko: string; en: string };
  };
  notes: Array<{ ko: string; en: string }>;
}

function branchPairKey(a: number, b: number): string {
  return a <= b ? `${a}-${b}` : `${b}-${a}`;
}
const SIX_HARMONY_KEY_SET = new Set(BRANCH_SIX_HARMONIES.map(([a, b]) => branchPairKey(a, b)));
const BRANCH_CLASH_KEY_SET = new Set(BRANCH_CLASHES.map(([a, b]) => branchPairKey(a, b)));

export function computeAnnualFortune(year: number, core?: NatalCore): AnnualFortuneOut {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new InputError('year must be an integer between 1900 and 2100');
  const table = jieQiTableFor(year);
  const liChunObj = table['立春'];
  const nextLiChunObj = table['LI_CHUN'];
  if (!liChunObj || !nextLiChunObj) throw new Error(`Unable to resolve Li Chun for ${year}`);
  const liChun = jieQiSolarOut(liChunObj);
  const nextLiChun = jieQiSolarOut(nextLiChunObj);

  const midLunar = Solar.fromYmdHms(year, 7, 1, 12, 0, 0).getLunar();
  const gz = midLunar.getEightChar().getYear();
  const ganIdx = findStemIndex(gz.charAt(0));
  const zhiIdx = findBranchIndex(gz.charAt(1));
  const stem = stemOut(gz.charAt(0));
  const branch = branchOut(gz.charAt(1));

  const monthlyPillars: AnnualFortuneOut['monthlyPillars'] = [];
  for (let i = 0; i < 12; i++) {
    const entry = MONTH_JIEQI[i];
    const solar = table[entry.key];
    if (!solar) throw new Error(`Missing jieqi ${entry.key} for ${year}`);
    const branchIdx = (2 + i) % 12; // 寅(2) … 丑(1)
    const stemIdx = monthStemForYearStem(ganIdx, i);
    const b = BRANCHES[branchIdx];
    const s = STEMS[stemIdx];
    monthlyPillars.push({
      month: i + 1,
      branch: { ko: b.ko, hanja: b.hanja, en: b.en },
      ganZhi: { ko: `${s.ko}${b.ko}`, hanja: `${s.hanja}${b.hanja}`, en: `${s.en}-${b.en}` },
      startsAtJieQi: { ko: entry.ko, hanja: entry.hanja },
      startsAt: jieQiSolarOut(solar),
    });
  }

  const out: AnnualFortuneOut = {
    year,
    ganZhi: ganZhiOut(gz),
    stem,
    branch,
    elementRelation: {
      ko: `천간 ${stem.element.ko}(${stem.yinYangKo}) · 지지 ${branch.element.ko}(${branch.yinYangKo}) — ${stem.element.ko}${branch.element.ko}`,
      en: `Heavenly stem ${stem.element.en} (${stem.yinYang}) · Earthly branch ${branch.element.en} (${branch.yinYang})`,
    },
    yinYangKo: `${stem.yinYangKo}${branch.yinYangKo}`,
    liChun: {
      name: { ko: '입춘', hanja: '立春' },
      start: liChun,
      nextLiChun,
    },
    monthlyPillars,
    notes: [
      {
        ko: '세운(年運)의 한 해는 입춘 절입 시점에 시작됩니다. 절입 시각은 절기표(중국표준시 UTC+8) 값과 KST(+1시간) 값을 함께 표기합니다.',
        en: 'An annual pillar year begins at the exact Li Chun (입춘) instant. Both the engine jieqi-table reading (China Standard Time, UTC+8) and the KST reading (+1 hour) are shown.',
      },
      {
        ko: '월별 간지는 오호둔(五虎遁)으로 연간에서 산출했으며, 각 월은 해당 절기(節) 입절 시각에 시작합니다.',
        en: 'Monthly pillars follow the Five-Tigers rule (五虎遁) from the year stem; each month begins at its jie (節) solar term.',
      },
    ],
  };

  if (core) {
    const god = tenGodOf(core.dayMasterStemIdx, ganIdx);
    const birthYear = core.localParts.year;
    const dayZhiIdx = findBranchIndex(core.pillars.day.zhi.hanja);
    const key = branchPairKey(dayZhiIdx, zhiIdx);
    let relation: 'clash' | 'sixHarmony' | 'none' = 'none';
    if (BRANCH_CLASH_KEY_SET.has(key)) relation = 'clash';
    else if (SIX_HARMONY_KEY_SET.has(key)) relation = 'sixHarmony';
    out.natal = {
      dayMaster: core.dayMaster,
      tenGod: tenGodOut(god),
      twelveStage: twelveStageOf(core.dayMaster.hanja, zhiIdx),
      nominalAge: year - birthYear + 1,
      annualBranchVsDayBranch: {
        relation,
        ko:
          relation === 'clash'
            ? '세운 지지가 일지와 충(沖)'
            : relation === 'sixHarmony'
              ? '세운 지지가 일지와 육합(六合)'
              : '일지와 특별한 합·충 없음',
        en:
          relation === 'clash'
            ? 'Annual branch clashes with the day branch'
            : relation === 'sixHarmony'
              ? 'Annual branch forms a six-harmony with the day branch'
              : 'No clash or six-harmony with the day branch',
      },
    };
  }
  return out;
}

export interface FiveElementEntry {
  ko: string;
  en: string;
  hanja: string;
  count: number;
  countWithHiddenStems: number;
}

export function fiveElementsOut(fe: FiveElementsSummary): Record<ElementKey, FiveElementEntry> {
  const out = {} as Record<ElementKey, FiveElementEntry>;
  for (const e of ELEMENT_ORDER) {
    out[e] = {
      ko: ELEMENTS[e].ko,
      en: ELEMENTS[e].en,
      hanja: ELEMENTS[e].hanja,
      count: fe.surface[e],
      countWithHiddenStems: fe.withHiddenStems[e],
    };
  }
  return out;
}

export interface SajuChartOut {
  meta: {
    engine: string;
    version: string;
    calendarEngine: string;
    deterministic: boolean;
    llmUsed: false;
  };
  input: {
    calendar: 'solar' | 'lunar';
    date: string;
    time: string;
    gender: 'male' | 'female';
    lunarLeapMonth: boolean;
    city: string | null;
    longitude: number | null;
    timezoneOffsetMinutes: number;
    timezone: string;
    applyTrueSolarTime: boolean;
    ziHourPolicy: 'jo' | 'ya';
    ziHourPolicyNote: string;
    annualYear: number;
  };
  timeCorrection: TimeCorrectionOut;
  lunarDate: { solar: string; ko: string; hanja: string; isLeapMonth: boolean };
  eightCharacters: { ko: string; hanja: string; en: string };
  pillars: Record<'year' | 'month' | 'day' | 'time', PillarOut>;
  dayMaster: StemOut;
  fiveElements: {
    surface: Record<ElementKey, FiveElementEntry>;
    yinYang: { yang: number; yin: number };
    dominant: string[];
    lacking: string[];
  };
  majorLuck: MajorLuckOut;
  annualLuck: AnnualFortuneOut;
  notes: Array<{ ko: string; en: string }>;
}

const ZI_HOUR_NOTES: Record<'jo' | 'ya', string> = {
  jo: '조자시설(早子時說): 23:00부터 다음 날 일주로 넘어갑니다(자시=23:00~01:00 전체를 다음 날로 봄).',
  ya: '야자시설(夜子時說): 23:00~23:59는 그날 일주를 유지하고 시주만 다음 날 子時의 간지를 씁니다(일주 경계=자정).',
};

export function calculateSajuChart(input: SajuChartInput): SajuChartOut {
  const core = computeNatal(input);
  const tc = timeCorrectionOut(core);
  const year = core.normalized.annualYear;
  const annual = computeAnnualFortune(year, core);
  const majorLuck = computeMajorLuck(core);
  const pillars = core.pillars;
  const eightKo = `${pillars.year.ganZhi.ko} ${pillars.month.ganZhi.ko} ${pillars.day.ganZhi.ko} ${pillars.time.ganZhi.ko}`;
  const eightHanja = `${pillars.year.ganZhi.hanja} ${pillars.month.ganZhi.hanja} ${pillars.day.ganZhi.hanja} ${pillars.time.ganZhi.hanja}`;
  const eightEn = `${pillars.year.ganZhi.en} ${pillars.month.ganZhi.en} ${pillars.day.ganZhi.en} ${pillars.time.ganZhi.en}`;

  return {
    meta: {
      engine: ENGINE_NAME,
      version: ENGINE_VERSION,
      calendarEngine: CALENDAR_ENGINE,
      deterministic: true,
      llmUsed: false,
    },
    input: {
      calendar: core.normalized.calendar,
      date: core.normalized.date,
      time: core.normalized.time,
      gender: core.normalized.gender,
      lunarLeapMonth: core.normalized.lunarLeapMonth,
      city: core.normalized.city,
      longitude: core.location.longitude,
      timezoneOffsetMinutes: core.location.timezoneOffsetMinutes,
      timezone: core.location.timezoneLabel,
      applyTrueSolarTime: core.normalized.applyTrueSolarTime,
      ziHourPolicy: core.ziHourPolicy,
      ziHourPolicyNote: ZI_HOUR_NOTES[core.ziHourPolicy],
      annualYear: year,
    },
    timeCorrection: tc,
    lunarDate: {
      solar: formatDate(core.civilClockMs),
      ko: core.lunar.ko,
      hanja: core.lunar.hanja,
      isLeapMonth: core.lunar.isLeapMonth,
    },
    eightCharacters: { ko: eightKo, hanja: eightHanja, en: eightEn },
    pillars,
    dayMaster: core.dayMaster,
    fiveElements: {
      surface: fiveElementsOut(core.fiveElements),
      yinYang: core.fiveElements.yinYang,
      dominant: core.fiveElements.dominant,
      lacking: core.fiveElements.lacking,
    },
    majorLuck,
    annualLuck: annual,
    notes: [
      {
        ko: '사주팔자는 절기(입춘·절입) 시점으로 연주·월주를 정하고, 일주·시주는 출생지의 달력 날짜와 진태양시(보정 적용 시)로 정합니다. 모든 계산은 결정론적이며 LLM을 사용하지 않습니다.',
        en: 'Year and month pillars follow the astronomical solar-term instants; day and hour pillars follow the local calendar day and (when applied) true solar time. Everything is deterministic — no LLM is involved.',
      },
      {
        ko: '진태양시 = 표준시 + 경도차(4분/도) + 균시차(NOAA 근사식). 절기 시각은 천문 시점(UTC+8 표기 기준)을 그대로 사용하므로 KST 기준 입춘 시각보다 1시간 이른 값으로 표시됩니다.',
        en: 'True solar time = civil time + longitude correction (4 min/degree) + equation of time (NOAA approximation). Solar-term instants come from the engine jieqi table, which is written in China Standard Time (UTC+8); KST is one hour later.',
      },
      {
        ko: '대운은 전통적인 3일=1년법(sect 1)으로 출생 시각에서 가장 가까운 절기까지의 시간을 환산했습니다. startAgeNominal은 세는나이, startAgeActual은 만나이입니다.',
        en: 'Major luck cycles use the traditional 3-days = 1-year method (sect 1), measuring to the nearest solar term. startAgeNominal is Korean age; startAgeActual is international age.',
      },
    ],
  };
}

/** Re-exported for tests: relational tables used by the annual fortune helper. */
export const _tables = { BRANCH_THREE_HARMONIES, STEM_HARMONIES, STEM_CLASHES };
