// Dátový model prezentácie SKENKO Slides.
// Súradnice sú v bodoch (pt): snímka 16:9 má 960 × 540 pt (= 13,333 × 7,5 palca ako v PowerPointe).

/** Farba: #RRGGBB alebo farba motívu (tx, tx2, bg, bg2, acc, acc2, mute). */
export type Color = string;

export type ShapeKind =
  | 'rect' | 'round' | 'ellipse' | 'triangle' | 'rtriangle' | 'diamond' | 'pentagon' | 'hexagon'
  | 'star' | 'arrowR' | 'arrowL' | 'arrowU' | 'arrowD' | 'chevron' | 'callout' | 'heart' | 'plus' | 'parallelogram';

export type Anim = { type: 'appear' | 'fade' | 'fly' | 'zoom' | 'wipe' | 'rise'; dir?: 'l' | 'r' | 't' | 'b'; order: number; dur?: number };

export type ChartData = {
  kind: 'col' | 'bar' | 'line' | 'pie' | 'donut' | 'area';
  labels: string[];
  series: { name: string; values: number[]; color?: Color }[];
  title?: string;
  legend?: boolean;
  values?: boolean;
};

export type El = {
  id: string;
  type: 'text' | 'shape' | 'image' | 'table' | 'chart' | 'line';
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
  /** zástupný symbol rozloženia – nadpis, podnadpis, obsah */
  ph?: 'title' | 'subtitle' | 'body';
  /** text (HTML s odsekmi <p>/<li>) pre text a tvary */
  html?: string;
  font?: string;
  size?: number;
  color?: Color;
  bold?: boolean;
  align?: 'l' | 'c' | 'r' | 'j';
  va?: 't' | 'm' | 'b';
  lh?: number;
  /** automaticky zmenšiť text, aby sa zmestil */
  fit?: boolean;
  fill?: Color | null;
  stroke?: Color | null;
  sw?: number;
  dash?: 'solid' | 'dash' | 'dot';
  shape?: ShapeKind;
  radius?: number;
  opacity?: number;
  shadow?: boolean;
  flipH?: boolean;
  flipV?: boolean;
  /** obrázok */
  src?: string;
  /** prirodzená veľkosť obrázka (pre orezanie pri exporte) */
  iw?: number;
  ih?: number;
  /** čiara: začiatok vľavo hore/dole, šípky */
  arrowEnd?: boolean;
  arrowStart?: boolean;
  lineDown?: boolean;
  /** tabuľka */
  rows?: string[][];
  colW?: number[];
  tbl?: { head: boolean; band: boolean; color: Color; size: number };
  chart?: ChartData;
  anim?: Anim;
  /** pomocný dekoračný prvok motívu */
  deco?: boolean;
  locked?: boolean;
};

export type Bg = { type: 'color'; color: Color } | { type: 'grad'; from: Color; to: Color; angle: number } | { type: 'image'; src: string };

export type Transition = { type: 'none' | 'fade' | 'push' | 'wipe' | 'zoom' | 'cover' | 'split'; dur: number; dir?: 'l' | 'r' | 't' | 'b' };

export type Slide = {
  id: string;
  layout: string;
  els: El[];
  bg?: Bg | null;
  /** tmavé pozadie motívu (titulná a oddeľovacia snímka) */
  alt?: boolean;
  notes: string;
  trans?: Transition;
  hidden?: boolean;
};

export type Theme = {
  id: string;
  name: string;
  font: string;
  tfont: string;
  /** svetlé pozadie obsahových snímok */
  bg: string;
  /** tmavé pozadie titulných snímok */
  bg2: string;
  tx: string;
  tx2: string;
  acc: string;
  acc2: string;
  mute: string;
  /** štýl ozdôb */
  deco: 'bar' | 'line' | 'block' | 'circle' | 'none' | 'frame';
  grad?: boolean;
};

export type Deck = { v: 1; w: number; h: number; theme: Theme; slides: Slide[] };

export const uid = () => Math.random().toString(36).slice(2, 10);

// ---------------- motívy ----------------
export const THEMES: Theme[] = [
  { id: 'stavba', name: 'Stavba', font: 'Calibri', tfont: 'Calibri', bg: '#FFFFFF', bg2: '#14213D', tx: '#1E2A44', tx2: '#FFFFFF', acc: '#EE7A1B', acc2: '#1F3460', mute: '#6B7690', deco: 'bar', grad: true },
  { id: 'cisty', name: 'Čistý', font: 'Calibri', tfont: 'Calibri', bg: '#FFFFFF', bg2: '#FFFFFF', tx: '#1D2433', tx2: '#1D2433', acc: '#2F6FE4', acc2: '#0F3A8A', mute: '#6B7079', deco: 'line' },
  { id: 'priroda', name: 'Príroda', font: 'Calibri', tfont: 'Lora', bg: '#F7FAF5', bg2: '#1E4D2B', tx: '#1E3324', tx2: '#F2F7EE', acc: '#3E9B4F', acc2: '#A3C76D', mute: '#5E7363', deco: 'block' },
  { id: 'elegant', name: 'Elegant', font: 'Open Sans', tfont: 'Crimson Text', bg: '#FBF9F4', bg2: '#141414', tx: '#1A1A1A', tx2: '#F5F1E8', acc: '#C8A55A', acc2: '#7A6431', mute: '#77716A', deco: 'frame' },
  { id: 'svezi', name: 'Svieži', font: 'Montserrat', tfont: 'Montserrat', bg: '#FFF8EE', bg2: '#FF6B4A', tx: '#2A2A2A', tx2: '#FFFFFF', acc: '#FF6B4A', acc2: '#FFB23E', mute: '#7A7368', deco: 'circle' },
  { id: 'kancelaria', name: 'Kancelária', font: 'Roboto', tfont: 'Roboto', bg: '#F3F5F9', bg2: '#1C2A44', tx: '#1C2A44', tx2: '#FFFFFF', acc: '#6B7BD1', acc2: '#3BB3A9', mute: '#677189', deco: 'none' },
];

/** Farebné varianty motívu: [tmavé pozadie, zvýraznenie]. */
export const VARIANTS: [string, string][] = [
  ['', ''],
  ['#14213D', '#2F9BD6'],
  ['#2B1D3D', '#E04F8E'],
  ['#1E3B2F', '#E0B13E'],
  ['#3A3A3A', '#E5383B'],
  ['#0F3D3E', '#5ED1B5'],
];

export function themeById(id: string): Theme {
  return { ...(THEMES.find((t) => t.id === id) ?? THEMES[0]) };
}

/** Preloží farbu motívu na #RRGGBB. */
export function col(c: Color | null | undefined, t: Theme, alt = false): string {
  if (!c) return 'transparent';
  switch (c) {
    case 'tx':
      return alt ? t.tx2 : t.tx;
    case 'tx2':
      return alt ? t.tx : t.tx2;
    case 'bg':
      return alt ? t.bg2 : t.bg;
    case 'bg2':
      return alt ? t.bg : t.bg2;
    case 'acc':
      return t.acc;
    case 'acc2':
      return t.acc2;
    case 'mute':
      return alt ? mix(t.tx2, t.bg2, 0.22) : t.mute;
    case 'soft':
      return alt ? mix(t.tx2, t.bg2, 0.85) : mix(t.acc, '#FFFFFF', 0.88);
    default:
      return c;
  }
}

export function mix(a: string, b: string, k: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

export function slideBg(s: Slide, t: Theme): Bg {
  if (s.bg) return s.bg;
  if (s.alt) return t.grad ? { type: 'grad', from: t.bg2, to: mix(t.bg2, t.acc2, 0.55), angle: 135 } : { type: 'color', color: t.bg2 };
  return { type: 'color', color: t.bg };
}

// ---------------- rozloženia ----------------
export const LAYOUTS: [string, string][] = [
  ['title', 'Titulná snímka'],
  ['content', 'Nadpis a obsah'],
  ['two', 'Dva stĺpce'],
  ['section', 'Oddeľovač sekcie'],
  ['picture', 'Text a obrázok'],
  ['titleOnly', 'Len nadpis'],
  ['quote', 'Citát'],
  ['number', 'Veľké číslo'],
  ['blank', 'Prázdna'],
];

const T = (o: Partial<El>): El => ({ id: uid(), type: 'text', x: 0, y: 0, w: 100, h: 40, html: '', ...o });

/** Ozdoby motívu pre danú snímku (prúžok pod nadpisom, kruh, rám…). */
function decor(t: Theme, kind: 'title' | 'content' | 'section', W: number, H: number): El[] {
  const d = (o: Partial<El>): El => ({ id: uid(), type: 'shape', shape: 'rect', x: 0, y: 0, w: 10, h: 10, fill: 'acc', stroke: null, deco: true, ...o });
  switch (t.deco) {
    case 'bar':
      if (kind === 'content') return [d({ x: 60, y: 112, w: 70, h: 6, shape: 'round', radius: 3 })];
      return [d({ type: 'shape', shape: 'ellipse', x: W - 250, y: -170, w: 430, h: 430, fill: 'acc', opacity: 0.92 }), d({ type: 'shape', shape: 'ellipse', x: W - 140, y: H - 120, w: 220, h: 220, fill: '#FFFFFF', opacity: 0.07 }), d({ x: 70, y: kind === 'title' ? 196 : 214, w: 90, h: 8, shape: 'round', radius: 4 })];
    case 'line':
      if (kind === 'content') return [d({ type: 'line', x: 60, y: 118, w: W - 120, h: 0, stroke: 'acc', sw: 2 })];
      return [d({ x: 0, y: H - 14, w: W, h: 14 })];
    case 'block':
      if (kind === 'content') return [d({ x: 0, y: 0, w: 22, h: H })];
      return [d({ x: W - 300, y: 0, w: 300, h: H, fill: 'acc', opacity: 0.9 }), d({ x: W - 340, y: H - 120, w: 120, h: 120, shape: 'ellipse', fill: 'acc2' })];
    case 'frame':
      if (kind === 'content') return [d({ type: 'line', x: 60, y: 116, w: 120, h: 0, stroke: 'acc', sw: 1.5 })];
      return [d({ x: 34, y: 34, w: W - 68, h: H - 68, fill: null, stroke: 'acc', sw: 1.5 })];
    case 'circle':
      if (kind === 'content') return [d({ shape: 'ellipse', x: W - 130, y: -70, w: 200, h: 200, fill: 'acc2', opacity: 0.35 })];
      return [d({ shape: 'ellipse', x: -120, y: H - 260, w: 380, h: 380, fill: '#FFFFFF', opacity: 0.12 }), d({ shape: 'ellipse', x: W - 230, y: -110, w: 340, h: 340, fill: 'acc2', opacity: 0.55 })];
    default:
      if (kind === 'content') return [d({ x: 60, y: 46, w: 8, h: 56 })];
      return [d({ x: 70, y: 150, w: 8, h: 170 })];
  }
}

export function makeSlide(layout: string, t: Theme, W = 960, H = 540, txt: Record<string, string> = {}): Slide {
  const s: Slide = { id: uid(), layout, els: [], notes: '' };
  const p = (x: string) => `<p>${x}</p>`;
  const title = (o: Partial<El> = {}) => T({ ph: 'title', x: 60, y: 34, w: W - 120, h: 76, size: 40, bold: true, font: '+t', color: 'tx', va: 'b', fit: true, html: txt.title ?? '', ...o });
  const body = (o: Partial<El> = {}) => T({ ph: 'body', x: 60, y: 140, w: W - 120, h: H - 190, size: 26, color: 'tx', va: 't', fit: true, lh: 1.35, html: txt.body ?? '', ...o });
  switch (layout) {
    case 'title':
      s.alt = t.deco !== 'line';
      s.els = [
        ...decor(t, 'title', W, H),
        T({ ph: 'title', x: 70, y: 220, w: W - 300, h: 140, size: 58, bold: true, font: '+t', color: 'tx', va: 't', fit: true, lh: 1.05, html: txt.title ?? '' }),
        T({ ph: 'subtitle', x: 72, y: 370, w: W - 300, h: 60, size: 24, color: 'mute', va: 't', fit: true, html: txt.subtitle ?? '' }),
      ];
      break;
    case 'section':
      s.alt = true;
      s.els = [...decor(t, 'section', W, H), T({ ph: 'title', x: 70, y: 230, w: W - 300, h: 100, size: 48, bold: true, font: '+t', color: 'tx', va: 't', fit: true, html: txt.title ?? '' }), T({ ph: 'subtitle', x: 72, y: 330, w: W - 300, h: 50, size: 22, color: 'mute', fit: true, html: txt.subtitle ?? '' })];
      break;
    case 'content':
      s.els = [...decor(t, 'content', W, H), title(), body()];
      break;
    case 'two':
      s.els = [...decor(t, 'content', W, H), title(), body({ w: (W - 150) / 2 }), body({ x: 90 + (W - 150) / 2, w: (W - 150) / 2, html: txt.body2 ?? '' })];
      break;
    case 'picture':
      s.els = [
        ...decor(t, 'content', W, H),
        title({ w: W / 2 - 60 }),
        body({ w: W / 2 - 80 }),
        { id: uid(), type: 'image', x: W / 2 + 20, y: 60, w: W / 2 - 80, h: H - 120, src: txt.img ?? '', radius: 14 },
      ];
      break;
    case 'titleOnly':
      s.els = [...decor(t, 'content', W, H), title()];
      break;
    case 'quote':
      s.els = [
        T({ x: 90, y: 70, w: 120, h: 140, size: 160, color: 'acc', html: p('“'), font: '+t', bold: true }),
        T({ ph: 'body', x: 140, y: 170, w: W - 280, h: 200, size: 34, color: 'tx', font: '+t', va: 'm', fit: true, lh: 1.25, html: txt.body ?? '' }),
        T({ ph: 'subtitle', x: 140, y: 390, w: W - 280, h: 50, size: 20, color: 'mute', html: txt.subtitle ?? '' }),
      ];
      break;
    case 'number':
      s.els = [...decor(t, 'content', W, H), title(), T({ x: 60, y: 160, w: W - 120, h: 210, size: 150, bold: true, color: 'acc', font: '+t', align: 'c', va: 'm', html: txt.number ?? p('85 %') }), T({ ph: 'body', x: 60, y: 380, w: W - 120, h: 80, size: 24, color: 'mute', align: 'c', fit: true, html: txt.body ?? '' })];
      break;
    default:
      s.els = [];
  }
  return s;
}

/** Ukážkové texty prázdnych zástupných symbolov. */
export const PH_HINT: Record<string, string> = {
  title: 'Ťuknite a napíšte nadpis',
  subtitle: 'Ťuknite a napíšte podnadpis',
  body: 'Ťuknite a napíšte text',
};

export function newDeck(themeId = 'stavba', W = 960, H = 540): Deck {
  const theme = themeById(themeId);
  return { v: 1, w: W, h: H, theme, slides: [makeSlide('title', theme, W, H)] };
}

/** Text všetkých snímok (hľadanie v appke). */
export function deckText(d: Deck) {
  const div = document.createElement('div');
  return d.slides
    .map((s) =>
      s.els
        .map((e) => {
          if (e.html) {
            div.innerHTML = e.html;
            return div.innerText;
          }
          if (e.rows) return e.rows.map((r) => r.join(' ')).join(' ');
          return '';
        })
        .join(' '),
    )
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
