# Estrutura de alumínio e vidro (montador)

Outro tipo do "Novo móvel" do montador de `orcamentos.html`: estantes, aparadores e nichos de barras de perfil com vidro e LED, montados em 3D. Projeto: `docs/superpowers/specs/2026-12-07-estrutura-aluminio-design.md`; plano: `docs/superpowers/plans/2026-12-07-estrutura-aluminio-etapa1.md`. **Etapa 1: sem dinheiro e sem mandar nada ao orçamento** (não há botão "Levar ao orçamento" na camada). Este arquivo será completado na Tarefa 17.

## Ligação em orcamentos.html (Tarefa 16)

- Camada própria `#es-camada` (classes `mv-*` do montador; todos os ids de `EstruturaTela.IDS`), controlada por `js/estrutura_tela.js`. Começo com Altura, Largura e Profundidade nessa ordem, ponto de partida (caixa de barras ou vazia), cantos a 90° ou 45°, perfil, acabamento e, para perfil sem desenho cadastrado, a seção (altura e largura).
- No começo do MDF (`#mv-inicio`) há o par "Móvel em MDF" / "Estrutura de alumínio" (`mv-tipo-mdf`, `mv-tipo-estrutura`). Só aparece quando o montador recebe `deps.estrutura`; sem ela o MDF é exatamente o de antes.
- O tipo em uso fica em `localStorage['montador_tipo_ativo']` (`'mdf'` ou `'estrutura'`). "Montar móvel" abre a estrutura quando ela é a ativa e o MDF nos demais casos. "Estrutura de alumínio" fecha o MDF e começa a estrutura; "Móvel em MDF" (nos dois começos) e "Criar móvel" no MDF gravam `'mdf'`.
- Voltar da estrutura ao MDF (`es-mdf`) abre o MDF no começo, sem móvel (`montador.abrirInicio()`); o rascunho de MDF guardado só é trocado quando outro móvel é criado.
- A estrutura é ligada antes do montador, cada uma no seu `try/catch`: erro numa não para a tela de orçamentos nem a outra (sem a estrutura, o par de botões some).
- Catálogo pelas rotas que já existem (`/catalogos`, `/catalogos_filtro`), via `EstruturaCatalogo`; seção do perfil pela biblioteca de seções (`PerfilSecoes`: perfil, trilho ou puxador). Biblioteca de salvos: `/moveis` com `tipo: 'estrutura'`.
- Scripts depois de `js/montador_tela.js`, na ordem `calculo/estrutura.js`, `estrutura_pecas.js`, `estrutura_materiais.js`, `estrutura_salva.js`, `js/estrutura3d.js`, `estrutura_catalogo.js`, `estrutura_menu.js`, `estrutura_paineis.js`, `estrutura_tela.js`. `perfil_secoes.js` e `desenho3d.js` subiram de versão também em `produtos.html` e `ambientes.html` (foram mexidos nesta entrega).
- Teste: `test/estrutura_orcamentos.test.js`.

## O que foi e o que não foi conferido

**Ligação (Tarefa 16, 2026-12-07):** testes no Node e conferência no Edge sem janela (headless) com API simulada, WebGL por software (SwiftShader), mouse e teclado simulados, em 1280 × 800 e 390 × 844. Página servida localmente; todas as chamadas ao servidor foram respondidas por uma API simulada (catálogo com perfis P20 e "Metalon 20x20", uma "Fita LED", vidros, acessórios "Fonte 12V"/"Touch", acabamentos Bronze/Preto, `/moveis` em memória); só a three.js veio do CDN público. Conferido nos dois tamanhos, sem erro no console:
- "Montar móvel" abre o MDF; o par "Móvel em MDF" / "Estrutura de alumínio" aparece no começo; "Estrutura de alumínio" fecha o MDF e abre o começo da estrutura (tipo ativo `estrutura`).
- Perfis do catálogo simulado no começo (o LED fora das barras); perfil sem desenho pede a seção; caixa a 90° de A 800 × L 1200 × P 400 criada com 12 barras e desenhada no 3D.
- "Barra em pé (altura)" pela faixa, achada no desenho por clique e movida com Ctrl + arrastar (o rascunho mudou de 590 para 753 mm / 1000 mm).
- "Vidro de frente" encaixado (pendência "informe a profundidade do canal", porque o perfil simulado não tem desenho) e "Fita de LED" presa à barra nº 5 escolhida na lista; painel Materiais sem nenhum "R$".
- Salvar na biblioteca (POST `/moveis` com `tipo: 'estrutura'`), "Nova estrutura", abrir da biblioteca: barras iguais às salvas.
- "Móvel em MDF" fecha a estrutura e abre o começo do MDF (tipo ativo `mdf`); depois disso "Montar móvel" abre o MDF.

**Não testado:** servidor e cadastro reais (catálogo, seções de perfil, `/moveis` em MySQL), celular, tablet e toque reais, mouse e touchpad físicos, WebGL com placa de vídeo, Mac (Cmd), leitor de tela, LED em barra arrastada no desenho (a barra foi escolhida pela lista), vidro lateral/deitado, ligação a 45° na tela, acessório, menu do botão direito no navegador e o arraste no 3D (só na vista Frente).
