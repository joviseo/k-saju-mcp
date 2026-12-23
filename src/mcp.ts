/**
 * MCP server wiring: 5 tools over the shared API layer.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  annualFortuneShape,
  compatibilityShape,
  sajuChartShape,
  trueSolarTimeShape,
  ziweiChartShape,
  type AnnualFortuneArgs,
  type CompatibilityArgs,
  type SajuChartArgs,
  type TrueSolarTimeArgs,
  type ZiweiChartArgs,
} from './schemas.js';
import {
  ENGINE_INFO,
  runCalculateCompatibility,
  runCalculateSajuChart,
  runCalculateTrueSolarTime,
  runCalculateZiweiChart,
  runGetAnnualFortunePillar,
} from './api.js';

const INSTRUCTIONS = [
  'K-Saju MCP — deterministic Korean Saju (사주팔자 / Four Pillars) and Zi Wei Dou Shu (자미두수) calculators.',
  'Every tool returns a structured JSON document localized in Korean (KO), Hanja (漢字) and English (EN).',
  'No LLM is used inside the tools: the same input always gives the same output.',
  'Typical flow: calculate_saju_chart for a full natal chart (pillars, ten gods, hidden stems, twelve stages, five elements, major luck, annual luck);',
  'calculate_true_solar_time to inspect the true-solar-time correction; calculate_compatibility for a two-person 궁합 score;',
  'calculate_ziwei_chart for a 12-palace Zi Wei Dou Shu chart; get_annual_fortune_pillar for a year\'s 세운 pillar and Li Chun instant.',
  'When no birthplace is given, pass city (e.g. "seoul") or longitude so longitude correction is applied; KST is the default timezone.',
].join(' ');

function jsonResult(value: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
  };
}

function errorResult(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify({ error: message }) }],
  };
}

function run<T>(fn: () => T) {
  try {
    return jsonResult(fn());
  } catch (error) {
    return errorResult(error);
  }
}

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export function createMcpServer(): McpServer {
  const server = new McpServer(
    { name: 'k-saju', version: ENGINE_INFO.version },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    'calculate_saju_chart',
    {
      title: 'Calculate Korean Saju chart (사주팔자)',
      description:
        'Compute a full Four Pillars chart (사주팔자) deterministically in KO/EN/Hanja. ' +
        'Input: birth date/time (solar or lunar), gender, optional birthplace (city preset or longitude), UTC offset, true-solar-time and 23:00 zi-hour options. ' +
        'Returns: year/month/day/hour pillars (heavenly stem + earthly branch with 한자·한글·English), true solar time breakdown (longitude correction + equation of time), ' +
        'five-element distribution (오행 분포), ten gods (십성), hidden stems (지장간), twelve stages (12운성), major luck pillars (대운 8), and the annual luck pillar (세운, default 2027 정미년). ' +
        'Korean service: 사주풀이 조도령 (https://www.sa-ju.co.kr).',
      inputSchema: sajuChartShape,
      annotations: { ...READ_ONLY, title: 'Calculate Korean Saju chart (사주팔자)' },
    },
    (args: SajuChartArgs) => run(() => runCalculateSajuChart(args)),
  );

  server.registerTool(
    'calculate_true_solar_time',
    {
      title: 'Calculate true solar time (진태양시)',
      description:
        'Compute the true solar time (진태양시) for a birth date/time and birthplace longitude (or city preset) with a UTC offset. ' +
        'Returns the longitude correction (4 minutes per degree from the standard meridian), the equation of time (균시차, NOAA formula), ' +
        'total correction, the resulting true solar time, whether the date shifted, the corresponding two-hour branch (시지), and KO/EN explanations.',
      inputSchema: trueSolarTimeShape,
      annotations: { ...READ_ONLY, title: 'Calculate true solar time (진태양시)' },
    },
    (args: TrueSolarTimeArgs) => run(() => runCalculateTrueSolarTime(args)),
  );

  server.registerTool(
    'calculate_compatibility',
    {
      title: 'Calculate two-person compatibility (궁합)',
      description:
        'Deterministic 궁합 (compatibility) between two people from their birth details. ' +
        'Computes both natal charts, then scores five-element complementarity (오행 상생/보완), day-master relation, heavenly-stem combinations/clashes (천간합·충), ' +
        'earthly-branch six harmonies / three harmonies / clashes (육합·삼합·충), and returns a 0–100 score, grade, summary tags and a full breakdown (KO/EN).',
      inputSchema: compatibilityShape,
      annotations: { ...READ_ONLY, title: 'Calculate two-person compatibility (궁합)' },
    },
    (args: CompatibilityArgs) => run(() => runCalculateCompatibility(args)),
  );

  server.registerTool(
    'calculate_ziwei_chart',
    {
      title: 'Calculate Zi Wei Dou Shu natal chart (자미두수 명반)',
      description:
        'Compute a Zi Wei Dou Shu (자미두수) natal chart with iztro 2.7.1 and return it in KO + Hanja + EN. ' +
        'Returns the 12 palaces (명궁·신궁 포함), heavenly stems/earthly branches of each palace, major/minor/adjective stars with brightness (廟旺得利平不陷) and four transformations (사화), ' +
        'soul star (명주) / body star (신주), five-elements class (오행국), twelve growth stages, and decade ranges. ' +
        '23:00 is handled by ziHourPolicy (jo = next day early Zi hour, ya = late Zi hour of the same day).',
      inputSchema: ziweiChartShape,
      annotations: { ...READ_ONLY, title: 'Calculate Zi Wei Dou Shu natal chart (자미두수 명반)' },
    },
    (args: ZiweiChartArgs) => run(() => runCalculateZiweiChart(args)),
  );

  server.registerTool(
    'get_annual_fortune_pillar',
    {
      title: 'Get the annual fortune pillar (세운) for a year',
      description:
        'Return the annual luck pillar (세운 / 年運) for a Gregorian year (default 2027, 정미년 丁未): gan-zhi in KO/EN/Hanja, stem & branch elements, yin-yang, ' +
        'the exact Li Chun (입춘) instant that starts the year (engine CST reading and KST reading), the 12 monthly pillars of that year with their jieqi start times, ' +
        'and — when birth details are supplied — the ten-god (십성), twelve stage (12운성), nominal age and day-branch relation for that person.',
      inputSchema: annualFortuneShape,
      annotations: { ...READ_ONLY, title: 'Get the annual fortune pillar (세운) for a year' },
    },
    (args: AnnualFortuneArgs) => run(() => runGetAnnualFortunePillar(args)),
  );

  return server;
}
