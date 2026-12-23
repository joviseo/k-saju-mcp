/**
 * Zod input schemas shared by the MCP tools and the REST API.
 */

import { z } from 'zod';

export const birthShape = {
  calendar: z
    .enum(['solar', 'lunar'])
    .default('solar')
    .describe('"solar" (양력, default) or "lunar" (음력). For a leap lunar month pass lunarLeapMonth=true.'),
  date: z
    .string()
    .describe('Birth date in YYYY-MM-DD (solar date, or lunar date when calendar="lunar"). Years 1900–2100.'),
  time: z.string().describe('Birth time in 24-hour HH:mm, local civil time (e.g. "09:30").'),
  gender: z.enum(['male', 'female']).describe('Gender; needed for 대운 (major luck) direction and Zi Wei Dou Shu palaces.'),
  lunarLeapMonth: z
    .boolean()
    .default(false)
    .describe('Set true when calendar="lunar" and the month is a leap month (윤달).'),
  city: z
    .string()
    .optional()
    .describe(
      'City preset for birthplace: seoul, busan, daegu, incheon, gwangju, daejeon, ulsan, sejong, suwon, jeju, chuncheon, gangneung, jeonju, cheongju, pohang, changwon, tokyo, osaka, beijing, shanghai, taipei, hong_kong, singapore, los_angeles, new_york, chicago, vancouver, toronto, london, paris, berlin, sydney, dubai, bangkok, hanoi, manila, utc. Sets longitude and default UTC offset.',
    ),
  longitude: z
    .number()
    .optional()
    .describe('Birthplace longitude in degrees, east positive (e.g. Seoul 126.978). Overrides the city longitude. Omit both city and longitude to skip longitude correction.'),
  timezoneOffsetMinutes: z
    .number()
    .int()
    .optional()
    .describe('UTC offset of the birth civil time in minutes (KST = 540, default; or the city preset offset). Add 60 for daylight saving if it applied.'),
  applyTrueSolarTime: z
    .boolean()
    .default(true)
    .describe('Apply 진태양시 (true solar time = civil time + longitude correction + equation of time) to the day/hour pillars. Default true.'),
  ziHourPolicy: z
    .enum(['jo', 'ya'])
    .default('jo')
    .describe('23:00–23:59 handling: "jo" = 조자시설 (new day starts at 23:00, default in Korea), "ya" = 야자시설 (day pillar stays same day, hour pillar uses next day 子時).'),
} as const;

export const birthObjectSchema = z.object(birthShape);

export const sajuChartShape = {
  ...birthShape,
  annualYear: z
    .number()
    .int()
    .default(2027)
    .describe('Target year for the annual luck pillar (세운), default 2027 (정미년).'),
} as const;

export const sajuChartSchema = z.object(sajuChartShape);

export const trueSolarTimeShape = {
  date: z.string().describe('Birth date YYYY-MM-DD (solar).'),
  time: z.string().describe('Birth time HH:mm, local civil time.'),
  city: z.string().optional().describe('City preset (seoul, busan, jeju, …).'),
  longitude: z.number().optional().describe('Longitude in degrees, east positive. Overrides city longitude.'),
  timezoneOffsetMinutes: z.number().int().optional().describe('UTC offset in minutes (KST = 540; default 540 or the city preset).'),
  applyTrueSolarTime: z.boolean().default(true).describe('Whether the correction is marked as applied to the chart.'),
} as const;

export const trueSolarTimeSchema = z.object(trueSolarTimeShape);

export const compatibilityShape = {
  personA: birthObjectSchema.describe('First person (birth details).'),
  personB: birthObjectSchema.describe('Second person (birth details).'),
} as const;

export const compatibilitySchema = z.object(compatibilityShape);

export const ziweiChartShape = {
  ...birthShape,
} as const;

export const ziweiChartSchema = z.object(ziweiChartShape);

export const annualFortuneShape = {
  year: z.number().int().default(2027).describe('Gregorian year of the annual pillar, default 2027 (정미년 丁未).'),
  birth: birthObjectSchema
    .optional()
    .describe('Optional birth details. When given, the result also returns the ten-god, twelve-stage and day-branch relation of that natal chart to this year.'),
} as const;

export const annualFortuneSchema = z.object(annualFortuneShape);

export type SajuChartArgs = z.infer<typeof sajuChartSchema>;
export type TrueSolarTimeArgs = z.infer<typeof trueSolarTimeSchema>;
export type CompatibilityArgs = z.infer<typeof compatibilitySchema>;
export type ZiweiChartArgs = z.infer<typeof ziweiChartSchema>;
export type AnnualFortuneArgs = z.infer<typeof annualFortuneSchema>;
