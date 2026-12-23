import { describe, expect, it, beforeAll, afterAll } from './harness.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const EXPECTED_TOOLS = [
  'calculate_compatibility',
  'calculate_saju_chart',
  'calculate_true_solar_time',
  'calculate_ziwei_chart',
  'get_annual_fortune_pillar',
];

function parseText(result: { content?: Array<{ type: string; text?: string }> }): any {
  const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
  return JSON.parse(text);
}

describe('MCP stdio protocol smoke test (real child process)', () => {
  let client: Client;
  let transport: StdioClientTransport;

  beforeAll(async () => {
    transport = new StdioClientTransport({
      command: process.execPath,
      args: ['dist/stdio.js'],
      cwd: projectRoot,
      stderr: 'pipe',
    });
    client = new Client({ name: 'k-saju-smoke-test', version: '1.0.0' });
    await client.connect(transport);
  }, 30000);

  afterAll(async () => {
    await client?.close();
  });

  it('lists exactly the 5 K-Saju tools with descriptions and input schemas', async () => {
    const list = await client.listTools();
    const names = list.tools.map((t) => t.name).sort();
    expect(names).toEqual(EXPECTED_TOOLS);
    for (const tool of list.tools) {
      expect(tool.description && tool.description.length).toBeGreaterThan(30);
      expect(tool.inputSchema.type).toBe('object');
    }
  });

  it('calls calculate_saju_chart', async () => {
    const res = await client.callTool({
      name: 'calculate_saju_chart',
      arguments: { date: '1995-02-05', time: '10:00', gender: 'male', city: 'seoul' },
    });
    expect(res.isError).toBeFalsy();
    const data = parseText(res as any);
    expect(data.eightCharacters.hanja).toBe('乙亥 戊寅 丁卯 乙巳');
    expect(data.pillars.year.ganZhi.ko).toBe('을해');
    expect(data.majorLuck.pillars.length).toBe(8);
    expect(data.timeCorrection.longitudeCorrectionMinutes).toBeCloseTo(-32.09, 2);
    expect(data.annualLuck.ganZhi.hanja).toBe('丁未');
  }, 15000);

  it('calls calculate_true_solar_time', async () => {
    const res = await client.callTool({
      name: 'calculate_true_solar_time',
      arguments: { date: '1995-02-05', time: '10:00', city: 'seoul' },
    });
    expect(res.isError).toBeFalsy();
    const data = parseText(res as any);
    expect(data.trueSolarTime).toBe('1995-02-05 09:14:13');
    expect(data.longitudeCorrectionMinutes).toBeCloseTo(-32.09, 2);
    expect(data.explanation.ko).toContain('균시차');
  }, 15000);

  it('calls calculate_compatibility', async () => {
    const res = await client.callTool({
      name: 'calculate_compatibility',
      arguments: {
        personA: { date: '1995-02-05', time: '10:00', gender: 'male', city: 'seoul' },
        personB: { date: '1996-08-20', time: '14:30', gender: 'female', city: 'seoul' },
      },
    });
    expect(res.isError).toBeFalsy();
    const data = parseText(res as any);
    expect(data.score).toBeGreaterThanOrEqual(0);
    expect(data.score).toBeLessThanOrEqual(100);
    expect(data.breakdown.length).toBe(6);
    expect(data.people.a.eightCharacters.hanja).toBe('乙亥 戊寅 丁卯 乙巳');
  }, 15000);

  it('calls calculate_ziwei_chart', async () => {
    const res = await client.callTool({
      name: 'calculate_ziwei_chart',
      arguments: { date: '1995-02-05', time: '10:00', gender: 'male', city: 'seoul' },
    });
    expect(res.isError).toBeFalsy();
    const data = parseText(res as any);
    expect(data.palaces.length).toBe(12);
    expect(data.palaces.filter((p: any) => p.isSoulPalace).length).toBe(1);
    expect(data.fourTransformations.length).toBe(4);
  }, 15000);

  it('calls get_annual_fortune_pillar', async () => {
    const res = await client.callTool({
      name: 'get_annual_fortune_pillar',
      arguments: { year: 2027 },
    });
    expect(res.isError).toBeFalsy();
    const data = parseText(res as any);
    expect(data.ganZhi.hanja).toBe('丁未');
    expect(data.liChun.start.kst).toContain('2027-02-04 10:46:18');
    expect(data.monthlyPillars.length).toBe(12);
  }, 15000);

  it('returns an MCP error result (not a crash) for invalid input', async () => {
    const res = await client.callTool({
      name: 'calculate_saju_chart',
      arguments: { date: '1995-13-40', time: '99:99', gender: 'male' },
    });
    expect(res.isError).toBe(true);
    const data = parseText(res as any);
    expect(typeof data.error).toBe('string');
  }, 15000);
});
