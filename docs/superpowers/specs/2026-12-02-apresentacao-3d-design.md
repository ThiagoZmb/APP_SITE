# Apresentação 3D no ambiente (cenários prontos)

Data: 2026-12-02. Situação: aguardando aprovação do dono.

## Intenção

Durante a venda, o vendedor mostra ao cliente a porta instalada num ambiente e **se mexendo**, para o cliente entender como ela vai funcionar num armário, numa divisória de ambientes etc. É ferramenta de apresentação ao vivo: precisa ser rápida e dinâmica, **não** fotográfica. Hoje o 3D (`desenho3d.js`) mostra a porta solta num fundo escuro, parada, e desenha as folhas de correr afastadas uma da outra.

## Objetivos

- Abrir a apresentação a partir do item que está no formulário do orçamento, sem montar nada à mão.
- Cenários que se ajustam às medidas: **Armário**, **Divisória de ambientes**, **Vão na parede**.
- Abrir e fechar a porta com movimento correto para cada frente.
- Escolher opções de abertura, girar, aproximar e trocar de cenário ao vivo, no computador (mouse) e no tablet (toque).

## Fora de escopo

- Render fotográfico, texturas fotográficas, foto da casa do cliente.
- Desenhar planta, arrastar paredes ou móveis (montador estilo Promob). Evolução futura.
- Ajustar o ambiente (pé-direito, posição do vão, medidas da sala) e os descontos/folgas da porta sobre o armário. Ficam para uma segunda etapa.
- Gravar a apresentação; mudar PDF, desenho 2D, item, acessórios, preço ou banco. Nenhuma tabela nova e nenhuma gravação.
- Vários itens do orçamento na mesma cena.
- Frentes Serralheria, Avulso e Produto pronto.
- Simular ferragens (amortecedor, pistão, articulador) ou conferir se a porta funciona mecanicamente.

## O que não pode acontecer (anti-objetivos)

- Aparecer **qualquer preço, desconto ou dado interno** na tela de apresentação: o cliente está olhando.
- A porta se mexer de um jeito que a porta real não faz (dobradiça do lado errado, folhas atravessando uma à outra).
- O vendedor precisar preencher campos novos para a cena aparecer.
- A apresentação alterar o formulário, o rascunho ou o item.

## Abordagens consideradas

| | O que é | A favor | Contra |
|---|---|---|---|
| **A. Cenários prontos** (escolhida) | Cenário paramétrico em volta das medidas do item | Zero preparação na frente do cliente; base para evoluir | Não reproduz a planta do cliente |
| B. Cenários editáveis | A + pé-direito, largura da parede, posição do vão, móveis ligáveis | Mais parecido com a casa | Mais campos durante a conversa |
| C. Montador de ambientes | Paredes e móveis arrastáveis | Flexível | Projeto muito maior; quebra o ritmo da venda |

O dono escolheu a **A**, "depois evoluímos".

## Desenho

### Entrada e tela

- A tela continua abrindo no **2D**, como hoje. O 3D é opcional (decisão do dono).
- Escolher **3D** entra em "outra dinâmica": um modo de apresentação com ambiente, movimento e opções de abertura. Proposta: ocupa a tela inteira e substitui o 3D pequeno de hoje; fechar (✕ ou Esc) volta ao 2D com o formulário como estava.
- A cena é uma fotografia do formulário no momento de abrir. Para mudar perfil, vidro ou medida: fechar, mudar, abrir de novo.
- Sem altura e largura, o modo avisa o que falta.

```
┌ Apresentação ─ Porta de correr · Altura 2200 × Largura 2000 ───── ✕ ┐
│ [Armário] [Divisória de ambientes] [Vão na parede]                  │
│ Abertura: [Recolher à esquerda ▾]                                   │
│                          (cena 3D)                                  │
│ [Abrir] Fechada ○────────● Aberta     [Frente] [Perspectiva]        │
│ [Outro lado] [Pessoa ✓]   Parede ○○○○   Móvel ○○○○                  │
└─────────────────────────────────────────────────────────────────────┘
```

### O que se desenha por frente

| Frente | Portas na cena | Cenários |
|---|---|---|
| Giro, sem par (Qtd 1, 2 ou mais) | **uma** porta, representando a configuração, abrindo para a direita ou esquerda | Armário (inicial), Divisória, Vão na parede |
| Giro, par | **duas**, abrindo para lados opostos | somente Armário |
| Basculante | **uma**, abrindo para cima ou para baixo | somente Armário |
| Frente de gaveta | **uma**, saindo para a frente do móvel | somente Armário |
| Correr | de 1 até a Qtd (limite: o que o sistema cadastrado permite) | Armário (inicial), Divisória, Vão na parede |

Quando folhas de giro sem par têm configurações diferentes entre si, um seletor "Folha 1, 2..." escolhe qual é representada.

- **Armário:** caixa em volta da porta, encostada na parede, profundidade 600 mm (aéreo, no basculante: 350 mm, a 1450 mm do piso), com interior visível ao abrir.
- **Divisória:** parede que separa dois ambientes, com piso e poucos volumes simples de cada lado. "Outro lado" leva a câmera ao segundo ambiente.
- **Vão na parede:** parede, piso e o vão.
- Silhueta de pessoa de 1700 mm, ligável. Cores de parede e móvel em poucas opções; a última escolha fica no navegador.

### Movimento

Controle deslizante de fechada a aberta, botão Abrir/Fechar com animação e clique numa folha para mover só ela.

- **Giro:** dobradiça no lado que o orçamento conhece (`ladoFuroDaFolha`; **esquerda = olhando a porta de frente**, confirmado pelo dono), até 100°, para a frente. Sem furos nem puxador, vale o padrão do orçamento.
- **Basculante:** dobradiça em cima ou embaixo, pelo mesmo critério, até 90°.
- **Frente de gaveta:** a gaveta sai para a frente, cerca de 400 mm, sem bascular.
- **Correr:** segue o **kit gravado no banco** (decisão do dono). Folhas sobrepostas pelo transpasse, cada uma na sua raia; nunca uma atravessa outra.
  - Raias saem dos **trilhos que estão nos acessórios** do item: quantidade do trilho superior, vezes 2 quando o nome diz "Duplo". Sem sistema: duas raias.
  - Os nomes de configuração cadastrados no banco (`config_sistema_correr.CONFIG`) **não são usados** (decisão do dono: partir do zero).
  - O seletor **Abertura** oferece só o que é fisicamente possível com aquelas portas e raias (tabela abaixo). Trocar vale só para a cena.

| Abertura | Quando aparece | Movimento |
|---|---|---|
| Recolher à esquerda / à direita | 2 ou mais portas e 2 ou mais raias | Uma porta fica parada no lado escolhido e as outras correm para junto dela. Com menos raias que portas, recolhe só até onde duas portas da mesma raia não se chocam (abertura parcial) |
| Do centro para os lados | 4 ou mais portas (quantidade par) e 2 ou mais raias | As centrais correm para as pontas, por cima das externas |
| Afastar para fora do vão | 1 porta (para um lado) ou 2 portas em 1 raia (cada uma para um lado) | As portas correm por fora do vão, diante da parede ou da lateral |

  - Com 3 ou mais portas em 1 raia, a cena mostra as portas fechadas e avisa o vendedor que não há movimento possível.
- Botão **"Inverter lado"**: troca o lado de abertura só na cena (giro sem par e correr com 1 folha).

### Aparência

- Porta: o mesmo perfil, seção cadastrada, cor do acabamento, divisores e puxadores do 3D atual.
- Revestimento pelo nome: contém "espelho" = reflexivo prateado; "fumê" = cinza escuro translúcido; "bronze" = marrom translúcido; "leitoso", "branco" ou "pintado" = quase opaco; "mdf" = opaco; os demais = vidro incolor como hoje. Espessura de vidro sempre 4 mm. Para vidro pintado, leitoso e MDF, o tom segue a "Cor do revestimento" do formulário quando o nome da cor for reconhecido; senão, tom neutro.
- Ambiente: cores chapadas, luz e sombra suaves, visual limpo conforme `DESIGN.md`.

## Restrições

- HTML/CSS/JS puro, sem build; Three.js 0.149.0 já carregado sob demanda com SRI; respeitar a CSP; nada de bibliotecas ou imagens externas novas.
- Nada muda no servidor: tudo sai do que a tela já tem.
- Reaproveitar `montarCaixas` (`desenho3d.js`) e a leitura do formulário (`geometria3D()`). Código novo em arquivos próprios; o 2D e a captura do PDF não mudam de comportamento.
- Montagem da cena e posição das folhas em funções puras testáveis no Node (`node:test`).
- Altura sempre antes da largura nos textos.
- Fluidez num computador comum e num tablet; sem WebGL, a aba 3D avisa e o 2D segue.

## Como saber que deu certo

- Com um item de correr preenchido, escolher 3D abre o armário com a porta no lugar, e Abrir mostra as folhas passando uma pela outra conforme a configuração.
- Giro e basculante abrem pelo lado certo; a gaveta sai para a frente.
- Nenhum valor em dinheiro na tela.
- Teste visual real no navegador, no PC e num tablet.

## A critério de quem construir

Nomes dos arquivos, curvas e duração da animação, paletas, geometria dos volumes de mobiliário e da silhueta, enquadramento da câmera.
