# Kits de porta de correr — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Salvar a montagem de uma porta de correr como kit e aplicá-lo depois num orçamento, com tudo ainda editável.

**Architecture:** O kit é um JSON validado no servidor (`web_correr_kits`) que, aplicado, vira um item de edição entregue à função `preencherForm` já existente em `orcamentos.html`, em modo estrito (nunca insere opção que não está na lista). Preço, gravação, cortes e PDF não mudam.

**Tech Stack:** Node/Express, mysql2, HTML/JS puro, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-02-kits-de-correr-design.md`

## Global Constraints

- Nenhuma tabela do VB é alterada; só a tabela nova `web_correr_kits`.
- O kit nunca guarda altura, largura, larguras por folha, furos, valor, percentual nem `valorUnitario`/`valorTotal`.
- Nome do kit único (sem diferenciar maiúsculas e espaços nas pontas), 1 a 80 caracteres. Kit nunca é apagado.
- Rotas só por `registro.rota`. Ler: `[{ algum: ['orcamentos.criar', 'kits_correr.gerir'] }]`. Gravar: `['kits_correr.gerir']`.
- Permissão nova `kits_correr.gerir` (área "Produtos"), com linha em `DESCRICOES`, não administrativa, dada ao Administrador pelo marcador `permissoes_kits_correr`.
- Tela sem `innerHTML` com texto do kit e sem estilo inline; visual conforme `DESIGN.md`/`tema.css`.
- Falhas conhecidas antes deste plano (`npm test`): 9 (3 antigas + 6 de etiquetas Zebra). Nenhuma falha nova.
- Commits direto na `main`; sem push sem o dono pedir. Não incluir a alteração pendente de `orcamentos.html` que já existia sem separá-la antes (conferir `git diff` no início).

## Review Focus

- Kit cujo perfil, vidro, puxador ou acessório saiu do cadastro: o campo fica vazio e aparece na lista "ficou de fora"; nunca entra a opção antiga nem outra no lugar.
- Aplicar kit com um item aberto em edição: o valor salvo antigo não pode ficar no campo; recalcula.
- Aplicar kit com "Par de portas" ou 4 folhas: a quantidade de folhas volta igual à salva.
- Trocar de frente ou de cliente enquanto o kit está sendo aplicado: o formulário não recebe metade do kit.
- "Salvar como kit" sem perfil ou sem sistema escolhido: sem perfil é recusado; "Sem sistema" é aceito.

---

### Task 1: Validação do conteúdo do kit

**Files:** Create `calculo/kit_correr.js`, `test/kit_correr.test.js`

**Interfaces — Produces:**
- `validarNome(v) -> { ok:true, nome } | { ok:false, erro }`
- `validarConteudo(v) -> { ok:true, conteudo } | { ok:false, erros:string[] }`
- Conteúdo: `{ esquema:1, qtd, obs, detalhes:{ perfil, acabamento, cor, puxador, tipoPuxador, tipoPuxadorNativo, posicoesFolhas:string[], acabPux, corPux, tamanhoPux, revestimento, corRevest, divisor, divH, divV, pares, todaExt, sistema, transpasse, desempenador }, acessorios:[{ nome, qtd, tamanho, origem }] }`
- Limites: textos até 190; `obs` até 1000; `qtd` inteiro 1 a 50; `divH`/`divV` 0 a 50; `transpasse` e `tamanhoPux` texto só de dígitos (ou vazio), até 5; `posicoesFolhas` até 50; `acessorios` até 60, `qtd` 1 a 9999, `tamanho` 0 a 100000; `origem` é `'SISTEMA DE CORRER'` ou `'MANUAL'` (qualquer outra vira `'MANUAL'`).

- [ ] Teste: conteúdo completo volta igual e chaves fora da lista (`altura`, `largura`, `valor`, `furos`, `largurasFolhas`, `valorUnitario`) são descartadas.
- [ ] Teste: `detalhes.perfil` vazio → `ok:false` com erro que contém "perfil"; `qtd: 0`, `qtd: 2.5`, 61 acessórios, acessório sem nome e corpo não-objeto → `ok:false`; `sistema: 'Sem sistema'` → `ok:true`.
- [ ] Teste: `validarNome('  Closet  ')` → `'Closet'`; vazio e 81 caracteres → `ok:false`.
- [ ] Rodar `node --test test/kit_correr.test.js` (falha), implementar, rodar (passa), commit.

### Task 2: Tabela, permissão e rotas

**Files:** Create `rotas/kits_correr.js`, `test/apoio/bancoKits.js`, `test/kits_correr_rotas.test.js`; Modify `seguranca/instalacao.js`, `seguranca/permissoes.js`, `index.js`. Seguir o padrão de `rotas/produtos_prontos.js` (`emTransacao`, `ErroUsuario`, `agoraLocal`, `FOR UPDATE`, auditoria, `ER_DUP_ENTRY`).

**Interfaces:**
- Consumes: `validarNome`, `validarConteudo` (Task 1).
- Produces: `registrarKitsCorrer({ rota, pool })`; `acrescentarPermissoesKitsCorrer(pool)`.
- Tabela `web_correr_kits(id PK auto, nome VARCHAR(80) UNIQUE, ativo TINYINT, versao INT, dados LONGTEXT, criado_em, criado_por, alterado_em, alterado_por)`, tipos iguais aos de `web_pp_modelos`.
- `GET /kits_correr` → `{ kits:[{id,nome,ativo,versao}] }` só ativos; `?todos=1` inclui inativos só para quem tem `kits_correr.gerir`.
- `GET /kits_correr/:id` → `{ kit:{id,nome,ativo,versao,conteudo} }`; inativo = 404 para quem não gere.
- `POST /kits_correr {nome, conteudo}` → 201 `{id,versao:1}`; nome repetido = 409 `{ erro:'nome_repetido', id, versao }`.
- `PUT /kits_correr/:id {versao, conteudo}` → `{id,versao}`; versão diferente = 409 `{ erro:'alterado' }`.
- `POST /kits_correr/:id/renomear {nome}` e `/ativo {ativo:boolean}` → `{id}`; ambos sobem a versão.
- Auditoria: `kit_correr_criado|alterado|renomeado|ativo`.

- [ ] Testes: criar e ler; vendedor (só `orcamentos.criar`) lê e recebe 403 ao gravar; nome repetido com caixa diferente = 409; versão velha = 409 sem gravar; inativo some da lista e dá 404 ao vendedor; conteúdo inválido = 400; id inexistente = 404.
- [ ] Rodar (falha), implementar, rodar o arquivo e `npm test`, commit.

### Task 3: Módulo da tela

**Files:** Create `kit_correr_tela.js` (UMD `KitCorrerTela`, como `produto_pronto_tela.js`), `test/kit_correr_tela.test.js`

**Interfaces — Produces:**
- `conteudoDoItem(item) -> conteudo` (recebe o resultado de `coletarForm()`; o retorno passa em `validarConteudo`)
- `itemDoKit(conteudo, { altura, largura }) -> item` com `frente:'Porta de Correr'`, `valor:''`, `furos:{lista:[],lados:[]}`, `detalhes.largurasFolhas:[]`, `detalhes.posicao = posicoesFolhas[0]`
- `formTemMontagem(item) -> boolean` (perfil, puxador, revestimento, divisor ou acessório manual preenchido)
- `separarAcessorios(acessorios, permitidos:string[]) -> { validos, faltas:string[] }` (linhas do sistema passam sempre; manuais fora de `permitidos` viram falta)
- `textoFaltas(faltas:[{campo,texto}]) -> string` (começa com "Ficou de fora do kit:", uma linha por falta com o rótulo do campo)
- `ligar({ api, deps })`: preenche o select, Aplicar, Salvar como kit, Gerenciar (janela própria com renomear e ativar/desativar). `deps = { coletar(), aplicar(item) -> Promise<faltas>, frente(), podeGerir() }`

- [ ] Testes das funções puras, incluindo: ida e volta `conteudoDoItem` → `validarConteudo` → `itemDoKit` mantém `qtd`, `pares`, `posicoesFolhas` e quantidades das linhas do sistema; `altura`/`largura` vêm do segundo argumento; nenhum valor em dinheiro no conteúdo.
- [ ] Rodar (falha), implementar, rodar, commit.

### Task 4: Ligação em `orcamentos.html` e documentação

**Files:** Modify `orcamentos.html` (quadro Kit no topo de `.secao-correr`; `selecionarComboPorTexto`; função `aplicarKitCorrer`; script com `?v=`), `tema.css` se faltar classe, `CLAUDE.md`; Create `docs/regras/kits-correr.md`, `test/kit_correr_pagina.test.js`

**Interfaces:**
- Consumes: Task 3 e `preencherForm(item)`, `coletarForm()`, `atualizarSistemaCorrer()`, `limparAcessorios()`.
- Produces: `aplicarKitCorrer(item) -> Promise<faltas>`.

Regras da ligação: enquanto aplica, `selecionarComboPorTexto` não acrescenta opção ausente e anota a falta; sistema ausente em `#f-sistema` vira falta e fica "Sem sistema"; item em edição passa a recalcular (`edicaoPreco.manter = false`, `campoTemSalvo` falso, valor salvo fora do campo); os botões Aplicar, frente e "Adicionar item" ficam travados durante a aplicação; "Salvar como kit" e "Gerenciar" só aparecem com `kits_correr.gerir`.

- [ ] Teste de página: quadro e script presentes, botões de gestão condicionados à permissão, modo estrito restaurado em `finally`.
- [ ] Implementar; `npm test`.
- [ ] Conferir no Edge headless com API simulada: salvar kit, aplicar, aplicar kit com perfil inexistente, aplicar durante edição.
- [ ] Documentar o módulo e o resumo no `CLAUDE.md`; commit.
