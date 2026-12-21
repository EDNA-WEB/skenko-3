import { useSyncExternalStore } from 'react';
import { Alert } from 'react-native';
import { scan as nativeScan } from '../modules/skenko-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { appendScans, createFromScans, importPdf, sharedPdfCopy } from './pdf';
import { queueOcr } from './ocr';
import { Doc, getSettings } from './store';

import { ModuleKey } from './modules';

export type Tab = 'home' | 'files' | 'search' | 'settings';
export type Route =
  | { name: 'tabs' }
  | { name: 'editor'; id: string }
  | { name: 'viewer'; id: string; page?: number; q?: string }
  | { name: 'scanDocs' }
  | { name: 'scanTools' }
  | { name: 'textEditor'; id: string }
  | { name: 'sheetEditor'; id: string }
  | { name: 'pdfEditor'; id: string; tool?: string };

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

/** Záložné skenovanie fotoaparátom, keď skener Google nie je k dispozícii. */
async function cameraFallback(): Promise<string[] | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Fotoaparát', 'SKENKO potrebuje prístup k fotoaparátu. Povoľ ho v nastaveniach telefónu.');
    return null;
  }
  const out: string[] = [];
  for (;;) {
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true });
    if (r.canceled || !r.assets[0]) break;
    out.push(r.assets[0].uri);
    const more = await new Promise<boolean>((res) =>
      Alert.alert(`Strana ${out.length} je odfotená`, 'Chceš pridať ďalšiu stranu?', [
        { text: 'Hotovo', onPress: () => res(false) },
        { text: 'Ďalšia strana', onPress: () => res(true) },
      ], { cancelable: false }),
    );
    if (!more) break;
  }
  return out.length ? out : null;
}

function askFallback(detail: string): Promise<string[] | null> {
  return new Promise((res) =>
    Alert.alert(
      'Skener Google sa nespustil',
      `Môžeš strany odfotiť fotoaparátom a orezať ich ručne.\n\nDetail chyby: ${detail}`,
      [
        { text: 'Zrušiť', style: 'cancel', onPress: () => res(null) },
        { text: 'Odfotiť fotoaparátom', onPress: () => cameraFallback().then(res, () => res(null)) },
      ],
    ),
  );
}

async function scan(): Promise<string[] | null> {
  try {
    const r = await nativeScan(0, true);
    if (r.status !== 'success' || !r.images?.length) return null;
    return r.images.map((u) => (u.startsWith('file://') || u.startsWith('content://') ? u : 'file://' + u));
  } catch (e: any) {
    const detail = `${e?.code ?? 'ERR'}: ${String(e?.message ?? e).slice(0, 200)}`;
    console.warn('scan', detail);
    return askFallback(detail);
  }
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
  return d;
}

export async function sharePdf(d: Doc) {
  await withBusy('Pripravujem PDF…', async () => {
    const uri = sharedPdfCopy(d);
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: d.name, UTI: 'com.adobe.pdf' });
  });
}
