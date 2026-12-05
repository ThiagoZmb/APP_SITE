# Montador de móveis: adicionar todas as frentes ao orçamento (2026-12-05)

Pedido do dono: "Quando tiver mais de uma porta, deve inserir todas no orçamento."

## Como funciona
- A pessoa usa "Usar" num grupo, configura e adiciona o item como sempre. Se houver outros grupos pendentes do **mesmo tipo de frente**, a tela pergunta "Adicionar também as outras N frentes com a mesma configuração?" (N = soma das quantidades). A pergunta já lista quem não vai entrar e quem entra sem furação.
- Respondido "não", a lista oferece "Adicionar as restantes (N)" enquanto a configuração estiver na memória da tela. Ela não vai ao rascunho: recarregar a página ou criar móvel novo a esquece (nada de persistência nova).
- Gaveta e basculante seguem o próprio "Usar"; cada tipo de frente tem a sua configuração.

## Decisões
- **Configuração copiada:** perfil, acabamento, cor, puxador (acabamento, cor, tamanho, toda extensão), revestimento e cor, divisor com as quantidades, desempenador e acessórios do item. **Nunca:** observação, valor, descrição, confirmações do Livro de regras.
- **Puxador "na mesma altura" (decisão do dono):** mesma distância do topo (ou da esquerda, no topo/base) da 1ª folha do primeiro item; sem distância gravada = mesma posição padrão (Superior/Centro/Inferior). Na porta de giro o puxador lateral vai sempre do lado oposto à dobradiça de cada folha (no par: 1ª folha com dobradiça à esquerda, 2ª à direita, como o formulário espelha). Topo/base, gaveta e basculante mantêm a posição; no par a 2ª folha espelha como `espelharPuxador`. O nome da posição é refeito para a distância naquela porta por `Porta3DRegras.posicaoDaDistancia` sem encaixe (o mesmo de quando a pessoa digita a distância). O preço não depende do nome (só lateral × topo/base, quantidade e total).
- **Não coube = falha, nunca ajuste:** distância + tamanho maior que a porta, ou tamanho do puxador maior que a porta (fora da toda extensão), tira aquele grupo com o motivo. Na cola, se `aplicarRegrasPuxador` ou `ajustarDistancias` ainda ajustarem algo, o grupo também falha.
- **Furos:** lado da dobradiça do grupo. Mesma altura (largura no basculante) = mesmos furos. Furos iguais ao "Dividir igual" do primeiro item = o mesmo modo automático do formulário refaz para a medida nova (porta até 250 mm: entra sem furação, com aviso). Furos digitados à mão em porta de outra medida **não** são copiados nem inventados: o item entra sem furação e a pergunta e o resumo avisam (o mesmo que o "Usar" faz hoje, que nunca copia furos).
- **Acessórios:** a quantidade gravada é do item inteiro (o servidor divide pela Qtd), então acompanha a Qtd do grupo; se a conta não der inteira, o grupo falha.
- **Preço:** cada grupo passa pelo caminho de sempre: formulário preenchido como na edição (`preencherForm`, valor 0), cálculo novo pedido ao servidor (`/calcular_preco`; `seqPreco` descarta resposta de formulário anterior), espera até o formulário ficar sem cálculo agendado nem em voo (até 30 s), Livro de regras com as confirmações daquele item e `adicionarItem({ lote: true })`. Sem preço, valor 0, 503, recusa, confirmação cancelada, rede ou tempo esgotado = o grupo não entra, o formulário é limpo e os outros seguem. Resumo no fim, na lista e numa janela.
- **Travas:** não começa (e para no meio) com item em edição, sem cliente, cliente trocado, formulário ocupado ou móvel mudado. Durante o lote: formulário `inert`, frentes, cliente, Limpar e Salvar desabilitados, editar/copiar/remover item, "Usar", kit e o "Adicionar item" manual recusados; destrava sempre (`finally`). Grupo já adicionado nunca entra de novo; clique duplo roda uma vez.
- Sem rota nova, sem mudança no servidor nem no cálculo, sem `innerHTML` novo com dados, sem dinheiro na camada do montador.

## Arquivos
`montador_lote.js` (puro: `modeloDoItem`, `planejar`, `textoPergunta`, `rodar`, `linhasResumo`), `montador_envio.js` (pergunta, botão, marcas), `montador_tela.js` (repasse das dependências), `orcamentos.html` (`criarLoteDoMontador`, `aguardarPrecoDoForm`, `adicionarItem` devolve se entrou e aceita `avisar`). Testes: `test/montador_lote.test.js`, `test/montador_envio.test.js`.
