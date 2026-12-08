# Encaixes do montador de MDF Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** todo encontro de peças do montador de MDF vira um registro editável (A passa, B passa, meia-esquadria 45°, fundo em canal, fundo sobreposto, folga), sem mudar a medida total nem os móveis salvos.

**Architecture:** um módulo puro novo `calculo/movel_encaixes.js` detecta os encontros a partir dos blocos resolvidos e aplica as exceções gravadas em `movel.encaixes` como um passo final do `resolver` (pós-processamento dos blocos; as refs `ini`/`fim` continuam definindo o padrão, que é o jeito atual). A tela ganha a aba "Encaixes" e o bloco "Encaixes" nas Propriedades; a "Montagem" do tampo/base sai.

**Tech Stack:** Node + JS puro UMD em `calculo/`, tela em `js/` sem build, testes `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-08-montador-encaixes-design.md`

## Divisão do trabalho (pedido do dono: equilibrar tokens com o Codex)

- **Claude (coordenação):** este plano, decisões (Ruling no ledger), conferência curta de cada entrega (rodar os testes e ler o resumo de ≤120 palavras), commits com caminhos explícitos.
- **Codex (execução):** cada tarefa é implementada pelo Codex pelo script direto (`codex-companion.mjs task --background --write --fresh`), com o texto da tarefa num arquivo do scratchpad; a revisão de cada tarefa é outra sessão Codex só de leitura, e a revisão final do conjunto também. O relatório detalhado vai para o scratchpad; a resposta ao Claude é curta.
- Nunca subagentes do Claude nem o agente `codex:codex-rescue`. O Codex não faz commit.

## Global Constraints

- `calculo/movel.js` e `calculo/movel_encaixes.js` puros (UMD, nunca alteram a entrada); retorno `{ ok: true, movel }` ou `falha(texto)`; MDF em mm inteiros.
- Medida total (altura, largura, profundidade) não muda ao trocar um encaixe; o rodapé nunca entra na altura.
- Nenhuma peça sobre outra (folga zero permitida), salvo o par em meia-esquadria, cujo canto é compartilhado por definição.
- Móvel sem `encaixes` (todos os salvos hoje) resolve bloco por bloco igual ao de antes (teste de igualdade com o `resolver` atual nos modelos caixote, tamponado, vazio e nos móveis dos testes existentes).
- `movel.encaixes` grava só exceções ao padrão: `[{ chave, tipo, folga, canal }]`; `tipo` ∈ `'a' | 'b' | '45' | 'canal' | 'sobreposto'`; `folga` 0 a 50 (padrão 0); `canal` 1 a (espessura da peça do canal − 1), padrão 8; registro igual ao padrão não é gravado.
- `chave` = `${idMenor}|${idMaior}|${eixo}` com ids como texto (numéricos e sintéticos `tamp-esquerdo`, `tamp-direito`, `tamp-cima`, `tamp-baixo`, `rodape`), ordenados como texto; `a` é sempre o id menor.
- Mensagens (exatas): `'Este encaixe não existe mais.'`, `'Meia-esquadria só em canto, com as duas chapas da mesma espessura.'`, `'Canal mais fundo que a chapa.'`, `'O encaixe faria a peça nº N ficar sobre a peça nº M.'`.
- Textos da tela com altura antes da largura; nada de dinheiro.
- Nunca tocar `calendario.html`, `calendario_dia.html`, `inicio.html`, `js/inicio_menu.js`.

## Review Focus

1. Móvel antigo aberto e salvo sem mexer: JSON e blocos idênticos (G5).
2. Prateleira passando por uma divisória: a divisória vira duas partes que não se sobrepõem à prateleira, e selecionar/copiar/apagar a divisória continua tratando as duas como uma peça.
3. Peça apagada ou movida para longe: o encaixe dela some do JSON salvo e não reaparece no lugar errado quando outra peça ocupa a posição (ids novos).
4. Meia-esquadria entre tamponamento lateral e superior com espessuras diferentes: recusada com a mensagem exata.
5. Desfazer depois de trocar um encaixe volta exatamente ao estado anterior, num passo só.

---

### Task 1: Detectar os encontros

**Files:**
- Create: `calculo/movel_encaixes.js` (UMD, global `MovelEncaixes`)
- Test: `test/movel_encaixes.test.js`

**Interfaces:**
- Consumes: `Movel.resolver(movel) -> { caixa, blocos, erros }` (bloco `{ id, tipo, x0, x1, y0, y1, z0, z1 }`).
- Produces: `encontros(movel, blocos) -> Encontro[]`, com `Encontro = { chave, a, b, eixo, forma: 'canto' | 'T' | 'face', padrao: 'a' | 'b' | 'sobreposto', tiposPossiveis: string[] }`; `chaveDe(idA, idB, eixo) -> string`.

Encontro = duas peças cujos blocos se tocam numa face (distância 0, ou a folga do encaixe gravado) com área de contato > 0. Ignorar frentes. `eixo` = eixo da normal do contato. `forma`: `canto` quando as duas terminam no contato; `T` quando só uma termina; `face` quando o contato é na face larga (fundo × casca). `padrao` = quem passa hoje pela geometria atual (a que se estende além da face da outra). `tiposPossiveis`: `['a','b']` sempre; `'45'` só em `canto`; `'canal'` e `'sobreposto'` só quando uma das peças é o fundo.

- [ ] Testes (escrever antes): caixote padrão tem exatamente os encontros lateral×tampo (2), lateral×base (2), fundo×lateral (2), fundo×tampo, fundo×base, com `padrao` igual ao jeito atual (tampo e base entre as laterais: lateral passa); `junta(m,'tampo','porCima')` inverte o padrão dos dois lateral×tampo; prateleira entre divisória e lateral gera dois `T`; tamponado ligado gera os encontros dos `tamp-*` entre si e com a casca; rodapé gera rodapé×lateral; ids do par sempre ordenados em `chave`.
- [ ] `node --test test/movel_encaixes.test.js` falha, implementa, passa.
- [ ] Commit (pelo Claude): `feat(montador): detectar encontros de peças`.

### Task 2: Aplicar o encaixe no resolver e editar

**Files:**
- Modify: `calculo/movel_encaixes.js`, `calculo/movel.js` (`resolver`, exportações), `orcamentos.html` (carregar o script novo antes de `movel.js` se a tela precisar; ver Task 6)
- Test: `test/movel_encaixes.test.js`

**Interfaces:**
- Produces: `aplicar(movel, blocos) -> blocos` (puro; usado no fim do `resolver`); `Movel.encaixar(movel, chave, { tipo, folga, canal }) -> { ok, movel } | falha`; `Movel.encontros(movel) -> Encontro[]` (com `atual: { tipo, folga, canal }`); blocos ganham `cortes` opcional `{ x0|x1|y0|y1|z0|z1: '45' }`.

Regras: `a`/`b` = a peça que passa vai até a face de fora da outra, a coberta encosta na face de dentro da que passa (menos/mais a folga). Contorno nunca muda (verificar antes/depois; se mudar, `falha`). Encaixe gravado cuja chave não existe mais é ignorado no `resolver` e retirado por `encaixar` e por toda edição que devolve móvel (`ajustarAoContorno` já é chamado por todas: retirar ali). Gravar só a exceção. Depois de aplicar, nova sobreposição (fora do par em 45°) = `falha` com a mensagem exata.

- [ ] Testes: igualdade total do `resolver` sem `encaixes` (Global Constraint); lateral×tampo `b` (tampo passa) num caixote 1200×800: tampo 800 de largura, laterais 1182 de altura, contorno igual; folga 2 afasta 2; trocar e voltar ao padrão deixa `encaixes` vazio; chave inexistente = `'Este encaixe não existe mais.'`; apagar a peça retira o encaixe; `historico` desfaz num passo.
- [ ] Falha, implementa, passa; suíte do montador inteira passa (`node --test test/movel*.test.js test/montador*.test.js test/estrutura*.test.js`).
- [ ] Commit: `feat(montador): encaixe por encontro no resolver`.

### Task 3: Encontro em T com a peça coberta em partes

**Files:** Modify `calculo/movel_encaixes.js`, `calculo/movel.js` (`problemas`/`sobrepoe`, `mover`, `copiarArrastando`, `apagar`), `calculo/movel_info.js`; Test `test/movel_encaixes.test.js`, `test/montador_info.test.js`.

**Interfaces:** blocos podem ter várias entradas com o mesmo `id` e `parte: 1..n` (ordem crescente no eixo); `Info.peca(movel, id)` devolve `partes: [{ altura, largura, profundidade }]` quando há mais de uma.

Ruling (risco do mapa): a peça continua UMA no modelo (um id, selecionar/copiar/apagar/mover pela peça); só os blocos se dividem. Checagens de sobreposição ignoram pares com o mesmo `id`. Cópia de uma peça dividida copia a peça lógica.

- [ ] Testes: prateleira passando pela divisória → divisória com 2 partes, nenhuma sobre a prateleira; `Info.peca` lista as 2 medidas; clique (`vaoEm`/seleção) em qualquer parte seleciona o mesmo id; apagar a prateleira volta a divisória a uma parte e retira o encaixe.
- [ ] Falha, implementa, passa; suíte do montador passa. Commit: `feat(montador): peça atravessada vira partes`.

### Task 4: Fundo, tamponamento e rodapé

**Files:** Modify `calculo/movel_encaixes.js`; Test `test/movel_encaixes.test.js`.

Fundo `canal`: o fundo cresce `canal` mm naquela ponta, entrando na outra (par permitido a se sobrepor só nesse volume); a outra não muda. Fundo `sobreposto`: o fundo vai até a face de fora da outra no plano dele e a outra perde a espessura do fundo na profundidade. Tamponamentos e rodapé usam os ids sintéticos; rodapé×lateral com a lateral passando: lateral desce até `y = −altura do rodapé`, rodapé encurta entre as laterais, altura total não muda (spec §9).

- [ ] Testes: canal 8 num fundo de 9 com lateral 18 → fundo +8 na ponta, lateral igual; canal 18 → `'Canal mais fundo que a chapa.'`; sobreposto reduz a profundidade da lateral em 9; rodapé 100 com lateral passando: lateral 1300 de comprimento, `altura` do móvel continua 1200.
- [ ] Falha, implementa, passa; suíte passa. Commit: `feat(montador): encaixes de fundo, tamponamento e rodapé`.

### Task 5: Meia-esquadria 45°

**Files:** Modify `calculo/movel_encaixes.js`, `calculo/movel_info.js`; Test `test/movel_encaixes.test.js`, `test/montador_info.test.js`.

As duas peças vão até o canto externo; cada bloco ganha `cortes[ponta] = '45'`; a checagem de sobreposição aceita o par em 45° no volume do canto. Só `forma: 'canto'` e espessuras iguais, senão a mensagem exata. `Info.peca` mostra "45°" na ponta (ex.: "Corte 45° em cima").

- [ ] Testes: tamponamento lateral × superior em 45 (18 e 18): os dois chegam ao canto, contorno igual, `cortes` certos; espessuras 18 e 15 recusadas; em `T` recusado.
- [ ] Falha, implementa, passa; suíte passa. Commit: `feat(montador): meia-esquadria 45 graus`.

### Task 6: Formato salvo

**Files:** Modify `calculo/movel_salvo.js` (`limpo`), `calculo/movel.js` (`movelValido`, `serializar`/`restaurar`); Test `test/movel_salvo.test.js`, `test/montador_salvos.test.js`.

`encaixes` reconstruído campo a campo (só `chave`, `tipo`, `folga`, `canal` válidos; lixo descartado; no máximo 400 registros); ausente continua ausente; `versao` continua 1.

- [ ] Testes: móvel antigo → JSON igual depois de `limpo`; registro com chave extra é limpo; tipo inválido descartado; rascunho com encaixes restaura igual.
- [ ] Falha, implementa, passa. Commit: `feat(montador): encaixes no formato salvo`.

### Task 7: Tela — aba Encaixes, Propriedades e 3D

**Files:** Modify `js/montador_biblioteca.js` (aba), `js/montador_paineis.js` (bloco Encaixes em `propriedadesDaPeca`/`propriedadesDoRevestimento`; tirar a "Montagem" do tampo/base, linhas 178–181), `js/montador3d.js` (destaque do par no hover; chanfro 45° nas pontas com `cortes`, pelo caminho de `forma`), `js/montador_tela.js` (ligar a aba, `ctx.tentar`), `orcamentos.html` (script novo e `?v=` dos alterados), `css/montador.css`; Test `test/montador_painel.test.js`, `test/montador_tela.test.js`, `test/montador3d.test.js`.

Linha: "Lateral esq. × Tampo — [Tampo passa ▾] folga [0]" (+ "canal [8]" quando for canal); só os `tiposPossiveis`; nomes pelo `Info.nomeDe`; uma troca = um passo do Desfazer; recusa mostra a mensagem no aviso da camada.

- [ ] Testes: aba lista todos os encontros do caixote (8); trocar grava e redesenha; Propriedades da lateral mostra só os 3 encontros dela; "Montagem" não aparece mais; hover marca os dois ids; caixa com `cortes` gera forma chanfrada.
- [ ] Falha, implementa, passa; suíte passa. Commit: `feat(montador): aba Encaixes`.

### Task 8: Regras, CLAUDE.md e conferência visual

**Files:** Modify `docs/regras/montador-movel.md` (seção "Encaixes"), `CLAUDE.md` (uma frase no item do montador e no resumo da seção 5).

- [ ] Conferência no Edge headless com API simulada (padrão das entregas anteriores): caixote, troca de tampo para "passa", prateleira atravessando divisória, tamponamento em 45°, sem erros no console; capturas no scratchpad.
- [ ] Commit: `docs(montador): regras dos encaixes`.
