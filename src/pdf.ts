import { Directory, File, Paths } from 'expo-file-system';
import { Asset } from 'expo-asset';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { PDFDocument, PDFName, PDFNumber, degrees, PDFFont } from '@cantoo/pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import PdfThumbnail from 'react-native-pdf-thumbnail';
import { askPassword } from './components/PasswordPrompt';
import { Doc, Page, Word, docDir, getDoc, newId, pdfFile, upsertDoc, nextDocName, patchDoc } from './store';

const A4W = 595.28;

async function readBytes(uri: string) {
  return new File(uri).bytes();
}

async function loadPdf(id: string) {
  const bytes = await pdfFile(id).bytes();
  return PDFDocument.load(bytes, { password: '' });
}

const isPwError = (e: any) => /password|encrypt/i.test(String(e?.message ?? e)) || e?.constructor?.name === 'EncryptedPDFError';

/**
 * Otvorí PDF aj keď je zabezpečené. Súbor iba s obmedzeniami (bez hesla na otvorenie) sa odomkne sám,
 * pri hesle sa appka opýta. Vráti dokument a odomknuté bajty (null, ak používateľ zrušil).
 */
export async function openPdfBytes(bytes: Uint8Array, name: string): Promise<{ pdf: PDFDocument; bytes: Uint8Array } | null> {
  let pw = '';
  let wrong = false;
  for (;;) {
    try {
      const pdf = await PDFDocument.load(bytes, { password: pw });
      // zabezpečené PDF uložíme odomknuté – inak by sa úpravy nedali zapísať
      const enc = await PDFDocument.load(bytes, { ignoreEncryption: true }).then((d) => d.isEncrypted).catch(() => true);
      return { pdf, bytes: enc ? await pdf.save() : bytes };
    } catch (e: any) {
      if (!isPwError(e)) throw e;
      const p = await askPassword(name, wrong);
      if (p === null) return null;
      pw = p;
      wrong = true;
    }
  }
}

async function writePdf(id: string, pdf: PDFDocument) {
  const bytes = await pdf.save();
  const dir = docDir(id);
  if (!dir.exists) dir.create({ intermediates: true });
  const f = pdfFile(id);
  if (f.exists) f.delete();
  f.create();
  f.write(bytes);
  return bytes.length;
}

/** Každý obrázok prevedie na JPEG (fotky z galérie môžu byť HEIC/WebP/PNG, ktoré PDF nepodporuje) a zmenší na rozumnú veľkosť. */
async function normalizeImage(uri: string): Promise<{ uri: string; w: number; h: number; tmp: boolean }> {
  const ctx = ImageManipulator.manipulate(uri);
  const first = await ctx.renderAsync();
  // strany zo skenera SKENKO sú už hotové JPEG – nekomprimovať znova (žiadna strata kvality)
  if (uri.includes('/skenko-sken/') && /\.jpe?g$/i.test(uri)) return { uri, w: first.width, h: first.height, tmp: true };
  let img = first;
  const max = Math.max(first.width, first.height);
  if (max > 2600) {
    const k = 2600 / max;
    img = await ImageManipulator.manipulate(uri)
      .resize({ width: Math.round(first.width * k), height: Math.round(first.height * k) })
      .renderAsync();
  }
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.86 });
  return { uri: out.uri, w: out.width, h: out.height, tmp: true };
}

async function addImagePages(pdf: PDFDocument, uris: string[]) {
  for (const src of uris) {
    const n = await normalizeImage(src);
    const bytes = await readBytes(n.uri);
    const img = await pdf.embedJpg(bytes);
    const pw = A4W;
    const ph = (A4W * n.h) / n.w;
    const page = pdf.addPage([pw, ph]);
    page.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
    try {
      new File(n.uri).delete();
    } catch {}
  }
}

/** Vygeneruje náhľady všetkých strán do priečinka dokumentu. */
export async function renderThumbs(id: string): Promise<string[]> {
  const res = await PdfThumbnail.generateAllPages(pdfFile(id).uri, { maxWidth: 520, quality: 78 });
  const dir = new Directory(docDir(id), 'nahlady');
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true });
  const rev = Date.now().toString(36);
  return Promise.all(
    res.map(async (r, i) => {
      const src = new File(r.uri);
      const dst = new File(dir, `${i + 1}-${rev}.jpg`);
      await src.move(dst);
      return dst.uri;
    }),
  );
}

async function finish(id: string, base: Doc, size: number, pages: Omit<Page, 'thumb'>[]) {
  const thumbs = await renderThumbs(id);
  const doc: Doc = {
    ...base,
    size,
    updated: Date.now(),
    pages: thumbs.map((thumb, i) => ({ ...(pages[i] ?? {}), thumb })),
  };
  upsertDoc(doc);
  return doc;
}

// ---------- vytvorenie ----------
export async function createFromScans(images: string[], name = nextDocName(), kind: Doc['kind'] = 'scan') {
  const id = newId();
  const pdf = await PDFDocument.create();
  pdf.setTitle(name);
  pdf.setCreator('SKENKO 3 – Developed by Matúš Bereš');
  await addImagePages(pdf, images);
  const size = await writePdf(id, pdf);
  const now = Date.now();
  return finish(
    id,
    { id, name, kind, created: now, updated: now, size, ocr: 'none', pages: [] },
    size,
    images.map(() => ({})),
  );
}

export async function importPdf(uri: string, fileName: string) {
  const id = newId();
  const name0 = fileName.replace(/\.pdf$/i, '');
  const opened = await openPdfBytes(await readBytes(uri), name0);
  if (!opened) return null;
  const { pdf, bytes } = opened;
  const n = pdf.getPageCount();
  const dir = docDir(id);
  dir.create({ intermediates: true });
  const f = pdfFile(id);
  f.create();
  f.write(bytes);
  const now = Date.now();
  const name = fileName.replace(/\.pdf$/i, '');
  return finish(
    id,
    { id, name, kind: 'import', created: now, updated: now, size: bytes.length, ocr: 'none', pages: [] },
    bytes.length,
    Array.from({ length: n }, () => ({})),
  );
}

// ---------- úpravy strán ----------
function strip(p: Page): Omit<Page, 'thumb'> {
  const { thumb, ...rest } = p;
  return rest;
}

function rotateWords(words: Word[] | undefined, deg: number): Word[] | undefined {
  if (!words) return words;
  let out = words;
  const steps = (((deg / 90) % 4) + 4) % 4;
  for (let s = 0; s < steps; s++) out = out.map((w) => ({ t: w.t, x: 1 - w.y - w.h, y: w.x, w: w.h, h: w.w }));
  return out;
}

export async function rotatePages(id: string, idx: number[], deg = 90) {
  const d = getDoc(id)!;
  const pdf = await loadPdf(id);
  for (const i of idx) {
    const p = pdf.getPage(i);
    p.setRotation(degrees((p.getRotation().angle + deg + 360) % 360));
  }
  const size = await writePdf(id, pdf);
  const pages = d.pages.map((p, i) => (idx.includes(i) ? { ...strip(p), words: rotateWords(p.words, deg) } : strip(p)));
  return finish(id, { ...d, edited: true }, size, pages);
}

export async function deletePages(id: string, idx: number[]) {
  const d = getDoc(id)!;
  const pdf = await loadPdf(id);
  [...idx].sort((a, b) => b - a).forEach((i) => pdf.removePage(i));
  const size = await writePdf(id, pdf);
  const pages = d.pages.filter((_, i) => !idx.includes(i)).map(strip);
  return finish(id, { ...d, edited: true }, size, pages);
}

/** Zmení poradie strán priamo v dokumente – formuláre, záložky a metadáta zostanú zachované. */
function reorderInPlace(pdf: PDFDocument, order: number[]) {
  const pages = pdf.getPages();
  for (const p of pages)
    for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) {
      const key = PDFName.of(k);
      if (!p.node.get(key)) {
        const v = p.node.getInheritableAttribute(key);
        if (v) p.node.set(key, v);
      }
    }
  const root = pdf.catalog.Pages();
  const rootRef = pdf.catalog.get(PDFName.of('Pages'))!;
  root.set(PDFName.of('Kids'), pdf.context.obj(order.map((i) => pages[i].ref)));
  root.set(PDFName.of('Count'), PDFNumber.of(order.length));
  for (const i of order) pages[i].node.set(PDFName.of('Parent'), rootRef);
}

export async function reorderPages(id: string, order: number[]) {
  const d = getDoc(id)!;
  const src = await loadPdf(id);
  const isPerm = order.length === src.getPageCount() && new Set(order).size === order.length;
  let out = src;
  if (isPerm) reorderInPlace(src, order);
  else {
    out = await PDFDocument.create();
    (await out.copyPages(src, order)).forEach((p) => out.addPage(p));
    out.setTitle(d.name);
  }
  const size = await writePdf(id, out);
  return finish(id, { ...d, edited: true }, size, order.map((i) => strip(d.pages[i])));
}

export async function movePage(id: string, from: number, to: number) {
  const d = getDoc(id)!;
  if (to < 0 || to >= d.pages.length) return d;
  const order = d.pages.map((_, i) => i);
  order.splice(to, 0, order.splice(from, 1)[0]);
  return reorderPages(id, order);
}

export async function appendScans(id: string, images: string[]) {
  const d = getDoc(id)!;
  const pdf = await loadPdf(id);
  await addImagePages(pdf, images);
  const size = await writePdf(id, pdf);
  const pages = [...d.pages.map(strip), ...images.map(() => ({}))];
  return finish(id, { ...d, edited: true, ocr: d.ocr === 'done' ? 'none' : d.ocr }, size, pages);
}

export async function mergePdfs(id: string, uris: string[]) {
  const d = getDoc(id)!;
  const pdf = await loadPdf(id);
  const extra: Omit<Page, 'thumb'>[] = [];
  for (const uri of uris) {
    const op = await openPdfBytes(await readBytes(uri), decodeURIComponent(uri.split('/').pop() ?? 'PDF'));
    if (!op) continue;
    const other = op.pdf;
    const copied = await pdf.copyPages(other, other.getPageIndices());
    copied.forEach((p) => {
      pdf.addPage(p);
      extra.push({});
    });
  }
  const size = await writePdf(id, pdf);
  return finish(id, { ...d, edited: true, ocr: d.ocr === 'done' ? 'none' : d.ocr }, size, [...d.pages.map(strip), ...extra]);
}

export async function extractPages(id: string, idx: number[], name: string) {
  const d = getDoc(id)!;
  const src = await loadPdf(id);
  const out = await PDFDocument.create();
  const sorted = [...idx].sort((a, b) => a - b);
  (await out.copyPages(src, sorted)).forEach((p) => out.addPage(p));
  out.setTitle(name);
  const nid = newId();
  const size = await writePdf(nid, out);
  const now = Date.now();
  return finish(
    nid,
    { id: nid, name, kind: d.kind, created: now, updated: now, size, ocr: d.ocr === 'done' ? 'done' : 'none', pages: [] },
    size,
    sorted.map((i) => strip(d.pages[i])),
  );
}

export async function duplicateDoc(id: string, name: string) {
  const d = getDoc(id)!;
  return extractPages(id, d.pages.map((_, i) => i), name);
}

// ---------- neviditeľná textová vrstva (prehľadávateľné PDF) ----------
let fontBytes: Uint8Array | null = null;
async function textFont(pdf: PDFDocument): Promise<PDFFont> {
  if (!fontBytes) {
    const asset = Asset.fromModule(require('../assets/fonts/PdfText.ttf'));
    await asset.downloadAsync();
    fontBytes = await new File(asset.localUri ?? asset.uri).bytes();
  }
  pdf.registerFontkit(fontkit);
  return pdf.embedFont(fontBytes, { subset: true });
}

export async function addTextLayer(id: string) {
  const d = getDoc(id)!;
  const todo = d.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.words?.length && !p.layer);
  if (!todo.length) return d;
  const pdf = await loadPdf(id);
  const font = await textFont(pdf);
  const done = new Set<number>();
  for (const { p, i } of todo) {
    const page = pdf.getPage(i);
    if (page.getRotation().angle % 360 !== 0) continue; // otočené strany: text ostane len v appke
    const { width: W, height: H } = page.getSize();
    for (const w of p.words!) {
      const boxH = w.h * H;
      const boxW = w.w * W;
      if (boxH < 2 || !w.t.trim()) continue;
      try {
        let size = boxH * 0.82;
        const tw = font.widthOfTextAtSize(w.t, size);
        if (tw > 0) size = Math.min(size * 1.25, size * (boxW / tw));
        page.drawText(w.t, {
          x: w.x * W,
          y: H - (w.y + w.h) * H + boxH * 0.18,
          size,
          font,
          opacity: 0,
        });
      } catch {}
    }
    done.add(i);
  }
  const size = await writePdf(id, pdf);
  const cur = getDoc(id)!;
  const doc = { ...cur, size, pages: cur.pages.map((p, i) => (done.has(i) ? { ...p, layer: true } : p)) };
  upsertDoc(doc);
  return doc;
}

// ---------- export ----------
export function exportFile(name: string, content: string) {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  f.write(content);
  return f.uri;
}

export function safeName(s: string) {
  return s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'dokument';
}

export function sharedPdfCopy(d: Doc) {
  // kópia s pekným názvom súboru, aby ho príjemca nevidel ako „dokument.pdf“
  const dst = new File(Paths.cache, `${safeName(d.name)}.pdf`);
  if (dst.exists) dst.delete();
  pdfFile(d.id).copySync(dst);
  return dst.uri;
}

// ---------- modul PDF ----------
/** Uloží PDF upravené v editore (anotácie, podpis, formulár) a obnoví náhľady. */
export async function replacePdf(id: string, b64: string) {
  const d = getDoc(id)!;
  const f = pdfFile(id);
  if (f.exists) f.delete();
  f.create();
  f.write(b64, { encoding: 'base64' });
  const size = f.size ?? d.size;
  return finish(id, { ...d, edited: true }, size, d.pages.map(strip));
}

export async function createBlank(name: string, pages = 1) {
  const id = newId();
  const pdf = await PDFDocument.create();
  pdf.setTitle(name);
  pdf.setCreator('SKENKO 3 – Developed by Matúš Bereš');
  for (let i = 0; i < pages; i++) pdf.addPage([A4W, 841.89]);
  const size = await writePdf(id, pdf);
  const now = Date.now();
  return finish(id, { id, name, kind: 'import', created: now, updated: now, size, ocr: 'none', pages: [] }, size, [{}]);
}

export async function mergeNew(files: { uri: string; name: string }[]) {
  const first = await importPdf(files[0].uri, files[0].name);
  if (!first) return null;
  if (files.length > 1) await mergePdfs(first.id, files.slice(1).map((f) => f.uri));
  patchDoc(first.id, { name: `Spojené PDF (${files.length})` });
  return getDoc(first.id)!;
}

// ---------- pomocné funkcie pre nástroje skenovania ----------
const fontCache: Record<string, Uint8Array> = {};
/** Písmo Carlito (s diakritikou) pre PDF, ktoré vytvára appka. */
export async function docFont(pdf: PDFDocument, bold = false): Promise<PDFFont> {
  const k = bold ? 'Carlito-Bold.ttf' : 'Carlito-Regular.ttf';
  if (!fontCache[k]) {
    const { DOC_FONTS } = require('./web/docFonts');
    const asset = Asset.fromModule(DOC_FONTS[k]);
    await asset.downloadAsync();
    fontCache[k] = await new File(asset.localUri ?? asset.uri).bytes();
  }
  pdf.registerFontkit(fontkit);
  return pdf.embedFont(fontCache[k], { subset: false });
}

/** Uloží hotové PDF (bajty) do SKENKO ako nový dokument. */
export async function createFromPdfBytes(bytes: Uint8Array, name: string) {
  const tmp = new File(Paths.cache, `skenko-${Date.now()}.pdf`);
  tmp.create();
  tmp.write(bytes);
  try {
    return await importPdf(tmp.uri, name);
  } finally {
    try {
      tmp.delete();
    } catch {}
  }
}

/** Doklad: predná a zadná strana v skutočnej veľkosti (85,6 × 54 mm) na jednej A4. */
export async function idCardPdf(images: string[], name: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(name);
  pdf.setCreator('SKENKO 3 – Developed by Matúš Bereš');
  const mm = 72 / 25.4;
  const page = pdf.addPage([A4W, 841.89]);
  const cw = 85.6 * mm,
    ch = 54 * mm;
  let y = 841.89 - 30 * mm - ch;
  for (const src of images.slice(0, 2)) {
    const n = await normalizeImage(src);
    const img = await pdf.embedJpg(await readBytes(n.uri));
    // doklad na šírku – otoč, ak je fotka na výšku
    const landscape = n.w >= n.h;
    const x = (A4W - cw) / 2;
    if (landscape) page.drawImage(img, { x, y, width: cw, height: ch });
    else page.drawImage(img, { x, y: y + ch, width: ch, height: cw, rotate: degrees(-90) });
    y -= ch + 20 * mm;
    try {
      new File(n.uri).delete();
    } catch {}
  }
  return createFromPdfBytes(await pdf.save(), name);
}

/** Odomkne uložené PDF (staršie dokumenty uložené ešte zamknuté). Vráti false, ak používateľ zrušil. */
export async function unlockDoc(id: string): Promise<boolean> {
  const d = getDoc(id);
  const op = await openPdfBytes(await pdfFile(id).bytes(), d?.name ?? 'PDF');
  if (!op) return false;
  const f = pdfFile(id);
  if (f.exists) f.delete();
  f.create();
  f.write(op.bytes);
  patchDoc(id, { size: op.bytes.length });
  return true;
}
