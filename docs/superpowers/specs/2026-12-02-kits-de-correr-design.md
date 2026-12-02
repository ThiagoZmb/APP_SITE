# Kits de porta de correr — desenho

Situação: **aprovado pelo dono** (2026-12-02). Plano em `docs/superpowers/plans/2026-12-02-kits-de-correr.md`.

## Intenção

Montar um sistema de correr completo (perfil, vidro, puxador, sistema com trilhos e kit, ferragens) é trabalho repetido. O kit é um **ponto de partida pronto** dentro da frente Portas de correr. É comum o cliente querer algo diferente, então **depois de aplicado o kit nada fica travado**.

## Abordagens consideradas

| Abordagem | A favor | Contra | Decisão |
|---|---|---|---|
| Kit preenche a frente Portas de correr | Preço, gravação, cortes, PDF, peso e etapas continuam iguais | O kit só contém o que a frente sabe fazer | **Escolhida pelo dono** |
| Porta de correr como componente do produto pronto | Mistura porta e outros itens num produto | Mexe em preço, gravação, reabertura, PDF, peso e etapas | Fica para depois |
| Refazer a porta com fórmulas de produto pronto | Nenhum ganho | Duplica regras e não gera peças de corte | Descartada |

Liberdade do vendedor (decisão do dono): **tudo pode ser alterado**.

Como cadastrar o kit (proposta):

- **"Salvar como kit" na própria frente** (recomendada): monta-se a porta como num orçamento e salva-se com um nome. Não duplica formulário e o kit sempre aceita tudo o que a tela aceita.
- Tela de cadastro separada: repetiria todos os campos e dependências da porta de correr e teria de acompanhar cada mudança nela.

## Como funciona

Na frente Portas de correr, um quadro **Kit** no topo:

```
Kit: [ Escolha um kit… ▾ ] [Aplicar]        [Salvar como kit] [Gerenciar]
```

- **Aplicar** preenche os campos da porta com o conteúdo do kit. Altura e largura do vão já digitadas são mantidas. O valor é calculado pelo motor de sempre.
- Se o formulário já tem algo preenchido além do vão, pergunta antes de substituir.
- **Salvar como kit** guarda a montagem atual com um nome. Nome já existente pergunta se substitui o kit.
- **Gerenciar**: renomear, ativar ou desativar. Kit não é apagado.

## O que o kit guarda

Perfil, acabamento e cor; puxador, seu acabamento, cor, tamanho, posição em cada folha e "toda extensão"; revestimento e cor; divisores (tipo e quantidades); sistema, transpasse, quantidade de folhas e opção de pares; desempenador; quantidades editadas das linhas do sistema; acessórios acrescentados à mão; observação do item.

**Não guarda:** altura e largura do vão, larguras individuais das folhas, furações, valor, percentual da lista.

## Regras

- O kit não guarda preço: o valor sai do cadastro no momento do orçamento.
- O item salvo é uma porta de correr comum. Não fica ligado ao kit, então mudar o kit não muda orçamentos antigos.
- Se algo do kit não existe mais ou não é mais permitido para o perfil, o restante é preenchido e a tela **lista o que ficou de fora**. Nunca troca por outra opção sem avisar.
- O Livro de regras continua valendo ao adicionar o item, como em qualquer porta.

## Dados, rotas e permissões

- Tabela nova `web_correr_kits`: nome único, ativo, conteúdo em JSON, versão, quem e quando criou e alterou. Nenhuma tabela do VB é alterada.
- Listar kits ativos: `orcamentos.criar`. Salvar, substituir, renomear, ativar: permissão nova `kits_correr.gerir` (de início só o Administrador).
- O kit não carrega dinheiro; o servidor valida o conteúdo e o tamanho, e registra auditoria.
- Substituir um kit alterado por outra pessoa nesse meio tempo é recusado (versão).

## Fora desta etapa

- Cadastro de sistemas de correr (trilhos, kit, desconto de altura): o kit usa os sistemas que já existem.
- Trilhos e bandeira no plano de corte de perfil (hoje não entram).
- Preço próprio de kit (percentual ou preço fechado).
- Kits para porta de giro, basculante e outras frentes.
- Limites de vão por kit.

## A cargo de quem implementa

Nomes de arquivos e rotas, desenho das janelas (seguindo `DESIGN.md`) e testes. A parte nova fica em arquivos próprios; `orcamentos.html` só recebe o quadro e as ligações.
