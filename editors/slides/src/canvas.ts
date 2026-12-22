// Plátno editora: snímka, výber objektov, presúvanie, zmena veľkosti, otáčanie a písanie textu.
import { El } from './model';
import { fitTexts, renderEl, renderSlide } from './render';
import { $, S, emit, selEl, slide, snapshot } from './state';

let k = 1;
export const scale = () => k;

export function layoutStage() {
  const st = $('#stage');
  const w = st.clientWidth || window.innerWidth - 24;
  k = w / S.deck.w;
  st.style.height = `${S.deck.h * k}px`;
  $('#canvas').style.transform = `scale(${k})`;
  $('#ov').style.transform = `scale(${k})`;
  $('#ov').style.width = `${S.deck.w}px`;
  $('#ov').style.height = `${S.deck.h}px`;
}

export function renderCanvas() {
  const c = $('#canvas');
  c.innerHTML = '';
  const s = slide();
  if (!s) return;
  const n = renderSlide(S.deck, s, { hints: true });
  if (S.deck.theme.id !== 'pptx') n.style.setProperty('--slacc', S.deck.theme.acc);
  c.appendChild(n);
  fitTexts(n);
  drawSel();
}

/** Prekreslí jeden objekt bez prekreslenia celej snímky (rýchle pri ťahaní). */
export function rerenderEl(e: El) {
  const old = $('#canvas').querySelector<HTMLElement>(`.el[data-id="${e.id}"]`);
  if (!old) return renderCanvas();
  const n = renderEl(e, S.deck, !!slide().alt, { hints: true });
  old.replaceWith(n);
  fitTexts(n.parentElement!);
  drawSel();
}

function moveDom(e: El) {
  const n = $('#canvas').querySelector<HTMLElement>(`.el[data-id="${e.id}"]`);
  if (!n) return;
  n.style.left = `${e.x}px`;
  n.style.top = `${e.y}px`;
}

// ---------------- výber ----------------
export function drawSel(guides: [string, number][] = []) {
  const ov = $('#ov');
  const e = selEl();
  const hs = 15 / k, bw = 2 / k;
  let h = guides.map(([ax, v]) => (ax === 'x' ? `<div class="guide" style="left:${v - 0.5 / k}px;top:0;width:${1.5 / k}px;height:${S.deck.h}px"></div>` : `<div class="guide" style="top:${v - 0.5 / k}px;left:0;height:${1.5 / k}px;width:${S.deck.w}px"></div>`)).join('');
  if (e) {
    if (e.type === 'line') {
      const [p1, p2] = lineEnds(e);
      const hd = (n: string, p: number[]) => `<div class="hd" data-h="${n}" style="left:${p[0] - hs / 2}px;top:${p[1] - hs / 2}px;width:${hs}px;height:${hs}px;border-width:${bw}px"></div>`;
      h += hd('p1', p1) + hd('p2', p2);
    } else {
      const hd = (n: string, x: number, y: number) => `<div class="hd" data-h="${n}" style="left:${x - hs / 2}px;top:${y - hs / 2}px;width:${hs}px;height:${hs}px;border-width:${bw}px"></div>`;
      const W = e.w, H = e.h;
      const pts: [string, number, number][] = [['nw', 0, 0], ['n', W / 2, 0], ['ne', W, 0], ['e', W, H / 2], ['se', W, H], ['s', W / 2, H], ['sw', 0, H], ['w', 0, H / 2]];
      const small = W * k < 60 || H * k < 60;
      h += `<div style="position:absolute;left:${e.x}px;top:${e.y}px;width:${W}px;height:${H}px;transform:rotate(${e.rot ?? 0}deg)">
        <div class="selb" style="inset:-${bw}px;border-width:${bw}px;${S.editing ? 'border-style:dashed;' : ''}"></div>
        ${S.editing || e.locked ? '' : pts.filter(([n]) => !small || n.length === 2).map(([n, x, y]) => hd(n, x, y)).join('')}
        ${S.editing || e.locked ? '' : `<div class="rotl" style="top:-${28 / k}px;width:${bw}px;height:${20 / k}px;margin-left:-${bw / 2}px"></div>${hd('rot', W / 2, -32 / k)}`}
      </div>`;
    }
  }
  ov.innerHTML = h;
}

function lineEnds(e: El): [number[], number[]] {
  return e.lineDown === false ? [[e.x, e.y + e.h], [e.x + e.w, e.y]] : [[e.x, e.y], [e.x + e.w, e.y + e.h]];
}
function setLine(e: El, a: number[], b: number[]) {
  // ľavý koniec je vždy začiatok; pri prehodení sa vymenia aj šípky
  if (b[0] < a[0]) {
    [a, b] = [b, a];
    [e.arrowStart, e.arrowEnd] = [e.arrowEnd, e.arrowStart];
  }
  e.x = a[0];
  e.w = Math.max(0, b[0] - a[0]);
  e.y = Math.min(a[1], b[1]);
  e.h = Math.abs(b[1] - a[1]);
  e.lineDown = a[1] <= b[1];
}

export function select(id: string | null) {
  if (S.editing) exitEdit();
  S.sel = id;
  drawSel();
  emit('sel');
}

// ---------------- prichytávanie ----------------
function snap(e: El, nx: number, ny: number): { x: number; y: number; g: [string, number][] } {
  const th = 7 / k;
  const xs = [0, S.deck.w / 2, S.deck.w];
  const ys = [0, S.deck.h / 2, S.deck.h];
  for (const o of slide().els) {
    if (o.id === e.id || o.deco) continue;
    xs.push(o.x, o.x + o.w / 2, o.x + o.w);
    ys.push(o.y, o.y + o.h / 2, o.y + o.h);
  }
  const g: [string, number][] = [];
  let bx = nx, by = ny, dx = th, dy = th;
  for (const [off, w] of [[0, 0], [e.w / 2, 0], [e.w, 0]]) {
    void w;
    for (const v of xs) {
      const d = Math.abs(nx + off - v);
      if (d < dx) { dx = d; bx = v - off; g[0] = ['x', v]; }
    }
  }
  for (const off of [0, e.h / 2, e.h]) {
    for (const v of ys) {
      const d = Math.abs(ny + off - v);
      if (d < dy) { dy = d; by = v - off; g[1] = ['y', v]; }
    }
  }
  return { x: bx, y: by, g: g.filter(Boolean) };
}

// ---------------- dotyky na plátne ----------------
let drag: null | { mode: string; id: string; sx: number; sy: number; o: El; moved: boolean; wasSel: boolean; pid: number } = null;

function toSlide(ev: PointerEvent) {
  const r = $('#stage').getBoundingClientRect();
  return { x: (ev.clientX - r.left) / k, y: (ev.clientY - r.top) / k };
}

export function bindCanvas() {
  const st = $('#stage');
  st.addEventListener('pointerdown', (ev) => {
    const t = ev.target as HTMLElement;
    // písanie v aktívnom poli – nechaj prehliadač umiestniť kurzor
    if (S.editing && t.closest('.tx[contenteditable="true"]')) return;
    const hd = t.closest<HTMLElement>('.hd');
    const p = toSlide(ev);
    if (hd && selEl()) {
      ev.preventDefault();
      const e = selEl()!;
      drag = { mode: hd.dataset.h!, id: e.id, sx: p.x, sy: p.y, o: { ...e }, moved: false, wasSel: true, pid: ev.pointerId };
      st.setPointerCapture(ev.pointerId);
      return;
    }
    if (S.editing) exitEdit();
    const elNode = t.closest<HTMLElement>('#canvas .el');
    let e = elNode ? slide().els.find((x) => x.id === elNode.dataset.id) ?? null : null;
    // čiaru je ťažké trafiť – skúsime ju nájsť v okolí
    if (!e) e = hitLine(p.x, p.y);
    if (!e) {
      select(null);
      return;
    }
    ev.preventDefault();
    const wasSel = S.sel === e.id;
    if (!wasSel) select(e.id);
    drag = { mode: 'move', id: e.id, sx: p.x, sy: p.y, o: { ...e }, moved: false, wasSel, pid: ev.pointerId };
    st.setPointerCapture(ev.pointerId);
  });
  st.addEventListener('pointermove', (ev) => {
    if (!drag || ev.pointerId !== drag.pid) return;
    const p = toSlide(ev);
    const dx = p.x - drag.sx, dy = p.y - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) * k < 5) return;
    const e = slide().els.find((x) => x.id === drag!.id);
    if (!e || e.locked) return;
    if (!drag.moved) snapshot('drag' + e.id + drag.mode);
    drag.moved = true;
    const o = drag.o;
    if (drag.mode === 'move') {
      const s = snap(e, o.x + dx, o.y + dy);
      e.x = Math.round(s.x * 10) / 10;
      e.y = Math.round(s.y * 10) / 10;
      moveDom(e);
      drawSel(s.g);
    } else if (drag.mode === 'rot') {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      let a = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90;
      a = ((a % 360) + 360) % 360;
      for (const s of [0, 45, 90, 135, 180, 225, 270, 315, 360]) if (Math.abs(a - s) < 4) a = s % 360;
      e.rot = Math.round(a);
      rerenderEl(e);
    } else if (drag.mode === 'p1' || drag.mode === 'p2') {
      const [a, b] = lineEnds(o);
      if (drag.mode === 'p1') setLine(e, [a[0] + dx, a[1] + dy], b);
      else setLine(e, a, [b[0] + dx, b[1] + dy]);
      rerenderEl(e);
    } else resize(e, o, drag.mode, dx, dy);
  });
  const up = (ev: PointerEvent) => {
    if (!drag || ev.pointerId !== drag.pid) return;
    const d = drag;
    drag = null;
    const e = slide().els.find((x) => x.id === d.id);
    if (d.moved) {
      drawSel();
      emit('change');
      return;
    }
    // druhé ťuknutie na vybraný objekt – úprava obsahu
    if (e && d.wasSel && d.mode === 'move') emit('open');
  };
  st.addEventListener('pointerup', up);
  st.addEventListener('pointercancel', up);
  st.addEventListener('dblclick', () => selEl() && emit('open'));
}

function hitLine(x: number, y: number): El | null {
  const th = 14 / k;
  for (const e of [...slide().els].reverse()) {
    if (e.type !== 'line') continue;
    const [a, b] = lineEnds(e);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (L * L)));
    const d = Math.hypot(x - (a[0] + t * (b[0] - a[0])), y - (a[1] + t * (b[1] - a[1])));
    if (d < th) return e;
  }
  return null;
}

function resize(e: El, o: El, mode: string, dx: number, dy: number) {
  const r = ((o.rot ?? 0) * Math.PI) / 180;
  // posun prsta v súradniciach otočeného objektu
  const lx = dx * Math.cos(r) + dy * Math.sin(r);
  const ly = -dx * Math.sin(r) + dy * Math.cos(r);
  const sx = mode.includes('e') ? 1 : mode.includes('w') ? -1 : 0;
  const sy = mode.includes('s') ? 1 : mode.includes('n') ? -1 : 0;
  let w = Math.max(12, o.w + sx * lx);
  let h = Math.max(12, o.h + sy * ly);
  // obrázky a rohové úchyty: zachovať pomer strán
  if (sx && sy && (e.type === 'image' || e.type === 'chart' || e.shape === 'ellipse' && Math.abs(o.w - o.h) < 1)) {
    const kk = Math.max(w / o.w, h / o.h);
    w = o.w * kk;
    h = o.h * kk;
  }
  const cxl = (sx * (w - o.w)) / 2, cyl = (sy * (h - o.h)) / 2;
  const cx = o.x + o.w / 2 + cxl * Math.cos(r) - cyl * Math.sin(r);
  const cy = o.y + o.h / 2 + cxl * Math.sin(r) + cyl * Math.cos(r);
  e.w = Math.round(w * 10) / 10;
  e.h = Math.round(h * 10) / 10;
  e.x = Math.round((cx - w / 2) * 10) / 10;
  e.y = Math.round((cy - h / 2) * 10) / 10;
  if (e.type === 'table' && e.tbl) e.tbl = { ...e.tbl };
  rerenderEl(e);
}

// ---------------- písanie textu ----------------
document.execCommand('defaultParagraphSeparator', false, 'p');

export function txNode(id: string) {
  return $('#canvas').querySelector<HTMLElement>(`.el[data-id="${id}"] .tx`);
}

export function cleanHtml(h: string) {
  const s = h
    .replace(/<div(\s[^>]*)?>/g, '<p$1>')
    .replace(/<\/div>/g, '</p>')
    .replace(/<font size="7">/g, '<span data-fs="1">')
    .replace(/\sclass="tx[^"]*"/g, '');
  const plain = s.replace(/<[^>]+>/g, '').replace(/&nbsp;|\s/g, '');
  return plain ? s : '';
}

export function enterEdit(selectAll = false) {
  const e = selEl();
  if (!e || (e.type !== 'text' && e.type !== 'shape') || e.locked) return;
  if (e.type === 'shape' && e.html == null) {
    snapshot();
    e.html = '';
    rerenderEl(e);
  }
  let tx = txNode(e.id);
  if (!tx) return;
  if (tx.classList.contains('hint')) {
    tx.classList.remove('hint');
    tx.innerHTML = '<p><br></p>';
  }
  S.editing = true;
  document.body.classList.add('editing');
  tx.contentEditable = 'true';
  tx.spellcheck = false;
  tx.focus();
  const r = document.createRange();
  r.selectNodeContents(tx);
  if (!selectAll) r.collapse(false);
  const s = getSelection()!;
  s.removeAllRanges();
  s.addRange(r);
  let first = true;
  tx.oninput = () => {
    if (first) snapshot('type' + e.id);
    first = false;
    e.html = cleanHtml(tx!.innerHTML);
    const el = tx!.closest<HTMLElement>('.el');
    if (el?.dataset.fit) fitTexts(el.parentElement!);
    emit('typing');
  };
  drawSel();
  emit('sel');
}

export function exitEdit() {
  if (!S.editing) return;
  const e = selEl();
  const tx = e ? txNode(e.id) : null;
  S.editing = false;
  document.body.classList.remove('editing');
  if (e && tx) {
    e.html = cleanHtml(tx.innerHTML);
    tx.contentEditable = 'false';
    tx.blur();
    rerenderEl(e);
  }
  getSelection()?.removeAllRanges();
  emit('change');
  emit('sel');
}

/** Príkaz pre označený text; ak sa nepíše, použije sa na celý text objektu (bez otvorenia klávesnice). */
export function execText(cmd: string, val?: string) {
  const e = selEl();
  if (!e) return;
  if (S.editing) {
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(cmd, false, val);
    const tx = txNode(e.id)!;
    normalizeFonts(tx);
    e.html = cleanHtml(tx.innerHTML);
    emit('typing');
    return;
  }
  if (e.type !== 'text' && e.type !== 'shape') return;
  snapshot();
  if (e.html == null) e.html = '';
  rerenderEl(e);
  const tx = txNode(e.id);
  if (!tx) return;
  if (tx.classList.contains('hint')) return;
  tx.contentEditable = 'true';
  tx.inputMode = 'none';
  tx.focus({ preventScroll: true });
  const r = document.createRange();
  r.selectNodeContents(tx);
  getSelection()!.removeAllRanges();
  getSelection()!.addRange(r);
  document.execCommand('styleWithCSS', false, 'true');
  document.execCommand(cmd, false, val);
  normalizeFonts(tx);
  e.html = cleanHtml(tx.innerHTML);
  tx.contentEditable = 'false';
  tx.removeAttribute('inputmode');
  tx.blur();
  getSelection()!.removeAllRanges();
  rerenderEl(e);
  emit('change');
}

/** <font size=7> a <font face> z execCommand → span so štýlom. */
let pendingSize = 0;
let pendingFont = '';
export function setPending(size: number, font: string) {
  pendingSize = size;
  pendingFont = font;
}
function normalizeFonts(root: HTMLElement) {
  root.querySelectorAll('font').forEach((f) => {
    const sp = document.createElement('span');
    if (f.getAttribute('size') === '7' && pendingSize) sp.style.fontSize = `${pendingSize}px`;
    if (f.getAttribute('face')) sp.style.fontFamily = `"${f.getAttribute('face')}"`;
    if (f.getAttribute('color')) sp.style.color = f.getAttribute('color')!;
    sp.innerHTML = f.innerHTML;
    f.replaceWith(sp);
  });
  root.querySelectorAll<HTMLElement>('span[style*="font-size"]').forEach((s) => {
    if (/xxx-large|-webkit-xxx-large/.test(s.style.fontSize) && pendingSize) s.style.fontSize = `${pendingSize}px`;
  });
  void pendingFont;
}

/** Odstráni z HTML vlastnosť nastavenú na celý objekt (veľkosť, písmo, farbu, tučnosť, zarovnanie). */
export function stripInline(html: string, prop: 'font-size' | 'font-family' | 'color' | 'font-weight' | 'text-align') {
  const d = document.createElement('div');
  d.innerHTML = html;
  d.querySelectorAll<HTMLElement>('[style]').forEach((n) => {
    n.style.removeProperty(prop);
    if (!n.getAttribute('style')) n.removeAttribute('style');
  });
  if (prop === 'font-weight') d.querySelectorAll('b,strong').forEach((b) => b.replaceWith(...Array.from(b.childNodes)));
  if (prop === 'color' || prop === 'font-family') d.querySelectorAll('font').forEach((f) => f.replaceWith(...Array.from(f.childNodes)));
  return d.innerHTML;
}

// ---------------- pás náhľadov ----------------
const TW = 112;
export function renderThumbs() {
  const box = $('#thumbs');
  const kk = TW / S.deck.w;
  const th = S.deck.h * kk;
  box.innerHTML = '';
  S.deck.slides.forEach((s, i) => {
    const d = document.createElement('div');
    d.className = `th${i === S.cur ? ' on' : ''}${s.hidden ? ' hid' : ''}`;
    d.dataset.i = String(i);
    const f = document.createElement('div');
    f.className = 'tf';
    f.style.cssText = `width:${TW}px;height:${th}px`;
    const n = renderSlide(S.deck, s);
    n.style.transform = `scale(${kk})`;
    f.appendChild(n);
    d.appendChild(f);
    d.insertAdjacentHTML('beforeend', `<em>${i + 1}</em>${s.els.some((e) => e.anim) || (s.trans && s.trans.type !== 'none') ? '<span class="an">⚡</span>' : ''}`);
    box.appendChild(d);
    requestAnimationFrame(() => fitTexts(n));
  });
  const add = document.createElement('button');
  add.className = 'addsl';
  add.dataset.a = 'newSlide';
  add.style.cssText = `width:${TW - 34}px;height:${th}px`;
  add.innerHTML = '<span style="font:600 28px var(--ui)">+</span>';
  box.appendChild(add);
  box.querySelector('.th.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

export function updateThumb(i = S.cur) {
  const d = $('#thumbs').querySelector<HTMLElement>(`.th[data-i="${i}"] .tf`);
  if (!d) return renderThumbs();
  const kk = TW / S.deck.w;
  const n = renderSlide(S.deck, S.deck.slides[i]);
  n.style.transform = `scale(${kk})`;
  d.innerHTML = '';
  d.appendChild(n);
  fitTexts(n);
}
