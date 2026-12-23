import { describe, expect, it } from './harness.js';
import { calculateCompatibility } from '../dist/compatibility.js';

const personA = { date: '1995-02-05', time: '10:00', gender: 'male' as const, city: 'seoul' };
const personB = { date: '1996-08-20', time: '14:30', gender: 'female' as const, city: 'seoul' };

describe('calculate_compatibility', () => {
  const res = calculateCompatibility({ personA, personB });

  it('returns an integer score 0–100, a grade and KO/EN summary', () => {
    expect(Number.isInteger(res.score)).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(0);
    expect(res.score).toBeLessThanOrEqual(100);
    expect(res.grade.ko.length).toBeGreaterThan(0);
    expect(res.grade.en.length).toBeGreaterThan(0);
    expect(res.summary.ko).toContain(String(res.score));
    expect(res.summary.ko).toContain(res.grade.ko);
    expect(res.summary.en).toContain(res.grade.en);
    expect(res.disclaimer.ko).toContain('결정론적');
  });

  it('breakdown components add up to the score', () => {
    const sum = res.breakdown.reduce((s, b) => s + b.points, 0);
    expect(Math.round(sum)).toBe(res.score);
    expect(res.breakdown.map((b) => b.key)).toEqual([
      'base',
      'elementComplement',
      'dayMasterRelation',
      'stemHarmony',
      'branchHarmony',
      'friction',
    ]);
  });

  it('reports both people’s charts in KO/EN/Hanja', () => {
    expect(res.people.a.eightCharacters.hanja).toBe('乙亥 戊寅 丁卯 乙巳');
    expect(res.people.b.eightCharacters.hanja).toMatch(/^丙子 .+ .+ .+$/);
    expect(res.people.a.dayMaster.hanja).toBe('丁');
    expect(res.people.b.dayMaster.hanja.length).toBe(1);
  });

  it('lists the concrete relations it found', () => {
    expect(Array.isArray(res.relations.stemHarmonies)).toBe(true);
    expect(Array.isArray(res.relations.branchSixHarmonies)).toBe(true);
    expect(Array.isArray(res.relations.branchClashes)).toBe(true);
    expect(Array.isArray(res.relations.branchThreeHarmonies)).toBe(true);
    expect(['same', 'generating', 'overcoming']).toContain(res.relations.dayMaster.relation);
    // 巳(시지) ↔ 申(월지) is a six harmony; 寅(월지) ↔ 申(월지) is a clash
    expect(res.relations.branchSixHarmonies.some((h) => h.a.includes('巳') || h.b.includes('巳'))).toBe(true);
    expect(res.relations.branchClashes.some((h) => h.a.includes('寅') && h.b.includes('申'))).toBe(true);
    expect(res.relations.stemHarmonies.length).toBe(0);
  });

  it('is symmetric: swapping the two people gives the same score', () => {
    const swapped = calculateCompatibility({ personA: personB, personB: personA });
    expect(swapped.score).toBe(res.score);
    expect(swapped.grade.ko).toBe(res.grade.ko);
  });

  it('is deterministic: same input → identical output', () => {
    const again = calculateCompatibility({ personA, personB });
    expect(JSON.stringify(again)).toBe(JSON.stringify(res));
  });

  it('produces a spread of scores for different pairs (not constant)', () => {
    const scores = new Set<number>();
    const partners = [
      { date: '1990-01-01', time: '03:00', gender: 'female' as const, city: 'seoul' },
      { date: '1988-11-25', time: '18:20', gender: 'female' as const, city: 'seoul' },
      { date: '2000-06-15', time: '07:45', gender: 'female' as const, city: 'busan' },
      { date: '1973-09-22', time: '12:00', gender: 'male' as const, city: 'seoul' },
    ];
    for (const p of partners) scores.add(calculateCompatibility({ personA, personB: p }).score);
    expect(scores.size).toBeGreaterThan(1);
  });
});
