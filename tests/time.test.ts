import { describe, expect, it } from './harness.js';
import {
  computeTrueSolarTime,
  equationOfTimeMinutes,
  formatUtcOffset,
  iztroTimeIndex,
  parseDate,
  parseTime,
  resolveLocation,
  clockFromParts,
  hourBranchIndex,
  InputError,
} from '../dist/time.js';
import { runCalculateTrueSolarTime } from '../dist/api.js';

describe('equation of time', () => {
  it('is about −13.7 minutes in early February (sundial behind clock)', () => {
    const utc = Date.UTC(1995, 1, 5, 1, 0, 0); // 1995-02-05 10:00 KST
    const eot = equationOfTimeMinutes(utc);
    expect(eot).toBeGreaterThan(-15);
    expect(eot).toBeLessThan(-12.5);
  });

  it('is near +16 minutes in early November', () => {
    const eot = equationOfTimeMinutes(Date.UTC(2026, 10, 3, 3, 0, 0));
    expect(eot).toBeGreaterThan(15);
    expect(eot).toBeLessThan(17);
  });
});

describe('true solar time', () => {
  const civil = clockFromParts({ year: 1995, month: 2, day: 5 }, parseTime('10:00'));
  const r = computeTrueSolarTime(civil, 540, 126.978);

  it('applies −32 minutes of longitude correction for Seoul (126.978°E vs 135°E)', () => {
    expect(r.longitudeCorrectionMinutes).toBeCloseTo(4 * (126.978 - 135), 5);
    expect(r.longitudeCorrectionMinutes).toBeGreaterThan(-32.2);
    expect(r.longitudeCorrectionMinutes).toBeLessThan(-32.0);
    expect(r.standardMeridianDegrees).toBe(135);
  });

  it('adds the equation of time and yields a true solar time around 09:14', () => {
    expect(r.totalCorrectionMinutes).toBeCloseTo(r.longitudeCorrectionMinutes + r.equationOfTimeMinutes, 6);
    expect(r.totalCorrectionMinutes).toBeGreaterThan(-47);
    expect(r.totalCorrectionMinutes).toBeLessThan(-44);
const t = new Date(r.trueSolarClockMs);
    expect(t.getUTCHours()).toBe(9);
    expect(t.getUTCMinutes()).toBeGreaterThanOrEqual(12);
    expect(t.getUTCMinutes()).toBeLessThanOrEqual(15);
  });

  it('Busan (129.0756°E) has a smaller correction (−23.7 min)', () => {
    const rb = computeTrueSolarTime(civil, 540, 129.0756);
    expect(rb.longitudeCorrectionMinutes).toBeCloseTo(-23.7, 1);
  });

  it('defaults longitude correction to zero when no location is supplied', () => {
    const rn = computeTrueSolarTime(civil, 540, null);
    expect(rn.longitudeCorrectionMinutes).toBe(0);
    expect(rn.totalCorrectionMinutes).toBeCloseTo(rn.equationOfTimeMinutes, 6);
  });

  it('flags a shifted day when correction pushes past midnight', () => {
    const late = clockFromParts({ year: 1995, month: 2, day: 5 }, parseTime('00:30'));
    const rl = computeTrueSolarTime(late, 540, 126.978);
    expect(rl.shiftedDay).toBe(true);
  });
});

describe('location presets and parsing', () => {
  it('resolves city presets with their longitude and offset', () => {
    const seoul = resolveLocation({ city: 'seoul' });
    expect(seoul.longitude).toBe(126.978);
    expect(seoul.timezoneOffsetMinutes).toBe(540);
    const jeju = resolveLocation({ city: 'jeju' });
    expect(jeju.longitude).toBe(126.5312);
    const la = resolveLocation({ city: 'los_angeles' });
    expect(la.timezoneOffsetMinutes).toBe(-480);
    expect(la.city?.utcOffsetMinutes).toBe(-480);
  });

  it('explicit longitude / offset override the city', () => {
    const l = resolveLocation({ city: 'seoul', longitude: 129.0756, timezoneOffsetMinutes: 540 });
    expect(l.longitude).toBe(129.0756);
    expect(l.city?.key).toBe('seoul');
  });

  it('rejects unknown city and malformed date/time', () => {
    expect(() => resolveLocation({ city: 'atlantis' })).toThrow(InputError);
    expect(() => parseDate('1995-02-30')).toThrow(InputError);
    expect(() => parseTime('24:00')).toThrow(InputError);
  });

  it('formats UTC offsets and iztro time indices', () => {
    expect(formatUtcOffset(540)).toBe('+09:00');
    expect(formatUtcOffset(-300)).toBe('-05:00');
    expect(iztroTimeIndex(0)).toBe(0);
    expect(iztroTimeIndex(1)).toBe(1);
    expect(iztroTimeIndex(10)).toBe(5);
    expect(iztroTimeIndex(23)).toBe(12);
    expect(hourBranchIndex(23)).toBe(0);
    expect(hourBranchIndex(9)).toBe(5);
  });
});

describe('calculate_true_solar_time API', () => {
  it('returns the full breakdown with explanations in KO and EN', () => {
    const res = runCalculateTrueSolarTime({ date: '1995-02-05', time: '10:00', city: 'busan', applyTrueSolarTime: true });
    expect(res.applied).toBe(true);
    expect(res.longitudeDegrees).toBeCloseTo(129.0756, 3);
    expect(res.longitudeCorrectionMinutes).toBeCloseTo(-23.7, 1);
    expect(res.equationOfTimeMinutes).toBeLessThan(-12);
    expect(res.trueSolarTime.startsWith('1995-02-05 09:')).toBe(true);
    expect(res.trueSolarHourBranch.hanja).toBe('巳');
    expect(res.dayOfYear).toBe(36);
    expect(res.utcInstant).toBe('1995-02-05T01:00:00Z');
    expect(res.explanation.ko).toContain('경도 보정');
    expect(res.explanation.en).toContain('longitude correction');
    expect(res.formula.en).toContain('equation of time');
  });
});
