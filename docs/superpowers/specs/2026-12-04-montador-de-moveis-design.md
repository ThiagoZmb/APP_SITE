# Montador de móveis (entrega 1) — projeto

Data: 2026-12-04. Situação: aprovado pelo dono, com as correções já incorporadas.

## Intenção

Calcular a medida de portas, frentes de gaveta e basculantes a partir do móvel tem muitas variáveis, que o quadro "Calcular pelo tamanho do móvel" não cobre. O dono quer montar o móvel do zero, peça por peça, com tamanhos e forma de montagem editáveis, de forma visual e interativa (referência: Promob), arrastando peças com "ímã". As frentes calculadas vão para o orçamento. Começar simples.

## Objetivos

1. Montar um caixote simples ou tamponado e obter as medidas certas das frentes.
2. Arrastar peças com ímã; editar qualquer medida por número.
3. Levar as frentes ao orçamento sem redigitar medidas.

Está pronto quando (chapa 18, folga entre frentes 2):
- caixote de A 1200 × L 800, 2 portas, dobradiça reta com tampagem 13: **2 portas de 1190 × 394**;
- o mesmo com curva, tampagem 3: **1170 × 384**; com super-curva (embutida, folga 2 na borda): **1160 × 379**;
- tamponado de A 700 × L 1000 (tamponamento 18 nos quatro lados, caixa interna 18), 2 portas, reta 13: **654 × 476**;
- gaveteiro de A 700 com 4 frentes, tampagem 13: 4 alturas de **171** (ou alturas fixadas e o resto dividido);
- rodapé acrescentado a qualquer um deles não muda nenhuma medida de frente;
- as frentes chegam ao formulário do orçamento e são adicionadas pelo botão de sempre.

## Fora desta entrega

Salvar na biblioteca (entrega 2); portas de correr, móvel de canto, peças inclinadas ou curvas (entrega 3); preço, corte ou lista de MDF; caixa da gaveta, corrediças, dobradiças.

Seria fracasso: exigir programação para um formato novo; uma frente sair maior do que cabe; peça ficar em lugar diferente do que parece na tela; preço calculado por caminho diferente do orçamento.

## Maneiras consideradas

Quanto à biblioteca: (a) modelos fixos programados: rápido, mas formato novo exige programação; (b) **montador por divisão do vão**: escolhida pelo dono, depois ampliada por ele para montagem peça por peça; (c) fórmulas no Produtos prontos: exige escrever fórmulas e gera um produto por componentes, não itens de porta.

Quanto à tela: (1) desenho de frente em 2D com 3D ao lado: preciso e bom no toque, pouco parecido com o Promob; (2) 3D arrastando em qualquer direção: o mais parecido, mas erra profundidade sem perceber; (3) **3D que abre de frente, arrastar muda altura e largura, profundidade automática e editável, girar para conferir**: escolhida pelo dono.

## O que o dono disse

- MDF de 9, 12, 15 e 18 mm.
- **Caixote simples:** caixa comum com fixação normal das portas.
- **Tamponado:** caixa de madeira revestida; o revestimento interno fica recuado 20 mm em regra; as portas são fixadas nos MDFs internos e de frente parecem embutidas.
- Frentes de gaveta: vão dividido pela quantidade, com 2 a 3 mm entre elas.
- Portas de correr em segundo plano.
- **O rodapé não conta na medida do móvel**: fica à parte.
- **Cada dobradiça tem uma tampagem sobre o MDF:** super-curva (slim) deixa a porta embutida; curva (alta) cobre de 0 a 5 mm; reta (baixa) cobre de 5 a 15 mm.
- Tamponamento (imagens do dono): caixa interna, em geral branca, revestida por fora por chapas em geral na cor das portas; as portas ficam por dentro do revestimento.

## Proposta de funcionamento (decisões minhas, salvo onde dito)

### Tela
Camada em tela inteira dentro de `orcamentos.html`, aberta por um botão "Montar móvel" em "Medidas e quantidade" (giro, basculante e frente de gaveta). O quadro atual continua.

```
┌ Peças ──────┬──────── móvel em 3D ────────┬ Selecionado ──────┐
│ Lateral     │   ┌───────────┬──────────┐  │ Prateleira        │
│ Tampo/Base  │   │───────────┤  porta   │  │ Largura    764    │
│ Prateleira  │   │  gaveta   │          │  │ Profund.   480    │
│ Divisória   │   │  gaveta   │          │  │ Espessura  18     │
│ Fundo       │   └───────────┴──────────┘  │ Altura do piso 400│
│ Rodapé      │  [Frente] [Girar] [Abrir]   │ [Duplicar][Apagar]│
│ Porta       │  [Desfazer] [Cotas]         │                   │
│ Gaveta      │                             │ Frentes: 2 portas │
│ Basculante  │                             │ 1190 × 394        │
│             │                             │ [Levar ao orçam.] │
└─────────────┴─────────────────────────────┴───────────────────┘
```

Em tela estreita os painéis laterais vão para baixo. Arraste por Pointer Events (mouse e dedo). Medidas sempre Altura × Largura × Profundidade. Nenhum valor em dinheiro na camada.

### Começo
Altura, largura e profundidade externas (**sem o rodapé**), e um ponto de partida: **Caixote simples**, **Tamponado** ou **Vazio**. O caixote nasce com laterais, tampo, base e fundo; tudo pode ser apagado.

### Peças
Todas são blocos alinhados aos eixos, com espessura de 9, 12, 15 ou 18 (padrão 18; fundo 9). Editáveis: medidas, posição, espessura. Tampo e base: "entre as laterais" (padrão) ou "por cima das laterais". Rodapé: peça à parte, **abaixo** do móvel, com altura e recuo; não entra na altura digitada nem nas contas (a altura total com rodapé aparece só como informação). Para as frentes, a base é a borda de baixo.

Prateleira nasce **interna** (recuada 20 mm, não divide as frentes) e pode ser marcada "divide a frente". Divisória sempre divide.

### Ímã
Ao arrastar, a peça encosta em faces, bordas e centros das vizinhas quando fica perto (cerca de 10 px na tela); linha-guia mostra o alinhamento; segurar Alt desliga. Prateleira, divisória, tampo, base e fundo soltos num vão se esticam até os limites dele.

### Limites guardados
Cada borda de uma peça esticada guarda **a quem está presa** (peça vizinha ou borda do móvel). Mudar a altura ou a largura do móvel, ou mover uma divisória, reajusta as presas. Medida digitada solta a borda correspondente. Isso é a base da biblioteca da entrega 2.

### Frentes (porta, gaveta, basculante)
Soltas num vão, ocupam o vão inteiro delimitado pelas peças que dividem a frente. Uma segunda frente no mesmo vão divide o espaço: portas lado a lado; gavetas empilhadas; basculante empilhado. Alturas (ou larguras) iguais por padrão; qualquer uma pode ser fixada e as demais dividem o resto. As bordas da frente podem ser arrastadas e presas a outra peça. Cada vão divide as frentes numa só direção; para misturar (gaveta em cima de duas portas sem prateleira) existe a peça **Divisão de frentes (sem chapa)**, que separa o vão sem acrescentar MDF e vale como folga entre frentes.

Cada porta tem o lado da dobradiça (esquerda ou direita), usado no "Abrir" e mostrado na lista de pendentes.

#### Dobradiça e tampagem

Cada porta e basculante tem um tipo de dobradiça e uma tampagem **T** (quanto a frente cobre o MDF):

| Dobradiça | T | Inicial (do dono) |
|---|---|---|
| Reta (baixa) | 5 a 15 | 13 |
| Curva (alta) | 0 a 5 | 3 |
| Super-curva (slim) | embutida: não cobre | — |

Frente de gaveta não tem dobradiça: escolhe direto "sobreposta" (T, 0 a 15, inicial 13) ou "embutida". A escolha vale para o móvel todo e pode ser trocada em cada frente.

Conta a partir do **vão interno** (entre as faces do MDF):
- sobreposta (reta, curva): cada borda = vão interno **mais T**. Não há outra folga na borda: o que sobra da chapa (espessura − T) é a folga aparente. T nunca passa da espessura da chapa;
- embutida (super-curva): cada borda = vão interno **menos a folga na borda** (2, editável);
- **cada uma das quatro bordas é independente** (dono): dobradiça/tampagem escolhida por borda, começando todas iguais à da frente;
- chapa que divide dois vãos: cada frente cobre conforme **a dobradiça daquela borda** (dono). Se as duas coberturas mais a folga entre não couberem na chapa, as duas são limitadas a (espessura − folga entre) ÷ 2, arredondado para baixo, e a tela avisa quais frentes foram limitadas e sugere a dobradiça curva (limite e aviso: decisão minha, para a frente nunca sair maior do que cabe);
- entre frentes do mesmo vão: folga entre (2, editável; usual 2 a 3);
- resultado arredondado para baixo, em mm.

### Tamponado
Opção do móvel, ligada ou desligada em cada um dos quatro lados (esquerdo, direito, cima, baixo). É um revestimento por fora da caixa interna, com espessura própria (18), encostado nela e avançando à frente: a caixa interna fica recuada em profundidade (20, editável), para a face da porta alinhar com o revestimento. A altura e a largura digitadas são as externas, **com** o tamponamento. As frentes são calculadas sobre o vão interno da caixa, pela mesma regra de dobradiça e tampagem; nada cobre o revestimento. Cores do revestimento e do interior são escolhidas à parte (só visual; interior branco de início). **Exemplo com os valores do dono: 654 × 476.**

### Visual
Reaproveita o Three.js já usado (`desenho3d.js`) e o acabamento de `apresentacao_realismo.js` quando couber. MDF com uma cor escolhida (só visual); frentes como quadro de alumínio com vidro de 4 mm. Cotas em vermelho sobre o desenho. "Abrir" abre portas, gavetas e basculante.

### Levar ao orçamento
As frentes são agrupadas por tipo e medida. A lista de pendentes fica no formulário. "Usar" num grupo troca a frente, escreve Altura, Largura e Qtd e dispara os eventos do formulário (como o quadro atual). A pessoa escolhe perfil, puxador, revestimento e posição do puxador e adiciona pelo botão de sempre, com preço e Livro de regras como hoje. Ao usar o grupo seguinte, as escolhas de perfil, acabamento, puxador e revestimento do último adicionado são repetidas, editáveis. O grupo é marcado como feito depois de adicionado. Duas portas de giro iguais no mesmo vão, com dobradiças para fora, formam um par: os pares da mesma medida viram um grupo com Qtd = número de folhas e "Par de Portas" marcado. Portas avulsas agrupam também pelo lado da dobradiça. Furos e posição do puxador continuam sendo escolhidos no formulário.

### O que é guardado
Nada no banco e nenhuma rota nova. O móvel em montagem fica como rascunho no navegador (um só), para não se perder ao fechar. O item do orçamento não guarda ligação com o móvel. Permissão: a mesma da tela de orçamentos.

## Restrições
HTML/CSS/JS sem build; CSP por página; `DESIGN.md` e `tema.css`; só web.

## Estrutura sugerida e testes
- `calculo/movel.js` (puro, navegador e Node): modelo de peças, limites presos, ímã, vãos, medidas das frentes, agrupamento. Testado com `node:test`, incluindo os números de "Está pronto quando".
- `montador3d.js/.css`: cena, arraste e painéis.
- Ligação em `orcamentos.html`.
- Conferir visualmente no Edge headless; dizer claramente o que não foi testado em aparelho real.

## Fica a cargo de quem construir
Organização interna do código, aparência dos controles dentro do `DESIGN.md`, quantidade de passos do desfazer, distância exata do ímã.
