// Režim prezentovania – celá obrazovka na šírku, bez stavového riadku a navigačnej lišty.
import { useSyncExternalStore } from 'react';
import * as ScreenOrientation from 'expo-screen-orientation';
import { NavigationBar } from 'expo-navigation-bar';

let on = false;
const ls = new Set<() => void>();

export async function setPresenting(v: boolean, landscape = true) {
  on = v;
  ls.forEach((l) => l());
  try {
    if (v && landscape) await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    else await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  } catch {}
  try {
    NavigationBar.setHidden(v);
  } catch {}
}

export function usePresenting() {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => on,
  );
}
