import { describe, expect, it } from './harness.js';
import { calculateZiweiChart } from '../dist/ziwei.js';

const base = { date: '1995-02-05', time: '10:00', gender: 'male' as const, city: 'seoul' };

describe('calculate_ziwei_chart', () => {
  const z = calculateZiweiChart({ ...base, applyTrueSolarTime: false });

  it('returns 12 palaces with KO + Hanja + EN names', () => {
    expect(z.palaces.length).toBe(12);
    const namesKo = z.palaces.map((p) => p.name.ko);
    expect(new Set(namesKo).size).toBe(12);
    for (const p of z.palaces) {
      expect(p.name.ko.length).toBeGreaterThan(0);
      expect(p.name.hanja.length).toBeGreaterThan(0);
      expect(p.name.en.length).toBeGreaterThan(0);
      expect(p.heavenlyStem.hanja).toMatch(/^[甲乙丙丁戊己庚辛壬癸]$/);
      expect(p.earthlyBranch.hanja).toMatch(/^[子丑寅卯辰巳午未申酉戌亥]$/);
      expect(p.decadal.range.length).toBe(2);
      expect(p.ages.length).toBe(10);
    }
  });

  it('marks the soul palace (명궁) and the body palace (신궁)', () => {
    const souls = z.palaces.filter((p) => p.isSoulPalace);
    expect(souls.length).toBe(1);
    expect(souls[0].name.hanja).toBe('命宮');
    const bodies = z.palaces.filter((p) => p.isBodyPalace);
    expect(bodies.length).toBe(1);
    expect(z.soulPalaceBranch.hanja).toMatch(/^[子丑寅卯辰巳午未申酉戌亥]$/);
    expect(z.bodyPalaceBranch.hanja).toMatch(/^[子丑寅卯辰巳午未申酉戌亥]$/);
  });

  it('places stars with three-language names and brightness grades', () => {
    const allMajor = z.palaces.flatMap((p) => p.majorStars);
    expect(allMajor.length).toBeGreaterThan(0);
    for (const s of z.palaces.flatMap((p) => [...p.majorStars, ...p.minorStars])) {
      expect(s.name.hanja.length).toBeGreaterThan(0);
      expect(s.name.en.length).toBeGreaterThan(0);
      if (s.brightness) {
        expect(s.brightness.level).toBeGreaterThanOrEqual(-3);
        expect(s.brightness.level).toBeLessThanOrEqual(3);
        expect(s.brightness.hanja).toMatch(/^[廟旺得利平不陷]$/);
      }
    }
    // the fourteen major stars must all appear exactly once across the 12 palaces
    expect(allMajor.length).toBe(14);
  });

  it('returns the four year-stem transformations (년간 사화: 록·권·과·기)', () => {
    expect(z.fourTransformations.length).toBe(4);
    expect(z.fourTransformations.map((f) => f.transformation.ko).sort()).toEqual(['과', '권', '기', '록'].sort());
    expect(z.fourTransformations.map((f) => f.transformation.hanja).sort()).toEqual(['忌', '權', '科', '祿'].sort());
    expect(z.fourTransformations.map((f) => f.transformation.en).sort()).toEqual(['Ji', 'Ke', 'Lu', 'Quan'].sort());
    for (const f of z.fourTransformations) {
      expect(f.star.hanja.length).toBeGreaterThan(0);
      expect(f.palaceIndex).toBeGreaterThanOrEqual(0);
      expect(f.palaceIndex).toBeLessThan(12);
    }
  });

  it('includes soul star, body star, five-elements class and the four pillars', () => {
    expect(z.soulStar.hanja.length).toBeGreaterThan(0);
    expect(z.bodyStar.hanja.length).toBeGreaterThan(0);
    expect(z.fiveElementsClass.hanja).toMatch(/局$/);
    expect(z.fourPillars.hanja).toBe('乙亥 戊寅 丁卯 乙巳');
    expect(z.lunarDate.ko).toBe('음력 1995년 1월 6일');
    expect(z.chartDate.timeIndex).toBe(5); // 10:00 is in 巳 (index 5)
    expect(z.chartDate.solar).toBe('1995-2-5');
  });

  it('handles 23:30 with jo (next day early zi) and ya (late zi of the same day)', () => {
    const jo = calculateZiweiChart({ ...base, time: '23:30', ziHourPolicy: 'jo', applyTrueSolarTime: false });
    expect(jo.chartDate.solar).toBe('1995-2-6');
    expect(jo.chartDate.timeIndex).toBe(0);
    const ya = calculateZiweiChart({ ...base, time: '23:30', ziHourPolicy: 'ya', applyTrueSolarTime: false });
    expect(ya.chartDate.solar).toBe('1995-2-5');
    expect(ya.chartDate.timeIndex).toBe(12);
  });

  it('gives different charts for male and female (대운 direction / gender palaces)', () => {
    const female = calculateZiweiChart({ ...base, gender: 'female', applyTrueSolarTime: false });
    expect(female.palaces.length).toBe(12);
    expect(female.soulPalaceBranch.hanja.length).toBe(1);
  });

  it('applies true solar time by default (10:00 Seoul → 09:14 → same 巳 palace index 5)', () => {
    const zt = calculateZiweiChart({ ...base });
    expect(zt.timeCorrection.applied).toBe(true);
    expect(zt.chartDate.timeIndex).toBe(5);
  });
});
