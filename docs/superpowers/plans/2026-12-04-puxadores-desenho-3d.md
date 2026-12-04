# Desenho 3D dos puxadores Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produtos da classe Puxador ganham a aba "Desenho 3D" e o 3D do orçamento mostra o formato real do puxador.

**Architecture:** O desenho do puxador é uma seção a mais na biblioteca existente (`tipo: 'puxador'`, com `canalVidro` no Total ou `apoio` no Sobreposto/Embutido), na mesma tabela e rotas. `desenho3d.js` extruda a seção (Total troca a barra do perfil daquele lado; os outros são presos à face da porta). A extração pelos pixels e o editor são os mesmos dos perfis, com o encaixe marcado por clique.

**Tech Stack:** JS puro (módulos UMD), Express + mysql2, Three.js (já carregado por `Desenho3D`), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-04-puxadores-desenho-3d-design.md`

## Global Constraints

- Mesma tabela `web_perfil_secoes`, mesmas rotas, permissão `perfis.desenho`; sem tabela nem coluna nova; nenhuma tabela do VB alterada.
- O servidor decide tipo e encaixe pelo cadastro (`CLASSE`, `TIPO_PUXADOR`), nunca pelo corpo.
- Preço, peso, corte, PDF, etiquetas e desenho 2D não mudam. Nenhum dinheiro no 3D.
- Puxador sem desenho (ou com desenho que não vale mais) = o bloco de hoje, caixa por caixa.
- Vidro sempre 4 mm. Altura antes da Largura em tudo o que a pessoa vê.
- Texto na tela via `textContent`; cores pelas variáveis do tema (`DESIGN.md`); sem `innerHTML` com dado da API.
- Trabalho direto na `main`; commit só com autorização do dono, push nunca sem pedido. Os passos "Commit" valem apenas se autorizado.
- Publicação: servidor primeiro (*Manual Deploy* no Render), depois o front.

## Review Focus

- Imagem do corte desenhada deitada: virar na horizontal/vertical não resolve; a pessoa precisa de "Girar 90°" (acréscimo meu à spec, só no Sobreposto/Embutido). Teste na Task 5.
- Puxador com `TIPO_PUXADOR` vazio, `'0'` ou texto antigo: o servidor recusa com a orientação de escolher o tipo; o 3D segue em bloco. Testes nas Tasks 1 e 2.
- Porta de correr com puxador saliente: a folha vizinha não pode ser atravessada (saliência limitada a 6 mm quando há 2 folhas ou mais). Teste na Task 3.
- Puxador Total largo em folha estreita: vidro e travessas nunca com medida negativa. Teste na Task 3.
- Clique de apoio fora do desenho: o ponto é preso à caixa da seção, nunca gera seção inválida. Teste na Task 4.

---

### Task 1: Modelo da seção de puxador

**Files:**
- Modify: `calculo/perfil_secoes.js`
- Test: `test/puxador_secoes.test.js` (novo); `test/trilho_secoes.test.js:61`

**Interfaces:**
- Produces:
  - `tipoDaClasse('Puxador') === 'puxador'`
  - `ehPuxador(secao): boolean`
  - `encaixeDoTipo(tipoPuxador): 'canal' | 'apoio' | null` (contém TOTAL → canal; contém EMBUTIDO ou SOBREPOSTO → apoio; sem diferenciar caixa)
  - `especieDoDesenho(classe, tipoPuxador): 'perfil' | 'trilho' | 'pux-total' | 'pux-apoio' | 'pux-sem-tipo' | null`
  - `puxadorPorModelo(modelo)`, `listaPuxadores()`; `registrar`/`substituirTodas` guardam puxadores em mapa próprio
  - Seção: `{ ..., tipo:'puxador', junta:'reta', canalVidro:{x0,x1,y0} }` **ou** `{ ..., tipo:'puxador', junta:'reta', apoio:[x,y] }`

- [ ] **Step 1: Teste que falha** (`test/puxador_secoes.test.js`)

```js
const base = extra => ({ versao: 2, tipo: 'puxador', codigo: 80, modelo: 'PX', largura: 24, altura: 30, parede: 1.5,
  contorno: [[0, 0], [24, 0], [24, 30], [0, 30]], vazados: [], ...extra });
const apoio = base({ apoio: [4, 10] }), total = base({ canalVidro: { x0: 2, x1: 8, y0: 20 } });

test('classe e tipo do puxador', () => {
  assert.equal(PS.tipoDaClasse(' puxador '), 'puxador');
  for (const [t, e] of [['Total', 'canal'], ['PUXADOR TOTAL', 'canal'], ['Sobreposto', 'apoio'], ['embutido', 'apoio'], ['', null], ['0', null], ['Lateral', null], [null, null]]) assert.equal(PS.encaixeDoTipo(t), e, String(t));
  assert.equal(PS.especieDoDesenho('Puxador', 'Total'), 'pux-total');
  assert.equal(PS.especieDoDesenho('Puxador', 'Embutido'), 'pux-apoio');
  assert.equal(PS.especieDoDesenho('Puxador', ''), 'pux-sem-tipo');
  assert.equal(PS.especieDoDesenho('Perfil', ''), 'perfil');
  assert.equal(PS.especieDoDesenho('Trilhos', ''), 'trilho');
  assert.equal(PS.especieDoDesenho('Revestimento', ''), null);
});
test('puxador exige canal OU apoio, nunca os dois nem nenhum', () => {
  assert.deepEqual(PS.validar(PS.normalizar(apoio)), []);
  assert.deepEqual(PS.validar(PS.normalizar(total)), []);
  assert.ok(PS.validar(PS.normalizar(base({}))).length);
  assert.ok(PS.validar(PS.normalizar(base({ apoio: [4, 10], canalVidro: total.canalVidro }))).length);
  for (const ruim of [[25, 1], [-1, 0], [1], 'x']) assert.ok(PS.validar(PS.normalizar(base({ apoio: ruim }))).some(e => /apoio/.test(e)), JSON.stringify(ruim));
});
test('normalizar: junta sempre reta no puxador; perfil não guarda apoio', () => {
  assert.equal(PS.normalizar({ ...total, junta: 'meia_esquadria' }).junta, 'reta');
  assert.ok(!('canalVidro' in PS.normalizar(apoio)));
  assert.ok(!('apoio' in PS.normalizar({ ...PS.semente1036(), apoio: [1, 1] })));
});
test('biblioteca própria: puxador nunca é perfil nem trilho, mesmo com o mesmo modelo', () => {
  PS.substituirTodas([PS.semente1036(), { ...apoio, modelo: '1036' }]);
  assert.equal(PS.porModelo('1036').tipo, undefined);
  assert.equal(PS.puxadorPorModelo(' 1036 ').tipo, 'puxador');
  assert.equal(PS.trilhoPorModelo('1036'), null);
  assert.equal(PS.lista().length, 1);
  assert.equal(PS.listaPuxadores().length, 1);
});
```

- [ ] **Step 2:** `node --test test/puxador_secoes.test.js` → FAIL (`encaixeDoTipo is not a function`).
- [ ] **Step 3:** Implementar. `TIPOS_DA_CLASSE.PUXADOR = 'puxador'`; `validar` aceita `tipo 'puxador'` com as mensagens `'puxador precisa do canal do vidro ou do ponto de apoio (um dos dois)'` e `'ponto de apoio inválido (dentro da seção)'`; atualizar o comentário de cabeçalho do arquivo. Em `trilho_secoes.test.js:61` trocar `null` por `'puxador'`.
- [ ] **Step 4:** `node --test test/puxador_secoes.test.js test/perfil_secoes.test.js test/trilho_secoes.test.js` → PASS.
- [ ] **Step 5: Commit** `feat: seção de puxador na biblioteca`

---

### Task 2: Gravação pelo cadastro

**Files:**
- Modify: `rotas/perfil_secoes.js` (PUT)
- Test: `test/perfil_secoes_rotas.test.js`

**Interfaces:**
- Consumes: `tipoDaClasse`, `encaixeDoTipo`, `normalizar`, `validar` (Task 1)
- Produces: `PUT /perfil_secoes/:codigo` aceita puxador; resposta igual à de hoje

- [ ] **Step 1: Teste que falha.** O pool falso passa a casar `SELECT CODIGO, MODELO, CLASSE, TIPO_PUXADOR FROM cadastro_de_produtos`. `PRODUTOS`: 80 `{CLASSE:'Puxador', TIPO_PUXADOR:'Total'}`, 81 `'Sobreposto'`, 82 `''`, 83 `'0'`, 90 `{CLASSE:'Revestimento'}`. Remover a linha antiga que espera 422 para o 80 e usar o 90.

```js
test('PUT puxador: o cadastro decide o encaixe', async t => {
  const { put, estado } = await preparar(t);
  const semCanal = secaoBoa({ canalVidro: undefined, apoio: [2, 3] });
  let r = await put('/perfil_secoes/80', secaoBoa({ junta: 'meia_esquadria' }));
  assert.equal(r.status, 200);
  let s = (await r.json()).secao;
  assert.equal(s.tipo, 'puxador'); assert.equal(s.junta, 'reta'); assert.ok(s.canalVidro && !s.apoio);
  assert.equal((await put('/perfil_secoes/80', semCanal)).status, 400);        // Total pede canal
  r = await put('/perfil_secoes/81', semCanal);
  assert.equal(r.status, 200); assert.deepEqual((await r.json()).secao.apoio, [2, 3]);
  assert.equal((await put('/perfil_secoes/81', secaoBoa())).status, 400);      // Sobreposto pede apoio
  assert.equal((await put('/perfil_secoes/81', secaoBoa({ apoio: [2, 3] }))).status, 400); // os dois
  for (const c of [82, 83]) {
    r = await put('/perfil_secoes/' + c, semCanal);
    assert.equal(r.status, 422); assert.match((await r.json()).error, /Tipo de puxador/);
  }
  assert.equal((await put('/perfil_secoes/90', secaoBoa())).status, 422);
  // o tipo enviado pelo corpo não vale
  r = await put('/perfil_secoes/14', secaoBoa({ tipo: 'puxador', apoio: [1, 1] }));
  assert.equal(r.status, 200); s = (await r.json()).secao;
  assert.equal(s.tipo, undefined); assert.equal(s.apoio, undefined);
});
```

- [ ] **Step 2:** `node --test test/perfil_secoes_rotas.test.js` → FAIL (80 responde 422).
- [ ] **Step 3:** Na rota: `SELECT CODIGO, MODELO, CLASSE, TIPO_PUXADOR`; `tipo` enviado a `normalizar` = `tipoDaClasse` (`'perfil'` → `undefined`). Puxador sem `encaixeDoTipo` → 422 `'Escolha o Tipo de puxador no cadastro (Total, Sobreposto ou Embutido), salve o produto e volte ao desenho.'`; encaixe do corpo diferente do exigido → 400 `'Desenho inválido: puxador Total exige o canal do vidro (sem ponto de apoio).'` ou `'... Sobreposto/Embutido exige o ponto de apoio (sem canal do vidro).'`. O 422 de classe vira `'Só produtos da classe Perfil, Trilhos ou Puxador têm desenho de seção.'`. Atualizar o comentário do topo.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** `feat: gravar desenho de puxador`

---

### Task 3: Puxador desenhado no 3D

**Files:**
- Modify: `desenho3d.js` (`normalizarGeometria`, `montarCaixas`), `apresentacao_cena.js` (`montarFolha` e o bloco de correr), `orcamentos.html` (`geometria3D`)
- Test: `test/puxador_3d.test.js` (novo)

**Interfaces:**
- Consumes: `puxadorPorModelo`, `ehPuxador`, `corDoPerfil` (Task 1)
- Produces:
  - `geo.puxador` aceita `{ tem, tipo, tamanho, modelo?: string, acabamento?: string, total?: boolean (cadastro é Total), secao?: seção injetada }`
  - `geo.salienciaMax?: number` (mm): achata o que a seção de apoio passa de `apoio[0]` para no máximo isso
  - A seção vale só se `canalVidro ? puxador.total : !puxador.total`
  - Caixas desenhadas: `{ id:'f{n}-pux{k}', tipo:'puxador', posicao, secao, comprimento, origem, eixos, junta, cor, x,y,z,w,h,d }`

Geometria que os testes fixam (T = espessura da porta, P = largura do perfil, x0 = borda esquerda da folha):

- **Apoio:** `sx = [0,0,1]`; `origem.z = zc + T/2 - apoio[0]`; a borda da porta fica em `apoio[1]` ao longo de `sy`. `sy`/`sz` por lado são os mesmos das peças do perfil (esq, dir, topo, base). O trecho ao longo do lado é o de `retanguloPuxador`.
- **Total:** cada lado com posição de puxador troca a peça `perfil-{lado}` pela seção do puxador, na mesma moldura (mesmos comprimentos, `sy`, `sz`, junta **do perfil**), com `P` daquele lado = `secao.altura`; `zIni` do puxador faz o meio do canal dele coincidir com o plano do vidro; com `vidroNaFrente` a seção é virada por `virarSecao`. Vidro, travessas, divisores e furos usam a largura e o recuo (`canalVidro.y0`) de cada lado; nenhuma medida fica negativa.

- [ ] **Step 1: Testes que falham.** Porta base: 1 folha, altura 1000, largura 400, sem perfil.

```js
const APOIO = { versao: 2, tipo: 'puxador', modelo: 'SOB', largura: 24, altura: 30, parede: 1.5, contorno: [[0,0],[24,0],[24,30],[0,30]], vazados: [], apoio: [4, 10] };
const TOTAL = { versao: 2, tipo: 'puxador', modelo: '1013', largura: 20, altura: 50, parede: 1.5, contorno: [[0,0],[20,0],[20,50],[0,50]], vazados: [], canalVidro: { x0: 2, x1: 8, y0: 30 } };
const porta = (pux, posicoes, extra = {}) => ({ altura: 1000, largura: 400, folhas: [{ largura: 400, posicoes }], puxador: { tem: true, tipo: 'sobreposto', tamanho: 200, ...pux }, ...extra });
const caixa = (r, id) => r.caixas.find(c => c.id === id);

test('apoio: presa à face da frente nos quatro lados', () => {
  const casos = {
    'LATERAL ESQUERDA CENTRO': { origem: [-210, 400, 16], sy: [1,0,0], sz: [0,1,0], x: -195, y: 500, w: 30, h: 200 },
    'LATERAL DIREITA CENTRO': { origem: [210, 600, 16], sy: [-1,0,0], sz: [0,-1,0], x: 195, y: 500, w: 30, h: 200 },
    'TOPO CENTRO': { origem: [-100, 1010, 16], sy: [0,-1,0], sz: [1,0,0], x: 0, y: 995, w: 200, h: 30 },
    'BASE CENTRO': { origem: [100, -10, 16], sy: [0,1,0], sz: [-1,0,0], x: 0, y: 5, w: 200, h: 30 }
  };
  for (const [nome, e] of Object.entries(casos)) {
    const c = caixa(D3.montarCaixas(porta({ secao: APOIO }, [nome])), 'f1-pux1');
    assert.deepEqual(c.origem, e.origem, nome);
    assert.deepEqual([c.eixos.sy, c.eixos.sz, c.comprimento], [e.sy, e.sz, 200], nome);
    assert.deepEqual([c.x, c.y, c.z, c.w, c.h, c.d], [e.x, e.y, 28, e.w, e.h, 24], nome);
  }
});
test('Total troca a barra do perfil daquele lado e alinha o canal com o vidro', () => {
  const r = D3.montarCaixas(porta({ secao: TOTAL, tipo: 'outro', total: true }, ['LATERAL ESQUERDA TOTAL']));
  assert.equal(caixa(r, 'f1-perfil-esq'), undefined);
  const p = caixa(r, 'f1-pux1');
  assert.deepEqual([p.origem, p.comprimento, p.eixos.sy], [[-200, 0, -5], 1000, [1,0,0]]);
  const v = caixa(r, 'f1-vidro'); assert.deepEqual([v.x, v.w, v.h, v.z], [-7.5, 325, 910, 0]);
  const t = caixa(r, 'f1-perfil-topo'); assert.deepEqual([t.x, t.w], [2.5, 305]);
  const com = D3.montarCaixas(porta({ secao: TOTAL, tipo: 'outro', total: true }, ['LATERAL ESQUERDA TOTAL'], { perfil: '1036' }));
  assert.ok(Math.abs(caixa(com, 'f1-pux1').origem[2] - (-10.7)) < 1e-9);
  assert.equal(caixa(com, 'f1-pux1').junta, 'meia_esquadria');
});
test('desenho que não combina com o tipo atual não vale: volta o bloco', () => {
  const bloco = D3.montarCaixas(porta({}, ['LATERAL ESQUERDA CENTRO'])).caixas;
  assert.deepEqual(D3.montarCaixas(porta({ secao: TOTAL }, ['LATERAL ESQUERDA CENTRO'])).caixas, bloco);
  assert.equal(caixa(D3.montarCaixas(porta({ secao: APOIO, total: true }, ['LATERAL ESQUERDA CENTRO'])), 'f1-pux1').secao, undefined);
});
test('busca pelo modelo e cor: acabamento do desenho, senão o escuro', () => {
  PS.registrar({ ...APOIO, codigo: 81, cores: { porAcabamento: { Preto: '#101010' } } });
  assert.equal(caixa(D3.montarCaixas(porta({ modelo: 'sob', acabamento: 'preto' }, ['LATERAL ESQUERDA CENTRO'])), 'f1-pux1').cor, '#101010');
  assert.equal(caixa(D3.montarCaixas(porta({ modelo: 'SOB' }, ['LATERAL ESQUERDA CENTRO'])), 'f1-pux1').cor, D3.CORES.puxador);
});
test('correr: saliência limitada; folha estreita não gera medida negativa', () => {
  const c = caixa(D3.montarCaixas(porta({ secao: APOIO }, ['LATERAL ESQUERDA CENTRO'], { salienciaMax: 6 })), 'f1-pux1');
  assert.equal(c.d, 10); assert.equal(Math.max(...c.secao.contorno.map(p => p[0])), 10);
  const e = porta({ secao: TOTAL, tipo: 'outro', total: true }, ['LATERAL ESQUERDA TOTAL', 'LATERAL DIREITA TOTAL'], { divH: 1, divV: 1 });
  e.largura = e.folhas[0].largura = 80;
  assert.ok(D3.montarCaixas(e).caixas.every(x => x.tipo === 'furo' || (x.w >= 0 && x.h >= 0)));
});
```

Mais um teste sobre `apresentacao_cena.montar` com `frente: 'Porta de Correr'`, 2 folhas e `geo.puxador.secao = APOIO`: toda caixa de puxador tem `d <= 10`; com `frente: 'Porta de giro'`, `d === 24`. E, sobre o texto de `orcamentos.html` (`geometria3D`): contém `modelo: val('f-puxador')`, `acabamento: val('f-acab-pux')`, `total: nativoTotal()`.

- [ ] **Step 2:** `node --test test/puxador_3d.test.js` → FAIL.
- [ ] **Step 3:** Implementar conforme a geometria acima. Sem seção válida, o código de hoje fica como está. `apresentacao_cena.js`: passar `salienciaMax: 6` quando a frente é correr e `dados.geo.folhas.length > 1`; o aperto de `d`/`x` do correr passa a ignorar caixas com `secao`.
- [ ] **Step 4:** `node --test test/puxador_3d.test.js test/desenho3d*.test.js test/apresentacao*.test.js test/porta3d*.test.js` → PASS.
- [ ] **Step 5: Commit** `feat: puxador desenhado no 3D`

---

### Task 4: Extração pela imagem

**Files:**
- Modify: `calculo/perfil_imagem.js` (`montarProposta`), `calculo/perfil_pixels.js` (`extrair`)
- Test: `test/puxador_extracao.test.js` (novo)

**Interfaces:**
- Consumes: Task 1
- Produces:
  - `montarProposta(leitura, meta)` com `meta.tipo:'puxador'`, `meta.encaixe:'canal'|'apoio'`, `meta.cliqueApoio?: [px,py]`
  - Sem clique no apoio: `{ ok:false, erros:['Clique no ponto de apoio: o ponto do desenho que encosta no canto da porta, onde a face da frente encontra a borda.'], rascunho (sem apoio), calibracao, sobreposicao }`
  - Com apoio: `secao.apoio` em mm; `sobreposicao.apoio: [px,py]`
  - `extrair(an, opc)` com `opc.tipo:'puxador'`, `opc.encaixe`, `opc.cliqueApoio`; sem apoio devolve `etapa:'apoio'`
- Regra do encaixe: vértice do contorno a até 3% do maior lado do desenho (px) → o apoio é esse vértice; senão o ponto clicado convertido em mm; sempre preso à caixa da seção.

- [ ] **Step 1: Testes que falham** (leitura sintética de 10 px/mm)

```js
const cota = (valor, p1, p2) => ({ texto: String(valor), valor, p1, p2, incerteza: 'alta' });
const leitura = { naoEncontrada: false, contorno: [[0,0],[240,0],[240,300],[0,300]], vazados: [], canal: null, junta: null, incertezas: [], observacoes: '', descartadas: 0,
  cotas: [cota(30, [0,300], [0,0]), cota(24, [0,300], [240,300])] };
const meta = x => ({ codigo: 81, modelo: 'SOB', largura: 400, altura: 400, tipo: 'puxador', encaixe: 'apoio', origemPixels: true, ...x });

test('sem clique: pede o apoio e devolve rascunho', () => {
  const r = PI.montarProposta(leitura, meta());
  assert.equal(r.ok, false); assert.match(r.erros[0], /ponto de apoio/);
  assert.equal(r.rascunho.tipo, 'puxador'); assert.equal(r.rascunho.apoio, undefined);
  assert.ok(r.calibracao);
});
test('clique: gruda no vértice próximo, senão vale o ponto; fora do desenho é preso à caixa', () => {
  const ap = c => { const r = PI.montarProposta(leitura, meta({ cliqueApoio: c })); assert.equal(r.ok, true, String(r.erros)); return r.secao.apoio; };
  assert.deepEqual(ap([5, 296]), [0, 0]);
  assert.deepEqual(ap([42, 202]), [4.2, 9.8]);
  assert.deepEqual(ap([-100, 900]), [0, 0]);
  assert.deepEqual(ap([900, -900]), [24, 30]);
});
test('Total usa o canal como o perfil, com junta reta e sem estimar a junta', () => {
  const r = PI.montarProposta({ ...leitura, canal: { x0: 40, y0: 0, x1: 100, y1: 200 } }, meta({ encaixe: 'canal' }));
  assert.equal(r.ok, true, String(r.erros));
  assert.equal(r.secao.tipo, 'puxador'); assert.equal(r.secao.junta, 'reta');
  assert.ok(!r.secao.estimada.includes('junta'));
});
```

Em `perfil_pixels`, com a mesma imagem sintética usada nos testes de trilho de `test/perfil_pixels.test.js`: `extrair(an, {tipo:'puxador', encaixe:'apoio', alturaMm, larguraMm, codigo, modelo})` → `etapa === 'apoio'` com `rascunho`; com `cliqueApoio` no canto inferior esquerdo da caixa → `ok`, `secao.apoio` = `[0,0]`.

- [ ] **Step 2:** `node --test test/puxador_extracao.test.js` → FAIL.
- [ ] **Step 3:** Implementar. No apoio, o caminho é o do trilho (sem canal) mais o ponto; textos de falha dizem "puxador".
- [ ] **Step 4:** `node --test test/puxador_extracao.test.js test/perfil_pixels.test.js test/perfil_imagem*.test.js` → PASS.
- [ ] **Step 5: Commit** `feat: extrair desenho de puxador`

---

### Task 5: Traçador (parte pura)

**Files:**
- Modify: `calculo/perfil_traco.js`
- Test: `test/puxador_traco.test.js` (novo)

**Interfaces:**
- Consumes: Tasks 1 e 3
- Produces:
  - Estado ganha `apoio: [x,y] | null`; `estadoDaSecao` lê; `encostarNaOrigem` move junto
  - `aplicarClique(estado, 'apoio', ptMm, {tolMm})` → `estado.apoio` (gruda em vértice do contorno a até `tolMm`)
  - `editarApoio(estado, 'x'|'y', valor)`
  - `orientar(estado, 'horizontal'|'vertical'|'girar')` → estado novo (`h`: x→L−x; `v`: y→A−y; girar horário: (x,y)→(y, L−x))
  - `secaoDoEditor/validarEditor` com `meta.tipo:'puxador'`, `meta.encaixe`; erros do apoio com `onde.tipo === 'apoio'`
  - `geometriaPrevia(secao, opcoes)` de puxador: porta de pedaço (bloco, sem perfil) com `puxador.secao` injetada; apoio → `['LATERAL ESQUERDA CENTRO']`, tamanho = 60% do lado; Total → `total:true`, `['LATERAL ESQUERDA TOTAL']`

- [ ] **Step 1: Testes que falham**

```js
const est = T.estadoDaSecao({ tipo: 'puxador', contorno: [[0,0],[24,0],[24,30],[10,30]], vazados: [], apoio: [4, 10] });
test('virar e girar levam o apoio junto', () => {
  assert.deepEqual(T.orientar(est, 'horizontal').apoio, [20, 10]);
  assert.deepEqual(T.orientar(est, 'vertical').apoio, [4, 20]);
  const g = T.orientar(est, 'girar');
  assert.deepEqual(g.apoio, [10, 20]);
  assert.deepEqual(T.caixaDoContorno(g.contorno.pontos), { largura: 30, altura: 24 });
  assert.deepEqual(T.orientar(T.orientar(est, 'horizontal'), 'horizontal'), est);
  assert.deepEqual(est.apoio, [4, 10]);
});
test('seção do editor por encaixe', () => {
  const s = T.secaoDoEditor(est, T.configPadrao(), { codigo: 81, modelo: 'SOB', tipo: 'puxador', encaixe: 'apoio' });
  assert.deepEqual(s.apoio, [4, 10]); assert.equal(s.canalVidro, undefined); assert.equal(s.junta, 'reta');
  const t = T.secaoDoEditor({ ...est, canal: { x0: 1, x1: 5, y0: 1 } }, T.configPadrao(), { codigo: 80, modelo: 'P', tipo: 'puxador', encaixe: 'canal' });
  assert.ok(t.canalVidro); assert.equal(t.apoio, undefined);
  const e = T.validarEditor({ ...est, apoio: null }, T.configPadrao(), { codigo: 81, modelo: 'SOB', tipo: 'puxador', encaixe: 'apoio' });
  assert.ok(T.errosDe(e.erros, 'apoio').length);
});
test('clique do apoio gruda no vértice', () => {
  assert.deepEqual(T.aplicarClique(est, 'apoio', [23.6, 0.3], { tolMm: 1 }).estado.apoio, [24, 0]);
  assert.deepEqual(T.aplicarClique(est, 'apoio', [5, 5], { tolMm: 1 }).estado.apoio, [5, 5]);
});
test('prévia mostra o puxador desenhado numa porta', () => {
  const s = T.secaoDoEditor(est, T.configPadrao(), { codigo: 81, modelo: 'SOB', tipo: 'puxador', encaixe: 'apoio' });
  assert.ok(D3.montarCaixas(T.geometriaPrevia(s)).caixas.some(c => c.tipo === 'puxador' && c.secao));
});
```

- [ ] **Step 2:** `node --test test/puxador_traco.test.js` → FAIL.
- [ ] **Step 3:** Implementar (a ordem `junta`/`estimada` do puxador segue a do trilho).
- [ ] **Step 4:** `node --test test/puxador_traco.test.js test/perfil_traco.test.js` → PASS.
- [ ] **Step 5: Commit** `feat: traçador de puxador`

---

### Task 6: Tela de Produtos, versões, docs e conferência visual

**Files:**
- Modify: `perfil_editor.js`, `perfil_auto.js`, `produtos.html`, `orcamentos.html` e `ambientes.html` (só `?v=`), `docs/regras/perfil-secoes.md`, `CLAUDE.md`, `test/trilho_secoes.test.js` (versões fixadas)
- Test: `test/puxador_tela.test.js` (novo)

**Interfaces:**
- Consumes: Tasks 1 a 5
- Produces: `info` de `avisarEditorPerfil` ganha `tipoPuxador` (select) e `tipoPuxadorSalvo`; `#pe-raiz` ganha as classes `pe-pux` (puxador) e `pe-apoio`

Comportamento da tela (copiar os textos):

| Situação | O que aparece |
|---|---|
| Puxador sem tipo salvo | aviso "Escolha o Tipo de puxador no cadastro, salve o produto e volte aqui." |
| Select diferente do salvo | aviso "Salve o produto com o novo Tipo de puxador e volte aqui." |
| Desenho gravado com o outro encaixe | contorno carregado sem o encaixe e mensagem "O Tipo de puxador mudou: marque o encaixe de novo e salve. Até lá o 3D mostra o bloco." |
| Total | canal como no perfil; sem pergunta nem campo de junta |
| Sobreposto/Embutido | modo "Ponto de apoio", campos x e y, botões "Virar na horizontal", "Virar na vertical", "Girar 90°" junto da prévia; sem canal, junta e vidro |

- `pa-junta-box` e o campo `pe-junta` ganham `data-pe-junta` (escondidos com `.pe-pux`); `.pe-apoio [data-pe-so-perfil]` escondidos; novos elementos `data-pe-so-apoio`.
- Extração: `rodar` envia `tipo:'puxador'`, `encaixe`, `cliqueApoio`; no apoio, clique dentro do desenho marca o apoio (clique em outro desenho continua trocando); a sobreposição mostra o ponto marcado; `aceitar` não pergunta a junta; `ajustar` aceita o rascunho sem apoio.
- Textos de "perfil/trilho" ganham a variante "puxador" (aviso sem desenho: "Este puxador ainda não tem desenho cadastrado: no 3D dos orçamentos ele aparece como bloco."; remover idem).
- `$('f-tipo-pux')` passa a chamar `avisarEditorPerfil(false)` no `change`; mudar só o tipo no select não recarrega nem descarta o desenho em edição.

- [ ] **Step 1: Teste que falha.** `textoResultado({ok:false, etapa:'apoio', erros:['Clique no ponto de apoio…'], componente:0}, 'pux-apoio').situacao` é o próprio erro, com `erro === ''`; `linhasMedidas({altura:30,largura:24,apoio:[4,10],parede:1.5,vazados:[]})` inclui `['Ponto de apoio (x; y)', '4; 10 mm']` com Altura primeiro; `produtos.html` contém os ids `pe-virar-h`, `pe-virar-v`, `pe-girar`, `pe-apoio-x`, `pe-apoio-y`, `data-modo="apoio"` e `tipoPuxadorSalvo`; `perfil_editor.js` chama `especieDoDesenho`.
- [ ] **Step 2:** `node --test test/puxador_tela.test.js` → FAIL.
- [ ] **Step 3:** Implementar; o segundo argumento de `textoResultado` passa a aceitar a espécie (`true` continua sendo trilho). Subir `?v=` para `202612120100` em todo script e CSS alterado, nas três páginas, e atualizar os testes que fixam versão.
- [ ] **Step 4:** `npm test` → só as 2 falhas já conhecidas (`atendimento_modo.test.js:29`, `calendario_tela.test.js:512`); os testes de SEFAZ são intermitentes.
- [ ] **Step 5:** Conferência no Edge sem janela com API simulada: aba num puxador Total e num Sobreposto (extrair de imagem sintética, marcar encaixe, virar, salvar) e, em orçamentos, o 3D do quadro com puxador desenhado em giro e correr. Ler as capturas; erros de console = 0.
- [ ] **Step 6:** `docs/regras/perfil-secoes.md` ganha a seção dos puxadores (com o que foi e o que não foi testado); `CLAUDE.md` atualiza a linha da biblioteca de seções; spec marcada como aprovada.
- [ ] **Step 7: Commit** `feat: aba Desenho 3D para puxadores`
