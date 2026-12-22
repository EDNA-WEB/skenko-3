import { nav } from './nav';

let resolver: ((r: string[] | null) => void) | null = null;

/** Otvorí vlastný skener SKENKO a počká na naskenované strany (súbory JPEG). */
export function startScan(): Promise<string[] | null> {
  return new Promise((res) => {
    resolver?.(null);
    resolver = res;
    nav.push({ name: 'scanner' });
  });
}

export function finishScan(r: string[] | null) {
  const f = resolver;
  resolver = null;
  f?.(r);
}
