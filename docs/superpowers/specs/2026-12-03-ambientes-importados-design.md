# Ambientes importados e decoráveis na aba 3D

Desenho do projeto, 2026-12-03. Situação: **aguardando aprovação do dono**. Itens marcados "(proposta)" são escolhas de quem escreveu, ainda não discutidas.

## Para que serve

Os ambientes da aba 3D de `orcamentos.html` são poucos e programados à mão (`apresentacao_ambientes.js`). O dono quer ambientes variados, no estilo do artefato "Apartamento 3D", com o conjunto de portas do item dentro deles, para personalizar, caminhar e interagir.

## Objetivos

- Um **motor único** que monta qualquer ambiente a partir de uma descrição em dados.
- Ambientes criados como **artefato no Claude desktop**, exportados em arquivo e importados pelo sistema, sem publicar o sistema de novo.
- O conjunto de portas do item encaixado no ambiente, na medida do item, abrindo como hoje.
- **Passear** em primeira pessoa com colisão, além de girar a vista.
- Personalizar (nível B): medidas, cores, pisos; arrastar, girar, tirar e acrescentar móveis de uma biblioteca.
- A decoração fica salva junto do orçamento.
- Cerca de 10 ambientes.

## Fora do escopo

- Desenhar paredes e cômodos dentro do sistema (nível C).
- Várias portas ou vários itens no mesmo ambiente: um item por vez, como hoje.
- Alterar o item, o preço, o 2D ou o PDF pela apresentação (proposta: continua valendo a regra atual; a personalização é do ambiente e do movimento das portas).
- Qualquer valor em dinheiro na tela (o cliente está olhando).
- Importar código do artefato. Só entram dados.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| Arquivo de ambiente (só dados) | exige formato padrão; todo ambiente ganha portas, colisão e decoração | **escolhido pelo dono** |
| Converter o código de cada artefato | liberdade total; cada ambiente é uma tarefa de programação | recusado |
| Embutir o artefato na tela | rápido no primeiro; porta e interação diferentes em cada um | recusado |

## Restrições

- Só web (HTML/CSS/JS sem build, Express, MySQL). Tabelas novas `web_*`; nenhuma tabela do VB é alterada.
- Three.js já usado pela aba 3D. CSP de cada página mantida.
- Toda rota pelo registro de segurança; ação nova com permissão própria, descrição e migração.
- Visual por `DESIGN.md`/`tema.css`. Medidas em mm, Altura antes da Largura.
- Vidro sempre 4 mm.

## Formato do ambiente (proposta)

Arquivo JSON, versão 1:

- `nome`, `versao`.
- `encaixe`: onde as portas entram. Tipo (`divisoria` para correr, `armario` para giro, basculante e gaveta, `vao` para parede), posição, direção (0, 90, 180 ou 270 graus) e largura/altura de referência. Um ambiente pode ter um encaixe por tipo.
- `pisos`, `paredes`, `janelas`: caixas com posição, medidas e material de uma lista fechada.
- `moveis`: `tipo` da biblioteca, posição, giro e medida escolhida entre as que o móvel tem.
- `cameras`: vista inicial e ponto de partida do passeio.

**Ajuste ao vão do item:** o ambiente é desenhado com o vão de referência e o motor estica pela linha central do encaixe. O que está de um lado se afasta ou se aproxima junto; paredes e pisos que atravessam a linha esticam; **móvel nunca estica**, só se desloca. A altura segue a mesma ideia a partir do topo do vão. Móvel que passar a bloquear a passagem ou atravessar parede é escondido, com aviso "Não coube: ...".

**Validação (servidor e tela):** campos desconhecidos, material ou móvel fora das listas, número fora dos limites, arquivo acima de 200 KB ou acima de 600 peças são recusados com a lista dos erros. Texto do arquivo só entra na tela como texto.

## Biblioteca de móveis (proposta)

Código do projeto, aproveitando os móveis de `apresentacao_ambientes.js` e do artefato: cama, criado-mudo, guarda-roupa, sofá, poltrona, mesa, cadeira, tapete, estante, TV, bancada, torres, geladeira, máquina de lavar, tanque, vaso, pia, box, planta, luminária, pessoa. Cada um tem tamanhos fixos e cores permitidas.

## Modelo para o Claude desktop

Um arquivo de instruções que o dono cola no Claude desktop, com o formato, a lista de materiais e móveis, um exemplo completo, e o pedido de um artefato com pré-visualização e botão "Exportar ambiente". Um teste garante que as listas do modelo são as mesmas do motor.

## Telas

- **Aba 3D:** a lista de cenários passa a incluir os ambientes importados compatíveis com a frente do item. Vistas "Frente", "Perspectiva" e **"Passear"** (arrastar para olhar; teclas ou botões na tela para andar; paredes e móveis barram; portas abertas deixam passar).
- **Decorar:** botão que liga a edição. Tocar num móvel seleciona; arrastar move no piso, sem atravessar parede nem outro móvel; girar de 90 em 90 graus, tirar, acrescentar da biblioteca, desfazer e voltar ao original.
- **Ambientes** (tela nova, `ambientes.gerir`): importar arquivo, pré-visualizar com uma porta de teste, renomear, substituir por nova versão, desativar. Nada é apagado.

## Dados (proposta)

- `web_ambientes`: nome, definição em JSON, versão, ativo, quem e quando.
- `web_ambiente_itens`: por tipo, número e item do documento, uma **fotografia** do ambiente já personalizado. Viaja com o item (salvar, copiar, virar pedido, excluir), como `web_pp_itens`. Mudar o modelo depois não muda orçamento antigo.
- A decoração é gravada quando o orçamento é salvo, e a tela avisa que falta salvar.
- Permissões: usar e decorar = `orcamentos.criar`; importar e gerenciar = `ambientes.gerir` (nova, inicialmente só do Administrador). Quem só consulta o documento vê sem editar.

## Etapas

1. **Motor e visual:** formato, validação, biblioteca, ajuste ao vão, tela Ambientes, uso na aba 3D, medidas, cores, pisos, ligar e desligar móveis, Passear, modelo para o Claude desktop e **3 ambientes** (closet, sala com varanda, cozinha com área de serviço). Termina com a avaliação visual do dono.
2. **Decorar e salvar:** arrastar, girar, tirar, acrescentar, desfazer, gravação junto do orçamento.
3. **Restante dos ambientes:** quarto com armário, cozinha com sala, home office, banheiro, lavanderia, sala de reunião, loja com vitrine (lista a confirmar pelo dono). Criados pelo dono com o modelo.

Os cenários atuais continuam disponíveis até o dono decidir retirá-los.

## Testes

Lógica pura com `node:test`: validação, ajuste ao vão (1 a 12 folhas, vãos extremos), colisão do passeio e da decoração, gravação e cópia da fotografia (banco simulado). Visual conferido no Edge sem janela. Continuam sem garantia até teste real: celular, tablet, aparelho fraco e MySQL real.

## Fica a cargo de quem programar

Nomes de arquivos e funções, desenho de cada móvel, formato interno da fotografia, controles de toque.
