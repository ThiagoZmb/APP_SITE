# Medidas elásticas no montador (MDF e estrutura de alumínio): plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Goal:** A medida total (A × L × P) dos dois montadores passa a ser o contorno das peças. A montagem nunca é limitada por ela, e só a edição explícita de A × L × P reajusta as peças, na proporção.

**Architecture:** Cada módulo puro ganha `ajustarAoContorno` (caixa = contorno da casca/barras, com as faces andando e as peças encostadas indo junto). Ele é chamado **dentro** de toda função de edição pura que devolve o modelo, de modo que a prévia do arraste, o Desfazer e o rascunho já saem ajustados. O mover/medida da casca troca o limite "caixa" pelo limite "vizinha do mesmo eixo, ou até `MEDIDA_MAX`". `redimensionar` passa a ser proporcional pelo centro. As telas só chamam o ajuste ao abrir (G5), com aviso, e mostram a dica perto de A × L × P.

**Tech Stack:** JavaScript puro UMD (`calculo/movel.js`, `calculo/estrutura.js`), telas sem build (`js/*.js` carregados com `?v=` em `orcamentos.html`), testes `node:test` + `node:assert` sem banco.

**Spec:** `docs/superpowers/specs/2026-12-08-medidas-elasticas-montador-design.md` (inclusive a seção 7: decisões do dono e "decisões minhas").

## Global Constraints

- Funções de `calculo/movel.js` e `calculo/estrutura.js` continuam **puras** (nunca alteram a entrada), com o mesmo formato de retorno de hoje (`{ ok, movel|estrutura }` / `{ ok: false, erro }`; `mover`/`copiarArrastando` seguem `{ movel|estrutura, guias, ... }`).
- MDF em **mm inteiros** (`Math.round`); estrutura: posições inteiras, `comprimento` arredondado a **0,1 mm** (como `decimalMm`).
- `MEDIDA_MAX = 10000` vale para a caixa. Edição digitada que passaria dela = recusa sem gravar: `O móvel passaria de 10000 mm.` / `A estrutura passaria de 10000 mm.` (texto com `${MEDIDA_MAX}`). O arraste nunca recusa: para no limite.
- Casca: MDF = `lateral`, `tampo`, `base` (+ tamponamento, que sempre envolve a caixa interna); estrutura = toda barra. Contorno: MDF = blocos da casca; estrutura = só barras com medida (vidro, LED e acessório não contam). Frentes, fundo e rodapé nunca entram.
- Peça encostada = `pos.mm === 0` (MDF) / `pos[eixo].mm === 0` (estrutura). Recuos fixos = `recuoFrente`, `tamponado.recuo`, folgas. Espessuras e seções nunca mudam no reajuste.
- Móvel sem nenhuma peça da casca (ou estrutura sem barra com medida) mantém a caixa digitada.
- Formato salvo não muda (sem versão nova, sem mudança em `movel_salvo.js`, `estrutura_salva.js`, `rotas/moveis.js`, `web_moveis`). Nada de servidor.
- Textos fixos (exatos): dica `Ao mudar a medida total, as peças se ajustam na proporção.`; aviso `Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura` (vários eixos separados por `, `, na ordem altura, largura, profundidade).
- Recusas do proporcional: `O móvel não cabe nessa medida: a peça nº N ficaria sem medida.` / `A estrutura não cabe nessa medida: a barra nº N ficaria sem comprimento.` (N = primeira peça/barra com erro novo, na ordem da lista).
- Altura antes da largura em todo texto; vidro 4 mm; bloqueada não se mexe por arraste; rodapé fora de medida.
- Scripts tocados ganham `?v=202612200000` em `orcamentos.html` (maior que os atuais `2026121905xx`).
- Commits direto na `main`, um por tarefa, terminando com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- **Móvel salvo com folga vazia numa face** (lateral recuada): abre uma vez encolhido, avisa, e abrir/ajustar de novo não muda mais nada (ajuste idempotente). Testes nas Tarefas 1, 4, 7 e 8.
- **Arrastar a casca para muito longe** (ponteiro a 20000 mm): o arraste para com a caixa em 10000, nunca devolve erro nem faz a peça pular de volta. Testes nas Tarefas 2 e 5.
- **Desfazer depois de um arraste que cresceu a caixa**: um Ctrl+Z volta a medida e as peças juntas. Testes nas Tarefas 7 e 8.
- **Ida e volta do proporcional** (largura 1200 → 1500 → 1200): a divisória volta exatamente a 591..609. Testes nas Tarefas 3 e 6.
- **Encolher com peça de comprimento fixo**: ela encolhe pelo vão dela e não atravessa a vizinha. Testes nas Tarefas 3 e 6.

---

## Decisões que o desenho deixou para o plano

1. **Onde se ajusta:** `Movel.ajustarAoContorno(movel)` e `Estrutura.ajustarAoContorno(est, secaoDe)` são chamados no fim de toda função de edição pura que devolve o modelo, menos `redimensionar`, que é a edição explícita de A × L × P. No MDF: `inserir`, `mover`, `copiarArrastando`, `afastar`, `editar`, `junta`, `apagar`, `duplicar`. Na estrutura: `inserirBarra`, `moverNosEixos` (e, por ele, `mover`, `moverNoEixo`, `copiar*`), `duplicar`, `apagar`, `girar`, `virar`, `trocarProduto`, `digitarSecao`, `mudarLigacao`, `definirComprimento`, `afastar`. Na tela o ajuste só é chamado ao abrir (biblioteca e rascunho). As edições de `movel_frentes.js` e `estrutura_pecas.js` não mexem no contorno.
2. **Face que anda (opção A):** `crescerNaFace(modelo, eixo, lado, d)` é interna, um por módulo, e muda a cópia. A medida externa do eixo soma `d` (negativo = encolhe). As peças ancoradas naquele `lado` com `mm ≠ 0` recebem `mm += d` e ficam paradas na tela. As com `mm === 0` vão junto com a face. As pontas presas à caixa ou a essas peças esticam sozinhas no `resolver`. No MDF, `ini.mm`/`ini2.mm` (coordenadas a partir da face de início), quando diferentes de 0, também recebem `+d` se `lado === 'inicio'`. As do fim (`fim.mm`, que é comprimento) não mudam.
3. **Contorno MDF:** em x e y, compara-se o menor `x0`/`y0` e o maior `x1`/`y1` dos blocos da casca com a **caixa interna** (`caixaDe`). O tamponamento acompanha a caixa interna. Em z, o MDF só **encolhe**: se não há tamponamento ligado e o menor `recuoFrente` da casca é `r > 0`, então `profundidade -= r` e todo `recuoFrente` (menos o do fundo) vira `max(0, recuo − r)`. Em z a caixa só cresce por `editar(... 'profundidade')` da casca (decisão 5).
4. **Mover livre e sem atravessar:** a casca do MDF e toda barra da estrutura andam até a vizinha mais próxima do **mesmo eixo** que se sobrepõe nos outros eixos (a mesma regra de `folgas`). Do lado sem vizinha, o limite é o espaço até `MEDIDA_MAX`: `lo = caixa[e0] − (MAX − medidaExterna)`, `hi = caixa[e1] + (MAX − medidaExterna)`. Peça interna do MDF continua com `limites(...)` de hoje.
5. **Medida digitada da casca que passa:** `vao` = do início da peça/barra até a vizinha perpendicular que cruza a linha dela, ou até a face. No MDF é `vaoAdiante`; na estrutura é o corte automático, sem `comprimento`. Se o fim desse vão é a face, ou uma peça/barra da casca encostada na face do fim, a face anda `max(0, v − vao)`. Assim a peça continua encontrando o apoio, que vai junto. Senão a face só anda o que passar dela: `max(0, início + v − face)`. O MDF faz o mesmo em z para `profundidade`/`recuoFrente` da casca: `profundidade += v − disponível`, o recuo dela vira 0 e o das outras recebe `+ (v − disponível)`.
6. **Inserir não cresce a caixa** (nos dois): a peça nasce dentro, como hoje, e pode ser arrastada para fora depois. Motivo: na estrutura, uma barra solta fora da caixa faria as encostadas irem para cima dela.
7. **`duplicar` e `afastar` continuam presos à caixa e às vizinhas** (como hoje), mas saem ajustados.
8. **Proporcional:** a posição vai pelo centro, numa fração da caixa interna no MDF ou de `0..dim` na estrutura. Peça com `mm === 0` não muda. `ini.mm` do MDF vai na fração da coordenada. O comprimento fixo (`fim.mm`/`fim2.mm` no MDF, `comprimento` na estrutura) muda na proporção do **vão da própria peça** (`vaoDepois / vaoAntes`, decisão 5), não do eixo inteiro. Assim a peça encolhida nunca atravessa a vizinha. A bloqueada leva a posição na proporção e mantém o comprimento fixo. O `redimensionar` não chama o ajuste: o resultado já está no contorno, e um teste confere isso.

---

## Estrutura de arquivos

| Arquivo | Mudança |
|---|---|
| `calculo/movel.js` | `ajustarAoContorno`, `textoDoAjuste` (exportados); `crescerNaFace`, `limitesLivres`, `vaoAdiante` (internos); `mover`, `editar`, `redimensionar` e chamadas de ajuste |
| `calculo/estrutura.js` | `ajustarAoContorno` (exportado); `crescerNaFace`, `limitesLivres` (internos); `posicionar(..., livre)`; `moverNosEixos`, `definirComprimento`, `redimensionar` e chamadas de ajuste |
| `js/montador_tela.js`, `js/estrutura_tela.js` | ajuste + aviso ao abrir (biblioteca e rascunho) |
| `js/montador_salvos.js` | aviso extra devolvido por `deps.carregar` |
| `js/montador_paineis.js`, `js/estrutura_paineis.js` | dica junto de A × L × P |
| `orcamentos.html` | `?v=202612200000` nos 7 scripts acima |
| `test/movel_elastico.test.js`, `test/estrutura_elastico.test.js` | novos |
| `docs/regras/montador-movel.md`, `docs/regras/estrutura-aluminio.md`, `CLAUDE.md` | regras e resumo |

Fixtures dos testes (iguais às de hoje): MDF `caixa(a, l) = M.novo({ altura: a, largura: l, profundidade: 450, modelo: 'caixote' }).movel`. Ids: lateral esquerda 1, lateral direita 2 (`de: 'fim'`), tampo 3, base 4, fundo 5. Estrutura `caixa()` de `test/estrutura_edicao.test.js`: A 800 × L 1200 × P 400, seção 20 × 20, 90°. Ids: montantes 1 (esq, trás), 2 (esq, frente), 3 (dir, trás), 4 (dir, frente); travessas 5 a 8; `comModulos()` = montante 13 no meio (590..610) e travessas 14 (2 → 13) e 15 (13 → 4).

---

### Task 1: MDF: ajuste ao contorno

**Files:**
- Modify: `calculo/movel.js`
- Test: `test/movel_elastico.test.js` (novo)

**Interfaces:**
- Produces: `Movel.ajustarAoContorno(movel) -> { ok: true, movel, mudou: Array<{ campo: 'altura'|'largura'|'profundidade', de: number, para: number }> } | { ok: false, erro }`
- Produces: `Movel.textoDoAjuste(mudou) -> string` (`''` quando vazio)
- Produces (interno): `crescerNaFace(m, eixo, lado, d)` (muda `m`), usado pelas Tarefas 2 e 3

- [ ] **Step 1: Escrever os testes que falham**

```js
test('ajuste: móvel novo (caixote, tamponado, vazio) não muda', () => {
  for (const modelo of ['caixote', 'tamponado', 'vazio']) {
    const m = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo }).movel;
    const r = M.ajustarAoContorno(m);
    assert.deepEqual([r.ok, r.mudou, r.movel], [true, [], m]);
  }
});
test('ajuste: lateral recuada 36 encolhe a largura e avisa; ajustar de novo não muda nada', () => {
  const m = caixa(800, 1200); m.pecas[0].pos.mm = 36;
  const r = M.ajustarAoContorno(m);
  assert.deepEqual(r.mudou, [{ campo: 'largura', de: 1200, para: 1164 }]);
  assert.equal(M.textoDoAjuste(r.mudou), 'Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura');
  assert.deepEqual([bloco(r.movel, 1).x0, r.movel.pecas[0].pos.mm, bloco(r.movel, 2).x1], [0, 0, 1164]);
  assert.deepEqual(M.ajustarAoContorno(r.movel).mudou, []);
  assert.equal(m.largura, 1200, 'a entrada não muda');
});
test('ajuste: lateral além da face esquerda (pos.mm -100) cresce para a esquerda, e as outras ficam no lugar na tela', () => {
  // divisória em 391..409 (inserida em 400); lateral 1 com pos.mm = -100
  // largura 900; lateral 1 x0 0 e pos.mm 0; divisória x0 491; lateral 2 x1 900
});
test('ajuste com tamponado: a lateral empurra a caixa interna e o tamponamento vai junto', () => {
  // tamponado 1200 × 800: lateral 1 pos.mm -30 → largura 830, bloco('tamp-esquerdo') 0..18, lateral 1 x0 18
});
test('ajuste em z: toda a casca recuada 150 encolhe a profundidade e tira 150 dos recuos (prateleira 20 → mínimo 0)', () => {
  // laterais, tampo e base com recuoFrente 150, prateleira com 170 → profundidade 300, recuos 0 e prateleira 20
});
test('ajuste: móvel sem casca mantém a caixa; passar de 10000 é recusado', () => {
  // vazio + prateleira: mudou []; lateral com pos.mm -9500 numa largura 800 → { ok: false, erro: 'O móvel passaria de 10000 mm.' }
});
```

- [ ] **Step 2: Rodar e ver falhar:** `node --test test/movel_elastico.test.js` → FAIL (`ajustarAoContorno is not a function`).
- [ ] **Step 3: Implementar** em `calculo/movel.js`: `CASCA = ['lateral','tampo','base']`, `crescerNaFace` (decisão 2), `ajustarAoContorno` (decisão 3; até 3 passadas por eixo, para quando nada muda; depois confere `1 ≤ medida ≤ MEDIDA_MAX` e a caixa interna positiva) e `textoDoAjuste`. Exportar os dois públicos.
- [ ] **Step 4: Rodar:** `node --test test/movel_elastico.test.js test/movel.test.js test/movel_edicao.test.js` → PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(montador): ajuste da caixa ao contorno das peças (MDF)"`

---

### Task 2: MDF: edições livres da casca

**Files:**
- Modify: `calculo/movel.js` (`mover`, `copiarArrastando`, `editar`, `afastar`, `inserir`, `junta`, `apagar`, `duplicar`)
- Test: `test/movel_elastico.test.js`; atualizar `test/movel_edicao.test.js` e `test/montador_interacao.test.js` só onde a regra nova muda o valor (ver Step 4)

**Interfaces:**
- Consumes: `ajustarAoContorno`, `crescerNaFace` (Tarefa 1)
- Produces (internos): `limitesLivres(movel, r, p, eixo) -> [lo, hi]` (decisão 4) e `vaoAdiante(movel, r, p, eixoComp) -> { a0, a1, naFace: boolean }` (decisão 5; `naFace` = o fim do vão é a face ou uma peça da casca encostada nela), usado também pela Tarefa 3
- `apagar(movel, id) -> movel` e `junta(...) -> movel` continuam devolvendo o móvel. Se o ajuste falhar (impossível na prática), devolvem o móvel sem ajuste.

- [ ] **Step 1: Escrever os testes que falham** (todos com `semIma = true`, tolerância 10):

```js
test('arrastar a lateral direita para fora cresce a largura; o tampo entre as laterais estica', () => {
  const r = M.mover(caixa(), 2, 900, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 2).x0, bloco(r, 3).x1, bloco(r, 1).x0, r.pecas[1].pos.mm], [909, 891, 891, 0, 0]);
});
test('recolher a lateral encolhe a largura', () => {
  const r = M.mover(caixa(), 2, 709, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 2).x0, bloco(r, 3).x1], [718, 700, 700]);
});
test('a casca não atravessa a divisória: para encostada nela', () => {
  const { movel } = inserir(caixa(), 'divisoria', 400, 600);  // 391..409
  const r = M.mover(movel, 2, 300, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 2).x0], [427, 409]);
});
test('crescer para a esquerda não mexe nada na tela', () => {
  const d = inserir(caixa(), 'divisoria', 400, 600);
  const r = M.mover(d.movel, 1, -91, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 1).x0, bloco(r, d.id).x0, bloco(r, 2).x1, bloco(r, 3).x0], [900, 0, 491, 900, 18]);
});
test('subir o tampo estica as laterais', () => {
  const r = M.mover(caixa(), 3, 400, 1300, 10, true).movel;
  assert.deepEqual([r.altura, bloco(r, 3).y0, bloco(r, 1).y1, bloco(r, 2).y1], [1309, 1291, 1309, 1309]);
});
test('arraste para longe para em 10000 mm, sem erro', () => {
  const r = M.mover(caixa(), 2, 20000, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 2).x1], [10000, 10000]);
});
test('digitar a largura do tampo maior: a lateral presa vai junto (face anda v − vão)', () => {
  const r = editar(caixa(), 3, 'largura', '900');
  assert.deepEqual([r.largura, bloco(r, 3).x1, bloco(r, 2).x0, bloco(r, 4).x1], [936, 918, 918, 918]);
  assert.equal(editar(caixa(), 3, 'largura', '500').largura, 800, 'menor que o vão: a caixa não muda');
  assert.deepEqual(M.editar(caixa(), 3, 'largura', '10000'), { ok: false, erro: 'O móvel passaria de 10000 mm.' });
});
test('tampo por cima (preso à caixa): digitar 1000 leva a largura a 1000', () => {
  const r = editar(M.junta(caixa(), 'tampo', 'porCima'), 3, 'largura', '1000');
  assert.deepEqual([r.largura, bloco(r, 3).x0, bloco(r, 3).x1, bloco(r, 2).x1], [1000, 0, 1000, 1000]);
});
test('profundidade da lateral maior cresce o móvel em z sem mexer nas outras; voltar a 450 encolhe', () => {
  const r = editar(caixa(), 1, 'profundidade', '600');
  assert.deepEqual([r.profundidade, bloco(r, 1).z1, bloco(r, 3).z1], [600, 600, 450]);
  const v = editar(r, 1, 'profundidade', '450');
  assert.deepEqual([v.profundidade, bloco(v, 1).z1, bloco(v, 3).z1, v.pecas[2].recuoFrente], [450, 450, 450, 0]);
});
test('inserir não cresce a caixa; prateleira continua limitada pelas laterais', () => {
  // inserir lateral em x = 5000 → largura 800 (nasce encostada na face mais perto); mover prateleira para x -500 → x0 18
});
```

- [ ] **Step 2: Rodar e ver falhar:** `node --test test/movel_elastico.test.js` → FAIL.
- [ ] **Step 3: Implementar.**
  - `mover` usa `limitesLivres` para a casca e `limites` para a interna. Termina com `ajustarAoContorno`. Se o ajuste falhar, devolve `{ movel: copia(movel), guias: [] }`.
  - `editar`:
    - `largura`/`altura` da casca: decisão 5 com `vaoAdiante`.
    - `profundidade`/`recuoFrente` da casca: decisão 5 em z.
    - `posicao` da casca: máximo = até a vizinha (`limitesLivres` sem o lado de fora), mantendo a mensagem `A posição vai de 0 a N mm.`.
    - Peça interna: como hoje.
  - Todas as edições da lista do cabeçalho terminam com `ajustarAoContorno`. A falha dele vira a falha da edição.
- [ ] **Step 4: Rodar a suíte do MDF:** `node --test test/movel*.test.js test/montador*.test.js` → PASS. Pode mudar só o que a regra nova muda, com o comentário `// medidas elásticas (2026-12-08)` na linha alterada. Qualquer outra expectativa que mude é bug.
- [ ] **Step 5: Commit:** `git commit -m "feat(montador): casca do MDF move e mede sem ser limitada pela caixa"`

---

### Task 3: MDF: redimensionar proporcional

**Files:**
- Modify: `calculo/movel.js` (`redimensionar(movel, medidas)`, mesma assinatura)
- Test: `test/movel_elastico.test.js`; atualizar `test/movel_edicao.test.js` ('móvel reduzido: peça que ficou de fora vira erro...') e `test/montador_interacao.test.js` ('bloqueio: redimensionar...': `[491, 982, [6]]`)

**Interfaces:**
- Consumes: `vaoAdiante` (Tarefa 2), `ajustarAoContorno` (só no teste)
- `redimensionar` com as mesmas medidas = validação + `ajustarAoContorno`. Assim `caber` em `montador_paineis.js` e `semLado` em `montador_tela.js` continuam iguais.

- [ ] **Step 1: Escrever os testes que falham**

```js
test('proporcional: divisória no centro de 1200 vai ao centro de 1500; os dois vãos crescem igual; volta exata', () => {
  const d = inserir(caixa(800, 1200), 'divisoria', 600, 400);       // 591..609
  const r = M.redimensionar(d.movel, { altura: 800, largura: 1500, profundidade: 450 }).movel;
  assert.deepEqual([bloco(r, d.id).x0, bloco(r, d.id).x1, bloco(r, d.id).x0 - 18, 1482 - bloco(r, d.id).x1], [741, 759, 723, 723]);
  const v = M.redimensionar(r, { altura: 800, largura: 1200, profundidade: 450 }).movel;
  assert.deepEqual([bloco(v, d.id).x0, bloco(v, d.id).x1], [591, 609]);
});
test('proporcional: encostadas ficam encostadas; espessuras e recuos não mudam; já sai no contorno', () => {
  // caixote 1200 × 800 → 1500 × 1000: laterais em 0..18 e 982..1000, tampo y0 1482, espessura 18, prateleira recuoFrente 20;
  // M.ajustarAoContorno(r).mudou deepEqual []
});
test('proporcional: largura fixa cresce na proporção do vão dela (300 em 764 → 379); bloqueada mantém 300', () => {
  // prateleira em (400, 600), editar largura 300 → redimensionar largura 1000 → x1 - x0 = 379; com M.bloquear(..., id) → 300
});
test('encolher: a largura fixa encolhe pelo vão e não atravessa a divisória (300 em 373 → 220)', () => {
  // divisória em 400 (391..409), prateleira em (200, 600) com largura 300 → largura 600: divisória 291..309, prateleira 18..238
});
test('recusas: menor que as chapas e acima de 10000, sem gravar nada', () => {
  assert.deepEqual(M.redimensionar(caixa(), { altura: 1200, largura: 30, profundidade: 450 }),
    { ok: false, erro: 'O móvel não cabe nessa medida: a peça nº 3 ficaria sem medida.' });
  assert.equal(M.redimensionar(caixa(), { altura: 1200, largura: 10001, profundidade: 450 }).erro,
    'Informe a largura do móvel em mm (número inteiro de 1 a 10000).');
});
```

- [ ] **Step 2: Rodar e ver falhar:** `node --test test/movel_elastico.test.js` → FAIL.
- [ ] **Step 3: Implementar**, decisão 8.
  1. Valida como hoje. Resolve `antes`.
  2. Em cada eixo que mudou, a posição vai pelo centro.
  3. `ini.mm`/`ini2.mm` vão pela fração.
  4. `fim.mm`/`fim2.mm` (menos os da bloqueada) recebem `Math.round(mm × vaoDepois / vaoAntes)`.
  5. Erro novo em `resolver` = recusa.
- [ ] **Step 4: Rodar:** `node --test test/movel*.test.js test/montador*.test.js` → PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(montador): medida total do MDF reajusta as peças na proporção"`

---

### Task 4: Estrutura: ajuste ao contorno

**Files:**
- Modify: `calculo/estrutura.js`
- Test: `test/estrutura_elastico.test.js` (novo, fixtures de `test/estrutura_edicao.test.js`)

**Interfaces:**
- Produces: `Estrutura.ajustarAoContorno(est, secaoDe) -> { ok: true, estrutura, mudou } | { ok: false, erro }`. `mudou` tem o mesmo formato do MDF, e o texto sai de `Movel.textoDoAjuste`.
- Produces (interno): `crescerNaFace(m, eixo, lado, d)` (decisão 2 sobre `pos[eixo]` das barras cujo eixo ≠ `eixo`)

- [ ] **Step 1: Escrever os testes que falham**

```js
test('ajuste: caixa nova e comModulos não mudam; vazia mantém a caixa', () => {
  for (const est of [caixa(), comModulos()]) assert.deepEqual(E.ajustarAoContorno(est, semSecao), { ok: true, estrutura: est, mudou: [] });
  // inicio: 'vazio' → mudou []
});
test('ajuste: montantes da direita recuados 36 encolhem a largura; travessas acompanham; idempotente', () => {
  // barras 3 e 4 pos.x = { de: 'fim', mm: 36 } → mudou [{ campo: 'largura', de: 1200, para: 1164 }];
  // res(3).x1 1164, res(5).corte 1124; ajustar de novo → mudou []
});
test('ajuste: barra além da face de início (pos.x inicio -100) cresce para a esquerda; o resto fica no lugar na tela', () => {
  // montantes 1 e 2 com pos.x.mm -100 em comModulos → largura 1300, res(13).x0 690, res(3).x1 1300, res(5).corte 1260
});
test('ajuste: passar de 10000 é recusado', () => {
  // montante 3 pos.x { de: 'fim', mm: -9000 } → { ok: false, erro: 'A estrutura passaria de 10000 mm.' }
});
```

- [ ] **Step 2: Rodar e ver falhar:** `node --test test/estrutura_elastico.test.js` → FAIL.
- [ ] **Step 3: Implementar** `crescerNaFace` e `ajustarAoContorno`, com a mesma estrutura da Tarefa 1. Contorno = min/max por eixo das barras com medida (`x0 !== null`), comparados com `0..dim`. A largura, a altura e a profundidade são `inteiro`: o contorno é arredondado com `Math.round`. Exportar `ajustarAoContorno`.
- [ ] **Step 4: Rodar:** `node --test test/estrutura*.test.js` → PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(estrutura): ajuste da caixa ao contorno das barras"`

---

### Task 5: Estrutura: barras livres e comprimento que empurra a face

**Files:**
- Modify: `calculo/estrutura.js` (`posicionar`, `moverNosEixos`, `definirComprimento` e as chamadas de ajuste)
- Test: `test/estrutura_elastico.test.js`. Atualizar `test/estrutura_edicao.test.js` ('mover: fica dentro da caixa...': o montante 13 para no montante 4, com `[res.x0, res.x1] = [1160, 1180]` e largura 1200; o y0 sai da asserção) e `test/estrutura_comprimento.test.js`: `'1181'` passa a `ok` com largura 1221; `'1180'` → largura 1220. O teste da tela (linha 122) troca 5000 por `'9999'` e espera `A estrutura passaria de 10000 mm.`.

**Interfaces:**
- Consumes: `ajustarAoContorno`, `crescerNaFace` (Tarefa 4)
- `posicionar(est, b, eixo, inicio, med, livre = false)`. Com `livre`, o limite é `[dim − MEDIDA_MAX, MEDIDA_MAX − med]` em vez de `[0, dim − med]`.
- Produces (interno): `limitesLivres(est, r, b, eixo) -> [lo, hi]`, a vizinha paralela (`q.eixo === b.eixo`) que se sobrepõe nos outros dois eixos, ou o espaço até `MEDIDA_MAX` (decisão 4). `moverNosEixos` usa `posicionar(..., true)` limitado por ele. `inserirBarra`, `duplicar` e `afastar` usam `livre = false` (decisões 6 e 7).
- `definirComprimento(est, id, texto, secaoDe)`: mesma assinatura. Sai a recusa "O comprimento passa da estrutura..."; entra a decisão 5.

- [ ] **Step 1: Escrever os testes que falham**

```js
test('digitar 1500 numa travessa: os montantes da direita vão junto e as outras travessas esticam', () => {
  const r = E.definirComprimento(caixa(), 5, '1500', semSecao).estrutura;
  assert.deepEqual([r.largura, res(r, 5).corte, res(r, 3).x0, res(r, 6).corte, res(r, 7).corte, res(r, 8).corte], [1540, 1500, 1520, 1500, 1500, 1500]);
});
test('comprimento fixo menor que o vão não mexe na caixa; maior que o vão empurra só o necessário', () => {
  const curta = E.definirComprimento(caixa(), 5, '500', semSecao).estrutura;
  assert.equal(curta.largura, 1200);
  assert.equal(E.definirComprimento(curta, 5, '5000', semSecao).estrutura.largura, 5040);
  assert.deepEqual(E.definirComprimento(curta, 5, '9999', semSecao), { ok: false, erro: 'A estrutura passaria de 10000 mm.' });
});
test('travessa presa a um montante do meio: só passa da face o que sobrar', () => {
  const est = comModulos();
  assert.equal(E.definirComprimento(est, 14, '1000', semSecao).estrutura.largura, 1200);
  assert.equal(E.definirComprimento(est, 14, '1300', semSecao).estrutura.largura, 1320);
});
test('arrastar o montante da frente para fora: a face anda, o de trás encostado vai junto, as travessas esticam', () => {
  const r = E.mover(caixa(), 4, 1300, 400, 10, true, semSecao).estrutura;
  assert.deepEqual([r.largura, res(r, 4).x0, res(r, 3).x0, res(r, 5).corte], [1310, 1290, 1290, 1270]);
});
test('crescer para a esquerda pelo gizmo não mexe o resto na tela', () => {
  const r = E.moverNoEixo(comModulos(), 1, 'x', -90, 10, true, semSecao).estrutura;
  assert.deepEqual([r.largura, res(r, 2).x0, res(r, 13).x0, res(r, 3).x1, res(r, 5).corte], [1300, 0, 690, 1300, 1260]);
});
test('arraste para longe para em 10000; inserir fora não cresce a caixa', () => {
  assert.equal(E.mover(caixa(), 4, 20000, 400, 10, true, semSecao).estrutura.largura, 10000);
  assert.equal(E.inserirBarra(caixa(), 'y', 5000, 400, semSecao).estrutura.largura, 1200);
});
```

- [ ] **Step 2: Rodar e ver falhar:** `node --test test/estrutura_elastico.test.js` → FAIL.
- [ ] **Step 3: Implementar.**
  - O vão automático da decisão 5 vem de `resolver` sobre uma cópia sem `comprimento` naquela barra. "Apoio do fim na face" = `fim.ref === 'caixa'` ou barra com `pos[eixo] = { de: 'fim', mm: 0 }`.
  - Todas as edições da lista do cabeçalho terminam com `ajustarAoContorno`.
  - `moverNosEixos`: se o ajuste falhar, devolve `{ estrutura: copia(est), guias: [] }`.
- [ ] **Step 4: Rodar:** `node --test test/estrutura*.test.js` → PASS. Só mudam as expectativas listadas em **Files**, cada uma com o comentário `// medidas elásticas (2026-12-08)`.
- [ ] **Step 5: Commit:** `git commit -m "feat(estrutura): barras e comprimento não são limitados pela caixa"`

---

### Task 6: Estrutura: redimensionar proporcional

**Files:**
- Modify: `calculo/estrutura.js` (`redimensionar(est, medidas, secaoDe)`, mesma assinatura)
- Test: `test/estrutura_elastico.test.js` (o teste 'trocarProduto, digitarSecao e redimensionar' de `estrutura_edicao` não muda: tudo encostado)

**Interfaces:**
- Consumes: `resolver` e o vão automático da Tarefa 5

- [ ] **Step 1: Escrever os testes que falham**

```js
test('proporcional: montante do meio de 1200 → 1500 vai ao centro; os dois vãos ficam 720; volta exata', () => {
  const r = E.redimensionar(comModulos(), { altura: '800', largura: '1500', profundidade: '400' }, semSecao).estrutura;
  assert.deepEqual([res(r, 13).x0, res(r, 14).corte, res(r, 15).corte], [740, 720, 720]);
  const v = E.redimensionar(r, { altura: '800', largura: '1200', profundidade: '400' }, semSecao).estrutura;
  assert.equal(res(v, 13).x0, 590);
});
test('proporcional mantém os descontos: travessa a 45° nas duas pontas 1500, a 90° 1460', () => {
  // mudarLigacao(caixa(), 6, 'ini', '45') e (6, 'fim', '45') → largura 1500: res(6).corte 1500, res(8).corte 1460
});
test('proporcional: comprimento fixo pelo vão (580 em 1160 → 730); bloqueada mantém 580; sai no contorno', () => {
  // definirComprimento(5, '580') → largura 1500 → comprimento 730; com E.bloquear(..., 5) → 580;
  // E.ajustarAoContorno(r, semSecao).mudou deepEqual []
});
test('recusa: menor que as seções', () => {
  assert.deepEqual(E.redimensionar(caixa(), { altura: '800', largura: '30', profundidade: '400' }, semSecao),
    { ok: false, erro: 'A estrutura não cabe nessa medida: a barra nº 5 ficaria sem comprimento.' });
});
```

- [ ] **Step 2: Rodar e ver falhar:** `node --test test/estrutura_elastico.test.js` → FAIL.
- [ ] **Step 3: Implementar**, decisão 8, com o mesmo roteiro da Tarefa 3. Posição inteira; `comprimento` com `Math.round(x * 10) / 10`.
- [ ] **Step 4: Rodar:** `node --test test/estrutura*.test.js` → PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(estrutura): medida total reajusta as barras na proporção"`

---

### Task 7: Tela do MDF: abrir ajustado, aviso e dica

**Files:**
- Modify: `js/montador_tela.js` (`carregarMovel`, partida com `guardado`), `js/montador_salvos.js` (`carregarMovel`), `js/montador_paineis.js` (`configuracoes`, seção Medidas), `orcamentos.html` (`?v=202612200000` em `calculo/movel.js`, `js/montador_paineis.js`, `js/montador_salvos.js`, `js/montador_tela.js`)
- Test: `test/montador_tela.test.js`, `test/montador_salvos.test.js`, `test/montador_painel.test.js`

**Interfaces:**
- Consumes: `Movel.ajustarAoContorno`, `Movel.textoDoAjuste`
- `deps.carregar(movel) -> string` em `MontadorSalvos`: o texto devolvido (pode ser `''`) entra no aviso como ``deps.avisar(`Cópia de “${s.nome}” aberta.` + (extra ? ' ' + extra : ''))``. As origens continuam guardadas com o texto **antes** do ajuste, então o móvel ajustado fica "com mudanças não salvas".

- [ ] **Step 1: Escrever os testes que falham**
  - `montador_tela`: 'rascunho antigo com folga vazia abre ajustado e avisa'. Rascunho = `caixa(800, 1200)` com `pecas[0].pos.mm = 36`. Ao abrir: `mv-msg` = `Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura`, o título mostra `A 800 × L 1164 × P 450`, e o rascunho gravado tem largura 1164.
  - `montador_tela`: 'arrastar a lateral para fora: título com a largura nova durante o arraste e depois; um Ctrl+Z volta 800'. Usa `avisos.aoArrastar`/`aoSoltar`, como nos testes de arraste que já existem.
  - `montador_salvos`: 'abrir móvel com folga vazia: aviso "Cópia de “X” aberta. Medidas ajustadas..." e abrir outro em seguida pede confirmação'.
  - `montador_painel`: 'seção Medidas mostra a dica', com `Ao mudar a medida total, as peças se ajustam na proporção.` entre os textos de `mv-movel`.
- [ ] **Step 2: Rodar e ver falhar:** `node --test test/montador_tela.test.js test/montador_salvos.test.js test/montador_painel.test.js` → FAIL.
- [ ] **Step 3: Implementar.** Se `ajustarAoContorno` falhar ao abrir, abre como veio, sem aviso. A dica é um `p.mv-dica` por `textContent`.
- [ ] **Step 4: Rodar:** `node --test test/montador*.test.js` → PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(montador): móvel aberto se ajusta ao contorno, com aviso e dica"`

---

### Task 8: Tela da estrutura: abrir ajustado, aviso e dica

**Files:**
- Modify: `js/estrutura_tela.js` (`carregarEstrutura`, partida com `guardado`), `js/estrutura_paineis.js` (seção Medidas, linha ~245), `orcamentos.html` (`?v=202612200000` em `calculo/estrutura.js`, `js/estrutura_paineis.js`, `js/estrutura_tela.js`)
- Test: `test/estrutura_tela.test.js`, `test/estrutura_paineis.test.js`, `test/estrutura_comprimento.test.js` (a troca da Tarefa 5, se ainda não feita)

**Interfaces:**
- Consumes: `Estrutura.ajustarAoContorno`, `Movel.textoDoAjuste`, e `deps.carregar -> string` (Tarefa 7)

- [ ] **Step 1: Escrever os testes que falham**
  - `estrutura_tela`: 'rascunho com montantes da direita recuados 36 abre com largura 1164 e o aviso'. O título fica `A 800 × L 1164 × P 400`.
  - `estrutura_tela`: 'arrastar o montante 4 para fora cresce a largura num passo; Ctrl+Z volta 1200'.
  - `estrutura_paineis`: 'Medidas mostra a dica', com o texto exato do Global Constraints.
- [ ] **Step 2: Rodar e ver falhar:** `node --test test/estrutura_tela.test.js test/estrutura_paineis.test.js` → FAIL.
- [ ] **Step 3: Implementar**, como na Tarefa 7. `carregarEstrutura` devolve o texto do ajuste para `MontadorSalvos`.
- [ ] **Step 4: Rodar:** `node --test test/estrutura*.test.js test/montador_salvos.test.js` → PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(estrutura): estrutura aberta se ajusta ao contorno, com aviso e dica"`

---

### Task 9: Regras, resumo e verificação final

**Files:**
- Modify: `docs/regras/montador-movel.md`
  - Na linha "Mover (2026-12-14)", trocar "lateral, tampo e base ficam dentro da caixa" pela casca livre, que não atravessa peça interna.
  - Trocar a linha "Peça que fica fora do móvel vira erro" por: "a caixa é o contorno da casca; o erro continua no `resolver` só como proteção".
  - Nova seção curta **Medidas elásticas (2026-12-08)**: decisões 1 a 8, textos exatos e o que foi e não foi testado.
- Modify: `docs/regras/estrutura-aluminio.md`. Trocar "sempre dentro da caixa" (Mover e Gizmo) e a recusa do comprimento pela regra nova. Nova seção com o mesmo nome, com o exemplo da travessa 1500 → largura 1540 e o proporcional 1200 → 1500 (vãos 720).
- Modify: `CLAUDE.md`. Nos itens "Montador de móveis, entrega 1" e "Estrutura de alumínio e vidro, etapa 1" da seção 1, e nas subseções "Montador de móveis" e "Estrutura de alumínio e vidro (etapa 1)" da seção 5, uma frase cada: medida total = contorno das peças; mudar A × L × P reajusta na proporção; ajuste ao abrir com aviso; "Verificado só com testes de unidade e no Edge headless com API simulada; não testado em aparelho real".

- [ ] **Step 1: Escrever os textos** (Altura antes da Largura em todo exemplo).
- [ ] **Step 2: Suíte inteira:** `npm test` → PASS, sem nenhum teste pulado ou desligado.
- [ ] **Step 3: Conferir no Edge headless com API simulada**, pelo mesmo método das entregas anteriores (ver "Ligação" em `docs/regras/estrutura-aluminio.md`). A página é servida localmente, a API é simulada (catálogo, `/perfil_secoes`, `/moveis` em memória), com SwiftShader, mouse e teclado simulados, em 1280 × 800 e 390 × 844. Os arquivos de apoio ficam no scratchpad, fora do git. Roteiro:
  - **MDF:** caixote 1200 × 800.
    - Ctrl + arrastar a lateral direita para fora: título e cotas crescem durante o arraste.
    - Subir o tampo.
    - Divisória no meio e largura 1500 no painel: divisória no centro.
    - Ctrl+Z.
    - Salvar na biblioteca e abrir.
  - **Estrutura:** caixa 800 × 1200 × 400.
    - Comprimento 1500 na travessa de baixo.
    - Montante do meio e largura 1500.
    - Ctrl+Z.
    - Abrir uma estrutura salva com folga vazia (aviso).
  - Olhar cada captura, sem erro no console. Anotar nas duas docs de regras o que foi conferido e que **aparelho real (celular, tablet) não foi testado**.
- [ ] **Step 4: Commit:** `git commit -m "docs(montador): regras das medidas elásticas (MDF e estrutura)"`

---

## Self-review (feito)

- **Cobertura do desenho:**

  | Item do desenho | Tarefas |
  |---|---|
  | G1 | 2, 5 |
  | G2 | 1, 4, com as chamadas em 2 e 5 |
  | G3 | 3, 6 |
  | G4: erro mantido no `resolver` | 9 (docs); nenhuma tarefa o remove |
  | G5 | 7, 8 |
  | Restrições: pureza, arredondamento, `MEDIDA_MAX`, recusas, Desfazer num passo | 1 a 8 |
  | Seção 7: opção A | decisão 2 |
  | Seção 7: interna não empurra; casca não atravessa | decisão 4 |
  | Seção 7: crescer para o início | testes das Tarefas 1, 2, 4 e 5 |
  | Seção 7: bloqueada | 3, 6 |
  | Seção 7: vazio | 1, 4 |
  | Seção 7: critério do encostado | Global Constraints |
  | Seção 7: o que entra no contorno | Global Constraints |
  | Seção 7: aviso ao abrir | 7, 8 |
  | Seção 7: dica | 7, 8 |
  | Seção 8: LED e acessório | não têm posição no modelo (`estrutura_pecas.js`), então nada a reajustar; o vidro deriva do quadro |
  | Seção 8: docs e CLAUDE.md | 9 |
  | Seção 9: verificação | 9 |

- **Tipos:** `ajustarAoContorno` → `{ ok, movel|estrutura, mudou }` nos dois módulos. `textoDoAjuste` só no `Movel`, usado pelas duas telas. `deps.carregar -> string` definido na Tarefa 7 e usado na 8. `posicionar(..., livre)` só na Tarefa 5.
- **Proporção:** o plano traz assinaturas, decisões e asserções. Os corpos ficam determinados pelos testes, e os valores de teste foram conferidos à mão contra o código atual (ids, 391..409, 764, 1160).
