# Biblioteca de acabamentos: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cadastrar a aparência de acabamentos e revestimentos (tom vindo da tabela `cores`) e fazer o 3D da apresentação usá-la.

**Architecture:** Um módulo puro `calculo/aparencia.js` (UMD) concentra tipos, validação, cor e composição, usado pelo servidor, pela tela e pelo 3D. A receita fica em `web_acabamentos`; o 3D recebe a biblioteca dentro da fotografia do formulário e, sem receita, desenha como hoje.

**Tech Stack:** Node/Express 4, mysql2, HTML/CSS/JS sem build, Three.js 0.149.0, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-03-biblioteca-acabamentos-design.md`

## Global Constraints

- Nenhuma tabela do VB é alterada nem gravada. `cores`, `acabamentos` e `revestimentos_permitidos` são só lidas.
- Tom: `cores.REF_SISTEMA`, ARGB de 8 dígitos ou RGB de 6; referência inválida mantém o que aparece hoje.
- **Nome sem receita nunca muda nada** no 3D.
- Nada é apagado: "Limpar aparência" desativa. Conflito de versão = 409, sem sobrescrever.
- Ler: `orcamentos.criar` ou `acabamentos.gerir`. Gravar: `acabamentos.gerir` (nova, área Produtos, começa só no Administrador, fora do Interno completo).
- Nenhum dinheiro em resposta, tela ou cena. Vidro sempre 4 mm. Altura antes da largura.
- Sem arquivo enviado pelo usuário e sem imagem externa. Telas novas: só `textContent`, sem `innerHTML`; visual por `DESIGN.md`/`tema.css`.
- Rotas só por `registro.rota`; commits na `main`, sem push (o dono confirma). Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Scripts alterados sobem `?v=202612040100` em todas as páginas que os carregam.

## Review Focus

1. Nome com acento, caixa ou espaço diferente entre o item, `cores` e a receita ("Onix " com espaço no fim): deve casar. (teste na Tarefa 1)
2. Cor do item fora da tabela, vazia ou com referência inválida: usa a cor da receita; sem ela, a cor de hoje; nunca preto por falta de dado. (Tarefa 1)
3. Biblioteca indisponível (Render ainda sem a rota, sem rede, 403): o 3D abre como hoje. (Tarefa 4)
4. Aparelho sem suporte ao realismo: espelho e metálico não podem ficar pretos. (Tarefa 4)
5. Receita desativada e cadastrada de novo: reaproveita a linha, sem erro de nome repetido. (Tarefa 2)

---

### Task 1: Módulo puro `calculo/aparencia.js`

**Files:**
- Create: `calculo/aparencia.js`
- Test: `test/aparencia.test.js`

**Interfaces:**
- Produces (UMD `Aparencia`):
  - `TIPOS`: lista ordenada `{id, rotulo, metal, rugosidade, opacidade, madeira?}`:

    | id | rótulo | metal | rugosidade | opacidade |
    |---|---|---|---|---|
    | `pintura-fosca` | Pintura fosca | 0.1 | 0.75 | 1 |
    | `pintura-brilhante` | Pintura brilhante | 0.15 | 0.22 | 1 |
    | `anodizado` | Anodizado | 0.65 | 0.42 | 1 |
    | `metalico` | Metálico / inox | 0.9 | 0.28 | 1 |
    | `espelho` | Espelho | 1 | 0.05 | 1 |
    | `vidro-transparente` | Vidro transparente | 0 | 0.05 | 0.35 |
    | `vidro-fume` | Vidro fumê ou colorido | 0 | 0.08 | 0.65 |
    | `acrilico` | Acrílico leitoso | 0 | 0.35 | 0.9 |
    | `madeira` | Madeira (`madeira: true`) | 0 | 0.55 | 1 |

  - `LISTAS = ['acabamento', 'revestimento']`
  - `chave(texto)`: sem acento, minúsculo, espaços reduzidos e aparados.
  - `hexDeRef(ref) -> '#rrggbb' | null`
  - `validar(entrada) -> {ok:true, receita:{lista,nome,tipo,cor,brilho,transparencia}} | {ok:false, erros:[texto]}`. `nome` aparado, 1 a 100; `cor` `#rrggbb` (grava minúscula) ou null; `brilho` inteiro 0–100 ou null; `transparencia` inteiro 0–95 ou null, forçada a null quando o tipo tem opacidade 1.
  - `material(receita, hexDaCor) -> {tipo, cor|null, metal, rugosidade, opacidade, madeira:boolean}`. `cor` = `hexDaCor || receita.cor || null`; `brilho` informado: `rugosidade = min(1, max(0.02, 1 - brilho/100))`; `transparencia` informada: `opacidade = 1 - transparencia/100`.
  - `criarBiblioteca({aparencias, cores}) -> { material(lista, nome, nomeCor) -> material | null }`. `cores`: `[{nome, hex, listavel}]`; nome repetido: vence a `listavel`. Entrada ausente ou malformada = biblioteca vazia.
  - `amostra(material, corPadrao) -> string` (valor de CSS `background` da esfera: gradientes; transparência por `rgba`; madeira com listras; sem imagem).

- [ ] **Step 1: Escrever os testes que falham** em `test/aparencia.test.js`:
  - `hexDeRef`: `'FFC62B2B'→'#c62b2b'`, `'B8860B'→'#b8860b'`, `''`, `null`, `'preto'`, `'FFF'` → `null`.
  - `validar`: aceita `{lista:'acabamento', nome:' Anodizado Preto ', tipo:'anodizado', cor:'#111111'}` (nome aparado, brilho e transparência null); recusa lista, tipo, cor (`'red'`), brilho 101, transparência 96 e nome vazio, um erro por campo; `pintura-fosca` com `transparencia:50` volta null.
  - `material`: cor do item vence a da receita; `brilho:100` dá rugosidade 0.02; `transparencia:40` em `vidro-fume` dá opacidade 0.6.
  - Biblioteca: receita `acabamento` "Pintura Sólida Alumínio" + cor `{nome:'Onix ', hex:'#464646'}` pedida como `' onix'` e acabamento `'PINTURA SOLIDA ALUMINIO'` → cor `#464646`; cor desconhecida → cor da receita ou `null` (nunca `#000000`); acabamento sem receita → `null`; `criarBiblioteca(undefined).material('acabamento','x','y')` → `null`.
  - `amostra`: contém a cor; `vidro-transparente` contém `rgba(`; nenhum `url(`.
- [ ] **Step 2:** `node --test test/aparencia.test.js` — Expected: FAIL (`Cannot find module`).
- [ ] **Step 3:** Implementar `calculo/aparencia.js`.
- [ ] **Step 4:** `node --test test/aparencia.test.js` — Expected: PASS.
- [ ] **Step 5:** Commit `feat(acabamentos): tipos de aparência, cor e composição`.

### Task 2: Tabela, permissão e rotas

**Files:**
- Create: `rotas/aparencias.js`, `test/apoio/bancoAparencias.js`, `test/aparencias_rotas.test.js`
- Modify: `seguranca/instalacao.js` (tabela e `acrescentarPermissoesAcabamentos`, como `web_ambientes`/`acrescentarPermissoesAmbientes`), `seguranca/permissoes.js` (catálogo, descrição, fora do perfil Interno completo), `index.js` (registro e chamada na subida), `test/permissoes.test.js` (88 → 89, com o comentário)

**Interfaces:**
- Consumes: `Aparencia.validar`, `hexDeRef`, `chave`; `calculo/cores.js` `tipoCorPermitido`; `rotas/transacao.js`.
- Produces:
  - Tabela `web_acabamentos`: `id`, `lista VARCHAR(12)`, `nome VARCHAR(100)`, `tipo VARCHAR(20)`, `cor CHAR(7) NULL`, `brilho TINYINT UNSIGNED NULL`, `transparencia TINYINT UNSIGNED NULL`, `ativo`, `versao`, `criado_em/por`, `alterado_em/por`, `UNIQUE (lista, nome)`.
  - Permissão `acabamentos.gerir` ("Cadastrar a aparência de acabamentos e revestimentos"); marcador `permissoes_acabamentos`.
  - `registrarAparencias({rota, pool})`:
    - `GET /aparencias` (ler) → `{aparencias:[receitas ativas], cores:[{nome, hex, listavel}]}`; cor sem referência válida fica de fora; `listavel` = `tipoCorPermitido(TIPO) !== null`.
    - `GET /aparencias/gestao` (gerir) → `{acabamentos:[{nome, classe, situacao, versao, receita|null}], revestimentos:[{nome, versao, receita|null}], cores}`. Acabamentos: os `Ativo` e os que têm receita ativa. Revestimentos: `DISTINCT REVESTIMENTO_PERMITIDO`. Sem linha: `versao: 0`; linha desativada: `receita: null` com a versão dela.
    - `PUT /aparencias` (gerir), corpo `{lista, nome, tipo, cor, brilho, transparencia, versao}` → `{versao}`; nome que não existe na lista de origem = 400; versão diferente = 409 `{erro:'alterado'}`; linha desativada com a versão certa é reativada.
    - `POST /aparencias/limpar` (gerir), corpo `{lista, nome, versao}` → `{versao}`; sem linha = 404.
  - Gravações em transação, linha travada com `FOR UPDATE`, auditoria `aparencia_salva`/`aparencia_limpa` com antes e depois.

- [ ] **Step 1: Testes que falham** (`test/aparencias_rotas.test.js`, no molde de `ambientes_rotas.test.js`):
  - salvar (versão 0) e ler: `{aparencias}` traz a receita; cores com `'FFC62B2B'→'#c62b2b'` e `listavel:false` para TIPO vazio.
  - Vendedor lê `/aparencias`, recebe 403 em gestão, PUT e limpar; Operador 403 em tudo; nada gravado.
  - nome inexistente e corpo inválido = 400 sem gravar.
  - versão velha = 409 e a linha não muda.
  - limpar some de `/aparencias`; salvar de novo com a versão devolvida pela gestão reativa a mesma linha (uma linha só no banco).
  - nenhum SQL escreve em `cores`, `acabamentos` ou `revestimentos_permitidos`; nenhuma resposta tem a chave `valor`.
  - permissão: só `Administrador` em `PERFIS_INICIAIS`; `acrescentarPermissoesAcabamentos` insere `acabamentos.gerir`.
- [ ] **Step 2:** `node --test test/aparencias_rotas.test.js` — Expected: FAIL.
- [ ] **Step 3:** Implementar tabela, permissão, rotas e registro.
- [ ] **Step 4:** `npm test` — Expected: só as 3 falhas já conhecidas (modo atendimento; selo "Entrega a agendar"; estoque_analises "janela inválida vira 90"). Ajustar outros testes que contem permissões ou tabelas.
- [ ] **Step 5:** Commit `feat(acabamentos): cadastro de aparência no servidor`.

### Task 3: Tela Produtos → Acabamentos

**Files:**
- Create: `acabamentos.html`, `acabamentos.js`, `acabamentos.css`, `test/acabamentos_tela.test.js`
- Modify: `layout.js` (`MENU` subitem de Produtos "Acabamentos"; `PAGINAS['acabamentos.html'] = ['acabamentos.gerir']`)

**Interfaces:**
- Consumes: rotas da Tarefa 2; `Aparencia.TIPOS`, `material`, `amostra`, `chave`.
- Produces (UMD `AcabamentosTela`, funções puras): `filtrar(linhas, texto, soSem) -> linhas`; `corpoSalvar(lista, linha, campos) -> corpo do PUT`; `camposDe(linha) -> {tipo, cor, brilho, transparencia}` (sem receita: tipo vazio, nulls).

Comportamento: duas abas (Acabamentos, Revestimentos) com busca e caixa "Só sem aparência"; tabela com cabeçalho fixo (amostra, nome, classe nos acabamentos, tipo ou "Sem aparência"); clicar abre o editor com tipo, cor própria (com opção "sem cor própria"), brilho, transparência (só nos tipos transparentes), esfera grande, lista "Ver com a cor" (só cores `listavel`; não é gravada), **Salvar** e **Limpar aparência**. Cor própria explica: "usada quando o item não tem cor". 409 avisa e recarrega a lista sem salvar por cima. CSP igual à de `produtos_prontos.html`, sem `cdn.jsdelivr.net`.

- [ ] **Step 1: Testes que falham:** `filtrar` ignora acento e caixa e respeita "só sem"; `corpoSalvar` leva `versao` da linha e `cor:null` com "sem cor própria"; HTML carrega `calculo/aparencia.js` antes de `acabamentos.js` e `tema.css` por último; JS sem `innerHTML` e sem dinheiro (`/R\$|preco|preço/i`); `layout.js` tem subitem e `PAGINAS`.
- [ ] **Step 2:** `node --test test/acabamentos_tela.test.js` — Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` — Expected: só as 3 falhas conhecidas.
- [ ] **Step 5:** Conferir no Edge sem janela com API simulada (harness no scratchpad): abrir, escolher tipo, ver a esfera mudar, salvar, limpar; sem erros no console.
- [ ] **Step 6:** Commit `feat(acabamentos): tela de cadastro com amostra`.

### Task 4: 3D da apresentação usa a biblioteca

**Files:**
- Modify: `apresentacao_cena.js`, `desenho3d.js` (`criarMalhas`), `apresentacao_realismo.js`, `apresentacao3d.js`, `orcamentos.html` (`dadosApresentacao`, `abrirApresentacao`), `ambientes.html` (script), `produtos.html` (versão do `desenho3d.js`), `test/ambientes_pagina.test.js` (lista de scripts e versões)
- Test: `test/apresentacao_aparencia.test.js`

**Interfaces:**
- Consumes: `Aparencia.criarBiblioteca`.
- Produces:
  - `dados` da apresentação ganha `aparencias` (corpo de `GET /aparencias` ou ausente), `corPerfil` (`f-cor`), `acabPux` (`f-acab-pux`), `corPux` (`f-cor-pux`).
  - Caixas com material da biblioteca: `{cor?, metal, rugosidade, opacidade?, biblioteca:true, madeira?:true}`; sem `cor` na biblioteca, a cor atual fica.
    - perfil e divisor das folhas e peças `papel:'trilho'` da cena: `material('acabamento', dados.geo.acabamento, dados.corPerfil)`; vence a cor do desenho do perfil.
    - puxador: `material('acabamento', dados.acabPux, dados.corPux)`.
    - vidro: `material('revestimento', dados.revestimento, dados.corRevestimento)`; `listras` do canelado continuam.
  - `criarMalhas`: usa `cx.metal`/`cx.rugosidade`/`cx.opacidade` quando presentes; marca `userData.biblioteca` e `userData.madeira`.
  - Realismo: malha com `userData.biblioteca` não tem `metalness`, `roughness` nem opacidade substituídos; `madeira` recebe o desenho de tábuas em tom neutro multiplicado pela cor.
  - Sem realismo, `apresentacao3d.js` limita `metalness` a 0.3.

- [ ] **Step 1: Testes que falham** (`test/apresentacao_aparencia.test.js`, com `Cena.montar` e `test/apoio/itensApresentacao.js`):
  - acabamento com receita: todas as caixas `perfil` ficam com a cor da cor escolhida e `biblioteca:true`; em porta de correr com sistema, as peças `trilho` também.
  - puxador e vidro independentes do perfil; revestimento com receita sem cor mantém a cor de `Regras.aparencia` e muda opacidade.
  - sem `aparencias`, com `aparencias` vazia ou com nomes sem receita: cena idêntica (`deepStrictEqual`) à de hoje.
  - ligações: `orcamentos.html` pede `/aparencias` sem travar o 3D em caso de erro (`catch` que devolve null) e envia os 4 campos; as duas páginas carregam `calculo/aparencia.js` antes de `apresentacao_cena.js`; `apresentacao3d.js` limita `metalness` sem realismo.
- [ ] **Step 2:** `node --test test/apresentacao_aparencia.test.js` — Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` — Expected: só as 3 falhas conhecidas.
- [ ] **Step 5:** Conferir no Edge sem janela: mesma porta com pintura "Berlim", anodizado preto, vidro fumê e espelho; guardar capturas no scratchpad; repetir com `/aparencias` falhando (3D abre como hoje).
- [ ] **Step 6:** Commit `feat(3d): perfil, puxador e vidro seguem a biblioteca de acabamentos`.

### Task 5: Documentação

**Files:**
- Create: `docs/regras/acabamentos.md`
- Modify: `CLAUDE.md` (linha na seção 1, na árvore da seção 2 e resumo na seção 5), `docs/regras/apresentacao-3d.md`, spec (situação: aprovado e construído)

- [ ] **Step 1:** Escrever as regras (tabelas, rotas, permissão, precedência, limites: não testado em MySQL real nem em aparelho; cores com referência a conferir: "Tinta Citrino", "Tinta Pirita").
- [ ] **Step 2:** `npm test` — Expected: só as 3 falhas conhecidas; `git status` limpo após o commit.
- [ ] **Step 3:** Commit `docs: biblioteca de acabamentos`.

Depois do push do dono, **o Render precisa ser atualizado à mão**; até lá o 3D funciona como hoje e a tela nova avisa que o servidor ainda não tem o cadastro.
