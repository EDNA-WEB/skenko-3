// Načítanie a uloženie .xlsx (ExcelJS)
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { Calc, Cell, ChartDef, CondFmt, Sheet, Style, Workbook, rngAddr, addr, key, localFormula, newSheet, parseRange, toEngineFormula, colIndex } from './engine';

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

export async function toXlsx(wb: Workbook, calc: Calc, chartImage?: (si: number, def: ChartDef) => string | null): Promise<string> {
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
        const sp = calc.spillRange(si, r, c);
        const formula = xlfn(toEngineFormula(raw.slice(1)));
        const result = res && typeof res === 'object' ? undefined : res;
        if (sp) {
          // rozliaty výsledok uložíme ako maticový vzorec s hodnotami vo všetkých bunkách (Excel aj LibreOffice ho zobrazia)
          const ref = `${addr(r, c)}:${addr(r + sp.rows - 1, c + sp.cols - 1)}`;
          xc.value = { formula, result, shareType: 'array', ref } as any;
          for (let i = 0; i < sp.rows; i++)
            for (let j = 0; j < sp.cols; j++) {
              if (!i && !j) continue;
              const v = calc.value(si, r + i, c + j);
              ws.getCell(r + i + 1, c + j + 1).value = v && typeof v === 'object' ? null : (v as any);
            }
        } else xc.value = { formula, result } as any;
      } else if (raw !== '') {
        const v = calc.value(si, r, c);
        xc.value = cell.link ? ({ text: String(v ?? raw), hyperlink: cell.link } as any) : v;
      }
      const st = cell.s;
      if (st) {
        xc.font = { bold: st.b, italic: st.i, underline: st.u || !!cell.link, strike: st.s, name: st.font ?? 'Calibri', size: st.size ?? 11, color: st.color ? { argb: argb(st.color) } : cell.link ? { argb: 'FF0563C1' } : undefined };
        if (st.fill) xc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(st.fill) } };
        if (st.ha || st.va || st.wrap) xc.alignment = { horizontal: st.ha, vertical: st.va === 'middle' ? 'middle' : st.va, wrapText: st.wrap };
        if (st.nf && NF_TO_X[st.nf]) xc.numFmt = NF_TO_X[st.nf](st.dec ?? 2);
        else if (st.dec !== undefined) xc.numFmt = st.th ? NF_TO_X.number(st.dec) : `0${st.dec ? '.' + '0'.repeat(st.dec) : ''}`;
        if (st.bd) {
          const b = { style: (st.bd.thick ? 'medium' : 'thin') as any, color: { argb: 'FF555555' } };
          xc.border = { top: st.bd.t ? b : undefined, right: st.bd.r ? b : undefined, bottom: st.bd.b ? b : undefined, left: st.bd.l ? b : undefined };
        }
      }
      else if (cell.link) xc.font = { underline: true, color: { argb: 'FF0563C1' } };
      if (cell.note) xc.note = cell.note;
    }
    for (const r of Object.keys(s.hideR ?? {})) ws.getRow(+r + 1).hidden = true;
    for (const c of Object.keys(s.hideC ?? {})) ws.getColumn(+c + 1).hidden = true;
    // podmienené formátovanie
    for (const f of s.cf) {
      const rule = cfToX(f);
      if (rule) ws.addConditionalFormatting({ ref: rngAddr(f.range), rules: [rule] });
    }
    // grafy ako obrázky (ExcelJS grafy nevie zapísať)
    if (chartImage)
      for (const d of s.charts) {
        const png = chartImage(si, d);
        if (!png) continue;
        const id = x.addImage({ base64: png, extension: 'png' });
        ws.addImage(id, { tl: { col: d.c, row: d.r }, ext: { width: d.w, height: d.h } } as any);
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

/** Grafy zo súboru (podľa názvu hárka) – načítame ich sami, knižnica ich nepozná. */
type XChart = Omit<ChartDef, 'id'>;
async function readCharts(u: Uint8Array): Promise<{ charts: Record<string, XChart[]>; has: boolean }> {
  const out: Record<string, XChart[]> = {};
  let has = false;
  try {
    const zip = await JSZip.loadAsync(u);
    // predpony menných priestorov (xdr:, c:, a:) sa medzi programami líšia – odstránime ich z názvov značiek
    const txt = async (n: string) => (zip.file(n) ? (await zip.file(n)!.async('string')).replace(/<(\/?)[A-Za-z][\w.-]*:/g, '<$1') : '');
    const rels = async (n: string) => {
      const t = await txt(n);
      const m: Record<string, string> = {};
      for (const x of t.matchAll(/<Relationship\b[^>]*>/g)) {
        const id = /Id="([^"]+)"/.exec(x[0])?.[1], tg = /Target="([^"]+)"/.exec(x[0])?.[1];
        if (id && tg) m[id] = tg;
      }
      return m;
    };
    const join = (base: string, t: string) => {
      if (t.startsWith('/')) return t.slice(1);
      const parts = base.split('/').slice(0, -1);
      for (const seg of t.split('/')) seg === '..' ? parts.pop() : parts.push(seg);
      return parts.join('/');
    };
    const wbx = await txt('xl/workbook.xml');
    const wrel = await rels('xl/_rels/workbook.xml.rels');
    for (const sh of wbx.matchAll(/<sheet\b[^>]*>/g)) {
      const name = unxml(/name="([^"]*)"/.exec(sh[0])?.[1] ?? '');
      const rid = /r:id="([^"]+)"/.exec(sh[0])?.[1];
      if (!rid || !wrel[rid]) continue;
      const sheetPath = join('xl/workbook.xml', wrel[rid]);
      const srel = await rels(sheetPath.replace(/([^/]+)$/, '_rels/$1.rels'));
      const drId = /<drawing\b[^>]*r:id="([^"]+)"/.exec(await txt(sheetPath))?.[1];
      if (!drId || !srel[drId]) continue;
      const drPath = join(sheetPath, srel[drId]);
      const drx = await txt(drPath);
      const drel = await rels(drPath.replace(/([^/]+)$/, '_rels/$1.rels'));
      for (const anc of drx.matchAll(/<(twoCellAnchor|oneCellAnchor|absoluteAnchor)\b[\s\S]*?<\/\1>/g)) {
        const cid = /<chart\b[^>]*r:id="([^"]+)"/.exec(anc[0])?.[1];
        if (!cid || !drel[cid]) continue;
        has = true;
        const cx = await txt(join(drPath, drel[cid]));
        const num = (tag: string, part: string) => +(new RegExp(`<${part}>[\\s\\S]*?<${tag}>(\\d+)<`).exec(anc[0])?.[1] ?? 0);
        const r0 = num('row', 'from'), c0 = num('col', 'from');
        const ext = /<ext cx="(\d+)" cy="(\d+)"/.exec(anc[0]);
        const r1 = num('row', 'to') || r0 + (ext ? Math.round(+ext[2] / 190500) : 15), c1 = num('col', 'to') || c0 + (ext ? Math.round(+ext[1] / 609600) : 7);
        const kind = /<(bar|bar3D|line|line3D|pie|pie3D|area|area3D|scatter|doughnut)Chart>/.exec(cx)?.[1]?.replace('3D', '') ?? 'bar';
        const both = /<lineChart>/.test(cx) && /<barChart>/.test(cx);
        const refs = [...cx.matchAll(/<f>([^<]+)<\/f>/g)].map((m) => unxml(m[1]));
        let box: { r1: number; c1: number; r2: number; c2: number } | null = null;
        for (const f of refs) {
          const m = /(?:'?[^'!]*'?!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/.exec(f);
          if (!m) continue;
          const a = { r: +m[2] - 1, c: colIndex(m[1]) }, b = m[3] ? { r: +m[4] - 1, c: colIndex(m[3]) } : a;
          const q = { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
          box = box ? { r1: Math.min(box.r1, q.r1), c1: Math.min(box.c1, q.c1), r2: Math.max(box.r2, q.r2), c2: Math.max(box.c2, q.c2) } : q;
        }
        if (!box) continue;
        const title = [...(/<title>([\s\S]*?)<\/title>/.exec(cx)?.[1] ?? '').matchAll(/<t>([^<]*)<\/t>/g)].map((m) => unxml(m[1])).join('');
        (out[name] ??= []).push({
          type: (both ? 'combo' : kind) as ChartDef['type'],
          range: box,
          r: r0,
          c: c0,
          w: Math.max(240, (c1 - c0) * 64),
          h: Math.max(160, (r1 - r0) * 20),
          title,
        });
      }
    }
  } catch {
    /* grafy sú len doplnok – bez nich sa tabuľka otvorí aj tak */
  }
  return { charts: out, has };
}
const unxml = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Odstráni kresby (grafy, obrázky), ktoré knižnica nevie prečítať. */
async function withoutDrawings(buf: ArrayBuffer | Uint8Array): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(buf);
  for (const name of Object.keys(zip.files)) {
    if (/^xl\/(drawings|charts)\//.test(name)) zip.remove(name);
    else if (/^xl\/worksheets\/_rels\/.*\.rels$/.test(name)) {
      const t = await zip.file(name)!.async('string');
      zip.file(name, t.replace(/<Relationship [^>]*\/(drawing|vmlDrawing)[^>]*\/>/g, ''));
    } else if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
      const t = await zip.file(name)!.async('string');
      zip.file(name, t.replace(/<(legacyDrawing|drawing) [^>]*\/>/g, ''));
    } else if (name === '[Content_Types].xml') {
      const t = await zip.file(name)!.async('string');
      zip.file(name, t.replace(/<Override [^>]*(drawing|chart)[^>]*\/>/gi, ''));
    }
  }
  return zip.generateAsync({ type: 'arraybuffer' });
}

export async function fromXlsx(base64: string): Promise<Workbook> {
  xlsxWarning = '';
  const bin = atob(base64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const xc = await readCharts(u);
  let x = new ExcelJS.Workbook();
  try {
    // grafy načítavame sami, knižnica na nich často padá
    await x.xlsx.load(xc.has ? await withoutDrawings(u) : u.buffer);
  } catch (e) {
    // niektoré programy ukladajú komentáre tak, že ich knižnica nevie prečítať – skúsime bez nich (aj bez kresieb)
    x = new ExcelJS.Workbook();
    try {
      await x.xlsx.load(await withoutComments(new Uint8Array(xc.has ? await withoutDrawings(u) : u.buffer)));
    } catch {
      x = new ExcelJS.Workbook();
      await x.xlsx.load(await withoutDrawings(await withoutComments(u)));
    }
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
        if (val && typeof val === 'object' && 'formula' in val) cell.v = localFormula('=' + noXlfn(val.formula));
        else if (val && typeof val === 'object' && 'sharedFormula' in val) {
          // zdieľaný vzorec (Excel pri ťahaní vzorca nadol) – preložený pre túto bunku
          const f = (xc as any).formula;
          cell.v = f ? localFormula('=' + noXlfn(f)) : val.result != null ? String(val.result) : '';
        }
        else if (val instanceof Date) {
          cell.v = `${val.getUTCDate()}.${val.getUTCMonth() + 1}.${val.getUTCFullYear()}`;
        } else if (val && typeof val === 'object' && 'richText' in val) cell.v = val.richText.map((t: any) => t.text).join('');
        else if (val && typeof val === 'object' && 'text' in val) {
          cell.v = typeof val.text === 'string' ? val.text : val.text?.richText?.map((t: any) => t.text).join('') ?? '';
          if (val.hyperlink) cell.link = val.hyperlink;
        }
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
        if (bd && (bd.top || bd.right || bd.bottom || bd.left)) {
          st.bd = { t: !!bd.top, r: !!bd.right, b: !!bd.bottom, l: !!bd.left };
          if ([bd.top, bd.right, bd.bottom, bd.left].some((x: any) => x && /medium|thick|double/.test(x.style ?? ''))) st.bd.thick = true;
        }
        if (!cell.link && (xc as any).hyperlink) cell.link = (xc as any).hyperlink;
        if (cell.link && st.color === '#0563C1') delete st.color;
        if (Object.keys(st).length) cell.s = st;
        if (xc.note) cell.note = typeof xc.note === 'string' ? xc.note : (xc.note as any).texts?.map((t: any) => t.text).join('') ?? '';
        const dv = (xc as any).dataValidation;
        if (dv?.type === 'list' && dv.formulae?.[0]?.startsWith('"')) s.valid[key(rn - 1, cn - 1)] = dv.formulae[0].slice(1, -1).split(',');
        if (cell.v !== undefined || cell.s) s.cells[key(rn - 1, cn - 1)] = cell;
      });
    });
    ws.eachRow({ includeEmpty: true }, (row, rn) => {
      if (row.hidden) (s.hideR ??= {})[rn - 1] = true;
    });
    (ws.columns ?? []).forEach((col: any, i: number) => {
      if (col?.hidden) (s.hideC ??= {})[i] = true;
    });
    for (const cf of ((ws as any).conditionalFormattings ?? []) as any[]) {
      const g = parseRange(String(cf.ref ?? '').split(' ')[0]);
      if (!g) continue;
      for (const rule of cf.rules ?? []) {
        const f = cfFromX(rule, g);
        if (f) s.cf.push(f);
      }
    }
    const merges: string[] = (ws as any).model?.merges ?? [];
    for (const m of merges) {
      const g = parseRange(m);
      if (g) s.merges.push({ r: g.r1, c: g.c1, rs: g.r2 - g.r1 + 1, cs: g.c2 - g.c1 + 1 });
    }
    for (const ch of xc.charts[ws.name] ?? []) s.charts.push({ id: 'x' + Math.random().toString(36).slice(2, 9), ...ch });
    sheets.push(s);
  });
  return { sheets: sheets.length ? sheets : [newSheet('Hárok1')], active: 0 };
}

// ---------- podmienené formátovanie ----------
const cfColor = (c: string) => ({ argb: argb(c) });
function cfToX(f: CondFmt): any | null {
  const style = { fill: { type: 'pattern', pattern: 'solid', bgColor: cfColor(f.color) } };
  const num = (x?: string) => String(x ?? '').replace(',', '.');
  switch (f.kind) {
    case 'gt': return { type: 'cellIs', operator: 'greaterThan', formulae: [num(f.a)], style, priority: 1 };
    case 'lt': return { type: 'cellIs', operator: 'lessThan', formulae: [num(f.a)], style, priority: 1 };
    case 'between': return { type: 'cellIs', operator: 'between', formulae: [num(f.a), num(f.b)], style, priority: 1 };
    case 'eq': return { type: 'cellIs', operator: 'equal', formulae: [/^-?[\d.,]+$/.test(f.a ?? '') ? num(f.a) : `"${f.a ?? ''}"`], style, priority: 1 };
    case 'text': return { type: 'containsText', operator: 'containsText', text: f.a ?? '', style, priority: 1 };
    case 'dup': return { type: 'expression', formulae: [`COUNTIF(${rngAddr(f.range).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')},${rngAddr({ ...f.range, r2: f.range.r1, c2: f.range.c1 })})>1`], style, priority: 1 };
    case 'top': return { type: 'top10', rank: parseInt(f.a ?? '3') || 3, style, priority: 1 };
    case 'bars': return { type: 'dataBar', cfvo: [{ type: 'min' }, { type: 'max' }], color: cfColor(f.color), priority: 1 };
    case 'scale': return { type: 'colorScale', cfvo: [{ type: 'min' }, { type: 'max' }], color: [cfColor('#F8696B'), cfColor('#63BE7B')], priority: 1 };
  }
  return null;
}
function cfFromX(rule: any, g: { r1: number; c1: number; r2: number; c2: number }): CondFmt | null {
  const id = Math.random().toString(36).slice(2, 9);
  const color = fromArgb(rule.style?.fill?.bgColor?.argb ?? rule.style?.fill?.fgColor?.argb) ?? '#FFC7CE';
  const fx = (x: any) => String(x ?? '').replace(/^"|"$/g, '').replace('.', ',');
  const base = { id, range: g, color };
  if (rule.type === 'cellIs') {
    const op = rule.operator;
    if (op === 'greaterThan' || op === 'greaterThanOrEqual') return { ...base, kind: 'gt', a: fx(rule.formulae?.[0]) };
    if (op === 'lessThan' || op === 'lessThanOrEqual') return { ...base, kind: 'lt', a: fx(rule.formulae?.[0]) };
    if (op === 'between') return { ...base, kind: 'between', a: fx(rule.formulae?.[0]), b: fx(rule.formulae?.[1]) };
    if (op === 'equal') return { ...base, kind: 'eq', a: fx(rule.formulae?.[0]) };
  }
  if (rule.type === 'containsText') return { ...base, kind: 'text', a: rule.text ?? '' };
  if (rule.type === 'duplicateValues') return { ...base, kind: 'dup' };
  if (rule.type === 'top10') return { ...base, kind: 'top', a: String(rule.rank ?? 10) };
  if (rule.type === 'dataBar') return { ...base, kind: 'bars', color: fromArgb(rule.color?.argb) ?? '#63BE7B' };
  if (rule.type === 'colorScale') return { ...base, kind: 'scale' };
  return null;
}

// novšie funkcie Excelu sa v súbore zapisujú s predponou _xlfn.
const XLFN: Record<string, string> = { FILTER: '_xlfn._xlws.FILTER', SORT: '_xlfn._xlws.SORT', UNIQUE: '_xlfn.UNIQUE', SEQUENCE: '_xlfn.SEQUENCE', XLOOKUP: '_xlfn.XLOOKUP', IFS: '_xlfn.IFS', SWITCH: '_xlfn.SWITCH', TEXTJOIN: '_xlfn.TEXTJOIN', CONCAT: '_xlfn.CONCAT', MAXIFS: '_xlfn.MAXIFS', MINIFS: '_xlfn.MINIFS', XOR: '_xlfn.XOR', DAYS: '_xlfn.DAYS', ISOWEEKNUM: '_xlfn.ISOWEEKNUM' };
function xlfn(f: string) {
  return f.replace(/(^|[^A-Za-z0-9_.])([A-Z]+)\s*\(/g, (m, pre, name) => (XLFN[name] ? `${pre}${XLFN[name]}(` : m));
}
function noXlfn(f: string) {
  return f.replace(/_xlfn\.(_xlws\.)?/g, '').replace(/_xlpm\./g, '');
}
