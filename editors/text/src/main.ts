import '../../shared/polyfills.js';
import { tileIcon, toolIcon } from '../../shared/toolIcons';
import { cleanWordHtml } from './pasteWord';
import { setLang, tr } from '../../shared/i18n';
import { askText } from '../../shared/dialog';
import './style.css';
import { docxToHtml } from './docxImport';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { ParaFormat, CharFormat, PageBreak, TextBox, Comment, Search, searchKey } from './extensions';
import { FONTS, fontFaceCss } from './fonts';
import { I } from './icons';
import { PageSettings, PAGE_SIZES, MARGINS, defaultPage } from './page';
import { toDocx } from './docx';

// ---------------- komunikácia s appkou ----------------
const RN = (window as any).ReactNativeWebView;
const post = (m: any) => (RN ? RN.postMessage(JSON.stringify(m)) : console.log('→ RN', m.type, m));
let FONT_BASE = (window as any).__FONT_BASE ?? './fonts/';

// ---------------- stav ----------------
let page: PageSettings = defaultPage();
let docName = 'Dokument';
let userZoom = 1;
let mobileView = (() => {
  try {
    return localStorage.getItem('skenko-view') !== 'page';
  } catch {
    return true;
  }
})();
function rememberView() {
  try {
    localStorage.setItem('skenko-view', mobileView ? 'mobile' : 'page');
  } catch {}
}
let showRuler = true;
let showMarks = false;
let spell = false;
let tab = 'home';
let recentFonts: string[] = ['Calibri', 'Times New Roman', 'Arial'];
let saveTimer: any = 0;
let loaded = false;

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;

// ---------------- kostra ----------------
document.getElementById('app')!.innerHTML = `
<header id="top">
  <button class="ib" data-a="back">${I('back', 24, 2)}</button>
  <button id="title" data-a="rename"><b>Dokument</b><small>Uložené</small></button>
  <button class="ib" data-a="undo" id="bUndo">${I('undo', 21, 2)}</button>
  <button class="ib" data-a="redo" id="bRedo">${I('redo', 21, 2)}</button>
  <button class="ib share" data-a="export">${I('share', 18, 2.1)}</button>
  <button class="ib" data-a="more">${I('more', 22, 2.4)}</button>
</header>
<div id="findbar">
  <div class="fi">${I('find', 17, 2, '#8a8f98')}<input id="fq" placeholder="Hľadať v dokumente…" autocomplete="off"><em id="fcount"></em>
    <button data-a="fprev">${I('up', 20, 2.2)}</button><button data-a="fnext">${I('chev', 20, 2.2)}</button><button data-a="fclose">${I('x', 18, 2.2)}</button></div>
  <div class="fi">${I('redo', 17, 2, '#8a8f98')}<input id="fr" placeholder="Nahradiť za…" autocomplete="off"></div>
  <div class="fbtns"><button class="btn" data-a="frep">Nahradiť</button><button class="btn p" data-a="frepall">Nahradiť všetko</button></div>
</div>
<div id="ruler"></div>
<div id="scroller"><div id="zoomwrap"><div id="paper"><div class="hdrtxt"></div><div class="wm"></div><div id="editor"></div><div class="ftrtxt"></div></div></div></div>
<button id="pageinfo" data-a="toggleView"></button>
<div id="ctx"></div>
<div id="ribbon">
  <div id="tabs"></div>
  <div id="quick"></div>
  <div id="rbody"></div>
</div>
<div id="veil"></div>
<div id="sheet"><div class="grab"></div><div class="shh"><b id="shTitle"></b><button class="btn p" data-a="shclose">Hotovo</button></div><div id="shbody"></div></div>
<div id="toast"></div>`;

// písma
const fontStyle = document.createElement('style');
document.head.appendChild(fontStyle);
const docCss = document.createElement('style');
document.head.appendChild(docCss);
function loadFonts() {
  fontStyle.textContent = fontFaceCss(FONT_BASE);
}
loadFonts();
document.body.classList.toggle('mobile', mobileView);
document.body.classList.add('collapsed');

// ---------------- editor ----------------
const ImageX = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: { default: null, parseHTML: (el) => el.getAttribute('width'), renderHTML: (a) => (a.width ? { width: a.width } : {}) },
      height: { default: null, parseHTML: (el) => el.getAttribute('height'), renderHTML: (a) => (a.height ? { height: a.height } : {}) },
    };
  },
});

const editor = new Editor({
  element: document.getElementById('editor')!,
  // obsah skopírovaný z Wordu: odrážky a číslovanie ako skutočné zoznamy
  editorProps: { transformPastedHTML: (h: string) => cleanWordHtml(h) },
  extensions: [
    StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
    TextStyleKit,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Highlight.configure({ multicolor: true }),
    Subscript,
    Superscript,
    TableKit.configure({ table: { resizable: true } }),
    ImageX.configure({ allowBase64: true }),
    TaskList,
    TaskItem.configure({ nested: true }),
    CharacterCount,
    Placeholder.configure({ placeholder: 'Začni písať…' }),
    ParaFormat,
    CharFormat,
    PageBreak,
    TextBox,
    Comment,
    Search,
  ],
  content: '',
  onUpdate: () => {
    scheduleSave();
    refresh();
  },
  onSelectionUpdate: () => refresh(),
  onTransaction: () => updateUndo(),
});
(window as any).editor = editor;

const ch = () => editor.chain().focus();
const ts = () => editor.getAttributes('textStyle');

// ---------------- strana ----------------
const MM = 3.7795;
function pageDims() {
  const s = PAGE_SIZES[page.size] ?? PAGE_SIZES.A4;
  const land = page.orientation === 'landscape';
  return { w: (land ? s.h : s.w) * MM, h: (land ? s.w : s.h) * MM };
}
function applyPage() {
  const paper = $('#paper');
  const { w } = pageDims();
  const cm = 37.795;
  paper.style.width = mobileView ? '' : `${w}px`;
  paper.style.padding = mobileView ? '18px 16px' : `${page.margins.top * cm}px ${page.margins.right * cm}px ${page.margins.bottom * cm}px ${page.margins.left * cm}px`;
  paper.style.background = page.color ?? '#fff';
  paper.style.outline = page.border ? '1.5px solid #7F7F7F' : '';
  paper.style.outlineOffset = page.border ? '-18px' : '';
  paper.classList.toggle('cols2', page.columns === 2);
  paper.classList.toggle('cols3', page.columns === 3);
  const hdr = $('.hdrtxt'),
    ftr = $('.ftrtxt');
  hdr.textContent = page.header;
  hdr.style.top = `${Math.max(10, page.margins.top * cm * 0.45)}px`;
  hdr.style.padding = `0 ${page.margins.right * cm}px 0 ${page.margins.left * cm}px`;
  ftr.textContent = [page.footer, page.pageNumbers ? 'Strana 1' : ''].filter(Boolean).join('   ');
  ftr.style.bottom = `${Math.max(10, page.margins.bottom * cm * 0.4)}px`;
  ftr.style.padding = hdr.style.padding;
  // mobilné zobrazenie: hlavička a päta v toku textu, aby neprekrývali obsah
  for (const [el, pad] of [[hdr, '0 0 10px'], [ftr, '16px 0 0']] as [HTMLElement, string][]) {
    el.style.position = mobileView ? 'static' : '';
    if (mobileView) el.style.padding = el.textContent ? pad : '0';
  }
  $('.wm').innerHTML = page.watermark ? `<span>${esc(page.watermark)}</span>` : '';
  docCss.textContent = `.ProseMirror{font-family:"${page.defaultFont}",sans-serif;font-size:${page.defaultSize}pt}`;
  fitZoom();
  drawRuler();
  markPages();
}
function fitZoom() {
  const wrap = $('#zoomwrap');
  if (mobileView) {
    (wrap.style as any).zoom = '';
    ($('#editor').style as any).zoom = userZoom === 1 ? '' : String(userZoom);
    return;
  }
  ($('#editor').style as any).zoom = '';
  const { w } = pageDims();
  const fit = (window.innerWidth - 24) / w;
  (wrap.style as any).zoom = String(fit * userZoom);
}
function drawRuler() {
  const r = $('#ruler');
  r.classList.toggle('off', !showRuler || mobileView);
  if (!showRuler || mobileView) return;
  const { w } = pageDims();
  const z = ((window.innerWidth - 24) / w) * userZoom;
  const scrollX = $('#scroller').scrollLeft;
  const x0 = Math.max(12, (window.innerWidth - w * z) / 2) - scrollX;
  const cmPx = 37.795 * z;
  const L = page.margins.left * cmPx,
    R = page.margins.right * cmPx;
  let h = `<div class="rm" style="left:${x0}px;width:${L}px"></div><div class="rm" style="left:${x0 + w * z - R}px;width:${R}px"></div>`;
  const ml = page.margins.left;
  const widthCm = w / 37.795;
  for (let rel = -Math.floor(ml * 2) / 2; rel <= widthCm - ml + 0.001; rel += 0.5) {
    const x = x0 + (ml + rel) * cmPx;
    const isInt = Math.abs(rel - Math.round(rel)) < 0.01;
    if (isInt && rel > 0.01 && x < x0 + w * z - R - 4) h += `<span style="left:${x}px">${Math.round(rel)}</span>`;
    else h += `<i class="${isInt ? 'L' : ''}" style="left:${x}px"></i>`;
  }
  const a = editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph');
  const ind = x0 + L + (a.indentLeft ?? 0) * cmPx;
  h += `<b class="ind t" style="left:${ind + Math.max(0, a.firstLine ?? 0) * cmPx}px"></b><b class="ind b" style="left:${ind}px"></b>`;
  r.innerHTML = h;
}
function markPages() {
  const paper = $('#paper');
  paper.querySelectorAll('.pgline').forEach((n) => n.remove());
  if (mobileView) {
    $('#pageinfo').innerHTML = `${I('page', 13, 2.2, '#fff')} Zobraziť stranu`;
    return;
  }
  const { h } = pageDims();
  const cm = 37.795;
  const contentH = h - (page.margins.top + page.margins.bottom) * cm;
  const total = paper.scrollHeight;
  const n = Math.max(1, Math.ceil((total - (page.margins.top + page.margins.bottom) * cm) / contentH - 0.02));
  paper.style.minHeight = `${h}px`;
  for (let i = 1; i < n; i++) {
    const d = document.createElement('div');
    d.className = 'pgline';
    d.style.top = `${page.margins.top * cm + i * contentH}px`;
    d.innerHTML = `<b>Strana ${i + 1}</b>`;
    paper.appendChild(d);
  }
  pageCount = n;
  $('#pageinfo').innerHTML = `${n} ${n === 1 ? 'strana' : n < 5 ? 'strany' : 'strán'} · ${I('phone', 13, 2.2, '#fff')} Mobilné`;
}
let pageCount = 1;
window.addEventListener('resize', () => {
  fitZoom();
  drawRuler();
  detectKeyboard();
});
$('#scroller').addEventListener('scroll', () => drawRuler(), { passive: true });

// ---------------- klávesnica: kompaktná lišta ----------------
let maxH = window.innerHeight;
function detectKeyboard() {
  maxH = Math.max(maxH, window.innerHeight);
  const kb = window.innerHeight < maxH * 0.78 && editor.isFocused;
  document.body.classList.toggle('kb', kb);
  positionInfo();
}
function positionInfo() {
  const rb = $('#ribbon').getBoundingClientRect();
  $('#pageinfo').style.top = `${rb.top - 32}px`;
}
editor.on('focus', () => setTimeout(detectKeyboard, 350));
editor.on('blur', () => setTimeout(detectKeyboard, 50));

// ---------------- pás kariet ----------------
const TABS: [string, string][] = [
  ['home', 'Domov'],
  ['insert', 'Vložiť'],
  ['layout', 'Rozloženie'],
  ['review', 'Revízia'],
  ['view', 'Zobraziť'],
];
function renderTabs() {
  $('#tabs').innerHTML =
    TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('') +
    `<button class="tg" data-a="collapse">${I(document.body.classList.contains('collapsed') ? 'up' : 'chev', 20, 2.2, '#6b7079')}</button>`;
}
const rb = (a: string, inner: string, extra = '') => `<button class="rb" data-a="${a}" ${extra}>${inner}</button>`;
const dd = (a: string, inner: string) => `<button class="rb" data-a="${a}">${inner}<span class="cv">${I('chev', 12, 2.4)}</span></button>`;

function homeBody() {
  return `
<div class="grp"><div class="row">
  <button class="dd font" data-a="fontPicker"><span id="curFont">Calibri</span>${I('chev', 15, 2)}</button>
  <button class="dd size" data-a="sizePicker"><span id="curSize">11</span>${I('chev', 15, 2)}</button>
  ${rb('grow', I('aplus', 20, 1.8))}${rb('shrink', I('aminus', 20, 1.8))}${rb('casePicker', I('case', 21, 1.8))}${rb('clear', I('clear', 20, 1.8))}
</div><div class="row">
  ${rb('bold', '<b>B</b>', 'id="bB"')}${rb('italic', '<i style="font-family:Georgia,serif;font-size:18px">I</i>', 'id="bI"')}
  <button class="rb" data-a="underline" id="bU"><u>U</u></button><button class="rb" data-a="ulPicker" style="min-width:16px;padding:0">${I('chev', 12, 2.4)}</button>
  ${rb('strike', '<s>ab</s>', 'id="bS"')}${rb('sup', 'x<sup style="font-size:10px">2</sup>', 'id="bSup"')}${rb('sub', 'x<sub style="font-size:10px">2</sub>', 'id="bSub"')}
  <button class="rb" data-a="colorPicker"><span class="clr">A<i id="curColor" style="background:#D84343"></i></span><span class="cv">${I('chev', 12, 2.4)}</span></button>
  <button class="rb" data-a="hlPicker"><span class="clr">${I('hl', 18, 1.8)}<i id="curHl" style="background:#FFE36E"></i></span><span class="cv">${I('chev', 12, 2.4)}</span></button>
</div>
<div class="row"><button class="btn" style="flex:1;display:flex;gap:8px;align-items:center;justify-content:center" data-a="fontDialog">${I('aa', 16, 1.9)} Ďalšie nastavenia písma…</button></div>
<div class="glab">Písmo</div></div>
<div class="grp"><div class="row">
  ${rb('alignLeft', I('al'), 'id="bAl"')}${rb('alignCenter', I('ac'), 'id="bAc"')}${rb('alignRight', I('ar'), 'id="bAr"')}${rb('alignJustify', I('aj'), 'id="bAj"')}
  <span class="sep"></span>${rb('paraDialog', I('lsp'))}${rb('outdent', I('indout'))}${rb('indent', I('indin'))}${rb('marks', I('para'), 'id="bMarks"')}
</div><div class="row">
  <button class="rb" data-a="bullet" id="bBul">${I('list')}</button><button class="rb" data-a="bulletPicker" style="min-width:16px;padding:0">${I('chev', 12, 2.4)}</button>
  <button class="rb" data-a="ordered" id="bOl">${I('olist')}</button><button class="rb" data-a="numPicker" style="min-width:16px;padding:0">${I('chev', 12, 2.4)}</button>
  ${rb('task', I('checkl'), 'id="bTask"')}${rb('bordersPicker', I('borders'))}${rb('sortPicker', I('sort'))}
</div><div class="glab">Odsek</div></div>
<div class="grp"><div class="styles" id="styles">
  ${[
    ['normal', 'Normálny', 'font-family:Calibri'],
    ['nospacing', 'Bez medzier', 'font-family:Calibri'],
    ['h1', 'Nadpis 1', 'font-family:Cambria;color:#2F5496;font-size:17px'],
    ['h2', 'Nadpis 2', 'font-family:Cambria;color:#2F5496'],
    ['h3', 'Nadpis 3', 'font-family:Cambria;color:#1F3763;font-size:14px'],
    ['title', 'Názov', 'font-family:Cambria;font-size:20px;color:#1F3864'],
    ['subtitle', 'Podnadpis', 'color:#5B6B85;font-size:14px'],
    ['quote', 'Citát', 'font-style:italic;color:#4B5058'],
  ]
    .map(([k, l, s]) => `<button data-a="style" data-v="${k}"><b style="${s}">AaBbCc</b><small>${l}</small></button>`)
    .join('')}
</div><div class="glab">Štýly</div></div>`;
}
const vi = (a: string, ic: string, l: string, cls = '') => `<button class="vi ${cls}" data-a="${a}"><span class="ic">${tileIcon(ic, I(ic, 22, 1.8))}</span>${l}</button>`;
function insertBody() {
  let g = '';
  for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) g += `<i data-r="${r}" data-c="${c}" class="${r < 3 && c < 3 ? 'on' : ''}"></i>`;
  return `
<div class="sec">Tabuľky</div>
<div class="tblpick"><div class="tg8" id="tg8">${g}</div><div class="tbinfo"><b id="tbl">Tabuľka 3 × 3</b><small>potiahni prstom pre veľkosť</small>
<button class="btn p" data-a="insTable">Vložiť</button><br><br><button class="btn" data-a="quickTable">Cenová tabuľka</button></div></div>
<div class="sec">Ilustrácie</div><div class="vg">${vi('image', 'image', 'Obrázok')}${vi('camera', 'cam', 'Fotoaparát')}${vi('shapes', 'shapes', 'Tvary')}${vi('textbox', 'textbox', 'Textové pole')}</div>
<div class="sec">Hlavička a päta</div><div class="vg">${vi('headerFooter', 'header', 'Hlavička')}${vi('headerFooter', 'footer', 'Päta')}${vi('pageNumbers', 'hash', 'Číslo strany', page.pageNumbers ? 'on' : '')}${vi('datePicker', 'cal', 'Dátum a čas')}</div>
<div class="sec">Ďalšie</div><div class="vg">${vi('scanText', 'ocr', 'Text zo skenu', 'y')}${vi('signature', 'sign', 'Podpis')}${vi('symbols', 'omega', 'Symbol')}${vi('link', 'link', 'Odkaz')}${vi('comment', 'comment', 'Komentár')}${vi('pageBreak', 'pagebr', 'Zlom strany')}${vi('hr', 'hr', 'Vodorovná čiara')}${vi('task', 'checkl', 'Zoznam úloh')}</div>`;
}
function layoutBody() {
  const mk = Object.entries(MARGINS)
    .map(([k, v]) => {
      const on = Object.entries(v.m).every(([kk, vv]) => (page.margins as any)[kk] === vv);
      const pad = Math.round(v.m.left * 2.2);
      return `<button class="opt ${on ? 'on' : ''}" data-a="margins" data-v="${k}"><span class="mpv" style="padding:4px ${pad}px"><div></div></span><span><b>${v.label}</b><small>${v.sub}</small></span></button>`;
    })
    .join('');
  return `
<div class="sec">Okraje</div><div class="opts">${mk}<button class="opt" data-a="customMargins"><span class="mpv" style="padding:4px 6px"><div></div></span><span><b>Vlastné…</b><small>nastav sám</small></span></button></div>
<div class="sec">Orientácia</div><div class="seg"><button data-a="orient" data-v="portrait" class="${page.orientation === 'portrait' ? 'on' : ''}">Na výšku</button><button data-a="orient" data-v="landscape" class="${page.orientation === 'landscape' ? 'on' : ''}">Na šírku</button></div>
<div class="sec">Veľkosť papiera</div><div class="chips">${Object.entries(PAGE_SIZES)
    .map(([k, v]) => `<button class="chip ${page.size === k ? 'on' : ''}" data-a="psize" data-v="${k}">${v.label}</button>`)
    .join('')}</div>
<div class="sec">Stĺpce</div><div class="chips">${[1, 2, 3].map((n) => `<button class="chip ${page.columns === n ? 'on' : ''}" data-a="cols" data-v="${n}">${n} ${n === 1 ? 'stĺpec' : 'stĺpce'}</button>`).join('')}</div>
<div class="sec">Strana</div><div class="vg">${vi('pageBreak', 'pagebr', 'Zlom strany')}${vi('watermark', 'water', 'Vodoznak', page.watermark ? 'on' : '')}${vi('pageColor', 'pal', 'Farba strany', page.color ? 'on' : '')}${vi('pageBorder', 'borders', 'Ohraničenie strany', page.border ? 'on' : '')}</div>
<div class="sec">Predvolené písmo dokumentu</div><div class="row2"><div><button class="inp" style="text-align:left" data-a="defFont">${page.defaultFont} · ${page.defaultSize} b</button></div></div>`;
}
function reviewBody() {
  const st = stats();
  return `
<div class="vg" style="margin-top:12px">${vi('spell', 'spell', 'Pravopis', spell ? 'on' : '')}${vi('find', 'find', 'Nájsť a nahradiť', 'y')}${vi('comments', 'comment', 'Komentáre')}${vi('comment', 'pencil', 'Nový komentár')}</div>
<div class="stats"><div><b>${st.words}</b><small>slov</small></div><div><b>${st.chars}</b><small>znakov</small></div><div><b>${st.paras}</b><small>odsekov</small></div><div><b>${pageCount}</b><small>${pageCount === 1 ? 'strana' : 'strán'}</small></div></div>`;
}
function viewBody() {
  return `
<div class="sec">Zobrazenie</div><div class="seg"><button data-a="viewPage" class="${!mobileView ? 'on' : ''}">${I('page', 18)} Rozloženie strany</button><button data-a="viewMobile" class="${mobileView ? 'on' : ''}">${I('phone', 18)} Mobilné</button></div>
<button class="tgl" data-a="ruler"><span>${I('ruler', 18)} Pravítko</span><span class="tog ${showRuler ? 'on' : ''}"></span></button>
<button class="tgl" data-a="marks"><span>${I('para', 18)} Značky odsekov ¶</span><span class="tog ${showMarks ? 'on' : ''}"></span></button>
<button class="tgl" data-a="navigation"><span>${I('nav', 18)} Navigácia podľa nadpisov</span>${I('chev', 18, 2)}</button>
<div class="zoomr">${I('zoom', 18)}<span>Lupa</span><input type="range" min="50" max="200" step="10" value="${Math.round(userZoom * 100)}" id="zoomR"><b id="zoomV">${Math.round(userZoom * 100)} %</b></div>`;
}
function renderBody() {
  const b = $('#rbody');
  b.innerHTML = tab === 'home' ? homeBody() : tab === 'insert' ? insertBody() : tab === 'layout' ? layoutBody() : tab === 'review' ? reviewBody() : viewBody();
  if (tab === 'insert') bindTableGrid();
  if (tab === 'view') {
    const r = $<HTMLInputElement>('#zoomR');
    r.oninput = () => {
      userZoom = +r.value / 100;
      $('#zoomV').textContent = `${r.value} %`;
      fitZoom();
      drawRuler();
      markPages();
    };
  }
  refresh();
}
function renderQuick() {
  $('#quick').innerHTML = `
  <button class="rb" data-a="expand" style="background:var(--acc);color:#fff">${I('aa', 20, 2, '#fff')}</button><span class="sep"></span>
  ${rb('bold', '<b>B</b>', 'id="qB"')}${rb('italic', '<i style="font-family:Georgia,serif;font-size:18px">I</i>', 'id="qI"')}${rb('underline', '<u>U</u>', 'id="qU"')}
  <button class="rb" data-a="colorPicker"><span class="clr">A<i id="qColor" style="background:#D84343"></i></span></button>
  <button class="rb" data-a="hlPicker"><span class="clr">${I('hl', 18, 1.8)}<i style="background:#FFE36E"></i></span></button>
  <span class="sep"></span>${rb('alignLeft', I('al'))}${rb('alignCenter', I('ac'))}${rb('bullet', I('list'))}${rb('ordered', I('olist'))}${rb('task', I('checkl'))}
  <span class="sep"></span>${rb('sizePicker', '<b style="font-size:13px" id="qSize">11</b>')}${rb('fontPicker', I('text', 20))}${rb('image', I('image', 20))}${rb('insTable', I('table', 20))}
  <button class="rb" data-a="hideKb">${I('kb', 20, 1.8)}</button>`;
}
renderTabs();
renderQuick();
renderBody();

// tabuľka – výber veľkosti ťahaním
let tR = 3,
  tC = 3;
function bindTableGrid() {
  const g = $('#tg8');
  if (!g) return;
  const pick = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement;
    if (!el?.dataset?.r) return;
    tR = +el.dataset.r + 1;
    tC = +el.dataset.c! + 1;
    g.querySelectorAll('i').forEach((i: any) => i.classList.toggle('on', +i.dataset.r < tR && +i.dataset.c < tC));
    $('#tbl').textContent = `Tabuľka ${tC} × ${tR}`;
  };
  g.onpointerdown = (e) => {
    pick(e);
    g.setPointerCapture(e.pointerId);
  };
  g.onpointermove = (e) => {
    if (e.buttons) pick(e);
  };
}

// ---------------- stav tlačidiel ----------------
function setOn(id: string, on: boolean) {
  document.querySelectorAll(`#${id}`).forEach((e) => e.classList.toggle('on', on));
}
function curSize() {
  const fs = ts().fontSize;
  if (fs) return Math.round(parseFloat(fs) * (fs.endsWith('px') ? 0.75 : 1) * 2) / 2;
  if (editor.isActive('heading', { level: 1 })) return 16;
  if (editor.isActive('heading', { level: 2 })) return 13;
  if (editor.isActive('heading', { level: 3 })) return 12;
  if (editor.isActive('paragraph', { pStyle: 'title' })) return 26;
  return page.defaultSize;
}
function curFont() {
  const f = ts().fontFamily;
  if (f) return f.replace(/["']/g, '').split(',')[0];
  if (editor.isActive('heading') || editor.isActive('paragraph', { pStyle: 'title' })) return 'Cambria';
  return page.defaultFont;
}
function refresh() {
  if (!loaded) return;
  setOn('bB', editor.isActive('bold'));
  setOn('qB', editor.isActive('bold'));
  setOn('bI', editor.isActive('italic'));
  setOn('qI', editor.isActive('italic'));
  setOn('bU', editor.isActive('underline') || !!ts().ulStyle);
  setOn('qU', editor.isActive('underline'));
  setOn('bS', editor.isActive('strike'));
  setOn('bSup', editor.isActive('superscript'));
  setOn('bSub', editor.isActive('subscript'));
  const al = (editor.getAttributes('paragraph').textAlign || editor.getAttributes('heading').textAlign || 'left') as string;
  setOn('bAl', al === 'left');
  setOn('bAc', al === 'center');
  setOn('bAr', al === 'right');
  setOn('bAj', al === 'justify');
  setOn('bBul', editor.isActive('bulletList'));
  setOn('bOl', editor.isActive('orderedList'));
  setOn('bTask', editor.isActive('taskList'));
  setOn('bMarks', showMarks);
  const f = $('#curFont');
  if (f) {
    f.textContent = curFont();
    f.style.fontFamily = `"${curFont()}"`;
  }
  const s = $('#curSize');
  if (s) s.textContent = String(curSize());
  const qs = $('#qSize');
  if (qs) qs.textContent = String(curSize());
  const c = ts().color;
  if ($('#curColor') && c) $('#curColor').style.background = c;
  const sty = $('#styles');
  if (sty) {
    const cur = editor.isActive('heading', { level: 1 })
      ? 'h1'
      : editor.isActive('heading', { level: 2 })
        ? 'h2'
        : editor.isActive('heading', { level: 3 })
          ? 'h3'
          : editor.isActive('blockquote')
            ? 'quote'
            : editor.getAttributes('paragraph').pStyle || 'normal';
    sty.querySelectorAll('button').forEach((b: any) => b.classList.toggle('on', b.dataset.v === cur));
  }
  renderCtx();
  drawRuler();
  clearTimeout(markT);
  markT = setTimeout(markPages, 120);
  updateTitle();
}
let markT: any;
function updateUndo() {
  ($('#bUndo') as HTMLButtonElement).disabled = !editor.can().undo();
  ($('#bRedo') as HTMLButtonElement).disabled = !editor.can().redo();
}
let saveState = 'Uložené';
function updateTitle() {
  $('#title').innerHTML = `<b>${esc(docName)}</b><small>${saveState} · ${editor.storage.characterCount.words()} slov</small>`;
}

// kontextová lišta
function renderCtx() {
  const c = $('#ctx');
  if (editor.isActive('table')) {
    c.innerHTML = `<span class="lab">Tabuľka</span>
      ${rb('rowBefore', '+ riadok nad')}${rb('rowAfter', '+ riadok pod')}${rb('colBefore', '+ stĺpec vľavo')}${rb('colAfter', '+ stĺpec vpravo')}
      ${rb('mergeCells', 'Zlúčiť')}${rb('splitCell', 'Rozdeliť')}${rb('headerRow', 'Hlavička')}${rb('cellColor', 'Farba bunky')}
      ${rb('delRow', '− riadok')}${rb('delCol', '− stĺpec')}${rb('delTable', I('trash', 18) + ' tabuľku')}`;
    c.classList.add('on');
  } else if (editor.isActive('image')) {
    c.innerHTML = `<span class="lab">Obrázok</span>${rb('imgSize', 'Malý', 'data-v="160"')}${rb('imgSize', 'Stredný', 'data-v="320"')}${rb('imgSize', 'Veľký', 'data-v="480"')}${rb('imgSize', 'Na šírku', 'data-v="100%"')}${rb('delSel', I('trash', 18) + ' Zmazať')}`;
    c.classList.add('on');
  } else c.classList.remove('on');
  positionInfo();
}

// ---------------- spodný panel ----------------
function openSheet(title: string, html: string, onBind?: (b: HTMLElement) => void, done = 'Hotovo') {
  $('#shTitle').textContent = title;
  const b = $('#shbody');
  b.innerHTML = html;
  ($('.shh .btn') as HTMLElement).textContent = done;
  $('#veil').classList.add('on');
  $('#sheet').classList.add('on');
  b.scrollTop = 0;
  onBind?.(b);
}
let sheetDone: (() => void) | null = null;
function closeSheet() {
  $('#veil').classList.remove('on');
  $('#sheet').classList.remove('on');
  const d = sheetDone;
  sheetDone = null;
  d?.();
}
$('#veil').onclick = () => closeSheet();

function toast(t: string) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.add('on');
  setTimeout(() => el.classList.remove('on'), 2200);
}

// farby ako vo Worde
const THEME = ['#FFFFFF', '#000000', '#E7E6E6', '#44546A', '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47'];
const STD = ['#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0'];
function shade(h: string, f: number) {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (h === '#FFFFFF') [r, g, b] = [242, 242, 242].map((x) => (f > 0 ? x : x * (1 + f * 1.4)));
  if (h === '#000000') [r, g, b] = [128, 128, 128];
  const t = (c: number) => Math.round(f > 0 ? c + (255 - c) * f : c * (1 + f));
  return '#' + [r, g, b].map((c) => Math.max(0, Math.min(255, t(c))).toString(16).padStart(2, '0')).join('');
}
function colorGrid(cur?: string) {
  let h = '<div class="cgrid">' + THEME.map((c) => `<button data-c="${c}" style="background:${c}" class="${cur === c ? 'on' : ''}"></button>`).join('');
  for (const f of [0.8, 0.6, 0.4, -0.25, -0.5]) h += THEME.map((c) => { const s = shade(c, f); return `<button data-c="${s}" style="background:${s}"></button>`; }).join('');
  h += '</div><div class="sec">Štandardné farby</div><div class="cgrid">' + STD.map((c) => `<button data-c="${c}" style="background:${c}"></button>`).join('') + '</div>';
  return h;
}
function pickColor(title: string, cur: string | undefined, apply: (c: string | null) => void, autoLabel = 'Automatická') {
  openSheet(
    title,
    colorGrid(cur) + `<div class="cust">${I('pal', 18)} Vlastná farba <input type="color" id="cc" value="${cur ?? '#2F6FE4'}"><span style="flex:1"></span><button class="btn" data-c="auto">${autoLabel}</button></div>`,
    (b) => {
      b.querySelectorAll('[data-c]').forEach((el: any) => (el.onclick = () => { apply(el.dataset.c === 'auto' ? null : el.dataset.c); closeSheet(); }));
      const cc = b.querySelector('#cc') as HTMLInputElement;
      cc.onchange = () => { apply(cc.value); closeSheet(); };
    },
  );
}

// výber písma
function fontPicker(apply: (n: string) => void = (n) => { ch().setFontFamily(n).run(); }, current = curFont()) {
  let cat = 'all';
  const render = (b: HTMLElement, q = '') => {
    const list = FONTS.filter((f) => (cat === 'all' || f.cat === cat) && f.name.toLowerCase().includes(q.toLowerCase()));
    const item = (n: string) => `<button class="fli ${n === current ? 'on' : ''}" data-f="${n}"><span style="font-family:'${n}'">${n}</span><small style="font-family:'${n}'">Príliš žluťoučký kôň</small>${n === current ? I('check', 20, 2.6) : ''}</button>`;
    let h = '';
    if (!q && cat === 'all') h += `<div class="flsec">Nedávno použité</div>` + recentFonts.map(item).join('') + `<div class="flsec">Všetky písma</div>`;
    h += list.map((f) => item(f.name)).join('') || '<div class="empty">Žiadne písmo nenájdené</div>';
    (b.querySelector('#fl') as HTMLElement).innerHTML = h;
    b.querySelectorAll('[data-f]').forEach((el: any) => (el.onclick = () => {
      const n = el.dataset.f;
      recentFonts = [n, ...recentFonts.filter((x) => x !== n)].slice(0, 4);
      apply(n);
      closeSheet();
    }));
  };
  openSheet(
    'Písmo',
    `<div class="search">${I('find', 18, 2, '#8a8f98')}<input id="fs" placeholder="Hľadať písmo…"></div>
     <div class="fcats">${[['all', 'Všetky'], ['sans', 'Bezpätkové'], ['serif', 'Pätkové'], ['deco', 'Ozdobné'], ['mono', 'Strojové']].map(([k, l]) => `<button data-cat="${k}" class="${k === 'all' ? 'on' : ''}">${l}</button>`).join('')}</div><div id="fl"></div>`,
    (b) => {
      render(b);
      const inp = b.querySelector('#fs') as HTMLInputElement;
      inp.oninput = () => render(b, inp.value);
      b.querySelectorAll('[data-cat]').forEach((el: any) => (el.onclick = () => {
        cat = el.dataset.cat;
        b.querySelectorAll('[data-cat]').forEach((x: any) => x.classList.toggle('on', x === el));
        render(b, inp.value);
      }));
    },
  );
}
const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
function sizePicker() {
  const cur = curSize();
  openSheet(
    'Veľkosť písma',
    `<div class="sizes">${SIZES.map((s) => `<button data-s="${s}" class="${s === cur ? 'on' : ''}">${String(s).replace('.', ',')}</button>`).join('')}</div>
     <div class="row2"><div><label>Vlastná veľkosť</label><div class="stp"><button data-d="-1">−</button><span id="sv">${cur}</span><button data-d="1">+</button></div></div></div>`,
    (b) => {
      b.querySelectorAll('[data-s]').forEach((el: any) => (el.onclick = () => { ch().setFontSize(el.dataset.s + 'pt').run(); closeSheet(); }));
      let v = cur;
      b.querySelectorAll('[data-d]').forEach((el: any) => (el.onclick = () => {
        v = Math.max(1, Math.min(400, v + +el.dataset.d));
        (b.querySelector('#sv') as HTMLElement).textContent = String(v);
        ch().setFontSize(v + 'pt').run();
      }));
    },
  );
}
function stepSize(dir: 1 | -1) {
  const cur = curSize();
  const next = dir > 0 ? SIZES.find((s) => s > cur) ?? cur + 10 : [...SIZES].reverse().find((s) => s < cur) ?? Math.max(1, cur - 1);
  ch().setFontSize(next + 'pt').run();
}

// zmena veľkosti písmen
function transformSelection(fn: (s: string) => string) {
  const { from, to } = editor.state.selection;
  if (from === to) return toast('Najprv označ text');
  const tr = editor.state.tr;
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) return;
    const s = Math.max(from, pos),
      e = Math.min(to, pos + node.nodeSize);
    const txt = node.text!.slice(s - pos, e - pos);
    tr.replaceWith(tr.mapping.map(s), tr.mapping.map(e), editor.schema.text(fn(txt), node.marks));
  });
  editor.view.dispatch(tr);
}
function casePicker() {
  const opts: [string, (s: string) => string][] = [
    ['Ako vo vete.', (s) => s.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toUpperCase())],
    ['malé písmená', (s) => s.toLowerCase()],
    ['VEĽKÉ PÍSMENÁ', (s) => s.toUpperCase()],
    ['Veľké Začiatočné Písmená', (s) => s.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase())],
    ['pREPNÚŤ vEĽKOSŤ', (s) => [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('')],
  ];
  openSheet('Zmeniť veľkosť písmen', `<div class="lst">${opts.map(([l], i) => `<button class="li" data-i="${i}">${l}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll('[data-i]').forEach((el: any) => (el.onclick = () => { transformSelection(opts[+el.dataset.i][1]); closeSheet(); })),
  );
}
const UL_TYPES: [string | null, string, string][] = [
  [null, 'Jednoduché', 'text-decoration:underline'],
  ['double', 'Dvojité', 'text-decoration:underline double'],
  ['thick', 'Hrubé', 'text-decoration:underline;text-decoration-thickness:3px'],
  ['dotted', 'Bodkované', 'text-decoration:underline dotted'],
  ['dashed', 'Čiarkované', 'text-decoration:underline dashed'],
  ['wavy', 'Vlnovka', 'text-decoration:underline wavy'],
];
function ulPicker() {
  openSheet(
    'Podčiarknutie',
    `<div class="uls">${UL_TYPES.map(([k, l, s], i) => `<button data-i="${i}"><em style="${s};text-underline-offset:3px">Text</em><small>${l}</small></button>`).join('')}</div>
     <div class="lst" style="margin-top:8px"><button class="li" data-i="none">Bez podčiarknutia</button></div>`,
    (b) =>
      b.querySelectorAll('[data-i]').forEach((el: any) => (el.onclick = () => {
        if (el.dataset.i === 'none') ch().unsetUnderline().setMark('textStyle', { ulStyle: null }).removeEmptyTextStyle().run();
        else {
          const [k] = UL_TYPES[+el.dataset.i];
          if (k) ch().unsetUnderline().setMark('textStyle', { ulStyle: k }).run();
          else ch().setMark('textStyle', { ulStyle: null }).setUnderline().run();
        }
        closeSheet();
      })),
  );
}

// okno Písmo (všetky nastavenia)
function fontDialog() {
  const a = ts();
  const eff: [string, string, boolean][] = [
    ['strike', 'Prečiarknuté', editor.isActive('strike')],
    ['dstrike', 'Dvojito prečiarknuté', !!a.dstrike],
    ['sup', 'Horný index', editor.isActive('superscript')],
    ['sub', 'Dolný index', editor.isActive('subscript')],
    ['caps', 'Kapitálky', a.caps === 'small-caps'],
    ['upper', 'Všetko veľkými', !!a.upper],
    ['tshadow', 'Tieň', !!a.tshadow],
    ['hidden', 'Skryté', !!a.hidden],
  ];
  const sp = a.spacing ? parseFloat(a.spacing) : 0;
  openSheet(
    'Písmo – všetky nastavenia',
    `<div class="row2"><div style="flex:2"><label>Písmo</label><button class="inp" style="text-align:left;font-family:'${curFont()}'" data-x="font">${curFont()}</button></div>
     <div><label>Veľkosť</label><div class="stp"><button data-x="s-">−</button><span id="dsz">${curSize()}</span><button data-x="s+">+</button></div></div></div>
     <div class="sec">Štýl písma</div><div class="seg">
       <button data-x="st:n" class="${!editor.isActive('bold') && !editor.isActive('italic') ? 'on' : ''}">Normálne</button>
       <button data-x="st:b" class="${editor.isActive('bold') && !editor.isActive('italic') ? 'on' : ''}"><b>Tučné</b></button>
       <button data-x="st:i" class="${!editor.isActive('bold') && editor.isActive('italic') ? 'on' : ''}"><i>Kurzíva</i></button>
       <button data-x="st:bi" class="${editor.isActive('bold') && editor.isActive('italic') ? 'on' : ''}"><b><i>Tučná kurzíva</i></b></button></div>
     <div class="sec">Podčiarknutie</div><div class="uls"><button data-x="ul:none"><em>Text</em><small>Žiadne</small></button>${UL_TYPES.map(([k, l, s], i) => `<button data-x="ul:${i}" class="${(k ? a.ulStyle === k : editor.isActive('underline')) ? 'on' : ''}"><em style="${s};text-underline-offset:3px">Text</em><small>${l}</small></button>`).join('')}</div>
     <div class="sec">Farba písma</div>${colorGrid(a.color)}
     <div class="sec">Efekty</div><div class="cks">${eff.map(([k, l, on]) => `<button class="ck ${on ? 'on' : ''}" data-x="fx:${k}"><i></i>${l}</button>`).join('')}</div>
     <div class="sec">Rozostup znakov</div><div class="seg">${[[-1, 'Zúžené'], [0, 'Normálne'], [1.5, 'Rozšírené'], [3, 'Široké']].map(([v, l]) => `<button data-x="sp:${v}" class="${sp === v ? 'on' : ''}">${l}</button>`).join('')}</div>
     <div class="sec">Náhľad</div><div class="prev" id="dprev"></div>`,
    (b) => {
      const prev = () => {
        const t = editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ').slice(0, 40) || 'Príliš žluťoučký kôň';
        const x = ts();
        const p = b.querySelector('#dprev') as HTMLElement;
        p.textContent = t;
        p.style.cssText = `font-family:'${curFont()}';font-size:${Math.min(36, curSize() * 1.6)}px;font-weight:${editor.isActive('bold') ? 700 : 400};font-style:${editor.isActive('italic') ? 'italic' : 'normal'};color:${x.color ?? '#111'};font-variant:${x.caps ?? 'normal'};text-transform:${x.upper ? 'uppercase' : 'none'};letter-spacing:${x.spacing ?? 0}pt;text-decoration:${editor.isActive('underline') || x.ulStyle ? 'underline' : editor.isActive('strike') || x.dstrike ? 'line-through' : 'none'};text-shadow:${x.tshadow ? '1px 1px 2px rgba(0,0,0,.35)' : 'none'}`;
      };
      prev();
      b.querySelectorAll('[data-c]').forEach((el: any) => (el.onclick = () => { ch().setColor(el.dataset.c).run(); b.querySelectorAll('[data-c]').forEach((x: any) => x.classList.toggle('on', x === el)); prev(); }));
      b.onclick = (e) => {
        const t = (e.target as HTMLElement).closest('[data-x]') as HTMLElement;
        if (!t) return;
        const x = t.dataset.x!;
        if (x === 'font') return fontPicker();
        if (x === 's-' || x === 's+') {
          stepSize(x === 's+' ? 1 : -1);
          (b.querySelector('#dsz') as HTMLElement).textContent = String(curSize());
        } else if (x.startsWith('st:')) {
          const v = x.slice(3);
          let c = ch();
          c = v.includes('b') ? c.setBold() : c.unsetBold();
          c = v.includes('i') ? c.setItalic() : c.unsetItalic();
          c.run();
          t.parentElement!.querySelectorAll('button').forEach((y) => y.classList.toggle('on', y === t));
        } else if (x.startsWith('ul:')) {
          const v = x.slice(3);
          if (v === 'none') ch().unsetUnderline().setMark('textStyle', { ulStyle: null }).removeEmptyTextStyle().run();
          else {
            const [k] = UL_TYPES[+v];
            if (k) ch().unsetUnderline().setMark('textStyle', { ulStyle: k }).run();
            else ch().setMark('textStyle', { ulStyle: null }).setUnderline().run();
          }
          t.parentElement!.querySelectorAll('button').forEach((y) => y.classList.toggle('on', y === t));
        } else if (x.startsWith('fx:')) {
          const k = x.slice(3);
          const on = !t.classList.contains('on');
          if (k === 'strike') ch().toggleStrike().run();
          else if (k === 'sup') ch().toggleSuperscript().run();
          else if (k === 'sub') ch().toggleSubscript().run();
          else if (k === 'caps') ch().setMark('textStyle', { caps: on ? 'small-caps' : null }).removeEmptyTextStyle().run();
          else ch().setMark('textStyle', { [k]: on ? '1' : null }).removeEmptyTextStyle().run();
          t.classList.toggle('on', on);
        } else if (x.startsWith('sp:')) {
          const v = +x.slice(3);
          ch().setMark('textStyle', { spacing: v ? String(v) : null }).removeEmptyTextStyle().run();
          t.parentElement!.querySelectorAll('button').forEach((y) => y.classList.toggle('on', y === t));
        }
        prev();
      };
    },
  );
}

// odsek
function paraAttrs() {
  return editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph');
}
function paraDialog() {
  const a = paraAttrs();
  const lh = a.lineHeight ? String(a.lineHeight) : '1.15';
  const stp = (k: string, v: string) => `<div class="stp"><button data-p="${k}:-">−</button><span id="pv-${k}">${v}</span><button data-p="${k}:+">+</button></div>`;
  const al = a.textAlign || 'left';
  openSheet(
    'Odsek',
    `<div class="sec">Zarovnanie</div><div class="seg">${[['left', 'al', 'Vľavo'], ['center', 'ac', 'Na stred'], ['right', 'ar', 'Vpravo'], ['justify', 'aj', 'Do bloku']].map(([k, ic, l]) => `<button data-p="al:${k}" class="${al === k ? 'on' : ''}">${I(ic, 20)}${l}</button>`).join('')}</div>
     <div class="sec">Riadkovanie</div><div class="chips">${['1', '1.15', '1.5', '2', '2.5', '3'].map((v) => `<button class="chip ${lh === v ? 'on' : ''}" data-p="lh:${v}">${v.replace('.', ',')}</button>`).join('')}</div>
     <div class="row2"><div><label>Medzera pred</label>${stp('sb', `${a.spaceBefore ?? 0} b`)}</div><div><label>Medzera za</label>${stp('sa', `${a.spaceAfter ?? 8} b`)}</div></div>
     <div class="sec">Odsadenie</div>
     <div class="row2"><div><label>Zľava</label>${stp('il', `${(a.indentLeft ?? 0).toFixed(2).replace('.', ',')} cm`)}</div><div><label>Sprava</label>${stp('ir', `${(a.indentRight ?? 0).toFixed(2).replace('.', ',')} cm`)}</div></div>
     <div class="seg" style="margin-top:10px"><button data-p="fl:0" class="${!a.firstLine ? 'on' : ''}">Žiadne</button><button data-p="fl:1.25" class="${a.firstLine > 0 ? 'on' : ''}">Prvý riadok</button><button data-p="fl:-1.25" class="${a.firstLine < 0 ? 'on' : ''}">Predsadenie</button></div>
     <div class="sec">Odrážky</div>${bulletGallery()}
     <div class="sec">Číslovanie</div>${numGallery()}`,
    (b) => {
      b.querySelectorAll('[data-bl]').forEach((el: any) => (el.onclick = () => setBullet(el.dataset.bl)));
      b.querySelectorAll('[data-nl]').forEach((el: any) => (el.onclick = () => setNum(el.dataset.nl)));
      b.querySelectorAll('[data-p]').forEach((el: any) => (el.onclick = () => {
        const [k, v] = el.dataset.p.split(':');
        const cur = paraAttrs();
        const step = (key: string, d: number, min = 0) => Math.max(min, Math.round(((cur[key] ?? (key === 'spaceAfter' ? 8 : 0)) + d) * 100) / 100);
        if (k === 'al') ch().setTextAlign(v).run();
        else if (k === 'lh') ch().setParaAttr({ lineHeight: v }).run();
        else if (k === 'sb') ch().setParaAttr({ spaceBefore: step('spaceBefore', v === '+' ? 6 : -6) }).run();
        else if (k === 'sa') ch().setParaAttr({ spaceAfter: step('spaceAfter', v === '+' ? 6 : -6) }).run();
        else if (k === 'il') ch().setParaAttr({ indentLeft: step('indentLeft', v === '+' ? 0.5 : -0.5) }).run();
        else if (k === 'ir') ch().setParaAttr({ indentRight: step('indentRight', v === '+' ? 0.5 : -0.5) }).run();
        else if (k === 'fl') ch().setParaAttr({ firstLine: +v }).run();
        const n = paraAttrs();
        const set = (id: string, t: string) => { const e = b.querySelector('#pv-' + id); if (e) e.textContent = t; };
        set('sb', `${n.spaceBefore ?? 0} b`);
        set('sa', `${n.spaceAfter ?? 8} b`);
        set('il', `${(n.indentLeft ?? 0).toFixed(2).replace('.', ',')} cm`);
        set('ir', `${(n.indentRight ?? 0).toFixed(2).replace('.', ',')} cm`);
        if (['al', 'lh', 'fl'].includes(k)) el.parentElement.querySelectorAll('button').forEach((y: any) => y.classList.toggle('on', y === el));
      }));
    },
  );
}
const BUL: [string, string][] = [['disc', '•'], ['circle', '○'], ['square', '■'], ['arrow', '➤'], ['check', '✓'], ['dash', '–']];
const NUM: [string, string, string][] = [['decimal', '1.', '2.'], ['decimal-paren', '1)', '2)'], ['lower-alpha', 'a)', 'b)'], ['upper-roman', 'I.', 'II.'], ['upper-alpha', 'A.', 'B.'], ['lower-roman', 'i.', 'ii.']];
const bulletGallery = () => `<div class="gal">${BUL.map(([k, s]) => `<button data-bl="${k}" class="${editor.isActive('bulletList', { listStyle: k }) ? 'on' : ''}">${s}<i></i>${s}<i></i></button>`).join('')}</div>`;
const numGallery = () => `<div class="gal">${NUM.map(([k, a, b]) => `<button data-nl="${k}" class="${editor.isActive('orderedList', { numStyle: k }) ? 'on' : ''}">${a}<i></i>${b}<i></i></button>`).join('')}</div>`;
function setBullet(k: string) {
  if (!editor.isActive('bulletList')) ch().toggleBulletList().run();
  ch().updateAttributes('bulletList', { listStyle: k }).run();
  closeSheet();
}
function setNum(k: string) {
  if (!editor.isActive('orderedList')) ch().toggleOrderedList().run();
  ch().updateAttributes('orderedList', { numStyle: k }).run();
  closeSheet();
}

function setStyle(v: string) {
  const c = ch();
  if (editor.isActive('blockquote') && v !== 'quote') c.lift('blockquote');
  if (v === 'h1' || v === 'h2' || v === 'h3') c.setHeading({ level: +v[1] as 1 | 2 | 3 }).setParaAttr({ pStyle: null });
  else if (v === 'quote') c.setParagraph().setBlockquote();
  else c.setParagraph().setParaAttr({ pStyle: v === 'normal' ? null : v });
  c.run();
}

// tabuľky
function insertTable(r: number, c: number) {
  ch().insertTable({ rows: r, cols: c, withHeaderRow: true }).run();
}
function quickTable() {
  const head = ['Položka', 'Množstvo', 'MJ', 'Cena/MJ', 'Spolu'];
  const row = (cells: string[], th = false) => ({ type: 'tableRow', content: cells.map((t) => ({ type: th ? 'tableHeader' : 'tableCell', attrs: th ? { bg: '#DCE6F7' } : {}, content: [{ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] }] })) });
  ch().insertContent({ type: 'table', content: [row(head, true), row(['', '', '', '', '']), row(['', '', '', '', '']), row(['Spolu', '', '', '', ''])] }).run();
}

// tvary ako SVG obrázky
const SHAPES: [string, string][] = [
  ['Obdĺžnik', '<rect x="4" y="4" width="152" height="92" rx="2" fill="#DCE6F7" stroke="#2F5496" stroke-width="3"/>'],
  ['Zaoblený', '<rect x="4" y="4" width="152" height="92" rx="18" fill="#E2F0D9" stroke="#548235" stroke-width="3"/>'],
  ['Kruh', '<ellipse cx="80" cy="50" rx="46" ry="46" fill="#FBE5D6" stroke="#C55A11" stroke-width="3"/>'],
  ['Elipsa', '<ellipse cx="80" cy="50" rx="74" ry="44" fill="#FFF2CC" stroke="#BF8F00" stroke-width="3"/>'],
  ['Šípka', '<path d="M6 36h100V12l48 38-48 38V64H6z" fill="#DCE6F7" stroke="#2F5496" stroke-width="3"/>'],
  ['Hviezda', '<path d="M80 4l13 30 33 3-25 22 8 33-29-17-29 17 8-33-25-22 33-3z" fill="#FFF2CC" stroke="#BF8F00" stroke-width="3"/>'],
  ['Trojuholník', '<path d="M80 6l72 88H8z" fill="#E2F0D9" stroke="#548235" stroke-width="3"/>'],
  ['Čiara', '<path d="M6 50h148" stroke="#111" stroke-width="4"/>'],
];
function shapeSrc(i: number) {
  return 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100" viewBox="0 0 160 100">${SHAPES[i][1]}</svg>`);
}
async function svgToPng(src: string, w = 320, h = 200): Promise<string> {
  return new Promise((res) => {
    const img = new window.Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')!.drawImage(img, 0, 0, w, h);
      res(c.toDataURL('image/png'));
    };
    img.src = src;
  });
}

// podpis
function signature() {
  openSheet(
    'Podpis',
    `<canvas id="sigpad"></canvas><div class="foot"><button class="btn" data-s="clear">Vymazať</button><button class="btn p" data-s="ok">Vložiť podpis</button></div>`,
    (b) => {
      const c = b.querySelector('#sigpad') as HTMLCanvasElement;
      const r = c.getBoundingClientRect();
      c.width = r.width * 2;
      c.height = r.height * 2;
      const x = c.getContext('2d')!;
      x.scale(2, 2);
      x.lineWidth = 2.6;
      x.lineCap = 'round';
      x.lineJoin = 'round';
      x.strokeStyle = '#1a2c6b';
      let drawing = false,
        any = false;
      c.onpointerdown = (e) => { drawing = true; any = true; x.beginPath(); x.moveTo(e.offsetX, e.offsetY); c.setPointerCapture(e.pointerId); };
      c.onpointermove = (e) => { if (!drawing) return; x.lineTo(e.offsetX, e.offsetY); x.stroke(); };
      c.onpointerup = () => (drawing = false);
      (b.querySelector('[data-s=clear]') as HTMLElement).onclick = () => { x.clearRect(0, 0, c.width, c.height); any = false; };
      (b.querySelector('[data-s=ok]') as HTMLElement).onclick = () => {
        if (!any) return toast('Najprv sa podpíš prstom');
        ch().setImage({ src: c.toDataURL('image/png'), width: '220' } as any).run();
        closeSheet();
      };
    },
  );
}
const SYMS = '€ $ £ ° ² ³ ½ ¼ ¾ ± × ÷ ≈ ≠ ≤ ≥ ∞ √ ‰ % § ¶ © ® ™ • · – — „ “ ‚ ‘ « » … → ← ↑ ↓ ↔ ✓ ✗ ★ ☆ ☐ ☑ ♦ ■ □ ● ○ Ø Ω μ π Σ Δ α β ∑ ∫ ⌀ ¹'.split(' ');

function headerFooter() {
  openSheet(
    'Hlavička a päta',
    `<div class="row2"><div><label>Hlavička (hore na každej strane)</label><textarea class="inp" id="hh">${esc(page.header)}</textarea></div></div>
     <div class="row2"><div><label>Päta (dole na každej strane)</label><textarea class="inp" id="ff">${esc(page.footer)}</textarea></div></div>
     <button class="tgl" id="pn"><span>${I('hash', 18)} Číslovať strany v päte</span><span class="tog ${page.pageNumbers ? 'on' : ''}"></span></button>`,
    (b) => {
      const pn = b.querySelector('#pn') as HTMLElement;
      pn.onclick = () => pn.querySelector('.tog')!.classList.toggle('on');
      sheetDone = () => {
        page.header = (b.querySelector('#hh') as HTMLTextAreaElement).value;
        page.footer = (b.querySelector('#ff') as HTMLTextAreaElement).value;
        page.pageNumbers = pn.querySelector('.tog')!.classList.contains('on');
        applyPage();
        scheduleSave();
      };
    },
  );
}
function datePicker() {
  const d = new Date();
  const mon = ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'];
  const days = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'];
  const p = (n: number) => String(n).padStart(2, '0');
  const f = [
    `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`,
    `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`,
    `${d.getDate()}. ${mon[d.getMonth()]} ${d.getFullYear()}`,
    `${days[d.getDay()]} ${d.getDate()}. ${mon[d.getMonth()]} ${d.getFullYear()}`,
    `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()} ${d.getHours()}:${p(d.getMinutes())}`,
    `${d.getHours()}:${p(d.getMinutes())}`,
  ];
  openSheet('Dátum a čas', `<div class="lst">${f.map((t) => `<button class="li" data-t="${t}">${t}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll('[data-t]').forEach((el: any) => (el.onclick = () => { ch().insertContent(el.dataset.t).run(); closeSheet(); })),
  );
}
function linkDialog() {
  const cur = editor.getAttributes('link').href ?? '';
  const sel = editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ');
  openSheet(
    'Odkaz',
    `<div class="row2"><div><label>Adresa (web, e-mail)</label><input class="inp" id="lu" value="${esc(cur)}" placeholder="www.priklad.sk"></div></div>
     <div class="row2"><div><label>Zobrazený text</label><input class="inp" id="lt" value="${esc(sel)}" placeholder="text odkazu"></div></div>
     <div class="foot">${cur ? '<button class="btn" data-l="rm">Odstrániť odkaz</button>' : ''}<button class="btn p" data-l="ok">Vložiť odkaz</button></div>`,
    (b) => {
      (b.querySelector('[data-l=ok]') as HTMLElement).onclick = () => {
        let u = (b.querySelector('#lu') as HTMLInputElement).value.trim();
        const t = (b.querySelector('#lt') as HTMLInputElement).value.trim() || u;
        if (!u) return;
        if (u.includes('@') && !u.includes(':')) u = 'mailto:' + u;
        else if (!/^[a-z]+:/i.test(u)) u = 'https://' + u;
        if (sel) ch().extendMarkRange('link').setLink({ href: u }).run();
        else ch().insertContent({ type: 'text', text: t, marks: [{ type: 'link', attrs: { href: u } }] }).run();
        closeSheet();
      };
      const rm = b.querySelector('[data-l=rm]') as HTMLElement;
      if (rm) rm.onclick = () => { ch().extendMarkRange('link').unsetLink().run(); closeSheet(); };
    },
  );
}
function commentDialog() {
  if (editor.state.selection.empty) return toast('Označ text, ku ktorému chceš pridať komentár');
  openSheet('Nový komentár', `<div class="row2"><div><textarea class="inp" id="ct" placeholder="Napíš komentár…"></textarea></div></div><div class="foot"><button class="btn p" data-c="ok">Pridať komentár</button></div>`, (b) => {
    (b.querySelector('[data-c=ok]') as HTMLElement).onclick = () => {
      const t = (b.querySelector('#ct') as HTMLTextAreaElement).value.trim();
      if (t) ch().setComment(t).run();
      closeSheet();
    };
  });
}
function commentsList() {
  const list: { text: string; date: string; pos: number; quote: string }[] = [];
  editor.state.doc.descendants((n, pos) => {
    const m = n.marks?.find((x) => x.type.name === 'comment');
    if (m && n.isText) {
      const last = list[list.length - 1];
      if (last && last.text === m.attrs.text && last.date === m.attrs.date) last.quote += n.text;
      else list.push({ text: m.attrs.text, date: m.attrs.date, pos, quote: n.text ?? '' });
    }
  });
  openSheet(
    `Komentáre (${list.length})`,
    list.length
      ? `<div class="lst">${list.map((c, i) => `<button class="li" data-i="${i}" style="flex-direction:column;align-items:flex-start;gap:2px"><span>${esc(c.text)}</span><small>„${esc(c.quote.slice(0, 50))}“ · ${esc(c.date)}</small></button>`).join('')}</div>`
      : '<div class="empty">Dokument nemá žiadne komentáre. Označ text a v karte Revízia ťukni na „Nový komentár“.</div>',
    (b) =>
      b.querySelectorAll('[data-i]').forEach((el: any) => (el.onclick = () => {
        const c = list[+el.dataset.i];
        closeSheet();
        editor.chain().focus().setTextSelection(c.pos + 1).extendMarkRange('comment').run();
        scrollToSel();
      })),
  );
}
function navigation() {
  const hs: { level: number; text: string; pos: number }[] = [];
  editor.state.doc.descendants((n, pos) => {
    if (n.type.name === 'heading') hs.push({ level: n.attrs.level, text: n.textContent, pos });
    if (n.type.name === 'paragraph' && n.attrs.pStyle === 'title') hs.push({ level: 0, text: n.textContent, pos });
  });
  openSheet(
    'Navigácia',
    hs.length
      ? `<div class="lst">${hs.map((h, i) => `<button class="li" data-i="${i}" style="padding-left:${10 + h.level * 14}px;font-weight:${h.level <= 1 ? 700 : 500}">${esc(h.text || '(prázdny nadpis)')}</button>`).join('')}</div>`
      : '<div class="empty">Dokument nemá nadpisy. Použi štýly Nadpis 1, 2 alebo 3 v karte Domov.</div>',
    (b) =>
      b.querySelectorAll('[data-i]').forEach((el: any) => (el.onclick = () => {
        closeSheet();
        editor.chain().focus().setTextSelection(hs[+el.dataset.i].pos + 1).run();
        scrollToSel();
      })),
  );
}
function scrollToSel() {
  setTimeout(() => {
    const { node } = editor.view.domAtPos(editor.state.selection.from);
    const el = (node.nodeType === 3 ? node.parentElement : node) as HTMLElement;
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 60);
}

// nájsť a nahradiť
function searchState() {
  return searchKey.getState(editor.state) as { q: string; results: { from: number; to: number }[]; index: number };
}
function setSearch(p: any) {
  editor.view.dispatch(editor.state.tr.setMeta(searchKey, p));
  const s = searchState();
  $('#fcount').textContent = s.q ? (s.results.length ? `${s.index + 1} z ${s.results.length}` : '0') : '';
  const r = s.results[s.index];
  if (r) {
    const dom = editor.view.domAtPos(r.from).node as any;
    (dom.nodeType === 3 ? dom.parentElement : dom)?.scrollIntoView({ block: 'center' });
  }
}
function openFind() {
  $('#findbar').classList.add('on');
  setTimeout(() => $<HTMLInputElement>('#fq').focus(), 50);
}
$<HTMLInputElement>('#fq').oninput = (e) => setSearch({ q: (e.target as HTMLInputElement).value, index: 0 });
function replaceCur(all: boolean) {
  const s = searchState();
  const rep = $<HTMLInputElement>('#fr').value;
  if (!s.results.length) return;
  const list = all ? [...s.results].reverse() : [s.results[s.index]];
  let tr = editor.state.tr;
  for (const r of list) {
    const marks = editor.state.doc.resolve(r.from + 1).marks();
    tr = rep ? tr.replaceWith(r.from, r.to, editor.schema.text(rep, marks)) : tr.delete(r.from, r.to);
  }
  editor.view.dispatch(tr);
  setSearch({});
  if (all) toast(`Nahradené: ${list.length}×`);
}

function stats() {
  const text = editor.getText();
  let paras = 0;
  editor.state.doc.descendants((n) => {
    if ((n.type.name === 'paragraph' || n.type.name === 'heading') && n.textContent.trim()) paras++;
  });
  return { words: editor.storage.characterCount.words(), chars: text.replace(/\n/g, '').length, paras };
}

// ---------------- export ----------------
function exportMenu() {
  openSheet(
    'Uložiť a zdieľať',
    `<div class="lst">
      <button class="li" data-e="docx"><span style="width:38px;height:38px;border-radius:10px;background:#2F6FE4;color:#fff;display:grid;place-items:center;font-weight:900">W</span><span>Word dokument (.docx)<small>otvoríš vo Worde, Google Docs…</small></span></button>
      <button class="li" data-e="pdf"><span style="width:38px;height:38px;border-radius:10px;background:#E5484D;color:#fff;display:grid;place-items:center;font-weight:900;font-size:12px">PDF</span><span>PDF<small>na tlač a posielanie</small></span></button>
      <button class="li" data-e="txt"><span style="width:38px;height:38px;border-radius:10px;background:#4B5058;color:#fff;display:grid;place-items:center;font-weight:900;font-size:11px">TXT</span><span>Čistý text (.txt)<small>bez formátovania</small></span></button>
      <button class="li" data-e="print"><span style="width:38px;height:38px;border-radius:10px;background:var(--soft);display:grid;place-items:center">${I('print', 20)}</span><span>Tlačiť<small>cez tlačiareň v telefóne</small></span></button>
    </div>`,
    (b) => b.querySelectorAll('[data-e]').forEach((el: any) => (el.onclick = () => { closeSheet(); doExport(el.dataset.e); })),
  );
}
function usedFonts() {
  const s = new Set<string>([page.defaultFont, 'Cambria']);
  editor.state.doc.descendants((n) => {
    for (const m of n.marks ?? []) if (m.type.name === 'textStyle' && m.attrs.fontFamily) s.add(m.attrs.fontFamily.replace(/["']/g, '').split(',')[0]);
  });
  return [...s];
}
function printHtml() {
  const { w, h } = pageDims();
  const cssText = [...document.styleSheets]
    .map((ss) => {
      try {
        return [...ss.cssRules].map((r) => r.cssText).join('\n');
      } catch {
        return '';
      }
    })
    .join('\n')
    .replace(/@font-face[^}]*}/g, '');
  const m = page.margins;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${cssText}
@page{size:${(w / MM).toFixed(1)}mm ${(h / MM).toFixed(1)}mm;margin:${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm;${hfCss()}}
html,body{background:${page.color ?? '#fff'};margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ProseMirror{white-space:pre-wrap}
.pagebreak{break-after:page;border:0!important;height:0;margin:0!important}.pagebreak span{display:none}
.cmt{background:none!important;border:0!important}.hit{background:none!important}
.hiddenText{display:none}
${docCss.textContent}
html,body{height:auto!important}.ProseMirror{min-height:0!important;padding-bottom:0!important}.ProseMirror>:last-child{margin-bottom:0!important}.ProseMirror .ProseMirror-trailingBreak{display:none}
.pwm{position:fixed;left:0;top:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:0}
.pwm span{transform:rotate(-45deg);font-size:${Math.round(w / Math.max(4, (page.watermark ?? '').length) * 1.1)}px;font-weight:800;color:rgba(160,160,160,.28);white-space:nowrap;font-family:Calibri,Carlito,sans-serif}
.pbd{position:fixed;left:-${(m.left - 0.6).toFixed(2)}cm;right:-${(m.right - 0.6).toFixed(2)}cm;top:-${(m.top - 0.6).toFixed(2)}cm;bottom:-${(m.bottom - 0.6).toFixed(2)}cm;border:1.2pt solid #7F7F7F;pointer-events:none}
</style></head><body class="${page.columns === 2 ? 'cols2' : page.columns === 3 ? 'cols3' : ''}">${page.watermark ? `<div class="pwm"><span>${esc(page.watermark)}</span></div>` : ''}${page.border ? '<div class="pbd"></div>' : ''}<div class="ProseMirror" style="position:relative;z-index:1">${editor.getHTML()}</div></body></html>`;
}
/** Hlavička, päta a čísla strán pri tlači a v PDF (okraje strany v @page). */
function hfCss() {
  const q = (t: string) => '"' + t.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ') + '"';
  const st = 'font-family:Calibri,Carlito,sans-serif;font-size:9pt;color:#6B7079;white-space:pre';
  let css = '';
  if (page.header) css += `@top-right{content:${q(page.header)};${st};vertical-align:middle}`;
  const pn = page.pageNumbers ? ` ${q(page.footer ? '   ' : '')} ${q(tr('Strana'))} " " counter(page) " " ${q(tr('z'))} " " counter(pages)` : '';
  if (page.footer || page.pageNumbers) css += `@bottom-center{content:${page.footer ? q(page.footer) : '""'}${pn};${st};vertical-align:middle}`;
  return css;
}
async function doExport(kind: string) {
  const name = docName;
  if (kind === 'docx') {
    toast('Pripravujem Word dokument…');
    try {
      const b64 = await toDocx(editor.getJSON() as any, page, name);
      post({ type: 'export', format: 'docx', name, b64 });
    } catch (e: any) {
      toast('Chyba pri vytváraní .docx: ' + e.message);
    }
  } else if (kind === 'txt') post({ type: 'export', format: 'txt', name, text: editor.getText({ blockSeparator: '\n\n' }) });
  else post({ type: kind === 'print' ? 'print' : 'export', format: 'pdf', name, html: printHtml(), fonts: usedFonts(), page });
}

// ---------------- akcie ----------------
function act(a: string, el: HTMLElement) {
  const v = el.dataset.v ?? '';
  switch (a) {
    case 'back': save(true); return post({ type: 'back' });
    case 'rename': return renameDialog();
    case 'undo': return ch().undo().run();
    case 'redo': return ch().redo().run();
    case 'export': return exportMenu();
    case 'more': return moreMenu();
    case 'shclose': return closeSheet();
    case 'collapse': document.body.classList.toggle('collapsed'); renderTabs(); return positionInfo();
    case 'expand': document.body.classList.remove('kb', 'collapsed'); (document.activeElement as HTMLElement)?.blur(); editor.commands.blur(); return;
    case 'hideKb': editor.commands.blur(); (document.activeElement as HTMLElement)?.blur(); return;
    case 'fontPicker': return fontPicker();
    case 'sizePicker': return sizePicker();
    case 'grow': return stepSize(1);
    case 'shrink': return stepSize(-1);
    case 'casePicker': return casePicker();
    case 'clear': return ch().unsetAllMarks().setParaAttr({ lineHeight: null, spaceBefore: null, spaceAfter: null, indentLeft: 0, indentRight: 0, firstLine: 0, shade: null, border: null }).run();
    case 'bold': return ch().toggleBold().run();
    case 'italic': return ch().toggleItalic().run();
    case 'underline': return ts().ulStyle ? ch().setMark('textStyle', { ulStyle: null }).removeEmptyTextStyle().run() : ch().toggleUnderline().run();
    case 'ulPicker': return ulPicker();
    case 'strike': return ch().toggleStrike().run();
    case 'sup': return ch().toggleSuperscript().run();
    case 'sub': return ch().toggleSubscript().run();
    case 'colorPicker': return pickColor('Farba písma', ts().color, (c) => { c ? ch().setColor(c).run() : ch().unsetColor().run(); const x = $('#curColor'); if (x) x.style.background = c ?? '#111'; const q = $('#qColor'); if (q) q.style.background = c ?? '#111'; });
    case 'hlPicker':
      return openSheet('Zvýraznenie textu', `<div class="cgrid">${['#FFFF00', '#FFE36E', '#B6F0C8', '#00FF00', '#BFDDFF', '#00FFFF', '#FFC9D6', '#FF66CC', '#E6D4FF', '#FFD9B3', '#D9D9D9', '#A6A6A6'].map((c) => `<button data-c="${c}" style="background:${c}"></button>`).join('')}</div><div class="lst" style="margin-top:10px"><button class="li" data-c="none">Bez zvýraznenia</button></div>`, (b) =>
        b.querySelectorAll('[data-c]').forEach((x: any) => (x.onclick = () => { x.dataset.c === 'none' ? ch().unsetHighlight().run() : ch().setHighlight({ color: x.dataset.c }).run(); const h = $('#curHl'); if (h && x.dataset.c !== 'none') h.style.background = x.dataset.c; closeSheet(); })));
    case 'fontDialog': return fontDialog();
    case 'alignLeft': return ch().setTextAlign('left').run();
    case 'alignCenter': return ch().setTextAlign('center').run();
    case 'alignRight': return ch().setTextAlign('right').run();
    case 'alignJustify': return ch().setTextAlign('justify').run();
    case 'paraDialog': return paraDialog();
    case 'indent':
      if (editor.isActive('listItem')) return ch().sinkListItem('listItem').run();
      if (editor.isActive('taskItem')) return ch().sinkListItem('taskItem').run();
      return ch().setParaAttr({ indentLeft: Math.round(((paraAttrs().indentLeft ?? 0) + 1.25) * 100) / 100 }).run();
    case 'outdent':
      if (editor.isActive('listItem')) return ch().liftListItem('listItem').run();
      if (editor.isActive('taskItem')) return ch().liftListItem('taskItem').run();
      return ch().setParaAttr({ indentLeft: Math.max(0, Math.round(((paraAttrs().indentLeft ?? 0) - 1.25) * 100) / 100) }).run();
    case 'marks': showMarks = !showMarks; $('#paper').classList.toggle('marks', showMarks); return tab === 'view' ? renderBody() : refresh();
    case 'bullet': return ch().toggleBulletList().run();
    case 'ordered': return ch().toggleOrderedList().run();
    case 'bulletPicker': return openSheet('Odrážky', bulletGallery(), (b) => b.querySelectorAll('[data-bl]').forEach((x: any) => (x.onclick = () => setBullet(x.dataset.bl))));
    case 'numPicker': return openSheet('Číslovanie', numGallery(), (b) => b.querySelectorAll('[data-nl]').forEach((x: any) => (x.onclick = () => setNum(x.dataset.nl))));
    case 'task': return ch().toggleTaskList().run();
    case 'bordersPicker':
      return openSheet('Ohraničenie a tieňovanie odseku', `<div class="lst"><button class="li" data-b="border">${I('borders', 20)} Rámček okolo odseku</button><button class="li" data-b="none">Bez rámčeka a tieňa</button></div><div class="sec">Tieňovanie</div>${colorGrid()}`, (b) => {
        b.querySelectorAll('[data-b]').forEach((x: any) => (x.onclick = () => { x.dataset.b === 'border' ? ch().setParaAttr({ border: '1' }).run() : ch().setParaAttr({ border: null, shade: null }).run(); closeSheet(); }));
        b.querySelectorAll('[data-c]').forEach((x: any) => (x.onclick = () => { ch().setParaAttr({ shade: x.dataset.c }).run(); closeSheet(); }));
      });
    case 'sortPicker':
      return openSheet('Zoradiť odseky', `<div class="lst"><button class="li" data-s="1">Zoradiť A → Z</button><button class="li" data-s="-1">Zoradiť Z → A</button></div><div class="empty">Zoradia sa označené odseky alebo položky zoznamu.</div>`, (b) =>
        b.querySelectorAll('[data-s]').forEach((x: any) => (x.onclick = () => { sortParagraphs(+x.dataset.s); closeSheet(); })));
    case 'style': return setStyle(v);
    // vložiť
    case 'insTable': return insertTable(tR, tC);
    case 'quickTable': return quickTable();
    case 'image': return post({ type: 'pick', what: 'image' });
    case 'camera': return post({ type: 'pick', what: 'camera' });
    case 'scanText': return post({ type: 'pick', what: 'scan' });
    case 'shapes':
      return openSheet('Tvary', `<div class="shapes">${SHAPES.map(([l], i) => `<button data-i="${i}" title="${l}"><img src="${shapeSrc(i)}" style="width:64px;height:40px"></button>`).join('')}</div>`, (b) =>
        b.querySelectorAll('[data-i]').forEach((x: any) => (x.onclick = async () => { const png = await svgToPng(shapeSrc(+x.dataset.i)); ch().setImage({ src: png, width: '200' } as any).run(); closeSheet(); })));
    case 'textbox': return ch().insertTextBox().run();
    case 'headerFooter': return headerFooter();
    case 'pageNumbers': page.pageNumbers = !page.pageNumbers; applyPage(); scheduleSave(); toast(page.pageNumbers ? 'Strany sa budú číslovať v päte' : 'Číslovanie strán vypnuté'); return renderBody();
    case 'datePicker': return datePicker();
    case 'signature': return signature();
    case 'symbols':
      return openSheet('Symbol', `<div class="syms">${SYMS.map((s) => `<button data-s="${s}">${s}</button>`).join('')}</div>`, (b) =>
        b.querySelectorAll('[data-s]').forEach((x: any) => (x.onclick = () => { ch().insertContent(x.dataset.s).run(); toast(`Vložené ${x.dataset.s}`); })));
    case 'link': return linkDialog();
    case 'comment': return commentDialog();
    case 'comments': return commentsList();
    case 'pageBreak': return ch().setPageBreak().run();
    case 'hr': return ch().setHorizontalRule().run();
    // tabuľka a obrázok
    case 'rowBefore': return ch().addRowBefore().run();
    case 'rowAfter': return ch().addRowAfter().run();
    case 'colBefore': return ch().addColumnBefore().run();
    case 'colAfter': return ch().addColumnAfter().run();
    case 'delRow': return ch().deleteRow().run();
    case 'delCol': return ch().deleteColumn().run();
    case 'delTable': return ch().deleteTable().run();
    case 'mergeCells': return ch().mergeCells().run() || toast('Označ viac buniek (potiahni prstom cez bunky)');
    case 'splitCell': return ch().splitCell().run();
    case 'headerRow': return ch().toggleHeaderRow().run();
    case 'cellColor': return pickColor('Farba bunky', undefined, (c) => ch().setCellAttribute('bg', c).run(), 'Bez farby');
    case 'imgSize': return ch().updateAttributes('image', { width: v === '100%' ? '100%' : v, height: null }).run();
    case 'delSel': return ch().deleteSelection().run();
    // rozloženie
    case 'margins': page.margins = { ...MARGINS[v].m }; applyPage(); scheduleSave(); return renderBody();
    case 'customMargins': return customMargins();
    case 'orient': page.orientation = v as any; applyPage(); scheduleSave(); return renderBody();
    case 'psize': page.size = v; applyPage(); scheduleSave(); return renderBody();
    case 'cols': page.columns = +v; applyPage(); scheduleSave(); return renderBody();
    case 'watermark':
      return openSheet('Vodoznak', `<div class="lst">${['DÔVERNÉ', 'KONCEPT', 'VZOR', 'KÓPIA', 'NEPLATNÉ'].map((t) => `<button class="li" data-w="${t}">${t}</button>`).join('')}<button class="li" data-w="__own">Vlastný text…</button><button class="li" data-w="">Bez vodoznaku</button></div>`, (b) =>
        b.querySelectorAll('[data-w]').forEach((x: any) => (x.onclick = async () => {
          let w = x.dataset.w;
          if (w === '__own') {
            const t = await askText('Vodoznak', 'Text vodoznaku', page.watermark ?? '');
            if (t === null) return;
            w = t;
          }
          page.watermark = w || null;
          applyPage(); scheduleSave(); closeSheet(); renderBody();
        })));
    case 'pageColor': return pickColor('Farba strany', page.color ?? undefined, (c) => { page.color = c; applyPage(); scheduleSave(); renderBody(); }, 'Biela');
    case 'pageBorder': page.border = !page.border; applyPage(); scheduleSave(); return renderBody();
    case 'defFont': return fontPicker((n) => { page.defaultFont = n; applyPage(); scheduleSave(); renderBody(); }, page.defaultFont);
    // revízia / zobraziť
    case 'spell': spell = !spell; editor.view.dom.setAttribute('spellcheck', String(spell)); toast(spell ? 'Kontrola pravopisu zapnutá (podľa klávesnice telefónu)' : 'Kontrola pravopisu vypnutá'); return renderBody();
    case 'find': return openFind();
    case 'fprev': { const s = searchState(); return setSearch({ index: s.results.length ? (s.index - 1 + s.results.length) % s.results.length : 0 }); }
    case 'fnext': { const s = searchState(); return setSearch({ index: s.results.length ? (s.index + 1) % s.results.length : 0 }); }
    case 'fclose': $('#findbar').classList.remove('on'); $<HTMLInputElement>('#fq').value = ''; return setSearch({ q: '' });
    case 'frep': return replaceCur(false);
    case 'frepall': return replaceCur(true);
    case 'viewPage': mobileView = false; rememberView(); document.body.classList.remove('mobile'); applyPage(); toast('Zobrazenie strany – priblíž si text lupou alebo prstami'); return renderBody();
    case 'viewMobile': mobileView = true; rememberView(); document.body.classList.add('mobile'); applyPage(); return renderBody();
    case 'toggleView': mobileView = !mobileView; rememberView(); document.body.classList.toggle('mobile', mobileView); applyPage(); return tab === 'view' ? renderBody() : refresh();
    case 'ruler': showRuler = !showRuler; drawRuler(); return renderBody();
    case 'navigation': return navigation();
  }
}
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const tb = t.closest('[data-tab]') as HTMLElement;
  if (tb) {
    const same = tab === tb.dataset.tab && !document.body.classList.contains('collapsed');
    tab = tb.dataset.tab!;
    document.body.classList.toggle('collapsed', same);
    renderTabs();
    renderBody();
    return;
  }
  const el = t.closest('[data-a]') as HTMLElement;
  if (el) act(el.dataset.a!, el);
});
// tlačidlá pásu nesmú zobrať fokus editoru (inak by zmizla klávesnica a výber)
document.getElementById('ribbon')!.addEventListener('mousedown', (e) => {
  if (!(e.target as HTMLElement).closest('input')) e.preventDefault();
});
document.getElementById('ctx')!.addEventListener('mousedown', (e) => e.preventDefault());

function sortParagraphs(dir: number) {
  const { $from, $to } = editor.state.selection;
  const range = $from.blockRange($to);
  if (!range) return;
  const parent = range.parent;
  const items: any[] = [];
  for (let i = range.startIndex; i < range.endIndex; i++) items.push(parent.child(i));
  if (items.length < 2) return toast('Označ aspoň dva odseky alebo položky');
  const sorted = [...items].sort((a, b) => dir * a.textContent.localeCompare(b.textContent, 'sk'));
  const tr = editor.state.tr.replaceWith(range.start, range.end, sorted);
  editor.view.dispatch(tr);
}
function customMargins() {
  const m = page.margins;
  const f = (k: string, l: string) => `<div><label>${l} (cm)</label><input class="inp" type="number" step="0.1" min="0" id="m-${k}" value="${(m as any)[k]}"></div>`;
  openSheet('Vlastné okraje', `<div class="row2">${f('top', 'Hore')}${f('bottom', 'Dole')}</div><div class="row2">${f('left', 'Vľavo')}${f('right', 'Vpravo')}</div>`, (b) => {
    sheetDone = () => {
      for (const k of ['top', 'bottom', 'left', 'right']) {
        const v = parseFloat((b.querySelector('#m-' + k) as HTMLInputElement).value.replace(',', '.'));
        if (!isNaN(v)) (page.margins as any)[k] = Math.max(0, Math.min(10, v));
      }
      applyPage();
      scheduleSave();
      renderBody();
    };
  });
}
function renameDialog() {
  openSheet('Názov dokumentu', `<div class="row2"><div><input class="inp" id="nn" value="${esc(docName)}"></div></div>`, (b) => {
    const i = b.querySelector('#nn') as HTMLInputElement;
    setTimeout(() => { i.focus(); i.select(); }, 250);
    sheetDone = () => {
      const v = i.value.trim();
      if (v && v !== docName) {
        docName = v;
        post({ type: 'rename', name: v });
        updateTitle();
      }
    };
  });
}
function moreMenu() {
  const st = stats();
  openSheet(
    docName,
    `<div class="lst">
      <button class="li" data-m="rename">${I('pencil', 20)} Premenovať</button>
      <button class="li" data-m="find">${I('find', 20)} Nájsť a nahradiť</button>
      <button class="li" data-m="nav">${I('nav', 20)} Navigácia podľa nadpisov</button>
      <button class="li" data-m="print">${I('print', 20)} Tlačiť</button>
      <button class="li" data-m="info">${I('info', 20)} <span>Vlastnosti<small>${st.words} slov · ${st.chars} znakov · ${pageCount} ${pageCount === 1 ? 'strana' : 'strán'}</small></span></button>
    </div>`,
    (b) =>
      b.querySelectorAll('[data-m]').forEach((x: any) => (x.onclick = () => {
        const m = x.dataset.m;
        closeSheet();
        setTimeout(() => (m === 'rename' ? renameDialog() : m === 'find' ? openFind() : m === 'nav' ? navigation() : m === 'print' ? doExport('print') : null), 260);
      })),
  );
}

// ---------------- ukladanie ----------------
function scheduleSave() {
  if (!loaded) return;
  saveState = 'Ukladám…';
  updateTitle();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => save(), 900);
}
function save(now = false) {
  if (!loaded) return;
  clearTimeout(saveTimer);
  const text = editor.getText({ blockSeparator: '\n' });
  post({ type: 'save', doc: editor.getJSON(), page, words: editor.storage.characterCount.words(), pages: pageCount, preview: text.slice(0, 20000), now });
  saveState = 'Uložené';
  updateTitle();
}

function esc(s: string) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let thenAction: string | null = null;
function runThen() {
  if (thenAction !== 'pdf') return;
  thenAction = null;
  setTimeout(() => doExport('pdf'), 700);
}

// ---------------- správy z appky ----------------
function handle(m: any) {
  switch (m.type) {
    case 'load': {
      setLang(m.lang, '#editor, .hdrtxt, .ftrtxt, .wm');
      thenAction = m.then ?? null;
      if (m.fontBase) {
        FONT_BASE = m.fontBase;
        loadFonts();
      }
      docName = m.name ?? docName;
      page = { ...defaultPage(), ...(m.page ?? {}) };
      if (m.doc) editor.commands.setContent(m.doc, { emitUpdate: false });
      else if (m.html) editor.commands.setContent(m.html, { emitUpdate: false });
      else if (m.docxB64) {
        importDocx(m.docxB64);
        return;
      }
      loaded = true;
      applyPage();
      renderBody();
      refresh();
      updateUndo();
      if (m.isNew) setTimeout(() => editor.commands.focus('end'), 300);
      if (m.html && !m.doc) scheduleSave();
      runThen();
      break;
    }
    case 'insertImage':
      ch().setImage({ src: m.src, width: String(Math.min(480, m.width ?? 400)) } as any).run();
      break;
    case 'insertText': {
      const paras = String(m.text).split(/\n{2,}/).map((p) => ({ type: 'paragraph', content: p.trim() ? [{ type: 'text', text: p.replace(/\n/g, ' ').trim() }] : [] }));
      ch().insertContent(paras).run();
      toast('Text zo skenu vložený');
      break;
    }
    case 'toast':
      toast(m.text);
      break;
    case 'saveNow':
      save(true);
      break;
  }
}
async function importDocx(b64: string) {
  toast('Otváram Word dokument…');
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  let done = false;
  try {
    // vlastné načítanie so zachovaním formátovania
    const r = await docxToHtml(buf.buffer);
    page = { ...page, ...r.page, margins: { ...page.margins, ...(r.page.margins ?? {}) } };
    editor.commands.setContent(r.html, { emitUpdate: false });
    done = true;
  } catch (e) {
    console.log('docx import fallback', e);
  }
  if (!done) try {
    const mammoth: any = await import('mammoth/mammoth.browser.js');
    const r = await mammoth.convertToHtml(
      { arrayBuffer: buf.buffer },
      {
        styleMap: ["p[style-name='Title'] => p[data-style='title']:fresh", "p[style-name='Subtitle'] => p[data-style='subtitle']:fresh", "p[style-name='No Spacing'] => p[data-style='nospacing']:fresh", 'u => u', 'strike => s'],
        convertImage: mammoth.images.imgElement((img: any) => img.read('base64').then((d: string) => ({ src: `data:${img.contentType};base64,${d}` }))),
      },
    );
    editor.commands.setContent(r.value || '<p></p>', { emitUpdate: false });
  } catch (e: any) {
    toast('Súbor sa nepodarilo otvoriť: ' + e.message);
  }
  loaded = true;
  setTimeout(runThen, 50);
  applyPage();
  renderBody();
  refresh();
  scheduleSave();
}
(window as any).__skenko = handle;
window.addEventListener('message', (e: any) => { try { handle(typeof e.data === 'string' ? JSON.parse(e.data) : e.data); } catch {} });
document.addEventListener('message', (e: any) => { try { handle(JSON.parse(e.data)); } catch {} });

post({ type: 'ready' });
if (!RN) {
  // samostatný režim (test v prehliadači)
  import('./demo').then((d) => handle({ type: 'load', name: 'Ponuka – kúpeľňa Novák', html: d.DEMO }));
}
