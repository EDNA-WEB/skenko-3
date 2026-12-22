import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { EDITORS } from './web/editors';

const cache: Partial<Record<keyof typeof EDITORS, string>> = {};

/** Načíta HTML webového editora zo súborov appky (raz, potom z pamäte). */
export async function editorHtml(kind: keyof typeof EDITORS): Promise<string> {
  if (cache[kind]) return cache[kind]!;
  const a = Asset.fromModule(EDITORS[kind]);
  await a.downloadAsync();
  const html = await new File(a.localUri ?? a.uri).text();
  cache[kind] = html;
  return html;
}

/** Pripraví editory vopred, aby sa otvárali okamžite. */
export function preloadEditors() {
  (['text', 'sheets', 'slides', 'pdf', 'scan'] as const).forEach((k) => editorHtml(k).catch(() => {}));
}
