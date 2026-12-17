// Robô da prévia: entra na sala como se fosse outra pessoa (só no banco de teste, nunca no jogo de verdade).
import * as net from './net.js';
import { solucoes } from './contas.js';

const LOOK = { tipo: 'robo', corRobo: 'prata', modeloRobo: 'quadrado', olhos: 'normal', boca: 'sorriso', fundo: 'ceu', comemora: 'danca', frase: 'ganhei' };
const ID = 'robo';
let ativo = null;
export function entrarRobo(code) {
  ativo?.(); // um robô só
  const B = net.bancoLocal(), eu = `rooms/${code}/players/${ID}`;
  B.update(eu, { name: 'Robô', look: LOOK, lvl: 7, online: true, joined: Date.now() + 1, round: 0, count: 0, score: 0 });
  let meta = null, round = 0, i = 0, n = 0, prox = 0, usado = '', reagiu = 0;
  const off = B.on(`rooms/${code}/meta`, m => {
    meta = m; if (!m) return;
    if (m.status === 'playing' && m.round !== round) {
      round = m.round; i = n = 0; prox = m.startAt + 6000 + Math.random() * 6000;
      B.update(eu, { round, count: 0, score: 0, contas: null, ataque: null });
    }
  });
  const t = setInterval(() => {
    const ag = Date.now(); if (!meta) return;
    if (meta.status === 'ended') { if (ag - reagiu > 9000 && Math.random() < 0.01) { reagiu = ag; B.update(eu, { reacao: { e: ['👏', '😂', '🔥', '🤓'][Math.floor(Math.random() * 4)], n: ag, em: ag } }); } return; }
    if (meta.status !== 'playing' || ag < meta.startAt || ag > meta.startAt + meta.dur * 1000) return;
    const p = meta.poder;
    if (p && p.round === round && p.para === ID && usado !== round + ':' + p.k) {
      usado = round + ':' + p.k;
      B.update(eu, { ataque: { round, k: p.k, para: net.meuId(), tipo: p.tipo, em: ag } });
    }
    if (ag < prox) return;
    const lista = meta.contas.split(',');
    if (Math.random() < 0.25) i++; // pula umas
    const s = lista[i] && solucoes(lista[i], meta.alvo, 30);
    if (s && s.length) { n++; B.update(eu, { [`contas/c${i}`]: `${s[Math.floor(Math.random() * s.length)]}|${Math.round(3000 + Math.random() * 12000)}`, count: n, score: n }); }
    i++; prox = ag + 9000 + Math.random() * 11000;
  }, 300);
  ativo = () => { clearInterval(t); off(); ativo = null; };
}
