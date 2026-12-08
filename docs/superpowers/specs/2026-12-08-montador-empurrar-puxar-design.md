# Montador: Empurrar/Puxar uma face — desenho

Data: 2026-12-08. Pedido do dono. Trabalho 2 de 3 do montador (1 = encaixes, feito; 3 = chanfro de 45° do puxador cavado).

## Intenção

Clicar na face de uma peça e arrastá-la, como o Empurrar/Puxar do SketchUp: a peça cresce ou encolhe só por aquela face e a face oposta fica parada. Hoje só dá para digitar a medida ou mover a peça inteira.

## Decisões do dono

- **Ferramenta própria** na barra vertical: "Empurrar/Puxar", tecla **P** (a tecla de verdade sempre vale, como as outras ferramentas).
- **A face para ao encostar** na vizinha, com ímã. Nunca empurra outra peça.
- Princípio de sempre: liberdade total, nada muda em silêncio.

## Como funciona

- Com a ferramenta ligada, passar o mouse sobre uma peça destaca a face sob o ponteiro (contorno/preenchimento laranja na face).
- Apertar e arrastar move só aquela face, no eixo dela (perpendicular à face). Cota ao vivo com a medida da peça naquele eixo; digitar um número durante o arraste (ou clicar na cota) aplica a medida exata, como as cotas de hoje.
- Ímã nas faces das vizinhas e na borda do móvel; a face nunca passa da vizinha que está à frente dela.
- Toque: tocar e arrastar na face faz o mesmo.
- Um arraste = um passo do Desfazer.
- Peça bloqueada: não se puxa; aviso "A peça nº N está bloqueada."
- Funciona nas vistas 3D e Frente (na Frente só as faces visíveis: bordas de cima, baixo, esquerda, direita).

## O que cada face faz

| Face | Efeito |
|------|--------|
| Ponta do comprimento (ex.: a ponta da prateleira, a borda de cima da lateral) | muda o comprimento por aquele lado; a outra ponta fica. A ponta que estava presa a uma vizinha passa a ter medida própria (fica em mm) |
| Espessura (a chapa) | pula entre as espessuras aceitas (9, 12, 15, 18 mm); a face oposta fica parada. Divisão de frentes não tem essa face |
| Frente | muda a profundidade (o recuo na frente) |
| Trás | puxar para a frente cria um **recuo atrás** (campo novo `recuoTras`, 0 por padrão); empurrar para trás para no fundo (peça interna) ou na traseira do móvel |
| Casca (lateral, tampo, base) puxada para fora do móvel | o móvel cresce junto, como na edição de medida (medidas elásticas); não há vizinha do lado de fora |

Fundo: as quatro bordas mudam largura/altura (ini/fim e ini2/fim2); a espessura segue a regra da espessura.

## Regras que continuam valendo

- A medida digitada é a final (encaixes inclusos); folga nunca afina chapa.
- Toda mudança passa pela checagem central de sobreposição e pelo ajuste ao contorno; o que ela recusar não acontece (o arraste fica na última posição válida, como no Mover).
- Peça interna nunca sai de dentro do móvel; rodapé não entra em medida.

## Abordagens consideradas

1. **Ferramenta Empurrar/Puxar (escolhida pelo dono):** igual ao SketchUp, funciona em chapa fina.
2. Bolinhas nas faces da peça selecionada: sem trocar de ferramenta, mas embola em chapa de 18 mm e polui o desenho.

## Formato salvo

- `recuoTras` (inteiro ≥ 0) entra na peça só quando diferente de 0; móveis antigos abrem iguais. A validação da biblioteca (`calculo/movel_salvo.js`) passa a aceitá-lo. **Publicar o servidor antes do front.**

## Divisão do trabalho

- Codex: a conta (`calculo/movel.js`: puxar a face, limites e ímã da face, `recuoTras`, validação salva) com testes.
- Claude: tela e 3D (`js/montador3d.js` destaque e arraste da face, `js/montador_tela.js` ferramenta/tecla/cota/aviso, `montador.css`, docs).

## Fica para depois

- Empurrar a vizinha junto (opção b), se o dono quiser como opção.
- Espessuras fora de 9/12/15/18.
