export type FontDef = { name: string; file: string; cat: 'sans' | 'serif' | 'deco' | 'mono'; faces: ('Regular' | 'Bold' | 'Italic' | 'BoldItalic')[] };
const ALL = ['Regular', 'Bold', 'Italic', 'BoldItalic'] as FontDef['faces'];

/** Názvy ako vo Worde; súbory sú bezplatné písma s rovnakými rozmermi. */
export const FONTS: FontDef[] = [
  { name: 'Calibri', file: 'Carlito', cat: 'sans', faces: ALL },
  { name: 'Times New Roman', file: 'LiberationSerif', cat: 'serif', faces: ALL },
  { name: 'Arial', file: 'LiberationSans', cat: 'sans', faces: ALL },
  { name: 'Cambria', file: 'Caladea', cat: 'serif', faces: ALL },
  { name: 'Georgia', file: 'Gelasio', cat: 'serif', faces: ALL },
  { name: 'Courier New', file: 'LiberationMono', cat: 'mono', faces: ALL },
  { name: 'Comic Sans MS', file: 'ComicRelief', cat: 'deco', faces: ['Regular', 'Bold'] },
  { name: 'Roboto', file: 'Roboto', cat: 'sans', faces: ALL },
  { name: 'Open Sans', file: 'OpenSans', cat: 'sans', faces: ALL },
  { name: 'Montserrat', file: 'Montserrat', cat: 'sans', faces: ALL },
  { name: 'Poppins', file: 'Poppins', cat: 'sans', faces: ALL },
  { name: 'Fira Sans', file: 'FiraSans', cat: 'sans', faces: ALL },
  { name: 'DM Sans', file: 'DMSans', cat: 'sans', faces: ALL },
  { name: 'Lora', file: 'Lora', cat: 'serif', faces: ALL },
  { name: 'Crimson Text', file: 'CrimsonText', cat: 'serif', faces: ALL },
  { name: 'Bitter', file: 'Bitter', cat: 'serif', faces: ALL },
  { name: 'Anton', file: 'Anton', cat: 'deco', faces: ['Regular'] },
  { name: 'Archivo Black', file: 'ArchivoBlack', cat: 'deco', faces: ['Regular'] },
];

const W: Record<string, [number, string]> = {
  Regular: [400, 'normal'],
  Bold: [700, 'normal'],
  Italic: [400, 'italic'],
  BoldItalic: [700, 'italic'],
};

export function fontFaceCss(base: string, only?: Set<string>, dataUris?: Record<string, string>) {
  let css = '';
  for (const f of FONTS) {
    if (only && !only.has(f.name)) continue;
    for (const face of f.faces) {
      const [w, s] = W[face];
      const key = `${f.file}-${face}.ttf`;
      const src = dataUris?.[key] ? `url(${dataUris[key]})` : `url("${base}${key}")`;
      css += `@font-face{font-family:"${f.name}";src:${src} format("truetype");font-weight:${w};font-style:${s};font-display:swap}\n`;
    }
  }
  return css;
}
