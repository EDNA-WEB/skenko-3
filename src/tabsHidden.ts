// Skrytie spodnej lišty (napr. počas diktovania), aby neprekrývala ovládanie.
import { useSyncExternalStore } from 'react';

let hidden = false;
const ls = new Set<() => void>();

export function setTabsHidden(v: boolean) {
  if (hidden === v) return;
  hidden = v;
  ls.forEach((l) => l());
}

export function useTabsHidden() {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => hidden,
  );
}
