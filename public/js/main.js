// Fecha Conta: telas e fluxo do jogo. Mesma estrutura do Forma Palavras (salas, poderes, recapitulação).
import { avatarSVG, comemoracaoHTML, lookPadrao, normalizar, nivelDe, faixaNivel, itensNovos } from '/forma-palavras/js/avatar.js';
import { abrirEditorBoneco } from '/forma-palavras/js/boneco-editor.js';
import { sortearContas, confere, solucaoSimples, bonita, dificuldade, MAX_ALVO } from './contas.js';
import { criarPainel } from './painel.js';
import { montarRecap, passoEm } from './recap.js';
import { criarEfeitos, PODERES, TIPOS } from './efeitos.js';
import * as som from './audio.js';
import * as net from './net.js';

const PREVIA = !!globalThis.__PREVIA;
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DURACAO = Number(params.get('tempo')) || 180;
const GRACA_RECAP = 2500; // espera as últimas contas chegarem antes de recapitular
const MAX_PULOS = 5; // quantas vezes dá pra pular por partida
const TOLERANCIA_ENTRADA = 10000; // quem entra depois disso espera a próxima

const S = {
  modo: null,            // 'solo' | 'online'
  code: null, meta: null, players: {}, sairSala: null,
  round: -1, lista: [], alvo: 10, startAt: 0, dur: DURACAO,
  feitas: new Map(),     // indice -> {expr, ms}
  fila: [], puladas: [], contaDesde: 0,
  fase: 'inicio',        // inicio | sala | contagem | jogando | espera | recap | fim
  ultimaContagem: null, espectador: false, atrapalhar: false,
  recap: null, recapIni: 0, ctlSolo: {}, passoAtual: -1, ganhos: null,
};
const agora = () => (S.modo === 'online' ? net.agora() : Date.now());
const meuId = () => (S.modo === 'online' ? net.meuId() : 'eu');

// ---------- utilidades de tela ----------
function mostrar(id) {
  document.querySelectorAll('.tela').forEach(t => t.classList.toggle('ativa', t.id === id));
  window.scrollTo(0, 0);
}
let toastT;
function toast(msg, ms = 2400) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = n => `${n} ${n === 1 ? 'conta' : 'contas'}`;
function erroInicio(msg) { $('erroInicio').textContent = msg || ''; }
const guardado = {
  ler(k) { try { return localStorage.getItem(k); } catch { return null; } },
  por(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
function confete(qtd = 120) {
  const el = $('confete'), cores = ['#ff5fa2', '#ffd23f', '#2fd47a', '#36b6ff', '#8f6bff', '#ff9f43'];
  for (let i = 0; i < qtd; i++) {
    const c = document.createElement('i');
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = cores[i % cores.length];
    c.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
    c.style.setProperty('--r', (Math.random() * 900 - 450) + 'deg');
    c.style.animationDuration = (2.2 + Math.random() * 2.2) + 's';
    c.style.animationDelay = (Math.random() * 0.8) + 's';
    el.appendChild(c);
    setTimeout(() => c.remove(), 5500);
  }
}

// ---------- som e tema (mesmas escolhas do Forma Palavras neste aparelho) ----------
function atualizarBotoesSom() {
  $('btnMusica').classList.toggle('off', !som.isMusicOn());
  $('btnEfeitos').classList.toggle('off', !som.isSfxOn());
}
$('btnMusica').onclick = () => { som.unlockAudio(); som.setMusic(!som.isMusicOn()); som.startMusic(); atualizarBotoesSom(); };
$('btnEfeitos').onclick = () => { som.unlockAudio(); som.setSfx(!som.isSfxOn()); atualizarBotoesSom(); };
atualizarBotoesSom();
document.addEventListener('pointerdown', () => { som.unlockAudio(); som.startMusic(); }, { once: true });

function aplicarTema(t) {
  document.documentElement.dataset.tema = t;
  $('btnTema').textContent = t === 'escuro' ? '☀️' : '🌙';
  $('btnTema').setAttribute('aria-label', t === 'escuro' ? 'Tema claro' : 'Tema escuro');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'escuro' ? '#1b1636' : '#6c5ce7');
}
let tema = guardado.ler('cp_tema') || 'claro';
aplicarTema(tema);
$('btnTema').onclick = () => { tema = tema === 'escuro' ? 'claro' : 'escuro'; guardado.por('cp_tema', tema); aplicarTema(tema); som.sfx('tile', 4); };

// =====================================================================
// PERFIL: é o mesmo do Forma Palavras (gamertag, boneco, XP)
// =====================================================================
const PK = 'cp_perfil2';
let P = { tag: '', look: lookPadrao(), xp: 0, ach: {}, pagas: [] };
const PS = () => (net.modoLocal() ? sessionStorage : localStorage); // no teste cada aba é uma pessoa
try { P = { ...P, ...JSON.parse(PS().getItem(PK) || '{}') }; } catch {}
P.look = normalizar(P.look);
const nivel = () => nivelDe(P.xp || 0);
// grava só o que este jogo muda, sem apagar o resto do perfil (troféus etc.)
function guardarLocal() { try { PS().setItem(PK, JSON.stringify({ ...JSON.parse(PS().getItem(PK) || '{}'), ...P })); } catch {} }

async function sincronizarPerfil() {
  if (net.onlineDisponivel()) {
    try {
      await net.conectar();
      const remoto = await net.lerPerfil();
      if (remoto && remoto.tag) { P = { ...P, ...remoto, ach: { ...(P.ach || {}), ...(remoto.ach || {}) }, pagas: remoto.pagas || [] }; guardarLocal(); }
      else if (P.tag) {
        if (await net.reservarTag(P.tag)) await net.salvarPerfil({ tag: P.tag, look: P.look, xp: P.xp || 0 });
        else { P.tag = ''; guardarLocal(); }
      }
    } catch (e) { console.warn(e); erroInicio('Sem conexão com o servidor agora. Dá pra treinar sozinho.'); }
  }
  desenharInicio();
}
function desenharInicio() {
  const fixa = guardado.ler('fc_salaFixa');
  $('btnSalaFixa').hidden = !fixa;
  if (fixa) $('btnSalaFixa').textContent = `💜 Entrar na sala ${fixa}`;
  $('btnEditar').innerHTML = avatarSVG(P.look, 84);
  $('tagResumo').textContent = P.tag || 'Crie seu boneco';
  const f = faixaNivel(P.xp || 0);
  $('nivelResumo').textContent = 'Nv ' + f.n;
  $('xpBarra').style.width = Math.round(f.frac * 100) + '%';
}
async function editarBoneco() {
  const novo = await abrirEditorBoneco({
    perfil: P, pedirNome: !P.tag,
    salvar: async ({ look, tag }) => {
      if (net.conectado()) {
        if (tag && tag !== P.tag && !(await net.reservarTag(tag, P.tag))) return 'Esse gamertag já tem dono 😬 Tenta outro';
        await net.salvarPerfil(tag ? { look, tag } : { look });
      }
      return null;
    },
  });
  if (!novo) return false;
  P.look = novo.look; if (novo.tag) P.tag = novo.tag;
  guardarLocal(); desenharInicio(); erroInicio();
  if (S.modo === 'online' && S.code) net.atualizarEu(S.code, meuPublico()).catch(() => {});
  return true;
}
$('btnEditar').onclick = editarBoneco;
$('btnEditar2').onclick = editarBoneco;
async function garantirTag() { return P.tag ? true : !!(await editarBoneco()) && !!P.tag; }
const meuPublico = () => ({ name: P.tag, look: P.look, lvl: nivel() });

// XP: 3 por conta + 10 por jogar + 25 por vencer (vale pro boneco em todos os jogos)
function darXP(chave, contas, venceu, nJog) {
  P.pagas = P.pagas || [];
  if (PREVIA || P.pagas.includes(chave)) return null;
  const antes = { nivel: nivel(), ach: { ...P.ach } };
  const ganho = contas * 3 + 10 + (venceu && nJog > 1 ? 25 : 0);
  P.xp = (P.xp || 0) + ganho;
  P.pagas = [...P.pagas, chave].slice(-30);
  guardarLocal();
  if (net.conectado()) net.salvarPerfil({ xp: P.xp, pagas: P.pagas }).catch(() => {});
  const depois = { nivel: nivel(), ach: P.ach };
  return { ganho, subiu: depois.nivel > antes.nivel, nivel: depois.nivel, novos: itensNovos(antes, depois) };
}

// =====================================================================
// INÍCIO / SALAS
// =====================================================================
$('codigo').oninput = () => { $('codigo').value = $('codigo').value.toUpperCase().replace(/[^A-Z]/g, ''); };
$('codigo').onkeydown = e => { if (e.key === 'Enter') $('btnEntrar').click(); };
if (params.get('sala')) $('codigo').value = params.get('sala').toUpperCase().slice(0, 4);

async function comBotao(b, fn, erro) {
  if (!(await garantirTag())) return;
  erroInicio(); b.disabled = true;
  try { await fn(); } catch (e) { console.warn(e); erroInicio(/permission/i.test(e.message || '') ? 'O banco ainda não liberou este jogo (faltam as regras do Firebase).' : erro + (e.message || e)); }
  b.disabled = false;
}
$('btnCriar').onclick = () => comBotao($('btnCriar'), async () => { await net.conectar(); await entrarNaSala(await net.criarSala()); }, 'Não deu pra criar a sala: ');
$('btnEntrar').onclick = () => comBotao($('btnEntrar'), async () => {
  const code = $('codigo').value.trim().toUpperCase();
  if (code.length !== 4) { erroInicio('O código tem 4 letras'); return; }
  await net.conectar();
  if (net.SALAS_FIXAS.includes(code)) { await net.abrirSalaFixa(code); await entrarNaSala(code); }
  else if (!(await net.salaExiste(code))) erroInicio('Não achei essa sala 🤔');
  else await entrarNaSala(code);
}, 'Não deu pra entrar: ');
$('btnSalaFixa').onclick = () => comBotao($('btnSalaFixa'), async () => {
  const code = guardado.ler('fc_salaFixa') || 'CALU';
  await net.conectar(); await net.abrirSalaFixa(code); await entrarNaSala(code);
}, 'Não deu pra entrar: ');
$('btnSolo').onclick = () => {
  S.modo = 'solo'; S.fase = 'sala'; S.round = 0; S.players = {};
  S.meta = { host: 'eu', status: 'lobby', round: 0, alvo: Number(guardado.ler('fc_alvo')) || 10 };
  mostrar('telaSala'); desenharSala();
};

function porNaUrl(code) {
  if (PREVIA) return;
  const q = new URLSearchParams(location.search);
  if (code) q.set('sala', code); else q.delete('sala');
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
}
async function entrarNaSala(code) {
  S.modo = 'online'; S.code = code; S.round = -1; S.fase = 'sala'; S.meta = null;
  try { sessionStorage.setItem('fc_sala', code); } catch {}
  if (net.SALAS_FIXAS.includes(code)) guardado.por('fc_salaFixa', code);
  porNaUrl(code);
  $('codigoSala').textContent = code;
  mostrar('telaSala');
  S.sairSala = await net.entrar(code, meuPublico(), aoMudarSala);
  som.sfx('join');
  if (PREVIA) (await import('./robo.js')).entrarRobo(code);
}
function voltarAoInicio() {
  fx.limpar(); fecharEscolha(); liberarTela();
  try { sessionStorage.removeItem('fc_sala'); } catch {}
  if (S.sairSala) S.sairSala();
  Object.assign(S, { sairSala: null, modo: null, code: null, meta: null, players: {}, fase: 'inicio', round: -1, recap: null });
  tab.travar(true); som.setMusica('menu');
  porNaUrl(null); desenharInicio(); mostrar('telaInicio');
}
$('btnSairSala').onclick = voltarAoInicio;
$('btnSairFim').onclick = voltarAoInicio;
let sairArmado = 0;
$('btnSairJogo').onclick = () => {
  if (Date.now() - sairArmado < 2500) { voltarAoInicio(); return; }
  sairArmado = Date.now(); toast('Toque em "Sair" de novo pra sair da partida');
};

const souHost = () => S.modo !== 'online' || (S.meta && S.meta.host === net.meuId());
const jogadoresDaRodada = () => Object.entries(S.players).filter(([, p]) => p.round === S.round).map(([id, p]) => ({ id, ...p }));

let assumindo = false;
function verificarHost() { // o anfitrião saiu? o jogador online mais antigo assume
  const m = S.meta; if (!m || assumindo) return;
  const host = S.players[m.host];
  if (host && host.online) return;
  const online = Object.entries(S.players).filter(([, p]) => p.online).sort((a, b) => (a[1].joined || 0) - (b[1].joined || 0));
  if (online.length && online[0][0] === net.meuId()) {
    assumindo = true;
    net.atualizarMeta(S.code, { host: net.meuId() }).catch(() => {}).finally(() => { assumindo = false; });
  }
}
function aoMudarSala(estado) {
  S.meta = estado.meta; S.players = estado.players;
  if (!S.meta) return;
  verificarHost();
  const m = S.meta;
  if (m.status === 'playing' && m.round !== S.round) {
    if (net.agora() < m.startAt + m.dur * 1000 - 3000) { iniciarRodada(m); return; }
    S.round = m.round; // chegou com a partida no fim: espera a próxima
  }
  if (m.status === 'lobby' && S.fase !== 'sala') { S.fase = 'sala'; fx.limpar(); fecharEscolha(); som.setMusica('menu'); mostrar('telaSala'); }
  if (S.fase === 'sala') desenharSala();
  if (S.fase === 'jogando' || S.fase === 'contagem') { desenharPlacarVivo(); verPoder(); verAtaques(); }
  if (S.fase === 'recap' || S.fase === 'fim') verReacoes();
  if (S.fase === 'fim') desenharFim();
}
// muda a sala (ou só aqui, no treino)
function mudarMeta(dados) {
  if (S.modo === 'online') return net.atualizarMeta(S.code, dados).catch(() => toast('Conexão fraca… tenta de novo'));
  Object.assign(S.meta, dados); if (S.fase === 'sala') desenharSala();
}

let qtdAntes = 0;
function desenharSala() {
  const online = S.modo === 'online', host = souHost();
  $('cartaoCodigo').hidden = $('cartaoJogadores').hidden = $('linhaAtrapalhar').hidden = !online;
  if (online) {
    const fixa = net.SALAS_FIXAS.includes(S.code);
    const lista = Object.entries(S.players).filter(([id, p]) => !fixa || p.online || id === net.meuId()).sort((a, b) => (a[1].joined || 0) - (b[1].joined || 0));
    $('listaJog').innerHTML = lista.map(([id, p]) => `
      <li class="${p.online ? '' : 'fora'}">
        ${avatarSVG(p.look, 44)}<span class="nome-jog">${esc(p.name)}</span><small class="nv">Nv ${Number(p.lvl) || 1}</small>
        ${id === S.meta.host ? '<span class="tag">👑 anfitrião</span>' : id === net.meuId() ? '<span class="tag">você</span>' : ''}
      </li>`).join('');
    const on = lista.filter(([, p]) => p.online).length;
    $('qtdJog').textContent = `(${on})`;
    if (on > qtdAntes && qtdAntes) som.sfx('join');
    qtdAntes = on;
  }
  desenharAlvo(S.meta.alvo ?? 10);
  $('rangeAlvo').disabled = $('btnMenos').disabled = $('btnMais').disabled = $('btnSorte').disabled = !host;
  $('alvoControles').hidden = !host;
  $('alvoQuem').textContent = host ? 'Escolha o número da partida' : 'O anfitrião escolhe o número';
  $('chkAtrapalhar').checked = !!S.meta.atrapalhar;
  $('chkAtrapalhar').disabled = !host;
  $('btnComecar').hidden = !host;
  $('esperando').hidden = host;
}
function desenharAlvo(n) {
  $('alvoGrande').textContent = n;
  $('alvoDif').textContent = dificuldade(n);
  if (document.activeElement !== $('rangeAlvo') || !souHost()) $('rangeAlvo').value = n;
  document.querySelectorAll('#alvoAtalhos .atalho[data-v]').forEach(b => b.classList.toggle('on', +b.dataset.v === n));
}
function escolherAlvo(n) {
  if (!souHost()) return;
  n = Math.max(1, Math.min(MAX_ALVO, Math.round(n) || 10));
  $('rangeAlvo').value = n; desenharAlvo(n);
  guardado.por('fc_alvo', n); som.sfx('tile', n % 12); mudarMeta({ alvo: n });
}
$('btnMenos').onclick = () => escolherAlvo((S.meta.alvo ?? 10) - 1);
$('btnMais').onclick = () => escolherAlvo((S.meta.alvo ?? 10) + 1);
$('rangeAlvo').oninput = () => desenharAlvo(+$('rangeAlvo').value);
$('rangeAlvo').onchange = () => escolherAlvo(+$('rangeAlvo').value);
$('alvoAtalhos').onclick = e => {
  const b = e.target.closest('.atalho'); if (!b) return;
  escolherAlvo(b.dataset.v ? +b.dataset.v : 1 + Math.floor(Math.random() * 50));
};
$('chkAtrapalhar').onchange = () => { if (souHost()) mudarMeta({ atrapalhar: $('chkAtrapalhar').checked }); };

$('btnCompartilhar').onclick = async () => {
  const url = location.origin + location.pathname + '?sala=' + S.code;
  if (PREVIA) { toast('Na prévia não dá pra chamar ninguém: aqui você joga contra o robô 🤖', 3200); return; }
  try {
    if (!navigator.share) throw new Error('sem share');
    await navigator.share({ title: 'Fecha Conta', text: `Bora jogar Fecha Conta! Sala ${S.code}`, url });
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    try { await navigator.clipboard.writeText(url); toast('Link copiado! Manda pra galera 📲'); }
    catch { toast('Mande este link: ' + url, 5000); }
  }
};

function comecar() {
  if (!souHost()) return;
  const alvo = S.meta.alvo ?? 10;
  const partida = { status: 'playing', alvo, contas: sortearContas(alvo), round: (S.meta.round || 0) + 1, startAt: agora() + 4200, dur: DURACAO, recap: null, poder: null, atrapalhar: !!S.meta.atrapalhar };
  if (S.modo === 'online') mudarMeta(partida);
  else { S.ctlSolo = {}; Object.assign(S.meta, partida); iniciarRodada(S.meta); }
}
$('btnComecar').onclick = comecar;
$('btnDeNovo').onclick = comecar;
$('btnConfigSala').onclick = () => {
  if (!souHost()) return;
  if (S.modo === 'online') mudarMeta({ status: 'lobby' });
  else { S.fase = 'sala'; mostrar('telaSala'); desenharSala(); }
};

// =====================================================================
// PARTIDA
// =====================================================================
let bolhaT;
function limparBolha() { clearTimeout(bolhaT); const b = $('bolha'); b.className = 'bolha'; b.textContent = ''; }
function bolha(texto, tipo, ms = 1100) {
  const b = $('bolha'); clearTimeout(bolhaT);
  b.className = 'bolha'; void b.offsetWidth; b.className = 'bolha ' + tipo; b.textContent = texto;
  if (ms) bolhaT = setTimeout(limparBolha, ms);
}
const tab = criarPainel($('tabuleiro'), {
  onToque: t => som.sfx(t === 'troca' ? 'repeat' : 'tile', { num: 1, sinal: 5, apaga: 0 }[t] ?? 2),
  onAviso: txt => bolha(txt, 'guia', 2200),
  onMudar: m => {
    if (m.ok) return;
    if (!m.cheia) { limparBolha(); return; }
    // deu outro número: mostra quanto deu (fica na tela até mudar) e balança
    bolha(`deu ${tab.escondido() ? '?' : m.valor}`, 'erro', 0); som.sfx('bad'); tab.tremer();
  },
  onResolver: resolveu,
  onPular: pular,
});
const fx = criarEfeitos(document.querySelector('.tabuleiro-wrap'), tab);

async function iniciarRodada(m) {
  S.round = m.round; // já marca, pra não iniciar duas vezes enquanto lê o banco
  let salvo = null, espectador = false;
  if (S.modo === 'online') {
    salvo = await net.lerEu(S.code).catch(() => null);
    const voltou = salvo && salvo.round === m.round; // recarregou a página no meio da partida
    if (!voltou) { espectador = net.agora() - m.startAt > TOLERANCIA_ENTRADA; salvo = null; }
  }
  Object.assign(S, {
    lista: String(m.contas || '').split(',').filter(Boolean), alvo: m.alvo, startAt: m.startAt, dur: m.dur || DURACAO,
    feitas: new Map(), fase: 'contagem', ultimaContagem: null, recap: null, passoAtual: -1, ganhos: null, espectador,
    atrapalhar: !!m.atrapalhar, ataquesVistos: new Set(), poderVisto: null, concedido: null,
  });
  fx.limpar(); fecharEscolha(); limparBolha();
  $('achadas').innerHTML = '';
  if (salvo) {
    Object.entries(lerContas(salvo)).forEach(([i, c]) => { S.feitas.set(+i, c); porChip(c.expr); });
    net.atualizarEu(S.code, { ...meuPublico(), online: true }).catch(() => {});
    toast('Você voltou pra partida! Suas contas estão salvas 👍');
  } else if (S.modo === 'online' && !espectador) {
    net.atualizarEu(S.code, { ...meuPublico(), round: S.round, score: 0, count: 0, contas: null, puladas: null, ataque: null, online: true }).catch(() => {});
  }
  // puladas vão pro fim da fila (recarregar a página não devolve os pulos)
  S.puladas = salvo ? String(salvo.puladas || '').split(',').filter(Boolean).map(Number).filter(i => S.lista[i]) : [];
  const resta = S.lista.map((_, i) => i).filter(i => !S.feitas.has(i));
  S.fila = [...resta.filter(i => !S.puladas.includes(i)), ...new Set(S.puladas.filter(i => resta.includes(i)))];
  tab.setPulos(MAX_PULOS - S.puladas.length);
  tab.setAlvo(S.alvo); tab.travar(true); tab.setConta('0000'); $('tabuleiro').classList.add('coberto');
  atualizarMeu();
  $('telaJogo').classList.toggle('assistindo', espectador);
  $('avisoEspectador').hidden = !espectador;
  $('contagem').hidden = false; $('contagem').textContent = '3';
  mostrar('telaJogo'); desenharPlacarVivo();
  som.setMusica('partida'); pedirTelaAcesa();
}
function atualizarMeu() { $('meusPontos').textContent = S.feitas.size; $('qtdAchadas').textContent = S.feitas.size; $('txtAchadas').textContent = S.feitas.size === 1 ? 'conta fechada' : 'contas fechadas'; }
function porChip(expr) {
  const c = document.createElement('span'); c.className = 'palavra conta'; c.textContent = bonita(expr); $('achadas').prepend(c);
}
function mostrarConta() {
  S.contaDesde = agora(); limparBolha();
  if (S.fila.length) tab.setConta(S.lista[S.fila[0]]);
  else { tab.travar(true); bolha('Você zerou as contas! 🤯', 'ok', 0); }
}
let proximaT = 0;
function resolveu(expr) {
  if (S.fase !== 'jogando') return;
  const i = S.fila.shift(), ms = Math.max(300, Math.round(agora() - S.contaDesde));
  S.feitas.set(i, { expr, ms });
  bolha(`Fechou! = ${S.alvo}`, 'ok', 900); tab.comemorar();
  som.sfx(expr.includes('(') ? 'big' : 'good', 2);
  if (navigator.vibrate) navigator.vibrate(expr.includes('(') ? [20, 40, 30] : 15);
  porChip(expr); atualizarMeu();
  if (S.modo === 'online') net.marcarConta(S.code, i, expr, ms, S.feitas.size).catch(() => toast('Conexão fraca… tentando de novo'));
  desenharPlacarVivo();
  clearTimeout(proximaT); const r = S.round;
  proximaT = setTimeout(() => { if (S.fase === 'jogando' && S.round === r) mostrarConta(); }, 650);
}
function pular() { // vai pro fim da fila e volta depois que as outras acabarem
  if (S.fase !== 'jogando' || S.fila.length < 2) return;
  if (S.puladas.length >= MAX_PULOS) { bolha('Acabaram os pulos! 💪', 'guia', 2200); som.sfx('bad'); return; }
  const i = S.fila.shift(); S.fila.push(i); S.puladas.push(i);
  tab.setPulos(MAX_PULOS - S.puladas.length);
  if (S.modo === 'online') net.atualizarEu(S.code, { puladas: S.puladas.join(',') }).catch(() => {});
  som.sfx('whoosh'); mostrarConta();
}

function desenharPlacarVivo() {
  const el = $('placarVivo');
  if (S.modo !== 'online') { el.innerHTML = ''; return; }
  const js = jogadoresDaRodada().map(p => (p.id === net.meuId() ? { ...p, count: S.feitas.size } : p)).sort((a, b) => (b.count || 0) - (a.count || 0));
  el.innerHTML = js.map(p => `<span class="chip-jog ${p.id === net.meuId() ? 'eu' : ''}">${avatarSVG(p.look, 28)}${esc(p.name)} <b>${Number(p.count) || 0}</b></span>`).join('');
}

// =====================================================================
// ATRAPALHAR: a partir de 1/3 da partida (1:00 de 3:00), a cada 1/6 (30 s),
// quem está com menos contas ganha um poder pra usar em alguém (igual ao Forma Palavras)
// =====================================================================
const JANELA_ESCOLHA = 9000;
function concederPoder(t) {
  const dur = S.dur * 1000, el = t - S.startAt, ini = dur / 3, passo = dur / 6;
  if (el < ini || el > dur - passo / 2) return;
  const k = Math.floor((el - ini) / passo), p = S.meta && S.meta.poder;
  if ((p && p.round === S.round && p.k >= k) || S.concedido === S.round + ':' + k) return;
  const js = jogadoresDaRodada().filter(j => j.online);
  if (js.length < 2) return;
  S.concedido = S.round + ':' + k;
  const menor = Math.min(...js.map(j => j.count || 0)), ultimos = js.filter(j => (j.count || 0) === menor);
  const quem = ultimos[Math.floor(Math.random() * ultimos.length)], tipo = TIPOS[Math.floor(Math.random() * TIPOS.length)];
  net.atualizarMeta(S.code, { poder: { round: S.round, k, para: quem.id, tipo, ate: t + JANELA_ESCOLHA } }).catch(() => {});
}
function verPoder() { // eu ganhei um poder? mostra a escolha de quem atrapalhar
  const p = S.meta && S.meta.poder;
  if (!p || p.round !== S.round || S.fase !== 'jogando' || p.para !== net.meuId() || !PODERES[p.tipo]) return;
  const id = p.round + ':' + p.k;
  if (S.poderVisto === id || net.agora() > p.ate) return;
  S.poderVisto = id; abrirEscolha(p);
}
function abrirEscolha(p) {
  const po = PODERES[p.tipo];
  S.escolha = p;
  $('poderIcone').textContent = po.icone; $('poderNome').textContent = po.nome; $('poderDesc').textContent = po.desc;
  const alvos = jogadoresDaRodada().filter(j => j.id !== net.meuId() && j.online).sort((a, b) => (b.count || 0) - (a.count || 0));
  $('poderAlvos').innerHTML = alvos.map(j => `<button class="alvo" data-id="${esc(j.id)}">${avatarSVG(j.look, 38)}<div><span>${esc(j.name)}</span><small>${plural(Number(j.count) || 0)}</small></div></button>`).join('');
  $('poderSheet').hidden = false;
  som.sfx('poder');
  if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
}
function fecharEscolha() { S.escolha = null; $('poderSheet').hidden = true; }
$('poderAlvos').onclick = e => {
  const b = e.target.closest('.alvo'), p = S.escolha;
  if (!b || !p) return;
  const alvo = b.dataset.id, nome = S.players[alvo]?.name || '';
  fecharEscolha();
  net.atualizarEu(S.code, { ataque: { round: p.round, k: p.k, para: alvo, tipo: p.tipo, em: net.agora() } }).catch(() => {});
  toast(`${PODERES[p.tipo].icone} Você atrapalhou ${nome}! 😈`);
};
function verAtaques() { // alguém usou um poder: se foi em mim, aplica; senão, só avisa
  const m = S.meta && S.meta.poder;
  for (const [id, pl] of Object.entries(S.players)) {
    const a = pl.ataque;
    if (!a || a.round !== S.round || !PODERES[a.tipo]) continue;
    const chave = id + ':' + a.round + ':' + a.k;
    if (S.ataquesVistos.has(chave)) continue;
    S.ataquesVistos.add(chave);
    if (!m || m.para !== id || m.k !== a.k || net.agora() - a.em > 12000) continue; // só vale quem ganhou o poder
    if (a.para === net.meuId()) receberPoder(a.tipo, pl.name);
    else if (id !== net.meuId()) toast(`${PODERES[a.tipo].icone} ${pl.name} atrapalhou ${S.players[a.para]?.name || 'alguém'}!`);
  }
}
function receberPoder(tipo, quem) {
  if (S.fase !== 'jogando' || S.espectador) return;
  bolha(`${PODERES[tipo].icone} ${quem} te atrapalhou!`, 'atacado', 2200);
  if (navigator.vibrate) navigator.vibrate([80, 50, 80]);
  fx.aplicar(tipo);
}

// ---------- relógio ----------
function tique() {
  const t = agora();
  if (S.fase === 'contagem') {
    const falta = Math.ceil((S.startAt - t) / 1000);
    if (falta > 0) {
      if (falta !== S.ultimaContagem) {
        S.ultimaContagem = falta;
        const c = $('contagem'); c.textContent = Math.min(falta, 3); c.classList.remove('vai'); void c.offsetWidth; c.classList.add('vai');
        if (falta <= 3) som.sfx('count', 0);
      }
      return;
    }
    S.fase = 'jogando';
    const c = $('contagem'); c.textContent = 'JÁ!'; som.sfx('count', 1);
    setTimeout(() => { c.hidden = true; }, 500);
    if (!S.espectador) { $('tabuleiro').classList.remove('coberto'); tab.travar(false); mostrarConta(); }
  }
  if (S.fase === 'jogando') {
    const resta = Math.max(0, S.startAt + S.dur * 1000 - t), seg = Math.ceil(resta / 1000);
    $('barraTempo').style.transform = `scaleX(${resta / (S.dur * 1000)})`;
    const mostra = fx.relogio(seg); // o "Relógio maluco" só muda o que aparece
    $('txtTempo').textContent = `${Math.floor(mostra / 60)}:${String(mostra % 60).padStart(2, '0')}`;
    const acabando = mostra <= 10;
    $('barraTempo').parentElement.classList.toggle('acabando', acabando);
    som.sincronizarPartida((t - S.startAt) / 1000);
    if (seg <= 45) som.setUrgencia(seg <= 10 ? 1.18 : 1.08);
    if (acabando && mostra !== S.ultimaContagem && mostra > 0) { S.ultimaContagem = mostra; som.sfx('tick'); }
    if (resta <= 0) acabouTempo();
    else if (S.modo === 'online' && S.atrapalhar) {
      if (souHost()) concederPoder(t);
      if (S.escolha) {
        const falta = S.escolha.ate - t;
        $('poderBarra').style.transform = `scaleX(${Math.max(0, falta / JANELA_ESCOLHA)})`;
        if (falta <= 0) { fecharEscolha(); toast('⌛ O poder passou…'); }
      }
    }
  }
  if (S.fase === 'espera' && t >= S.recapIni) comecarRecap();
  if (S.fase === 'recap') rodarRecap(t);
}
setInterval(tique, 50); // (e não requestAnimationFrame) pra andar mesmo com a aba em segundo plano

function acabouTempo() {
  S.fase = 'espera';
  fx.limpar(); fecharEscolha(); tab.travar(true);
  som.sfx('end'); som.setMusica('recap'); liberarTela();
  $('contagem').hidden = false; $('contagem').textContent = '⏰';
  S.recapIni = S.startAt + S.dur * 1000 + (S.modo === 'online' ? GRACA_RECAP : 1200);
  if (S.modo === 'online' && souHost()) net.atualizarMeta(S.code, { status: 'ended' }).catch(() => {});
}

// =====================================================================
// RECAPITULAÇÃO (todo mundo vê junto; o anfitrião pausa e acelera)
// =====================================================================
// Só entra conta certa DESTA partida (usa os 4 números daquela conta e dá o número escolhido)
function lerContas(p) {
  const out = {};
  for (const [k, v] of Object.entries(p.contas || {})) {
    const i = +k.slice(1), [expr, ms] = String(v).split('|');
    if (S.lista[i] && confere(expr, S.lista[i], S.alvo)) out[i] = { expr, ms: Math.max(300, +ms || 0) };
  }
  return out;
}
function dadosDaRodada() {
  const minhas = Object.fromEntries(S.feitas);
  if (S.modo !== 'online') return [{ id: 'eu', name: P.tag || 'Você', look: P.look, contas: minhas }];
  const js = jogadoresDaRodada().map(p => ({ id: p.id, name: p.name, look: p.look, contas: lerContas(p) }));
  const eu = js.find(p => p.id === net.meuId());
  if (eu) eu.contas = { ...eu.contas, ...minhas };
  else if (!S.espectador) js.push({ id: net.meuId(), name: P.tag, look: P.look, contas: minhas });
  return js.sort((a, b) => a.id.localeCompare(b.id));
}
const segundos = ms => (ms < 10000 ? (ms / 1000).toFixed(1).replace('.', ',') : Math.round(ms / 1000)) + ' s';

// Gritinhos: iguais em todos os celulares (dependem só da conta)
const GRITOS = {
  raio: ['Que raio! ⚡', 'Nem piscou!', 'Voou!', 'Calculadora humana!'],
  gemeas: ['Pensaram igual! 👯', 'Mesma cabeça!', 'Copiou? 👀'],
  chique: ['Chique!', 'Que elegância!', 'Aula de matemática!', 'Com parênteses e tudo!'],
  suada: ['Ufa!', 'Saiu suada!', 'Antes tarde…', 'Fumaça na cabeça!'],
};
function grito(p) {
  const r = Math.min(...p.l.map(x => x.ms)), um = p.l[0];
  const tipo = r < 4000 ? 'raio' : p.l.length > 1 && p.l.every(x => x.expr === um.expr) ? 'gemeas' : p.l.some(x => x.expr.includes('(')) ? 'chique' : r > 25000 ? 'suada' : null;
  if (!tipo) return '';
  const g = GRITOS[tipo][(p.i * 7 + r) % GRITOS[tipo].length];
  return `<span class="grito ${{ raio: 'g8', gemeas: 'g7', chique: 'g6', suada: 'g5' }[tipo]}">${g}</span>`;
}
const pecasHTML = numeros => `<div class="mini-nums" aria-label="Números ${esc([...numeros].join(', '))}">${[...numeros].map((n, i) => `<span class="mn c${i}" style="--d:${i * 70}ms">${esc(n)}</span>`).join('')}<em>= ${S.alvo}</em></div>`;

function montarPlacarRecap() {
  const js = Object.values(S.recapJog).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  $('recapPlacar').innerHTML = js.map(j => `<span class="pl-jog" data-id="${esc(j.id)}"><span class="pl-av">${avatarSVG(j.look, 34)}</span><span class="pl-nome">${esc(j.name)}</span></span>`).join('');
}
// "+1" sai da linha de quem resolveu e voa até o bonequinho (sem mostrar o total, pra não entregar o vencedor)
function voarPontos(p) {
  const real = p.dur / velRecap(), atraso = Math.min(750, real * 0.35), dur = Math.min(650, real * 0.4), passo = S.passoAtual;
  setTimeout(() => {
    if (S.passoAtual !== passo || S.fase !== 'recap') return;
    p.quem.forEach((id, k) => {
      const origem = document.querySelector(`#recapPalco .resposta[data-id="${CSS.escape(id)}"] .mais1`);
      const alvo = document.querySelector(`#recapPlacar .pl-jog[data-id="${CSS.escape(id)}"]`);
      if (!origem || !alvo) return;
      const o = origem.getBoundingClientRect(), a = alvo.querySelector('.pl-av').getBoundingClientRect();
      const ox = o.left + o.width / 2, oy = o.top + o.height / 2, dx = a.left + a.width / 2 - ox, dy = a.top + a.height / 2 - oy;
      origem.classList.add('foi');
      const v = document.createElement('div');
      v.className = 'voo-pontos' + (p.excl ? ' excl' : ''); v.textContent = '+1'; v.style.left = ox + 'px'; v.style.top = oy + 'px';
      document.body.appendChild(v);
      const fim = () => { v.remove(); if (S.passoAtual === passo) { alvo.classList.remove('pulou'); void alvo.offsetWidth; alvo.classList.add('pulou'); som.sfx('moeda', k); } };
      if (!v.animate) { fim(); return; }
      v.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.45}px), calc(-50% + ${dy * 0.45 - 30}px)) scale(1.35)`, opacity: 1, offset: 0.4 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.45)`, opacity: 0.7 },
      ], { duration: dur, easing: 'ease-in', delay: k * 90 }).onfinish = fim;
    });
  }, atraso);
}

function comecarRecap() {
  const js = dadosDaRodada();
  S.recapJog = Object.fromEntries(js.map(j => [j.id, j]));
  S.recap = montarRecap(js, S.lista, n => solucaoSimples(n, S.alvo));
  S.passoAtual = -1; S.fase = 'recap';
  montarReacoes(); montarPlacarRecap();
  const eu = meuId(), chave = `fc:${S.code || 'solo'}:${S.round}:${S.startAt}`;
  S.ganhos = S.espectador || !S.recapJog[eu] ? null : darXP(chave, S.recap.final[eu] || 0, S.recap.vencedores.includes(eu), js.length);
  mostrar('telaRecap');
}
// tempo = base + (agora − ancora) × vel, ou "base" parado se pausado
const ctlRecap = () => (S.modo === 'online' ? (S.meta && S.meta.recap) || {} : S.ctlSolo);
function tempoRecap(t, c = ctlRecap()) {
  if (c.ancora == null) return t - S.recapIni;
  return c.pausado ? c.base : c.base + (t - c.ancora) * (c.vel || 1);
}
const velRecap = (c = ctlRecap()) => c.vel || 1;
function mudarCtl(fn) {
  const t = agora(), c = ctlRecap();
  const novo = { base: tempoRecap(t, c), ancora: t, vel: c.vel || 1, pausado: !!c.pausado };
  fn(novo);
  if (S.modo === 'online') net.atualizarMeta(S.code, { recap: novo }).catch(() => {}); else S.ctlSolo = novo;
}
function rodarRecap(t) {
  const c = ctlRecap(), ms = tempoRecap(t, c), host = souHost(), vel = velRecap(c);
  $('btnPausa').textContent = c.pausado ? '▶ Continuar' : '⏸ Pausar';
  $('btnRapido').textContent = vel === 1 ? '⏩ Acelerar' : `⏩ ${vel}x`;
  $('btnRapido').classList.toggle('ligado', vel > 1);
  $('recapCtl').hidden = !host;
  $('btnPular').hidden = ms >= S.recap.inicioRanking;
  $('recapAviso').textContent = host ? '' : c.pausado ? '⏸ Pausado pelo anfitrião' : vel > 1 ? `⏩ Passando em ${vel}x` : '';
  if (ms >= S.recap.total) { irProFim(); return; }
  const i = passoEm(S.recap, ms);
  if (i >= 0 && i !== S.passoAtual) { S.passoAtual = i; desenharPasso(S.recap.passos[i]); }
}
$('btnPausa').onclick = () => mudarCtl(c => { c.pausado = !c.pausado; });
$('btnRapido').onclick = () => mudarCtl(c => { c.vel = c.vel >= 3 ? 1 : c.vel + 1; c.pausado = false; });
$('btnPular').onclick = () => mudarCtl(c => { c.base = Math.max(c.base, S.recap.inicioRanking); c.pausado = false; });

function desenharPasso(p) {
  $('recapPlacar').hidden = p.secao === 'Ranking' || p.t === 'campeao';
  $('recapSecao').textContent = p.t === 'titulo' ? '' : (p.secao || '');
  $('recapProg').textContent = p.t === 'conta' ? `${p.n} de ${p.de}` : '';
  const jog = id => S.recapJog[id] || {};
  let html = '';
  if (p.t === 'titulo') {
    html = `<div class="rc titulo"><h2>${esc(p.h)}</h2>${p.p ? `<p>${esc(p.p)}</p>` : ''}</div>`;
    som.sfx(p.som || 'whoosh');
  } else if (p.t === 'conta') {
    html = `<div class="rc ${p.excl ? 'exclusiva' : ''}">
      ${p.excl ? '<span class="selo">⭐ SÓ UMA PESSOA FECHOU</span>' : ''}
      ${pecasHTML(p.numeros)}
      <div class="respostas">${p.l.map((x, k) => `<div class="resposta" data-id="${esc(x.id)}" style="--k:${k}">
        ${avatarSVG(jog(x.id).look, 44)}<div class="r-txt"><b>${esc(bonita(x.expr))}</b><small>${esc(jog(x.id).name)} · ${k === 0 && p.l.length > 1 ? '⚡ ' : ''}${segundos(x.ms)}</small></div><span class="mais1">+1</span></div>`).join('')}</div>
      ${grito(p)}</div>`;
    som.sfx(p.excl ? 'brilho' : 'reveal', Math.min(10, p.n));
    setTimeout(() => voarPontos(p));
  } else if (p.t === 'rapida') {
    html = `<div class="rc maior"><span class="selo">⚡ A MAIS RÁPIDA</span>
      ${pecasHTML(p.numeros)}<div class="expr-grande">${esc(bonita(p.expr))}</div>
      <span class="valor">em ${segundos(p.ms)}</span>
      <div class="quem"><div>${avatarSVG(jog(p.id).look, 64)}<span>${esc(jog(p.id).name)}</span></div></div></div>`;
    som.sfx('brilho'); confete(40);
  } else if (p.t === 'ninguem') {
    html = `<div class="rc maior"><span class="selo">😱 ${S.recap && Object.keys(S.recapJog).length > 1 ? 'NINGUÉM FECHOU ESSA' : 'ESSA ESCAPOU'}</span>
      ${pecasHTML(p.numeros)}<p class="maior-txt">E dava! Era só fazer:</p>
      <div class="expr-grande revela">${esc(bonita(p.expr || ''))}</div></div>`;
    som.sfx('brilho');
  } else if (p.t === 'rank') {
    html = `<div class="rc"><div class="lugar">${p.pos}º lugar</div><div class="boneco-pula">${avatarSVG(jog(p.id).look, 120)}</div>
      <div class="nome-grande">${esc(jog(p.id).name)}</div><div class="placar-grande">${plural(p.score)}</div></div>`;
    som.sfx('count', p.pos === 2 ? 1 : 0);
  } else if (p.t === 'suspense') {
    html = `<div class="rc titulo suspense"><div class="tambor">🥁</div><h2>${p.pos === 1 ? 'E quem venceu foi…' : `E em ${p.pos}º lugar…`}</h2></div>`;
    som.sfx('rufar');
  } else if (p.t === 'campeao') {
    const titulo = !p.varios ? 'Você fechou' : p.ids.length > 1 ? '🤝 EMPATE NO TOPO!' : '🏆 CAMPEÃO DA RODADA! 🏆';
    html = `<div class="rc campeao"><div class="lugar">${titulo}</div>
      <div class="quem vencedores">${p.ids.map(id => (p.varios ? comemoracaoHTML(jog(id).look, p.ids.length > 1 ? 96 : 140) : `<div class="boneco-pula">${avatarSVG(jog(id).look, 150)}</div>`)).join('')}</div>
      <div class="nome-grande">${p.ids.map(id => esc(jog(id).name)).join(' & ')}</div><div class="placar-grande">${plural(p.score)}</div></div>`;
    som.sfx('fanfarra'); confete(p.varios ? 160 : 90);
    if (navigator.vibrate) navigator.vibrate([60, 80, 60, 80, 200]);
  }
  $('recapPalco').innerHTML = html;
}

// ---------- reações ----------
function montarReacoes() {
  $('reacoes').innerHTML = ['👏', '❤️', '😂', '😠', '🔥', '🤓'].map(e => `<button class="reacao" data-e="${e}" aria-label="Reagir ${e}">${e}</button>`).join('');
  S.reacoesVistas = new Map();
  for (const [id, p] of Object.entries(S.players || {})) if (p.reacao) S.reacoesVistas.set(id, p.reacao.n);
}
let ultimaReacao = 0;
$('reacoes').addEventListener('click', e => {
  const b = e.target.closest('.reacao'), t = Date.now();
  if (!b || t - ultimaReacao < 200) return; // sem metralhadora de emoji
  ultimaReacao = t;
  b.classList.remove('apertou'); void b.offsetWidth; b.classList.add('apertou');
  soltarEmoji(b.dataset.e, '');
  if (S.modo === 'online') net.atualizarEu(S.code, { reacao: { e: b.dataset.e, n: t, em: net.agora() } }).catch(() => {});
});
function verReacoes() {
  if (!S.reacoesVistas) return;
  for (const [id, p] of Object.entries(S.players || {})) {
    const r = p.reacao;
    if (!r || id === net.meuId() || S.reacoesVistas.get(id) === r.n) continue;
    S.reacoesVistas.set(id, r.n);
    if (net.agora() - r.em < 3000) soltarEmoji(r.e, p.name);
  }
}
function soltarEmoji(e, nome) {
  const d = document.createElement('div'); d.className = 'emoji-voando';
  d.style.left = (12 + Math.random() * 76) + 'vw';
  d.style.setProperty('--gira', (Math.random() * 40 - 20).toFixed(0) + 'deg');
  d.innerHTML = `<span>${esc(e)}</span>${nome ? `<small>${esc(nome)}</small>` : ''}`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 1100);
}

// =====================================================================
// RESULTADO FINAL
// =====================================================================
function irProFim() { S.fase = 'fim'; som.setMusica('menu'); desenharFim(); mostrar('telaFim'); }
function desenharFim() {
  if (!S.recap) return;
  const R = S.recap, eu = meuId();
  const js = Object.values(S.recapJog).map(j => ({ ...j, score: R.final[j.id] || 0 })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'pt'));
  const varios = js.length > 1, lugar = s => 1 + new Set(js.filter(j => j.score > s).map(j => j.score)).size;
  $('podio').innerHTML = js.slice(0, 3).map((p, i) => `<div class="degrau p${i + 1}">${avatarSVG(p.look, 60)}
    <span class="nome">${['🥇', '🥈', '🥉'][lugar(p.score) - 1]} ${esc(p.name)}</span><div class="bloco">${p.score}</div></div>`).join('');
  const g = S.ganhos;
  $('ganhos').hidden = !g;
  if (g) {
    const f = faixaNivel(P.xp || 0);
    $('ganhos').innerHTML = `<div class="xp-ganho">+${g.ganho} XP</div>
      <div class="nivel-linha"><span class="nivel">Nv ${f.n}</span><div class="xp"><div style="width:${Math.round(f.frac * 100)}%"></div></div></div>
      ${g.subiu ? `<div class="desbloqueio">🎉 Subiu pro nível ${g.nivel}!</div>` : ''}
      ${g.novos.length ? `<div>Desbloqueou: <b>${g.novos.map(esc).join(', ')}</b></div>` : ''}`;
  }
  const abertos = new Set([...$('ranking').querySelectorAll('details[open]')].map(d => d.dataset.id));
  const chave = S.round + ':' + S.startAt, primeira = S.fimDesenhado !== chave; S.fimDesenhado = chave;
  $('ranking').innerHTML = (varios ? '<p class="legenda">⭐ amarelo = só essa pessoa fechou</p>' : '') + js.map(p => {
    const is = Object.keys(p.contas).map(Number).sort((a, b) => a - b);
    return `<details data-id="${esc(p.id)}" ${(primeira ? p.id === eu : abertos.has(p.id)) ? 'open' : ''}>
      <summary><b>${lugar(p.score)}º</b>${avatarSVG(p.look, 34)}${esc(p.name)}<span class="pts">${plural(p.score)}</span></summary>
      <div class="achadas">${is.map(i => `<span class="palavra conta ${varios && R.quem.get(i)?.length === 1 ? 'exclusiva' : ''}">${esc(bonita(p.contas[i].expr))}</span>`).join('') || '<small>nenhuma 😅</small>'}</div></details>`;
  }).join('');
  $('cartaoEscondidas').hidden = !R.ninguem.length;
  $('escondidas').innerHTML = R.ninguem.slice(0, 12).map(i => `<span class="palavra conta">${esc(bonita(solucaoSimples(S.lista[i], S.alvo) || ''))}</span>`).join('');
  const host = souHost();
  $('btnDeNovo').hidden = $('btnConfigSala').hidden = !host;
  $('btnConfigSala').textContent = S.modo === 'online' ? '⚙️ Mudar o número ou a sala' : '🎯 Mudar o número';
  $('esperandoNovo').hidden = host;
}

// ---------- tela acesa durante a partida ----------
let wake = null;
async function pedirTelaAcesa() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
function liberarTela() { try { wake?.release(); } catch {} wake = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.fase === 'jogando') pedirTelaAcesa(); });

// ---------- começo ----------
async function voltarPraSala() { // recarregou a página numa sala, ou abriu um link de convite
  let sala = null;
  try { sala = sessionStorage.getItem('fc_sala'); } catch {}
  if (!sala || sala !== (params.get('sala') || '').toUpperCase() || !P.tag || !net.conectado()) return;
  try { if (await net.salaExiste(sala)) await entrarNaSala(sala); } catch (e) { console.warn(e); }
}
if (PREVIA) {
  $('linkHub').hidden = true; $('blocoCodigo').hidden = true; $('notaPrevia').hidden = false; $('btnCriar').textContent = '🤖 Jogar contra o robô';
  P.tag = P.tag || 'Lucas'; $('painelTeste').hidden = false;
  $('testePoderes').innerHTML = TIPOS.map(k => `<button class="mini" data-k="${k}">${PODERES[k].icone} ${PODERES[k].nome}</button>`).join('') + '<button class="mini" data-k="fim">⏭ Ir pro fim</button>';
  $('testePoderes').onclick = e => {
    const k = e.target.closest('button')?.dataset.k; if (!k || S.fase !== 'jogando') return;
    if (k === 'fim') { S.startAt = agora() - S.dur * 1000 + 3000; S.atrapalhar = false; } else { fx.limpar(); receberPoder(k, 'O teste'); scrollTo({ top: 0, behavior: 'smooth' }); }
  };
}
if (!PREVIA && !net.modoLocal() && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
desenharInicio();
sincronizarPerfil().then(voltarPraSala);
// animação do título: um dedo arrasta uma letra pra cima da outra e elas trocam de lugar (é assim que se
// troca os números no jogo); depois desfaz a troca, a conta "fecha" e o número muda
const VOLTAS = [10, 7, 24, 15, 36, 8], TROCAS = [[1, 3], [5, 8], [0, 4], [6, 9]];
let volta = 0;
const espera = ms => new Promise(r => setTimeout(r, ms));
const parado = () => S.fase !== 'inicio' || document.hidden;
async function trocarLetras(a, b, volta) { // volta = desfaz: a letra que estava no lugar da outra retorna
  const dx = b.offsetLeft - a.offsetLeft, de = volta ? dx : 0, ate = volta ? 0 : dx, meio = (de + ate) / 2;
  const dedo = document.createElement('span'); dedo.className = 'lg-dedo'; dedo.textContent = '👆'; a.appendChild(dedo); a.classList.add('pega');
  const op = { duration: 900, easing: 'ease-in-out', fill: 'forwards' };
  const A = a.animate([{ transform: `translateX(${de}px)` }, { transform: `translate(${de}px, -5px) scale(1.14) rotate(-4deg)`, offset: 0.22 }, { transform: `translate(${meio}px, -9px) scale(1.14) rotate(-4deg)`, offset: 0.55 }, { transform: `translate(${ate}px, -5px) scale(1.14) rotate(-4deg)`, offset: 0.85 }, { transform: `translateX(${ate}px)` }], op);
  const B = b.animate([{ transform: `translateX(${-de}px)` }, { transform: `translateX(${-de}px)`, offset: 0.55 }, { transform: `translateX(${-ate}px)` }], op);
  await Promise.allSettled([A.finished, B.finished]);
  dedo.remove(); a.classList.remove('pega'); return [A, B];
}
(async () => {
  const logo = document.querySelector('.logo-painel'), e = $('logoNum'), letras = [...logo.querySelectorAll('.lg-p')], teclas = logo.querySelectorAll('i');
  if (!letras[0].animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (;;) {
    await espera(1300); if (parado()) continue;
    const [i, j] = TROCAS[volta % TROCAS.length], k = teclas[volta % teclas.length];
    logo.classList.remove('fechou'); e.classList.remove('gira');
    const x = await trocarLetras(letras[i], letras[j], false); await espera(650);
    const y = await trocarLetras(letras[i], letras[j], true); [...x, ...y].forEach(n => n.cancel());
    k.classList.add('aperta'); await espera(220); k.classList.remove('aperta');
    volta++; e.textContent = VOLTAS[volta % VOLTAS.length]; logo.classList.add('fechou'); e.classList.add('gira');
    await espera(700);
  }
})();

if (net.modoLocal()) Object.assign(window, { __poder: t => fx.aplicar(t), __S: S, __net: net, __tab: tab, __sol: n => solucaoSimples(n, S.alvo) });
