import { describe, expect, it } from './harness.js';
import { runGetAnnualFortunePillar } from '../dist/api.js';

describe('get_annual_fortune_pillar', () => {
  it('defaults to 2027 정미년 (丁未) with fire-over-earth elements', () => {
    const r = runGetAnnualFortunePillar({ year: 2027 });
    expect(r.year).toBe(2027);
    expect(r.ganZhi).toEqual({ ko: '정미', hanja: '丁未', en: 'Ding-Wei' });
    expect(r.stem.hanja).toBe('丁');
    expect(r.branch.hanja).toBe('未');
    expect(r.stem.element.key).toBe('fire');
    expect(r.branch.element.key).toBe('earth');
    expect(r.branch.zodiac.ko).toBe('양');
    expect(r.yinYangKo).toBe('음음');
  });

  it('resolves the Li Chun instant in both CST (engine) and KST (+1h)', () => {
    const r = runGetAnnualFortunePillar({ year: 2027 });
    expect(r.liChun.name.hanja).toBe('立春');
    expect(r.liChun.start.chinaStandardTime).toBe('2027-02-04 09:46:18');
    expect(r.liChun.start.kst).toBe('2027-02-04 10:46:18 KST (UTC+9)');
    expect(r.liChun.start.kstIso).toBe('2027-02-04T10:46:18+09:00');
    expect(r.liChun.nextLiChun.kst).toBe('2028-02-04 16:31:13 KST (UTC+9)');
  });

  it('lists 12 monthly pillars beginning with 寅月 (壬寅 for a 丁 year)', () => {
    const r = runGetAnnualFortunePillar({ year: 2027 });
    expect(r.monthlyPillars.length).toBe(12);
    expect(r.monthlyPillars[0].ganZhi).toEqual({ ko: '임인', hanja: '壬寅', en: 'Ren-Yin' });
    expect(r.monthlyPillars[0].startsAtJieQi.ko).toBe('입춘');
    expect(r.monthlyPillars[1].ganZhi.hanja).toBe('癸卯');
    expect(r.monthlyPillars[11].ganZhi.hanja).toBe('癸丑');
    expect(r.monthlyPillars[11].startsAtJieQi.ko).toBe('소한');
    for (let i = 1; i < 12; i++) {
      expect(r.monthlyPillars[i].startsAt.kstMs).toBeGreaterThan(r.monthlyPillars[i - 1].startsAt.kstMs);
    }
  });

  it('adds natal ten-god / twelve stage / age when birth details are supplied', () => {
    const r = runGetAnnualFortunePillar({
      year: 2027,
      birth: { date: '1995-02-05', time: '10:00', gender: 'male', city: 'seoul' },
    });
    expect(r.natal).toBeDefined();
    expect(r.natal!.dayMaster.hanja).toBe('丁');
    expect(r.natal!.tenGod.ko).toBe('비견');
    expect(r.natal!.twelveStage.ko).toBe('관대');
    expect(r.natal!.nominalAge).toBe(33);
    expect(r.natal!.annualBranchVsDayBranch.relation).toBe('none');
  });

  it('computes other years correctly (2025 을사, 2026 병오, 2024 갑진)', () => {
    expect(runGetAnnualFortunePillar({ year: 2025 }).ganZhi.hanja).toBe('乙巳');
    expect(runGetAnnualFortunePillar({ year: 2026 }).ganZhi.hanja).toBe('丙午');
    expect(runGetAnnualFortunePillar({ year: 2024 }).ganZhi.hanja).toBe('甲辰');
  });

  it('rejects out-of-range years', () => {
    expect(() => runGetAnnualFortunePillar({ year: 1800 })).toThrow();
  });
});
