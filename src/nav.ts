import { useSyncExternalStore } from 'react';
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { appendScans, createFromScans, importPdf, sharedPdfCopy } from './pdf';
import { queueOcr } from './ocr';
import { Doc, getSettings } from './store';

import { ModuleKey } from './modules';

export type Tab = 'home' | 'files' | 'search' | 'scan' | 'tools' | 'settings';
export type Route =
  | { name: 'tabs' }
  | { name: 'editor'; id: string }
  | { name: 'viewer'; id: string; page?: number; q?: string }
  | { name: 'scanDocs' }
  | { name: 'scanTools' }
  | { name: 'textEditor'; id: string; then?: 'pdf' }
  | { name: 'sheetEditor'; id: string; then?: 'pdf' }
  | { name: 'slidesEditor'; id: string }
  | { name: 'noteEditor'; id: string; start?: 'rec' | 'dict' }
  | { name: 'calEvent'; id?: string; start?: number; allDay?: boolean; voice?: boolean; noteId?: string }
  | { name: 'pdfEditor'; id: string; tool?: string }
  | { name: 'scanner' }
  | { name: 'ocrResult' }
  | { name: 'testScan' }
  | { name: 'idPhoto' };

type State = {
  module: ModuleKey | null;
  tab: Tab;
  stack: Route[];
  busy: string | null;
  docsQuery: string;
  docsFolder: string | null;
  toolsDoc: string | null;
  createOpen: boolean;
  switcherOpen: boolean;
};
let state: State = {
  module: null,
  tab: 'home',
  stack: [{ name: 'tabs' }],
  busy: null,
  docsQuery: '',
  docsFolder: null,
  toolsDoc: null,
  createOpen: false,
  switcherOpen: false,
};
const ls = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  ls.forEach((l) => l());
};
export const getNav = () => state;

export function useNav() {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => state,
  );
}

export const nav = {
  module: (m: ModuleKey | null) => set({ module: m, tab: 'home', stack: [{ name: 'tabs' }], switcherOpen: false, createOpen: false }),
  tab: (tab: Tab) => set({ tab, stack: [{ name: 'tabs' }] }),
  push: (r: Route) => set({ stack: [...state.stack, r], createOpen: false, switcherOpen: false }),
  replace: (r: Route) => set({ stack: [...state.stack.slice(0, -1), r] }),
  back: () => {
    if (state.createOpen || state.switcherOpen) {
      set({ createOpen: false, switcherOpen: false });
      return true;
    }
    if (state.stack.length > 1) {
      set({ stack: state.stack.slice(0, -1) });
      return true;
    }
    if (state.tab !== 'home') {
      set({ tab: 'home' });
      return true;
    }
    if (state.module) {
      set({ module: null });
      return true;
    }
    return false;
  },
  search: (q: string, folder: string | null = null) =>
    set({ module: 'scan', tab: 'home', stack: [{ name: 'tabs' }, { name: 'scanDocs' }], docsQuery: q, docsFolder: folder }),
  setDocsQuery: (q: string) => set({ docsQuery: q }),
  setDocsFolder: (f: string | null) => set({ docsFolder: f }),
  setToolsDoc: (id: string | null) => set({ toolsDoc: id }),
  openTools: (id: string | null = null) =>
    set({ module: 'scan', toolsDoc: id, tab: 'home', stack: [{ name: 'tabs' }, { name: 'scanTools' }] }),
  busy: (t: string | null) => set({ busy: t }),
  create: (open: boolean) => set({ createOpen: open, switcherOpen: false }),
  switcher: (open: boolean) => set({ switcherOpen: open, createOpen: false }),
};

export async function withBusy<T>(text: string, fn: () => Promise<T>): Promise<T | undefined> {
  nav.busy(text);
  try {
    return await fn();
  } catch (e: any) {
    console.warn(e);
    const msg = String(e?.message ?? e).slice(0, 400);
    Alert.alert('Niečo sa pokazilo', `${text.replace('…', '')} sa nepodarilo.\n\n${msg}`, [
      { text: 'Kopírovať chybu', onPress: () => Clipboard.setStringAsync(`${text} ${e?.code ?? ''} ${msg}`) },
      { text: 'OK' },
    ]);
  } finally {
    nav.busy(null);
  }
}

async function scan(): Promise<string[] | null> {
  const { startScan } = await import('./scanSession');
  return startScan();
}

function maybeOcr(d?: Doc) {
  if (d && getSettings().autoOcr) queueOcr(d.id);
}

export async function scanNew() {
  const imgs = await scan();
  if (!imgs) return;
  const d = await withBusy('Ukladám dokument…', () => createFromScans(imgs));
  if (d) {
    nav.push({ name: 'editor', id: d.id });
    maybeOcr(d);
  }
}

export async function scanInto(id: string) {
  const imgs = await scan();
  if (!imgs) return;
  const d = await withBusy('Pridávam strany…', () => appendScans(id, imgs));
  maybeOcr(d);
}

export async function pickPdfs(multiple = false) {
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple });
  if (r.canceled) return [];
  return r.assets;
}

export async function importFlow(): Promise<Doc | undefined> {
  const assets = await pickPdfs(false);
  if (!assets.length) return;
  const a = assets[0];
  const d = await withBusy('Otváram PDF…', () => importPdf(a.uri, a.name));
  return d ?? undefined;
}

export async function sharePdf(d: Doc) {
  await withBusy('Pripravujem PDF…', async () => {
    const uri = sharedPdfCopy(d);
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: d.name, UTI: 'com.adobe.pdf' });
  });
}

/** Obrazovka editora pre súbor SCANKO Text / Sheets / Slides. */
export function officeRoute(kind: 'text' | 'sheets' | 'slides', id: string): Route {
  return kind === 'text' ? { name: 'textEditor', id } : kind === 'slides' ? { name: 'slidesEditor', id } : { name: 'sheetEditor', id };
}
