import { requireNativeModule } from 'expo';

type El = { text: string; left: number; top: number; width: number; height: number };
export type OcrResult = { text: string; width: number; height: number; blocks: { text: string; lines: { text: string; elements: El[] }[] }[] };

const Native = requireNativeModule('SkenkoNative');

export function recognize(uri: string): Promise<OcrResult> {
  return Native.recognize(uri);
}
export function isAvailable(): Promise<boolean> {
  return Native.isAvailable();
}
/** Stiahne model na rozpoznávanie textu cez Služby Google Play vopred (raz, na pozadí). */
export async function prefetchOcr(): Promise<boolean> {
  return Native?.prefetchOcr ? Native.prefetchOcr() : false;
}

/** Jazyk textu (kód BCP-47, napr. „en“), alebo „und“ ak sa nedá určiť. */
export function identifyLanguage(text: string): Promise<string> {
  return Native.identifyLanguage(text);
}
/** Preloží riadky textu priamo v telefóne (model jazyka sa stiahne pri prvom použití). */
export function translate(lines: string[], from: string, to: string): Promise<string[]> {
  return Native.translate(lines, from, to);
}
export function translateLanguages(): Promise<string[]> {
  return Native.translateLanguages();
}
/** Fotka na doklad – nájde tvár, vymení pozadie a oreže na rozmer v mm. */
export function idPhoto(uri: string, wMm: number, hMm: number, bg: string, headRatio = 0.72): Promise<{ uri: string; width: number; height: number; faces: number; tilt: number }> {
  return Native.idPhoto(uri, wMm, hMm, bg, headRatio);
}

// ---- prezentácia na druhej obrazovke (televízor, projektor) ----
export function hasExternalDisplay(): boolean {
  try {
    return !!Native?.hasExternalDisplay?.();
  } catch {
    return false;
  }
}
export function onExternalDisplay(cb: (on: boolean) => void): { remove: () => void } {
  try {
    const sub = Native.addListener('onExternalDisplay', (e: { on: boolean }) => cb(!!e.on));
    return { remove: () => sub.remove() };
  } catch {
    return { remove: () => {} };
  }
}
export function showExternal(html: string, baseUrl: string): Promise<boolean> {
  return Native?.showExternal ? Native.showExternal(html, baseUrl) : Promise.resolve(false);
}
export function externalEval(js: string): Promise<void> {
  return Native?.externalEval ? Native.externalEval(js) : Promise.resolve();
}
export function hideExternal(): Promise<void> {
  return Native?.hideExternal ? Native.hideExternal() : Promise.resolve();
}

// ---- diktovanie (rozpoznávanie reči v Androide) ----
export type DictEvent = { type: 'ready' | 'rms' | 'partial' | 'final' | 'error'; text?: string; rms?: number; code?: number };
export function dictationAvailable(): boolean {
  try {
    return !!Native?.dictationAvailable?.();
  } catch {
    return false;
  }
}
export function onDictation(cb: (e: DictEvent) => void): { remove: () => void } {
  try {
    const sub = Native.addListener('onDictation', cb);
    return { remove: () => sub.remove() };
  } catch {
    return { remove: () => {} };
  }
}
export function dictationStart(lang: string): Promise<boolean> {
  return Native?.dictationStart ? Native.dictationStart(lang) : Promise.resolve(false);
}
export function dictationFinish(): Promise<void> {
  return Native?.dictationFinish ? Native.dictationFinish() : Promise.resolve();
}
export function dictationStop(): Promise<void> {
  return Native?.dictationStop ? Native.dictationStop() : Promise.resolve();
}

// ---- úprava nahrávok ----
export type AudioInfo = { dur: number; peaks: number[]; sampleRate: number; channels: number };
/** Priebeh hlasitosti nahrávky po úsekoch windowMs (0..1). */
export function audioAnalyze(src: string, windowMs = 50): Promise<AudioInfo> {
  if (!Native?.audioAnalyze) return Promise.reject(new Error('Úprava nahrávok nie je dostupná'));
  return Native.audioAnalyze(src, windowMs);
}
/** Uloží do dst len zvolené úseky [začiatok, koniec] v sekundách, voliteľne zosilnené. */
export function audioRender(src: string, dst: string, ranges: [number, number][], gain = 1): Promise<{ dur: number }> {
  if (!Native?.audioRender) return Promise.reject(new Error('Úprava nahrávok nie je dostupná'));
  return Native.audioRender(src, dst, ranges, gain);
}

// ---- živý náhľad fotoaparátu ----
/** Aktuálny obraz náhľadu fotoaparátu (malý JPEG v base64), presne ako ho vidí používateľ. */
export function previewFrame(viewTag: number, maxSide = 260): Promise<{ b64: string; w: number; h: number } | null> {
  if (!Native?.previewFrame) return Promise.resolve(null);
  return Native.previewFrame(viewTag, maxSide);
}
/** Nájde okraje papiera v aktuálnom náhľade fotoaparátu (priamo v telefóne). quad = [x0,y0,…,x3,y3] v rozsahu 0..1. */
export function previewQuad(viewTag: number, prev?: number[] | null): Promise<{ status: string; quad?: number[] | null; error?: string }> {
  if (!Native?.previewQuad) return Promise.resolve({ status: 'unavailable' });
  return Native.previewQuad(viewTag, prev ?? null);
}
/** Okraje papiera na fotke (súbor) – [x0,y0,…,x3,y3] v rozsahu 0..1 alebo null. */
export async function detectQuadFile(uri: string): Promise<number[] | null> {
  try {
    return Native?.detectQuadFile ? await Native.detectQuadFile(uri) : null;
  } catch {
    return null;
  }
}
/** Je dostupné spracovanie skenu priamo v telefóne (plné rozlíšenie)? */
export function hasScanRender(): boolean {
  return !!Native?.scanRender;
}
/** Vyrovná perspektívu, osvetlenie a doostrí stranu v plnom rozlíšení. Vráti súbory JPEG (2 pri dvojstrane knihy). */
export function scanRender(src: string, quad: number[], rot: number, filter: string, book: boolean, outDir: string): Promise<string[]> {
  return Native.scanRender(src, quad, rot, filter, book, outDir);
}
