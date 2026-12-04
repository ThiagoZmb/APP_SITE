# Cenário "Armário" mais realista

**Data:** 2026-12-04 · **Situação:** aprovado pelo dono e implementado

## Intenção

O cliente vê a porta no "Ver no ambiente", e o cenário **Armário** está cru: piso, paredes e móvel de cor chapada, armário vazio atrás do vidro, câmera distante e um vazio escuro do lado direito. O objetivo é que pareça um cômodo de verdade, sem tirar a atenção da porta.

## Objetivos

- **Piso:** tábuas de madeira (padrão), porcelanato ou liso (como hoje), escolhido em Aparência.
- **Móvel:** nas cores de madeira, com veios; no branco e no grafite, laca lisa com brilho leve. Sem o contorno escuro nas peças do móvel.
- **Dentro do armário:** louças, livros e caixas nas prateleiras; no correr com cabideiro, roupas. Liga e desliga em Aparência (começa ligado). Não atravessam a porta nem prateleiras e acompanham o armário quando ele muda de lugar.
- **Cômodo:** rodapé, vaso com planta e quadro; nada de vazio escuro nas vistas "Frente" e "Perspectiva".
- **Câmera:** abre mais perto, com o armário ocupando cerca de dois terços da altura do quadro, sem cortá-lo.
- **Luz:** luz de janela vinda de um lado, com sombra mais marcada, e uma luz suave dentro do armário.

## Fora do escopo

- Os outros cenários (divisória, vão, ambientes importados) e o 3D do quadro do orçamento.
- Sombreado nos cantos (oclusão de ambiente) e "foto" fotorrealista: avaliar depois.
- Arquivos de imagem ou modelos de fora: tudo continua desenhado na hora.
- Preço, medidas, movimento das portas, PDF e banco: nada muda. Nada é gravado além do que Aparência já guarda no navegador.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| A. Usar os ambientes importados | sem código, mas não melhora o cenário Armário | continua disponível |
| **B. Caprichar no cenário Armário** | esforço médio, maior ganho visual | **escolhido pelo dono** |
| C. Oclusão de ambiente | profundidade, pode pesar no celular | depois |
| D. Foto fotorrealista | demorado ou pago, risco de alterar a porta | recusado por agora |

## Limites

- Sem cota, rótulo ou aviso novo sobre a porta; as cotas continuam medindo o mesmo.
- Em aparelho fraco ou sem o acabamento realista, a cena continua funcionando (pode ficar mais simples).
- Decoração nunca é clicável no lugar da porta nem do armário.

## O que fica para quem construir

Posição e tamanho dos objetos, cores da decoração, intensidade das luzes e nomes de funções.

## Conferência

Testes automáticos das peças montadas (dentro do armário, fora da porta, acompanham a mudança de lugar, desligáveis). Visual no Edge sem janela com dados de exemplo: giro, par, basculante e correr. **Precisa do dono:** olhar num item real e no tablet.
