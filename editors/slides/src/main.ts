import '../../shared/polyfills.js';
import { tileIcon, toolIcon } from '../../shared/toolIcons';
// SKENKO Slides – editor prezentácií (WebView v appke).
import '../../text/src/style.css';
import './style.css';
import { setLang, tr } from '../../shared/i18n';
import { askText, confirmBox, setDialogAccent } from '../../shared/dialog';
import { FONTS, fontFaceCss } from '../../text/src/fonts';
import { I } from './icons';
import { Anim, ChartData, Deck, El, LAYOUTS, ShapeKind, Slide, THEMES, Transition, VARIANTS, col, deckText, makeSlide, mix, newDeck, themeById, uid } from './model';
import { fitTexts, renderSlide, shapePath } from './render';
import { $, S, canRedo, canUndo, doRedo, doUndo, emit, esc, on, post, resetHistory, selEl, slide, snapshot } from './state';
import { closeSheet, fontPicker, listSheet, openSheet, pickColor, sizePicker, toast } from './ui';
import { bindCanvas, cleanHtml, drawSel, enterEdit, execText, exitEdit, layoutStage, renderCanvas, renderThumbs, rerenderEl, select, setPending, stripInline, txNode, updateThumb } from './canvas';
import { startShow, setExternal, stopShow, gotoStep, setBlack, next as showNext, prev as showPrev } from './present';
import { buildTemplate, setTemplateLang } from './templates';
import { EN_SLIDES } from './en';

const FONT_BASE: string = (window as any).__FONT_BASE ?? './fonts/';
setDialogAccent('#EE7A1B');

// ---------------- kostra ----------------
document.getElementById('app')!.innerHTML = `
<header id="top">
  <button class="ib" data-a="back">${I('back', 24, 2)}</button>
  <button id="title" data-a="rename"><b>Prezentácia</b><small>Uložené</small></button>
  <button class="ib" data-a="undo" id="bUndo">${I('undo', 21, 2)}</button>
  <button class="ib" data-a="play" id="bPlay" style="background:rgba(255,255,255,.22)">${I('play', 18, 2)}</button>
  <button class="ib share" data-a="export">${I('share', 18, 2.1)}</button>
  <button class="ib" data-a="more">${I('more', 22, 2.4)}</button>
</header>
<div id="main">
  <div id="stagewrap"><div id="stage"><div id="canvas"></div><div id="ov"></div></div></div>
  <div id="thumbs"></div>
  <div id="notesbox"><b>Poznámky pre prednášajúceho</b><textarea id="notes" rows="2" placeholder="Ťuknite a pridajte poznámky…"></textarea></div>
</div>
<div id="ctx"></div>
<div id="ribbon"><div id="tabs"></div><div id="quick"></div><div id="rbody"></div></div>
<div id="veil"></div>
<div id="sheet"><div class="grab"></div><div class="shh"><b id="shTitle"></b><button class="btn p" data-a="shclose">Hotovo</button></div><div id="shbody"></div></div>
<div id="toast"></div>
<div id="show"></div>`;

const fontStyle = document.createElement('style');
fontStyle.textContent = fontFaceCss(FONT_BASE);
document.head.appendChild(fontStyle);
document.body.classList.add('collapsed');

// ---------------- pás kariet ----------------
const TABS: [string, string][] = [
  ['home', 'Domov'],
  ['insert', 'Vložiť'],
  ['design', 'Návrh'],
  ['trans', 'Prechody'],
  ['anim', 'Animácie'],
  ['show', 'Prezentácia'],
];
function renderTabs() {
  $('#tabs').innerHTML =
    TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === S.tab && !document.body.classList.contains('collapsed') ? 'on' : ''}">${l}</button>`).join('') +
    `<button class="tg" data-a="collapse">${I(document.body.classList.contains('collapsed') ? 'up' : 'chev', 20, 2.2, '#6b7079')}</button>`;
}
const rb = (a: string, inner: string, extra = '') => `<button class="rb" data-a="${a}" ${extra}>${inner}</button>`;
const vi = (a: string, ic: string, l: string, cls = '', extra = '') => `<button class="vi ${cls}" data-a="${a}" ${extra}><span class="ic">${tileIcon(ic, I(ic, 22, 1.8))}</span>${l}</button>`;

function txState() {
  const e = selEl();
  const st = { b: !!e?.bold, i: false, u: false, s: false, al: e?.align ?? 'l', ul: false, ol: false, size: e?.size ?? 20, font: e ? (e.font === '+t' ? S.deck.theme.tfont : e.font || S.deck.theme.font) : S.deck.theme.font };
  if (S.editing) {
    try {
      st.b = document.queryCommandState('bold');
      st.i = document.queryCommandState('italic');
      st.u = document.queryCommandState('underline');
      st.s = document.queryCommandState('strikeThrough');
      st.ul = document.queryCommandState('insertUnorderedList');
      st.ol = document.queryCommandState('insertOrderedList');
      const n = getSelection()?.anchorNode;
      const el = (n?.nodeType === 3 ? n.parentElement : (n as HTMLElement)) as HTMLElement | null;
      if (el) {
        const cs = getComputedStyle(el);
        st.size = Math.round(parseFloat(cs.fontSize));
        st.font = cs.fontFamily.split(',')[0].replace(/["']/g, '');
      }
    } catch {}
  } else if (e?.html) {
    st.ul = /<ul/.test(e.html);
    st.ol = /<ol/.test(e.html);
  }
  return st;
}

function homeBody() {
  const st = txState();
  const on = (b: boolean) => (b ? 'on' : '');
  return `
  <div class="grp"><div class="row">
    <button class="dd font" data-a="font"><span>${esc(st.font)}</span>${I('chev', 14, 2.4)}</button>
    <button class="dd size" data-a="size"><span>${st.size}</span>${I('chev', 14, 2.4)}</button>
    ${rb('grow', I('aplus', 20))}${rb('shrink', I('aminus', 20))}${rb('clearFmt', I('clear', 20))}
  </div><div class="row">
    ${rb('bold', '<b>B</b>', `class="rb ${on(st.b)}"`)}${rb('italic', '<i style="font-family:Georgia,serif;font-size:18px">I</i>', `class="rb ${on(st.i)}"`)}${rb('underline', '<u>U</u>', `class="rb ${on(st.u)}"`)}${rb('strike', '<s>ab</s>', `class="rb ${on(st.s)}"`)}
    <span class="sep"></span>
    <button class="rb" data-a="color"><span class="clr">A<i style="background:${col(selEl()?.color ?? 'tx', S.deck.theme, !!slide()?.alt)}"></i></span></button>
    <button class="rb" data-a="hl"><span class="clr">${I('hl', 18, 1.8)}<i style="background:#FFE36E"></i></span></button>
  </div><div class="glab">Písmo</div></div>
  <div class="grp"><div class="row">
    ${(['l', 'c', 'r', 'j'] as const).map((a) => rb('align', I({ l: 'al', c: 'ac', r: 'ar', j: 'aj' }[a]), `data-v="${a}" class="rb ${on(st.al === a)}"`)).join('')}
    <span class="sep"></span>
    ${(['t', 'm', 'b'] as const).map((a) => rb('valign', I('v' + a), `data-v="${a}" class="rb ${on((selEl()?.va ?? 't') === a)}"`)).join('')}
  </div><div class="row">
    ${rb('ul', I('list'), `class="rb ${on(st.ul)}"`)}${rb('ol', I('olist'), `class="rb ${on(st.ol)}"`)}${rb('outdent', I('indout'))}${rb('indent', I('indin'))}${rb('lsp', I('lsp'))}
  </div><div class="glab">Odsek</div></div>
  <div class="grp"><div class="vg" style="padding:4px 0 2px">${vi('newSlide', 'slide', 'Nová snímka')}${vi('layout', 'layout', 'Rozloženie')}${vi('dupSlide', 'dup', 'Duplikovať')}${vi('arrange', 'arrange', 'Usporiadať')}</div><div class="glab" style="margin-top:6px">Snímky</div></div>`;
}

function insertBody() {
  return `<div class="sec">Objekty</div><div class="vg">
    ${vi('textbox', 'textbox', 'Textové pole')}${vi('image', 'image', 'Obrázok')}${vi('camera', 'cam', 'Fotoaparát')}${vi('shapes', 'shapes', 'Tvary')}
    ${vi('line', 'line', 'Čiara')}${vi('arrowLine', 'arrow', 'Šípka')}${vi('table', 'table', 'Tabuľka')}${vi('chart', 'chart', 'Graf')}
  </div><div class="sec">Snímky</div><div class="vg">${vi('newSlide', 'slide', 'Nová snímka', 'y')}${vi('dupSlide', 'dup', 'Duplikovať')}${vi('layout', 'layout', 'Rozloženie')}${vi('symbol', 'omega', 'Symbol')}</div>`;
}

function themeThumb(themeId: string, variant = 0) {
  const t = applyVariant(themeById(themeId), variant);
  const d: Deck = { v: 1, w: S.deck.w, h: S.deck.h, theme: t, slides: [] };
  const s = makeSlide('title', t, d.w, d.h, { title: `<p>${t.name}</p>`, subtitle: '<p>Podnadpis</p>' });
  return { d, s };
}
function applyVariant(t: ReturnType<typeof themeById>, v: number) {
  const [b2, acc] = VARIANTS[v] ?? ['', ''];
  if (b2) t.bg2 = b2;
  if (acc) t.acc = acc;
  return t;
}

function designBody() {
  const t = S.deck.theme;
  return `<div class="sec">Motívy</div><div class="thg" id="thg">${THEMES.map((x) => `<button data-a="theme" data-v="${x.id}" class="${t.id === x.id ? 'on' : ''}"><div class="tp" data-th="${x.id}"></div>${x.name}</button>`).join('')}</div>
  <div class="sec">Farebné varianty</div><div class="sw">${VARIANTS.map(([b, a], i) => {
    const base = themeById(t.id === 'pptx' ? 'stavba' : t.id);
    return `<button data-a="variant" data-v="${i}" class="${(t as any).variant === i || (!(t as any).variant && !i) ? 'on' : ''}" style="background:linear-gradient(135deg,${b || base.bg2} 50%,${a || base.acc} 50%)"></button>`;
  }).join('')}</div>
  <div class="sec">Snímka</div><div class="chips">
    <button class="chip ${S.deck.w / S.deck.h > 1.5 ? 'on' : ''}" data-a="ratio" data-v="169">16 : 9</button><button class="chip ${S.deck.w / S.deck.h < 1.5 ? 'on' : ''}" data-a="ratio" data-v="43">4 : 3</button>
    <button class="chip" data-a="background">Pozadie</button><button class="chip" data-a="layout">Rozloženie</button><button class="chip" data-a="themeFont">Písmo motívu</button><button class="chip" data-a="suggest">✨ Návrhy dizajnu</button>
  </div>`;
}

const TRANS: [Transition['type'], string, string][] = [
  ['none', 'Žiadny', '<rect x="4" y="6" width="16" height="12" rx="2"/>'],
  ['fade', 'Prelínanie', '<rect x="3" y="6" width="12" height="12" rx="2"/><rect x="9" y="6" width="12" height="12" rx="2" opacity=".45"/>'],
  ['push', 'Posun', '<rect x="2" y="6" width="9" height="12" rx="1.5"/><rect x="13" y="6" width="9" height="12" rx="1.5"/><path d="M9 12h6M13 10l2 2-2 2"/>'],
  ['wipe', 'Stieranie', '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M12 6v12" stroke-dasharray="2 2"/><path d="M4 6h8v12H4z" fill="currentColor" opacity=".25"/>'],
  ['cover', 'Prekrytie', '<rect x="3" y="6" width="13" height="12" rx="2" opacity=".45"/><rect x="8" y="6" width="13" height="12" rx="2"/>'],
  ['split', 'Rozdelenie', '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M12 6v12M9 12H6M15 12h3"/>'],
  ['zoom', 'Priblíženie', '<rect x="4" y="6" width="16" height="12" rx="2"/><rect x="8" y="9" width="8" height="6" rx="1"/>'],
];
const ANIMS: [Anim['type'] | 'none', string, string][] = [
  ['none', 'Žiadna', '<circle cx="12" cy="12" r="8"/><path d="M6 18L18 6"/>'],
  ['appear', 'Objavenie', '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M12 9v6M9 12h6"/>'],
  ['fade', 'Prelínanie', '<rect x="5" y="5" width="14" height="14" rx="2" opacity=".4"/><path d="M5 19L19 5"/>'],
  ['fly', 'Prílet', '<rect x="11" y="6" width="10" height="12" rx="2"/><path d="M2 12h7M6 9l3 3-3 3"/>'],
  ['zoom', 'Priblíženie', '<rect x="8" y="8" width="8" height="8" rx="1"/><path d="M4 4l3 3M20 4l-3 3M4 20l3-3M20 20l-3-3"/>'],
  ['wipe', 'Stieranie', '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M4 6h8v12H4z" fill="currentColor" opacity=".25"/>'],
  ['rise', 'Vynorenie', '<rect x="6" y="4" width="12" height="9" rx="2"/><path d="M12 21v-6M9 18l3-3 3 3"/>'],
];
const svgI = (p: string) => `<svg width="34" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const chipsDur = (cur: number, a: string) => [[0.5, 'Rýchlo'], [0.8, 'Stredne'], [1.5, 'Pomaly']].map(([v, l]) => `<button class="chip ${Math.abs(cur - +v) < 0.05 ? 'on' : ''}" data-a="${a}" data-v="${v}">${l}</button>`).join('');
const chipsDir = (cur: string | undefined, a: string) => [['l', '← Zľava'], ['r', 'Sprava →'], ['t', '↓ Zhora'], ['b', 'Zdola ↑']].map(([v, l]) => `<button class="chip ${(cur ?? (a === 'adir' ? 'b' : 'l')) === v ? 'on' : ''}" data-a="${a}" data-v="${v}">${l}</button>`).join('');

function transBody() {
  const tr = slide().trans ?? { type: 'none', dur: 0.8 };
  return `<div class="sec">Prechod na túto snímku</div><div class="tr">${TRANS.map(([k, l, p]) => `<button data-a="trans" data-v="${k}" class="${tr.type === k ? 'on' : ''}"><span class="ic">${svgI(p)}</span>${l}</button>`).join('')}</div>
    ${tr.type === 'push' || tr.type === 'wipe' || tr.type === 'cover' ? `<div class="sec">Smer</div><div class="chips">${chipsDir(tr.dir, 'tdir')}</div>` : ''}
    <div class="sec">Trvanie</div><div class="chips">${chipsDur(tr.dur, 'tdur')}</div>
    <div class="foot"><button class="btn" data-a="transAll">Použiť na všetky snímky</button><button class="btn p" data-a="preview">${'Ukážka'}</button></div>`;
}

function animBody() {
  const e = selEl();
  const list = slide().els.filter((x) => x.anim).sort((a, b) => a.anim!.order - b.anim!.order);
  const label = (x: El) => {
    const d = document.createElement('div');
    d.innerHTML = x.html ?? '';
    const t = d.innerText.trim().slice(0, 40);
    return t || { text: 'Text', shape: 'Tvar', image: 'Obrázok', table: 'Tabuľka', chart: 'Graf', line: 'Čiara' }[x.type];
  };
  let h = '';
  if (e) {
    const a = e.anim;
    h += `<div class="sec">Animácia vybraného objektu</div><div class="tr">${ANIMS.map(([k, l, p]) => `<button data-a="anim" data-v="${k}" class="${(a?.type ?? 'none') === k ? 'on' : ''}"><span class="ic">${svgI(p)}</span>${l}</button>`).join('')}</div>`;
    if (a?.type === 'fly') h += `<div class="sec">Smer</div><div class="chips">${chipsDir(a.dir, 'adir')}</div>`;
    if (a && a.type !== 'appear') h += `<div class="sec">Trvanie</div><div class="chips">${chipsDur(a.dur ?? 0.6, 'adur')}</div>`;
  } else h += `<div class="hint2" style="padding-top:12px">Vyberte objekt na snímke a nastavte mu animáciu. Objekty sa pri prezentovaní objavia postupne, po ťuknutí.</div>`;
  h += `<div class="sec">Poradie na snímke</div>`;
  h += list.length
    ? `<div class="anl">${list.map((x, i) => `<div class="ani ${x.id === S.sel ? 'on' : ''}" data-a="selAnim" data-v="${x.id}"><i>${i + 1}</i><span>${esc(label(x))} <small>· ${ANIMS.find((z) => z[0] === x.anim!.type)?.[1]}</small></span><button class="rb" data-a="animUp" data-v="${x.id}">${I('up', 18, 2.2)}</button><button class="rb" data-a="animDown" data-v="${x.id}">${I('chev', 18, 2.2)}</button></div>`).join('')}</div>`
    : '<div class="empty">Na tejto snímke zatiaľ nie sú animácie.</div>';
  h += `<div class="foot"><button class="btn p" data-a="preview">Ukážka snímky</button></div>`;
  return h;
}

function showBody() {
  const s = slide();
  return `<div class="sec">Spustiť</div><div class="vg">${vi('play', 'play', 'Od začiatku', 'y')}${vi('playCur', 'slide', 'Od tejto snímky')}${vi('presenter', 'presenter', 'Režim prednášajúceho')}${vi('hideSlide', s.hidden ? 'eye' : 'eyeOff', s.hidden ? 'Zobraziť snímku' : 'Skryť snímku')}</div>
  <div class="hint2" style="padding-top:10px">Režim prednášajúceho ukáže na telefóne poznámky, čas a ďalšiu snímku. Prezentácia sa premieta na televízor alebo projektor pripojený ako druhá obrazovka (káblom alebo bezdrôtovo).</div>
  <button class="tgl" data-a="toggleNotes"><span>${I('notes', 20)} Poznámky pod snímkou</span><span class="tog ${notesVisible ? 'on' : ''}"></span></button>`;
}

let notesVisible = true;
function renderBody() {
  const b = $('#rbody');
  b.innerHTML = S.tab === 'home' ? homeBody() : S.tab === 'insert' ? insertBody() : S.tab === 'design' ? designBody() : S.tab === 'trans' ? transBody() : S.tab === 'anim' ? animBody() : showBody();
  if (S.tab === 'design') drawThemeThumbs();
}
function drawThemeThumbs() {
  document.querySelectorAll<HTMLElement>('[data-th]').forEach((box) => {
    const { d, s } = themeThumb(box.dataset.th!, box.dataset.th === S.deck.theme.id ? (S.deck.theme as any).variant ?? 0 : 0);
    const n = renderSlide(d, s);
    const kk = box.clientWidth / d.w;
    n.style.transform = `scale(${kk})`;
    box.appendChild(n);
    fitTexts(n);
  });
}
function renderQuick() {
  $('#quick').innerHTML = `${rb('bold', '<b>B</b>')}${rb('italic', '<i style="font-family:Georgia,serif;font-size:18px">I</i>')}${rb('underline', '<u>U</u>')}
  <button class="rb" data-a="color"><span class="clr">A<i style="background:#D84343"></i></span></button><span class="sep"></span>
  ${rb('size', '<b style="font-size:13px">Aa</b>')}${rb('align', I('al'), 'data-v="l"')}${rb('align', I('ac'), 'data-v="c"')}${rb('ul', I('list'))}${rb('ol', I('olist'))}<span class="sep"></span>
  <button class="rb" data-a="doneEdit" style="background:var(--acc);color:#fff;padding:0 12px;font-size:13px;font-weight:700">Hotovo</button>`;
}
function refreshRibbon() {
  renderTabs();
  if (!document.body.classList.contains('collapsed')) renderBody();
}

// ---------------- kontextová lišta ----------------
function renderCtx() {
  const c = $('#ctx');
  const e = selEl();
  if (!e || S.editing) {
    c.classList.remove('on');
    return;
  }
  const lab = { text: 'Text', shape: 'Tvar', image: 'Obrázok', table: 'Tabuľka', chart: 'Graf', line: 'Čiara' }[e.type];
  let h = `<span class="lab">${lab}</span>`;
  if (e.type === 'text' || e.type === 'shape') h += rb('edit', `${I('pencil', 17)} Upraviť text`);
  if (e.type === 'table') h += rb('tblEdit', `${I('pencil', 17)} Upraviť`) + rb('tblStyle', `${I('pal', 17)} Štýl`);
  if (e.type === 'chart') h += rb('chartData', `${I('data', 17)} Údaje`) + rb('chartType', `${I('chart', 17)} Typ`);
  if (e.type === 'image') h += rb('replaceImg', `${I('image', 17)} Nahradiť`) + rb('radius', `${I('radius', 17)} Zaoblenie`);
  if (e.type !== 'line' && e.type !== 'table' && e.type !== 'chart') h += rb('fill', `${I('fill', 17)} Výplň`);
  h += rb('stroke', `${I('stroke', 17)} ${e.type === 'line' ? 'Farba' : 'Obrys'}`);
  if (e.type === 'line') h += rb('arrows', `${I('arrow', 17)} Šípky`);
  if (e.type === 'shape') h += rb('changeShape', `${I('shapes', 17)} Tvar`);
  h += rb('opacity', `${I('opacity', 17)} Priehľadnosť`) + rb('shadow', `${I('shadow', 17)} Tieň`);
  h += rb('animTab', `${I('anim', 17)} Animácia`) + rb('front', `${I('front', 17)} Dopredu`) + rb('backward', `${I('back2', 17)} Dozadu`);
  if (e.type === 'image' || e.type === 'shape') h += rb('flip', `${I('flip', 17)} Prevrátiť`);
  h += rb('dupEl', `${I('dup', 17)} Duplikovať`) + rb('delEl', `${I('trash', 17)} Zmazať`);
  c.innerHTML = h;
  c.classList.add('on');
}

// ---------------- titulok, späť, uloženie ----------------
function updateTitle() {
  $('#title').innerHTML = `<b>${esc(S.name)}</b><small>${S.saveState} · snímka ${S.cur + 1} z ${S.deck.slides.length}</small>`;
  ($('#bUndo') as HTMLButtonElement).disabled = !canUndo();
}
let saveT: any = 0;
function scheduleSave() {
  S.saveState = 'Ukladám…';
  updateTitle();
  clearTimeout(saveT);
  saveT = setTimeout(save, 700);
}
function save() {
  if (!S.loaded) return;
  post({ type: 'save', deck: S.deck, preview: deckText(S.deck).slice(0, 600), slides: S.deck.slides.length });
  S.saveState = 'Uložené';
  updateTitle();
}

function full() {
  layoutStage();
  renderCanvas();
  renderThumbs();
  $<HTMLTextAreaElement>('#notes').value = slide()?.notes ?? '';
  renderCtx();
  refreshRibbon();
  updateTitle();
}
function changed(thumbAll = false) {
  thumbAll ? renderThumbs() : updateThumb();
  renderCtx();
  updateTitle();
  scheduleSave();
}
on('change', () => {
  changed();
  if (S.tab === 'anim' || S.tab === 'home') refreshRibbon();
});
on('typing', () => {
  clearTimeout(typingT);
  typingT = setTimeout(() => updateThumb(), 500);
  scheduleSave();
});
let typingT: any = 0;
on('sel', () => {
  renderCtx();
  document.body.classList.toggle('kb', S.editing);
  if (S.tab === 'home' || S.tab === 'anim') refreshRibbon();
});
on('open', () => openEl());

function goSlide(i: number) {
  if (S.editing) exitEdit();
  S.cur = Math.max(0, Math.min(S.deck.slides.length - 1, i));
  S.sel = null;
  renderCanvas();
  $('#thumbs').querySelectorAll('.th').forEach((t, j) => t.classList.toggle('on', j === S.cur));
  $('#thumbs').querySelector('.th.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  $<HTMLTextAreaElement>('#notes').value = slide().notes;
  renderCtx();
  refreshRibbon();
  updateTitle();
}

/** Otvorenie obsahu objektu (text, tabuľka, graf, prázdny obrázok). */
function openEl() {
  const e = selEl();
  if (!e) return;
  if (e.type === 'text' || e.type === 'shape') enterEdit(false);
  else if (e.type === 'table') tableEditor(e);
  else if (e.type === 'chart') chartEditor(e);
  else if (e.type === 'image' && !e.src) post({ type: 'pick', what: 'image', purpose: 'replace' });
}

// ---------------- úpravy textu ----------------
function setWhole(prop: 'size' | 'font' | 'color' | 'bold' | 'align', v: any) {
  const e = selEl();
  if (!e) return;
  snapshot();
  (e as any)[prop] = v;
  const css = { size: 'font-size', font: 'font-family', color: 'color', bold: 'font-weight', align: 'text-align' }[prop] as any;
  if (e.html) e.html = stripInline(e.html, css);
  rerenderEl(e);
  emit('change');
}
function textCmd(cmd: string, val?: string) {
  const e = selEl();
  if (!e) return toast('Najprv vyberte textové pole');
  if (e.type !== 'text' && e.type !== 'shape') return toast('Vybraný objekt nemá text');
  execText(cmd, val);
  refreshRibbon();
}
function applySize(n: number) {
  if (S.editing && !getSelection()?.isCollapsed) {
    setPending(n, '');
    execText('fontSize', '7');
  } else setWhole('size', n);
  refreshRibbon();
}
function applyFont(f: string) {
  if (S.editing && !getSelection()?.isCollapsed) execText('fontName', f);
  else setWhole('font', f);
  refreshRibbon();
}
function applyColor(c: string | null) {
  if (S.editing && !getSelection()?.isCollapsed && c) execText('foreColor', col(c, S.deck.theme, !!slide().alt));
  else setWhole('color', c ?? 'tx');
  refreshRibbon();
}
function themeCols(): [string, string][] {
  const t = S.deck.theme;
  const alt = !!slide()?.alt;
  return (['tx', 'bg', 'acc', 'acc2', 'mute', 'tx2'] as const).map((k) => [k, col(k, t, alt)]);
}
function stepSize(dir: 1 | -1) {
  const e = selEl();
  if (!e) return;
  const cur = txState().size;
  const steps = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 72, 88, 96, 120, 150];
  const n = dir > 0 ? steps.find((s) => s > cur) ?? cur + 10 : [...steps].reverse().find((s) => s < cur) ?? Math.max(6, cur - 2);
  if (S.editing && !getSelection()?.isCollapsed) applySize(n);
  else {
    // celé pole – zväčšiť aj veľkosti v texte
    snapshot();
    e.size = n;
    if (e.html) {
      const k = n / cur;
      e.html = e.html.replace(/font-size:\s*([\d.]+)px/g, (_m, v) => `font-size: ${Math.round(+v * k)}px`);
    }
    rerenderEl(e);
    emit('change');
  }
}
function lineSpacing() {
  const e = selEl();
  if (!e) return;
  const cur = e.lh ?? 1.2;
  openSheet('Riadkovanie', `<div class="sizes">${[1, 1.1, 1.2, 1.35, 1.5, 1.75, 2].map((v) => `<button data-v="${v}" class="${Math.abs(v - cur) < 0.01 ? 'on' : ''}">${String(v).replace('.', ',')}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-v]').forEach((x) => (x.onclick = () => {
      snapshot();
      e.lh = +x.dataset.v!;
      rerenderEl(e);
      emit('change');
      closeSheet();
    })),
  );
}

// ---------------- snímky ----------------
function layoutSheet(title: string, apply: (k: string) => void, current?: string) {
  openSheet(title, `<div class="lg">${LAYOUTS.map(([k, l]) => `<button data-l="${k}" class="${current === k ? 'on' : ''}"><div class="tp" data-lp="${k}"></div>${l}</button>`).join('')}</div>`, (b) => {
    b.querySelectorAll<HTMLElement>('[data-lp]').forEach((box) => {
      const s = makeSlide(box.dataset.lp!, S.deck.theme, S.deck.w, S.deck.h);
      const n = renderSlide(S.deck, s, { hints: true });
      n.style.transform = `scale(${box.clientWidth / S.deck.w})`;
      box.appendChild(n);
      fitTexts(n);
    });
    b.querySelectorAll<HTMLElement>('[data-l]').forEach((x) => (x.onclick = () => { closeSheet(); apply(x.dataset.l!); }));
  });
}
function newSlide(layout?: string) {
  const add = (l: string) => {
    snapshot();
    const s = makeSlide(l, S.deck.theme, S.deck.w, S.deck.h);
    const prev = slide();
    if (prev?.trans) s.trans = { ...prev.trans };
    S.deck.slides.splice(S.cur + 1, 0, s);
    S.cur++;
    S.sel = null;
    full();
    scheduleSave();
  };
  if (layout) add(layout);
  else layoutSheet('Nová snímka', add);
}
/** Zmena rozloženia – texty zástupných symbolov sa prenesú. */
function changeLayout(l: string) {
  snapshot();
  const s = slide();
  const ph: Record<string, string> = {};
  for (const e of s.els) if (e.ph && e.html && !ph[e.ph]) ph[e.ph] = e.html;
  const img = s.els.find((e) => e.type === 'image' && e.src)?.src;
  const n = makeSlide(l, S.deck.theme, S.deck.w, S.deck.h, { ...ph, img: img ?? '' });
  const keep = s.els.filter((e) => !e.ph && !e.deco && !(e.type === 'image' && e.src === img && n.els.some((x) => x.type === 'image')));
  s.els = [...n.els, ...keep];
  s.layout = l;
  s.alt = n.alt;
  S.sel = null;
  full();
  scheduleSave();
}
function dupSlide() {
  snapshot();
  const c: Slide = JSON.parse(JSON.stringify(slide()));
  c.id = uid();
  c.els.forEach((e) => (e.id = uid()));
  S.deck.slides.splice(S.cur + 1, 0, c);
  S.cur++;
  full();
  scheduleSave();
  toast('Snímka duplikovaná');
}
async function delSlide(i = S.cur) {
  if (S.deck.slides.length === 1) return toast('Prezentácia musí mať aspoň jednu snímku');
  snapshot();
  S.deck.slides.splice(i, 1);
  S.cur = Math.min(S.cur, S.deck.slides.length - 1);
  S.sel = null;
  full();
  scheduleSave();
}
function moveSlide(from: number, to: number) {
  if (to < 0 || to >= S.deck.slides.length || from === to) return;
  snapshot();
  const [s] = S.deck.slides.splice(from, 1);
  S.deck.slides.splice(to, 0, s);
  S.cur = to;
  full();
  scheduleSave();
}
function slideMenu(i: number) {
  goSlide(i);
  const s = slide();
  listSheet(`Snímka ${i + 1}`, [
    ['slide', 'Nová snímka za touto', () => newSlide()],
    ['dup', 'Duplikovať', dupSlide],
    ['layout', 'Zmeniť rozloženie', () => layoutSheet('Rozloženie', changeLayout, s.layout)],
    [s.hidden ? 'eye' : 'eyeOff', s.hidden ? 'Zobraziť pri prezentovaní' : 'Skryť pri prezentovaní', toggleHidden],
    ['prev', 'Presunúť doľava', () => moveSlide(i, i - 1)],
    ['next', 'Presunúť doprava', () => moveSlide(i, i + 1)],
    ['trash', 'Zmazať snímku', () => delSlide(i)],
  ]);
}
function toggleHidden() {
  snapshot();
  slide().hidden = !slide().hidden;
  changed(true);
  refreshRibbon();
  toast(slide().hidden ? 'Snímka sa pri prezentovaní preskočí' : 'Snímka sa bude zobrazovať');
}

// pás náhľadov: ťuknutie, podržanie (menu) a ťahanie (presun)
(() => {
  const box = $('#thumbs');
  let press: { i: number; x: number; t: any; drag: boolean; el: HTMLElement } | null = null;
  box.addEventListener('pointerdown', (ev) => {
    const th = (ev.target as HTMLElement).closest<HTMLElement>('.th');
    if (!th) return;
    const i = +th.dataset.i!;
    press = { i, x: ev.clientX, drag: false, el: th, t: setTimeout(() => { if (press) { press.drag = true; th.classList.add('drag'); box.style.touchAction = 'none'; navigator.vibrate?.(15); } }, 420) };
  });
  box.addEventListener('pointermove', (ev) => {
    if (!press) return;
    if (!press.drag) {
      if (Math.abs(ev.clientX - press.x) > 10) { clearTimeout(press.t); press = null; }
      return;
    }
    ev.preventDefault();
    const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('.th');
    if (over && over !== press.el) {
      const to = +over.dataset.i!;
      const r = over.getBoundingClientRect();
      if ((to > press.i && ev.clientX > r.left + r.width / 2) || (to < press.i && ev.clientX < r.left + r.width / 2)) {
        snapshot('reorder');
        const [s] = S.deck.slides.splice(press.i, 1);
        S.deck.slides.splice(to, 0, s);
        S.cur = to;
        press.i = to;
        renderThumbs();
        press.el = box.querySelector<HTMLElement>(`.th[data-i="${to}"]`)!;
        press.el.classList.add('drag');
      }
    }
  });
  const end = () => {
    if (!press) return;
    clearTimeout(press.t);
    box.style.touchAction = '';
    const p = press;
    press = null;
    if (p.drag) {
      p.el.classList.remove('drag');
      if (S.deck.slides[p.i] && p.i === S.cur) {
        full();
        scheduleSave();
      }
      return;
    }
    if (p.i === S.cur) slideMenu(p.i);
    else goSlide(p.i);
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', () => { if (press) clearTimeout(press.t); press = null; box.style.touchAction = ''; });
  box.addEventListener('contextmenu', (e) => e.preventDefault());
})();

// potiahnutie po snímke vľavo/vpravo mení snímku (keď nie je nič vybrané)
(() => {
  const st = $('#stage');
  let sx = 0, sy = 0, t0 = 0;
  st.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; t0 = Date.now(); }, true);
  st.addEventListener('pointerup', (e) => {
    if (S.sel || S.editing) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - t0 < 500) goSlide(S.cur + (dx < 0 ? 1 : -1));
  }, true);
})();

// ---------------- vkladanie ----------------
function center(w: number, h: number) {
  return { x: Math.round((S.deck.w - w) / 2), y: Math.round((S.deck.h - h) / 2) };
}
function addEl(e: El, edit = false) {
  snapshot();
  slide().els.push(e);
  S.sel = e.id;
  renderCanvas();
  changed();
  emit('sel');
  if (edit) setTimeout(() => enterEdit(true), 30);
}
function insertText() {
  addEl({ id: uid(), type: 'text', ...center(420, 70), w: 420, h: 70, html: '<p>Text</p>', size: 28, color: 'tx', va: 't' }, true);
}
const SHAPES: [ShapeKind, string][] = [
  ['rect', 'Obdĺžnik'], ['round', 'Zaoblený'], ['ellipse', 'Elipsa'], ['triangle', 'Trojuholník'], ['rtriangle', 'Pravouhlý'], ['diamond', 'Kosoštvorec'], ['pentagon', 'Päťuholník'], ['hexagon', 'Šesťuholník'],
  ['parallelogram', 'Rovnobežník'], ['star', 'Hviezda'], ['heart', 'Srdce'], ['plus', 'Plus'], ['arrowR', 'Šípka vpravo'], ['arrowL', 'Šípka vľavo'], ['arrowU', 'Šípka hore'], ['arrowD', 'Šípka dole'], ['chevron', 'Krokvica'], ['callout', 'Bublina'],
];
function shapeSheet(apply: (k: ShapeKind) => void) {
  openSheet('Tvary', `<div class="shapes">${SHAPES.map(([k, l]) => `<button data-k="${k}" title="${l}"><svg width="54" height="40" viewBox="-2 -2 58 44"><path d="${shapePath(k, 54, 40)}" fill="${S.deck.theme.acc}" opacity=".9"/></svg></button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-k]').forEach((x) => (x.onclick = () => { closeSheet(); apply(x.dataset.k as ShapeKind); })),
  );
}
function insertShape(k: ShapeKind) {
  const w = k.startsWith('arrow') || k === 'chevron' ? 240 : 200, h = k.startsWith('arrow') || k === 'chevron' ? 110 : 200;
  addEl({ id: uid(), type: 'shape', shape: k, ...center(w, h), w, h, fill: 'acc', stroke: null, radius: k === 'round' ? 24 : undefined });
}
function insertLine(arrow: boolean) {
  addEl({ id: uid(), type: 'line', x: S.deck.w / 2 - 160, y: S.deck.h / 2, w: 320, h: 0, stroke: 'tx', sw: 3, arrowEnd: arrow, lineDown: true });
}
function tableSheet() {
  let r = 4, c = 3;
  const grid = () => Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, j) => `<i data-r="${i}" data-c="${j}" class="${i < r && j < c ? 'on' : ''}"></i>`).join('')).join('');
  openSheet('Tabuľka', `<div class="tblpick"><div class="tg8" id="tg">${grid()}</div><div class="tbinfo"><b id="tbs">Tabuľka ${r} × ${c}</b><small>riadky × stĺpce, potiahnite prstom</small><button class="btn p" id="tbok">Vložiť</button></div></div>`, (b) => {
    const tg = b.querySelector<HTMLElement>('#tg')!;
    const upd = (ev: PointerEvent) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement;
      if (!el?.dataset.r) return;
      r = +el.dataset.r + 1;
      c = +el.dataset.c! + 1;
      tg.innerHTML = grid();
      b.querySelector('#tbs')!.textContent = `Tabuľka ${r} × ${c}`;
    };
    tg.onpointerdown = (ev) => { tg.setPointerCapture(ev.pointerId); upd(ev); };
    tg.onpointermove = (ev) => ev.buttons && upd(ev);
    b.querySelector<HTMLElement>('#tbok')!.onclick = () => {
      closeSheet();
      const rows = Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => (i === 0 ? `Stĺpec ${j + 1}` : '')));
      const w = Math.min(S.deck.w - 120, 200 * c), h = Math.min(S.deck.h - 140, 46 * r);
      addEl({ id: uid(), type: 'table', ...center(w, h), w, h, rows, tbl: { head: true, band: true, color: 'acc', size: 18 } });
      setTimeout(() => { const e = selEl(); if (e) tableEditor(e); }, 60);
    };
  });
}
function chartSheet(apply: (k: ChartData['kind']) => void, cur?: string) {
  const kinds: [ChartData['kind'], string, string][] = [
    ['col', 'Stĺpcový', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
    ['bar', 'Pruhový', '<path d="M4 4h10M4 10h16M4 16h7M4 2v20"/>'],
    ['line', 'Čiarový', '<path d="M3 17l6-6 4 4 8-8M3 21h18"/>'],
    ['area', 'Plošný', '<path d="M3 20l6-8 4 4 8-9v13z" fill="currentColor" opacity=".3"/><path d="M3 20l6-8 4 4 8-9"/>'],
    ['pie', 'Koláčový', '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'],
    ['donut', 'Prstencový', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>'],
  ];
  openSheet('Typ grafu', `<div class="tr" style="grid-template-columns:repeat(3,1fr)">${kinds.map(([k, l, p]) => `<button data-k="${k}" class="${cur === k ? 'on' : ''}"><span class="ic">${toolIcon(({ col: 'chCol', bar: 'chBar', line: 'chLine', area: 'chArea', pie: 'chPie', donut: 'chDonut' } as Record<string, string>)[k], 32) || svgI(p)}</span>${l}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-k]').forEach((x) => (x.onclick = () => { closeSheet(); apply(x.dataset.k as ChartData['kind']); })),
  );
}
function insertChart(kind: ChartData['kind']) {
  const pie = kind === 'pie' || kind === 'donut';
  const chart: ChartData = pie
    ? { kind, labels: ['Prvá', 'Druhá', 'Tretia', 'Štvrtá'], series: [{ name: 'Podiel', values: [40, 30, 20, 10] }], values: true, legend: true }
    : { kind, labels: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: 'Rad 1', values: [12, 19, 15, 24] }, { name: 'Rad 2', values: [8, 14, 18, 20] }], values: true, legend: true };
  const w = Math.min(760, S.deck.w - 120), h = Math.min(380, S.deck.h - 140);
  addEl({ id: uid(), type: 'chart', ...center(w, h), y: Math.max(130, (S.deck.h - h) / 2 + 30), w, h, chart });
  setTimeout(() => { const e = selEl(); if (e) chartEditor(e); }, 60);
}
const SYMS = '€ $ £ ° ² ³ ½ ± × ÷ ≈ ≠ ≤ ≥ ∞ √ % § © ® ™ • · – — „ “ « » … → ← ↑ ↓ ↔ ✓ ✗ ★ ☆ ☐ ☑ ♦ ■ □ ● ○ Ø Ω μ π Σ Δ α β'.split(' ');
function symbolSheet() {
  openSheet('Symbol', `<div class="syms">${SYMS.map((s) => `<button data-s="${s}">${s}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-s]').forEach((x) => (x.onclick = () => {
      closeSheet();
      if (S.editing) document.execCommand('insertText', false, x.dataset.s!);
      else addEl({ id: uid(), type: 'text', ...center(120, 90), w: 120, h: 90, html: `<p>${x.dataset.s}</p>`, size: 60, color: 'acc', align: 'c', va: 'm' });
    })),
  );
}

// ---------------- tabuľka a graf ----------------
function tableEditor(e: El) {
  let rows = (e.rows ?? [['']]).map((r) => [...r]);
  const draw = (b: HTMLElement) => {
    const g = b.querySelector<HTMLElement>('#tg2')!;
    g.style.gridTemplateColumns = `repeat(${rows[0].length},minmax(64px,1fr))`;
    g.innerHTML = rows.map((r, i) => r.map((v, j) => `<input data-r="${i}" data-c="${j}" class="${i === 0 && e.tbl?.head ? 'h' : ''}" value="${esc(v)}">`).join('')).join('');
    g.querySelectorAll<HTMLInputElement>('input').forEach((inp) => (inp.oninput = () => (rows[+inp.dataset.r!][+inp.dataset.c!] = inp.value)));
  };
  openSheet(
    'Upraviť tabuľku',
    `<div class="dgrid" id="tg2"></div><div class="chips" style="margin-top:12px"><button class="chip" data-t="r+">+ riadok</button><button class="chip" data-t="r-">− riadok</button><button class="chip" data-t="c+">+ stĺpec</button><button class="chip" data-t="c-">− stĺpec</button></div>`,
    (b) => {
      draw(b);
      b.querySelectorAll<HTMLElement>('[data-t]').forEach((x) => (x.onclick = () => {
        const t = x.dataset.t;
        if (t === 'r+') rows.push(rows[0].map(() => ''));
        if (t === 'r-' && rows.length > 1) rows.pop();
        if (t === 'c+') rows = rows.map((r) => [...r, '']);
        if (t === 'c-' && rows[0].length > 1) rows = rows.map((r) => r.slice(0, -1));
        draw(b);
      }));
    },
    'Hotovo',
    () => {
      snapshot();
      const old = e.rows?.length ?? 1;
      if (rows[0].length !== (e.rows?.[0]?.length ?? 0)) e.colW = undefined;
      e.rows = rows;
      if (rows.length !== old) e.h = Math.min(S.deck.h - e.y - 10, (e.h / old) * rows.length);
      rerenderEl(e);
      emit('change');
    },
  );
}
function tableStyle(e: El) {
  const st = e.tbl ?? { head: true, band: true, color: 'acc', size: 16 };
  const colors: [string, string][] = [['acc', S.deck.theme.acc], ['acc2', S.deck.theme.acc2], ['#44546A', '#44546A'], ['#2F6FE4', '#2F6FE4'], ['#1D8A4C', '#1D8A4C'], ['#E5383B', '#E5383B'], ['#7030A0', '#7030A0'], ['#595959', '#595959']];
  openSheet(
    'Štýl tabuľky',
    `<div class="sec">Farba</div><div class="sw">${colors.map(([k, c]) => `<button data-c="${k}" class="${st.color === k ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>
     <button class="tgl" data-o="head"><span>Riadok hlavičky</span><span class="tog ${st.head ? 'on' : ''}"></span></button>
     <button class="tgl" data-o="band"><span>Pruhované riadky</span><span class="tog ${st.band ? 'on' : ''}"></span></button>
     <div class="sec">Veľkosť písma</div><div class="sizes">${[12, 14, 16, 18, 20, 24, 28].map((s) => `<button data-s="${s}" class="${st.size === s ? 'on' : ''}">${s}</button>`).join('')}</div>`,
    (b) => {
      const apply = () => { snapshot('tblstyle'); e.tbl = { ...st }; rerenderEl(e); emit('change'); };
      b.querySelectorAll<HTMLElement>('[data-c]').forEach((x) => (x.onclick = () => { st.color = x.dataset.c!; b.querySelectorAll('[data-c]').forEach((y) => y.classList.toggle('on', y === x)); apply(); }));
      b.querySelectorAll<HTMLElement>('[data-o]').forEach((x) => (x.onclick = () => { const k = x.dataset.o as 'head' | 'band'; st[k] = !st[k]; x.querySelector('.tog')!.classList.toggle('on', st[k]); apply(); }));
      b.querySelectorAll<HTMLElement>('[data-s]').forEach((x) => (x.onclick = () => { st.size = +x.dataset.s!; b.querySelectorAll('[data-s]').forEach((y) => y.classList.toggle('on', y === x)); apply(); }));
    },
  );
}
function chartEditor(e: El) {
  const c: ChartData = JSON.parse(JSON.stringify(e.chart));
  const pie = () => c.kind === 'pie' || c.kind === 'donut';
  const nf = (v: number) => String(v).replace('.', ',');
  const draw = (b: HTMLElement) => {
    const g = b.querySelector<HTMLElement>('#cg')!;
    const ns = pie() ? 1 : c.series.length;
    g.style.gridTemplateColumns = `repeat(${ns + 1},minmax(70px,1fr))`;
    let h = `<input class="h" value="${pie() ? 'Položka' : 'Kategória'}" disabled>`;
    for (let s = 0; s < ns; s++) h += `<input class="h" data-sn="${s}" value="${esc(c.series[s].name)}">`;
    c.labels.forEach((l, i) => {
      h += `<input data-l="${i}" value="${esc(l)}">`;
      for (let s = 0; s < ns; s++) h += `<input data-v="${i}" data-s="${s}" inputmode="decimal" value="${nf(c.series[s].values[i] ?? 0)}">`;
    });
    g.innerHTML = h;
    g.querySelectorAll<HTMLInputElement>('input').forEach((inp) => (inp.oninput = () => {
      if (inp.dataset.sn) c.series[+inp.dataset.sn].name = inp.value;
      else if (inp.dataset.l) c.labels[+inp.dataset.l] = inp.value;
      else if (inp.dataset.v) c.series[+inp.dataset.s!].values[+inp.dataset.v] = parseFloat(inp.value.replace(/\s/g, '').replace(',', '.')) || 0;
    }));
  };
  openSheet(
    'Údaje grafu',
    `<div class="row2" style="margin:0 0 10px"><div><label>Nadpis grafu</label><input class="inp" id="ctitle" value="${esc(c.title ?? '')}" placeholder="bez nadpisu"></div></div>
     <div class="dgrid" id="cg"></div>
     <div class="chips" style="margin-top:12px"><button class="chip" data-t="r+">+ kategória</button><button class="chip" data-t="r-">− kategória</button>${pie() ? '' : '<button class="chip" data-t="s+">+ rad</button><button class="chip" data-t="s-">− rad</button>'}</div>
     <button class="tgl" data-o="legend"><span>Legenda</span><span class="tog ${c.legend !== false ? 'on' : ''}"></span></button>
     <button class="tgl" data-o="values"><span>Hodnoty pri stĺpcoch</span><span class="tog ${c.values !== false ? 'on' : ''}"></span></button>`,
    (b) => {
      draw(b);
      b.querySelectorAll<HTMLElement>('[data-t]').forEach((x) => (x.onclick = () => {
        const t = x.dataset.t;
        if (t === 'r+') { c.labels.push(`Nová ${c.labels.length + 1}`); c.series.forEach((s) => s.values.push(0)); }
        if (t === 'r-' && c.labels.length > 1) { c.labels.pop(); c.series.forEach((s) => s.values.pop()); }
        if (t === 's+') c.series.push({ name: `Rad ${c.series.length + 1}`, values: c.labels.map(() => 0) });
        if (t === 's-' && c.series.length > 1) c.series.pop();
        draw(b);
      }));
      b.querySelectorAll<HTMLElement>('[data-o]').forEach((x) => (x.onclick = () => {
        const k = x.dataset.o as 'legend' | 'values';
        c[k] = c[k] === false;
        x.querySelector('.tog')!.classList.toggle('on', c[k] !== false);
      }));
    },
    'Hotovo',
    () => {
      c.title = ($<HTMLInputElement>('#ctitle')?.value ?? '').trim() || undefined;
      snapshot();
      e.chart = c;
      rerenderEl(e);
      emit('change');
    },
  );
}

// ---------------- návrh ----------------
function setTheme(id: string, variant = 0) {
  snapshot();
  const t = applyVariant(themeById(id), variant);
  (t as any).variant = variant;
  const oldDeco = S.deck.theme.deco;
  S.deck.theme = t;
  // ozdoby predchádzajúceho motívu nahradíme ozdobami nového
  if (oldDeco !== t.deco || true) {
    for (const s of S.deck.slides) {
      if (!s.els.some((e) => e.deco) && s.layout === 'blank') continue;
      const fresh = makeSlide(s.layout, t, S.deck.w, S.deck.h);
      const deco = fresh.els.filter((e) => e.deco);
      if (s.els.some((e) => e.deco) || deco.length) s.els = [...deco, ...s.els.filter((e) => !e.deco)];
      if (s.layout !== 'blank') s.alt = fresh.alt;
      // nadpisy a texty prevezmú písmo motívu
      for (const e of s.els) if (e.ph && e.font && e.font !== '+t') e.font = undefined;
    }
  }
  full();
  scheduleSave();
}
function setRatio(r: '169' | '43') {
  const W = 960, H = r === '169' ? 540 : 720;
  if (S.deck.w === W && S.deck.h === H) return;
  snapshot();
  const ky = H / S.deck.h, kx = W / S.deck.w;
  for (const s of S.deck.slides)
    for (const e of s.els) {
      e.x *= kx;
      e.w *= kx;
      e.y *= ky;
      e.h *= ky;
    }
  S.deck.w = W;
  S.deck.h = H;
  full();
  scheduleSave();
}
function backgroundSheet() {
  const s = slide();
  const t = S.deck.theme;
  const grads: [string, string][] = [[t.bg2, t.acc2], [t.acc, t.acc2], ['#0F2027', '#2C5364'], ['#FF9A3D', '#D4590A'], ['#43CEA2', '#185A9D'], ['#F7F8FA', '#DDE3EC']];
  const solids = [t.bg, t.bg2, '#FFFFFF', '#F6F7F9', '#111111', '#1E2A44', mix(t.acc, '#FFFFFF', 0.85), t.acc];
  openSheet(
    'Pozadie snímky',
    `<div class="sec">Farba</div><div class="sw">${solids.map((c) => `<button data-c="${c}" style="background:${c}"></button>`).join('')}</div>
     <div class="sec">Prechod farieb</div><div class="sw">${grads.map(([a, b], i) => `<button data-g="${i}" style="background:linear-gradient(135deg,${a},${b})"></button>`).join('')}</div>
     <div class="lst" style="margin-top:12px"><button class="li" data-x="img">${I('image', 22)}<span>Obrázok z galérie</span></button><button class="li" data-x="reset">${I('undo', 22)}<span>Podľa motívu</span></button><button class="li" data-x="all">${I('dup', 22)}<span>Použiť na všetky snímky</span></button></div>`,
    (b) => {
      const set = (bg: any) => { snapshot('bg'); s.bg = bg; renderCanvas(); changed(); };
      b.querySelectorAll<HTMLElement>('[data-c]').forEach((x) => (x.onclick = () => set({ type: 'color', color: x.dataset.c })));
      b.querySelectorAll<HTMLElement>('[data-g]').forEach((x) => (x.onclick = () => { const [a, c] = grads[+x.dataset.g!]; set({ type: 'grad', from: a, to: c, angle: 135 }); }));
      b.querySelectorAll<HTMLElement>('[data-x]').forEach((x) => (x.onclick = () => {
        const k = x.dataset.x;
        if (k === 'img') { closeSheet(); post({ type: 'pick', what: 'image', purpose: 'bg' }); }
        if (k === 'reset') set(null);
        if (k === 'all') { snapshot(); S.deck.slides.forEach((z) => (z.bg = s.bg ? JSON.parse(JSON.stringify(s.bg)) : null)); full(); scheduleSave(); toast('Pozadie použité na všetky snímky'); }
      }));
    },
  );
}
function themeFontSheet() {
  const t = S.deck.theme;
  const pairs: [string, string][] = [['Calibri', 'Calibri'], ['Montserrat', 'Open Sans'], ['Lora', 'Calibri'], ['Crimson Text', 'Open Sans'], ['Poppins', 'Roboto'], ['Anton', 'Roboto'], ['Bitter', 'Fira Sans'], ['DM Sans', 'DM Sans']];
  openSheet('Písmo motívu', `<div class="lst">${pairs.map(([h, b], i) => `<button class="li ${t.tfont === h && t.font === b ? 'on' : ''}" data-i="${i}"><span><span style="font-family:'${h}';font-size:20px;font-weight:700">${h}</span><small style="font-family:'${b}';font-size:14px">${b} – text snímok</small></span></button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-i]').forEach((x) => (x.onclick = () => {
      snapshot();
      [t.tfont, t.font] = pairs[+x.dataset.i!];
      full();
      scheduleSave();
      closeSheet();
    })),
  );
}
/** Návrhy dizajnu – alternatívne usporiadania aktuálnej snímky (bez internetu). */
function suggestions() {
  const s = slide();
  const W = S.deck.w, H = S.deck.h;
  const title = s.els.find((e) => e.ph === 'title');
  const body = s.els.find((e) => e.ph === 'body' || e.ph === 'subtitle');
  const img = s.els.find((e) => e.type === 'image' && e.src);
  const variants: { name: string; s: Slide }[] = [];
  const clone = (): Slide => JSON.parse(JSON.stringify(s));
  const find = (c: Slide, e?: El) => (e ? c.els.find((x) => x.id === e.id) : undefined);
  if (title) {
    const a = clone();
    a.alt = !s.alt;
    variants.push({ name: s.alt ? 'Svetlé pozadie' : 'Tmavé pozadie', s: a });
    const b = clone();
    const tb = find(b, title)!;
    Object.assign(tb, { x: 80, w: W - 160, align: 'c', y: body ? H * 0.28 : H * 0.38, h: 120, va: 'm' });
    const bb = find(b, body);
    if (bb) Object.assign(bb, { x: 120, w: W - 240, y: H * 0.28 + 130, h: H * 0.72 - 170, align: 'c' });
    b.els = b.els.filter((e) => !e.deco || e.shape === 'ellipse');
    variants.push({ name: 'Na stred', s: b });
  }
  if (img) {
    const c = clone();
    const ii = find(c, img)!;
    const right = img.x > W / 3;
    Object.assign(ii, { x: right ? 0 : W / 2, y: 0, w: W / 2, h: H, radius: 0 });
    for (const e of c.els) if (e !== ii && !e.deco && e.type === 'text') { e.x = right ? W / 2 + 40 : 50; e.w = W / 2 - 90; }
    c.els = c.els.filter((e) => !e.deco);
    variants.push({ name: 'Obrázok cez polovicu', s: c });
    const d = clone();
    const i2 = find(d, img)!;
    Object.assign(i2, { x: 0, y: 0, w: W, h: H, radius: 0 });
    d.els = [i2, { id: uid(), type: 'shape', shape: 'rect', x: 0, y: H * 0.55, w: W, h: H * 0.45, fill: '#000000', opacity: 0.55, stroke: null }, ...d.els.filter((e) => e !== i2 && !e.deco && e.type !== 'image')];
    for (const e of d.els) if (e.type === 'text') { e.color = '#FFFFFF'; if (e.ph === 'title') Object.assign(e, { y: H * 0.6, h: 80, x: 60, w: W - 120 }); else if (e.ph) Object.assign(e, { y: H * 0.6 + 86, h: H * 0.4 - 110, x: 60, w: W - 120 }); }
    variants.push({ name: 'Obrázok na pozadí', s: d });
  }
  if (body && /<li/.test(body.html ?? '')) {
    // odrážky ako karty
    const e = clone();
    const bb = find(e, body)!;
    const div = document.createElement('div');
    div.innerHTML = bb.html!;
    const items = Array.from(div.querySelectorAll('li')).map((li) => li.innerHTML).slice(0, 4);
    e.els = e.els.filter((x) => x.id !== bb.id);
    const n = items.length, gap = 20, cw = (W - 120 - gap * (n - 1)) / n;
    items.forEach((it, i) => {
      e.els.push({ id: uid(), type: 'shape', shape: 'round', radius: 16, x: 60 + i * (cw + gap), y: 160, w: cw, h: H - 230, fill: 'soft', stroke: null });
      e.els.push({ id: uid(), type: 'text', x: 70 + i * (cw + gap), y: 180, w: cw - 20, h: 60, html: `<p>${i + 1}</p>`, size: 40, bold: true, color: 'acc', font: '+t' });
      e.els.push({ id: uid(), type: 'text', x: 70 + i * (cw + gap), y: 250, w: cw - 20, h: H - 330, html: it.replace(/<\/?p>/g, '') ? `<p>${it.replace(/<\/?p>/g, '')}</p>` : '', size: 20, color: 'tx', fit: true });
    });
    variants.push({ name: 'Body ako karty', s: e });
    const f = clone();
    const fb = find(f, body)!;
    Object.assign(fb, { size: (fb.size ?? 22) + 4, lh: 1.6, x: 120, w: W - 240 });
    if (title) Object.assign(find(f, title)!, { x: 120, w: W - 240 });
    variants.push({ name: 'Vzdušnejšie', s: f });
  }
  if (!variants.length) return toast('Pridajte na snímku nadpis, text alebo obrázok – návrhy sa ponúknu podľa obsahu');
  openSheet('✨ Návrhy dizajnu', `<div class="lg" style="grid-template-columns:1fr 1fr">${variants.map((v, i) => `<button data-i="${i}"><div class="tp" data-vp="${i}"></div>${v.name}</button>`).join('')}</div><div class="hint2" style="padding-top:10px">Návrh nahradí rozloženie aktuálnej snímky. Zmenu vrátite tlačidlom Späť.</div>`, (b) => {
    b.querySelectorAll<HTMLElement>('[data-vp]').forEach((box) => {
      const n = renderSlide(S.deck, variants[+box.dataset.vp!].s);
      n.style.transform = `scale(${box.clientWidth / S.deck.w})`;
      box.appendChild(n);
      fitTexts(n);
    });
    b.querySelectorAll<HTMLElement>('[data-i]').forEach((x) => (x.onclick = () => {
      snapshot();
      const v = variants[+x.dataset.i!].s;
      v.id = s.id;
      S.deck.slides[S.cur] = v;
      S.sel = null;
      closeSheet();
      full();
      scheduleSave();
    }));
  });
}

// ---------------- objekty ----------------
function arrangeSheet() {
  const e = selEl();
  if (!e) return toast('Najprv vyberte objekt na snímke');
  const W = S.deck.w, H = S.deck.h;
  const set = (o: Partial<El>) => { snapshot(); Object.assign(e, o); renderCanvas(); emit('change'); };
  listSheet('Usporiadať', [
    ['front', 'Preniesť dopredu', () => order(1)],
    ['back2', 'Poslať dozadu', () => order(-1)],
    ['front', 'Úplne dopredu', () => order(99)],
    ['back2', 'Úplne dozadu', () => order(-99)],
    ['ac', 'Zarovnať na stred vodorovne', () => set({ x: (W - e.w) / 2 })],
    ['vm', 'Zarovnať na stred zvisle', () => set({ y: (H - e.h) / 2 })],
    ['al', 'Zarovnať vľavo', () => set({ x: 40 })],
    ['ar', 'Zarovnať vpravo', () => set({ x: W - e.w - 40 })],
    ['vt', 'Zarovnať hore', () => set({ y: 30 })],
    ['vb', 'Zarovnať dole', () => set({ y: H - e.h - 30 })],
    ['rot', 'Otočiť o 90°', () => set({ rot: ((e.rot ?? 0) + 90) % 360 })],
    ['lock', e.locked ? 'Odomknúť polohu' : 'Zamknúť polohu', () => set({ locked: !e.locked })],
  ]);
}
function order(d: number) {
  const s = slide();
  const i = s.els.findIndex((x) => x.id === S.sel);
  if (i < 0) return;
  snapshot();
  const [e] = s.els.splice(i, 1);
  const j = d === 99 ? s.els.length : d === -99 ? 0 : Math.max(0, Math.min(s.els.length, i + d));
  s.els.splice(j, 0, e);
  renderCanvas();
  emit('change');
}
function dupEl() {
  const e = selEl();
  if (!e) return;
  const c: El = { ...JSON.parse(JSON.stringify(e)), id: uid(), x: e.x + 20, y: e.y + 20, ph: undefined, anim: undefined };
  addEl(c);
}
function delEl() {
  const e = selEl();
  if (!e) return;
  snapshot();
  slide().els = slide().els.filter((x) => x.id !== e.id);
  S.sel = null;
  renderCanvas();
  changed();
  emit('sel');
}
function opacitySheet() {
  const e = selEl()!;
  const cur = Math.round((e.opacity ?? 1) * 100);
  openSheet('Priehľadnosť', `<div class="zoomr"><input type="range" min="10" max="100" step="5" value="${cur}" id="op"><span id="opv">${cur} %</span></div>`, (b) => {
    const r = b.querySelector<HTMLInputElement>('#op')!;
    r.oninput = () => {
      snapshot('op' + e.id);
      e.opacity = +r.value / 100;
      b.querySelector('#opv')!.textContent = `${r.value} %`;
      rerenderEl(e);
    };
    r.onchange = () => emit('change');
  });
}
function radiusSheet() {
  const e = selEl()!;
  openSheet('Zaoblenie rohov', `<div class="sizes">${[0, 8, 16, 24, 40, 999].map((v) => `<button data-v="${v}" class="${(e.radius ?? 0) === v ? 'on' : ''}">${v === 999 ? 'Kruh' : v}</button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-v]').forEach((x) => (x.onclick = () => {
      snapshot();
      const v = +x.dataset.v!;
      e.radius = v === 999 ? Math.min(e.w, e.h) / 2 : v;
      if (v === 999) e.w = e.h = Math.min(e.w, e.h);
      rerenderEl(e);
      emit('change');
      closeSheet();
    })),
  );
}
function strokeSheet() {
  const e = selEl()!;
  const widths = [0.75, 1.5, 3, 4.5, 6, 9];
  pickColor(e.type === 'line' ? 'Farba čiary' : 'Obrys', e.stroke, themeCols(), (c) => {
    snapshot();
    e.stroke = c ?? (e.type === 'line' ? 'tx' : null);
    if (c && !e.sw) e.sw = e.type === 'line' ? 3 : 2;
    rerenderEl(e);
    emit('change');
    if (c) setTimeout(() => openSheet('Hrúbka a štýl', `<div class="sizes">${widths.map((w) => `<button data-w="${w}" class="${e.sw === w ? 'on' : ''}">${String(w).replace('.', ',')} pt</button>`).join('')}</div><div class="sec">Štýl</div><div class="chips">${[['solid', 'Plná'], ['dash', 'Čiarkovaná'], ['dot', 'Bodkovaná']].map(([k, l]) => `<button class="chip ${(e.dash ?? 'solid') === k ? 'on' : ''}" data-d="${k}">${l}</button>`).join('')}</div>`, (b) => {
      b.querySelectorAll<HTMLElement>('[data-w]').forEach((x) => (x.onclick = () => { snapshot('sw'); e.sw = +x.dataset.w!; b.querySelectorAll('[data-w]').forEach((y) => y.classList.toggle('on', y === x)); rerenderEl(e); emit('change'); }));
      b.querySelectorAll<HTMLElement>('[data-d]').forEach((x) => (x.onclick = () => { snapshot('dash'); e.dash = x.dataset.d as any; b.querySelectorAll('[data-d]').forEach((y) => y.classList.toggle('on', y === x)); rerenderEl(e); emit('change'); }));
    }), 280);
  }, e.type === 'line' ? 'Predvolená' : 'Bez obrysu');
}
function arrowsSheet() {
  const e = selEl()!;
  const opts: [string, boolean, boolean][] = [['Bez šípok', false, false], ['Šípka na konci', false, true], ['Šípka na začiatku', true, false], ['Obojstranná', true, true]];
  openSheet('Šípky', `<div class="lst">${opts.map(([l, a, b], i) => `<button class="li ${!!e.arrowStart === a && !!e.arrowEnd === b ? 'on' : ''}" data-i="${i}">${I(a && b ? 'flip' : b ? 'arrow' : a ? 'back' : 'line', 22)}<span>${l}</span></button>`).join('')}</div>`, (b) =>
    b.querySelectorAll<HTMLElement>('[data-i]').forEach((x) => (x.onclick = () => {
      snapshot();
      const [, a, z] = opts[+x.dataset.i!];
      e.arrowStart = a;
      e.arrowEnd = z;
      rerenderEl(e);
      emit('change');
      closeSheet();
    })),
  );
}

// ---------------- prechody a animácie ----------------
function setTrans(o: Partial<Transition>) {
  const s = slide();
  snapshot('trans');
  s.trans = { type: 'none', dur: 0.8, ...s.trans, ...o };
  changed();
  refreshRibbon();
}
function setAnim(type: string) {
  const e = selEl();
  if (!e) return;
  snapshot();
  if (type === 'none') e.anim = undefined;
  else {
    const max = Math.max(-1, ...slide().els.filter((x) => x.anim && x !== e).map((x) => x.anim!.order));
    e.anim = { type: type as Anim['type'], dir: e.anim?.dir ?? 'b', order: e.anim?.order ?? max + 1, dur: e.anim?.dur ?? 0.6 };
  }
  normalizeAnims();
  changed();
  refreshRibbon();
}
function normalizeAnims() {
  slide().els.filter((x) => x.anim).sort((a, b) => a.anim!.order - b.anim!.order).forEach((x, i) => (x.anim!.order = i));
}
function moveAnim(id: string, d: number) {
  const list = slide().els.filter((x) => x.anim).sort((a, b) => a.anim!.order - b.anim!.order);
  const i = list.findIndex((x) => x.id === id);
  const j = i + d;
  if (i < 0 || j < 0 || j >= list.length) return;
  snapshot();
  [list[i].anim!.order, list[j].anim!.order] = [list[j].anim!.order, list[i].anim!.order];
  normalizeAnims();
  changed();
  refreshRibbon();
}

// ---------------- export ----------------
function fitScales(): Record<string, number> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-99999px;top:0;visibility:hidden';
  document.body.appendChild(host);
  const out: Record<string, number> = {};
  for (const s of S.deck.slides) {
    const n = renderSlide(S.deck, s);
    host.appendChild(n);
    fitTexts(n);
    n.querySelectorAll<HTMLElement>('.el[data-fs]').forEach((x) => (out[x.dataset.id!] = +x.dataset.fs!));
    n.remove();
  }
  host.remove();
  return out;
}
function usedFonts() {
  const f = new Set<string>([S.deck.theme.font, S.deck.theme.tfont, 'Calibri']);
  for (const s of S.deck.slides) for (const e of s.els) {
    if (e.font && e.font !== '+t') f.add(e.font);
    for (const m of (e.html ?? '').matchAll(/font-family:\s*"?([^";]+)/g)) f.add(m[1].trim());
  }
  return [...f].filter((x) => FONTS.some((y) => y.name === x));
}
function cssText() {
  let css = '';
  for (const sh of Array.from(document.styleSheets)) {
    try {
      for (const r of Array.from(sh.cssRules)) if (/\.(sl|el|tb|tx|stbl|imgph)\b/.test((r as CSSStyleRule).selectorText ?? '')) css += r.cssText + '\n';
    } catch {}
  }
  return css;
}
/** HTML všetkých snímok na tlač / PDF (každá snímka = jedna strana). */
function printHtml() {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-99999px;top:0';
  document.body.appendChild(host);
  let body = '';
  for (const s of S.deck.slides) {
    if (s.hidden) continue;
    const n = renderSlide(S.deck, s);
    host.appendChild(n);
    fitTexts(n);
    body += `<div class="pg">${n.outerHTML}</div>`;
    n.remove();
  }
  host.remove();
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:${S.deck.w}pt ${S.deck.h}pt;margin:0}html,body{margin:0;padding:0}.pg{width:${S.deck.w}pt;height:${S.deck.h}pt;overflow:hidden;page-break-after:always;break-after:page;position:relative}.pg:last-child{page-break-after:auto;break-after:auto}.pg>.sl{transform:scale(${(4 / 3).toFixed(6)});transform-origin:0 0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}${cssText()}</style></head><body>${body}</body></html>`;
}
async function slidePng(i = S.cur, scale = 2): Promise<string> {
  const fonts = usedFonts();
  const uris: Record<string, string> = {};
  for (const f of FONTS.filter((x) => fonts.includes(x.name)))
    for (const face of f.faces) {
      const key = `${f.file}-${face}.ttf`;
      try {
        const r = await fetch(FONT_BASE + key);
        const b = await r.blob();
        uris[key] = await new Promise<string>((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result as string); fr.readAsDataURL(b); });
      } catch {}
    }
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-99999px;top:0';
  document.body.appendChild(host);
  const n = renderSlide(S.deck, S.deck.slides[i]);
  host.appendChild(n);
  fitTexts(n);
  const html = new XMLSerializer().serializeToString(n);
  host.remove();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S.deck.w}" height="${S.deck.h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>${fontFaceCss('', new Set(fonts), uris)}${cssText()}</style>${html}</div></foreignObject></svg>`;
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('Obrázok snímky sa nepodarilo vytvoriť')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  const c = document.createElement('canvas');
  c.width = S.deck.w * scale;
  c.height = S.deck.h * scale;
  const x = c.getContext('2d')!;
  x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
async function doExport(kind: string) {
  if (S.editing) exitEdit();
  try {
    if (kind === 'pptx') {
      toast('Pripravujem súbor PowerPoint…');
      const { toPptx } = await import('./pptxExport');
      const b64 = await toPptx(S.deck, S.name, fitScales());
      post({ type: 'export', format: 'pptx', b64, name: S.name });
    } else if (kind === 'pdf' || kind === 'print') post({ type: kind === 'pdf' ? 'export' : 'print', format: 'pdf', html: printHtml(), name: S.name, fonts: usedFonts(), w: S.deck.w, h: S.deck.h });
    else if (kind === 'png') {
      const u = await slidePng();
      post({ type: 'export', format: 'png', b64: u.split(',')[1], name: `${S.name} – snímka ${S.cur + 1}` });
    }
  } catch (e: any) {
    toast(String(e?.message ?? e));
  }
}
function exportMenu() {
  listSheet('Zdieľať a exportovať', [
    ['save', 'PowerPoint (.pptx)', () => doExport('pptx'), 'otvorí sa v PowerPointe, Google Slides aj LibreOffice'],
    ['page', 'PDF', () => doExport('pdf'), 'každá snímka na samostatnej strane'],
    ['image', 'Obrázok tejto snímky (PNG)', () => doExport('png')],
    ['print', 'Tlačiť', () => doExport('print')],
  ]);
}
function moreMenu() {
  listSheet('Ďalšie', [
    ['play', 'Prezentovať od začiatku', () => play(0)],
    ['presenter', 'Režim prednášajúceho', () => play(S.cur, true)],
    ['redo', 'Znova', () => { if (doRedo()) { full(); scheduleSave(); } else toast('Nie je čo zopakovať'); }],
    ['pencil', 'Premenovať', rename],
    ['share', 'Zdieľať a exportovať', exportMenu],
    ['info', 'Informácie', () => toast(`${S.deck.slides.length} snímok · ${S.deck.w / S.deck.h > 1.5 ? '16 : 9' : '4 : 3'} · motív ${S.deck.theme.name}`)],
  ]);
}
async function rename() {
  const n = await askText('Premenovať prezentáciu', 'Názov', S.name);
  if (!n?.trim()) return;
  S.name = n.trim();
  post({ type: 'rename', name: S.name });
  updateTitle();
}
function play(from = 0, presenter = false) {
  if (S.editing) exitEdit();
  save();
  startShow(from, presenter);
}
window.addEventListener('sk-show-end', () => goSlide(S.cur));

// ---------------- akcie ----------------
function act(a: string, el: HTMLElement) {
  const v = el.dataset.v ?? '';
  const e = selEl();
  switch (a) {
    case 'back':
      if (S.editing) return exitEdit();
      save();
      return post({ type: 'back' });
    case 'rename': return rename();
    case 'undo':
      if (S.editing) exitEdit();
      if (doUndo()) { full(); scheduleSave(); }
      return;
    case 'play': return play(0);
    case 'playCur': return play(S.cur);
    case 'presenter': return play(S.cur, true);
    case 'export': return exportMenu();
    case 'more': return moreMenu();
    case 'shclose': return closeSheet();
    case 'collapse':
      document.body.classList.toggle('collapsed');
      refreshRibbon();
      setTimeout(() => { layoutStage(); drawSel(); }, 30);
      return;
    case 'doneEdit': return exitEdit();
    // text
    case 'font': return fontPicker(txState().font, applyFont);
    case 'size': return sizePicker(txState().size, applySize);
    case 'grow': return stepSize(1);
    case 'shrink': return stepSize(-1);
    case 'clearFmt': return textCmd('removeFormat');
    case 'bold':
      if (!S.editing && e && (e.type === 'text' || e.type === 'shape')) return setWhole('bold', !e.bold);
      return textCmd('bold');
    case 'italic': return textCmd('italic');
    case 'underline': return textCmd('underline');
    case 'strike': return textCmd('strikeThrough');
    case 'color': return pickColor('Farba písma', e?.color, themeCols(), applyColor, 'Automatická');
    case 'hl': return pickColor('Zvýraznenie', null, themeCols(), (c) => textCmd('hiliteColor', c ? col(c, S.deck.theme, !!slide().alt) : 'transparent'), 'Bez zvýraznenia');
    case 'align':
      if (S.editing) return textCmd({ l: 'justifyLeft', c: 'justifyCenter', r: 'justifyRight', j: 'justifyFull' }[v]!);
      return setWhole('align', v);
    case 'valign':
      if (!e) return;
      snapshot();
      e.va = v as any;
      rerenderEl(e);
      emit('change');
      return refreshRibbon();
    case 'ul': return textCmd('insertUnorderedList');
    case 'ol': return textCmd('insertOrderedList');
    case 'indent': return textCmd('indent');
    case 'outdent': return textCmd('outdent');
    case 'lsp': return lineSpacing();
    // snímky
    case 'newSlide': return newSlide();
    case 'layout': return layoutSheet('Rozloženie snímky', changeLayout, slide().layout);
    case 'dupSlide': return dupSlide();
    case 'arrange': return arrangeSheet();
    case 'hideSlide': return toggleHidden();
    case 'toggleNotes':
      notesVisible = !notesVisible;
      $('#notesbox').style.display = notesVisible ? '' : 'none';
      return refreshRibbon();
    // vložiť
    case 'textbox': return insertText();
    case 'image': return post({ type: 'pick', what: 'image', purpose: 'insert' });
    case 'camera': return post({ type: 'pick', what: 'camera', purpose: 'insert' });
    case 'shapes': return shapeSheet(insertShape);
    case 'line': return insertLine(false);
    case 'arrowLine': return insertLine(true);
    case 'table': return tableSheet();
    case 'chart': return chartSheet(insertChart);
    case 'symbol': return symbolSheet();
    // návrh
    case 'theme': return setTheme(v, 0);
    case 'variant': return setTheme(S.deck.theme.id === 'pptx' ? 'stavba' : S.deck.theme.id, +v);
    case 'ratio': return setRatio(v as '169' | '43');
    case 'background': return backgroundSheet();
    case 'themeFont': return themeFontSheet();
    case 'suggest': return suggestions();
    // prechody
    case 'trans': return setTrans({ type: v as Transition['type'] });
    case 'tdir': return setTrans({ dir: v as any });
    case 'tdur': return setTrans({ dur: +v });
    case 'transAll': {
      snapshot();
      const t = slide().trans ?? { type: 'none', dur: 0.8 };
      S.deck.slides.forEach((s) => (s.trans = { ...t }));
      changed(true);
      return toast('Prechod použitý na všetky snímky');
    }
    case 'preview': return play(S.cur);
    // animácie
    case 'anim': return setAnim(v);
    case 'adir': if (e?.anim) { snapshot(); e.anim.dir = v as any; changed(); refreshRibbon(); } return;
    case 'adur': if (e?.anim) { snapshot(); e.anim.dur = +v; changed(); refreshRibbon(); } return;
    case 'animUp': return moveAnim(v, -1);
    case 'animDown': return moveAnim(v, 1);
    case 'selAnim': return select(v);
    case 'animTab':
      S.tab = 'anim';
      document.body.classList.remove('collapsed');
      return refreshRibbon();
    // objekt
    case 'edit': return openEl();
    case 'tblEdit': return e && tableEditor(e);
    case 'tblStyle': return e && tableStyle(e);
    case 'chartData': return e && chartEditor(e);
    case 'chartType': return e && chartSheet((k) => { snapshot(); e.chart!.kind = k; rerenderEl(e); emit('change'); }, e.chart?.kind);
    case 'replaceImg': return post({ type: 'pick', what: 'image', purpose: 'replace' });
    case 'radius': return radiusSheet();
    case 'fill': return e && pickColor('Výplň', e.fill, themeCols(), (c) => { snapshot(); e.fill = c; rerenderEl(e); emit('change'); });
    case 'stroke': return e && strokeSheet();
    case 'arrows': return arrowsSheet();
    case 'changeShape': return shapeSheet((k) => { if (!e) return; snapshot(); e.shape = k; rerenderEl(e); emit('change'); });
    case 'opacity': return e && opacitySheet();
    case 'shadow': if (e) { snapshot(); e.shadow = !e.shadow; rerenderEl(e); emit('change'); toast(e.shadow ? 'Tieň zapnutý' : 'Tieň vypnutý'); } return;
    case 'front': return order(1);
    case 'backward': return order(-1);
    case 'flip': if (e) { snapshot(); e.flipH = !e.flipH; rerenderEl(e); emit('change'); } return;
    case 'dupEl': return dupEl();
    case 'delEl': return delEl();
  }
}

document.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  const tab = t.closest<HTMLElement>('[data-tab]');
  if (tab && !t.closest('#show')) {
    const same = S.tab === tab.dataset.tab && !document.body.classList.contains('collapsed');
    S.tab = tab.dataset.tab!;
    document.body.classList.toggle('collapsed', same);
    refreshRibbon();
    setTimeout(() => { layoutStage(); drawSel(); }, 30);
    return;
  }
  const b = t.closest<HTMLElement>('[data-a]');
  if (b && !t.closest('#show')) act(b.dataset.a!, b);
});
// ťuknutie do pásu kariet nesmie zrušiť označenie textu
['#ribbon', '#ctx', '#quick'].forEach((s) => $(s).addEventListener('mousedown', (e) => { if (!(e.target as HTMLElement).closest('input,textarea')) e.preventDefault(); }));
$('#ribbon').addEventListener('pointerdown', (e) => { if (S.editing && !(e.target as HTMLElement).closest('input,textarea')) e.preventDefault(); });

// poznámky
$<HTMLTextAreaElement>('#notes').addEventListener('input', (e) => {
  snapshot('notes');
  slide().notes = (e.target as HTMLTextAreaElement).value;
  scheduleSave();
});
$<HTMLTextAreaElement>('#notes').addEventListener('focus', () => select(null));

// klávesnica telefónu: rýchla lišta a viditeľný text
let maxH = window.innerHeight;
window.addEventListener('resize', () => {
  if ($('#show').classList.contains('on')) return;
  maxH = Math.max(maxH, window.innerHeight);
  const kb = window.innerHeight < maxH * 0.78;
  document.body.classList.toggle('kb', kb && S.editing);
  layoutStage();
  drawSel();
  if (S.editing) $('#stage').scrollIntoView({ block: 'start' });
});
renderQuick();

// ---------------- správy z appky ----------------
function fitImage(w: number, h: number) {
  const mw = S.deck.w * 0.6, mh = S.deck.h * 0.6;
  const k = Math.min(mw / w, mh / h, 1.2);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}
async function load(m: any) {
  setLang(m.lang, '.sl, #notes, .tx, .th, #show .stage', EN_SLIDES);
  S.name = m.name ?? 'Prezentácia';
  try {
    if (m.deck) S.deck = m.deck;
    else if (m.pptxB64) {
      $('#title').innerHTML = `<b>${esc(S.name)}</b><small>Otváram súbor PowerPoint…</small>`;
      const { fromPptx } = await import('./pptxImport');
      S.deck = await fromPptx(m.pptxB64);
    } else if (m.template) {
      setTemplateLang(m.lang);
      S.deck = buildTemplate(m.template, m.theme);
    }
    else S.deck = newDeck();
  } catch (e: any) {
    post({ type: 'openFailed', message: String(e?.message ?? e) });
    return;
  }
  S.cur = 0;
  S.sel = null;
  resetHistory();
  S.loaded = true;
  full();
  if (m.pptxB64 || m.template) save();
  if (m.isNew) setTimeout(() => {
    const t = slide().els.find((e) => e.ph === 'title');
    if (t && !t.html) { select(t.id); enterEdit(true); }
  }, 300);
}

(window as any).__skenko = (m: any) => {
  switch (m.type) {
    case 'load':
      return load(m);
    case 'insertImage': {
      const img = new Image();
      img.onload = () => {
        const iw = img.naturalWidth, ih = img.naturalHeight;
        const e = selEl();
        if (m.purpose === 'bg') {
          snapshot();
          slide().bg = { type: 'image', src: m.src };
          renderCanvas();
          changed();
          return;
        }
        if (m.purpose === 'replace' && e?.type === 'image') {
          snapshot();
          e.src = m.src;
          e.iw = iw;
          e.ih = ih;
          rerenderEl(e);
          emit('change');
          return;
        }
        // prázdny zástupný symbol obrázka na snímke sa vyplní ako prvý
        const ph = slide().els.find((x) => x.type === 'image' && !x.src);
        if (ph) {
          snapshot();
          ph.src = m.src;
          ph.iw = iw;
          ph.ih = ih;
          S.sel = ph.id;
          renderCanvas();
          changed();
          emit('sel');
          return;
        }
        const s = fitImage(iw, ih);
        addEl({ id: uid(), type: 'image', ...center(s.w, s.h), w: s.w, h: s.h, src: m.src, iw, ih });
      };
      img.src = m.src;
      return;
    }
    case 'external':
      return setExternal(!!m.on);
    case 'audience':
      // druhá obrazovka: len snímky
      document.body.classList.add('aud');
      setLang(m.lang, '.sl, #show .stage', EN_SLIDES);
      S.deck = m.deck;
      S.loaded = false;
      return startShow(m.i ?? 0, false, true);
    case 'goto':
      return gotoStep(m.i, m.step ?? 0);
    case 'black':
      return setBlack(!!m.on);
    case 'hwBack':
      if ($('#show').classList.contains('on')) return stopShow();
      if ($('#sheet').classList.contains('on')) return closeSheet();
      if (S.editing) return exitEdit();
      if (S.sel) return select(null);
      save();
      return post({ type: 'back' });
    case 'showNext':
      return showNext();
    case 'showPrev':
      return showPrev();
    case 'flush':
      return save();
  }
};

bindCanvas();
window.addEventListener('resize', () => { layoutStage(); drawSel(); });
window.addEventListener('load', () => layoutStage());
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
void cleanHtml;
void txNode;
void confirmBox;
void tr;
if (!(window as any).__AUDIENCE) post({ type: 'ready' });

// samostatné spustenie v prehliadači (vývoj)
if (!(window as any).ReactNativeWebView && !(window as any).__AUDIENCE) setTimeout(() => !S.loaded && load({ template: 'ponuka', name: 'Ukážka' }), 50);
