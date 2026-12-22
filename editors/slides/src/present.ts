// Prezentovanie: celá obrazovka, prechody, animácie, pero, laser, prehľad a režim prednášajúceho.
import { El } from './model';
import { fitTexts, renderSlide } from './render';
import { $, S, post } from './state';
import { I } from './icons';

let idx = 0;
let step = 0;
let presenter = false;
let tool: '' | 'pen' | 'laser' = '';
let penColor = '#EE7A1B';
let started = 0;
let timer: any = 0;
let idleT: any = 0;
let busy = false;
/** divácky režim – druhá obrazovka bez ovládania, riadená z telefónu */
let audience = false;

const visible = () => S.deck.slides.map((s, i) => (s.hidden ? -1 : i)).filter((i) => i >= 0);
const anims = (i: number): El[] => S.deck.slides[i].els.filter((e) => e.anim).sort((a, b) => a.anim!.order - b.anim!.order);

function box() {
  return $('#show');
}

export function startShow(from = S.cur, asPresenter = false, asAudience = false) {
  audience = asAudience;
  const vis = visible();
  if (!vis.length) return;
  idx = vis.includes(from) ? from : vis.find((i) => i >= from) ?? vis[0];
  step = 0;
  presenter = asPresenter;
  tool = '';
  started = Date.now();
  const b = box();
  b.innerHTML = `
    <div class="stage"></div><canvas id="pen"></canvas><div id="laser"></div><div class="blk"></div>
    <div class="pill" id="pTop" style="right:14px;top:12px"><button class="ic" data-s="exit">${I('x', 22, 2)}</button><span class="t" id="pCnt"></span><span class="t" id="pTime" style="color:#bbb;font-weight:600;padding-left:0"></span></div>
    <div class="pill" id="pTools" style="right:14px;bottom:12px"><button class="ic" data-s="pen">${I('pencil', 22, 2)}</button><button class="ic" data-s="laser">${I('laser', 22, 2)}</button><button class="ic" data-s="black">${I('black', 22, 2)}</button><button class="ic" data-s="grid">${I('grid', 22, 2)}</button><span style="width:1px;height:28px;background:rgba(255,255,255,.2)"></span><button class="ic" data-s="prev">${I('prev', 22, 2.2)}</button><button class="ic" data-s="next">${I('next', 22, 2.2)}</button></div>
    <div class="pill" id="pCols" style="left:14px;bottom:12px;display:none">${['#EE7A1B', '#FF3B30', '#FFD60A', '#30D158', '#0A84FF', '#FFFFFF'].map((c) => `<button class="dot ${c === penColor ? 'on' : ''}" data-col="${c}" style="background:${c}"></button>`).join('')}<button class="ic" data-s="clear" style="width:36px;height:36px">${I('trash', 18, 2)}</button></div>
    <div class="ovw"><div class="g"></div></div>
    <div class="pv"></div>`;
  b.classList.add('on');
  b.classList.remove('idle');
  window.addEventListener('resize', onResize);
  if (audience) {
    b.classList.add('idle');
    setTimeout(() => { onResize(); show(idx, 'none'); }, 60);
    return;
  }
  post({ type: 'present', on: true, presenter, i: idx, deck: presenter ? S.deck : undefined });
  document.addEventListener('keydown', onKey);
  timer = setInterval(tick, 1000);
  setTimeout(() => { onResize(); show(idx, 'none'); }, 60);
  wire();
  poke();
}

export function stopShow() {
  const b = box();
  b.classList.remove('on');
  b.innerHTML = '';
  clearInterval(timer);
  clearTimeout(idleT);
  window.removeEventListener('resize', onResize);
  document.removeEventListener('keydown', onKey);
  post({ type: 'present', on: false });
  S.cur = idx;
  window.dispatchEvent(new Event('sk-show-end'));
}

function geom() {
  const W = window.innerWidth, H = window.innerHeight;
  const k = Math.min(W / S.deck.w, H / S.deck.h);
  return { k, x: (W - S.deck.w * k) / 2, y: (H - S.deck.h * k) / 2, w: S.deck.w * k, h: S.deck.h * k };
}

function onResize() {
  const g = geom();
  const st = box().querySelector<HTMLElement>('.stage')!;
  if (!st) return;
  Object.assign(st.style, { left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px` });
  st.querySelectorAll<HTMLElement>(':scope > .sl').forEach((n) => (n.style.transform = `scale(${g.k})`));
  const c = $<HTMLCanvasElement>('#pen');
  const dpr = window.devicePixelRatio || 1;
  c.width = g.w * dpr;
  c.height = g.h * dpr;
  Object.assign(c.style, { left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px` });
  c.getContext('2d')!.scale(dpr, dpr);
  // na výšku v režime prednášajúceho ukážeme pult, inak celú snímku
  const pv = box().querySelector<HTMLElement>('.pv')!;
  const W = window.innerWidth, H = window.innerHeight;
  pv.style.display = presenter && H > W ? 'block' : 'none';
  if (presenter && H > W) renderPresenter();
}

function slideNode(i: number, revealed: number) {
  const n = renderSlide(S.deck, S.deck.slides[i]);
  n.style.transform = `scale(${geom().k})`;
  const list = anims(i);
  list.forEach((e, j) => {
    if (j >= revealed) {
      const el = n.querySelector<HTMLElement>(`.el[data-id="${e.id}"]`);
      if (el) el.style.visibility = 'hidden';
    }
  });
  return n;
}

function show(i: number, how: 'next' | 'prev' | 'none' | 'jump', revealAll = false) {
  const st = box().querySelector<HTMLElement>('.stage');
  if (!st) return;
  const s = S.deck.slides[i];
  step = revealAll ? anims(i).length : 0;
  const n = slideNode(i, step);
  const old = st.querySelector<HTMLElement>(':scope > .sl');
  st.appendChild(n);
  fitTexts(n);
  clearPen();
  const tr = how === 'next' && s.trans && s.trans.type !== 'none' ? s.trans : how === 'prev' && S.deck.slides[idx]?.trans && S.deck.slides[idx].trans!.type !== 'none' ? { ...S.deck.slides[idx].trans!, back: true } : null;
  idx = i;
  if (old && tr) {
    busy = true;
    const dur = Math.max(150, (tr.dur ?? 0.7) * 1000);
    const g = geom();
    const k = g.k;
    const sc = `scale(${k})`;
    const back = (tr as any).back;
    const dirX = (tr.dir === 'r' ? -1 : tr.dir === 't' || tr.dir === 'b' ? 0 : 1) * (back ? -1 : 1);
    const dirY = (tr.dir === 'b' ? -1 : tr.dir === 't' ? 1 : 0) * (back ? -1 : 1);
    const opts = { duration: dur, easing: 'cubic-bezier(.4,0,.2,1)' };
    let a: Animation;
    switch (tr.type) {
      case 'fade':
        a = n.animate([{ opacity: 0 }, { opacity: 1 }], opts);
        break;
      case 'push':
        a = n.animate([{ transform: `translate(${dirX * g.w}px,${dirY * g.h}px) ${sc}` }, { transform: sc }], opts);
        old.animate([{ transform: sc }, { transform: `translate(${-dirX * g.w}px,${-dirY * g.h}px) ${sc}` }], opts);
        break;
      case 'cover':
        a = n.animate([{ transform: `translate(${dirX * g.w}px,${dirY * g.h}px) ${sc}` }, { transform: sc }], opts);
        break;
      case 'wipe':
        a = n.animate([{ clipPath: dirX > 0 ? 'inset(0 0 0 100%)' : dirX < 0 ? 'inset(0 100% 0 0)' : dirY > 0 ? 'inset(100% 0 0 0)' : 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], opts);
        break;
      case 'split':
        a = n.animate([{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }], opts);
        break;
      case 'zoom':
        a = n.animate([{ opacity: 0, transform: `translate(${g.w * 0.1}px,${g.h * 0.1}px) scale(${k * 0.8})` }, { opacity: 1, transform: sc }], opts);
        break;
      default:
        a = n.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1 });
    }
    a.onfinish = () => { old.remove(); busy = false; };
  } else old?.remove();
  updateInfo();
  if (presenter) renderPresenter();
  if (!audience) post({ type: 'showSlide', i: idx, step });
}

function reveal(forward: boolean) {
  const list = anims(idx);
  const st = box().querySelector<HTMLElement>('.stage > .sl:last-child');
  if (!st) return;
  if (forward) {
    const e = list[step];
    const el = st.querySelector<HTMLElement>(`.el[data-id="${e.id}"]`);
    step++;
    if (el) {
      el.style.visibility = 'visible';
      const a = e.anim!;
      const d = Math.max(100, (a.dur ?? 0.6) * 1000);
      const off = a.dir === 'l' ? 'translateX(-60%)' : a.dir === 't' ? 'translateY(-60%)' : a.dir === 'r' ? 'translateX(60%)' : 'translateY(60%)';
      const base = el.style.transform || '';
      const kf: Keyframe[] =
        a.type === 'fade' ? [{ opacity: 0 }, { opacity: 1 }]
        : a.type === 'fly' ? [{ transform: `${off} ${base}`, opacity: 0 }, { transform: base || 'none', opacity: 1 }]
        : a.type === 'zoom' ? [{ transform: `scale(.3) ${base}`, opacity: 0 }, { transform: base || 'none', opacity: 1 }]
        : a.type === 'wipe' ? [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }]
        : a.type === 'rise' ? [{ transform: `translateY(30px) ${base}`, opacity: 0 }, { transform: base || 'none', opacity: 1 }]
        : [{ opacity: 1 }, { opacity: 1 }];
      if (a.type !== 'appear') el.animate(kf, { duration: d, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  } else {
    step--;
    const e = list[step];
    const el = st.querySelector<HTMLElement>(`.el[data-id="${e.id}"]`);
    if (el) el.style.visibility = 'hidden';
  }
  updateInfo();
  if (presenter) renderPresenter();
  if (!audience) post({ type: 'showSlide', i: idx, step });
}

export function next() {
  if (busy) return;
  if (step < anims(idx).length) return reveal(true);
  const vis = visible();
  const n = vis.find((i) => i > idx);
  if (n == null) return endScreen();
  show(n, 'next');
}
export function prev() {
  if (busy) return;
  const st = box().querySelector('.stage > .end');
  if (st) {
    st.remove();
    return;
  }
  if (step > 0) return reveal(false);
  const vis = visible();
  const p = [...vis].reverse().find((i) => i < idx);
  if (p == null) return;
  show(p, 'prev', true);
}
function endScreen() {
  const st = box().querySelector<HTMLElement>('.stage')!;
  if (st.querySelector('.end')) return stopShow();
  const d = document.createElement('div');
  d.className = 'end';
  d.style.cssText = 'position:absolute;inset:0;background:#000;color:#9aa0a8;display:flex;align-items:center;justify-content:center;font:600 16px var(--ui);z-index:2;text-align:center;padding:20px';
  d.textContent = 'Koniec prezentácie. Ťuknite pre ukončenie.';
  st.appendChild(d);
}

function updateInfo() {
  const vis = visible();
  const c = box().querySelector('#pCnt');
  if (c) c.textContent = `${vis.indexOf(idx) + 1} / ${vis.length}`;
  tick();
}
const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  return (h ? h + ':' : '') + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};
function tick() {
  const t = box().querySelector('#pTime');
  if (t) t.textContent = '⏱ ' + fmt(Date.now() - started);
  const pt = box().querySelector('#pvTime');
  if (pt) pt.textContent = fmt(Date.now() - started);
  const pc = box().querySelector('#pvClock');
  if (pc) pc.textContent = new Date().toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
}

function poke() {
  box().classList.remove('idle');
  clearTimeout(idleT);
  idleT = setTimeout(() => { if (!tool) box().classList.add('idle'); }, 3500);
}

function setTool(t: typeof tool) {
  tool = tool === t ? '' : t;
  box().querySelectorAll<HTMLElement>('[data-s="pen"],[data-s="laser"]').forEach((b) => b.classList.toggle('on', b.dataset.s === tool));
  ($('#pCols') as HTMLElement).style.display = tool === 'pen' ? 'flex' : 'none';
  $('#laser').style.display = 'none';
  if (presenter) renderPresenter();
}
function clearPen() {
  const c = document.querySelector<HTMLCanvasElement>('#pen');
  if (!c) return;
  c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
}
function toggleBlack() {
  const b = box().querySelector<HTMLElement>('.blk')!;
  setBlack(b.style.display !== 'block');
}
export function setBlack(on: boolean) {
  const b = box().querySelector<HTMLElement>('.blk');
  if (!b) return;
  b.style.display = on ? 'block' : 'none';
  if (!audience) post({ type: 'showBlack', on });
}
function overview() {
  const o = box().querySelector<HTMLElement>('.ovw')!;
  if (o.style.display === 'block') return void (o.style.display = 'none');
  const g = o.querySelector<HTMLElement>('.g')!;
  g.innerHTML = '';
  o.style.display = 'block';
  S.deck.slides.forEach((s, i) => {
    if (s.hidden) return;
    const b = document.createElement('button');
    b.className = i === idx ? 'on' : '';
    const n = renderSlide(S.deck, s);
    g.appendChild(b);
    const kk = b.clientWidth / S.deck.w;
    n.style.transform = `scale(${kk})`;
    b.appendChild(n);
    b.insertAdjacentHTML('beforeend', `<em>${i + 1}</em>`);
    fitTexts(n);
    b.onclick = () => { o.style.display = 'none'; show(i, 'jump'); };
  });
}

function wire() {
  const b = box();
  b.onclick = (e) => {
    const t = e.target as HTMLElement;
    const btn = t.closest<HTMLElement>('[data-s],[data-col],[data-pv]');
    if (btn) {
      e.stopPropagation();
      const s = btn.dataset.s ?? btn.dataset.pv;
      if (btn.dataset.col) {
        penColor = btn.dataset.col;
        b.querySelectorAll('[data-col]').forEach((x) => x.classList.toggle('on', x === btn));
        return;
      }
      if (s === 'exit') stopShow();
      else if (s === 'next') next();
      else if (s === 'prev') prev();
      else if (s === 'pen') setTool('pen');
      else if (s === 'laser') setTool('laser');
      else if (s === 'black') toggleBlack();
      else if (s === 'grid') overview();
      else if (s === 'clear') clearPen();
      poke();
      return;
    }
    if (t.closest('.ovw') || t.closest('.pv')) return;
    if (tool) return;
    if (b.classList.contains('idle') && !t.closest('.stage')) return poke();
    const blk = b.querySelector<HTMLElement>('.blk')!;
    if (blk.style.display === 'block') return setBlack(false);
    if (e.clientX < window.innerWidth * 0.3) prev();
    else next();
    poke();
  };
  // pero, laser a potiahnutie prstom
  const cv = $<HTMLCanvasElement>('#pen');
  let last: [number, number] | null = null;
  let sw: { x: number; y: number; t: number } | null = null;
  b.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.pill,.ovw,.pv')) return;
    if (tool === 'pen') {
      const r = cv.getBoundingClientRect();
      last = [e.clientX - r.left, e.clientY - r.top];
    } else if (tool === 'laser') {
      const l = $('#laser');
      l.style.display = 'block';
      l.style.left = `${e.clientX}px`;
      l.style.top = `${e.clientY}px`;
    } else sw = { x: e.clientX, y: e.clientY, t: Date.now() };
  });
  b.addEventListener('pointermove', (e) => {
    if (tool === 'pen' && last) {
      const r = cv.getBoundingClientRect();
      const p: [number, number] = [e.clientX - r.left, e.clientY - r.top];
      const c = cv.getContext('2d')!;
      c.strokeStyle = penColor;
      c.lineWidth = Math.max(3, r.width / 220);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(last[0], last[1]);
      c.lineTo(p[0], p[1]);
      c.stroke();
      last = p;
    } else if (tool === 'laser') {
      const l = $('#laser');
      l.style.left = `${e.clientX}px`;
      l.style.top = `${e.clientY}px`;
    }
  });
  b.addEventListener('pointerup', (e) => {
    last = null;
    if (tool === 'laser') $('#laser').style.display = 'none';
    if (sw) {
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - sw.t < 600) {
        e.preventDefault();
        swiped = true;
        dx < 0 ? next() : prev();
        setTimeout(() => (swiped = false), 50);
      }
      sw = null;
    }
  });
  b.addEventListener('click', (e) => { if (swiped) e.stopImmediatePropagation(); }, true);
}
let swiped = false;

function onKey(e: KeyboardEvent) {
  if (['ArrowRight', 'PageDown', ' ', 'Enter', 'ArrowDown'].includes(e.key)) next();
  else if (['ArrowLeft', 'PageUp', 'Backspace', 'ArrowUp'].includes(e.key)) prev();
  else if (e.key === 'Escape') stopShow();
  else if (e.key === 'b' || e.key === '.') toggleBlack();
  else return;
  e.preventDefault();
}

// ---------------- režim prednášajúceho ----------------
function renderPresenter() {
  const pv = box().querySelector<HTMLElement>('.pv');
  if (!pv || pv.style.display === 'none') return;
  const W = window.innerWidth - 28;
  const vis = visible();
  const nxt = step < anims(idx).length ? idx : vis.find((i) => i > idx);
  const s = S.deck.slides[idx];
  pv.innerHTML = `
    <div class="hdr"><button class="ic" data-pv="exit">${I('x', 22, 2)}</button><div style="flex:1"><div style="font:700 17px var(--ui)">Režim prednášajúceho</div><div style="font:500 13px var(--ui);color:#9aa0a8">${ext ? 'Premieta sa na druhej obrazovke' : 'Pripojte televízor alebo projektor ako druhú obrazovku'}</div></div></div>
    <div class="cur" style="width:${W}px;height:${(W * S.deck.h) / S.deck.w}px"></div>
    <div class="clock"><b id="pvTime"></b><span>Snímka ${vis.indexOf(idx) + 1} z ${vis.length}${anims(idx).length ? ` · krok ${step}/${anims(idx).length}` : ''}<br>Čas: <span id="pvClock"></span></span></div>
    <div class="low"><div style="flex:0 0 44%"><div class="lab">ĎALŠIA</div><div class="nx" style="width:${W * 0.44}px;height:${(W * 0.44 * S.deck.h) / S.deck.w}px">${nxt == null ? '<div style="position:absolute;inset:0;background:#000;color:#9aa0a8;display:grid;place-items:center;font:600 13px var(--ui)">Koniec</div>' : ''}</div></div>
      <div class="nts"><div class="lab">POZNÁMKY</div>${s.notes ? s.notes.replace(/&/g, '&amp;').replace(/</g, '&lt;') : '<span style="color:#6b7079">Bez poznámok</span>'}</div></div>
    <div class="nav"><button class="pvb" data-pv="prev">${I('prev', 30, 2.2)}</button><button class="nxb" data-pv="next">Ďalej ${I('next', 26, 2.4)}</button></div>
    <div class="tools"><button data-pv="pen" class="${tool === 'pen' ? 'on' : ''}"><span class="ic">${I('pencil', 22, 2)}</span>Pero</button><button data-pv="laser" class="${tool === 'laser' ? 'on' : ''}"><span class="ic">${I('laser', 22, 2)}</span>Laser</button><button data-pv="black"><span class="ic">${I('black', 22, 2)}</span>Čierna</button><button data-pv="grid"><span class="ic">${I('grid', 22, 2)}</span>Všetky</button></div>`;
  const cur = pv.querySelector<HTMLElement>('.cur')!;
  const n = renderSlide(S.deck, s);
  n.style.transform = `scale(${W / S.deck.w})`;
  anims(idx).forEach((e, j) => { if (j >= step) { const el = n.querySelector<HTMLElement>(`.el[data-id="${e.id}"]`); if (el) el.style.opacity = '.25'; } });
  cur.appendChild(n);
  fitTexts(n);
  if (nxt != null) {
    const m = renderSlide(S.deck, S.deck.slides[nxt]);
    m.style.transform = `scale(${(W * 0.44) / S.deck.w})`;
    pv.querySelector('.nx')!.appendChild(m);
    fitTexts(m);
  }
  tick();
}

let ext = false;
/** Appka hlási, či je pripojená druhá obrazovka. */
export function setExternal(on: boolean) {
  ext = on;
  if (presenter) renderPresenter();
}
export const showState = () => ({ i: idx, step });

/** Druhá obrazovka: prejdi na snímku i a odkry `st` animácií (podľa telefónu). */
export function gotoStep(i: number, st: number) {
  if (!box().classList.contains('on')) return;
  if (i !== idx) {
    busy = false;
    show(i, i > idx ? 'next' : 'prev', false);
  }
  const n = anims(idx).length;
  const want = Math.max(0, Math.min(n, st));
  while (step < want) reveal(true);
  while (step > want) reveal(false);
}
