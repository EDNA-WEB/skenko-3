// Vykreslenie snímky do HTML – rovnaké pre editor, náhľady, prezentovanie aj PDF.
import { Bg, ChartData, Deck, El, ShapeKind, Slide, Theme, col, mix, slideBg, PH_HINT } from './model';

const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function fontOf(e: El, t: Theme) {
  const f = e.font === '+t' ? t.tfont : e.font || t.font;
  return `'${f}', Calibri, Carlito, sans-serif`;
}

export function bgCss(b: Bg, t: Theme, alt: boolean) {
  if (b.type === 'color') return `background:${col(b.color, t, alt)}`;
  if (b.type === 'grad') return `background:linear-gradient(${b.angle}deg,${col(b.from, t, alt)},${col(b.to, t, alt)})`;
  return `background:#000 url("${b.src}") center/cover no-repeat`;
}

/** Obrys tvaru v súradniciach w × h. */
export function shapePath(k: ShapeKind | undefined, w: number, h: number, r = 0): string {
  const m = Math.min(w, h);
  switch (k) {
    case 'round': {
      const q = Math.min(r || m * 0.16, w / 2, h / 2);
      return `M${q} 0H${w - q}Q${w} 0 ${w} ${q}V${h - q}Q${w} ${h} ${w - q} ${h}H${q}Q0 ${h} 0 ${h - q}V${q}Q0 0 ${q} 0Z`;
    }
    case 'ellipse':
      return `M0 ${h / 2}A${w / 2} ${h / 2} 0 1 0 ${w} ${h / 2}A${w / 2} ${h / 2} 0 1 0 0 ${h / 2}Z`;
    case 'triangle':
      return `M${w / 2} 0L${w} ${h}H0Z`;
    case 'rtriangle':
      return `M0 0L${w} ${h}H0Z`;
    case 'diamond':
      return `M${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}L0 ${h / 2}Z`;
    case 'pentagon':
      return `M${w / 2} 0L${w} ${h * 0.38}L${w * 0.81} ${h}H${w * 0.19}L0 ${h * 0.38}Z`;
    case 'hexagon':
      return `M${w * 0.25} 0H${w * 0.75}L${w} ${h / 2}L${w * 0.75} ${h}H${w * 0.25}L0 ${h / 2}Z`;
    case 'parallelogram':
      return `M${w * 0.25} 0H${w}L${w * 0.75} ${h}H0Z`;
    case 'star': {
      let d = '';
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? 0.4 : 1;
        d += `${i ? 'L' : 'M'}${(w / 2 + Math.cos(a) * rr * (w / 2)).toFixed(1)} ${(h / 2 + Math.sin(a) * rr * (h / 2) + h * 0.05).toFixed(1)}`;
      }
      return d + 'Z';
    }
    case 'arrowR':
      return `M0 ${h * 0.25}H${w - h * 0.5}V0L${w} ${h / 2}L${w - h * 0.5} ${h}V${h * 0.75}H0Z`;
    case 'arrowL':
      return `M${w} ${h * 0.25}H${h * 0.5}V0L0 ${h / 2}L${h * 0.5} ${h}V${h * 0.75}H${w}Z`;
    case 'arrowU':
      return `M${w * 0.25} ${h}V${w * 0.5}H0L${w / 2} 0L${w} ${w * 0.5}H${w * 0.75}V${h}Z`;
    case 'arrowD':
      return `M${w * 0.25} 0V${h - w * 0.5}H0L${w / 2} ${h}L${w} ${h - w * 0.5}H${w * 0.75}V0Z`;
    case 'chevron':
      return `M0 0H${w - h * 0.5}L${w} ${h / 2}L${w - h * 0.5} ${h}H0L${h * 0.5} ${h / 2}Z`;
    case 'plus': {
      const a = w * 0.33, b = h * 0.33;
      return `M${a} 0H${w - a}V${b}H${w}V${h - b}H${w - a}V${h}H${a}V${h - b}H0V${b}H${a}Z`;
    }
    case 'callout':
      return `M${m * 0.12} 0H${w - m * 0.12}Q${w} 0 ${w} ${m * 0.12}V${h * 0.72 - m * 0.12}Q${w} ${h * 0.72} ${w - m * 0.12} ${h * 0.72}H${w * 0.42}L${w * 0.22} ${h}L${w * 0.26} ${h * 0.72}H${m * 0.12}Q0 ${h * 0.72} 0 ${h * 0.72 - m * 0.12}V${m * 0.12}Q0 0 ${m * 0.12} 0Z`;
    case 'heart':
      return `M${w / 2} ${h}C${w * 0.1} ${h * 0.68} 0 ${h * 0.45} 0 ${h * 0.28}C0 ${h * 0.1} ${w * 0.14} 0 ${w * 0.27} 0C${w * 0.38} 0 ${w * 0.46} ${h * 0.07} ${w / 2} ${h * 0.17}C${w * 0.54} ${h * 0.07} ${w * 0.62} 0 ${w * 0.73} 0C${w * 0.86} 0 ${w} ${h * 0.1} ${w} ${h * 0.28}C${w} ${h * 0.45} ${w * 0.9} ${h * 0.68} ${w / 2} ${h}Z`;
    default:
      return `M0 0H${w}V${h}H0Z`;
  }
}

function dashArr(d: El['dash'], sw: number) {
  return d === 'dash' ? `${sw * 4} ${sw * 2.5}` : d === 'dot' ? `${sw} ${sw * 1.8}` : '';
}

function textCss(e: El, t: Theme, alt: boolean) {
  const al = { l: 'left', c: 'center', r: 'right', j: 'justify' }[e.align ?? 'l'];
  return `font-family:${fontOf(e, t)};font-size:${e.size ?? 20}px;color:${col(e.color ?? 'tx', t, alt)};${e.bold ? 'font-weight:700;' : ''}text-align:${al};line-height:${e.lh ?? 1.2}`;
}

/** Vnútro textového poľa (s ukážkovým textom pri prázdnom zástupnom symbole). */
export function textInner(e: El, hints: boolean) {
  const empty = !e.html || !e.html.replace(/<[^>]+>/g, '').trim();
  if (empty && hints && e.ph) return `<div class="tx hint">${PH_HINT[e.ph]}</div>`;
  return `<div class="tx">${e.html || '<p><br></p>'}</div>`;
}

export function renderEl(e: El, d: Deck, alt: boolean, opt: { hints?: boolean } = {}): HTMLElement {
  const t = d.theme;
  const n = document.createElement('div');
  n.className = `el el-${e.type}`;
  n.dataset.id = e.id;
  if (e.fit) n.dataset.fit = '1';
  const tf: string[] = [];
  if (e.rot) tf.push(`rotate(${e.rot}deg)`);
  n.style.cssText = `left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;${tf.length ? `transform:${tf.join(' ')};` : ''}${e.opacity != null && e.opacity < 1 ? `opacity:${e.opacity};` : ''}${e.shadow ? 'filter:drop-shadow(0 6px 10px rgba(0,0,0,.28));' : ''}`;
  const flip = e.flipH || e.flipV ? `transform:scale(${e.flipH ? -1 : 1},${e.flipV ? -1 : 1})` : '';
  const va = { t: 'flex-start', m: 'center', b: 'flex-end' }[e.va ?? 't'];
  switch (e.type) {
    case 'text': {
      const fill = e.fill ? `background:${col(e.fill, t, alt)};` : '';
      const brd = e.stroke ? `border:${e.sw ?? 1}px ${e.dash === 'dash' ? 'dashed' : e.dash === 'dot' ? 'dotted' : 'solid'} ${col(e.stroke, t, alt)};` : '';
      n.innerHTML = `<div class="tb" style="${textCss(e, t, alt)};justify-content:${va};${fill}${brd}${e.radius ? `border-radius:${e.radius}px;` : ''}">${textInner(e, !!opt.hints)}</div>`;
      break;
    }
    case 'shape': {
      const sw = e.stroke ? e.sw ?? 1.5 : 0;
      const path = shapePath(e.shape, e.w, e.h, e.radius);
      n.innerHTML =
        `<svg width="${e.w}" height="${e.h}" viewBox="0 0 ${e.w} ${e.h}" style="position:absolute;left:0;top:0;overflow:visible;${flip}"><path d="${path}" fill="${e.fill ? col(e.fill, t, alt) : 'none'}" ${sw ? `stroke="${col(e.stroke, t, alt)}" stroke-width="${sw}" stroke-dasharray="${dashArr(e.dash, sw)}"` : ''} stroke-linejoin="round"/></svg>` +
        (e.html != null && (e.html !== '' || opt.hints) ? `<div class="tb" style="${textCss({ ...e, color: e.color ?? '#FFFFFF', align: e.align ?? 'c' }, t, alt)};justify-content:${e.va ? va : 'center'};padding:6px 10px">${textInner({ ...e }, false)}</div>` : '');
      break;
    }
    case 'line': {
      const c = col(e.stroke ?? 'tx', t, alt);
      const sw = e.sw ?? 2;
      const [y1, y2] = e.lineDown === false ? [e.h, 0] : [0, e.h];
      const mk = (id: string) => `<marker id="${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="${4}" markerHeight="${4}" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`;
      const mid = 'm' + e.id;
      n.innerHTML = `<svg width="${Math.max(1, e.w)}" height="${Math.max(1, e.h)}" style="position:absolute;left:0;top:0;overflow:visible"><defs>${mk(mid)}</defs><line x1="0" y1="${y1}" x2="${e.w}" y2="${y2}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${dashArr(e.dash, sw)}" ${e.arrowEnd ? `marker-end="url(#${mid})"` : ''} ${e.arrowStart ? `marker-start="url(#${mid})"` : ''}/></svg>`;
      break;
    }
    case 'image': {
      const r = e.radius ? `border-radius:${e.radius}px;` : '';
      const brd = e.stroke ? `outline:${e.sw ?? 2}px solid ${col(e.stroke, t, alt)};outline-offset:-${e.sw ?? 2}px;` : '';
      n.innerHTML = e.src
        ? `<img src="${e.src}" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block;${r}${brd}${flip}">`
        : opt.hints
          ? `<div class="imgph" style="${r}"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg><span>Ťuknite a vložte obrázok</span></div>`
          : '';
      break;
    }
    case 'table':
      n.innerHTML = tableHtml(e, t, alt);
      break;
    case 'chart':
      n.innerHTML = e.chart ? chartSvg(e.chart, e.w, e.h, t, alt, e.font === '+t' ? t.tfont : e.font || t.font) : '';
      break;
  }
  return n;
}

export function tableHtml(e: El, t: Theme, alt: boolean) {
  const rows = e.rows ?? [['']];
  const st = e.tbl ?? { head: true, band: true, color: 'acc', size: 16 };
  const c = col(st.color, t, alt);
  const cw = e.colW ?? rows[0].map(() => 1);
  const sum = cw.reduce((a, b) => a + b, 0);
  const txt = col('tx', t, false);
  return `<table class="stbl" style="font-family:${fontOf(e, t)};font-size:${st.size}px;color:${txt}"><colgroup>${cw.map((w) => `<col style="width:${((w / sum) * 100).toFixed(2)}%">`).join('')}</colgroup>${rows
    .map((r, i) => {
      const head = st.head && i === 0;
      const bg = head ? c : st.band && i % 2 === (st.head ? 0 : 1) ? mix(c, '#FFFFFF', 0.86) : '#FFFFFF';
      return `<tr>${r.map((v, j) => `<td data-r="${i}" data-c="${j}" style="background:${bg};${head ? 'color:#fff;font-weight:700;' : ''}border-color:${mix(c, '#FFFFFF', 0.6)}">${esc(v).replace(/\n/g, '<br>') || '&nbsp;'}</td>`).join('')}</tr>`;
    })
    .join('')}</table>`;
}

const PALETTE = (t: Theme) => [t.acc, t.acc2, mix(t.acc, '#000000', 0.35), mix(t.acc2, '#FFFFFF', 0.45), '#8A94A6', mix(t.acc, '#FFFFFF', 0.5)];
const nf = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1000 ? Math.round(v).toLocaleString('sk-SK') : String(Math.round(v * 100) / 100);
  return s.replace('.', ',');
};

/** Graf ako SVG (stĺpcový, pruhový, čiarový, plošný, koláčový, prstencový). */
export function chartSvg(c: ChartData, W: number, H: number, t: Theme, alt: boolean, font: string) {
  const fg = col('tx', t, alt);
  const mute = col('mute', t, alt);
  const grid = alt ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.1)';
  const pal = PALETTE(t);
  const colorOf = (i: number) => (c.series[i]?.color ? col(c.series[i].color!, t, alt) : pal[i % pal.length]);
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="position:absolute;left:0;top:0;font-family:'${font}',Calibri,sans-serif">`;
  let top = 8;
  if (c.title) {
    s += `<text x="${W / 2}" y="24" text-anchor="middle" font-size="20" font-weight="700" fill="${fg}">${esc(c.title)}</text>`;
    top = 40;
  }
  const legend = c.legend !== false && (c.series.length > 1 || c.kind === 'pie' || c.kind === 'donut');
  const lh = legend ? 30 : 0;
  if (c.kind === 'pie' || c.kind === 'donut') {
    const vals = c.series[0]?.values ?? [];
    const sum = vals.reduce((a, b) => a + Math.max(0, b || 0), 0) || 1;
    const r = Math.min(W, H - top - lh) / 2 - 6;
    const cx = W / 2, cy = top + r + 4;
    let a = -Math.PI / 2;
    vals.forEach((v, i) => {
      const da = (Math.max(0, v || 0) / sum) * Math.PI * 2;
      if (da <= 0) return;
      const x1 = cx + Math.cos(a) * r, y1 = cy + Math.sin(a) * r;
      const x2 = cx + Math.cos(a + da) * r, y2 = cy + Math.sin(a + da) * r;
      const big = da > Math.PI ? 1 : 0;
      const col2 = pal[i % pal.length];
      s += da >= Math.PI * 2 - 0.001 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col2}"/>` : `<path d="M${cx} ${cy}L${x1} ${y1}A${r} ${r} 0 ${big} 1 ${x2} ${y2}Z" fill="${col2}" stroke="${alt ? t.bg2 : '#fff'}" stroke-width="2"/>`;
      if (c.values !== false && da > 0.25) {
        const m = a + da / 2, rr = c.kind === 'donut' ? r * 0.78 : r * 0.62;
        s += `<text x="${cx + Math.cos(m) * rr}" y="${cy + Math.sin(m) * rr + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="#fff">${Math.round((v / sum) * 100)} %</text>`;
      }
      a += da;
    });
    if (c.kind === 'donut') s += `<circle cx="${cx}" cy="${cy}" r="${r * 0.55}" fill="${alt ? t.bg2 : t.bg}"/>`;
    if (legend) s += legendSvg(c.labels.map((l, i) => [l, pal[i % pal.length]]), W, H, fg);
    return s + '</svg>';
  }
  const labels = c.labels;
  const all = c.series.flatMap((x) => x.values.map((v) => v || 0));
  const max = Math.max(0, ...all), min = Math.min(0, ...all);
  const step = niceStep((max - min) / 5 || 1);
  const hi = Math.ceil(max / step) * step || step, lo = Math.floor(min / step) * step;
  const horiz = c.kind === 'bar';
  const L = horiz ? Math.min(W * 0.3, 14 + Math.max(...labels.map((l) => l.length)) * 9) : 54, R = 14, B = horiz ? 26 + lh : 34 + lh, Tp = top + 6;
  const pw = W - L - R, ph = H - Tp - B;
  const val2 = (v: number) => (horiz ? L + ((v - lo) / (hi - lo)) * pw : Tp + ph - ((v - lo) / (hi - lo)) * ph);
  for (let v = lo; v <= hi + 1e-9; v += step) {
    const p = val2(v);
    s += horiz
      ? `<line x1="${p}" y1="${Tp}" x2="${p}" y2="${Tp + ph}" stroke="${grid}"/><text x="${p}" y="${Tp + ph + 18}" text-anchor="middle" font-size="13" fill="${mute}">${nf(v)}</text>`
      : `<line x1="${L}" y1="${p}" x2="${L + pw}" y2="${p}" stroke="${grid}"/><text x="${L - 8}" y="${p + 4}" text-anchor="end" font-size="13" fill="${mute}">${nf(v)}</text>`;
  }
  const n = Math.max(1, labels.length), ns = Math.max(1, c.series.length);
  const band = (horiz ? ph : pw) / n;
  labels.forEach((l, i) => {
    const m = (horiz ? Tp : L) + band * (i + 0.5);
    s += horiz ? `<text x="${L - 8}" y="${m + 5}" text-anchor="end" font-size="14" fill="${fg}">${esc(l)}</text>` : `<text x="${m}" y="${Tp + ph + 22}" text-anchor="middle" font-size="14" fill="${fg}">${esc(l)}</text>`;
  });
  const z = val2(0);
  if (c.kind === 'col' || c.kind === 'bar') {
    const bw = (band * 0.72) / ns;
    c.series.forEach((se, k) => {
      se.values.forEach((v, i) => {
        const p0 = (horiz ? Tp : L) + band * i + band * 0.14 + bw * k;
        const p = val2(v || 0);
        const [a, b] = [Math.min(z, p), Math.abs(p - z)];
        s += horiz ? `<rect x="${a}" y="${p0}" width="${b}" height="${bw - 2}" rx="3" fill="${colorOf(k)}"/>` : `<rect x="${p0}" y="${a}" width="${bw - 2}" height="${b}" rx="3" fill="${colorOf(k)}"/>`;
        if (c.values !== false && ns <= 3)
          s += horiz ? `<text x="${p + 6}" y="${p0 + bw / 2 + 4}" font-size="13" font-weight="700" fill="${fg}">${nf(v || 0)}</text>` : `<text x="${p0 + (bw - 2) / 2}" y="${(v || 0) >= 0 ? p - 6 : p + 16}" text-anchor="middle" font-size="13" font-weight="700" fill="${fg}">${nf(v || 0)}</text>`;
      });
    });
  } else {
    c.series.forEach((se, k) => {
      const pts = se.values.map((v, i) => [L + band * (i + 0.5), val2(v || 0)]);
      if (c.kind === 'area') s += `<path d="M${pts[0]?.[0]} ${z}L${pts.map((p) => p.join(' ')).join('L')}L${pts[pts.length - 1]?.[0]} ${z}Z" fill="${colorOf(k)}" opacity=".35"/>`;
      s += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${colorOf(k)}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`;
      pts.forEach((p) => (s += `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="${colorOf(k)}" stroke="${alt ? t.bg2 : '#fff'}" stroke-width="2"/>`));
    });
  }
  s += horiz ? `<line x1="${z}" y1="${Tp}" x2="${z}" y2="${Tp + ph}" stroke="${mute}"/>` : `<line x1="${L}" y1="${z}" x2="${L + pw}" y2="${z}" stroke="${mute}"/>`;
  if (legend) s += legendSvg(c.series.map((x, i) => [x.name, colorOf(i)]), W, H, fg);
  return s + '</svg>';
}

function legendSvg(items: [string, string][], W: number, H: number, fg: string) {
  const widths = items.map(([l]) => 26 + Math.min(18, l.length) * 8.2);
  const tot = widths.reduce((a, b) => a + b, 0);
  let x = Math.max(4, (W - tot) / 2);
  let s = '';
  items.forEach(([l, c], i) => {
    s += `<rect x="${x}" y="${H - 18}" width="13" height="13" rx="3" fill="${c}"/><text x="${x + 19}" y="${H - 7}" font-size="14" fill="${fg}">${esc(l.slice(0, 18))}</text>`;
    x += widths[i];
  });
  return s;
}

function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

/** Celá snímka v pôvodnej veľkosti (pt = px). */
export function renderSlide(d: Deck, s: Slide, opt: { hints?: boolean } = {}): HTMLDivElement {
  const box = document.createElement('div');
  box.className = 'sl';
  const alt = !!s.alt;
  box.style.cssText = `width:${d.w}px;height:${d.h}px;${bgCss(slideBg(s, d.theme), d.theme, alt)}`;
  for (const e of s.els) box.appendChild(renderEl(e, d, alt, opt));
  return box;
}

/** Zmenší text, ktorý sa nezmestí do poľa (ako „Zmenšiť text pri pretečení“ v PowerPointe). */
export function fitTexts(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.el-text .tb, .el-shape .tb').forEach((tb) => {
    const tx = tb.querySelector<HTMLElement>('.tx');
    if (!tx) return;
    tx.style.fontSize = '';
    const el = tb.parentElement as HTMLElement;
    if (!el.dataset.fit) return;
    let k = 1;
    for (let i = 0; i < 14 && tx.scrollHeight > tb.clientHeight + 1 && k > 0.35; i++) {
      k -= 0.06;
      tx.style.fontSize = `${k}em`;
    }
    el.dataset.fs = String(Math.round(k * 100));
  });
}
