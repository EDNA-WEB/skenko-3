// Záloha a obnova všetkých dát SKENKO do jedného súboru (.skenko) – bez internetu a bez registrácie.
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { loadStore, getDocs } from './store';
import { loadOffice, getOffice } from './files';
import { flushNotes, getNotes, loadNotes } from './notes';
import { reloadFav } from './favorites';
import { loadCalendar } from './calendar';

/*
 Formát súboru:
   "SKENKOBK1"  (9 bajtov)
   opakovane: [dĺžka mena u16][meno UTF-8][veľkosť u32 low][veľkosť u32 high][dáta]
   prvá položka je manifest.json
*/
const MAGIC = 'SKENKOBK1';
const DIRS = ['skenko', 'skenko-office', 'skenko-notes', 'skenko-cal'];
const FILES = ['skenko-fav.json', 'skenko-test.json', 'skenko-ui.json'];
const CHUNK = 1 << 20;

type Manifest = { app: 'SKENKO'; v: 1; created: number; base: string; docs: number; office: number; notes: number; files: number; bytes: number };

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const docBase = () => new Directory(Paths.document).uri.replace(/\/?$/, '/');

function walk(dir: Directory, rel: string, out: { rel: string; file: File }[]) {
  if (!dir.exists) return;
  for (const e of dir.list()) {
    const name = rel + '/' + e.name;
    if (e instanceof Directory) walk(e, name, out);
    else out.push({ rel: name, file: e as File });
  }
}

function collect() {
  const out: { rel: string; file: File }[] = [];
  for (const d of DIRS) walk(new Directory(Paths.document, d), d, out);
  for (const f of FILES) {
    const x = new File(Paths.document, f);
    if (x.exists) out.push({ rel: f, file: x });
  }
  return out;
}

function header(name: string, size: number) {
  const nb = enc(name);
  const h = new Uint8Array(2 + nb.length + 8);
  const dv = new DataView(h.buffer);
  dv.setUint16(0, nb.length, true);
  h.set(nb, 2);
  dv.setUint32(2 + nb.length, size % 0x100000000, true);
  dv.setUint32(6 + nb.length, Math.floor(size / 0x100000000), true);
  return h;
}

export type Progress = (done: number, total: number) => void;

/** Vytvorí zálohu a otvorí okno zdieľania (Google Disk, e-mail, uloženie do Súborov…). */
export async function createBackup(onProgress?: Progress): Promise<{ file: File; bytes: number }> {
  flushNotes();
  const items = collect();
  const total = items.reduce((s, i) => s + i.file.size, 0);
  const man: Manifest = { app: 'SKENKO', v: 1, created: Date.now(), base: docBase(), docs: getDocs().length, office: getOffice().length, notes: getNotes().length, files: items.length, bytes: total };
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const out = new File(Paths.cache, `SKENKO-zaloha-${stamp}.skenko`);
  if (out.exists) out.delete();
  out.create();
  const w = out.open();
  let done = 0;
  try {
    w.writeBytesSync(enc(MAGIC));
    const mb = enc(JSON.stringify(man));
    w.writeBytesSync(header('manifest.json', mb.length));
    w.writeBytesSync(mb);
    for (const it of items) {
      const size = it.file.size;
      w.writeBytesSync(header(it.rel, size));
      const r = it.file.open();
      try {
        let left = size;
        while (left > 0) {
          const b = await r.readBytes(Math.min(CHUNK, left));
          if (!b.length) break;
          await w.writeBytes(b);
          left -= b.length;
          done += b.length;
          onProgress?.(done, total);
        }
      } finally {
        r.close();
      }
    }
  } finally {
    w.close();
  }
  return { file: out, bytes: out.size };
}

export async function shareBackup(f: File) {
  await Sharing.shareAsync(f.uri, { mimeType: 'application/octet-stream', dialogTitle: 'SKENKO záloha' });
}

/** Vyberie súbor zálohy a prečíta jeho manifest (bez obnovy). */
export async function pickBackup(): Promise<{ file: File; man: Manifest } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled || !r.assets[0]) return null;
  const f = new File(r.assets[0].uri);
  const h = f.open();
  try {
    const magic = dec(h.readBytesSync(MAGIC.length));
    if (magic !== MAGIC) throw new Error('Toto nie je záloha SKENKO.');
    const len = dv(h.readBytesSync(2)).getUint16(0, true);
    const name = dec(h.readBytesSync(len));
    const sz = dv(h.readBytesSync(8));
    const size = sz.getUint32(0, true);
    if (name !== 'manifest.json' || size > 1e6) throw new Error('Záloha je poškodená.');
    const man = JSON.parse(dec(h.readBytesSync(size))) as Manifest;
    if (man.app !== 'SKENKO') throw new Error('Toto nie je záloha SKENKO.');
    return { file: f, man };
  } finally {
    h.close();
  }
}

/** Nahradí všetky súčasné dáta obsahom zálohy. */
export async function restoreBackup(src: File, man: Manifest, onProgress?: Progress) {
  flushNotes();
  // do dočasného priečinka – ak by sa niečo pokazilo, súčasné dáta ostanú
  const tmp = new Directory(Paths.cache, 'skenko-restore');
  if (tmp.exists) tmp.delete();
  tmp.create({ intermediates: true });
  const h = src.open();
  const total = src.size;
  const written: string[] = [];
  try {
    h.offset = MAGIC.length;
    while ((h.offset ?? 0) < total) {
      const len = dv(h.readBytesSync(2)).getUint16(0, true);
      const name = dec(h.readBytesSync(len));
      const sz = dv(h.readBytesSync(8));
      let left = sz.getUint32(0, true) + sz.getUint32(4, true) * 0x100000000;
      if (name.includes('..') || name.startsWith('/')) throw new Error('Záloha je poškodená.');
      if (name === 'manifest.json') {
        h.offset = (h.offset ?? 0) + left;
        continue;
      }
      const parts = name.split('/');
      let dir = tmp;
      for (const p of parts.slice(0, -1)) {
        dir = new Directory(dir, p);
        if (!dir.exists) dir.create({ intermediates: true });
      }
      const f = new File(dir, parts[parts.length - 1]);
      f.create({ overwrite: true });
      const w = f.open();
      try {
        while (left > 0) {
          const b = await h.readBytes(Math.min(CHUNK, left));
          if (!b.length) throw new Error('Záloha je neúplná.');
          await w.writeBytes(b);
          left -= b.length;
        }
      } finally {
        w.close();
      }
      written.push(name);
      onProgress?.(h.offset ?? 0, total);
    }
  } catch (e) {
    try {
      tmp.delete();
    } catch {}
    throw e;
  } finally {
    h.close();
  }

  // cesty k súborom v telefóne sa môžu líšiť – prepíšeme ich v JSON súboroch
  const base = docBase();
  if (man.base && man.base !== base)
    for (const name of written.filter((n) => n.endsWith('.json'))) {
      const f = new File(tmp, ...name.split('/'));
      try {
        const t = await f.text();
        if (t.includes(man.base)) f.write(t.split(man.base).join(base));
      } catch {}
    }

  // výmena: staré preč, nové na miesto
  for (const d of DIRS) {
    const cur = new Directory(Paths.document, d);
    const nw = new Directory(tmp, d);
    if (cur.exists) cur.delete();
    if (nw.exists) nw.move(new Directory(Paths.document));
  }
  for (const f of FILES) {
    const cur = new File(Paths.document, f);
    const nw = new File(tmp, f);
    if (nw.exists) {
      if (cur.exists) cur.delete();
      nw.move(new Directory(Paths.document));
    }
  }
  try {
    tmp.delete();
  } catch {}
  await Promise.all([loadStore(), loadOffice(), loadNotes(), loadCalendar()]);
  reloadFav();
}
