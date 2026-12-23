import '../../shared/polyfills.js';
import { tileIcon, toolIcon } from '../../shared/toolIcons';
import { setLang, tr as trUi } from '../../shared/i18n';
import { askText, confirmBox, setDialogAccent } from '../../shared/dialog';
setDialogAccent('#1D8A4C');
import './style.css';
import { Chart, registerables } from 'chart.js';
import {
  Calc, Cell, ChartDef, CondFmt, FUNC_CATS, NUMFMTS, Rng, Sheet, Style, Workbook,
  addr, adjustFormula, moveRefs, rawForEdit, renameInFormula, shiftRng, shiftSpan, colName, formatValue, key, newSheet, norm, parseAddr, parseRange, rngAddr, setFormulaLang, shiftFormula,
} from './engine';
import { I } from './icons';
import { template } from './templates';
import { fromXlsx, toXlsx, xlsxWarning } from './xlsx';
import { fontFaceCss } from './fonts';

const fontStyle = document.createElement('style');
fontStyle.textContent = fontFaceCss((window as any).__FONT_BASE ?? './fonts/');
document.head.appendChild(fontStyle);

Chart.register(...registerables);

const RN = (window as any).ReactNativeWebView;
const post = (m: any) => (RN ? RN.postMessage(JSON.stringify(m)) : console.log('→ RN', m.type));
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const esc = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------- stav ----------------
let wb: Workbook = { sheets: [newSheet('Hárok1')], active: 0 };
let calc = new Calc(wb);
let name = 'Tabuľka';
let loaded = false;
let zoom = 1;
let tab = 'home';
let sel: Rng = { r1: 0, c1: 0, r2: 0, c2: 0 };
let cur = { r: 0, c: 0 };
let editing = false;
let editRef: { start: number; end: number; anchor: { r: number; c: number } } | null = null;
let clip: { cells: (Cell | null)[][]; r: number; c: number; cut: boolean; si: number } | null = null;
let undoStack: string[] = [];
let redoStack: string[] = [];
let selChart: string | null = null;
const charts = new Map<string, Chart>();
const sh = () => wb.sheets[wb.active];
const HDR_W = 36,
  HDR_H = 24,
  DEF_W = 90,
  DEF_H = 28;

// ---------------- kostra ----------------
document.getElementById('app')!.innerHTML = `
<header id="top">
  <button class="ib" data-a="back">${I('back', 24, 2)}</button>
  <button id="title" data-a="rename"><b>Tabuľka</b><small>Uložené</small></button>
  <button class="ib" data-a="undo" id="bUndo">${I('undo', 21, 2)}</button>
  <button class="ib" data-a="redo" id="bRedo">${I('redo', 21, 2)}</button>
  <button class="ib share" data-a="export">${I('share', 18, 2.1)}</button>
  <button class="ib" data-a="more">${I('more', 22, 2.4)}</button>
</header>
<div id="findbar">
  <div class="fi">${I('find', 17, 2, '#8a8f98')}<input id="fq" placeholder="Hľadať v hárku…" autocomplete="off"><em id="fcount"></em>
  <button data-a="fprev">${I('up', 20, 2.2)}</button><button data-a="fnext">${I('chev', 20, 2.2)}</button><button data-a="fclose">${I('x', 18, 2.2)}</button></div>
  <div class="fi">${I('redo', 17, 2, '#8a8f98')}<input id="fr" placeholder="Nahradiť za…" autocomplete="off"></div>
  <div class="fbtns"><button class="btn" data-a="frep">Nahradiť</button><button class="btn p" data-a="frepall">Nahradiť všetko</button></div>
</div>
<div id="fbar"><button id="nb" data-a="goto">A1</button><span id="fx">fx</span><input id="fin" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
  <button id="fcancel" data-a="cancelEdit">${I('x', 18, 2.4)}</button><button id="fok" data-a="commit">${I('check', 18, 2.6, '#fff')}</button></div>
<div id="gwrap">
  <div id="scroll"><div id="space"></div><div class="layer" id="cells"></div></div>
  <div id="sel"><span class="hd" id="hd"></span></div><div id="refHi"></div>
  <div id="frzTop"><div class="layer" id="frzTopIn"></div></div><div id="frzLeft"><div class="layer" id="frzLeftIn"></div></div><div id="frzCorner"><div class="layer" id="frzCornerIn"></div></div>
  <div id="colhdr"><div class="layer" id="colIn"></div></div><div id="rowhdr"><div class="layer" id="rowIn"></div></div><div id="corner" data-a="selAll"></div>
  <textarea id="cedit" autocomplete="off" autocorrect="off" spellcheck="false"></textarea>
</div>
<div id="tabsbar"></div>
<div id="sug"></div>
<div id="fkeys"></div>
<div id="ribbon"><div id="tabs"></div><div id="rbody"></div></div>
<div id="veil"></div>
<div id="sheet"><div class="grab"></div><div class="shh"><b id="shTitle"></b><button class="btn p" data-a="shclose">Hotovo</button></div><div id="shbody"></div></div>
<div id="toast"></div>`;
document.body.classList.add('collapsed');

// ---------------- rozmery ----------------
const colW = (c: number) => (sh().hideC?.[c] ? 0 : sh().colW[c] ?? DEF_W);
const rowH = (r: number) => (sh().hidden[r] || sh().hideR?.[r] ? 0 : sh().rowH[r] ?? DEF_H);
let colX: number[] = [0];
let rowY: number[] = [0];
let maxR = 200,
  maxC = 26;
function usedBounds(s: Sheet) {
  let r = 0,
    c = 0;
  for (const k in s.cells) {
    const [a, b] = k.split(',').map(Number);
    if (a > r) r = a;
    if (b > c) c = b;
  }
  return { r, c };
}
function rebuildDims() {
  const u = usedBounds(sh());
  maxR = Math.max(200, u.r + 60, sel.r2 + 40);
  maxC = Math.max(26, u.c + 8, sel.c2 + 6);
  colX = [0];
  for (let c = 0; c < maxC; c++) colX.push(colX[c] + colW(c));
  rowY = [0];
  for (let r = 0; r < maxR; r++) rowY.push(rowY[r] + rowH(r));
  $('#space').style.width = `${(colX[maxC] + HDR_W + 200) * zoom}px`;
  $('#space').style.height = `${(rowY[maxR] + HDR_H + 300) * zoom}px`;
}
function findIdx(arr: number[], v: number) {
  let lo = 0,
    hi = arr.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (arr[m] <= v) lo = m;
    else hi = m - 1;
  }
  return lo;
}
function mergeAt(r: number, c: number) {
  return sh().merges.find((m) => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs);
}

// ---------------- vykresľovanie ----------------
function cellStyle(s?: Style) {
  let css = '';
  if (s?.b) css += 'font-weight:700;';
  if (s?.i) css += 'font-style:italic;';
  if (s?.u || s?.s) css += `text-decoration:${s.u ? 'underline' : ''} ${s.s ? 'line-through' : ''};`;
  if (s?.font) css += `font-family:"${s.font}",Calibri,sans-serif;`;
  if (s?.size) css += `font-size:${s.size}pt;`;
  if (s?.color) css += `color:${s.color};`;
  if (s?.fill) css += `background:${s.fill};`;
  if (s?.bd) {
    const w = s.bd.thick ? 2 : 1;
    const sh: string[] = [];
    if (s.bd.t) sh.push(`inset 0 ${w}px 0 #555`);
    if (s.bd.b) sh.push(`inset 0 -${w}px 0 #555`);
    if (s.bd.l) sh.push(`inset ${w}px 0 0 #555`);
    if (s.bd.r) sh.push(`inset -${w}px 0 0 #555`);
    if (sh.length) css += `box-shadow:${sh.join(',')};`;
  }
  return css;
}
function cfFor(r: number, c: number, v: any): { fill?: string; bar?: string; w?: number } {
  const out: any = {};
  for (const f of sh().cf) {
    const g = f.range;
    if (r < g.r1 || r > g.r2 || c < g.c1 || c > g.c2) continue;
    const num = typeof v === 'number' ? v : NaN;
    const a = parseFloat(String(f.a ?? '').replace(',', '.'));
    const b = parseFloat(String(f.b ?? '').replace(',', '.'));
    const vals = () => {
      const arr: number[] = [];
      for (let rr = g.r1; rr <= g.r2; rr++) for (let cc = g.c1; cc <= g.c2; cc++) { const x = calc.value(wb.active, rr, cc); if (typeof x === 'number') arr.push(x); }
      return arr;
    };
    if (f.kind === 'bars' && !isNaN(num)) { const vs = vals(); const mx = Math.max(...vs, 0); out.bar = f.color; out.w = mx > 0 ? Math.max(0, num / mx) : 0; }
    else if (f.kind === 'scale' && !isNaN(num)) { const vs = vals(); const mn = Math.min(...vs), mx = Math.max(...vs); const t = mx > mn ? (num - mn) / (mx - mn) : 0.5; out.fill = mix('#F8696B', '#63BE7B', t); }
    else if (f.kind === 'gt' && num > a) out.fill = f.color;
    else if (f.kind === 'lt' && num < a) out.fill = f.color;
    else if (f.kind === 'between' && num >= a && num <= b) out.fill = f.color;
    else if (f.kind === 'eq' && String(v) === String(f.a)) out.fill = f.color;
    else if (f.kind === 'text' && f.a && String(v ?? '').toLowerCase().includes(f.a.toLowerCase())) out.fill = f.color;
    else if (f.kind === 'dup' && v !== null && v !== '') { let n = 0; for (let rr = g.r1; rr <= g.r2; rr++) for (let cc = g.c1; cc <= g.c2; cc++) if (calc.value(wb.active, rr, cc) === v) n++; if (n > 1) out.fill = f.color; }
    else if (f.kind === 'top' && !isNaN(num)) { const vs = vals().sort((x, y) => y - x); const k = Math.max(1, parseInt(f.a ?? '3')); if (num >= vs[Math.min(k, vs.length) - 1]) out.fill = f.color; }
  }
  return out;
}
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join('');
}
function cellHtml(r: number, c: number, ox = 0, oy = 0) {
  const s = sh();
  const m = mergeAt(r, c);
  if (m && (m.r !== r || m.c !== c)) return '';
  const w = m ? colX[m.c + m.cs] - colX[m.c] : colW(c);
  const h = m ? rowY[m.r + m.rs] - rowY[m.r] : rowH(r);
  if (!h || !w) return '';
  const cell = s.cells[key(r, c)];
  const v = cell?.v !== undefined && cell.v !== '' ? calc.value(wb.active, r, c) : calc.spillAt(wb.active, r, c);
  const st = cell?.s;
  const txt = v === null ? '' : formatValue(v, st);
  const cf = v !== null || s.cf.length ? cfFor(r, c, v) : {};
  const isNum = typeof v === 'number';
  const isErr = v && typeof v === 'object' && 'error' in v;
  let cls = 'c';
  if (st?.wrap) cls += ' wrap';
  if (st?.ha === 'center') cls += ' ctr';
  else if (st?.ha === 'right') cls += ' rgt';
  else if (st?.ha === 'left') cls += ' lft';
  else if (isNum) cls += ' num';
  if (st?.va === 'top') cls += ' vt';
  else if (st?.va === 'bottom') cls += ' vb';
  if (isErr) cls += ' err';
  // text pretečie do prázdnej susednej bunky
  if (!isNum && txt && !st?.wrap && !m && !s.cells[key(r, c + 1)]?.v) cls += ' over';
  let extra = '';
  if (cf.bar) extra += `<i class="bar" style="background:${cf.bar};width:calc(${(cf.w ?? 0) * 100}% - 4px)"></i>`;
  if (cell?.note) extra += '<i class="note"></i>';
  if (s.valid[key(r, c)]) extra += '<i class="dd">▾</i>';
  if (s.filter && r === s.filter.r && c >= s.filter.c1 && c <= s.filter.c2) extra += `<i class="fbtn ${s.filter.crit[c] ? 'on' : ''}" data-fcol="${c}">▾</i>`;
  const style = `left:${colX[c] - ox}px;top:${rowY[r] - oy}px;width:${w}px;height:${h}px;${cellStyle(st)}${cf.fill ? `background:${cf.fill};` : ''}${cell?.link ? `${st?.color ? '' : 'color:#0563C1;'}text-decoration:underline;` : ''}`;
  return `<div class="${cls}" style="${style}">${esc(txt)}${extra}</div>`;
}
let raf = 0;
function render() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(draw);
}
function draw() {
  const sc = $('#scroll');
  const W = sc.clientWidth / zoom,
    H = sc.clientHeight / zoom;
  const sx = sc.scrollLeft / zoom,
    sy = sc.scrollTop / zoom;
  const s = sh();
  const fr = s.freeze.r,
    fc = s.freeze.c;
  const fW = colX[fc],
    fH = rowY[fr];
  const c0 = findIdx(colX, sx + fW),
    c1 = Math.min(maxC - 1, findIdx(colX, sx + W) + 1);
  const r0 = findIdx(rowY, sy + fH),
    r1 = Math.min(maxR - 1, findIdx(rowY, sy + H) + 1);
  $('#gwrap').classList.toggle('nogrid', !s.grid);
  // hlavná plocha
  let h = '';
  const mStart = new Set<string>();
  for (const m of s.merges) if (m.r + m.rs > r0 && m.r <= r1 && m.c + m.cs > c0 && m.c <= c1) mStart.add(key(m.r, m.c));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) h += cellHtml(r, c, -HDR_W, -HDR_H);
  for (const k of mStart) { const [r, c] = k.split(',').map(Number); if (r < r0 || c < c0) h += cellHtml(r, c, -HDR_W, -HDR_H); }
  const cells = $('#cells');
  [...cells.querySelectorAll('.c')].forEach((n) => n.remove());
  cells.insertAdjacentHTML('afterbegin', h);
  cells.style.transform = `scale(${zoom})`;
  // ukotvené priečky
  const panes: [string, string, number, number, number, number, boolean, boolean][] = [
    ['#frzTop', '#frzTopIn', 0, fr - 1, c0, c1, false, true],
    ['#frzLeft', '#frzLeftIn', r0, r1, 0, fc - 1, true, false],
    ['#frzCorner', '#frzCornerIn', 0, fr - 1, 0, fc - 1, false, false],
  ];
  for (const [box, inner, ra, rb, ca, cb, vx, hx] of panes) {
    const B = $(box);
    if ((box !== '#frzLeft' && !fr) || (box !== '#frzTop' && !fc) || rb < ra || cb < ca) {
      B.style.display = 'none';
      continue;
    }
    B.style.display = 'block';
    let hh = '';
    for (let r = ra; r <= rb; r++) for (let c = ca; c <= cb; c++) hh += cellHtml(r, c);
    const I2 = $(inner);
    I2.innerHTML = hh;
    B.style.left = `${HDR_W * zoom}px`;
    B.style.top = `${HDR_H * zoom}px`;
    B.style.width = box === '#frzTop' ? `calc(100% - ${HDR_W * zoom}px)` : `${fW * zoom}px`;
    B.style.height = box === '#frzLeft' ? `calc(100% - ${HDR_H * zoom}px)` : `${fH * zoom}px`;
    I2.style.transform = `translate(${hx ? -sx * zoom : 0}px,${vx ? -sy * zoom : 0}px) scale(${zoom})`;
  }
  // hlavičky
  const g = norm(sel);
  let ch = '';
  for (let c = c0; c <= c1; c++) ch += `<div class="ch ${c >= g.c1 && c <= g.c2 ? 'on' : ''}" data-col="${c}" style="left:${colX[c]}px;width:${colW(c)}px;height:${HDR_H}px">${colName(c)}</div>`;
  for (let c = 0; c < fc; c++) ch += `<div class="ch ${c >= g.c1 && c <= g.c2 ? 'on' : ''}" data-col="${c}" style="left:${colX[c] + sx}px;width:${colW(c)}px;height:${HDR_H}px;background:#F3F4F6;z-index:1">${colName(c)}</div>`;
  $('#colIn').innerHTML = ch;
  $('#colIn').style.transform = `translate(${(HDR_W - sx) * zoom}px,0) scale(${zoom})`;
  let rh = '';
  for (let r = r0; r <= r1; r++) if (rowH(r)) rh += `<div class="rh ${r >= g.r1 && r <= g.r2 ? 'on' : ''}" data-row="${r}" style="top:${rowY[r]}px;height:${rowH(r)}px;width:${HDR_W}px">${r + 1}</div>`;
  for (let r = 0; r < fr; r++) rh += `<div class="rh ${r >= g.r1 && r <= g.r2 ? 'on' : ''}" data-row="${r}" style="top:${rowY[r] + sy}px;height:${rowH(r)}px;width:${HDR_W}px;background:#F3F4F6;z-index:1">${r + 1}</div>`;
  $('#rowIn').innerHTML = rh;
  $('#rowIn').style.transform = `translate(0,${(HDR_H - sy) * zoom}px) scale(${zoom})`;
  $('#colhdr').style.height = `${HDR_H * zoom}px`;
  $('#rowhdr').style.width = `${HDR_W * zoom}px`;
  $('#corner').style.width = `${HDR_W * zoom}px`;
  $('#corner').style.height = `${HDR_H * zoom}px`;
  drawSel();
  drawCharts();
}
function rectOf(g: Rng) {
  g = norm(g);
  let { r1, c1, r2, c2 } = g;
  for (const m of sh().merges) {
    if (m.r <= r2 && m.r + m.rs - 1 >= r1 && m.c <= c2 && m.c + m.cs - 1 >= c1) {
      r1 = Math.min(r1, m.r); c1 = Math.min(c1, m.c); r2 = Math.max(r2, m.r + m.rs - 1); c2 = Math.max(c2, m.c + m.cs - 1);
    }
  }
  return { x: colX[c1] + HDR_W, y: rowY[r1] + HDR_H, w: colX[Math.min(c2 + 1, maxC)] - colX[c1], h: rowY[Math.min(r2 + 1, maxR)] - rowY[r1] };
}
function screenRect(g: Rng) {
  const r = rectOf(g);
  const n = norm(g);
  const s = sh();
  return {
    left: r.x * zoom - (n.c1 < s.freeze.c ? 0 : sc.scrollLeft),
    top: r.y * zoom - (n.r1 < s.freeze.r ? 0 : sc.scrollTop),
    width: r.w * zoom,
    height: r.h * zoom,
  };
}
function drawSel() {
  const r = screenRect(sel);
  const el = $('#sel');
  el.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  $('#nb').textContent = editing ? addr(cur.r, cur.c) : rngAddr(norm(sel));
  status();
}

// ---------------- grafy ----------------
function chartData(def: ChartDef) {
  const g = def.range;
  const si = wb.active;
  const v = (r: number, c: number) => calc.value(si, r, c);
  const hasHeader = typeof v(g.r1, g.c2) !== 'number';
  const hasLabels = typeof v(g.r1 + (hasHeader ? 1 : 0), g.c1) !== 'number' && g.c2 > g.c1;
  const rStart = g.r1 + (hasHeader ? 1 : 0);
  const cStart = g.c1 + (hasLabels ? 1 : 0);
  const labels: string[] = [];
  for (let r = rStart; r <= g.r2; r++) labels.push(hasLabels ? String(calc.display(si, r, g.c1)) : String(r - rStart + 1));
  const palette = ['#1D8A4C', '#2F6FE4', '#FFCC1A', '#E5484D', '#7A4FD8', '#E8803A', '#14B8A6', '#64748B'];
  const datasets: any[] = [];
  for (let c = cStart; c <= g.c2; c++) {
    const data: number[] = [];
    for (let r = rStart; r <= g.r2; r++) { const x = v(r, c); data.push(typeof x === 'number' ? x : 0); }
    const i = c - cStart;
    const color = palette[i % palette.length];
    const t = def.type === 'combo' ? (i === 0 ? 'bar' : 'line') : def.type === 'area' ? 'line' : def.type;
    datasets.push({
      label: hasHeader ? String(calc.display(si, g.r1, c)) : `Rad ${i + 1}`,
      data: def.type === 'scatter' ? data.map((y, k) => ({ x: k + 1, y })) : data,
      type: t === 'doughnut' ? 'doughnut' : t,
      backgroundColor: def.type === 'pie' || def.type === 'doughnut' ? labels.map((_, k) => palette[k % palette.length]) : def.type === 'area' ? color + '55' : color,
      borderColor: color,
      fill: def.type === 'area',
      tension: 0.25,
      borderWidth: def.type === 'pie' || def.type === 'doughnut' ? 1 : 2,
    });
  }
  return { labels, datasets };
}
/** Graf ako obrázok PNG (base64) – pre .xlsx a tlač; funguje aj pre neaktívny hárok. */
function chartImage(si: number, def: ChartDef): string | null {
  try {
    const keep = wb.active;
    wb.active = si;
    const data = chartData(def);
    wb.active = keep;
    const cv = document.createElement('canvas');
    cv.width = def.w * 2;
    cv.height = def.h * 2;
    const type = def.type === 'combo' ? 'bar' : def.type === 'area' ? 'line' : def.type;
    const ch = new Chart(cv, { type: type as any, data, options: { responsive: false, animation: false, devicePixelRatio: 1, plugins: { title: { display: !!def.title, text: def.title, font: { size: 26, weight: 'bold' } }, legend: { display: data.datasets.length > 1 || def.type === 'pie' || def.type === 'doughnut', position: 'bottom', labels: { font: { size: 20 } } } }, scales: def.type === 'pie' || def.type === 'doughnut' ? {} : { x: { ticks: { font: { size: 18 } } }, y: { ticks: { font: { size: 18 } } } } } as any });
    const url = ch.toBase64Image('image/png');
    ch.destroy();
    return url;
  } catch {
    return null;
  }
}
function drawCharts() {
  const layer = $('#cells');
  const ids = new Set(sh().charts.map((c) => c.id));
  layer.querySelectorAll<HTMLElement>('.chart').forEach((el) => {
    if (!ids.has(el.dataset.id!)) { charts.get(el.dataset.id!)?.destroy(); charts.delete(el.dataset.id!); el.remove(); }
  });
  for (const def of sh().charts) {
    let el = layer.querySelector<HTMLElement>(`.chart[data-id="${def.id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'chart';
      el.dataset.id = def.id;
      el.innerHTML = '<canvas></canvas><i class="rs"></i>';
      layer.appendChild(el);
      bindChartDrag(el, def);
    }
    el.classList.toggle('on', selChart === def.id);
    el.style.cssText = `left:${colX[Math.min(def.c, maxC)] + HDR_W}px;top:${rowY[Math.min(def.r, maxR)] + HDR_H}px;width:${def.w}px;height:${def.h}px`;
    const data = chartData(def);
    const type = def.type === 'combo' ? 'bar' : def.type === 'area' ? 'line' : def.type;
    let ch = charts.get(def.id);
    if (ch && (ch.config as any).type !== type) { ch.destroy(); ch = undefined; }
    const opts: any = { responsive: true, maintainAspectRatio: false, animation: false, plugins: { title: { display: !!def.title, text: def.title, font: { size: 13, weight: 'bold' } }, legend: { display: data.datasets.length > 1 || def.type === 'pie' || def.type === 'doughnut', position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } };
    if (def.type === 'scatter') opts.scales = { x: { type: 'linear' } };
    if (!ch) charts.set(def.id, new Chart(el.querySelector('canvas')!, { type: type as any, data, options: opts }));
    else { ch.data = data as any; ch.options = opts; ch.update('none'); }
  }
}
function bindChartDrag(el: HTMLElement, def0: ChartDef) {
  let mode: 'move' | 'size' | null = null,
    sx = 0, sy = 0, start: any;
  el.addEventListener('pointerdown', (e) => {
    const def = sh().charts.find((c) => c.id === def0.id)!;
    if (selChart !== def.id) { selChart = def.id; render(); renderCtx(); e.stopPropagation(); return; }
    mode = (e.target as HTMLElement).classList.contains('rs') ? 'size' : 'move';
    sx = e.clientX; sy = e.clientY;
    start = { ...def, x: colX[def.c], y: rowY[def.r] };
    el.setPointerCapture(e.pointerId);
    e.stopPropagation();
  });
  el.addEventListener('pointermove', (e) => {
    if (!mode) return;
    const def = sh().charts.find((c) => c.id === def0.id)!;
    const dx = (e.clientX - sx) / zoom, dy = (e.clientY - sy) / zoom;
    if (mode === 'size') { def.w = Math.max(160, start.w + dx); def.h = Math.max(120, start.h + dy); }
    else { def.c = findIdx(colX, Math.max(0, start.x + dx)); def.r = findIdx(rowY, Math.max(0, start.y + dy)); }
    render();
  });
  el.addEventListener('pointerup', () => { if (mode) { mode = null; changed(false); } });
}

// ---------------- výber a dotyky ----------------
const sc = $('#scroll');
sc.addEventListener('scroll', () => render(), { passive: true });
new ResizeObserver(() => render()).observe(sc);
function cellAt(clientX: number, clientY: number) {
  const b = sc.getBoundingClientRect();
  const s = sh();
  let x = (clientX - b.left) / zoom - HDR_W;
  let y = (clientY - b.top) / zoom - HDR_H;
  const fW = colX[s.freeze.c], fH = rowY[s.freeze.r];
  if (x >= fW) x += sc.scrollLeft / zoom;
  if (y >= fH) y += sc.scrollTop / zoom;
  return { r: Math.max(0, Math.min(maxR - 1, findIdx(rowY, Math.max(0, y)))), c: Math.max(0, Math.min(maxC - 1, findIdx(colX, Math.max(0, x)))) };
}
let lastTap = 0, lastTapCell = '';
let pressTimer: any = 0, dragHandle = false, moved = false, downPos = { x: 0, y: 0 };
$('#gwrap').addEventListener('pointerdown', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('.chart') || t.id === 'cedit') return;
  if (t.dataset.fcol) { e.preventDefault(); return filterMenu(+t.dataset.fcol); }
  if (t.id === 'hd') { dragHandle = true; (t as any).setPointerCapture?.(e.pointerId); e.preventDefault(); return; }
  moved = false;
  downPos = { x: e.clientX, y: e.clientY };
  if (selChart) { selChart = null; renderCtx(); render(); }
  clearTimeout(pressTimer);
  pressTimer = setTimeout(() => { if (!moved) { const p = t.dataset.col ? null : cellAt(e.clientX, e.clientY); if (p && !inSel(p)) { sel = { r1: p.r, c1: p.c, r2: p.r, c2: p.c }; cur = p; drawSel(); } contextMenu(); } }, 520);
});
$('#gwrap').addEventListener('pointermove', (e) => {
  if (Math.abs(e.clientX - downPos.x) + Math.abs(e.clientY - downPos.y) > 8) { moved = true; clearTimeout(pressTimer); }
  if (!dragHandle) return;
  const p = cellAt(e.clientX, e.clientY);
  sel = { ...sel, r2: p.r, c2: p.c };
  autoScroll(e);
  render();
});
$('#gwrap').addEventListener('pointerup', (e) => {
  clearTimeout(pressTimer);
  if (dragHandle) { dragHandle = false; render(); return; }
  if (moved) return;
  const t = e.target as HTMLElement;
  if (t.closest('.chart')) return;
  const col = t.closest('[data-col]') as HTMLElement, row = t.closest('[data-row]') as HTMLElement;
  if (col) { const c = +col.dataset.col!; sel = { r1: 0, c1: c, r2: maxR - 1, c2: c }; cur = { r: 0, c }; return render(); }
  if (row) { const r = +row.dataset.row!; sel = { r1: r, c1: 0, r2: r, c2: maxC - 1 }; cur = { r, c: 0 }; return render(); }
  if (t.id === 'corner') return;
  const p = cellAt(e.clientX, e.clientY);
  if (editing && fin.value.startsWith('=')) return insertRef(p);
  if (editing) commit();
  const now = Date.now();
  const k = key(p.r, p.c);
  const m = mergeAt(p.r, p.c);
  const pr = m ? { r: m.r, c: m.c } : p;
  if (now - lastTap < 380 && lastTapCell === k) { startEdit(); lastTap = 0; return; }
  lastTap = now; lastTapCell = k;
  cur = pr;
  sel = { r1: pr.r, c1: pr.c, r2: m ? m.r + m.rs - 1 : pr.r, c2: m ? m.c + m.cs - 1 : pr.c };
  const v = sh().valid[k];
  render();
  updateBar();
  if (v) validMenu(v);
});
function inSel(p: { r: number; c: number }) { const g = norm(sel); return p.r >= g.r1 && p.r <= g.r2 && p.c >= g.c1 && p.c <= g.c2; }
function autoScroll(e: PointerEvent) {
  const b = sc.getBoundingClientRect();
  if (e.clientY > b.bottom - 30) sc.scrollTop += 18;
  if (e.clientY < b.top + 40) sc.scrollTop -= 18;
  if (e.clientX > b.right - 30) sc.scrollLeft += 18;
  if (e.clientX < b.left + 50) sc.scrollLeft -= 18;
}
// zväčšenie prstami
let pinch: { d: number; z: number } | null = null;
sc.addEventListener('touchstart', (e) => { if (e.touches.length === 2) pinch = { d: dist(e), z: zoom }; }, { passive: true });
sc.addEventListener('touchmove', (e) => { if (pinch && e.touches.length === 2) { zoom = Math.max(0.5, Math.min(2.2, pinch.z * (dist(e) / pinch.d))); rebuildDims(); render(); } }, { passive: true });
sc.addEventListener('touchend', () => (pinch = null));
const dist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);

// ---------------- úpravy ----------------
const fin = $<HTMLInputElement>('#fin');
const cedit = $<HTMLTextAreaElement>('#cedit');
function updateBar() {
  if (editing) return;
  const cell = sh().cells[key(cur.r, cur.c)];
  fin.value = rawForEdit(cell?.v);
}
function startEdit(initial?: string) {
  if (editing) return;
  editing = true;
  document.body.classList.add('editing');
  const cell = sh().cells[key(cur.r, cur.c)];
  const v = initial ?? rawForEdit(cell?.v);
  fin.value = v;
  cedit.value = v;
  placeEditor();
  cedit.style.display = 'block';
  setTimeout(() => { cedit.focus(); cedit.setSelectionRange(cedit.value.length, cedit.value.length); }, 30);
  renderKeys();
  suggest();
}
function placeEditor() {
  const r = screenRect({ r1: cur.r, c1: cur.c, r2: cur.r, c2: cur.c });
  const st = sh().cells[key(cur.r, cur.c)]?.s;
  cedit.style.left = `${r.left}px`;
  cedit.style.top = `${r.top}px`;
  cedit.style.width = `${Math.max(r.width, 140)}px`;
  cedit.style.height = `${Math.max(r.height, 34)}px`;
  cedit.style.fontSize = `${(st?.size ?? 11) * zoom}pt`;
}
cedit.addEventListener('input', () => { fin.value = cedit.value; editRef = null; suggest(); });
fin.addEventListener('focus', () => { if (!editing) startEdit(); setTimeout(() => fin.focus(), 50); });
fin.addEventListener('input', () => { cedit.value = fin.value; editRef = null; suggest(); });
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); move(1, 0); }
  if (e.key === 'Escape') cancelEdit();
};
cedit.addEventListener('keydown', onKey);
fin.addEventListener('keydown', onKey);
function activeInput(): HTMLInputElement | HTMLTextAreaElement { return document.activeElement === fin ? fin : cedit; }
function insertText(t: string) {
  const el = activeInput();
  const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a;
  el.value = el.value.slice(0, a) + t + el.value.slice(b);
  const pos = a + t.length;
  el.setSelectionRange(pos, pos);
  (el === fin ? cedit : fin).value = el.value;
  el.focus();
  editRef = null;
  suggest();
}
function insertRef(p: { r: number; c: number }) {
  const el = activeInput();
  if (editRef) {
    // druhé ťuknutie → oblasť A1:B5
    const a = editRef.anchor;
    const txt = rngAddr(norm({ r1: a.r, c1: a.c, r2: p.r, c2: p.c }));
    el.value = el.value.slice(0, editRef.start) + txt + el.value.slice(editRef.end);
    editRef.end = editRef.start + txt.length;
    showRefHi(norm({ r1: a.r, c1: a.c, r2: p.r, c2: p.c }));
  } else {
    const pos = el.selectionStart ?? el.value.length;
    const before = el.value.slice(0, pos);
    if (!/[=(;,:+\-*/^&<>]\s*$/.test(before)) insertText(';');
    const p2 = el.selectionStart ?? el.value.length;
    const txt = addr(p.r, p.c);
    el.value = el.value.slice(0, p2) + txt + el.value.slice(p2);
    editRef = { start: p2, end: p2 + txt.length, anchor: p };
    showRefHi({ r1: p.r, c1: p.c, r2: p.r, c2: p.c });
  }
  el.setSelectionRange(editRef!.end, editRef!.end);
  (el === fin ? cedit : fin).value = el.value;
  el.focus();
}
function showRefHi(g: Rng) {
  const r = screenRect(g);
  $('#refHi').style.cssText = `display:block;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
}
function commit() {
  if (!editing) return;
  const v = cedit.value;
  editing = false;
  editRef = null;
  document.body.classList.remove('editing');
  cedit.style.display = 'none';
  $('#refHi').style.display = 'none';
  $('#sug').classList.remove('on');
  cedit.blur();
  fin.blur();
  const s = sh();
  const k = key(cur.r, cur.c);
  if ((s.cells[k]?.v ?? '') !== v) {
    snapshot();
    const cell = s.cells[k] ?? {};
    cell.v = v;
    // automatický formát pri zadaní „25 %“, „12,90 €“, dátumu
    if (!v.startsWith('=') && !cell.s?.nf) {
      const m = v.trim();
      if (/%$/.test(m) && /\d/.test(m)) cell.s = { ...cell.s, nf: 'percent', dec: (m.match(/[.,](\d+)\s*%$/)?.[1].length ?? 0) };
      else if (/€/.test(m) && /\d/.test(m)) cell.s = { ...cell.s, nf: 'currency' };
      else if (/^\d{1,2}\.\s?\d{1,2}\.\s?\d{4}$/.test(m)) cell.s = { ...cell.s, nf: 'date' };
      else if (/^\d{1,2}:\d{2}$/.test(m)) cell.s = { ...cell.s, nf: 'time' };
    }
    if (!v && !cell.s && !cell.note) delete s.cells[k];
    else s.cells[k] = cell;
    changed();
  }
  render();
  updateBar();
}
function cancelEdit() {
  editing = false;
  editRef = null;
  document.body.classList.remove('editing');
  cedit.style.display = 'none';
  $('#refHi').style.display = 'none';
  $('#sug').classList.remove('on');
  cedit.blur();
  updateBar();
}
function move(dr: number, dc: number) {
  cur = { r: Math.max(0, cur.r + dr), c: Math.max(0, cur.c + dc) };
  while (rowH(cur.r) === 0 && dr) cur.r += dr > 0 ? 1 : -1;
  sel = { r1: cur.r, c1: cur.c, r2: cur.r, c2: cur.c };
  ensureVisible();
  render();
  updateBar();
}
function ensureVisible() {
  const r = rectOf(sel);
  const W = sc.clientWidth / zoom, H = sc.clientHeight / zoom;
  const x = sc.scrollLeft / zoom, y = sc.scrollTop / zoom;
  if (r.y + r.h > y + H - 10) sc.scrollTop = (r.y + r.h - H + 40) * zoom;
  if (r.y - HDR_H < y) sc.scrollTop = (r.y - HDR_H - 10) * zoom;
  if (r.x + r.w > x + W) sc.scrollLeft = (r.x + r.w - W + 20) * zoom;
  if (r.x - HDR_W < x) sc.scrollLeft = (r.x - HDR_W) * zoom;
}

// klávesy pre vzorce a návrhy funkcií
const ALLF = [...new Map(Object.values(FUNC_CATS).flat().map(([n, d]) => [n, d])).entries()];
function renderKeys() {
  const ks = ['=', 'Σ', '(', ')', ';', ':', '+', '−', '*', '/', '%', '$', '"', '&', '<', '>', ',', 'fx'];
  $('#fkeys').innerHTML = ks.map((k) => `<button data-k="${esc(k)}" class="${k === 'fx' || k === 'Σ' ? 'acc' : ''}">${esc(k)}</button>`).join('');
}
$('#fkeys').addEventListener('pointerdown', (e) => e.preventDefault());
$('#fkeys').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('[data-k]') as HTMLElement;
  if (!b) return;
  const k = b.dataset.k!;
  if (k === 'fx') return funcLibrary();
  if (k === 'Σ') { if (!activeInput().value) insertText('=SUM('); else insertText('SUM('); return; }
  insertText(k === '−' ? '-' : k);
});
function suggest() {
  const v = activeInput().value;
  const pos = activeInput().selectionStart ?? v.length;
  const m = v.slice(0, pos).match(/[=(;,+\-*/&<>]\s*([A-Za-z]{1,})$/);
  const box = $('#sug');
  if (!v.startsWith('=') || !m) { box.classList.remove('on'); return; }
  const q = m[1].toUpperCase();
  const list = ALLF.filter(([n]) => n.startsWith(q)).slice(0, 8);
  if (!list.length) { box.classList.remove('on'); return; }
  box.innerHTML = list.map(([n, d]) => `<button data-fn="${n}"><b>${n}</b><small>${esc(d)}</small></button>`).join('');
  box.classList.add('on');
  box.querySelectorAll<HTMLElement>('[data-fn]').forEach((b) => (b.onpointerdown = (e) => {
    e.preventDefault();
    const el = activeInput();
    const p = el.selectionStart ?? el.value.length;
    const start = p - m[1].length;
    el.value = el.value.slice(0, start) + b.dataset.fn + '(' + el.value.slice(p);
    const np = start + b.dataset.fn!.length + 1;
    el.setSelectionRange(np, np);
    (el === fin ? cedit : fin).value = el.value;
    box.classList.remove('on');
  }));
}

// ---------------- história a ukladanie ----------------
function snapshot() {
  undoStack.push(JSON.stringify(wb));
  if (undoStack.length > 60) undoStack.shift();
  redoStack = [];
}
function restore(json: string) {
  wb = JSON.parse(json);
  calc = new Calc(wb);
  charts.forEach((c) => c.destroy());
  charts.clear();
  $('#cells').querySelectorAll('.chart').forEach((n) => n.remove());
  rebuildDims();
  renderSheets();
  render();
  updateBar();
  scheduleSave();
}
let saveT: any;
function changed(recalc = true) {
  if (recalc) calc.invalidate();
  rebuildDims();
  scheduleSave();
  updateUndo();
}
function scheduleSave() {
  if (!loaded) return;
  $('#title').innerHTML = `<b>${esc(name)}</b><small>Ukladám…</small>`;
  clearTimeout(saveT);
  saveT = setTimeout(save, 800);
}
function save() {
  if (!loaded) return;
  clearTimeout(saveT);
  let preview = '';
  for (const s of wb.sheets) for (const k in s.cells) { const v = s.cells[k].v; if (v && !v.startsWith('=')) preview += v + ' '; if (preview.length > 20000) break; }
  post({ type: 'save', wb, preview, sheets: wb.sheets.length });
  $('#title').innerHTML = `<b>${esc(name)}</b><small>Uložené · ${wb.sheets.length} ${wb.sheets.length === 1 ? 'hárok' : wb.sheets.length < 5 ? 'hárky' : 'hárkov'}</small>`;
}
function updateUndo() {
  ($('#bUndo') as HTMLButtonElement).disabled = !undoStack.length;
  ($('#bRedo') as HTMLButtonElement).disabled = !redoStack.length;
}

// ---------------- operácie s výberom ----------------
function eachSel(fn: (r: number, c: number) => void) {
  const g = norm(sel);
  const r2 = Math.min(g.r2, Math.max(usedBounds(sh()).r, g.r1 + 0) + (g.r2 - g.r1 > 500 ? 0 : g.r2 - g.r1));
  const c2 = Math.min(g.c2, maxC - 1);
  for (let r = g.r1; r <= Math.min(r2, g.r2); r++) for (let c = g.c1; c <= c2; c++) fn(r, c);
}
function styleSel(p: Partial<Style> | ((s: Style) => Partial<Style>)) {
  snapshot();
  const s = sh();
  const g = norm(sel);
  const rowsAll = g.r2 - g.r1 > 500;
  const r2 = rowsAll ? Math.max(usedBounds(s).r, g.r1) : g.r2;
  for (let r = g.r1; r <= r2; r++)
    for (let c = g.c1; c <= Math.min(g.c2, maxC - 1); c++) {
      const k = key(r, c);
      const cell = s.cells[k] ?? {};
      const st = { ...(cell.s ?? {}) };
      const np = typeof p === 'function' ? p(st) : p;
      for (const [kk, vv] of Object.entries(np)) { if (vv === undefined || vv === null) delete (st as any)[kk]; else (st as any)[kk] = vv; }
      cell.s = Object.keys(st).length ? st : undefined;
      if (!cell.v && !cell.s && !cell.note) delete s.cells[k];
      else s.cells[k] = cell;
    }
  changed();
  render();
}
const curStyle = (): Style => sh().cells[key(cur.r, cur.c)]?.s ?? {};
function toggleStyle(k: keyof Style) { const on = !curStyle()[k]; styleSel({ [k]: on || undefined } as any); renderBodyState(); }

function clearSel(what: 'all' | 'content' | 'format') {
  snapshot();
  const s = sh();
  eachSel((r, c) => {
    const k = key(r, c);
    const cell = s.cells[k];
    if (!cell) return;
    if (what === 'all') delete s.cells[k];
    else if (what === 'content') { delete cell.v; if (!cell.s && !cell.note) delete s.cells[k]; }
    else { delete cell.s; if (!cell.v && !cell.note) delete s.cells[k]; }
  });
  changed();
  render();
  updateBar();
}
function copySel(cut = false) {
  const g = norm(sel);
  const s = sh();
  const u = usedBounds(s);
  const r2 = Math.min(g.r2, u.r), c2 = Math.min(g.c2, u.c);
  const cells: (Cell | null)[][] = [];
  for (let r = g.r1; r <= Math.max(r2, g.r1); r++) {
    const row: (Cell | null)[] = [];
    for (let c = g.c1; c <= Math.max(c2, g.c1); c++) row.push(s.cells[key(r, c)] ? JSON.parse(JSON.stringify(s.cells[key(r, c)])) : null);
    cells.push(row);
  }
  clip = { cells, r: g.r1, c: g.c1, cut, si: wb.active };
  // aj do systémovej schránky ako text (tabulátory)
  const txt = cells.map((row, i) => row.map((_, j) => calc.display(wb.active, g.r1 + i, g.c1 + j)).join('\t')).join('\n');
  try { navigator.clipboard?.writeText(txt); } catch {}
  toast(cut ? 'Vystrihnuté' : `Skopírované (${cells.length} × ${cells[0].length})`);
}
function paste(valuesOnly = false) {
  if (!clip) return toast('Schránka je prázdna');
  snapshot();
  const s = sh();
  const dr = cur.r - clip.r, dc = cur.c - clip.c;
  clip.cells.forEach((row, i) =>
    row.forEach((cell, j) => {
      const k = key(cur.r + i, cur.c + j);
      if (!cell) { delete s.cells[k]; return; }
      const n: Cell = JSON.parse(JSON.stringify(cell));
      if (valuesOnly) { n.v = calc.display(clip!.si, clip!.r + i, clip!.c + j); delete n.s; }
      else if (n.v?.startsWith('=') && !clip!.cut) n.v = shiftFormula(n.v, dr, dc);
      s.cells[k] = n;
    }),
  );
  const size = { h: clip.cells.length, w: clip.cells[0].length };
  if (clip.cut) {
    const src = wb.sheets[clip.si];
    // vzorce, ktoré odkazovali na presunuté bunky, ukážu na nové miesto
    const g = { r1: clip.r, c1: clip.c, r2: clip.r + size.h - 1, c2: clip.c + size.w - 1 };
    for (const sx of wb.sheets)
      for (const cell of Object.values(sx.cells)) if (cell.v?.startsWith('=')) cell.v = moveRefs(cell.v, src.name, g, dr, dc, sx.name, s.name);
    clip.cells.forEach((row, i) => row.forEach((_, j) => { const r = clip!.r + i, c = clip!.c + j; if (clip!.si !== wb.active || r < cur.r || r >= cur.r + clip!.cells.length || c < cur.c || c >= cur.c + row.length) delete src.cells[key(r, c)]; }));
    clip = null;
  }
  sel = { r1: cur.r, c1: cur.c, r2: cur.r + size.h - 1, c2: cur.c + size.w - 1 };
  changed();
  render();
  updateBar();
}
function fill(dir: 'down' | 'right') {
  const g = norm(sel);
  if ((dir === 'down' && g.r1 === g.r2) || (dir === 'right' && g.c1 === g.c2)) return toast('Označ oblasť, ktorú chceš vyplniť (potiahni krúžok výberu)');
  snapshot();
  const s = sh();
  if (dir === 'down') {
    for (let c = g.c1; c <= g.c2; c++) {
      const src = s.cells[key(g.r1, c)];
      const a = calc.value(wb.active, g.r1, c), b = g.r1 + 1 <= g.r2 ? calc.value(wb.active, g.r1 + 1, c) : null;
      const series = typeof a === 'number' && typeof b === 'number' && s.cells[key(g.r1 + 1, c)]?.v && !src?.v?.startsWith('=');
      const step = series ? b - a : 0;
      for (let r = g.r1 + (series ? 2 : 1); r <= g.r2; r++) {
        if (!src) { delete s.cells[key(r, c)]; continue; }
        const n: Cell = JSON.parse(JSON.stringify(src));
        if (series) n.v = String(+(a + step * (r - g.r1)).toFixed(10)).replace('.', ',');
        else if (n.v?.startsWith('=')) n.v = shiftFormula(n.v, r - g.r1, 0);
        s.cells[key(r, c)] = n;
      }
    }
  } else {
    for (let r = g.r1; r <= g.r2; r++) {
      const src = s.cells[key(r, g.c1)];
      for (let c = g.c1 + 1; c <= g.c2; c++) {
        if (!src) { delete s.cells[key(r, c)]; continue; }
        const n: Cell = JSON.parse(JSON.stringify(src));
        if (n.v?.startsWith('=')) n.v = shiftFormula(n.v, 0, c - g.c1);
        s.cells[key(r, c)] = n;
      }
    }
  }
  changed();
  render();
}
function shiftCells(axis: 'r' | 'c', at: number, n: number) {
  snapshot();
  const target = sh();
  // vloženie: n riadkov pred index at; odstránenie: riadky at+n … at-1 (n < 0)
  const pos = (i: number) => (i >= at ? i + n : n < 0 && i >= at + n ? null : i);
  const posR = (r: number) => (axis === 'r' ? pos(r) : r);
  const posC = (c: number) => (axis === 'c' ? pos(c) : c);
  // vzorce na všetkých hárkoch, ktoré odkazujú na upravovaný hárok
  for (const s of wb.sheets)
    for (const cell of Object.values(s.cells)) if (cell.v?.startsWith('=')) cell.v = adjustFormula(cell.v, axis, at, n, target.name, s.name);
  const s = target;
  const out: Record<string, Cell> = {};
  for (const [k, cell] of Object.entries(s.cells)) {
    const [r, c] = k.split(',').map(Number);
    const nr = posR(r), nc = posC(c);
    if (nr === null || nc === null) continue;
    out[key(nr, nc)] = cell;
  }
  s.cells = out;
  const remap = (o: Record<number, any> | undefined, on: boolean) => {
    if (!o || !on) return o;
    const nd: Record<number, any> = {};
    for (const [i, v] of Object.entries(o)) { const ni = pos(+i); if (ni !== null) nd[ni] = v; }
    return nd;
  };
  s.rowH = remap(s.rowH, axis === 'r')!;
  s.colW = remap(s.colW, axis === 'c')!;
  s.hideR = remap(s.hideR, axis === 'r');
  s.hideC = remap(s.hideC, axis === 'c');
  s.hidden = remap(s.hidden, axis === 'r')!;
  s.merges = s.merges.flatMap((m) => {
    const g = shiftRng({ r1: m.r, c1: m.c, r2: m.r + m.rs - 1, c2: m.c + m.cs - 1 }, axis, at, n);
    return g && (g.r2 > g.r1 || g.c2 > g.c1) ? [{ ...m, r: g.r1, c: g.c1, rs: g.r2 - g.r1 + 1, cs: g.c2 - g.c1 + 1 }] : [];
  });
  s.cf = s.cf.flatMap((f) => { const g = shiftRng(f.range, axis, at, n); return g ? [{ ...f, range: g }] : []; });
  s.charts = s.charts.flatMap((ch) => {
    const g = shiftRng(ch.range, axis, at, n);
    if (!g) return [];
    const rr = posR(ch.r), cc = posC(ch.c);
    return [{ ...ch, range: g, r: rr ?? (axis === 'r' ? Math.max(0, at + n) : ch.r), c: cc ?? (axis === 'c' ? Math.max(0, at + n) : ch.c) }];
  });
  const nv: typeof s.valid = {};
  for (const [k, v] of Object.entries(s.valid)) {
    const [r, c] = k.split(',').map(Number);
    const nr = posR(r), nc = posC(c);
    if (nr !== null && nc !== null) nv[key(nr, nc)] = v;
  }
  s.valid = nv;
  if (s.filter) {
    const r = posR(s.filter.r);
    if (r === null) { s.filter = null; s.hidden = {}; }
    else if (axis === 'r') s.filter = { ...s.filter, r };
    else {
      const x = shiftSpan(s.filter.c1, s.filter.c2, at, n);
      if (!x) { s.filter = null; s.hidden = {}; }
      else {
        const crit: Record<number, string[]> = {};
        for (const [c, v] of Object.entries(s.filter.crit)) { const nc = pos(+c); if (nc !== null) crit[nc] = v; }
        s.filter = { ...s.filter, c1: x[0], c2: x[1], crit };
      }
    }
  }
  changed();
  render();
  updateBar();
}
function sortSel(dir: 1 | -1) {
  let g = norm(sel);
  const s = sh();
  const u = usedBounds(s);
  if (g.r2 - g.r1 > 500) g = { ...g, r2: u.r };
  if (g.c2 - g.c1 > 200) g = { ...g, c2: u.c };
  if (g.r1 === g.r2) { // jedna bunka → zoraď súvislú tabuľku podľa stĺpca
    let r1 = cur.r, r2 = cur.r;
    while (r1 > 0 && s.cells[key(r1 - 1, cur.c)]?.v) r1--;
    while (s.cells[key(r2 + 1, cur.c)]?.v) r2++;
    let c1 = cur.c, c2 = cur.c;
    while (c1 > 0 && s.cells[key(r1, c1 - 1)]?.v) c1--;
    while (s.cells[key(r1, c2 + 1)]?.v) c2++;
    // hlavička: prvý riadok je celý text a pod ním je aspoň v jednom stĺpci číslo, alebo je prvý riadok tučný
    let allText = true, numBelow = false, bold = false;
    for (let c = c1; c <= c2; c++) {
      const v = calc.value(wb.active, r1, c);
      if (v !== null && v !== '' && typeof v !== 'string') allText = false;
      if (typeof calc.value(wb.active, r1 + 1, c) === 'number') numBelow = true;
      if (s.cells[key(r1, c)]?.s?.b) bold = true;
    }
    const hasHdr = r2 > r1 && allText && (numBelow || bold);
    g = { r1: r1 + (hasHdr ? 1 : 0), r2, c1, c2 };
  }
  snapshot();
  const rows: (Cell | undefined)[][] = [];
  const keys: any[] = [];
  for (let r = g.r1; r <= g.r2; r++) {
    rows.push(Array.from({ length: g.c2 - g.c1 + 1 }, (_, j) => s.cells[key(r, g.c1 + j)]));
    keys.push(calc.value(wb.active, r, cur.c));
  }
  const idx = rows.map((_, i) => i).sort((a, b) => {
    const x = keys[a], y = keys[b];
    if (x === null || x === '') return 1;
    if (y === null || y === '') return -1;
    if (typeof x === 'number' && typeof y === 'number') return dir * (x - y);
    return dir * String(x).localeCompare(String(y), 'sk');
  });
  idx.forEach((from, i) => rows[from].forEach((cell, j) => {
    const k = key(g.r1 + i, g.c1 + j);
    // vzorec sa presúva s riadkom → relatívne odkazy sa posunú (ako v Exceli)
    if (cell) s.cells[k] = cell.v?.startsWith('=') && i !== from ? { ...cell, v: shiftFormula(cell.v, i - from, 0) } : cell;
    else delete s.cells[k];
  }));
  changed();
  render();
  toast(dir === 1 ? 'Zoradené A → Z' : 'Zoradené Z → A');
}
function mergeToggle() {
  const g = norm(sel);
  const s = sh();
  const ex = s.merges.findIndex((m) => m.r === g.r1 && m.c === g.c1);
  snapshot();
  if (ex >= 0 || (g.r1 === g.r2 && g.c1 === g.c2)) {
    s.merges = s.merges.filter((m) => !(m.r >= g.r1 && m.r <= g.r2 && m.c >= g.c1 && m.c <= g.c2));
  } else {
    s.merges = s.merges.filter((m) => !(m.r >= g.r1 && m.r <= g.r2 && m.c >= g.c1 && m.c <= g.c2));
    s.merges.push({ r: g.r1, c: g.c1, rs: g.r2 - g.r1 + 1, cs: g.c2 - g.c1 + 1 });
    const st = s.cells[key(g.r1, g.c1)] ?? {};
    st.s = { ...st.s, ha: st.s?.ha ?? 'center' };
    s.cells[key(g.r1, g.c1)] = st;
  }
  changed();
  render();
}
function autoSum(fn = 'SUM') {
  const g = norm(sel);
  const s = sh();
  if (g.r1 !== g.r2 || g.c1 !== g.c2) {
    // výber oblasti → súčet pod každý stĺpec
    snapshot();
    for (let c = g.c1; c <= g.c2; c++) s.cells[key(g.r2 + 1, c)] = { ...(s.cells[key(g.r2 + 1, c)] ?? {}), v: `=${fn}(${addr(g.r1, c)}:${addr(g.r2, c)})` };
    changed();
    render();
    return;
  }
  let r1 = cur.r - 1;
  while (r1 >= 0 && typeof calc.value(wb.active, r1, cur.c) === 'number') r1--;
  if (r1 === cur.r - 1) { startEdit(`=${fn}(`); return; }
  startEdit(`=${fn}(${addr(r1 + 1, cur.c)}:${addr(cur.r - 1, cur.c)})`);
}

// ---------------- hárky ----------------
function renderSheets() {
  $('#tabsbar').innerHTML =
    `<button class="add" data-a="addSheet">+</button>` +
    wb.sheets.map((s, i) => `<button class="${i === wb.active ? 'on' : ''}" data-sheet="${i}">${esc(s.name)}</button>`).join('') +
    `<span id="stat"></span>`;
  status();
}
function status() {
  const st = $('#stat');
  if (!st) return;
  const g = norm(sel);
  if (g.r1 === g.r2 && g.c1 === g.c2) { st.textContent = ''; return; }
  let sum = 0, n = 0, cnt = 0;
  const u = usedBounds(sh());
  for (let r = g.r1; r <= Math.min(g.r2, u.r); r++) for (let c = g.c1; c <= Math.min(g.c2, u.c); c++) { const v = calc.value(wb.active, r, c); if (typeof v === 'number') { sum += v; n++; } if (v !== null && v !== '') cnt++; }
  st.textContent = n ? `Σ ${formatValue(sum, { nf: 'number', dec: 2 })} · Ø ${formatValue(sum / n, { nf: 'number', dec: 2 })} · počet ${cnt}` : `počet ${cnt}`;
}
$('#tabsbar').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('[data-sheet]') as HTMLElement;
  if (!b) return;
  const i = +b.dataset.sheet!;
  if (i === wb.active) return sheetMenu(i);
  if (editing) commit();
  wb.active = i;
  calc.invalidate();
  sel = { r1: 0, c1: 0, r2: 0, c2: 0 };
  cur = { r: 0, c: 0 };
  sc.scrollTop = 0; sc.scrollLeft = 0;
  charts.forEach((c) => c.destroy()); charts.clear();
  $('#cells').querySelectorAll('.chart').forEach((n) => n.remove());
  rebuildDims();
  renderSheets();
  render();
  updateBar();
});
function sheetMenu(i: number) {
  openSheet(wb.sheets[i].name, `<div class="lst">
    <button class="li" data-m="rename">${I('pencil', 20)} Premenovať hárok</button>
    <button class="li" data-m="dup">${I('copy', 20)} Duplikovať hárok</button>
    <button class="li" data-m="left">← Posunúť doľava</button><button class="li" data-m="right">Posunúť doprava →</button>
    ${wb.sheets.length > 1 ? `<button class="li" data-m="del" style="color:#D84343">${I('trash', 20, 1.9, '#D84343')} Odstrániť hárok</button>` : ''}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-m]').forEach((x) => (x.onclick = async () => {
      const m = x.dataset.m;
      closeSheet();
      if (m === 'rename') {
        const n = (await askText('Premenovať hárok', 'Názov hárku', wb.sheets[i].name))?.replace(/[\[\]:*?/\\]/g, '').trim().slice(0, 31);
        const old = wb.sheets[i].name;
        if (!n || n === old) return;
        if (wb.sheets.some((x, j) => j !== i && x.name.toLowerCase() === n.toLowerCase())) return toast('Hárok s týmto názvom už existuje');
        snapshot();
        wb.sheets[i].name = n;
        // odkazy na hárok vo vzorcoch sa premenujú spolu s ním
        for (const sx of wb.sheets) for (const cell of Object.values(sx.cells)) if (cell.v?.startsWith('=')) cell.v = renameInFormula(cell.v, old, n);
        changed(); renderSheets(); return render();
      }
      if (m === 'del' && !(await confirmBox(`Odstrániť hárok „${wb.sheets[i].name}“?`, 'Odstrániť', true))) return;
      snapshot();
      if (m === 'rename') {}
      else if (m === 'dup') { const c = JSON.parse(JSON.stringify(wb.sheets[i])); let k = 2; while (wb.sheets.some((x) => x.name === `${wb.sheets[i].name} (${k})`)) k++; c.name = `${wb.sheets[i].name} (${k})`; c.charts.forEach((ch: any) => (ch.id = uid())); wb.sheets.splice(i + 1, 0, c); }
      else if (m === 'left' && i > 0) { [wb.sheets[i - 1], wb.sheets[i]] = [wb.sheets[i], wb.sheets[i - 1]]; wb.active = i - 1; }
      else if (m === 'right' && i < wb.sheets.length - 1) { [wb.sheets[i + 1], wb.sheets[i]] = [wb.sheets[i], wb.sheets[i + 1]]; wb.active = i + 1; }
      else if (m === 'del') { wb.sheets.splice(i, 1); wb.active = Math.max(0, i - 1); }
      changed();
      renderSheets();
      render();
    })),
  );
}
const uid = () => Math.random().toString(36).slice(2, 9);

// ---------------- pás kariet ----------------
const TABS: [string, string][] = [['home', 'Domov'], ['insert', 'Vložiť'], ['formulas', 'Vzorce'], ['data', 'Údaje'], ['view', 'Zobraziť']];
function renderTabs() {
  $('#tabs').innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('') + `<button class="tg" data-a="collapse">${I(document.body.classList.contains('collapsed') ? 'up' : 'chev', 20, 2.2, '#6b7079')}</button>`;
}
const rb = (a: string, inner: string, extra = '') => `<button class="rb" data-a="${a}" ${extra}>${inner}</button>`;
const vi = (a: string, ic: string, l: string, cls = '', extra = '') => `<button class="vi ${cls}" data-a="${a}" ${extra}><span class="ic">${tileIcon(ic, I(ic, 22, 1.8))}</span>${l}</button>`;
function homeBody() {
  const s = curStyle();
  const nfl = NUMFMTS.find(([k]) => k === (s.nf ?? 'general'))?.[1] ?? 'Všeobecné';
  return `
<div class="grp"><div class="row">
  <button class="dd font" data-a="fontPicker"><span style="font-family:'${s.font ?? 'Calibri'}'">${s.font ?? 'Calibri'}</span>${I('chev', 15, 2)}</button>
  <button class="dd size" data-a="sizePicker">${s.size ?? 11}${I('chev', 15, 2)}</button>
  ${rb('bold', '<b>B</b>', `id="bB" class="rb ${s.b ? 'on' : ''}"`)}${rb('italic', '<i style="font-family:Georgia,serif;font-size:18px">I</i>', `class="rb ${s.i ? 'on' : ''}"`)}${rb('underline', '<u>U</u>', `class="rb ${s.u ? 'on' : ''}"`)}${rb('strike', '<s>ab</s>', `class="rb ${s.s ? 'on' : ''}"`)}
</div><div class="row">
  <button class="rb" data-a="fillColor"><span class="clr">${I('fill', 18, 1.8)}<i style="background:${s.fill ?? '#FFE36E'}"></i></span></button>
  <button class="rb" data-a="textColor"><span class="clr">A<i style="background:${s.color ?? '#D84343'}"></i></span></button>
  <span class="sep"></span>${rb('alignL', I('al'), `class="rb ${s.ha === 'left' ? 'on' : ''}"`)}${rb('alignC', I('ac'), `class="rb ${s.ha === 'center' ? 'on' : ''}"`)}${rb('alignR', I('ar'), `class="rb ${s.ha === 'right' ? 'on' : ''}"`)}
  ${rb('wrap', I('wrap'), `class="rb ${s.wrap ? 'on' : ''}"`)}${rb('merge', I('merge'))}${rb('borders', I('bord'))}
</div><div class="glab">Písmo a zarovnanie</div></div>
<div class="grp"><div class="row">
  <button class="dd" style="width:118px" data-a="numFmt"><span>${nfl}</span>${I('chev', 15, 2)}</button>
  ${rb('fmtCur', '<b style="font-size:17px">€</b>')}${rb('fmtPct', '<b style="font-size:16px">%</b>')}${rb('fmtThousands', '<b style="font-size:11px">000</b>')}${rb('decLess', '<b style="font-size:11px">,0←</b>')}${rb('decMore', '<b style="font-size:11px">,00→</b>')}
</div><div class="row">
  ${rb('autosum', I('sigma', 20, 2) + '<span style="font-size:12px;font-weight:700">Súčet</span>')}${rb('sumMenu', I('chev', 14, 2.4))}<span class="sep"></span>
  ${rb('sortAZ', I('sortaz'))}${rb('filter', I('filter'), `class="rb ${sh().filter ? 'on' : ''}"`)}${rb('formatCells', I('cf'))}${rb('clearMenu', I('eraser'))}
</div><div class="glab">Číslo a úpravy</div></div>
<div class="grp"><div class="row" style="flex-wrap:wrap">
  ${rb('rowAbove', I('rowAdd') + '<small style="font-size:10px"> nad</small>')}${rb('rowBelow', I('rowAdd') + '<small style="font-size:10px"> pod</small>')}${rb('colLeft', I('colAdd') + '<small style="font-size:10px"> vľavo</small>')}${rb('colRight', I('colAdd') + '<small style="font-size:10px"> vpravo</small>')}
  ${rb('delRow', I('rowDel'))}${rb('delCol', I('colDel'))}${rb('colWidth', '<b style="font-size:12px">↔</b>')}${rb('rowHeight', '<b style="font-size:12px">↕</b>')}
</div><div class="glab">Bunky, riadky a stĺpce</div></div>`;
}
function insertBody() {
  return `<div class="sec">Grafy – z označenej oblasti</div>
<div class="ctypes">${[['bar', 'chart', 'Stĺpcový'], ['line', 'line', 'Čiarový'], ['pie', 'pie', 'Koláčový'], ['area', 'area', 'Plošný'], ['scatter', 'scatter', 'Bodový'], ['combo', 'combo', 'Kombinovaný'], ['doughnut', 'donut', 'Prstencový']].map(([k, ic, l]) => `<button data-a="chart" data-v="${k}">${toolIcon(({ chart: 'chCol', line: 'chLine', pie: 'chPie', area: 'chArea', scatter: 'chScatter', combo: 'chCombo', donut: 'chDonut' } as Record<string, string>)[ic], 28) || I(ic, 24, 1.8)}${l}</button>`).join('')}</div>
<div class="sec">Ďalšie</div><div class="vg">${vi('funcLib', 'fx', 'Funkcia', 'y')}${vi('note', 'comment', 'Komentár')}${vi('validation', 'valid', 'Rozbaľovací zoznam')}${vi('insertDate', 'cal', 'Dnešný dátum')}${vi('addSheet', 'sheetAdd', 'Nový hárok')}${vi('symbols', 'omega', 'Symbol')}</div>`;
}
function formulasBody() {
  return `<div class="search" style="margin-top:12px">${I('find', 18, 2, '#8a8f98')}<input id="fsearch" placeholder="Hľadať funkciu, napr. „zaokrúhliť“…"></div>
<div class="sec">Knižnica funkcií · ${ALLF.length}+ najpoužívanejších, spolu viac ako 170</div>
<div class="cats" id="fcats">${Object.entries(FUNC_CATS).map(([cat, fs]) => `<button class="cat" data-cat="${esc(cat)}"><span class="ic">${trUi(cat)[0]}</span><span><b>${cat}</b><small>${fs.slice(0, 3).map((f) => f[0]).join(', ')}…</small></span></button>`).join('')}</div>
<div class="sec">Nástroje</div><div class="vg">${vi('autosum', 'sigma', 'Automatický súčet', 'y')}${vi('recalc', 'redo', 'Prepočítať')}${vi('showFormulas', 'fx', 'Zobraziť vzorec')}</div>`;
}
function dataBody() {
  const s = sh();
  return `<div class="vg" style="margin-top:12px">
${vi('sortAZ', 'sortaz', 'Zoradiť A → Z')}${vi('sortZA', 'sortza', 'Zoradiť Z → A')}${vi('filter', 'filter', 'Filter', s.filter ? 'on' : 'y')}${vi('validation', 'valid', 'Overenie údajov')}
${vi('dedupe', 'dup', 'Odstrániť duplicity')}${vi('condFmt', 'cf', 'Podmienené formátovanie')}${vi('freezeMenu', 'freeze', 'Ukotviť priečky', s.freeze.r || s.freeze.c ? 'on' : '')}${vi('find', 'find', 'Nájsť a nahradiť')}</div>`;
}
function viewBody() {
  return `<button class="tgl" data-a="gridToggle"><span>${I('grid', 18)} Mriežka</span><span class="tog ${sh().grid ? 'on' : ''}"></span></button>
<div class="zoomr">${I('zoom', 18)}<span>Lupa</span><input type="range" min="50" max="200" step="10" value="${Math.round(zoom * 100)}" id="zoomR"><b id="zoomV">${Math.round(zoom * 100)} %</b></div>
<div class="empty">Tip: tabuľku si priblížiš aj dvoma prstami.</div>`;
}
function renderBody() {
  const b = $('#rbody');
  b.innerHTML = tab === 'home' ? homeBody() : tab === 'insert' ? insertBody() : tab === 'formulas' ? formulasBody() : tab === 'data' ? dataBody() : viewBody();
  if (tab === 'view') { const r = $<HTMLInputElement>('#zoomR'); r.oninput = () => { zoom = +r.value / 100; $('#zoomV').textContent = `${r.value} %`; rebuildDims(); render(); }; }
  if (tab === 'formulas') {
    const inp = $<HTMLInputElement>('#fsearch');
    inp.onfocus = () => funcLibrary();
    b.querySelectorAll<HTMLElement>('[data-cat]').forEach((x) => (x.onclick = () => funcLibrary(x.dataset.cat)));
  }
}
function renderBodyState() { if (tab === 'home' && !document.body.classList.contains('collapsed')) renderBody(); }
function renderCtx() {}

// ---------------- spodný panel a pomocné ----------------
function openSheet(title: string, html: string, onBind?: (b: HTMLElement) => void, done = 'Hotovo') {
  $('#shTitle').textContent = title;
  ($('.shh .btn') as HTMLElement).textContent = done;
  const b = $('#shbody');
  b.innerHTML = html;
  $('#veil').classList.add('on');
  $('#sheet').classList.add('on');
  b.scrollTop = 0;
  onBind?.(b);
}
let sheetDone: (() => void) | null = null;
function closeSheet() {
  $('#veil').classList.remove('on');
  $('#sheet').classList.remove('on');
  const d = sheetDone; sheetDone = null; d?.();
}
$('#veil').onclick = () => closeSheet();
function toast(t: string) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.add('on');
  setTimeout(() => el.classList.remove('on'), 2200);
}
const THEME = ['#FFFFFF', '#000000', '#E7E6E6', '#44546A', '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47'];
const STD = ['#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0'];
function shade(h: string, f: number) {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (h === '#000000') [r, g, b] = [128, 128, 128];
  const t = (c: number) => Math.round(f > 0 ? c + (255 - c) * f : c * (1 + f));
  return '#' + [r, g, b].map((c) => Math.max(0, Math.min(255, t(c))).toString(16).padStart(2, '0')).join('');
}
function colorGrid() {
  let h = '<div class="cgrid">' + THEME.map((c) => `<button data-c="${c}" style="background:${c}"></button>`).join('');
  for (const f of [0.8, 0.6, 0.4, -0.25, -0.5]) h += THEME.map((c) => { const s = shade(c, f); return `<button data-c="${s}" style="background:${s}"></button>`; }).join('');
  return h + '</div><div class="sec">Štandardné farby</div><div class="cgrid">' + STD.map((c) => `<button data-c="${c}" style="background:${c}"></button>`).join('') + '</div>';
}
function pickColor(title: string, apply: (c: string | null) => void, none = 'Bez farby') {
  openSheet(title, colorGrid() + `<div class="cust">${I('pal', 18)} Vlastná <input type="color" id="cc" value="#1D8A4C"><span style="flex:1"></span><button class="btn" data-c="none">${none}</button></div>`, (b) => {
    b.querySelectorAll<HTMLElement>('[data-c]').forEach((el) => (el.onclick = () => { apply(el.dataset.c === 'none' ? null : el.dataset.c!); closeSheet(); }));
    const cc = b.querySelector('#cc') as HTMLInputElement;
    cc.onchange = () => { apply(cc.value); closeSheet(); };
  });
}
const FONTS = ['Calibri', 'Arial', 'Times New Roman', 'Cambria', 'Georgia', 'Courier New', 'Roboto', 'Open Sans', 'Montserrat', 'Poppins', 'Fira Sans', 'DM Sans', 'Lora', 'Comic Sans MS'];
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36];

function numFmtDialog() {
  const s = curStyle();
  let nf = s.nf ?? 'general', dec = s.dec ?? 2, th = s.th !== false;
  const v = calc.value(wb.active, cur.r, cur.c);
  const sample = typeof v === 'number' ? v : 6523.3;
  const render2 = (b: HTMLElement) => {
    (b.querySelector('#pv') as HTMLElement).textContent = formatValue(sample, { nf, dec, th });
    b.querySelectorAll<HTMLElement>('[data-nf]').forEach((x) => x.classList.toggle('on', x.dataset.nf === nf));
    (b.querySelector('#dv') as HTMLElement).textContent = String(dec);
  };
  openSheet('Formát čísla', `<div class="prevx"><small>Ukážka</small><b id="pv"></b></div>
    <div class="nfl">${NUMFMTS.map(([k, l, ex]) => `<button class="nfi" data-nf="${k}"><b>${l}</b><span>${esc(ex)}</span></button>`).join('')}</div>
    <div class="row2"><div><label>Desatinné miesta</label><div class="stp"><button data-d="-1">−</button><span id="dv">${dec}</span><button data-d="1">+</button></div></div>
    <div><label>Oddeľovač tisícov</label><button class="inp" id="thb" style="text-align:left">${th ? '✓ Áno' : 'Nie'}</button></div></div>`, (b) => {
    render2(b);
    b.querySelectorAll<HTMLElement>('[data-nf]').forEach((x) => (x.onclick = () => { nf = x.dataset.nf!; render2(b); }));
    b.querySelectorAll<HTMLElement>('[data-d]').forEach((x) => (x.onclick = () => { dec = Math.max(0, Math.min(10, dec + +x.dataset.d!)); render2(b); }));
    (b.querySelector('#thb') as HTMLElement).onclick = (e) => { th = !th; (e.target as HTMLElement).textContent = th ? '✓ Áno' : 'Nie'; render2(b); };
    sheetDone = () => styleSel({ nf: nf === 'general' ? undefined : nf, dec: nf === 'general' && dec === 2 ? undefined : dec, th: nf === 'number' ? th : undefined });
  });
}
function bordersMenu() {
  const opts: [string, string, Style['bd'] | null][] = [
    ['all', 'Všetky okraje', { t: true, r: true, b: true, l: true }],
    ['outer', 'Vonkajšie okraje', null],
    ['thick', 'Hrubý vonkajší', null],
    ['bottom', 'Dolný okraj', { b: true }],
    ['top', 'Horný okraj', { t: true }],
    ['none', 'Bez okrajov', {}],
  ];
  openSheet('Ohraničenie', `<div class="bgrid">${opts.map(([k, l]) => `<button data-b="${k}"><i style="${k === 'all' ? 'border:2px solid #333;background:linear-gradient(#333,#333) center/2px 100% no-repeat,linear-gradient(#333,#333) center/100% 2px no-repeat' : k === 'outer' ? 'border:2px solid #333' : k === 'thick' ? 'border:4px solid #333' : k === 'bottom' ? 'border-bottom:3px solid #333' : k === 'top' ? 'border-top:3px solid #333' : ''}"></i>${l}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-b]').forEach((x) => (x.onclick = () => {
      const k = x.dataset.b!;
      const g = norm(sel);
      if (k === 'outer' || k === 'thick') {
        styleSel((st) => {
          return {};
        });
        snapshot();
        const s = sh();
        for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) {
          const cell = s.cells[key(r, c)] ?? {};
          const bd = { ...(cell.s?.bd ?? {}) };
          if (r === g.r1) bd.t = true; if (r === g.r2) bd.b = true; if (c === g.c1) bd.l = true; if (c === g.c2) bd.r = true;
          if (k === 'thick') bd.thick = true;
          cell.s = { ...cell.s, bd };
          s.cells[key(r, c)] = cell;
        }
        changed(); render();
      } else {
        const bd = opts.find((o) => o[0] === k)![2]!;
        styleSel((st) => ({ bd: k === 'none' ? undefined : { ...(k === 'all' ? {} : st.bd), ...bd } }));
      }
      closeSheet();
    })),
  );
}
function funcLibrary(cat?: string) {
  const item = ([n, d]: [string, string]) => `<button class="li" data-fn="${n}"><span><b style="font-family:Calibri;color:#2F6FE4;font-size:16px">${n}</b><small>${esc(d)}</small></span></button>`;
  const list = (q = '') => {
    if (q) return ALLF.filter(([n, d]) => n.includes(q.toUpperCase()) || d.toLowerCase().includes(q.toLowerCase())).map(item).join('') || '<div class="empty">Nič sa nenašlo. Vzorec môžeš napísať aj priamo, napr. =PMT(…)</div>';
    if (cat) return FUNC_CATS[cat].map(item).join('');
    return Object.entries(FUNC_CATS).map(([c, fs]) => `<div class="flsec">${c}</div>` + fs.map(item).join('')).join('');
  };
  openSheet(cat ?? 'Vložiť funkciu', `<div class="search">${I('find', 18, 2, '#8a8f98')}<input id="fq2" placeholder="Hľadať funkciu…"></div><div class="lst" id="fl2">${list()}</div>`, (b) => {
    const bind = () => b.querySelectorAll<HTMLElement>('[data-fn]').forEach((x) => (x.onclick = () => {
      const fn = x.dataset.fn!;
      closeSheet();
      if (editing) insertText(fn + '('); else startEdit(`=${fn}(`);
    }));
    bind();
    const q = b.querySelector('#fq2') as HTMLInputElement;
    q.oninput = () => { (b.querySelector('#fl2') as HTMLElement).innerHTML = list(q.value); bind(); };
  });
}
function filterMenu(col: number) {
  const s = sh();
  if (!s.filter) return;
  const vals = new Set<string>();
  const u = usedBounds(s);
  for (let r = s.filter.r + 1; r <= u.r; r++) vals.add(calc.display(wb.active, r, col));
  const sel0 = new Set(s.filter.crit[col] ?? [...vals]);
  const arr = [...vals].sort((a, b) => a.localeCompare(b, 'sk', { numeric: true }));
  openSheet(`Filter: ${calc.display(wb.active, s.filter.r, col) || colName(col)}`, `<div class="lst">
    <button class="li" data-s="1">${I('sortaz', 20)} Zoradiť A → Z</button><button class="li" data-s="-1">${I('sortza', 20)} Zoradiť Z → A</button></div>
    <div class="sec">Zobraziť hodnoty</div><div class="cks" style="grid-template-columns:1fr"><button class="ck ${sel0.size === vals.size ? 'on' : ''}" data-all="1"><i></i>(Vybrať všetko)</button>
    ${arr.map((v) => `<button class="ck ${sel0.has(v) ? 'on' : ''}" data-v="${esc(v)}"><i></i>${esc(v || '(prázdne)')}</button>`).join('')}</div>`, (b) => {
    b.querySelectorAll<HTMLElement>('[data-s]').forEach((x) => (x.onclick = () => { cur = { r: s.filter!.r + 1, c: col }; sel = { r1: cur.r, c1: col, r2: cur.r, c2: col }; closeSheet(); sortSel(+x.dataset.s! as 1 | -1); }));
    b.querySelectorAll<HTMLElement>('[data-v],[data-all]').forEach((x) => (x.onclick = () => {
      if (x.dataset.all) { const on = !x.classList.contains('on'); b.querySelectorAll('.ck').forEach((y) => y.classList.toggle('on', on)); }
      else x.classList.toggle('on');
    }));
    sheetDone = () => {
      const chosen = [...b.querySelectorAll<HTMLElement>('[data-v].on')].map((x) => x.dataset.v!);
      snapshot();
      if (chosen.length === vals.size) delete s.filter!.crit[col]; else s.filter!.crit[col] = chosen;
      applyFilter();
    };
  });
}
function applyFilter() {
  const s = sh();
  s.hidden = {};
  if (s.filter) {
    const u = usedBounds(s);
    for (let r = s.filter.r + 1; r <= u.r; r++)
      for (const [c, list] of Object.entries(s.filter.crit)) if (!list.includes(calc.display(wb.active, r, +c))) s.hidden[r] = true;
  }
  changed(false);
  render();
}
function condFmtDialog() {
  const g = norm(sel);
  const kinds: [CondFmt['kind'], string, boolean, boolean][] = [
    ['bars', 'Údajové pruhy', false, false], ['scale', 'Farebná škála (červená → zelená)', false, false], ['gt', 'Väčšie ako…', true, false], ['lt', 'Menšie ako…', true, false],
    ['between', 'Medzi…', true, true], ['eq', 'Rovná sa…', true, false], ['text', 'Text obsahuje…', true, false], ['dup', 'Duplicitné hodnoty', false, false], ['top', 'Najväčších N hodnôt', true, false],
  ];
  let kind: CondFmt['kind'] = 'gt', color = '#FFC7CE';
  openSheet('Podmienené formátovanie', `<div class="empty">Oblasť: <b>${rngAddr(g)}</b></div>
    <div class="lst">${kinds.map(([k, l]) => `<button class="li ${k === kind ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
    <div class="row2"><div><label>Hodnota</label><input class="inp" id="ca"></div><div><label>a (pri „medzi“)</label><input class="inp" id="cb"></div></div>
    <div class="sec">Farba</div><div class="chips">${['#FFC7CE', '#C6EFCE', '#FFEB9C', '#BDD7EE', '#E4DFEC', '#63BE7B'].map((c) => `<button class="chip" data-col="${c}" style="background:${c};width:44px;height:34px"></button>`).join('')}</div>
    <div class="sec">Existujúce pravidlá (${sh().cf.length})</div><div class="lst">${sh().cf.map((f) => `<button class="li" data-del="${f.id}">${I('trash', 18)} ${kinds.find((k) => k[0] === f.kind)?.[1]} ${f.a ?? ''} · ${rngAddr(f.range)}</button>`).join('') || '<div class="empty">Žiadne</div>'}</div>`, (b) => {
    b.querySelectorAll<HTMLElement>('[data-k]').forEach((x) => (x.onclick = () => { kind = x.dataset.k as any; b.querySelectorAll('[data-k]').forEach((y) => y.classList.toggle('on', y === x)); }));
    b.querySelectorAll<HTMLElement>('[data-col]').forEach((x) => (x.onclick = () => { color = x.dataset.col!; b.querySelectorAll<HTMLElement>('[data-col]').forEach((y) => (y.style.outline = y === x ? '3px solid #111' : '')); }));
    b.querySelectorAll<HTMLElement>('[data-del]').forEach((x) => (x.onclick = () => { snapshot(); sh().cf = sh().cf.filter((f) => f.id !== x.dataset.del); changed(false); render(); closeSheet(); }));
    sheetDone = () => {
      const a = (b.querySelector('#ca') as HTMLInputElement).value, bb = (b.querySelector('#cb') as HTMLInputElement).value;
      const need = kinds.find((k) => k[0] === kind)![2];
      if (need && !a) return;
      snapshot();
      const big = g.r2 - g.r1 > 500 ? { ...g, r2: usedBounds(sh()).r } : g;
      sh().cf.push({ id: uid(), range: big, kind, a, b: bb, color: kind === 'bars' ? '#63BE7B' : color });
      changed(false);
      render();
    };
  });
}
function validationDialog() {
  const k = key(cur.r, cur.c);
  const curList = sh().valid[k]?.join('; ') ?? '';
  openSheet('Rozbaľovací zoznam', `<div class="empty">Bunky ${rngAddr(norm(sel))} budú mať zoznam na výber.</div>
    <div class="row2"><div><label>Možnosti oddelené bodkočiarkou</label><textarea class="inp" id="vl" placeholder="napr. Áno; Nie; Čaká sa">${esc(curList)}</textarea></div></div>
    <div class="foot"><button class="btn" data-x="rm">Zrušiť zoznam</button><button class="btn p" data-x="ok">Použiť</button></div>`, (b) => {
    (b.querySelector('[data-x=ok]') as HTMLElement).onclick = () => {
      const list = (b.querySelector('#vl') as HTMLTextAreaElement).value.split(/[;\n]/).map((x) => x.trim()).filter(Boolean);
      if (!list.length) return;
      snapshot();
      eachSel((r, c) => (sh().valid[key(r, c)] = list));
      changed(false); render(); closeSheet();
    };
    (b.querySelector('[data-x=rm]') as HTMLElement).onclick = () => { snapshot(); eachSel((r, c) => delete sh().valid[key(r, c)]); changed(false); render(); closeSheet(); };
  });
}
function validMenu(list: string[]) {
  openSheet('Vyber hodnotu', `<div class="lst">${list.map((v) => `<button class="li" data-v="${esc(v)}">${esc(v)}</button>`).join('')}<button class="li" data-v="">(vymazať)</button></div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-v]').forEach((x) => (x.onclick = () => {
      snapshot();
      const k = key(cur.r, cur.c);
      sh().cells[k] = { ...(sh().cells[k] ?? {}), v: x.dataset.v! };
      changed(); render(); updateBar(); closeSheet();
    })),
  );
}
function freezeMenu() {
  openSheet('Ukotviť priečky', `<div class="lst">
    <button class="li" data-f="0,0">Zrušiť ukotvenie</button><button class="li" data-f="1,0">Ukotviť horný riadok</button><button class="li" data-f="0,1">Ukotviť prvý stĺpec</button>
    <button class="li" data-f="cur">Ukotviť nad a vľavo od ${addr(cur.r, cur.c)}</button></div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-f]').forEach((x) => (x.onclick = () => {
      snapshot();
      const f = x.dataset.f!;
      sh().freeze = f === 'cur' ? { r: cur.r, c: cur.c } : { r: +f.split(',')[0], c: +f.split(',')[1] };
      changed(false); render(); closeSheet(); renderBodyState();
    })),
  );
}
function dedupe() {
  let g = norm(sel);
  const u = usedBounds(sh());
  if (g.r1 === g.r2) { toast('Označ oblasť, v ktorej chceš odstrániť duplicity'); return; }
  if (g.r2 - g.r1 > 500) g = { ...g, r2: u.r };
  snapshot();
  const s = sh();
  const seen = new Set<string>();
  const rows: (Cell | undefined)[][] = [];
  let removed = 0;
  for (let r = g.r1; r <= g.r2; r++) {
    const sig = Array.from({ length: g.c2 - g.c1 + 1 }, (_, j) => calc.display(wb.active, r, g.c1 + j)).join('\u0001');
    if (seen.has(sig) && sig.replace(/\u0001/g, '')) { removed++; continue; }
    seen.add(sig);
    rows.push(Array.from({ length: g.c2 - g.c1 + 1 }, (_, j) => s.cells[key(r, g.c1 + j)]));
  }
  for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) delete s.cells[key(r, c)];
  rows.forEach((row, i) => row.forEach((cell, j) => { if (cell) s.cells[key(g.r1 + i, g.c1 + j)] = cell; }));
  changed(); render();
  toast(removed ? `Odstránené duplicity: ${removed}` : 'Nenašli sa žiadne duplicity');
}
function addChart(type: ChartDef['type']) {
  let g = norm(sel);
  if (g.r1 === g.r2 && g.c1 === g.c2) {
    // automaticky súvislá oblasť okolo bunky
    const s = sh();
    let r1 = cur.r, r2 = cur.r, c1 = cur.c, c2 = cur.c;
    while (r1 > 0 && s.cells[key(r1 - 1, cur.c)]?.v) r1--;
    while (s.cells[key(r2 + 1, cur.c)]?.v) r2++;
    while (c1 > 0 && s.cells[key(r1, c1 - 1)]?.v) c1--;
    while (s.cells[key(r1, c2 + 1)]?.v) c2++;
    g = { r1, r2, c1, c2 };
    if (r1 === r2) return toast('Najprv označ údaje pre graf (potiahni krúžok výberu)');
  }
  if (g.r2 - g.r1 > 500) g = { ...g, r2: usedBounds(sh()).r };
  snapshot();
  const def: ChartDef = { id: uid(), type, range: g, r: g.r2 + 2, c: g.c1, w: Math.min(340, sc.clientWidth / zoom - 60), h: 220, title: '' };
  sh().charts.push(def);
  selChart = def.id;
  changed(false);
  render();
  setTimeout(() => { const r = rowY[def.r] + HDR_H; sc.scrollTop = Math.max(0, (r - 80) * zoom); }, 50);
  toast('Graf vložený – ťukni naň a potiahni ho alebo zmeň veľkosť');
}
function chartMenu(id: string) {
  const d = sh().charts.find((c) => c.id === id);
  if (!d) return;
  openSheet('Graf', `<div class="row2"><div><label>Nadpis grafu</label><input class="inp" id="ct" value="${esc(d.title)}"></div></div>
    <div class="sec">Typ grafu</div><div class="ctypes">${[['bar', 'chart', 'Stĺpcový'], ['line', 'line', 'Čiarový'], ['pie', 'pie', 'Koláčový'], ['area', 'area', 'Plošný'], ['scatter', 'scatter', 'Bodový'], ['combo', 'combo', 'Kombinovaný'], ['doughnut', 'donut', 'Prstencový']].map(([k, ic, l]) => `<button data-t="${k}" style="${d.type === k ? 'border:2px solid var(--acc);background:var(--accs)' : ''}">${I(ic, 22, 1.8)}${l}</button>`).join('')}</div>
    <div class="empty">Údaje: ${rngAddr(d.range)}</div><div class="foot"><button class="btn" data-x="del" style="color:#D84343">Odstrániť graf</button></div>`, (b) => {
    b.querySelectorAll<HTMLElement>('[data-t]').forEach((x) => (x.onclick = () => { d.type = x.dataset.t as any; b.querySelectorAll<HTMLElement>('[data-t]').forEach((y) => (y.style.cssText = y === x ? 'border:2px solid var(--acc);background:var(--accs)' : '')); render(); }));
    (b.querySelector('[data-x=del]') as HTMLElement).onclick = () => { snapshot(); sh().charts = sh().charts.filter((c) => c.id !== id); selChart = null; closeSheet(); changed(false); render(); };
    sheetDone = () => { d.title = (b.querySelector('#ct') as HTMLInputElement).value; changed(false); render(); };
  });
}
$('#cells').addEventListener('dblclick', (e) => { const el = (e.target as HTMLElement).closest('.chart') as HTMLElement; if (el) chartMenu(el.dataset.id!); });
function contextMenu() {
  if (selChart) return chartMenu(selChart);
  const items: [string, string, string][] = [
    ['cut', 'cut', 'Vystrihnúť'], ['copy', 'copy', 'Kopírovať'], ['paste', 'paste', 'Prilepiť'], ['pasteValues', 'paste', 'Prilepiť iba hodnoty'],
    ['clearContent', 'eraser', 'Vymazať obsah'], ['fillDown', 'chev', 'Vyplniť nadol'], ['fillRight', 'chev', 'Vyplniť doprava'],
    ['rowAbove', 'rowAdd', 'Vložiť riadok nad'], ['colLeft', 'colAdd', 'Vložiť stĺpec vľavo'], ['delRow', 'rowDel', 'Odstrániť riadok'], ['delCol', 'colDel', 'Odstrániť stĺpec'],
    ['note', 'comment', 'Komentár'], ['link', 'link', 'Odkaz'], ['formatCells', 'cf', 'Formát buniek…'],
    ['hideRow', 'eyeOff', 'Skryť riadky'], ['hideCol', 'eyeOff', 'Skryť stĺpce'],
    ...(Object.keys(sh().hideR ?? {}).length || Object.keys(sh().hideC ?? {}).length ? ([['unhide', 'eye', 'Zobraziť skryté riadky a stĺpce']] as [string, string, string][]) : []),
    ...(sh().cells[key(cur.r, cur.c)]?.link ? ([['openLink', 'link', 'Otvoriť odkaz']] as [string, string, string][]) : []),
  ];
  openSheet(rngAddr(norm(sel)), `<div class="lst">${items.map(([a, ic, l]) => `<button class="li" data-ca="${a}">${I(ic, 20)} ${l}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-ca]').forEach((x) => (x.onclick = () => { closeSheet(); act(x.dataset.ca!, x); })));
}
function formatCellsDialog() {
  openSheet('Formát buniek', `<div class="lst">
    <button class="li" data-f="num">${I('hash', 20)} Číslo (mena, percentá, dátum…)</button>
    <button class="li" data-f="font">${I('text', 20)} Písmo</button>
    <button class="li" data-f="fill">${I('fill', 20)} Výplň bunky</button>
    <button class="li" data-f="color">${I('pal', 20)} Farba písma</button>
    <button class="li" data-f="border">${I('bord', 20)} Ohraničenie</button>
    <button class="li" data-f="align">${I('ac', 20)} Zarovnanie</button></div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-f]').forEach((x) => (x.onclick = () => {
      const f = x.dataset.f;
      closeSheet();
      setTimeout(() => (f === 'num' ? numFmtDialog() : f === 'font' ? fontPick() : f === 'fill' ? act('fillColor', x) : f === 'color' ? act('textColor', x) : f === 'border' ? bordersMenu() : alignDialog()), 260);
    })),
  );
}
function alignDialog() {
  const s = curStyle();
  openSheet('Zarovnanie', `<div class="sec">Vodorovne</div><div class="seg">${[['left', 'Vľavo'], ['center', 'Na stred'], ['right', 'Vpravo']].map(([k, l]) => `<button data-h="${k}" class="${s.ha === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="sec">Zvisle</div><div class="seg">${[['top', 'Hore'], ['middle', 'Na stred'], ['bottom', 'Dole']].map(([k, l]) => `<button data-v="${k}" class="${(s.va ?? 'middle') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <button class="tgl" data-w="1"><span>${I('wrap', 18)} Zalomiť text</span><span class="tog ${s.wrap ? 'on' : ''}"></span></button>`, (b) => {
    b.querySelectorAll<HTMLElement>('[data-h]').forEach((x) => (x.onclick = () => { styleSel({ ha: x.dataset.h as any }); b.querySelectorAll('[data-h]').forEach((y) => y.classList.toggle('on', y === x)); }));
    b.querySelectorAll<HTMLElement>('[data-v]').forEach((x) => (x.onclick = () => { styleSel({ va: x.dataset.v as any }); b.querySelectorAll('[data-v]').forEach((y) => y.classList.toggle('on', y === x)); }));
    (b.querySelector('[data-w]') as HTMLElement).onclick = (e) => { const t = (e.currentTarget as HTMLElement).querySelector('.tog')!; t.classList.toggle('on'); styleSel({ wrap: t.classList.contains('on') || undefined }); };
  });
}
function fontPick() {
  const cur0 = curStyle().font ?? 'Calibri';
  openSheet('Písmo', `<div class="lst">${FONTS.map((f) => `<button class="fli ${f === cur0 ? 'on' : ''}" data-f="${f}"><span style="font-family:'${f}'">${f}</span><small style="font-family:'${f}'">Príliš žluťoučký kôň</small></button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-f]').forEach((x) => (x.onclick = () => { styleSel({ font: x.dataset.f === 'Calibri' ? undefined : x.dataset.f }); closeSheet(); renderBodyState(); })));
}
function sizePick() {
  const c0 = curStyle().size ?? 11;
  openSheet('Veľkosť písma', `<div class="sizes">${SIZES.map((s) => `<button data-s="${s}" class="${s === c0 ? 'on' : ''}">${s}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-s]').forEach((x) => (x.onclick = () => {
      const v = +x.dataset.s!;
      styleSel({ size: v === 11 ? undefined : v });
      const g = norm(sel);
      const need = Math.round(v * 1.33 * 1.5 + 6);
      if (need > DEF_H) for (let r = g.r1; r <= Math.min(g.r2, g.r1 + 200); r++) sh().rowH[r] = Math.max(sh().rowH[r] ?? DEF_H, need);
      changed(false); render(); closeSheet(); renderBodyState();
    })));
}
function dimDialog(axis: 'col' | 'row') {
  const g = norm(sel);
  const curV = axis === 'col' ? colW(cur.c) : rowH(cur.r);
  openSheet(axis === 'col' ? 'Šírka stĺpca' : 'Výška riadka', `<div class="sizes">${(axis === 'col' ? [50, 70, 90, 120, 160, 220, 300] : [20, 28, 36, 48, 64, 90]).map((s) => `<button data-s="${s}" class="${s === curV ? 'on' : ''}">${s}</button>`).join('')}</div>
    ${axis === 'col' ? '<div class="foot"><button class="btn p" data-auto="1">Prispôsobiť obsahu</button></div>' : ''}`, (b) => {
    b.querySelectorAll<HTMLElement>('[data-s]').forEach((x) => (x.onclick = () => {
      snapshot();
      if (axis === 'col') for (let c = g.c1; c <= Math.min(g.c2, maxC - 1); c++) sh().colW[c] = +x.dataset.s!;
      else for (let r = g.r1; r <= Math.min(g.r2, g.r1 + 500); r++) sh().rowH[r] = +x.dataset.s!;
      changed(false); render(); closeSheet();
    }));
    const au = b.querySelector('[data-auto]') as HTMLElement;
    if (au) au.onclick = () => {
      snapshot();
      const ctx = document.createElement('canvas').getContext('2d')!;
      const u = usedBounds(sh());
      for (let c = g.c1; c <= Math.min(g.c2, u.c); c++) {
        let w = 40;
        for (let r = 0; r <= u.r; r++) { const st = sh().cells[key(r, c)]?.s; ctx.font = `${st?.b ? 'bold ' : ''}${(st?.size ?? 11) * 1.333}px Calibri`; w = Math.max(w, ctx.measureText(calc.display(wb.active, r, c)).width + 16); }
        sh().colW[c] = Math.min(400, Math.ceil(w));
      }
      changed(false); render(); closeSheet();
    };
  });
}
const SYMS = '€ $ £ ° ² ³ ½ ¼ ¾ ± × ÷ ≈ ≠ ≤ ≥ ∞ √ ‰ % § © ® ™ • – — … → ← ↑ ↓ ✓ ✗ ★ ☐ ☑ Ø Ω μ π Σ Δ m² m³'.split(' ');

// ---------------- nájsť a nahradiť ----------------
let hits: { r: number; c: number }[] = [], hitI = 0;
function doFind() {
  const q = $<HTMLInputElement>('#fq').value.toLowerCase();
  hits = [];
  if (q) {
    const s = sh();
    for (const k of Object.keys(s.cells).sort((a, b) => { const [r1, c1] = a.split(',').map(Number); const [r2, c2] = b.split(',').map(Number); return r1 - r2 || c1 - c2; })) {
      const [r, c] = k.split(',').map(Number);
      if (calc.display(wb.active, r, c).toLowerCase().includes(q) || (s.cells[k].v ?? '').toLowerCase().includes(q)) hits.push({ r, c });
    }
  }
  hitI = 0;
  goHit();
}
function goHit() {
  $('#fcount').textContent = $<HTMLInputElement>('#fq').value ? (hits.length ? `${hitI + 1} z ${hits.length}` : '0') : '';
  const h = hits[hitI];
  if (!h) return;
  cur = h;
  sel = { r1: h.r, c1: h.c, r2: h.r, c2: h.c };
  ensureVisible();
  render();
  updateBar();
}
$<HTMLInputElement>('#fq').oninput = doFind;
function replace(all: boolean) {
  const q = $<HTMLInputElement>('#fq').value, rep = $<HTMLInputElement>('#fr').value;
  if (!q || !hits.length) return;
  snapshot();
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const list = all ? hits : [hits[hitI]];
  for (const h of list) { const cell = sh().cells[key(h.r, h.c)]; if (cell?.v) cell.v = cell.v.replace(re, rep); }
  changed();
  doFind();
  if (all) toast(`Nahradené: ${list.length}×`);
}

// ---------------- export ----------------
function exportMenu() {
  openSheet('Uložiť a zdieľať', `<div class="lst">
    <button class="li" data-e="xlsx"><span style="width:38px;height:38px;border-radius:10px;background:#1D8A4C;color:#fff;display:grid;place-items:center;font-weight:900;font-size:11px">XLSX</span><span>Tabuľka Excel (.xlsx)<small>otvoríš v Exceli, Google Sheets…</small></span></button>
    <button class="li" data-e="pdf"><span style="width:38px;height:38px;border-radius:10px;background:#E5484D;color:#fff;display:grid;place-items:center;font-weight:900;font-size:12px">PDF</span><span>PDF<small>aktuálny hárok na tlač</small></span></button>
    ${wb.sheets.length > 1 ? `<button class="li" data-e="pdfAll"><span style="width:38px;height:38px;border-radius:10px;background:#E5484D;color:#fff;display:grid;place-items:center;font-weight:900;font-size:12px">PDF</span><span>PDF – všetky hárky<small>celá tabuľka na tlač</small></span></button>` : ''}
    <button class="li" data-e="csv"><span style="width:38px;height:38px;border-radius:10px;background:#4B5058;color:#fff;display:grid;place-items:center;font-weight:900;font-size:11px">CSV</span><span>CSV<small>aktuálny hárok ako text</small></span></button>
    <button class="li" data-e="print"><span style="width:38px;height:38px;border-radius:10px;background:var(--soft);display:grid;place-items:center">${I('print', 20)}</span><span>Tlačiť</span></button></div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-e]').forEach((x) => (x.onclick = () => { closeSheet(); doExport(x.dataset.e!); })));
}
/** Tlačová podoba hárkov – prispôsobená šírke strany, bez skrytých riadkov a stĺpcov. */
function sheetHtml(which: 'active' | 'all' = 'active') {
  const keep = wb.active;
  const list = which === 'all' ? wb.sheets.map((_, i) => i).filter((i) => Object.keys(wb.sheets[i].cells).length > 0) : [keep];
  let land = false;
  const parts: string[] = [];
  for (const si of list) {
    wb.active = si;
    rebuildDims();
    const s = sh();
    const u = usedBounds(s);
    const cols = Array.from({ length: u.c + 1 }, (_, c) => c).filter((c) => colW(c) > 0);
    const total = cols.reduce((a, c) => a + colW(c), 0);
    if (total > 700) land = true;
    let h = '<table style="border-collapse:collapse;font:11pt Calibri,Carlito,sans-serif;table-layout:fixed">';
    h += '<colgroup>' + cols.map((c) => `<col style="width:${colW(c)}px">`).join('') + '</colgroup>';
    for (let r = 0; r <= u.r; r++) {
      if (!rowH(r)) continue;
      h += `<tr style="height:${rowH(r)}px">`;
      for (const c of cols) {
        const m = mergeAt(r, c);
        if (m && (m.r !== r || m.c !== c)) continue;
        const cell = s.cells[key(r, c)];
        const v = calc.value(si, r, c);
        const st = cell?.s;
        const cf = v !== null || s.cf.length ? cfFor(r, c, v) : {};
        const al = st?.ha ?? (typeof v === 'number' ? 'right' : 'left');
        const bw = st?.bd?.thick ? 2 : 1;
        const css = cellStyle(st).replace(/box-shadow:[^;]*;/, '') + `text-align:${al};padding:2px 5px;overflow:hidden;border:${s.grid ? '1px solid #D0D4DA' : '0'};${cf.fill ? `background:${cf.fill};` : ''}${st?.bd ? `${st.bd.t ? `border-top:${bw}px solid #555;` : ''}${st.bd.b ? `border-bottom:${bw}px solid #555;` : ''}${st.bd.l ? `border-left:${bw}px solid #555;` : ''}${st.bd.r ? `border-right:${bw}px solid #555;` : ''}` : ''}${st?.wrap ? '' : 'white-space:nowrap;'}${cell?.link && !st?.color ? 'color:#0563C1;text-decoration:underline;' : ''}`;
        const span = m ? cols.filter((x) => x >= m.c && x < m.c + m.cs).length : 1;
        h += `<td${m ? ` rowspan="${m.rs}" colspan="${span}"` : ''} style="${css}">${v === null ? '' : esc(formatValue(v, st))}</td>`;
      }
      h += '</tr>';
    }
    h += '</table>';
    for (const d of s.charts) {
      const img = chartImage(si, d);
      if (img) h += `<div style="margin-top:14px;break-inside:avoid"><img src="${img}" style="width:${d.w}px;height:${d.h}px;max-width:100%"></div>`;
    }
    parts.push(`<section data-w="${Math.max(total, ...s.charts.map((d) => d.w))}" style="break-after:page"><h3>${esc(name)} – ${esc(s.name)}</h3><div class="fit">${h}</div></section>`);
  }
  wb.active = keep;
  rebuildDims();
  // prispôsobenie šírke strany (A4, okraje 1,5 cm)
  const avail = land ? 1010 : 680;
  const body = parts.map((p) => {
    const w = +(p.match(/data-w="(\d+(?:\.\d+)?)"/)?.[1] ?? 0);
    const z = w > avail ? avail / w : 1;
    return p.replace('<div class="fit">', `<div class="fit" style="zoom:${z.toFixed(3)}">`);
  });
  return { html: `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:1.5cm}body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}h3{font:700 14pt Calibri,Carlito,sans-serif;margin:0 0 10px}section:last-child{break-after:auto}</style></head><body>${body.join('')}</body></html>`, land };
}
async function doExport(kind: string) {
  if (editing) commit();
  if (kind === 'xlsx') {
    toast('Pripravujem .xlsx…');
    try { post({ type: 'export', format: 'xlsx', name, b64: await toXlsx(wb, calc, chartImage) }); } catch (e: any) { toast('Chyba: ' + e.message); }
  } else if (kind === 'csv') {
    const s = sh();
    const u = usedBounds(s);
    const rows: string[] = [];
    for (let r = 0; r <= u.r; r++) rows.push(Array.from({ length: u.c + 1 }, (_, c) => { const t = calc.display(wb.active, r, c); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(';'));
    post({ type: 'export', format: 'csv', name: `${name} - ${s.name}`, text: '\ufeff' + rows.join('\r\n') });
  } else {
    const p = sheetHtml(kind === 'pdfAll' ? 'all' : 'active');
    post({ type: kind === 'print' ? 'print' : 'export', format: 'pdf', name, html: p.html, fonts: ['Calibri'], page: { size: 'A4', orientation: p.land ? 'landscape' : 'portrait' } });
  }
}

// ---------------- akcie ----------------
function act(a: string, el: HTMLElement) {
  const v = el.dataset.v ?? '';
  switch (a) {
    case 'back': if (editing) commit(); save(); return post({ type: 'back' });
    case 'rename': { askText('Premenovať', 'Názov tabuľky', name).then((n) => { if (n?.trim()) { name = n.trim(); post({ type: 'rename', name }); save(); } }); return; }
    case 'undo': if (!undoStack.length) return; redoStack.push(JSON.stringify(wb)); return restore(undoStack.pop()!);
    case 'redo': if (!redoStack.length) return; undoStack.push(JSON.stringify(wb)); return restore(redoStack.pop()!);
    case 'export': return exportMenu();
    case 'more':
      return openSheet(name, `<div class="lst"><button class="li" data-m="rename">${I('pencil', 20)} Premenovať</button><button class="li" data-m="find">${I('find', 20)} Nájsť a nahradiť</button><button class="li" data-m="print">${I('print', 20)} Tlačiť hárok</button><button class="li" data-m="sheet">${I('sheetAdd', 20)} Nový hárok</button></div>`, (b) =>
        b.querySelectorAll<HTMLElement>('[data-m]').forEach((x) => (x.onclick = () => { closeSheet(); const m = x.dataset.m; setTimeout(() => act(m === 'find' ? 'find' : m === 'print' ? 'printNow' : m === 'sheet' ? 'addSheet' : 'rename', x), 250); })));
    case 'printNow': return doExport('print');
    case 'shclose': return closeSheet();
    case 'collapse': document.body.classList.toggle('collapsed'); return renderTabs();
    case 'commit': commit(); return;
    case 'cancelEdit': return cancelEdit();
    case 'goto': { askText('Prejsť na bunku', 'Prejsť na bunku (napr. B12)', addr(cur.r, cur.c)).then((t) => { const g = t ? parseRange(t.trim().toUpperCase()) : null; if (g) { sel = g; cur = { r: g.r1, c: g.c1 }; rebuildDims(); ensureVisible(); render(); updateBar(); } }); return; }
    case 'selAll': sel = { r1: 0, c1: 0, r2: maxR - 1, c2: maxC - 1 }; return render();
    case 'fontPicker': return fontPick();
    case 'sizePicker': return sizePick();
    case 'bold': return toggleStyle('b');
    case 'italic': return toggleStyle('i');
    case 'underline': return toggleStyle('u');
    case 'strike': return toggleStyle('s');
    case 'fillColor': return pickColor('Výplň bunky', (c) => { styleSel({ fill: c ?? undefined }); renderBodyState(); });
    case 'textColor': return pickColor('Farba písma', (c) => { styleSel({ color: c ?? undefined }); renderBodyState(); }, 'Automatická');
    case 'alignL': styleSel({ ha: curStyle().ha === 'left' ? undefined : 'left' }); return renderBodyState();
    case 'alignC': styleSel({ ha: curStyle().ha === 'center' ? undefined : 'center' }); return renderBodyState();
    case 'alignR': styleSel({ ha: curStyle().ha === 'right' ? undefined : 'right' }); return renderBodyState();
    case 'wrap': return toggleStyle('wrap');
    case 'merge': return mergeToggle();
    case 'borders': return bordersMenu();
    case 'numFmt': return numFmtDialog();
    case 'fmtCur': styleSel({ nf: 'currency', dec: 2 }); return renderBodyState();
    case 'fmtPct': styleSel({ nf: 'percent', dec: 0 }); return renderBodyState();
    case 'fmtThousands': styleSel({ nf: 'number', th: true, dec: curStyle().dec ?? 0 }); return renderBodyState();
    case 'decMore': return styleSel((s) => ({ dec: Math.min(10, (s.dec ?? (s.nf === 'percent' ? 0 : s.nf ? 2 : 0)) + 1), nf: s.nf ?? 'number', th: s.th ?? false }));
    case 'decLess': return styleSel((s) => ({ dec: Math.max(0, (s.dec ?? 2) - 1), nf: s.nf ?? 'number', th: s.th ?? false }));
    case 'autosum': return autoSum();
    case 'sumMenu':
      return openSheet('Automatický súčet', `<div class="lst">${[['SUM', 'Súčet'], ['AVERAGE', 'Priemer'], ['COUNT', 'Počet čísel'], ['MAX', 'Maximum'], ['MIN', 'Minimum']].map(([f, l]) => `<button class="li" data-f="${f}">${l} <small>${f}</small></button>`).join('')}</div>`, (b) =>
        b.querySelectorAll<HTMLElement>('[data-f]').forEach((x) => (x.onclick = () => { closeSheet(); autoSum(x.dataset.f); })));
    case 'sortAZ': return sortSel(1);
    case 'sortZA': return sortSel(-1);
    case 'filter': {
      snapshot();
      const s = sh();
      if (s.filter) { s.filter = null; s.hidden = {}; toast('Filter vypnutý'); }
      else {
        let r = cur.r, c1 = cur.c, c2 = cur.c;
        const g = norm(sel);
        if (g.c2 > g.c1 && g.c2 - g.c1 < 200) { c1 = g.c1; c2 = g.c2; r = g.r1; }
        else { while (r > 0 && s.cells[key(r - 1, cur.c)]?.v) r--; while (c1 > 0 && s.cells[key(r, c1 - 1)]?.v) c1--; while (s.cells[key(r, c2 + 1)]?.v) c2++; }
        s.filter = { r, c1, c2, crit: {} };
        toast('Filter zapnutý – ťukni na ▾ v hlavičke stĺpca');
      }
      changed(false); render(); return renderBodyState();
    }
    case 'formatCells': return formatCellsDialog();
    case 'clearMenu':
      return openSheet('Vymazať', `<div class="lst"><button class="li" data-c="content">Vymazať obsah</button><button class="li" data-c="format">Vymazať formát</button><button class="li" data-c="all">Vymazať všetko</button></div>`, (b) =>
        b.querySelectorAll<HTMLElement>('[data-c]').forEach((x) => (x.onclick = () => { closeSheet(); clearSel(x.dataset.c as any); })));
    case 'clearContent': return clearSel('content');
    case 'hideRow': { snapshot(); const g = norm(sel); const s0 = sh(); s0.hideR ??= {}; for (let k = g.r1; k <= g.r2; k++) s0.hideR[k] = true; rebuildDims(); changed(false); return render(); }
    case 'hideCol': { snapshot(); const g = norm(sel); const s0 = sh(); s0.hideC ??= {}; for (let k = g.c1; k <= g.c2; k++) s0.hideC[k] = true; rebuildDims(); changed(false); return render(); }
    case 'unhide': { snapshot(); const s0 = sh(); s0.hideR = {}; s0.hideC = {}; rebuildDims(); changed(false); return render(); }
    case 'openLink': { const l = sh().cells[key(cur.r, cur.c)]?.link; if (l) post({ type: 'openUrl', url: l }); return; }
    case 'link': {
      return askText('Odkaz', 'Adresa (web, e-mail)', sh().cells[key(cur.r, cur.c)]?.link ?? 'https://').then((u) => {
        if (u === null) return;
        snapshot();
        const s0 = sh();
        const k = key(cur.r, cur.c);
        const c0 = (s0.cells[k] ??= {});
        const url = u.trim();
        if (!url || url === 'https://') delete c0.link;
        else {
          c0.link = /^(https?:|mailto:)/i.test(url) ? url : url.includes('@') ? 'mailto:' + url : 'https://' + url;
          if (!c0.v) c0.v = url;
        }
        changed(true);
        render();
      });
    }
    case 'rowAbove': return shiftCells('r', norm(sel).r1, 1);
    case 'rowBelow': return shiftCells('r', norm(sel).r2 + 1, 1);
    case 'colLeft': return shiftCells('c', norm(sel).c1, 1);
    case 'colRight': return shiftCells('c', norm(sel).c2 + 1, 1);
    case 'delRow': { const g = norm(sel); return shiftCells('r', g.r2 + 1, -(Math.min(g.r2, usedBounds(sh()).r + 1) - g.r1 + 1)); }
    case 'delCol': { const g = norm(sel); return shiftCells('c', g.c2 + 1, -(Math.min(g.c2, maxC - 1) - g.c1 + 1)); }
    case 'colWidth': return dimDialog('col');
    case 'rowHeight': return dimDialog('row');
    case 'cut': return copySel(true);
    case 'copy': return copySel(false);
    case 'paste': return paste(false);
    case 'pasteValues': return paste(true);
    case 'fillDown': return fill('down');
    case 'fillRight': return fill('right');
    case 'note': {
      const k = key(cur.r, cur.c);
      askText('Komentár', 'Komentár k bunke ' + addr(cur.r, cur.c), sh().cells[k]?.note ?? '').then((t) => {
        if (t === null) return;
        snapshot();
        const cell = sh().cells[k] ?? {};
        if (t.trim()) cell.note = t.trim(); else delete cell.note;
        sh().cells[k] = cell;
        changed(false); render();
      });
      return;
    }
    case 'chart': return addChart(v as any);
    case 'funcLib': return funcLibrary();
    case 'validation': return validationDialog();
    case 'insertDate': { snapshot(); const d = new Date(); const k = key(cur.r, cur.c); sh().cells[k] = { ...(sh().cells[k] ?? {}), v: `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`, s: { ...sh().cells[k]?.s, nf: 'date' } }; changed(); render(); return updateBar(); }
    case 'addSheet': { snapshot(); let n = wb.sheets.length + 1; while (wb.sheets.some((s) => s.name === `Hárok${n}`)) n++; wb.sheets.push(newSheet(`Hárok${n}`)); wb.active = wb.sheets.length - 1; sel = { r1: 0, c1: 0, r2: 0, c2: 0 }; cur = { r: 0, c: 0 }; charts.forEach((c) => c.destroy()); charts.clear(); $('#cells').querySelectorAll('.chart').forEach((x) => x.remove()); changed(false); renderSheets(); render(); return updateBar(); }
    case 'symbols':
      return openSheet('Symbol', `<div class="syms">${SYMS.map((s) => `<button data-s="${s}">${s}</button>`).join('')}</div>`, (b) =>
        b.querySelectorAll<HTMLElement>('[data-s]').forEach((x) => (x.onclick = () => { closeSheet(); if (editing) insertText(x.dataset.s!); else startEdit((sh().cells[key(cur.r, cur.c)]?.v ?? '') + x.dataset.s); })));
    case 'recalc': calc.invalidate(); render(); return toast('Prepočítané');
    case 'showFormulas': { const f = sh().cells[key(cur.r, cur.c)]?.v; return toast(f?.startsWith('=') ? f : 'Bunka neobsahuje vzorec'); }
    case 'dedupe': return dedupe();
    case 'condFmt': return condFmtDialog();
    case 'freezeMenu': return freezeMenu();
    case 'find': $('#findbar').classList.add('on'); return setTimeout(() => $<HTMLInputElement>('#fq').focus(), 50);
    case 'fprev': if (hits.length) { hitI = (hitI - 1 + hits.length) % hits.length; goHit(); } return;
    case 'fnext': if (hits.length) { hitI = (hitI + 1) % hits.length; goHit(); } return;
    case 'fclose': $('#findbar').classList.remove('on'); $<HTMLInputElement>('#fq').value = ''; hits = []; return;
    case 'frep': return replace(false);
    case 'frepall': return replace(true);
    case 'gridToggle': snapshot(); sh().grid = !sh().grid; changed(false); render(); return renderBody();
  }
}
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const tb = t.closest('[data-tab]') as HTMLElement;
  if (tb) {
    if (editing) commit();
    const same = tab === tb.dataset.tab && !document.body.classList.contains('collapsed');
    tab = tb.dataset.tab!;
    document.body.classList.toggle('collapsed', same);
    renderTabs();
    renderBody();
    return;
  }
  const el = t.closest('[data-a]') as HTMLElement;
  if (el && !el.closest('#shbody')) act(el.dataset.a!, el);
});
$('#ribbon').addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); });
// tlačidlá pod ťuknutím dlho držať → kontextové menu aj z pásu
window.addEventListener('resize', () => { if (editing) placeEditor(); render(); });

// ---------------- správy z appky ----------------
async function handle(m: any) {
  switch (m.type) {
    case 'load': {
      setLang(m.lang, '#cells');
      setFormulaLang(m.lang);
      name = m.name ?? name;
      if (m.wb) wb = m.wb;
      else if (m.xlsxB64) {
        try {
          wb = await fromXlsx(m.xlsxB64);
          if (xlsxWarning) setTimeout(() => toast(xlsxWarning), 800);
        } catch (e: any) {
          // súbor sa nedá prečítať – žiadna prázdna tabuľka, ktorá by ho mohla prepísať
          post({ type: 'openFailed', message: 'Súbor sa nepodarilo otvoriť: ' + e.message });
          return;
        }
      }
      else if (m.csv) wb = csvToWb(m.csv);
      else {
        wb = template(m.template ?? 'blank');
        if (m.lang && m.lang !== 'sk') localizeTemplate(wb);
      }
      for (const s of wb.sheets) Object.assign(s, { ...newSheet(s.name), ...s });
      calc = new Calc(wb);
      loaded = true;
      rebuildDims();
      renderTabs();
      renderBody();
      renderSheets();
      render();
      updateBar();
      updateUndo();
      save();
      if (m.then === 'pdf') setTimeout(() => doExport('pdf'), 700);
      break;
    }
    case 'saveNow': save(); break;
  }
}
/** Šablóna novej tabuľky v angličtine – preloží texty buniek a názvy hárkov (vzorce nechá). */
function localizeTemplate(w: Workbook) {
  for (const s of w.sheets) {
    s.name = trUi(s.name);
    for (const k in s.cells) {
      const c = s.cells[k];
      if (c && typeof c.v === 'string' && c.v && !c.v.startsWith('=')) c.v = trUi(c.v);
    }
  }
}
function csvToWb(text: string): Workbook {
  const s = newSheet('Hárok1');
  const t = text.replace(/^\ufeff/, '');
  // oddeľovač podľa prvého riadku (mimo úvodzoviek): ; , alebo tabulátor
  const first = t.split(/\r?\n/)[0].replace(/"[^"]*"/g, '');
  const cnt = (ch: string) => first.split(ch).length - 1;
  const sep = [';', '\t', ','].sort((a, b) => cnt(b) - cnt(a))[0];
  const en = sep !== ';';
  let row: string[] = [], cell = '', q = false, r = 0;
  const put = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    put();
    row.forEach((v0, c) => {
      let v = v0;
      // anglické čísla „1,234.56“ alebo „12.5“ → slovenský zápis
      if (en && /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, '').replace('.', ',');
      else if (en && /^-?\d+\.\d+$/.test(v)) v = v.replace('.', ',');
      if (v !== '') s.cells[key(r, c)] = { v };
    });
    row = [];
    r++;
  };
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') { cell += '"'; i++; }
        else q = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === sep) put();
    else if (ch === '\r') { /* nič */ }
    else if (ch === '\n') endRow();
    else cell += ch;
  }
  if (cell !== '' || row.length) endRow();
  for (let c = 0; c < 30; c++) {
    let mx = 0;
    for (let rr = 0; rr < Math.min(r, 200); rr++) mx = Math.max(mx, (s.cells[key(rr, c)]?.v ?? '').length);
    if (mx > 10) s.colW[c] = Math.min(320, mx * 8 + 16);
  }
  return { sheets: [s], active: 0 };
}
(window as any).__skenko = handle;
window.addEventListener('message', (e: any) => { try { handle(typeof e.data === 'string' ? JSON.parse(e.data) : e.data); } catch {} });
document.addEventListener('message', (e: any) => { try { handle(JSON.parse(e.data)); } catch {} });
renderKeys();
post({ type: 'ready' });
if (!RN) handle({ type: 'load', name: 'Výkaz výmer – zateplenie Novák', template: 'vymer' });
