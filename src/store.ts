import { LANG, LOCALE } from './i18n';
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

export type Word = { t: string; x: number; y: number; w: number; h: number }; // normalizované 0..1 voči strane
export type Page = { thumb: string; text?: string; words?: Word[]; layer?: boolean };
export type Doc = {
  id: string;
  name: string;
  kind: 'scan' | 'import';
  created: number;
  updated: number;
  size: number;
  ocr: 'none' | 'running' | 'done' | 'error';
  edited?: boolean;
  pages: Page[];
};
export type Settings = { autoOcr: boolean; textLayer: boolean };

const root = new Directory(Paths.document, 'skenko');
const indexFile = new File(root, 'index.json');
const settingsFile = new File(root, 'settings.json');

let docs: Doc[] = [];
let settings: Settings = { autoOcr: true, textLayer: true };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function ensureRoot() {
  if (!root.exists) root.create({ intermediates: true });
}

export async function loadStore() {
  ensureRoot();
  try {
    if (indexFile.exists) docs = JSON.parse(await indexFile.text());
  } catch {
    docs = [];
  }
  try {
    if (settingsFile.exists) settings = { ...settings, ...JSON.parse(await settingsFile.text()) };
  } catch {}
  // dokument, ktorého OCR prerušilo zatvorenie appky
  docs = docs.map((d) => (d.ocr === 'running' ? { ...d, ocr: 'none' } : d));
  emit();
}

function persist() {
  ensureRoot();
  indexFile.write(JSON.stringify(docs));
  emit();
}

export const getDocs = () => docs;
export const getDoc = (id: string) => docs.find((d) => d.id === id);
export const getSettings = () => settings;

export function setSettings(p: Partial<Settings>) {
  settings = { ...settings, ...p };
  ensureRoot();
  settingsFile.write(JSON.stringify(settings));
  emit();
}

export function upsertDoc(d: Doc) {
  const i = docs.findIndex((x) => x.id === d.id);
  if (i >= 0) docs = docs.map((x) => (x.id === d.id ? d : x));
  else docs = [d, ...docs];
  persist();
}

export function patchDoc(id: string, p: Partial<Doc>) {
  const d = getDoc(id);
  if (!d) return;
  upsertDoc({ ...d, ...p });
}

export function deleteDoc(id: string) {
  const dir = docDir(id);
  try {
    if (dir.exists) dir.delete();
  } catch {}
  docs = docs.filter((d) => d.id !== id);
  persist();
}

export function deleteAll() {
  for (const d of docs) {
    try {
      const dir = docDir(d.id);
      if (dir.exists) dir.delete();
    } catch {}
  }
  docs = [];
  persist();
}

export function docDir(id: string) {
  return new Directory(root, id);
}
export function pdfFile(id: string) {
  return new File(docDir(id), 'dokument.pdf');
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function nextDocName() {
  let n = 1;
  const names = new Set(docs.map((d) => d.name));
  const base = LANG === 'en' ? 'Document' : 'Dokument';
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export function useStore() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => docs,
  );
}
export function useSettings() {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => settings,
  );
  return settings;
}

// ---- Smart priečinky: triedenie podľa rozpoznaného textu ----
export const FOLDERS = [
  { key: 'faktury', name: 'Faktúry', re: /fakt[uú]r|invoice|variabiln/i },
  { key: 'zmluvy', name: 'Zmluvy', re: /zmluv|dohod[ay]|kontrakt/i },
  { key: 'blocky', name: 'Bločky a doklady', re: /pokladni[cč]n|e-?kasa|bloček|doklad o k[uú]pe/i },
  { key: 'urady', name: 'Úrady a preukazy', re: /preukaz|rozhodnut|[uú]rad|ministerstv|obec |mestsk/i },
] as const;

export function docText(d: Doc) {
  return d.name + '\n' + d.pages.map((p) => p.text ?? '').join('\n');
}

export function folderOf(d: Doc): string {
  const t = docText(d);
  for (const f of FOLDERS) if (f.re.test(t)) return f.key;
  return 'ostatne';
}

export function norm(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function formatSize(b: number) {
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} kB`;
  return `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function pagesLabel(n: number) {
  if (n === 1) return '1 strana';
  if (n >= 2 && n <= 4) return `${n} strany`;
  return `${n} strán`;
}

export function formatDate(ts: number) {
  const d = new Date(ts);
  const now = new Date();
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return `Dnes ${hm}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Včera ${hm}`;
  if (LANG !== 'sk') return d.toLocaleDateString(LOCALE, d.getFullYear() !== now.getFullYear() ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear() !== now.getFullYear() ? d.getFullYear() : ''}`.trim();
}
