# Estrutura de alumínio e vidro (montador), etapa 1

Outro tipo do "Novo móvel" do montador de `orcamentos.html`: estantes, aparadores e nichos de barras de perfil com vidro e LED, montados em 3D. Projeto: `docs/superpowers/specs/2026-12-07-estrutura-aluminio-design.md`; plano: `docs/superpowers/plans/2026-12-07-estrutura-aluminio-etapa1.md`. **Etapa 1: só o desenho e a lista de materiais, sem dinheiro e sem mandar nada ao orçamento** (não há botão "Levar ao orçamento" na camada; o painel Materiais termina com "Preço e item no orçamento: próxima etapa."). O montador de MDF continua como era (`montador-movel.md`). Medidas em mm, sempre Altura × Largura (× Profundidade).

## Arquivos
- `calculo/estrutura.js` (puro, global `Estrutura`): estrutura nova, caixa inicial, seção da barra (biblioteca ou digitada), orientação (girar/virar), resolução das barras (posição, comprimento de corte, pendências), edição (inserir, mover, copiar arrastando, duplicar, apagar, trocar perfil, ligação, redimensionar, cotas, bloquear), rascunho (`serializar`/`restaurar`) e histórico (o de `Movel`).
- `calculo/estrutura_pecas.js` (puro, `EstruturaPecas`): quadro do vidro, vidros, LEDs, acessórios e as medidas deles (`medir`).
- `calculo/estrutura_materiais.js` (puro, `EstruturaMateriais`): lista de materiais ao vivo, sem preço (`listar`, `textoCorte`, `textoVidro`).
- `calculo/estrutura_salva.js` (puro, `EstruturaSalva`): validação e limpeza para a biblioteca (`validarEstrutura`, `LIMITES`, `resumo`).
- `js/estrutura3d.js` (`Estrutura3D`): caixas da cena com a seção real da barra e as pontas de 45° (parte pura testada no Node) e a cena Three.js. `js/montador3d.js` ganhou `malhaDaForma` (extrusão da seção da barra com as pontas cortadas).
- `js/estrutura_catalogo.js` (`EstruturaCatalogo`): produtos e acabamentos pelas rotas que já existem. `js/estrutura_menu.js` (`EstruturaMenu`): menu da peça. `js/estrutura_paineis.js` (`EstruturaPaineis`): painéis Propriedades, Estrutura, Peças da estrutura e Materiais. `js/estrutura_tela.js` (`EstruturaTela`): a camada `#es-camada`, estado, arraste e ligação com o montador.
- Ganchos no montador: `js/montador_tela.js` recebe `deps.estrutura` (opcional) e expõe `abrirInicio`; `js/montador_biblioteca.js` aceita um catálogo de peças próprio; `js/montador_salvos.js` aceita `tipo` e o módulo de validação.
- Servidor: `rotas/moveis.js` (coluna `tipo`) e `seguranca/instalacao.js` (`web_moveis.tipo`). `calculo/perfil_secoes.js`: a classe **Perfil AC** ganhou desenho na biblioteca de seções (seção de perfil comum).
- Testes: `test/estrutura.test.js`, `estrutura_edicao`, `estrutura_pecas`, `estrutura_materiais`, `estrutura_salva`, `estrutura3d`, `estrutura_catalogo`, `estrutura_paineis`, `estrutura_tela`, `estrutura_orcamentos`, `estrutura_comprimento`, além de `moveis_rotas` e `montador_salvos` (tipo).

## Formato do JSON (versão 1)
```
{ versao: 1, tipo: 'estrutura', altura, largura, profundidade, ligacaoPadrao: '90'|'45',
  padrao: { produto, acabamento|null }, secoesDigitadas: { <produto>: { largura, altura } },
  barras: [{ id, eixo: 'x'|'y'|'z', produto, acabamento|null, giro: 0|90|180|270, virar: bool,
             pos: { <u>: { de: 'inicio'|'fim', mm }, <v>: { de, mm } },
             ini: { ref: 'caixa'|idBarra, ligacao: '90'|'45' }, fim: { ref, ligacao }, comprimento?: mm }],
  vidros: [{ id, produto, espessura, montagem: 'encaixado'|'sobreposto', folga, recuo, canal|null,
             quadro: { plano: 'xy'|'yz'|'xz', barras: [baixo, cima, esquerda, direita] } | null }],
  leds: [{ id, produto, acabamento|null, barras: [ids], comprimento|null }],
  acessorios: [{ id, produto, quantidade, ligadoA: null }],
  proximoId, bloqueadas?: [ids] }
```
- Eixos: x = largura (para a direita), y = altura (para cima), z = profundidade (de trás, 0, para a frente). Cada barra corre num eixo; a posição nos dois eixos cruzados (barra x: z e y; y: z e x; z: x e y) é contada a partir de uma face da caixa (`de`), então a barra acompanha essa face quando a estrutura muda de tamanho.
- Ids únicos entre barras, vidros, LEDs e acessórios. `ligadoA` fica nulo na etapa 1 (reservado para os acessórios automáticos da etapa 3). `bloqueadas` só existe quando há peça bloqueada. O `vinculo` com a biblioteca fica só no navegador.
- No navegador: rascunho em `localStorage['montador_estrutura_rascunho']` (`{ versao: 1, estrutura }`; corrompido ou de outra versão = a camada abre no começo), ligação com a biblioteca em `montador_estrutura_biblioteca`, tipo em uso em `montador_tipo_ativo`.

## Começo e barras
- Começo: Altura, Largura e Profundidade (1 a 10000), ponto de partida (caixa de barras ou vazia), perfil e acabamento. Não há escolha de canto no começo (decisão do dono, 2026-12-07): a caixa de barras nasce sempre com todas as pontas em 90° e o canto (45° ou 90°) é escolhido por ponta, na montagem, pelo menu da barra ("Ligação no início/fim"). `Estrutura.novo` continua aceitando `ligacao`; a tela passa sempre '90'. Perfil sem desenho na biblioteca de seções pede a seção (largura e altura, 1 a 300), guardada em `secoesDigitadas` e desenhada como retângulo (sem canal do vidro).
- **Caixa:** 12 barras: 4 montantes em pé de ponta a ponta (presos à caixa), 4 travessas presas aos montantes da esquerda e da direita e 4 de profundidade presas aos montantes de trás e da frente; as do lado direito e as de cima nascem viradas, com a abertura da seção para dentro.
- **Barras do catálogo:** classes Perfil, Perfil AC, Puxador e Trilhos (nome repetido entra uma vez). Os nomes da classe Perfil com a palavra LED saem da lista de barras (vão para a lista de LED). Acabamentos: os permitidos do produto; lista vazia = lista geral de acabamentos.
- **Barra nova** pela faixa de peças ("Barra deitada (largura)", "Barra em pé (altura)", "Barra de profundidade"): centrada no ponto clicado ou solto na vista de frente; deitada e em pé vão para a face da frente; as pontas nascem em 90° e prendem na barra perpendicular mais próxima de cada lado (ou na caixa).
- **Girar 90°** (0, 90, 180, 270) e **Virar** mudam para onde fica a abertura da seção; o 3D desenha a seção real (biblioteca) ou o retângulo digitado.
- **Mover** (Ctrl + arrastar, ou a cota digitada): a travessa anda na altura, o montante na largura, a de profundidade nas duas; sem limite da caixa (2026-12-08, ver "Medidas elásticas"): a barra para na vizinha do mesmo eixo e, do lado sem vizinha, a caixa cresce junto até 10000 mm; ímã na caixa, no meio dela e nas faces e centros das outras barras. As barras presas a ela acompanham, e a ponta que deixa de encontrar o apoio é presa de novo no próximo apoio (mantendo a ligação). **Copiar** (Shift + arrastar, ou "Copiar" no menu): fantasma; cópia exatamente em cima de barra igual não é criada ("A cópia ficaria em cima de outra barra."). **Duplicar**: cópia 100 mm adiante no eixo em que a barra anda.
- **Gizmo de mover** (2026-12-07, ajustado no mesmo dia a pedido do dono): o mesmo do montador de MDF (`js/gizmo3d.js`, regras em `montador-movel.md`), mas na estrutura **toda barra anda nos três eixos** (`Estrutura.eixosDoMover` = altura, largura e profundidade; vidro, LED e acessório não se arrastam no desenho, como antes). A seta chama `Estrutura.moverNoEixo` (cópia: `copiarNoEixo`), que usa o mesmo núcleo do `mover`: no eixo cruzado a barra anda inteira, sem limite da caixa (a caixa acompanha, como no Mover), com o ímã de sempre (guia de profundidade não tem linha na vista); **no eixo da própria barra** (ex.: subir o montante) o comprimento vem dos apoios, então ela vai **de vão em vão**: as pontas se prendem de novo às barras que cruzam a linha dela em volta do ponto pedido (sem ímã); vão que daria comprimento inválido é pulado, e montante de ponta a ponta da caixa não tem outro vão (fica onde está). As barras presas a ela acompanham (`reencaixar`). Desfazer = histórico de sempre. O arrasto livre (Ctrl + arrastar) continua no plano de sempre (`MOVE`). Os outros dois eixos nunca mudam pela seta (nem pelo ímã).
- **Comprimento da barra** (2026-12-07, pedido do dono: "Em propriedades, deve ter o campo de tamanho da peça"): campo "Comprimento (mm)" nas Propriedades da barra, logo abaixo de Perfil/Acabamento, com o comprimento externo atual no eixo dela (o mesmo da medida no eixo; o Corte continua em Dados). Digitar e confirmar (Enter ou sair do campo) grava `barra.comprimento` (opcional, mm com até uma casa: vírgula ou ponto, arredondado a 0,1) por `Estrutura.definirComprimento`: a ponta de início fica no apoio e a do fim estica ou encurta no próprio eixo; o Corte passa a ser o comprimento digitado. Recusa (mensagem junto do campo, nada gravado): não número, zero ou negativo, e estrutura que passaria de 10000 mm ("A estrutura passaria de 10000 mm."). Comprimento que passa da estrutura não é mais recusado (2026-12-08): a face anda o necessário e a estrutura acompanha (ver "Medidas elásticas"). Botão **Automático** (ou campo vazio) apaga o campo e os apoios voltam a mandar (as referências das pontas nunca são apagadas). Barra bloqueada: campo e botão desligados e a função recusa. Entra no Desfazer; duplicar e copiar levam o comprimento. Com comprimento fixo, a ligação 45° da ponta do fim só vale se houver barra encontrando ali (senão o aviso de sempre "Ligação 45° da barra nº N sem barra encontrando."); mover no próprio eixo continua de vão em vão (o início prende no apoio do vão e o comprimento fica). Biblioteca: `validarEstrutura` aceita `comprimento` (número > 0 e até 10000) e só grava o campo quando a barra o tem; estruturas salvas sem ele continuam iguais. Dados mostram os mm com no máximo uma casa e vírgula (`EstruturaPaineis.mm`: "18,9", nunca "18.899999999999977"), na ordem Altura × Largura × Profundidade. Teste: `test/estrutura_comprimento.test.js`. Verificado só no Edge headless com página mínima.
- **Apagar** barra: as pontas presas a ela vão para o próximo apoio além dela (ou a caixa); o vidro que a tinha no quadro fica sem quadro e o LED perde essa barra.
- **Trocar perfil e acabamento** de várias barras de uma vez (painel Estrutura, barras marcadas); perfil sem desenho pede a seção.
- **Bloquear** (como no MDF): a barra bloqueada não muda nem é apagada ("Barra bloqueada: desbloqueie antes de mudar.", "Barra bloqueada: desbloqueie antes de apagar."); "Desbloquear tudo" no menu do vazio e no painel. Desfazer, cotas, ímã, câmera e fundo como no montador de MDF.
- Menu da barra: Girar 90°, Virar, Trocar perfil…, "Ligação no início: 45°" ou "…: 90°" e o mesmo para o fim (oferece a outra), Duplicar, Copiar, Bloquear, Apagar. Vidro, LED e acessório: só Apagar.

## Contas de corte (ligação 90° ou 45°)
- Ponta presa à caixa = face da caixa. Ponta presa a outra barra: **90°** = vai até a face mais próxima da outra barra (desconta a espessura dela); **45°** = vai até a face mais distante (quina externa; o corte em meia-esquadria fica registrado para a produção).
- A ligação se escolhe por ponta; mudar a de uma ponta muda também a de UMA outra barra no mesmo canto: a barra a que a ponta está presa ou, se a ponta está na caixa, a barra presa a ela ali (as de largura e altura antes da de profundidade, menor número primeiro).
- Conferido nos testes (caixa Altura 800 × Largura 1200 × Profundidade 400, seção 20 × 20, 4 barras de cada):
  - **90°:** montantes 800, travessas 1160, profundidade 360 = **9,28 m** em 12 barras ("Corte 1160 mm (90°/90°) × 4").
  - **45°:** 800, 1200 e 400 = **9,6 m** ("Corte 1200 mm (45°/45°) × 4").
- No 3D a ponta de 45° é desenhada chanfrada contra a barra que encontra.

## Vidros
- "Vidro de frente" (Altura × Largura), "Vidro lateral" (Altura × Profundidade) e "Vidro deitado (tampo ou prateleira)" (Profundidade × Largura). O ponto escolhido precisa estar dentro de um quadro fechado de 4 barras daquela face; senão "Não há quadro fechado de barras nesse ponto.".
- Vidro novo: espessura **4 mm** (editável por vidro, 1 a 50; o 3D desenha a escolhida), montagem **encaixado**, folga 2, recuo 0, canal vazio.
- **Encaixado:** vão interno + profundidade do canal de cada lado − folga. O canal vem da seção do perfil (quando a abertura do canal está virada para o vidro) ou do campo "Canal (mm)" ("Canal vazio = pela seção do perfil."). Exemplo, caixa acima a 90°, canal 8, folga 2: vão 760 × 1160 + 16 − 2 = **774 × 1174 (0,9087 m²)**. Espessura maior que a largura do canal (da seção) = aviso, não bloqueia.
- **Sobreposto:** medida externa das barras do quadro − recuo em cada borda: **800 × 1200**; com recuo 5 = **790 × 1190**. Fica por cima no vidro deitado e do lado da borda da caixa mais próxima nos outros.
- A medida é sempre derivada das barras: mover uma barra do quadro reajusta o vidro.

## LED e acessórios
- **LED** = produtos da **classe Perfil** com a palavra LED no nome (sem acento nem caixa); se nenhum tiver, a lista inteira da classe Perfil (decisão do dono). Preso a uma ou mais barras; comprimento = soma dos cortes das barras, ou o digitado ("Comprimento vazio = soma das barras."); acabamento opcional. Cobrado por **metro linear** (na etapa 2).
- **Acessórios** (fonte, touch e outros) = **classe Acessórios** (avulsos "Acessório"; decisão do dono), quantidade 1 a 999, cobrados por **unidade** (na etapa 2). Só manuais na etapa 1.

## Lista de materiais (painel Materiais, sem dinheiro)
- Perfis por produto + acabamento: nº de barras, metros (0,001) e cortes iguais somados (comprimento e pontas, sem importar a ordem), do maior para o menor. Vidros por produto + espessura + montagem: peças como "Altura 774 × Largura 1174 mm × 1" e m² (0,0001). LEDs em metros; acessórios em unidades.
- Peça com pendência fica fora das somas. A camada mostra sempre as pendências e os avisos (inclusive os de 45°).

## Pendências e avisos (textos exatos)
Pendências (a peça sai da lista de materiais):
- `Barra nº N (PRODUTO): informe a largura e a altura da seção.`
- `Barra nº N: comprimento de corte C mm (precisa ser maior que zero).`
- `Barra nº N fora da estrutura.`
- `Barra nº N: presa à barra nº M, que está com pendência.`
- `Vidro nº N: sem quadro fechado.`
- `Vidro nº N: informe a profundidade do canal.`
- `Vidro nº N: folga ou recuo maior que o quadro.`
- `LED nº N: sem barra.`
- `LED nº N: comprimento da barra nº M desconhecido.`
- `Acessório nº N: escolha o produto.` e `Acessório nº N: quantidade inválida.`

Avisos (não tiram nada da lista):
- `Vidro nº N: espessura E mm maior que o canal (L mm).`
- `Ligação 45° da barra nº N sem barra encontrando.`
- `Perfil PRODUTO: a medida digitada (A × L mm) foi trocada pelo desenho da biblioteca (A2 × L2 mm).` (Altura antes da Largura): o perfil tem seção digitada na estrutura e, agora, desenho na biblioteca de seções com outra medida. A biblioteca vale (`secaoDaBarra` a prefere), então cortes e vidros mudam; o aviso diz por quê. Uma linha por perfil; medida igual não avisa (`EstruturaTela.secoesTrocadas`).

## Biblioteca
- A mesma `web_moveis` do montador, com a coluna **`tipo VARCHAR(12) NOT NULL DEFAULT 'mdf'`**, acrescentada na subida só por ADD COLUMN se faltar (linhas antigas = `mdf`). `GET /moveis?tipo=estrutura` lista só as estruturas (sem `tipo` = mdf); o POST manda `tipo: 'estrutura'` e o desenho no campo `movel`; o PUT valida pelo tipo da linha, que nunca muda. Tipo desconhecido = 400 "Tipo de móvel inválido.". O nome é único entre os dois tipos (409 `nome_repetido`): com o mesmo tipo a mensagem é a de sempre ("Já existe um móvel chamado "X". Escolha outro nome."); com o outro tipo, que não aparece na lista que a pessoa vê, ela diz qual é: "Já existe uma estrutura de alumínio chamada "X". Escolha outro nome." ou "Já existe um móvel de MDF chamado "X". Escolha outro nome." (desativado/desativada entre parênteses, como antes). Abrir um salvo de outro tipo: "Este móvel é de outro tipo.".
- Mesmas permissões e regras do MDF: `orcamentos.criar` para ler e salvar nova; alterar = autor ou `moveis_biblioteca.gerir`; nada é apagado; versão velha = 409.
- Limites (`calculo/estrutura_salva.js`): **240 barras, 80 vidros, 40 LEDs, 60 acessórios e 60000 bytes** por estrutura (e até 30 seções digitadas). Grava-se só o que se conhece; a auditoria leva só o resumo (medidas e quantidades).
- **Publicar o servidor antes do front** (o servidor antigo não conhece a coluna `tipo` nem o validador da estrutura).

## Medidas elásticas (2026-12-08)
Projeto: `docs/superpowers/specs/2026-12-08-medidas-elasticas-montador-design.md`; plano: `docs/superpowers/plans/2026-12-08-medidas-elasticas-montador.md`. As mesmas decisões do MDF (`montador-movel.md`, "Medidas elásticas"), com toda barra como casca. Pedido do dono: "eu decido a peça, a estrutura acompanha".
- **Contorno:** a medida total (A × L × P) é o contorno das barras com medida; vidro, LED e acessório não contam. Estrutura sem barra com medida mantém a caixa digitada. `Estrutura.ajustarAoContorno(est, secaoDe)` (puro, `{ ok, estrutura, mudou }`) roda no fim de `inserirBarra`, `moverNosEixos` (e, por ele, `mover`, `moverNoEixo` e as cópias), `duplicar`, `apagar`, `girar`, `virar`, `trocarProduto`, `digitarSecao`, `mudarLigacao`, `definirComprimento` e `afastar`; não em `redimensionar` nem nas edições de vidro, LED e acessório (`estrutura_pecas.js`). Enquanto alguma barra não tem seção (perfil desconhecido) **nada é ajustado**.
- **A face anda (opção A):** barra encostada na face que andou (`pos[eixo].mm === 0`) vai junto; as presas à caixa ou a ela esticam até lá; as outras ficam paradas na tela. Seções nunca mudam.
- **Mover e copiar** sem limite da caixa: a barra anda até a vizinha mais próxima do mesmo eixo que se sobrepõe nos outros eixos; do lado sem vizinha, até a caixa poder chegar a 10000 mm. O arraste nunca volta para trás: se a posição pedida deixaria alguma barra sem comprimento, a barra para na última posição válida (ex.: caixa 800 × 1200 × 400 a 90°, seção 20 × 20, montante do meio nº 13 e a travessa nº 15 entre ele e o montante da direita: o nº 13 arrastado até a direita para em 1159..1179, porque ali a travessa nº 15 ficaria com corte 0). Inserir não cresce a caixa (a barra nasce dentro e pode ser arrastada para fora); duplicar e afastar continuam presos à caixa e às vizinhas, mas saem ajustados.
- **Comprimento digitado** que passa da estrutura: a face anda o necessário e o apoio vai junto. Exemplo, mesma caixa: **Comprimento 1500 na travessa de baixo → Largura 1540** (1500 + o montante de 20 de cada lado, a 90°). Uma barra sozinha com comprimento fixo 500 leva a largura a 500.
- **Proporcional** (Largura, Altura ou Profundidade no painel Estrutura): o centro de cada barra vai à mesma fração de 0..medida; barra encostada continua encostada; o comprimento fixo muda na proporção do vão da própria barra; barra bloqueada leva a posição na proporção e mantém o comprimento. Exemplo: caixa de **Largura 1200** com montante no meio → **1500**: montante no centro (750) e os dois vãos de **570 → 720**.
- **Textos exatos:** dica no painel Estrutura, abaixo das medidas: `Ao mudar a medida total, as peças se ajustam na proporção.`. Aviso ao abrir uma estrutura com folga vazia (rascunho ou biblioteca), uma vez só: `Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura` (vários eixos separados por `, `, na ordem altura, largura, profundidade; na biblioteca vem depois de "Cópia de “X” aberta."); a estrutura aberta fica marcada como não salva. Com a biblioteca de seções pendente, abrir uma cópia da biblioteca salva o rascunho como veio. Só o ajuste ao contorno espera as seções carregarem. Se o carregamento falhar, o rascunho mantém as medidas originais. Recusas (nada é gravado): `A estrutura passaria de 10000 mm.` e `A estrutura não cabe nessa medida: a barra nº N ficaria sem comprimento.` (proporcional; N = primeira barra com erro novo, na ordem da lista; o mesmo texto vale também quando a barra ficaria sobre outra).
- Desfazer: um Ctrl+Z desfaz o arraste ou a edição que mudou a caixa (medida e barras juntas). Formato salvo igual (`estrutura_salva.js`, `/moveis`, `web_moveis` sem mudança); posições inteiras, `comprimento` a 0,1 mm.
- Testes: `test/estrutura_elastico.test.js` (e `estrutura_edicao`, `estrutura_comprimento`, `estrutura_tela`).
- **Conferido** no Edge sem janela (headless) com API simulada (catálogo, `/perfil_secoes`, `/moveis` em memória), WebGL por software (SwiftShader), mouse e teclado simulados, em 1280 × 800 e 390 × 844, página `orcamentos.html` servida localmente; sem erro no console: caixa Altura 800 × Largura 1200 × Profundidade 400 a 90° (seção digitada 20 × 20); Comprimento 1500 na travessa de baixo (título A 800 × L 1540 × P 400) e Ctrl+Z (volta a 1200); Barra em pé (altura) no meio e Largura 1500 no painel Estrutura (montante no centro, cotas 720 mm de cada lado) e Ctrl+Z; abrir da biblioteca uma estrutura salva com folga vazia (montantes e barras de profundidade da direita 36 mm para dentro): aviso "Cópia de “…” aberta. Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura" e título A 800 × L 1164 × P 400.
- **Limites conhecidos:** perto de 240 barras o arraste leva cerca de 86 ms por movimento do ponteiro; com uma barra que continua sem seção, a caixa não acompanha e a barra arrastada para fora mostra a pendência de fora da estrutura até a seção ser informada; **não testado** em celular e tablet reais (arraste com o dedo), mouse e touchpad físicos, WebGL com placa de vídeo, servidor, cadastro e MySQL reais.

## Limitações conhecidas (etapa 1)
- Canto em que três barras se encontram a 45°: no desenho só um par aparece cortado em meia-esquadria; e mudar a ligação de uma ponta muda só uma das outras barras daquele canto.
- O vidro encaixado é desenhado no meio da barra, não no meio do canal (a medida está certa; só a posição no 3D).
- Com o painel Materiais aberto as pendências aparecem duas vezes (na camada e no painel); o painel não mostra o aviso de 45°.
- Nome com "LED" grudado em número (ex.: "LED24V") não é reconhecido como LED; conferir os nomes reais da classe Perfil.
- Barra presa a uma barra paralela é tratada como presa à caixa, sem aviso. A medida do vidro pode sair com meio milímetro quando a seção tem medida quebrada.

## Fora da etapa 1
Preço (só no servidor: barras e LED por metro, vidro por m², acessório por unidade; % do acabamento só nas linhas por metro), % de acréscimo e a permissão dele, item no orçamento com fotografia, PDF com a imagem e Guia de Produção (etapa 2). Sistemas com acessórios automáticos (ponteiras, conectores) e portas dentro da estrutura (etapa 3). Corte de perfil e de vidros, fonte de LED automática, formas em L, peças inclinadas ou curvas.

## Ligação em orcamentos.html (Tarefa 16)

- Camada própria `#es-camada` (classes `mv-*` do montador; todos os ids de `EstruturaTela.IDS`), controlada por `js/estrutura_tela.js`. Começo com Altura, Largura e Profundidade nessa ordem, ponto de partida (caixa de barras ou vazia; a caixa nasce em 90°, o canto se escolhe por ponta no menu da barra), perfil, acabamento e, para perfil sem desenho cadastrado, a seção (altura e largura).
- No começo do MDF (`#mv-inicio`) há o par "Móvel em MDF" / "Estrutura de alumínio" (`mv-tipo-mdf`, `mv-tipo-estrutura`). Só aparece quando o montador recebe `deps.estrutura`; sem ela o MDF é exatamente o de antes.
- O tipo em uso fica em `localStorage['montador_tipo_ativo']` (`'mdf'` ou `'estrutura'`). "Montar móvel" abre a estrutura quando ela é a ativa e o MDF nos demais casos. "Estrutura de alumínio" fecha o MDF e começa a estrutura; "Móvel em MDF" (nos dois começos) e "Criar móvel" no MDF gravam `'mdf'`.
- Trocar de tipo nunca descarta o que está em montagem (revisão final, 2026-12-07): "Estrutura de alumínio" abre a estrutura em montagem, se houver (senão o começo); "Móvel em MDF" (`es-mdf` no começo e `es-ir-mdf` na barra do topo da estrutura) grava `'mdf'`, fecha a estrutura e chama `montador.abrirInicio()`, que abre o móvel de MDF em montagem, se houver (senão o começo). Descartar só por "Nova estrutura" / "Novo móvel", que perguntam. No começo do MDF o par marca "Móvel em MDF" como o tipo em uso (`aria-pressed`).
- A estrutura é ligada antes do montador, cada uma no seu `try/catch`: erro numa não para a tela de orçamentos nem a outra (sem a estrutura, o par de botões some).
- Catálogo pelas rotas que já existem (`/catalogos`, `/catalogos_filtro`), via `EstruturaCatalogo`; seção do perfil pela biblioteca de seções (`PerfilSecoes`: perfil, trilho ou puxador), que a camada pede ao abrir (`deps.carregarSecoes = carregarSecoesPerfis`, a mesma da aba 3D, lida uma vez) junto com o catálogo e, ao chegar, refaz o começo e o desenho; se falhar, valem as seções digitadas e a próxima abertura tenta de novo. Biblioteca de salvos: `/moveis` com `tipo: 'estrutura'`.
- Scripts depois de `js/montador_tela.js`, na ordem `calculo/estrutura.js`, `estrutura_pecas.js`, `estrutura_materiais.js`, `estrutura_salva.js`, `js/estrutura3d.js`, `estrutura_catalogo.js`, `estrutura_menu.js`, `estrutura_paineis.js`, `estrutura_tela.js`. `perfil_secoes.js` e `desenho3d.js` subiram de versão também em `produtos.html` e `ambientes.html` (foram mexidos nesta entrega).
- Teste: `test/estrutura_orcamentos.test.js`.

## O que foi e o que não foi conferido

**Ligação (Tarefa 16, 2026-12-07):** testes no Node e conferência no Edge sem janela (headless) com API simulada, WebGL por software (SwiftShader), mouse e teclado simulados, em 1280 × 800 e 390 × 844. Página servida localmente; todas as chamadas ao servidor foram respondidas por uma API simulada (catálogo com perfis P20 e "Metalon 20x20", uma "Fita LED", vidros, acessórios "Fonte 12V"/"Touch", acabamentos Bronze/Preto, `/moveis` em memória); só a three.js veio do CDN público. Conferido nos dois tamanhos, sem erro no console:
- "Montar móvel" abre o MDF; o par "Móvel em MDF" / "Estrutura de alumínio" aparece no começo; "Estrutura de alumínio" fecha o MDF e abre o começo da estrutura (tipo ativo `estrutura`).
- Perfis do catálogo simulado no começo (o LED fora das barras); perfil sem desenho pede a seção; caixa a 90° de A 800 × L 1200 × P 400 criada com 12 barras e desenhada no 3D.
- "Barra em pé (altura)" pela faixa, achada no desenho por clique e movida com Ctrl + arrastar (o rascunho mudou de 590 para 753 mm / 1000 mm).
- "Vidro de frente" encaixado (pendência "informe a profundidade do canal", porque o perfil simulado não tem desenho) e "Fita de LED" presa à barra nº 5 escolhida na lista; painel Materiais sem nenhum "R$".
- Salvar na biblioteca (POST `/moveis` com `tipo: 'estrutura'`), "Nova estrutura", abrir da biblioteca: barras iguais às salvas.
- "Móvel em MDF" fecha a estrutura e abre o começo do MDF (tipo ativo `mdf`); depois disso "Montar móvel" abre o MDF.

**Não testado:** servidor e cadastro reais (catálogo, seções de perfil, `/moveis` em MySQL), celular, tablet e toque reais, mouse e touchpad físicos, WebGL com placa de vídeo, Mac (Cmd), leitor de tela, LED em barra arrastada no desenho (a barra foi escolhida pela lista), vidro lateral/deitado, ligação a 45° na tela, acessório, menu do botão direito no navegador e o arraste no 3D (só na vista Frente).
