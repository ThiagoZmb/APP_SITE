# Ambientes importados do 3D

Projeto: `docs/superpowers/specs/2026-12-03-ambientes-importados-design.md` (etapa 1 feita em 2026-12-03; etapas 2, decorar e guardar, e 3, mais ambientes, ainda não).

## Arquivos

- `calculo/ambiente_formato.js` (puro, UMD): formato "elegance-ambiente" versão 1, limites, listas fixas e validação. A mesma validação roda na tela e no servidor.
- `calculo/ambiente_moveis.js`: biblioteca de móveis (tipos e tamanhos; medidas altura × largura × profundidade).
- `calculo/ambiente_motor.js`: leva o ambiente ao encaixe, ajusta ao vão do item e às medidas digitadas, esconde o que não cabe.
- `calculo/ambiente_passeio.js`: andar em primeira pessoa (colisão, ponto de partida, paredes que tapam a vista).
- `apresentacao_importados.js`: lista na aba 3D, leitura com cache, controles de medidas, piso e passeio, regras de seleção e movimento.
- `apresentacao_painel.js`: aba **Objetos** do painel do 3D (árvore dos móveis).
- `ambientes.html/.js/.css`: tela "Ambientes do 3D" (subitem de Produtos).
- `rotas/ambientes.js`, tabela `web_ambientes`, permissão `ambientes.gerir`.
- `docs/modelo_ambiente_claude.md`: texto para colar no Claude desktop ao criar um ambiente.
- `ambientes_exemplo/`: `closet.json`, `sala-varanda.json`, `cozinha-servico.json`.

## Formato (arquivo)

- Só dados (JSON). Código, textura e imagem de artefato não entram; campo desconhecido é recusado.
- mm; x à direita, y para cima, z na direção de quem olha.
- Até 200 KB, 600 peças, nome até 80 caracteres, coordenadas até ±30000.
- `encaixes` (no máximo um por tipo: `divisoria`, `armario`, `vao`), cada um com vão de referência, espessura de parede, cômodo, câmera e início do passeio, todos obrigatórios e no sistema local do encaixe (centro do vão no piso, parede em z = 0, frente em +z).
- `estrutura`: caixas com classe (`piso`, `parede`, `forro`, `janela`, `detalhe`) e material de lista fechada. Em `divisoria` e `vao`, nada de parede, janela ou detalhe dentro do vão.
- `moveis`: tipo e tamanho da biblioteca, posição e giro (0, 90, 180, 270). `id` único entre estrutura e móveis.

## Ajuste ao item

- O vão estica pela linha central: o que está de um lado anda junto; parede e piso que atravessam a linha esticam; móvel nunca estica. A altura segue a mesma ideia a partir do topo do vão, **então o teto acompanha a altura do vão** (porta 200 mm mais baixa que a referência = teto 200 mm mais baixo, ajustável no campo "Altura do teto").
- Depois entram as medidas digitadas (altura do teto, largura, profundidade da frente e do fundo): a digitada é a final.
- Móvel que atravessa parede (mais de 20 mm) ou entra na passagem (600 mm para cada lado em divisória e vão; 900 mm à frente no armário) some, com o aviso "Não coube: ...". Peças de até 30 mm de altura (tapete) não contam.
- A câmera fica pelo menos a 1,4 × a largura do vão.
- Móvel não muda de altura em relação ao piso; só a luminária e o que está acima do vão acompanham. O passeio começa dentro do cômodo mesmo com ele encolhido.
- Item que muda de frente e deixa de servir ao encaixe volta ao cenário padrão do sistema.

## Aba Objetos

Árvore por grupos, tirados do tipo do móvel: Cozinha (bancada, geladeira, torre), Mesa e cadeiras, Sala (sofá, poltrona, TV, tapete, estante), Quarto (cama, criado-mudo, guarda-roupa), Banheiro (vaso, pia, box), Área de serviço (máquina de lavar, tanque), Decoração (planta, luminária) e Outros (tipo novo ainda sem grupo). Grupo sem móvel não aparece; móveis repetidos são numerados. Busca por nome ou grupo, sem diferenciar acento e maiúscula. O olho do item ou do grupo mostra e esconde (cada clique é um passo do Desfazer); item que não coube fica apagado, com "(não coube)", e o grupo o ignora. Rodapé: quantos selecionados, Apagar, Limpar seleção, Desfazer, Voltar ao original.

## Selecionar móveis

Na árvore, clicar no nome seleciona só aquele; Ctrl + clique (ou ⌘ no Mac) soma ou tira; clicar no nome do grupo seleciona os visíveis dele. No desenho continua o Ctrl + clique. Selecionado = contorno laranja no desenho e linha destacada na árvore; selecionar no desenho abre a aba Objetos, o grupo e mostra a linha. O clique atravessa porta, vidro e pessoa; parede e piso seguram. **Limpar seleção** ou o primeiro Esc limpam (o segundo Esc fecha). Móvel escondido ou que não coube sai da seleção; trocar de ambiente limpa. Selecionar não grava nada. Só os móveis da biblioteca são selecionáveis: peças soltas da estrutura (rack, mesa de centro da Torre 04) não. Sem teclado (celular, tablet) dá para selecionar pela árvore, não pelo desenho.

## Mover e apagar

**Só enquanto o 3D está aberto** (decisão do dono, 2026-12-03; guardar junto do orçamento fica para depois): nada vai ao servidor nem ao navegador. Arrastar um móvel selecionado leva todos os selecionados pelo piso; param em parede, na passagem da porta e no limite do cômodo (um eixo de cada vez), mas **podem se sobrepor entre si** e às peças da estrutura. Delete, Backspace ou **Apagar** escondem o móvel (o olho na árvore o traz de volta). **Desfazer** (Ctrl+Z) volta um passo; **Voltar ao original** restaura tudo. Trocar para outro ambiente importado ou fechar o 3D perde as mudanças. Se o vão ou o cômodo mudar e o lugar mexido não couber, o móvel volta ao lugar do arquivo. No passeio não se arrasta móvel.

## Passear

WASD ou setas. No computador o mouse fica preso e a câmera acompanha, como num jogo em primeira pessoa (±60° na vertical): há uma mira no centro, o clique abre ou fecha a porta mirada, o primeiro Esc solta o mouse, o clique no desenho prende de novo e o Esc seguinte sai do passeio (não fecha o 3D). No celular, no tablet ou se o navegador recusar prender o mouse, arrastar olha e a cruzeta anda. Olhos a 1600 mm, raio de 170 mm. Paredes, móveis e folhas barram; começa livre mesmo se o ponto do arquivo estiver dentro de algo. As cotas ficam escondidas andando.

## Servidor e permissões

- `GET /ambientes[?todos=1]`, `GET /ambientes/:id`: quem tem `orcamentos.criar` ou `ambientes.gerir`. `POST /ambientes`, `PUT /ambientes/:id` (com `versao`; 409 `alterado`), `POST /ambientes/:id/renomear` e `/ativo`: `ambientes.gerir`. Nome repetido = 409 `nome_repetido` (a tela oferece substituir). Nada é apagado: só ativar e inativar. A auditoria não guarda a definição.
- `ambientes.gerir` começa só no Administrador ("Interno completo" não a recebe), mas não é uma permissão "só administrativa": pode ser dada a outro perfil ou usuário.
- A lista não lê as definições (os encaixes ficam na coluna `tipos`). Em `orcamentos.html` ela é pedida junto com as seções dos perfis e segura a abertura do 3D por no máximo 2,5 s; se o servidor demorar, os importados aparecem na abertura seguinte.
- Os arquivos do 3D não têm valores, preço nem `innerHTML`; textos de fora entram por `textContent`.

## Importar

Produtos → Ambientes do 3D: "Importar arquivo" ou "Colar o texto" (aceita a resposta do Claude com cercas e frases em volta), conferir, pré-visualizar com uma porta de teste e salvar. Os três de `ambientes_exemplo/` precisam ser importados uma vez por essa tela.

## Editar

Clicar na linha de um ambiente salvo (ou em **Editar**) traz o texto dele para o campo, uma peça por linha; alterar, **Conferir texto** e **Salvar alterações** grava por cima (com a versão lida: se outra pessoa gravou no meio, nada é sobrescrito e o texto fica na tela). Alterações não salvas só são descartadas com confirmação. O quadro "Como editar o texto" da página (abre sozinho ao editar) diz o que mudar em qual campo; material novo no formato precisa entrar nele (o teste cobra).

## O que não foi testado

Celular, tablet, aparelho fraco, API e MySQL reais. O visual foi conferido só no Edge sem janela, com API simulada.
