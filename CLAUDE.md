# Instruções para o Claude neste repositório

- Fale em português simples com o Lucas (não é programador) e discorde com franqueza. Mostre prévia/prints antes de pôr em `main` (publica no GitHub Pages).
- Nunca mexa no Aura Battle (`duels-game`).
- Regras: 4 números, uma vez cada, + − × ÷ e no máximo UM par de parênteses, pra dar o alvo (1 a 100, o anfitrião escolhe). Mesma lista de 60 contas,
  na mesma ordem, pra todos. 1 conta = 1 ponto (sem dobro pra exclusiva). Quem fecha mais em 3 min ganha. Empate é empate. No máximo 5 pulos por partida (`MAX_PULOS`).
- `public/js/contas.js` cálculo com fração exata, soluções e sorteio (mais fáceis primeiro); `painel.js` toque/arrasto (os parênteses são duas teclas separadas, `(` e `)`, que a pessoa arrasta: escolha do Lucas); `recap.js`; `robo.js` só na prévia.
- `efeitos.js`, `net.js`, `audio.js` e o começo do `style.css` são cópias adaptadas do Forma Palavras. Boneco e editor vêm direto de `/forma-palavras/js/`.
- Música da partida: `public/musica/partida.m4a` (Suno: calma 0:00 a 1:02, cheia até 2:11, pressão com 1,08× a partir de 2:15; 177,6 bpm, Ré maior). Montada por `tools/montar_musica.py`. Na prévia vai junto como MP3.
- Firebase: projeto do Forma Palavras, caminho `fechaconta/rooms`. Regras em `regras-firebase.txt` (só o bloco; NÃO pedir pra colar arquivo inteiro de outro repositório: a senha da Palhetada só existe no Console).
- Sala fixa CALU. Teste: pasta com `fecha-conta/` e `forma-palavras/` (as `public/`) lado a lado, `?local=1&tempo=40` em duas abas. `node testar.mjs` testa as contas.
- Prévia pro Claude: `node previa.mjs <public do forma-palavras> <saida.html>`.
