// Recapitulação: monta a sequência de "passos" a partir das contas de cada jogador.
// Todos os celulares montam a mesma sequência com os mesmos dados e o mesmo relógio,
// então todo mundo vê a mesma conta ao mesmo tempo. (Mesmo esquema do Forma Palavras.)

// jogadores: [{id, name, look, contas: {indice: {expr, ms}}}] · lista: ['8320', ...] · resolver(numeros) → uma solução
export function montarRecap(jogadores, lista, resolver) {
  const varios = jogadores.length > 1;
  const quem = new Map(); // indice -> [{id, expr, ms}]
  for (const j of jogadores) for (const [i, c] of Object.entries(j.contas)) {
    if (!quem.has(+i)) quem.set(+i, []);
    quem.get(+i).push({ id: j.id, expr: c.expr, ms: c.ms });
  }
  quem.forEach(l => l.sort((a, b) => a.ms - b.ms || a.id.localeCompare(b.id)));
  const ordem = [...quem.keys()].sort((a, b) => a - b);
  const juntas = ordem.filter(i => quem.get(i).length > 1), sozinhas = ordem.filter(i => quem.get(i).length === 1);

  const final = Object.fromEntries(jogadores.map(j => [j.id, 0]));
  const n = ordem.length;
  const dur = l => (n <= 18 ? 2600 : Math.max(1300, Math.round(47000 / n))) + (l.length - 1) * 250;
  const passos = [], add = p => passos.push(p);

  add({ t: 'titulo', h: '🎬 Recapitulação!', p: n ? `${n} ${n === 1 ? 'conta resolvida' : 'contas resolvidas'}` : 'Ninguém fechou nenhuma?! 😱', dur: 2600, som: 'whoosh' });
  const leva = (ids, secao, excl) => ids.forEach((i, k) => {
    const l = quem.get(i); l.forEach(x => { final[x.id]++; });
    add({ t: 'conta', i, numeros: lista[i], l, quem: l.map(x => x.id), pts: 1, excl, n: k + 1, de: ids.length, dur: dur(l), secao });
  });
  if (varios && juntas.length) {
    add({ t: 'titulo', h: '👯 Mais de uma pessoa fechou', p: 'Olha só como cada um fez', dur: 2400, som: 'whoosh', secao: 'Repetidas' });
    leva(juntas, 'Repetidas', false);
  }
  if (sozinhas.length) {
    if (varios) add({ t: 'titulo', h: '⭐ Exclusivas!', p: 'Só uma pessoa conseguiu', dur: 2400, som: 'brilho', secao: 'Exclusivas' });
    leva(sozinhas, varios ? 'Exclusivas' : 'Suas contas', varios);
  }

  const inicioRanking = passos.reduce((s, p) => s + p.dur, 0);
  // curiosidades: a mais rápida e a que derrubou todo mundo
  const todas = ordem.flatMap(i => quem.get(i).map(x => ({ ...x, i })));
  const rapida = todas.sort((a, b) => a.ms - b.ms || a.i - b.i)[0];
  if (rapida && todas.length > 1) add({ t: 'rapida', ...rapida, numeros: lista[rapida.i], quem: [rapida.id], dur: 4600, som: 'brilho', secao: 'Curiosidade' });
  const ultima = ordem.length ? ordem[ordem.length - 1] : 0;
  const ninguem = lista.map((_, i) => i).filter(i => i <= ultima && !quem.has(i));
  if (ninguem.length) {
    const i = ninguem[ninguem.length - 1];
    add({ t: 'ninguem', i, numeros: lista[i], expr: resolver(lista[i]), quem: [], dur: 5200, som: 'brilho', secao: 'Curiosidade' });
  }

  const rank = jogadores.map(j => ({ id: j.id, score: final[j.id] })).sort((a, b) => a.score - b.score);
  const topo = rank.length ? rank[rank.length - 1].score : 0;
  const vencedores = rank.filter(r => r.score === topo), outros = rank.filter(r => r.score !== topo);
  const lugar = s => 1 + new Set(rank.filter(r => r.score > s).map(r => r.score)).size;
  if (varios) {
    add({ t: 'titulo', h: '🏆 E o ranking fica…', p: '', dur: 2200, som: 'whoosh', secao: 'Ranking' });
    outros.forEach((r, i) => {
      const pos = lugar(r.score), ultimoAntes = i === outros.length - 1;
      if (ultimoAntes) add({ t: 'suspense', pos, dur: 2600, secao: 'Ranking' }); // tambor antes do 2º lugar
      add({ t: 'rank', id: r.id, score: r.score, pos, dur: ultimoAntes ? 3200 : 2000, secao: 'Ranking' });
    });
    if (!outros.length) add({ t: 'suspense', pos: 1, dur: 2600, secao: 'Ranking' });
  }
  add({ t: 'campeao', ids: vencedores.map(v => v.id), score: topo, varios, dur: 7000, secao: varios ? 'Ranking' : 'Fim' });

  let acc = 0;
  for (const p of passos) { p.ini = acc; acc += p.dur; }
  return { passos, total: acc, inicioRanking, final, quem, ninguem, vencedores: vencedores.map(v => v.id) };
}

// Em que passo estamos depois de "ms" milissegundos de recapitulação
export function passoEm(recap, ms) {
  if (ms < 0) return -1;
  const ps = recap.passos;
  for (let i = ps.length - 1; i >= 0; i--) if (ms >= ps[i].ini) return i;
  return 0;
}
