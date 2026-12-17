import TextRecognition from '@react-native-ml-kit/text-recognition';
import PdfThumbnail from 'react-native-pdf-thumbnail';
import { File } from 'expo-file-system';
import { Word, getDoc, getSettings, patchDoc, pdfFile } from './store';
import { addTextLayer } from './pdf';

const running = new Set<string>();
const queue: string[] = [];

/** Rozpozná text na všetkých stranách, ktoré ho ešte nemajú. */
export function queueOcr(id: string) {
  if (running.has(id) || queue.includes(id)) return;
  queue.push(id);
  pump();
}

let busy = false;
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const id = queue.shift()!;
    running.add(id);
    try {
      await ocrDoc(id);
    } catch (e) {
      console.warn('OCR chyba', e);
      if (getDoc(id)) patchDoc(id, { ocr: 'error' });
    }
    running.delete(id);
  }
  busy = false;
}

async function ocrDoc(id: string) {
  let d = getDoc(id);
  if (!d) return;
  patchDoc(id, { ocr: 'running' });
  const n = d.pages.length;
  for (let i = 0; i < n; i++) {
    d = getDoc(id);
    if (!d || !d.pages[i] || d.pages[i].text !== undefined) continue;
    const rev = d.updated;
    const img = await PdfThumbnail.generate(pdfFile(id).uri, i, { maxWidth: 2000, quality: 92 });
    const res = await TextRecognition.recognize(img.uri);
    try {
      new File(img.uri).delete();
    } catch {}
    const words: Word[] = [];
    for (const b of res.blocks)
      for (const l of b.lines)
        for (const e of l.elements) {
          if (!e.frame) continue;
          words.push({
            t: e.text,
            x: e.frame.left / img.width,
            y: e.frame.top / img.height,
            w: e.frame.width / img.width,
            h: e.frame.height / img.height,
          });
        }
    const text = res.blocks.map((b) => b.text).join('\n\n');
    const cur = getDoc(id);
    if (!cur) return;
    if (cur.updated !== rev) {
      // počas rozpoznávania sa strany zmenili – začni odznova so správnym poradím
      queue.push(id);
      return;
    }
    patchDoc(id, { pages: cur.pages.map((p, j) => (j === i ? { ...p, text, words } : p)) });
  }
  if (getSettings().textLayer) await addTextLayer(id);
  patchDoc(id, { ocr: 'done' });
}

export function isOcrBusy(id: string) {
  return running.has(id) || queue.includes(id);
}
