# Desenho 3D dos puxadores

**Data:** 2026-12-04 · **Situação:** aprovado pelo dono

## Intenção

O dono quer ver no 3D o formato real das peças, não só dos perfis. Hoje a aba **Desenho 3D** de Produtos só aparece nas classes Perfil e Trilhos, e o puxador é sempre um bloco liso escuro. Esta etapa traz o desenho de seção para a classe **Puxador**.

## Objetivos

- A aba "Desenho 3D" aparece para produto de classe Puxador, com o mesmo caminho dos perfis: imagem do corte, Altura e depois Largura (mm), extrair, conferir, salvar (ou ajustar à mão).
- A pessoa indica o encaixe com um clique, conforme o **Tipo de puxador** do cadastro.
- O 3D (no quadro do orçamento, em "Ver no ambiente" e nas demais cenas que mostram a porta) estica o desenho no comprimento do puxador.
- Puxador sem desenho continua como bloco.

## Fora do escopo

- Acessórios, Sistema de correr e Revestimento (não são barras; ficou para depois).
- Perfil AC (a serralheria não tem 3D) e Perfil Composto: próxima etapa, se o dono quiser.
- Preço, peso, corte, PDF, etiquetas, desenho 2D e tabelas do VB: nada muda.
- Arrastar o puxador com distância livre (é a entrega 2 do 3D no quadro, trabalho separado).
- Recortar o perfil da porta onde o puxador embutido entra (no 3D as duas peças apenas se sobrepõem).

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| **1. Marcar o encaixe com um clique** | um clique a mais; puxador com aba fica no lugar certo | **escolhido pelo dono** |
| 2. Encaixe automático pelo contorno externo | sem clique, mas aba flutua ou enterra na porta | recusado |
| 3. Digitar quanto sai da face e entra na borda | preciso, mas exige ler o desenho técnico de cada peça | recusado |

## Encaixe, por tipo de puxador

**Total** (ex.: 1013): o puxador é aquele lado da porta.
- Clique **dentro do canal do vidro**, como no perfil. O canal é obrigatório.
- No 3D, no lado em que há puxador Total, a barra do perfil é trocada pela barra do puxador (mesma orientação do perfil: canal voltado para a abertura).

**Sobreposto e Embutido:** o puxador é preso à porta.
- Clique no **ponto de apoio**: o ponto do desenho que encosta no canto da porta onde a face da frente encontra a borda. O clique se ajusta ao vértice do contorno mais próximo quando estiver perto dele.
- Sem canal do vidro.
- A prévia mostra o puxador num pedaço de porta, com os botões **"Virar na horizontal"** e **"Virar na vertical"** para acertar o lado. O que se vê na prévia é o que se grava: não há regra de orientação para decorar.
- A barra tem o comprimento do puxador no item (o mesmo de hoje) e fica na posição escolhida (superior, centro, inferior; topo e base deitada). Nas posições do outro lado da porta o desenho é espelhado.

Produto sem Tipo de puxador salvo: a aba pede para escolher o tipo e salvar. Se o tipo mudar depois (Total ↔ os outros), o desenho antigo deixa de valer no 3D (volta o bloco) e a aba avisa para refazer o encaixe.

## Dados e servidor

- Mesma tabela `web_perfil_secoes`, mesmas rotas e permissão `perfis.desenho`. Sem tabela nem coluna nova.
- O JSON ganha `tipo: 'puxador'`. Com **canalVidro** (Total) ou com **apoio: [x, y]** em mm (sobreposto e embutido), um dos dois, nunca ambos.
- O servidor decide o tipo e o encaixe exigido pelo **cadastro** (classe e tipo de puxador), nunca pelo que a tela envia.
- Na biblioteca em memória os puxadores ficam em mapa próprio (como os trilhos): nunca são usados como perfil de porta. Tela com script antigo em cache ignora a seção.
- **Publicação:** servidor primeiro (*Manual Deploy* no Render), depois o front.

## Cor

Como hoje: a biblioteca de Acabamentos manda quando há receita; senão a cor por acabamento do desenho; senão o escuro de sempre.

## Decisões minhas (confira)

- Puxador Total: os cantos seguem a junta (45° ou reta) do **perfil da porta**, não uma junta própria do puxador. Se a altura do puxador for diferente da do perfil, o canto pode ficar com um pequeno degrau no 3D.
- Se o canal do puxador Total não couber no desenho (peça sem vidro naquele lado), não há como salvar: o canal é exigido.
- Puxador Total em porta de perfil **sem** desenho: o puxador desenhado aparece do mesmo jeito, no lugar do bloco daquele lado.
- Posições laranja de escolha do puxador continuam como retângulos simples.

## O que fica para quem construir

Nomes de funções, layout dos botões na aba (seguindo `DESIGN.md`) e a forma de montar a malha no Three.js, reaproveitando a extrusão de perfis e trilhos.

## Conferência

Testes automáticos para validação, rotas, biblioteca e montagem 3D. Visual no Edge sem janela com dados de exemplo. **Precisa do dono:** a imagem real do corte de um puxador de cada tipo (o 1013 e um sobreposto ou embutido) para confirmar que o encaixe fica certo.
