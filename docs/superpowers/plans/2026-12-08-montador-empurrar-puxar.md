# Montador: Empurrar/Puxar uma face — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ferramenta "Empurrar/Puxar" (tecla P) no montador: arrastar uma face da peça muda a peça só por aquela face, parando na vizinha.

**Architecture:** A conta fica em `calculo/movel.js` (`Movel.infoFace` e `Movel.puxarFace`, puras, com o campo novo `recuoTras`); o 3D (`js/montador3d.js`) acha a face sob o ponteiro, destaca e converte o arraste em coordenada (mm) no eixo da face; a tela (`js/montador_tela.js`) liga ferramenta, prévia, cota, aviso e Desfazer.

**Tech Stack:** JS puro UMD, three.js já carregado, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-08-montador-empurrar-puxar-design.md`

## Global Constraints

- Face = nome da coordenada do bloco: `'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1'` (mesmas coordenadas de `Movel.resolver(m).blocos`, mm inteiros).
- A face nunca passa da vizinha à frente (sem empurrar a vizinha); ímã nas faces vizinhas e na borda da caixa.
- Espessura só 9, 12, 15, 18 (`ESPESSURAS`); divisão de frentes (espessura 0) não tem face de espessura.
- Medida digitada é a final (encaixes inclusos). Toda mudança termina em `ajustarEdicao` (checagem central de sobreposição + contorno); recusada = nada muda.
- Peça bloqueada não se puxa: erro `A peça nº N está bloqueada.`
- `recuoTras` (inteiro ≥ 0) só é gravado quando ≠ 0; móvel antigo abre igual.
- Sem dinheiro na camada; altura antes da largura nos textos.
- Commits com caminhos explícitos, terminando em `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Nunca tocar `calendario.html`, `calendario_dia.html`, `inicio.html`, `js/inicio_menu.js`.

## Review Focus

- Puxar a ponta presa a uma vizinha (ref) para dentro: vira medida em mm e a outra ponta continua presa e igual.
- Puxar a ponta da lateral/tampo/base para fora do móvel: o móvel cresce (A/L/P) e as outras peças ficam onde estavam na tela.
- Arraste além do permitido: a face fica na última posição válida (nunca some, nunca sobrepõe).
- Peça com encaixe (meia-esquadria, canal): a medida final digitada bate com a medida resolvida.
- Móvel salvo antes desta entrega abre sem `recuoTras` e salva sem a chave.

---

### Task 1 (Codex): conta da face e `recuoTras`

**Files:**
- Modify: `calculo/movel.js` (blocoDe, CAMPOS/editar, novas `infoFace`/`puxarFace`, exports)
- Modify: `calculo/movel_salvo.js:31-36` (`pecaLimpa` aceita `recuoTras`)
- Test: `test/movel_puxar.test.js` (novo), `test/movel_salvo.test.js`

**Interfaces:**
- Produces:
  - `Movel.infoFace(movel, id, face)` → `{ ok: true, eixo, tipo: 'comprimento'|'espessura'|'frente'|'tras', mm, oposta, min, max, imas: number[] }` ou `{ ok: false, erro }`. `mm` = coordenada atual da face; `oposta` = coordenada da face oposta; `[min, max]` = onde a face pode ir (para na vizinha; casca para fora até o móvel chegar a `MEDIDA_MAX`; interna dentro da caixa; trás de interna até a face do fundo).
  - `Movel.puxarFace(movel, id, face, mm, { tolerancia = 0, semIma = false, exato = false } = {})` → `{ ok: true, movel, mm, guias }` ou `{ ok: false, erro, movel: copia(movel) }`. `mm` = coordenada pedida para a face; sem `exato`: limita a `[min,max]`, aplica ímã (`ima(mm, imas, tolerancia)`), e se `ajustarEdicao` recusar recua em mm inteiros até a última posição válida (como `ultimaValida`); com `exato`: fora de `[min,max]` ou recusado = `ok:false` com o texto do erro. `guias` = `[{ eixo, mm }]` quando o ímã prendeu.
  - Peça: campo opcional `recuoTras` (blocoDe soma em `b.z0`, depois do ajuste do fundo). `editar(m, id, 'recuoTras', texto)` funciona como `recuoFrente` (0 ≤ recuoTras < profundidade disponível).

**Semântica por face** (p = peça, E = `eixoDe(p.tipo)`, ec = eixo do comprimento por `eixoDoLimite`):
- face no eixo E: espessura = a de `ESPESSURAS` mais próxima de `|mm − oposta|`; a face oposta fica (`porPosicao`). Espessura 0 → erro `A divisão de frentes não tem chapa.`
- `z1` (E ≠ z): `recuoFrente = caixa.z1 − mm`; casca além de `caixa.z1` faz crescer a profundidade como o ramo casca/profundidade de `editar`.
- `z0` (E ≠ z): `recuoTras = mm − z0base` (z0base = face do fundo para INTERNAS, `caixa.z0` para as outras); grava a chave só se ≠ 0 (apaga quando volta a 0).
- face no eixo ec (fundo: `x` usa ini/fim, `y` usa ini2/fim2): lado `1` → `fim = { mm: mm − b[ec+'0'] }` (ini não muda); lado `0` → `ini = { mm: mm − caixa[ec+'0'] }` e `fim = { mm: b[ec+'1'] − mm }`. Comprimento mínimo 1 mm. Casca além da caixa: o contorno cresce (`ajustarContorno`/`crescerNaFace`), as demais ficam paradas na tela.

- [ ] **Step 1: testes que falham** em `test/movel_puxar.test.js`, sobre `Movel.novo({ altura: 1000, largura: 980, profundidade: 500, modelo: 'caixote' })` (laterais 1 e 2, tampo 3, base 4, fundo 5) mais uma prateleira inserida (`Movel.inserir`):
  - `puxar a ponta direita da prateleira para dentro: comprimento em mm e a esquerda continua presa` → bloco da prateleira `x0 = 18`, `x1 = 700`; `p.ini` continua `{ ref: 1 }`.
  - `puxar além da lateral: para na lateral` → pedido `x1 = 2000` dá `x1 = 962`, `ok: true`.
  - `face da espessura pula para 15` → prateleira de 18, pedido a 14 mm da oposta → espessura 15, face oposta no mesmo mm.
  - `frente vira recuo` → `z1` pedido 400 → `recuoFrente = 100`.
  - `trás para a frente cria recuoTras e volta a 0 apaga a chave` → `z0` +50 → `recuoTras === 50`, bloco `z0` = fundo + 50; depois de volta → `'recuoTras' in p === false`.
  - `lateral puxada para cima cresce o móvel` → `y1` da lateral 1 pedido 1100 → `movel.altura === 1100`, base continua em `y0 = 0`.
  - `bloqueada não se puxa` → `ok:false`, erro `A peça nº 1 está bloqueada.`
  - `exato fora do limite falha` e `com ímã prende na face da divisória` (guia `{ eixo: 'x', mm }`).
  - `encaixe: medida exata com meia-esquadria bate com o bloco resolvido`.
  - `infoFace` da ponta direita da prateleira: `{ eixo: 'x', tipo: 'comprimento', mm: 962, oposta: 18, max: 962 }`.
- [ ] **Step 2:** `node --test test/movel_puxar.test.js` → falha (`Movel.puxarFace is not a function`).
- [ ] **Step 3:** implementar `infoFace`, `puxarFace`, `recuoTras` (blocoDe, `CAMPOS.recuoTras = 'o recuo atrás'`, `editar`, `movel_salvo.pecaLimpa`: `if (p.recuoTras) s.recuoTras = num(p.recuoTras)`), exportar.
- [ ] **Step 4:** teste em `test/movel_salvo.test.js`: peça com `recuoTras: 30` passa pela limpeza com o valor; sem a chave continua sem.
- [ ] **Step 5:** `node --test test/movel*.test.js test/montador*.test.js test/estrutura*.test.js test/gizmo*.test.js` → tudo passa.
- [ ] **Step 6: Commit** `feat(montador): puxar uma face da peca (conta)` com os arquivos acima.

### Task 2 (Claude): 3D acha, destaca e arrasta a face

**Files:**
- Modify: `js/montador3d.js` (ferramenta `'puxar'`, face sob o ponteiro, destaque, arraste `tipo: 'face'`)
- Test: `test/montador3d.test.js`

**Interfaces:**
- Consumes: `Movel.infoFace` (pela tela, via `avisos.infoFace(id, face)`).
- Produces:
  - `cena.ferramenta('puxar')` aceito (cursor próprio).
  - função pura exportada `Montador3D.faceDoPonto(caixa, ponto, folga)` → `'x0'|'x1'|'y0'|'y1'|'z0'|'z1'|null`: face da caixa `{x,y,z,w,h,d}` mais perto do ponto 3D (na vista Frente, só x/y pelas bordas do retângulo dentro de `folga`).
  - avisos novos: `avisos.aoPuxarFace(id, face, mm, semIma)` durante o arraste (mm = coordenada da face no eixo, por `Gizmo.deslocamentoNoEixo` a partir do ponto em que apertou) e `avisos.aoSoltar()` / `aoCancelar()` de sempre; `avisos.aoSobreFace(id, face | null)` ao passar o mouse.
  - destaque: placa laranja translúcida na face (`CORES.selecao`, opacidade 0,35, sem depthTest).
- [ ] **Step 1:** testes de `faceDoPonto` (ponto na face de cima de uma caixa 100×18×500 → `'y1'`; perto da borda direita na Frente → `'x1'`; longe de tudo → `null`) e do arraste: com a ferramenta `puxar`, apertar sobre a peça 6 e mover chama `aoPuxarFace(6, 'x1', mm)` com mm crescendo; Alt passa `semIma`.
- [ ] **Step 2:** rodar → falha.
- [ ] **Step 3:** implementar; com `puxar` ligada o esquerdo não seleciona nem move (só puxa); o meio/Alt seguem girando a câmera.
- [ ] **Step 4:** rodar a suíte do montador → passa.
- [ ] **Step 5: Commit** `feat(montador3d): achar e arrastar a face da peca`.

### Task 3 (Claude): tela, ferramenta, cota, painel e docs

**Files:**
- Modify: `js/montador_tela.js` (FERRAMENTAS/ATALHOS `p`, `aoPuxarFace`, `aoSobreFace`, `infoFace`, soltar = commit, cota ao vivo digitável)
- Modify: `js/montador_paineis.js:213` (campo "Recuo atrás (mm)" junto do "Recuo na frente")
- Modify: `orcamentos.html` (botão `mv-f-puxar` depois de `mv-f-copiar`, `data-tip="Empurrar/Puxar (P) · arraste a face da peça"`; `?v=` de movel.js, movel_salvo.js, montador3d.js, montador_tela.js, montador_paineis.js)
- Modify: `css/montador.css` (cursor da ferramenta)
- Modify: `docs/regras/montador-movel.md`, `CLAUDE.md` (linha do montador)
- Test: `test/montador_tela.test.js`, `test/montador_painel.test.js`

**Interfaces:**
- Consumes: `Movel.puxarFace`, `Movel.infoFace`, `cena.ferramenta('puxar')`, avisos da Task 2.
- [ ] **Step 1:** testes: tecla P liga a ferramenta (`aria-pressed` do `mv-f-puxar`); `aoPuxarFace(7,'x1',700)` + `aoSoltar()` grava (Desfazer volta); erro de bloqueada vira aviso e nada muda; digitar na cota durante o arraste usa `exato: true`; o painel mostra "Recuo atrás (mm)" e editar grava `recuoTras`.
- [ ] **Step 2:** rodar → falha.
- [ ] **Step 3:** implementar (tolerância do ímã = `10 * cena.mmPorPx()`, como o Mover).
- [ ] **Step 4:** suíte do montador passa; conferir no Edge headless com API simulada (puxar ponta da prateleira, espessura, frente, trás, lateral para cima).
- [ ] **Step 5:** docs: regra nova em `docs/regras/montador-movel.md` (seção "Empurrar/Puxar") e a frase no item do montador do `CLAUDE.md` ("Empurrar/Puxar (2026-12-08): ...; publicar o servidor antes do front por causa do `recuoTras`").
- [ ] **Step 6: Commit** `feat(montador): ferramenta Empurrar/Puxar`.
