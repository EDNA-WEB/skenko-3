// Režimy skenovania z obrazoviek Skenovať a Nástroje – čo sa stane so stranami po naskenovaní.
import { Alert } from 'react-native';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { OcrResult, recognize } from '../modules/skenko-native';
import { ScanOpts, startScan, takeOmr } from './scanSession';
import { nav, withBusy } from './nav';
import { getDocs, getSettings } from './store';
import { appendScans, createFromScans, idCardPdf, safeName } from './pdf';
import { createOffice, getOffice, nextName, readContent, writeContent } from './files';
import { queueOcr } from './ocr';
import { buildPptx } from './pptx';
import { LOCALE, tr } from './i18n';

export type ScanMode =
  | 'quick' | 'gallery' | 'pdf' | 'word' | 'text' | 'excel' | 'id' | 'board' | 'multi' | 'sign' | 'book'
  | 'translate' | 'mistakes' | 'noink' | 'receipts' | 'pptx';

const today = () => new Date().toLocaleDateString(LOCALE);

const OPTS: Record<ScanMode, ScanOpts> = {
  quick: {},
  gallery: { gallery: true },
  pdf: {},
  sign: {},
  word: { title: 'Odfoť text – appka ho prepíše do Wordu' },
  text: { title: 'Odfoť text, ktorý chceš prečítať' },
  translate: { title: 'Odfoť text, ktorý chceš preložiť' },
  excel: { title: 'Odfoť tabuľku – rovno a celú', filter: 'bw' },
  id: { steps: ['Predná strana dokladu', 'Zadná strana dokladu'], max: 2 },
  board: { title: 'Odfoť tabuľu alebo plátno', filter: 'board' },
  multi: { title: 'Fotíš strany jednu za druhou' },
  book: { title: 'Odfoť dvojstranu knihy', book: true },
  mistakes: { title: 'Odfoť otázku s chybou', crop: true },
  noink: { title: 'Odfoť vypísaný pracovný list', filter: 'noink' },
  receipts: { title: 'Odfoť bloček (účtenku)', filter: 'bw' },
  pptx: { title: 'Odfoť strany pre prezentáciu' },
};

function cleanup(imgs: string[]) {
  for (const u of imgs)
    try {
      new File(u).delete();
    } catch {}
}

/** Rozpoznanie textu na všetkých stranách. */
async function ocrAll(imgs: string[]): Promise<OcrResult[]> {
  const out: OcrResult[] = [];
  for (const u of imgs) out.push(await recognize(u));
  return out;
}

function ocrError(e: any) {
  Alert.alert(
    'Rozpoznanie textu',
    `Text sa nepodarilo prečítať.\n\n${String(e?.message ?? e)}\n\nRozpoznávanie potrebuje Služby Google Play. Pri prvom použití sa raz stiahne model (treba internet).`,
  );
}

const escH = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Odseky z rozpoznaného textu (riadky bloku spojené, rozdelené slová zlepené). */
export function paragraphs(r: OcrResult): string[] {
  return r.blocks
    .map((b) =>
      b.lines
        .map((l) => l.text.trim())
        .reduce((acc, l) => (acc.endsWith('-') && /^[a-záäčďéíĺľňóôŕšťúýž]/.test(l) ? acc.slice(0, -1) + l : acc ? acc + ' ' + l : l), ''),
    )
    .filter(Boolean);
}

export function ocrText(rs: OcrResult[]) {
  return rs.map((r) => paragraphs(r).join('\n\n')).join('\n\n');
}

// ---------- tabuľka z fotky ----------
type Cellish = { t: string; x: number; x2: number; y: number; h: number };
export function tableFrom(r: OcrResult): string[][] {
  // slová s polohou
  const words: Cellish[] = [];
  for (const b of r.blocks) for (const l of b.lines) for (const e of l.elements) if (e.width) words.push({ t: e.text, x: e.left, x2: e.left + e.width, y: e.top + e.height / 2, h: e.height });
  if (!words.length) return [];
  const hs = words.map((w) => w.h).sort((a, b) => a - b);
  const mh = hs[Math.floor(hs.length / 2)] || 20;
  // riadky podľa výšky
  words.sort((a, b) => a.y - b.y);
  const rows: Cellish[][] = [];
  for (const w of words) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(w.y - last.reduce((s, q) => s + q.y, 0) / last.length) < mh * 0.6) last.push(w);
    else rows.push([w]);
  }
  // v riadku spoj slová do buniek (malá medzera = ten istý text)
  const cellRows = rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    const cells: Cellish[] = [];
    for (const w of row) {
      const c = cells[cells.length - 1];
      if (c && w.x - c.x2 < mh * 1.1) {
        c.t += ' ' + w.t;
        c.x2 = w.x2;
      } else cells.push({ ...w });
    }
    return cells;
  });
  // stĺpce podľa ľavých okrajov buniek
  const lefts = cellRows.flat().map((c) => c.x).sort((a, b) => a - b);
  const anchors: number[] = [];
  for (const x of lefts) if (!anchors.length || x - anchors[anchors.length - 1] > mh * 2.2) anchors.push(x);
  return cellRows.map((cells) => {
    const out: string[] = new Array(anchors.length).fill('');
    for (const c of cells) {
      let k = 0;
      for (let i = 0; i < anchors.length; i++) if (c.x >= anchors[i] - mh * 1.1) k = i;
      out[k] = out[k] ? out[k] + ' ' + c.t : c.t;
    }
    return out;
  });
}

function sheetFromRows(name: string, rows: string[][]) {
  const cells: Record<string, { v: string; s?: any }> = {};
  rows.forEach((row, r) => row.forEach((v, c) => v && (cells[`${r},${c}`] = { v, ...(r === 0 ? { s: { b: true } } : {}) })));
  const colW: Record<number, number> = {};
  const n = Math.max(0, ...rows.map((r) => r.length));
  for (let c = 0; c < n; c++) colW[c] = Math.min(260, Math.max(70, ...rows.map((r) => (r[c] ?? '').length * 8 + 16)));
  return { name, cells, colW };
}

// ---------- účtenky ----------
export type Receipt = { shop: string; date: string; total: string };
export function parseReceipt(r: OcrResult): Receipt {
  const lines = r.blocks.flatMap((b) => b.lines.map((l) => l.text.trim())).filter(Boolean);
  const shop = lines.find((l) => /[A-Za-zÁ-ž]{3}/.test(l) && !/^(dic|ič|ičo|dič|ic dph|pokladni|bloček|doklad)/i.test(l)) ?? '';
  const dm = r.text.match(/(\d{1,2})[.\/-]\s?(\d{1,2})[.\/-]\s?(\d{2,4})/);
  let date = '';
  if (dm) {
    const y = dm[3].length === 2 ? '20' + dm[3] : dm[3];
    date = `${+dm[1]}. ${+dm[2]}. ${y}`;
  }
  const amt = (s0: string) => {
    const s = s0.replace(/\d{1,2}[.\/-]\s?\d{1,2}[.\/-]\s?\d{2,4}/g, ' ').replace(/\d{1,2}:\d{2}/g, ' ');
    const m = s.match(/(\d{1,5}(?:[ .]\d{3})*[.,]\d{2})(?!\d)/g);
    return m ? m.map((x) => parseFloat(x.replace(/[ .](?=\d{3})/g, '').replace(',', '.'))) : [];
  };
  let total: number | null = null;
  const keys = /(spolu|suma|celkom|k úhrade|k uhrade|na úhradu|celková|total|zaplatené|platba|hotovos)/i;
  for (let i = 0; i < lines.length && total == null; i++)
    if (keys.test(lines[i])) {
      let v = amt(lines[i]);
      if (!v.length) v = amt(lines[i + 1] ?? '');
      if (v.length) total = Math.max(...v);
    }
  if (total == null) {
    const all = amt(r.text).filter((v) => v < 100000);
    if (all.length) total = Math.max(...all);
  }
  return { shop: shop.slice(0, 60), date, total: total == null ? '' : total.toFixed(2).replace('.', ',') };
}

async function addReceipts(list: Receipt[]) {
  const name = tr('Účtenky');
  let f = getOffice().find((o) => o.kind === 'sheets' && o.name === name);
  const head = [tr('Dátum'), tr('Obchod'), tr('Suma (€)')];
  let sheet: any;
  let wb: any;
  if (f) {
    const c: any = await readContent(f.id);
    wb = c?.wb;
  }
  if (!wb) {
    sheet = sheetFromRows(name, [head]);
    sheet.cells['0,4'] = { v: tr('Spolu'), s: { b: true, ha: 'right' } };
    sheet.cells['0,5'] = { v: '=SUM(C2:C2000)', s: { b: true, nf: 'currency', dec: 2, fill: '#FFF6D1' } };
    sheet.colW = { 0: 100, 1: 190, 2: 90, 3: 20, 4: 70, 5: 100 };
    sheet.freeze = { r: 1, c: 0 };
    wb = { sheets: [sheet], active: 0 };
  }
  sheet = wb.sheets[0];
  let r = 1;
  while (sheet.cells[`${r},0`] || sheet.cells[`${r},1`] || sheet.cells[`${r},2`]) r++;
  for (const x of list) {
    sheet.cells[`${r},0`] = { v: x.date || today(), s: { nf: 'date' } };
    sheet.cells[`${r},1`] = { v: x.shop };
    sheet.cells[`${r},2`] = { v: x.total, s: { nf: 'currency', dec: 2 } };
    r++;
  }
  if (!f) f = createOffice('sheets', name, { wb });
  else writeContent(f.id, { wb }, {});
  return f;
}

// ---------- hlavná funkcia ----------
export async function runScan(mode: ScanMode) {
  const imgs = await startScan(OPTS[mode]);
  if (!imgs || !imgs.length) return;
  try {
    switch (mode) {
      case 'quick':
      case 'gallery':
      case 'board':
      case 'multi':
      case 'book':
      case 'noink':
      case 'pdf':
      case 'sign': {
        const d = await withBusy('Ukladám dokument…', () => createFromScans(imgs));
        if (!d) return;
        if (getSettings().autoOcr) queueOcr(d.id);
        if (mode === 'pdf') nav.push({ name: 'pdfEditor', id: d.id });
        else if (mode === 'sign') nav.push({ name: 'pdfEditor', id: d.id, tool: 'sign' });
        else nav.push({ name: 'editor', id: d.id });
        return;
      }
      case 'id': {
        const d = await withBusy('Skladám doklad na A4…', () => idCardPdf(imgs, `${tr('Doklad')} ${today()}`));
        if (d) nav.push({ name: 'pdfEditor', id: d.id });
        return;
      }
      case 'mistakes': {
        const name = tr('Zošit chýb');
        const ex = getDocs().find((d) => d.name === name);
        const d = await withBusy('Pridávam do zošita chýb…', () => (ex ? appendScans(ex.id, imgs) : createFromScans(imgs, name)));
        if (d) nav.push({ name: 'editor', id: d.id });
        return;
      }
      case 'pptx': {
        await withBusy('Vytváram prezentáciu…', async () => {
          const bytes = await Promise.all(imgs.map((u) => new File(u).bytes()));
          const title = `${tr('Prezentácia')} ${today()}`;
          const out = new File(Paths.cache, `${safeName(title)}.pptx`);
          if (out.exists) out.delete();
          out.create();
          out.write(buildPptx(bytes, title));
          await Sharing.shareAsync(out.uri, { mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', dialogTitle: title });
        });
        return;
      }
      case 'word':
      case 'text':
      case 'translate':
      case 'excel':
      case 'receipts': {
        let rs: OcrResult[] = [];
        try {
          rs = (await withBusy('Čítam text…', () => ocrAll(imgs))) ?? [];
        } catch (e) {
          return ocrError(e);
        }
        if (!rs.length) return;
        if (mode === 'word') {
          const html = rs.map((r) => paragraphs(r).map((p) => `<p>${escH(p)}</p>`).join('')).join('<p></p>');
          const f = createOffice('text', nextName('text'), { html: html || '<p></p>' });
          nav.push({ name: 'textEditor', id: f.id });
        } else if (mode === 'excel') {
          const rows = rs.flatMap((r, i) => (i ? [[], ...tableFrom(r)] : tableFrom(r)));
          if (!rows.length) return Alert.alert('Na Excel', 'Na fotke som nenašiel žiadny text.');
          const name = `${tr('Tabuľka zo skenu')} ${today()}`;
          const f = createOffice('sheets', name, { wb: { sheets: [sheetFromRows(tr('Hárok1'), rows)], active: 0 } });
          nav.push({ name: 'sheetEditor', id: f.id });
        } else if (mode === 'receipts') {
          const list = rs.map(parseReceipt);
          const f = await addReceipts(list);
          nav.push({ name: 'sheetEditor', id: f.id });
        } else {
          const { showOcr } = require('./screens/OcrResult');
          showOcr(ocrText(rs), mode === 'translate');
        }
        return;
      }
    }
  } finally {
    cleanup(imgs);
  }
}
