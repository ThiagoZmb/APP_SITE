# Pessoa realista na apresentação 3D

Desenho do projeto, 2026-12-03. Situação: **aprovado pelo dono em 2026-12-03 e construído** (pesos: homem 486 KB, mulher 659 KB). Itens marcados "(proposta)" são escolhas de quem escreveu, ainda não discutidas.

## Para que serve

Pedido do dono: melhorar o realismo do boneco. A figura de hoje (`pessoa()` em `apresentacao_cena.js`) é feita de elipsoides e cones: sem rosto, com emendas aparentes. Ela existe para dar noção de tamanho da porta.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| A. Refazer o corpo por código | leve, sem arquivo externo; continua manequim | recusado |
| **B. Modelo 3D pronto** | pessoa realista de qualquer ângulo; arquivo a mais para baixar | **escolhido pelo dono** |
| C. Foto recortada | realista de frente; é plana | recusado |

## Modelo

Biblioteca **Microsoft Rocketbox** (https://github.com/microsoft/Microsoft-Rocketbox), licença **MIT**: pode ser copiada para o nosso repositório, com o aviso de licença junto. Um homem e uma mulher (proposta: `Male_Adult_08`, camisa e calça social; `Female_Adult_05`, blazer e jeans).

Os originais são pesados (texturas TGA de 12 MB cada) e vêm de braços abertos. Eles são **convertidos uma vez, por nós**, antes de entrar no repositório: braços baixados, texturas reduzidas, só o necessário para desenhar. O site não baixa nada de fora.

## Como fica

- (proposta) Em **Aparência**, a escolha "Pessoa: Homem / Mulher", guardada no navegador junto das cores. O botão **Pessoa** da barra continua mostrando e escondendo.
- (proposta) As duas com 1,70 m, a mesma referência de tamanho de hoje.
- Parada, em pé, braços ao lado do corpo. Sem animação.
- Mesmo lugar, mesmo espaço ocupado e mesmas regras de hoje (não entra em móvel, não atrapalha o clique, some pelo botão).
- Enquanto o modelo carrega, ou se falhar, aparece o boneco de hoje.

## Restrições

- Meta (ainda não medida): até 700 KB por pessoa, baixados só ao abrir o 3D e só a pessoa escolhida.
- Sem nova dependência de CDN, sem rota nova, nada no servidor; a Content-Security-Policy das páginas não é afrouxada.
- Se a conversão não der um resultado bom ou ficar muito pesada, o dono é avisado antes de qualquer troca de caminho.

## Não entra

Animação (andar, abrir a porta), várias pessoas na cena, escolha de roupa ou altura.

## Conferência

Partes puras com `node:test`; visual no Edge sem janela. Sem garantia até teste real: celular, tablet, aparelho fraco.

## Fica a cargo de quem programar

Formato do arquivo convertido, ferramenta de conversão, tamanho final das texturas, nomes de arquivos e funções.
