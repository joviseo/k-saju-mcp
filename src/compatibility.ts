/**
 * 궁합 (compatibility) — deterministic relational scoring between two natal charts.
 *
 * Score = 30 base + element complement (≤25) + day-master relation (≤20)
 *       + heavenly-stem combinations (≤10) + branch harmony (육합/삼합, ≤15)
 *       − friction (clashes, ≤25 deduction)
 * → clamped to 0–100.
 */

import {
  BRANCH_CLASHES,
  BRANCH_SIX_HARMONIES,
  BRANCH_THREE_HARMONIES,
  BRANCHES,
  ELEMENTS,
  ELEMENT_ORDER,
  ElementKey,
  GENERATES,
  STEMS,
  STEM_CLASHES,
  STEM_HARMONIES,
  findBranchIndex,
  findStemIndex,
} from './constants.js';
import { BirthInput, ENGINE_NAME, ENGINE_VERSION, NatalCore, computeNatal, fiveElementsOut } from './saju.js';
import { formatDateTime } from './time.js';

export interface CompatibilityInput {
  personA: BirthInput;
  personB: BirthInput;
}

const PILLARS = ['year', 'month', 'day', 'time'] as const;
type PillarKey = (typeof PILLARS)[number];

function pairKey(a: number, b: number): string {
  return a <= b ? `${a}-${b}` : `${b}-${a}`;
}
const SIX_HARMONY_SET = new Set(BRANCH_SIX_HARMONIES.map(([x, y]) => pairKey(x, y)));
const BRANCH_CLASH_SET = new Set(BRANCH_CLASHES.map(([x, y]) => pairKey(x, y)));
const STEM_HARMONY_SET = new Set(STEM_HARMONIES.map(([x, y]) => pairKey(x, y)));
const STEM_CLASH_SET = new Set(STEM_CLASHES.map(([x, y]) => pairKey(x, y)));

interface Bridge {
  aPillar: PillarKey;
  bPillar: PillarKey;
  aHanja: string;
  aKo: string;
  bHanja: string;
  bKo: string;
  kind: string;
}

function stripKind(b: Bridge) {
  return { aPillar: b.aPillar, bPillar: b.bPillar, a: `${b.aKo}(${b.aHanja})`, b: `${b.bKo}(${b.bHanja})` };
}

export function calculateCompatibility(input: CompatibilityInput) {
  const coreA = computeNatal(input.personA);
  const coreB = computeNatal(input.personB);

  const stemsA = PILLARS.map((k) => findStemIndex(coreA.pillars[k].gan.hanja));
  const stemsB = PILLARS.map((k) => findStemIndex(coreB.pillars[k].gan.hanja));
  const branchesA = PILLARS.map((k) => findBranchIndex(coreA.pillars[k].zhi.hanja));
  const branchesB = PILLARS.map((k) => findBranchIndex(coreB.pillars[k].zhi.hanja));
  const dayGanA = stemsA[2];
  const dayGanB = stemsB[2];
  const dayZhiA = branchesA[2];
  const dayZhiB = branchesB[2];

  const tags: Array<{ ko: string; en: string }> = [];

  // ── 1. Element complement (오행 보완) ───────────────────────────────────
  const countsA = coreA.fiveElements.surface;
  const countsB = coreB.fiveElements.surface;
  const need = (c: Record<ElementKey, number>): Record<ElementKey, number> => {
    const n = {} as Record<ElementKey, number>;
    for (const e of ELEMENT_ORDER) n[e] = Math.max(0, 2 - c[e]);
    return n;
  };
  const needA = need(countsA);
  const needB = need(countsB);
  let totalNeed = 0;
  let supplied = 0;
  const complementDetails: Array<{ element: string; ko: string; en: string; aNeeds: number; bProvides: number; bNeeds: number; aProvides: number }> = [];
  for (const e of ELEMENT_ORDER) {
    const aNeeds = needA[e];
    const bProvides = Math.min(aNeeds, countsB[e]);
    const bNeeds = needB[e];
    const aProvides = Math.min(bNeeds, countsA[e]);
    totalNeed += aNeeds + bNeeds;
    supplied += bProvides + aProvides;
    if (aNeeds > 0 || bNeeds > 0) {
      complementDetails.push({ element: ELEMENTS[e].en, ko: ELEMENTS[e].ko, en: ELEMENTS[e].en, aNeeds, bProvides, bNeeds, aProvides });
    }
  }
  const complementRatio = totalNeed === 0 ? 1 : supplied / totalNeed;
  const elementPoints = Math.round(25 * complementRatio * 10) / 10;
  if (elementPoints >= 15) {
    tags.push({ ko: '오행 보완', en: 'Complementary five elements' });
  } else if (elementPoints <= 5) {
    tags.push({ ko: '오행 보완 부족', en: 'Limited elemental complement' });
  }

  // ── 2. Day master relation (일간 관계) ─────────────────────────────────
  const elA = STEMS[dayGanA].element;
  const elB = STEMS[dayGanB].element;
  let dmRelation: 'same' | 'generating' | 'overcoming';
  let dmPoints: number;
  let dmLabel: { ko: string; en: string };
  if (elA === elB) {
    dmRelation = 'same';
    dmPoints = 12;
    dmLabel = { ko: '일간 동일 오행(비화) — 같은 결', en: 'Same day-master element (peer energy)' };
    tags.push({ ko: '일간 비화', en: 'Same day-master element' });
  } else if (GENERATES[elA] === elB || GENERATES[elB] === elA) {
    dmRelation = 'generating';
    dmPoints = 20;
    dmLabel = { ko: '일간 상생 — 서로의 기운을 키워 주는 관계', en: 'Day masters generate each other (productive cycle)' };
    tags.push({ ko: '일간 상생', en: 'Day masters in productive harmony' });
  } else {
    dmRelation = 'overcoming';
    dmPoints = 6;
    dmLabel = { ko: '일간 상극 — 서로 다른 기운의 긴장', en: 'Day masters control each other (controlling cycle)' };
    tags.push({ ko: '일간 상극', en: 'Day-master controlling tension' });
  }

  // ── 3. Heavenly stems: combinations and clashes ─────────────────────────
  const stemHarmonyHits: Bridge[] = [];
  const stemClashHits: Bridge[] = [];
  PILLARS.forEach((ka, i) => {
    PILLARS.forEach((kb, j) => {
      const a = stemsA[i];
      const b = stemsB[j];
      if (STEM_HARMONY_SET.has(pairKey(a, b))) {
        stemHarmonyHits.push({
          aPillar: ka,
          bPillar: kb,
          aHanja: STEMS[a].hanja,
          aKo: STEMS[a].ko,
          bHanja: STEMS[b].hanja,
          bKo: STEMS[b].ko,
          kind: '천간합',
        });
      }
      if (STEM_CLASH_SET.has(pairKey(a, b))) {
        stemClashHits.push({
          aPillar: ka,
          bPillar: kb,
          aHanja: STEMS[a].hanja,
          aKo: STEMS[a].ko,
          bHanja: STEMS[b].hanja,
          bKo: STEMS[b].ko,
          kind: '천간충',
        });
      }
    });
  });
  const dayStemHarmony = STEM_HARMONY_SET.has(pairKey(dayGanA, dayGanB));
  const dayStemClash = STEM_CLASH_SET.has(pairKey(dayGanA, dayGanB));
  const stemHarmonyPoints = Math.min(10, stemHarmonyHits.length * 4 + (dayStemHarmony ? 4 : 0));
  if (stemHarmonyHits.length > 0) tags.push({ ko: '천간합', en: 'Heavenly stem combination' });

  // ── 4. Earthly branches: 육합 / 삼합 / 충 ────────────────────────────────
  const sixHarmonyHits: Bridge[] = [];
  const branchClashHits: Bridge[] = [];
  PILLARS.forEach((ka, i) => {
    PILLARS.forEach((kb, j) => {
      const a = branchesA[i];
      const b = branchesB[j];
      if (SIX_HARMONY_SET.has(pairKey(a, b))) {
        sixHarmonyHits.push({
          aPillar: ka,
          bPillar: kb,
          aHanja: BRANCHES[a].hanja,
          aKo: BRANCHES[a].ko,
          bHanja: BRANCHES[b].hanja,
          bKo: BRANCHES[b].ko,
          kind: '육합',
        });
      }
      if (BRANCH_CLASH_SET.has(pairKey(a, b))) {
        branchClashHits.push({
          aPillar: ka,
          bPillar: kb,
          aHanja: BRANCHES[a].hanja,
          aKo: BRANCHES[a].ko,
          bHanja: BRANCHES[b].hanja,
          bKo: BRANCHES[b].ko,
          kind: '지지충',
        });
      }
    });
  });
  const dayBranchHarmony = SIX_HARMONY_SET.has(pairKey(dayZhiA, dayZhiB));
  const dayBranchClash = BRANCH_CLASH_SET.has(pairKey(dayZhiA, dayZhiB));

  const threeHarmonyHits: Array<{ element: string; ko: string; en: string; branches: string[]; fromA: string[]; fromB: string[] }> = [];
  for (const group of BRANCH_THREE_HARMONIES) {
    const aHas = group.branches.filter((x) => branchesA.includes(x));
    const bHas = group.branches.filter((x) => branchesB.includes(x));
    const union = new Set<number>([...aHas, ...bHas]);
    if (union.size >= 2 && aHas.length > 0 && bHas.length > 0) {
      threeHarmonyHits.push({
        element: ELEMENTS[group.element].en,
        ko: ELEMENTS[group.element].ko,
        en: ELEMENTS[group.element].en,
        branches: group.branches.map((x) => `${BRANCHES[x].ko}(${BRANCHES[x].hanja})`),
        fromA: aHas.map((x) => BRANCHES[x].ko),
        fromB: bHas.map((x) => BRANCHES[x].ko),
      });
    }
  }

  const branchHarmonyPoints = Math.min(
    15,
    Math.min(9, sixHarmonyHits.length * 3) + (dayBranchHarmony ? 6 : 0) + Math.min(6, threeHarmonyHits.length * 3),
  );
  if (sixHarmonyHits.length > 0) tags.push({ ko: '지지 육합', en: 'Branch six-harmony' });
  if (dayBranchHarmony) tags.push({ ko: '일지 육합', en: 'Day-branch six-harmony' });
  if (threeHarmonyHits.length > 0) tags.push({ ko: '지지 삼합', en: 'Branch three-harmony' });

  // ── 5. Friction (clashes) ────────────────────────────────────────────────
  let friction = 0;
  const frictionItems: Array<{ ko: string; en: string; points: number }> = [];
  if (dayStemClash) {
    friction += 6;
    frictionItems.push({ ko: '일간 천간충', en: 'Day-stem clash', points: 6 });
  }
  const otherStemClashes = stemClashHits.length - (dayStemClash ? 1 : 0);
  const otherStemPenalty = Math.min(3, otherStemClashes);
  if (otherStemPenalty > 0) {
    friction += otherStemPenalty;
    frictionItems.push({ ko: '기타 천간충', en: 'Other stem clashes', points: otherStemPenalty });
  }
  if (dayBranchClash) {
    friction += 10;
    frictionItems.push({ ko: '일지 충', en: 'Day-branch clash', points: 10 });
  }
  const otherBranchClashes = branchClashHits.length - (dayBranchClash ? 1 : 0);
  const otherBranchPenalty = Math.min(8, otherBranchClashes * 2);
  if (otherBranchPenalty > 0) {
    friction += otherBranchPenalty;
    frictionItems.push({ ko: '기타 지지충', en: 'Other branch clashes', points: otherBranchPenalty });
  }
  friction = Math.min(25, friction);
  if (dayBranchClash) tags.push({ ko: '일지 충', en: 'Day-branch clash' });
  else if (branchClashHits.length > 0) tags.push({ ko: '지지 충', en: 'Branch clash' });

  const rawScore = 30 + elementPoints + dmPoints + stemHarmonyPoints + branchHarmonyPoints - friction;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  const grade =
    score >= 90
      ? { ko: '천생연분', en: 'Destined Match' }
      : score >= 80
        ? { ko: '찰떡궁합', en: 'Excellent Match' }
        : score >= 68
          ? { ko: '좋은 궁합', en: 'Good Match' }
          : score >= 55
            ? { ko: '무난한 궁합', en: 'Balanced Match' }
            : score >= 42
              ? { ko: '노력이 필요한 궁합', en: 'Needs Effort' }
              : { ko: '상극 주의', en: 'High Friction' };

  const koBits: string[] = [];
  if (dmRelation === 'generating') koBits.push('일간이 서로 상생하고');
  if (dmRelation === 'same') koBits.push('일간이 같은 오행이라 결이 비슷하고');
  if (dmRelation === 'overcoming') koBits.push('일간이 서로 상극이라 부딪힘이 있고');
  if (elementPoints >= 15) koBits.push('오행이 서로 부족한 부분을 채워 주며');
  if (dayBranchHarmony) koBits.push('일지가 육합을 이루고');
  if (dayBranchClash) koBits.push('일지가 서로 충하여 마찰이 있습니다');
  if (koBits.length === 0) koBits.push('두 사주의 전체적인 균형을 바탕으로');
  const summaryKo = `${koBits.join(' ').replace(/\s+$/, '')} — 종합 ${score}점(${grade.ko}).`;
  const summaryEn = `Overall compatibility ${score}/100 (${grade.en}). See breakdown for the deterministic components.`;

  return {
    meta: {
      engine: ENGINE_NAME,
      version: ENGINE_VERSION,
      deterministic: true,
      llmUsed: false as const,
      note: 'A deterministic, rule-based relational score for entertainment and reflection — not a prediction of relationship outcomes.',
    },
    score,
    grade,
    summary: { ko: summaryKo, en: summaryEn },
    tags,
    breakdown: [
      { key: 'base', label: { ko: '기본점', en: 'Base' }, points: 30, max: 30 },
      { key: 'elementComplement', label: { ko: '오행 보완', en: 'Five-element complement' }, points: elementPoints, max: 25 },
      { key: 'dayMasterRelation', label: { ko: '일간 관계', en: 'Day-master relation' }, points: dmPoints, max: 20 },
      { key: 'stemHarmony', label: { ko: '천간합', en: 'Stem combinations' }, points: stemHarmonyPoints, max: 10 },
      { key: 'branchHarmony', label: { ko: '지지 합(육합·삼합)', en: 'Branch harmony (six / three)' }, points: branchHarmonyPoints, max: 15 },
      { key: 'friction', label: { ko: '충(마찰) 감점', en: 'Clash deductions' }, points: -friction, max: 0 },
    ],
    relations: {
      dayMaster: {
        relation: dmRelation,
        description: dmLabel,
        a: { stem: coreA.dayMaster.ko, hanja: coreA.dayMaster.hanja, en: coreA.dayMaster.en, element: coreA.dayMaster.element },
        b: { stem: coreB.dayMaster.ko, hanja: coreB.dayMaster.hanja, en: coreB.dayMaster.en, element: coreB.dayMaster.element },
        points: dmPoints,
      },
      elementComplement: {
        ratio: Math.round(complementRatio * 100) / 100,
        points: elementPoints,
        details: complementDetails,
      },
      stemHarmonies: stemHarmonyHits.map((h) => ({ ...stripKind(h), type: h.kind })),
      stemClashes: stemClashHits.map((h) => ({ ...stripKind(h), type: h.kind })),
      branchSixHarmonies: sixHarmonyHits.map((h) => ({ ...stripKind(h), type: h.kind })),
      branchThreeHarmonies: threeHarmonyHits,
      branchClashes: branchClashHits.map((h) => ({ ...stripKind(h), type: h.kind })),
      frictionItems,
    },
    people: {
      a: personSummary(coreA),
      b: personSummary(coreB),
    },
    disclaimer: {
      ko: '궁합 점수는 전통 명리 규칙(오행 상생·천간합충·지지 합충)을 결정론적으로 계산한 참고값이며, 관계의 결과를 예측하지 않습니다.',
      en: 'The score is a deterministic application of classical rules (five-element cycles, stem/branch combinations and clashes). It is for reflection and entertainment, not a prediction.',
    },
  };
}

function personSummary(core: NatalCore) {
  return {
    input: {
      date: core.normalized.date,
      time: core.normalized.time,
      calendar: core.normalized.calendar,
      gender: core.normalized.gender,
    },
    eightCharacters: {
      ko: `${core.pillars.year.ganZhi.ko} ${core.pillars.month.ganZhi.ko} ${core.pillars.day.ganZhi.ko} ${core.pillars.time.ganZhi.ko}`,
      hanja: `${core.pillars.year.ganZhi.hanja} ${core.pillars.month.ganZhi.hanja} ${core.pillars.day.ganZhi.hanja} ${core.pillars.time.ganZhi.hanja}`,
      en: `${core.pillars.year.ganZhi.en} ${core.pillars.month.ganZhi.en} ${core.pillars.day.ganZhi.en} ${core.pillars.time.ganZhi.en}`,
    },
    pillars: {
      year: core.pillars.year.ganZhi,
      month: core.pillars.month.ganZhi,
      day: core.pillars.day.ganZhi,
      time: core.pillars.time.ganZhi,
    },
    dayMaster: core.dayMaster,
    fiveElements: fiveElementsOut(core.fiveElements),
    timeCorrection: {
      applied: core.correctionApplied,
      trueSolarTime: formatDateTime(core.trueSolar.trueSolarClockMs),
      totalCorrectionMinutes: Math.round(core.trueSolar.totalCorrectionMinutes * 100) / 100,
    },
  };
}
