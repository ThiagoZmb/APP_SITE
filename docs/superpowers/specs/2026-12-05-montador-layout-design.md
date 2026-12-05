# Montar móvel: novo layout (3D em tela quase cheia)

Data: 2026-12-05. Situação: aprovado pelo dono e executado em 2026-12-05.

## Intenção
O dono achou a tela confusa e pediu para refazer com base no Promob, mais criativa e profissional. O móvel vira o centro; os controles aparecem quando são úteis.

## Objetivos e o que fica de fora
- Achar e editar qualquer peça sem percorrer uma coluna comprida.
- Aparência profissional, coerente com `DESIGN.md` e `tema.css`.
- **Não muda:** contas, regras de frentes, envio ao orçamento, rascunho, banco (nada novo), nenhum dinheiro na camada.
- **Fora:** biblioteca de móveis salvos, texturas fotográficas, peças novas.
- **Seria fracasso:** o cartão cobrir o móvel, ou uma edição que hoje existe ficar sem lugar.

## Abordagens
- A, três colunas no estilo Promob (biblioteca, 3D, abas à direita): mais clara no computador, 3D menor.
- **B, 3D em tela quase cheia, biblioteca embaixo e cartão flutuante (escolhida pelo dono):** mais bonita e boa no tablet; o risco de cobrir o móvel e de mais cliques é tratado abaixo.

## Desenho

```
┌ Montar móvel  A 1500 × L 1000 × P 400     [Móvel] [Peças] ↶ Novo  [Levar ao orçamento (2)]  ✕ ┐
│        [Frente | 3D]  [Abrir frentes]  [Cotas]  [−  ajustar  +]                              │
│                                                              ┌ Tampo                    ✕ ┐  │
│                          ┌ Duplicar · Apagar ┐               │ MDF  9  12  15  [18]       │  │
│                              móvel em 3D                     │ Largura            964     │  │
│                        piso com sombra suave                 │ Profundidade       380     │  │
│  2 × Porta 1190 × 394                                        │ Montagem  Entre as laterais│  │
│                                                              └────────────────────────────┘  │
├ [Caixa] [Interior] [Frentes]    [desenho Lateral] [desenho Tampo] [desenho Base] ... ────────┤
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

1. **Barra de cima:** nome e medidas do móvel; botões Móvel e Peças; Desfazer, Novo móvel, Levar ao orçamento (com a quantidade de frentes) e Fechar.
2. **Controles da vista**, flutuando sobre o 3D: Frente/3D (o ativo fica marcado), Abrir frentes, Cotas e zoom (também pela roda do mouse).
3. **Biblioteca embaixo:** grupos Caixa (lateral, tampo, base, fundo, rodapé), Interior (prateleira, divisória, divisões de frentes) e Frentes (porta, gaveta, basculante). Cada peça com um desenho e o nome; clicar insere, arrastar solta no lugar.
4. **Um cartão só**, à direita, com três conteúdos: a peça selecionada; Móvel (medidas, dobradiças, folgas, tamponamento, rodapé, cores, em seções que abrem); Peças (árvore: caixa, interior, frentes, para selecionar). Fecha no ✕ ou Esc. Sem nada escolhido, não aparece.
5. **O cartão não cobre o móvel:** com ele aberto, o 3D enquadra o móvel na área livre.
6. **Menos cliques:** Duplicar e Apagar também numa barrinha junto da peça selecionada.
7. **Resumo das frentes** num canto do 3D (quantidade e Altura × Largura, avisos e erros); clicar seleciona.
8. **Visual do 3D:** fundo de estúdio, piso com sombra suave, luz sem estourar o branco, peça selecionada com contorno laranja (mantendo o material).
9. **Celular e tablet:** o cartão vira uma folha que sobe de baixo (até metade da tela); a biblioteca rola de lado; botões de pelo menos 40 px.
10. **Início (criar móvel):** os três modelos (caixote, tamponado, vazio) como cartões com desenho, ao lado dos campos Altura, Largura, Profundidade.

## Restrições
Sem bibliotecas novas; desenhos em SVG feitos no projeto; textos só por `textContent`; CSP atual; Altura antes da Largura; funciona sem WebGL (biblioteca, cartão e lista continuam); mudar o `?v=` dos arquivos alterados.

## Escolhas de quem constrói
Medidas exatas, ícones, transições (discretas, respeitando movimento reduzido) e como dividir os arquivos (a tela já está grande: separar biblioteca e cartão).

## Conferência
Testes existentes continuam; testes novos para o cartão, a árvore e o enquadramento; fotos no Edge sem janela em 1440 × 900 e 390 × 844. Celular e tablet reais não são testados aqui.
