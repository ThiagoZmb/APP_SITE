# Apresentação 3D no ambiente: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Escolher "3D" em `orcamentos.html` abre um modo de apresentação em tela inteira, com a porta do item num ambiente e abrindo como na vida real.

**Architecture:** Duas camadas puras (regras de abertura/aparência; montagem da cena e poses) testadas no Node, e uma camada de navegador (camada em tela inteira + Three.js) que só desenha o que as puras calculam. A porta é montada folha a folha com `Desenho3D.montarCaixas`; cada folha vira um grupo que gira ou desliza.

**Tech Stack:** HTML/CSS/JS puro, Three.js 0.149.0 (já carregado sob demanda com SRI), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-02-apresentacao-3d-design.md`

## Global Constraints

- Nenhuma mudança no servidor, no banco, no preço, no item, no 2D ou na captura do PDF. Os arquivos novos não usam `fetch`, não gravam nada (única exceção: `localStorage` para a cor de parede e de móvel).
- Nenhum preço, desconto ou dado interno na tela de apresentação.
- Sem biblioteca nem imagem externa nova; respeitar a CSP; texto na tela só por `textContent`.
- Altura sempre antes da largura nos textos. Visual conforme `DESIGN.md` e variáveis de `tema.css`.
- Unidade mm; x = direita, y = para cima (piso em 0), z = para o observador. "Esquerda" = olhando a porta de frente.
- Vidro sempre 4 mm (vem de `montarCaixas`).
- Arquivos novos em formato UMD, como `desenho3d.js`.
- Commits na `main` (preferência do dono); **sem push** sem pedido.

## Review Focus

- Correr com muitas folhas (até 12, Perfect Slim) e giro com Qtd alta: correr desenha todas sem colisão; giro desenha uma.
- Correr sem sistema ou sem nenhum trilho nos acessórios: valem 2 raias; 1 folha oferece correr para os lados.
- Transpasse 0 ou larguras editadas que somam menos que o vão: sem sobreposição negativa, posições finitas.
- Porta mais alta que a parede padrão, ou aéreo muito alto: parede e móvel crescem junto, nada atravessa o teto.
- Abrir e fechar o modo várias vezes (ou fechar enquanto o Three.js carrega): um só canvas, WebGL liberado, formulário intacto.

---

### Task 1: Regras puras (cenários, raias, aberturas, movimento do correr, aparência)

**Files:**
- Create: `apresentacao_regras.js`
- Test: `test/apresentacao_regras.test.js`

**Interfaces (produces, global `ApresentacaoRegras`):**
- `cenarios(frente: string, pares: boolean) -> string[]` com ids `'armario' | 'divisoria' | 'vao'`
- `raias(comSistema: boolean, trilhos: [{nome, qtd, classe}]) -> number`: sem sistema ou sem trilho = 2; senão `qtd` do trilho superior (classe/nome com `SUP`; na falta, o primeiro sem `INF`) × 2 se o nome contém "duplo"; mínimo 1.
- `aberturas(n: number, raias: number) -> [{id, rotulo}]`, ids `fora-esq`, `fora-dir`, `afastar`, `recolher-esq`, `recolher-dir`, `centro`
- `planoCorrer(larguras: number[], vao: number, raias: number, abertura: string|null) -> [{largura, raia, xFechada, xAberta}]` (x = borda esquerda; 0 = lado esquerdo do vão)
- `posicoesCorrer(plano, progressos: number[] /*0..1*/) -> number[]`
- `aparencia(revestimento: string, cor: string) -> {tipo, cor, opacidade, metal, rugosidade}`, tipo `espelho|fume|bronze|pintado|mdf|incolor`

**Valores e algoritmo:**
- `cenarios`: `Porta de Correr` e `Porta de giro` sem par = `['armario','divisoria','vao']`; giro em par, `Porta basculante`, `Frente de gaveta` = `['armario']`.
- `aberturas`: n=1: `fora-esq` "Correr para a esquerda", `fora-dir` "Correr para a direita". n=2 e 1 raia: `afastar` "Afastar para fora do vão". n≥2 e ≥2 raias: `recolher-esq` "Recolher à esquerda", `recolher-dir` "Recolher à direita"; se n≥4 e par, também `centro` "Do centro para os lados". n≥3 e 1 raia: `[]`.
- Posição fechada: sobreposição `ov = n>1 ? max(0, (soma − vao)/(n−1)) : 0`; `xFechada` acumula `largura − ov`. Com 1 raia e n≥2: lado a lado, sem sobrepor, `x0 = (vao − soma)/2`.
- Raia: `i % raias` (0 = a de trás).
- `recolher-esq`: a primeira folha de cada raia vai a 0; a seguinte da mesma raia vai a `alvoAnterior + larguraAnterior`; `xAberta = min(xFechada, alvo)`. `recolher-dir`: espelho (`vao − largura`, depois `alvoDaDireita − largura`; `max`). `centro`: primeira metade como `recolher-esq`, segunda como `recolher-dir`, raias `i % raias` no conjunto todo.
- `afastar`: folha 0 → `−largura0`; folha 1 → `vao`. `fora-esq` → `−largura`; `fora-dir` → `vao`. `null`: `xAberta = xFechada`.
- `posicoesCorrer`: interpola linear; depois bloqueia na mesma raia: quem anda para a esquerda (em ordem crescente de x) não passa da borda direita da vizinha à esquerda; quem anda para a direita (ordem decrescente) não passa da borda esquerda da vizinha à direita.
- `aparencia` (sem acento, sem caixa; nesta ordem): `espelho` → cor `#c9d1d8` (com "bronze" `#b79c80`, com "fume" `#8b9096`), opacidade 1, metal .95, rugosidade .08; `fume` → `#3b3f44`, .65; `bronze` → `#7a5634`, .6; `leitoso|branco|pintado` → tom da cor, .95; `mdf` → tom, 1; senão `#5fc9e8`, .5. Tom: branco `#f2f2ef`, off white `#ece8dd`, preto `#1d1f21`, grafite `#46494d`, cinza `#8c9196`, bege `#d9c9a8`, nude `#d6b6a0`, champagne `#cbb894`, marrom `#6b4a35`, vermelho `#a8322d`, rosa `#d99aa5`, azul `#2f5d8a`, verde `#3f6e55`, amarelo `#e0b83a`; procura primeiro na cor, depois no nome do revestimento; leitoso sem cor = branco; sem reconhecer = `#d8dbde`.

- [ ] **Step 1: Testes** em `test/apresentacao_regras.test.js`:

```js
const R = require('../apresentacao_regras.js');
const ids = (n, r) => R.aberturas(n, r).map(a => a.id);
// cenários
assert.deepEqual(R.cenarios('Porta de giro', true), ['armario']);
assert.deepEqual(R.cenarios('Porta de giro', false), ['armario', 'divisoria', 'vao']);
assert.deepEqual(R.cenarios('Porta basculante', false), ['armario']);
// raias
assert.equal(R.raias(false, []), 2);
assert.equal(R.raias(true, []), 2);
assert.equal(R.raias(true, [{ nome: 'Trilho Duplo 1050', qtd: 1, classe: 'Trilho inferior' }, { nome: 'Trilho Duplo 1055', qtd: 1, classe: 'Trilho superior' }]), 2);
assert.equal(R.raias(true, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }]), 1);
assert.equal(R.raias(true, [{ nome: 'Trilho Simples 2051', qtd: 3, classe: 'Trilho superior' }]), 3);
// aberturas
assert.deepEqual(ids(1, 1), ['fora-esq', 'fora-dir']);
assert.deepEqual(ids(2, 1), ['afastar']);
assert.deepEqual(ids(2, 2), ['recolher-esq', 'recolher-dir']);
assert.deepEqual(ids(4, 2), ['recolher-esq', 'recolher-dir', 'centro']);
assert.deepEqual(ids(5, 2), ['recolher-esq', 'recolher-dir']);
assert.deepEqual(ids(3, 1), []);
// 2 folhas, transpasse 40: a da direita vai para junto da esquerda
const p = R.planoCorrer([1020, 1020], 2000, 2, 'recolher-esq');
assert.deepEqual(p.map(f => [f.raia, f.xFechada, f.xAberta]), [[0, 0, 0], [1, 980, 0]]);
// 3 folhas, 2 raias: abertura parcial, a 3ª para encostada na 1ª
const q = R.planoCorrer([700, 700, 700], 2000, 2, 'recolher-esq');
assert.deepEqual(q.map(f => f.xAberta), [0, 0, 700]);
// clicar só na 3ª: não atravessa a 1ª, que está parada em 0
assert.deepEqual(R.posicoesCorrer(q, [0, 0, 1]), [0, 650, 700]);
// aparência
assert.equal(R.aparencia('Espelho Prata', '').tipo, 'espelho');
assert.equal(R.aparencia('Vidro Fumê', '').tipo, 'fume');
assert.equal(R.aparencia('Vidro Pintado', 'Preto').cor, '#1d1f21');
assert.equal(R.aparencia('Vidro Leitoso', '').cor, '#f2f2ef');
assert.equal(R.aparencia('MDF', 'cor inexistente').cor, '#d8dbde');
assert.equal(R.aparencia('', '').tipo, 'incolor');
```

Mais um teste de **colisão**: para n de 1 a 12, raias de 1 a n, todas as aberturas oferecidas, larguras `(2000 + 30·(n−1))/n`, vão 2000, e progresso comum 0, .1 … 1 e também uma folha de cada vez em 1: nenhum par da mesma raia se sobrepõe mais que 0,5 mm e todo x é finito. E um para transpasse 0 com larguras somando menos que o vão (`[500,500]`, vão 2000): `ov` = 0, sem x negativo na posição fechada.

- [ ] **Step 2:** `node --test test/apresentacao_regras.test.js` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `apresentacao_regras.js`.
- [ ] **Step 4:** Rodar de novo → PASS.
- [ ] **Step 5:** `git commit -m "feat(apresentacao 3d): regras de abertura e aparencia"`

---

### Task 2: Cena pura (folhas, poses, ambiente)

**Files:**
- Create: `apresentacao_cena.js`
- Test: `test/apresentacao_cena.test.js`

**Interfaces:**
- Consumes: `ApresentacaoRegras` (Task 1), `Desenho3D.montarCaixas(geo)` (existente).
- Entrada `dados`: `{ frente, qtd, pares, geo /* o objeto de geometria3D() */, lados: string[] /* 'Esquerda'|'Direita'|'Topo'|'Base' por folha */, vao: {altura, largura}, correr: {comSistema, trilhos: [{nome, qtd, classe}]}, revestimento, corRevestimento }`
- Produces, global `ApresentacaoCena`:
  - `montar(dados, escolhas: {cenario?, abertura?, folha?: number, invertido?: boolean}) -> { ok, motivo, cenario, cenarios, aberturas, abertura, folhasEscolhiveis: number, folhas: [{caixas, origem:[x,y,z], largura, altura, espessura, mov}], ambiente: [{id, papel, x, y, z, w, h, d}], avisos: string[], limites }`
  - `poses(cena, progressos: number[]) -> pose[]`, pose = `{tipo:'girar', eixo:'x'|'y', pivo:[x,y,z], angulo /*graus*/}` ou `{tipo:'deslizar', dx, dy, dz}`
  - `aplicarPose(ponto:[x,y,z], pose) -> [x,y,z]`

**Valores:**
- Cada folha: `montarCaixas` com uma folha, `correr:false`, `gap:0`, `sobraVao:0`, sem trilhos e sem furos; vidro recolorido por `aparencia` (campos `cor`, `opacidade`, `metal`, `rugosidade`).
- Giro sem par: 1 folha (`escolhas.folha`, padrão 0); `folhasEscolhiveis` = nº de folhas quando as configurações (posições + lado) diferem, senão 1. `invertido` troca o lado e espelha ESQUERDA↔DIREITA nas posições do puxador.
- Giro em par: folhas 0 e 1; a de dobradiça `Esquerda` fica à esquerda; lados iguais → forçar para fora. Folga entre elas 3 mm.
- Basculante e gaveta: só a folha 0.
- Correr: todas as folhas; `planoCorrer` com `raias`; `z` da folha = base + raia × 44; abertura inválida ou ausente = a primeira; `invertido` com 1 folha troca `fora-esq`/`fora-dir`. Lista vazia → aviso "Com estas portas num único trilho não há movimento possível."
- Poses (t de 0 a 1): giro `Esquerda`: eixo y, pivô na borda esquerda e face da frente, ângulo −100·t; `Direita`: +100·t na borda direita. Basculante `Topo`: eixo x, pivô na borda de cima, −90·t; `Base`: +90·t na borda de baixo. Gaveta: `dz = 400·t`. Correr: `dx = posicoesCorrer(...) − xFechada`.
- Ambiente: papéis `parede|movel|piso|objeto|pessoa|trilho`. Parede com altura `max(2700, topoDaPorta + 300)`; painéis de móvel 18 mm; armário com piso da porta em y = 60, profundidade 600, prateleiras e cabideiro (cabideiro só se altura ≥ 1600); aéreo: base em 1450, profundidade 350, prateleira no meio; gaveta: base da gaveta em 400, móvel com frentes fixas abaixo e acima, e a caixa da gaveta (laterais, fundo, traseira) entra em `folhas[0].caixas` para sair junto. Armário e vão do tamanho `vao.largura × altura da porta`. `fora-*` e `afastar`: raias à frente da parede/móvel. Divisória: parede de 120 mm com o vão, piso ±3000 em z, sofá e mesa (z>0), cama (z<0). `vao`: parede e piso. Pessoa: silhueta de 1700 de altura, à frente e à esquerda. Correr: trilho superior no comprimento do vão, profundidade `raias × 44 + 20`; inferior só se houver trilho `INF` (ou sem sistema nenhum trilho).
- Sem altura ou largura: `{ok:false, motivo:'Informe a altura e a largura para ver o 3D.'}`.

- [ ] **Step 1: Testes** (ajudante `dados(extra)` com geo de 1 folha 2100 × 800, `lados:['Esquerda']`):
  - `giro: dobradiça esquerda abre para a frente`: `aplicarPose` do ponto na borda direita da folha com t=1 tem z > 0 e a borda esquerda não se move; idem `Direita`, `Topo` (borda de baixo sobe e vem à frente) e `Base` (borda de cima desce e vem à frente).
  - `giro qtd 4 sem par desenha uma folha`; `par desenha duas, dobradiças para fora mesmo com lados ['Direita','Esquerda'] ou iguais`; `cenarios` do par = `['armario']`.
  - `invertido troca o lado e espelha o puxador`.
  - `gaveta sai 400 mm em z`.
  - `correr 12 folhas: 12 folhas na cena`; `correr 3 folhas em 1 raia: aberturas vazias, aviso, poses com dx 0`.
  - `porta de 3200 de altura: nenhuma caixa de parede termina abaixo de 3500`; `basculante de 900 de altura: parede ≥ 2650 e topo do móvel abaixo da parede`.
  - `vidro recebe a aparência do revestimento` ("Espelho" → cor `#c9d1d8`, opacidade 1).
  - `dados não são alterados` (`deepStrictEqual` com cópia).
- [ ] **Step 2:** `node --test test/apresentacao_cena.test.js` → FAIL.
- [ ] **Step 3:** Implementar `apresentacao_cena.js`.
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** `git commit -m "feat(apresentacao 3d): montagem da cena e movimento"`

---

### Task 3: Tela de apresentação e ligação no orçamento

**Files:**
- Create: `apresentacao3d.js`, `apresentacao3d.css`
- Modify: `desenho3d.js` (extrair e exportar `criarMalhas(T, caixas) -> T.Group` a partir de `construirCena`; exportar `carregarThree`; caixa com `metal`/`rugosidade` usa esses valores; comportamento atual igual)
- Modify: `orcamentos.html` (CSS ~l.143, marcação ~l.908-923, scripts ~l.1105, bloco "VISUALIZADOR 3D" ~l.2592-2706)
- Modify: `test/desenho3d.test.js:172-185`, `test/perfil_secoes.test.js:274-282`
- Test: `test/apresentacao_tela.test.js`

**Interfaces:**
- Consumes: `ApresentacaoCena.montar/poses`, `Desenho3D.criarMalhas/carregarThree/webglDisponivel/posicaoCamera/distanciaEnquadrar`.
- Produces, global `Apresentacao3D`: `abrir(dados | {falta: string}, {titulo: string, aoErro(msg)}) -> Promise<boolean>`, `fechar()`.
- Em `orcamentos.html`: `dadosApresentacao()` monta `dados` a partir de `geometria3D()`, `ladoFuroDaFolha(i)`, `paresAtivo()`, `temSistemaCorrer()`, `trilhosCorrer(true)`, `val('f-revest')`, `val('f-cor-revest')`; `abrirApresentacao()` faz `await carregarSecoesPerfis()` antes de `Apresentacao3D.abrir`.

**Comportamento:**
- A aba `3D` chama `abrirApresentacao()`; a aba `2D` fica sempre ativa por baixo. Remover o painel `#viz3d`, `mostrarAbaViz` e os botões `btn-3d-*`. `agendar3D()` permanece com o mesmo nome e passa só a mostrar/esconder `#aba-3d` conforme `Desenhos.FRENTES_COM_DESENHO`.
- Camada `position: fixed; inset: 0; z-index` acima de tudo (inclusive gaveta de Auditoria e avisos), `role="dialog"`, `aria-modal="true"`, foco no ✕; fecha com ✕ ou Esc e devolve o foco à aba 3D. Título: `<frente> · Altura A × Largura L`.
- Controles: botões de cenário (só os de `cena.cenarios`), select "Abertura" (só no correr), select "Folha" (só se `folhasEscolhiveis > 1`), "Abrir"/"Fechar" (animação de ~1,2 s), controle deslizante 0-100 "Fechada → Aberta", "Inverter lado" (giro sem par e correr de 1 folha), "Frente", "Perspectiva", "Outro lado" (só divisória; azimute 180), "Pessoa", bolinhas "Parede" e "Móvel" (4 cada; guardadas em `localStorage` `apresentacao3d_cores`), "Tela cheia". Clique numa folha (raycast; clique = ponteiro andou menos de 6 px) alterna só ela. Arrastar gira, roda e pinça aproximam.
- Luz: ambiente + direcional com sombra suave (`shadowMap`).
- `fechar()` cancela animação e quadro, desconecta o `ResizeObserver`, faz `dispose` e `forceContextLoss`, remove a camada. `abrir` durante outro `abrir` não cria segunda camada; fechar durante o carregamento não monta nada.
- Sem WebGL ou sem Three.js: `aoErro` com a mensagem, aba 3D desabilitada (como hoje), 2D segue. Com `falta`: camada abre só com o texto e o ✕.

- [ ] **Step 1: Testes** em `test/apresentacao_tela.test.js` (leitura dos arquivos, mais `abrir`/`fechar` com DOM falso mínimo e `THREE` ausente):
  - `orcamentos.html` carrega, nesta ordem, `desenho3d.js`, `apresentacao_regras.js`, `apresentacao_cena.js`, `apresentacao3d.js` e o CSS; contém `id="aba-3d"`, `function dadosApresentacao`, `await carregarSecoesPerfis()` antes de `Apresentacao3D.abrir`; não contém `id="viz3d"`.
  - os três arquivos novos não casam `/fetch\(|XMLHttpRequest|innerHTML|R\$|valor|preco|desconto/i`.
  - `localStorage` só aparece em `apresentacao3d.js` e só com a chave `apresentacao3d_cores`.
  - `abrir` duas vezes seguidas deixa uma camada; `fechar` deixa nenhuma; `fechar` antes de o carregamento resolver não anexa canvas.
  - `Desenho3D.criarMalhas` e `Desenho3D.carregarThree` são funções.
  - Atualizar as asserções antigas: `desenho3d.test.js` deixa de exigir `btn-3d-reset`; `perfil_secoes.test.js` compara a ordem com `Apresentacao3D.abrir`.
- [ ] **Step 2:** `node --test test/apresentacao_tela.test.js` → FAIL.
- [ ] **Step 3:** Implementar; usar `?v=202612021800` nos scripts novos e no `desenho3d.js` (também em `produtos.html`).
- [ ] **Step 4:** `npm test` → tudo PASS.
- [ ] **Step 5:** `git commit -m "feat(apresentacao 3d): modo de apresentacao no orcamento"`

---

### Task 4: Conferência visual e documentação

**Files:**
- Create: `docs/regras/apresentacao-3d.md`
- Modify: `CLAUDE.md` (um item na seção 1 e um resumo curto na seção 5)

- [ ] **Step 1:** Página de teste no scratchpad que carrega os três módulos com dados de exemplo; fotografar no Edge headless (`--use-angle=swiftshader --enable-unsafe-swiftshader`): correr 3 folhas fechado e aberto, giro em par aberto, basculante aberto, gaveta aberta, divisória. Olhar cada imagem: porta dentro do móvel, nada atravessando, lado certo.
- [ ] **Step 2:** Corrigir o que a imagem mostrar (com teste quando for erro de cálculo) e repetir.
- [ ] **Step 3:** Escrever a documentação, dizendo o que **não** foi testado (navegador real, tablet, item real do banco).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `git commit -m "docs(apresentacao 3d): regras e conferencia visual"`
