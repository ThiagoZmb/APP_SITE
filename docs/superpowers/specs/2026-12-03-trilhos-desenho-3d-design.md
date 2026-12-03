# Desenho 3D também para Trilhos (aprovado pelo dono em 2026-12-03: opção A)

## Intenção
Produtos da classe `Trilhos` precisam da aba "Desenho 3D", como os da classe `Perfil`, e o 3D do orçamento deve mostrar o trilho com a forma real.

## Objetivos
- Aba "Desenho 3D" em `produtos.html` para classe `Trilhos` gravada: imagem, desenho automático pela imagem, ajuste manual, prévia, salvar e remover.
- Seção de trilho sem canal do vidro, sem vidro e sem junta (corte sempre reto). Contorno, vazados, parede e cores por acabamento como no perfil.
- A leitura por imagem de um trilho não pede nem exige canal do vidro. Um corte de trilho duplo é UM desenho só (os dois canais fazem parte do contorno).
- 3D do orçamento (aba 3D nas duas vistas: `desenho3d.js` e a apresentação no ambiente) desenha trilho superior e inferior do sistema de correr com a seção cadastrada, extrudada no comprimento do vão, com a cor do acabamento.

## Não objetivos
- Bandeira de acabamento e outros itens não ganham desenho no 3D nesta versão (a aba aparece neles, pois são da classe Trilhos).
- Preço, peso, corte e PDF não mudam. Nenhuma tabela do VB muda. Perfil continua exatamente como hoje (trilho sem desenho continua como bloco).

## Abordagens
- A (escolhida): reaproveitar `web_perfil_secoes`, o editor e a leitura por imagem, com um tipo de seção "trilho", e consumir no 3D.
- B (descartada): só o cadastro, sem mudar o 3D; o dono não veria o resultado no orçamento.

## A critério de quem implementa
Como marcar o tipo no JSON da seção (compatível com as seções já gravadas), como orientar o desenho do trilho (largura = profundidade do trilho, altura = altura; superior e inferior na posição que o corte do cadastro mostra) e como encaixar a profundidade real na cena sem atravessar as folhas.
