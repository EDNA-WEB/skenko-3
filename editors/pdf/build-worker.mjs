// pdf.js worker prepísaný pre staršie Android WebView (Chrome 69+): klasický skript, bez novej syntaxe.
import { build } from 'esbuild';
import fs from 'node:fs';
await build({
  entryPoints: ['node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'],
  bundle: true,
  format: 'iife',
  globalName: 'pdfjsWorker',
  target: ['chrome69'],
  minify: true,
  legalComments: 'none',
  banner: { js: fs.readFileSync('../shared/polyfills.js', 'utf8') },
  outfile: 'src/pdfWorker.gen.js',
  logLevel: 'warning',
});
console.log('src/pdfWorker.gen.js');
