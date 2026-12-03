# Painel da apresentação 3D: abas, árvore de objetos e barra de vista

Desenho do projeto, 2026-12-03. Situação: **aprovado pelo dono em 2026-12-03 e construído** (a barra de vista ficou numa linha acima do desenho, para não cobrir cotas). Itens marcados "(proposta)" são escolhas de quem escreveu, ainda não discutidas.

## Para que serve

O painel lateral da aba 3D de orçamentos virou uma coluna longa de blocos com o mesmo peso (pedido do dono: "muito cheia de informações"). O objetivo é achar cada coisa sem rolar a tela, e mexer nos móveis como nos programas de 3D.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| A. Só seções recolhíveis | simples; a lista de móveis segue disputando espaço | recusado |
| B. Árvore única para tudo | compacto; campos de medida dentro de árvore ficam apertados | recusado |
| **C. Duas abas + árvore + barra de vista** | muda mais coisa; separa configurar de mexer nos objetos | **escolhido pelo dono** |

Referências: Outliner do SketchUp (árvore, busca, visibilidade, seleção sincronizada) e a lista de móveis do Sweet Home 3D (item escondido continua na lista).

## Como fica

```
 ┌─ desenho ─────────────────────────┐   ┌──────────────────────────────┐
 │ [Frente][Perspectiva][Outro lado] │   │  [ Ambiente ]     Objetos    │
 │ [Passear][Pessoa][Cotas][Tela ch.]│   │ ▾ Cenário    Cozinha c/ área │
 │                                   │   │ ▸ Portas     Independentes   │
 │                                   │   │ ▸ Medidas    2450 × 4570     │
 └───────────────────────────────────┘   │ ▸ Aparência                  │
 [Abrir] Fechadas ───●─── Abertas [Painel]└──────────────────────────────┘
```

- **Barra de vista** sobre o desenho: Frente, Perspectiva, Outro lado, Passear, Pessoa, Cotas, Tela cheia. Sai o bloco "Vista" e a caixa "Mostrar cotas" do painel. Em tela estreita os botões quebram de linha. A ajuda do Passear fica abaixo da barra.
- **Aba Ambiente:** quatro seções que abrem e fecham (Cenário, Portas, Medidas, Aparência), com os mesmos campos de hoje. Fechada, cada uma mostra um resumo em cinza (cenário; funcionamento; teto × largura; piso). (proposta) Cenário começa aberta; as outras, fechadas; mais de uma pode ficar aberta.
- **Aba Objetos:** só nos ambientes importados (nos outros cenários a aba fica desligada).
  - Busca por nome.
  - Árvore por grupos, tirados do tipo do móvel (proposta): Cozinha (bancada, geladeira, torre), Mesa e cadeiras, Sala (sofá, poltrona, TV, tapete, estante), Quarto (cama, criado-mudo, guarda-roupa), Banheiro (vaso, pia, box), Área de serviço (máquina de lavar, tanque), Decoração (planta, luminária). Grupo sem móvel não aparece.
  - Olho em cada item e em cada grupo: mostra ou esconde (substitui as caixas de marcar). Item que não coube aparece apagado, com "(não coube)".
  - Clicar no nome seleciona só aquele; Ctrl + clique soma ou tira; clicar no grupo seleciona os visíveis dele. A seleção continua sincronizada com o desenho (lá segue Ctrl + clique), e selecionar no desenho abre o grupo e mostra a linha.
  - Rodapé fixo: quantos selecionados, Apagar, Limpar, Desfazer, Voltar ao original.

## Letras e cores

- Título de seção em branco, 14 px, seminegrito, sem caixa alta; resumo em cinza, 13 px; linhas da árvore com 13 a 14 px.
- Laranja só para o que está selecionado ou ligado (aba atual com sublinhado, botão ativo, linha selecionada).
- Menos caixas: seções separadas por um filete, não por cartões.
- Alvos de toque de pelo menos 40 px em aparelho de toque; no computador as linhas podem ter 32 px.
- Cores só pelas variáveis do `tema.css`; padrão anotado no `DESIGN.md`.

## O que não muda

Cenários, medidas, portas, movimentos, cotas, mover e apagar móveis, desfazer, Passear e o botão Painel. Nada é gravado no servidor; nenhum preço aparece; nenhuma rota nova. Aba e seções abertas não ficam guardadas (proposta). No celular e no tablet em pé o mesmo painel fica embaixo do desenho.

## Acessibilidade e testes

Abas, seções, linhas e olhos são botões de verdade (teclado funciona, estado anunciado). Regras puras (grupos, busca, resumo, seleção) testadas com `node:test`; a tela conferida no Edge sem janela. Sem garantia até teste real: celular, tablet e tela pequena.

## Fica a cargo de quem programar

Nomes de arquivos e funções, desenho dos ícones, espaçamentos exatos. (proposta) O painel passa para um arquivo próprio, porque `apresentacao3d.js` já está grande.
