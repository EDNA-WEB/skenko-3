import { requireNativeModule } from 'expo';

type El = { text: string; left: number; top: number; width: number; height: number };
export type OcrResult = { text: string; width: number; height: number; blocks: { text: string; lines: { text: string; elements: El[] }[] }[] };

const Native = requireNativeModule('SkenkoNative');

export function scan(pageLimit = 0, allowGallery = true): Promise<{ status: 'success' | 'cancel'; images: string[] }> {
  return Native.scan(pageLimit, allowGallery);
}
export function recognize(uri: string): Promise<OcrResult> {
  return Native.recognize(uri);
}
export function isAvailable(): Promise<boolean> {
  return Native.isAvailable();
}
/** Stiahne model na rozpoznávanie textu cez Služby Google Play vopred (raz, na pozadí). */
export function prefetchOcr(): Promise<boolean> {
  return Native.prefetchOcr();
}
