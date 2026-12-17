// As contas: sorteio dos números, cálculo (com fração exata) e soluções.
// Regra: usar os 4 números, uma vez cada, com + − × ÷ e no máximo um par de parênteses.
export const MAX_ALVO = 100;
export const SINAIS = ['+', '-', '*', '/'];
export const BONITO = { '+': '+', '-': '−', '*': '×', '/': '÷' };
// onde os parênteses podem ficar (do 1º ao último número de dentro); null = sem parênteses
export const PARES = [null, [0, 1], [1, 2], [2, 3], [0, 2], [1, 3]];

// ---------- fração exata [em cima, embaixo]: 8÷3×3 dá 8 certinho ----------
const mdc = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const fr = (n, d = 1) => { if (!d) return null; const g = mdc(n, d) * (d < 0 ? -1 : 1); return [n / g, d / g]; };
const CONTA = {
  '+': (a, b) => fr(a[0] * b[1] + b[0] * a[1], a[1] * b[1]),
  '-': (a, b) => fr(a[0] * b[1] - b[0] * a[1], a[1] * b[1]),
  '*': (a, b) => fr(a[0] * b[0], a[1] * b[1]),
  '/': (a, b) => fr(a[0] * b[1], a[1] * b[0]),
};
// sem parênteses: primeiro × e ÷, depois + e −, da esquerda pra direita
function reta(ns, ops) {
  const n = [ns[0]], o = [];
  for (let i = 0; i < ops.length; i++) {
    if (ops[i] === '*' || ops[i] === '/') { const r = CONTA[ops[i]](n[n.length - 1], ns[i + 1]); if (!r) return null; n[n.length - 1] = r; }
    else { o.push(ops[i]); n.push(ns[i + 1]); }
  }
  let r = n[0];
  for (let i = 0; i < o.length; i++) r = CONTA[o[i]](r, n[i + 1]);
  return r;
}
// nums: [8,3,2,0] · ops: ['-','*','+'] · par: [0,1] ou null → [numerador, denominador] ou null (divisão por zero)
export function calcular(nums, ops, par = null) {
  const ns = nums.map(x => [x, 1]);
  if (!par) return reta(ns, ops);
  const [a, b] = par, meio = reta(ns.slice(a, b + 1), ops.slice(a, b));
  if (!meio) return null;
  return reta([...ns.slice(0, a), meio, ...ns.slice(b + 1)], [...ops.slice(0, a), ...ops.slice(b)]);
}
export const igual = (r, alvo) => !!r && r[1] === 1 && r[0] === alvo;
export function textoValor(r) {
  if (!r) return '÷ por 0!';
  return String(r[0] < 0 ? '−' : '') + (r[1] === 1 ? Math.abs(r[0]) : (Math.abs(r[0]) / r[1]).toFixed(2).replace('.', ','));
}

// ---------- texto da conta ----------
export function escrever(nums, ops, par = null) { // "(8-3)*2+0"
  let s = '';
  nums.forEach((n, i) => { s += (i ? ops[i - 1] : '') + (par && par[0] === i ? '(' : '') + n + (par && par[1] === i ? ')' : ''); });
  return s;
}
export const bonita = expr => expr.replace(/[+\-*/]/g, c => ` ${BONITO[c]} `);
const FORMA = /^\(?\d[+\-*/]\(?\d\)?[+\-*/]\(?\d\)?[+\-*/]\d\)?$/;
// Confere uma conta guardada: usa exatamente os 4 números e dá o alvo?
export function confere(expr, numeros, alvo) {
  if (typeof expr !== 'string' || !FORMA.test(expr)) return false;
  const nums = [], ops = []; let a = null, b = null;
  for (const c of expr) {
    if (c === '(') { if (a != null) return false; a = nums.length; }
    else if (c === ')') { if (a == null || b != null) return false; b = nums.length - 1; }
    else if (/\d/.test(c)) nums.push(+c); else ops.push(c);
  }
  if ((a == null) !== (b == null) || (a != null && b <= a)) return false;
  if ([...nums].sort().join('') !== [...numeros].sort().join('')) return false;
  return igual(calcular(nums, ops, a == null ? null : [a, b]), alvo);
}

// ---------- soluções ----------
function ordens(txt) {
  const s = new Set();
  (function f(feito, resta) { if (!resta) s.add(feito); for (let i = 0; i < resta.length; i++) f(feito + resta[i], resta.slice(0, i) + resta.slice(i + 1)); })('', txt);
  return [...s];
}
// Todas as contas que dão o alvo. "parar" = quantas bastam.
export function solucoes(numeros, alvo, parar = Infinity) {
  const out = [];
  for (const p of ordens(numeros)) {
    const n = [...p].map(Number);
    for (const par of PARES) for (let k = 0; k < 64; k++) {
      const ops = [SINAIS[k & 3], SINAIS[(k >> 2) & 3], SINAIS[(k >> 4) & 3]];
      if (igual(calcular(n, ops, par), alvo)) { out.push(escrever(n, ops, par)); if (out.length >= parar) return out; }
    }
  }
  return out;
}
// A solução mais simples de mostrar: sem parênteses se der, e com menos × e ÷
export function solucaoSimples(numeros, alvo) {
  const peso = e => (e.includes('(') ? 10 : 0) + (e.match(/\//g) || []).length * 3 + (e.match(/\*/g) || []).length;
  return solucoes(numeros, alvo).sort((a, b) => peso(a) - peso(b) || a.localeCompare(b))[0] || null;
}

// ---------- sorteio da partida ----------
export { contar as contarRapido };
export const QTD_CONTAS = 60;
const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function todos() { // todos os jogos de 4 números (no máximo um zero, e nada de 7777)
  const l = [];
  for (let a = 0; a < 10; a++) for (let b = Math.max(a, 1); b < 10; b++) for (let c = b; c < 10; c++) for (let d = c; d < 10; d++) if (a !== d) l.push(`${a}${b}${c}${d}`);
  return l;
}
// Contagem rápida de soluções (com número "quebrado" comum; só pra sortear e medir a dificuldade)
function contar(txt, alvo, parar) {
  const f1 = (a, o, b) => (o === 0 ? a + b : o === 1 ? a - b : o === 2 ? a * b : b ? a / b : NaN);
  const f2 = (a, o, b, p, c) => (p > 1 && o < 2 ? f1(a, o, f1(b, p, c)) : f1(f1(a, o, b), p, c));
  const f3 = (a, o, b, p, c, q, d) => (o > 1 ? f2(f1(a, o, b), p, c, q, d) : p > 1 ? f2(a, o, f1(b, p, c), q, d) : f2(f1(a, o, b), p, c, q, d));
  let n = 0; const ok = v => { if (Math.abs(v - alvo) < 1e-9) n++; };
  for (const s of ordens(txt)) {
    const a = +s[0], b = +s[1], c = +s[2], d = +s[3];
    for (let k = 0; k < 64; k++) {
      const o = k & 3, p = (k >> 2) & 3, q = k >> 4;
      ok(f3(a, o, b, p, c, q, d)); ok(f2(f1(a, o, b), p, c, q, d)); ok(f2(a, o, f1(b, p, c), q, d));
      ok(f2(a, o, b, p, f1(c, q, d))); ok(f1(f2(a, o, b, p, c), q, d)); ok(f1(a, o, f2(b, p, c, q, d)));
    }
    if (n >= parar) break;
  }
  return n;
}
// Lista de contas que TÊM solução pro alvo, das mais fáceis (muitas soluções) pras mais difíceis.
// O anfitrião sorteia uma vez e todo mundo recebe a mesma lista, na mesma ordem.
export function sortearContas(alvo, qtd = QTD_CONTAS) {
  const boas = [], raras = [];
  for (const s of embaralhar(todos())) {
    const n = contar(s, alvo, 80);
    if (n >= 6) boas.push([s, n]); else if (n) raras.push([s, n]);
    if (boas.length >= qtd) break;
  }
  const lista = [...boas, ...raras].slice(0, qtd);
  lista.forEach(x => { x[2] = x[1] * (0.6 + Math.random() * 0.8); }); // um pouco de bagunça na ordem
  lista.sort((a, b) => b[2] - a[2]);
  return lista.map(([s]) => {
    // não entregar os números já na ordem que resolve só somando
    let v = embaralhar([...s]).join('');
    for (let t = 0; t < 5 && +v[0] + +v[1] + +v[2] + +v[3] !== alvo && v === s; t++) v = embaralhar([...s]).join('');
    return v;
  }).join(',');
}
export function dificuldade(alvo) { return alvo <= 12 ? 'tranquilo 🙂' : alvo <= 24 ? 'esquentando 🔥' : alvo <= 50 ? 'difícil 😰' : 'insano 🤯'; }
