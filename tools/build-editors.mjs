// Zostaví webové editory a vloží ich do appky ako reťazce (spustiť: node tools/build-editors.mjs)
import { execSync } from 'node:child_process';
import fs from 'node:fs';
for (const [dir, out] of [['editors/text', 'src/web/textEditorHtml.ts'], ['editors/sheets', 'src/web/sheetsEditorHtml.ts'], ['editors/pdf', 'src/web/pdfEditorHtml.ts']]) {
  if (!fs.existsSync(dir)) continue;
  execSync('npx vite build', { cwd: dir, stdio: 'inherit' });
  const html = fs.readFileSync(`${dir}/dist/index.html`, 'utf8');
  fs.writeFileSync(out, `// VYGENEROVANÉ – neupravovať ručne (tools/build-editors.mjs)\nexport default ${JSON.stringify(html)};\n`);
  console.log(out, (html.length / 1024).toFixed(0) + ' kB');
}
const fonts = fs.readdirSync('assets/docfonts').filter((f) => f.endsWith('.ttf')).sort();
fs.writeFileSync('src/web/docFonts.ts', `// VYGENEROVANÉ – zoznam písiem pre SKENKO Text\nexport const DOC_FONTS: Record<string, number> = {\n${fonts.map((f) => `  '${f}': require('../../assets/docfonts/${f}'),`).join('\n')}\n};\n`);
console.log('fonts', fonts.length);
