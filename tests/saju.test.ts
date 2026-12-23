import { describe, expect, it } from './harness.js';
import { calculateSajuChart, computeNatal, tenGodOf, twelveStageOf } from '../dist/saju.js';
import { ELEMENT_ORDER } from '../dist/constants.js';

const base = { date: '1995-02-05', time: '10:00', gender: 'male' as const, city: 'seoul' };

describe('calculate_saju_chart — core pillars', () => {
  it('computes the reference chart 1995-02-05 10:00 Seoul (no correction) = 乙亥 戊寅 丁卯 乙巳', () => {
    const r = calculateSajuChart({ ...base, applyTrueSolarTime: false });
    expect(r.eightCharacters.hanja).toBe('乙亥 戊寅 丁卯 乙巳');
    expect(r.eightCharacters.ko).toBe('을해 무인 정묘 을사');
    expect(r.pillars.year.ganZhi).toEqual({ ko: '을해', hanja: '乙亥', en: 'Yi-Hai' });
    expect(r.pillars.day.gan.hanja).toBe('丁');
    expect(r.dayMaster.element.en).toBe('Fire');
  });

  it('matches the engine ten-god / twelve-stage values for the reference chart', () => {
    const r = calculateSajuChart({ ...base, applyTrueSolarTime: false });
    expect(r.pillars.year.tenGod.gan.ko).toBe('편인');
    expect(r.pillars.year.tenGod.zhi.map((h) => h.tenGod.ko)).toEqual(['정관', '정인']);
    expect(r.pillars.month.tenGod.gan.ko).toBe('상관');
    expect(r.pillars.day.tenGod.gan.ko).toBe('일간');
    expect(r.pillars.time.tenGod.gan.ko).toBe('편인');
    expect(r.pillars.year.twelveStage.ko).toBe('태');
    expect(r.pillars.month.twelveStage.ko).toBe('사');
    expect(r.pillars.day.twelveStage.ko).toBe('병');
    expect(r.pillars.time.twelveStage.ko).toBe('제왕');
  });

  it('exposes hidden stems, ten gods and 12 stages in KO/EN/Hanja', () => {
    const r = calculateSajuChart({ ...base, applyTrueSolarTime: false });
    const dayHidden = r.pillars.day.hiddenStems;
    expect(dayHidden.length).toBe(1);
    expect(dayHidden[0].stem.hanja).toBe('乙');
    expect(dayHidden[0].tenGod.ko).toBe('편인');
    expect(dayHidden[0].tenGod.en).toBe('Indirect Resource');
    expect(r.pillars.time.hiddenStems.map((h) => h.stem.hanja)).toEqual(['丙', '庚', '戊']);
    expect(r.pillars.time.tenGod.zhi.map((h) => h.tenGod.ko)).toEqual(['겁재', '정재', '상관']);
  });

  it('changes the year pillar across Li Chun (1995-02-03 → 甲戌, 1995-02-05 → 乙亥)', () => {
    const before = calculateSajuChart({ ...base, date: '1995-02-03', applyTrueSolarTime: false });
    const after = calculateSajuChart({ ...base, date: '1995-02-05', applyTrueSolarTime: false });
    expect(before.pillars.year.ganZhi.hanja).toBe('甲戌');
    expect(after.pillars.year.ganZhi.hanja).toBe('乙亥');
    expect(before.pillars.month.ganZhi.hanja).toBe('丁丑');
    expect(after.pillars.month.ganZhi.hanja).toBe('戊寅');
  });

  it('uses the exact Li Chun instant (1995-02-04 16:12 KST) for the year boundary', () => {
    // 16:00 KST is still before Li Chun → 甲戌; 16:30 KST is after → 乙亥.
    const before = calculateSajuChart({ ...base, date: '1995-02-04', time: '16:00', applyTrueSolarTime: false });
    const after = calculateSajuChart({ ...base, date: '1995-02-04', time: '16:30', applyTrueSolarTime: false });
    expect(before.pillars.year.ganZhi.hanja).toBe('甲戌');
    expect(after.pillars.year.ganZhi.hanja).toBe('乙亥');
  });
});

describe('true solar time correction', () => {
  it('applies about −46 minutes for Seoul (longitude −32.1 + EoT −13.7)', () => {
    const r = calculateSajuChart({ ...base });
    expect(r.timeCorrection.applied).toBe(true);
    expect(r.timeCorrection.longitudeCorrectionMinutes).toBeCloseTo(-32.09, 2);
    expect(r.timeCorrection.equationOfTimeMinutes).toBeLessThan(-12.5);
    expect(r.timeCorrection.totalCorrectionMinutes).toBeGreaterThan(-47);
    expect(r.timeCorrection.totalCorrectionMinutes).toBeLessThan(-44);
    expect(r.timeCorrection.trueSolarTime.startsWith('1995-02-05 09:1')).toBe(true);
    expect(r.timeCorrection.trueSolarHourBranch.hanja).toBe('巳');
    expect(r.timeCorrection.localClockTime).toBe(r.timeCorrection.trueSolarTime);
  });

  it('can change the hour pillar when correction crosses a two-hour boundary', () => {
    // 09:20 KST − 45.8 min → ~08:34 → 辰時 (07:00–08:59) instead of 巳時 (09:00–10:59)
    const corrected = calculateSajuChart({ ...base, time: '09:20' });
    const raw = calculateSajuChart({ ...base, time: '09:20', applyTrueSolarTime: false });
    expect(raw.pillars.time.zhi.hanja).toBe('巳');
    expect(corrected.pillars.time.zhi.hanja).toBe('辰');
  });

  it('does not apply the correction when no location is given', () => {
    const r = calculateSajuChart({ date: '1995-02-05', time: '10:00', gender: 'male' });
    expect(r.timeCorrection.applied).toBe(false);
    expect(r.timeCorrection.longitudeDegrees).toBeNull();
    expect(r.timeCorrection.appliedCorrectionMinutes).toBe(0);
    expect(r.eightCharacters.hanja).toBe('乙亥 戊寅 丁卯 乙巳');
  });
});

describe('zi-hour (야자시 / 조자시) handling at 23:30', () => {
  const jo = calculateSajuChart({ ...base, time: '23:30', ziHourPolicy: 'jo', applyTrueSolarTime: false });
  const ya = calculateSajuChart({ ...base, time: '23:30', ziHourPolicy: 'ya', applyTrueSolarTime: false });

  it('jo (조자시, default): the day pillar moves to the next day (戊辰) with 壬子 hour', () => {
    expect(jo.pillars.day.ganZhi.hanja).toBe('戊辰');
    expect(jo.pillars.time.ganZhi.hanja).toBe('壬子');
    expect(jo.input.ziHourPolicy).toBe('jo');
  });

  it('ya (야자시): the day pillar stays 丁卯 while the hour pillar is still 壬子', () => {
    expect(ya.pillars.day.ganZhi.hanja).toBe('丁卯');
    expect(ya.pillars.time.ganZhi.hanja).toBe('壬子');
  });

  it('early zi hour (00:30) is the new day in both policies', () => {
    for (const policy of ['jo', 'ya'] as const) {
      const r = calculateSajuChart({ ...base, time: '00:30', ziHourPolicy: policy, applyTrueSolarTime: false });
      expect(r.pillars.day.ganZhi.hanja).toBe('丁卯');
      expect(r.pillars.time.ganZhi.hanja).toBe('庚子');
    }
  });

  it('defaults to jo', () => {
    const r = calculateSajuChart({ ...base, time: '23:30', applyTrueSolarTime: false });
    expect(r.input.ziHourPolicy).toBe('jo');
    expect(r.pillars.day.ganZhi.hanja).toBe('戊辰');
  });
});

describe('five elements, lunar input, major luck, annual luck', () => {
  it('counts surface elements over the 8 characters and adds hidden stems', () => {
    const r = calculateSajuChart({ ...base, applyTrueSolarTime: false });
    const surfaceTotal = ELEMENT_ORDER.reduce((sum, e) => sum + r.fiveElements.surface[e].count, 0);
    const hiddenTotal = ELEMENT_ORDER.reduce((sum, e) => sum + r.fiveElements.surface[e].countWithHiddenStems, 0);
    expect(surfaceTotal).toBe(8);
    expect(hiddenTotal).toBeGreaterThan(8);
    expect(r.fiveElements.surface.wood.ko).toBe('목');
    expect(r.fiveElements.surface.wood.en).toBe('Wood');
    expect(r.fiveElements.yinYang.yang + r.fiveElements.yinYang.yin).toBe(8);
    // 乙亥 戊寅 丁卯 乙巳 → wood 4, fire 2, earth 1, metal 0, water 1
    expect(r.fiveElements.surface.wood.count).toBe(4);
    expect(r.fiveElements.surface.metal.count).toBe(0);
  });

  it('accepts a lunar leap-month date (2020 윤4월 1일 → 2020-05-23)', () => {
    const r = calculateSajuChart({
      calendar: 'lunar',
      date: '2020-04-01',
      lunarLeapMonth: true,
      time: '10:00',
      gender: 'female',
      city: 'seoul',
      applyTrueSolarTime: false,
    });
    expect(r.timeCorrection.civilTime.startsWith('2020-05-23T10:00:00+09:00')).toBe(true);
    expect(r.lunarDate.ko).toBe('음력 2020년 윤4월 1일');
    expect(r.lunarDate.isLeapMonth).toBe(true);
    expect(r.eightCharacters.hanja).toBe('庚子 辛巳 丙寅 癸巳');
  });

  it('returns 8 major-luck pillars starting 1995 with backward direction for this male 乙-year chart', () => {
    const r = calculateSajuChart({ ...base });
    expect(r.majorLuck.pillars.length).toBe(8);
    expect(r.majorLuck.direction).toBe('backward');
    expect(r.majorLuck.pillars[0].ganZhi.hanja).toBe('丁丑');
    expect(r.majorLuck.pillars[0].startYear).toBe(1995);
    expect(r.majorLuck.pillars[0].endYear).toBe(2004);
    expect(r.majorLuck.pillars[7].ganZhi.hanja).toBe('庚午');
    expect(r.majorLuck.pillars[0].tenGod.ko).toBe('비견');
    expect(r.majorLuck.startSolarDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.majorLuck.startAfter.months).toBeGreaterThanOrEqual(0);
  });

  it('reverses direction for a female born in the same 乙 year (forward)', () => {
    const r = calculateSajuChart({ ...base, gender: 'female' });
    expect(r.majorLuck.direction).toBe('forward');
    expect(r.majorLuck.pillars[0].ganZhi.hanja === '己卯').toBe(true);
    expect(r.majorLuck.pillars[0].startYear).toBe(2004);
  });

  it('includes the annual luck pillar for 2027 (정미 丁未) by default', () => {
    const r = calculateSajuChart({ ...base });
    expect(r.annualLuck.year).toBe(2027);
    expect(r.annualLuck.ganZhi).toEqual({ ko: '정미', hanja: '丁未', en: 'Ding-Wei' });
    expect(r.annualLuck.stem.element.en).toBe('Fire');
    expect(r.annualLuck.branch.element.en).toBe('Earth');
    expect(r.annualLuck.liChun.start.kst).toContain('2027-02-04 10:46:18');
    expect(r.annualLuck.natal?.tenGod.ko).toBe('비견');
  });
});

describe('helper rules', () => {
  it('tenGodOf reproduces the engine table for all day masters', () => {
    // 甲 day master: 甲 비견, 乙 겁재, 丙 식신, 丁 상관, 戊 편재, 己 정재, 庚 편관, 辛 정관, 壬 편인, 癸 정인
    const jia = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => tenGodOf(0, t).valueOf());
    expect(jia).toEqual([
      'bijian',
      'jiecai',
      'shishen',
      'shangguan',
      'piancai',
      'zhengcai',
      'pianguan',
      'zhengguan',
      'pianyin',
      'zhengyin',
    ]);
    // 丁 day master (index 3): 戊 상관, 庚 정재, 壬 정관, 甲 정인
    expect(tenGodOf(3, 4)).toBe('shangguan');
    expect(tenGodOf(3, 6)).toBe('zhengcai');
    expect(tenGodOf(3, 8)).toBe('zhengguan');
    expect(tenGodOf(3, 0)).toBe('zhengyin');
  });

  it('twelveStageOf follows the classical table', () => {
    expect(twelveStageOf('甲', 11).ko).toBe('장생'); // 甲 長生 亥
    expect(twelveStageOf('丙', 2).ko).toBe('장생'); // 丙 長生 寅
    expect(twelveStageOf('丁', 9).ko).toBe('장생'); // 丁 長生 酉
    expect(twelveStageOf('癸', 3).ko).toBe('장생'); // 癸 長生 卯
    expect(twelveStageOf('庚', 5).ko).toBe('장생'); // 庚 長生 巳
  });

  it('computeNatal gives access to both engine clocks', () => {
    const core = computeNatal({ ...base });
    expect(core.cstParts.day === 5 || core.cstParts.day === 4).toBe(true);
    expect(core.dayMaster.hanja).toBe('丁');
    expect(core.localParts.hour).toBe(9); // corrected 09:14
  });
});
