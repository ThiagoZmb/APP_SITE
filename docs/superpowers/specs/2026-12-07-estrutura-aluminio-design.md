# Estrutura de alumínio e vidro no montador (projeto)

Data: 2026-12-07. Decisões do dono nesta conversa; o que está marcado **(escolha do Claude)** foi proposto e pode ser corrigido.

## 1. Por quê

A ELEGANCE vende só alumínio, vidro e LED (nada em MDF). Estantes, cristaleiras, aparadores e nichos de perfil de alumínio com vidro são sempre sob medida e nunca iguais. Hoje o dono desenha no SketchUp, que é paliativo: não sabe qual perfil do cadastro é cada barra e não gera orçamento. O objetivo é **montar a estrutura em 3D dentro do sistema e sair com o preço e o item no orçamento**. O dono vai conferir o preço contra estantes já vendidas depois da primeira versão.

Exemplo de referência: aparador de tubo de alumínio (acabamento bronze), dois módulos lado a lado, vidro no tampo e na base de cada módulo e nas faces.

## 2. Objetivos

- Desenhar livremente, **com a mesma interatividade do "Montar móvel" de hoje**: selecionar, Ctrl + arrastar move, Shift + arrastar copia, cotas ao vivo digitáveis, ímã, menu da peça, bloquear, Desfazer, biblioteca de salvos, vistas de frente e 3D, câmera de `gestos3d.js`.
- **Módulos assimétricos**: as barras se ligam umas às outras; mover um montante estica/encolhe as barras presas a ele e reajusta os vidros dos dois lados.
- **Liberdade de material**: cada barra é qualquer perfil do cadastro (o dono usa vários materiais). Sistemas prontos (ex.: Evidence 9571, 9572, 9573, 9577, 9579, 9597, 9598 e ponteiras 95/96; Vegas) são atalhos e regras, nunca prisão.
- Perfis com função diferente (Evidence: o de ponta é fechado de um lado e fica virado para fora; o do meio tem canaleta dos dois lados e faz a junção): **girar/virar a barra** em passos de 90° e ver a seção real no 3D.
- Lista de materiais ao vivo e **preço calculado só no servidor**, item gravado no orçamento.

## 3. Não objetivos (primeira versão)

- Portas e gavetas dentro da estrutura (etapa 3).
- Mandar barras ao Corte de perfil e vidros ao Corte de vidros.
- Dimensionar a fonte de LED automaticamente.
- Formas em L, peças inclinadas ou curvas, barras fora dos três eixos.
- Importar do SketchUp.

## 4. Anti-objetivos (seria fracasso mesmo funcionando)

- Quebrar ou mudar o comportamento do montador de MDF existente (testes atuais devem seguir passando sem alteração de expectativa).
- Preço calculado no navegador ou valor que muda sozinho num orçamento já gravado.
- Mostrar o % de acréscimo a quem não tem a permissão dele.
- Medida ou preço inventado: perfil sem preço, vidro sem tipo ou barra com medida impossível vira erro/pendência visível, nunca zero.

## 5. Abordagens consideradas

- **A. Mesma camada do montador, com um tipo novo de móvel (ESCOLHIDA pelo dono).** Em "Novo móvel" a pessoa escolhe "Móvel em MDF" ou "Estrutura de alumínio e vidro". Tela, 3D, gestos, cotas, ímã, Desfazer e biblioteca são compartilhados; o modelo das peças, as contas, a lista de materiais e o preço da estrutura são módulos próprios. Prós: nada novo para aprender, MDF intocado. Contra: a tela passa a ter dois modos.
- B. Ferramenta separada ("Montador de estruturas"), reaproveitando só câmera/cotas. Mais código novo e duas ferramentas que se distanciam.
- C. Reaproveitar as peças de MDF trocando o material. Mistura regras de MDF (frentes, tamponado, chapa) com alumínio; cada mudança ameaça o outro lado.
- Descartada: importar do SketchUp (não sabe qual perfil do cadastro é cada barra).

## 6. O que o dono decidiu

1. **Ligação dos cantos: 45° (meia-esquadria) ou 90°, escolhida na montagem**, ligação por ligação (existem peças para os dois tipos).
2. **Vidro: sobreposto (apoiado por cima) ou encaixado (no canal do perfil), escolhido por vidro.**
3. **Materiais já estão no cadastro de produtos com preço** (`cadastro_de_produtos`, `VALOR_FIXO`). O dono não trabalha com nada padrão e mistura materiais; alguns sistemas são prontos (Vegas, Evidence).
4. **LED por metro linear; fonte, touch e outros por unidade.**
5. **Percentual de acréscimo** sobre os materiais para cobrir custos não calculados na hora.
6. Abordagem A.
7. Portas podem ficar para depois.
8. **Barras = produtos das classes Perfil, Perfil AC, Puxador e Trilhos.** `VALOR_FIXO` desses é **por metro** (como no motor das portas); **vidro por m²**.
9. **% do acabamento só nas linhas cobradas por metro linear** (barras; LED só se tiver acabamento escolhido). Vidro e acessórios por unidade nunca levam.
10. **Vidro: 4 mm por padrão, mas a espessura é escolhida por vidro** (ex.: vidro apoiado mais grosso). O 3D desenha a espessura escolhida.

## 6.1 Alcance deste projeto (escolha do Claude)
Este projeto cobre as **etapas 1 e 2**. A etapa 3 (sistemas com acessórios automáticos e portas) terá projeto próprio; o modelo das etapas 1 e 2 só precisa deixar espaço para ela (acessório ligado a ponta/ligação; frentes futuras). Sem mínimos nem arredondamentos de cobrança na primeira versão (perfil pelo comprimento de corte, vidro pela área exata); o dono compara com vendas reais e, se precisar, entra depois.

## 7. Desenho da solução

### 7.1 Peças da estrutura
- **Barra**: um produto das classes Perfil, Perfil AC, Puxador ou Trilhos ao longo de um eixo (largura x, altura y, profundidade z). Guarda: produto (código), acabamento, orientação (giro 0/90/180/270 em torno do próprio eixo + virar), e a que está presa cada ponta (à "caixa" externa ou a outra barra), no mesmo espírito das bordas presas de `calculo/movel.js`. Seção (largura × altura da barra) vem da biblioteca `web_perfil_secoes` (`calculo/perfil_secoes.js`, tipo perfil); sem desenho, um retângulo com medidas digitadas na barra **(escolha do Claude: medida obrigatória na primeira barra daquele perfil sem seção, guardada na estrutura)**. A biblioteca de seções hoje aceita só Perfil, Trilhos e Puxador: **acrescentar a classe Perfil AC** (seção do tipo perfil) para ela também ter desenho real. Na estrutura, a seção de qualquer uma dessas classes é usada só como forma da barra (canal do vidro, se houver, serve ao vidro encaixado). Acabamentos oferecidos: os de `acabamentos_permitidos` do produto; lista vazia = lista geral de `acabamentos` **(escolha do Claude)**.
- **Ligação**: onde a ponta de uma barra encontra outra. Tipo 45° ou 90°; padrão da estrutura escolhido ao criar, alterável por ligação. Define o comprimento de corte:
  - 90°: a barra que encosta desconta a espessura da barra contínua.
  - 45°: as duas barras vão até a quina externa; o corte é em meia-esquadria (registrado para a produção).
- **Vidro / espelho**: produto do cadastro, espessura, montagem `sobreposto` | `encaixado`. Colocado num quadro (plano delimitado por barras); medida derivada das barras em volta: encaixado = vão interno + 2 × profundidade do canal (da seção, quando houver `canalVidro`; senão valor digitado) − folga; sobreposto = medida externa das barras do quadro − recuo (padrão 0). Folga e recuo editáveis por vidro.
  - Espessura: **4 mm por padrão, editável por vidro** (decisão do dono). No encaixado, espessura maior que a largura do canal da seção = aviso visível (não bloqueia) **(escolha do Claude)**.
- **Fita de LED**: produto do cadastro preso a uma ou mais barras, cobrança por metro; comprimento = comprimento da barra, editável.
- **Acessório por unidade**: fonte, touch, sensor, pé, nivelador, ponteira, conector manual; quantidade.

### 7.2 Edição (mesma tela do montador)
- Caixa inicial opcional com A × L × P (gera as 12 barras do contorno e as ligações com o tipo padrão) ou começar vazio.
- Acrescentar barra arrastando da faixa de peças; ímã nas outras barras e na caixa.
- Ctrl + arrastar move; Shift + arrastar copia (com fantasma), como no MDF. Mover uma barra leva junto as pontas presas a ela; vidros e LED se reajustam.
- Cotas ao vivo digitáveis entre barras paralelas e até a caixa.
- Menu da peça: girar, virar, trocar perfil, mudar ligação, duplicar, apagar, bloquear.
- Selecionar várias barras e trocar o perfil/acabamento de todas.
- Peça fora da caixa, barra de comprimento ≤ 0 ou vidro sem quadro fechado = erro visível, não vai ao orçamento.

### 7.3 Sistemas (etapa 3)
Configuração mantida pelo Administrador (tabela `web_*` própria): nome do sistema, perfis que pertencem a ele e, para cada perfil, acessórios automáticos: por ponta livre (ex.: 9577 → ponteira 96), por ligação (conector por tipo de ligação). Na estrutura, escolher o sistema filtra a lista de perfis e liga os automáticos; a pessoa pode tirar/acrescentar à mão. Antes da etapa 3, acessórios são só manuais.

### 7.4 Lista de materiais (ao vivo, na tela)
Agrupada por produto + acabamento: perfis (nº de barras, metros, comprimentos de corte e tipo de corte), vidros (medidas, m²), LED (metros), acessórios (unidades). Mostra pendências (produto sem seção sem medida, vidro sem quadro). **Sem dinheiro na lista de quem não tem `valores.ver`.**

### 7.5 Preço (só no servidor)
- Linha = quantidade × fator da cobrança × `VALOR_FIXO` × (1 + % do acabamento, **só nas linhas por metro**): barras e LED por metro (comprimento de corte), vidro por m², acessório por unidade. A forma de cobrança sai do tipo da peça (barra/LED = metro, vidro = m², acessório = unidade). Mesma forma de cobrança e de leitura do cadastro do motor dos Produtos prontos (`calculo/pp_motor.js`, `medidaDaCobranca`) e de `calculo/precos.js`; reaproveitar, não duplicar.
- Unitário = soma × (1 + % de acréscimo). Desconto do cliente como no Avulso.
- **% de acréscimo**: padrão guardado numa configuração `web_*` e alterado na própria camada por quem tem a permissão abaixo **(escolha do Claude)**; mudar o padrão vale só para estruturas novas; alterar na estrutura exige permissão nova (`estruturas.acrescimo`, começa só no Administrador, administrativa); quem não tem não vê o percentual, só o preço final (padrão do "% do modelo" dos Produtos prontos). O item grava o percentual usado.
- Produto sem preço, inexistente ou erro de banco = recusa com motivo (padrão `ErroCadastro` → 503 / `ErroPreco` → 400), nunca zero.

### 7.6 Orçamento, PDF e produção
- "Levar ao orçamento" cria **um item** numa frente nova ("Estrutura de alumínio", nome a confirmar no front) em `orcamentos.html`: descrição gerada, A × L × P, quantidade, preço do servidor.
- O item grava uma **fotografia** (tabela `web_*` própria, como `web_pp_itens`): o JSON da estrutura, a lista de materiais, preços unitários lidos e o percentual. Reabrir o item reabre o desenho; orçamento antigo nunca muda de valor porque cadastro ou padrão mudaram (recalcular só quando a pessoa mexe ou pede, como nas decisões de 2026-11-11).
- PDF do cliente: imagem 3D (mesmo caminho do desenho da porta, `PUT /ped_orc/:tipo/:numero/desenho/:item`) e descrição, sem lista de materiais.
- Guia de Produção: lista completa (barras com perfil, acabamento, comprimento e corte 45/90; vidros com medida e montagem; LED; acessórios).
- Cópia de orçamento para pedido, etapas de produção e Livro de regras: o item segue os mesmos caminhos do Produto pronto (todo "é porta?" exclui a frente nova).

### 7.7 Biblioteca
Mesma biblioteca `web_moveis` com um campo/indicador de tipo (`mdf` | `estrutura`) **(escolha do Claude)**; a lista filtra pelo tipo em montagem. Mesmas permissões e regras (nada é apagado, versão, nome único).

## 8. Etapas

1. **Desenho**: tipo novo no "Novo móvel", barras, ligações 45/90, vidros sobreposto/encaixado, LED, acessórios manuais, girar/virar, seção real no 3D, lista de materiais ao vivo (sem preço), biblioteca.
2. **Preço e orçamento**: rota de preço, % de acréscimo e permissão, frente nova no orçamento com fotografia, PDF com imagem, Guia de Produção.
3. **Sistemas e portas**: cadastro dos sistemas com acessórios automáticos (ponteiras, conectores); portas dentro da estrutura.

## 9. Restrições do projeto (CLAUDE.md)

- Toda rota por `registro.rota(...)` com permissão; permissão nova em `seguranca/permissoes.js` com descrição; informação administrativa exige `administrativo.ver` e `data-perm`.
- Tabelas novas só `web_*` criadas em `seguranca/instalacao.js`; nenhuma alteração em tabela do VB (cadastro só lido).
- Consultas independentes em `Promise.all`; poucas idas ao banco por cálculo.
- Front sem build, UMD nos módulos puros (testáveis no Node), CSP sem inline, visual pelo `css/tema.css`/`DESIGN.md`; **Altura antes da largura** em toda exibição.
- Testes `node:test` com banco simulado; regras do módulo em `docs/regras/` e resumo no `CLAUDE.md`.
- Publicar o servidor antes do front.

## 10. Deixado ao construtor

- Estrutura interna do modelo (grafo de nós ou bordas presas), desde que o comportamento de 7.2 valha.
- Como compartilhar a camada com o montador de MDF (módulos, flags) sem mudar o MDF.
- Desenho exato dos ícones, nomes de rótulos e disposição do painel, seguindo o montador atual.
- Formato do JSON da estrutura e limites (peças, tamanho), no padrão de `calculo/movel_salvo.js`.
