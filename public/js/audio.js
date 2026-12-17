// Música e efeitos feitos na hora com Web Audio (sem arquivos, sem direitos autorais).

let ctx = null, master = null, musicBus = null, sfxBus = null;
let musicOn = true, sfxOn = true;
let timer = null, nextTime = 0, step = 0, tempo = 112;

try {
  musicOn = localStorage.getItem('cp_music') !== '0';
  sfxOn = localStorage.getItem('cp_sfx') !== '0';
} catch { /* sem armazenamento */ }

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.32 : 0; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? 0.6 : 0; sfxBus.connect(master);
    // parou sozinho com a página aberta? tenta religar (no Android costuma funcionar sem toque)
    ctx.onstatechange = () => { if (ctx.state !== 'running' && !document.hidden) setTimeout(acordarAudio, 300); };
    prepararFaixa();
  }
  acordarAudio();
}

// O celular às vezes pausa o áudio do jogo (tela apagou, trocou de app, chegou notificação ou ligação).
// O Web Audio fica "suspended" (ou "interrupted" no iPhone) e tudo fica mudo até alguém religar.
// Antes só o 1º toque e o botão de música religavam; agora qualquer toque, a volta pra aba
// e o relógio da partida tentam religar sozinhos.
let ultimaTentativa = 0;
function acordarAudio() {
  if (!ctx) return;
  if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
  // a música gravada pode ter sido pausada pelo sistema enquanto devia tocar
  if (faixa && faixaTocando && faixa.paused && !faixa.ended) faixa.play().catch(() => {});
}
function acordarDeVezEmQuando() {
  const agora = performance.now();
  if (agora - ultimaTentativa < 1000) return;
  ultimaTentativa = agora;
  acordarAudio();
}
if (typeof document !== 'undefined') {
  // pointerup/touchend/keydown contam como "toque do usuário" pro navegador liberar o som
  ['pointerup', 'touchend', 'keydown'].forEach(ev =>
    document.addEventListener(ev, () => { if (ctx) acordarAudio(); }, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) acordarAudio(); });
  window.addEventListener('pageshow', () => acordarAudio());
}

// ---------- música gravada da partida ----------
// Um arquivo só (feito na Suno): calma, remix produzido e perseguição, com as transições
// e a aceleração (1,08× nos 45 s finais) já gravadas. O jogo só toca sincronizado com o relógio
// da partida. Enquanto o arquivo não chegou, toca a música de sintetizador no lugar.
const ARQ_PARTIDA = globalThis.__PREVIA ? '' : '/forma-palavras/musica/partida.m4a';
const VOL_FAIXA = 1.6; // o arquivo é mais baixo que o sintetizador; equilibra
let faixa = null, faixaGanho = null, faixaTocando = false, ultimoAjuste = 0;
function prepararFaixa() {
  // criado durante um toque na tela: o iPhone só deixa tocar áudio assim
  if (faixa || !ARQ_PARTIDA || typeof Audio === 'undefined') return;
  try {
    faixa = new Audio(ARQ_PARTIDA);
    faixa.preload = 'auto';
    const no = ctx.createMediaElementSource(faixa);
    faixaGanho = ctx.createGain(); faixaGanho.gain.value = 0;
    no.connect(faixaGanho); faixaGanho.connect(musicBus);
    faixa.play().then(() => { if (!faixaTocando) faixa.pause(); }).catch(() => {});
  } catch { faixa = null; }
}
const faixaPronta = () => faixa && faixa.readyState >= 3 && !faixa.error;
// Chamado a cada instante da partida com os segundos desde o "JÁ!"
export function sincronizarPartida(seg) {
  if (ctx && (ctx.state !== 'running' || faixaTocando && faixa?.paused)) acordarDeVezEmQuando();
  if (!faixa || !ctx || musica !== MUSICAS.partida && musica !== SILENCIO) return;
  if (!faixaTocando) {
    if (!faixaPronta() || seg >= faixa.duration - 1) return; // ainda baixando: segue o sintetizador
    faixaTocando = true; ultimoAjuste = performance.now();
    faixa.currentTime = Math.max(0, seg);
    faixa.play().catch(() => { faixaTocando = false; });
    faixaGanho.gain.cancelScheduledValues(ctx.currentTime);
    faixaGanho.gain.setTargetAtTime(VOL_FAIXA, ctx.currentTime, seg < 1 ? 0.02 : 0.4);
    musica = SILENCIO; // cala o sintetizador
  } else if (!faixa.paused && !faixa.seeking && faixa.readyState >= 3 && performance.now() - ultimoAjuste > 3000
    && Math.abs(faixa.currentTime - seg) > 0.6) {
    ultimoAjuste = performance.now();
    faixa.currentTime = seg; // escorregou (aba em segundo plano, travada): volta pro lugar
  }
}
function pararFaixa() {
  if (!faixa || !faixaTocando) return;
  faixaTocando = false;
  faixaGanho.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  setTimeout(() => { if (!faixaTocando) faixa.pause(); }, 1500);
}

export function isMusicOn() { return musicOn; }
export function isSfxOn() { return sfxOn; }
export function setMusic(on) {
  musicOn = on;
  try { localStorage.setItem('cp_music', on ? '1' : '0'); } catch {}
  if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.1);
}
export function setSfx(on) {
  sfxOn = on;
  try { localStorage.setItem('cp_sfx', on ? '1' : '0'); } catch {}
  if (sfxBus) sfxBus.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, 0.05);
}

const hz = m => 440 * Math.pow(2, (m - 69) / 12);

function note(bus, midi, t, dur, { type = 'triangle', vol = 0.3, attack = 0.01, cutoff = 0, glide = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(hz(midi), t);
  if (glide) o.frequency.exponentialRampToValueAtTime(hz(midi + glide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let last = o;
  if (cutoff) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    o.connect(f); last = f;
  }
  last.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
}

let noiseBuf = null;
function hat(t, vol = 0.05) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  s.connect(f); f.connect(g); g.connect(musicBus); s.start(t);
}

// Três músicas: menu (alegre), partida (mais agitada) e recapitulação (calminha).
// Cada acorde dura 8 colcheias; a melodia tem 64 colcheias; -1 = pausa.
const MUSICAS = {
  menu: {
    bpm: 112,
    acordes: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], // C Am F G
    baixo: [36, 33, 29, 31],
    melodia: [
      72, -1, 76, 79, 76, -1, 74, 72,  72, -1, 69, 72, 74, -1, 72, -1,
      69, -1, 72, 74, 77, -1, 76, 74,  74, -1, 71, 74, 79, 77, 76, 74,
      72, 74, 76, -1, 79, -1, 81, 79,  76, -1, 72, -1, 74, 76, 72, -1,
      77, -1, 76, 74, 72, -1, 69, -1,  71, -1, 74, -1, 79, -1, -1, -1,
    ],
    tocar(t, s, bar, spb) {
      const ch = this.acordes[bar], B = this.baixo[bar];
      if (s % 8 === 0) note(musicBus, B, t, spb * 3.5, { type: 'triangle', vol: 0.45 });
      if (s % 8 === 4) note(musicBus, B + 7, t, spb * 1.8, { type: 'triangle', vol: 0.3 });
      if (s % 4 === 2) ch.forEach(m => note(musicBus, m, t, spb * 1.2, { type: 'sine', vol: 0.08 }));
      const m = this.melodia[s];
      if (m > 0) note(musicBus, m, t, spb * 1.6, { type: 'square', vol: 0.05, cutoff: 2200 });
      if (s % 2 === 1) hat(t, 0.03);
      if (s % 8 === 0 || s % 8 === 6) hat(t, 0.05);
    },
  },
  partida: {
    bpm: 128,
    acordes: [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]], // Am F C G
    baixo: [33, 29, 36, 31],
    melodia: [
      76, -1, 76, 79, 81, -1, 79, 76,  77, -1, 76, 72, 74, -1, 72, -1,
      72, -1, 76, 79, 84, -1, 79, 76,  79, -1, 74, 79, 83, -1, 81, 79,
      81, 79, 76, -1, 81, -1, 84, 81,  77, -1, 81, -1, 77, 76, 72, -1,
      76, -1, 79, -1, 84, -1, 79, 76,  74, -1, 79, -1, 71, 74, -1, -1,
    ],
    tocar(t, s, bar, spb) {
      const ch = this.acordes[bar], B = this.baixo[bar];
      note(musicBus, B + (s % 2 ? 12 : 0), t, spb * 0.8, { type: 'triangle', vol: s % 2 ? 0.25 : 0.4 });
      if (s % 4 === 0) note(musicBus, 36, t, 0.12, { type: 'sine', vol: 0.5, glide: -12 }); // bumbo
      if (s % 4 === 2) ch.forEach(m => note(musicBus, m + 12, t, spb * 0.7, { type: 'square', vol: 0.025, cutoff: 1800 }));
      const m = this.melodia[s];
      if (m > 0) note(musicBus, m, t, spb * 1.3, { type: 'square', vol: 0.05, cutoff: 3000 });
      hat(t, s % 2 ? 0.045 : 0.025);
    },
  },
  recap: {
    bpm: 92,
    acordes: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], // F7M Em7 Dm7 C7M
    baixo: [29, 28, 26, 24],
    melodia: [
      76, -1, -1, -1, 77, -1, 76, 72,  74, -1, -1, -1, -1, -1, 71, 72,
      74, -1, 77, -1, 76, -1, 74, 72,  71, -1, 72, -1, -1, -1, -1, -1,
      81, -1, -1, 79, 77, -1, 76, -1,  79, -1, -1, -1, 74, -1, 76, -1,
      77, -1, 76, -1, 74, -1, 72, -1,  72, -1, -1, -1, -1, -1, -1, -1,
    ],
    tocar(t, s, bar, spb) {
      const ch = this.acordes[bar], B = this.baixo[bar];
      if (s % 8 === 0) note(musicBus, B, t, spb * 5, { type: 'sine', vol: 0.45 });
      if (s % 8 === 6) note(musicBus, B + 7, t, spb * 2, { type: 'sine', vol: 0.25 });
      note(musicBus, ch[[0, 1, 2, 3, 2, 1, 2, 3][s % 8]] + 12, t, spb * 1.8, { type: 'sine', vol: 0.05 }); // arpejo
      const m = this.melodia[s];
      if (m > 0) note(musicBus, m, t, spb * 2.6, { type: 'triangle', vol: 0.12, attack: 0.03 });
      if (s % 4 === 2) hat(t, 0.02);
    },
  },
};
const SILENCIO = { bpm: 120, tocar() {} }; // enquanto a música gravada toca
let musica = MUSICAS.menu, urgencia = 1;

function schedule() {
  const spb = 60 / tempo / 2; // colcheia
  while (nextTime < ctx.currentTime + 0.15) {
    const s = step % 64;
    musica.tocar(nextTime, s, Math.floor(s / 8) % 4, spb);
    nextTime += spb; step++;
  }
}

export function startMusic() {
  unlockAudio(); if (!ctx) return;
  tempo = musica.bpm * urgencia;
  if (timer) return;
  nextTime = ctx.currentTime + 0.05; step = 0;
  timer = setInterval(schedule, 40);
}
// Troca de música (menu, partida, recap); começa do início da nova
export function setMusica(nome) {
  const nova = MUSICAS[nome] || MUSICAS.menu;
  urgencia = 1;
  pararFaixa();
  // partida com o arquivo já baixado: silêncio na contagem, a música gravada entra no "JÁ!"
  const alvo = nome === 'partida' && faixaPronta() ? SILENCIO : nova;
  if (alvo === musica) { tempo = musica.bpm; return; }
  musica = alvo; tempo = musica.bpm;
  if (timer && ctx) { step = 0; nextTime = Math.max(nextTime, ctx.currentTime + 0.12); }
}
// Fim do tempo chegando: acelera a música atual (1 = normal)
export function setUrgencia(fator) { urgencia = fator; tempo = musica.bpm * fator; }
export function stopMusic() { clearInterval(timer); timer = null; }

function ruido(t, dur, freq, vol, tipo = 'bandpass') {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = tipo; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + dur + 0.02);
}

// ---------- efeitos ----------
export function sfx(kind, n = 0) {
  if (!ctx || !sfxOn) return;
  const t = ctx.currentTime;
  switch (kind) {
    case 'tile': note(sfxBus, 72 + Math.min(n, 14) * 2, t, 0.09, { type: 'sine', vol: 0.25 }); break;
    case 'good': [72, 76, 79, 84].slice(0, 2 + Math.min(n, 2)).forEach((m, i) =>
      note(sfxBus, m, t + i * 0.07, 0.18, { type: 'triangle', vol: 0.3 })); break;
    case 'big': [72, 76, 79, 84, 88].forEach((m, i) =>
      note(sfxBus, m, t + i * 0.06, 0.22, { type: 'square', vol: 0.12, cutoff: 3500 })); break;
    case 'repeat': note(sfxBus, 67, t, 0.12, { type: 'sine', vol: 0.25 }); note(sfxBus, 64, t + 0.1, 0.16, { type: 'sine', vol: 0.25 }); break;
    case 'bad': note(sfxBus, 48, t, 0.22, { type: 'sawtooth', vol: 0.12, cutoff: 900, glide: -5 }); break;
    case 'tick': note(sfxBus, 84, t, 0.05, { type: 'square', vol: 0.06, cutoff: 3000 }); break;
    case 'count': note(sfxBus, n ? 79 : 72, t, n ? 0.4 : 0.15, { type: 'triangle', vol: 0.35 }); break;
    case 'end': [79, 76, 72, 79, 84].forEach((m, i) =>
      note(sfxBus, m, t + i * 0.12, 0.3, { type: 'triangle', vol: 0.3 })); break;
    case 'reveal': note(sfxBus, 67 + Math.min(n, 10) * 2, t, 0.12, { type: 'triangle', vol: 0.28 });
      note(sfxBus, 74 + Math.min(n, 10) * 2, t + 0.06, 0.16, { type: 'sine', vol: 0.2 }); break;
    case 'brilho': [84, 88, 91, 96, 91, 96].forEach((m, i) =>
      note(sfxBus, m, t + i * 0.05, 0.14, { type: 'sine', vol: 0.16 })); break;
    case 'whoosh': note(sfxBus, 55, t, 0.35, { type: 'sawtooth', vol: 0.06, cutoff: 1400, glide: 19 }); break;
    case 'rufar': for (let i = 0; i < 26; i++) note(sfxBus, 40 + (i % 2), t + i * 0.09, 0.08, { type: 'square', vol: 0.05 + i * 0.004, cutoff: 600 }); break;
    case 'fanfarra': {
      const seq = [[67, 0, .14], [67, .15, .14], [67, .3, .14], [72, .45, .5], [76, .95, .2], [74, 1.15, .2], [76, 1.35, .2], [79, 1.55, .9]];
      seq.forEach(([m, d, l]) => { note(sfxBus, m, t + d, l, { type: 'square', vol: 0.12, cutoff: 3200 }); note(sfxBus, m - 12, t + d, l, { type: 'triangle', vol: 0.2 }); });
      [60, 64, 67, 72].forEach(m => note(sfxBus, m, t + 1.55, 1.2, { type: 'sine', vol: 0.1 }));
      break;
    }
    case 'gelo': ruido(t, 0.07, 2600 + n * 250, 0.4, 'highpass'); note(sfxBus, 96 - n, t, 0.06, { type: 'sine', vol: 0.12 }); break;
    case 'quebra': ruido(t, 0.35, 4500, 0.45, 'highpass');
      for (let i = 0; i < 9; i++) note(sfxBus, 86 + Math.random() * 12, t + i * 0.03, 0.25, { type: 'triangle', vol: 0.1 }); break;
    case 'gosma': note(sfxBus, 38, t, 0.4, { type: 'sine', vol: 0.4, glide: 14 }); ruido(t, 0.3, 500, 0.25, 'lowpass'); break;
    case 'nhac': note(sfxBus, 45, t, 0.07, { type: 'square', vol: 0.18, cutoff: 600 }); ruido(t, 0.07, 1400, 0.35, 'bandpass');
      note(sfxBus, 43, t + 0.12, 0.06, { type: 'square', vol: 0.15, cutoff: 600 }); break;
    case 'latido': [0, 0.2].forEach(d => note(sfxBus, 64, t + d, 0.13, { type: 'sawtooth', vol: 0.16, cutoff: 1600, glide: -6 })); break;
    case 'morcegos': for (let i = 0; i < 22; i++) ruido(t + i * 0.045, 0.03, 2200 + Math.random() * 1200, 0.18, 'bandpass');
      [0.25, 0.7, 1.1].forEach(d => note(sfxBus, 100, t + d, 0.09, { type: 'sine', vol: 0.07, glide: 5 })); break;
    case 'poder': [72, 68, 65, 60].forEach((m, i) => note(sfxBus, m, t + i * 0.11, 0.2, { type: 'square', vol: 0.1, cutoff: 2000 }));
      note(sfxBus, 48, t + 0.44, 0.4, { type: 'sawtooth', vol: 0.1, cutoff: 900 }); break;
    case 'moeda': note(sfxBus, 88 + (n % 3) * 2, t, 0.07, { type: 'square', vol: 0.07, cutoff: 4000 }); note(sfxBus, 95 + (n % 3) * 2, t + 0.06, 0.16, { type: 'square', vol: 0.07, cutoff: 4000 }); break;
    case 'trofeu': [[83, 0], [88, 0.09], [95, 0.18]].forEach(([m, d]) => note(sfxBus, m, t + d, 0.5, { type: 'sine', vol: 0.18 }));
      note(sfxBus, 76, t + 0.18, 0.6, { type: 'triangle', vol: 0.12 }); break;
    case 'bolha': note(sfxBus, 70 + n * 3, t, 0.05, { type: 'sine', vol: 0.22, glide: 14 }); ruido(t, 0.03, 3000, 0.12, 'highpass'); break;
    case 'tremor': for (let i = 0; i < 14; i++) ruido(t + i * 0.07, 0.12, 90 + Math.random() * 60, 0.5, 'lowpass');
      note(sfxBus, 31, t, 1.1, { type: 'sawtooth', vol: 0.14, cutoff: 160 }); break;
    case 'join':note(sfxBus, 76, t, 0.1, { type: 'sine', vol: 0.2 }); note(sfxBus, 83, t + 0.08, 0.14, { type: 'sine', vol: 0.2 }); break;
  }
}
