// Skopíruje písma dokumentov do priečinka, odkiaľ ich načítava editor (raz po inštalácii)
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { DOC_FONTS } from './web/docFonts';

const dir = new Directory(Paths.document, 'skenko-fonts');
const VERSION = '1';
let ready: Promise<string> | null = null;

export function fontDirUri() {
  return dir.uri.endsWith('/') ? dir.uri : dir.uri + '/';
}

export function ensureDocFonts(): Promise<string> {
  if (ready) return ready;
  ready = (async () => {
    const stamp = new File(dir, `.v${VERSION}`);
    if (dir.exists && stamp.exists) return fontDirUri();
    if (!dir.exists) dir.create({ intermediates: true });
    await Promise.all(
      Object.entries(DOC_FONTS).map(async ([name, mod]) => {
        const dst = new File(dir, name);
        if (dst.exists) return;
        const a = Asset.fromModule(mod);
        await a.downloadAsync();
        new File(a.localUri ?? a.uri).copySync(dst);
      }),
    );
    stamp.create();
    return fontDirUri();
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

// mapovanie názvu písma (ako vo Worde) na súbory
const MAP: Record<string, string> = {
  Calibri: 'Carlito',
  'Times New Roman': 'LiberationSerif',
  Arial: 'LiberationSans',
  Cambria: 'Caladea',
  Georgia: 'Gelasio',
  'Courier New': 'LiberationMono',
  'Comic Sans MS': 'ComicRelief',
  Roboto: 'Roboto',
  'Open Sans': 'OpenSans',
  Montserrat: 'Montserrat',
  Poppins: 'Poppins',
  'Fira Sans': 'FiraSans',
  'DM Sans': 'DMSans',
  Lora: 'Lora',
  'Crimson Text': 'CrimsonText',
  Bitter: 'Bitter',
  Anton: 'Anton',
  'Archivo Black': 'ArchivoBlack',
};

/** @font-face s vloženými dátami pre tlač/PDF (iba použité písma). */
export async function embeddedFontCss(families: string[]) {
  await ensureDocFonts();
  let css = '';
  const W: Record<string, string> = { Regular: '400;font-style:normal', Bold: '700;font-style:normal', Italic: '400;font-style:italic', BoldItalic: '700;font-style:italic' };
  for (const fam of families) {
    const base = MAP[fam];
    if (!base) continue;
    for (const face of Object.keys(W)) {
      const f = new File(dir, `${base}-${face}.ttf`);
      if (!f.exists) continue;
      const b64 = await f.base64();
      css += `@font-face{font-family:"${fam}";src:url(data:font/ttf;base64,${b64}) format("truetype");font-weight:${W[face]}}\n`;
    }
  }
  return css;
}
