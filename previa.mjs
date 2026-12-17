// Gera a prévia (um arquivo só, contra um robô) pra testar no Claude: node previa.mjs <pasta public do forma-palavras> <saida.html>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('/opt/npm-tools/node_modules/');
const esbuild = require('esbuild');
const [fp, saida] = process.argv.slice(2);
const r = await esbuild.build({
  entryPoints: ['public/js/main.js'], bundle: true, write: false, format: 'iife', charset: 'utf8', target: 'es2020', minifyWhitespace: true, minifySyntax: true,
  plugins: [{ name: 'fp', setup(b) { b.onResolve({ filter: /^\/forma-palavras\// }, a => ({ path: fp + a.path.replace('/forma-palavras', '') })); b.onResolve({ filter: /^https:/ }, a => ({ path: a.path, external: true })); } }],
});
let h = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/style.css', 'utf8'), js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
h = h.replace(/<link rel="(icon|apple-touch-icon|manifest)"[^>]*>\n/g, '').replace(/<meta (property="og|name="twitter)[^>]*>\n/g, '')
  .replace('</title>', '</title>\n<meta name="claude:search" content="Prévia jogável do Fecha Conta, jogo de matemática para celular: combine 4 números com + − × ÷ e parênteses pra dar o número escolhido, o máximo de vezes em 3 minutos, contra um robô. Tem poderes de atrapalhar e recapitulação. Parecido com 4=10, jogo do 24 e make 10.">')
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="js/main.js"></script>', () => `<script>globalThis.__PREVIA=true;globalThis.__PREVIA_MUSICA='musica/partida.mp3';</script>\n<script>${js}</script>`);
fs.writeFileSync(saida, h); console.log(saida, (h.length / 1024).toFixed(0) + ' KB');
