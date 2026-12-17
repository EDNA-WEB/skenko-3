import { Extension, Node, Mark, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    paraFormat: {
      setParaAttr: (attrs: Record<string, any>) => ReturnType;
    };
    pageBreak: { setPageBreak: () => ReturnType };
    textBox: { insertTextBox: () => ReturnType };
    comment: { setComment: (text: string) => ReturnType; unsetComment: () => ReturnType };
  }
}

const BLOCKS = ['paragraph', 'heading'];

/** Odsek: riadkovanie, medzery, odsadenie, štýl odseku. */
export const ParaFormat = Extension.create({
  name: 'paraFormat',
  addGlobalAttributes() {
    return [
      {
        types: BLOCKS,
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (a) => (a.lineHeight ? { style: `line-height:${a.lineHeight}` } : {}),
          },
          spaceBefore: {
            default: null,
            parseHTML: (el) => (el.style.marginTop ? parseFloat(el.style.marginTop) : null),
            renderHTML: (a) => (a.spaceBefore != null ? { style: `margin-top:${a.spaceBefore}pt` } : {}),
          },
          spaceAfter: {
            default: null,
            parseHTML: (el) => (el.style.marginBottom ? parseFloat(el.style.marginBottom) : null),
            renderHTML: (a) => (a.spaceAfter != null ? { style: `margin-bottom:${a.spaceAfter}pt` } : {}),
          },
          indentLeft: {
            default: 0,
            parseHTML: (el) => (el.style.marginLeft ? parseFloat(el.style.marginLeft) : 0),
            renderHTML: (a) => (a.indentLeft ? { style: `margin-left:${a.indentLeft}cm` } : {}),
          },
          indentRight: {
            default: 0,
            parseHTML: (el) => (el.style.marginRight ? parseFloat(el.style.marginRight) : 0),
            renderHTML: (a) => (a.indentRight ? { style: `margin-right:${a.indentRight}cm` } : {}),
          },
          firstLine: {
            default: 0,
            parseHTML: (el) => (el.style.textIndent ? parseFloat(el.style.textIndent) : 0),
            renderHTML: (a) =>
              a.firstLine
                ? { style: `text-indent:${a.firstLine}cm${a.firstLine < 0 ? `;padding-left:${-a.firstLine}cm` : ''}` }
                : {},
          },
          pStyle: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-style'),
            renderHTML: (a) => (a.pStyle ? { 'data-style': a.pStyle } : {}),
          },
          shade: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-shade'),
            renderHTML: (a) => (a.shade ? { 'data-shade': a.shade, style: `background:${a.shade}` } : {}),
          },
          border: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-border'),
            renderHTML: (a) => (a.border ? { 'data-border': a.border } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setParaAttr:
        (attrs) =>
        ({ tr, state, dispatch }) => {
          const { from, to } = state.selection;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (BLOCKS.includes(node.type.name)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
          });
          if (dispatch) dispatch(tr);
          return true;
        },
    };
  },
});

/** Ďalšie vlastnosti písma: typ podčiarknutia, dvojité prečiarknutie, kapitálky, rozostup… */
export const CharFormat = Extension.create({
  name: 'charFormat',
  addGlobalAttributes() {
    const css = (prop: string, attr: string) => ({
      default: null,
      parseHTML: (el: HTMLElement) => el.getAttribute(`data-${attr}`),
      renderHTML: (a: any) => (a[attr] ? { [`data-${attr}`]: a[attr], style: `${prop}:${a[attr]}` } : {}),
    });
    return [
      {
        types: ['textStyle'],
        attributes: {
          ulStyle: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-ul'),
            renderHTML: (a) => {
              if (!a.ulStyle) return {};
              const map: Record<string, string> = {
                double: 'underline double',
                thick: 'underline solid',
                dotted: 'underline dotted',
                dashed: 'underline dashed',
                wavy: 'underline wavy',
              };
              const thick = a.ulStyle === 'thick' ? ';text-decoration-thickness:2.5px' : '';
              return { 'data-ul': a.ulStyle, style: `text-decoration:${map[a.ulStyle] ?? 'underline'}${thick};text-underline-offset:3px` };
            },
          },
          dstrike: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-dstrike'),
            renderHTML: (a) => (a.dstrike ? { 'data-dstrike': '1', style: 'text-decoration:line-through double' } : {}),
          },
          caps: css('font-variant', 'caps'),
          upper: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-upper'),
            renderHTML: (a) => (a.upper ? { 'data-upper': '1', style: 'text-transform:uppercase' } : {}),
          },
          hidden: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-hidden'),
            renderHTML: (a) => (a.hidden ? { 'data-hidden': '1', class: 'hiddenText' } : {}),
          },
          tshadow: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-tshadow'),
            renderHTML: (a) => (a.tshadow ? { 'data-tshadow': '1', style: 'text-shadow:1px 1px 2px rgba(0,0,0,.35)' } : {}),
          },
          spacing: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-spacing'),
            renderHTML: (a) => (a.spacing ? { 'data-spacing': a.spacing, style: `letter-spacing:${a.spacing}pt` } : {}),
          },
        },
      },
      {
        types: ['bulletList'],
        attributes: {
          listStyle: {
            default: 'disc',
            parseHTML: (el) => el.getAttribute('data-ls') || 'disc',
            renderHTML: (a) => ({ 'data-ls': a.listStyle }),
          },
        },
      },
      {
        types: ['orderedList'],
        attributes: {
          numStyle: {
            default: 'decimal',
            parseHTML: (el) => el.getAttribute('data-ns') || 'decimal',
            renderHTML: (a) => ({ 'data-ns': a.numStyle }),
          },
        },
      },
      {
        types: ['tableCell', 'tableHeader'],
        attributes: {
          bg: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-bg'),
            renderHTML: (a) => (a.bg ? { 'data-bg': a.bg, style: `background:${a.bg}` } : {}),
          },
        },
      },
    ];
  },
});

export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: 'div[data-page-break]' }],
  renderHTML: () => ['div', { 'data-page-break': '1', class: 'pagebreak' }, ['span', {}, 'Zlom strany']],
  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ chain }) =>
          chain().insertContent({ type: this.name }).insertContent({ type: 'paragraph' }).run(),
    };
  },
});

export const TextBox = Node.create({
  name: 'textBox',
  group: 'block',
  content: 'block+',
  defining: true,
  parseHTML: () => [{ tag: 'div[data-textbox]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-textbox': '1', class: 'textbox' }), 0],
  addCommands() {
    return {
      insertTextBox:
        () =>
        ({ chain }) =>
          chain()
            .insertContent({ type: this.name, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Textové pole' }] }] })
            .run(),
    };
  },
});

export const Comment = Mark.create({
  name: 'comment',
  inclusive: false,
  addAttributes() {
    return {
      text: { default: '', parseHTML: (el) => el.getAttribute('data-comment') ?? '', renderHTML: (a) => ({ 'data-comment': a.text }) },
      date: { default: '', parseHTML: (el) => el.getAttribute('data-date') ?? '', renderHTML: (a) => ({ 'data-date': a.date }) },
    };
  },
  parseHTML: () => [{ tag: 'span[data-comment]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'cmt' }), 0],
  addCommands() {
    return {
      setComment:
        (text) =>
        ({ commands }) =>
          commands.setMark(this.name, { text, date: new Date().toLocaleString('sk-SK') }),
      unsetComment:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

// ---------- Nájsť a nahradiť ----------
export const searchKey = new PluginKey('search');
type SearchState = { q: string; matchCase: boolean; results: { from: number; to: number }[]; index: number };

function findAll(doc: any, q: string, matchCase: boolean) {
  const res: { from: number; to: number }[] = [];
  if (!q) return res;
  const needle = matchCase ? q : q.toLowerCase();
  doc.descendants((node: any, pos: number) => {
    if (!node.isText) return;
    const t = matchCase ? node.text : node.text.toLowerCase();
    let i = t.indexOf(needle);
    while (i >= 0) {
      res.push({ from: pos + i, to: pos + i + q.length });
      i = t.indexOf(needle, i + Math.max(1, q.length));
    }
  });
  return res;
}

export const Search = Extension.create({
  name: 'search',
  addProseMirrorPlugins() {
    return [
      new Plugin<SearchState>({
        key: searchKey,
        state: {
          init: () => ({ q: '', matchCase: false, results: [], index: 0 }),
          apply(tr, prev) {
            const meta = tr.getMeta(searchKey);
            let s = prev;
            if (meta) s = { ...prev, ...meta };
            if (meta || tr.docChanged) {
              const results = findAll(tr.doc, s.q, s.matchCase);
              return { ...s, results, index: Math.min(s.index, Math.max(0, results.length - 1)) };
            }
            return s;
          },
        },
        props: {
          decorations(state) {
            const s = searchKey.getState(state) as SearchState;
            if (!s?.results.length) return DecorationSet.empty;
            return DecorationSet.create(
              state.doc,
              s.results.map((r, i) => Decoration.inline(r.from, r.to, { class: i === s.index ? 'hit cur' : 'hit' })),
            );
          },
        },
      }),
    ];
  },
});
