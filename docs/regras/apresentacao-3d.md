# Apresentação 3D no ambiente (aba 3D de orcamentos.html)

Projeto: `docs/superpowers/specs/2026-12-02-apresentacao-3d-design.md`.

## Arquivos

- `apresentacao_regras.js` (puro): cenários por frente, raias, aberturas, movimento do correr, aparência do revestimento.
- `apresentacao_cena.js` (puro): folhas (uma chamada de `Desenho3D.montarCaixas` por folha), poses, ambiente.
- `apresentacao3d.js` / `.css` (navegador): camada em tela inteira, Three.js, controles.
- `apresentacao_decoracao.js` (UMD `ApresentacaoDecoracao`, puro): objetos, cômodo, enquadramento, luz e preferências do cenário Armário realista.
- `apresentacao_painel.js` (UMD `ApresentacaoPainel`): painel lateral (grupos dos objetos, busca, seleção, resumos; peças `secao`, `abas` e `arvore`). Sem DOM global, rede, armazenamento nem dinheiro.
- `apresentacao_armario.js` (UMD `ApresentacaoArmario`, puro): mover o armário (parede, posição, altura, cantos, raio do ponteiro, pessoa, vistas).
- `desenho3d.js`: `criarMalhas` e `carregarThree` são reaproveitados; o `criar` continua usado pelo editor de perfis.
- `gestos3d.js` (UMD `Gestos3D`): controles da câmera comuns a todas as vistas 3D (ver "Mouse"); carregado antes de `desenho3d.js` em `orcamentos.html`, `ambientes.html` e `produtos.html`.

## Regras

- Só leitura: fotografia do formulário; nada é gravado, nada muda no item, no preço, no 2D ou no PDF. Nenhum valor em dinheiro na tela. No navegador ficam só preferências de aparência (`apresentacao3d_cores`).
- "Esquerda" = olhando a porta de frente.
- Face do perfil (decisão do dono, 2026-12-02): nas portas de armário (giro, basculante, frente de gaveta) o vidro fica na face de fora, com a aba estreita, e a face larga de alumínio por dentro (`vidroNaFrente` em `montarCaixas`). No correr a face não muda.
- Com a apresentação aberta a página atrás não rola (só o painel tem barra de rolagem).
- Giro sem par: uma porta (seletor "Folha" quando as configurações diferem); em par: duas, dobradiças para fora, só no armário. Basculante e frente de gaveta: uma, só no armário.
- Correr: raias = quantidade do trilho superior dos acessórios do sistema, ×2 quando o nome diz "Duplo"; sem sistema, 2. Os nomes de configuração do banco (`config_sistema_correr.CONFIG`) não são usados (decisão do dono).
- Aberturas: recolher à esquerda/direita (2+ portas, 2+ raias; parcial quando faltam raias); do centro para os lados (4+, par); afastar para fora do vão (2 portas num trilho); 1 porta corre para um dos lados; 3+ portas num trilho: sem movimento, com aviso. Folhas da mesma raia nunca se atravessam (teste de 1 a 12 folhas).
- No correr o puxador é desenhado rente à folha e as raias se afastam o bastante para as folhas não se atravessarem; com muitos trilhos o armário fica mais fundo. Porta única menor que o vão corre dentro do trilho.
- Porta única do tamanho do vão (ou 2 num trilho) sai do vão; o trilho continua do tamanho do vão.
- Ambiente: armário 600 mm (aéreo 350 mm a 1450 do piso; gaveteiro com gaveta a 400), divisória com móveis simples, vão na parede; pessoa de 1700 mm (ver "Pessoa").

- Mover com a mão (pedido do dono; sem barra deslizante): segurar uma folha e arrastar. No correr qualquer folha corre no seu trilho dentro do vão (por fora: do fechado ao aberto), sem atravessar a do mesmo trilho; o botão "Abrir" e o seletor "Abertura" fazem o movimento pronto. Giro, basculante e gaveta seguem o ponteiro. Fora da folha, o arraste com o dedo gira a vista (no mouse, o esquerdo sozinho não gira: ver "Mouse"); toque curto abre ou fecha só aquela folha.

## Mover o armário (cenário "Armário")

Desenho: `docs/superpowers/specs/2026-12-03-armario-mover-3d-design.md`.

- Só no cenário **Armário** do sistema (nunca em vão, divisória nem ambiente importado). O cômodo ganha as paredes esquerda e direita, saindo das pontas da do fundo (que mantém a largura).
- **Ctrl + clique** no armário (móvel ou porta) ou o botão **Mover armário** (para toque) seleciona, com contorno laranja; arrastar move. Esc, o botão ou outro Ctrl + clique soltam. Selecionado, o toque curto numa porta continua abrindo; para puxar a porta com a mão, soltar o armário.
- O armário fica sempre encostado numa parede e se vira sozinho de frente. Passa de uma parede à outra quando o ponteiro passa do canto, mesmo com a lateral escondida. Para no chão, nos cantos e no alto da parede.
- Para cima fica suspenso; a até 80 mm da altura original assenta nela. O aéreo (basculante) desce até o chão. **Voltar ao lugar** restaura. Nada é gravado: fechar o 3D volta ao original.
- Móvel, prateleiras, cabideiro, trilhos e folhas ficam num grupo único (uma transformação só); cotas, mão na porta, sombras e sombra de contato (só com o armário no chão) acompanham.
- Junto ao canto a porta de giro abre menos de 100° para não entrar na parede; no correr que sai do vão, o curso da folha conta no espaço que o armário ocupa.
- A pessoa fica no lugar de sempre e sai quando o armário o ocupa ou ela fica na frente dele (com armário muito largo pode ficar à frente, afastada); nunca fora do piso.
- **Frente** e **Perspectiva** miram o armário na parede em que está; a lateral vista de fora some. A vista não anda durante o arraste; ao soltar noutra parede, só muda se fosse mostrar as costas ou o lado do armário.
- Conferido só no Edge sem janela com dados de exemplo (mouse e toque simulados); não testado em tablet nem aparelho real.

## Cenário Armário realista (apresentacao_decoracao.js)

Desenho: `docs/superpowers/specs/2026-12-04-cenario-armario-realista-design.md`.

- Só no cenário **Armário** do sistema. Divisória, vão, ambientes importados e o 3D do quadro não mudam: `Cena.montar` só decora quando recebe `realista`.
- Cômodo com pelo menos 4500 mm de largura, rodapé, vaso com planta e quadro (o quadro acompanha a altura do móvel). Vaso e quadro somem quando o armário é levado para cima deles; o rodapé lateral some junto com a parede vista de fora.
- Dentro do armário: livros, pratos, caixas e vasos entre as prateleiras; no cabideiro, roupas. Sem prateleira (gaveta) ou com vão menor que 150 mm não há objetos. Acompanham o armário.
- Aparência: **Piso** (Madeira, padrão; Porcelanato; Liso) e **Objetos no armário** (começa ligado), guardados no navegador em `apresentacao3d_cores`.
- Móvel nas duas cores de madeira com veios contínuos; no branco e no grafite, laca. Sem contorno escuro no móvel (sem o realismo, o contorno continua).
- Câmera: o móvel ocupa cerca de dois terços da altura do quadro (móvel com menos de 700 mm ganha folga para as cotas).
- Luz de janela vinda de um lado, girada junto com o armário, e luz suave no alto do móvel. O que sobra por fora das paredes fica no tom delas.
- Nada de arquivo externo, preço ou gravação além das preferências. Conferido só no Edge sem janela com dados de exemplo; não testado em item real nem em tablet.

## Pessoa (apresentacao_pessoa.js)

**EM STAND BY (decisão do dono, 2026-12-04):** nenhum cenário mostra pessoa (nem boneco nem realista), o botão **Pessoa** e o campo em Aparência ficam escondidos e nenhum modelo é baixado. Nada foi apagado; religar só quando o dono pedir (`PESSOA_ATIVA = true` em `apresentacao3d.js` e subir o `?v=`). O texto abaixo descreve o estado ligado.

Desenho: `docs/superpowers/specs/2026-12-03-pessoa-realista-design.md`.

- Homem ou mulher realistas, escolhidos em **Aparência → Pessoa** e guardados no navegador junto das cores. O botão **Pessoa** mostra e esconde. As duas com 1700 mm, em pé, sem animação.
- Modelos Microsoft Rocketbox (MIT; aviso em `modelos3d/LICENCA-Rocketbox.txt`), convertidos uma vez (`ferramentas/pessoa/`) para `modelos3d/pessoa-*.js`: geometria já na pose e texturas embutidas, até 700 KB cada.
- O arquivo é um `<script>` carregado só com o 3D aberto e o botão ligado, e só o da pessoa escolhida. Carregando ou com falha, aparece o boneco de formas arredondadas (`pessoa()` em `apresentacao_cena.js`), que também continua definindo o lugar e o espaço ocupado.
- Conferido só no Edge sem janela; não testado em celular, tablet nem aparelho fraco.

## Ambientes das divisórias de correr (apresentacao_ambientes.js)

Projeto: `docs/superpowers/specs/2026-12-02-cenarios-correr-design.md`.

- Pares: Varanda ↔ Sala, Cozinha ↔ Área de serviço, Cozinha ↔ Sala (o primeiro é onde a câmera começa), cada um com trilho **no gesso** (forro na altura do vão, só o rasgo) ou **em portal** (pórtico de 150 mm que esconde o trilho; quatro acabamentos). Porta de giro mantém a divisória simples.
- Forro, paredes do cômodo e céu têm uma face só (somem vistos por fora); o guarda-corpo some quando a câmera sai da varanda.
- Móveis nunca na passagem (|x| < vão/2 + 200 e |z| < 900); no correr o puxador não passa da lateral nem da espessura da folha.
- **Vão de parede a parede é o inicial** (botão "Parede a parede"): o cômodo tem a largura do vão (mais o portal), os móveis da frente recuam 800 mm e se apertam em vãos menores que 3000; abertura que sai do vão (1 porta do tamanho do vão ou 2 num trilho) mostra a parede dos lados, com aviso.
- A guia inferior (1/3 da tela) move todas as portas juntas, pela abertura escolhida; arrastar com a mão continua valendo.
- A varanda tem vista para o mar (céu, sol, nuvens, ilha, veleiro), desenhada em canvas, com o horizonte a 1500 mm.
- Texturas de piso e madeira desenhadas em canvas; nenhuma imagem ou modelo externo.

## Cozinha corredor e medidas (substitui o aperto de móveis do parede a parede)

Projeto: `docs/superpowers/specs/2026-12-02-cozinha-medidas-design.md`.

- Medidas editáveis: altura do teto (no gesso = altura da porta), largura (vazia/parede a parede = vão), comprimento dos dois ambientes. Móveis em **tamanho real**; o que não cabe sai com aviso "Não coube: ...". Câmera com olhos a 1500 mm e distância FIXA (3500) da porta: mudar medidas muda só paredes, piso e teto (e a posição do que está encostado neles); móvel não estica (tamanhos fixos, o maior que cabe) e a vista escolhida não é reiniciada.
- Cozinha: bancada com cooktop, coifa, forno, aéreos e micro-ondas à esquerda; lado direito: armários altos, balcão com ripado claro, ou gaveteiro com ripado escuro.
- Vidro "canelado" pelo nome do revestimento. Medidas guardadas no navegador junto das cores.

## Funcionamento e montagem das portas de correr (catálogo Mão Amiga)

- Do item: acessório com "Mão amiga" = **mão amiga**; sistema/acessório "Perfect" = **sincronizado**; senão **independentes** (decisão do dono). Lista "Funcionamento" troca só na cena.
- Ligadas (mão amiga ou sincronizado): uma raia por porta; porta A (guia fixo) no trilho do fundo, do lado da sequência, parada; abertas, no Sottile (mão amiga) ficam com degrau de 57 mm e no Perfect Slim alinham perfeitamente.
- Mão amiga: entre vizinhas a distância vai do degrau ao passo fechado (a da frente anda sozinha, depois arrasta a seguinte; ao fechar sai primeiro e puxa quando o engate estica). Sincronizado: todas na mesma proporção.
- Mão amiga (Sottile): a porta A, primeira da sequência, abre e fecha sozinha até a própria largura, sem mexer nas outras; botão e guia a devolvem ao lugar.
- Perfect Slim: com todas alinhadas, o botão "Mover conjunto" faz a mão levar o conjunto de um lado ao outro do vão (não vale na bilateral, de duas pilhas).
- No lado direito os trilhos são espelhados (também nas portas soltas).

## Tela

Desenho do painel: `docs/superpowers/specs/2026-12-03-painel-3d-design.md`.

- **Barra de vista** numa linha acima do desenho: Frente, Perspectiva, Outro lado, Passear, Pessoa, Cotas, Tela cheia (quebra de linha em tela estreita).
- **Painel lateral** (o botão "Painel" esconde), em duas abas. **Ambiente:** seções que abrem e fecham: Cenário (aberta ao entrar), Portas, Medidas (mm) e Aparência; fechadas, mostram um resumo (cenário, funcionamento, "Teto A × L" ou "Vão A × L", piso). Medidas só aparece nos cenários com medidas editáveis (divisória e importados). **Objetos:** só nos ambientes importados com móveis (ver `docs/regras/ambientes.md`); trocar para um cenário sem eles volta à aba Ambiente.
- Aba e seções abertas não são guardadas.
- Embaixo do desenho ficam Abrir, a guia e a dica. Até 860 px o painel vai para baixo do desenho e a tela inteira rola, para nada ficar coberto no telefone.
- O Abrir da mão amiga dura 3 s, para se ver uma porta puxar a outra.
- Visual do painel conferido só no Edge sem janela (1300, 800 e 390 px); não testado em celular, tablet nem toque real.

## Trilhos com desenho

Se o trilho do sistema (classe Trilhos) tem seção cadastrada, a cena o extruda no lugar do bloco, sem entrar na altura das folhas; a estrutura abre o espaço que faltar. Regras em `docs/regras/perfil-secoes.md`, seção "Trilhos".

## Controles da câmera (todas as vistas 3D, decisão do dono 2026-12-05)
Vale para o montador, o quadro do orçamento, "Ver no ambiente" e a prévia 3D do perfil; a classificação é uma função só (`gestos3d.js`, `Gestos3D.classificar`, testada em `test/gestos3d.test.js`), decidida no começo do gesto.
- **Girar:** botão do meio arrastando, ou Alt + arrastar com o esquerdo (touchpad). No toque, um dedo, como antes.
- **Deslocar sem girar:** Shift + botão do meio, ou Alt + Shift + arrastar. Pinça e dois dedos como antes.
- **O esquerdo sem modificador não gira** (seleciona, arrasta peça, furo, puxador, móvel ou armário, toca a folha). O direito não gira. Roda = zoom.
- **Shift + esquerdo** (2026-12-14): no quadro do orçamento e na apresentação (fora do "Passear" e sem Ctrl) também desloca a câmera; no montador, só onde não há o que copiar.
- **Cursor e rótulo do modo** (2026-12-14, `Gestos3D.ligarCursor`): no montador, no quadro e na apresentação, Shift mostra o cursor de mover e "Movendo a câmera"; Alt, "Girar a câmera"; durante o gesto, "Girando a câmera" ou "Movendo a câmera". Some ao soltar a tecla ou perder o foco; não aparece no toque nem no "Passear". A prévia 3D do perfil não tem o rótulo.
- O "Passear" e o Ctrl + clique da apresentação não mudaram. O botão do meio não liga a rolagem automática e o Alt usado num gesto não leva o foco ao menu do navegador. Em alguns gerenciadores de janela (Linux) o Alt + arrastar é do sistema.

## Mouse

Botão esquerdo: segura a porta ou o que estiver selecionado; fora disso não faz nada. Câmera conforme a seção acima; "Frente", "Perspectiva" e trocar de cenário voltam ao centro.

## Cotas (apresentacao_cotas.js)

Portas: altura e largura das folhas, vão (A × L), transpasse (fechadas) e passagem livre (muda com a porta). Ambiente: teto, largura e os dois comprimentos (com o nome do ambiente: "Comprimento Cozinha", "comp. Sala"), **clicáveis** para digitar (teto só no portal); as portas não se editam (a apresentação não altera o item). Móveis sem cota. O botão "Cotas" da barra de vista (todos os cenários) liga e desliga.

- Com transpasse, as folhas ficam em pelo menos 2 raias mesmo que o orçamento conte 1 trilho, para a sobreposição desenhada ser a digitada.

## Limitações conhecidas

- O orçamento conta os trilhos pela primeira configuração cadastrada do sistema. Em kits em que ela tem 1 trilho com 2 portas (AL31 embutido, AL86), a cena só oferece afastar as portas.
- Descontos/folgas da porta sobre o armário e ambiente ajustável: segunda etapa.

## Conferência

Testes: `test/apresentacao_*.test.js`. Visual conferido no Edge sem janela (WebGL por software) com dados de exemplo: correr 3 folhas, giro em par, basculante, gaveta, divisória.

**NÃO testado:** item real na tela publicada, tablet/toque (pinça e toque numa folha), tela cheia do navegador, desempenho em aparelho fraco.

## Aparência dos materiais

Perfil, divisores, trilhos, puxador e vidro seguem a biblioteca de acabamentos (`docs/regras/acabamentos.md`) quando o nome do item tem receita; sem receita ou sem a biblioteca, vale o que está descrito acima.

**Vidros:** Reflecta com 50% de transparência e 50% de reflexo (metal 0,5), no tom prata, bronze/champagne (castanho quente, pela foto de referência do dono) ou fumê. Espelho e Reflecta refletem um ambiente simulado próprio, com janela e cortina do lado de quem olha. Vidro pintado (inclusive Reflecta e canelado pintados; chapa e tela não contam) é opaco e com pouco reflexo; no Reflecta pintado fica o tom do vidro. Espelho tem reflexo total (metal 1, quase sem rugosidade). O reflexo é o do ambiente simulado do realismo, não o dos móveis da cena; sem o realismo o metal é contido a 0,3. Receita cadastrada no revestimento prevalece sobre estas regras.

**Palha:** revestimento com "palha" no nome aparece como tela de palha indiana (sextavada) no lugar do vidro: folha opaca de 1,2 mm no meio do canal da seção, tom pela cor do item, "algodão" pelo nome ou natural; sem borda de vidro. A receita de acabamento troca só o tom. Para a palha ficar na frente da porta (perfil Aria), o canal do desenho do perfil fica na face da frente.

## Realismo (nível 1)

`apresentacao_realismo.js`: saída sRGB com tom filmico, ambiente de reflexo desenhado na hora, pisos e madeiras com textura detalhada, sombra de contato sob os móveis, reflexo no alumínio e no vidro. Vale para todos os cenários e só muda acabamento (nunca medida, posição ou movimento). A conversão de cor é feita só nos materiais da apresentação: **não ligar `ColorManagement` no Three**, que é compartilhado com o outro 3D da tela. Aparelho de toque usa sombra menor; se o ambiente de reflexo não puder ser criado, o 3D abre como antes. Conferido só no Edge sem janela; velocidade e visual em celular, tablet e placa de vídeo real não testados.

## 3D no quadro do orçamento (`porta3d_quadro.js`, `porta3d_regras.js`)

- **Contorno das peças** (2026-12-04): no quadro, perfil, puxador, divisor e trilho levam linhas de contorno escuras (claras só na peça quase preta), para o puxador não se confundir com o perfil; "Ver no ambiente" não muda.
- **Mouse no quadro** (2026-12-04): mesmos controles de câmera do 3D grande (botão do meio ou Alt + arrastar gira; com Shift desloca; o esquerdo sozinho nunca gira), a página não rola, roda aproxima, "Frente"/"Perspectiva" voltam ao centro. Ícone: dedo na posição laranja do puxador (que acende), seta de arraste no furo, mão na porta (não enquanto se escolhe o puxador), seta comum no resto.

Botões **2D / 3D** no quadro "Visualização em tempo real" de `orcamentos.html` (giro, basculante, gaveta e correr; nas demais frentes volta ao 2D). A apresentação em tela inteira abre pelo botão "Ver no ambiente". Spec e plano em `docs/superpowers/`.

- **Só as portas:** folhas e, no correr com sistema, os trilhos. Sem cômodo, móveis, pessoa ou caixa de gaveta. Todas as folhas aparecem (lado a lado; par junto), até 12. Nenhum preço.
- **Fonte única é o formulário:** o 3D é refeito a cada mudança, mantendo ângulo e zoom; nada é gravado.
- Girar: botão do meio ou Alt + arrastar (no toque, um dedo); roda ou pinça aproximam; "Frente" e "Perspectiva"; toque curto (menos de 6 px) abre e fecha a folha. Com folha aberta a câmera se afasta para ela caber. Trocar o tipo de porta (no correr, também as medidas) fecha tudo.
- **Correr:** o toque leva a folha até onde dá; a que não se move na abertura completa vai para o outro lado; parte das posições atuais (duas do mesmo trilho nunca se atravessam).
- **Furos só na parede de trás** (2026-12-04): o furo não atravessa o perfil; pela frente não aparece nem é pego pelo mouse, é preciso girar a porta para vê-lo e arrastá-lo. "Ver no ambiente" segue sem furos.
- **Furos:** arrastar um furo existente muda a medida (mm inteiros, respeita a referência topo/base; basculante na largura), vale para todas as folhas e o preço só é pedido ao soltar; não cai em cima de outro. Criar e apagar continuam no formulário.
- **Puxador:** com "🎯 Posicionar puxador" ligado, as posições aparecem em laranja e o toque numa delas escolhe (mesma função do 2D); nesse modo as folhas ficam fechadas e o toque não abre.
- **Puxador clicável e cotas** (2026-12-04, entrega 2): fora do modo "Posicionar", clicar no puxador o escolhe (Esc solta) e aparecem as **cotas** até o limite da porta (lateral: do topo e da base; topo/base: da esquerda e da direita) e as posições dos outros lados em laranja. Arrastar corre o puxador pelo lado e troca de lado quando o ponteiro chega bem mais perto de outro lado permitido; a até 15 mm de uma posição padrão ele encaixa nela. Clicar numa cota e digitar fixa o valor exato. Toda extensão, sem tamanho ou ocupando o lado inteiro: não corre (o motivo aparece).
- **Distância no formulário:** além das cotas, há um campo por puxador abaixo da posição (`#pux-distancias`; vazio = posição do nome). No par há um campo e a outra folha espelha. O nome gravado continua um dos três do lado (o do terço onde o puxador está) e **o preço não muda com a distância**. Se a porta ou o puxador mudar de tamanho e a distância não couber, ela é ajustada e avisada.
- **Gravação** (`calculo/puxador_distancia.js`): o item leva `detalhes.distanciasPux` (uma lista por folha) só quando há distância. No banco, tabela `web_puxador_posicao`, uma linha por item, com `DADOS = { linha, linhas }`: `linha` é o id da linha em `ped_orc_lista_itens`, então linha órfã, número reaproveitado ou documento regravado pelo VB ignoram a distância (**regravar pelo VB a perde**). Folhas com distâncias diferentes viram linhas separadas do item. Copiar, transformar em pedido e excluir levam/apagam a linha. Distância que não cabe na folha é recusada (regra `puxador_distancia_fora` do Livro; o servidor confere de novo com a altura real da folha).
- **PDF** (pedido, orçamento, guia e portal): a posição sai como "Lateral Esquerda Centro, a 340 mm do topo" (ou "da esquerda"); sem distância, o texto de sempre.
- **Publicação:** o servidor precisa subir antes (Manual Deploy no Render) do que o front: o servidor antigo ignora a distância sem avisar.
- Gaveta: como a caixa não aparece, o movimento de abrir quase não se percebe.

Conferido só no Edge sem janela, com dados de exemplo e ponteiro simulado: giro (1 e 3 folhas), par, basculante, gaveta e correr de 3 folhas.

Puxador arrastado conferido do mesmo jeito (par e correr: distância, cotas, reabertura do item e "Ver no ambiente"); gravação e PDF só nos testes com banco simulado.

**NÃO testado:** tabela `web_puxador_posicao` em MySQL real, PDF impresso com a distância, item real na tela publicada, celular e tablet (toque e pinça), placa de vídeo real, perfil e puxador reais do cadastro (o puxador dos testes é fictício), kit de correr carregado do servidor.
