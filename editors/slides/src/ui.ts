// Spodné panely, hlásenia a výbery (farba, písmo, veľkosť) – rovnaký vzhľad ako v SCANKO Text.
import { $ } from './state';
import { I } from './icons';
import { FONTS } from '../../text/src/fonts';

let sheetDone: (() => void) | null = null;
export function openSheet(title: string, html: string, onBind?: (b: HTMLElement) => void, done = 'Hotovo', onDone?: () => void) {
  $('#shTitle').textContent = title;
  const b = $('#shbody');
  b.innerHTML = html;
  ($('.shh .btn') as HTMLElement).textContent = done;
  $('#veil').classList.add('on');
  $('#sheet').classList.add('on');
  b.scrollTop = 0;
  sheetDone = onDone ?? null;
  onBind?.(b);
}
export function closeSheet() {
  $('#veil').classList.remove('on');
  $('#sheet').classList.remove('on');
  const d = sheetDone;
  sheetDone = null;
  d?.();
}
export function toast(t: string) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.add('on');
  setTimeout(() => el.classList.remove('on'), 2200);
}

const THEME = ['#FFFFFF', '#000000', '#E7E6E6', '#44546A', '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47'];
const STD = ['#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0'];
function shade(h: string, f: number) {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (h === '#FFFFFF') [r, g, b] = [242, 242, 242].map((x) => (f > 0 ? x : x * (1 + f * 1.4)));
  if (h === '#000000') [r, g, b] = [128, 128, 128];
  const t = (c: number) => Math.round(f > 0 ? c + (255 - c) * f : c * (1 + f));
  return '#' + [r, g, b].map((c) => Math.max(0, Math.min(255, t(c))).toString(16).padStart(2, '0')).join('');
}

/** Výber farby: farby motívu + odtiene + štandardné + vlastná. */
export function pickColor(title: string, cur: string | null | undefined, themeCols: [string, string][], apply: (c: string | null) => void, noneLabel = 'Bez farby') {
  let h = `<div class="sec">Farby motívu</div><div class="cgrid" style="grid-template-columns:repeat(${themeCols.length},1fr)">${themeCols.map(([k, c]) => `<button data-c="${k}" style="background:${c}" class="${cur === k ? 'on' : ''}"></button>`).join('')}</div>`;
  h += '<div class="sec">Paleta</div><div class="cgrid">' + THEME.map((c) => `<button data-c="${c}" style="background:${c}" class="${cur === c ? 'on' : ''}"></button>`).join('');
  for (const f of [0.8, 0.6, 0.4, -0.25, -0.5]) h += THEME.map((c) => { const s = shade(c, f); return `<button data-c="${s}" style="background:${s}"></button>`; }).join('');
  h += '</div><div class="sec">Štandardné farby</div><div class="cgrid">' + STD.map((c) => `<button data-c="${c}" style="background:${c}"></button>`).join('') + '</div>';
  h += `<div class="cust">${I('pal', 18)} Vlastná farba <input type="color" id="cc" value="${cur && cur.startsWith('#') ? cur : '#EE7A1B'}"><span style="flex:1"></span><button class="btn" data-c="none">${noneLabel}</button></div>`;
  openSheet(title, h, (b) => {
    b.querySelectorAll<HTMLElement>('[data-c]').forEach((el) => (el.onclick = () => { apply(el.dataset.c === 'none' ? null : el.dataset.c!); closeSheet(); }));
    const cc = b.querySelector('#cc') as HTMLInputElement;
    cc.onchange = () => { apply(cc.value); closeSheet(); };
  });
}

let recent = ['Calibri', 'Montserrat', 'Roboto'];
export function fontPicker(current: string, apply: (n: string) => void) {
  let cat = 'all';
  const render = (b: HTMLElement, q = '') => {
    const list = FONTS.filter((f) => (cat === 'all' || f.cat === cat) && f.name.toLowerCase().includes(q.toLowerCase()));
    const item = (n: string) => `<button class="fli ${n === current ? 'on' : ''}" data-f="${n}"><span style="font-family:'${n}'">${n}</span><small style="font-family:'${n}'">Príliš žluťoučký kôň</small>${n === current ? I('check', 20, 2.6) : ''}</button>`;
    let h = '';
    if (!q && cat === 'all') h += `<div class="flsec">Nedávno použité</div>` + recent.map(item).join('') + `<div class="flsec">Všetky písma</div>`;
    h += list.map((f) => item(f.name)).join('') || '<div class="empty">Žiadne písmo nenájdené</div>';
    (b.querySelector('#fl') as HTMLElement).innerHTML = h;
    b.querySelectorAll<HTMLElement>('[data-f]').forEach((el) => (el.onclick = () => {
      const n = el.dataset.f!;
      recent = [n, ...recent.filter((x) => x !== n)].slice(0, 4);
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
      b.querySelectorAll<HTMLElement>('[data-cat]').forEach((el) => (el.onclick = () => {
        cat = el.dataset.cat!;
        b.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('on', x === el));
        render(b, inp.value);
      }));
    },
  );
}

export const SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 72, 88, 96, 120];
export function sizePicker(cur: number, apply: (n: number) => void) {
  openSheet(
    'Veľkosť písma',
    `<div class="sizes">${SIZES.map((s) => `<button data-s="${s}" class="${s === cur ? 'on' : ''}">${s}</button>`).join('')}</div>
     <div class="row2"><div><label>Vlastná veľkosť</label><div class="stp"><button data-d="-1">−</button><span id="sv">${cur}</span><button data-d="1">+</button></div></div></div>`,
    (b) => {
      b.querySelectorAll<HTMLElement>('[data-s]').forEach((el) => (el.onclick = () => { apply(+el.dataset.s!); closeSheet(); }));
      let v = cur;
      b.querySelectorAll<HTMLElement>('[data-d]').forEach((el) => (el.onclick = () => {
        v = Math.max(4, Math.min(400, v + +el.dataset.d!));
        (b.querySelector('#sv') as HTMLElement).textContent = String(v);
        apply(v);
      }));
    },
  );
}

/** Zoznam volieb v spodnom paneli. */
export function listSheet(title: string, items: [string, string, () => void, string?][]) {
  openSheet(
    title,
    `<div class="lst">${items.map(([ic, l, , sub], i) => `<button class="li" data-i="${i}">${I(ic, 22, 1.9)}<span>${l}${sub ? `<small>${sub}</small>` : ''}</span></button>`).join('')}</div>`,
    (b) => b.querySelectorAll<HTMLElement>('[data-i]').forEach((el) => (el.onclick = () => { closeSheet(); items[+el.dataset.i!][2](); })),
    'Zavrieť',
  );
}
