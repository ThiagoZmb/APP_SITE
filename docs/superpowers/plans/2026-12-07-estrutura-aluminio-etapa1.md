# Estrutura de alumínio e vidro no montador — Etapa 1 (desenho) — Plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Goal:** No "Novo móvel" do montador, criar o tipo "Estrutura de alumínio e vidro". A pessoa desenha barras de perfil do cadastro com ligações de 45° e 90°, vidros sobrepostos ou encaixados, LED e acessórios manuais, vê a seção real no 3D e acompanha a lista de materiais ao vivo, sem preço. A estrutura é salva na mesma biblioteca de móveis, marcada com o tipo.

**Architecture:** O modelo da estrutura fica em módulos puros (UMD, testáveis no Node): `Estrutura` (barras, ligações, resolução e edição), `EstruturaPecas` (vidros, LED e acessórios), `EstruturaMateriais` (lista e pendências) e `EstruturaSalva` (validação para a biblioteca). A camada da estrutura é uma segunda camada (`#es-camada`) com controlador próprio (`EstruturaTela`). Ela reaproveita a cena e a interação do `Montador3D` (caixas + `forma` opcional para a seção real), o `Gestos3D`, o `MontadorMenu.ligar`, a `MontadorBiblioteca` e os `MontadorSalvos`, os dois últimos parametrizados com padrões que deixam o MDF idêntico. O montador de MDF só ganha dois ganchos opcionais (`deps.estrutura`): o botão "Estrutura de alumínio e vidro" no começo e a delegação do botão "Montar móvel" quando o último tipo usado foi a estrutura.

**Tech Stack:** JavaScript puro sem build (UMD), Three.js já carregado (`js/desenho3d.js`), Node + Express 4 + mysql2 no servidor, testes `node:test` + `node:assert` com banco simulado.

**Spec:** `docs/superpowers/specs/2026-12-07-estrutura-aluminio-design.md` (este plano cobre só a seção 8, etapa 1; as etapas 2 e 3 ficam fora).

## Global Constraints

- **Montador de MDF intocado:** nenhum teste existente de `test/movel*.test.js`, `test/montador*.test.js`, `test/moveis_rotas.test.js` e `test/perfil_secoes*.test.js` muda de expectativa. Só arquivos de apoio (`test/apoio/bancoMoveis.js`) podem ser ajustados, para a coluna nova.
- **Sem dinheiro na etapa 1:** nenhum módulo, rota ou tela da estrutura lê ou mostra `VALOR_FIXO`, preço ou percentual. "Levar ao orçamento" não existe na camada da estrutura.
- **Barras** = produtos das classes **Perfil, Perfil AC, Puxador e Trilhos**. **Vidro** = classe Revestimento. **LED e acessórios** = classes Acessórios e Acessório. A estrutura guarda o produto pelo `MODELO` (como o resto do orçamento).
- **Vidro: 4 mm por padrão, espessura editável por vidro.** O 3D desenha a espessura escolhida.
- **Ligação** `'90'` ou `'45'`, escolhida ao criar (padrão da estrutura) e alterável ligação por ligação. Na de 90°, a barra que encosta desconta a espessura da barra contínua. Na de 45°, as duas vão até a quina externa.
- **Vidro encaixado** = vão interno + canal do lado 1 + canal do lado 2 − folga total (padrão `2`). **Sobreposto** = medida externa do quadro − 2 × recuo em cada borda (padrão `0`).
- **Medida nunca inventada:** perfil sem seção e sem medida digitada, comprimento ≤ 0, barra fora da caixa, vidro sem quadro e vidro encaixado sem canal conhecido viram **pendência visível**. Nunca zero e nunca retângulo inventado.
- **Altura antes da largura** em toda exibição (rótulos, cotas, lista, textos).
- Medidas em **mm inteiros de 1 a 10000** (`Estrutura.MEDIDA_MAX = 10000`).
- Tabelas: só `web_moveis` ganha a coluna `tipo` (`VARCHAR(12) NOT NULL DEFAULT 'mdf'`), por migração idempotente **só ADD COLUMN**. Nenhuma tabela do VB é alterada. O cadastro só é lido, pelas rotas que já existem (`/catalogos`, `/catalogos_filtro`, `/perfil_secoes`).
- Front sem build, módulos puros UMD, CSP sem script inline, textos na tela só por `textContent`, visual pelas classes de `css/montador.css`/`css/tema.css` (DESIGN.md). A camada nova usa as classes do montador e não traz cores soltas.
- Toda rota continua passando por `registro.rota(...)`. A etapa 1 não cria permissão nova: a biblioteca usa `orcamentos.criar` / `moveis_biblioteca.gerir`, como hoje.
- **Publicar o servidor antes do front** (o servidor antigo ignoraria `tipo` e gravaria a estrutura como MDF inválido).
- Cada `<script>` tocado em `orcamentos.html` ganha um `?v=` novo.
- Commits direto na `main` (preferência do dono), um por tarefa.

## Review Focus

- **Móvel de MDF já salvo (sem coluna `tipo`, rascunho antigo):** continua abrindo como MDF. `GET /moveis` sem `?tipo=` devolve só MDF, para o front antigo não ver estruturas. Teste na Tarefa 11.
- **Estrutura aberta pelo lugar errado:** um móvel de tipo `estrutura` pedido pela janela do MDF, ou o contrário, mostra "Este móvel é de outro tipo." e não carrega nada. Teste na Tarefa 12.
- **Apagar uma barra que outras usam como apoio:** as pontas presas a ela se reencaixam na barra seguinte ou na caixa. O vidro do quadro vira pendência "sem quadro fechado" e não some. O LED perde só aquela barra. Teste na Tarefa 4.
- **Mover o montante do meio de dois módulos:** as travessas presas a ele esticam ou encolhem, e os vidros dos dois lados se reajustam no mesmo passo do Desfazer. Teste na Tarefa 5.
- **Rascunho da estrutura estragado no navegador:** a camada da estrutura abre no começo, e o montador de MDF e a tela de orçamentos seguem funcionando. Teste na Tarefa 15.

---

## Estrutura de arquivos

| Arquivo | Papel |
|---|---|
| `calculo/perfil_secoes.js` (mod.) | classe `Perfil AC` → seção do tipo `perfil` |
| `rotas/perfil_secoes.js` (mod.) | mensagem de classe aceita cita Perfil AC |
| `js/desenho3d.js` (mod.) | `montarMalhaPeca(secao, comprimento, triangular, pontas?)` |
| `calculo/estrutura.js` (novo) | `Estrutura`: modelo, caixa inicial, seção orientada, resolução, edição de barras, histórico, rascunho |
| `calculo/estrutura_pecas.js` (novo) | `EstruturaPecas`: quadro, vidro, LED, acessório e medidas |
| `calculo/estrutura_materiais.js` (novo) | `EstruturaMateriais`: lista de materiais e pendências |
| `calculo/estrutura_salva.js` (novo) | `EstruturaSalva`: limites, validação e cópia limpa para a biblioteca |
| `js/estrutura3d.js` (novo) | `Estrutura3D` (puro): caixas da cena com `forma`, pontas de 45°, cotas |
| `js/montador3d.js` (mod.) | caixa com `forma` vira malha extrudada; `led` não se arrasta |
| `seguranca/instalacao.js` (mod.) | `web_moveis.tipo` (DDL e migração ADD COLUMN) |
| `rotas/moveis.js` (mod.) | `tipo` na lista, na leitura e na gravação; validação por tipo |
| `js/montador_biblioteca.js`, `js/montador_salvos.js` (mod.) | parâmetros opcionais (prefixo, catálogo, tipo, módulo); padrão = MDF |
| `js/estrutura_catalogo.js` (novo) | `EstruturaCatalogo`: produtos por papel e acabamentos, pelas rotas atuais |
| `js/estrutura_menu.js` (novo) | `EstruturaMenu.itens(...)` (puro) |
| `js/estrutura_paineis.js` (novo) | `EstruturaPaineis`: propriedades, lista de peças e lista de materiais |
| `js/estrutura_tela.js` (novo) | `EstruturaTela.ligar(...)`: camada, estado, arraste, Desfazer, rascunho, biblioteca |
| `js/montador_tela.js` (mod.) | ganchos opcionais `deps.estrutura` |
| `orcamentos.html`, `css/montador.css` (mod.) | camada `#es-camada`, scripts, ligação |
| `docs/regras/estrutura-aluminio.md` (novo), `docs/regras/montador-movel.md`, `CLAUDE.md` (mod.) | regras e resumo |

### Formato do JSON da estrutura (versão 1)

```js
{
  versao: 1, tipo: 'estrutura',
  altura, largura, profundidade,            // caixa externa (mm); x = largura, y = altura, z de trás (0) para a frente
  ligacaoPadrao: '90' | '45',
  padrao: { produto, acabamento },          // usado nas barras novas
  secoesDigitadas: { [produto]: { largura, altura } },   // perfis sem desenho na biblioteca
  barras: [{ id, eixo: 'x'|'y'|'z', produto, acabamento, giro: 0|90|180|270, virar: bool,
             pos: { [u]: { de: 'inicio'|'fim', mm }, [v]: { de, mm } },     // u, v = Estrutura.CRUZADOS[eixo]
             ini: { ref: 'caixa' | idBarra, ligacao: '90'|'45' }, fim: { idem } }],
  vidros: [{ id, produto, espessura: 4, montagem: 'encaixado'|'sobreposto', folga: 2, recuo: 0, canal: null|mm,
             quadro: null | { plano: 'xy'|'yz'|'xz', barras: [a, b, c, d] } }],   // [baixo/frente-1, cima/frente-2, esq, dir] no plano
  leds: [{ id, produto, acabamento: null|string, barras: [ids], comprimento: null|mm }],
  acessorios: [{ id, produto, quantidade, ligadoA: null }],   // ligadoA: reservado para a etapa 3 (ponta/ligação)
  proximoId, bloqueadas?: [ids]
}
```

`secaoDe(produto)` é a função de consulta da seção que todos os módulos puros recebem por último. No navegador ela vem de `PerfilSecoes.porModelo` (perfil) / `trilhoPorModelo` / `puxadorPorModelo` e, nos testes, de um objeto simples. Ela devolve `{ largura, altura, contorno, vazados, canalVidro? } | null`.

---

### Task 1: Perfil AC na biblioteca de seções

**Files:**
- Modify: `calculo/perfil_secoes.js:43` (`TIPOS_DA_CLASSE`)
- Modify: `rotas/perfil_secoes.js:56` (texto do 422)
- Test: `test/perfil_secoes.test.js`, `test/perfil_secoes_rotas.test.js`

**Interfaces:**
- Produces: `PerfilSecoes.tipoDaClasse('Perfil AC') === 'perfil'`; `especieDoDesenho('Perfil AC') === 'perfil'`. A aba "Desenho 3D" de `produtos.html` passa a aparecer para Perfil AC sem mudança no editor, porque `perfil_editor.js` usa `tipoDaClasse`.

- [ ] **Step 1: Write the failing tests**

```js
// test/perfil_secoes.test.js
test('Perfil AC tem seção do tipo perfil; classe sem desenho continua null', () => {
  assert.equal(S.tipoDaClasse('Perfil AC'), 'perfil');
  assert.equal(S.tipoDaClasse('  perfil ac '), 'perfil');
  assert.equal(S.especieDoDesenho('Perfil AC', ''), 'perfil');
  assert.equal(S.tipoDaClasse('Revestimento'), null);
});
// test/perfil_secoes_rotas.test.js: PUT /perfil_secoes/:codigo de produto CLASSE 'Perfil AC' grava (200) como seção sem `tipo`;
// o 422 de classe sem desenho diz 'Só produtos da classe Perfil, Perfil AC, Trilhos ou Puxador têm desenho de seção.'
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `node --test test/perfil_secoes.test.js test/perfil_secoes_rotas.test.js`
Expected: FAIL nos dois testes novos.

- [ ] **Step 3: Acrescentar `'PERFIL AC': 'perfil'` em `TIPOS_DA_CLASSE` e trocar a mensagem do 422.** A chave é normalizada por `norm` (maiúsculas, espaços das pontas removidos). Atualizar também o comentário do topo do arquivo.

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `node --test test/perfil_secoes.test.js test/perfil_secoes_rotas.test.js test/perfil_secoes_biblioteca.test.js`
Expected: PASS, inclusive os testes que já existiam.

- [ ] **Step 5: Commit** — `git commit -m "feat(perfis): classe Perfil AC aceita desenho de seção"`

---

### Task 2: `montarMalhaPeca` com pontas fornecidas

**Files:**
- Modify: `js/desenho3d.js:393` (`montarMalhaPeca`)
- Test: `test/perfil_secoes.test.js` (junto do teste de malha que já existe)

**Interfaces:**
- Produces: `Desenho3D.montarMalhaPeca(secao, comprimento, triangular, pontas?)`. `pontas(q: [x, y]) => [inicio, fim]` substitui `PerfilSecoes.pontasPeca`. Sem o 4º argumento, o resultado é byte a byte o de hoje.

- [ ] **Step 1: Write the failing test**

```js
test('montarMalhaPeca com pontas próprias: 45° só no início desconta metade', () => {
  const sec = { junta: 'reta', contorno: [[0, 0], [10, 0], [10, 20], [0, 20]], vazados: [] };
  const leque = c => c.slice(2).map((_, i) => [0, i + 1, i + 2]);
  // início em 45° (recua y), fim reto: comprimento médio = 100 - 10
  perto(volume(D3.montarMalhaPeca(sec, 100, leque, q => [q[1], 100]).posicoes), 10 * 20 * 90, 1e-6);
  assert.deepEqual(D3.montarMalhaPeca(sec, 100, leque), D3.montarMalhaPeca(sec, 100, leque, undefined));
});
```

(`volume` e `perto` já existem no arquivo; se `volume` for local ao teste de hoje, ele passa para o escopo do arquivo.)

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/perfil_secoes.test.js` → FAIL (volume 200 × 100 em vez de 200 × 90).
- [ ] **Step 3: Em `montarMalhaPeca`, `const pontas = pontasDadas || (q => ...regra atual...)`.**
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/perfil_secoes.test.js test/apresentacao*.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(3d): montarMalhaPeca aceita pontas por ponto"`

---

### Task 3: Modelo da estrutura, caixa inicial e seção orientada

**Files:**
- Create: `calculo/estrutura.js` (UMD; no Node faz `require('./movel.js')` só para `historico` e `ima`; no navegador usa `raiz.Movel`)
- Test: `test/estrutura.test.js`

**Interfaces:**
- Produces:
  - Constantes: `MEDIDA_MAX = 10000`, `LIGACOES = ['90','45']`, `GIROS = [0,90,180,270]`, `CRUZADOS = { x: ['z','y'], y: ['z','x'], z: ['x','y'] }`, `EIXOS = ['x','y','z']`.
  - `novo({ altura, largura, profundidade, inicio: 'caixa'|'vazio', ligacao: '90'|'45', produto, acabamento, secao?: { largura, altura } }, secaoDe) -> { ok: true, estrutura } | { ok: false, erro }`
  - `secaoDaBarra(est, barra, secaoDe) -> secao | null`: primeiro a biblioteca, depois `est.secoesDigitadas[produto]` (vira retângulo `contorno [[0,0],[l,0],[l,a],[0,a]]`, sem `canalVidro`).
  - `secaoOrientada(barra, secao) -> { du, dv, contorno, vazados, canalVidro?, abertura: { eixo: 'u'|'v', sinal: 1|-1 } }`
  - `inteiro(v)` (mesma regra de `Movel.inteiro`).
- Regras fixadas:
  - Orientação: `virar` troca `sy` por `altura − sy` antes do giro. Giro 0: `(u, v) = (sx, sy)`. Giro 90: `(sy, largura − sx)`. Giro 180: `(largura − sx, altura − sy)`. Giro 270: `(altura − sy, sx)`. A abertura (lado `sy = altura`) fica em `+v`, `+u`, `−v` e `−u` (giros 0/90/180/270, sem virar), com o sinal trocado quando há virar.
  - Caixa inicial: 4 montantes (eixo y, as duas pontas na caixa), 4 travessas (eixo x) e 4 barras de profundidade (eixo z), todas com `padrao.produto`/`acabamento` e a ligação padrão nas pontas. Na de 90°, as travessas e as barras de profundidade se prendem aos montantes (`ref: id`), e os montantes vão de ponta a ponta na caixa. Na de 45°, as refs são as mesmas e as pontas recebem `'45'`. As barras da direita, de cima e da frente usam `pos.de = 'fim'`. Barras à direita e em cima ganham `virar: true`, para a abertura da seção ficar voltada para dentro da caixa.
  - Perfil sem seção na biblioteca exige `secao` com largura e altura inteiras de 1 a 300 (`PerfilSecoes.LIMITES.dimMax`), que vai para `secoesDigitadas`.

- [ ] **Step 1: Write the failing tests**

```js
const E = require('../calculo/estrutura.js');
const semSecao = () => null;
const base = (extra = {}) => ({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 }, ...extra });

test('novo: caixa inicial = 12 barras (4 por eixo) com o perfil padrão; vazio = nenhuma', () => {
  const r = E.novo(base(), semSecao);
  assert.equal(r.ok, true);
  assert.deepEqual(['x', 'y', 'z'].map(e => r.estrutura.barras.filter(b => b.eixo === e).length), [4, 4, 4]);
  assert.ok(r.estrutura.barras.every(b => b.produto === 'P20' && b.acabamento === 'Bronze'));
  assert.deepEqual(r.estrutura.secoesDigitadas, { P20: { largura: 20, altura: 20 } });
  assert.equal(E.novo(base({ inicio: 'vazio' }), semSecao).estrutura.barras.length, 0);
});
test('novo recusa medida fora de 1..10000, ligação ou início inválidos e perfil sem seção nem medida', () => {
  assert.equal(E.novo(base({ altura: '0' }), semSecao).erro, 'Informe a altura da estrutura em mm (número inteiro de 1 a 10000).');
  assert.equal(E.novo(base({ ligacao: '30' }), semSecao).erro, 'Escolha a ligação dos cantos: 45° ou 90°.');
  assert.equal(E.novo(base({ secao: undefined }), semSecao).erro, 'O perfil P20 não tem desenho na biblioteca: informe a largura e a altura da seção (mm).');
  assert.equal(E.novo(base({ secao: undefined }), p => p === 'P20' ? { largura: 20, altura: 40, contorno: [[0,0],[20,0],[20,40],[0,40]], vazados: [] } : null).ok, true);
});
test('secaoOrientada: giro troca as medidas, virar espelha; abertura acompanha', () => {
  const s = { largura: 20, altura: 40, contorno: [[0, 0], [20, 0], [20, 40], [0, 40]], vazados: [] };
  const o = (giro, virar) => E.secaoOrientada({ giro, virar }, s);
  assert.deepEqual([o(0, false).du, o(0, false).dv, o(90, false).du, o(90, false).dv], [20, 40, 40, 20]);
  assert.deepEqual(o(90, false).contorno[0], [0, 20]);     // (sx 0, sy 0) -> (u = sy, v = largura - sx)
  assert.deepEqual(o(0, true).contorno[0], [0, 40]);       // virar: sy -> altura - sy
  assert.deepEqual([0, 90, 180, 270].map(g => o(g, false).abertura), [{ eixo: 'v', sinal: 1 }, { eixo: 'u', sinal: 1 }, { eixo: 'v', sinal: -1 }, { eixo: 'u', sinal: -1 }]);
  assert.deepEqual(o(0, true).abertura, { eixo: 'v', sinal: -1 });
});
test('caixa inicial: montantes da direita e travessas de cima viradas (abertura para dentro)', () => {
  const { estrutura } = E.novo(base(), semSecao);
  const dir = estrutura.barras.filter(b => b.eixo === 'y' && b.pos.x.de === 'fim');
  assert.equal(dir.length, 2); assert.ok(dir.every(b => b.virar === true));
});
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura.test.js` → FAIL ("Cannot find module").
- [ ] **Step 3: Implementar `novo`, `secaoDaBarra`, `secaoOrientada` e as constantes em `calculo/estrutura.js`.** As mensagens são exatamente as dos testes. Também a de profundidade/largura, com "a largura"/"a profundidade".
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): modelo, caixa inicial e seção orientada"`

---

### Task 4: Resolução: posição, comprimento de corte e pendências das barras

**Files:**
- Modify: `calculo/estrutura.js`
- Test: `test/estrutura.test.js`

**Interfaces:**
- Produces: `resolver(est, secaoDe) -> { caixa: { x0:0, x1:L, y0:0, y1:A, z0:0, z1:P }, barras: [{ id, eixo, x0, x1, y0, y1, z0, z1, corte, ini: '90'|'45', fim: '90'|'45', erro: null|texto }], pendencias: [texto], avisos: [texto] }`
- Regras:
  - Medidas cruzadas: `du`/`dv` de `secaoOrientada`. A posição em u/v vem de `pos` (`de: 'fim'` mede da face máxima da caixa).
  - Ponta `ref: 'caixa'` = face da caixa naquele eixo. Ponta `ref: B` com `'90'` = face de B mais próxima; com `'45'` = face de B mais distante (quina externa). `corte = fim − ini` (resolvido, inteiro).
  - Ref para barra que não existe = trata como `'caixa'` (nunca lança).
  - Erros por barra (também vão para `pendencias`, nesta ordem):
    - `'Barra nº {id} ({produto}): informe a largura e a altura da seção.'` (sem seção; a barra não tem caixa)
    - `'Barra nº {id}: comprimento de corte {c} mm (precisa ser maior que zero).'`
    - `'Barra nº {id} fora da estrutura.'`

- [ ] **Step 1: Write the failing tests**

```js
const corteDe = (r, eixo) => r.barras.filter(b => b.eixo === eixo).map(b => b.corte);
test('cortes da caixa 800 × 1200 × 400, seção 20 × 20, em 90°: montante contínuo, as outras descontam', () => {
  const r = E.resolver(E.novo(base(), semSecao).estrutura, semSecao);
  assert.deepEqual(corteDe(r, 'y'), [800, 800, 800, 800]);
  assert.deepEqual(corteDe(r, 'x'), [1160, 1160, 1160, 1160]);
  assert.deepEqual(corteDe(r, 'z'), [360, 360, 360, 360]);
  assert.ok(r.barras.every(b => b.ini === '90' && b.fim === '90' && b.erro === null));
});
test('em 45° todas vão até a quina externa', () => {
  const r = E.resolver(E.novo(base({ ligacao: '45' }), semSecao).estrutura, semSecao);
  assert.deepEqual([corteDe(r, 'y')[0], corteDe(r, 'x')[0], corteDe(r, 'z')[0]], [800, 1200, 400]);
  assert.ok(r.barras.every(b => b.ini === '45' && b.fim === '45'));
});
test('seção 20 × 40 deitada: travessa desconta a medida do montante no eixo x (40)', () => {
  const est = E.novo(base({ secao: { largura: 20, altura: 40 } }), semSecao).estrutura;
  assert.equal(corteDe(E.resolver(est, semSecao), 'x')[0], 1200 - 2 * 40);
});
test('pendências: barra sem seção, de comprimento zero e fora da caixa', () => {
  const est = E.novo(base(), semSecao).estrutura;
  est.secoesDigitadas = {};
  assert.match(E.resolver(est, semSecao).pendencias[0], /^Barra nº 1 \(P20\): informe a largura e a altura da seção\.$/);
});
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura.test.js` → FAIL (`E.resolver` não existe).
- [ ] **Step 3: Implementar `resolver`.** É uma passada só, porque as refs apontam para barras cujas faces cruzadas dependem apenas de `pos`. A face de B no eixo da barra A é `B[eixoA + '0']` ou `B[eixoA + '1']`.
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): resolução das barras e comprimento de corte 45/90"`

---

### Task 5: Edição das barras, ligações, histórico e rascunho

**Files:**
- Modify: `calculo/estrutura.js`
- Test: `test/estrutura_edicao.test.js`

**Interfaces** (todas puras, nunca mudam a entrada; as que podem falhar devolvem `{ ok: true, estrutura } | { ok: false, erro }`):
- `inserirBarra(est, eixo, x, y, secaoDe)`: o ponto (x, y) da vista de frente é o centro. As pontas se prendem, com `'90'`, à barra perpendicular mais próxima de cada lado no eixo da barra, ou à caixa. A barra usa `padrao.produto`/`acabamento`. Na barra de eixo z, a posição em z vai para a face da frente (`de: 'fim', mm: 0`).
- `mover(est, id, x, y, tolerancia, semIma, secaoDe) -> { estrutura, guias }`: eixo x anda em y, eixo y anda em x, eixo z anda em x e y. Fica dentro da caixa. O ímã (`Movel.ima`) puxa para as faces e os centros das outras barras e da caixa. Ponta cuja barra de apoio deixou de cruzar a linha da barra movida se prende de novo (mesma regra do `inserirBarra`), mantendo o tipo de ligação. Barra bloqueada não se move.
- `copiarArrastando(est, id, x, y, tolerancia, semIma, secaoDe) -> { estrutura, id, ids, fantasmas, guias }`: o mesmo formato de `Movel.copiarArrastando`. A cópia que cairia exatamente sobre uma barra igual não é criada (`ids: []`).
- `duplicar(est, id, secaoDe)` (cópia deslocada de 100 mm no eixo de movimento, limitada à caixa), `apagar(est, id, secaoDe)`, `girar(est, id)` (+90°, volta a 0 depois de 270), `virar(est, id)`.
- `apagar`: as pontas de outras barras presas à apagada se prendem de novo; vidros com a barra no quadro ficam com `quadro: null`; LEDs perdem o id.
- `trocarProduto(est, ids, produto, acabamento, secaoDigitada?, secaoDe)`: troca em várias barras. Se o perfil não tem seção nem medida, pede `secaoDigitada` e recusa com a mensagem da Tarefa 3.
- `digitarSecao(est, produto, { largura, altura })`.
- `mudarLigacao(est, id, ponta: 'ini'|'fim', tipo, secaoDe)`: muda essa ponta e a ponta da outra barra que se encontra nesse mesmo canto (a que tem ref para esta barra, ou ref para a caixa no mesmo ponto).
- `redimensionar(est, { altura, largura, profundidade }, secaoDe)`, `bloquear(est, id, sim)`, `bloqueada(est, id)`, `desbloquearTudo(est)`.
- `folgas(est, id, secaoDe) -> { eixo, limite0, limite1, antes, depois } | null`, no mesmo formato de `Movel.folgas` (para `Montador3D.cotasDaPeca`). Barra de eixo z usa o eixo `x`.
- `afastar(est, id, qual: 'antes'|'depois', texto, secaoDe) -> { ok, estrutura, ajustada: null|mm }`.
- `historico = Movel.historico` (reexportado), `serializar(est) -> texto` (`{ versao: 1, estrutura }`), `restaurar(texto) -> { estrutura } | null` (valida a forma de tudo; ids inteiros e únicos, menores que `proximoId`; refs inteiras ou `'caixa'`).

- [ ] **Step 1: Write the failing tests**

```js
// caixa 800 × 1200 × 400, seção 20 × 20, 90°, vista de frente
test('inserir montante no meio: pontas presas às travessas de baixo e de cima, corte 760', () => {
  const r = E.inserirBarra(caixa(), 'y', 600, 400, semSecao);
  const b = r.estrutura.barras.at(-1);
  assert.deepEqual([b.ini.ligacao, b.fim.ligacao], ['90', '90']);
  assert.equal(E.resolver(r.estrutura, semSecao).barras.find(q => q.id === b.id).corte, 760);
});
test('mover o montante do meio: as travessas presas a ele acompanham (módulos assimétricos)', () => {
  // inserir montante em x = 600 e uma travessa à esquerda dele, presa a ele; mover o montante para x = 400
  // travessa da esquerda: corte = 400 - 20 - 10 (meio montante) ... valor exato pela regra de 90°
});
test('apagar barra de apoio: pontas reencaixam na caixa/na próxima, vidro perde o quadro, LED perde a barra', () => { /* ... */ });
test('mudarLigacao no canto: a ponta da outra barra muda junto; 90 -> 45 alonga a travessa para 1200', () => { /* ... */ });
test('girar 4 vezes volta ao começo; virar duas vezes volta; bloqueada não se move nem se apaga', () => { /* ... */ });
test('copiar arrastando cria uma barra igual na nova posição; sobre outra igual não cria (ids vazios)', () => { /* ... */ });
test('cota: afastar além do vão ajusta ao máximo e avisa (ajustada)', () => { /* ... */ });
test('restaurar: texto estragado, ref quebrada ou id repetido = null; serializar/restaurar ida e volta', () => {
  assert.equal(E.restaurar('{'), null);
  const est = caixa();
  assert.deepEqual(E.restaurar(E.serializar(est)).estrutura, est);
});
```

Cada teste com `/* ... */` precisa de asserções de valor exato. Os números saem da regra de 90° da Tarefa 4 (caixa 1200, seção 20). Exemplo: montante movido para o centro x = 400 deixa a travessa da esquerda, presa entre o montante da caixa e ele, com corte `400 − 20 − 10 = 370`.

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura_edicao.test.js` → FAIL.
- [ ] **Step 3: Implementar as funções acima em `calculo/estrutura.js`**, no estilo de `calculo/movel.js` (`copia`, `falha`, `porPosicao`).
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura.test.js test/estrutura_edicao.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): editar barras, ligações, cotas, Desfazer e rascunho"`

---

### Task 6: Vidros, LED e acessórios

**Files:**
- Create: `calculo/estrutura_pecas.js` (UMD, global `EstruturaPecas`; usa `Estrutura`)
- Modify: `calculo/estrutura.js` (`apagar` e `restaurar` já tratam `vidros`/`leds`/`acessorios`; aqui só a validação da forma de cada um, se ainda faltar)
- Test: `test/estrutura_pecas.test.js`

**Interfaces:**
- `ESPESSURA_PADRAO = 4`, `FOLGA_PADRAO = 2`, `RECUO_PADRAO = 0`, `PLANOS = ['xy','yz','xz']`.
- `acharQuadro(est, plano, x, y, secaoDe) -> { plano, barras: [a, b, c, d] } | null`: as quatro barras mais próximas que fecham o ponto no plano. `xy` = frente (as barras da face da frente); `yz` = lateral (lado esquerdo se x < L/2, senão direito); `xz` = horizontal na altura y (a mais próxima).
- `inserirVidro(est, plano, x, y, produto, secaoDe) -> { ok, estrutura }`: o vidro nasce `encaixado` (4 mm, folga 2, recuo 0); sem quadro → `{ ok: false, erro: 'Não há quadro fechado de barras nesse ponto.' }`.
- `editarVidro(est, id, campo: 'produto'|'espessura'|'montagem'|'folga'|'recuo'|'canal', valor)`. Espessura inteira de 1 a 50; folga, recuo e canal inteiros de 0 a 100; `canal` vazio = `null`.
- `inserirLed(est, barras: [ids], produto, acabamento)`, `editarLed(est, id, campo: 'produto'|'acabamento'|'barras'|'comprimento', valor)`.
- `inserirAcessorio(est, produto, quantidade)`, `editarAcessorio(est, id, campo, valor)` (quantidade inteira de 1 a 999).
- `medir(est, resolvido, secaoDe) -> { vidros: [{ id, plano, dim1, dim2, nomes: [n1, n2], x0..z1, erro, aviso }], leds: [{ id, metros, erro }], pendencias, avisos }`
  - Nomes: `xy` → `['Altura','Largura']`; `yz` → `['Altura','Profundidade']`; `xz` → `['Profundidade','Largura']`.
  - Encaixado, para cada dimensão: vão interno entre as faces das duas barras + canal de cada lado − folga. O canal de um lado vale `secao.altura − canalVidro.y0` quando a seção tem `canalVidro` e a abertura da barra (`secaoOrientada(...).abertura`) aponta para o centro do quadro. Senão vale `vidro.canal`. Sem os dois → erro `'Vidro nº {id}: informe a profundidade do canal.'`.
  - Aviso (não bloqueia): `'Vidro nº {id}: espessura {e} mm maior que o canal ({w} mm).'` quando `e > canalVidro.x1 − canalVidro.x0` em algum lado com seção.
  - Sobreposto: medida externa (faces de fora das barras do quadro) − 2 × recuo. Fica na face de fora do quadro: em cima, no horizontal; virado para a borda da caixa mais próxima, no vertical.
  - `quadro: null` ou barra do quadro inexistente → `'Vidro nº {id}: sem quadro fechado.'`.
  - LED: `metros = (comprimento ?? soma dos cortes das barras) / 1000`. Sem barra → `'LED nº {id}: sem barra.'`.

- [ ] **Step 1: Write the failing tests**

```js
test('encaixado com canal digitado 8: 760 + 16 - 2 = 774 (altura) por 1160 + 16 - 2 = 1174 (largura)', () => {
  let est = caixa();                                    // 800 × 1200 × 400, 20 × 20, 90°
  est = P.inserirVidro(est, 'xy', 600, 400, 'Incolor 4', semSecao).estrutura;
  est = P.editarVidro(est, est.vidros[0].id, 'canal', '8').estrutura;
  const v = P.medir(est, E.resolver(est, semSecao), semSecao).vidros[0];
  assert.deepEqual([v.dim1, v.dim2, v.nomes], [774, 1174, ['Altura', 'Largura']]);
});
test('sobreposto: externa 800 × 1200; recuo 5 em cada borda = 790 × 1190', () => { /* ... */ });
test('canal pela seção só quando a abertura aponta para o quadro; espessura maior que o canal = aviso, não erro', () => {
  // seção { largura: 20, altura: 20, canalVidro: { x0: 8, x1: 12, y0: 12 } } -> canal 8, largura 4; vidro de 6 mm -> aviso
});
test('encaixado sem canal conhecido = pendência; vidro sem quadro = pendência', () => { /* ... */ });
test('mover o montante do meio reajusta os vidros dos dois módulos (Review Focus)', () => {
  // dois quadros frontais separados por um montante em x = 600; mover para 400: largura do esquerdo diminui 200, a do direito aumenta 200
});
test('LED na travessa de cima da frente = 1,16 m; comprimento digitado manda; acessório recusa quantidade 0', () => { /* ... */ });
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura_pecas.test.js` → FAIL.
- [ ] **Step 3: Implementar `calculo/estrutura_pecas.js`.**
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura*.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): vidros sobreposto/encaixado, LED e acessórios"`

---

### Task 7: Lista de materiais ao vivo (sem preço)

**Files:**
- Create: `calculo/estrutura_materiais.js` (UMD, global `EstruturaMateriais`)
- Test: `test/estrutura_materiais.test.js`

**Interfaces:**
- `listar(est, secaoDe) -> { perfis, vidros, leds, acessorios, pendencias, avisos, valida }`
  - `perfis: [{ produto, acabamento, barras, metros, cortes: [{ comprimento, ini, fim, quantidade }] }]`: agrupado por produto + acabamento. Os cortes iguais (comprimento + tipos das pontas, sem importar a ordem ini/fim) somam quantidade e ficam em ordem decrescente de comprimento. `metros` é arredondado a 0,001.
  - `vidros: [{ produto, espessura, montagem, pecas: [{ dim1, dim2, nomes, quantidade }], m2 }]`: agrupado por produto + espessura + montagem. `m2` é arredondado a 0,0001.
  - `leds: [{ produto, acabamento, metros }]`, `acessorios: [{ produto, unidades }]`.
  - Peça com erro fica fora das somas e o erro vai para `pendencias`. `valida = pendencias.length === 0` (a etapa 2 usa).
  - Nenhum campo com nome de dinheiro (`valor`, `preco`, `total`, `unitario`).
- `textoCorte(c) -> 'Corte 1160 mm (90°/90°) × 4'` e `textoVidro(p) -> 'Altura 774 × Largura 1174 mm × 1'` (Altura antes da Largura).

- [ ] **Step 1: Write the failing tests**

```js
test('caixa 90°: um grupo P20 Bronze com 12 barras, 9,28 m e cortes 1160 ×4, 800 ×4, 360 ×4', () => {
  const l = L.listar(caixa(), semSecao);
  assert.deepEqual(l.perfis.map(p => [p.produto, p.acabamento, p.barras, p.metros]), [['P20', 'Bronze', 12, 9.28]]);
  assert.deepEqual(l.perfis[0].cortes.map(c => [c.comprimento, c.ini, c.fim, c.quantidade]), [[1160, '90', '90', 4], [800, '90', '90', 4], [360, '90', '90', 4]]);
  assert.equal(l.valida, true);
});
test('caixa 45°: 9,6 m; texto do corte mostra 45°/45°', () => { /* ... */ });
test('acabamentos diferentes viram grupos separados; vidros: m² da peça 774 × 1174 = 0,9087', () => { /* ... */ });
test('pendência tira a peça das somas e valida = false; nenhum campo de dinheiro', () => {
  assert.doesNotMatch(JSON.stringify(L.listar(caixa(), semSecao)), /"(valor|preco|total|unitario)/);
});
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura_materiais.test.js` → FAIL.
- [ ] **Step 3: Implementar `listar`, `textoCorte` e `textoVidro`.**
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura_materiais.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): lista de materiais ao vivo sem preço"`

---

### Task 8: Validação para a biblioteca

**Files:**
- Create: `calculo/estrutura_salva.js` (UMD, global `EstruturaSalva`; mesmo papel de `calculo/movel_salvo.js`)
- Test: `test/estrutura_salva.test.js`

**Interfaces:**
- `LIMITES = { nome: 80, bytes: 60000, barras: 300, vidros: 80, leds: 40, acessorios: 60, secoesDigitadas: 30, numero: 100000 }`
- `validarNome` (reexporta `MovelSalvo.validarNome`), `validarEstrutura(v) -> { ok: true, estrutura } | { ok: false, erros: [texto] }`. Passa por `Estrutura.restaurar`, confere os limites e grava só as chaves conhecidas do formato da versão 1. Some o `vinculo` e qualquer campo estranho.
- `texto(est)`, `resumo(est) -> { altura, largura, profundidade, qtdBarras, qtdVidros, qtdLeds, qtdAcessorios }`, `textoMedidas(est)` (mesmo texto de `MovelSalvo.textoMedidas`), `filtrar` (reexporta).
- Mensagens: `'A estrutura é grande demais para a biblioteca.'`, `'A biblioteca aceita até 300 barras, 80 vidros, 40 LEDs e 60 acessórios por estrutura.'`, `'A estrutura não pôde ser lida.'`.

- [ ] **Step 1: Write the failing tests**

```js
test('grava só o que conhece: sem vinculo nem valor; ida e volta igual', () => {
  const r = S.validarEstrutura({ ...caixa(), vinculo: 'x', valor: 9 });
  assert.equal(r.ok, true); assert.equal(r.estrutura.vinculo, undefined); assert.equal(r.estrutura.valor, undefined);
});
test('recusa móvel de MDF, tipo errado, id repetido e acima dos limites', () => {
  assert.equal(S.validarEstrutura(require('../calculo/movel.js').novo({ altura: 800, largura: 600, profundidade: 400, modelo: 'caixote' }).movel).ok, false);
});
test('resumo sem o JSON e sem dinheiro', () => {
  assert.deepEqual(S.resumo(caixa()), { altura: 800, largura: 1200, profundidade: 400, qtdBarras: 12, qtdVidros: 0, qtdLeds: 0, qtdAcessorios: 0 });
});
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura_salva.test.js` → FAIL.
- [ ] **Step 3: Implementar `calculo/estrutura_salva.js`.**
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura_salva.test.js test/movel_salvo.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): validação para a biblioteca de móveis"`

---

### Task 9: Cena pura da estrutura (caixas, forma e 45°)

**Files:**
- Create: `js/estrutura3d.js` (UMD, global `Estrutura3D`; usa `Estrutura`, `EstruturaPecas` e `Montador3D.CORES`)
- Test: `test/estrutura3d.test.js`

**Interfaces:**
- `caixasDaCena(est, secaoDe, { selecionado, fantasmas, cores } = {}) -> caixas[]`, no formato de `Montador3D.caixasDaCena` (`id, tipo, x, y, z, w, h, d, cor, opacidade?, selecionada?, bloqueada?, fantasma?`):
  - barra: `tipo: 'barra'`, cor `CORES.aluminio` (ou a da biblioteca por acabamento, `PerfilSecoes.corDoPerfil`), mais `forma: { eixo, comprimento, contorno, vazados, u0, v0, pontas: { ini: null|{ eixo: 'u'|'v', base, sinal }, fim: idem } }`, em coordenadas relativas ao canto mínimo da caixa da barra.
  - barra sem seção ou com erro: `tipo: 'erro'`, cor `CORES.erro`, opacidade 0.35, caixa fina de 4 mm na linha da barra, sem `forma`.
  - vidro: `tipo: 'vidro'`, opacidade 0.4, espessura = a do vidro. Vidro com erro não é desenhado.
  - LED: `tipo: 'led'`, cor `#ffe08a`, caixa de 8 × 3 mm encostada na face de abertura da primeira barra.
- `pontasDaBarra(est, resolvido, id, secaoDe) -> { ini, fim }`: para ponta em 45°, acha a barra parceira do canto (a referenciada ou a que referencia esta nesse ponto). `eixo` = o eixo cruzado igual ao eixo da parceira, `base` = a face da barra oposta ao lado em que a parceira continua e `sinal` = +1/−1. Sem parceira: `null` e aviso `'Ligação 45° da barra nº {id} sem barra encontrando.'`.
- `cotas(est) -> [linha]` (`A {altura}` e `L {largura}`, Altura antes, como `Montador3D.cotas`).
- `eixos(est)` = `Montador3D.eixos({ rodape: null })`.

- [ ] **Step 1: Write the failing tests**

```js
test('caixa 90°: 12 caixas de barra com forma; nenhuma de erro; montante 20 × 800 × 20', () => { /* ... */ });
test('canto em L em 45°: a travessa de baixo recua pela altura (eixo v = y, base 0, sinal +1) nas duas pontas', () => {
  // travessa de baixo eixo x; parceiro no início = montante esquerdo (eixo y) -> { eixo: 'v', base: 0, sinal: 1 }
});
test('barra sem seção = caixa de erro fina, sem forma; vidro com erro não aparece; LED aparece', () => { /* ... */ });
test('fantasmas e selecionada seguem o padrão do montador (fantasma: true, selecionada: true)', () => { /* ... */ });
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura3d.test.js` → FAIL.
- [ ] **Step 3: Implementar a parte pura de `js/estrutura3d.js`** (sem DOM nem THREE).
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura3d.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): cena pura com seção real e cortes de 45°"`

---

### Task 10: `Montador3D` desenha a forma extrudada

**Files:**
- Modify: `js/montador3d.js` (`montar()` perto da linha 329; `arrastavel` na linha 197; exportar `malhaDaForma`)
- Test: `test/montador3d_forma.test.js`

**Interfaces:**
- Consumes: `Desenho3D.montarMalhaPeca(secao, comprimento, triangular, pontas)` (Tarefa 2); `forma` (Tarefa 9).
- Produces: `Montador3D.malhaDaForma(forma, triangular) -> { posicoes, normais }`, em mm, com origem no centro da caixa. Faz a permutação fixa (u, v, eixo) → (x, y, z) de `Estrutura.CRUZADOS` e usa `pontas(q) = [recuo(ini, q), comprimento − recuo(fim, q)]`, com `recuo(p, q) = p ? p.sinal × (q[p.eixo === 'u' ? 0 : 1] − p.base) : 0`. No navegador, `montar()` usa `T.BufferGeometry` com essas posições quando `cx.forma` existe e `raiz.Desenho3D` está carregado; senão, a `BoxGeometry` de sempre. `arrastavel` também exclui `'led'`.

- [ ] **Step 1: Write the failing tests**

```js
test('malhaDaForma: barra de eixo y, seção 20 × 40, 800 mm: caixa envolvente 40 (x) × 800 (y) × 20 (z), centrada', () => { /* ... */ });
test('malhaDaForma em 45° nas duas pontas: volume = área × (comprimento − altura da seção)', () => { /* ... */ });
test('arrastavel: barra sim; vidro, led e erro não; tipos do MDF como antes', () => {
  assert.equal(C.arrastavel({ id: 1, tipo: 'barra' }), true);
  assert.equal(C.arrastavel({ id: 1, tipo: 'led' }), false);
  assert.equal(C.arrastavel({ id: 1, tipo: 'prateleira' }), true);
});
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/montador3d_forma.test.js` → FAIL.
- [ ] **Step 3: Implementar `malhaDaForma`, o desvio em `montar()` e o `'led'` em `arrastavel`.** O `require('./desenho3d.js')` fica só no Node, dentro de `malhaDaForma`. No navegador vale `raiz.Desenho3D`.
- [ ] **Step 4: Rodar e confirmar que passa sem regressão** — `node --test test/montador3d_forma.test.js test/montador3d.test.js test/montador_interacao.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(montador3d): caixa com forma vira perfil extrudado"`

---

### Task 11: `web_moveis.tipo` e rotas da biblioteca por tipo

**Files:**
- Modify: `seguranca/instalacao.js` (DDL de `web_moveis` + passo em `instalarTabelas`, no padrão de `web_pesos.origem`)
- Modify: `rotas/moveis.js`
- Modify: `test/apoio/bancoMoveis.js` (regex de `COLUNAS` com `tipo`; o `INSERT` guarda `tipo`; filtro `tipo = ?`)
- Test: `test/moveis_tipo.test.js`

**Interfaces:**
- DDL: `tipo VARCHAR(12) NOT NULL DEFAULT 'mdf'` depois de `nome`. Migração: `SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'web_moveis' AND COLUMN_NAME = 'tipo'`; se `0`, roda `ALTER TABLE web_moveis ADD COLUMN tipo VARCHAR(12) NOT NULL DEFAULT 'mdf' AFTER nome`. Mais nada.
- `rotas/moveis.js`:
  - `TIPOS = { mdf: MovelSalvo, estrutura: EstruturaSalva }`; `COLUNAS` ganha `tipo`.
  - `GET /moveis?tipo=mdf|estrutura` (ausente = `mdf`; outro valor = 400 `'Tipo de móvel inválido.'`). O `WHERE` sempre tem `tipo = ?`.
  - `publico()` devolve `tipo`; `GET /moveis/:id` também.
  - `POST /moveis` lê `tipo` do corpo (ausente = `mdf`) e valida `movel` com `TIPOS[tipo]`. A auditoria leva `resumo` do tipo.
  - `PUT /moveis/:id`: depois de `travar`, valida `req.body.movel` com o validador do **tipo da linha**. Inválido = 400 dentro da transação, sem gravar. O tipo da linha nunca muda.
  - Nome continua único entre os dois tipos (decisão: um índice só).

- [ ] **Step 1: Write the failing tests**

```js
test('instalação: CREATE com tipo e ADD COLUMN só quando falta (nunca tabela do VB)', async () => { /* padrão de pesos_instalacao */ });
test('salvar estrutura com tipo; GET /moveis (sem tipo) não a mostra; ?tipo=estrutura mostra; GET /moveis/:id traz tipo', async t => { /* ... */ });
test('estrutura inválida = 400; móvel de MDF com tipo estrutura = 400; tipo desconhecido = 400', async t => { /* ... */ });
test('PUT valida pelo tipo da linha: mandar um MDF por cima de uma estrutura = 400 e nada muda', async t => { /* ... */ });
test('nome único entre os tipos: estrutura "Balcão" com MDF "Balcão" existente = 409 nome_repetido', async t => { /* ... */ });
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/moveis_tipo.test.js` → FAIL.
- [ ] **Step 3: Implementar a DDL, a migração, as rotas e o ajuste de `bancoMoveis.js`.**
- [ ] **Step 4: Rodar e confirmar que passa sem regressão** — `node --test test/moveis_tipo.test.js test/moveis_rotas.test.js test/instalacao.test.js test/seguranca_registro.test.js` → PASS. As expectativas de `moveis_rotas` não mudam.
- [ ] **Step 5: Commit** — `git commit -m "feat(moveis): coluna tipo (mdf|estrutura) e validação por tipo"`

---

### Task 12: Biblioteca de peças e janela de salvos parametrizadas

**Files:**
- Modify: `js/montador_biblioteca.js` (`ligar({ doc, deps, prefixo = 'mv', catalogo = { GRUPOS, NOMES, ICONES } })`; `filtrar(texto, catalogo = padrão)`)
- Modify: `js/montador_salvos.js` (`ligar({ doc, armazem, deps, prefixo = 'mv', tipo = 'mdf', modulo })`)
- Test: `test/montador_parametros.test.js`

**Interfaces:**
- `MontadorBiblioteca`: os ids usados viram `${prefixo}-grupos`, `${prefixo}-pesquisa` etc. Sem os parâmetros novos, nada muda.
- `MontadorSalvos.ligar`, parâmetros novos:
  - `modulo = { validar, texto, textoMedidas, validarNome, filtrar, LIMITES, restaurar }`; o padrão é `MovelSalvo` + `Movel.restaurar(Movel.serializar(...))`.
  - `chave` da ligação: `montador_movel_biblioteca` (mdf) / `montador_estrutura_biblioteca` (estrutura).
  - Janela em `${prefixo}-salvos`.
  - Listas: `/moveis?tipo=estrutura` (e `&todos=1`). No mdf, os caminhos ficam exatamente como hoje (`/moveis`, `/moveis?todos=1`).
  - `POST /moveis` envia `tipo` só quando `tipo !== 'mdf'`.
  - Ao abrir, se `s.tipo` existe e é diferente do `tipo` da instância: mensagem `'Este móvel é de outro tipo.'` e nada é carregado.
- Catálogo da estrutura, exportado por `js/estrutura_tela.js` (Tarefa 15) e usado aqui só como dado:
  - `GRUPOS = [['Barras', ['barraX','barraY','barraZ']], ['Vidros', ['vidroXY','vidroYZ','vidroXZ']], ['Iluminação e acessórios', ['led','acessorio']]]`
  - nomes: 'Barra deitada (largura)', 'Barra em pé (altura)', 'Barra de profundidade', 'Vidro de frente', 'Vidro lateral', 'Vidro deitado (tampo ou prateleira)', 'Fita de LED', 'Acessório'.

- [ ] **Step 1: Write the failing tests**

```js
test('biblioteca de peças com prefixo e catálogo próprios; sem parâmetros = MDF de sempre', () => { /* DOM de mentira de telaMontador */ });
test('salvos da estrutura: lista em /moveis?tipo=estrutura, POST com tipo, chave própria, janela es-salvos', async () => { /* api falsa que registra as chamadas */ });
test('abrir móvel de outro tipo: mensagem e nada carregado', async () => { /* ... */ });
test('salvos do MDF: mesmas chamadas de antes (sem tipo no corpo, sem ?tipo)', async () => { /* ... */ });
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/montador_parametros.test.js` → FAIL.
- [ ] **Step 3: Implementar os parâmetros.**
- [ ] **Step 4: Rodar e confirmar que passa sem regressão** — `node --test test/montador_parametros.test.js test/montador_salvos.test.js test/montador_biblioteca.test.js test/montador_tela.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "refactor(montador): biblioteca e salvos parametrizados (padrão = MDF)"`

---

### Task 13: Catálogo da estrutura pelas rotas atuais

**Files:**
- Create: `js/estrutura_catalogo.js` (UMD, global `EstruturaCatalogo`)
- Test: `test/estrutura_catalogo.test.js`

**Interfaces:**
- `montar({ catalogos, trilhos, acessorios }) -> { barras: [{ produto, classe }], vidros: [produto], acessorios: [produto], acabamentosGerais: [nome] }` (puro):
  - Barras: `catalogos.perfis` → 'Perfil'; `catalogos.materiais_serr` → 'Perfil AC'; `catalogos.puxadores` → 'Puxador'; `trilhos` → 'Trilhos'. Sem repetição (o primeiro vence) e em ordem alfabética sem acento.
  - Vidros: `catalogos.revestimentos`. Acessórios (também LED): `acessorios`. Gerais: `catalogos.acabamentos`.
- `acabamentosDe(permitidos, gerais) -> permitidos.length ? permitidos : gerais` (puro).
- `criar(api) -> { carregar(): Promise<catalogo>, acabamentos(produto): Promise<[nome]> }`. `api.obter(caminho)` devolve o JSON. Os caminhos usados:
  - `/catalogos`
  - `/catalogos_filtro?campo=avulsos&chave=Trilhos`
  - `/catalogos_filtro?campo=avulsos&chave=Acess%C3%B3rio`
  - `/catalogos_filtro?campo=acabamentos&chave=<produto>`

  As três primeiras saem juntas (`Promise.all`), uma vez por sessão (promessa guardada). Os acabamentos ficam em cache por produto. Falha → `carregar` rejeita com `'Não foi possível carregar os produtos do cadastro.'` e a próxima chamada tenta de novo.

- [ ] **Step 1: Write the failing tests**

```js
test('montar: classes certas, sem repetição, em ordem', () => { /* ... */ });
test('acabamentos: os permitidos do produto; lista vazia = gerais', () => { /* ... */ });
test('criar: três leituras juntas e uma vez só; acabamentos em cache; falha permite tentar de novo', async () => { /* api falsa */ });
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura_catalogo.test.js` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura_catalogo.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): catálogo de barras, vidros e acessórios pelas rotas atuais"`

---

### Task 14: Menu da peça e painéis (propriedades, peças, materiais)

**Files:**
- Create: `js/estrutura_menu.js` (UMD, global `EstruturaMenu`)
- Create: `js/estrutura_paineis.js` (UMD, global `EstruturaPaineis`)
- Test: `test/estrutura_paineis.test.js`

**Interfaces:**
- `EstruturaMenu.itens({ id, tipo: 'barra'|'vidro'|'led'|'acessorio'|null, armada, acoes }) -> [{ rotulo, fn }]`:
  - barra: 'Girar 90°', 'Virar', 'Trocar perfil…', 'Ligação no início: 45°' / '…: 90°' (mostra a outra opção), 'Ligação no fim: …', 'Duplicar', 'Copiar', 'Bloquear', 'Apagar'.
  - vidro, LED e acessório: 'Apagar'.
  - vazio: 'Desbloquear tudo' (só se há bloqueadas).
- `EstruturaPaineis.ligar({ doc, ctx }) -> { mostrar(qual: 'lista'|'estrutura'|'peca'|'materiais') }`, com `ctx = { estrutura(), selecionado(), catalogo(), secaoDe, aplicar(resultado), selecionar(id), acabamentos(produto) }`:
  - Peça (barra): selects de perfil e acabamento, giro, virar, ligação de cada ponta, "Medidas da seção (mm)" (Altura e Largura, só quando o perfil não tem desenho na biblioteca) e dados (corte, Altura × Largura × Profundidade da barra).
  - Peça (vidro): produto, espessura, montagem, folga, recuo, canal (vazio = da seção) e a medida calculada.
  - Peça (LED e acessório): os campos editáveis de cada um.
  - Lista: as peças numeradas com cadeado/"Desbloquear nº N", uma caixa de marcação em cada barra e "Trocar perfil e acabamento das marcadas".
  - Materiais: a saída de `EstruturaMateriais.listar` (cortes por `textoCorte`, vidros por `textoVidro`), pendências em `.mv-aviso` e o rodapé fixo `'Preço e item no orçamento: próxima etapa.'`.
  - Tudo por `textContent`, nenhum valor em dinheiro.

- [ ] **Step 1: Write the failing tests**

```js
test('menu da barra: Girar, Virar, ligação mostra a outra opção, Bloquear/Apagar; vazio só com bloqueadas', () => { /* ... */ });
test('painel da barra: trocar o acabamento aplica Estrutura.trocarProduto; perfil sem desenho mostra Medidas da seção', () => { /* DOM de mentira */ });
test('lista de materiais: grupo P20 Bronze, 9,28 m, cortes, pendências e o texto da próxima etapa; nenhum R$', () => { /* ... */ });
test('marcar duas barras e trocar perfil das marcadas muda as duas num só passo', () => { /* ... */ });
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura_paineis.test.js` → FAIL.
- [ ] **Step 3: Implementar os dois módulos**, no estilo de `js/montador_menu.js` e `js/montador_paineis.js` (funções `elem`, `campo`, `escolha`).
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura_paineis.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): menu da peça, propriedades e lista de materiais na tela"`

---

### Task 15: Controlador da camada da estrutura

**Files:**
- Create: `js/estrutura_tela.js` (UMD, global `EstruturaTela`; exporta também `CATALOGO_PECAS` da Tarefa 12 e `CHAVE = 'montador_estrutura_rascunho'`, `CHAVE_TIPO = 'montador_tipo_ativo'`)
- Create: `test/apoio/telaEstrutura.js` (DOM de mentira, mesmo molde de `test/apoio/telaMontador.js`, ids `es-*`)
- Test: `test/estrutura_tela.test.js`

**Interfaces:**
- `EstruturaTela.ligar({ doc, armazem, deps }) -> { abrir(), comecar(), fechar(), ativa() }`, com `deps = { catalogo (EstruturaCatalogo.criar), biblioteca (api de MontadorSalvos), secaoDe, voltarAoMdf(), criarCena?, webgl?, menu?, confirmar?, estreito? }`:
  - `comecar()`: grava `CHAVE_TIPO = 'estrutura'`, abre `#es-camada` no início (`#es-inicio`) e carrega o catálogo (a mensagem de falha aparece em `#es-erro`).
  - Início: Altura, Largura e Profundidade; "Caixa com as 12 barras" / "Vazio"; ligação 45°/90° (padrão 90°); perfil e acabamento padrão; "Medidas da seção" quando o perfil não tem desenho; "Criar estrutura" → `Estrutura.novo`; "Abrir da biblioteca"; "Móvel em MDF" → `armazem CHAVE_TIPO = 'mdf'`, `fechar()` e `deps.voltarAoMdf()`.
  - `abrir()`: com rascunho válido vai direto ao desenho; sem rascunho, ao início. Rascunho estragado = início, sem lançar.
  - Desenho: `Montador3D.criar(no('es-quadro'), avisos)` + `cena.desenhar(Estrutura3D.caixasDaCena(...), cotas, guias, null, [], vivas, Estrutura3D.eixos(...))`. Os avisos são os mesmos do montador:
    - `aoArrastar`: `Estrutura.mover` ou `copiarArrastando`.
    - `aoSoltar`: um passo do histórico.
    - `aoMenu`: `EstruturaMenu`.
    - `aoDigitarCota`: `Estrutura.afastar`.
  - Faixa de peças (`MontadorBiblioteca.ligar({ prefixo: 'es', catalogo: CATALOGO_PECAS })`): barra → `Estrutura.inserirBarra`; vidro → `EstruturaPecas.inserirVidro` com o primeiro vidro do catálogo; LED → presa à barra selecionada (sem barra selecionada: `'Escolha uma barra para a fita de LED.'`); acessório → o primeiro acessório, quantidade 1.
  - Teclas iguais às do montador: Esc em ordem, Delete apaga, Ctrl+Z desfaz, Shift+F10 abre o menu, V/M/C/O/H escolhem a ferramenta.
  - Rascunho em `CHAVE` a cada passo. A biblioteca é `MontadorSalvos.ligar({ prefixo: 'es', tipo: 'estrutura', modulo: { ...EstruturaSalva, restaurar: Estrutura.restaurar ... } })`.
  - Sem WebGL: o mesmo aviso do montador, e painéis e lista funcionando.
  - Não existe botão "Levar ao orçamento".

- [ ] **Step 1: Write the failing tests**

```js
test('comecar: grava o tipo ativo, abre o início e carrega o catálogo uma vez', async () => { /* ... */ });
test('criar estrutura com caixa 90°: 12 barras no desenho, rascunho gravado, lista de materiais com 9,28 m', () => { /* ... */ });
test('arrastar pela cena (avisos.aoArrastar/aoSoltar) move a barra num passo; Ctrl+Z volta', () => { /* criarCena falsa */ });
test('LED sem barra escolhida avisa; com barra escolhida entra preso a ela', () => { /* ... */ });
test('rascunho estragado: abre no início, sem erro (Review Focus)', () => {
  const t = tela({ guardado: { montador_estrutura_rascunho: '{"versao":1,"estrutura":{"barras":"x"}}' } });
  t.ctl.abrir(); assert.equal(t.no('es-inicio').hidden, false);
});
test('"Móvel em MDF" grava o tipo mdf, fecha a camada e chama voltarAoMdf', () => { /* ... */ });
test('não há botão Levar ao orçamento nem texto com R$', () => { /* ... */ });
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura_tela.test.js` → FAIL.
- [ ] **Step 3: Implementar `js/estrutura_tela.js` e `test/apoio/telaEstrutura.js`.**
- [ ] **Step 4: Rodar e confirmar que passa** — `node --test test/estrutura_tela.test.js` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(estrutura): camada de montagem da estrutura"`

---

### Task 16: Ligação em `orcamentos.html` e ganchos no montador de MDF

**Files:**
- Modify: `js/montador_tela.js` (ganchos opcionais; sem `deps.estrutura` tudo igual)
- Modify: `orcamentos.html`:
  - no `#mv-inicio`, botões `mv-tipo-mdf` (aria-pressed true) e `mv-tipo-estrutura` antes de `.mv-modelos`;
  - `#es-camada` completa (topo com Desfazer, Novo, Salvar na biblioteca, Biblioteca e fechar; `#es-inicio`; `#es-corpo` com faixa, `#es-quadro`, barra de vista, painel `#es-cartao`; `#es-salvos`), nas classes `mv-*`;
  - scripts (abaixo);
  - a ligação no bloco do montador.
- Modify: `css/montador.css` (só o par de botões de tipo e o que a camada nova precisar, com as variáveis do tema)
- Test: `test/estrutura_orcamentos.test.js`

**Interfaces:**
- `MontadorTela.ligar(..., deps.estrutura?: { comecar(), abrir(), ativa() })`:
  - `mv-tipo-estrutura` fica escondido sem `deps.estrutura`. Com ele, o clique faz `fechar()` + `deps.estrutura.comecar()`.
  - O clique em `mv-abrir` com `deps.estrutura.ativa()` chama `deps.estrutura.abrir()` e não abre a camada do MDF.
- Scripts novos, depois de `js/montador_tela.js` e na ordem: `calculo/estrutura.js`, `calculo/estrutura_pecas.js`, `calculo/estrutura_materiais.js`, `calculo/estrutura_salva.js`, `js/estrutura3d.js`, `js/estrutura_catalogo.js`, `js/estrutura_menu.js`, `js/estrutura_paineis.js`, `js/estrutura_tela.js`. Cada um com `?v=202612070000`. Os tocados (`desenho3d.js`, `montador3d.js`, `montador_biblioteca.js`, `montador_salvos.js`, `montador_tela.js`, `perfil_secoes.js`) ganham `?v` novo.
- Ligação: `estrutura = EstruturaTela.ligar({ doc: document, armazem: localStorage, deps: { catalogo: EstruturaCatalogo.criar({ obter: c => fetchAutenticado(API_BASE + c) }), biblioteca: { enviar: enviarComStatus }, secaoDe: m => PerfilSecoes.porModelo(m) || PerfilSecoes.trilhoPorModelo(m) || PerfilSecoes.puxadorPorModelo(m), voltarAoMdf: () => montador && montador.abrirInicio() } })`, num `try/catch` como o do montador. O `MontadorTela` recebe `deps.estrutura` e expõe `abrirInicio()` (abre a camada no começo, sem móvel).

- [ ] **Step 1: Write the failing tests**

```js
test('orcamentos.html: scripts da estrutura depois do montador e de desenho3d/perfil_secoes; camada es-camada; botão de tipo', () => { /* leitura do HTML */ });
test('orcamentos.html: nenhum script inline novo; ligação da estrutura em try/catch', () => { /* ... */ });
test('montador_tela sem deps.estrutura: botão de tipo escondido e Montar móvel abre o MDF (comportamento de antes)', () => { /* telaMontador */ });
test('montador_tela com deps.estrutura ativa: Montar móvel delega; botão Estrutura fecha o MDF e começa a estrutura', () => { /* ... */ });
```

- [ ] **Step 2: Rodar e confirmar a falha** — `node --test test/estrutura_orcamentos.test.js` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar toda a suíte** — `npm test` → PASS, sem mudança nas expectativas do MDF.
- [ ] **Step 5: Conferir no Edge headless com API simulada** (como as entregas do montador): 1280 × 800 e 390 × 844, criar caixa 90°, mover o montante do meio, pôr um vidro encaixado e um LED, salvar e abrir da biblioteca, e voltar ao MDF. Anotar em `docs/regras/estrutura-aluminio.md` o que foi e o que não foi testado.
- [ ] **Step 6: Commit** — `git commit -m "feat(orcamentos): estrutura de alumínio no Novo móvel do montador"`

---

### Task 17: Regras do módulo e resumo no CLAUDE.md

**Files:**
- Create: `docs/regras/estrutura-aluminio.md` (arquivos; formato do JSON; contas de corte 45/90 e de vidro com os exemplos de 800 × 1200 × 400; pendências e avisos com os textos exatos; biblioteca por tipo; o que não foi testado; fora da etapa 1: preço, % de acréscimo, item no orçamento, PDF, Guia, sistemas, portas)
- Modify: `docs/regras/montador-movel.md` (uma linha em "Arquivos": a estrutura tem regras próprias; ganchos `deps.estrutura`; `web_moveis.tipo`)
- Modify: `CLAUDE.md` (um item na seção 1, a linha de `rotas/moveis.js` e dos módulos novos na seção 2, e uma subseção curta "Estrutura de alumínio e vidro (etapa 1)" na seção 5 com "Publicar o servidor antes do front")
- Test: `npm test`

- [ ] **Step 1: Escrever os três textos**, com Altura antes da Largura em todos os exemplos.
- [ ] **Step 2: Rodar toda a suíte** — `npm test` → PASS.
- [ ] **Step 3: Commit** — `git commit -m "docs: regras da estrutura de alumínio (etapa 1)"`

---

## Espaço deixado para as etapas 2 e 3

- `acessorios[].ligadoA` (nulo na etapa 1) recebe a ponta/ligação dos acessórios automáticos da etapa 3. Um `origem: 'manual'|'automatico'` entra nessa etapa, com a versão do JSON subindo para 2.
- `EstruturaMateriais.listar(...).valida` e os grupos por produto + acabamento são a entrada do preço da etapa 2: barra e LED por metro, vidro por m², acessório por unidade.
- As frentes futuras (portas na estrutura) entram como uma lista nova no JSON, sem mexer em `barras`.

## Self-review (feito)

- **Cobertura da seção 8:**
  - tipo novo no "Novo móvel": T15 e T16;
  - barras: T3, T4 e T5;
  - ligações 45/90: T4 e T5;
  - vidros sobreposto/encaixado com 4 mm editável: T6;
  - LED preso a barras e acessórios manuais: T6;
  - girar/virar: T3 e T5;
  - seção real no 3D: T2, T9 e T10;
  - Perfil AC na biblioteca de seções: T1;
  - lista de materiais sem preço: T7 e T14;
  - biblioteca com tipo: T8, T11 e T12;
  - seleção de várias barras: T14;
  - cotas, ímã, Desfazer e bloquear: T5 e T15;
  - regras e CLAUDE.md: T17.
- **Tipos:** `secaoDe(produto)` é o último argumento em todo módulo puro. O formato de `folgas` é o de `Movel.folgas`, e o de `copiarArrastando`, o de `Movel.copiarArrastando`. `forma.pontas` (T9) é o que `malhaDaForma` (T10) lê.
- **Proporção:** só assinaturas, regras e testes. Os testes marcados `/* ... */` têm a regra e os números necessários na própria tarefa.
