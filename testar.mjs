// Testes do motor das contas: node testar.mjs
import assert from 'node:assert';
import * as C from './public/js/contas.js';
assert(C.igual(C.calcular([8, 3, 2, 0], ['-', '*', '+'], [0, 1]), 10));
assert(C.igual(C.calcular([1, 3, 3, 9], ['/', '*', '+']), 10));
assert(C.igual(C.calcular([8, 8, 3, 3], ['/', '-', '/']) , 24) === false);
assert.equal(C.calcular([5, 0, 1, 2], ['/', '+', '+']), null);
assert(C.confere('(8-3)*2+0', '0238', 10));
assert(!C.confere('(8-3)*2+0', '0239', 10));
assert(!C.confere('8+2+0+0', '0238', 10));
assert(!C.confere('(8-3*2+0', '0238', 10));
// confere todas as soluções contra o cálculo do próprio JavaScript
for (const alvo of [0, 1, 7, 10, 24, 37, 50, 77, 95, 100]) {
  const t = Date.now(), l = C.sortearContas(alvo).split(','); const ms = Date.now() - t;
  assert(l.length >= 40, alvo + ' só ' + l.length); assert.equal(new Set(l.map(x => [...x].sort().join(''))).size, l.length);
  for (const n of l) {
    const ss = C.solucoes(n, alvo); assert(ss.length); assert.equal(C.contarRapido(n, alvo, Infinity), ss.length, n);
    for (const s of ss) { assert(Math.abs(eval(s) - alvo) < 1e-9, s); assert(C.confere(s, n, alvo), s); }
  }
  console.log('alvo', alvo, l.length, 'contas,', ms, 'ms; 1ª', l[0], C.solucaoSimples(l[0], alvo), '· última', l.at(-1), C.solucaoSimples(l.at(-1), alvo));
}
console.log('ok');
// recapitulação: pontos, ordem e curiosidades
const { montarRecap } = await import('./public/js/recap.js');
const R = montarRecap([
  { id: 'a', name: 'A', contas: { 0: { expr: 'x', ms: 5000 }, 1: { expr: 'x', ms: 900 }, 4: { expr: 'x', ms: 9000 } } },
  { id: 'b', name: 'B', contas: { 0: { expr: 'y', ms: 3000 } } },
], ['1', '2', '3', '4', '5', '6'], n => 'sol' + n);
assert.deepEqual(R.final, { a: 3, b: 1 }); assert.deepEqual(R.vencedores, ['a']); assert.deepEqual(R.ninguem, [2, 3]);
assert.equal(R.passos.find(p => p.t === 'conta').l[0].id, 'b'); assert.equal(R.passos.find(p => p.t === 'rapida').ms, 900); assert.equal(R.passos.find(p => p.t === 'ninguem').expr, 'sol4');
assert.deepEqual(R.passos.map(p => p.t).slice(-4), ['titulo', 'suspense', 'rank', 'campeao']);
const V = montarRecap([{ id: 'a', name: 'A', contas: {} }, { id: 'b', name: 'B', contas: {} }], ['1'], () => 's'); assert.equal(V.vencedores.length, 2);
console.log('recap ok');
