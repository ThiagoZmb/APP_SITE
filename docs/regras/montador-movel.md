# Montador de móveis (camada em orcamentos.html), entrega 1

Projeto: `docs/superpowers/specs/2026-12-04-montador-de-moveis-design.md`. Monta o móvel peça por peça, calcula as medidas das portas, frentes de gaveta e basculantes e leva essas medidas ao formulário do orçamento. **Nada no banco, nenhuma rota nova, nenhum dinheiro na camada**; o preço e o Livro de regras são os do formulário. O quadro antigo "Calcular pelo tamanho do móvel" (`porta-movel.md`) continua.

## Arquivos
- `calculo/movel.js` (puro, global `Movel`): peças, bordas presas, ímã, edição, histórico (50 passos), rascunho.
- `calculo/movel_frentes.js` (puro, `MovelFrentes`): frentes no vão, medidas e agrupamento.
- `montador3d.js` (`Montador3D`): cena Three.js (a mesma biblioteca de `desenho3d.js`), arraste, alças e cotas.
- `montador_tela.js` (`MontadorTela`): estado, arraste, vista e a camada. `montador_paineis.js` (`MontadorPaineis`): cartão e resumo das frentes. `montador_biblioteca.js` (`MontadorBiblioteca`): faixa de peças com desenhos. `montador.css`.
- `montador_envio.js` (`MontadorEnvio`): lista de frentes no formulário.
- Em `orcamentos.html`: botão "🪚 Montar móvel" (só giro, basculante e frente de gaveta), `escolherFrente`, `aplicarFrenteDoMovel`, `montador.itemAdicionado`.
- Testes: `test/movel.test.js`, `movel_frentes`, `movel_edicao`, `montador3d`, `montador_envio`, `montador_tela`, `montador_biblioteca`.

## Tela (refeita em 2026-12-05)
Projeto: `docs/superpowers/specs/2026-12-05-montador-layout-design.md`. Barra em cima (medidas, Móvel, Peças, Desfazer, Novo, Levar ao orçamento); 3D no palco inteiro com os controles de vista e zoom (também pela roda do mouse); biblioteca de peças embaixo, nos grupos Caixa, Interior e Frentes; **um cartão flutuante** (peça escolhida, Móvel em seções que abrem, ou lista de peças), que só aparece quando há o que mostrar. O 3D enquadra o móvel na área que o cartão não cobre; durante um arraste o enquadramento não se mexe. Barrinha Duplicar/Copiar/Apagar junto da peça (no rodapé e no tamponamento só Apagar). Peça escolhida = contorno e preenchimento laranja semitransparente (sem trocar a cor da peça). Resumo das frentes no canto. Esc fecha o cartão e depois a camada. Até 899 px o cartão vira folha embaixo (a folha tem Duplicar e Apagar; a barrinha não aparece). Celular deitado: cartão ao lado e biblioteca baixa. Enquanto se arrasta no desenho o cartão some; soltar uma peça da biblioteca em cima do cartão, do resumo ou dos botões de vista é recusado. Com zoom não há deslocamento lateral.

## Contas
- Medidas externas Altura × Largura × Profundidade, mm inteiros até 10000. **O rodapé fica abaixo do móvel e não entra em nenhuma medida.**
- MDF 9, 12, 15 ou 18 (padrão 18; fundo 9).
- Dobradiça por frente e por cada uma das quatro bordas: reta (T 5 a 15, inicial 13), curva (T 0 a 5, inicial 3), super-curva (embutida). Gaveta: sobreposta (T 0 a 15, inicial 13) ou embutida.
- Borda sobreposta = vão interno + T (T nunca passa da chapa). Borda embutida = vão interno − folga (2, editável).
- Chapa entre dois vãos: se as duas coberturas e a folga entre não cabem, cada uma fica em (espessura − folga entre) ÷ 2, para baixo, e a tela avisa (na camada e na lista do formulário). Vale também para vãos em tabuleiro, que se encontrariam só no canto.
- **Frente que passaria por cima de outra fica com erro**, sem medida, e não vai ao orçamento (todas as envolvidas).
- Entre frentes do mesmo vão: folga entre (2, editável). Alturas ou larguras iguais, salvo as fixadas. Resultado sempre para baixo.
- Tamponado: revestimento por fora (18) nos lados ligados; caixa interna recuada 20 na profundidade; as frentes saem do vão da caixa interna.
- Conferidos: caixote A 1200 × L 800 com 2 portas = 1190 × 394 (curva 1170 × 384; super-curva 1160 × 379); tamponado 700 × 1000 = 654 × 476.

## Comportamento
- Clicar numa peça no desenho, **de frente ou girado**, abre as propriedades dela; tamponamento (por lado) e rodapé também (editar, apagar). Na vista girada, arrastar roda e o clique sem arrastar seleciona (clique no vazio volta à lista).
- A vista de frente arrasta peças em altura e largura (tamponamento e rodapé não se arrastam); "Girar" não move peças. Ímã a cerca de 10 px, Alt desliga. As alças prendem a borda da frente a outra peça; o mesmo se faz pelos campos "presa em" (úteis no toque e sem WebGL).
- Peça que fica fora do móvel vira erro, e a frente presa a ela fica sem medida e não vai ao orçamento.
- **Copiar arrastando** (só na vista de frente; projeto `docs/superpowers/specs/2026-12-05-montador-copiar-arrastando-design.md`): Ctrl (ou Cmd) + arrastar copia a peça; com Shift, em prateleira, todas as do mesmo lado (mesmas divisões à esquerda e à direita). No toque, botões Copiar e Copiar todas (barrinha e cartão) armam o próximo arraste; desarmam depois dele, ao mudar a seleção, no Esc, no desfazer, na vista girada e ao fechar. As originais ficam; levada a outro vão quase na mesma altura (até o alcance do ímã), a cópia fica na altura exata da original; as cópias ajustam a largura ao vão de destino, guardam as distâncias de altura entre si (o grupo para junto na borda da caixa) e a que cairia exatamente em cima de uma peça igual não é criada. Um arraste = um passo no Desfazer. Fundo, tamponamento, rodapé e frentes não se copiam.
- Divisória posta num vão que já tem frente não refaz o vão: a frente ganha um aviso.
- Lista de frentes (no formulário): "Usar" troca a frente, repete perfil, acabamento, cor, puxador (com tamanho ou "toda extensão", aplicados depois das medidas novas), revestimento e divisor do último item vindo do montador (só opções que existem no cadastro; nunca valor, furos nem posição do puxador) e escreve Par, Qtd, Altura e Largura. "Adicionado ✓" só depois de o item entrar na lista com a mesma frente, medidas e quantidade. Se o móvel mudar a medida ou a quantidade do grupo, a marca cai e a tela avisa que o item já adicionado não se atualiza.
- Duas portas de giro iguais no mesmo vão, com dobradiças para fora, são um par; as demais agrupam por medida e lado da dobradiça.
- Rascunho único no navegador (`montador_movel_rascunho`), com as marcas de "feito". Rascunho corrompido (número ou referência estragados) ou de outra versão: o montador abre no começo; um erro ao ligar o montador não para a tela de orçamentos.
- O item do orçamento não guarda ligação com o móvel.

## O que não foi testado
- Conferido só nos testes e no Edge sem janela com API simulada e WebGL por software, em 1440 × 900 e 390 × 844.
- **Não testado:** celular e tablet reais (arraste com o dedo), cadastro e preço reais, leitor de tela.

## Fora desta entrega
Salvar o móvel numa biblioteca (entrega 2); portas de correr, móvel de canto, peças inclinadas ou curvas (entrega 3); lista de MDF, corte, caixa da gaveta, corrediças.
