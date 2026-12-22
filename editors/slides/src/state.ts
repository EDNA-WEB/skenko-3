// Spoločný stav editora prezentácií.
import { Deck, El, Slide, newDeck } from './model';

export const RN = (window as any).ReactNativeWebView;
export const post = (m: any) => (RN ? RN.postMessage(JSON.stringify(m)) : console.log('→ RN', m.type));

export const S = {
  deck: newDeck() as Deck,
  cur: 0,
  sel: null as string | null,
  editing: false,
  name: 'Prezentácia',
  tab: 'home',
  loaded: false,
  saveState: 'Uložené',
};

export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
export const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export const slide = (): Slide => S.deck.slides[S.cur];
export const selEl = (): El | null => (S.sel ? slide()?.els.find((e) => e.id === S.sel) ?? null : null);

// ---------------- späť / znova ----------------
const undo: string[] = [];
const redo: string[] = [];
let lastSnap = '';
let lastKey = '';
let lastAt = 0;

/** Uloží stav pred zmenou. Rovnaký `key` v rýchlom slede (ťahanie, písanie) sa zlúči do jedného kroku. */
export function snapshot(key = '') {
  const now = Date.now();
  if (key && key === lastKey && now - lastAt < 1200) {
    lastAt = now;
    return;
  }
  lastKey = key;
  lastAt = now;
  const s = JSON.stringify({ d: S.deck, c: S.cur });
  if (s === lastSnap) return;
  undo.push(s);
  if (undo.length > 80) undo.shift();
  redo.length = 0;
  lastSnap = s;
}
function restore(s: string) {
  const o = JSON.parse(s);
  S.deck = o.d;
  S.cur = Math.min(o.c, S.deck.slides.length - 1);
  S.sel = null;
  S.editing = false;
}
export function doUndo() {
  const s = undo.pop();
  if (!s) return false;
  redo.push(JSON.stringify({ d: S.deck, c: S.cur }));
  restore(s);
  lastSnap = '';
  lastKey = '';
  return true;
}
export function doRedo() {
  const s = redo.pop();
  if (!s) return false;
  undo.push(JSON.stringify({ d: S.deck, c: S.cur }));
  restore(s);
  lastSnap = '';
  lastKey = '';
  return true;
}
export const canUndo = () => undo.length > 0;
export const canRedo = () => redo.length > 0;
export function resetHistory() {
  undo.length = 0;
  redo.length = 0;
  lastSnap = '';
}

// ---------------- udalosti ----------------
type Fn = () => void;
const hooks: Record<string, Fn[]> = {};
export const on = (k: string, f: Fn) => (hooks[k] ??= []).push(f);
export const emit = (k: string) => hooks[k]?.forEach((f) => f());
