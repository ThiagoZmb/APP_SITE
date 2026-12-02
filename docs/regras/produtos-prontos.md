# Produtos prontos (montador paramétrico, etapa 1)

Projeto: `docs/superpowers/specs/2026-12-01-produtos-prontos-design.md` (aprovado pelo dono em 2026-12-01). Plano: `docs/superpowers/plans/2026-12-01-produtos-prontos.md`.

> **Telas NÃO testadas em navegador real** (nem `produtos_prontos.html` nem a frente nova de `orcamentos.html`): só funções puras no Node e um roteiro no Edge headless com API simulada. **O DDL das tabelas novas não foi rodado em MySQL real** (só pool falso). **Antes do uso real, conferir o tamanho de `ped_orc_lista_itens.PRODUTO` e `.DESCRICAO`** no banco: o produto pronto grava o nome do modelo (até 80) e a frase montada (até 500, com os campos preenchidos); se a coluna for menor, o INSERT dá erro ou corta.

## O que é

Produto vendido "pronto", com medidas editáveis e componentes próprios (primeiro o espelho iluminado; depois armários). O administrador cadastra **modelos** (medidas, perguntas, cores, cálculos, componentes com fórmulas e a frase do PDF) e testa antes de usar; o vendedor escolhe o modelo no orçamento, digita A/L/P, responde as perguntas e vê os componentes e o preço, que vêm **só do servidor**.

## Arquivos

- `calculo/pp_formula.js` (UMD `PPFormula`): avaliador de fórmulas, sem `eval`.
- `calculo/pp_definicao.js` (UMD `PPDefinicao`): validação da definição, atalhos de fórmula, frase (`analisarFrase`/`montarFrase`), `medidasForaDoModelo`, `LIMITES`.
- `calculo/pp_motor.js` (servidor): `entradaDoItem`, componentes, preço (`calcularProdutoPronto`), fotografia (`dadosParaGravar`) e volta para a tela (`ppParaTela`). `FRENTE_PP = 'Produto pronto'`.
- `rotas/produtos_prontos.js`: rotas dos modelos; `lerModelo`/`lerModelos` usados por `/calcular_preco`, `/ped_orc/salvar` e `/regras/verificar_item`.
- `produtos_prontos.html/.js/.css`: tela de cadastro (subitem de Produtos no menu).
- `produto_pronto_tela.js` (UMD `ProdutoProntoTela`): frente "Produto pronto" em `orcamentos.html` (funções puras + `ligar`, a parte de DOM).
- Testes: `test/pp_*.test.js`, `test/produtos_prontos_*.test.js`; modelo de exemplo em `test/apoio/ppEspelho.js`.

## Tabelas (só `web_*`, criadas na subida por `seguranca/instalacao.js`)

- `web_pp_modelos`: `id`, `nome` (único, até 80), `ativo`, `percentual` DECIMAL(7,2), `versao`, `definicao` (JSON em MEDIUMTEXT), `criado_em/por`, `alterado_em/por`. Modelo nunca é apagado (inativar).
- `web_pp_itens`: a **fotografia** do item gravado, chave única `(TIPO, NUMERO, ITEM)` (maiúsculas como nas tabelas de itens): `MODELO_ID`, `MODELO_VERSAO`, `MODELO_NOME`, `TEM_PERFIL`, `TEM_VIDRO`, `DADOS` (JSON: medidas, respostas, cores, ajustes, extras, componentes calculados, frase, `unitarioBase`, percentual) e `CRIADO_EM`.
- Na lista do documento (`ped_orc_lista_itens`): `TIPO_PRODUTO = 'Produto pronto'`, `PRODUTO` = nome do modelo, `DESCRICAO` = frase. Nada em `ped_orc_itens_v4`, `vidros` ou `perfis`.

## Permissão

- `produtos_prontos.gerir` (só administrativa, some sem `administrativo.ver`; no início só o perfil Administrador, migração `permissoes_produtos_prontos`): cadastrar, editar, duplicar, ativar/inativar e testar (testar exige também `valores.ver`). Só quem a tem recebe o **percentual** do modelo (nas rotas dos modelos, em `/calcular_preco` e na auditoria por número).
- Usar um modelo no orçamento exige o mesmo que já se exige para orçar (`orcamentos.criar`; o cálculo, `valores.ver`). `GET /produtos_prontos/modelos` e `/modelos/:id` aceitam `orcamentos.criar` ou `produtos_prontos.gerir`; sem gerir, a resposta vem **sem** `percentual`.
- Alterações de modelo vão para `web_auditoria` (`pp_modelo_criado`, `pp_modelo_alterado`, `pp_modelo_ativo`, `pp_modelo_duplicado`).

## Formato da definição (esquema 1)

- `medidas`: `L` e `A` com `min`, `max`, `padrao` (mm inteiros, 1 a 10000); `P` com `usa` (sem `usa`, o modelo não tem profundidade).
- `perguntas` (até 20, `codigo` de `a-z0-9_` começando por letra, até 30): `numero` (`min`, `max`, `padrao`, `inteiro`), `escolha` (`opcoes` com `codigo`, `rotulo` e, se quiser, `produto` do cadastro; até 30) e `simnao` (`padrao` true/false).
- `cores` (até 10): perguntas de cor nomeadas pelo modelo; o vendedor escolhe na mesma lista de cores do orçamento. A cor não muda o preço.
- `calculos` (até 20): `codigo` + `formula`, usáveis nas fórmulas seguintes.
- `componentes` (até 60): `id` estável, `nome`, `papel` (perfil, vidro, chapa, ferragem, eletrico, servico), `tipo: 'produto'`, `origem` (`cadastro` com `produto`, ou `pergunta` com a pergunta de escolha), `acabamento`, `cor` (código de uma das cores), `cobranca` (unidade, metro, m2), `formulas` (quantidade, comprimento, largura, espessura, condicao) e `posicao` reservada para o 3D (vazia).
- `frase` (até 400): texto com `{A}`, `{L}`, `{P}` (escreva a altura antes: `{A} x {L}`), `{pergunta}` (escolha mostra o rótulo da opção) e trechos condicionais `[codigo: texto]` (resposta verdadeira ou componente presente). Itens acrescentados não entram na frase.
- Os códigos de pergunta/opção/cor e o tipo da pergunta ficam travados (tela e `PUT`) quando o modelo já foi salvo uma segunda vez (versão > 1), está ativo ou já tem item gravado em `web_pp_itens`; a cópia nova e inativa continua editável.

## Fórmulas

`+ - * /`, parênteses, comparações (`= == <> != < <= > >=`), `e`/`ou`/`nao`, `se(cond, a, b)`, `min`, `max`, `arredondar`, `arredondar_cima`, `arredondar_baixo`. Variáveis: `A`, `L`, `P`, códigos das perguntas e dos cálculos. Decimal com **ponto**; vírgula entre dígitos é erro (`min(1,2)` → use `min(1, 2)`). `e`/`ou` **não** fazem curto-circuito (proteja divisão com `se()`). Até 300 caracteres. Erro de fórmula (variável inexistente, divisão por zero, resultado negativo ou texto onde precisa de número) aparece com o nome do componente e **nunca vira zero**. A tela de cadastro oferece atalhos (unidade, largura, altura, perímetro, área, com folga).

## Preço (só no servidor, `POST /calcular_preco` com `frente: 'Produto pronto'`)

```
componente = arred2(quantidade × medida de cobrança (1, m ou m²) × VALOR_FIXO × (1 + % do acabamento) × (1 + % do modelo))
soma       = soma dos componentes não removidos
unitário   = soma (× (100 − desconto)/100 só para cliente de desconto fixo) com os percentuais da linha
```

- Produto inexistente ou sem preço, percentual inválido, medida fora do modelo ou produto sem nenhum componente = 400 com a mensagem (nunca zero). Erro real do banco = 503.
- Resposta: `unitario`, `total`, `componentes` (com `valor`, já com o % do modelo), `frase`, `versao`, `modeloNome`, `avisos` (ajuste de componente que saiu do modelo, descartado); `soma` e `percentual` só com `produtos_prontos.gerir`.
- O Livro de regras (`pp_medida_fora_limites`, bloqueia) confere A/L/P contra o modelo em `/regras/verificar_item` e no salvar; `numero_inteiro` cobre as quantidades e medidas de `pp.ajustes`/`pp.extras`.

## No orçamento (`orcamentos.html` + `produto_pronto_tela.js`)

- Botão "🧩 Produto pronto"; o select lista os modelos **ativos** (lido de novo cada vez que a frente é escolhida). Ao reabrir item de modelo inativo, ele aparece como "(inativo)".
- Medidas A/L/P, nesta ordem: altura antes da largura (P só se o modelo usa) com o mínimo e o máximo ao lado; fora do limite o aviso fica vermelho e o servidor recusa o cálculo (o valor some e "Adicionar" trava).
- Perguntas e cores do modelo; tabela de componentes (`.tabela-wrap`, cabeçalho fixo) com produto, acabamento (select), quantidade (campo), medidas e valor (`data-perm="valores.ver"`). O vendedor pode trocar o acabamento e a quantidade (linha marcada "ajustado", com "Voltar à regra"), **remover** (linha riscada, "Restaurar"; não entra no preço nem na produção) e **acrescentar** até 20 itens do cadastro (produto, papel, acabamento, cor, cobrança, quantidade e medidas digitadas). Os ajustes continuam valendo quando A/L/P mudam.
- O vendedor nunca vê o percentual do modelo: a tela não o guarda nem o mostra.
- Todo "é porta?" da tela exclui o produto pronto (sem perfil, puxador, furos, desenho ou acessórios); o cálculo usa a mesma sequência (`seqPreco`), a trava de "Adicionar" enquanto calcula, a auditoria e o aviso de recálculo das outras frentes; o 400 do servidor aparece no status como texto.
- Na lista: selo `bf-avulso`, descrição = frase, medidas "Altura × Largura (× Profundidade)". As medidas de um componente são as do modelo (comprimento × largura × espessura), não as do produto.
- **Item salvo reaberto** mostra o valor e os componentes gravados; nada recalcula até mexer ou "Recalcular valor". Se o modelo mudou de versão, a tela avisa ao reabrir e, depois do recálculo, mostra "O modelo mudou da versão X para a versão Y" junto com os `avisos` do servidor.

## Versão do modelo e fotografia

- Cada `PUT` do modelo sobe a `versao` (conflito de edição = 409 `alterado`).
- Salvar (`POST /ped_orc/salvar`, item com `pp: { modeloId, versao, respostas, cores, ajustes, extras }`): o servidor recalcula com o modelo de hoje; **versão enviada diferente da atual = 409 `modelo_mudou`** ("Abra o item e clique em Recalcular valor"). Grava a linha da lista e a fotografia em `web_pp_itens`. Modelo inativo é aceito (para reabrir/regravar orçamentos antigos).
- Um orçamento antigo **nunca muda de valor** porque o modelo mudou: a reabertura lê a fotografia; sem ela o item abre travado ("produto pronto sem a composição gravada").
- A fotografia acompanha o item em tudo: copiar item, renumerar, transformar em pedido e conversão de item intacto/só % (o servidor copia a fotografia, mesmo com o modelo apagado ou noutra versão, e calcula `unitarioBase × fator da %`), excluir e impressão digital de conflito.

## PDF, etapas e corte

- PDF do pedido/orçamento (inclusive o do portal): a descrição do item é a frase. Guia de Produção: lista os componentes não removidos com medidas e quantidades, sem preços (`web_pp_itens` só é lido com `producao`).
- Etapas de produção: Perfil/Vidro cortado se aplicam quando a fotografia tem componente de papel perfil/vidro (`TEM_PERFIL`/`TEM_VIDRO`, marcação manual); "Portas montadas" vale como montagem. Detalhe em `docs/regras/etapas-producao.md`.
- Plano de corte: o produto pronto não entra na etapa 1; num pedido com produto pronto o corte confirmado não marca "Perfil/Vidro cortado" sozinho.
- Etiquetas, balões do calendário e de Entregas usam a descrição como as outras frentes (cortada em 80/90).

## Decisões desta etapa

- Cálculo só no servidor; a tela guarda só as escolhas e a última resposta.
- `unitarioBase` da fotografia = unitário do motor (já com o desconto fixo, sem a % da linha).
- Removido não é avaliado (nem a condição): continua riscado até "Restaurar".
- Peso: "sem cálculo" (como o Avulso). Importar produto pronto por JSON/PDF: não existe.
- Desconto do cliente: como no Avulso (fixo no item; os demais no fechamento). A tela pede o cálculo com `debug: true` e a resposta traz `diag: { isFixo, descontoCliente }` (só com `debug`; sem dinheiro nem o % do modelo), que liga a trava e o aviso "o desconto do cliente já está nos itens" como nas outras frentes.
- Item reaberto cujo modelo não pôde ser lido: a tela mostra "Modelo indisponível" e não deixa adicionar/atualizar o item (nada é gravado desse estado). "＋ Item acrescentado" recalcula na hora (o valor antigo sai e "Adicionar" trava até o novo chegar).
- Custo no banco (revisão final): documento **sem** produto pronto não consulta `web_pp_itens` ao salvar (novo, atualizar, salvar como novo). Dentro da transação, a fotografia só é lida se a lista do documento de origem tem item `Produto pronto` e só é apagada quando há fotografia lida desse documento ou alguma linha nova vai para `web_pp_itens` (a linha órfã de número reaproveitado pelo VB só colide com a chave única nesse caso; fora dele fica, ignorada por tradução, impressão digital, cópia, PDF e etapas). O excluir sempre apaga. `web_pp_itens` tem índice em `MODELO_ID` (conferência "modelo já usado").

## Antes do uso real (verificações do dono)

1. No MySQL: `SHOW COLUMNS FROM ped_orc_lista_itens` (tamanho de `PRODUTO`, `DESCRICAO` e `TIPO_PRODUTO`: precisam caber 80, 500 e "Produto pronto") e `SELECT @@sql_mode` (em modo estrito texto maior que a coluna dá erro; fora dele corta calado). **Conferido no banco real em 2026-12-02: cabe** (`TIPO_PRODUTO` varchar(70), `PRODUTO` varchar(190), `DESCRICAO` longtext; `sql_mode` não estrito; tabelas `web_pp_modelos` e `web_pp_itens` existem). Ainda não havia item "Produto pronto" gravado em `ped_orc_lista_itens` nessa data.
2. No log do Render, na subida: as linhas de criação de `web_pp_modelos` e `web_pp_itens` sem erro e a migração da permissão `produtos_prontos.gerir` (marcador `permissoes_produtos_prontos`).
3. No VB: abrir, imprimir e listar um orçamento e um pedido que tenham um produto pronto (a linha da lista tem um `TIPO_PRODUTO` novo).
4. No navegador, o caminho completo: criar o modelo do espelho, "Testar", ativar, orçar, salvar, reabrir, editar o modelo (reabrir mostra o aviso de versão; salvar o item editado sem recalcular dá 409), transformar em pedido, comparar o PDF do cliente com a Guia de Produção e conferir as etapas.
5. Entrar como Vendedor e conferir que a resposta de `/calcular_preco` não traz `percentual` nem `soma`.
6. Recarregar sem cache (Ctrl+F5) para aparecer a entrada nova do menu.
7. Salvar um modelo bem grande para ver a mensagem do 413 (corpo maior que o limite).
