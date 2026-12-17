// O painel: 4 números que trocam de lugar, 3 vagas pros sinais e as teclas.
// Dá pra tocar (mais rápido) ou arrastar. Os poderes do "Atrapalhar" agem em cima dele.
import { calcular, escrever, igual, textoValor, BONITO } from './contas.js';

const CORES = ['#ff7eb6', '#ffb14e', '#5ad1ff', '#7be38a'];
const TECLAS = [['+', '#a98bff'], ['-', '#a98bff'], ['*', '#a98bff'], ['/', '#a98bff']];

// onResolver(expr) quando a conta fecha · onMudar({cheia, valor, expr}) a cada mudança · onToque(tipo) pros sons
export function criarPainel(el, { onResolver, onMudar, onToque, onPular, onAviso }) {
  el.innerHTML = `
    <div class="alvo-linha"><span class="alvo-txt">faça dar</span><b class="alvo-num"></b></div>
    <div class="conta-linha-jogo">
      <button class="tile paren" data-p="abre" hidden aria-label="Tirar o abre parêntese"><span>(</span></button>
      <button class="tile paren" data-p="fecha" hidden aria-label="Tirar o fecha parêntese"><span>)</span></button>
      <i class="marca" hidden></i>
      ${[0, 1, 2, 3].map(i => `<button class="tile num" style="--cor:${CORES[i]}" data-n="${i}"><span></span></button>${i < 3 ? `<button class="tile vaga" data-v="${i}" aria-label="Vaga do sinal ${i + 1}"><span></span></button>` : ''}`).join('')}
    </div>
    <div class="teclas">${TECLAS.map(([s, c]) => `<button class="tile sinal" style="--cor:${c}" data-s="${s}"><span>${BONITO[s]}</span></button>`).join('')}
      <button class="tile sinal par" style="--cor:#a98bff" data-k="abre" aria-label="Abre parêntese"><span>(</span></button>
      <button class="tile sinal par" style="--cor:#a98bff" data-k="fecha" aria-label="Fecha parêntese"><span>)</span></button></div>
    <div class="teclas baixo">
      <button class="tile tecla" style="--cor:#8f7bd8" data-a="limpar"><span>Limpar</span></button>
      <button class="tile tecla" style="--cor:#8f7bd8" data-a="pular"><span>Pular <small></small></span></button>
    </div>`;
  const q = s => [...el.querySelectorAll(s)];
  const nums = q('.num'), vagas = q('.vaga'), sinais = q('.sinal'), teclas = q('.tecla');
  const [teclaAbre, teclaFecha] = q('.par'), [pAbre, pFecha] = q('.paren');
  // ordem na linha: (  número  )  vaga
  nums.forEach((t, i) => { t.style.order = i * 4 + 2; }); vagas.forEach((t, i) => { t.style.order = i * 4 + 4; });
  const pecas = [...nums, ...vagas, ...sinais, ...teclas];
  const marca = el.querySelector('.marca'), linha = el.querySelector('.conta-linha-jogo');

  let alvo = 10, N = [0, 0, 0, 0], O = [null, null, null];
  let abre = null, fecha = null; // "(" antes do número abre · ")" depois do número fecha
  let selNum = -1, selVaga = -1, modoPar = null; // modoPar: 'abre' | 'fecha' = tocou na tecla e falta dizer onde
  let travado = true, pausa = false, giro = 0, ocultas = new Set(), arrasto = null;

  function desenhar() {
    nums.forEach((t, i) => {
      t.firstChild.textContent = N[i];
      t.classList.toggle('on', i === selNum);
      t.classList.toggle('escolhe', !!modoPar && cabe(modoPar, i));
    });
    const prox = selVaga >= 0 ? selVaga : O.indexOf(null);
    vagas.forEach((t, i) => {
      t.firstChild.textContent = O[i] ? BONITO[O[i]] : '';
      t.classList.toggle('cheia', !!O[i]);
      t.classList.toggle('prox', i === prox);
    });
    teclaAbre.classList.toggle('on', modoPar === 'abre'); teclaFecha.classList.toggle('on', modoPar === 'fecha');
    pAbre.hidden = abre == null; pFecha.hidden = fecha == null;
    if (abre != null) pAbre.style.order = abre * 4 + 1;
    if (fecha != null) pFecha.style.order = fecha * 4 + 3;
    linha.classList.toggle('com-par', abre != null || fecha != null);
    const so = (abre == null) !== (fecha == null); // um sozinho: fica piscando até ganhar o par
    pAbre.classList.toggle('so', so); pFecha.classList.toggle('so', so);
  }
  const cabe = (q, i) => (q === 'abre' ? i <= 2 : i >= 1); // "(" não vai no último número, ")" não vai no primeiro
  function porParen(q, i) {
    modoPar = null; selNum = -1;
    if (i == null || !cabe(q, i)) { desenhar(); return false; }
    if (q === 'abre') { abre = i; if (fecha != null && fecha <= i) fecha = null; }
    else { fecha = i; if (abre != null && abre >= i) abre = null; }
    onToque('sinal'); conferir(); return true;
  }
  function tirarParen(q) { if (q === 'abre') abre = null; else fecha = null; onToque('apaga'); conferir(); }
  function conferir() {
    desenhar();
    const so = (abre == null) !== (fecha == null), par = abre != null && fecha != null ? [abre, fecha] : null;
    const cheia = !O.includes(null) && !so;
    const r = cheia ? calcular(N, O, par) : null;
    const ok = cheia && igual(r, alvo);
    onMudar({ cheia, ok, valor: cheia ? textoValor(r) : '', expr: cheia ? escrever(N, O, par) : '' });
    if (so && !O.includes(null)) onAviso(`Falta o parêntese ${abre == null ? '(' : ')'}`);
    if (ok) { pausa = true; modoPar = null; onResolver(escrever(N, O, par)); }
  }
  function trocar(i, j) {
    if (i === j) return;
    [N[i], N[j]] = [N[j], N[i]]; selNum = -1; onToque('troca');
    [i, j].forEach(k => { nums[k].classList.remove('rep'); void nums[k].offsetWidth; nums[k].classList.add('rep'); });
    conferir();
  }
  function porSinal(s, onde = -1) {
    const v = onde >= 0 ? onde : selVaga >= 0 ? selVaga : O.indexOf(null);
    if (v < 0) { onAviso('Toque no sinal que você quer trocar'); vagas.forEach(x => { x.classList.remove('erro'); void x.offsetWidth; x.classList.add('erro'); }); return; }
    O[v] = s; selVaga = -1; onToque('sinal'); conferir();
  }
  function tocarNum(i) {
    if (modoPar) {
      const qual = modoPar;
      if (!porParen(qual, i)) onAviso('Aí não dá pra pôr 😉');
      else if (qual === 'abre' && fecha == null) { modoPar = 'fecha'; desenhar(); onAviso('Agora toque onde fecha'); } // já emenda no ")"
      return;
    }
    if (selNum < 0) { selNum = i; onToque('num'); desenhar(); }
    else if (selNum === i) { selNum = -1; desenhar(); }
    else trocar(selNum, i);
  }
  function tocarVaga(i) {
    if (!O[i]) { selVaga = selVaga === i ? -1 : i; onToque('num'); desenhar(); return; }
    if (selVaga === i) { O[i] = null; selVaga = -1; onToque('apaga'); conferir(); return; } // 2º toque tira o sinal
    selVaga = i; onToque('num'); desenhar();
  }
  function tocarTeclaParen(q) { // toque: depois diga em que número (arrastar é direto)
    modoPar = modoPar === q ? null : q; selNum = -1; onToque('num'); desenhar();
    if (modoPar) onAviso(q === 'abre' ? 'Toque no número onde ele abre' : 'Toque no número onde ele fecha');
  }
  function acao(a) {
    if (a === 'limpar') { O = [null, null, null]; abre = fecha = modoPar = null; selNum = selVaga = -1; onToque('apaga'); conferir(); }
    else onPular();
  }

  // ---------- dedo: toque curto ou arrastar (número em cima de número, sinal em cima da vaga) ----------
  const centro = t => { const b = t.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, Math.max(b.width, b.height)]; };
  function alvoEm(x, y, lista) { // a peça da lista mais perto do dedo
    let m = -1, d0 = Infinity;
    lista.forEach((t, i) => { const [cx, cy, l] = centro(t), d = Math.hypot(x - cx, y - cy); if (d < d0 && d < l * 0.95) { d0 = d; m = i; } });
    return m;
  }
  const qualParen = t => t.dataset.k || t.dataset.p;
  const podeArrastar = t => t.classList.contains('num') || t.classList.contains('sinal') || t.classList.contains('paren');
  // em que número o parêntese cairia se soltasse aqui (conta certo mesmo com o quadro girado)
  function lugarParen(q, x, y) {
    const b = el.getBoundingClientRect(), a = -giro * Math.PI / 180, dx = x - b.left - b.width / 2, dy = y - b.top - b.height / 2;
    const lx = dx * Math.cos(a) - dy * Math.sin(a) + el.offsetWidth / 2 - linha.offsetLeft, ly = dx * Math.sin(a) + dy * Math.cos(a) + el.offsetHeight / 2 - linha.offsetTop;
    if (ly < -linha.offsetHeight * 0.35 || ly > linha.offsetHeight * 1.25) return null;
    let m = null, d0 = Infinity;
    nums.forEach((t, i) => { if (!cabe(q, i)) return; const bx = t.offsetLeft + (q === 'abre' ? 0 : t.offsetWidth), d = Math.abs(lx - bx); if (d < d0) { d0 = d; m = i; } });
    return m;
  }
  function marcar(q, i) {
    marca.hidden = i == null; if (i == null) return;
    const t = nums[i]; marca.textContent = q === 'abre' ? '(' : ')';
    marca.style.left = t.offsetLeft + (q === 'abre' ? 0 : t.offsetWidth) + 'px';
  }
  const destinos = t => (t.classList.contains('num') ? nums : vagas);
  function soltarPeca() {
    if (!arrasto) return;
    const { t } = arrasto; t.classList.remove('arrastando'); t.style.translate = '';
    pecas.forEach(p => p.classList.remove('sobre')); marca.hidden = true; arrasto = null;
  }
  el.addEventListener('pointerdown', e => {
    const t = e.target.closest('.tile'); if (!t) return;
    e.preventDefault();
    if (travado || pausa || arrasto) return;
    try { el.setPointerCapture(e.pointerId); } catch {}
    arrasto = { t, id: e.pointerId, x: e.clientX, y: e.clientY, mexeu: false };
    t.classList.add('aperta'); setTimeout(() => t.classList.remove('aperta'), 120);
  });
  el.addEventListener('pointermove', e => {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y, { t } = arrasto;
    if (!arrasto.mexeu && (Math.hypot(dx, dy) < 12 || !podeArrastar(t))) return;
    arrasto.mexeu = true; t.classList.add('arrastando');
    const a = -giro * Math.PI / 180; // quadro girado (Pião): "desgira" o movimento
    t.style.translate = `${dx * Math.cos(a) - dy * Math.sin(a)}px ${dx * Math.sin(a) + dy * Math.cos(a)}px`;
    const par = qualParen(t);
    if (par) { arrasto.em = lugarParen(par, e.clientX, e.clientY); marcar(par, arrasto.em); return; }
    const ds = destinos(t), i = alvoEm(e.clientX, e.clientY, ds.map(d => (d === t ? { getBoundingClientRect: () => ({ left: -9e3, top: -9e3, width: 0, height: 0 }) } : d)));
    ds.forEach((d, k) => d.classList.toggle('sobre', k === i)); arrasto.em = i;
  });
  el.addEventListener('pointerup', e => {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const { t, mexeu, em } = arrasto; soltarPeca();
    if (travado || pausa) return;
    const par = qualParen(t);
    if (mexeu && par) { // soltou fora da conta: o que já estava lá sai; o da tecla só volta
      if (em != null) porParen(par, em); else if (t.dataset.p) tirarParen(par);
      return;
    }
    if (mexeu) {
      if (em == null || em < 0) return;
      if (t.dataset.n != null) trocar(+t.dataset.n, em); else porSinal(t.dataset.s, em);
      return;
    }
    if (t.dataset.p) tirarParen(t.dataset.p);
    else if (t.dataset.k) tocarTeclaParen(t.dataset.k);
    else if (t.dataset.n != null) tocarNum(+t.dataset.n);
    else if (t.dataset.v != null) tocarVaga(+t.dataset.v);
    else if (t.dataset.s) porSinal(t.dataset.s);
    else acao(t.dataset.a);
  });
  el.addEventListener('pointercancel', soltarPeca);
  el.addEventListener('contextmenu', e => e.preventDefault());
  // teclado (no computador): Enter/Espaço na peça focada
  el.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target.closest('.tile'); if (!t || travado || pausa) return;
    e.preventDefault();
    if (t.dataset.p) tirarParen(t.dataset.p); else if (t.dataset.k) tocarTeclaParen(t.dataset.k); else if (t.dataset.n != null) tocarNum(+t.dataset.n); else if (t.dataset.v != null) tocarVaga(+t.dataset.v);
    else if (t.dataset.s) porSinal(t.dataset.s); else acao(t.dataset.a);
  });
  addEventListener('resize', () => desenhar());

  return {
    el, total: pecas.length, NUMEROS: [0, 1, 2, 3], VAGAS: [4, 5, 6], SINAIS: [7, 8, 9, 10, 11, 12],
    tileEl: i => pecas[i],
    setAlvo(a) { alvo = a; el.querySelector('.alvo-num').textContent = a; },
    // nova conta: "8320"
    setConta(txt) {
      N = [...txt].map(Number); O = [null, null, null]; abre = fecha = modoPar = null; selNum = selVaga = -1; pausa = false;
      desenhar();
      nums.forEach((t, i) => { t.style.animationDelay = i * 45 + 'ms'; t.classList.remove('chega'); void t.offsetWidth; t.classList.add('chega'); });
    },
    setPulos(n) { const t = teclas[1]; t.querySelector('small').textContent = n; t.classList.toggle('acabou', n <= 0); t.setAttribute('aria-label', `Pular: ${n} restantes`); },
    comemorar() { [...nums, ...vagas].forEach(t => { t.classList.remove('ok'); void t.offsetWidth; t.classList.add('ok'); setTimeout(() => t.classList.remove('ok'), 450); }); },
    tremer() { [...nums, ...vagas].forEach(t => { t.classList.remove('erro'); void t.offsetWidth; t.classList.add('erro'); setTimeout(() => t.classList.remove('erro'), 400); }); },
    travar(v) { travado = v; if (v) soltarPeca(); },
    girar(g) { giro = ((g % 360) + 360) % 360; el.style.setProperty('--giro', giro + 'deg'); el.classList.toggle('girado', !!giro); },
    ocultar(s) { ocultas = new Set(s); },
    escondido: () => ocultas.size > 0,
    cancelar: soltarPeca,
  };
}
