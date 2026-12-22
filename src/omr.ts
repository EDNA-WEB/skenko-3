// Sken testov – hárok odpovedí na tlač. Rozloženie musí sedieť s editors/scan/src/vision.ts (OMR).
import { PDFDocument, rgb } from '@cantoo/pdf-lib';
import { File, Paths } from 'expo-file-system';
import { docFont } from './pdf';
import { tr } from './i18n';

export const OMR = { mark: [[14, 14], [196, 14], [196, 283], [14, 283]], colX: 22, colStep: 62, rowY: 62, rowStep: 10.5, bubX: 16, bubStep: 10, r: 3.2 };
export const omrCols = (n: number) => (n <= 20 ? 1 : n <= 40 ? 2 : 3);

/** Vytvorí PDF s hárkom odpovedí pre n otázok (A–D) a vráti cestu k súboru. */
export async function answerSheetPdf(n: number, title: string): Promise<string> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator('SKENKO 3 – Developed by Matúš Bereš');
  const mm = 72 / 25.4;
  const W = 210 * mm,
    H = 297 * mm;
  const page = pdf.addPage([W, H]);
  const f = await docFont(pdf, false);
  const fb = await docFont(pdf, true);
  const X = (x: number) => x * mm;
  const Y = (y: number) => H - y * mm;
  const black = rgb(0, 0, 0);
  const gray = rgb(0.55, 0.57, 0.6);
  // značky v rohoch
  for (const [x, y] of OMR.mark) page.drawRectangle({ x: X(x - 4), y: Y(y + 4), width: 8 * mm, height: 8 * mm, color: black });
  page.drawText(title, { x: X(36), y: Y(25), size: 17, font: fb, color: black });
  page.drawText(tr('Vyplň celý krúžok tmavým perom. Opravu prečiarkni a vyplň nový krúžok – appka berie najtmavší.'), { x: X(36), y: Y(31), size: 8.5, font: f, color: gray });
  page.drawText(tr('Meno:'), { x: X(36), y: Y(42), size: 11, font: fb, color: black });
  page.drawLine({ start: { x: X(50), y: Y(42.5) }, end: { x: X(130), y: Y(42.5) }, thickness: 0.6, color: gray });
  page.drawText(tr('Trieda:'), { x: X(138), y: Y(42), size: 11, font: fb, color: black });
  page.drawLine({ start: { x: X(153), y: Y(42.5) }, end: { x: X(186), y: Y(42.5) }, thickness: 0.6, color: gray });
  const cols = omrCols(n),
    rows = Math.ceil(n / cols);
  for (let q = 0; q < n; q++) {
    const col = Math.floor(q / rows),
      row = q % rows;
    const x0 = OMR.colX + col * OMR.colStep,
      y = OMR.rowY + row * OMR.rowStep;
    const num = `${q + 1}.`;
    page.drawText(num, { x: X(x0 + 8) - fb.widthOfTextAtSize(num, 11), y: Y(y) - 4, size: 11, font: fb, color: black });
    for (let k = 0; k < 4; k++) {
      const cx = x0 + OMR.bubX + k * OMR.bubStep;
      page.drawCircle({ x: X(cx), y: Y(y), size: OMR.r * mm, borderColor: rgb(0.35, 0.37, 0.4), borderWidth: 0.9 });
      const L = 'ABCD'[k];
      page.drawText(L, { x: X(cx) - f.widthOfTextAtSize(L, 7.5) / 2, y: Y(y) - 2.6, size: 7.5, font: f, color: rgb(0.6, 0.62, 0.66) });
    }
  }
  page.drawText('SKENKO', { x: X(36), y: Y(287), size: 8, font: fb, color: gray });
  const out = new File(Paths.cache, `SKENKO-harok-${n}.pdf`);
  if (out.exists) out.delete();
  out.create();
  out.write(await pdf.save());
  return out.uri;
}

export type TestResult = { answers: string[]; at: number };
export function score(answers: string[], key: string[]) {
  let ok = 0,
    max = 0;
  key.forEach((k, i) => {
    if (!k) return;
    max++;
    if (answers[i] === k) ok++;
  });
  return { ok, max, pct: max ? Math.round((ok / max) * 100) : 0 };
}
