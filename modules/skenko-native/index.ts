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
