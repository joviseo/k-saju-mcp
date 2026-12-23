# K-Saju MCP 🔮

**Deterministic Korean Saju (사주팔자 · Four Pillars of Destiny) and Zi Wei Dou Shu (자미두수) MCP server** — with true solar time (진태양시) correction, compatibility (궁합) and annual fortune pillars (세운).

Every tool returns **Korean + Hanja + English** together, uses **no LLM** (same input → same output), and needs **no API key**. Built on the validated open-source engines [`lunar-typescript`](https://www.npmjs.com/package/lunar-typescript) (Korean calendar / BaZi maths) and [`iztro`](https://www.npmjs.com/package/iztro) (Zi Wei Dou Shu).

Operated alongside **사주풀이 조도령** — Korean saju & fortune reports at [www.sa-ju.co.kr](https://www.sa-ju.co.kr).

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%3E%3D20-green)

---

## Why this server

| Gap left by existing BaZi MCP servers (cantian-ai/bazi-mcp, openfate-ai/openfate-mcp, taijora/bazi-mcp) and K-Saju RapidAPI | K-Saju MCP |
| --- | --- |
| Chinese / English / Japanese only — no Korean output | **KO + EN + Hanja** on every label, star and explanation |
| Fixed KST or no timezone handling | **True solar time**: birthplace longitude correction (4 min/degree) **+ equation of time** |
| Four pillars only | Four pillars **+ 궁합 compatibility + 자미두수 12-palace chart + 세운 annual pillars** |
| Single pillar set | **대운 8 pillars, 세운 (default 2027 정미년), 월별 절기 pillars** |
| Hosted API only | **Local stdio MCP + Streamable HTTP + REST (OpenAPI 3.0.3)** in one package |
| LLM-agnostic but inconsistent | **100% deterministic**, fixed conventions documented below, 60 tests |

---

## Tools (5)

| Tool | What it returns |
| --- | --- |
| `calculate_saju_chart` | Full 사주팔자: 년·월·일·시주 (천간/지지 + 한자/한글/영문), 진태양시 보정 내역 (경도차·균시차), 오행 분포 (표면·지장간 포함), 십성, 지장간, 12운성, 대운 8개, 세운 (default 2027) |
| `calculate_true_solar_time` | 진태양시 = 표준시 + 경도 보정 + 균시차(NOAA): 보정값, 결과 시각, 날짜 이동 여부, 시지, KO/EN 설명 |
| `calculate_compatibility` | 두 사람 궁합: 오행 상생·보완, 일간 관계, 천간합/충, 지지 육합/삼합/충 → 0–100 점수, 등급, 태그, 상세 breakdown (KO/EN) |
| `calculate_ziwei_chart` | 자미두수 명반: 명궁·신궁·12궁, 주성/보성/잡성 (KO/Hanja/EN), 별 밝기(廟旺得利平不陷), 사화(녹·권·과·기), 명주·신주, 오행국, 12장생, 대한(10년 주기) |
| `get_annual_fortune_pillar` | 세운(연도 기본 2027 정미 丁未): 간지·오행·음양, 입춘 절입 시점 (CST/KST), 12개 월별 간지, 선택적 natal 십성·12운성·수(세는나이)·일지 합충 |

### Common birth input

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `date` | `YYYY-MM-DD` | required | Birth date (solar, or lunar when `calendar: "lunar"`) |
| `time` | `HH:mm` | required | Local civil birth time, 24h |
| `gender` | `male` \| `female` | required | Needed for 대운 direction and 자미두수 궁 |
| `calendar` | `solar` \| `lunar` | `solar` | Lunar dates support leap months: `lunarLeapMonth: true` |
| `city` | string | – | Preset: `seoul`, `busan`, `daegu`, `incheon`, `gwangju`, `daejeon`, `ulsan`, `sejong`, `suwon`, `jeju`, `chuncheon`, `gangneung`, `jeonju`, `cheongju`, `pohang`, `changwon`, plus `tokyo`, `osaka`, `beijing`, `shanghai`, `taipei`, `hong_kong`, `singapore`, `los_angeles`, `new_york`, `chicago`, `vancouver`, `toronto`, `london`, `paris`, `berlin`, `sydney`, `dubai`, `bangkok`, `hanoi`, `manila`, `utc` |
| `longitude` | number (°E) | – | Overrides the city longitude. Omit both `city` and `longitude` to skip longitude correction |
| `timezoneOffsetMinutes` | int | city preset / `540` | UTC offset of the civil time (KST = 540). Add 60 for DST if it applied |
| `applyTrueSolarTime` | boolean | `true` | Apply 진태양시 correction to day/hour pillars |
| `ziHourPolicy` | `jo` \| `ya` | `jo` | 23:00–23:59: `jo` 조자시 (day changes at 23:00) · `ya` 야자시 (day pillar stays today, hour pillar uses next-day 子時) |

---

## Quick start

### 1. Claude Code / Claude Desktop / Cursor (stdio)

```bash
# npm (once published)
claude mcp add k-saju -- npx -y k-saju-mcp

# directly from GitHub (works before the npm release — builds on install)
claude mcp add k-saju -- npx -y github:joviseo/k-saju-mcp
```

`claude_desktop_config.json` / Cursor `mcp.json`:

```json
{
  "mcpServers": {
    "k-saju": {
      "command": "npx",
      "args": ["-y", "k-saju-mcp"]
    }
  }
}
```

From a local checkout:

```bash
git clone https://github.com/joviseo/k-saju-mcp.git
cd k-saju-mcp
npm install          # runs the build (prepare)
node dist/stdio.js   # stdio MCP server
```

### 2. HTTP (MCP Streamable HTTP + REST)

```bash
npm run build
node dist/http.js                                  # http://localhost:8080
# or: PORT=8080 HOST=0.0.0.0 node dist/http.js
```

* `POST /mcp` — MCP Streamable HTTP (stateless, JSON response)
* `POST /v1/saju/chart` · `/v1/saju/true-solar-time` · `/v1/saju/compatibility` · `/v1/saju/ziwei` · `/v1/saju/annual-fortune` — REST, mirrored in [`openapi.json`](openapi.json)
* `GET /v1/cities` · `GET /health`

### 3. Docker

```bash
docker build -t k-saju-mcp .
docker run -i --rm k-saju-mcp                              # stdio (Glama)
docker run --rm -p 8080:8080 k-saju-mcp node dist/http.js  # HTTP mode
```

---

## Example calls

### `calculate_saju_chart`

```json
{
  "date": "1995-02-05",
  "time": "10:00",
  "gender": "male",
  "city": "seoul"
}
```

Response (abridged — every string is actually an object with `ko` / `hanja` / `en`):

```json
{
  "eightCharacters": { "ko": "을해 무인 정묘 을사", "hanja": "乙亥 戊寅 丁卯 乙巳", "en": "Yi-Hai Wu-Yin Ding-Mao Yi-Si" },
  "timeCorrection": {
    "applied": true,
    "civilTime": "1995-02-05T10:00:00+09:00",
    "longitudeCorrectionMinutes": -32.09,
    "equationOfTimeMinutes": -13.68,
    "totalCorrectionMinutes": -45.77,
    "trueSolarTime": "1995-02-05 09:14:13",
    "trueSolarHourBranch": { "ko": "사", "hanja": "巳", "en": "Si" }
  },
  "dayMaster": { "ko": "정", "hanja": "丁", "en": "Ding", "element": { "en": "Fire" } },
  "pillars": {
    "year": { "ganZhi": { "ko": "을해", "hanja": "乙亥", "en": "Yi-Hai" }, "tenGod": { "gan": { "ko": "편인" } }, "twelveStage": { "ko": "태" } },
    "month": { "ganZhi": { "ko": "무인", "hanja": "戊寅", "en": "Wu-Yin" }, "twelveStage": { "ko": "사" } },
    "day": { "ganZhi": { "ko": "정묘", "hanja": "丁卯", "en": "Ding-Mao" }, "twelveStage": { "ko": "병" } },
    "time": { "ganZhi": { "ko": "을사", "hanja": "乙巳", "en": "Yi-Si" }, "twelveStage": { "ko": "제왕" } }
  },
  "fiveElements": { "surface": { "wood": 4, "fire": 2, "earth": 1, "metal": 0, "water": 1 }, "dominant": ["Wood"], "lacking": [] },
  "majorLuck": {
    "direction": "backward",
    "pillars": [
      { "ganZhi": { "ko": "정축", "hanja": "丁丑" }, "startYear": 1995, "endYear": 2004, "tenGod": { "ko": "비견" } },
      "… 8 pillars total …"
    ]
  },
  "annualLuck": { "year": 2027, "ganZhi": { "ko": "정미", "hanja": "丁未" }, "liChun": { "start": { "kst": "2027-02-04 10:46:18 KST (UTC+9)" } } }
}
```

### `calculate_true_solar_time`

```json
{ "date": "1995-02-05", "time": "10:00", "city": "busan" }
```

→ longitude correction **−23.70 min** (129.0756° vs 135°), equation of time **−13.68 min**, true solar time **09:22:37**, all with KO/EN explanations.

### `calculate_compatibility`

```json
{
  "personA": { "date": "1995-02-05", "time": "10:00", "gender": "male", "city": "seoul" },
  "personB": { "date": "1996-08-20", "time": "14:30", "gender": "female", "city": "seoul" }
}
```

→ `score: 80`, `grade: { ko: "찰떡궁합", en: "Excellent Match" }`, tags `오행 보완 / 일간 상생 / 지지 육합 / 지지 삼합 / 지지 충`, breakdown `base 30 + element 25 + dayMaster 20 + stem 0 + branch 9 − friction 4`, plus the exact stem/branch relation lists.

### `calculate_ziwei_chart`

```json
{ "date": "1995-02-05", "time": "10:00", "gender": "male", "city": "seoul" }
```

→ 12 palaces (명궁 命宮 / 신궁, 주성 14, 보성·잡성, 밝기 廟旺得利平不陷), 사화 `천기 록 · 천량 권 · 자미 과 · 태음 기`, 명주·신주, 오행국 `수이국 水二局`, 대한 ranges.

### `get_annual_fortune_pillar`

```json
{ "year": 2027, "birth": { "date": "1995-02-05", "time": "10:00", "gender": "male", "city": "seoul" } }
```

→ `정미 丁未` (fire over earth), 입춘 **2027-02-04 10:46:18 KST** (09:46:18 CST engine reading), 12 monthly pillars `임인 → 계축`, natal `tenGod 비견 · twelveStage 관대 · nominalAge 33`.

---

## Conventions (deterministic, documented)

* **Year/Month pillars — astronomical instant.** Solar-term boundaries come from `lunar-typescript`'s jieqi table, which is computed on a **China Standard Time (UTC+8)** clock. Input civil time is converted to UTC, then to UTC+8, so Li Chun for a KST birth is at **KST = CST + 1 h** (e.g. 1995-02-04 16:12 KST). Births before/after that instant get 甲戌 / 乙亥.
* **Day/Hour pillars — local sky.** They follow the local calendar day and, when `applyTrueSolarTime` is on (default), the **true solar time** = civil time + 4 min × (longitude − standard meridian) + equation of time (NOAA approximation). Seoul (126.978°E, KST) → **−32.09 min** longitude + EoT.
* **23:00–23:59 (자시).** `ziHourPolicy: "jo"` (default, Korean 조자시설) starts the next day at 23:00; `"ya"` (야자시설) keeps the day pillar and uses the next-day 子時 hour pillar. 00:00–00:59 is always the new day.
* **대운 (major luck).** Traditional 3 days = 1 year method (`lunar-typescript getYun(gender, sect=1)`), direction by year-stem yin/yang × gender; returns 8 pillars with start/end year, nominal (세는) age and international age.
* **십성 · 지장간 · 12운성.** Computed from the classical ten-god rule and the twelve-stage table (양간 순행 · 음간 역행), cross-checked against the engine in tests.
* **자미두수.** `iztro 2.7.1` called in `ko-KR`, `zh-TW` (Hanja) and `en-US`, merged per palace index. Year stem four transformations (사화) are iztro's standard table. 23:00 handled by `ziHourPolicy` (`jo` → next day early Zi `timeIndex 0`; `ya` → `timeIndex 12`).
* **No LLM, no network, no clock dependence.** Every output is a pure function of the input.
* **Entertainment / reflection.** 궁합 score and charts are rule-based reference values; they do not predict outcomes or substitute for professional advice.

### Known limits

* Korean and Chinese lunar calendars can differ by one day when a new moon falls between 00:00 and 01:00 KST; the engine's lunar tables are China-based.
* Historical daylight-saving (e.g. Korea 1987–1988) is not applied automatically — pass `timezoneOffsetMinutes` (e.g. 600) when needed.
* City presets use standard-time UTC offsets; add DST via `timezoneOffsetMinutes`.
* Supported range: years 1900–2100.

---

## Project layout

```
src/
  constants.ts      천간·지지·오행·십성·12운성·합충 tables, city presets
  time.ts           true solar time (longitude + EoT), UTC+8 engine clock, helpers
  saju.ts           사주팔자, 오행, 십성, 지장간, 12운성, 대운, 세운
  compatibility.ts  궁합 scoring & relations
  ziwei.ts          자미두수 chart (iztro, 3 locales merged)
  schemas.ts        zod input schemas (MCP + REST)
  api.ts            shared call layer
  mcp.ts            MCP server (5 tools)
  stdio.ts          stdio entry (bin: k-saju-mcp)
  http.ts           HTTP entry (/mcp + /v1 REST)
tests/              60 tests: unit, conventions, MCP stdio smoke (real child process)
openapi.json        OpenAPI 3.0.3 (RapidAPI / api.sa-ju.co.kr)
smithery.yaml       Smithery config (stdio, no config)
glama.json          Glama maintainer claim
Dockerfile          Glama / remote deployment
```

```bash
npm run build       # tsc → dist/
npm test            # build + 60 tests (node:test via tsx)
npm run typecheck
npm run start          # stdio
npm run start:http     # http://localhost:8080
```

---

## Deployment status & next steps

| Channel | Status | Remaining step |
| --- | --- | --- |
| GitHub `joviseo/k-saju-mcp` | Local git repo committed, **not pushed** | User confirms → create public repo & push |
| npm `k-saju-mcp` | Source ready (`bin`, `files`, `prepare`) | `npm login && npm publish` |
| Smithery | `smithery.yaml` ready | Publish via Smithery GitHub/dashboard → needs public GitHub repo (or published npm) |
| Glama | `glama.json` + `Dockerfile` ready | Claim listing on glama.ai (GitHub login as `joviseo`) |
| RapidAPI | `openapi.json` ready | Deploy `node dist/http.js` on a host (e.g. `api.sa-ju.co.kr`), create RapidAPI API from the OpenAPI spec |

---

## 한국어 요약

**K-Saju MCP**는 한국어 사주(사주팔자) 서비스를 위한 결정론적 MCP 서버입니다.

* **툴 5종**: `calculate_saju_chart`(사주팔자·오행·십성·지장간·12운성·대운 8개·세운) · `calculate_true_solar_time`(진태양시: 경도 보정 + 균시차) · `calculate_compatibility`(궁합 0–100점·등급·태그) · `calculate_ziwei_chart`(자미두수 12궁·주성/보성·사화) · `get_annual_fortune_pillar`(연도별 세운, 기본 2027 정미년 丁未, 입춘 시각, 월별 간지).
* **모든 결과가 KO + 漢字 + EN** 동시 출력이고, LLM을 쓰지 않아 같은 입력이면 같은 결과가 나옵니다. API 키도 필요 없습니다.
* **진태양시**: 표준시 + 경도차(4분/도) + 균시차(NOAA). 서울(126.978°, KST)은 경도 보정 **약 −32분**.
* **입춘 경계**: 절기 시각은 천문 시점 기준(엔진 표기 UTC+8, KST는 +1시간) — 1995-02-03은 甲戌, 1995-02-05는 乙亥.
* **야자시/조자시**: `ziHourPolicy`로 선택 (기본 `jo` 조자시 — 23:00부터 다음 날; `ya`는 야자시).
* **설치**: `claude mcp add k-saju -- npx -y github:joviseo/k-saju-mcp` (npm 배포 후 `npx -y k-saju-mcp`).
* **HTTP/REST**: `node dist/http.js` → `/mcp`(Streamable HTTP), `/v1/saju/*` (스펙: [`openapi.json`](openapi.json)).
* 운영 중인 한국 사주 리포트 서비스 **사주풀이 조도령** — <https://www.sa-ju.co.kr> (심화 리포트·자미두수·궁합 등).

> 참고: 궁합 점수와 각 명반은 전통 명리·자미두수 규칙을 결정론적으로 계산한 참고값이며, 관계나 미래를 단정하지 않습니다.

---

## License

[MIT](LICENSE) © Joviseo · [사주풀이 조도령](https://www.sa-ju.co.kr)
