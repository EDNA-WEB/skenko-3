import { nav } from './nav';

/** Nastavenie skenovania pre jednotlivé režimy (kniha, doklad, hárok odpovedí…). */
export type ScanOpts = {
  /** text v bubline nad fotoaparátom */
  title?: string;
  /** predvolený filter v úprave skenov */
  filter?: 'auto' | 'bw' | 'gray' | 'orig' | 'board' | 'noink';
  /** dvojstrana knihy sa rozdelí na dve strany */
  book?: boolean;
  /** po odfotení sa hneď otvorí výrez (zošit chýb) */
  crop?: boolean;
  /** hárok odpovedí s n otázkami */
  omr?: number;
  /** po otvorení hneď ponúkni galériu */
  gallery?: boolean;
  /** najviac strán (napr. doklad = 2) */
  max?: number;
  /** text pre jednotlivé strany, napr. ['Predná strana', 'Zadná strana'] */
  steps?: string[];
};

let resolver: ((r: string[] | null) => void) | null = null;
let current: ScanOpts = {};
let lastOmr: string[][] = [];

export const scanOpts = () => current;
export const takeOmr = () => {
  const r = lastOmr;
  lastOmr = [];
  return r;
};
export const setOmr = (a: string[][]) => (lastOmr = a);

/** Otvorí vlastný skener SCANKO a počká na naskenované strany (súbory JPEG). */
export function startScan(opts: ScanOpts = {}): Promise<string[] | null> {
  return new Promise((res) => {
    resolver?.(null);
    resolver = res;
    current = opts;
    lastOmr = [];
    nav.push({ name: 'scanner' });
  });
}

export function finishScan(r: string[] | null) {
  const f = resolver;
  resolver = null;
  f?.(r);
}
