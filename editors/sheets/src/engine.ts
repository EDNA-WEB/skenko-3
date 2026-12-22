// Výpočtový engine SKENKO Sheets: adresy buniek, vzorce, formáty čísel
// @ts-ignore
import FormulaParser from 'fast-formula-parser';
import * as FJ from '@formulajs/formulajs';

export type Style = {
  b?: boolean; i?: boolean; u?: boolean; s?: boolean;
  font?: string; size?: number; color?: string; fill?: string;
  ha?: 'left' | 'center' | 'right'; va?: 'top' | 'middle' | 'bottom'; wrap?: boolean;
  nf?: string; dec?: number; th?: boolean;
  bd?: { t?: boolean; r?: boolean; b?: boolean; l?: boolean; thick?: boolean };
};
export type Cell = { v?: string; s?: Style; note?: string };
export type Merge = { r: number; c: number; rs: number; cs: number };
export type CondFmt = { id: string; range: Rng; kind: 'bars' | 'scale' | 'gt' | 'lt' | 'between' | 'eq' | 'text' | 'dup' | 'top'; a?: string; b?: string; color: string };
export type ChartDef = { id: string; type: 'bar' | 'line' | 'pie' | 'area' | 'scatter' | 'combo' | 'doughnut'; range: Rng; r: number; c: number; w: number; h: number; title: string };
export type Sheet = {
  name: string;
  cells: Record<string, Cell>;
  colW: Record<number, number>;
  rowH: Record<number, number>;
  merges: Merge[];
  freeze: { r: number; c: number };
  filter: { r: number; c1: number; c2: number; crit: Record<number, string[]> } | null;
  hidden: Record<number, boolean>;
  cf: CondFmt[];
  valid: Record<string, string[]>;
  charts: ChartDef[];
  grid: boolean;
};
export type Workbook = { sheets: Sheet[]; active: number };
export type Rng = { r1: number; c1: number; r2: number; c2: number };

export const key = (r: number, c: number) => `${r},${c}`;
export const colName = (c: number) => {
  let s = '';
  c++;
  while (c > 0) {
    const m = (c - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    c = Math.floor((c - 1) / 26);
  }
  return s;
};
export const colIndex = (s: string) => {
  let n = 0;
  for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
export const addr = (r: number, c: number) => `${colName(c)}${r + 1}`;
export const rngAddr = (g: Rng) => (g.r1 === g.r2 && g.c1 === g.c2 ? addr(g.r1, g.c1) : `${addr(g.r1, g.c1)}:${addr(g.r2, g.c2)}`);
export const norm = (g: Rng): Rng => ({ r1: Math.min(g.r1, g.r2), c1: Math.min(g.c1, g.c2), r2: Math.max(g.r1, g.r2), c2: Math.max(g.c1, g.c2) });
export function parseAddr(s: string): { r: number; c: number } | null {
  const m = s.trim().toUpperCase().replace(/\$/g, '').match(/^([A-Z]{1,3})(\d{1,7})$/);
  if (!m) return null;
  return { r: +m[2] - 1, c: colIndex(m[1]) };
}
export function parseRange(s: string): Rng | null {
  const [a, b] = s.split(':');
  const A = parseAddr(a);
  const B = b ? parseAddr(b) : A;
  if (!A || !B) return null;
  return norm({ r1: A.r, c1: A.c, r2: B.r, c2: B.c });
}

export const newSheet = (name: string): Sheet => ({ name, cells: {}, colW: {}, rowH: {}, merges: [], freeze: { r: 0, c: 0 }, filter: null, hidden: {}, cf: [], valid: {}, charts: [], grid: true });

// ---------- vstup od používateľa ----------
/** Prevedie slovenský zápis vzorca (; a desatinná čiarka) na anglický pre engine. */
export function toEngineFormula(f: string) {
  // Anglický zápis (appka v angličtine): iba ; → ,
  const en = englishFormulas;
  let out = '';
  let inStr = false;
  const semi = f.includes(';');
  for (let i = 0; i < f.length; i++) {
    const ch = f[i];
    if (ch === '"') inStr = !inStr;
    if (!inStr) {
      if (ch === ';') { out += ','; continue; }
      if (!en && ch === ',' && /\d/.test(f[i - 1] ?? '') && /\d/.test(f[i + 1] ?? '') && (semi || isNumberLiteralBefore(f, i))) { out += '.'; continue; }
    }
    out += ch;
  }
  return out;
}
/** Je pred čiarkou samostatné číslo (nie odkaz na bunku ako A5)? Potom je čiarka desatinná. */
function isNumberLiteralBefore(f: string, i: number) {
  let k = i - 1;
  while (k >= 0 && /\d/.test(f[k])) k--;
  return k < 0 || !/[A-Za-z$_.]/.test(f[k]);
}
/** Pri vzorcoch z Excelu (anglický zápis) – prevod na slovenský zápis appky. */
export function toSlovakFormula(f: string) {
  if (!f.startsWith('=')) return f;
  let out = '';
  let inStr = false;
  for (let i = 0; i < f.length; i++) {
    const ch = f[i];
    if (ch === '"') inStr = !inStr;
    if (!inStr && ch === ',') { out += ';'; continue; }
    if (!inStr && ch === '.' && /\d/.test(f[i - 1] ?? '') && /\d/.test(f[i + 1] ?? '') && isNumberLiteralBefore(f, i)) { out += ','; continue; }
    out += ch;
  }
  return out;
}
let englishFormulas = false;
/** Vzorec z Excelu v zápise appky (po slovensky ; a desatinná čiarka). */
export const localFormula = (f: string) => (englishFormulas ? f : toSlovakFormula(f));
export function setFormulaLang(l: string | undefined) {
  englishFormulas = l === 'en';
}

/** Rozpozná číslo zadané po slovensky („1 250,5“, „25 %“, „12,90 €“, „17.12.2026“). */
export function parseInput(raw: string): { num?: number; fmt?: string } {
  const s = raw.trim();
  if (!s) return {};
  let m = s.match(/^(-?[\d\s\u00a0]*\d(?:[.,]\d+)?)\s*%$/);
  if (m) return { num: parseNum(m[1]) / 100, fmt: 'percent' };
  m = s.match(/^(-?[\d\s\u00a0]*\d(?:[.,]\d+)?)\s*€$/) || s.match(/^€\s*(-?[\d\s\u00a0]*\d(?:[.,]\d+)?)$/);
  if (m) return { num: parseNum(m[1]), fmt: 'currency' };
  m = s.match(/^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})$/);
  if (m) return { num: dateSerial(+m[3], +m[2], +m[1]), fmt: 'date' };
  m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m) return { num: (+m[1] * 60 + +m[2]) / 1440, fmt: 'time' };
  if (/^-?[\d\s\u00a0]*\d([.,]\d+)?$/.test(s) && !/^0\d/.test(s.replace(/\s/g, ''))) {
    const n = parseNum(s);
    if (!isNaN(n)) return { num: n };
  }
  if (/^-?\d+(\.\d+)?e[+-]?\d+$/i.test(s)) return { num: parseFloat(s) };
  return {};
}
const parseNum = (s: string) => parseFloat(s.replace(/[\s\u00a0]/g, '').replace(',', '.'));
export function dateSerial(y: number, m: number, d: number) {
  const t = Date.UTC(y, m - 1, d);
  return Math.round(t / 86400000) + 25569;
}
export function serialToDate(n: number) {
  return new Date(Math.round((n - 25569) * 86400000));
}

// ---------- formát zobrazenia ----------
export const NUMFMTS: [string, string, string][] = [
  ['general', 'Všeobecné', '6523,3'],
  ['number', 'Číslo', '6 523,30'],
  ['currency', 'Mena', '6 523,30 €'],
  ['accounting', 'Účtovnícky', '€ 6 523,30'],
  ['date', 'Dátum', '17. 12. 2026'],
  ['datelong', 'Dlhý dátum', '17. decembra 2026'],
  ['time', 'Čas', '14:30'],
  ['percent', 'Percentá', '23,00 %'],
  ['fraction', 'Zlomok', '1/4'],
  ['scientific', 'Vedecký', '6,52E+03'],
  ['text', 'Text', '00123'],
];
const MON = ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'];
function grp(n: number, dec: number, th: boolean) {
  const neg = n < 0;
  const fixed = Math.abs(n).toFixed(dec);
  let [i, d] = fixed.split('.');
  if (th) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return (neg ? '-' : '') + i + (d ? ',' + d : '');
}
export function formatValue(v: any, s?: Style): string {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'boolean') return v ? 'PRAVDA' : 'NEPRAVDA';
  if (typeof v === 'object' && v.error) return v.error;
  if (typeof v !== 'number') return String(v);
  const nf = s?.nf ?? 'general';
  const dec = s?.dec;
  switch (nf) {
    case 'number': return grp(v, dec ?? 2, s?.th !== false);
    case 'currency': return grp(v, dec ?? 2, true) + '\u00a0€';
    case 'accounting': return '€\u00a0' + grp(v, dec ?? 2, true);
    case 'percent': return grp(v * 100, dec ?? 2, false) + '\u00a0%';
    case 'date': { const d = serialToDate(v); return `${d.getUTCDate()}. ${d.getUTCMonth() + 1}. ${d.getUTCFullYear()}`; }
    case 'datelong': { const d = serialToDate(v); return `${d.getUTCDate()}. ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }
    case 'time': { const mins = Math.round((v % 1) * 1440); return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`; }
    case 'scientific': return v.toExponential(dec ?? 2).replace('.', ',').toUpperCase().replace('E+', 'E+').replace(/E(\d)/, 'E+$1');
    case 'fraction': { const w = Math.trunc(v); const f = Math.abs(v - w); if (f < 1e-9) return String(w); let best = [0, 1], err = 1; for (let d = 1; d <= 16; d++) { const n = Math.round(f * d); if (Math.abs(f - n / d) < err) { err = Math.abs(f - n / d); best = [n, d]; } } return `${w ? w + ' ' : v < 0 ? '-' : ''}${best[0]}/${best[1]}`; }
    case 'text': return String(v);
    default: {
      if (dec !== undefined) return grp(v, dec, !!s?.th);
      if (Number.isInteger(v)) return s?.th ? grp(v, 0, true) : String(v);
      const r = parseFloat(v.toPrecision(12));
      return String(r).replace('.', ',');
    }
  }
}

// ---------- výpočet ----------
type Getter = (sheet: number, r: number, c: number) => any;
const flat = (a: any): any[] => (Array.isArray(a) ? a.flat(Infinity) : [a]);

function wrapFJ(fn: (...a: any[]) => any, arrayIdx: 'all' | number[] = 'all') {
  return (...args: any[]) => {
    const vals = args.map((a, i) => {
      if (!a || a.omitted) return undefined;
      if (a.isArray && (arrayIdx === 'all' || arrayIdx.includes(i))) return flat(a.value);
      return a.value;
    });
    const r = fn(...vals);
    if (r instanceof Error) throw r;
    return r;
  };
}

const EXTRA: Record<string, any> = {};
for (const n of ['PMT', 'IPMT', 'PPMT', 'FV', 'PV', 'NPV', 'IRR', 'RATE', 'NPER', 'TEXTJOIN', 'CONCAT', 'SUMIFS', 'COUNTIFS', 'AVERAGEIFS', 'MAXIFS', 'MINIFS', 'NETWORKDAYS', 'WORKDAY', 'EOMONTH', 'EDATE', 'DATEDIF', 'SWITCH', 'XOR', 'DAYS', 'ISOWEEKNUM', 'WEEKNUM', 'MROUND', 'CEILING', 'FLOOR', 'RANDBETWEEN', 'MEDIAN', 'MODE', 'STDEV', 'VAR', 'LARGE', 'SMALL', 'RANK', 'PERCENTILE', 'QUARTILE', 'CORREL', 'FORECAST', 'TREND', 'GROWTH', 'SLN', 'DB', 'DDB', 'EFFECT', 'NOMINAL', 'CUMIPMT', 'CUMPRINC', 'XNPV', 'XIRR', 'PROPER', 'CLEAN', 'NUMBERVALUE', 'UNICHAR', 'UNICODE']) {
  const f = (FJ as any)[n];
  if (typeof f === 'function') EXTRA[n] = wrapFJ(f);
}
// XLOOKUP(hľadané; pole_hľadania; pole_výsledkov; [ak_nenájde])
EXTRA.XLOOKUP = (look: any, arr: any, ret: any, nf: any) => {
  const L = flat(arr.value), R = flat(ret.value);
  const x = look.value;
  const i = L.findIndex((v) => (typeof v === 'string' && typeof x === 'string' ? v.toLowerCase() === x.toLowerCase() : v === x));
  if (i < 0) {
    if (nf && !nf.omitted) return nf.value;
    throw Object.assign(new Error('#N/A'), { formula: '#N/A' });
  }
  return R[i];
};
EXTRA.IFERROR = undefined; // vstavaná verzia stačí

// ---------- doplnené funkcie (v knižnici fast-formula-parser chýbajú alebo sú chybné) ----------
const ERR = (code: string) => Object.assign(new Error(code), { formula: code });
const isArr = (a: any) => a && (a.isArray || a.isRangeRef || Array.isArray(a.value));
const vals = (args: any[]) => args.flatMap((a) => (a && !a.omitted ? (isArr(a) ? flat(a.value) : [a.value]) : []));
/** Čísla z argumentov – v oblastiach sa text a prázdne bunky ignorujú, priamo zadaný text sa skúsi previesť. */
const nums = (args: any[]) =>
  args.flatMap((a) => {
    if (!a || a.omitted) return [];
    if (isArr(a)) return flat(a.value).filter((v) => typeof v === 'number');
    if (a.isCellRef) return typeof a.value === 'number' ? [a.value] : [];
    const v = a.value;
    if (typeof v === 'number') return [v];
    if (typeof v === 'boolean') return [v ? 1 : 0];
    const p = parseInput(String(v ?? ''));
    if (p.num === undefined) throw ERR('#VALUE!');
    return [p.num];
  });
const numA = (args: any[]) => vals(args).filter((v) => v !== null && v !== '').map((v) => (typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : 0));
const num1 = (a: any) => {
  const v = isArr(a) ? flat(a.value)[0] : a?.value;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null || v === undefined || v === '') return 0;
  const p = parseInput(String(v));
  if (p.num === undefined) throw ERR('#VALUE!');
  return p.num;
};
const str1 = (a: any) => {
  const v = isArr(a) ? flat(a.value)[0] : a?.value;
  return v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'PRAVDA' : 'NEPRAVDA') : typeof v === 'number' ? formatValue(v) : String(v);
};
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const variance = (a: number[], sample: boolean) => {
  if (a.length < (sample ? 2 : 1)) throw ERR('#DIV/0!');
  const m = mean(a);
  return a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - (sample ? 1 : 0));
};
const percentile = (a: number[], k: number) => {
  if (!a.length || k < 0 || k > 1) throw ERR('#NUM!');
  const s = [...a].sort((x, y) => x - y);
  const pos = (s.length - 1) * k;
  const lo = Math.floor(pos);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (pos - lo);
};
const eqv = (a: any, b: any) => (typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() === b.toLowerCase() : a === b);
const lt = (a: any, b: any) => (typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() < b.toLowerCase() : a < b);
function wild(pat: string) {
  return new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~\*/g, '\u0001').replace(/~\?/g, '\u0002').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/\u0001/g, '\\*').replace(/\u0002/g, '\\?') + '$', 'i');
}
function matchIdx(look: any, list: any[], type: number) {
  if (type === 0) {
    const re = typeof look === 'string' && /[*?]/.test(look) ? wild(look) : null;
    const i = list.findIndex((v) => (re ? re.test(String(v ?? '')) : eqv(v, look)));
    if (i < 0) throw ERR('#N/A');
    return i;
  }
  let best = -1;
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    if (v === null || v === '') continue;
    if (type > 0 ? !lt(look, v) : !lt(v, look)) best = i;
    else if (type > 0) break;
  }
  if (best < 0) throw ERR('#N/A');
  return best;
}
const SUBTOTAL_FN: Record<number, (a: number[], all: any[]) => number> = {
  1: (a) => mean(a), 2: (a) => a.length, 3: (_a, all) => all.filter((v) => v !== null && v !== '').length, 4: (a) => (a.length ? Math.max(...a) : 0),
  5: (a) => (a.length ? Math.min(...a) : 0), 6: (a) => a.reduce((x, y) => x * y, 1), 7: (a) => Math.sqrt(variance(a, true)), 8: (a) => Math.sqrt(variance(a, false)),
  9: (a) => a.reduce((x, y) => x + y, 0), 10: (a) => variance(a, true), 11: (a) => variance(a, false),
};
const toSerialDay = (n: number) => serialToDate(Math.floor(n));
const fromDate = (d: Date) => dateSerial(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
const addMonths = (n: number, m: number, end: boolean) => {
  const d = toSerialDay(n);
  const y = d.getUTCFullYear(), mo = d.getUTCMonth() + Math.trunc(m);
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return fromDate(new Date(Date.UTC(y, mo, end ? last : Math.min(d.getUTCDate(), last))));
};
const isWeekend = (n: number) => {
  const w = toSerialDay(n).getUTCDay();
  return w === 0 || w === 6;
};

/** TEXT(hodnota; formát) – formát po slovensky („0,00“, „# ##0“, „d.m.yyyy“) aj po anglicky („0.00“, „#,##0“). */
export function textFormat(v: number, fmt: string): string {
  const lit: string[] = [];
  let f = fmt.replace(/"([^"]*)"/g, (_m, t) => { lit.push(t); return `\u0000${lit.length - 1}\u0000`; });
  const restore = (x: string) => x.replace(/\u0000(\d+)\u0000/g, (_m, i) => lit[+i]);
  if (/[dmyhs]/i.test(f.replace(/\u0000\d+\u0000/g, ''))) {
    const d = serialToDate(v);
    const hasH = /h/i.test(f);
    const p2 = (n: number) => String(n).padStart(2, '0');
    const MONS = ['jan', 'feb', 'mar', 'apr', 'máj', 'jún', 'júl', 'aug', 'sep', 'okt', 'nov', 'dec'];
    const MONL = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];
    const DAYS = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'];
    const mins = Math.round((v % 1) * 1440);
    const out = f.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s/gi, (t) => {
      const k = t.toLowerCase();
      switch (k) {
        case 'yyyy': return String(d.getUTCFullYear());
        case 'yy': return p2(d.getUTCFullYear() % 100);
        case 'mmmm': return MONL[d.getUTCMonth()];
        case 'mmm': return MONS[d.getUTCMonth()];
        case 'mm': return hasH ? p2(mins % 60) : p2(d.getUTCMonth() + 1);
        case 'm': return hasH ? String(mins % 60) : String(d.getUTCMonth() + 1);
        case 'dddd': return DAYS[d.getUTCDay()];
        case 'ddd': return DAYS[d.getUTCDay()].slice(0, 2);
        case 'dd': return p2(d.getUTCDate());
        case 'd': return String(d.getUTCDate());
        case 'hh': return p2(Math.floor(mins / 60));
        case 'h': return String(Math.floor(mins / 60));
        case 'ss': return p2(Math.round((v * 86400) % 60));
        default: return String(Math.round((v * 86400) % 60));
      }
    });
    return restore(out);
  }
  const pct = f.includes('%');
  if (pct) v *= 100;
  // desatinný oddeľovač: posledná čiarka/bodka, za ktorou nasledujú už len 0/#
  const m = f.match(/[.,]([0#]+)[^0#]*$/);
  const dec = m ? m[1].length : 0;
  const head = m ? f.slice(0, f.length - m[0].length + 0) : f;
  const th = /[0#][ ,.\u00a0][0#]{3}/.test(head) || /#[ ,]##/.test(head);
  const body = grp(Math.abs(v), dec, th);
  const numRe = /[#0](?:[#0 ,.\u00a0]*[#0])?/;
  const sign = v < 0 ? '-' : '';
  return restore(f.replace(numRe, sign + body));
}

Object.assign(EXTRA, {
  MAX: (...a: any[]) => { const n = nums(a); return n.length ? Math.max(...n) : 0; },
  MIN: (...a: any[]) => { const n = nums(a); return n.length ? Math.min(...n) : 0; },
  MAXA: (...a: any[]) => { const n = numA(a); return n.length ? Math.max(...n) : 0; },
  MINA: (...a: any[]) => { const n = numA(a); return n.length ? Math.min(...n) : 0; },
  COUNTA: (...a: any[]) => vals(a).filter((v) => v !== null && v !== undefined && v !== '').length,
  COUNTBLANK: (...a: any[]) => vals(a).filter((v) => v === null || v === undefined || v === '').length,
  MATCH: (look: any, arr: any, type: any) => matchIdx(look.value, flat(arr.value), type && !type.omitted ? num1(type) : 1) + 1,
  LOOKUP: (look: any, arr: any, res: any) => {
    const L = flat(arr.value);
    const i = matchIdx(look.value, L, 1);
    return res && !res.omitted ? flat(res.value)[i] : L[i];
  },
  CHOOSE: (...all: any[]) => {
    // parser niektorým funkciám posiela ako prvý argument svoj kontext
    const [i, ...opts] = all[0]?.utils ? all.slice(1) : all;
    const k = Math.trunc(num1(i));
    if (k < 1 || k > opts.length) throw ERR('#VALUE!');
    const o = opts[k - 1];
    return isArr(o) ? flat(o.value)[0] : o.value;
  },
  UPPER: (t: any) => str1(t).toUpperCase(),
  LOWER: (t: any) => str1(t).toLowerCase(),
  TRIM: (t: any) => str1(t).replace(/ +/g, ' ').trim(),
  SUBSTITUTE: (t: any, o: any, n: any, which: any) => {
    const s0 = str1(t), from = str1(o), to = str1(n);
    if (!from) return s0;
    if (which && !which.omitted) {
      const w = Math.trunc(num1(which));
      let idx = -1;
      for (let k = 0; k < w; k++) { idx = s0.indexOf(from, idx + 1); if (idx < 0) return s0; }
      return s0.slice(0, idx) + to + s0.slice(idx + from.length);
    }
    return s0.split(from).join(to);
  },
  LARGE: (arr: any, k: any) => { const s2 = nums([arr]).sort((x, y) => y - x); const i = Math.trunc(num1(k)); if (i < 1 || i > s2.length) throw ERR('#NUM!'); return s2[i - 1]; },
  SMALL: (arr: any, k: any) => { const s2 = nums([arr]).sort((x, y) => x - y); const i = Math.trunc(num1(k)); if (i < 1 || i > s2.length) throw ERR('#NUM!'); return s2[i - 1]; },
  RANK: (n: any, arr: any, ord: any) => {
    const x = num1(n), list = nums([arr]);
    if (!list.includes(x)) throw ERR('#N/A');
    const asc = ord && !ord.omitted && num1(ord) !== 0;
    return 1 + list.filter((v) => (asc ? v < x : v > x)).length;
  },
  STDEV: (...a: any[]) => Math.sqrt(variance(nums(a), true)),
  STDEVP: (...a: any[]) => Math.sqrt(variance(nums(a), false)),
  VAR: (...a: any[]) => variance(nums(a), true),
  VARP: (...a: any[]) => variance(nums(a), false),
  MODE: (...a: any[]) => {
    const n = nums(a), c = new Map<number, number>();
    n.forEach((v) => c.set(v, (c.get(v) ?? 0) + 1));
    let best: number | null = null, bc = 1;
    for (const v of n) if ((c.get(v) ?? 0) > bc) { best = v; bc = c.get(v)!; }
    if (best === null) throw ERR('#N/A');
    return best;
  },
  PERCENTILE: (arr: any, k: any) => percentile(nums([arr]), num1(k)),
  QUARTILE: (arr: any, q: any) => { const k = Math.trunc(num1(q)); if (k < 0 || k > 4) throw ERR('#NUM!'); return percentile(nums([arr]), k / 4); },
  VALUE: (t: any) => { const v = t.value; if (typeof v === 'number') return v; const p = parseInput(String(v ?? '')); if (p.num === undefined) throw ERR('#VALUE!'); return p.num; },
  ISODD: (n: any) => Math.abs(Math.trunc(num1(n))) % 2 === 1,
  ISEVEN: (n: any) => Math.abs(Math.trunc(num1(n))) % 2 === 0,
  HYPERLINK: (u: any, name: any) => (name && !name.omitted ? str1(name) : str1(u)),
  SUBTOTAL: (fn: any, ...a: any[]) => {
    const k = Math.trunc(num1(fn)) % 100;
    const f = SUBTOTAL_FN[k];
    if (!f) throw ERR('#VALUE!');
    return f(nums(a), vals(a));
  },
  TEXT: (v: any, f: any) => {
    const x = isArr(v) ? flat(v.value)[0] : v.value;
    if (typeof x !== 'number') { const p = parseInput(String(x ?? '')); if (p.num === undefined) return String(x ?? ''); return textFormat(p.num, str1(f)); }
    return textFormat(x, str1(f));
  },
  EOMONTH: (d: any, m: any) => addMonths(num1(d), num1(m), true),
  EDATE: (d: any, m: any) => addMonths(num1(d), num1(m), false),
  WORKDAY: (d: any, n: any, hol: any) => {
    const H = new Set(hol && !hol.omitted ? flat(hol.value).filter((x: any) => typeof x === 'number').map((x: number) => Math.floor(x)) : []);
    let cur = Math.floor(num1(d)), left = Math.trunc(num1(n));
    const step = left < 0 ? -1 : 1;
    while (left !== 0) { cur += step; if (!isWeekend(cur) && !H.has(cur)) left -= step; }
    return cur;
  },
});

export class Calc {
  cache = new Map<string, any>();
  private stack = new Set<string>();
  private parser: any;
  constructor(public wb: Workbook) {
    this.parser = new FormulaParser({
      functions: Object.fromEntries(Object.entries(EXTRA).filter(([, v]) => v)),
      onCell: ({ sheet, row, col }: any) => this.value(this.sheetIndex(sheet), row - 1, col - 1),
      onRange: (ref: any) => {
        const si = this.sheetIndex(ref.sheet);
        const s = this.wb.sheets[si];
        const toRow = Math.min(ref.to.row, this.maxRow(s) + 1);
        const toCol = Math.min(ref.to.col, this.maxCol(s) + 1);
        const out: any[][] = [];
        for (let r = ref.from.row; r <= toRow; r++) {
          const row: any[] = [];
          for (let c = ref.from.col; c <= toCol; c++) row.push(this.value(si, r - 1, c - 1));
          out.push(row);
        }
        return out.length ? out : [[null]];
      },
    });
  }
  sheetIndex(name: string) {
    const i = this.wb.sheets.findIndex((s) => s.name.toLowerCase() === String(name).toLowerCase());
    return i < 0 ? this.wb.active : i;
  }
  maxRow(s: Sheet) { let m = 0; for (const k in s.cells) m = Math.max(m, +k.split(',')[0]); return m; }
  maxCol(s: Sheet) { let m = 0; for (const k in s.cells) m = Math.max(m, +k.split(',')[1]); return m; }
  invalidate() { this.cache.clear(); }
  /** Hodnota bunky (číslo, text, boolean alebo {error}). */
  value(si: number, r: number, c: number): any {
    const k = `${si}!${r},${c}`;
    if (this.cache.has(k)) return this.cache.get(k);
    const cell = this.wb.sheets[si]?.cells[key(r, c)];
    const raw = cell?.v;
    let v: any = null;
    if (raw === undefined || raw === '') v = null;
    else if (raw.startsWith('=') && raw.length > 1) {
      if (this.stack.has(k)) return { error: '#CYKLUS!' };
      this.stack.add(k);
      try {
        const res = this.parser.parse(toEngineFormula(raw.slice(1)), { sheet: this.wb.sheets[si].name, row: r + 1, col: c + 1 }, true);
        v = res && typeof res === 'object' && !Array.isArray(res) && res._error ? { error: res._error } : Array.isArray(res) ? flat(res)[0] : res;
        if (v && typeof v === 'object' && 'error' in v === false && v.constructor?.name === 'FormulaError') v = { error: String(v) };
      } catch (e: any) {
        const msg = String(e?.formula ?? e?.details ?? e?.message ?? e);
        v = { error: msg.startsWith('#') ? msg.split(/\s/)[0] : /not implemented/i.test(msg) ? '#NÁZOV?' : '#CHYBA!' };
      }
      this.stack.delete(k);
    } else if (cell?.s?.nf === 'text') v = raw;
    else {
      const p = parseInput(raw);
      v = p.num !== undefined ? p.num : raw.toUpperCase() === 'PRAVDA' ? true : raw.toUpperCase() === 'NEPRAVDA' ? false : raw;
    }
    if (v && typeof v === 'object' && v.error === undefined && 'value' in v) v = v.value;
    this.cache.set(k, v);
    return v;
  }
  display(si: number, r: number, c: number) {
    const v = this.value(si, r, c);
    return formatValue(v, this.wb.sheets[si].cells[key(r, c)]?.s);
  }
}

// ---------- posun odkazov pri kopírovaní a vkladaní riadkov ----------
const REF_RE = /(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![\d(])/g;
export function shiftFormula(f: string, dr: number, dc: number) {
  if (!f.startsWith('=')) return f;
  return '=' + mapOutsideStrings(f.slice(1), (seg) =>
    seg.replace(REF_RE, (m, ac, col, ar, row, off, str) => {
      if (isFunctionName(str, off, m)) return m;
      const c = ac ? colIndex(col) : colIndex(col) + dc;
      const r = ar ? +row - 1 : +row - 1 + dr;
      if (c < 0 || r < 0) return '#ODKAZ!';
      return `${ac}${colName(c)}${ar}${r + 1}`;
    }),
  );
}
/** Úprava odkazov po vložení/odstránení riadkov alebo stĺpcov. */
export function adjustFormula(f: string, axis: 'r' | 'c', at: number, n: number) {
  if (!f.startsWith('=')) return f;
  return '=' + mapOutsideStrings(f.slice(1), (seg) =>
    seg.replace(REF_RE, (m, ac, col, ar, row, off, str) => {
      if (isFunctionName(str, off, m)) return m;
      let c = colIndex(col), r = +row - 1;
      if (axis === 'r' && r >= at) { r += n; if (n < 0 && r < at) return '#ODKAZ!'; }
      if (axis === 'c' && c >= at) { c += n; if (n < 0 && c < at) return '#ODKAZ!'; }
      return `${ac}${colName(c)}${ar}${r + 1}`;
    }),
  );
}
function isFunctionName(str: string, off: number, m: string) {
  return /^[A-Z]/.test(str[off + m.length] ?? '') || /[A-Za-z_.]/.test(str[off - 1] ?? '');
}
function mapOutsideStrings(s: string, fn: (x: string) => string) {
  return s.split(/("[^"]*")/).map((p, i) => (i % 2 ? p : fn(p))).join('');
}

export const FUNC_CATS: Record<string, [string, string][]> = {
  'Najpoužívanejšie': [['SUM', 'Súčet čísel'], ['AVERAGE', 'Priemer'], ['COUNT', 'Počet čísel'], ['MAX', 'Najväčšia hodnota'], ['MIN', 'Najmenšia hodnota'], ['IF', 'Podmienka'], ['ROUND', 'Zaokrúhlenie'], ['VLOOKUP', 'Vyhľadanie v stĺpci']],
  'Matematické': [['SUMIF', 'Súčet podľa podmienky'], ['SUMIFS', 'Súčet podľa viacerých podmienok'], ['SUMPRODUCT', 'Súčet súčinov'], ['ROUNDUP', 'Zaokrúhliť nahor'], ['ROUNDDOWN', 'Zaokrúhliť nadol'], ['MROUND', 'Zaokrúhliť na násobok'], ['ABS', 'Absolútna hodnota'], ['POWER', 'Mocnina'], ['SQRT', 'Odmocnina'], ['MOD', 'Zvyšok po delení'], ['INT', 'Celá časť'], ['PRODUCT', 'Súčin']],
  'Logické': [['IF', 'Ak'], ['IFS', 'Viac podmienok'], ['AND', 'A zároveň'], ['OR', 'Alebo'], ['NOT', 'Negácia'], ['IFERROR', 'Ak chyba'], ['SWITCH', 'Prepínač hodnôt'], ['XOR', 'Výlučné alebo']],
  'Text': [['CONCAT', 'Spojiť text'], ['TEXTJOIN', 'Spojiť s oddeľovačom'], ['LEFT', 'Znaky zľava'], ['RIGHT', 'Znaky sprava'], ['MID', 'Znaky zo stredu'], ['LEN', 'Dĺžka textu'], ['UPPER', 'VEĽKÉ písmená'], ['LOWER', 'malé písmená'], ['PROPER', 'Veľké začiatočné'], ['TRIM', 'Odstrániť medzery'], ['SUBSTITUTE', 'Nahradiť text'], ['TEXT', 'Číslo na text']],
  'Dátum a čas': [['TODAY', 'Dnešný dátum'], ['NOW', 'Teraz'], ['DATE', 'Dátum z čísel'], ['DAY', 'Deň'], ['MONTH', 'Mesiac'], ['YEAR', 'Rok'], ['WEEKDAY', 'Deň v týždni'], ['DATEDIF', 'Rozdiel dátumov'], ['EOMONTH', 'Koniec mesiaca'], ['EDATE', 'Posun o mesiace'], ['NETWORKDAYS', 'Pracovné dni'], ['WORKDAY', 'Pracovný deň po N dňoch']],
  'Vyhľadávanie': [['XLOOKUP', 'Moderné vyhľadanie'], ['VLOOKUP', 'Zvislé vyhľadanie'], ['HLOOKUP', 'Vodorovné vyhľadanie'], ['INDEX', 'Hodnota na pozícii'], ['MATCH', 'Pozícia hodnoty'], ['CHOOSE', 'Výber z možností']],
  'Štatistické': [['COUNTIF', 'Počet podľa podmienky'], ['COUNTIFS', 'Počet podľa viacerých podmienok'], ['COUNTA', 'Počet neprázdnych'], ['COUNTBLANK', 'Počet prázdnych'], ['AVERAGEIF', 'Priemer podľa podmienky'], ['MEDIAN', 'Medián'], ['LARGE', 'K-tá najväčšia'], ['SMALL', 'K-tá najmenšia'], ['RANK', 'Poradie'], ['STDEV', 'Smerodajná odchýlka']],
  'Finančné': [['PMT', 'Splátka úveru'], ['IPMT', 'Úrok v splátke'], ['PPMT', 'Istina v splátke'], ['FV', 'Budúca hodnota'], ['PV', 'Súčasná hodnota'], ['NPV', 'Čistá súčasná hodnota'], ['IRR', 'Vnútorné výnosové percento'], ['RATE', 'Úroková sadzba'], ['NPER', 'Počet období'], ['SLN', 'Lineárny odpis']],
};
