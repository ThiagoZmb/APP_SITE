# Mover o armário no 3D (cenário "Armário")

## Intenção
O dono precisa mudar a posição do armário dinamicamente na aba 3D de `orcamentos.html`. O armário não é girado à mão e fica sempre encostado numa parede.

## Objetivos
- Cenário "Armário" com três paredes: fundo, esquerda e direita.
- Ctrl + clique seleciona o armário (contorno laranja, como nos ambientes importados); arrastar o move.
- Arrastando para uma parede lateral, o armário se vira sozinho de frente para o ambiente, com as costas na parede.
- Porta, abertura (botão, barra e arrasto com a mão), cotas, trilhos e sombras acompanham o armário.
- Botão "Voltar ao lugar".

## Fora do escopo
- Giro manual; armário solto no meio do cômodo.
- Gravar a posição (ao fechar o 3D, volta ao original).
- Cenários de vão, divisória e ambientes importados.
- Escolher medidas do cômodo.

## Regras
- Sem atravessar paredes: para no chão e nos cantos.
- Altura (decisão proposta): arrastar para cima suspende o armário na parede; perto do chão, ele assenta na altura original. Basculante e gaveta seguem a mesma regra, partindo da altura que já têm.
- Cômodo: a parede do fundo mantém a largura de hoje; as laterais saem das pontas dela para a frente e têm profundidade suficiente para o armário inteiro.
- A pessoa continua no cômodo e sai da frente se o armário ocupar o lugar dela.
- "Frente" e "Perspectiva" enquadram a frente do armário na parede em que ele está. A parede lateral que ficar entre a câmera e o armário não pode escondê-lo.
- Sem dinheiro na cena; nada novo no banco ou no servidor.

## Abordagens
- **A. Só a parede atual:** mais simples, mas não leva o armário a canto ou parede lateral.
- **B. Três paredes (escolhida pelo dono):** mostra o móvel onde o cliente pretende pô-lo; exige que cotas, abertura e vistas acompanhem a orientação.

## A cargo de quem implementar
Como aplicar a transformação (de preferência um grupo único para armário, folhas, trilhos e cotas), cálculo puro e testável da parede, posição e limites, e a verificação no Edge headless nas três paredes, com giro, correr, basculante e gaveta.
