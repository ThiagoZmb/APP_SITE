# 3D interativo no quadro do orçamento: plano de execução

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ver e montar a porta em 3D no quadro "Visualização em tempo real", arrastando furos e puxadores, com a distância do puxador gravada e impressa.

**Architecture:** o quadro usa as folhas e os movimentos de `ApresentacaoCena.montar` (cenário `armario`), desenhando só folhas e trilhos. As contas de arraste ficam num módulo puro; o formulário de `orcamentos.html` continua sendo a única fonte. A distância do puxador vai para uma tabela `web_*` que segue o caminho de `web_pp_itens`.

**Tech Stack:** HTML/CSS/JS sem build, Three.js (via `Desenho3D.carregarThree`), Express + mysql2, `node:test` com banco falso.

**Spec:** `docs/superpowers/specs/2026-12-04-3d-no-orcamento-design.md`

## Global Constraints

- Medidas em mm inteiros; Altura antes da Largura em toda exibição.
- Frentes: Porta de giro, Porta basculante, Frente de gaveta, Porta de Correr.
- Só folhas, puxador, furos, divisores, vidro e (correr com sistema) trilhos. Sem cômodo, móveis, pessoa ou gaveta-caixa; nenhum dinheiro no 3D.
- Distância do puxador: lateral = topo da folha até o começo do puxador; topo/base = esquerda (de frente) até o começo. Encaixe a até 15 mm de superior/centro/inferior (esquerda/centro/direita).
- O preço não muda: o nome da posição continua um dos atuais e `chavePosicaoPreco` não é tocada.
- Item sem distância desenha, grava e imprime como hoje.
- CSP das páginas: sem script nem estilo inline novo; textos por `textContent`. Cores pelas variáveis do `tema.css`.
- Todo arquivo alterado e carregado por página sobe o `?v=` (e o teste de versões em `test/trilho_secoes.test.js`).
- Commit e push só com o OK do dono (os passos "Commit" abaixo valem depois dele). Na entrega 2, publicar o **servidor primeiro** (Manual Deploy no Render) e só então o front: servidor antigo ignoraria a distância sem avisar.
- Linha de base: `atendimento_modo.test.js` e `calendario_tela.test.js` já falham (1 teste cada); nada além disso pode falhar.

## Review Focus

1. Navegador sem WebGL ou sem o Three.js: o quadro avisa em `#viz-status`, volta ao 2D e o formulário segue funcionando (Tarefa 3).
2. Toque curto x arraste: tocar numa folha abre; arrastar poucos pixels (< 6) não pode mover furo nem puxador (Tarefa 3).
3. Porta redimensionada depois da distância informada: ajusta para caber e avisa; nunca grava fora da folha (Tarefa 6).
4. Item aberto de documento salvo: nada recalcula ao só girar ou abrir no 3D; mover furo ou puxador libera o recálculo (`liberarRecalculoEdicao`) (Tarefa 3).
5. Folhas com puxadores em distâncias diferentes que antes seriam agrupadas numa linha: cada folha imprime a sua (Tarefa 9).

---

# Entrega 1: 3D no quadro (só tela)

### Tarefa 1: contas do 3D do quadro (furos)

**Files:** Create `porta3d_regras.js` (UMD `Porta3DRegras`, puro); Test `test/porta3d_regras.test.js`.

**Interfaces (Produces):**
- `medidaDoFuro({ x, y, lado, altura, largura, referenciaInvertida }) -> number`: ponto local da folha (mm, origem no canto inferior esquerdo, y para cima) para a medida do formulário; inteiro, preso em `1 .. lado-1`.
- `moverFuro(lista, indice, medida) -> number[] | null`: nova lista; `null` se a medida já é de outro furo.
- `foiToque(dx, dy) -> boolean`: deslocamento menor que 6 px.

- [ ] **Step 1: testes**

```js
const base = { altura: 1000, largura: 400, referenciaInvertida: false };
assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 899.6, lado: 'Esquerda' }), 100);      // do topo
assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 100, lado: 'Direita', referenciaInvertida: true }), 100); // da base
assert.strictEqual(R.medidaDoFuro({ ...base, x: 120.4, y: 980, lado: 'Topo' }), 120);          // basculante: da esquerda
assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 5000, lado: 'Esquerda' }), 1);
assert.deepStrictEqual(R.moverFuro([100, 900], 0, 150), [150, 900]);
assert.strictEqual(R.moverFuro([100, 900], 0, 900), null);
assert.strictEqual(R.foiToque(3, 4), true);
assert.strictEqual(R.foiToque(6, 0), false);
```
- [ ] **Step 2:** `node --test test/porta3d_regras.test.js` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar. A referência segue `desenho3d.js` (`yDown = invertida ? H - m : m`).
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** commit `feat(3d-quadro): contas dos furos`.

### Tarefa 2: a cena devolve os furos

**Files:** Modify `apresentacao_cena.js` (`folhaDe`, `montarFolha`, `virar`, `montar`); Test `test/apresentacao_cena.test.js`.

**Interfaces (Produces):** `Cena.montar(dados, { cenario: 'armario', comFuros: true })` inclui em `folhas[i].caixas` as peças `tipo: 'furo'` (ids `f1-furo<k>`) no lado `dados.geo.folhas[i].ladoFuro`, com `dados.geo.furos`. Sem `comFuros`, saída idêntica à de hoje.

- [ ] **Step 1:** testes: (a) sem `comFuros` nenhuma caixa `furo`; (b) giro 1000 × 400, furos `[100, 900]`, lado `Esquerda`: 2 furos em `x < 0`, alturas 900 e 100; (c) par: cada folha com os furos no seu lado (externos); (d) `invertido: true` no giro espelha o lado do furo junto com a folha.
- [ ] **Step 2:** `node --test test/apresentacao_cena.test.js` → os novos falham.
- [ ] **Step 3:** implementar; `virar` troca `Esquerda`↔`Direita` também no `ladoFuro`.
- [ ] **Step 4:** PASS no arquivo inteiro.
- [ ] **Step 5:** commit `feat(3d-quadro): furos nas folhas da cena`.

### Tarefa 3: o visualizador no quadro

**Files:** Create `porta3d_quadro.js` (UMD `Porta3DQuadro`), `porta3d_quadro.css`; Modify `orcamentos.html` (abas `#viz-abas`, `agendar3D`, `abrirApresentacao`, `geometria3D`); Test `test/porta3d_quadro_tela.test.js`; ajustar `test/apresentacao_tela.test.js` onde citar o clique em `#aba-3d`.

**Interfaces:**
- Consumes: Tarefas 1 e 2; `Cena.poses/aplicarPose/arrastarCorrer/posicoesFechadas/posicoesAbertas`; `Desenho3D.criarMalhas/carregarThree/webglDisponivel/posicaoCamera/distanciaEnquadrar`.
- Produces: `Porta3DQuadro.criar(container, { aoMoverFuro(indice, medida), aoEscolherPosicao(folha, nome), aoErro(msg) }) -> { mostrar(): Promise<boolean>, esconder(), atualizar({ dados, fantasmas }), vista('frente'|'perspectiva'), destruir() }`; `pecasVisiveis(cena) -> caixas` (folhas sem `tipo: 'gaveta'` e, do ambiente, só `papel: 'trilho'`); `fantasmas = [{ folha, nome }]`.

Comportamento: arrastar no vazio gira; roda/pinça aproxima; toque curto na folha abre/fecha só ela (animado); arrastar um furo chama `aoMoverFuro` a cada mm novo; com `fantasmas`, desenha as posições em laranja e o toque chama `aoEscolherPosicao`. `atualizar` preserva ângulo, zoom e abertura. Desenha sob demanda (sem laço parado).

Na página: `#aba-2d`/`#aba-3d` alternam `#cv-visualizacao` e `#viz-3d`; botões "Frente", "Perspectiva" e **"Ver no ambiente"** (`#btn-ambiente`, chama `abrirApresentacao`). `aoMoverFuro` escreve no input de `#pnl-furacoes` e chama `liberarRecalculoEdicao`, `sincronizarFurosComMemoria`, `desenharVisualizacao`, `calcularPrecoAutomatico`. `aoEscolherPosicao` faz o mesmo que o clique em `#cv-visualizacao` (extrair essa parte para `escolherPosicao(folha, nome)` e usá-la nos dois). Fantasmas = `posicoesPermitidas(f)` com `modoPuxador` ligado (no correr, também as já ligadas).

- [ ] **Step 1:** testes: `pecasVisiveis` de gaveta não tem `gaveta`, `parede`, `piso`, `movel` nem `pessoa`; correr com sistema tem trilho; HTML tem `#viz-3d`, `#btn-ambiente` e carrega `porta3d_regras.js` antes de `porta3d_quadro.js`; o módulo não tem `fetch(`, `innerHTML` nem `R$`; `aoErro` leva a página de volta ao 2D e escreve em `#viz-status`; a página chama `liberarRecalculoEdicao` só em `aoMoverFuro` e `escolherPosicao`, nunca ao mostrar o 3D.
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `node --test "test/**/*.test.js"` → só as 2 falhas da linha de base.
- [ ] **Step 5:** commit `feat(3d-quadro): 3D no quadro do orçamento`.

### Tarefa 4: conferência visual e documentação da entrega 1

**Files:** Modify `docs/regras/apresentacao-3d.md` (seção "3D no quadro"), `CLAUDE.md` (uma linha na seção 1), `DESIGN.md` só se surgir padrão novo.

- [ ] **Step 1:** Edge sem janela com dados de exemplo (script no scratchpad): giro simples, par, basculante com furos, gaveta, correr com sistema; mouse e toque simulados. Guardar capturas e olhar cada uma.
- [ ] **Step 2:** documentar o que foi e o que **não** foi testado.
- [ ] **Step 3:** commit; mostrar ao dono antes da entrega 2.

---

# Entrega 2: puxador em posição livre

### Tarefa 5: contas da distância

**Files:** Modify `porta3d_regras.js`, `desenho3d.js` (`retanguloPuxador`, `normalizarGeometria`); Test `test/porta3d_regras.test.js`, `test/desenho3d.test.js` (ou o teste existente de `retanguloPuxador`).

**Interfaces (Produces):**
- `retanguloPuxador(nome, L, H, esp, recuo, tam, distancia?)`: `distancia` finita move o começo (lateral: y; topo/base: x), presa em `0 .. lado - comprimento`; `TOTAL` ignora.
- `geo.folhas[i].distancias: (number|null)[]`, alinhada a `posicoes`.
- `Porta3DRegras.distanciaPadrao(nome, lado, comp) -> number` (superior/esquerda 0; centro `round((lado-comp)/2)`; inferior/direita `lado-comp`).
- `Porta3DRegras.posicaoDaDistancia(nome, distancia, lado, comp) -> { nome, distancia: number|null }`: a até 15 mm de um padrão devolve esse nome e `null`; senão o nome mais próximo e a distância inteira.
- `Porta3DRegras.caberDistancia(distancia, lado, comp) -> { distancia, ajustada: boolean }`.

- [ ] **Step 1:** testes com porta 1000, puxador 200:

```js
assert.deepStrictEqual(D3.retanguloPuxador('LATERAL DIREITA SUPERIOR', 400, 1000, 10, 0, 200, 250), [390, 250, 10, 200]);
assert.strictEqual(D3.retanguloPuxador('LATERAL DIREITA SUPERIOR', 400, 1000, 10, 0, 200, 5000)[1], 800);
assert.deepStrictEqual(R.posicaoDaDistancia('Lateral Direita Centro', 12, 1000, 200), { nome: 'Lateral Direita Superior', distancia: null });
assert.deepStrictEqual(R.posicaoDaDistancia('Lateral Direita Centro', 250, 1000, 200), { nome: 'Lateral Direita Superior', distancia: 250 });
assert.deepStrictEqual(R.posicaoDaDistancia('Topo Esquerda', 300, 1000, 200), { nome: 'Topo Centro', distancia: 300 });
assert.deepStrictEqual(R.caberDistancia(700, 600, 200), { distancia: 400, ajustada: true });
```
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** commit `feat(puxador): contas da distância`.

### Tarefa 6: formulário, 2D e apresentação

**Files:** Modify `orcamentos.html` (estado, campos, `desenharVisualizacao` ~linha 2530, `geometria3D`, montagem do item ~2825, `preencherForm` ~2928, `limpar`), `apresentacao_cena.js` (`folhaDe`, `virar`); Test `test/puxador_distancia_tela.test.js`.

**Interfaces (Produces):** `detalhes.distanciasPux: (number|null)[][]` (por folha, alinhado à lista de `posicoesFolhas[f]`); ausente ou tudo `null` = como hoje. Funções da página: `definirDistanciaPuxador(folha, k, mm)`, `ajustarDistancias() -> aviso`.

Regras: um campo "Distância do puxador (mm)" (`data-inteiro`) por puxador não total, junto de `#pux-resumo`; vazio = padrão. Clique no 2D ou escolha de posição zera a distância daquele puxador. Par: a distância vale para as duas folhas espelhadas. `ajustarDistancias` roda em `aposMudarPosicao` e na mudança de altura, largura ou tamanho; ajuste mostra `⚠️ Distância do puxador ajustada para N mm — não cabe na porta.` Resumo: `F1: Lateral Direita Superior, a 250 mm do topo` (topo/base: `da esquerda`).

- [ ] **Step 1:** testes: item ida e volta conserva `distanciasPux`; porta reduzida de 1000 para 400 com distância 700 e puxador 200 → 200 e aviso; escolher outra posição zera; par espelhado repete; item sem o campo não ganha o campo.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** commit `feat(puxador): distância no formulário e no desenho`.

### Tarefa 7: arrastar o puxador no 3D

**Files:** Modify `porta3d_quadro.js`, `orcamentos.html`; Test `test/porta3d_quadro_tela.test.js`.

**Interfaces:** Consumes Tarefas 5 e 6. Produces opção `aoMoverPuxador(folha, k, nome, distancia)`.

Segurar um puxador não total e arrastar: segue o ponteiro no plano da folha; troca de lado quando o ponteiro fica mais perto de outro lado **permitido** (`posicoesPermitidas`); rótulo flutuante com a medida. Puxador total não é pego.

- [ ] **Step 1:** testes da função pura `ladoMaisProximo({ x, y, largura, altura, permitidas }) -> nome` (lado bloqueado nunca sai) e de que `aoMoverPuxador` passa por `liberarRecalculoEdicao`.
- [ ] **Step 2–4:** FAIL → implementar → PASS; conferir no Edge sem janela.
- [ ] **Step 5:** commit `feat(puxador): arrastar no 3D`.

### Tarefa 8: gravar, copiar e validar no servidor

**Files:** Modify `seguranca/instalacao.js`, `rotas/ped_orc.js` (`TABELAS_DOC`, `COPIA_TABELAS`, `gravarItem`, salvar, excluir, `traduzirDoBanco`), `calculo/regras_item.js`; Test `test/puxador_distancia_rotas.test.js`, `test/regras_item.test.js`; `test/apoio/bancoPedOrc.js` conhece a tabela nova.

**Interfaces (Produces):** tabela `web_puxador_posicao (id, TIPO, NUMERO, ITEM, DADOS TEXT, CRIADO_EM)`, única `(TIPO, NUMERO, ITEM)`, `DADOS` = JSON de `distanciasPux`; chave `dist` em `linhas`. A linha só existe quando há alguma distância. Regra `puxador_distancia_fora` (bloqueia, item): inteiro ≥ 0 e `distância + tamanho ≤` altura (lateral) ou largura da folha (topo/base); mensagem `Folha N: o puxador a D mm não cabe na folha.`

- [ ] **Step 1:** testes: salvar grava e reabrir devolve; salvar de novo sem distância apaga a linha; excluir apaga; copiar item `intacto`, transformar orçamento em pedido e virar pedido levam junto; linha órfã de número reaproveitado é apagada antes de gravar (mesmo cuidado de `apagarPP`); preço igual com e sem distância; regra recusa 900 em folha 1000 com puxador 200, aceita 800, ignora total.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** commit `feat(puxador): distância gravada com o item`.

### Tarefa 9: PDF, Guia, portal e documentação

**Files:** Modify `pdf/carregar_ped_orc.js`, `pdf/ped_orc.js` (`descricaoItem`, linhas "Posição:" ~174 e ~202/211), `index.js` e `rotas/portal_documentos.js` se repassarem o corpo campo a campo; `docs/regras/apresentacao-3d.md`, `docs/regras/livro-de-regras.md`, `CLAUDE.md`; Test `test/puxador_distancia_pdf.test.js`.

**Interfaces:** Consumes Tarefa 8. Texto: `Posição: Lateral Direita Superior, a 250 mm do topo` (topo/base: `da esquerda`); sem distância, a linha de hoje, byte a byte.

- [ ] **Step 1:** testes de `descricaoItem`: giro com distância; sem distância igual ao atual; correr com 2 folhas de distâncias diferentes imprime cada uma na sua; linha agrupada (QTD 2) com distâncias diferentes não repete a primeira; o PDF do portal traz o texto e nenhum valor; falha ao ler a tabela não derruba o PDF.
- [ ] **Step 2–4:** FAIL → implementar → `npm test`: só a linha de base.
- [ ] **Step 5:** documentar (inclui: DDL não testado em MySQL real, celular não testado); commit; lembrar o dono da ordem de publicação.
