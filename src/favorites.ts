import { useSyncExternalStore } from 'react';
import { File, Paths } from 'expo-file-system';

/** Obľúbené súbory (hviezdička). Kľúč: 's:<id>' pre skeny/PDF, 'o:<id>' pre dokumenty a tabuľky. */
const file = new File(Paths.document, 'skenko-fav.json');
let fav = new Set<string>();
try {
  if (file.exists) fav = new Set(JSON.parse(file.textSync()));
} catch {}
const subs = new Set<() => void>();
let snap = fav;

export function isFav(k: string) {
  return fav.has(k);
}
export function toggleFav(k: string) {
  const n = new Set(fav);
  n.has(k) ? n.delete(k) : n.add(k);
  fav = n;
  snap = n;
  try {
    if (!file.exists) file.create();
    file.write(JSON.stringify([...n]));
  } catch {}
  subs.forEach((f) => f());
}
export function useFav() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => snap,
  );
}

/** Znovu načíta obľúbené zo súboru (po obnove zálohy). */
export function reloadFav() {
  try {
    fav = new Set(file.exists ? JSON.parse(file.textSync()) : []);
  } catch {
    fav = new Set();
  }
  snap = fav;
  subs.forEach((f) => f());
}
