import { Alert, Linking } from 'react-native';
import * as Legacy from 'expo-file-system/legacy';
import { File, Paths } from 'expo-file-system';
import { nav, withBusy } from './nav';
import { importPdf } from './pdf';
import { createOffice } from './files';

/** Súbor otvorený z inej appky („Otvoriť pomocou SKENKO“): PDF, Word (.docx), Excel (.xlsx), CSV. */
function guessName(uri: string) {
  try {
    const last = decodeURIComponent(uri.split('/').pop() ?? '');
    const n = last.split(':').pop() ?? '';
    if (/\.(pdf|docx|xlsx|csv)$/i.test(n)) return n;
  } catch {}
  return '';
}

function kindOf(bytes: Uint8Array, name: string): 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'csv' | null {
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'pdf';
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const sub = bytes.subarray(0, Math.min(bytes.length, 400000));
    let head = '';
    for (let i = 0; i < sub.length; i += 8192) head += String.fromCharCode.apply(null, Array.from(sub.subarray(i, i + 8192)));
    if (head.includes('word/')) return 'docx';
    if (head.includes('xl/')) return 'xlsx';
    if (head.includes('ppt/')) return 'pptx';
  }
  if (/\.csv$/i.test(name)) return 'csv';
  return null;
}

const handled = new Set<string>();
export async function openIncoming(url: string | null | undefined, nameHint?: string, force = false) {
  if (!url || (handled.has(url) && !force)) return;
  if (!url.startsWith('content://') && !url.startsWith('file://')) return;
  handled.add(url);
  await withBusy('Otváram súbor…', async () => {
    const dst = new File(Paths.cache, `prijate-${Date.now()}`);
    await Legacy.copyAsync({ from: url, to: dst.uri }).catch(async () => {
      // SAF súbor – skopírovať cez nové API
      new File(url).copySync(dst);
    });
    const bytes = await dst.bytes();
    const name0 = nameHint || guessName(url);
    const kind = kindOf(bytes, name0);
    const base = (name0 || 'Otvorený súbor').replace(/\.(pdf|docx|xlsx|pptx|csv)$/i, '');
    if (kind === 'pdf') {
      const d = await importPdf(dst.uri, base);
      if (!d) return;
      nav.module('pdf');
      nav.push({ name: 'pdfEditor', id: d.id });
    } else if (kind === 'docx') {
      const f = createOffice('text', base, { docxB64: await dst.base64() });
      nav.module('text');
      nav.push({ name: 'textEditor', id: f.id });
    } else if (kind === 'xlsx') {
      const f = createOffice('sheets', base, { xlsxB64: await dst.base64() });
      nav.module('sheets');
      nav.push({ name: 'sheetEditor', id: f.id });
    } else if (kind === 'pptx') {
      const f = createOffice('slides', base, { pptxB64: await dst.base64() });
      nav.module('slides');
      nav.push({ name: 'slidesEditor', id: f.id });
    } else if (kind === 'csv') {
      const f = createOffice('sheets', base, { csv: await dst.text() });
      nav.module('sheets');
      nav.push({ name: 'sheetEditor', id: f.id });
    } else {
      Alert.alert('Neznámy súbor', 'SKENKO vie otvoriť PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx) a CSV.');
    }
    try {
      dst.delete();
    } catch {}
  });
}

export function listenIncoming() {
  Linking.getInitialURL().then(openIncoming).catch(() => {});
  const sub = Linking.addEventListener('url', (e) => openIncoming(e.url));
  return () => sub.remove();
}
