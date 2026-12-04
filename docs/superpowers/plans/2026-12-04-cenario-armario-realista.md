# Cenário "Armário" mais realista Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O cenário Armário do "Ver no ambiente" passa a parecer um cômodo de verdade: piso e móvel com acabamento, objetos dentro do armário, cômodo decorado, câmera mais perto e luz melhor.

**Architecture:** Um módulo puro novo (`apresentacao_decoracao.js`) calcula objetos do armário, peças do cômodo e enquadramento. `Cena.montar` só os inclui quando recebe `escolhas.realista` (o 3D do quadro e os testes atuais não passam essa opção). `apresentacao3d.js` desenha, e `apresentacao_realismo.js` dá o acabamento.

**Tech Stack:** JS puro (UMD), Three.js 0.149, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-04-cenario-armario-realista-design.md`

## Global Constraints

- Só o cenário Armário do sistema (sem ambiente importado); divisória, vão, importados e 3D do quadro não mudam.
- Piso: `madeira` (padrão), `porcelanato`, `liso`. Objetos no armário: começam ligados.
- Nada de arquivo de imagem ou modelo externo; nada de preço; cotas iguais; nada gravado além das preferências em `localStorage` (`apresentacao3d_cores`).
- Sem o acabamento realista (`Realismo.criar` devolve `null`) a cena continua funcionando.
- `textContent` apenas; cores de interface pelo tema; Altura antes da Largura.
- Subir o `?v=` de todo script alterado (para `202612120500`) e ajustar o teste de versões em `test/trilho_secoes.test.js`.
- Commit e push só com autorização do dono (os passos "Commit" abaixo esperam por ela).

## Review Focus

- Item pequeno (basculante de 300 de altura, porta de 250 de largura): nenhum objeto atravessa prateleira, lateral ou porta; vão pequeno fica vazio (Task 1).
- Armário levado para uma parede lateral: vaso e quadro que ficariam dentro dele somem (Task 2).
- Correr com 3 raias: roupas e objetos ficam atrás da raia mais funda (Task 1).
- Preferências antigas ou inválidas no navegador: piso madeira e objetos ligados (Task 3).
- Aparelho sem o realismo: sem erro, cena com cor lisa (Task 3).

---

### Task 1: Objetos dentro do armário

**Files:**
- Create: `apresentacao_decoracao.js`
- Test: `test/apresentacao_decoracao.test.js`

**Interfaces:**
- Produces: `ApresentacaoDecoracao.interior({ pecas, V }) -> Peca[]`, com `Peca = { id: 'deco-int-N', papel: 'deco', forma: 'caixa'|'cone'|'esfera', cor, x, y, z, w, h, d, base?, doArmario: true }`. `pecas` são as peças de `montarAmbiente` (`movel-base`, `movel-prateleira*`, `movel-topo`, `cabideiro`).

- [ ] **Step 1: Teste que falha.** Peças reais de `Cena.montar(dados, {})` (mesmo `dados` de `test/porta3d_quadro_tela.test.js`) para: giro A 1196 × L 396; basculante A 300 × L 900; giro L 250; correr 3 folhas A 2067 (com cabideiro). Testes:
  - `giro: há objetos nos vãos`: `interior(...).length >= 3`.
  - `nada atravessa o móvel`: para cada objeto, `|x| + w/2 <= V/2`; não intersecta nenhuma peça `movel-prateleira*`, `movel-base`, `movel-topo` (folga ≥ 0); `z + d/2 <=` frente da prateleira e `z - d/2 >=` fundo dela.
  - `correr: tudo atrás das raias`: `z + d/2 <= frente` da `movel-prateleira-alta`; há pelo menos 3 peças penduradas com topo a menos de 60 mm abaixo do `cabideiro`.
  - `vão pequeno fica vazio`: com altura de vão < 150 ou `V < 200`, `[]`.
  - `determinístico`: duas chamadas iguais dão `deepStrictEqual`.
- [ ] **Step 2:** `node --test test/apresentacao_decoracao.test.js` → falha com "Cannot find module".
- [ ] **Step 3:** Implementar. Vãos = pares consecutivos das peças horizontais ordenadas por y; profundidade = a de uma prateleira (sem prateleira: do fundo+18 à frente−40 da base). Em cada vão, enfileirar da esquerda para a direita um ciclo fixo (livros em pé, pilha de pratos, caixa, vaso) com altura `min(pretendida, vão − 30)`; o vão do cabideiro recebe roupas (caixas finas) penduradas.
- [ ] **Step 4:** Rodar o teste → passa.
- [ ] **Step 5: Commit** (com autorização) `apresentacao_decoracao.js test/apresentacao_decoracao.test.js`.

### Task 2: Cômodo, largura e enquadramento

**Files:**
- Modify: `apresentacao_decoracao.js`, `apresentacao_cena.js` (`montar`, `montarAmbiente`)
- Test: `test/apresentacao_decoracao.test.js`

**Interfaces:**
- Consumes: `interior` (Task 1); `ApresentacaoArmario.paraMundo`.
- Produces: `comodo({ sala, estado }) -> Peca[]` (ids `deco-rodape-*`, `deco-vaso`, `deco-planta`, `deco-quadro`; sem `doArmario`; com `oculta: boolean`); `distancia(enquadra, fov, aspecto) -> mm`, `enquadra = { w, h, p }`; `Cena.montar(dados, { realista: true, objetos: boolean })` devolve `vista.enquadra`, `limites.centro.y` no meio do móvel e sala com largura ≥ 4500.

- [ ] **Step 1: Testes que falham.**
  - `sem realista a cena é a de sempre`: nenhuma peça `deco-`, `vista.enquadra === undefined`, `armario.sala.largura` igual ao atual.
  - `realista: cômodo largo, rodapé, vaso, planta e quadro`: `sala.largura >= 4500`; as quatro famílias de id presentes e `oculta === false` com o armário no lugar; vaso e quadro dentro das paredes.
  - `objetos: false tira só o de dentro`: sem `deco-int-`, com `deco-vaso`.
  - `objetos acompanham o armário`: toda `deco-int-` tem `doArmario === true`.
  - `armário na parede lateral esconde o que ficaria dentro dele`: com `armario: { parede: 'direita', pos: -sala.P + 600, h: 0 }` e também `{ parede: 'fundo', pos: <x do vaso>, h: 0 }`, o `deco-vaso` que cruza a planta do armário tem `oculta === true`.
  - `o móvel ocupa cerca de dois terços da altura`: para `{ w: 432, h: 1300, p: 600 }`, fov 35, aspecto 1.8: `h / (2 * (distancia - p) * tan(17.5°))` entre 0.62 e 0.70; com `w: 2400, h: 2100`, aspecto 0.8, a largura também cabe (< 0.85).
  - `ambiente importado e divisória ignoram realista`.
- [ ] **Step 2:** Rodar → falha.
- [ ] **Step 3:** Implementar. `montarAmbiente` ganha `larguraMin`; em `montar`, dentro do `if (!imp && cenario === 'armario')`: interior entra antes de `comodoDoArmario`, `comodo` depois. `distancia = max((h/2)/(2/3)/tanV, (w/2)/0.8/tanH) + p`.
- [ ] **Step 4:** `node --test test/apresentacao_decoracao.test.js test/apresentacao_cena.test.js test/apresentacao_armario.test.js` → tudo passa.
- [ ] **Step 5: Commit** (com autorização).

### Task 3: Desenho, Aparência, acabamento e luz

**Files:**
- Modify: `apresentacao3d.js`, `apresentacao_realismo.js`, `orcamentos.html`, `ambientes.html`, `test/trilho_secoes.test.js`, `docs/regras/apresentacao-3d.md`
- Test: `test/apresentacao_decoracao.test.js`, `test/apresentacao_realismo.test.js`

**Interfaces:**
- Consumes: Task 2.
- Produces: `ApresentacaoDecoracao.preferencias(bruto) -> { pisoArmario: 'madeira'|'porcelanato'|'liso', objetos: boolean }`; `ApresentacaoRealismo.acabamentoMovel(indiceCor) -> { veios: boolean, rugosidade, reflexo }` (índices 1 e 2 de `MOVEIS` = madeira); no objeto de `Realismo.criar`: `armario({ porId, pecas, piso, corMovel })`.

- [ ] **Step 1: Testes que falham.**
  - `preferências antigas ou inválidas`: `preferencias(null)`, `preferencias({})`, `preferencias({ pisoArmario: 'x', objetos: 'não' })` → `{ pisoArmario: 'madeira', objetos: true }`; `{ pisoArmario: 'liso', objetos: false }` é mantido.
  - `acabamento do móvel`: índices 1 e 2 → `veios: true`; 0 e 3 → `veios: false` e `rugosidade < 0.5`.
  - Estáticos: `orcamentos.html` e `ambientes.html` carregam `apresentacao_decoracao.js` antes de `apresentacao_cena.js`; `apresentacao3d.js` contém `escolhas.realista = true`, o rótulo `Objetos no armário`, o rótulo `Piso` com `Madeira`, `Porcelanato`, `Liso`.
- [ ] **Step 2:** Rodar → falha.
- [ ] **Step 3:** Implementar:
  - `apresentacao3d.js`: preferências lidas/guardadas junto das cores; controles na seção Aparência visíveis só no cenário Armário; peças `deco` desenhadas sem contorno (caixa, cone ou esfera, projetam e recebem sombra); `oculta` aplicado em `construir` e em `reposicionar`; peças do móvel sem a linha de contorno; vista usa `Decoracao.distancia` quando há `vista.enquadra`; luz pontual quente dentro do `v.armarioG`; no cenário Armário o `sol` vem de um lado e mais forte, e volta ao normal nos outros cenários.
  - `apresentacao_realismo.js`: piso `madeira`/`porcelanato` com as texturas que já existem (`liso` = como hoje); móvel com veios ou laca conforme `acabamentoMovel`.
  - Versões `?v=202612120500` e regra em `docs/regras/apresentacao-3d.md` ("Cenário Armário realista").
- [ ] **Step 4:** `npm test` → só as falhas já conhecidas (`atendimento_modo.test.js:29`, `calendario_tela.test.js:512`; SEFAZ "(h) importada em paralelo" é intermitente).
- [ ] **Step 5: Commit** (com autorização).

### Task 4: Conferência visual

**Files:** roteiro no scratchpad (`ver/cdp.js`).

- [ ] **Step 1:** No Edge sem janela, abrir "Ver no ambiente" para giro, par, basculante e correr; fotografar Frente e Perspectiva, o armário numa parede lateral, piso porcelanato e objetos desligados.
- [ ] **Step 2:** Olhar cada foto: sem vazio escuro em Frente e Perspectiva, nada atravessando, porta e cotas visíveis, `__erros` vazio. Defeito encontrado volta à task dona dele, com teste antes.
