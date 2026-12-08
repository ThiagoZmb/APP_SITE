# Encaixes do montador de MDF (encontro por encontro): desenho

Data: 2026-12-08. Pedido do dono. Primeiro de três trabalhos do montador, nesta ordem: (1) encaixes; (2) puxar uma face da peça (estilo empurrar/puxar do SketchUp); (3) chanfro de 45° para o puxador cavado no MDF (fresa tipo Radix 2059100). Os trabalhos 2 e 3 terão desenhos próprios.

## 1. Intenção e o porquê

Hoje só o tampo e a base têm "Montagem" (entre as laterais ou por cima/por baixo delas, `junta` em `calculo/movel.js`, escolha em `js/montador_paineis.js`), e a escolha vale para as duas laterais de uma vez. Os outros encontros (prateleira com divisória, tamponamento com tamponamento, fundo com a casca, rodapé com a lateral) são fixos. O dono monta móveis variados e quer decidir cada junção.

**Regra do dono (permanente): liberdade total, configuração total.** Todo encontro de peças é editável. O sistema oferece um padrão sensato só como ponto de partida.

## 2. Abordagens consideradas

1. **Encontro como registro próprio do móvel (escolhida pelo dono).** O sistema detecta cada par de peças que se tocam e guarda, para o par, o tipo de encaixe. A decisão fica no par, então duas peças nunca "ganham" ao mesmo tempo. Também comporta a meia-esquadria e prepara o chanfro.
2. **Cada ponta de peça escolhe a face (de dentro ou de fora) da vizinha.** Aproveita as referências atuais (`ini`/`fim` com `ref`), mas permite as duas peças escolherem "por cima" ao mesmo tempo (sobreposição) e não tem lugar natural para a meia-esquadria. Descartada.
3. **Regra geral do móvel com exceções.** Descartada: o dono pediu encontro por encontro.

## 3. Objetivos

- **G1. Todo encontro aparece e é editável.** Encontro = duas peças cujos blocos se tocam numa face (contato com folga zero ou com a folga do próprio encontro), em qualquer combinação: lateral, tampo, base, divisória, prateleira, fundo, tamponamento (cada lado) e rodapé. Frentes (portas e gavetas) não fazem parte; já têm as regras próprias de dobradiça.
- **G2. Tipos de encaixe por encontro:**
  - **A passa** (A vai até a face de fora de B; B encurta a espessura de A);
  - **B passa** (o inverso);
  - **Meia-esquadria 45°** (as duas vão até o canto externo e cada uma leva corte a 45° naquela ponta; só em encontro de canto, isto é, quando as duas peças terminam ali);
  - **Fundo em canal** (só quando uma das peças é o fundo): o fundo entra num rasgo da outra, com profundidade do canal editável (padrão 8 mm); a peça do canal não muda de medida, o fundo cresce a profundidade do canal naquela ponta;
  - **Fundo sobreposto** (só com o fundo): o fundo fica atrás, cobrindo a peça, que perde a espessura do fundo na profundidade.
  - Cada encontro tem também uma **folga** editável (padrão 0 mm), que separa as peças.
- **G3. A medida total não muda ao trocar o encaixe** (proposta já apresentada ao dono): a peça que passa a cobrir ganha, a coberta perde, e o contorno fica igual. Exceção: a meia-esquadria também não muda o contorno.
- **G4. Encontros acompanham o móvel.** Inserir, apagar, mover ou copiar peças cria e remove os encontros correspondentes. Um encontro que deixa de existir some com a sua escolha; um que volta a existir nasce no padrão.
- **G5. Móveis já salvos abrem iguais.** Os encontros de um móvel antigo nascem com o encaixe que reproduz o jeito atual (tampo/base `entre` ou `porCima`, prateleira entre as divisórias, divisória entre tampo e base, etc.). Abrir e salvar sem mexer não muda nenhuma medida.
- **G6. Lista de corte e informações da peça mostram o encaixe.** Cada ponta de peça com meia-esquadria leva "45°" na descrição; fundo em canal mostra a medida já com o canal; a peça da "Informações da peça" lista os encontros dela.

## 4. Não objetivos

- Puxar uma face (trabalho 2) e chanfro de puxador (trabalho 3).
- Estrutura de alumínio (já tem 45°/90° por barra).
- Preço, servidor, rota `/moveis` e tabela `web_moveis` (o formato salvo ganha um campo, validado no mesmo `calculo/movel_salvo.js`).

## 5. Antiobjetivos

- Duas peças se sobrepondo por causa de um encaixe.
- Móvel salvo abrindo com medida diferente.
- Escolha de encaixe que some sozinha sem que a peça tenha saído do lugar.
- Lista de encontros que esconde algum par que se toca.

## 6. Restrições

- `calculo/movel.js` continua puro (UMD, nunca altera a entrada; retorno `{ ok, movel }` / `falha(...)`); MDF em mm inteiros; regras das medidas elásticas, folga zero e "nenhuma peça sobre outra" continuam valendo (`docs/regras/montador-movel.md`).
- Encaixe impossível (ex.: meia-esquadria entre peças de espessuras que não fecham o canto, canal mais fundo que a chapa) é recusado com mensagem, sem gravar.
- Desfazer volta cada troca de encaixe (um passo).
- Testes `node:test`, sem banco; conferência no Edge headless com API simulada; teste em aparelho real fica pendente e é dito no fim.
- Altura antes da largura em todo texto e campo.

## 7. O que já foi decidido sobre o como

- Abordagem 1; encontro por encontro; liberdade total (todos os pares).
- **Tela:** aba nova "Encaixes" ao lado de Caixa, MDF e Portas, com uma linha por encontro ("Lateral esq. × Tampo — [Tampo passa ▾] folga [0]"); passar o mouse numa linha destaca o encontro no 3D. Nas Propriedades de uma peça, um bloco "Encaixes" com só os encontros dela. A "Montagem" atual do tampo e da base sai das Propriedades (vira as linhas desses encontros).
- **Decisão minha:** encontro em T (prateleira com divisória, divisória com tampo no meio do tampo): só "A passa" / "B passa" e folga; meia-esquadria só em canto. Quando a peça que passa atravessa a outra (prateleira inteira cruzando a divisória), a coberta vira **duas peças** na lista de corte e no 3D (divisória de cima e de baixo), e cada metade mantém as propriedades da original.
- **Decisão minha:** padrões de peça nova: casca e internas como hoje (tampo/base entre as laterais; prateleira entre as divisórias; divisória entre tampo e base; fundo sobreposto entre a base e o tampo, como hoje); tamponamento: o lateral passa pelo superior; rodapé como hoje (passa por baixo das laterais, de ponta a ponta; "lateral passa" é a escolha da seção 9).
- **Decisão minha:** identificador do encontro = par ordenado de ids de peça + eixo do contato; guardado em `movel.encaixes` (lista), só com os encontros fora do padrão (o padrão não é gravado), para os móveis antigos não mudarem.

## 8. Deixado para quem constrói

- Detecção dos encontros a partir dos blocos resolvidos e aplicação do encaixe no `resolver` sem laço infinito (o encaixe muda o bloco, que muda o contato).
- Como representar a peça coberta dividida em duas (decisão do encontro em T, seção 7) sem quebrar a seleção, a cópia e a biblioteca.
- Atualizar `docs/regras/montador-movel.md` e o resumo do CLAUDE.md.

## 9. Decisões depois da aprovação

- Desenho aprovado pelo dono em 2026-12-08.
- **Rodapé × lateral "lateral passa"** (decisão minha, o dono não respondeu): a altura total (A) continua sem o rodapé (regra atual "o rodapé nunca entra em medida"); só a lateral fica mais comprida, descendo a altura do rodapé até o chão, e o rodapé encurta entre as laterais. Se o dono quiser o contrário, é uma troca localizada.
- **Meia-esquadria não leva folga** (decisão minha, 2026-12-08): entre faces a 45° a folga não seria uniforme (2 mm de deslocamento = ~1,41 mm entre as faces); folga diferente de zero com 45° é recusada.
