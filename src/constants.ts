/**
 * Static reference tables for Korean Saju (사주) / Zi Wei Dou Shu (자미두수).
 *
 * Every lookup here is a deterministic, classical mapping (천간/지지/오행/십성/12운성).
 * Nothing in this file depends on the request or the clock.
 */

export type ElementKey = 'wood' | 'fire' | 'earth' | 'metal' | 'water';
export type YinYang = 'yang' | 'yin';

export interface ElementInfo {
  key: ElementKey;
  ko: string;
  en: string;
  hanja: string;
}

export const ELEMENTS: Record<ElementKey, ElementInfo> = {
  wood: { key: 'wood', ko: '목', en: 'Wood', hanja: '木' },
  fire: { key: 'fire', ko: '화', en: 'Fire', hanja: '火' },
  earth: { key: 'earth', ko: '토', en: 'Earth', hanja: '土' },
  metal: { key: 'metal', ko: '금', en: 'Metal', hanja: '金' },
  water: { key: 'water', ko: '수', en: 'Water', hanja: '水' },
};

export const ELEMENT_ORDER: ElementKey[] = ['wood', 'fire', 'earth', 'metal', 'water'];

/** Element that the given element generates (상생: 목→화→토→금→수→목). */
export const GENERATES: Record<ElementKey, ElementKey> = {
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
  metal: 'water',
  water: 'wood',
};

/** Element that the given element overcomes (상극: 목→토→수→화→금→목). */
export const OVERCOMES: Record<ElementKey, ElementKey> = {
  wood: 'earth',
  earth: 'water',
  water: 'fire',
  fire: 'metal',
  metal: 'wood',
};

/** Element that generates the given element. */
export const GENERATED_BY: Record<ElementKey, ElementKey> = {
  fire: 'wood',
  earth: 'fire',
  metal: 'earth',
  water: 'metal',
  wood: 'water',
};

/** Element that overcomes the given element. */
export const OVERCOME_BY: Record<ElementKey, ElementKey> = {
  earth: 'wood',
  water: 'earth',
  fire: 'water',
  metal: 'fire',
  wood: 'metal',
};

export interface StemInfo {
  index: number;
  hanja: string;
  ko: string;
  en: string;
  element: ElementKey;
  yinYang: YinYang;
}

/** Heavenly stems (천간) in standard order: 甲(0) … 癸(9). */
export const STEMS: StemInfo[] = [
  { index: 0, hanja: '甲', ko: '갑', en: 'Jia', element: 'wood', yinYang: 'yang' },
  { index: 1, hanja: '乙', ko: '을', en: 'Yi', element: 'wood', yinYang: 'yin' },
  { index: 2, hanja: '丙', ko: '병', en: 'Bing', element: 'fire', yinYang: 'yang' },
  { index: 3, hanja: '丁', ko: '정', en: 'Ding', element: 'fire', yinYang: 'yin' },
  { index: 4, hanja: '戊', ko: '무', en: 'Wu', element: 'earth', yinYang: 'yang' },
  { index: 5, hanja: '己', ko: '기', en: 'Ji', element: 'earth', yinYang: 'yin' },
  { index: 6, hanja: '庚', ko: '경', en: 'Geng', element: 'metal', yinYang: 'yang' },
  { index: 7, hanja: '辛', ko: '신', en: 'Xin', element: 'metal', yinYang: 'yin' },
  { index: 8, hanja: '壬', ko: '임', en: 'Ren', element: 'water', yinYang: 'yang' },
  { index: 9, hanja: '癸', ko: '계', en: 'Gui', element: 'water', yinYang: 'yin' },
];

export interface BranchInfo {
  index: number;
  hanja: string;
  ko: string;
  en: string;
  element: ElementKey;
  yinYang: YinYang;
  zodiac: { ko: string; en: string };
  /** Traditional Korean two-hour period (시진) for this branch. */
  hours: string;
}

/** Earthly branches (지지) in standard order: 子(0) … 亥(11). */
export const BRANCHES: BranchInfo[] = [
  { index: 0, hanja: '子', ko: '자', en: 'Zi', element: 'water', yinYang: 'yang', zodiac: { ko: '쥐', en: 'Rat' }, hours: '23:00-00:59' },
  { index: 1, hanja: '丑', ko: '축', en: 'Chou', element: 'earth', yinYang: 'yin', zodiac: { ko: '소', en: 'Ox' }, hours: '01:00-02:59' },
  { index: 2, hanja: '寅', ko: '인', en: 'Yin', element: 'wood', yinYang: 'yang', zodiac: { ko: '호랑이', en: 'Tiger' }, hours: '03:00-04:59' },
  { index: 3, hanja: '卯', ko: '묘', en: 'Mao', element: 'wood', yinYang: 'yin', zodiac: { ko: '토끼', en: 'Rabbit' }, hours: '05:00-06:59' },
  { index: 4, hanja: '辰', ko: '진', en: 'Chen', element: 'earth', yinYang: 'yang', zodiac: { ko: '용', en: 'Dragon' }, hours: '07:00-08:59' },
  { index: 5, hanja: '巳', ko: '사', en: 'Si', element: 'fire', yinYang: 'yin', zodiac: { ko: '뱀', en: 'Snake' }, hours: '09:00-10:59' },
  { index: 6, hanja: '午', ko: '오', en: 'Wu', element: 'fire', yinYang: 'yang', zodiac: { ko: '말', en: 'Horse' }, hours: '11:00-12:59' },
  { index: 7, hanja: '未', ko: '미', en: 'Wei', element: 'earth', yinYang: 'yin', zodiac: { ko: '양', en: 'Goat' }, hours: '13:00-14:59' },
  { index: 8, hanja: '申', ko: '신', en: 'Shen', element: 'metal', yinYang: 'yang', zodiac: { ko: '원숭이', en: 'Monkey' }, hours: '15:00-16:59' },
  { index: 9, hanja: '酉', ko: '유', en: 'You', element: 'metal', yinYang: 'yin', zodiac: { ko: '닭', en: 'Rooster' }, hours: '17:00-18:59' },
  { index: 10, hanja: '戌', ko: '술', en: 'Xu', element: 'earth', yinYang: 'yang', zodiac: { ko: '개', en: 'Dog' }, hours: '19:00-20:59' },
  { index: 11, hanja: '亥', ko: '해', en: 'Hai', element: 'water', yinYang: 'yin', zodiac: { ko: '돼지', en: 'Pig' }, hours: '21:00-22:59' },
];

export type TenGodKey =
  | 'bijian'
  | 'jiecai'
  | 'shishen'
  | 'shangguan'
  | 'piancai'
  | 'zhengcai'
  | 'pianguan'
  | 'zhengguan'
  | 'pianyin'
  | 'zhengyin'
  | 'dayMaster';

export interface TenGodInfo {
  key: TenGodKey;
  ko: string;
  en: string;
  hanja: string;
}

export const TEN_GODS: Record<TenGodKey, TenGodInfo> = {
  bijian: { key: 'bijian', ko: '비견', en: 'Companion', hanja: '比肩' },
  jiecai: { key: 'jiecai', ko: '겁재', en: 'Rob Wealth', hanja: '劫財' },
  shishen: { key: 'shishen', ko: '식신', en: 'Eating God', hanja: '食神' },
  shangguan: { key: 'shangguan', ko: '상관', en: 'Hurting Officer', hanja: '傷官' },
  piancai: { key: 'piancai', ko: '편재', en: 'Indirect Wealth', hanja: '偏財' },
  zhengcai: { key: 'zhengcai', ko: '정재', en: 'Direct Wealth', hanja: '正財' },
  pianguan: { key: 'pianguan', ko: '편관', en: 'Seven Killings', hanja: '偏官' },
  zhengguan: { key: 'zhengguan', ko: '정관', en: 'Direct Officer', hanja: '正官' },
  pianyin: { key: 'pianyin', ko: '편인', en: 'Indirect Resource', hanja: '偏印' },
  zhengyin: { key: 'zhengyin', ko: '정인', en: 'Direct Resource', hanja: '正印' },
  dayMaster: { key: 'dayMaster', ko: '일간', en: 'Day Master', hanja: '日主' },
};

/** Simplified/traditional Chinese labels returned by lunar-typescript → TenGodKey. */
export const TEN_GOD_LOOKUP: Record<string, TenGodKey> = {
  比肩: 'bijian',
  劫财: 'jiecai',
  劫財: 'jiecai',
  食神: 'shishen',
  伤官: 'shangguan',
  傷官: 'shangguan',
  偏财: 'piancai',
  偏財: 'piancai',
  正财: 'zhengcai',
  正財: 'zhengcai',
  七杀: 'pianguan',
  七殺: 'pianguan',
  偏官: 'pianguan',
  正官: 'zhengguan',
  偏印: 'pianyin',
  正印: 'zhengyin',
  日主: 'dayMaster',
  日元: 'dayMaster',
};

export type StageKey =
  | 'changsheng'
  | 'muyu'
  | 'guandai'
  | 'linguan'
  | 'diwang'
  | 'shuai'
  | 'bing'
  | 'si'
  | 'mu'
  | 'jue'
  | 'tai'
  | 'yang';

export interface StageInfo {
  key: StageKey;
  ko: string;
  en: string;
  hanja: string;
}

/** 12 stages of life (십이운성) in the usual order. */
export const TWELVE_STAGES: Record<StageKey, StageInfo> = {
  changsheng: { key: 'changsheng', ko: '장생', en: 'Birth', hanja: '長生' },
  muyu: { key: 'muyu', ko: '목욕', en: 'Bath', hanja: '沐浴' },
  guandai: { key: 'guandai', ko: '관대', en: 'Coming of Age', hanja: '冠帶' },
  linguan: { key: 'linguan', ko: '임관', en: 'Office', hanja: '臨官' },
  diwang: { key: 'diwang', ko: '제왕', en: 'Peak', hanja: '帝旺' },
  shuai: { key: 'shuai', ko: '쇠', en: 'Decline', hanja: '衰' },
  bing: { key: 'bing', ko: '병', en: 'Sickness', hanja: '病' },
  si: { key: 'si', ko: '사', en: 'Death', hanja: '死' },
  mu: { key: 'mu', ko: '묘', en: 'Tomb', hanja: '墓' },
  jue: { key: 'jue', ko: '절', en: 'Extinction', hanja: '絕' },
  tai: { key: 'tai', ko: '태', en: 'Conception', hanja: '胎' },
  yang: { key: 'yang', ko: '양', en: 'Nurture', hanja: '養' },
};

export const STAGE_LOOKUP: Record<string, StageKey> = {
  长生: 'changsheng',
  長生: 'changsheng',
  沐浴: 'muyu',
  冠带: 'guandai',
  冠帶: 'guandai',
  临官: 'linguan',
  臨官: 'linguan',
  帝旺: 'diwang',
  衰: 'shuai',
  病: 'bing',
  死: 'si',
  墓: 'mu',
  绝: 'jue',
  絕: 'jue',
  胎: 'tai',
  养: 'yang',
  養: 'yang',
};

/**
 * Twelve-stage (십이운성) lookup: [day-stem hanja][branch index 0..11].
 * Generated from lunar-typescript EightChar.getDiShi() for every stem and
 * cross-checked in tests. 양간은 순행, 음간은 역행.
 */
export const TWELVE_STAGE_BY_STEM: Record<string, StageKey[]> = {
  甲: ['muyu', 'guandai', 'linguan', 'diwang', 'shuai', 'bing', 'si', 'mu', 'jue', 'tai', 'yang', 'changsheng'],
  乙: ['bing', 'shuai', 'diwang', 'linguan', 'guandai', 'muyu', 'changsheng', 'yang', 'tai', 'jue', 'mu', 'si'],
  丙: ['tai', 'yang', 'changsheng', 'muyu', 'guandai', 'linguan', 'diwang', 'shuai', 'bing', 'si', 'mu', 'jue'],
  丁: ['jue', 'mu', 'si', 'bing', 'shuai', 'diwang', 'linguan', 'guandai', 'muyu', 'changsheng', 'yang', 'tai'],
  戊: ['tai', 'yang', 'changsheng', 'muyu', 'guandai', 'linguan', 'diwang', 'shuai', 'bing', 'si', 'mu', 'jue'],
  己: ['jue', 'mu', 'si', 'bing', 'shuai', 'diwang', 'linguan', 'guandai', 'muyu', 'changsheng', 'yang', 'tai'],
  庚: ['si', 'mu', 'jue', 'tai', 'yang', 'changsheng', 'muyu', 'guandai', 'linguan', 'diwang', 'shuai', 'bing'],
  辛: ['changsheng', 'yang', 'tai', 'jue', 'mu', 'si', 'bing', 'shuai', 'diwang', 'linguan', 'guandai', 'muyu'],
  壬: ['diwang', 'shuai', 'bing', 'si', 'mu', 'jue', 'tai', 'yang', 'changsheng', 'muyu', 'guandai', 'linguan'],
  癸: ['linguan', 'guandai', 'muyu', 'changsheng', 'yang', 'tai', 'jue', 'mu', 'si', 'bing', 'shuai', 'diwang'],
};

/** Stem combination (천간합) pairs by stem index. */
export const STEM_HARMONIES: ReadonlyArray<readonly [number, number]> = [
  [0, 5], // 甲己
  [1, 6], // 乙庚
  [2, 7], // 丙辛
  [3, 8], // 丁壬
  [4, 9], // 戊癸
];

/** Stem clash (천간충) pairs by stem index. */
export const STEM_CLASHES: ReadonlyArray<readonly [number, number]> = [
  [0, 6], // 甲庚
  [1, 7], // 乙辛
  [2, 8], // 丙壬
  [3, 9], // 丁癸
];

/** Branch six-harmony (육합) pairs by branch index. */
export const BRANCH_SIX_HARMONIES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], // 子丑
  [2, 11], // 寅亥
  [3, 10], // 卯戌
  [4, 9], // 辰酉
  [5, 8], // 巳申
  [6, 7], // 午未
];

/** Branch three-harmony (삼합) groups with their resulting element. */
export const BRANCH_THREE_HARMONIES: ReadonlyArray<{ branches: readonly [number, number, number]; element: ElementKey }> = [
  { branches: [8, 0, 4], element: 'water' }, // 申子辰 수국
  { branches: [11, 3, 7], element: 'wood' }, // 亥卯未 목국
  { branches: [2, 6, 10], element: 'fire' }, // 寅午戌 화국
  { branches: [5, 9, 1], element: 'metal' }, // 巳酉丑 금국
];

/** Branch clashes (충) by branch index. */
export const BRANCH_CLASHES: ReadonlyArray<readonly [number, number]> = [
  [0, 6], // 子午
  [1, 7], // 丑未
  [2, 8], // 寅申
  [3, 9], // 卯酉
  [4, 10], // 辰戌
  [5, 11], // 巳亥
];

export interface CityPreset {
  key: string;
  ko: string;
  en: string;
  country: string;
  longitude: number;
  /** Standard-time UTC offset in minutes (no DST). Pass timezoneOffsetMinutes to override. */
  utcOffsetMinutes: number;
}

/**
 * City presets. Korean cities all share KST (UTC+9).
 * International presets carry their standard-time offset; add DST by passing
 * `timezoneOffsetMinutes` explicitly.
 */
export const CITIES: Record<string, CityPreset> = {
  seoul: { key: 'seoul', ko: '서울', en: 'Seoul', country: 'KR', longitude: 126.978, utcOffsetMinutes: 540 },
  busan: { key: 'busan', ko: '부산', en: 'Busan', country: 'KR', longitude: 129.0756, utcOffsetMinutes: 540 },
  daegu: { key: 'daegu', ko: '대구', en: 'Daegu', country: 'KR', longitude: 128.6014, utcOffsetMinutes: 540 },
  incheon: { key: 'incheon', ko: '인천', en: 'Incheon', country: 'KR', longitude: 126.7052, utcOffsetMinutes: 540 },
  gwangju: { key: 'gwangju', ko: '광주', en: 'Gwangju', country: 'KR', longitude: 126.8526, utcOffsetMinutes: 540 },
  daejeon: { key: 'daejeon', ko: '대전', en: 'Daejeon', country: 'KR', longitude: 127.3845, utcOffsetMinutes: 540 },
  ulsan: { key: 'ulsan', ko: '울산', en: 'Ulsan', country: 'KR', longitude: 129.3114, utcOffsetMinutes: 540 },
  sejong: { key: 'sejong', ko: '세종', en: 'Sejong', country: 'KR', longitude: 127.289, utcOffsetMinutes: 540 },
  suwon: { key: 'suwon', ko: '수원', en: 'Suwon', country: 'KR', longitude: 127.0286, utcOffsetMinutes: 540 },
  jeju: { key: 'jeju', ko: '제주', en: 'Jeju', country: 'KR', longitude: 126.5312, utcOffsetMinutes: 540 },
  chuncheon: { key: 'chuncheon', ko: '춘천', en: 'Chuncheon', country: 'KR', longitude: 127.7342, utcOffsetMinutes: 540 },
  gangneung: { key: 'gangneung', ko: '강릉', en: 'Gangneung', country: 'KR', longitude: 128.8761, utcOffsetMinutes: 540 },
  jeonju: { key: 'jeonju', ko: '전주', en: 'Jeonju', country: 'KR', longitude: 127.1479, utcOffsetMinutes: 540 },
  cheongju: { key: 'cheongju', ko: '청주', en: 'Cheongju', country: 'KR', longitude: 127.4897, utcOffsetMinutes: 540 },
  pohang: { key: 'pohang', ko: '포항', en: 'Pohang', country: 'KR', longitude: 129.365, utcOffsetMinutes: 540 },
  changwon: { key: 'changwon', ko: '창원', en: 'Changwon', country: 'KR', longitude: 128.6811, utcOffsetMinutes: 540 },
  tokyo: { key: 'tokyo', ko: '도쿄', en: 'Tokyo', country: 'JP', longitude: 139.6917, utcOffsetMinutes: 540 },
  osaka: { key: 'osaka', ko: '오사카', en: 'Osaka', country: 'JP', longitude: 135.5023, utcOffsetMinutes: 540 },
  beijing: { key: 'beijing', ko: '베이징', en: 'Beijing', country: 'CN', longitude: 116.4074, utcOffsetMinutes: 480 },
  shanghai: { key: 'shanghai', ko: '상하이', en: 'Shanghai', country: 'CN', longitude: 121.4737, utcOffsetMinutes: 480 },
  taipei: { key: 'taipei', ko: '타이베이', en: 'Taipei', country: 'TW', longitude: 121.5654, utcOffsetMinutes: 480 },
  hong_kong: { key: 'hong_kong', ko: '홍콩', en: 'Hong Kong', country: 'HK', longitude: 114.1694, utcOffsetMinutes: 480 },
  singapore: { key: 'singapore', ko: '싱가포르', en: 'Singapore', country: 'SG', longitude: 103.8198, utcOffsetMinutes: 480 },
  los_angeles: { key: 'los_angeles', ko: '로스앤젤레스', en: 'Los Angeles', country: 'US', longitude: -118.2437, utcOffsetMinutes: -480 },
  new_york: { key: 'new_york', ko: '뉴욕', en: 'New York', country: 'US', longitude: -74.006, utcOffsetMinutes: -300 },
  chicago: { key: 'chicago', ko: '시카고', en: 'Chicago', country: 'US', longitude: -87.6298, utcOffsetMinutes: -360 },
  vancouver: { key: 'vancouver', ko: '밴쿠버', en: 'Vancouver', country: 'CA', longitude: -123.1207, utcOffsetMinutes: -480 },
  toronto: { key: 'toronto', ko: '토론토', en: 'Toronto', country: 'CA', longitude: -79.3832, utcOffsetMinutes: -300 },
  london: { key: 'london', ko: '런던', en: 'London', country: 'GB', longitude: -0.1276, utcOffsetMinutes: 0 },
  paris: { key: 'paris', ko: '파리', en: 'Paris', country: 'FR', longitude: 2.3522, utcOffsetMinutes: 60 },
  berlin: { key: 'berlin', ko: '베를린', en: 'Berlin', country: 'DE', longitude: 13.405, utcOffsetMinutes: 60 },
  sydney: { key: 'sydney', ko: '시드니', en: 'Sydney', country: 'AU', longitude: 151.2093, utcOffsetMinutes: 600 },
  dubai: { key: 'dubai', ko: '두바이', en: 'Dubai', country: 'AE', longitude: 55.2708, utcOffsetMinutes: 240 },
  bangkok: { key: 'bangkok', ko: '방콕', en: 'Bangkok', country: 'TH', longitude: 100.5018, utcOffsetMinutes: 420 },
  hanoi: { key: 'hanoi', ko: '하노이', en: 'Hanoi', country: 'VN', longitude: 105.8342, utcOffsetMinutes: 420 },
  manila: { key: 'manila', ko: '마닐라', en: 'Manila', country: 'PH', longitude: 120.9842, utcOffsetMinutes: 480 },
  utc: { key: 'utc', ko: 'UTC', en: 'UTC', country: '-', longitude: 0, utcOffsetMinutes: 0 },
};

export function elementInfo(key: ElementKey): ElementInfo {
  return ELEMENTS[key];
}

export function findStemIndex(char: string): number {
  const idx = STEMS.findIndex((s) => s.hanja === char);
  if (idx < 0) throw new Error(`Unknown heavenly stem: ${char}`);
  return idx;
}

export function findBranchIndex(char: string): number {
  const idx = BRANCHES.findIndex((b) => b.hanja === char);
  if (idx < 0) throw new Error(`Unknown earthly branch: ${char}`);
  return idx;
}
