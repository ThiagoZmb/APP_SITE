# Biblioteca de acabamentos (aparência dos materiais)

Desenho do projeto, 2026-12-03. Situação: **aprovado e construído (etapas 1 e 2) em 2026-12-03**. Itens marcados "(proposta)" são escolhas de quem escreveu, ainda não discutidas.

## Para que serve

Ter um cadastro da aparência de cada acabamento e revestimento (as cores já existem na tabela `cores`), pronto para ser usado a qualquer momento: primeiro no 3D da apresentação, depois em outras partes (como os desenhos que apareciam nas listas de escolha do VB). Hoje o 3D só muda a cor do perfil quando o desenho do perfil tem cor para o acabamento; o vidro sai sempre igual e a cor escolhida no item não aparece.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| Receita de aparência (tipo + cor; o sistema desenha a amostra) | rápido e igual na amostra e no 3D; não copia desenho específico de material | **escolhido pelo dono** |
| Foto por acabamento, como no VB | boa em listas; não serve para pintar a porta no 3D | recusado |
| Lista fixa no programa | simples; cada novidade exige programação | recusado |

## Objetivos

- Cadastrar a aparência sem enviar arquivo nenhum, vendo a amostra (esfera) enquanto ajusta.
- Usar os nomes que o sistema já tem, sem recadastrar.
- 3D da apresentação mostrando perfil, puxador e revestimento do item.

## Fora do escopo

- Miniaturas nas listas de escolha, PDF, desenho 2D, portal do cliente.
- Foto ou textura enviada pelo usuário.
- Qualquer alteração em preço ou em cadastro existente.

## Como a aparência é montada (proposta)

**As cores são aproveitadas da tabela `cores`** (pergunta do dono, 2026-12-03): o tom vem de `cores.REF_SISTEMA`, sem recadastrar e sem tabela nova de cores. Consulta de 2026-12-03 (só leitura): Sólida 36 de 36 e Metálica 21 de 23 no formato de 8 dígitos; "Bronze 1001" e "Bronzita" têm 6 dígitos (o código deve aceitar os dois); "Tinta Citrino" e "Tinta Pirita" estão gravadas como preto (conferir com o dono); `cores.IMAGEM` está vazia.

A receita nova cobre só o que o banco não tem, em duas listas:

| Lista | De onde vêm os nomes | O que a receita guarda |
|---|---|---|
| Acabamentos | `acabamentos` | tipo de superfície; cor própria (usada quando o item não tem cor, ex.: anodizado) |
| Revestimentos | modelos de `revestimentos_permitidos` | tipo, cor própria (usada quando o item não tem cor), transparência |

Em um item, o **acabamento dá a superfície** e a **cor dá o tom**: "Pintura sólida" + "Preto" = preto com superfície de pintura. Assim não é preciso cadastrar cada combinação.

**Tipos prontos:** pintura fosca, pintura brilhante, anodizado, metálico/inox, espelho, vidro transparente, vidro fumê ou colorido, acrílico leitoso, madeira. Cada tipo traz brilho, reflexo e transparência prontos; o ajuste fino muda brilho e transparência.

## Tela (proposta)

**Produtos → Acabamentos.** Duas abas (Acabamentos, Revestimentos), busca e filtro "sem aparência". Na amostra dá para escolher uma cor da tabela para ver o resultado; a tela não edita cores. Cada linha: amostra, nome, tipo. Ao clicar: tipo, cor, brilho, transparência e a esfera ampliada, com **Salvar** e **Limpar aparência**.

## Uso no 3D (proposta)

- Perfil, divisores e trilhos: acabamento + cor do perfil.
- Puxador: acabamento + cor do puxador.
- A cor sempre vem de `cores.REF_SISTEMA`; referência inválida mantém o que aparece hoje.
- Vidro/revestimento: receita do revestimento; a cor do revestimento do item, se estiver na tabela `cores`, troca o tom.
- Ordem de preferência: biblioteca; sem receita, o que aparece hoje (cor do desenho do perfil ou o padrão). **Nome sem receita nunca muda nada.**
- Vidro continua com 4 mm.

## Dados e permissões

- Tabela nova `web_acabamentos`: lista, nome, tipo, cor, brilho, transparência, ativo, versão, quem e quando. Um registro por lista (acabamento ou revestimento) e nome. "Limpar aparência" desativa; nada é apagado. Conflito de versão não sobrescreve.
- Ler: `orcamentos.criar` ou `acabamentos.gerir`. Gravar: `acabamentos.gerir` (nova; começa só no Administrador).
- Sem dinheiro em nenhuma resposta. Nenhuma tabela do VB é alterada.

## Etapas

1. Cadastro e tela com a amostra.
2. 3D da apresentação passa a usar.
3. Depois, se o dono quiser: miniaturas nas listas, foto/textura opcional.

As etapas 1 e 2 exigem atualizar o Render.

## Testes

Lógica pura com `node:test`: tipos e limites, composição acabamento + cor, ordem de preferência, rotas e permissão (banco simulado). Amostra e 3D conferidos no Edge sem janela. Continuam sem garantia até teste real: fidelidade das cores em monitor e aparelho reais, MySQL real.

## Fica a cargo de quem programar

Nomes de arquivos e funções, valores de cada tipo pronto, desenho da amostra.
