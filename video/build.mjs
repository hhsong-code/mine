// src/ 를 묶어 더블클릭으로 열리는 park-orbit.html 한 파일로 만든다.
import { buildSync } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url);
const out = buildSync({
  entryPoints: [new URL('src/main.js', here).pathname.replace(/^\/(\w:)/, '$1')],
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', legalComments: 'none',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync(new URL('src/index.html', here), 'utf8').replace('<!--APP-->', () => `<script>${js}</script>`);
writeFileSync(new URL('park-orbit.html', here), html);
console.log('park-orbit.html', (html.length / 1024).toFixed(0) + 'KB');
