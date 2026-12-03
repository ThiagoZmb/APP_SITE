# Biblioteca de acabamentos (tela Produtos → Acabamentos, tabela `web_acabamentos`)

Cadastro da aparência de cada acabamento e revestimento: tipo de superfície e cor, sem enviar arquivo nenhum. Spec: `docs/superpowers/specs/2026-12-03-biblioteca-acabamentos-design.md`.

## Arquivos

- `calculo/aparencia.js` (UMD `Aparencia`, servidor e navegador): tipos prontos, validação, cor, composição e amostra em CSS.
- `rotas/aparencias.js`: rotas. `acabamentos.html/.js/.css`: tela.
- No 3D: `apresentacao_cena.js` (qual material cada peça recebe), `desenho3d.js`, `apresentacao_realismo.js`, `apresentacao3d.js`.

## Dados

- `web_acabamentos`: lista (`acabamento` ou `revestimento`), nome, tipo, cor (#rrggbb, opcional), brilho (0 a 100), transparência (0 a 95, só nos tipos transparentes), ativo, versão, quem e quando. Um registro por lista e nome.
- Só leitura: `acabamentos` (nomes dos acabamentos), `revestimentos_permitidos` (nomes dos revestimentos) e `cores` (o tom, em `REF_SISTEMA`, com 8 dígitos ARGB ou 6 RGB). **Nenhuma tabela do VB é alterada.**
- Nada é apagado: "Limpar aparência" desativa; cadastrar de novo reaproveita a linha. Versão diferente da que a pessoa viu = 409 `alterado`, sem sobrescrever.
- Nomes se ligam sem diferenciar maiúsculas, acentos e espaços repetidos.

## Rotas e permissão

| Rota | Permissão |
|---|---|
| `GET /aparencias` (receitas ativas e cores) | `orcamentos.criar` ou `acabamentos.gerir` |
| `GET /aparencias/gestao` (as duas listas, com versão) | `acabamentos.gerir` |
| `PUT /aparencias` (salvar) | `acabamentos.gerir` |
| `POST /aparencias/limpar` | `acabamentos.gerir` |

`acabamentos.gerir` começa só no Administrador (migração `acrescentarPermissoesAcabamentos`). Nenhuma resposta tem dinheiro. Auditoria: `aparencia_salva` e `aparencia_limpa`.

## O que o 3D faz com o cadastro

- Perfil, divisores e trilhos: acabamento do item + cor do perfil. O acabamento dá a superfície; a cor da tabela `cores` dá o tom; sem cor no item, vale a cor própria da receita.
- Puxador: acabamento e cor do puxador; sem acabamento do puxador na tela, herda o acabamento (e a cor) do perfil; com acabamento próprio e sem cor, vale a cor da receita.
- Vidro ou revestimento: receita do revestimento; a cor do revestimento do item, se estiver em `cores`, troca o tom. Madeira desenha veios.
- **Nome sem receita, cor inválida ou biblioteca indisponível (Render antigo, sem permissão, falha de rede): o 3D abre como sempre.**
- Espelho recebe reflexo mais forte, para não parecer vidro fumê. Sem o realismo, o metal é contido para não ficar preto.
- Vidro continua com 4 mm. Preço, item, 2D e PDF não mudam.

## Limites e pendências

- **Não testado em MySQL real, em item real, nem em celular, tablet ou placa de vídeo real.** Conferido com banco simulado e no Edge sem janela com dados de exemplo. A fidelidade das cores depende do monitor.
- Os veios da madeira não aparecem em perfil que usa o desenho de seção cadastrado (a peça não tem coordenada de desenho).
- Cores a conferir com o dono: "Tinta Citrino" e "Tinta Pirita" estão gravadas como preto na tabela `cores`.
- Fica para depois: desenhos nas listas de escolha (como no VB), PDF, 2D, portal do cliente.
- **Depois do push, o Render precisa ser atualizado à mão**; até lá a tela nova avisa que o servidor ainda não tem o cadastro.
