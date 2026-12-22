// Načítanie a uloženie .xlsx (ExcelJS)
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { Calc, Cell, Sheet, Style, Workbook, addr, key, localFormula, newSheet, parseRange, toEngineFormula } from './engine';

const NF_TO_X: Record<string, (d: number) => string> = {
  number: (d) => `#,##0${d ? '.' + '0'.repeat(d) : ''}`,
  currency: (d) => `#,##0${d ? '.' + '0'.repeat(d) : ''} "€"`,
  accounting: (d) => `_-[$€-x-euro2] * #,##0${d ? '.' + '0'.repeat(d) : ''}_-`,
  percent: (d) => `0${d ? '.' + '0'.repeat(d) : ''}%`,
  date: () => 'd.m.yyyy',
  datelong: () => 'd. mmmm yyyy',
  time: () => 'h:mm',
  scientific: (d) => `0.${'0'.repeat(d || 2)}E+00`,
  fraction: () => '# ?/?',
  text: () => '@',
};
const argb = (c?: string) => (c ? 'FF' + c.replace('#', '').toUpperCase().padEnd(6, '0').slice(0, 6) : undefined);
const fromArgb = (a?: string) => (a && a.length >= 6 ? '#' + a.slice(-6) : undefined);

export async function toXlsx(wb: Workbook, calc: Calc): Promise<string> {
  const x = new ExcelJS.Workbook();
  x.creator = 'SKENKO Sheets – Developed by Matúš Bereš';
  wb.sheets.forEach((s, si) => {
    const ws = x.addWorksheet(s.name.slice(0, 31) || `Hárok${si + 1}`, {
      views: [{ state: s.freeze.r || s.freeze.c ? 'frozen' : 'normal', xSplit: s.freeze.c, ySplit: s.freeze.r, showGridLines: s.grid }],
    });
    for (const [c, w] of Object.entries(s.colW)) ws.getColumn(+c + 1).width = Math.max(2, w / 7.5);
    for (const [r, h] of Object.entries(s.rowH)) ws.getRow(+r + 1).height = h * 0.75;
    for (const [k, cell] of Object.entries(s.cells)) {
      const [r, c] = k.split(',').map(Number);
      const xc = ws.getCell(r + 1, c + 1);
      const raw = cell.v ?? '';
      if (raw.startsWith('=')) {
        const res = calc.value(si, r, c);
        xc.value = { formula: toEngineFormula(raw.slice(1)), result: res && typeof res === 'object' ? undefined : res } as any;
      } else if (raw !== '') {
        const v = calc.value(si, r, c);
        xc.value = v;
      }
      const st = cell.s;
      if (st) {
        xc.font = { bold: st.b, italic: st.i, underline: st.u, strike: st.s, name: st.font ?? 'Calibri', size: st.size ?? 11, color: st.color ? { argb: argb(st.color) } : undefined };
        if (st.fill) xc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(st.fill) } };
        if (st.ha || st.va || st.wrap) xc.alignment = { horizontal: st.ha, vertical: st.va === 'middle' ? 'middle' : st.va, wrapText: st.wrap };
        if (st.nf && NF_TO_X[st.nf]) xc.numFmt = NF_TO_X[st.nf](st.dec ?? 2);
        else if (st.dec !== undefined) xc.numFmt = st.th ? NF_TO_X.number(st.dec) : `0${st.dec ? '.' + '0'.repeat(st.dec) : ''}`;
        if (st.bd) {
          const b = { style: (st.bd.thick ? 'medium' : 'thin') as any, color: { argb: 'FF7F7F7F' } };
          xc.border = { top: st.bd.t ? b : undefined, right: st.bd.r ? b : undefined, bottom: st.bd.b ? b : undefined, left: st.bd.l ? b : undefined };
        }
      }
      if (cell.note) xc.note = cell.note;
    }
    for (const m of s.merges) ws.mergeCells(m.r + 1, m.c + 1, m.r + m.rs, m.c + m.cs);
    for (const [k, list] of Object.entries(s.valid)) {
      const [r, c] = k.split(',').map(Number);
      ws.getCell(r + 1, c + 1).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${list.join(',')}"`] };
    }
    if (s.filter) ws.autoFilter = `${addr(s.filter.r, s.filter.c1)}:${addr(s.filter.r, s.filter.c2)}`;
  });
  const buf = await x.xlsx.writeBuffer();
  return b64(new Uint8Array(buf as ArrayBuffer));
}

function b64(u: Uint8Array) {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

function nfFromX(f?: string): Partial<Style> {
  if (!f || f === 'General') return {};
  const dec = (f.match(/\.(0+)/)?.[1].length) ?? 0;
  if (f.includes('%')) return { nf: 'percent', dec };
  if (f.includes('€') || f.includes('EUR')) return { nf: f.startsWith('_') ? 'accounting' : 'currency', dec };
  if (/[dmy]{1,4}/i.test(f) && !/0/.test(f)) return { nf: /mmmm/i.test(f) ? 'datelong' : 'date' };
  if (/h+:mm/i.test(f)) return { nf: 'time' };
  if (f === '@') return { nf: 'text' };
  if (/E\+/.test(f)) return { nf: 'scientific', dec };
  if (f.includes('?/')) return { nf: 'fraction' };
  if (/#,##0|0\.0/.test(f)) return { nf: 'number', dec, th: f.includes(',') };
  return {};
}

/** Upozornenie z posledného načítania .xlsx (alebo prázdny text). */
export let xlsxWarning = '';
async function withoutComments(u: Uint8Array): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(u);
  for (const name of Object.keys(zip.files)) {
    if (/^xl\/(comments|threadedComments|persons)/.test(name) || /^xl\/drawings\/vmlDrawing/.test(name)) zip.remove(name);
    else if (/^xl\/worksheets\/_rels\/.*\.rels$/.test(name)) {
      const t = await zip.file(name)!.async('string');
      zip.file(name, t.replace(/<Relationship [^>]*(comments|vmlDrawing|threadedComment)[^>]*\/>/g, ''));
    } else if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
      const t = await zip.file(name)!.async('string');
      zip.file(name, t.replace(/<legacyDrawing [^>]*\/>/g, ''));
    } else if (name === '[Content_Types].xml') {
      const t = await zip.file(name)!.async('string');
      zip.file(name, t.replace(/<Override [^>]*(comments|threadedComments|persons)[^>]*\/>/g, ''));
    }
  }
  return zip.generateAsync({ type: 'arraybuffer' });
}

export async function fromXlsx(base64: string): Promise<Workbook> {
  xlsxWarning = '';
  const bin = atob(base64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  let x = new ExcelJS.Workbook();
  try {
    await x.xlsx.load(u.buffer);
  } catch (e) {
    // niektoré programy ukladajú komentáre tak, že ich knižnica nevie prečítať – skúsime bez nich
    x = new ExcelJS.Workbook();
    await x.xlsx.load(await withoutComments(u));
    xlsxWarning = 'Komentáre k bunkám sa nepodarilo načítať, zvyšok tabuľky je v poriadku.';
  }
  const sheets: Sheet[] = [];
  x.eachSheet((ws) => {
    const s = newSheet(ws.name);
    const v = (ws.views?.[0] ?? {}) as any;
    if (v.state === 'frozen') s.freeze = { r: v.ySplit ?? 0, c: v.xSplit ?? 0 };
    if (v.showGridLines === false) s.grid = false;
    ws.columns?.forEach((col, i) => {
      if (col.width) s.colW[i] = Math.round(col.width * 7.5);
    });
    ws.eachRow({ includeEmpty: false }, (row, rn) => {
      if (row.height) s.rowH[rn - 1] = Math.round(row.height / 0.75);
      row.eachCell({ includeEmpty: false }, (xc, cn) => {
        const cell: Cell = {};
        const val: any = xc.value;
        if (val && typeof val === 'object' && 'formula' in val) cell.v = localFormula('=' + val.formula);
        else if (val && typeof val === 'object' && 'sharedFormula' in val) {
          // zdieľaný vzorec (Excel pri ťahaní vzorca nadol) – preložený pre túto bunku
          const f = (xc as any).formula;
          cell.v = f ? localFormula('=' + f) : val.result != null ? String(val.result) : '';
        }
        else if (val instanceof Date) {
          cell.v = `${val.getUTCDate()}.${val.getUTCMonth() + 1}.${val.getUTCFullYear()}`;
        } else if (val && typeof val === 'object' && 'richText' in val) cell.v = val.richText.map((t: any) => t.text).join('');
        else if (val && typeof val === 'object' && 'text' in val) cell.v = val.text;
        else if (typeof val === 'number') cell.v = String(val).replace('.', ',');
        else if (typeof val === 'boolean') cell.v = val ? 'PRAVDA' : 'NEPRAVDA';
        else if (val != null) cell.v = String(val);
        const st: Style = {};
        const f = xc.font as any;
        if (f?.bold) st.b = true;
        if (f?.italic) st.i = true;
        if (f?.underline) st.u = true;
        if (f?.strike) st.s = true;
        if (f?.size && f.size !== 11) st.size = f.size;
        if (f?.name && f.name !== 'Calibri') st.font = f.name;
        const fc = fromArgb(f?.color?.argb);
        if (fc && fc !== '#000000') st.color = fc;
        const fill = xc.fill as any;
        if (fill?.type === 'pattern' && fill.fgColor?.argb) st.fill = fromArgb(fill.fgColor.argb);
        const al = xc.alignment as any;
        if (al?.horizontal && ['left', 'center', 'right'].includes(al.horizontal)) st.ha = al.horizontal;
        if (al?.vertical) st.va = al.vertical === 'middle' ? 'middle' : al.vertical;
        if (al?.wrapText) st.wrap = true;
        Object.assign(st, nfFromX(xc.numFmt));
        if (val instanceof Date && !st.nf) st.nf = 'date';
        const bd = xc.border as any;
        if (bd && (bd.top || bd.right || bd.bottom || bd.left)) st.bd = { t: !!bd.top, r: !!bd.right, b: !!bd.bottom, l: !!bd.left };
        if (Object.keys(st).length) cell.s = st;
        if (xc.note) cell.note = typeof xc.note === 'string' ? xc.note : (xc.note as any).texts?.map((t: any) => t.text).join('') ?? '';
        const dv = (xc as any).dataValidation;
        if (dv?.type === 'list' && dv.formulae?.[0]?.startsWith('"')) s.valid[key(rn - 1, cn - 1)] = dv.formulae[0].slice(1, -1).split(',');
        if (cell.v !== undefined || cell.s) s.cells[key(rn - 1, cn - 1)] = cell;
      });
    });
    const merges: string[] = (ws as any).model?.merges ?? [];
    for (const m of merges) {
      const g = parseRange(m);
      if (g) s.merges.push({ r: g.r1, c: g.c1, rs: g.r2 - g.r1 + 1, cs: g.c2 - g.c1 + 1 });
    }
    sheets.push(s);
  });
  return { sheets: sheets.length ? sheets : [newSheet('Hárok1')], active: 0 };
}
