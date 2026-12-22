// Vlastné dialógy namiesto systémových okien prehliadača (prompt/confirm vyzerajú v appke cudzo).
import { tr } from './i18n';

let css = false;
function ensureCss(accent: string) {
  if (css) return;
  css = true;
  const st = document.createElement('style');
  st.textContent = `.skdlg{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.42);display:flex;align-items:center;justify-content:center;padding:22px;animation:skf .15s}
@keyframes skf{from{opacity:0}to{opacity:1}}
.skdlg .bx{background:#fff;border-radius:20px;padding:20px;width:100%;max-width:420px;box-shadow:0 18px 50px rgba(0,0,0,.25);font-family:inherit}
.skdlg h4{margin:0 0 6px;font-size:18px;font-weight:800;color:#111}
.skdlg p{margin:0 0 12px;color:#4B5058;font-size:14.5px;line-height:1.4;white-space:pre-wrap}
.skdlg label{display:block;font-size:13px;color:#6B7079;margin:4px 0 6px}
.skdlg input{width:100%;box-sizing:border-box;height:48px;border:1.5px solid #D9DCE1;border-radius:12px;padding:0 14px;font-size:16px;outline:none;font-family:inherit}
.skdlg input:focus{border-color:${accent}}
.skdlg .rw{display:flex;gap:10px;margin-top:16px}
.skdlg button{flex:1;height:46px;border-radius:13px;border:0;font-size:15px;font-weight:700;font-family:inherit;background:#F1F2F4;color:#111}
.skdlg button.p{background:${accent};color:#fff}
.skdlg button.d{background:#D84343;color:#fff}`;
  document.head.appendChild(st);
}
let accent = '#2F6FE4';
export function setDialogAccent(c: string) {
  accent = c;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function open(html: string, wire: (el: HTMLElement, close: () => void) => void) {
  ensureCss(accent);
  const el = document.createElement('div');
  el.className = 'skdlg';
  el.innerHTML = `<div class="bx">${html}</div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  wire(el, close);
}

/** Otázka s textovým poľom. Vráti text alebo null (Zrušiť). */
export function askText(title: string, label = '', value = '', ok = 'OK'): Promise<string | null> {
  return new Promise((res) =>
    open(
      `<h4>${esc(tr(title))}</h4>${label ? `<label>${esc(tr(label))}</label>` : ''}<input value="${esc(value)}"><div class="rw"><button data-x>${esc(tr('Zrušiť'))}</button><button class="p" data-ok>${esc(tr(ok))}</button></div>`,
      (el, close) => {
        const inp = el.querySelector('input')!;
        setTimeout(() => {
          inp.focus();
          inp.select();
        }, 60);
        const done = (v: string | null) => {
          close();
          res(v);
        };
        el.querySelector<HTMLElement>('[data-x]')!.onclick = () => done(null);
        el.querySelector<HTMLElement>('[data-ok]')!.onclick = () => done(inp.value);
        inp.onkeydown = (e) => {
          if (e.key === 'Enter') done(inp.value);
          if (e.key === 'Escape') done(null);
        };
        el.onclick = (e) => e.target === el && done(null);
      },
    ),
  );
}

/** Potvrdenie áno/nie. */
export function confirmBox(text: string, ok = 'OK', danger = false): Promise<boolean> {
  return new Promise((res) =>
    open(`<h4>${esc(tr(text))}</h4><div class="rw"><button data-x>${esc(tr('Zrušiť'))}</button><button class="${danger ? 'd' : 'p'}" data-ok>${esc(tr(ok))}</button></div>`, (el, close) => {
      el.querySelector<HTMLElement>('[data-x]')!.onclick = () => {
        close();
        res(false);
      };
      el.querySelector<HTMLElement>('[data-ok]')!.onclick = () => {
        close();
        res(true);
      };
    }),
  );
}
