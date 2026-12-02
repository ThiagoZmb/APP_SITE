# Kits de porta de correr

Montagem salva da frente Portas de correr, aplicada depois num orçamento. Desenho: `docs/superpowers/specs/2026-12-02-kits-de-correr-design.md`.

## Regras

- O kit é um ponto de partida: depois de aplicado, **tudo continua editável** (decisão do dono).
- Não guarda altura, largura, larguras por folha, furações, valor nem percentual. O preço é o de sempre (`/calcular_preco`).
- O item gravado é uma porta de correr comum, sem ligação com o kit: mudar o kit não muda orçamentos.
- Das linhas do sistema só entram as com quantidade alterada; as demais vêm da tabela do sistema na hora.
- Com "toda extensão" o tamanho do puxador não é guardado (depende da altura).
- O que não existe mais ou não é permitido fica vazio e aparece em "Ficou de fora do kit". Nunca entra outra opção no lugar. Sistema ausente fica vazio e "Adicionar item" exige escolher (trocar por "Sem sistema" mudaria o sentido das medidas).
- Escolher o kit na lista já o aplica (sem botão "Aplicar", pedido do dono); se não aplicar, a lista volta ao "Escolha um kit…".
- Depois de aplicado, o foco vai para o campo Altura (texto selecionado).
- Aplicar com um item aberto em edição troca a montagem e recalcula o valor.
- Da escolha do kit até o fim o formulário fica travado (`reservarFormParaKit`); se um item ainda está sendo carregado ou conferido, pede para aguardar.
- Falha de rede durante a aplicação não vira "ficou de fora": o formulário é limpo (nunca fica meio kit). Falha antes de mexer no formulário o deixa como estava.
- Kit nunca é apagado: ativar/desativar. Nome único. Substituir ou renomear sobe a versão; versão velha = 409.

## Onde está

| Parte | Arquivo |
|---|---|
| Validação do conteúdo | `calculo/kit_correr.js` |
| Rotas e tabela `web_correr_kits` | `rotas/kits_correr.js`, `seguranca/instalacao.js` |
| Tela (quadro Kit e janelas) | `kit_correr_tela.js` |
| Preenchimento do formulário | `orcamentos.html` (`aplicarKitCorrer`; `faltasKit` em `selecionarComboPorTexto`) |

Permissões: usar = `orcamentos.criar`; salvar e gerenciar = `kits_correr.gerir` (de início só o Administrador; migração `permissoes_kits_correr`).

## Verificação

Testes: `test/kit_correr*.test.js`, `test/kits_correr_rotas.test.js`. Tela conferida só no Edge headless com API simulada; **não testada com o cadastro real nem em celular**; DDL não rodado em MySQL real.

## Fora desta etapa

Cadastro de sistemas de correr, trilhos no plano de corte, preço próprio de kit, kits para outras frentes, limites de vão.
