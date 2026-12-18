import fs from 'node:fs/promises';
import path from 'node:path';

const lock = JSON.parse(await fs.readFile('package-lock.json', 'utf8'));
const entries = [];
const ui = new Set(['node_modules/react', 'node_modules/react-dom', 'node_modules/lucide-react']);
for (const [directory, info] of Object.entries(lock.packages)) {
  if (!directory || (info.dev && !ui.has(directory))) continue;
  try {
    const metadata = JSON.parse(await fs.readFile(path.join(directory, 'package.json'), 'utf8'));
    const files = await fs.readdir(directory);
    const licenseFiles = files.filter((file) => /^(?:licen[cs]e|copying|notice)(?:\.[^.]+)?$/i.test(file));
    const texts = [];
    for (const file of licenseFiles) { const target = path.join(directory, file); if ((await fs.stat(target)).isFile()) texts.push(await fs.readFile(target, 'utf8')); }
    entries.push({ name: metadata.name, version: metadata.version, license: metadata.license ?? info.license ?? '', text: texts.join('\n\n') });
  } catch {}
}
entries.sort((a, b) => a.name.localeCompare(b.name));
const header = '# Third-party notices\n\nForma includes the following open-source components. Runtime package license files are also retained with their packages. Electron and Chromium notices are distributed in the executable folder. No Microsoft Office or Windows font binaries are redistributed.\n\n';
const fonts = '## Bundled fonts (SIL Open Font License 1.1)\n\nForma bundles Oswald, Mona Sans and JetBrains Mono for its interface. License texts are included in assets/fonts (Oswald-OFL.txt, MonaSans-OFL.txt) and the JetBrains Mono package.\n\n';
const handoc = '## HanDoc (vendored)\n\nSource: https://github.com/muin-company/handoc\nCommit: ' + (await fs.readFile('vendor/handoc/UPSTREAM_COMMIT', 'utf8')).trim() + '\n\nForma modifications: resolve image manifest references, normalize DOCX colors and image dimensions.\n\n' + await fs.readFile('vendor/handoc/LICENSE', 'utf8') + '\n\n';
const jhwpx = `## jhwpx-converter (vendored)

Source: https://github.com/damulhan/jhwpx-converter
Commit: 199f098cefb09eaf6a9709a1b3a6164dad9823a4
License: MIT (declared in the upstream package.json)

The upstream repository does not include a separate LICENSE file. The MIT
text below is reproduced from the upstream package metadata.

MIT License

Copyright (c) jhwpx-converter contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

`;
await fs.writeFile('THIRD_PARTY_NOTICES.md', header + fonts + handoc + jhwpx + entries.map((entry) => `## ${entry.name} ${entry.version}\n\nLicense: ${typeof entry.license === 'string' ? entry.license : JSON.stringify(entry.license)}\n\n${entry.text}\n`).join('\n'));
console.log(`Wrote notices for ${entries.length} installed components and HanDoc.`);
