# Medidas elásticas no montador (MDF e estrutura de alumínio): desenho

Data: 2026-12-08. Pedido do dono. Entrega 1 de 2. A entrega 2 (juntar itens da biblioteca no mesmo 3D, com união pelo ímã) vem depois, num desenho próprio.

## 1. Intenção e o porquê

Hoje a medida total (A × L × P) é o ponto de partida dos dois montadores: o usuário digita a medida e as peças nascem e se movem **dentro** dela (`calculo/movel.js` `porPosicao`/`limites`; `calculo/estrutura.js` `posicionar`/`moverNosEixos`; `definirComprimento` recusa passar da estrutura). Mudar a medida total depois só troca os três números (`redimensionar` nos dois arquivos). As peças ficam presas à face de onde estão ancoradas e, se saírem, viram erro ("A peça ficou fora do móvel.", "Barra nº N fora da estrutura."). Para o dono isso é confuso. A medida engessada atrapalha a montagem peça por peça, e mudar a medida total "corta as peças e bagunça tudo".

O que o dono quer, nas palavras dele:
- **Ele decide o tamanho das peças e a estrutura acompanha.** A medida total é a soma/contorno das peças e não limita a montagem.
- **Depois de montado**, se ele mudar a medida total, aí sim as peças se reajustam para caber nessa medida absoluta, "respeitando o formato e os descontos de cada peça nos encontros".
- Reajuste **proporcional** (escolha do dono, opção A): numa estante de 1200 com divisória no meio, mudar para 1500 leva a divisória a 750 e os dois vãos crescem igual.

## 2. Abordagens consideradas

1. **Caixa elástica (escolhida pelo dono).** A caixa (A × L × P) continua existindo no modelo, mas deixa de limitar. Ela se ajusta sozinha ao contorno das peças a cada edição, e só a edição explícita de A × L × P reajusta as peças, na proporção. Mantém as ligações atuais (peça presa à caixa ou a outra peça, descontos 45°/90°, tamponamento), o formato salvo e a biblioteca. É a menor mudança.
2. **Sem caixa (coordenadas próprias por peça, total = contorno sempre).** Seria reescrever os dois montadores. As ligações que dependem da caixa ("de lateral a lateral", barra até a face) teriam de ser refeitas pelo ímã, e os móveis salvos precisariam de conversão. Descartada: custo e risco altos, sem ganho visível.
3. **Chave "medida livre / medida fixa" por móvel.** Mantém o modo atual e acrescenta o novo. Descartada: o dono disse que a medida total não pode ser engessada, e a chave só acrescentaria uma escolha.

## 3. Objetivos

- **G1. A montagem não é limitada pela caixa.** Nos dois montadores, mover, esticar, inserir ou digitar a medida de uma peça da "casca" nunca é barrado nem cortado pela medida total. Casca = no MDF, lateral, tampo, base e tamponamento; na estrutura, toda barra. Se a peça passa de uma face, a caixa cresce naquela direção.
- **G2. A medida total acompanha as peças.** Depois de cada edição (menos a edição explícita de A × L × P), a caixa passa a ser o contorno das peças. Se a peça mais externa de um lado recua, a caixa recua com ela. Os campos A × L × P da tela mostram esse valor, atualizado na hora.
- **G3. Edição explícita de A × L × P = reajuste proporcional.** Em cada eixo que mudou:
  - espessuras de chapa, seções de perfil, recuos, folgas e tamponamento **não** mudam;
  - o **centro** de cada peça interna (divisória, prateleira, barra intermediária) vai para a mesma fração da caixa em que estava (a divisória no centro de 1200 vai ao centro de 1500);
  - peça encostada numa face continua encostada nela; peça presa a outra peça continua presa;
  - comprimentos e larguras fixados pelo usuário (`comprimento` da barra, `fim: { mm }` das peças MDF) crescem ou encolhem na mesma proporção do vão que ocupam;
  - depois disso o `resolver` de sempre recalcula os cortes, e os descontos dos encontros (45°/90°, tampado) saem como antes.
- **G4. Nada some nem fica "fora".** Com a caixa elástica, o erro "fora do móvel/estrutura" deixa de aparecer em uso normal. Ele continua no `resolver` como proteção, mas a edição nunca deve produzi-lo.
- **G5. Móveis já salvos abrem iguais.** O formato salvo não muda (`altura`, `largura`, `profundidade` continuam gravados e passam a ser o contorno). Ao abrir, aplica-se uma vez o ajuste ao contorno de G2. Um móvel salvo que tenha uma folga sem peça numa face pode encolher, e isso é aceito.

## 4. Não objetivos

- Juntar itens da biblioteca no mesmo 3D (entrega 2).
- Mudar preço, lista de materiais, frentes calculadas, regras de dobradiça ou de rodapé, além do que decorre das novas medidas.
- Mudar o servidor, a rota `/moveis` ou a tabela `web_moveis`. A mudança é só em `calculo/` (UMD) e na tela.

## 5. Antiobjetivos (seria falha mesmo funcionando)

- Medida de peça que o usuário digitou mudar **sem** ele ter mexido em A × L × P.
- Peça cortada, sumida ou com erro depois de mudar a medida total.
- Divisória ou barra intermediária "grudada" num lado depois do reajuste (é proporcional, não por âncora).
- Móvel salvo abrindo diferente do que foi montado, salvo o caso de folga vazia de G5.

## 6. Restrições

- Funções de `calculo/movel.js` e `calculo/estrutura.js` continuam puras (nunca alteram a entrada) e com o mesmo formato de retorno `{ ok, movel|estrutura }` / `falha(...)`.
- Medidas: o MDF segue em mm inteiros; a estrutura segue com `comprimento` até 0,1 mm (`decimalMm`). Arredondamento depois do reajuste: o mesmo de cada montador.
- `MEDIDA_MAX` continua valendo para a caixa. Uma edição que faria a caixa passar dela é recusada com mensagem, sem gravar nada.
- O redimensionamento explícito que não cabe é recusado com mensagem, sem gravar nada. Exemplo: menor que a soma das espessuras e seções no eixo, ou peça interna que ficaria com vão ≤ 0.
- Desfazer continua desfazendo cada passo (crescer ou encolher a caixa faz parte do mesmo passo da edição que o causou).
- Regras do dono que continuam valendo: altura antes da largura na tela; vidro sempre 4 mm; peça bloqueada não se mexe por arraste; rodapé nunca entra em medida.
- Testes com `node:test` em `test/`, sem banco.

## 7. O que já foi decidido sobre o como

- Caixa elástica (abordagem 1); reajuste proporcional (opção A); vale para MDF e estrutura de alumínio.
- **A estrutura acompanha (decisão do dono, opção A):** quando uma peça da casca passa de uma face, a face vai junto. O que está encostado nela (`de: 'fim'` com mm 0, ou `de: 'inicio'` com mm 0 quando cresce para o início) se desloca para a nova face. O que está preso à caixa ou a essas peças (`ref: 'caixa'`, `ref: <id>`) estica até lá. Exemplo: estrutura de 1200 com montantes nas pontas e três travessas entre eles; digitar 1500 numa travessa leva o montante da direita a 1500 e estica as outras duas. No MDF, subir o tampo estica as laterais. As peças que não estão encostadas na face que andou ficam paradas na tela (nada é reajustado em proporção; proporção só na edição explícita de A × L × P). Por isso a frase "nada se move na tela" da decisão sobre crescer para o início vale para as peças não encostadas naquela face.
- **Decisão minha (Claude):** peças **internas** do MDF (prateleira, divisória) continuam presas entre laterais, tampo e base (regra atual de `limites`). Elas não empurram a caixa. Quem empurra é a casca. Motivo: a peça interna já é medida pelo vão entre as peças que a cercam, e empurrar a lateral por meio de uma prateleira seria inesperado. A casca é livre.
- **Decisão minha:** crescer para o lado do início (esquerda, baixo, trás) desloca a origem. As peças ancoradas em `de: 'inicio'` recebem o acréscimo, para que nada se mova na tela, só a caixa.
- **Decisão minha:** peça bloqueada mantém o próprio tamanho (comprimento/largura fixos) no reajuste proporcional, mas a **posição** acompanha a proporção. Sem isso ela ficaria fora do móvel ou atravessaria outra peça.
- **Decisão minha:** móvel sem nenhuma peça (modelo "vazio" recém-criado) mantém a caixa digitada até a primeira peça entrar.
- **Decisão minha (critério do proporcional):** peça com `pos.mm = 0` (MDF) ou `pos[eixo].mm = 0` (estrutura) está **encostada** na face e continua encostada. Qualquer outro valor é posição e vai na proporção, pelo centro. Isso vale também para barra a 20 mm da frente: ela vai a 25 se a profundidade crescer 25%. Recuos fixos são só os campos próprios de recuo (`tamponado.recuo`, `recuoFrente`) e as folgas. Na G3, "barra intermediária" = barra não encostada.
- **Decisão minha (o que entra no contorno):** MDF = chapas da casca + tamponamento (frentes, fundo e rodapé não entram, como hoje). Estrutura = só as barras (vidro sobreposto, LED e acessório não aumentam a medida). Assim A × L × P continua significando o que significa hoje para o orçamento.
- **Decisão minha:** a casca não atravessa peça interna. Ao puxar uma lateral, tampo ou base para dentro, ela para na peça interna mais próxima, como o limite atual faz com as internas.
- **Decisão minha:** se o ajuste ao abrir (G5) mudar alguma medida, a tela avisa ("Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura") e o móvel fica como alterado (salvar grava o novo). Se nada mudar, é invisível.
- Na tela, os campos A × L × P continuam editáveis e mostram o contorno atual. Um texto curto perto deles avisa: "Ao mudar a medida total, as peças se ajustam na proporção." O Desfazer volta o reajuste.

## 8. Deixado para quem constrói

- O algoritmo do ajuste ao contorno (G2). Um caminho natural: resolver, calcular o contorno dos blocos/barras resolvidos, mover as faces sem peça presa a elas até o contorno e repetir até estabilizar (peças presas à caixa sempre alcançam a face). Garantir que termina.
- A fórmula exata do reajuste proporcional de cada tipo de âncora (`pos.de` início/fim, `ini`/`fim` com `mm`, `comprimento`), respeitando os invariantes de G3.
- Onde, na tela, chamar o ajuste depois de cada edição (`montador_tela.js`, `montador_paineis.js`, `estrutura_tela.js`, `estrutura_paineis.js`), e como as cotas ao vivo mostram a caixa crescendo durante o arraste.
- Vidros, LEDs e acessórios da estrutura: vidros já derivam dos vãos; LEDs e acessórios seguem a mesma regra de posição proporcional das barras.
- Atualizar `docs/regras/montador-movel.md` e `docs/regras/estrutura-aluminio.md`. A frase "Peça que fica fora do móvel vira erro" e "lateral, tampo e base ficam dentro da caixa" mudam. Atualizar também o resumo do CLAUDE.md.
- Testes: exemplos de G3 (divisória 1200 → 1500 no centro; estante com barras a 45° e 90° mantendo os descontos), G1/G2 (arrastar lateral para fora cresce; recolher encolhe; crescer para a esquerda não mexe nada na tela), G5 (móvel salvo antigo abre igual) e recusas (abaixo do mínimo, acima de `MEDIDA_MAX`).

## 9. Verificação

Testes de unidade das funções puras, mais conferência no Edge headless com API simulada, como nas entregas anteriores do montador. Teste em aparelho real fica pendente e precisa ser dito no fim.
