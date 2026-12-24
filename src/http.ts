#!/usr/bin/env node
/**
 * HTTP entry point.
 *   POST /mcp                — MCP Streamable HTTP (stateless, JSON response)
 *   POST /v1/saju/chart      — REST: calculate_saju_chart
 *   POST /v1/saju/true-solar-time — REST: calculate_true_solar_time
 *   POST /v1/saju/compatibility   — REST: calculate_compatibility
 *   POST /v1/saju/ziwei           — REST: calculate_ziwei_chart
 *   POST /v1/saju/annual-fortune  — REST: get_annual_fortune_pillar
 *   GET  /v1/cities               — city presets
 *   GET  /health                  — health check
 *
 * The REST routes mirror openapi.json and are the intended RapidAPI/self-hosted
 * surface; /mcp is for remote MCP clients (Smithery, Glama, custom hosts).
 *
 * RapidAPI proxy secret: when the RAPIDAPI_PROXY_SECRET environment variable is
 * set, every /v1/* route requires the X-RapidAPI-Proxy-Secret header that the
 * RapidAPI gateway attaches to proxied calls. /health (and /) stay open for
 * uptime/platform health checks, and /mcp stays open for direct MCP clients
 * (Glama, remote MCP hosts) that do not pass through the RapidAPI proxy.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMcpServer } from './mcp.js';
import { ENGINE_INFO, TOOL_NAMES, listCities } from './api.js';
import {
  annualFortuneSchema,
  compatibilitySchema,
  sajuChartSchema,
  trueSolarTimeSchema,
  ziweiChartSchema,
} from './schemas.js';
import {
  runCalculateCompatibility,
  runCalculateSajuChart,
  runCalculateTrueSolarTime,
  runCalculateZiweiChart,
  runGetAnnualFortunePillar,
} from './api.js';
import { ZodError } from 'zod';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const MAX_BODY_BYTES = 1024 * 1024;
const RAPIDAPI_PROXY_SECRET = process.env.RAPIDAPI_PROXY_SECRET ?? '';

/**
 * True when the request carries the RapidAPI proxy secret. Constant-time
 * comparison; calls are rate-limited per RapidAPI key upstream.
 */
function hasValidProxySecret(req: IncomingMessage): boolean {
  const raw = req.headers['x-rapidapi-proxy-secret'];
  const provided = Array.isArray(raw) ? raw[0] : raw;
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(RAPIDAPI_PROXY_SECRET);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function cors(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id, Authorization');
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(payload));
  res.end(payload);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const text = await readBody(req);
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Request body is not valid JSON');
  }
}

function formatError(error: unknown): { status: number; body: { error: string; details?: unknown } } {
  if (error instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: 'Invalid input',
        details: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    };
  }
  if (error instanceof Error && (error.name === 'InputError' || error.message.includes('not valid JSON'))) {
    return { status: 400, body: { error: error.message } };
  }
  return { status: 500, body: { error: error instanceof Error ? error.message : String(error) } };
}

async function handleRest(pathname: string, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const routes: Record<string, (body: unknown) => unknown> = {
    '/v1/saju/chart': (body) => runCalculateSajuChart(sajuChartSchema.parse(body)),
    '/v1/saju/true-solar-time': (body) => runCalculateTrueSolarTime(trueSolarTimeSchema.parse(body)),
    '/v1/saju/compatibility': (body) => runCalculateCompatibility(compatibilitySchema.parse(body)),
    '/v1/saju/ziwei': (body) => runCalculateZiweiChart(ziweiChartSchema.parse(body)),
    '/v1/saju/annual-fortune': (body) => runGetAnnualFortunePillar(annualFortuneSchema.parse(body)),
  };
  const handler = routes[pathname];
  if (!handler) return false;
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed; use POST' });
    return true;
  }
  try {
    const body = await readJson(req);
    const result = handler(body ?? {});
    sendJson(res, 200, result);
  } catch (error) {
    const { status, body } = formatError(error);
    sendJson(res, status, body);
  }
  return true;
}

async function handleMcp(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    // Stateless mode does not offer a GET SSE stream or DELETE sessions.
    sendJson(res, 405, {
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed. Use POST /mcp (stateless Streamable HTTP).' },
      id: null,
    });
    return;
  }
  let body: unknown;
  try {
    body = await readJson(req);
  } catch (error) {
    sendJson(res, 400, { jsonrpc: '2.0', error: { code: -32700, message: (error as Error).message }, id: null });
    return;
  }
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  } catch (error) {
    if (!res.headersSent) {
      sendJson(res, 500, {
        jsonrpc: '2.0',
        error: { code: -32603, message: error instanceof Error ? error.message : String(error) },
        id: null,
      });
    }
  }
}

const server = createServer((req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const pathname = url.pathname;

  // RapidAPI gateway check: enforced only when RAPIDAPI_PROXY_SECRET is set.
  // /health (and /) and /mcp are deliberately exempt (see file header).
  if (RAPIDAPI_PROXY_SECRET && pathname.startsWith('/v1/') && !hasValidProxySecret(req)) {
    sendJson(res, 401, { error: 'Unauthorized: missing or invalid X-RapidAPI-Proxy-Secret header' });
    return;
  }

  if (req.method === 'GET' && (pathname === '/health' || pathname === '/')) {
    sendJson(res, 200, {
      status: 'ok',
      service: ENGINE_INFO.name,
      version: ENGINE_INFO.version,
      engines: { calendar: ENGINE_INFO.calendarEngine, ziwei: ENGINE_INFO.ziweiEngine },
      deterministic: true,
      tools: TOOL_NAMES,
      endpoints: ['/mcp', '/v1/saju/chart', '/v1/saju/true-solar-time', '/v1/saju/compatibility', '/v1/saju/ziwei', '/v1/saju/annual-fortune', '/v1/cities'],
    });
    return;
  }
  if (req.method === 'GET' && pathname === '/v1/cities') {
    sendJson(res, 200, { cities: listCities() });
    return;
  }
  if (pathname === '/mcp') {
    void handleMcp(req, res);
    return;
  }
  void handleRest(pathname, req, res).then((handled) => {
    if (!handled) sendJson(res, 404, { error: `Not found: ${pathname}` });
  });
});

server.listen(PORT, HOST, () => {
  process.stderr.write(
    `[k-saju-mcp] HTTP listening on http://${HOST}:${PORT} (MCP: /mcp, REST: /v1/saju/*; ` +
      `RapidAPI proxy secret: ${RAPIDAPI_PROXY_SECRET ? 'required on /v1/*' : 'not set (open)'})\n`,
  );
});
