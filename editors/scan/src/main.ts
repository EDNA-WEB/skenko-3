import '../../shared/polyfills.js';
import { setLang } from '../../shared/i18n';
import './style.css';
import { I } from './icons';
import { Filter, Quad, detect, loadImage, readOmr, warp } from './vision';

type Page = { id: string; src: string; img?: HTMLImageElement; quad?: Quad; found?: boolean; rot: number; filter: Filter; thumb?: string; hint?: Quad; guide?: Quad };

const post = (m: any) => {
  const w = window as any;
  if (w.ReactNativeWebView) w.ReactNativeWebView.postMessage(JSON.stringify(m));
};

const FILTERS: { k: Filter; l: string }[] = [
  { k: 'auto', l: 'Vylepšené' },
  { k: 'bw', l: 'Dokument' },
  { k: 'gray', l: 'Sivá' },
  { k: 'orig', l: 'Originál' },
  { k: 'board', l: 'Tabuľa' },
  { k: 'noink', l: 'Bez pera' },
];
/** Režim skenovania z appky (kniha, výrez, hárok odpovedí, predvolený filter). */
let opts: { filter?: Filter; book?: boolean; crop?: boolean; omr?: number; native?: boolean } = {};
let defFilter: Filter = 'auto';
try {
  defFilter = (localStorage.getItem('skenko-scan-filter') as Filter) || 'auto';
} catch {}

let pages: Page[] = [];
let cur = 0;
let mode: 'view' | 'edges' = 'view';

const app = document.getElementById('app')!;
app.innerHTML = `
<header id="top">
  <button class="ib" id="bClose">${I('x', 24, 2.2)}</button>
  <div id="title"><b>Upraviť skeny</b><small id="sub"></small></div>
  <button class="ib" id="bAdd" title="Pridať stranu">${I('cam', 22, 2)}</button>
</header>
<main id="stage">
  <div id="view"><img id="prev" alt=""><div id="busy"><div class="spin"></div></div></div>
  <div id="edges"><div id="ewrap"><img id="orig" alt=""><svg id="poly"></svg></div><div id="loupe"></div></div>
  <div id="hintEdges">Potiahni rohy presne na okraje papiera</div>
</main>
<section id="tools">
  <div id="filters"></div>
  <div id="acts">
    <button data-a="edges">${I('crop', 20, 2)}<span>Okraje</span></button>
    <button data-a="rotate">${I('rotate', 20, 2)}<span>Otočiť</span></button>
    <button data-a="del">${I('trash', 20, 2)}<span>Zmazať</span></button>
    <button data-a="add">${I('plusI', 20, 2.2)}<span>Strana</span></button>
  </div>
  <div id="strip"></div>
  <button id="save" class="save">Uložiť PDF</button>
</section>
<div id="toast"></div>`;

const $ = (id: string) => document.getElementById(id)!;
const prevImg = $('prev') as HTMLImageElement;
const origImg = $('orig') as HTMLImageElement;
const svg = $('poly') as unknown as SVGSVGElement;

function toast(t: string) {
  const e = $('toast');
  e.textContent = t;
  e.classList.add('on');
  clearTimeout((toast as any)._t);
  (toast as any)._t = setTimeout(() => e.classList.remove('on'), 2200);
}

// ---------- spracovanie ----------
let renderToken = 0;
async function ensure(p: Page) {
  if (!p.img) p.img = await loadImage(p.src);
  if (!p.quad) {
    const clamp = (q: Quad) => q.map((v) => ({ x: Math.min(1, Math.max(0, v.x)), y: Math.min(1, Math.max(0, v.y)) })) as Quad;
    if (p.hint) {
      // okraje už našla appka (priamo v telefóne)
      p.quad = clamp(p.hint);
      p.found = true;
    } else {
      const r = detect(p.img);
      p.quad = r.quad;
      p.found = r.found;
    }
  }
}
async function preview(p: Page, max = 1400) {
  await ensure(p);
  const c = warp(p.img!, p.quad!, p.rot, p.filter, max);
  return c.toDataURL('image/jpeg', 0.85);
}
async function thumb(p: Page) {
  await ensure(p);
  const c = warp(p.img!, p.quad!, p.rot, p.filter, 220);
  p.thumb = c.toDataURL('image/jpeg', 0.7);
}

async function show() {
  const p = pages[cur];
  $('sub').textContent = pages.length ? `Strana ${cur + 1} z ${pages.length}` : '';
  ($('save') as HTMLButtonElement).textContent = pages.length === 1 ? 'Uložiť PDF (1 strana)' : `Uložiť PDF (${pages.length} ${pages.length < 5 ? 'strany' : 'strán'})`;
  renderFilters();
  renderStrip();
  if (!p) return;
  document.body.classList.toggle('edges', mode === 'edges');
  if (mode === 'edges') {
    await ensure(p);
    origImg.src = p.src;
    origImg.style.transform = '';
    await origImg.decode().catch(() => {});
    drawPoly();
    return;
  }
  const tok = ++renderToken;
  $('busy').style.display = 'flex';
  await new Promise((r) => setTimeout(r, 16));
  const url = await preview(p);
  if (tok !== renderToken) return;
  prevImg.src = url;
  $('busy').style.display = 'none';
  if (!p.found && !(p as any)._told) {
    (p as any)._told = true;
    toast('Okraje papiera som nenašiel isto – skontroluj ich cez „Okraje“');
  }
  thumb(p).then(renderStrip);
}

function renderFilters() {
  const p = pages[cur];
  $('filters').innerHTML = FILTERS.map((f) => `<button data-f="${f.k}" class="${p && p.filter === f.k ? 'on' : ''}">${f.l}</button>`).join('');
}
$('filters').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  const p = pages[cur];
  if (!b || !p) return;
  p.filter = b.dataset.f as Filter;
  if (!opts.filter) {
    defFilter = p.filter;
    try {
      if (p.filter !== 'board' && p.filter !== 'noink') localStorage.setItem('skenko-scan-filter', defFilter);
    } catch {}
  }
  mode = 'view';
  show();
});

function renderStrip() {
  $('strip').innerHTML =
    pages
      .map(
        (p, i) =>
          `<button class="th ${i === cur ? 'on' : ''}" data-i="${i}">${p.thumb ? `<img src="${p.thumb}">` : `<span class="ph"></span>`}<em>${i + 1}</em></button>`,
      )
      .join('') + `<button class="th add" data-add="1">${I('plusI', 22, 2.2)}</button>`;
}
$('strip').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  if (!b) return;
  if (b.dataset.add) return post({ type: 'addMore' });
  cur = +b.dataset.i!;
  mode = 'view';
  show();
});

$('acts').addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  const p = pages[cur];
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'add') return post({ type: 'addMore' });
  if (!p) return;
  if (a === 'edges') {
    mode = mode === 'edges' ? 'view' : 'edges';
    b.classList.toggle('on', mode === 'edges');
    return show();
  }
  if (a === 'rotate') {
    p.rot = (p.rot + 90) % 360;
    mode = 'view';
    return show();
  }
  if (a === 'del') {
    pages.splice(cur, 1);
    if (!pages.length) return post({ type: 'empty' });
    cur = Math.min(cur, pages.length - 1);
    mode = 'view';
    return show();
  }
});

// ---------- úprava okrajov ----------
let drag = -1;
function imgBox() {
  return origImg.getBoundingClientRect();
}
function drawPoly() {
  const p = pages[cur];
  if (!p?.quad) return;
  const r = imgBox();
  const wr = ($('ewrap') as HTMLElement).getBoundingClientRect();
  svg.setAttribute('width', String(wr.width));
  svg.setAttribute('height', String(wr.height));
  const ox = r.left - wr.left,
    oy = r.top - wr.top;
  const pts = p.quad.map((q) => [ox + q.x * r.width, oy + q.y * r.height]);
  const mid = pts.map((a, i) => {
    const b = pts[(i + 1) % 4];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  });
  svg.innerHTML =
    `<path d="M0 0H${wr.width}V${wr.height}H0Z M${pts.map((q) => q.join(' ')).join(' L')} Z" fill="rgba(0,0,0,.45)" fill-rule="evenodd"/>` +
    `<polygon points="${pts.map((q) => q.join(',')).join(' ')}" fill="rgba(255,204,26,.10)" stroke="#FFCC1A" stroke-width="2.5"/>` +
    mid.map((q, i) => `<circle class="mid" data-m="${i}" cx="${q[0]}" cy="${q[1]}" r="9" fill="#fff" stroke="#FFCC1A" stroke-width="3"/>`).join('') +
    pts.map((q, i) => `<circle class="h" data-i="${i}" cx="${q[0]}" cy="${q[1]}" r="15" fill="rgba(255,204,26,.25)" stroke="#FFCC1A" stroke-width="3.5"/>`).join('');
}
let midDrag = -1;
let midStart: { x: number; y: number; q: Quad } | null = null;
$('edges').addEventListener('pointerdown', (e) => {
  const p = pages[cur];
  if (!p?.quad) return;
  const r = imgBox();
  const x = (e.clientX - r.left) / r.width,
    y = (e.clientY - r.top) / r.height;
  // najbližší roh (veľký dotykový priestor)
  let best = -1,
    bd = 1e9;
  p.quad.forEach((q, i) => {
    const d = Math.hypot((q.x - x) * r.width, (q.y - y) * r.height);
    if (d < bd) (bd = d), (best = i);
  });
  const t = e.target as Element;
  if (t.classList.contains('mid')) {
    midDrag = +(t as any).dataset.m;
    midStart = { x, y, q: p.quad.map((q) => ({ ...q })) as Quad };
  } else if (bd < 60) drag = best;
  else return;
  ($('edges') as HTMLElement).setPointerCapture(e.pointerId);
  e.preventDefault();
  loupe(e.clientX, e.clientY);
});
$('edges').addEventListener('pointermove', (e) => {
  const p = pages[cur];
  if (!p?.quad || (drag < 0 && midDrag < 0)) return;
  const r = imgBox();
  const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
  if (drag >= 0) p.quad[drag] = { x, y };
  else if (midStart) {
    const dx = x - midStart.x,
      dy = y - midStart.y;
    const a = midDrag,
      b = (midDrag + 1) % 4;
    const cl = (v: number) => Math.max(0, Math.min(1, v));
    p.quad[a] = { x: cl(midStart.q[a].x + dx), y: cl(midStart.q[a].y + dy) };
    p.quad[b] = { x: cl(midStart.q[b].x + dx), y: cl(midStart.q[b].y + dy) };
  }
  p.found = true;
  drawPoly();
  loupe(e.clientX, e.clientY);
});
const endDrag = () => {
  if (drag >= 0 || midDrag >= 0) {
    drag = -1;
    midDrag = -1;
    midStart = null;
    $('loupe').style.display = 'none';
    const p = pages[cur];
    if (p) thumb(p).then(renderStrip);
  }
};
$('edges').addEventListener('pointerup', endDrag);
$('edges').addEventListener('pointercancel', endDrag);

/** Lupa – zväčšený pohľad pod prstom, aby bolo vidieť presný roh. */
function loupe(cx: number, cy: number) {
  const L = $('loupe');
  const r = imgBox();
  const z = 2.6;
  const size = 116;
  L.style.display = 'block';
  L.style.backgroundImage = `url("${origImg.src}")`;
  L.style.backgroundSize = `${r.width * z}px ${r.height * z}px`;
  L.style.backgroundPosition = `${-(cx - r.left) * z + size / 2}px ${-(cy - r.top) * z + size / 2}px`;
  const st = ($('stage') as HTMLElement).getBoundingClientRect();
  const left = cx - st.left < st.width / 2 ? st.width - size - 12 : 12;
  L.style.left = left + 'px';
  L.style.top = '12px';
}

// ---------- uloženie ----------
$('save').addEventListener('click', async () => {
  if (!pages.length) return;
  const btn = $('save') as HTMLButtonElement;
  btn.disabled = true;
  try {
    let k = 0;
    const answers: string[][] = [];
    for (let i = 0; i < pages.length; i++) {
      btn.textContent = `Spracúvam ${i + 1} / ${pages.length}…`;
      await new Promise((r) => setTimeout(r, 16));
      const p = pages[i];
      await ensure(p);
      if (opts.omr) {
        try {
          answers.push(readOmr(p.img!, p.quad!, p.rot, opts.omr));
        } catch (e: any) {
          post({ type: 'error', message: `Hárok ${i + 1}: ${e?.message ?? e}` });
          btn.disabled = false;
          return show();
        }
      }
      if (opts.native) {
        // finálne spracovanie v plnom rozlíšení urobí appka
        post({ type: 'pageSpec', i: k++, id: p.id, quad: p.quad, rot: p.rot, filter: p.filter, book: !!opts.book });
        continue;
      }
      const c = warp(p.img!, p.quad!, p.rot, p.filter, 2480);
      const parts: HTMLCanvasElement[] = [];
      if (opts.book && c.width > c.height * 0.9) {
        // dvojstrana knihy → ľavá a pravá strana
        const hw = Math.floor(c.width / 2);
        for (const x of [0, hw]) {
          const h = document.createElement('canvas');
          h.width = x ? c.width - hw : hw;
          h.height = c.height;
          h.getContext('2d')!.drawImage(c, x, 0, h.width, c.height, 0, 0, h.width, c.height);
          parts.push(h);
        }
      } else parts.push(c);
      for (const part of parts) {
        const url = part.toDataURL('image/jpeg', p.filter === 'bw' ? 0.8 : 0.88);
        post({ type: 'page', i: k++, n: pages.length, b64: url.split(',')[1] });
      }
    }
    if (opts.omr) post({ type: 'omr', answers });
    post({ type: 'done', n: k });
  } catch (e: any) {
    post({ type: 'error', message: String(e?.message ?? e) });
    btn.disabled = false;
    show();
  }
});
$('bClose').addEventListener('click', () => post({ type: 'cancel', n: pages.length }));
$('bAdd').addEventListener('click', () => post({ type: 'addMore' }));
window.addEventListener('resize', () => mode === 'edges' && drawPoly());

// ---------- správy z appky ----------
(window as any).__skenko = async (m: any) => {
  if (m.lang)
    setLang(
      m.lang,
      '',
      { 'Okraje': 'Crop', 'Okraje papiera som nenašiel isto – skontroluj ich cez „Okraje“': 'I could not find the paper edges for sure – check them with “Crop”' },
      {
        cs: { 'Okraje': 'Ořez', 'Okraje papiera som nenašiel isto – skontroluj ich cez „Okraje“': 'Okraje papíru jsem nenašel jistě – zkontroluj je přes „Ořez“' },
        pl: { 'Okraje': 'Kadrowanie', 'Okraje papiera som nenašiel isto – skontroluj ich cez „Okraje“': 'Nie znalazłem pewnie krawędzi papieru – sprawdź je przez „Kadrowanie”' },
      },
    );
  if (m.type === 'live') {
    // živé hľadanie okrajov v náhľade fotoaparátu
    try {
      const img = await loadImage(m.src);
      const r = detect(img, true);
      post({ type: 'live', id: m.id, quad: r.found ? r.quad : null });
    } catch {
      post({ type: 'live', id: m.id, quad: null });
    }
    return;
  }
  if (m.type === 'add') {
    const first = pages.length;
    if (m.opts) opts = m.opts;
    for (const s of m.pages as { id: string; src: string; hint?: Quad }[]) pages.push({ id: s.id, src: s.src, hint: s.hint, guide: (s as any).guide, rot: 0, filter: opts.filter ?? defFilter });
    cur = first;
    mode = opts.crop ? 'edges' : 'view';
    document.querySelector('#acts [data-a="edges"]')?.classList.toggle('on', mode === 'edges');
    if (opts.crop) setTimeout(() => toast('Potiahni rohy okolo otázky, ktorú chceš uložiť'), 400);
    ($('save') as HTMLButtonElement).disabled = false;
    await show();
    // náhľady ostatných na pozadí
    for (let i = first; i < pages.length; i++) await thumb(pages[i]).catch(() => {});
    renderStrip();
  } else if (m.type === 'reset') {
    pages = [];
    cur = 0;
    ($('save') as HTMLButtonElement).disabled = false;
    show();
  }
};
post({ type: 'ready' });
