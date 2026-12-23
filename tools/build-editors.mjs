// Zostaví webové editory a vloží ich do appky ako reťazce (spustiť: node tools/build-editors.mjs)
import { execSync } from 'node:child_process';
import fs from 'node:fs';
// Editory sa ukladajú ako komprimované súbory v APK (assets/editors), nie ako text v kóde – menšia appka, rýchlejší štart.
fs.mkdirSync('assets/editors', { recursive: true });
for (const name of ['text', 'sheets', 'slides', 'pdf', 'scan']) {
  const dir = `editors/${name}`;
  if (!fs.existsSync(dir)) continue;
  if (name === 'pdf') execSync('node build-worker.mjs', { cwd: dir, stdio: 'inherit' });
  execSync('npx vite build', { cwd: dir, stdio: 'inherit' });
  const html = fs.readFileSync(`${dir}/dist/index.html`, 'utf8');
  fs.writeFileSync(`assets/editors/${name}.html`, html);
  console.log(`assets/editors/${name}.html`, (html.length / 1024).toFixed(0) + ' kB');
}
fs.writeFileSync('src/web/editors.ts', `// VYGENEROVANÉ – zoznam webových editorov\nexport const EDITORS = {\n  text: require('../../assets/editors/text.html'),\n  sheets: require('../../assets/editors/sheets.html'),\n  slides: require('../../assets/editors/slides.html'),\n  pdf: require('../../assets/editors/pdf.html'),\n  scan: require('../../assets/editors/scan.html'),\n};\n`);
const fonts = fs.readdirSync('assets/docfonts').filter((f) => f.endsWith('.ttf')).sort();
fs.writeFileSync('src/web/docFonts.ts', `// VYGENEROVANÉ – zoznam písiem pre SKENKO Text\nexport const DOC_FONTS: Record<string, number> = {\n${fonts.map((f) => `  '${f}': require('../../assets/docfonts/${f}'),`).join('\n')}\n};\n`);
console.log('fonts', fonts.length);
