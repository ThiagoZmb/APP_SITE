# Produtos prontos (montador paramétrico), etapa 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O administrador cadastra modelos de produto pronto (medidas, perguntas, cores, cálculos, componentes com fórmulas e frase do PDF) e o vendedor adiciona esses produtos ao orçamento/pedido, com preço = soma dos componentes, gravando a fotografia do item.

**Architecture:** Três módulos puros em `calculo/` (avaliador de fórmulas sem `eval`, validação da definição do modelo, motor de componentes e preço) usados pelo servidor e, os dois primeiros, também pelo navegador (UMD). Duas tabelas novas (`web_pp_modelos`, `web_pp_itens`); `web_pp_itens` usa as colunas `TIPO`, `NUMERO`, `ITEM` em maiúsculas para entrar nas listas genéricas de `rotas/ped_orc.js` (regravar, ler, copiar, renumerar, excluir). O item entra como a frente nova `'Produto pronto'` em `/calcular_preco`, no salvar, na leitura do documento, no PDF e nas etapas de produção; as frentes existentes não mudam.

**Tech Stack:** Node.js + Express 4, mysql2, `node:test`/`node:assert`, HTML/CSS/JS puro com CSP, pdfkit.

**Spec:** `docs/superpowers/specs/2026-12-01-produtos-prontos-design.md` (aprovado pelo dono). Leia junto com `CLAUDE.md`, `DESIGN.md`, `docs/regras/auditoria-calculo.md`, `docs/regras/livro-de-regras.md` e `docs/regras/etapas-producao.md`.

## Global Constraints

- "Node + Express + MySQL; HTML/JS puro, sem build; CSP em cada página."
- "Rotas pelo `registro` de segurança; tabelas novas `web_*` criadas na subida; dinheiro escondido de quem não tem `valores.ver`."
- "Cálculo em funções puras em `calculo/`, testadas com `node:test` e banco simulado."
- "Consultas independentes ao banco saem juntas (a ida e volta custa ~190 ms)" — `Promise.all`; dentro de transação não ganha nada.
- "O VB não é critério de desenho; não mudar o comportamento dos itens existentes." Portas, serralheria e avulso: nenhum teste existente muda de resultado; os que mudam são só contagens/listas fixas citadas na tarefa.
- Avaliador próprio, "sem `eval`" (nem `new Function`). "Erro de fórmula (variável inexistente, divisão por zero, resultado negativo) é mostrado com o nome do componente e **nunca** vira zero." "Produto inexistente ou sem preço **bloqueia** o item, dizendo qual componente."
- "Vidro é sempre **4 mm** (regra do dono)."
- "O percentual do modelo não é enviado a quem não pode gerir modelos" (`produtos_prontos.gerir`), nem no documento reaberto nem na auditoria do cálculo.
- "Nada em `ped_orc_itens_v4`, `vidros` ou `perfis` na etapa 1."
- Nomes de campo que não são dinheiro não podem casar com `REGEX_VALOR` de `seguranca/valores.js` (`valor|preço|total|custo|desconto|unitário|fixo|...`): a rede apagaria o campo para quem não tem `valores.ver`. Use `origem`, `percentual`, `quantidade`, `comprimento` etc.
- Visual: `DESIGN.md` + variáveis do `tema.css` (carregado por último); sem estilo nem script inline nas páginas novas.
- Cada tarefa termina com `npm test` passando. Commits direto na `main` (sem branch), mensagem terminando com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Fórmula que só quebra em certas medidas (ex.: `L/(A-600)` com A = 600, ou `L-900` com L = 800): o item é recusado com o nome do componente e a causa, nunca vira 0 nem some da soma. Teste na Tarefa 3 (`erros de fórmula dependentes da medida`).
2. Produto de um componente inativado ou com `VALOR_FIXO` zerado depois do cadastro do modelo: o orçamento antigo reaberto e salvo sem mexer mantém o valor; recalcular ou editar bloqueia dizendo qual componente. Teste na Tarefa 7 (`produto zerado depois`).
3. Cliente de desconto fixo + % da linha + % do modelo: o % do modelo fica embutido em cada componente, o desconto fixo entra uma vez sobre a soma e o % da linha por último. Teste na Tarefa 3 (`desconto fixo, percentuais da linha e do modelo`).
4. Número de documento reaproveitado pelo VB depois de excluído lá (linhas órfãs em `web_pp_itens` cujo item na lista não é `'Produto pronto'`): tradução, PDF e etapas ignoram a linha órfã. Testes nas Tarefas 7 (`linha órfã`) e 10 (`linha órfã não conta`).
5. Dois administradores editando o mesmo modelo ao mesmo tempo: o segundo recebe 409 e nada é sobrescrito. Teste na Tarefa 5 (`edição concorrente`).

---

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `calculo/pp_formula.js` (novo, UMD `PPFormula`) | Analisador e avaliador de fórmulas |
| `calculo/pp_definicao.js` (novo, UMD `PPDefinicao`) | Validação do modelo, limites de medida, atalhos, frase |
| `calculo/pp_motor.js` (novo, só servidor) | Entrada do item, componentes, preço, fotografia, item para a tela |
| `rotas/produtos_prontos.js` (novo) | Rotas dos modelos, busca de produto, testar; `lerModelo`, `lerModelos` |
| `seguranca/instalacao.js`, `seguranca/permissoes.js`, `index.js` | Tabelas, permissão, migração, registro das rotas, frente nova em `/calcular_preco` |
| `calculo/regras_item.js`, `rotas/regras.js` | Regra `pp_medida_fora_limites` com o modelo |
| `rotas/ped_orc.js`, `calculo/leitura_vb.js`, `calculo/orcamento_pedido.js`, `rotas/peso_itens.js` | Gravar, reabrir, copiar, transformar em pedido, excluir |
| `pdf/carregar_ped_orc.js`, `pdf/ped_orc.js` | Frase no PDF e componentes na Guia de Produção |
| `calculo/etapas_producao.js`, `rotas/etapas_banco.js` | Etapas e corte automático |
| `produtos_prontos.html/.js/.css` (novos), `layout.js` | Tela de cadastro e menu |
| `produto_pronto_tela.js` (novo), `orcamentos.html` | Frente "Produto pronto" no orçamento |
| `test/apoio/ppEspelho.js` (novo), `test/apoio/bancoProdutosProntos.js` (novo), `test/apoio/bancoPedOrc.js`, `test/apoio/bancoEtapas.js` | Dados e bancos simulados |
| `docs/regras/produtos-prontos.md` (novo), `CLAUDE.md` e docs citadas | Regras |

---

### Task 1: Avaliador de fórmulas

**Files:**
- Create: `calculo/pp_formula.js`
- Test: `test/pp_formula.test.js`

**Interfaces:**
- Consumes: nada.
- Produces (UMD: `module.exports` no Node, `window.PPFormula` no navegador, no molde de `calculo/agenda_repeticao.js`):
  - `compilar(texto: string) -> { ok: true, ast: object, variaveis: string[] } | { ok: false, erro: string }`
  - `avaliar(ast, valores: Record<string, number|string>) -> number|string` — lança `ErroFormula`.
  - `class ErroFormula extends Error`
  - `MAX_TAMANHO = 300`, `MAX_PROFUNDIDADE = 50`, `PALAVRAS_RESERVADAS = ['e','ou','nao','se','min','max','arredondar','arredondar_cima','arredondar_baixo','L','A','P']`

- [ ] **Step 1: Write the failing test**

```js
// test/pp_formula.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../calculo/pp_formula');
const calc = (t, v = {}) => { const c = F.compilar(t); assert.ok(c.ok, c.erro); return F.avaliar(c.ast, v); };
const erro = (t, v, re) => assert.throws(() => calc(t, v), e => e instanceof F.ErroFormula && re.test(e.message), t);

test('aritmética, precedência, unário e parênteses', () => {
  assert.equal(calc('2*(L+A)/1000', { L: 800, A: 600 }), 2.8);
  assert.equal(calc('1+2*3'), 7);
  assert.equal(calc('-2+5'), 3);
  assert.equal(calc('10/4'), 2.5);
});

test('comparações e lógica devolvem 1/0; se() só avalia o ramo escolhido; texto entre aspas', () => {
  assert.equal(calc('L > 1000 e A <= 600', { L: 1200, A: 600 }), 1);
  assert.equal(calc('nao (L = 800) ou A <> 600', { L: 800, A: 600 }), 0);
  assert.equal(calc('se(A > 0, L/A, 0)', { L: 10, A: 0 }), 0);
  assert.equal(calc('led = "3000k"', { led: '3000k' }), 1);
  assert.equal(calc("led <> '6000k'", { led: '3000k' }), 1);
});

test('funções: min, max, arredondar (casas), arredondar_cima/baixo (múltiplo)', () => {
  assert.equal(calc('min(3, 1, 2)'), 1);
  assert.equal(calc('max(3, 1, 2)'), 3);
  assert.equal(calc('arredondar(2.5)'), 3);
  assert.equal(calc('arredondar(1.26, 1)'), 1.3);
  assert.equal(calc('arredondar_cima(2.1)'), 3);
  assert.equal(calc('arredondar_baixo(2.9)'), 2);
  assert.equal(calc('arredondar_cima(1230, 50)'), 1250);
  assert.equal(calc('arredondar_baixo(1230, 50)'), 1200);
});

test('erros de avaliação nunca viram zero', () => {
  erro('L/(A-600)', { L: 800, A: 600 }, /divisão por zero/);
  erro('x + 1', {}, /variável "x" não existe/);
  erro('led + 1', { led: '3000k' }, /texto/);
  erro('led = 3', { led: '3000k' }, /texto/);
});

test('erros de escrita: compilar recusa com mensagem', () => {
  for (const t of ['', '2 +', '(1', 'min()', '1 2', 'L @ 2', 'raiz(4)', 'se(1, 2)', 'arredondar(1, 2, 3)'])
    assert.equal(F.compilar(t).ok, false, t);
  assert.match(F.compilar('0,5 * L').erro, /ponto/);              // vírgula fora de função: decimal é com ponto
  assert.match(F.compilar('raiz(4)').erro, /função "raiz" não existe/);
  assert.equal(F.compilar('x'.repeat(301)).ok, false);
  assert.equal(F.compilar('('.repeat(60) + '1' + ')'.repeat(60)).ok, false);
});

test('variaveis: só as variáveis usadas, sem funções nem repetição', () => {
  assert.deepEqual(F.compilar('se(tem_touch, L, max(A, P, L))').variaveis.sort(), ['A', 'L', 'P', 'tem_touch']);
});

test('sem eval nem Function no código', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'calculo', 'pp_formula.js'), 'utf8');
  assert.doesNotMatch(src, /\beval\s*\(|new\s+Function\s*\(/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/pp_formula.test.js`
Expected: FAIL with "Cannot find module '../calculo/pp_formula'"

- [ ] **Step 3: Implement `calculo/pp_formula.js`**

Tokenizador + descida recursiva com esta gramática (da menor para a maior precedência):

```
expr       := ou
ou         := e ( 'ou' e )*
e          := nao ( 'e' nao )*
nao        := 'nao' nao | comparacao
comparacao := soma ( ('=' | '==' | '<>' | '!=' | '<' | '<=' | '>' | '>=') soma )?
soma       := produto ( ('+' | '-') produto )*
produto    := unario ( ('*' | '/') unario )*
unario     := '-' unario | primario
primario   := numero | texto | ident | ident '(' args ')' | '(' expr ')'
numero     := \d+(\.\d+)?        texto := "..." | '...' (até 60 caracteres)
ident      := [A-Za-z_][A-Za-z0-9_]*   (diferencia maiúsculas)
args       := expr ( ',' expr )*
```

Regras: comparações e `e`/`ou`/`nao` devolvem 1 ou 0 (número diferente de 0 = verdadeiro); `=`/`<>` entre textos comparam texto; texto com número em conta ou comparação lança `ErroFormula('Conta com texto: ...')`; funções e aridade: `se` (3, preguiçosa), `min`/`max` (1 ou mais), `arredondar` (1 ou 2: casas), `arredondar_cima`/`arredondar_baixo` (1 ou 2: múltiplo > 0); aridade errada e função desconhecida são erro de `compilar`; vírgula fora dos parênteses de função dá erro "use ponto como separador decimal"; resultado não finito lança `ErroFormula`. Mensagens em português, com o trecho/variável entre aspas.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/pp_formula.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add calculo/pp_formula.js test/pp_formula.test.js
git commit -m "feat(produtos prontos): avaliador de formulas sem eval"
```

---

### Task 2: Definição do modelo (validação, limites de medida, atalhos, frase)

**Files:**
- Create: `calculo/pp_definicao.js`
- Create: `test/apoio/ppEspelho.js`
- Test: `test/pp_definicao.test.js`

**Interfaces:**
- Consumes: `PPFormula.compilar` (Task 1). UMD: no Node `require('./pp_formula')`, no navegador `raiz.PPFormula`.
- Produces (UMD `PPDefinicao`):
  - `PAPEIS = ['perfil','vidro','chapa','ferragem','eletrico','servico']`, `COBRANCAS = ['unidade','metro','m2']`, `TIPOS_PERGUNTA = ['numero','escolha','simnao']`, `ESPESSURA_VIDRO_MM = 4`
  - `LIMITES = { componentes: 60, perguntas: 20, calculos: 20, cores: 10, opcoes: 30, frase: 400, nome: 80, rotulo: 60, percentualMax: 300, medidaMax: 10000, extras: 20 }`
  - `validarCabecalho({ nome, percentual }) -> { ok: true, nome: string, percentual: number } | { ok: false, erro: string }` (percentual 0 a 300, até 2 casas, aceita `"12,5"`)
  - `validarDefinicao(def) -> { ok: true, definicao } | { ok: false, erros: string[] }` — devolve a definição normalizada (`posicao` sempre `{ x: null, y: null, z: null, orientacao: null }`; vidro com `formulas.espessura = '4'`)
  - `medidasForaDoModelo(definicao, { L, A, P }) -> string[]` (vazio = ok)
  - `formulasDoAtalho(atalho: 'unidade'|'largura'|'altura'|'perimetro'|'area', folgaMm = 0) -> { cobranca, quantidade, comprimento, largura }`
  - `analisarFrase(texto) -> { ok: true, partes } | { ok: false, erro }`
  - `montarFrase(partes, { valores: Record<string,string|number>, rotulos: Record<string,string>, verdade: Record<string,boolean>, presentes: Set<string> }) -> string`
- Fixture `test/apoio/ppEspelho.js` exporta `DEF_ESPELHO`, `MODELO_ESPELHO`, `PRECOS_ESPELHO`, `comp(id, nome, papel, extra)`, `linhaModelo(modelo)` (forma da linha do banco: `{ id, nome, ativo: 1, percentual: '20.00', versao, definicao: JSON.stringify(...) }`). A Task 6 acrescenta `semearEspelho(banco)`.

Formato da definição (o esquema pertence a esta tarefa; o JSON distingue `tipo` do componente para a etapa 2):

```js
// test/apoio/ppEspelho.js
const comp = (id, nome, papel, e = {}) => ({ id, nome, papel, tipo: 'produto', origem: e.origem || 'cadastro', produto: e.produto || '',
  pergunta: e.pergunta || '', acabamento: e.acabamento || '', cor: e.cor || '', cobranca: e.cobranca || 'unidade',
  formulas: { quantidade: e.quantidade || '1', comprimento: e.comprimento || '', largura: e.largura || '', espessura: e.espessura || '', condicao: e.condicao || '' },
  posicao: { x: null, y: null, z: null, orientacao: null } });
const DEF_ESPELHO = {
  esquema: 1,
  medidas: { L: { min: 400, max: 1600, padrao: 800 }, A: { min: 400, max: 1200, padrao: 600 }, P: { usa: false } },
  perguntas: [
    { codigo: 'led', rotulo: 'LED', tipo: 'escolha', padrao: '3000k',
      opcoes: [{ codigo: '3000k', rotulo: '3000K', produto: 'Fita LED 3000K' }, { codigo: '6000k', rotulo: '6000K', produto: 'Fita LED 6000K' }] },
    { codigo: 'tem_touch', rotulo: 'Touch de acionamento', tipo: 'simnao', padrao: true }
  ],
  cores: [{ codigo: 'cor_perfil', rotulo: 'Cor do perfil' }],
  calculos: [{ codigo: 'metros_led', formula: '2*(L+A)/1000' }],
  componentes: [
    comp('perfil', 'Perfil do quadro', 'perfil', { produto: 'Perfil Espelho', acabamento: 'Anodizado', cor: 'cor_perfil', cobranca: 'metro', comprimento: '2*(L+A)' }),
    comp('espelho', 'Espelho', 'vidro', { produto: 'Espelho 4mm', cobranca: 'm2', comprimento: 'L-20', largura: 'A-20' }),
    comp('fita_led', 'Fita de LED', 'eletrico', { origem: 'pergunta', pergunta: 'led', cobranca: 'metro', comprimento: 'metros_led*1000' }),
    comp('fonte', 'Fonte', 'eletrico', { produto: 'Fonte 24V' }),
    comp('touch', 'Touch', 'eletrico', { produto: 'Touch', condicao: 'tem_touch' })
  ],
  frase: 'Espelho iluminado {L} x {A} mm com LED {led}[#touch: , touch de acionamento] e fonte 24V'
};
const MODELO_ESPELHO = { id: 3, nome: 'Espelho iluminado', ativo: true, versao: 2, percentual: 20, definicao: DEF_ESPELHO };
const PRECOS_ESPELHO = { 'Perfil Espelho': 50, 'Espelho 4mm': 200, 'Fita LED 3000K': 30, 'Fita LED 6000K': 32, 'Fonte 24V': 80, 'Touch': 45 };
```

Regras de validação (cada uma vira uma mensagem em `erros`, citando o componente/pergunta pelo nome):
- `L` e `A` obrigatórias; `P` com `usa: true|false`; `min`, `max`, `padrao` inteiros de 1 a 10000, `min <= padrao <= max`. Fórmula que usa `P` com `P.usa = false` é erro.
- Códigos `^[a-z][a-z0-9_]{0,29}$`, fora de `PALAVRAS_RESERVADAS`, únicos entre perguntas, cores, cálculos e ids de componentes.
- Pergunta `numero`: `min <= padrao <= max`, `inteiro` booleano; `escolha`: 1 a 30 opções com código, rótulo e produto opcional, `padrao` = código de uma opção; `simnao`: `padrao` booleano.
- Cálculo: fórmula compila e só usa `L`, `A`, `P`, perguntas e cálculos ANTERIORES.
- Componente: 1 a 60; `tipo` só `'produto'` (`'modelo'` = "ainda não disponível nesta etapa"); `papel` em `PAPEIS`; `origem` `'cadastro'` (exige `produto`) ou `'pergunta'` (exige pergunta de `escolha` cujas opções TODAS têm produto); `cor` vazia ou código de uma cor do modelo; `cobranca` em `COBRANCAS`; `quantidade` obrigatória; `comprimento` obrigatório em `metro`/`m2`; `largura` obrigatória em `m2`; papel `vidro` com espessura vazia ou `'4'` (outra = "Vidro é sempre 4 mm"); todas as fórmulas compilam e usam só variáveis conhecidas.
- Frase: 1 a 400 caracteres; `{X}` com X = `L`, `A`, `P` ou código de pergunta; `[codigo: texto]` com código de pergunta; `[#id: texto]` com id de componente; sem aninhamento. Depois dos dois-pontos, UM espaço é descartado.

- [ ] **Step 1: Write the failing test**

```js
// test/pp_definicao.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../calculo/pp_definicao');
const { DEF_ESPELHO, comp } = require('./apoio/ppEspelho');
const clone = o => JSON.parse(JSON.stringify(o));
const errosDe = def => { const r = D.validarDefinicao(def); assert.equal(r.ok, false); return r.erros.join(' | '); };

test('espelho é válido; normaliza posição e espessura do vidro', () => {
  const r = D.validarDefinicao(clone(DEF_ESPELHO));
  assert.ok(r.ok, JSON.stringify(r.erros));
  assert.equal(r.definicao.componentes.find(c => c.id === 'espelho').formulas.espessura, '4');
  assert.deepEqual(r.definicao.componentes[0].posicao, { x: null, y: null, z: null, orientacao: null });
});

test('erros citam o que está errado', () => {
  const d1 = clone(DEF_ESPELHO); d1.cores.push({ codigo: 'led', rotulo: 'X' });
  assert.match(errosDe(d1), /código "led" repetido/);
  const d2 = clone(DEF_ESPELHO); d2.calculos = [{ codigo: 'a1', formula: 'b1*2' }, { codigo: 'b1', formula: 'L' }];
  assert.match(errosDe(d2), /Cálculo "a1".*"b1"/);
  const d3 = clone(DEF_ESPELHO); d3.componentes[3].formulas.comprimento = 'P+1';
  assert.match(errosDe(d3), /Componente "Fonte".*P/);
  const d4 = clone(DEF_ESPELHO); d4.componentes[1].formulas.espessura = '6';
  assert.match(errosDe(d4), /Vidro é sempre 4 mm/);
  const d5 = clone(DEF_ESPELHO); d5.componentes[2].pergunta = 'tem_touch';
  assert.match(errosDe(d5), /Componente "Fita de LED".*escolha/);
  const d6 = clone(DEF_ESPELHO); d6.componentes[0].tipo = 'modelo';
  assert.match(errosDe(d6), /ainda não disponível/);
  const d7 = clone(DEF_ESPELHO); d7.frase = 'Espelho {x}[#nada: y]';
  assert.match(errosDe(d7), /"x"/); assert.match(errosDe(d7), /"nada"/);
  const d8 = clone(DEF_ESPELHO); d8.componentes = Array.from({ length: 61 }, (_, i) => comp('c' + i, 'C' + i, 'ferragem', { produto: 'Fonte 24V' }));
  assert.match(errosDe(d8), /60 componentes/);
  const d9 = clone(DEF_ESPELHO); d9.componentes[0].formulas.comprimento = '';
  assert.match(errosDe(d9), /Componente "Perfil do quadro".*comprimento/);
});

test('medidasForaDoModelo', () => {
  assert.deepEqual(D.medidasForaDoModelo(DEF_ESPELHO, { L: 800, A: 600 }), []);
  assert.deepEqual(D.medidasForaDoModelo(DEF_ESPELHO, { L: 300, A: 600 }), ['Largura (L) fora do modelo: use de 400 a 1600 mm.']);
  assert.match(D.medidasForaDoModelo(DEF_ESPELHO, { L: '800.5', A: 600 })[0], /Largura \(L\).*inteiro/);
  assert.match(D.medidasForaDoModelo(DEF_ESPELHO, { L: 800 })[0], /Altura \(A\)/);
});

test('atalhos das fórmulas comuns', () => {
  assert.deepEqual(D.formulasDoAtalho('unidade'), { cobranca: 'unidade', quantidade: '1', comprimento: '', largura: '' });
  assert.deepEqual(D.formulasDoAtalho('largura', -20), { cobranca: 'metro', quantidade: '1', comprimento: 'L-20', largura: '' });
  assert.deepEqual(D.formulasDoAtalho('altura'), { cobranca: 'metro', quantidade: '1', comprimento: 'A', largura: '' });
  assert.deepEqual(D.formulasDoAtalho('perimetro', 10), { cobranca: 'metro', quantidade: '1', comprimento: '2*(L+A)+10', largura: '' });
  assert.deepEqual(D.formulasDoAtalho('area', -20), { cobranca: 'm2', quantidade: '1', comprimento: 'L-20', largura: 'A-20' });
});

test('frase: campos, trechos por resposta e por presença de componente', () => {
  const { partes } = D.analisarFrase(DEF_ESPELHO.frase);
  const ctx = presentes => ({ valores: { L: 800, A: 600 }, rotulos: { led: '3000K' }, verdade: {}, presentes: new Set(presentes) });
  assert.equal(D.montarFrase(partes, ctx(['touch'])), 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V');
  assert.equal(D.montarFrase(partes, ctx([])), 'Espelho iluminado 800 x 600 mm com LED 3000K e fonte 24V');
  const r = D.analisarFrase('Com[tem_touch: , touch]');
  assert.equal(D.montarFrase(r.partes, { valores: {}, rotulos: {}, verdade: { tem_touch: true }, presentes: new Set() }), 'Com, touch');
});

test('validarCabecalho', () => {
  assert.deepEqual(D.validarCabecalho({ nome: ' Espelho ', percentual: '12,5' }), { ok: true, nome: 'Espelho', percentual: 12.5 });
  assert.equal(D.validarCabecalho({ nome: '', percentual: 0 }).ok, false);
  assert.equal(D.validarCabecalho({ nome: 'X', percentual: 301 }).ok, false);
  assert.equal(D.validarCabecalho({ nome: 'X', percentual: -1 }).ok, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/pp_definicao.test.js`
Expected: FAIL with "Cannot find module '../calculo/pp_definicao'"

- [ ] **Step 3: Implement `calculo/pp_definicao.js` and `test/apoio/ppEspelho.js`**

`validarDefinicao` junta todos os erros (não para no primeiro). `medidasForaDoModelo` usa "Largura (L)", "Altura (A)", "Profundidade (P)" e exige inteiro positivo; P só quando `usa`. `montarFrase`: `{L}` = valor; `{codigo}` de escolha = rótulo da opção (`rotulos`), de número = valor, de sim/não = "Sim"/"Não"; `[codigo: t]` entra se `verdade[codigo]`; `[#id: t]` entra se `presentes.has(id)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/pp_definicao.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add calculo/pp_definicao.js test/apoio/ppEspelho.js test/pp_definicao.test.js
git commit -m "feat(produtos prontos): validacao da definicao do modelo, atalhos e frase"
```

---

### Task 3: Motor de componentes e preço

**Files:**
- Create: `calculo/pp_motor.js`
- Test: `test/pp_motor.test.js`

**Interfaces:**
- Consumes: Tasks 1–2; de `calculo/precos.js`: `ErroPreco`, `aplicarPercentuais`, `anotar` não é exportado (use `aud.passos.push(...)` no mesmo formato `{ etapa, titulo, formula, resultado }`); leitor com `produto(nome) -> { valorFixo } | null` e `taxaAcabamento(nome) -> number`.
- Produces:
  - `FRENTE_PP = 'Produto pronto'`
  - `entradaDoItem(item) -> { medidas: { L, A, P }, qtd, percentuais, respostas, cores, ajustes: [{ id, acabamento?, quantidade?, removido? }], extras: [{ id, produto, papel, acabamento, cor, cobranca, quantidade, comprimento, largura }] }` — medidas vêm de `item.largura` (L), `item.altura` (A), `item.profundidade` (P); entradas de `item.pp`. Lança `ErroPreco` com forma inválida (ajustes/extras não-array, mais de 60/20).
  - `componentesDoItem(definicao, entrada) -> ComponenteCalc[]` — puro; `ComponenteCalc = { id, nome, papel, produto, acabamento, cor, cobranca, quantidade, comprimento, largura, espessura, removido, ajustado, acrescentado }`.
  - `async calcularProdutoPronto({ modelo, item }, cliente, leitor, { aud = null, mostrarPercentual = false } = {}) -> { unitario, total, soma, componentes: (ComponenteCalc & { valor: number|null })[], frase, versao, modeloNome, temPerfil, temVidro }`
  - `dadosParaGravar(resultado, entrada, modelo) -> { esquema: 1, medidas, respostas, cores, ajustes, extras, componentes, frase, unitarioBase, percentual }`
  - `ppParaTela(linha: { MODELO_ID, MODELO_VERSAO, MODELO_NOME, DADOS }) -> { modeloId, versao, modeloNome, respostas, cores, ajustes, extras, componentes, frase }` — nunca leva `percentual`.

Regras do motor (spec §7.1–7.3, mais as decisões deste plano):
- Medidas fora do modelo: `ErroPreco` com a mensagem de `medidasForaDoModelo`.
- Toda pergunta precisa de resposta válida (número no intervalo, inteiro se marcado; código de opção; booleano); falta = `ErroPreco('Responda a pergunta "<rótulo>".')` — nunca cai no padrão.
- Variáveis: `L`, `A`, `P`, respostas (escolha = código da opção em texto, sim/não = 1/0, número), cálculos na ordem.
- Componente do modelo: condição falsa → fica fora; `ajustes[].removido` → aparece com `removido: true`, `valor: null` e NÃO é avaliado; quantidade calculada 0 → fica fora; negativa ou não inteira → erro "quantidade de peças precisa ser inteira (use arredondar_cima)"; comprimento/largura/espessura arredondados ao mm inteiro, negativos = erro, zero onde a cobrança precisa = erro; vidro = espessura 4.
- Ajuste: `quantidade` (inteiro 1 a 9999) e `acabamento` (até 60) substituem o da regra e marcam `ajustado: true`; continuam valendo quando L/A/P mudam.
- Produto de `origem: 'pergunta'` = produto da opção escolhida.
- Cor: se um componente ativo usa uma cor do modelo e ela está vazia → `ErroPreco('Escolha a cor "<rótulo>".')`; o componente guarda o NOME da cor escolhida.
- Extras (acrescentados): `acrescentado: true`, papel em `PAPEIS` (padrão `'ferragem'`), medidas digitadas inteiras; o % do modelo também vale; não entram na frase.
- Erro de fórmula (`ErroFormula`) vira `ErroPreco('Componente "<nome>": <campo> — <mensagem>')` (cálculo intermediário: `Cálculo "<código>": ...`).
- Preço de cada componente ativo: `arred2(quantidade × medida × VALOR_FIXO × (1 + taxaAcab/100) × (1 + percentual/100))`, medida = 1 (unidade), `comprimento/1000` (metro), `comprimento/1000 × largura/1000` (m²). Produto `null` → `ErroPreco('Componente "<nome>": produto '<produto>' não encontrado.')`; `valorFixo <= 0` → `... sem preço no cadastro.`
- Leituras do cadastro: cada produto e cada acabamento DISTINTO lido uma vez, todos juntos com `Promise.all`.
- Nenhum componente ativo → `ErroPreco('O produto ficou sem nenhum componente.')`.
- `soma = arred2(Σ valores)`; como o Avulso: `unit = soma`; cliente de desconto fixo (`cliente.isFixo && desconto > 0`) → `unit *= (100 − desconto)/100`; `unit = aplicarPercentuais(unit, item.percentuais)`; `unitario = arred2(unit)`, `total = arred2(unit × qtd)`.
- `frase`: `montarFrase` com presentes = componentes do modelo ativos (não removidos), cortada em 500 caracteres.
- `temPerfil`/`temVidro`: algum componente ativo (inclusive acrescentado) com papel `perfil`/`vidro`.
- `aud`: um passo por componente (`etapa: 'pp_componente'`), `pp_soma`, `desconto_cliente`, `final`; com `mostrarPercentual: false` a fórmula escreve "× (1 + % do modelo)" sem o número e nenhum passo tem a chave `percentual`.

- [ ] **Step 1: Write the failing test**

```js
// test/pp_motor.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../calculo/pp_motor');
const { ErroPreco } = require('../calculo/precos');
const { MODELO_ESPELHO, PRECOS_ESPELHO, DEF_ESPELHO, comp } = require('./apoio/ppEspelho');
const clone = o => JSON.parse(JSON.stringify(o));
function leitor(precos = PRECOS_ESPELHO) {
  const lidos = [];
  return { lidos, produto: async n => { lidos.push(n); return precos[n] === undefined ? null : { valorFixo: precos[n] }; },
    taxaAcabamento: async a => (a === 'Anodizado' ? 10 : 0) };
}
const item = (pp = {}, extra = {}) => ({ frente: 'Produto pronto', qtd: 2, largura: 800, altura: 600, profundidade: 0, percentuais: '',
  pp: { modeloId: 3, versao: 2, respostas: { led: '3000k', tem_touch: true }, cores: { cor_perfil: 'Preto' }, ajustes: [], extras: [], ...pp }, ...extra });
const calc = (it, cliente = null, l = leitor(), modelo = MODELO_ESPELHO, op) => M.calcularProdutoPronto({ modelo, item: it }, cliente, l, op);
const rejeita = (p, re) => assert.rejects(p, e => e instanceof ErroPreco && re.test(e.message));

test('espelho 800 x 600: cada componente arredondado com o % do acabamento e do modelo; unitário = soma', async () => {
  const l = leitor();
  const r = await calc(item(), null, l);
  assert.deepEqual(r.componentes.map(c => [c.id, c.valor]), [['perfil', 184.8], ['espelho', 108.58], ['fita_led', 100.8], ['fonte', 96], ['touch', 54]]);
  assert.deepEqual([r.soma, r.unitario, r.total], [544.18, 544.18, 1088.36]);
  assert.equal(r.frase, 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V');
  const vidro = r.componentes.find(c => c.id === 'espelho');
  assert.deepEqual([vidro.comprimento, vidro.largura, vidro.espessura], [780, 580, 4]);
  assert.equal(r.componentes.find(c => c.id === 'perfil').cor, 'Preto');
  assert.deepEqual([r.temPerfil, r.temVidro, r.versao], [true, true, 2]);
  assert.equal(new Set(l.lidos).size, l.lidos.length, 'cada produto lido uma vez');
});

test('escolha troca o produto; sem touch sai da soma e da frase; removido fica riscado e não conta', async () => {
  assert.equal((await calc(item({ respostas: { led: '6000k', tem_touch: true } }))).componentes.find(c => c.id === 'fita_led').valor, 107.52);
  const semTouch = await calc(item({ respostas: { led: '3000k', tem_touch: false } }));
  assert.ok(!semTouch.componentes.some(c => c.id === 'touch'));
  assert.equal(semTouch.soma, 490.18);
  const removido = await calc(item({ ajustes: [{ id: 'touch', removido: true }] }));
  const t = removido.componentes.find(c => c.id === 'touch');
  assert.deepEqual([t.removido, t.valor], [true, null]);
  assert.equal(removido.soma, 490.18);
  assert.equal(removido.frase, 'Espelho iluminado 800 x 600 mm com LED 3000K e fonte 24V');
});

test('ajuste de quantidade/acabamento e item acrescentado (leva o % do modelo, fora da frase)', async () => {
  const r = await calc(item({ ajustes: [{ id: 'fonte', quantidade: 2 }],
    extras: [{ id: 'x1', produto: 'Touch', papel: 'eletrico', acabamento: '', cor: '', cobranca: 'unidade', quantidade: 1, comprimento: 0, largura: 0 }] }));
  const f = r.componentes.find(c => c.id === 'fonte');
  assert.deepEqual([f.quantidade, f.valor, f.ajustado], [2, 192, true]);
  const x = r.componentes.find(c => c.id === 'x1');
  assert.deepEqual([x.acrescentado, x.valor], [true, 54]);
  assert.doesNotMatch(r.frase, /x1/);
});

test('desconto fixo, percentuais da linha e do modelo', async () => {
  assert.deepEqual([(await calc(item(), { isFixo: true, desconto: 10 })).unitario], [489.76]);
  assert.equal((await calc(item(), { isFixo: false, desconto: 10 })).unitario, 544.18);
  assert.equal((await calc(item({}, { percentuais: '+10' }), { isFixo: true, desconto: 10 })).unitario, 538.74);
  const r = await calc(item(), { isFixo: true, desconto: 10 });
  assert.equal(r.componentes.find(c => c.id === 'fonte').valor, 96, 'componente mostrado sem o desconto do cliente');
  assert.equal(r.total, 979.52);
});

test('erros de fórmula dependentes da medida', async () => {
  const def = clone(DEF_ESPELHO);
  def.componentes.push(comp('tampa', 'Tampa', 'chapa', { produto: 'Fonte 24V', cobranca: 'metro', comprimento: 'L/(A-600)*100' }));
  await rejeita(calc(item(), null, leitor(), { ...MODELO_ESPELHO, definicao: def }), /Componente "Tampa".*divisão por zero/);
  const def2 = clone(DEF_ESPELHO); def2.componentes[1].formulas.comprimento = 'L-900';
  await rejeita(calc(item(), null, leitor(), { ...MODELO_ESPELHO, definicao: def2 }), /Componente "Espelho".*negativ/);
  const def3 = clone(DEF_ESPELHO); def3.componentes[3].formulas.quantidade = 'L/320';
  await rejeita(calc(item(), null, leitor(), { ...MODELO_ESPELHO, definicao: def3 }), /Componente "Fonte".*inteira/);
});

test('produto inexistente ou sem preço bloqueia dizendo qual componente', async () => {
  await rejeita(calc(item(), null, leitor({ ...PRECOS_ESPELHO, Touch: 0 })), /Componente "Touch".*sem preço/);
  const { 'Fonte 24V': _, ...semFonte } = PRECOS_ESPELHO;
  await rejeita(calc(item(), null, leitor(semFonte)), /Componente "Fonte".*não encontrado/);
});

test('medida, resposta, cor e composição vazia', async () => {
  await rejeita(calc(item({}, { largura: 300 })), /Largura \(L\)/);
  await rejeita(calc(item({ respostas: { led: '3000k' } })), /Responda a pergunta "Touch de acionamento"/);
  await rejeita(calc(item({ cores: {} })), /cor "Cor do perfil"/);
  await rejeita(calc(item({ ajustes: ['perfil', 'espelho', 'fita_led', 'fonte', 'touch'].map(id => ({ id, removido: true })) })), /sem nenhum componente/);
});

test('auditoria: o número do % do modelo só aparece para quem gere modelos', async () => {
  const sem = { passos: [], leituras: [] }, com = { passos: [], leituras: [] };
  await calc(item(), null, leitor(), MODELO_ESPELHO, { aud: sem, mostrarPercentual: false });
  await calc(item(), null, leitor(), MODELO_ESPELHO, { aud: com, mostrarPercentual: true });
  assert.ok(sem.passos.some(p => p.etapa === 'pp_componente'));
  assert.doesNotMatch(JSON.stringify(sem), /20\s*%|"percentual"/);
  assert.match(JSON.stringify(com), /20\s*%/);
});

test('fotografia e item para a tela: a tela nunca recebe o percentual', async () => {
  const r = await calc(item());
  const dados = M.dadosParaGravar(r, M.entradaDoItem(item()), MODELO_ESPELHO);
  assert.equal(dados.percentual, 20);
  assert.equal(dados.unitarioBase, 544.18);
  const tela = M.ppParaTela({ MODELO_ID: 3, MODELO_VERSAO: 2, MODELO_NOME: 'Espelho iluminado', DADOS: JSON.stringify(dados) });
  assert.deepEqual([tela.modeloId, tela.versao, tela.componentes.length, tela.frase], [3, 2, 5, r.frase]);
  assert.doesNotMatch(JSON.stringify(tela), /percentual/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/pp_motor.test.js`
Expected: FAIL with "Cannot find module '../calculo/pp_motor'"

- [ ] **Step 3: Implement `calculo/pp_motor.js`**

Siga as regras listadas acima; `componentesDoItem` é puro e devolve também o contexto da frase; `calcularProdutoPronto` faz as leituras distintas juntas, multiplica na ordem fixada e arredonda cada componente.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/pp_motor.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add calculo/pp_motor.js test/pp_motor.test.js
git commit -m "feat(produtos prontos): motor de componentes, preco e fotografia"
```

---

### Task 4: Tabelas, permissão e migração

**Files:**
- Modify: `seguranca/instalacao.js` (array `TABELAS`, antes do fechamento em ~720; nova função perto de `acrescentarPermissoesEpi` em ~1073; `module.exports` em ~1601)
- Modify: `seguranca/permissoes.js` (`CATALOGO` logo depois de `produtos.dependencias` ~39; `DESCRICOES`; `PERMISSOES_ADMINISTRATIVAS` ~188; filtro de "Interno completo" ~201)
- Modify: `index.js` (import da linha 22; chamada ao lado da de EPIs ~1962)
- Modify: `test/instalacao.test.js:30-35`, `test/permissoes.test.js:7-23,133-135`
- Modify: `docs/regras/administrativo-operador.md` (lista das permissões administrativas)
- Test: `test/pp_instalacao.test.js`

**Interfaces:**
- Consumes: nada das tarefas anteriores.
- Produces:
  - Tabela `web_pp_modelos`: `id INT AUTO_INCREMENT PK, nome VARCHAR(80) NOT NULL, ativo TINYINT(1) NOT NULL DEFAULT 1, percentual DECIMAL(7,2) NOT NULL DEFAULT 0, versao INT NOT NULL DEFAULT 1, definicao MEDIUMTEXT NOT NULL, criado_em DATETIME NOT NULL, criado_por VARCHAR(190) NOT NULL, alterado_em DATETIME NULL, alterado_por VARCHAR(190) NULL, UNIQUE KEY uq_pp_modelo_nome (nome)`
  - Tabela `web_pp_itens`: `id INT AUTO_INCREMENT PK, TIPO VARCHAR(20) NOT NULL, NUMERO INT NOT NULL, ITEM INT NOT NULL, MODELO_ID INT NOT NULL, MODELO_VERSAO INT NOT NULL, MODELO_NOME VARCHAR(80) NOT NULL, TEM_PERFIL TINYINT(1) NOT NULL DEFAULT 0, TEM_VIDRO TINYINT(1) NOT NULL DEFAULT 0, DADOS MEDIUMTEXT NOT NULL, CRIADO_EM DATETIME NOT NULL, UNIQUE KEY uq_pp_item (TIPO, NUMERO, ITEM)` — colunas do documento em MAIÚSCULAS de propósito (Task 7 reaproveita `TABELAS_ITENS`, `TABELAS_DOC` e `COPIA_TABELAS`).
  - Permissão `produtos_prontos.gerir` (área `'Produtos'`, nome "Cadastrar e editar modelos de produtos prontos (o percentual do modelo só aparece com esta permissão)", descrição em `DESCRICOES`), administrativa, fora de "Interno completo".
  - `acrescentarPermissoesProdutosProntos(pool) -> Promise<{ feito: boolean }>` = `darAoAdministrador(pool, 'permissoes_produtos_prontos', ['produtos_prontos.gerir'])`.

- [ ] **Step 1: Write the failing test (and update the fixed counts)**

```js
// test/pp_instalacao.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarPoolFalso } = require('./apoio/poolFalso');
const { instalarTabelas, acrescentarPermissoesProdutosProntos } = require('../seguranca/instalacao');
const { CATALOGO, PERFIS_INICIAIS, PERMISSOES_ADMINISTRATIVAS, permissoesFinais } = require('../seguranca/permissoes');

test('instalação: web_pp_modelos (nome único) e web_pp_itens (um por item do documento)', async () => {
  const pool = criarPoolFalso([]);
  await instalarTabelas(pool);
  const de = nome => pool.chamadas.map(c => c.sql).find(s => s.includes('`' + nome + '`'));
  assert.match(de('web_pp_modelos'), /UNIQUE KEY uq_pp_modelo_nome \(nome\)/);
  assert.match(de('web_pp_modelos'), /definicao MEDIUMTEXT NOT NULL/);
  assert.match(de('web_pp_itens'), /UNIQUE KEY uq_pp_item \(TIPO, NUMERO, ITEM\)/);
  assert.match(de('web_pp_itens'), /DADOS MEDIUMTEXT NOT NULL/);
});

test('permissão: administrativa, só o Administrador começa com ela; migração roda uma vez', async () => {
  const p = CATALOGO.find(x => x.codigo === 'produtos_prontos.gerir');
  assert.ok(p && p.area === 'Produtos' && p.descricao.length >= 15 && p.administrativa);
  assert.ok(PERMISSOES_ADMINISTRATIVAS.includes('produtos_prontos.gerir'));
  for (const perfil of PERFIS_INICIAIS) assert.equal(perfil.permissoes.includes('produtos_prontos.gerir'), perfil.nome === 'Administrador', perfil.nome);
  assert.ok(!permissoesFinais({ permissoesPerfil: ['produtos_prontos.gerir'], excecoes: [], ativo: true }).has('produtos_prontos.gerir'), 'sem a chave some');
  const pool = criarPoolFalso([[/SELECT id FROM web_perfis WHERE nome = 'Administrador'/, [{ id: 1 }]]]);
  assert.deepEqual(await acrescentarPermissoesProdutosProntos(pool), { feito: true });
  assert.deepEqual(pool.chamadas.filter(c => /INSERT IGNORE INTO web_perfil_permissoes/.test(c.sql)).map(c => c.params), [[1, 'produtos_prontos.gerir']]);
  const feito = criarPoolFalso([[/acao = 'permissoes_produtos_prontos'/, [{ id: 1 }]]]);
  assert.deepEqual(await acrescentarPermissoesProdutosProntos(feito), { feito: false });
});
```

Atualize os testes que fixam contagens/listas: `test/instalacao.test.js` ("cria as 64 tabelas web_", acrescentando `'web_pp_itens', 'web_pp_modelos'` na lista ordenada); `test/permissoes.test.js` (catálogo 86, `CODIGOS.size` 86, Administrador 85, Interno completo continua 60, e `'produtos_prontos.gerir'` na lista `todas` das administrativas da linha 133).

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/pp_instalacao.test.js test/instalacao.test.js test/permissoes.test.js`
Expected: FAIL (tabelas e permissão ainda não existem)

- [ ] **Step 3: Implement**

DDL nas posições indicadas; permissão no catálogo logo após `produtos.dependencias` (a área Produtos continua num bloco só); `PERMISSOES_ADMINISTRATIVAS` com comentário de data; "Interno completo" exclui `produtos_prontos.gerir`; `index.js` chama `acrescentarPermissoesProdutosProntos(pool)` no boot com o log `[permissões] produtos_prontos.gerir acrescentada ao Administrador`. Em `docs/regras/administrativo-operador.md`, acrescente a permissão à lista das que somem sem a chave.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/pp_instalacao.test.js test/instalacao.test.js test/permissoes.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add seguranca/instalacao.js seguranca/permissoes.js index.js test/pp_instalacao.test.js test/instalacao.test.js test/permissoes.test.js docs/regras/administrativo-operador.md
git commit -m "feat(produtos prontos): tabelas web_pp_*, permissao produtos_prontos.gerir e migracao"
```

---

### Task 5: Rotas dos modelos

**Files:**
- Create: `rotas/produtos_prontos.js`
- Create: `test/apoio/bancoProdutosProntos.js` (no molde de `test/apoio/bancoTintas.js`: estado em memória, `prepararProdutosProntos(t, { perfil, banco })`, ROLLBACK volta ao BEGIN)
- Modify: `index.js` (require perto da linha 59; `registrarProdutosProntos({ rota: registro.rota, pool })` junto dos outros registros ~1888)
- Test: `test/produtos_prontos_rotas.test.js`

**Interfaces:**
- Consumes: `validarCabecalho`, `validarDefinicao` (Task 2); `calcularProdutoPronto` (Task 3); `ErroPreco`, `ErroCadastro` de `calculo/precos.js`; `emTransacao`, `ErroUsuario`, `agoraLocal` de `rotas/transacao.js`; `criarLeitor` de `calculo/precos.js`.
- Produces:
  - `registrarProdutosProntos({ rota, pool }) -> void`
  - `lerModelo(db, id) -> Promise<{ id, nome, ativo: boolean, percentual: number, versao, definicao } | null>` — SQL fixo `SELECT id, nome, ativo, percentual, versao, definicao FROM web_pp_modelos WHERE id = ?`; id inválido = `null`; falha do banco ou JSON ilegível = `ErroCadastro('produtos prontos', err)`.
  - `lerModelos(db, ids) -> Promise<Map<number, modelo>>` — uma consulta `... FROM web_pp_modelos WHERE id IN (?,?)`, mesmo tratamento de erro; ids vazios = Map vazio sem consulta.
  - Rotas (`VER = [{ algum: ['orcamentos.criar', 'produtos_prontos.gerir'] }]`, `GERIR = ['produtos_prontos.gerir']`):
    - `GET /produtos_prontos/modelos?ativos=1` (VER) → `{ modelos: [{ id, nome, ativo, versao, percentual? }] }` por nome; `percentual` só com GERIR.
    - `GET /produtos_prontos/modelos/:id` (VER) → `{ modelo: { id, nome, ativo, versao, definicao, percentual? } }`; 404.
    - `POST /produtos_prontos/modelos` (GERIR) `{ nome, percentual, definicao }` → 201 `{ id, versao: 1 }`; 400 `{ error, erros }`; nome repetido 409; auditoria `pp_modelo_criado`.
    - `PUT /produtos_prontos/modelos/:id` (GERIR) `{ nome, percentual, definicao, versao }` → `{ id, versao }` (versão + 1) numa transação com `FOR UPDATE`; versão diferente da gravada = 409 `{ error, erro: 'alterado' }` sem gravar; auditoria `pp_modelo_alterado` com `{ nome, versaoDe, versaoPara, percentualDe, percentualPara, qtdComponentes }`.
    - `POST /produtos_prontos/modelos/:id/ativo` (GERIR) `{ ativo: boolean }` → `{ id, ativo }`; auditoria `pp_modelo_ativo`. Nunca apaga.
    - `POST /produtos_prontos/modelos/:id/duplicar` (GERIR) `{ nome }` → 201 `{ id }`, cópia INATIVA, versão 1; auditoria `pp_modelo_duplicado`.
    - `POST /produtos_prontos/testar` (`['produtos_prontos.gerir', 'valores.ver']`) `{ definicao, percentual, item }` → `{ componentes, frase, soma, percentual, unitario }` sem cliente (sem desconto); definição inválida 400 `{ erros }`; `ErroPreco` 400; nada gravado.
    - `GET /produtos_prontos/produtos?busca=` (VER) → `{ produtos: [{ nome, classe }] }` ativos de `cadastro_de_produtos`, até 50, `LIKE` com `%`/`_` escapados; sem dinheiro.

- [ ] **Step 1: Write the failing test**

```js
// test/produtos_prontos_rotas.test.js (trecho; banco em test/apoio/bancoProdutosProntos.js)
const { bancoProdutosProntos, prepararProdutosProntos } = require('./apoio/bancoProdutosProntos');
const { DEF_ESPELHO } = require('./apoio/ppEspelho');
const { REGEX_VALOR } = require('../seguranca/valores');
const NOVO = { nome: 'Espelho iluminado', percentual: 20, definicao: DEF_ESPELHO };

test('criar, nome repetido e definição inválida', async t => {
  const { banco, chamar } = await prepararProdutosProntos(t, { perfil: 'Administrador' });
  const r = await chamar('/produtos_prontos/modelos', 'POST', NOVO);
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { id: 1, versao: 1 });
  assert.equal(banco.auditoria[0].acao, 'pp_modelo_criado');
  assert.equal((await chamar('/produtos_prontos/modelos', 'POST', { ...NOVO, nome: ' espelho iluminado ' })).status, 409);
  const ruim = await chamar('/produtos_prontos/modelos', 'POST', { ...NOVO, nome: 'Outro', definicao: { ...DEF_ESPELHO, componentes: [] } });
  assert.equal(ruim.status, 400);
  assert.ok(Array.isArray((await ruim.json()).erros));
});

test('edição concorrente: versão antiga recebe 409 e nada é sobrescrito', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1, versao: 4 });
  const { chamar } = await prepararProdutosProntos(t, { perfil: 'Administrador', banco });
  const ok = await chamar('/produtos_prontos/modelos/1', 'PUT', { ...NOVO, percentual: 25, versao: 4 });
  assert.deepEqual(await ok.json(), { id: 1, versao: 5 });
  const velho = await chamar('/produtos_prontos/modelos/1', 'PUT', { ...NOVO, percentual: 99, versao: 4 });
  assert.equal(velho.status, 409);
  assert.equal((await velho.json()).erro, 'alterado');
  assert.deepEqual([banco.modelos[0].versao, Number(banco.modelos[0].percentual)], [5, 25]);
});

test('vendedor lista e abre sem o percentual; ativos=1 esconde inativos; operador sem acesso', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 }); banco.semear.modelo({ id: 2, nome: 'Velho', ativo: 0 });
  const { chamar } = await prepararProdutosProntos(t, { perfil: 'Vendedor', banco });
  const lista = await (await chamar('/produtos_prontos/modelos?ativos=1')).json();
  assert.deepEqual(lista.modelos.map(m => m.nome), ['Espelho iluminado']);
  const um = await (await chamar('/produtos_prontos/modelos/1')).json();
  assert.doesNotMatch(JSON.stringify([lista, um]), /percentual/);
  assert.ok(um.modelo.definicao.componentes.length === 5);
});

test('ativar/inativar, duplicar (cópia inativa) e testar (não grava)', async t => { /* asserts: ativo 0 no banco; duplicado ativo 0, versao 1;
  testar com item 800 x 600 -> soma 544.18, percentual 20, frase do espelho; banco.modelos não muda; Vendedor recebe 403 em testar */ });

test('busca de produtos: só ativos, até 50, LIKE escapado, sem campo de dinheiro', async t => { /* asserts: busca "50%" não vira curinga;
  nenhuma chave casa com REGEX_VALOR */ });

test('lerModelo/lerModelos: JSON ilegível e falha do banco viram ErroCadastro; ids vazios não consultam', async () => { /* com criarPoolFalso */ });
```

Os perfis do banco simulado: `'Administrador'` (`produtos_prontos.gerir`, `orcamentos.criar`, `valores.ver`), `'Vendedor'` (`orcamentos.criar`, `valores.ver`), `'Operador'` (`pedidos.ver`). Escreva os corpos dos três testes resumidos com exatamente os asserts dos comentários.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/produtos_prontos_rotas.test.js`
Expected: FAIL (rotas 404 / módulo inexistente)

- [ ] **Step 3: Implement `rotas/produtos_prontos.js`, the banco simulado and the registration in `index.js`**

Nome único: compare `TRIM`/caixa no SELECT antes de gravar e trate `ER_DUP_ENTRY` como 409. O GET de um modelo inativo funciona (orçamentos antigos precisam dele).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/produtos_prontos_rotas.test.js test/seguranca_barreira.test.js test/seguranca_registro.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add rotas/produtos_prontos.js index.js test/apoio/bancoProdutosProntos.js test/produtos_prontos_rotas.test.js
git commit -m "feat(produtos prontos): rotas dos modelos, busca de produto e testar"
```

---

### Task 6: Frente "Produto pronto" em /calcular_preco e Livro de regras com o modelo

**Files:**
- Modify: `index.js:1106-1149` (rota `/calcular_preco`), `index.js:1877` (`registrarRegras({ rota: registro.rota, pool })`)
- Modify: `calculo/regras_item.js` (`CAMPOS_INTEIROS`, nova entrada em `REGRAS`, `rodar`/`avaliar` com contexto)
- Modify: `rotas/regras.js`
- Modify: `test/apoio/bancoPedOrc.js` (estado `ppModelos: []` e regra de leitura)
- Modify: `test/apoio/ppEspelho.js` (acrescenta `semearEspelho(banco)`)
- Modify: `docs/regras/livro-de-regras.md`, `docs/regras/auditoria-calculo.md` (uma linha cada)
- Test: `test/pp_calcular_preco.test.js`, `test/regras_item.test.js` (acréscimos)

**Interfaces:**
- Consumes: `lerModelo` (Task 5), `calcularProdutoPronto`, `FRENTE_PP` (Task 3), `medidasForaDoModelo` (Task 2).
- Produces:
  - `/calcular_preco` com `frente: 'Produto pronto'` e `pp.modeloId`: `{ unitario, total, componentes, frase, versao, modeloNome, soma?, percentual?, auditoria? }` — `soma`/`percentual` só com `produtos_prontos.gerir`; modelo inexistente 400 `'Modelo de produto pronto não encontrado.'`; `ErroPreco` 400; `ErroCadastro` 503 (já tratados no fim da rota). A frente nova é testada ANTES das demais (hoje frente desconhecida cai no ramo das portas).
  - `Regras.avaliar(item, contexto = {}) -> achados` (as regras recebem `verifica(alvo, contexto)`; as antigas ignoram o 2º argumento); regra nova `{ codigo: 'pp_medida_fora_limites', nivel: 'bloqueia', escopo: 'item', titulo: 'Produto pronto: medidas dentro do mínimo e do máximo do modelo' }` que devolve `medidasForaDoModelo(contexto.modelo.definicao, { L: item.largura, A: item.altura, P: item.profundidade })` quando `item.frente === 'Produto pronto'` e há `contexto.modelo`; sem modelo = nada.
  - `CAMPOS_INTEIROS` += `['Componente {n} (quantidade ajustada)', ['pp','ajustes','*','quantidade']]`, `['Item acrescentado {n} (quantidade)', ['pp','extras','*','quantidade']]`, `['Item acrescentado {n} (comprimento)', ['pp','extras','*','comprimento']]`, `['Item acrescentado {n} (largura)', ['pp','extras','*','largura']]`.
  - `POST /regras/verificar_item` com item de produto pronto: lê o modelo (`lerModelo`) e chama `avaliar(item, { modelo })`; modelo inexistente = 400 `'Modelo de produto pronto não encontrado.'`.
  - `bancoPedOrc`: `estado.ppModelos` + regra `[/FROM web_pp_modelos WHERE id/, (sql, params) => estado.ppModelos.filter(m => params.map(Number).includes(m.id)).map(m => ({ ...m }))]`.
  - `semearEspelho(banco)`: põe em `banco.estado.produtos` os produtos de `PRECOS_ESPELHO` (forma de `produto()` do banco), `{ ACABAMENTO: 'Anodizado', VALOR: 10 }` em `acabamentos` e `linhaModelo(MODELO_ESPELHO)` em `ppModelos`.

- [ ] **Step 1: Write the failing test**

```js
// test/pp_calcular_preco.test.js
const { bancoPedOrc, prepararPedOrc } = require('./apoio/bancoPedOrc');
const { semearEspelho } = require('./apoio/ppEspelho');
const corpo = (extra = {}) => ({ frente: 'Produto pronto', clienteCodigo: 7, qtd: 1, largura: 800, altura: 600, profundidade: 0, percentuais: '',
  pp: { modeloId: 3, versao: 2, respostas: { led: '3000k', tem_touch: true }, cores: { cor_perfil: 'Preto' }, ajustes: [], extras: [] }, ...extra });
const banco = () => { const b = bancoPedOrc(); semearEspelho(b); return b; };

test('vendedor calcula: componentes com o % embutido, sem percentual nem soma na resposta', async t => {
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: banco() });
  const j = await (await chamar('/calcular_preco', 'POST', corpo())).json();
  assert.deepEqual([j.unitario, j.total, j.versao, j.componentes.length], [544.18, 544.18, 2, 5]);
  assert.ok(!('percentual' in j) && !('soma' in j));
});

test('administrador recebe soma e percentual; auditoria de quem não gere esconde o número', async t => {
  const { chamar } = await prepararPedOrc(t, { perfil: 'Administrador', banco: banco() });
  const j = await (await chamar('/calcular_preco', 'POST', corpo())).json();
  assert.deepEqual([j.soma, j.percentual], [544.18, 20]);
  // 'Interno completo' tem administrativo.ver e não tem produtos_prontos.gerir
  const s = await prepararPedOrc(t, { perfil: 'Interno completo', banco: banco() });
  const a = await (await s.chamar('/calcular_preco', 'POST', corpo({ auditoria: true }))).json();
  assert.ok(a.auditoria.passos.some(p => p.etapa === 'pp_componente'));
  assert.doesNotMatch(JSON.stringify(a), /20\s*%|"percentual"/);
});

test('modelo inexistente 400; erro de componente 400 com o nome', async t => {
  const b = banco(); b.produtos.find(p => p.MODELO === 'Touch').VALOR_FIXO = 0;
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: b });
  assert.equal((await chamar('/calcular_preco', 'POST', corpo({ pp: { ...corpo().pp, modeloId: 99 } }))).status, 400);
  const r = await chamar('/calcular_preco', 'POST', corpo());
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /Componente "Touch"/);
});

test('verificar_item: medida fora do modelo bloqueia pelo Livro; porta não muda', async t => {
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: banco() });
  const j = await (await chamar('/regras/verificar_item', 'POST', corpo({ largura: 300 }))).json();
  assert.deepEqual(j.regras.filter(r => r.codigo === 'pp_medida_fora_limites').map(r => r.nivel), ['bloqueia']);
  assert.equal((await chamar('/regras/verificar_item', 'POST', corpo({ pp: { ...corpo().pp, modeloId: 99 } }))).status, 400);
});
```

```js
// acréscimo em test/regras_item.test.js
test('pp_medida_fora_limites: só com o modelo no contexto; quantidades do produto pronto só inteiras', () => {
  const { MODELO_ESPELHO } = require('./apoio/ppEspelho');
  const pp = { frente: 'Produto pronto', qtd: 1, largura: 300, altura: 600, pp: { ajustes: [{ id: 'fonte', quantidade: '1,5' }], extras: [] } };
  assert.ok(!R.avaliar(pp).some(r => r.codigo === 'pp_medida_fora_limites'));
  assert.deepEqual(R.avaliar(pp, { modelo: MODELO_ESPELHO }).filter(r => r.codigo === 'pp_medida_fora_limites').map(r => r.mensagem),
    ['Largura (L) fora do modelo: use de 400 a 1600 mm.']);
  assert.ok(R.avaliar(pp).some(r => r.codigo === 'numero_inteiro' && /Componente 1 \(quantidade ajustada\)/.test(r.mensagem)));
  const porta = { frente: 'Porta de giro', altura: 2100, largura: 900, detalhes: { perfil: 'P', acabamento: 'A' } };
  assert.deepEqual(R.avaliar(porta, { modelo: MODELO_ESPELHO }), R.avaliar(porta));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/pp_calcular_preco.test.js test/regras_item.test.js`
Expected: FAIL

- [ ] **Step 3: Implement**

Na rota, `mostrarPercentual = req.acesso.permissoes.has('produtos_prontos.gerir')` passa para o motor junto com `aud`. Em `docs/regras/livro-de-regras.md` e `docs/regras/auditoria-calculo.md`, uma linha sobre a regra nova e sobre o % do modelo omitido na auditoria.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/pp_calcular_preco.test.js test/regras_item.test.js test/regras_rotas.test.js test/auditoria_calculo.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add index.js calculo/regras_item.js rotas/regras.js test/apoio/bancoPedOrc.js test/apoio/ppEspelho.js test/pp_calcular_preco.test.js test/regras_item.test.js docs/regras/livro-de-regras.md docs/regras/auditoria-calculo.md
git commit -m "feat(produtos prontos): calculo em /calcular_preco e regra de medidas no Livro"
```

---

### Task 7: Gravar e reabrir o item (salvar, regravar, excluir, impressão digital)

**Files:**
- Modify: `rotas/ped_orc.js` (`TABELAS_ITENS` :36, `TABELAS_DOC` :42, `COPIA_TABELAS` :50, `validar` :154, `prepararItem` :255, `gravarItem` :361, `gravarDocumento` :625-652)
- Modify: `calculo/leitura_vb.js` (`traduzirDocumento` :212, `impressaoDigital` :236)
- Modify: `rotas/peso_itens.js:32`
- Modify: `test/apoio/bancoPedOrc.js` (`TABELA` :68 e `estado.ppItens`)
- Test: `test/pp_ped_orc.test.js`, `test/leitura_vb.test.js` (acréscimos)

**Interfaces:**
- Consumes: Tasks 3, 5, 6 (`lerModelos`, `calcularProdutoPronto`, `dadosParaGravar`, `ppParaTela`, `FRENTE_PP`, `Regras.avaliar(item, { modelo })`).
- Produces:
  - `TABELAS_ITENS` += `'web_pp_itens'`; `TABELAS_DOC` += `web_pp_itens: 'pp'` (então `lerDocumento` devolve `linhas.pp` lendo `SELECT * FROM web_pp_itens WHERE NUMERO = ? AND TIPO = ? ORDER BY id`); `COPIA_TABELAS` += `['pp', 'web_pp_itens', 'ITEM']` (cópia e renumeração usadas pela Task 8; a linha copiada vale para Orçamento e Pedido).
  - `validar`: item de produto pronto sem `pp` objeto com `modeloId` inteiro > 0 → `Item N: faltam os dados do produto pronto.`
  - `gravarDocumento`: antes do laço, `lerModelos(pool, ids)` dos itens de produto pronto que não são cópia (uma consulta); posição fora de `itensDoServidor` perde `ppGravado` (o cliente nunca injeta fotografia).
  - `prepararItem(db, leitor, cliente, item, n, { modelos, doServidor } = {})` — para `'Produto pronto'`: modelo ausente → `ErroItem(422, 'Item N: modelo de produto pronto não encontrado.')`; `Regras.avaliar(item, { modelo })` com bloqueio → `ErroItem(400, 'Item N: <mensagem>')`; `Number(item.pp.versao) !== modelo.versao` → `ErroItem(409, 'Item N: o modelo "<nome>" mudou (versão a → b) desde o cálculo deste item. Abra o item (✏️) e clique em "Recalcular valor".', { item: n, erro: 'modelo_mudou' })`; `ErroPreco` → `ErroItem(422, 'Item N: ...')`. Devolve `{ item, n, historico, valor, divergencia, totalItem, acessorios: [], folhas: [], grupos: [], linha: { tipoProduto: 'Produto pronto', produto: modelo.nome, qtd, descricao: frase }, pp: { modeloId, versao, modeloNome, temPerfil, temVidro, dados } }` com `valorCalculado = arred2(r.unitario × fatorHistorico(historico))` e o mesmo aviso de divergência das outras frentes. Com `doServidor` e `item.ppGravado`, ver Task 8.
  - `gravarItem`: para produto pronto grava a linha da lista como as demais e `inserir(conn, 'web_pp_itens', { TIPO, NUMERO, ITEM: n, MODELO_ID, MODELO_VERSAO, MODELO_NOME, TEM_PERFIL: 0|1, TEM_VIDRO: 0|1, DADOS: JSON.stringify(dados), CRIADO_EM: agoraLocal() })`; nada em `ped_orc_itens_v4`, `vidros`, `perfis`.
  - `traduzirDocumento`: `TIPO_PRODUTO === 'Produto pronto'` com linha em `linhas.pp` do mesmo ITEM → `{ frente: 'Produto pronto', qtd, largura: L, altura: A, profundidade: P, soldas: 0, furos: { lista: [], lados: [], referenciaInvertida: false }, acessorios: [], detalhes: detalhesVazios(), obs, pp: ppParaTela(linha) }` (+ `valor`, `valorBase`, `historico`, `descricao`, `origem` como as outras frentes); sem a linha → travado com o motivo `'produto pronto sem a composição gravada'`. Linhas de `linhas.pp` cujo item da lista não é `'Produto pronto'` são ignoradas.
  - `impressaoDigital(linhas, tipo)`: acrescenta `'pp'` à lista de tabelas SÓ quando `linhas.pp` tem linhas (documentos sem produto pronto mantêm a mesma impressão de antes). `carimboItens` NÃO muda (decisão do plano: o carimbo protege os desenhos das portas contra edição no VB; a linha da lista já entra nele).
  - `rotas/peso_itens.js`: `'Produto pronto'` sem cálculo de peso, igual a Serralheria/Avulso.
  - `bancoPedOrc`: `TABELA.web_pp_itens = 'ppItens'` e `estado.ppItens = []` (as regras genéricas de INSERT/SELECT/DELETE passam a servir a tabela).

- [ ] **Step 1: Write the failing test**

```js
// test/pp_ped_orc.test.js
const { bancoPedOrc, prepararPedOrc } = require('./apoio/bancoPedOrc');
const { semearEspelho } = require('./apoio/ppEspelho');
const PP = { modeloId: 3, versao: 2, respostas: { led: '3000k', tem_touch: true }, cores: { cor_perfil: 'Preto' }, ajustes: [], extras: [] };
const itemPP = (extra = {}) => ({ frente: 'Produto pronto', qtd: 2, largura: 800, altura: 600, profundidade: 0, detalhes: {}, acessorios: [], historico: '', obs: 'parede da sala', valorTela: 544.18, pp: PP, ...extra });
const doc = (tipo, itens, extra = {}) => ({ modo: 'novo', tipo, clienteCodigo: 7, dataEntrega: '2026-12-20', situacao: 'Em Produção', financeiro: 'A Receber', descontoPct: 0, itens, ...extra });
const banco = () => { const b = bancoPedOrc(); semearEspelho(b); return b; };

test('salvar pedido: linha da lista com a frase e a fotografia em web_pp_itens; nada em itens_v4, vidros, perfis', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Pedido', [itemPP()]));
  assert.equal(r.status, 200);
  const l = b.listaItens[0];
  assert.deepEqual([l.TIPO_PRODUTO, l.PRODUTO, l.QTD, l.UNITARIO, l.TOTAL], ['Produto pronto', 'Espelho iluminado', 2, 544.18, 1088.36]);
  assert.equal(l.DESCRICAO, 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V');
  const pp = b.ppItens[0];
  assert.deepEqual([pp.TIPO, pp.ITEM, pp.MODELO_VERSAO, pp.TEM_PERFIL, pp.TEM_VIDRO], ['Pedido', 1, 2, 1, 1]);
  assert.equal(JSON.parse(pp.DADOS).componentes.length, 5);
  assert.deepEqual([b.itensV4.length, b.vidros.length, b.perfis.length], [0, 0, 0]);
});

test('reabrir: item com componentes e valor gravados, nunca o percentual', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const texto = await (await chamar('/ped_orc/Orçamento/1')).text();
  const it = JSON.parse(texto).itens[0];
  assert.deepEqual([it.frente, it.valor, it.largura, it.altura, it.pp.versao, it.pp.componentes.length], ['Produto pronto', 544.18, 800, 600, 2, 5]);
  assert.doesNotMatch(texto, /percentual/);
});

test('atualizar com o item intacto copia a fotografia; excluir apaga', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const dados = b.ppItens[0].DADOS;
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [{ ...aberto.itens[0], valorTela: aberto.itens[0].valor }], { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
  assert.equal(r.status, 200);
  assert.deepEqual(b.ppItens.map(x => [x.NUMERO, x.ITEM, x.DADOS === dados]), [[1, 1, true]]);
  assert.equal((await chamar('/ped_orc/Orçamento/1', 'DELETE')).status, 200);
  assert.equal(b.ppItens.length, 0);
});

test('item novo/editado com o modelo em outra versão: 409 pedindo recalcular, nada gravado', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ pp: { ...PP, versao: 1 } })]));
  assert.equal(r.status, 409);
  const j = await r.json();
  assert.equal(j.erro, 'modelo_mudou');
  assert.match(j.error, /Recalcular valor/);
  assert.deepEqual([b.pedOrc.length, b.ppItens.length], [0, 0]);
});

test('valor da tela diferente do calculado: grava o da tela e avisa (como as outras frentes)', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const j = await (await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ valorTela: 500 })]))).json();
  assert.deepEqual(j.avisos.precoDivergente.map(d => [d.item, d.valorTela, d.valorCalculado]), [[1, 500, 544.18]]);
  assert.equal(b.listaItens[0].UNITARIO, 500);
});

test('produto zerado depois: o intacto mantém o valor; editado bloqueia citando o componente', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  b.produtos.find(p => p.MODELO === 'Touch').VALOR_FIXO = 0;
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const base = { modo: 'atualizar', numero: 1, impressao: aberto.impressao };
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [{ ...aberto.itens[0], valorTela: aberto.itens[0].valor }], base))).status, 200);
  assert.equal(b.listaItens[0].UNITARIO, 544.18);
  const de = await (await chamar('/ped_orc/Orçamento/1')).json();
  const editado = { ...de.itens[0], origem: { item: 1, estado: 'editado' }, valorTela: 544.18 };
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [editado], { ...base, impressao: de.impressao }));
  assert.equal(r.status, 422);
  assert.match((await r.json()).error, /Componente "Touch"/);
});

test('peso: produto pronto fica sem cálculo, como avulso', async t => { /* POST /peso/itens com [{ frente: 'Produto pronto', qtd: 1 }] devolve o mesmo motivo do Avulso e total não parcial */ });
```

```js
// acréscimos em test/leitura_vb.test.js
test('produto pronto: traduz com a fotografia; sem a linha vira travado; linha órfã ignorada', () => {
  const dados = JSON.stringify({ esquema: 1, respostas: {}, cores: {}, ajustes: [], extras: [], componentes: [{ id: 'fonte' }], frase: 'F', percentual: 20 });
  const base = { cab: { TIPO: 'Orçamento', NUMERO: 1 }, itensV4: [], complementos: [], furacao: [], serralheria: [], serralheriaComp: [] };
  const pp = { ITEM: 1, MODELO_ID: 3, MODELO_VERSAO: 2, MODELO_NOME: 'Espelho iluminado', DADOS: dados };
  const lista = [{ ITEM: 1, TIPO_PRODUTO: 'Produto pronto', QTD: 2, UNITARIO: 544.18, DESCRICAO: 'F', PORCENTAGEM: '', OBSERVACAO: '' }];
  const ok = traduzirDocumento({ ...base, lista, pp: [pp] }).itens[0];
  assert.deepEqual([ok.frente, ok.pp.modeloId, ok.travado], ['Produto pronto', 3, undefined]);
  assert.doesNotMatch(JSON.stringify(ok), /percentual/);
  assert.match(traduzirDocumento({ ...base, lista, pp: [] }).itens[0].motivo, /sem a composição gravada/);
  const porta = traduzirDocumento({ ...base, lista: [{ ITEM: 1, TIPO_PRODUTO: 'Serviço', QTD: 1, UNITARIO: 10 }], itensV4: [{ ITEM_PEDIDO: 1, ITEM: 1, QTD: 1, PERFIL: 'Corte' }], pp: [pp] }).itens[0];
  assert.equal(porta.frente, 'Avulso');   // linha órfã de web_pp_itens não muda o item do VB
});

test('impressão digital: documento sem produto pronto não muda; com produto pronto muda com a fotografia; carimbo ignora web_pp_itens', () => {
  const a = { cab: { NUMERO: 1 }, lista: [{ id: 1, ITEM: 1 }], itensV4: [], complementos: [], furacao: [], serralheria: [], serralheriaComp: [] };
  assert.equal(impressaoDigital({ ...a, pp: [] }, 'Orçamento'), impressaoDigital(a, 'Orçamento'));
  assert.notEqual(impressaoDigital({ ...a, pp: [{ id: 2, ITEM: 1, DADOS: 'x' }] }, 'Orçamento'), impressaoDigital({ ...a, pp: [{ id: 2, ITEM: 1, DADOS: 'y' }] }, 'Orçamento'));
  assert.equal(carimboItens({ ...a, pp: [{ id: 2, ITEM: 1, DADOS: 'x' }] }), carimboItens(a));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/pp_ped_orc.test.js test/leitura_vb.test.js`
Expected: FAIL

- [ ] **Step 3: Implement**

Antes de codar, confira no banco de leitura (`db_leitura.env`, usuário só SELECT; ver memória "Banco de leitura") o tamanho de `ped_orc_lista_itens.PRODUTO` e `DESCRICAO`: o nome do modelo (até 80) e a frase (até 500) precisam caber; se não couberem, corte com `corta()` no tamanho real e registre em `docs/regras/produtos-prontos.md` (Task 12).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/pp_ped_orc.test.js test/leitura_vb.test.js test/ped_orc_salvar.test.js test/ped_orc_abrir.test.js test/ped_orc_cancelar_excluir.test.js test/peso_itens_rotas.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add rotas/ped_orc.js calculo/leitura_vb.js rotas/peso_itens.js test/apoio/bancoPedOrc.js test/pp_ped_orc.test.js test/leitura_vb.test.js
git commit -m "feat(produtos prontos): gravar, reabrir, regravar e excluir com web_pp_itens"
```

---

### Task 8: Copiar, renumerar e transformar em pedido (fotografia copiada)

**Files:**
- Modify: `rotas/ped_orc.js` (`remontarConversao` :601-623, rota `virar_pedido` :794-825, ramo de `prepararItem`/`gravarItem` com `ppGravado`)
- Modify: `calculo/orcamento_pedido.js` (`itemParaGravar`)
- Test: `test/pp_copia.test.js`

**Interfaces:**
- Consumes: Task 7 (`COPIA_TABELAS` com `'pp'`, `linhas.pp`, parâmetro `doServidor` de `prepararItem`).
- Produces:
  - `itemParaGravar(it)` passa `pp: it.pp` (sem mudar nada das outras frentes).
  - `ppGravadoDe(linhas, item) -> linha de web_pp_itens | null` (função do módulo em `rotas/ped_orc.js`).
  - `remontarConversao` e `virar_pedido` põem `ppGravado = ppGravadoDe(linhasDaOrigem, itemDeOrigem)` nos itens de produto pronto que eles montam.
  - `prepararItem(..., { doServidor: true })` com `item.ppGravado`: NÃO lê o modelo nem recalcula; `linha.produto = MODELO_NOME`, `linha.descricao = DADOS.frase`, `valor = valorTela` (ou `arred2(DADOS.unitarioBase × fatorHistorico(historico))` sem valor de tela), divergência contra `arred2(DADOS.unitarioBase × fatorHistorico(historico))`.
  - `gravarItem` com `ppGravado`: insere a mesma linha (MODELO_ID/VERSAO/NOME, TEM_PERFIL/VIDRO, DADOS) com o TIPO/NUMERO/ITEM novos.
  - Decisão do plano (diferente das outras frentes, que regeneram os itens): transformar em pedido COPIA a fotografia do orçamento, porque a composição combinada com o cliente não pode mudar porque o modelo mudou.

- [ ] **Step 1: Write the failing test**

```js
// test/pp_copia.test.js  (mesmos auxiliares de test/pp_ped_orc.test.js: banco(), itemPP(), doc(), PP)
const porta = { frente: 'Avulso', qtd: 1, altura: 0, largura: 0, detalhes: { categoria: 'Serviço', avProduto: 'Serviço corte' }, acessorios: [], historico: '', obs: '', valorTela: 25 };

test('remover o item 1 renumera: a fotografia do produto pronto passa a ser o item 1', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [porta, itemPP()]));
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const dados = b.ppItens[0].DADOS;
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [{ ...aberto.itens[1], valorTela: aberto.itens[1].valor }], { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
  assert.equal(r.status, 200);
  assert.deepEqual(b.ppItens.map(x => [x.ITEM, x.DADOS === dados]), [[1, true]]);
});

test('só % e "salvar como novo" a partir do aberto levam a mesma fotografia', async t => { /* so_pct: lista UNITARIO = arred2(544.18 × 1.1) com historico '+10', DADOS igual;
  modo novo com origemDocumento: o documento 2 tem a sua linha em web_pp_itens com DADOS igual */ });

test('transformar em pedido copia a fotografia mesmo com o modelo já mudado', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  Object.assign(b.ppModelos[0], { versao: 3, percentual: '50.00' });
  const r = await chamar('/ped_orc/orcamentos/1/virar_pedido', 'POST', { dataPronto: '2026-12-20' });
  assert.equal(r.status, 200);
  const [orc, ped] = ['Orçamento', 'Pedido'].map(tp => b.ppItens.find(x => x.TIPO === tp));
  assert.deepEqual([ped.MODELO_VERSAO, ped.DADOS === orc.DADOS], [2, true]);
  assert.equal(b.listaItens.find(l => l.TIPO === 'Pedido').UNITARIO, 544.18);
});

test('conversão pela tela (tipo trocado, item intacto) também copia', async t => { /* corpo com conversaoDe { item: 1, estado: 'intacto' } e origemConversao; resultado igual ao teste anterior */ });

test('ppGravado vindo do cliente é ignorado: o item é recalculado', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  const falso = { MODELO_ID: 3, MODELO_VERSAO: 2, MODELO_NOME: 'X', TEM_PERFIL: 0, TEM_VIDRO: 0, DADOS: '{"frase":"HACK","componentes":[]}' };
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ ppGravado: falso })]));
  assert.equal(JSON.parse(b.ppItens[0].DADOS).componentes.length, 5);
  assert.notEqual(b.listaItens[0].DESCRICAO, 'HACK');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/pp_copia.test.js`
Expected: FAIL (conversão recalcula e grava a versão 3)

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/pp_copia.test.js test/virar_pedido.test.js test/orcamento_virar_pedido.test.js test/ped_orc_web_reabrir.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add rotas/ped_orc.js calculo/orcamento_pedido.js test/pp_copia.test.js
git commit -m "feat(produtos prontos): copia, renumeracao e transformar em pedido levam a fotografia"
```

---

### Task 9: PDF — frase no pedido/orçamento e componentes na Guia de Produção

**Files:**
- Modify: `pdf/carregar_ped_orc.js:17-38`
- Modify: `pdf/ped_orc.js` (`descricaoItem` :102, `desenharPedOrc` :470-482)
- Modify: `index.js:945-960` (`/dados_pdf` passa `pp`)
- Modify: `test/pdf_carregar_ped_orc.test.js:43` (lista de chaves)
- Test: `test/pp_pdf.test.js`

**Interfaces:**
- Consumes: forma de `DADOS` (Task 3: `componentes[]` com `nome, produto, acabamento, cor, quantidade, comprimento, largura, espessura, removido, acrescentado`).
- Produces:
  - `carregarCorpoPedOrc` lê junto (mesmo `Promise.all`) `SELECT ITEM, DADOS FROM web_pp_itens WHERE NUMERO = ? AND TIPO = ?` e devolve `pp` (linhas cruas). Falha derruba o PDF como as demais leituras (não como os desenhos).
  - `desenharPedOrc(doc, dados)` aceita `dados.pp` e monta `g.pp[ITEM] = DADOS lido (JSON.parse protegido; ilegível = null)`.
  - `descricaoItem('Produto pronto', { descricao, pp, producao })`: sempre a frase (`textoVB(descricao)`, negrito); só com `producao` e `pp`: linha em branco, `'Componentes (por produto):'` sublinhado e uma linha normal por componente não removido: `<quantidade> - <nome>: <produto>[ <acabamento>][ | Cor: <cor>][ | <comprimento> x <largura> x <espessura> mm, só as medidas > 0][ (acrescentado)]`. Nunca valor. As outras frentes não mudam.
  - Portal (`rotas/portal_documentos.js`) não muda: o PDF do cliente usa só `DESCRICAO`.

- [ ] **Step 1: Write the failing test**

```js
// test/pp_pdf.test.js
const pdf = require('../pdf/ped_orc');
const COMP = [
  { id: 'perfil', nome: 'Perfil do quadro', produto: 'Perfil Espelho', acabamento: 'Anodizado', cor: 'Preto', quantidade: 1, comprimento: 2800, largura: 0, espessura: 0, valor: 184.8 },
  { id: 'espelho', nome: 'Espelho', produto: 'Espelho 4mm', acabamento: '', cor: '', quantidade: 1, comprimento: 780, largura: 580, espessura: 4, valor: 108.58 },
  { id: 'touch', nome: 'Touch', produto: 'Touch', quantidade: 1, removido: true, valor: null },
  { id: 'x1', nome: 'Touch', produto: 'Touch', quantidade: 1, acrescentado: true, valor: 54 }];
const FRASE = 'Espelho iluminado 800 x 600 mm com LED 3000K e fonte 24V';
const textos = L => L.map(l => l.texto);

test('pedido/orçamento: só a frase', () => {
  assert.deepEqual(textos(pdf.descricaoItem('Produto pronto', { descricao: FRASE, pp: { componentes: COMP }, producao: false })), [FRASE]);
});

test('Guia de Produção: componentes com medidas, sem removidos e sem preço', () => {
  const t = textos(pdf.descricaoItem('Produto pronto', { descricao: FRASE, pp: { componentes: COMP }, producao: true }));
  assert.ok(t.includes('1 - Perfil do quadro: Perfil Espelho Anodizado | Cor: Preto | 2800 mm'));
  assert.ok(t.includes('1 - Espelho: Espelho 4mm | 780 x 580 x 4 mm'));
  assert.ok(t.includes('1 - Touch: Touch (acrescentado)'));
  assert.equal(t.filter(x => /Touch/.test(x)).length, 1);
  assert.doesNotMatch(t.join('|'), /R\$|184|108,58|54,00/);
});

test('desenharPedOrc liga a linha da lista à fotografia pelo ITEM; DADOS ilegível não derruba', () => { /* desenha com
  itens [{ ITEM: 1, TIPO_PRODUTO: 'Produto pronto', DESCRICAO: FRASE, QTD: 2 }], pp [{ ITEM: 1, DADOS: JSON.stringify({ componentes: COMP }) }],
  { producao: true } -> textos contêm 'Componentes (por produto):'; com DADOS '{x' -> contém só a frase; sem producao -> nenhum nome de componente */ });

test('carregarCorpoPedOrc devolve pp; /dados_pdf passa pp ao desenho', () => { /* pool falso com [/FROM web_pp_itens/, [{ ITEM: 1, DADOS: '{}' }]];
  e leitura estática de index.js: o objeto passado a desenharPedOrc contém "pp" */ });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/pp_pdf.test.js test/pdf_carregar_ped_orc.test.js`
Expected: FAIL

- [ ] **Step 3: Implement** (e acrescente `'pp'` à lista de chaves esperada em `test/pdf_carregar_ped_orc.test.js:43`)

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/pp_pdf.test.js test/pdf_carregar_ped_orc.test.js test/pdf_ped_orc.test.js test/pdf_desenhos.test.js test/portal_documentos_rotas.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add pdf/carregar_ped_orc.js pdf/ped_orc.js index.js test/pp_pdf.test.js test/pdf_carregar_ped_orc.test.js
git commit -m "feat(produtos prontos): frase no PDF e componentes na Guia de Producao"
```

---

### Task 10: Etapas de produção e corte automático

**Files:**
- Modify: `calculo/etapas_producao.js` (`classificarItens` :38, `serralheriaSemPortas` :52, `aplicabilidade` :61, `corteAutomaticoAplica` :69)
- Modify: `rotas/etapas_banco.js` (`itensDosPedidos` :32, `reavaliarEtapaCorte` :99)
- Modify: `test/apoio/bancoEtapas.js` (`regrasItens` :27)
- Modify: `test/etapas_calculo.test.js:29-30` (objetos com as chaves novas zeradas)
- Modify: `docs/regras/etapas-producao.md`
- Test: `test/pp_etapas.test.js`

**Interfaces:**
- Consumes: colunas `TEM_PERFIL`/`TEM_VIDRO` de `web_pp_itens` (Task 4/7).
- Produces:
  - `classificarItens(lista, itensSerralheria, prontos = [])` → acrescenta `qtdProntos`, `qtdProntosPerfil`, `qtdProntosVidro`. Item da lista com `TIPO_PRODUTO` normalizado `'produto pronto'` conta em `qtdProntos` (antes caía em `qtdDesconhecidos`); os flags vêm da linha de `prontos` do MESMO `ITEM`; linha de `prontos` cujo item não é produto pronto é ignorada.
  - `serralheriaSemPortas` exige também `!(it.qtdProntos > 0)`.
  - `aplicabilidade`: `perfil` += `it.qtdProntosPerfil > 0`; `vidro` = `!soSerr && (tem(vidro) || it.qtdProntosVidro > 0)`; `montagem` inalterado (produto pronto conta como montagem).
  - `corteAutomaticoAplica(grupo, itens)`: `false` quando `itens && itens.qtdProntos > 0` (perfil e vidro); senão como hoje.
  - `itensDosPedidos(db, numeros)`: três leituras juntas (`Promise.all`): as duas de hoje + `SELECT NUMERO, ITEM, TEM_PERFIL, TEM_VIDRO FROM web_pp_itens WHERE TIPO = 'Pedido' AND NUMERO IN (...)`.
  - `reavaliarEtapaCorte`: lê `itensDosPedidos` para os dois grupos (hoje só para perfil).
  - `regrasItens(estado)` do banco simulado responde também à leitura de `web_pp_itens` a partir de `estado.pp` (`[]` quando ausente).

- [ ] **Step 1: Write the failing test**

```js
// test/pp_etapas.test.js
const E = require('../calculo/etapas_producao');
const lista = tipos => tipos.map((t, i) => ({ ITEM: i + 1, TIPO_PRODUTO: t }));
const sem = { qtdPecas: 0, qtdPendencias: 0 };

test('produto pronto: perfil/vidro pelos papéis da fotografia, montagem sempre', () => {
  const comTudo = E.classificarItens(lista(['Produto pronto']), [], [{ ITEM: 1, TEM_PERFIL: 1, TEM_VIDRO: 1 }]);
  assert.deepEqual([comTudo.qtdProntos, comTudo.qtdProntosPerfil, comTudo.qtdProntosVidro, comTudo.qtdDesconhecidos], [1, 1, 1, 0]);
  assert.deepEqual(E.aplicabilidade({ perfil: sem, vidro: sem, itens: comTudo }), { perfil: true, vidro: true, montagem: true });
  const soEletrico = E.classificarItens(lista(['Produto pronto']), [], [{ ITEM: 1, TEM_PERFIL: 0, TEM_VIDRO: 0 }]);
  assert.deepEqual(E.aplicabilidade({ perfil: sem, vidro: sem, itens: soEletrico }), { perfil: false, vidro: false, montagem: true });
  const serrMaisPronto = E.classificarItens(lista(['Metalons', 'Produto pronto']), [], [{ ITEM: 2, TEM_PERFIL: 0, TEM_VIDRO: 1 }]);
  assert.deepEqual(E.aplicabilidade({ perfil: sem, vidro: sem, itens: serrMaisPronto }), { perfil: true, vidro: true, montagem: true });
});

test('linha órfã não conta: fotografia de item que não é produto pronto é ignorada', () => {
  const r = E.classificarItens(lista(['Porta de giro']), [], [{ ITEM: 1, TEM_PERFIL: 1, TEM_VIDRO: 1 }]);
  assert.deepEqual([r.qtdProntos, r.qtdProntosPerfil, r.qtdProntosVidro, r.qtdPortas], [0, 0, 0, 1]);
});

test('corte automático não marca perfil nem vidro em pedido com produto pronto', () => {
  assert.equal(E.corteAutomaticoAplica('vidro', { qtdSerralheria: 0, qtdProntos: 1 }), false);
  assert.equal(E.corteAutomaticoAplica('perfil', { qtdSerralheria: 0, qtdProntos: 1 }), false);
  assert.equal(E.corteAutomaticoAplica('vidro', { qtdSerralheria: 3, qtdProntos: 0 }), true);
});

test('pedido misto (porta + produto pronto): corte de vidro completo NÃO marca "Vidro cortado"', async t => {
  /* mesmo roteiro do teste de vidro de test/etapas_corte.test.js (bancoVidros + regrasEtapas + corte conferido com todas as peças),
     acrescentando b.regras.unshift(...regrasItens({ lista: [{ NUMERO: 100, TIPO: 'Pedido', ITEM: 1, TIPO_PRODUTO: 'Porta de giro' },
     { NUMERO: 100, TIPO: 'Pedido', ITEM: 2, TIPO_PRODUTO: 'Produto pronto' }], serralheria: [], pp: [{ NUMERO: 100, TIPO: 'Pedido', ITEM: 2, TEM_PERFIL: 0, TEM_VIDRO: 1 }] }));
     assert: etapa vidro_cortado === undefined depois da confirmação (sem o produto pronto o mesmo roteiro marca OK) */
});

test('fila: pedido com produto pronto só elétrico mostra Perfil/Vidro N/A e Montadas pendente', async t => { /* GET /etapas/fila com bancoEtapas */ });
```

Atualize `test/etapas_calculo.test.js:29-30` acrescentando `qtdProntos: 0, qtdProntosPerfil: 0, qtdProntosVidro: 0` aos objetos esperados.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/pp_etapas.test.js test/etapas_calculo.test.js`
Expected: FAIL

- [ ] **Step 3: Implement** (e uma subseção "Produto pronto" em `docs/regras/etapas-producao.md`)

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/pp_etapas.test.js test/etapas_calculo.test.js test/etapas_corte.test.js test/etapas_rotas.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add calculo/etapas_producao.js rotas/etapas_banco.js test/apoio/bancoEtapas.js test/etapas_calculo.test.js test/pp_etapas.test.js docs/regras/etapas-producao.md
git commit -m "feat(produtos prontos): etapas de producao e corte automatico"
```

---

### Task 11: Tela de cadastro de modelos

**Files:**
- Create: `produtos_prontos.html`, `produtos_prontos.js`, `produtos_prontos.css`
- Modify: `layout.js` (MENU após `pesos.html` :65; `PAGINAS` após `'pesos.html'` :122)
- Test: `test/produtos_prontos_tela.test.js`

**Interfaces:**
- Consumes: rotas da Task 5; `PPFormula`/`PPDefinicao` no navegador (`<script src="calculo/pp_formula.js?v=...">` e `calculo/pp_definicao.js`).
- Produces:
  - Menu `{ href: 'produtos_prontos.html', texto: 'Produtos prontos', icone: 'produtos', sub: true }` (subitem de Produtos) e `'produtos_prontos.html': ['produtos_prontos.gerir']`.
  - `produtos_prontos.js` exporta no Node (`module.exports` quando existir, como `regras.js`): `idDoNome(nome: string, existentes: string[]) -> string` (minúsculas sem acento, `_` no lugar de espaço, começa com letra, até 30, sufixo `_2`, `_3`… se repetir), `componenteNovo(nome, existentes) -> componente` (atalho `unidade`, papel `ferragem`, origem `cadastro`), `aplicarAtalho(componente, atalho, folga) -> componente` (usa `PPDefinicao.formulasDoAtalho`), `linhasDoTeste(resposta) -> [{ nome, produto, quantidade, medidas, valor, removido }]`.
  - Tela (spec §7.8): lista de modelos (nome, ativo, versão, percentual) com Novo, Duplicar, Ativar/Inativar; edição com Nome, Percentual, Medidas (L, A, P com "usa"), Perguntas, Cores, Cálculos, Componentes (tabela com atalhos: unidade, largura, altura, perímetro, área, com folga; fórmulas editáveis; o id é gerado do nome e não se edita depois de salvo), Frase (com a lista dos campos `{...}`, `[codigo: ...]`, `[#id: ...]`); quadro "Testar" (L/A/P e respostas, chama `POST /produtos_prontos/testar`, mostra componentes, frase, soma, percentual e preço); Salvar (botão primário único) manda `versao` e trata 409 "alterado" com "Recarregar". Erros de `validarDefinicao` aparecem como lista antes de enviar; os do servidor também. Tabelas dentro de `.tabela-wrap` (cabeçalho fixo). Todo texto vindo do servidor por `textContent`.

- [ ] **Step 1: Write the failing test**

```js
// test/produtos_prontos_tela.test.js
test('produtos_prontos.html: CSP, tema.css por último, sem script nem estilo inline, scripts na ordem', () => {
  const h = ler('produtos_prontos.html');
  assert.match(h, /Content-Security-Policy/);
  assert.match(h, /connect-src 'self' https:\/\/elegance-server-backend.onrender\.com/);
  const folhas = [...h.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m => m[1]);
  assert.equal(folhas[folhas.length - 1], 'tema.css');
  assert.ok(folhas.includes('produtos_prontos.css'));
  assert.doesNotMatch(h, /<style[\s>]|\sstyle=|\son[a-z]+=/);
  assert.doesNotMatch(h, /<script(?![^>]*\bsrc=)[^>]*>/);
  const s = [...h.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
  assert.ok(s.indexOf('calculo/pp_formula.js') < s.indexOf('calculo/pp_definicao.js') && s.indexOf('calculo/pp_definicao.js') < s.indexOf('produtos_prontos.js'));
  for (const id of ['pp-lista', 'pp-editor', 'pp-componentes', 'pp-frase', 'pp-testar', 'btn-pp-salvar', 'toasts']) assert.ok(h.includes(`id="${id}"`), id);
  assert.match(h, /class="[^"]*\btabela-wrap\b/);
});

test('layout.js: subitem de Produtos e página com produtos_prontos.gerir', () => {
  const l = ler('layout.js');
  assert.equal((l.match(/'produtos_prontos\.html': \['produtos_prontos\.gerir'\]/g) || []).length, 1);
  assert.match(l, /href: 'produtos_prontos\.html', texto: 'Produtos prontos'[^}]*sub: true/);
  assert.ok(l.indexOf("href: 'produtos_prontos.html'") > l.indexOf("href: 'pesos.html'") && l.indexOf("href: 'produtos_prontos.html'") < l.indexOf("href: 'fornecedores.html'"));
});

test('produtos_prontos.js: compila, sem eval nem innerHTML com dado do servidor; funções puras', () => {
  const js = ler('produtos_prontos.js');
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(semComentarios(js), /eval\(|new Function|localStorage\.setItem/);
  const T = require('../produtos_prontos.js');
  assert.equal(T.idDoNome('Fita de LED', []), 'fita_de_led');
  assert.equal(T.idDoNome('Fita de LED', ['fita_de_led']), 'fita_de_led_2');
  assert.equal(T.idDoNome('3 Prateleiras', []), 'c_3_prateleiras');
  const c = T.aplicarAtalho(T.componenteNovo('Espelho', []), 'area', -20);
  assert.deepEqual([c.cobranca, c.formulas.comprimento, c.formulas.largura], ['m2', 'L-20', 'A-20']);
});
```

(`ler`, `semComentarios` e `vm` como em `test/regras_pagina.test.js`; o `require('../produtos_prontos.js')` precisa de `global.PPDefinicao = require('../calculo/pp_definicao')` antes.)

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/produtos_prontos_tela.test.js`
Expected: FAIL (arquivos inexistentes)

- [ ] **Step 3: Implement the page following `DESIGN.md`** (painéis, um primário por tela, `btn-mini` nas ações de linha, variáveis do tema; a página não tem olho dos resumos porque o quadro "Testar" é ferramenta de trabalho do cadastro, não indicador)

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/produtos_prontos_tela.test.js test/pesos_tela.test.js test/baixa_qr_login.test.js test/minhas_entregas_tela.test.js`
Expected: PASS

- [ ] **Step 5: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add produtos_prontos.html produtos_prontos.js produtos_prontos.css layout.js test/produtos_prontos_tela.test.js
git commit -m "feat(produtos prontos): tela de cadastro de modelos com Testar"
```

---

### Task 12: Frente "Produto pronto" na tela de orçamentos e documentação

**Files:**
- Create: `produto_pronto_tela.js`
- Modify: `orcamentos.html` (botões de frente :648-653; bloco do formulário; `<script>` :1014-1025; `aplicarVisibilidadeCampos` :1170-1214; `calcularPrecoAutomatico` :1684-1795; `coletarForm` :2543; `preencherForm` :2611; `limparForm` :2732; `adicionarItem` :2879; `BADGE_FRENTE` :2906; `medidasDoCard` :2919; `editarItem` :2975; `gravar` :3694-3703)
- Create: `docs/regras/produtos-prontos.md`
- Modify: `CLAUDE.md` (lista de funcionalidades, organização das pastas, seção 5 com resumo e link)
- Test: `test/pp_orcamento_tela.test.js`

**Interfaces:**
- Consumes: `GET /produtos_prontos/modelos?ativos=1`, `GET /produtos_prontos/modelos/:id`, `GET /produtos_prontos/produtos`, `POST /calcular_preco` (Task 6), `/catalogos` (acabamentos e cores de hoje), `RegrasTela`, item reaberto da Task 7 (`it.pp`).
- Produces (UMD `ProdutoProntoTela`):
  - `estadoInicial(modelo) -> Estado` `{ modeloId, versao, modeloNome, definicao, respostas (padrões), cores: {}, ajustes: [], extras: [], calculo: null, versaoSalva: null }`
  - `medidasPadrao(definicao) -> { L, A, P }`
  - `payloadCalculo(estado, { clienteCodigo, cliente, qtd, L, A, P }) -> object | null` (null com medida vazia)
  - `aplicarCalculo(estado, resposta) -> { estado, avisoVersao: string }` — `avisoVersao` não vazio quando `estado.versaoSalva` existe e difere de `resposta.versao`
  - `ajustar(estado, id, { acabamento?, quantidade? })`, `remover(estado, id)`, `restaurar(estado, id)`, `voltarRegra(estado, id)`, `acrescentar(estado, extra)`, `tirarExtra(estado, id)` — todas devolvem estado novo
  - `itemDaTela(estado, { qtd, valor, obs, L, A, P }) -> item` (`frente: 'Produto pronto'`, `largura: L`, `altura: A`, `profundidade: P`, `detalhes: {}`, `acessorios: []`, `descricao: calculo.frase`, `pp: { modeloId, versao: calculo.versao, modeloNome, respostas, cores, ajustes, extras, componentes, frase }`)
  - `entradaParaGravar(pp) -> { modeloId, versao, respostas, cores, ajustes, extras }`
  - `estadoDoItem(item, modelo) -> Estado` (respostas gravadas; pergunta nova do modelo recebe o padrão; `versaoSalva = item.pp.versao`; `calculo` = componentes/frase gravados)
  - `linhasDaTabela(estado, { verValores }) -> [{ id, nome, produto, qtdTexto, medidasTexto, valorTexto, removido, ajustado, acrescentado }]`
  - `medidasDoCard(item) -> string` (`'800 × 600 mm'` ou `'800 × 600 × 350 mm'`)
  - `ligar({ api, raiz, verValores, aoMudar }) -> { abrirModelo(id), preencher(item), coletar(base), limpar(), estado() }` — a parte de DOM; `aoMudar` chama `calcularPrecoAutomatico`.

Integração em `orcamentos.html` (spec §7.4):
- Botão `<button class="frente-btn" data-frente="Produto pronto">🧩 Produto pronto</button>` e bloco `.secao-pp` (`#pp-modelo`, `#pp-l`, `#pp-a`, `#pp-p` com `data-inteiro` e o mínimo/máximo ao lado, `#pp-perguntas`, `#pp-cores`, `#pp-componentes` dentro de `.tabela-wrap`, `#pp-extras` + `#btn-pp-extra`, `#pp-aviso-versao`). Preços dos componentes com `data-perm="valores.ver"`.
- `aplicarVisibilidadeCampos`: `ehPP = frenteAtual === 'Produto pronto'`; `ehPorta = !ehSerr && !ehAvulso && !ehPP`; `.secao-pp` só no produto pronto. Todo teste "é porta?" escrito como `frenteAtual !== 'Serralheria' && frenteAtual !== 'Avulso'` (ex.: `coletarForm` :2547, `adicionarItem` :2879) passa a excluir também `'Produto pronto'`.
- `calcularPrecoAutomatico`: ramo do produto pronto usa `payloadCalculo`; resposta `d.componentes` → `aplicarCalculo` + tabela + aviso de versão; o resto (sequência `seqPreco`, pendência, auditoria, `conferirRecalculoEdicao`) igual.
- `coletarForm`/`preencherForm`/`limparForm`: ramo do produto pronto via `ligar(...)`. Item salvo reaberto: o campo mostra o valor gravado e a tabela os componentes gravados; nada recalcula até mexer ou "Recalcular valor" (mesmo `edicaoPreco.manter`).
- Lista: `BADGE_FRENTE['Produto pronto'] = 'bf-avulso'`; `medidasDoCard` usa `ProdutoProntoTela.medidasDoCard`.
- `gravar`: `...(it.frente === 'Produto pronto' ? { pp: ProdutoProntoTela.entradaParaGravar(it.pp) } : {})`. Resposta 409 `erro: 'modelo_mudou'` mostra a mensagem do servidor (já mostrada por `mostrarMsgSalvar`).
- O select de modelos lista os ativos; ao editar item de modelo inativo, ele aparece como opção "(inativo)".

- [ ] **Step 1: Write the failing test**

```js
// test/pp_orcamento_tela.test.js
const T = require('../produto_pronto_tela.js');
const { MODELO_ESPELHO } = require('./apoio/ppEspelho');
const RESPOSTA = { unitario: 544.18, total: 544.18, versao: 2, modeloNome: 'Espelho iluminado', frase: 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V',
  componentes: [{ id: 'fonte', nome: 'Fonte', produto: 'Fonte 24V', quantidade: 1, comprimento: 0, largura: 0, espessura: 0, valor: 96 }] };

test('estado inicial com os padrões e payload do cálculo', () => {
  const e = T.estadoInicial(MODELO_ESPELHO);
  assert.deepEqual(e.respostas, { led: '3000k', tem_touch: true });
  assert.deepEqual(T.medidasPadrao(MODELO_ESPELHO.definicao), { L: 800, A: 600, P: 0 });
  const p = T.payloadCalculo(e, { clienteCodigo: '7', cliente: 'CLIENTE TESTE', qtd: 2, L: 800, A: 600, P: 0 });
  assert.deepEqual([p.frente, p.largura, p.altura, p.qtd, p.pp.modeloId, p.percentuais], ['Produto pronto', 800, 600, 2, 3, '']);
  assert.equal(T.payloadCalculo(e, { clienteCodigo: '7', qtd: 1, L: '', A: 600, P: 0 }), null);
});

test('ajustes: remover/restaurar, quantidade marca ajustado, voltar à regra', () => {
  let e = T.estadoInicial(MODELO_ESPELHO);
  e = T.remover(e, 'touch'); assert.deepEqual(e.ajustes, [{ id: 'touch', removido: true }]);
  e = T.restaurar(e, 'touch'); assert.deepEqual(e.ajustes, []);
  e = T.ajustar(e, 'fonte', { quantidade: 2 }); assert.deepEqual(e.ajustes, [{ id: 'fonte', quantidade: 2 }]);
  e = T.voltarRegra(e, 'fonte'); assert.deepEqual(e.ajustes, []);
});

test('item da tela, entrada para gravar e reabertura com aviso de versão', () => {
  const { estado } = T.aplicarCalculo(T.estadoInicial(MODELO_ESPELHO), RESPOSTA);
  const it = T.itemDaTela(estado, { qtd: 2, valor: 544.18, obs: 'sala', L: 800, A: 600, P: 0 });
  assert.deepEqual([it.frente, it.largura, it.altura, it.descricao, it.pp.versao], ['Produto pronto', 800, 600, RESPOSTA.frase, 2]);
  assert.deepEqual(Object.keys(T.entradaParaGravar(it.pp)).sort(), ['ajustes', 'cores', 'extras', 'modeloId', 'respostas', 'versao']);
  const reaberto = T.estadoDoItem(it, { ...MODELO_ESPELHO, versao: 3 });
  assert.equal(reaberto.versaoSalva, 2);
  assert.match(T.aplicarCalculo(reaberto, { ...RESPOSTA, versao: 3 }).avisoVersao, /versão 2.*3/);
  assert.equal(T.medidasDoCard(it), '800 × 600 mm');
});

test('orcamentos.html: frente nova ligada nos pontos certos', () => {
  const h = ler('orcamentos.html');
  assert.match(h, /data-frente="Produto pronto"/);
  assert.ok(h.indexOf('<script src="produto_pronto_tela.js') > 0);
  for (const id of ['pp-modelo', 'pp-l', 'pp-a', 'pp-p', 'pp-perguntas', 'pp-cores', 'pp-componentes', 'pp-extras', 'pp-aviso-versao']) assert.ok(h.includes(`id="${id}"`), id);
  assert.match(h, /ProdutoProntoTela\.entradaParaGravar\(it\.pp\)/);
  assert.match(h, /'Produto pronto': 'bf-avulso'/);
  assert.match(h, /ehPorta = !ehSerr && !ehAvulso && !ehPP/);
});

test('produto_pronto_tela.js compila e não usa eval', () => {
  const js = ler('produto_pronto_tela.js');
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(js, /eval\(|new Function/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/pp_orcamento_tela.test.js`
Expected: FAIL

- [ ] **Step 3: Implement `produto_pronto_tela.js` and the hooks in `orcamentos.html`**

- [ ] **Step 4: Write the docs**

`docs/regras/produtos-prontos.md`: o que é, tabelas, permissão, formato da definição, fórmulas (sintaxe e erros), preço (ordem das contas), versão do modelo e fotografia, cópia/transformar em pedido, PDF, etapas, decisões deste plano e "**Telas NÃO testadas em navegador real**". `CLAUDE.md`: um item em "O que o sistema faz", as linhas novas em "Organização das pastas" e um resumo na seção 5 com o link `> Regras completas: docs/regras/produtos-prontos.md`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `node --test test/pp_orcamento_tela.test.js test/regras_tela.test.js test/orcamento_materiais_tela.test.js`
Expected: PASS

- [ ] **Step 6: Run the whole suite and commit**

Run: `npm test` — Expected: PASS

```bash
git add produto_pronto_tela.js orcamentos.html test/pp_orcamento_tela.test.js docs/regras/produtos-prontos.md CLAUDE.md
git commit -m "feat(produtos prontos): frente Produto pronto no orcamento e documentacao"
```

---

## Self-review (feito)

- **Cobertura da spec:** §7.1 modelo → Tasks 2, 5, 11; §7.2 fórmulas e atalhos → Tasks 1, 2, 11; §7.3 preço, desconto, % só para quem gere, bloqueio por componente → Tasks 3, 6; §7.4 orçamento (trocar material pela escolha, acabamento, quantidade, remover/restaurar, acrescentar, medida fora bloqueia na tela e no servidor via Livro, ajustes "ajustado"/voltar à regra, reabrir sem recalcular e aviso de versão) → Tasks 3, 6, 7, 12; §7.5 gravação e "acompanha o item em tudo" → Tasks 4, 7, 8; §7.6 frase e PDF (inclusive portal, que usa a `DESCRICAO`) → Tasks 2, 3, 9; §7.7 Guia, etapas, corte → Tasks 9, 10; §7.8 tela, permissão, auditoria → Tasks 4, 5, 11; §10 preparação (tipo do componente, papel, três dimensões, posição reservada, id estável) → Tasks 2, 3.
- **Tipos e nomes:** `FRENTE_PP`, `lerModelo`/`lerModelos`, `calcularProdutoPronto`, `dadosParaGravar`, `ppParaTela`, `ppGravado`, colunas `TIPO/NUMERO/ITEM/MODELO_*/TEM_*/DADOS` e as chaves `qtdProntos*` são usados com os mesmos nomes em todas as tarefas.
- **Proporção:** código só nos testes e no esquema/fixture que a spec deixou ao construtor; corpos de função descritos por regras e assinaturas.
