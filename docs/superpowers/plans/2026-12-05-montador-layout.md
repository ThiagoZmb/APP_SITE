# Montar móvel: novo layout, plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refazer a tela da camada "Montar móvel": 3D em tela quase cheia, biblioteca com desenhos embaixo e um cartão flutuante.

**Architecture:** `montador3d.js` ganha enquadramento na área livre, zoom, contorno de seleção, piso e a posição da peça na tela. Os painéis saem de `montador_tela.js` para `montador_paineis.js`; a biblioteca nasce em `montador_biblioteca.js`. `montador_tela.js` fica com estado, arraste e camada.

**Tech Stack:** HTML/CSS/JS puro, UMD (navegador e Node), Three.js 0.149 por `Desenho3D.carregarThree()`, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-05-montador-layout-design.md`

## Global Constraints
- Não muda: contas, regras de frentes, envio ao orçamento, rascunho; nada no banco; **nenhum dinheiro na camada**.
- Sem bibliotecas novas; desenhos em SVG feitos no projeto; textos só por `textContent` (nunca `innerHTML`); CSP atual.
- **Altura antes da Largura** em toda exibição.
- Cores e fonte de `tema.css`/`DESIGN.md`; botões de pelo menos 40 px; transições discretas, nenhuma com `prefers-reduced-motion`.
- Funciona sem WebGL (biblioteca, cartão e lista continuam).
- Trocar para `?v=202612051800` em todo arquivo `montador*` (e CSS) alterado, em `orcamentos.html`.
- **Não fazer commit nem push sem o dono pedir.** O clique nas peças (já na árvore de trabalho, sem commit) é a base deste plano.
- `npm test`: falhas conhecidas só as do modo atendimento e do selo de entrega (o teste "lote do painel" de `impressao.test.js` falha às vezes; sozinho passa).

## Review Focus
1. Apertar numa peça abre o cartão e muda o enquadramento: arrastar não pode fazer a peça pular (enquadramento congelado até soltar). Conferência no navegador, Task 4.
2. Mudar um campo dentro de uma seção do cartão Móvel não pode fechar a seção nem tirar o foco. Task 2.
3. Esc com o cartão aberto fecha o cartão, não a camada. Task 4.
4. Janela estreita ou baixa: a área ocupada nunca passa de 0,6 por eixo, o móvel não some. Task 1.
5. Peça selecionada que deixa de existir (Desfazer, desligar o lado): cartão fecha e a barrinha some. Task 2.

## Arquivos
| Arquivo | Papel |
|---|---|
| `montador3d.js` | cena: área livre, zoom, contorno, piso, âncora |
| `montador_paineis.js` (novo, global `MontadorPaineis`) | cartão (peça, móvel, lista) e resumo das frentes |
| `montador_biblioteca.js` (novo, global `MontadorBiblioteca`) | faixa de peças com grupos e desenhos |
| `montador_tela.js` | estado, arraste, vista, camada, barrinha |
| `montador.css`, `orcamentos.html` | marcação e visual |

---

### Task 1: Cena 3D

**Files:** Modify `montador3d.js`; Test `test/montador3d.test.js`

**Interfaces (Produces):**
- `enquadrar(caixas, aspecto, livre = {esq:0,dir:0,cima:0,baixo:0})` → `{x0,x1,y0,y1}` do quadro inteiro, com o móvel (e cotas) centrado na área livre.
- `ocupado(quadro, cartao, extras)` → `livre`. `quadro`/`cartao` = retângulos `{left,top,width,height,right,bottom}`; `cartao` null = sem cartão; `extras = {cima, baixo}` em px. Cartão com largura ≥ 80% do quadro conta como `baixo`, senão como `dir`. Cada par (`esq+dir`, `cima+baixo`) limitado a 0,6.
- `ampliar(q, zoom)` → mesmo centro, lados ÷ zoom; `limitarZoom(z)` entre 0,4 e 4.
- `ancora(pontos, w, h)` → `{x, y}` (meio em x, menor y; dentro de 8 px das bordas, y ≥ 56) ou `null` com lista vazia.
- `caixasDaCena`: peça escolhida ganha `selecionada: true` e **mantém a cor**.
- Cena: `livre(l)`, `zoom(passo)` (+1 multiplica por 1,25; −1 divide; 0 volta a 1), `avisos.aoRender(ancoraDaSelecionada | null)` ao fim de cada desenho; `vista()` volta o zoom a 1; roda do mouse chama o zoom; `desenhar(...)` como hoje, mas o id selecionado vem das caixas.

- [ ] **Step 1: testes que falham**

```js
test('área livre: o móvel fica centrado no espaço que sobra do cartão', () => {
  const caixas = C.caixasDaCena(portas(), {});
  const cheio = C.enquadrar(caixas, 2), q = C.enquadrar(caixas, 2, { esq: 0, dir: 0.4, cima: 0, baixo: 0 });
  const meio = r => (r.x0 + r.x1) / 2, larg = r => r.x1 - r.x0;
  assert.ok(Math.abs((q.x0 + larg(q) * 0.3) - meio(cheio)) < 1e-6);
  assert.ok(Math.abs(larg(q) / (q.y1 - q.y0) - 2) < 1e-6);
});
test('ocupado: cartão ao lado conta à direita, folha embaixo conta embaixo, nunca passa de 0,6', () => {
  const q = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500 };
  const lado = { left: 660, top: 60, width: 320, height: 400, right: 980, bottom: 460 };
  assert.deepEqual(C.ocupado(q, lado, { cima: 50, baixo: 0 }), { esq: 0, dir: 0.34, cima: 0.1, baixo: 0 });
  const folha = { left: 0, top: 250, width: 1000, height: 250, right: 1000, bottom: 500 };
  const f = C.ocupado(q, folha, { cima: 100, baixo: 0 });
  assert.equal(f.dir, 0);
  assert.ok(f.cima + f.baixo <= 0.6 + 1e-9);
  assert.deepEqual(C.ocupado(q, null, { cima: 0, baixo: 0 }), { esq: 0, dir: 0, cima: 0, baixo: 0 });
});
test('zoom em volta do centro, com limites; âncora acima da peça, presa na tela', () => {
  assert.deepEqual(C.ampliar({ x0: 0, x1: 100, y0: 0, y1: 200 }, 2), { x0: 25, x1: 75, y0: 50, y1: 150 });
  assert.deepEqual([C.limitarZoom(9), C.limitarZoom(0.01)], [4, 0.4]);
  assert.deepEqual(C.ancora([{ x: 100, y: 300 }, { x: 200, y: 120 }], 800, 600), { x: 150, y: 120 });
  assert.deepEqual(C.ancora([{ x: -50, y: 2 }], 800, 600), { x: 8, y: 56 });
  assert.equal(C.ancora([], 800, 600), null);
});
```
No teste existente "peça selecionada com cor de destaque": passa a exigir `da(c,1)[0].selecionada === true`, `da(c,2)[0].selecionada` ausente e a mesma `cor` com e sem seleção. Em `test/montador_tela.test.js`, o teste do rodapé passa a procurar `c.id === 'rodape' && c.selecionada`.

- [ ] **Step 2:** `node --test test/montador3d.test.js` → FAIL (`C.ocupado is not a function`).
- [ ] **Step 3:** implementar. Perspectiva: olhar o centro da área livre e deslocar com `camera.setViewOffset(w, h, -(esq-dir)/2*w, -(cima-baixo)/2*h, w, h)`. Contorno: barras finas (≈3 px) nas 12 arestas, `CORES.selecao`, `depthTest:false`, no mesmo grupo (gira junto com a frente aberta); o vidro não ganha contorno próprio. Piso: plano horizontal em `y` = menor y das caixas − 1, textura de canvas com gradiente radial escuro e transparente, fora de `c.malhas` (não é clicável). Luz: ambiente 0,45, `HemisphereLight` 0,35, direcional principal 0,5; `CORES.interior = '#e4e0d8'`. Durante arraste o quadro e a área livre ficam congelados; ao soltar (mesmo sem mover) redesenha.
- [ ] **Step 4:** `node --test "test/montador*.test.js"` → PASS.

---

### Task 2: Cartão, lista e resumo

**Files:** Create `montador_paineis.js`; Modify `montador_tela.js`; Test `test/montador_tela.test.js`

**Interfaces (Produces):**
- `MontadorPaineis.arvore(movel)` → `[{grupo:'Caixa'|'Interior'|'Frentes', itens:[{id, texto}]}]`; Caixa = lateral, tampo, base, fundo, `'tamp-<lado>'` ligados, `'rodape'`; texto como hoje (`Prateleira nº 6`, `Porta de giro nº 8: 1190 × 394`, `Tamponamento em cima`, `Rodapé`).
- `MontadorPaineis.ligar({ doc, ctx })` → `{ desenhar(modo) }`; `ctx = { movel(), sel(), selecionar(id), commit(movel), tentar(r), apagar(), duplicar() }`; `modo` = `'peca' | 'movel' | 'lista' | null`.
- DOM: `#mv-cartao` (hidden quando `modo` null), `#mv-cartao-titulo`, `#mv-cartao-fechar`, `#mv-propriedades` (modo peça), `#mv-movel` (modo móvel), `#mv-lista` (modo lista), `#mv-resumo` (grupos `2 × Porta de giro: 1190 × 394`, avisos e contagem de erros; cada grupo é botão que seleciona a primeira frente dele), `#mv-levar` (texto `Levar ao orçamento` ou `Levar ao orçamento (2)` com a soma das quantidades; desabilitado sem frentes), `#mv-ver-movel`, `#mv-ver-pecas` (`aria-pressed`).
- Estado em `montador_tela.js`: `sel` e `painel` (`'movel'|'lista'|null`); modo = `sel !== null ? 'peca' : painel`. Escolher peça zera `painel`; abrir Móvel/Peças zera `sel`; o mesmo botão de novo fecha; ✕ zera os dois.
- Cartão Móvel: seções `<details>` "Medidas" (aberta de início), "Dobradiças e folgas", "Tamponamento", "Rodapé", "Cores (só no desenho)"; as abertas são lembradas entre redesenhos. Cartão peça: espessura vira grupo de botões `9 12 15 18` (`aria-pressed`); os demais controles como hoje; botões `Duplicar` (só peça/frente) e `Apagar`; some "Ver a lista".

- [ ] **Step 1: testes que falham**

```js
test('cartão: fechado de início; abre com a peça, com Móvel ou com Peças; fecha no ✕', () => {
  const t = comCena();
  t.criarMovel();
  assert.equal(t.no('mv-cartao').hidden, true);
  t.cena.clicar(1);
  assert.equal(t.no('mv-cartao').hidden, false);
  assert.equal(t.no('mv-propriedades').hidden, false);
  assert.equal(t.no('mv-movel').hidden, true);
  t.no('mv-ver-movel').disparar('click');
  assert.deepEqual([t.no('mv-propriedades').hidden, t.no('mv-movel').hidden], [true, false]);
  t.no('mv-ver-movel').disparar('click');
  assert.equal(t.no('mv-cartao').hidden, true);
  t.no('mv-ver-pecas').disparar('click');
  t.botao('mv-lista', 'Fundo nº 5').disparar('click');
  assert.ok(t.textos('mv-propriedades').includes('Fundo'));
  t.no('mv-cartao-fechar').disparar('click');
  assert.equal(t.no('mv-cartao').hidden, true);
});
test('árvore: caixa, interior e frentes, com tamponamento e rodapé', () => {
  const P = require('../montador_paineis.js');
  let m = M.novo({ altura: 700, largura: 1000, profundidade: 450, modelo: 'tamponado' }).movel;
  m = { ...m, rodape: { altura: 100, recuo: 50 } };
  const a = P.arvore(m);
  assert.deepEqual(a.map(g => g.grupo), ['Caixa', 'Interior', 'Frentes']);
  assert.ok(a[0].itens.some(i => i.id === 'tamp-cima' && i.texto === 'Tamponamento em cima'));
  assert.ok(a[0].itens.some(i => i.id === 'rodape'));
});
test('resumo e botão de levar contam as frentes; clicar no grupo seleciona', () => {
  const t = comCena();
  t.criarMovel();
  assert.equal(t.no('mv-levar').disabled, true);
  t.botao('mv-pecas', 'Porta').disparar('click');
  t.botao('mv-pecas', 'Porta').disparar('click');
  assert.equal(t.no('mv-levar').textContent, 'Levar ao orçamento (2)');
  t.no('mv-cartao-fechar').disparar('click');
  t.botao('mv-resumo', '2 × Porta de giro: 1190 × 394').disparar('click');
  assert.ok(t.textos('mv-propriedades').includes('Altura 1190 × Largura 394 mm'));
  t.no('mv-levar').disparar('click');
  assert.equal(t.no('mv-camada').hidden, true);
});
test('seção aberta continua aberta depois de editar; seleção que deixa de existir fecha o cartão', () => {
  const t = comCena();
  t.criarMovel();
  t.no('mv-ver-movel').disparar('click');
  const secao = () => t.secao('mv-movel', 'Tamponamento');
  secao().open = true; secao().disparar('toggle');
  const marca = t.achar('mv-movel', 'Em cima'); marca.checked = true; marca.disparar('change');
  assert.equal(secao().open, true);
  t.cena.clicar('tamp-cima');
  t.no('mv-desfazer').disparar('click');
  assert.equal(t.no('mv-cartao').hidden, true);
});
test('espessura por botões', () => {
  const t = comCena();
  t.criarMovel();
  t.cena.clicar(1);
  t.botao('mv-propriedades', '15').disparar('click');
  assert.equal(t.rascunho().movel.pecas.find(p => p.id === 1).espessura, 15);
});
```
Apoio no teste: `tela()` ganha `secao(id, titulo)` (nó `details` cujo primeiro filho `summary` tem o texto). Ajustar os testes existentes: onde se lia a lista "Peças do móvel" em `mv-propriedades`, exigir `mv-cartao` escondido; "Levar ao orçamento" é `#mv-levar`; avisos de cobertura leem `mv-resumo`; `mv-corpo` continua.

- [ ] **Step 2:** `node --test test/montador_tela.test.js` → FAIL.
- [ ] **Step 3:** mover para `montador_paineis.js` os auxiliares `elem/botao/campo/entrada/escolha/marca/ferragem/comNumero/mudar` e os painéis; no Node, `montador_tela.js` o carrega por `require`.
- [ ] **Step 4:** `node --test "test/montador*.test.js" "test/movel*.test.js"` → PASS.

---

### Task 3: Biblioteca com desenhos

**Files:** Create `montador_biblioteca.js`; Modify `montador_tela.js` (sai `paleta()`); Test `test/montador_biblioteca.test.js`

**Interfaces (Produces):**
- `GRUPOS = [['Caixa',['lateral','tampo','base','fundo','rodape']], ['Interior',['prateleira','divisoria','divisaoH','divisaoV']], ['Frentes',['porta','gaveta','basculante']]]`
- `NOMES` (os rótulos de hoje) e `ICONES[tipo]` = lista de `[tagSVG, atributos]` num `viewBox` `0 0 48 48`, usando `currentColor`.
- `ligar({ doc, deps: { inserir(tipo), soltar(tipo, x, y) } })`: abas em `#mv-grupos` (`aria-pressed`, "Caixa" ativa); em `#mv-pecas` um bloco por grupo (só o ativo visível); cada botão tem `textContent` = nome e, se `doc.createElementNS` existir, o SVG. Clique insere; arrasto de 8 px ou mais chama `soltar` com o ponto final (sem inserir pelo clique).

- [ ] **Step 1: testes que falham**

```js
const B = require('../montador_biblioteca.js');
test('toda peça aparece num grupo, uma vez, com nome e desenho', () => {
  const tipos = B.GRUPOS.flatMap(g => g[1]);
  assert.deepEqual(B.GRUPOS.map(g => g[0]), ['Caixa', 'Interior', 'Frentes']);
  assert.equal(tipos.length, 12);
  assert.equal(new Set(tipos).size, 12);
  for (const t of tipos) { assert.ok(B.NOMES[t], t); assert.ok(B.ICONES[t].length > 0, t); }
});
```
E em `montador_tela.test.js`: clicar na aba "Frentes" deixa visível só o bloco das frentes.

- [ ] **Step 2:** `node --test test/montador_biblioteca.test.js` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar; os desenhos mostram um caixote em linhas com a peça preenchida.
- [ ] **Step 4:** `node --test "test/montador*.test.js"` → PASS.

---

### Task 4: Layout, ligação e conferência

**Files:** Modify `orcamentos.html` (bloco `#mv-camada` e scripts), `montador.css`, `montador_tela.js`, `docs/regras/montador-movel.md`, `CLAUDE.md` (linha do montador na seção 1); Test `test/montador_tela.test.js`

**Interfaces (Consumes):** Tasks 1 a 3.

**Marcação:** `.mv-topo` (título, `#mv-titulo-medidas` = `A 1200 × L 800 × P 450`, `#mv-ver-movel`, `#mv-ver-pecas`, `#mv-desfazer`, `#mv-novo`, `#mv-levar`, `#mv-fechar` "✕" com `aria-label="Fechar"`); `#mv-inicio` com três cartões `#mv-modelo-caixote`, `#mv-modelo-tamponado`, `#mv-modelo-vazio` (SVG estático, `aria-pressed`) que escrevem em `<input type="hidden" id="mv-modelo" value="caixote">`; `#mv-corpo` = `.mv-palco` (`#mv-quadro`, `#mv-vista` com `#mv-frente`, `#mv-girar` "3D", `#mv-abrir-frentes`, `#mv-cotas`, `#mv-menos`, `#mv-ajustar` "Ajustar", `#mv-mais`; `#mv-acoes-peca` com `#mv-duplicar`, `#mv-apagar`; `#mv-resumo`; `#mv-cartao`; `#mv-msg`) + `.mv-biblioteca` (`#mv-grupos`, `#mv-pecas`). Scripts, nesta ordem: `movel`, `movel_frentes`, `montador_envio`, `montador3d`, `montador_biblioteca`, `montador_paineis`, `montador_tela`.

**Comportamento:** antes de cada desenho, `cena.livre(Cena.ocupado(retQuadro, cartaoAberto ? retCartao : null, {cima: 56, baixo: 0}))`; `aoRender` posiciona `#mv-acoes-peca` (escondida sem seleção, durante arraste, ou seleção `'rodape'`/`'tamp-*'` mostra só Apagar); Esc fecha o cartão se aberto, senão a camada; `#mv-frente`/`#mv-girar`/`#mv-cotas`/`#mv-abrir-frentes` com `aria-pressed`; sem WebGL `#mv-vista` e a barrinha somem.

**CSS:** palco com fundo de estúdio (gradiente radial sobre `var(--bg)`); vista e cartão flutuantes com borda `var(--border-color)` e sombra; cartão de 320 px à direita, com rolagem própria; biblioteca em faixa de altura fixa, peças em cartões de 88 × 84 px com rolagem lateral; até 899 px o cartão vira folha inferior (`max-height: 50%`, largura toda) e a barra de cima quebra linha.

- [ ] **Step 1: testes que falham:** atualizar o teste de `orcamentos.html` com os IDs e a ordem de scripts acima; e

```js
test('Esc fecha primeiro o cartão e só depois a camada; título mostra altura antes da largura', () => {
  const t = comCena();
  t.criarMovel();
  assert.equal(t.no('mv-titulo-medidas').textContent, 'A 1200 × L 800 × P 450');
  t.cena.clicar(1);
  t.tecla('Escape');
  assert.deepEqual([t.no('mv-cartao').hidden, t.no('mv-camada').hidden], [true, false]);
  t.tecla('Escape');
  assert.equal(t.no('mv-camada').hidden, true);
});
test('cartões de modelo escolhem o começo', () => {
  const t = tela();
  t.no('mv-abrir').disparar('click');
  t.no('mv-modelo-tamponado').disparar('click');
  assert.equal(t.no('mv-modelo').value, 'tamponado');
});
```
(`tela()` passa a guardar o ouvinte de `keydown` do documento e expõe `tecla(key)`.)

- [ ] **Step 2:** `node --test test/montador_tela.test.js` → FAIL.
- [ ] **Step 3:** implementar marcação, CSS e ligação; atualizar docs e `?v=`.
- [ ] **Step 4:** `npm test` → só as falhas conhecidas.
- [ ] **Step 5: navegador** (Edge sem janela, API simulada, 1440 × 900 e 390 × 844): fotos do início, caixote com 2 portas, vista 3D com peça selecionada, cartão Móvel, lista, aba Frentes, celular com a folha aberta. Conferir: sem erro no console; apertar e arrastar a prateleira com o cartão fechado move-a pelo mesmo deslocamento do ponteiro (sem pulo); o móvel não fica sob o cartão; "Usar" no formulário continua preenchendo; rolagem lateral da página inexistente em 390 px.
