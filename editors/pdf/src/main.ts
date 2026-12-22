import { setLang } from '../../shared/i18n';
import './style.css';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?raw';
import { BlendMode, LineCapStyle, PDFCheckBox, PDFDocument, PDFDropdown, PDFFont, PDFRadioGroup, PDFHexString, PDFName, PDFTextField, StandardFonts, degrees, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { I } from './icons';

// ---------- pdf.js worker (vložený do jedného súboru) ----------
try {
  const url = URL.createObjectURL(new Blob([workerSrc], { type: 'text/javascript' }));
  pdfjs.GlobalWorkerOptions.workerSrc = url;
  pdfjs.GlobalWorkerOptions.workerPort = new Worker(url, { type: 'module' });
} catch {}

// ---------- typy ----------
type Kind = 'hl' | 'ink' | 'text' | 'img' | 'note';
type Ann = {
  id: string;
  page: number;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  pts?: [number, number][];
  width?: number;
  text?: string;
  size?: number;
  bold?: boolean;
  src?: string;
  note?: string;
};
type Tool = null | 'hl' | 'pen' | 'text' | 'sign' | 'note' | 'img';
type PageV = { el: HTMLDivElement; ov: HTMLDivElement; canvas: HTMLCanvasElement; svg: SVGSVGElement; vp1: any; scale: number; rendered: number; task?: any };
type Field = { name: string; page: number; type: 'text' | 'check' | 'choice' | 'radio'; value?: string; rect: number[]; opts?: { v: string; d: string }[]; multiline?: boolean; size?: number };

const post = (m: any) => {
  const s = JSON.stringify(m);
  const w = window as any;
  if (w.ReactNativeWebView) w.ReactNativeWebView.postMessage(s);
  else console.log('[post]', s.slice(0, 200));
};

// ---------- stav ----------
let pdf: any = null;
let bytes: Uint8Array | null = null;
let name = 'Dokument';
let fontBase = './';
let pages: PageV[] = [];
let anns: Ann[] = [];
let fields: Field[] = [];
let notes: { page: number; r: number[]; text: string }[] = [];
let formVals: Record<string, string | boolean> = {};
let tool: Tool = null;
let sel: string | null = null;
let zoom = 1;
let dirty = false;
const undoStack: string[] = [];
const redoStack: string[] = [];
const C = {
  hl: ['#FFE14D', '#8EF0A6', '#8CC8FF', '#FFA1C4'],
  pen: ['#111111', '#1F52C7', '#D8363A', '#1D8A4C'],
  text: ['#111111', '#1F52C7', '#D8363A', '#1D8A4C'],
};
const prefs = { hl: C.hl[0], pen: C.pen[1], penW: 2.2, text: C.text[0], textSize: 13 };
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('skenko-pdf-prefs') || '{}'));
} catch {}
const savePrefs = () => {
  try {
    localStorage.setItem('skenko-pdf-prefs', JSON.stringify(prefs));
  } catch {}
};
const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- UI ----------
const app = document.getElementById('app')!;
app.innerHTML = `
<div id="top">
  <button class="ib" id="bBack">${I('back', 24, 2.2)}</button>
  <div id="title"><b id="tName">Dokument</b><small id="tSub">Načítavam…</small></div>
  <button class="ib dis" id="bUndo">${I('undo', 21, 2.1)}</button>
  <button class="ib share" id="bShare">${I('share', 19, 2.2)}</button>
  <button class="ib" id="bMore">${I('more', 21, 2.2)}</button>
</div>
<div id="scroll"><div id="banner"></div><div id="pages"></div></div>
<div id="bottom"><div id="pal"></div><div id="bar"></div></div>
<div id="selbar"></div>
<div id="hint"></div>
<div class="modal" id="mSign"><div class="sheet"><div class="grab"></div><h3>Podpis</h3>
  <div class="sigs" id="sigList"></div>
  <canvas id="pad"></canvas>
  <div class="row"><div class="inkc" id="sigInk"></div><div style="flex:1"></div><button class="btn" id="padClear" style="flex:none;padding:0 16px">Vymazať</button></div>
  <div class="row"><button class="btn" id="padCancel">Zrušiť</button><button class="btn p" id="padOk">Vložiť podpis</button></div></div></div>
<div class="modal" id="mNote"><div class="sheet"><div class="grab"></div><h3>Poznámka</h3>
  <textarea class="nt" id="noteTxt" placeholder="Napíš poznámku k tomuto miestu…"></textarea>
  <div class="row"><button class="btn" id="noteCancel">Zrušiť</button><button class="btn p" id="noteOk">Uložiť</button></div></div></div>
<div class="modal" id="mMenu"><div class="sheet menu"><div class="grab"></div><div id="menuItems"></div></div></div>
<div id="loading"><div class="spin"></div><div>Otváram PDF…</div></div>`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scroller = $('scroll');
const pagesEl = $('pages');

function hint(t: string, ms = 2200) {
  const h = $('hint');
  h.textContent = t;
  h.classList.add('on');
  clearTimeout((hint as any)._t);
  (hint as any)._t = setTimeout(() => h.classList.remove('on'), ms);
}

function setSub() {
  const cur = currentPage() + 1;
  $('tSub').textContent = `${dirty ? 'Neuložené zmeny' : 'Uložené'} · strana ${cur} z ${pages.length}`;
}

// ---------- história ----------
function snap() {
  undoStack.push(JSON.stringify({ anns, formVals }));
  if (undoStack.length > 80) undoStack.shift();
  redoStack.length = 0;
  markDirty();
}
function markDirty() {
  dirty = true;
  $('bUndo').classList.toggle('dis', !undoStack.length);
  setSub();
}
function undo() {
  const s = undoStack.pop();
  if (!s) return;
  redoStack.push(JSON.stringify({ anns, formVals }));
  const o = JSON.parse(s);
  anns = o.anns;
  formVals = o.formVals;
  sel = null;
  drawAll();
  syncFields();
  $('bUndo').classList.toggle('dis', !undoStack.length);
  dirty = true;
  setSub();
}

// ---------- spodná lišta ----------
const TOOLS: { k: Tool; l: string; i: string }[] = [
  { k: 'hl', l: 'Zvýrazniť', i: 'hlx' },
  { k: 'text', l: 'Text', i: 'typeT' },
  { k: 'pen', l: 'Pero', i: 'pen2' },
  { k: 'sign', l: 'Podpis', i: 'sig' },
  { k: 'note', l: 'Poznámka', i: 'note' },
  { k: 'img', l: 'Obrázok', i: 'img' },
];
function renderBar() {
  $('bar').innerHTML =
    TOOLS.map((t) => `<button data-t="${t.k}" class="${tool === t.k ? 'on' : ''}"><span class="ic">${I(t.i, 21, 2)}</span>${t.l}</button>`).join('') +
    `<button data-t="pages"><span class="ic">${I('layers', 21, 2)}</span>Strany</button>`;
}
$('bar').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  if (!b) return;
  const t = b.dataset.t!;
  if (t === 'pages') return saveThen('pages');
  if (t === 'sign') return openSign();
  if (t === 'img') {
    setTool(null);
    post({ type: 'pickImage' });
    return;
  }
  setTool(tool === t ? null : (t as Tool));
});

function setTool(t: Tool) {
  tool = t;
  document.body.classList.toggle('tool', !!t && t !== 'sign' && t !== 'img');
  renderBar();
  renderPal();
  select(null);
  if (t === 'hl') hint('Potiahni prstom cez text, ktorý chceš zvýrazniť');
  else if (t === 'pen') hint('Kresli prstom · dvoma prstami posúvaš stránku');
  else if (t === 'text') hint('Ťukni tam, kam chceš písať');
  else if (t === 'note') hint('Ťukni na miesto, ku ktorému chceš pridať poznámku');
}

function renderPal() {
  const p = $('pal');
  let h = '';
  if (tool === 'hl') h = C.hl.map((c) => `<button class="dot ${prefs.hl === c ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('');
  else if (tool === 'pen')
    h =
      C.pen.map((c) => `<button class="dot ${prefs.pen === c ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('') +
      `<span class="sep"></span>` +
      [1.2, 2.2, 4].map((w) => `<button class="w ${prefs.penW === w ? 'on' : ''}" data-w="${w}"><i style="height:${w + 1}px"></i></button>`).join('');
  else if (tool === 'text')
    h =
      C.text.map((c) => `<button class="dot ${prefs.text === c ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('') +
      `<span class="sep"></span>` +
      [10, 13, 18].map((s) => `<button class="t ${prefs.textSize === s ? 'on' : ''}" data-s="${s}">${s === 10 ? 'Malé' : s === 13 ? 'Stredné' : 'Veľké'}</button>`).join('');
  p.innerHTML = h;
  p.style.display = h ? 'flex' : 'none';
}
$('pal').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  if (!b) return;
  if (b.dataset.c) {
    if (tool === 'hl') prefs.hl = b.dataset.c;
    if (tool === 'pen') prefs.pen = b.dataset.c;
    if (tool === 'text') prefs.text = b.dataset.c;
  }
  if (b.dataset.w) prefs.penW = +b.dataset.w;
  if (b.dataset.s) prefs.textSize = +b.dataset.s;
  savePrefs();
  renderPal();
});

// ---------- načítanie ----------
async function loadBytes(b: Uint8Array) {
  bytes = b;
  pdf = await pdfjs.getDocument({ data: b.slice(), isEvalSupported: false, disableFontFace: false }).promise;
  pages = [];
  pagesEl.innerHTML = '';
  for (let i = 0; i < pdf.numPages; i++) {
    const pg = await pdf.getPage(i + 1);
    const vp1 = pg.getViewport({ scale: 1 });
    const el = document.createElement('div');
    el.className = 'pg';
    el.dataset.i = String(i);
    const canvas = document.createElement('canvas');
    const ov = document.createElement('div');
    ov.className = 'ov';
    ov.dataset.i = String(i);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ink');
    const num = document.createElement('div');
    num.className = 'num';
    num.textContent = `${i + 1} / ${pdf.numPages}`;
    ov.appendChild(svg);
    el.append(canvas, ov, num);
    pagesEl.appendChild(el);
    pages.push({ el, ov, canvas, svg, vp1, scale: 1, rendered: 0 });
  }
  await loadFields();
  layout();
  $('loading').style.display = 'none';
  setSub();
}

function fitScale(p: PageV) {
  const avail = Math.min(scroller.clientWidth, 1400) - 24;
  return (avail / p.vp1.width) * zoom;
}

function layout() {
  for (const p of pages) {
    p.scale = fitScale(p);
    p.el.style.width = p.vp1.width * p.scale + 'px';
    p.el.style.height = p.vp1.height * p.scale + 'px';
  }
  pagesEl.style.alignItems = zoom > 1 ? 'flex-start' : 'center';
  pagesEl.style.paddingLeft = zoom > 1 ? '12px' : '0';
  pagesEl.style.paddingRight = zoom > 1 ? '12px' : '0';
  drawAll();
  placeFields();
  renderVisible();
}

const dpr = () => Math.min(window.devicePixelRatio || 1, 3);
async function renderPage(i: number) {
  const p = pages[i];
  const want = p.scale * dpr();
  if (p.rendered && Math.abs(p.rendered - want) < 0.01) return;
  try {
    p.task?.cancel();
  } catch {}
  const pg = await pdf.getPage(i + 1);
  const vp = pg.getViewport({ scale: Math.min(want, 4200 / p.vp1.width) });
  const c = document.createElement('canvas');
  c.width = Math.floor(vp.width);
  c.height = Math.floor(vp.height);
  const task = pg.render({ canvasContext: c.getContext('2d')!, viewport: vp, annotationMode: fields.length ? pdfjs.AnnotationMode.ENABLE_FORMS : pdfjs.AnnotationMode.ENABLE });
  p.task = task;
  try {
    await task.promise;
    p.canvas.replaceWith(c);
    p.canvas = c;
    p.rendered = want;
  } catch {}
}
function renderVisible() {
  const top = scroller.scrollTop - 600;
  const bot = scroller.scrollTop + scroller.clientHeight + 600;
  pages.forEach((p, i) => {
    const t = p.el.offsetTop;
    const b = t + p.el.offsetHeight;
    if (b > top && t < bot) renderPage(i);
    else if (p.rendered && (b < top - 2000 || t > bot + 2000)) {
      const c = document.createElement('canvas');
      p.canvas.replaceWith(c);
      p.canvas = c;
      p.rendered = 0;
    }
  });
}
let scrollT: any;
scroller.addEventListener(
  'scroll',
  () => {
    clearTimeout(scrollT);
    scrollT = setTimeout(renderVisible, 80);
    setSub();
    hideSelbar();
    if (sel) showSelbar();
  },
  { passive: true },
);
window.addEventListener('resize', () => pages.length && layout());

function currentPage() {
  const mid = scroller.scrollTop + scroller.clientHeight / 3;
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    if (p.el.offsetTop + p.el.offsetHeight > mid) return i;
  }
  return Math.max(0, pages.length - 1);
}

// ---------- formuláre ----------
async function loadFields() {
  fields = [];
  notes = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const pg = await pdf.getPage(i + 1);
    const list = await pg.getAnnotations({ intent: 'display' });
    for (const a of list) {
      if ((a.subtype === 'Text' || a.subtype === 'FreeText') && a.contentsObj?.str) {
        const rr = pages[i].vp1.convertToViewportRectangle(a.rect);
        notes.push({ page: i, r: [Math.min(rr[0], rr[2]) - 6, Math.min(rr[1], rr[3]) - 6, Math.max(rr[0], rr[2]) + 6, Math.max(rr[1], rr[3]) + 6], text: a.contentsObj.str });
      }
      if (a.subtype !== 'Widget' || !a.fieldName || a.readOnly || a.hidden) continue;
      const rect = pages[i].vp1.convertToViewportRectangle(a.rect);
      const r = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.abs(rect[2] - rect[0]), Math.abs(rect[3] - rect[1])];
      if (a.fieldType === 'Tx') {
        fields.push({ name: a.fieldName, page: i, type: 'text', rect: r, multiline: !!a.multiLine, size: a.textSize || 0 });
        if (formVals[a.fieldName] === undefined) formVals[a.fieldName] = a.fieldValue ?? '';
      } else if (a.fieldType === 'Btn' && a.checkBox) {
        fields.push({ name: a.fieldName, page: i, type: 'check', rect: r });
        if (formVals[a.fieldName] === undefined) formVals[a.fieldName] = !!a.fieldValue && a.fieldValue !== 'Off';
      } else if (a.fieldType === 'Btn' && a.radioButton) {
        fields.push({ name: a.fieldName, page: i, type: 'radio', rect: r, value: a.buttonValue });
        if (formVals[a.fieldName] === undefined) formVals[a.fieldName] = a.fieldValue && a.fieldValue !== 'Off' ? a.fieldValue : '';
      } else if (a.fieldType === 'Ch' && a.combo && Array.isArray(a.options)) {
        fields.push({ name: a.fieldName, page: i, type: 'choice', rect: r, opts: a.options.map((o: any) => ({ v: o.exportValue, d: o.displayValue })) });
        if (formVals[a.fieldName] === undefined) formVals[a.fieldName] = Array.isArray(a.fieldValue) ? a.fieldValue[0] ?? '' : a.fieldValue ?? '';
      }
    }
  }
  const b = $('banner');
  if (fields.length) {
    b.style.display = 'block';
    b.textContent = `Toto PDF je formulár (${fields.length} ${fields.length < 5 ? 'polia' : 'polí'}). Ťukni do modrých polí a vyplň ich.`;
  } else b.style.display = 'none';
}
function placeFields() {
  document.querySelectorAll('.fld').forEach((e) => e.remove());
  fields.forEach((f, k) => {
    const p = pages[f.page];
    const s = p.scale;
    let el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (f.type === 'radio') {
      const i = document.createElement('input');
      i.type = 'checkbox';
      i.style.borderRadius = '50%';
      i.checked = formVals[f.name] === f.value;
      i.onchange = () => {
        snap();
        formVals[f.name] = i.checked ? f.value ?? '' : '';
        syncFields();
      };
      (i as any)._radio = f.value;
      el = i;
    } else if (f.type === 'check') {
      const i = document.createElement('input');
      i.type = 'checkbox';
      i.checked = !!formVals[f.name];
      i.onchange = () => {
        snap();
        formVals[f.name] = i.checked;
        syncFields();
      };
      el = i;
    } else if (f.type === 'choice') {
      const sEl = document.createElement('select');
      sEl.innerHTML = `<option value=""></option>` + (f.opts ?? []).map((o) => `<option value="${o.v.replace(/"/g, '&quot;')}">${o.d}</option>`).join('');
      sEl.value = String(formVals[f.name] ?? '');
      sEl.onchange = () => {
        snap();
        formVals[f.name] = sEl.value;
        syncFields();
      };
      el = sEl;
    } else {
      const t = f.multiline ? document.createElement('textarea') : document.createElement('input');
      t.value = String(formVals[f.name] ?? '');
      let first = true;
      t.oninput = () => {
        if (first) snap();
        first = false;
        formVals[f.name] = t.value;
        markDirty();
        syncFields(t);
      };
      t.onblur = () => (first = true);
      el = t;
    }
    el.className = 'fld';
    el.dataset.f = f.name;
    el.dataset.k = String(k);
    Object.assign(el.style, {
      left: f.rect[0] * s + 'px',
      top: f.rect[1] * s + 'px',
      width: f.rect[2] * s + 'px',
      height: f.rect[3] * s + 'px',
      fontSize: Math.max(9, (f.size || Math.min(12, f.rect[3] * 0.7)) * s) + 'px',
    });
    p.ov.appendChild(el);
  });
}
function syncFields(except?: Element) {
  document.querySelectorAll<HTMLInputElement>('.fld').forEach((el) => {
    if (el === except) return;
    const v = formVals[el.dataset.f!];
    if ((el as any)._radio !== undefined) el.checked = v === (el as any)._radio;
    else if (el.type === 'checkbox') el.checked = !!v;
    else el.value = String(v ?? '');
  });
}

// ---------- kreslenie anotácií ----------
function drawAll() {
  pages.forEach((_, i) => drawPage(i));
  if (sel) showSelbar();
}
function drawPage(i: number) {
  const p = pages[i];
  const s = p.scale;
  p.ov.querySelectorAll('.ann').forEach((e) => {
    if (!(e as HTMLElement).isContentEditable || document.activeElement !== e) e.remove();
  });
  p.svg.innerHTML = '';
  p.svg.setAttribute('viewBox', `0 0 ${p.vp1.width} ${p.vp1.height}`);
  p.svg.setAttribute('width', String(p.vp1.width * s));
  p.svg.setAttribute('height', String(p.vp1.height * s));
  for (const a of anns.filter((a) => a.page === i)) {
    if (a.kind === 'ink') {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', inkPath(a.pts!));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', a.color);
      path.setAttribute('stroke-width', String(a.width));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      p.svg.appendChild(path);
      if (sel === a.id) {
        const b = document.createElement('div');
        b.className = 'ann sel';
        b.dataset.id = a.id;
        Object.assign(b.style, { left: a.x * s + 'px', top: a.y * s + 'px', width: a.w * s + 'px', height: a.h * s + 'px' });
        p.ov.appendChild(b);
      } else {
        const b = document.createElement('div');
        b.className = 'ann';
        b.dataset.id = a.id;
        Object.assign(b.style, { left: a.x * s + 'px', top: a.y * s + 'px', width: a.w * s + 'px', height: a.h * s + 'px' });
        p.ov.appendChild(b);
      }
      continue;
    }
    const existing = p.ov.querySelector(`.ann[data-id="${a.id}"]`) as HTMLElement | null;
    const e = existing ?? document.createElement('div');
    e.dataset.id = a.id;
    e.className = 'ann ' + (a.kind === 'hl' ? 'hl' : a.kind === 'text' ? 'tx' : a.kind === 'img' ? 'img' : 'nt') + (sel === a.id ? ' sel' : '');
    e.style.left = a.x * s + 'px';
    e.style.top = a.y * s + 'px';
    if (a.kind === 'hl') {
      Object.assign(e.style, { width: a.w * s + 'px', height: a.h * s + 'px', background: a.color, opacity: '0.45' });
    } else if (a.kind === 'text') {
      Object.assign(e.style, { color: a.color, fontSize: a.size! * s + 'px', fontWeight: a.bold ? '700' : '400', fontFamily: 'Carlito, Calibri, Roboto, sans-serif' });
      if (!existing) {
        e.textContent = a.text ?? '';
        e.contentEditable = 'false';
      }
    } else if (a.kind === 'img') {
      Object.assign(e.style, { width: a.w * s + 'px', height: a.h * s + 'px' });
      e.innerHTML = `<img src="${a.src}">` + (sel === a.id ? `<div class="handle"></div>` : '');
    } else if (a.kind === 'note') {
      e.innerHTML = I('note', 14, 2.4, '#6B4E00');
      Object.assign(e.style, { width: '22px', height: '22px' });
    }
    if (!existing) p.ov.appendChild(e);
  }
}
function inkPath(pts: [number, number][]) {
  if (!pts.length) return '';
  if (pts.length < 3) return `M${pts[0][0]} ${pts[0][1]}` + pts.slice(1).map((q) => `L${q[0]} ${q[1]}`).join('') + (pts.length === 1 ? 'l0.1 0' : '');
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let k = 1; k < pts.length - 1; k++) {
    const mx = (pts[k][0] + pts[k + 1][0]) / 2;
    const my = (pts[k][1] + pts[k + 1][1]) / 2;
    d += `Q${pts[k][0]} ${pts[k][1]} ${mx} ${my}`;
  }
  const l = pts[pts.length - 1];
  return d + `L${l[0]} ${l[1]}`;
}
function inkBounds(a: Ann) {
  const xs = a.pts!.map((q) => q[0]);
  const ys = a.pts!.map((q) => q[1]);
  const pad = (a.width ?? 2) / 2 + 2;
  a.x = Math.min(...xs) - pad;
  a.y = Math.min(...ys) - pad;
  a.w = Math.max(...xs) - a.x + pad;
  a.h = Math.max(...ys) - a.y + pad;
}

// ---------- výber ----------
function select(id: string | null) {
  const prev = sel;
  sel = id;
  if (prev && prev !== id) finishText(prev);
  pages.forEach((_, i) => drawPage(i));
  if (id) showSelbar();
  else hideSelbar();
}
function hideSelbar() {
  $('selbar').style.display = 'none';
}
function showSelbar() {
  const a = anns.find((x) => x.id === sel);
  if (!a) return hideSelbar();
  const p = pages[a.page];
  const r = p.el.getBoundingClientRect();
  const s = p.scale;
  const x = r.left + (a.x + (a.kind === 'note' ? 11 : a.w * 0.5)) * s;
  const y = r.top + a.y * s - 12;
  const b = $('selbar');
  let h = '';
  if (a.kind === 'text')
    h += `<button data-a="edit">${I('pencil', 16, 2.2, '#fff')}Upraviť</button><button data-a="smaller">A−</button><button data-a="bigger">A+</button><button data-a="bold">${I('bold', 16, 2.4, '#fff')}</button><button data-a="color"><span style="width:16px;height:16px;border-radius:8px;background:${a.color};border:2px solid #fff;display:inline-block"></span></button>`;
  if (a.kind === 'note') h += `<button data-a="edit">${I('pencil', 16, 2.2, '#fff')}Upraviť</button>`;
  if (a.kind === 'hl') h += `<button data-a="color"><span style="width:16px;height:16px;border-radius:8px;background:${a.color};display:inline-block"></span>Farba</button>`;
  h += `<button data-a="del">${I('trash', 16, 2.2, '#fff')}Zmazať</button>`;
  b.innerHTML = h;
  b.style.display = 'flex';
  const bw = b.offsetWidth;
  b.style.left = Math.max(bw / 2 + 6, Math.min(window.innerWidth - bw / 2 - 6, x)) + 'px';
  b.style.top = Math.max(118, y) + 'px';
}
$('selbar').addEventListener('pointerdown', (e) => e.preventDefault());
$('selbar').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  const a = anns.find((x) => x.id === sel);
  if (!btn || !a) return;
  const act = btn.dataset.a;
  if (act === 'del') {
    snap();
    anns = anns.filter((x) => x.id !== a.id);
    select(null);
    return;
  }
  if (act === 'edit') {
    if (a.kind === 'text') return editText(a);
    if (a.kind === 'note') return openNote(a);
  }
  snap();
  if (act === 'smaller') a.size = Math.max(6, (a.size ?? 13) - 2);
  if (act === 'bigger') a.size = Math.min(72, (a.size ?? 13) + 2);
  if (act === 'bold') a.bold = !a.bold;
  if (act === 'color') {
    const list = a.kind === 'hl' ? C.hl : C.text;
    a.color = list[(list.indexOf(a.color) + 1) % list.length];
  }
  if (a.kind === 'text') measureText(a);
  drawPage(a.page);
  showSelbar();
});

// ---------- text ----------
function measureText(a: Ann) {
  const c = document.createElement('canvas').getContext('2d')!;
  c.font = `${a.bold ? 700 : 400} ${a.size}px Carlito, Calibri, Roboto, sans-serif`;
  const lines = (a.text || ' ').split('\n');
  a.w = Math.max(10, ...lines.map((l) => c.measureText(l).width)) + 2;
  a.h = lines.length * a.size! * 1.2;
}
function editText(a: Ann) {
  const p = pages[a.page];
  const e = p.ov.querySelector(`.ann[data-id="${a.id}"]`) as HTMLElement | null;
  if (!e) return;
  hideSelbar();
  e.contentEditable = 'true';
  e.style.userSelect = 'text';
  e.focus();
  const r = document.createRange();
  r.selectNodeContents(e);
  r.collapse(false);
  const s = getSelection();
  s?.removeAllRanges();
  s?.addRange(r);
  let first = true;
  e.oninput = () => {
    if (first) snap();
    first = false;
    a.text = e.innerText.replace(/\n$/, '');
    measureText(a);
    markDirty();
  };
  e.onblur = () => finishText(a.id);
}
function finishText(id: string) {
  const a = anns.find((x) => x.id === id);
  if (!a || a.kind !== 'text') return;
  const e = pages[a.page]?.ov.querySelector(`.ann[data-id="${id}"]`) as HTMLElement | null;
  if (e) {
    a.text = e.innerText.replace(/\n$/, '');
    e.contentEditable = 'false';
  }
  if (!a.text?.trim()) {
    anns = anns.filter((x) => x.id !== id);
    if (sel === id) sel = null;
    drawPage(a.page);
    hideSelbar();
  } else measureText(a);
}

// ---------- dotyky na stránke ----------
let act: null | { mode: 'hl' | 'ink' | 'move' | 'resize'; a: Ann; p: number; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; moved: boolean; snapped: boolean } = null;
let touches = 0;

function pt(ev: PointerEvent, i: number): [number, number] {
  const p = pages[i];
  const r = p.el.getBoundingClientRect();
  return [(ev.clientX - r.left) / p.scale, (ev.clientY - r.top) / p.scale];
}

pagesEl.addEventListener('pointerdown', (ev) => {
  const t = ev.target as HTMLElement;
  if (t.classList.contains('fld')) return;
  const ov = t.closest('.ov') as HTMLElement | null;
  if (!ov || touches > 1) return;
  const i = +ov.dataset.i!;
  const [x, y] = pt(ev, i);
  const annEl = t.closest('.ann') as HTMLElement | null;
  if (annEl && annEl.isContentEditable) return;
  if (t.classList.contains('handle') && sel) {
    const a = anns.find((q) => q.id === sel)!;
    act = { mode: 'resize', a, p: i, sx: x, sy: y, ox: a.x, oy: a.y, ow: a.w, oh: a.h, moved: false, snapped: false };
    ov.setPointerCapture(ev.pointerId);
    ev.preventDefault();
    return;
  }
  const hit = annEl ? anns.find((q) => q.id === annEl.dataset.id) : hitTest(i, x, y);
  if (hit && (tool === null || hit.id === sel || hit.kind !== 'hl' || tool !== 'hl')) {
    if (sel !== hit.id) select(hit.id);
    act = { mode: 'move', a: hit, p: i, sx: x, sy: y, ox: hit.x, oy: hit.y, ow: hit.w, oh: hit.h, moved: false, snapped: false };
    ov.setPointerCapture(ev.pointerId);
    ev.preventDefault();
    return;
  }
  const nt = notes.find((n) => n.page === i && x >= n.r[0] && x <= n.r[2] && y >= n.r[1] && y <= n.r[3]);
  if (nt && (!tool || tool === 'note')) {
    hint('📝 ' + nt.text, 5000);
    return;
  }
  if (!tool) {
    if (sel) select(null);
    return;
  }
  ev.preventDefault();
  if (tool === 'hl') {
    const a: Ann = { id: uid(), page: i, kind: 'hl', x, y, w: 0, h: 0, color: prefs.hl };
    act = { mode: 'hl', a, p: i, sx: x, sy: y, ox: x, oy: y, ow: 0, oh: 0, moved: false, snapped: false };
    ov.setPointerCapture(ev.pointerId);
  } else if (tool === 'pen') {
    const a: Ann = { id: uid(), page: i, kind: 'ink', x, y, w: 0, h: 0, color: prefs.pen, width: prefs.penW, pts: [[x, y]] };
    act = { mode: 'ink', a, p: i, sx: x, sy: y, ox: x, oy: y, ow: 0, oh: 0, moved: false, snapped: false };
    ov.setPointerCapture(ev.pointerId);
  } else if (tool === 'text') {
    if (sel) select(null);
    snap();
    const a: Ann = { id: uid(), page: i, kind: 'text', x, y: y - prefs.textSize * 0.6, w: 10, h: prefs.textSize * 1.2, color: prefs.text, size: prefs.textSize, text: '' };
    anns.push(a);
    sel = a.id;
    drawPage(i);
    setTimeout(() => editText(a), 30);
  } else if (tool === 'note') {
    const a: Ann = { id: uid(), page: i, kind: 'note', x: x - 11, y: y - 11, w: 22, h: 22, color: '#FFD84D', note: '' };
    openNote(a, true);
  }
});

function hitTest(i: number, x: number, y: number) {
  const list = anns.filter((a) => a.page === i).reverse();
  for (const a of list) {
    const pad = a.kind === 'ink' ? 6 : 2;
    if (x >= a.x - pad && x <= a.x + a.w + pad && y >= a.y - pad && y <= a.y + a.h + pad) {
      if (a.kind === 'ink') {
        const near = a.pts!.some((q) => Math.hypot(q[0] - x, q[1] - y) < 10);
        if (!near) continue;
      }
      return a;
    }
  }
  return null;
}

pagesEl.addEventListener('pointermove', (ev) => {
  if (!act || touches > 1) return;
  const [x, y] = pt(ev, act.p);
  const a = act.a;
  const p = pages[act.p];
  const maxW = p.vp1.width;
  const maxH = p.vp1.height;
  if (act.mode === 'hl') {
    a.x = Math.max(0, Math.min(act.sx, x));
    a.w = Math.min(maxW, Math.max(act.sx, x)) - a.x;
    // výška riadku podľa ťahu; pri vodorovnom ťahu použijeme výšku riadku textu
    const dy = Math.abs(y - act.sy);
    if (dy < 9) {
      a.y = act.sy - 7;
      a.h = 14;
    } else {
      a.y = Math.max(0, Math.min(act.sy, y));
      a.h = Math.min(maxH, Math.max(act.sy, y)) - a.y;
    }
    if (!act.moved && a.w > 3) {
      act.moved = true;
      anns.push(a);
    }
    if (act.moved) drawPage(act.p);
  } else if (act.mode === 'ink') {
    const last = a.pts![a.pts!.length - 1];
    if (Math.hypot(last[0] - x, last[1] - y) < 0.8) return;
    a.pts!.push([x, y]);
    if (!act.moved) {
      act.moved = true;
      anns.push(a);
    }
    inkBounds(a);
    drawPage(act.p);
  } else if (act.mode === 'move') {
    const dx = x - act.sx;
    const dy = y - act.sy;
    if (!act.moved && Math.hypot(dx, dy) < 3) return;
    if (!act.snapped) {
      snap();
      act.snapped = true;
    }
    act.moved = true;
    hideSelbar();
    const nx = Math.max(-a.w * 0.5, Math.min(maxW - a.w * 0.5, act.ox + dx));
    const ny = Math.max(-a.h * 0.5, Math.min(maxH - a.h * 0.5, act.oy + dy));
    if (a.kind === 'ink') a.pts = a.pts!.map((q) => [q[0] + (nx - a.x), q[1] + (ny - a.y)]);
    a.x = nx;
    a.y = ny;
    drawPage(act.p);
  } else if (act.mode === 'resize') {
    if (!act.snapped) {
      snap();
      act.snapped = true;
    }
    act.moved = true;
    hideSelbar();
    const ratio = act.oh / act.ow;
    const w = Math.max(20, Math.min(maxW, act.ow + (x - act.sx)));
    a.w = w;
    a.h = w * ratio;
    drawPage(act.p);
  }
});

function endAct() {
  if (!act) return;
  const a = act.a;
  if ((act.mode === 'hl' || act.mode === 'ink') && act.moved) {
    anns = anns.filter((q) => q.id !== a.id);
    undoStack.push(JSON.stringify({ anns, formVals }));
    redoStack.length = 0;
    anns.push(a);
    if (act.mode === 'hl' && a.w < 6) anns = anns.filter((q) => q.id !== a.id);
    markDirty();
    drawPage(act.p);
  }
  if (act.mode === 'move' || act.mode === 'resize') {
    if (!act.moved && a.kind === 'note') openNote(a);
    showSelbar();
  }
  act = null;
}
pagesEl.addEventListener('pointerup', endAct);
pagesEl.addEventListener('pointercancel', () => {
  if (act && (act.mode === 'hl' || act.mode === 'ink')) {
    anns = anns.filter((q) => q.id !== act!.a.id);
    drawPage(act.p);
  }
  act = null;
});

// ---------- dva prsty: posun a priblíženie ----------
let pinch: null | { d: number; z: number; mx: number; my: number; sl: number; st: number } = null;
const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
scroller.addEventListener(
  'touchstart',
  (e) => {
    touches = e.touches.length;
    if (e.touches.length === 2) {
      if (act && (act.mode === 'hl' || act.mode === 'ink')) {
        anns = anns.filter((q) => q.id !== act!.a.id);
        drawPage(act.p);
      }
      act = null;
      const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      pinch = { d: dist(e.touches), z: zoom, mx, my, sl: scroller.scrollLeft, st: scroller.scrollTop };
      e.preventDefault();
    }
  },
  { passive: false },
);
scroller.addEventListener(
  'touchmove',
  (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const f = dist(e.touches) / pinch.d;
    const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    const z = Math.max(1, Math.min(4, pinch.z * f));
    pagesEl.style.transform = `scale(${z / zoom})`;
    pagesEl.style.transformOrigin = `${pinch.mx - scroller.getBoundingClientRect().left + scroller.scrollLeft}px ${pinch.my - scroller.getBoundingClientRect().top + scroller.scrollTop}px`;
    (pinch as any).z2 = z;
    scroller.scrollLeft = pinch.sl - (mx - pinch.mx);
    scroller.scrollTop = pinch.st - (my - pinch.my);
  },
  { passive: false },
);
scroller.addEventListener('touchend', (e) => {
  touches = e.touches.length;
  if (pinch && e.touches.length < 2) {
    const z2 = (pinch as any).z2 ?? zoom;
    const rect = scroller.getBoundingClientRect();
    const fx = (pinch.mx - rect.left + scroller.scrollLeft) / pagesEl.scrollWidth;
    const fy = (pinch.my - rect.top + scroller.scrollTop) / pagesEl.scrollHeight;
    pagesEl.style.transform = '';
    pinch = null;
    if (Math.abs(z2 - zoom) > 0.02) {
      zoom = z2 < 1.08 ? 1 : z2;
      layout();
      scroller.scrollLeft = fx * pagesEl.scrollWidth - (e.changedTouches[0]?.clientX ?? rect.width / 2) + rect.left;
      scroller.scrollTop = fy * pagesEl.scrollHeight - (e.changedTouches[0]?.clientY ?? rect.height / 2) + rect.top;
    }
  }
});

// ---------- poznámka ----------
let noteFor: { a: Ann; isNew: boolean } | null = null;
function openNote(a: Ann, isNew = false) {
  noteFor = { a, isNew };
  ($('noteTxt') as HTMLTextAreaElement).value = a.note ?? '';
  $('mNote').classList.add('on');
  setTimeout(() => $('noteTxt').focus(), 60);
}
$('noteCancel').onclick = () => {
  $('mNote').classList.remove('on');
  noteFor = null;
};
$('noteOk').onclick = () => {
  if (!noteFor) return;
  const v = ($('noteTxt') as HTMLTextAreaElement).value.trim();
  const { a, isNew } = noteFor;
  $('mNote').classList.remove('on');
  noteFor = null;
  if (!v) return;
  snap();
  a.note = v;
  if (isNew) anns.push(a);
  select(a.id);
};

// ---------- podpis ----------
const pad = $('pad') as HTMLCanvasElement;
let padInk = '#152A6B';
let padStrokes: [number, number][][] = [];
function sigs(): string[] {
  try {
    return JSON.parse(localStorage.getItem('skenko-sigs') || '[]');
  } catch {
    return [];
  }
}
function setSigs(l: string[]) {
  try {
    localStorage.setItem('skenko-sigs', JSON.stringify(l.slice(0, 4)));
  } catch {}
}
function renderSigList() {
  const l = sigs();
  $('sigList').innerHTML = l.map((s, k) => `<button class="s" data-k="${k}"><img src="${s}"><b data-del="${k}">×</b></button>`).join('');
  $('sigList').style.display = l.length ? 'flex' : 'none';
}
$('sigList').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.dataset.del) {
    const l = sigs();
    l.splice(+t.dataset.del, 1);
    setSigs(l);
    renderSigList();
    return;
  }
  const b = t.closest('.s') as HTMLElement | null;
  if (!b) return;
  $('mSign').classList.remove('on');
  placeImage(sigs()[+b.dataset.k!], true);
});
function renderInk() {
  $('sigInk').innerHTML = ['#111111', '#152A6B', '#1F52C7'].map((c) => `<button class="dot ${padInk === c ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('');
}
$('sigInk').addEventListener('click', (e) => {
  const c = ((e.target as HTMLElement).closest('button') as HTMLElement | null)?.dataset.c;
  if (c) {
    padInk = c;
    renderInk();
    drawPad();
  }
});
function openSign() {
  setTool(null);
  padStrokes = [];
  $('mSign').classList.add('on');
  renderSigList();
  renderInk();
  requestAnimationFrame(() => {
    const r = pad.getBoundingClientRect();
    pad.width = r.width * dpr();
    pad.height = r.height * dpr();
    drawPad();
  });
}
function drawPad() {
  const c = pad.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, pad.width, pad.height);
  c.setTransform(dpr(), 0, 0, dpr(), 0, 0);
  c.strokeStyle = '#C9CDD3';
  c.lineWidth = 1;
  c.beginPath();
  const h = pad.height / dpr();
  c.moveTo(24, h - 46);
  c.lineTo(pad.width / dpr() - 24, h - 46);
  c.stroke();
  c.strokeStyle = padInk;
  c.lineWidth = 2.6;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const s of padStrokes) {
    c.beginPath();
    s.forEach((q, k) => (k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
    if (s.length === 1) c.lineTo(s[0][0] + 0.1, s[0][1]);
    c.stroke();
  }
}
pad.addEventListener('pointerdown', (e) => {
  pad.setPointerCapture(e.pointerId);
  const r = pad.getBoundingClientRect();
  padStrokes.push([[e.clientX - r.left, e.clientY - r.top]]);
  drawPad();
});
pad.addEventListener('pointermove', (e) => {
  if (!pad.hasPointerCapture(e.pointerId)) return;
  const r = pad.getBoundingClientRect();
  padStrokes[padStrokes.length - 1].push([e.clientX - r.left, e.clientY - r.top]);
  drawPad();
});
$('padClear').onclick = () => {
  padStrokes = [];
  drawPad();
};
$('padCancel').onclick = () => $('mSign').classList.remove('on');
$('padOk').onclick = () => {
  if (!padStrokes.length) return hint('Najprv sa podpíš prstom do rámčeka');
  const all = padStrokes.flat();
  const x0 = Math.min(...all.map((q) => q[0])) - 6;
  const y0 = Math.min(...all.map((q) => q[1])) - 6;
  const x1 = Math.max(...all.map((q) => q[0])) + 6;
  const y1 = Math.max(...all.map((q) => q[1])) + 6;
  const k = 3;
  const c = document.createElement('canvas');
  c.width = Math.ceil((x1 - x0) * k);
  c.height = Math.ceil((y1 - y0) * k);
  const g = c.getContext('2d')!;
  g.scale(k, k);
  g.translate(-x0, -y0);
  g.strokeStyle = padInk;
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const s of padStrokes) {
    g.beginPath();
    s.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
    if (s.length === 1) g.lineTo(s[0][0] + 0.1, s[0][1]);
    g.stroke();
  }
  const url = c.toDataURL('image/png');
  setSigs([url, ...sigs().filter((x) => x !== url)]);
  $('mSign').classList.remove('on');
  placeImage(url, true);
};

function placeImage(src: string, isSig: boolean, natW?: number, natH?: number) {
  const im = new Image();
  im.onload = () => {
    const i = currentPage();
    const p = pages[i];
    const w0 = natW ?? im.naturalWidth;
    const h0 = natH ?? im.naturalHeight;
    const w = p.vp1.width * (isSig ? 0.3 : 0.5);
    const h = (w * h0) / w0;
    const r = p.el.getBoundingClientRect();
    const sr = scroller.getBoundingClientRect();
    const viewMid = (sr.top + sr.height * 0.42 - r.top) / p.scale;
    const y = Math.max(10, Math.min(p.vp1.height - h - 10, viewMid - h / 2));
    snap();
    const a: Ann = { id: uid(), page: i, kind: 'img', x: (p.vp1.width - w) / 2, y, w, h, color: '', src };
    anns.push(a);
    select(a.id);
    hint(isSig ? 'Podpis presuň prstom na správne miesto, rohom zmeníš veľkosť' : 'Obrázok presuň prstom, rohom zmeníš veľkosť', 2800);
  };
  im.src = src;
}

// ---------- menu ----------
function openMenu() {
  const items = [
    { a: 'print', i: 'print', t: 'Vytlačiť', s: 'cez tlačiareň v telefóne' },
    { a: 'pages', i: 'layers', t: 'Strany', s: 'otočiť, zmazať, presunúť, vybrať strany' },
    { a: 'ocr', i: 'ocr', t: 'Rozpoznať text', s: 'aby sa dalo v PDF hľadať a kopírovať' },
    { a: 'rename', i: 'pencil', t: 'Premenovať', s: name },
    { a: 'discard', i: 'trash', t: 'Zahodiť neuložené úpravy', s: 'vráti PDF do posledného uloženia' },
  ];
  $('menuItems').innerHTML = items.map((x) => `<button class="it" data-a="${x.a}">${I(x.i, 22, 2)}<span>${x.t}<small>${x.s}</small></span></button>`).join('');
  $('mMenu').classList.add('on');
}
$('mMenu').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  $('mMenu').classList.remove('on');
  if (!b) return;
  const a = b.dataset.a!;
  if (a === 'rename') return post({ type: 'renameAsk', name });
  if (a === 'discard') {
    anns = [];
    formVals = {};
    undoStack.length = 0;
    dirty = false;
    if (bytes) loadBytes(bytes);
    return;
  }
  saveThen(a);
});
for (const id of ['mSign', 'mNote']) $(id).addEventListener('click', (e) => e.target === $(id) && $(id).classList.remove('on'));

$('bBack').onclick = () => saveThen('back');
$('bShare').onclick = () => saveThen('share');
$('bMore').onclick = openMenu;
$('bUndo').onclick = undo;
$('title').onclick = () => post({ type: 'renameAsk', name });

// ---------- uloženie do PDF ----------
function hex(c: string) {
  const n = parseInt(c.replace('#', ''), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
function xhr(url: string): Promise<Uint8Array> {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('GET', url);
    x.responseType = 'arraybuffer';
    x.onload = () => (x.status === 200 || x.status === 0) && x.response && x.response.byteLength ? res(new Uint8Array(x.response)) : rej(new Error('xhr ' + x.status));
    x.onerror = () => rej(new Error('xhr'));
    x.send();
  });
}
function dataUrlBytes(u: string) {
  const b = atob(u.split(',')[1]);
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
function b64(u8: Uint8Array) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000) as any);
  return btoa(s);
}
const WINANSI = /[^\x20-\x7E\xA0-\xFF\n€]/g;

async function buildPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes!, { ignoreEncryption: true });
  doc.registerFontkit(fontkit);
  let custom = true;
  const fonts: Record<string, PDFFont> = {};
  const getFont = async (b: boolean) => {
    const k = b ? 'b' : 'r';
    if (fonts[k]) return fonts[k];
    try {
      if (!custom) throw 0;
      fonts[k] = await doc.embedFont(await xhr(fontBase + (b ? 'Carlito-Bold.ttf' : 'Carlito-Regular.ttf')), { subset: false });
    } catch {
      custom = false;
      fonts[k] = await doc.embedFont(b ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
    }
    return fonts[k];
  };
  const needsText = anns.some((a) => a.kind === 'text') || Object.keys(formVals).length > 0;
  if (needsText) await getFont(false);
  const clean = (t: string) => (custom ? t : t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(WINANSI, '?'));
  const imgCache = new Map<string, any>();
  for (const a of anns) {
    const page = doc.getPage(a.page);
    const vp = pages[a.page].vp1;
    const rot = page.getRotation().angle || 0;
    const P = (x: number, y: number) => {
      const r = vp.convertToPdfPoint(x, y);
      return { x: r[0], y: r[1] };
    };
    if (a.kind === 'hl') {
      const p1 = P(a.x, a.y);
      const p2 = P(a.x + a.w, a.y + a.h);
      page.drawRectangle({ x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y), width: Math.abs(p2.x - p1.x), height: Math.abs(p2.y - p1.y), color: hex(a.color), opacity: 0.42, blendMode: BlendMode.Multiply });
    } else if (a.kind === 'ink') {
      const pts = a.pts!;
      if (pts.length === 1) pts.push([pts[0][0] + 0.2, pts[0][1]]);
      for (let k = 1; k < pts.length; k++) page.drawLine({ start: P(pts[k - 1][0], pts[k - 1][1]), end: P(pts[k][0], pts[k][1]), thickness: a.width!, color: hex(a.color), lineCap: LineCapStyle.Round });
    } else if (a.kind === 'text') {
      const f = await getFont(!!a.bold);
      (a.text ?? '').split('\n').forEach((line, li) => {
        if (!line) return;
        const o = P(a.x + 1, a.y + a.size! * (0.95 + li * 1.2));
        page.drawText(clean(line), { x: o.x, y: o.y, size: a.size!, font: f, color: hex(a.color), rotate: degrees(rot) });
      });
    } else if (a.kind === 'img') {
      let img = imgCache.get(a.src!);
      if (!img) {
        const b = dataUrlBytes(a.src!);
        img = a.src!.startsWith('data:image/png') ? await doc.embedPng(b) : await doc.embedJpg(b);
        imgCache.set(a.src!, img);
      }
      const o = P(a.x, a.y + a.h);
      page.drawImage(img, { x: o.x, y: o.y, width: a.w, height: a.h, rotate: degrees(rot) });
    } else if (a.kind === 'note') {
      const p1 = P(a.x, a.y);
      const p2 = P(a.x + a.w, a.y + a.h);
      const x1 = Math.min(p1.x, p2.x);
      const y1 = Math.min(p1.y, p2.y);
      const w = Math.abs(p2.x - p1.x);
      const h = Math.abs(p2.y - p1.y);
      const ap = doc.context.stream(
        `1 0.847 0.302 rg 0.6 0.47 0 RG 1 w 0.5 0.5 ${w - 1} ${h - 1} re B 0.42 0.31 0 rg ${w * 0.25} ${h * 0.62} ${w * 0.5} 1.4 re f ${w * 0.25} ${h * 0.45} ${w * 0.5} 1.4 re f ${w * 0.25} ${h * 0.28} ${w * 0.32} 1.4 re f`,
        { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h] },
      );
      const apRef = doc.context.register(ap);
      const annot = doc.context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [x1, y1, x1 + w, y1 + h],
        Contents: PDFHexString.fromText(a.note ?? ''),
        T: PDFHexString.fromText('SKENKO'),
        Name: 'Comment',
        C: [1, 0.85, 0.3],
        F: 4,
        Open: false,
        AP: { N: apRef },
      });
      page.node.addAnnot(doc.context.register(annot));
    }
  }
  // formulár
  const names = Object.keys(formVals);
  if (names.length && fields.length) {
    try {
      const form = doc.getForm();
      for (const n of names) {
        try {
          const fld = form.getField(n);
          const v = formVals[n];
          if (fld instanceof PDFTextField) fld.setText(clean(String(v ?? '')));
          else if (fld instanceof PDFCheckBox) v ? fld.check() : fld.uncheck();
          else if (fld instanceof PDFDropdown && v) fld.select(String(v));
          else if (fld instanceof PDFRadioGroup) v ? fld.select(String(v)) : fld.clear();
        } catch {}
      }
      try {
        form.updateFieldAppearances(await getFont(false));
      } catch {}
      doc.catalog.getOrCreateAcroForm().dict.set(PDFName.of('NeedAppearances'), doc.context.obj(false));
    } catch {}
  }
  doc.setModificationDate(new Date());
  doc.setProducer('SKENKO 3 – Developed by Matúš Bereš');
  return doc.save();
}

let saving = false;
async function saveThen(then: string) {
  if (saving) return;
  if (sel) select(null);
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (!dirty) return post({ type: 'saved', then, changed: false });
  saving = true;
  $('loading').style.display = 'flex';
  ($('loading').lastElementChild as HTMLElement).textContent = 'Ukladám úpravy do PDF…';
  try {
    const out = await buildPdf();
    post({ type: 'saved', then, changed: true, b64: b64(out) });
    anns = [];
    formVals = {};
    undoStack.length = 0;
    dirty = false;
    $('bUndo').classList.add('dis');
    if (then !== 'back') {
      const top = scroller.scrollTop;
      await loadBytes(out);
      scroller.scrollTop = top;
    }
  } catch (e: any) {
    post({ type: 'error', message: String(e?.message ?? e) });
  } finally {
    saving = false;
    if (then !== 'back') $('loading').style.display = 'none';
  }
}

// ---------- správy z appky ----------
(window as any).__skenko = async (m: any) => {
  if (m.type === 'load') {
    setLang(m.lang, '#pages');
    name = m.name || name;
    fontBase = m.fontBase || './';
    $('tName').textContent = name;
    try {
      let b: Uint8Array;
      if (m.b64) b = dataUrlBytes('data:;base64,' + m.b64);
      else b = await xhr(m.url);
      await loadBytes(b);
      if (m.tool === 'sign') openSign();
      else if (m.tool === 'img') post({ type: 'pickImage' });
      else if (m.tool && TOOLS.some((t) => t.k === m.tool)) setTool(m.tool);
      renderBar();
    } catch (e) {
      if (!m.b64) post({ type: 'needBytes' });
      else post({ type: 'error', message: 'PDF sa nepodarilo otvoriť: ' + String((e as any)?.message ?? e) });
    }
  } else if (m.type === 'image') {
    placeImage(m.dataUrl, false, m.w, m.h);
  } else if (m.type === 'name') {
    name = m.name;
    $('tName').textContent = name;
  } else if (m.type === 'back') {
    const open = document.querySelector('.modal.on');
    if (open) open.classList.remove('on');
    else if (tool) setTool(null);
    else saveThen('back');
  }
};

renderBar();
renderPal();
post({ type: 'ready' });
