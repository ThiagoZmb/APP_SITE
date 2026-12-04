# Montador de móveis (entrega 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Montar um móvel de MDF peça por peça em 3D, com ímã, e levar ao orçamento as portas, frentes de gaveta e basculantes com as medidas calculadas.

**Architecture:** Duas bibliotecas puras (`calculo/movel.js`: peças e edição; `calculo/movel_frentes.js`: vãos, medidas e grupos), usadas no navegador e testadas no Node. `montador3d.js` desenha e arrasta (Three.js já usado pelo `desenho3d.js`); `montador_envio.js` leva os grupos ao formulário de `orcamentos.html`, que continua sendo o único caminho de preço, regras e gravação.

**Tech Stack:** HTML/CSS/JS sem build (módulos UMD), Three.js 0.149 via `Desenho3D.carregarThree()`, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-04-montador-de-moveis-design.md`

## Global Constraints

- Unidade mm; medidas digitadas e resultados **inteiros**; resultado de frente sempre arredondado para baixo.
- Ordem de exibição e digitação: **Altura × Largura × Profundidade**.
- MDF: 9, 12, 15 ou 18 (padrão 18; fundo 9).
- Dobradiça: reta T 5–15 (inicial 13); curva T 0–5 (inicial 3); super-curva = embutida, folga na borda 2. Gaveta: sobreposta T 0–15 (inicial 13) ou embutida. As quatro bordas de cada frente são independentes.
- Folga entre frentes 2 (editável). Recuo da caixa interna no tamponado 20; revestimento 18.
- O rodapé fica abaixo do móvel e **não entra em nenhuma medida**.
- Nada no banco, nenhuma rota nova, nenhum valor em dinheiro na camada; preço só pelo formulário.
- CSP da página; textos na tela por `textContent`; visual conforme `DESIGN.md`/`tema.css`.
- Commits só com autorização do dono, na `main`; `git add` apenas dos arquivos da tarefa.

## Review Focus

- Apagar peça a que outras peças ou frentes estão presas: as bordas passam ao próximo limite; nada quebra (Task 3).
- Móvel reduzido ou divisória movida até um vão ficar impossível: a frente aparece com erro, nunca medida zero ou negativa, e não vai ao orçamento (Tasks 2 e 4).
- Rascunho corrompido ou de outra versão no navegador: o montador abre no começo, sem erro (Task 3).
- Número digitado vazio, negativo, com vírgula ou texto: recusado com mensagem, valor anterior mantido (Task 3).
- Móvel alterado depois de um grupo já levado ao orçamento: a marca "feito" cai quando a medida muda e a tela avisa que o item já adicionado não se atualiza (Task 4).

---

## Estruturas comuns

Eixos: x para a direita a partir da face externa esquerda; y para cima a partir do fundo do móvel (rodapé em y < 0); z de trás (0) para a frente.

```js
// movel
{ versao: 1, altura, largura, profundidade,
  tamponado: { esquerdo: {ligado, espessura}, direito, cima, baixo, recuo: 20 },
  ferragem: { tipo: 'reta', t: 13 },            // portas e basculantes
  ferragemGaveta: { tipo: 'sobreposta', t: 13 },
  folgaEmbutida: 2, folgaEntre: 2,
  rodape: null,                                  // ou { altura: 100, recuo: 50 }
  pecas: [], frentes: [], proximoId: 1 }

// peça; verticais: lateral, divisoria, divisaoV; horizontais: tampo, base, prateleira, divisaoH; plana: fundo
{ id, tipo, espessura,                            // divisaoV/divisaoH: 0
  pos: { de: 'inicio' | 'fim', mm },              // no eixo da espessura, a partir da caixa interna
  ini: Limite, fim: Limite,                       // comprimento: y nas verticais, x nas horizontais
  ini2, fim2,                                     // só no fundo (o outro eixo)
  recuoFrente, divideFrente }
// Limite = { ref: 'caixa' } | { ref: idDaPeca } | { mm }

// frente
{ id, tipo: 'porta' | 'gaveta' | 'basculante',
  vao: { esq, dir, baixo, cima },                 // cada um: 'caixa' ou id de peça
  ordem, fixo: null,                              // medida fixada no eixo da pilha
  dobradica: 'esquerda' | 'direita',
  ferragem: null, bordas: { esq: null, dir: null, baixo: null, cima: null } }  // null = herda
```

Precedência da ferragem de uma borda: `bordas[lado]` → `frente.ferragem` → `movel.ferragemGaveta` (gaveta) ou `movel.ferragem`.

---

### Task 1: Móvel, modelos iniciais e posições

**Files:**
- Create: `calculo/movel.js`
- Test: `test/movel.test.js`

**Interfaces:**
- Produces (global `Movel`, UMD como `calculo/porta_movel.js`):
  - `novo({altura, largura, profundidade, modelo: 'caixote'|'tamponado'|'vazio'}) -> {ok, movel} | {ok:false, erro}`
  - `resolver(movel) -> { caixa: {x0,x1,y0,y1,z0,z1}, blocos: [{id,tipo,x0,x1,y0,y1,z0,z1}], erros: [{id, erro}] }`
  - `junta(movel, 'tampo'|'base', 'entre'|'porCima') -> movel`
  - `FERRAGENS`, `ESPESSURAS`

- [ ] **Step 1: teste que falha**

```js
const caixote = () => M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
const bloco = (r, tipo, n = 0) => r.blocos.filter(b => b.tipo === tipo)[n];

test('caixote: laterais inteiras, tampo e base entre elas, fundo de 9', () => {
  const r = M.resolver(caixote());
  assert.deepEqual(r.erros, []);
  assert.deepEqual([bloco(r,'lateral').y0, bloco(r,'lateral').y1], [0, 1200]);
  assert.deepEqual([bloco(r,'tampo').x0, bloco(r,'tampo').x1, bloco(r,'tampo').y0], [18, 782, 1182]);
  assert.equal(bloco(r,'fundo').z1 - bloco(r,'fundo').z0, 9);
});
test('tampo por cima das laterais', () => {
  const r = M.resolver(M.junta(caixote(), 'tampo', 'porCima'));
  assert.deepEqual([bloco(r,'tampo').x0, bloco(r,'tampo').x1, bloco(r,'lateral').y1], [0, 800, 1182]);
});
test('tamponado: caixa interna descontada nos quatro lados e recuada 20', () => {
  const r = M.resolver(M.novo({ altura: 700, largura: 1000, profundidade: 450, modelo: 'tamponado' }).movel);
  assert.deepEqual(r.caixa, { x0: 18, x1: 982, y0: 18, y1: 682, z0: 0, z1: 430 });
  assert.equal(r.blocos.filter(b => b.tipo === 'tamponamento').length, 4);
});
test('rodapé fica abaixo e não muda a caixa', () => {
  const m = { ...caixote(), rodape: { altura: 100, recuo: 50 } };
  const r = M.resolver(m);
  assert.deepEqual([bloco(r,'rodape').y0, bloco(r,'rodape').y1, r.caixa.y0, r.caixa.y1], [-100, 0, 0, 1200]);
});
test('medida inválida é erro', () => {
  for (const altura of [0, -5, 1.5, '', 'abc']) assert.equal(M.novo({ altura, largura: 800, profundidade: 450, modelo: 'caixote' }).ok, false);
});
```

- [ ] **Step 2:** `node --test test/movel.test.js` — Expected: FAIL (módulo não existe).
- [ ] **Step 3:** implementar. `resolver` resolve limites por referência em ordem de dependência; ciclo ou referência inexistente cai em `{ref:'caixa'}`; peça com comprimento ≤ 0 entra em `erros` e não vira bloco. Prateleira: `recuoFrente: 20`, `divideFrente: false`; divisória e demais: `divideFrente: true` (fundo não divide).
- [ ] **Step 4:** `node --test test/movel.test.js` — Expected: PASS.
- [ ] **Step 5:** Commit `feat(montador): modelo do movel e posicoes das pecas`.

### Task 2: Vãos, medidas das frentes e grupos

**Files:**
- Create: `calculo/movel_frentes.js`
- Test: `test/movel_frentes.test.js`

**Interfaces:**
- Consumes: `Movel.novo`, `Movel.resolver`.
- Produces (global `MovelFrentes`):
  - `vaoEm(movel, x, y) -> {esq, dir, baixo, cima}`
  - `adicionar(movel, tipo, x, y) -> {ok, movel, id} | {ok:false, erro}`
  - `medir(movel) -> [{id, tipo, x0, x1, y0, y1, altura, largura, dobradica, par, erro, avisos: []}]`
  - `agrupar(medidas) -> [{chave, frente, altura, largura, qtd, par, dobradica}]`; `frente` ∈ `'Porta de giro' | 'Frente de gaveta' | 'Porta basculante'`; `chave` = `frente|altura|largura|par|dobradica`

Algoritmo da borda (face = face da peça limite voltada ao vão; positivo = para fora do vão; `E` = espessura da peça):
- ferragem embutida: `-folgaEmbutida`;
- limite `'caixa'` (lado sem peça): `-folgaEmbutida`;
- divisão sem chapa (`E = 0`): `-folgaEntre / 2`;
- senão `t = min(t, E)`; se existe do outro lado da mesma peça frente sobreposta com faixa que se cruza e `t + tOutra + folgaEntre > E`: `t = min(t, floor((E - folgaEntre) / 2))` e aviso nas duas (`Cobertura limitada a N mm nesta divisória; use dobradiça curva.`).

Pilha = frentes com o mesmo `vao`: portas lado a lado (x); gavetas e basculantes empilhados (y, `ordem` de baixo para cima). Entre elas `folgaEntre`; fixas primeiro, o resto dividido igualmente, `floor`. Misturar eixos no mesmo vão: `ok:false`, erro `Neste vão já há frentes em outra direção: use uma Divisão de frentes.`

- [ ] **Step 1: teste que falha** (helper `com(m, tipo, n, x, y)` chama `adicionar` n vezes)

```js
const dims = m => F.medir(m).map(f => [f.altura, f.largura]);

test('caixote 1200x800, duas portas: reta 13, curva 3, super-curva', () => {
  const m = com(caixa(1200, 800), 'porta', 2, 400, 600);
  assert.deepEqual(dims(m), [[1190, 394], [1190, 394]]);
  assert.deepEqual(dims({ ...m, ferragem: { tipo: 'curva', t: 3 } }), [[1170, 384], [1170, 384]]);
  assert.deepEqual(dims({ ...m, ferragem: { tipo: 'superCurva' } }), [[1160, 379], [1160, 379]]);
});
test('tamponado 700x1000: 654 x 476', () => {
  assert.deepEqual(dims(com(tamp(700, 1000), 'porta', 2, 500, 350)), [[654, 476], [654, 476]]);
});
test('gaveteiro: 4 de 171; fixar uma divide o resto', () => {
  const m = com(caixa(700, 500), 'gaveta', 4, 250, 350);
  assert.deepEqual(F.medir(m).map(f => f.altura), [171, 171, 171, 171]);
  m.frentes[0].fixo = 300;
  assert.deepEqual(F.medir(m).map(f => f.altura), [300, 128, 128, 128]);
});
test('rodapé não muda medida', () => { /* m com rodape 100 -> dims iguais às do primeiro teste */ });
test('borda independente', () => { /* bordas.baixo = {tipo:'curva', t:3} -> altura 1180, largura 394 */ });
test('divisória com porta dos dois lados limita a 8 e avisa; com um lado só cobre 13', () => { /* L 800, divisória central pos.mm 391, vãos de 373: larguras 394 e 394 com 2 lados (373+13+8); aviso nos dois. Só a esquerda: 399 sem aviso */ });
test('curva dos dois lados cabe sem limite nem aviso', () => { /* larguras 379 (373+3+3) */ });
test('misturar porta e gaveta no mesmo vão é erro; com divisão sem chapa funciona e deixa folga 2 entre elas', () => {});
test('prateleira interna não divide a frente; marcada "divide a frente", divide', () => {});
test('vão impossível vira erro, sem medida', () => { /* fixo maior que o vão -> erro preenchido, altura null; agrupar ignora */ });
test('par: duas portas iguais abrindo para fora; dois pares somam Qtd 4; porta avulsa separa por dobradiça', () => {});
```

Cada teste com corpo comentado recebe as asserções descritas no comentário, com os mesmos números.

- [ ] **Step 2:** `node --test test/movel_frentes.test.js` — Expected: FAIL.
- [ ] **Step 3:** implementar. Duas portas num vão nascem com dobradiça esquerda e direita; `par` só quando a pilha tem exatamente 2 portas de mesma medida com essas dobradiças.
- [ ] **Step 4:** Expected: PASS.
- [ ] **Step 5:** Commit `feat(montador): vaos e medidas das frentes`.

### Task 3: Edição, ímã, desfazer e rascunho

**Files:**
- Modify: `calculo/movel.js`
- Test: `test/movel_edicao.test.js`

**Interfaces:**
- Produces (em `Movel`; nenhuma função altera o objeto recebido):
  - `ima(valor, candidatos: number[], tolerancia) -> {valor, preso: number|null}`
  - `inserir(movel, tipo, x, y) -> {ok, movel, id}` — peça solta num vão estica até os limites (refs)
  - `mover(movel, id, x, y, tolerancia, semIma) -> {movel, guias: [{eixo, mm}]}`
  - `editar(movel, id, campo, texto) -> {ok, movel} | {ok:false, erro}` — campos `altura|largura|profundidade|espessura|posicao|recuoFrente`; digitar um comprimento troca o `fim` por `{mm}`
  - `redimensionar(movel, {altura, largura, profundidade}) -> {ok, movel} | {ok:false, erro}`
  - `prender(movel, frenteId, lado: 'esq'|'dir'|'baixo'|'cima', ref: 'caixa'|idDaPeca) -> movel` — vale para toda a pilha quando o lado é externo a ela
  - `apagar(movel, id) -> movel`; `duplicar(movel, id) -> {movel, id}`
  - `historico(inicial) -> {atual(), aplicar(movel), desfazer(), podeDesfazer()}` (até 50)
  - `serializar(movel, feitos) -> string`; `restaurar(string) -> {movel, feitos} | null`

- [ ] **Step 1: teste que falha**, cobrindo: ímã (`ima(371, [373, 400], 10)` → `{valor:373, preso:373}`; fora da tolerância mantém e `preso:null`); candidatos de `mover` = faces, centros e bordas das vizinhas; `semIma` ignora; prateleira inserida no caixote 800 resolve de x 18 a 782 e, após `redimensionar` para largura 1000, de 18 a 982; lateral direita acompanha; divisória apagada faz prateleira e porta presas a ela passarem ao próximo limite, `resolver(...).erros` vazio; `editar` com `''`, `'-3'`, `'12,5'`, `'abc'` → `ok:false` e objeto intacto; espessura 10 → erro; `restaurar('{x')`, `restaurar('{"versao":9}')`, `restaurar(null)` → `null`; ida e volta de `serializar`; desfazer; `prender` o lado `cima` das 2 portas do caixote 1200 × 800 numa prateleira que ocupa y 782–800 (`divideFrente: false`) muda a altura para 790 (vão 18–782 = 764, mais 13 + 13).
- [ ] **Step 2:** `node --test test/movel_edicao.test.js` — Expected: FAIL.
- [ ] **Step 3:** implementar. Em `apagar`, o vão das frentes é recalculado com `MovelFrentes.vaoEm` no centro antigo (a chamada fica em quem usa: `apagar` troca a ref pelo próximo limite sem depender de `movel_frentes`).
- [ ] **Step 4:** `node --test "test/movel*.test.js"` — Expected: PASS.
- [ ] **Step 5:** Commit `feat(montador): edicao, ima, desfazer e rascunho`.

### Task 4: Envio ao orçamento

**Files:**
- Create: `montador_envio.js`
- Test: `test/montador_envio.test.js`

**Interfaces:**
- Consumes: grupos de `MovelFrentes.agrupar`.
- Produces (global `MontadorEnvio`): `ligar({doc, deps: {aplicar(grupo, memoria) -> Promise}}) -> {definir(grupos), itemAdicionado(item), feitos(), restaurarFeitos(lista)}`
- `memoria` = o último item adicionado vindo de um grupo (ou `null`); o envio guarda dele só `detalhes.perfil, acabamento, cor, puxador, acabPux, corPux, tamanhoPux, revestimento, corRevest, divisor`.
- Lista desenhada em `#mv-pendentes` (criado na Task 6): uma linha por grupo — `2 × Porta de giro · Altura 1190 × Largura 394 · par` e botão "Usar" ou marca "Adicionado ✓".

- [ ] **Step 1: teste que falha** com o DOM de mentira no padrão de `test/porta_movel.test.js`: "Usar" chama `aplicar` com o grupo e a memória; `itemAdicionado` com frente, altura, largura e qtd iguais ao grupo em uso marca feito; item diferente não marca; `definir` com a mesma `chave` e `qtd` mantém a marca; medida mudada remove a marca e mostra `O móvel mudou: itens já adicionados ao orçamento não se atualizam sozinhos.`; grupos só vêm de frentes sem erro e a lista avisa `N frente(s) com erro não vão ao orçamento.`
- [ ] **Step 2:** `node --test test/montador_envio.test.js` — Expected: FAIL.
- [ ] **Step 3:** implementar (`definir(grupos, qtdComErro = 0)`).
- [ ] **Step 4:** Expected: PASS.
- [ ] **Step 5:** Commit `feat(montador): lista de frentes para o orcamento`.

### Task 5: Cena 3D e arraste

**Files:**
- Create: `montador3d.js`
- Test: `test/montador3d.test.js`

**Interfaces:**
- Consumes: `Movel`, `MovelFrentes`, `Desenho3D.carregarThree()`, `Desenho3D.webglDisponivel()`.
- Produces (global `Montador3D`):
  - puro: `caixasDaCena(movel, {abertas, selecionado}) -> [{id, tipo, x, y, z, w, h, d, cor, opacidade?, rotacao?: {eixo, pivo, graus}}]` (centro e dimensões, mm)
  - puro: `cotas(movel) -> [{texto, de, ate}]` (`A 1200`, `L 800`, `A 1190`, `L 394`)
  - navegador: `criar(container, {aoSelecionar(id), aoArrastar(id, x, y, semIma), aoArrastarBorda(frenteId, lado, x, y), aoSoltar()}) -> {desenhar(caixas, cotas, guias), vista('frente'|'livre'), ponto(clientX, clientY) -> {x, y}, destruir()}`

- [ ] **Step 1: teste que falha** das partes puras: frente como 4 barras de alumínio + vidro de espessura 4; sobreposta com face à frente da caixa, no tamponado com face em `z = profundidade`; aberta: porta gira no lado da dobradiça, gaveta avança em z, basculante gira no topo; peça selecionada com cor de destaque; rodapé abaixo de y 0; cotas com os textos acima.
- [ ] **Step 2:** `node --test test/montador3d.test.js` — Expected: FAIL.
- [ ] **Step 3:** implementar. Vista "frente" com câmera ortográfica (arraste converte a tela em x, y do plano frontal; a frente selecionada mostra uma alça em cada borda, que solta sobre uma peça chama `prender`); "livre" com perspectiva girando, sem arraste de peças. Pointer Events com `touch-action: none` no quadro. Cotas em vermelho, guias do ímã tracejadas.
- [ ] **Step 4:** Expected: PASS.
- [ ] **Step 5:** Commit `feat(montador): cena 3d e arraste`.

### Task 6: Camada na tela, ligação, documentação e conferência

**Files:**
- Create: `montador_tela.js`, `montador.css`, `docs/regras/montador-movel.md`
- Modify: `orcamentos.html` (botão junto a `#pm-quadro`, linha ~751; scripts após `porta_movel_tela.js`, linha ~1152; ligação junto a `portaMovel`, linha ~1227; `adicionarItem`, linha ~3408; troca de frente, linha ~1377), `CLAUDE.md`
- Test: `test/montador_tela.test.js`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces (global `MontadorTela`): `ligar({doc, armazem, deps: {aplicar(grupo, memoria)}}) -> {mostrar(frente), itemAdicionado(item)}`
- IDs: `mv-abrir` (botão "Montar móvel"), `mv-camada`, `mv-fechar`, `mv-inicio` (altura, largura, profundidade nessa ordem: `mv-altura`, `mv-largura`, `mv-profundidade`; `mv-modelo`), `mv-pecas`, `mv-quadro`, `mv-propriedades`, `mv-movel` (medidas, tamponado por lado, ferragem, folgas, rodapé, cores), `mv-pendentes`, `mv-frente`, `mv-girar`, `mv-abrir-frentes`, `mv-desfazer`, `mv-cotas`, `mv-novo`.
- Rascunho: chave `montador_movel_rascunho`, gravado a cada alteração.
- Em `orcamentos.html`: `async function aplicarFrenteDoMovel(grupo, memoria)` — fecha a camada, troca para `grupo.frente` pelo mesmo caminho do botão de frente, repete as escolhas de `memoria` pela cadeia de combos de `preencherForm` (sem valor salvo, furos nem posição de puxador), escreve Par, Qtd, Altura, Largura disparando os eventos como `porta_movel_tela.usar`, e deixa o preço ser calculado pelo formulário. `adicionarItem` chama `montador.itemAdicionado(item)` depois de `colocarNaLista` dar certo.

- [ ] **Step 1: teste que falha:** `mv-abrir` visível só em `'Porta de giro'`, `'Porta basculante'`, `'Frente de gaveta'`; HTML contém todos os IDs, scripts na ordem `calculo/movel.js`, `calculo/movel_frentes.js`, `montador_envio.js`, `montador3d.js`, `montador_tela.js`; `mv-altura` antes de `mv-largura`; nenhum `innerHTML` em `montador_tela.js`; sem WebGL, a camada mostra mensagem e as propriedades e a lista continuam funcionando.
- [ ] **Step 2:** `node --test test/montador_tela.test.js` — Expected: FAIL.
- [ ] **Step 3:** implementar camada (tela inteira; painéis abaixo do quadro com largura < 900px; botões de peça: clicar insere no centro, arrastar solta no ponto). Propriedades: dobradiça/tampagem na frente e em cada uma das quatro bordas ("Como a frente" por padrão), dobradiça esquerda/direita, medida fixa; tampo/base "entre" ou "por cima"; prateleira "divide a frente".
- [ ] **Step 4:** `npm test` — Expected: PASS, sem falha nova em relação a antes da Task 1 (rodar antes e anotar).
- [ ] **Step 5:** conferir no Edge headless com API simulada: criar o caixote 1200×800, soltar prateleira e 2 portas (cotas 1190 × 394), tamponado 700×1000 (654 × 476), gaveteiro, arrastar com ímã, "Usar" um par e um grupo de Qtd 4 e conferir folhas, espelhamento do puxador e preço pedido ao servidor, adicionar e ver "Adicionado ✓"; largura de tela de celular. Guardar capturas no scratchpad e olhar cada uma.
- [ ] **Step 6:** escrever `docs/regras/montador-movel.md` (contas, limites, o que não foi testado em aparelho real) e a linha do módulo em `CLAUDE.md` (seções 1 e 5), no padrão das demais.
- [ ] **Step 7:** Commit `feat(montador): tela do montador de moveis no orcamento`.
