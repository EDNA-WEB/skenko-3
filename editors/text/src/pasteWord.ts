/** Prevod CSS dĺžky (px, pt, cm, mm, in, pc, em) na cm alebo pt. */
export function cssLen(v: string | null | undefined, to: 'cm' | 'pt'): number | null {
  if (!v) return null;
  const m = /^(-?[\d.]+)\s*(px|pt|cm|mm|in|pc|em|rem)?$/.exec(v.trim());
  if (!m) return null;
  const n = parseFloat(m[1]);
  const pt = { px: 0.75, pt: 1, cm: 28.3465, mm: 2.83465, in: 72, pc: 12, em: 11, rem: 11 }[(m[2] ?? 'px') as 'px'] * n;
  const out = to === 'pt' ? pt : pt / 28.3465;
  return Math.round(out * 100) / 100;
}

/** HTML skopírované z Wordu: odrážky a číslovanie (mso-list) → skutočné zoznamy, odstránenie balastu. */
export function cleanWordHtml(html: string): string {
  if (!/mso-|urn:schemas-microsoft-com|class="?Mso/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html.replace(/<!\[if !supportLists\]>|<!\[endif\]>/g, ''), 'text/html');
  doc.querySelectorAll('o\\:p, xml, style, meta, link').forEach((e) => e.remove());
  const body = doc.body;
  const isItem = (el: Element) => el.tagName === 'P' && /mso-list:\s*l\d+\s+level\d+/i.test(el.getAttribute('style') ?? '');
  const items = [...body.querySelectorAll('p')].filter(isItem);
  // skupiny po sebe idúcich položiek
  const done = new Set<Element>();
  for (const first of items) {
    if (done.has(first)) continue;
    const group: Element[] = [];
    let el: Element | null = first;
    while (el && isItem(el)) {
      group.push(el);
      done.add(el);
      el = el.nextElementSibling;
    }
    const root = doc.createElement('div');
    const stack: { list: HTMLElement; level: number; li?: HTMLElement }[] = [];
    for (const p of group) {
      const st = p.getAttribute('style') ?? '';
      const level = +(/level(\d+)/i.exec(st)?.[1] ?? 1);
      // značka odrážky / čísla: prvý span (mso-list:Ignore alebo písmo Symbol/Wingdings)
      let marker = '';
      const ign = [...p.querySelectorAll('span')].find((s) => /mso-list:\s*Ignore/i.test(s.getAttribute('style') ?? '')) ?? (p.firstElementChild?.tagName === 'SPAN' && /Symbol|Wingdings|Courier New/i.test(p.firstElementChild.getAttribute('style') ?? '') ? p.firstElementChild : null);
      if (ign) {
        marker = (ign.textContent ?? '').replace(/\u00a0/g, ' ').trim();
        // pri písme Symbol nasleduje ešte span s medzerami
        const next = ign.nextElementSibling;
        if (next && /^[\s\u00a0]*$/.test(next.textContent ?? '')) next.remove();
        ign.remove();
      }
      const ordered = /^(\(?[0-9]+|[a-zA-Z]|[ivxlcdmIVXLCDM]+)[.)]$/.test(marker);
      const tag = ordered ? 'ol' : 'ul';
      while (stack.length && stack[stack.length - 1].level > level) stack.pop();
      let top = stack[stack.length - 1];
      if (!top || top.level < level || top.list.tagName.toLowerCase() !== tag) {
        if (top && top.level === level) stack.pop();
        const list = doc.createElement(tag);
        if (ordered && /^[a-z]/.test(marker)) list.setAttribute('data-ns', 'lower-alpha');
        if (ordered && /^[A-Z]/.test(marker) && !/^[IVX]+/.test(marker)) list.setAttribute('data-ns', 'upper-alpha');
        const parent = stack[stack.length - 1];
        (parent?.li ?? root).appendChild(list);
        stack.push({ list, level });
        top = stack[stack.length - 1];
      }
      const li = doc.createElement('li');
      const para = doc.createElement('p');
      para.innerHTML = p.innerHTML;
      li.appendChild(para);
      top.list.appendChild(li);
      top.li = li;
    }
    first.before(...[...root.childNodes]);
    group.forEach((g) => g.remove());
  }
  // zvyšné odseky: Word píše odsadenie v pt, triedy Mso* nič neznamenajú
  body.querySelectorAll('[class]').forEach((e) => { if (/^Mso/.test(e.getAttribute('class') ?? '')) e.removeAttribute('class'); });
  return body.innerHTML;
}
