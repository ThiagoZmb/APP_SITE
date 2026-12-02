# Portas pelo tamanho do móvel (quadro em orcamentos.html)

Primeira versão (2026-12-02), pedida pelo dono para ser corrigida em cima: **as folgas padrão e as fórmulas ainda não foram confirmadas por ele.**

- Arquivos: `calculo/porta_movel.js` (conta pura), `porta_movel_tela.js` (ligação), teste `test/porta_movel.test.js`.
- Só nas frentes **Porta de giro** e **Porta basculante**: quadro recolhido "Calcular pelo tamanho do móvel" em "Medidas e quantidade".
- Entrada: altura e largura externas do móvel, portas lado a lado (1 a 20), montagem, chapa (18), folga em cada borda (2), folga entre portas (3).
- Recuo por borda: sobreposta = 0; meia sobreposição = chapa ÷ 2; embutida = chapa. Vale igual para altura e largura.
- Altura = A − 2 × recuo − 2 × folga da borda. Largura = (L − 2 × recuo − 2 × folga da borda − (n − 1) × folga entre) ÷ n. Resultado sempre arredondado para baixo.
- "Usar nas portas" escreve Altura, Largura e Qtd e dispara os eventos do formulário (preço e desenho seguem o caminho de sempre). Giro com 2 portas marca "Par de Portas"; nas demais quantidades desmarca.
- Nada do móvel é gravado no item; montagem, chapa e folgas ficam no navegador (`porta_movel_regras`).

Ainda não tratado: frente de gaveta, porta de correr, folga diferente em cima e embaixo, divisórias internas do móvel, portas empilhadas; o 3D continua desenhando o armário em volta das portas, não pela medida do móvel.
