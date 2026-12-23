/**
 * 자미두수 (紫微斗數 / Zi Wei Dou Shu) natal chart.
 *
 * Engine: iztro 2.7.1 (deterministic). We call the engine three times —
 * ko-KR, zh-TW (Hanja) and en-US — and merge the results per palace index so
 * every palace and star carries KO + Hanja + EN together.
 */

import { astro } from 'iztro';
import {
  BirthInput,
  ENGINE_NAME,
  ENGINE_VERSION,
  branchOut,
  computeNatal,
  normalizeInput,
  stemOut,
  timeCorrectionOut,
} from './saju.js';
import { iztroTimeIndex } from './time.js';

export const ZIWEI_ENGINE = 'iztro 2.7.1';

type IztroChart = ReturnType<typeof astro.bySolar>;

interface IztroStar {
  name: string;
  type?: string;
  scope?: string;
  brightness?: string;
  mutagen?: string;
}

interface IztroPalace {
  index: number;
  name: string;
  isBodyPalace: boolean;
  isOriginalPalace: boolean;
  heavenlyStem: string;
  earthlyBranch: string;
  majorStars: IztroStar[];
  minorStars: IztroStar[];
  adjectiveStars: IztroStar[];
  changsheng12: string;
  boshi12: string;
  jiangqian12: string;
  suiqian12: string;
  decadal: { range: [number, number]; heavenlyStem: string; earthlyBranch: string };
  ages: number[];
}

const BRIGHTNESS_KO: Record<string, string> = {
  '[+3]': '묘',
  '[+2]': '왕',
  '[+1]': '득',
  '[0]': '리',
  '[-1]': '평',
  '[-2]': '불',
  '[-3]': '함',
};
const BRIGHTNESS_HANJA: Record<string, string> = {
  '[+3]': '廟',
  '[+2]': '旺',
  '[+1]': '得',
  '[0]': '利',
  '[-1]': '平',
  '[-2]': '不',
  '[-3]': '陷',
};
const BRIGHTNESS_LEVEL: Record<string, number> = {
  '[+3]': 3,
  '[+2]': 2,
  '[+1]': 1,
  '[0]': 0,
  '[-1]': -1,
  '[-2]': -2,
  '[-3]': -3,
};

const MUTAGEN_HANJA: Record<string, string> = { 록: '祿', 권: '權', 과: '科', 기: '忌' };
const MUTAGEN_EN: Record<string, string> = { 록: 'Lu', 권: 'Quan', 과: 'Ke', 기: 'Ji' };
const MUTAGEN_KEY: Record<string, string> = { 록: 'lu', 권: 'quan', 과: 'ke', 기: 'ji' };

interface StarOut {
  name: { ko: string; hanja: string; en: string };
  type: string | null;
  scope: string | null;
  brightness: { code: string | null; level: number | null; ko: string | null; hanja: string | null } | null;
  mutagen: { ko: string; hanja: string; en: string; key: string } | null;
}

function mergeStars(koStars: IztroStar[], twStars: IztroStar[], enStars: IztroStar[]): StarOut[] {
  return koStars.map((s, i) => {
    const tw = twStars[i];
    const en = enStars[i];
    const code = s.brightness && s.brightness.length > 0 ? s.brightness : null;
    const mb = s.mutagen && s.mutagen.length > 0 ? s.mutagen : null;
    return {
      name: {
        ko: s.name,
        hanja: tw?.name ?? '',
        en: en?.name ?? '',
      },
      type: s.type ?? null,
      scope: s.scope ?? null,
      brightness: code
        ? {
            code,
            level: BRIGHTNESS_LEVEL[code] ?? null,
            ko: BRIGHTNESS_KO[code] ?? null,
            hanja: tw?.brightness && tw.brightness.length > 0 ? tw.brightness : (BRIGHTNESS_HANJA[code] ?? null),
          }
        : null,
      mutagen: mb
        ? {
            ko: mb,
            hanja: tw?.mutagen && tw.mutagen.length > 0 ? tw.mutagen : (MUTAGEN_HANJA[mb] ?? ''),
            en: MUTAGEN_EN[mb] ?? mb,
            key: MUTAGEN_KEY[mb] ?? mb,
          }
        : null,
    };
  });
}

function mergePalaces(koChart: IztroChart, twChart: IztroChart, enChart: IztroChart) {
  const koPalaces = koChart.palaces as unknown as IztroPalace[];
  const twPalaces = twChart.palaces as unknown as IztroPalace[];
  const enPalaces = enChart.palaces as unknown as IztroPalace[];
  const soulBranch = koChart.earthlyBranchOfSoulPalace as unknown as string;

  const palaces = koPalaces.map((p, i) => {
    const tw = twPalaces[i];
    const en = enPalaces[i];
    const stem = stemOut(tw.heavenlyStem);
    const branch = branchOut(tw.earthlyBranch);
    return {
      index: p.index,
      name: { ko: p.name, hanja: tw.name, en: en.name },
      isSoulPalace: p.earthlyBranch === soulBranch,
      isBodyPalace: p.isBodyPalace,
      isOriginalPalace: p.isOriginalPalace,
      heavenlyStem: stem,
      earthlyBranch: branch,
      majorStars: mergeStars(p.majorStars, tw.majorStars, en.majorStars),
      minorStars: mergeStars(p.minorStars, tw.minorStars, en.minorStars),
      adjectiveStars: mergeStars(p.adjectiveStars, tw.adjectiveStars, en.adjectiveStars),
      changsheng12: { ko: p.changsheng12, hanja: tw.changsheng12, en: en.changsheng12 },
      boshi12: { ko: p.boshi12, hanja: tw.boshi12, en: en.boshi12 },
      jiangqian12: { ko: p.jiangqian12, hanja: tw.jiangqian12, en: en.jiangqian12 },
      suiqian12: { ko: p.suiqian12, hanja: tw.suiqian12, en: en.suiqian12 },
      decadal: {
        range: p.decadal.range,
        heavenlyStem: stemOut(tw.decadal.heavenlyStem),
        earthlyBranch: branchOut(tw.decadal.earthlyBranch),
      },
      ages: p.ages,
    };
  });
  return palaces;
}

export function calculateZiweiChart(input: BirthInput) {
  const normalized = normalizeInput(input);
  const core = computeNatal(input);
  const loc = core.localParts;

  let y = loc.year;
  let m = loc.month;
  let d = loc.day;
  let timeIndex = iztroTimeIndex(loc.hour);
  let ziPolicyApplied: string | null = null;
  if (loc.hour === 23) {
    if (normalized.ziHourPolicy === 'jo') {
      // 조자시: 23:00 belongs to the next day's early Zi hour (timeIndex 0).
      const next = new Date(Date.UTC(y, m - 1, d) + 86400000);
      y = next.getUTCFullYear();
      m = next.getUTCMonth() + 1;
      d = next.getUTCDate();
      timeIndex = 0;
      ziPolicyApplied = 'jo: 23시대를 다음 날 子時(조자시)로 넘겨 명반을 작성';
    } else {
      ziPolicyApplied = 'ya: 23시대를 그날 晚子時(timeIndex 12)로 명반을 작성';
    }
  }
  const solarDateStr = `${y}-${m}-${d}`;
  const genderCn = normalized.gender === 'male' ? '男' : '女';

  const koChart = astro.bySolar(solarDateStr, timeIndex, genderCn, true, 'ko-KR');
  const twChart = astro.bySolar(solarDateStr, timeIndex, genderCn, true, 'zh-TW');
  const enChart = astro.bySolar(solarDateStr, timeIndex, genderCn, true, 'en-US');

  const palaces = mergePalaces(koChart, twChart, enChart);

  const fourTransformations: Array<{
    star: { ko: string; hanja: string; en: string };
    transformation: { ko: string; hanja: string; en: string };
    palaceIndex: number;
    palace: { ko: string; hanja: string; en: string };
  }> = [];
  for (const p of palaces) {
    for (const s of [...p.majorStars, ...p.minorStars]) {
      if (s.mutagen) {
        fourTransformations.push({
          star: s.name,
          transformation: { ko: s.mutagen.ko, hanja: s.mutagen.hanja, en: s.mutagen.en },
          palaceIndex: p.index,
          palace: p.name,
        });
      }
    }
  }

  const tc = timeCorrectionOut(core);

  const chineseKo = koChart.chineseDate as unknown as string;
  const chineseHanja = twChart.chineseDate as unknown as string;
  const chineseEn = enChart.chineseDate as unknown as string;

  return {
    meta: {
      engine: ENGINE_NAME,
      version: ENGINE_VERSION,
      ziweiEngine: ZIWEI_ENGINE,
      deterministic: true,
      llmUsed: false as const,
    },
    input: {
      calendar: normalized.calendar,
      date: normalized.date,
      time: normalized.time,
      gender: normalized.gender,
      city: normalized.city,
      longitude: core.location.longitude,
      timezoneOffsetMinutes: core.location.timezoneOffsetMinutes,
      timezone: core.location.timezoneLabel,
      applyTrueSolarTime: normalized.applyTrueSolarTime,
      ziHourPolicy: normalized.ziHourPolicy,
      ziHourPolicyNote: ziPolicyApplied,
    },
    timeCorrection: tc,
    chartDate: { solar: solarDateStr, timeIndex, iztroTimeIndexMeaning: '0=早子(00:00), 1=丑 … 12=晚子(23:00)' },
    lunarDate: { ko: koChart.lunarDate as unknown as string },
    fourPillars: {
      ko: chineseKo,
      hanja: chineseHanja,
      en: chineseEn,
    },
    zodiac: { ko: koChart.zodiac as unknown as string, hanja: twChart.zodiac as unknown as string, en: enChart.zodiac as unknown as string },
    sign: { ko: koChart.sign as unknown as string, hanja: twChart.sign as unknown as string, en: enChart.sign as unknown as string },
    soulStar: { ko: koChart.soul as unknown as string, hanja: twChart.soul as unknown as string, en: enChart.soul as unknown as string },
    bodyStar: { ko: koChart.body as unknown as string, hanja: twChart.body as unknown as string, en: enChart.body as unknown as string },
    fiveElementsClass: {
      ko: koChart.fiveElementsClass as unknown as string,
      hanja: twChart.fiveElementsClass as unknown as string,
      en: enChart.fiveElementsClass as unknown as string,
    },
    soulPalaceBranch: (() => {
      const b = twChart.earthlyBranchOfSoulPalace as unknown as string;
      return branchOut(b);
    })(),
    bodyPalaceBranch: (() => {
      const b = twChart.earthlyBranchOfBodyPalace as unknown as string;
      return branchOut(b);
    })(),
    palaces,
    fourTransformations,
    notes: [
      {
        ko: '자미두수 명반은 생년월일시를 음력으로 환산해 12궁·주성·보성·잡성·사화(년간 기준)·장생12신·대한(10년 주기)을 배치합니다. 엔진(iztro 2.7.1)을 ko-KR/zh-TW/en-US로 각각 계산해 궁과 별을 인덱스로 합쳤습니다.',
        en: 'The Zi Wei Dou Shu chart places the 12 palaces, major/minor/adjective stars, year-stem four transformations (사화), twelve growth stages and decade ranges. iztro 2.7.1 is called in ko-KR, zh-TW and en-US and merged by palace index.',
      },
      {
        ko: '명궁·신궁 표시는 지지(earthly branch) 기준이며, 별 밝기(廟旺得利平不陷)는 묘(廟)=+3 … 함(陷)=-3 단계로 수치화했습니다.',
        en: 'Soul/body palace flags follow the earthly branches. Star brightness is graded 묘(廟)=+3 … 함(陷)=-3.',
      },
      {
        ko: '이 명반은 전통 명리·자미두수 규칙에 따른 결정론적 계산 결과이며, 미래를 단정하지 않습니다.',
        en: 'This chart is a deterministic application of classical Zi Wei Dou Shu rules for reflection and entertainment — not a definitive prediction.',
      },
    ],
  };
}
