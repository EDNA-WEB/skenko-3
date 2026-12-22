import { tr } from './i18n';
// Súbory modulov SKENKO Text a SKENKO Sheets (skeny majú vlastný store.ts)
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { newId } from './store';

export type OfficeKind = 'text' | 'sheets' | 'slides';
export type OfficeFile = {
  id: string;
  kind: OfficeKind;
  name: string;
  created: number;
  updated: number;
  size: number;
  /** krátka ukážka textu pre hľadanie a zoznam */
  preview?: string;
  words?: number;
  pages?: number;
  sheets?: number;
};

const root = new Directory(Paths.document, 'skenko-office');
const indexFile = new File(root, 'index.json');
let files: OfficeFile[] = [];
const ls = new Set<() => void>();
const emit = () => ls.forEach((l) => l());

function ensure() {
  if (!root.exists) root.create({ intermediates: true });
}

export async function loadOffice() {
  ensure();
  try {
    if (indexFile.exists) files = JSON.parse(await indexFile.text());
  } catch {
    files = [];
  }
  emit();
}

function persist() {
  ensure();
  indexFile.write(JSON.stringify(files));
  emit();
}

export const getOffice = () => files;
export const getOfficeFile = (id: string) => files.find((f) => f.id === id);

export function useOffice() {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => files,
  );
}

export function contentFile(id: string) {
  return new File(root, `${id}.json`);
}

export async function readContent<T = any>(id: string): Promise<T | null> {
  const f = contentFile(id);
  if (!f.exists) return null;
  try {
    return JSON.parse(await f.text());
  } catch {
    return null;
  }
}

export function writeContent(id: string, data: unknown, meta: Partial<OfficeFile>) {
  ensure();
  const f = contentFile(id);
  const s = JSON.stringify(data);
  if (!f.exists) f.create();
  f.write(s);
  const cur = getOfficeFile(id);
  if (!cur) return;
  files = files.map((x) => (x.id === id ? { ...x, ...meta, size: s.length, updated: Date.now() } : x));
  persist();
}

export function createOffice(kind: OfficeKind, name: string, data: unknown): OfficeFile {
  ensure();
  const id = newId();
  const now = Date.now();
  const s = JSON.stringify(data);
  const f = contentFile(id);
  f.create();
  f.write(s);
  const of: OfficeFile = { id, kind, name, created: now, updated: now, size: s.length };
  files = [of, ...files];
  persist();
  return of;
}

export function renameOffice(id: string, name: string) {
  files = files.map((x) => (x.id === id ? { ...x, name, updated: Date.now() } : x));
  persist();
}

export function deleteOffice(id: string) {
  try {
    const f = contentFile(id);
    if (f.exists) f.delete();
  } catch {}
  files = files.filter((x) => x.id !== id);
  persist();
}

export function duplicateOffice(id: string) {
  const src = getOfficeFile(id);
  if (!src) return;
  const c = contentFile(id);
  const nid = newId();
  ensure();
  c.copySync(contentFile(nid));
  const now = Date.now();
  files = [{ ...src, id: nid, name: `${src.name} (kópia)`, created: now, updated: now }, ...files];
  persist();
}

export function deleteAllOffice() {
  for (const f of files) {
    try {
      const c = contentFile(f.id);
      if (c.exists) c.delete();
    } catch {}
  }
  files = [];
  persist();
}

export function nextName(kind: OfficeKind) {
  const base = tr(kind === 'text' ? 'Dokument' : kind === 'slides' ? 'Prezentácia' : 'Tabuľka');
  const names = new Set(files.map((f) => f.name));
  let n = 1;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}
