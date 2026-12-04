# 3D interativo no próprio quadro do orçamento

Data: 2026-12-04. Situação: aguardando aprovação do dono.

## Para que serve

Montar a porta olhando e mexendo nela, ao lado do formulário, sem abrir a apresentação em tela inteira. Pedido do dono: ficar mais interativo, sem ambientes, mostrando só o que é da porta.

## O que a tela faz

No quadro "Visualização em tempo real", os botões **2D** e **3D** trocam o desenho no mesmo lugar. Vale para giro, basculante, frente de gaveta e correr.

- Aparecem só as folhas, com perfil, acabamento, vidro, divisores, puxador, furos e, no correr com sistema, os trilhos. Sem cômodo, móveis ou pessoa.
- Muda na hora conforme o formulário é preenchido, sem perder o ângulo de visão.
- Arrastar fora das peças gira; roda ou pinça aproxima; botões "Frente" e "Perspectiva".
- Toque curto numa folha abre ou fecha (gira, bascula, puxa a gaveta ou corre no trilho).
- A apresentação em tela inteira continua num botão à parte, **Ver no ambiente**.

### Puxador

- **Escolher a posição:** com o botão 🎯 ligado, aparecem as posições possíveis na porta, como no 2D, e o clique escolhe. Valem as mesmas travas (lado da dobradiça, correr só nas laterais, até 2 por folha).
- **Mover (puxador menor que o lado):** segurar e arrastar. Ele desliza pelo lado e mostra a distância. A até 15 mm do superior, do centro ou do inferior, encaixa. Solto perto de outro lado permitido, passa para ele.
- **Digitar:** um campo "Distância do puxador (mm)" por puxador, para o valor exato.
- **Medida:** nas laterais, do topo da folha até o começo do puxador; no topo e na base, da esquerda (olhando de frente) até o começo do puxador. Só milímetros inteiros.
- Puxador em toda a extensão não se move.
- Par de portas: as duas folhas ficam espelhadas, com a mesma distância. Folhas independentes: cada uma tem a sua.

### Furos

- Arrastar um furo existente ao longo do lado muda o valor no formulário, em milímetros inteiros, respeitando a referência escolhida (topo → base ou base → topo).
- A lista de furos é a mesma em todas as folhas: mover em uma move em todas.
- Criar, apagar e trocar o lado continuam no formulário.

## A distância do puxador gravada

- Sem distância informada, o item se comporta como hoje. Itens já gravados não mudam.
- O nome da posição continua sendo um dos atuais (o mais próximo: superior, centro, inferior; ou esquerda, centro, direita). **O preço não muda**, porque a conta só considera o lado, a quantidade e se é total.
- A distância é gravada com o item, volta ao reabrir e acompanha cópia e transformação em pedido. Excluir o documento apaga.
- Aparece no desenho 2D (e, por isso, no desenho do PDF), na linha "Posição" do PDF e da Guia de Produção ("Lateral Direita Superior, a 250 mm do topo") e na apresentação em tela inteira.
- Escolher outra posição no 2D apaga a distância daquele puxador. Se a porta ou o puxador mudar de tamanho e a distância não couber, ela é ajustada e a tela avisa. O servidor recusa distância que passe da folha (regra nova no Livro de regras).

## Fora deste projeto

- Interagir com divisores, vidro, perfil, acessórios (fica para depois).
- Criar ou apagar furos pelo 3D.
- Alterar preço, corte de perfil, etiquetas ou ambientes.
- Guardar a distância do puxador em kits de porta de correr.

## O que seria um fracasso

- O 3D mostrar uma posição e o PDF ou a produção receberem outra.
- Abrir um item antigo e algo mudar de lugar ou de valor.
- O 3D travar o formulário ou impedir o uso do 2D quando o navegador não tiver WebGL.

## Caminhos considerados

| Caminho | A favor | Contra |
|---|---|---|
| A. Arrastar com encaixe nas três posições atuais | rápido; nada novo gravado | não permite altura exata |
| **B. Posição livre com a medida gravada (escolhido pelo dono)** | posicionamento real; a produção recebe a medida | precisa gravar, copiar e imprimir a medida |
| C. Livre só no 3D, sem gravar | barato | desenho e produção divergiriam (descartado) |

## Como construir (decisões minhas, para quem for programar)

- Visualizador próprio no quadro, reaproveitando `desenho3d.js` (`criar`, `montarCaixas`) e os movimentos de abertura de `apresentacao_regras.js` / `apresentacao_cena.js`. Parte pura (arraste, encaixe, limites) separada e testada no Node.
- O formulário continua sendo a única fonte: o 3D chama as mesmas funções do 2D (`definirPosicaoPuxador`, `alternarPuxadorCorrer`, campos de furo).
- Distância em tabela nova `web_puxador_posicao` (documento, item, folha, posição, distância), seguindo o caminho de `web_pp_itens` (salvar, copiar, transformar, excluir, entrar na leitura do PDF).
- O PDF do portal do cliente usa o mesmo desenho e o mesmo texto de posição.
- Entregas: (1) 3D no quadro com girar, abrir, escolher posição e arrastar furos; (2) arraste livre do puxador com a medida gravada e impressa.

## Verificação

Testes no Node para as contas e a gravação; conferência visual no Edge sem janela. Ficam por testar por uma pessoa: celular ou tablet, MySQL real e impressão do PDF.
