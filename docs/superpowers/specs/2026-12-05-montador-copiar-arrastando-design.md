# Montador de móveis: copiar arrastando

Data: 2026-12-05. Situação: aprovado pelo dono (opção B).

## Intenção
Repetir prateleiras do outro lado do móvel com um arraste, sem recriar uma a uma.

## Abordagens consideradas
- A: copiar uma peça por arraste. Simples, repetitivo com várias.
- **B (escolhida):** copiar uma peça, ou todas as prateleiras do mesmo lado de uma vez.
- C: seleção múltipla livre e arraste do grupo. Mais livre, complexa no toque.

## Comportamento
- Vista Frente. Ctrl (ou Cmd) + arrastar uma peça arrastável: a original fica e a cópia segue o ponteiro.
- Ctrl + Shift + arrastar uma prateleira: copia todas as prateleiras do mesmo lado (mesmas divisões à esquerda e à direita).
- Sem teclado: com a peça escolhida, botões **Copiar** e, em prateleira, **Copiar todas**; o próximo arraste copia.
- As cópias se ajustam à largura do vão de destino; mantêm as distâncias de altura entre si; o ímã alinha com as peças do outro lado (Alt desliga).
- Cópia que ficaria exatamente em cima de uma peça igual não é criada.
- Um arraste = um passo no Desfazer. Fundo, tamponamento, rodapé e frentes não se copiam arrastando.
- O 3D continua só girando e selecionando.

## Fora
Seleção múltipla livre; copiar no 3D; copiar frentes.
