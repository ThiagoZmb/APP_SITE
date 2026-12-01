# Produtos prontos (montador paramétrico) — documento do projeto

Data: 2026-12-01. Situação: **aprovado pelo dono**.

## 1. O que é e por quê

O dono vai vender produtos "prontos" com medidas editáveis e componentes próprios: primeiro **espelhos iluminados** (alumínio, vidro, LED, fonte, touch), depois **armários** padrão (estrutura, prateleiras, portas) e outros produtos nessa linha. A referência é o PROMOB: escolhe o produto, muda as medidas e tudo se recalcula.

O que importa para o dono: **criar produtos novos sem mexer no código**, sem que a estrutura limite as possibilidades, e **ficar bem encaminhada para um 3D no futuro**.

## 2. Objetivos

- O administrador cadastra **modelos** (componentes + regras) numa tela própria e testa com medidas antes de usar.
- O vendedor adiciona um produto pronto ao orçamento/pedido: modelo, medidas, escolhas, quantidade; vê componentes e total.
- Preço = soma dos componentes (preço do cadastro de produtos) + percentual do modelo.
- Descrição resumida no PDF.
- Estrutura que aceite armários (modelo dentro de modelo), produção e 3D sem refazer os modelos já cadastrados.

**Não são objetivos (agora):** desenho/3D; montar um ambiente com vários móveis; lista de corte, plano de corte, baixa de estoque; peso; importar produto pronto por JSON/PDF; mostrar componentes ao cliente.

**Anti-objetivos (seria fracasso mesmo funcionando):** um produto novo exigir programação; só caber o espelho; um orçamento antigo mudar de valor porque o modelo mudou; componente sem preço entrar como zero.

## 3. Abordagens consideradas

| | Como é | Ganha / perde |
|---|---|---|
| A) Regras prontas | Cada componente escolhe numa lista (unidade, largura, altura, perímetro, área) + folga e multiplicador | Rápido e fácil; trava nos armários e em qualquer condição |
| **B) Variáveis e fórmulas (escolhida)** | O modelo tem medidas, perguntas e componentes com fórmulas de quantidade, tamanho e condição; modelo pode conter modelo | Flexível e é a base do 3D; exige um bom "testar" para achar erro de fórmula |
| C) Editor 3D | Peças posicionadas e desenhadas no espaço | O mais visual; várias vezes maior |

O dono escolheu a B, com o 3D depois, deixando a estrutura encaminhada.

## 4. Etapas do projeto

1. **Cadastro, cálculo e orçamento**, validados com o espelho iluminado. **← este documento**
2. Armários: modelo dentro de modelo.
3. Produção: lista de corte, vidros, estoque.
4. Desenho/3D.

Cada etapa seguinte terá o próprio documento.

## 5. Decisões do dono

- Abordagem B; 3D depois.
- Preço = soma dos componentes + percentual do modelo.
- Alumínio, vidro e LED acompanham o tamanho; fonte e touch são por unidade.
- PDF resumido, sem detalhe demais. Exemplo: "Espelho iluminado X x Y com LED 3000K, touch de acionamento e fonte 24V".

## 6. Propostas apresentadas ao dono e não contestadas

- Cada componente aponta para um produto do cadastro, ou para um grupo em que o vendedor escolhe.
- O vendedor pode trocar material e ajustar quantidade; não vê nem altera o percentual.
- O desconto do cliente entra como nos outros itens.
- PDF sem lista de componentes nem preços separados.
- Cadastrar modelos exige permissão nova, só administrativa.
- O orçamento guarda os componentes calculados.
- Cada componente já nasce com três dimensões e um papel (perfil, chapa, ferragem, elétrico), com lugar reservado para posição.

Decididas depois da revisão:

- **Cor:** cada modelo define quais cores são perguntadas (ex.: "cor do perfil", "cor do vidro"), e cada componente usa uma delas.
- **Composição:** o vendedor pode remover componentes e também acrescentar itens avulsos dentro do produto.
- **Percentual:** o preço de cada componente aparece já com o percentual embutido.

## 7. Como funciona (etapa 1)

### 7.1 Modelo

- Nome, ativo/inativo (nunca apagado), percentual, texto do PDF.
- **Medidas:** L (largura), A (altura) e P (profundidade, opcional), em mm inteiros, com mínimo, máximo e padrão por modelo.
- **Perguntas** (com um código usado nas fórmulas): número (mín., máx., padrão, inteiro), escolha (lista de opções, cada uma com rótulo e, se quiser, um produto do cadastro) e sim/não.
- **Cores:** perguntas de cor nomeadas pelo modelo; o vendedor escolhe na mesma lista de cores usada hoje no orçamento. A cor não muda o preço (o que muda é o acabamento).
- **Cálculos intermediários** nomeados (ex.: `metros_led = 2*(L+A)/1000`), usáveis nas fórmulas seguintes (ex.: escolher a potência da fonte).
- **Componentes**, cada um com:
  - nome e papel (perfil, **vidro** (inclui espelho), chapa (MDF e afins), ferragem, elétrico, serviço);
  - produto fixo do cadastro **ou** o produto vindo de uma pergunta de escolha (a lista de opções é montada à mão no modelo; não cresce sozinha pela classe do cadastro);
  - acabamento (opcional, com o mesmo percentual de acabamento dos perfis);
  - qual das cores do modelo usa (opcional);
  - forma de cobrança: unidade, metro (pelo comprimento) ou m² (comprimento × largura);
  - fórmulas de **quantidade de peças**, **comprimento**, **largura**, **espessura** e **condição** ("só se");
  - campos reservados para o 3D (posição x, y, z e orientação), vazios na etapa 1.
- Vidro é sempre **4 mm** (regra do dono).

Mão de obra e montagem são componentes de papel "serviço", cobrados por unidade (ou por metro/m²).

### 7.2 Fórmulas

Avaliador próprio, sem `eval` (as páginas têm Content-Security-Policy): `+ - * /`, parênteses, comparações, `e`/`ou`/`nao`, `se(cond, a, b)`, `min`, `max`, `arredondar`, `arredondar_cima`, `arredondar_baixo`. Variáveis: `L`, `A`, `P`, códigos das perguntas e dos cálculos. Erro de fórmula (variável inexistente, divisão por zero, resultado negativo) é mostrado com o nome do componente e **nunca** vira zero.

A tela oferece **atalhos** para as fórmulas comuns (unidade, largura, altura, perímetro, área, com folga), para o cadastro simples não exigir escrever fórmula.

### 7.3 Preço

```
componente = quantidade × medida de cobrança (1, m ou m²) × VALOR_FIXO × (1 + % do acabamento) × (1 + % do modelo)
             (arredondado em centavos; é este o valor mostrado)
unitário   = soma dos componentes mostrados
```

O percentual do modelo vale também para os itens que o vendedor acrescenta dentro do produto. *(proposta de quem escreveu)* O percentual não aparece como número, mas quem compara com o preço do cadastro consegue deduzi-lo.

Depois, o mesmo tratamento do item Avulso: desconto do cliente no item só para cliente de desconto fixo (os demais no fechamento); a porcentagem da linha como nos outros itens; o valor gravado é o da tela, com o aviso de divergência de sempre. O cálculo é feito **só no servidor** (`/calcular_preco`), e o percentual do modelo não é enviado a quem não pode gerir modelos. Produto inexistente ou sem preço **bloqueia** o item, dizendo qual componente.

### 7.4 No orçamento

Botão novo "Produto pronto" em `orcamentos.html`: modelo, L/A/P, perguntas, quantidade, observação; cores; lista dos componentes calculados (preços só com `valores.ver`). O vendedor pode:

- trocar o material (nas escolhas), o acabamento e a quantidade de peças de um componente;
- **remover** um componente (fica riscado na lista, com "restaurar"; não conta no preço nem na produção);
- **acrescentar** um item avulso dentro do produto: produto do cadastro, acabamento, cor, forma de cobrança, quantidade e medidas digitadas por ele.

Nos componentes do modelo, comprimentos e áreas vêm das medidas e não são editados à mão. Um produto sem nenhum componente é bloqueado. Medida fora do mínimo/máximo do modelo bloqueia, na tela e no servidor. O Livro de regras hoje recebe só o item; ele passa a receber também o modelo para essa regra.

Os ajustes do vendedor continuam valendo quando L, A ou P mudam, e ficam marcados como "ajustado", com um botão para voltar à regra do modelo. *(proposta de quem escreveu)*

Item salvo reaberto mostra o valor e os componentes gravados; só recalcula quando o usuário mexe ou clica em "Recalcular valor" (aí vale a versão atual do modelo, com aviso se mudou).

### 7.5 Gravação

- `ped_orc_lista_itens`: `TIPO_PRODUTO = 'Produto pronto'`, `PRODUTO` = nome do modelo, `QTD`, `DESCRICAO` = frase resumida, `UNITARIO`, `TOTAL`, `PORCENTAGEM`, `OBSERVACAO`.
- Tabela nova `web_pp_modelos`: modelo com a definição (perguntas, cálculos, componentes) em JSON, e número de versão.
- Tabela nova `web_pp_itens`: por documento e item, o modelo e versão, as medidas, as respostas, os ajustes do vendedor e os componentes calculados (nome, papel, produto, acabamento, cor, três dimensões, quantidade, preço usado, se foi removido ou acrescentado). É a **fotografia** do item.
- `web_pp_itens` acompanha o item em tudo: reabrir, regravar, copiar item, "transformar em pedido", renumerar, excluir, impressão digital de conflito. Sem ela, o item abriria travado.
- Nada em `ped_orc_itens_v4`, `vidros` ou `perfis` na etapa 1.

### 7.6 Frase do PDF

Escrita no modelo com campos entre chaves: `Espelho iluminado {L} x {A} mm com LED {led}, touch de acionamento e fonte 24V`. Os campos de escolha mostram o rótulo da opção. Trechos podem depender de uma resposta, para a frase não prometer o que não vai: `[tem_touch: , touch de acionamento]`. A condição pode ser uma resposta **ou a presença de um componente**, para que remover o touch tire o trecho da frase. Itens acrescentados pelo vendedor não entram na frase. *(proposta de quem escreveu)*

É essa frase que vai para `DESCRICAO` e que o cliente lê. Onde ela aparece:

- **PDF do pedido/orçamento (inclusive o aberto pelo portal):** `pdf/ped_orc.js` monta a descrição a partir das tabelas de itens e não lê `DESCRICAO`; precisa de um caso próprio para o produto pronto.
- **Etiquetas:** hoje o texto é cortado em 80 caracteres; balões do calendário e de Entregas, em 90. Fica assim na etapa 1.
- O portal não mostra descrição de item na tela, só pelo PDF.

### 7.7 Onde mais o item aparece

- **Guia de Produção** (PDF interno): lista os componentes com medidas e quantidades, sem preços. *(proposta de quem escreveu)*
- **Etapas de produção:** "Perfil cortado" e "Vidro cortado" se aplicam se houver componente de papel perfil ou vidro (marcação manual); "Portas montadas" vale como montagem; as de pintura seguem a regra atual para perfil/vidro. As etapas hoje olham só `perfis`, `vidros` e os planos de corte, então passam a ler também `web_pp_itens`. *(proposta de quem escreveu)*
- **Plano de corte:** o produto pronto não entra na etapa 1; num pedido com produto pronto, o corte automático não marca "Perfil cortado" nem "Vidro cortado" sozinho (hoje o de vidro sempre marca; muda para esse caso). *(proposta de quem escreveu)*

### 7.8 Tela de cadastro

Página nova `produtos_prontos.html` (menu junto de Produtos): lista de modelos; edição com medidas, perguntas, cálculos, componentes (tabela) e frase do PDF; duplicar modelo; quadro **"Testar"** que mostra componentes, frase, soma, percentual e preço para medidas digitadas, antes de salvar. Segue `DESIGN.md`.

Permissão nova `produtos_prontos.gerir` (só administrativa; no início, só o Administrador). Usar um modelo num orçamento exige o que já se exige para orçar. Alterações em modelo vão para a auditoria.

## 8. Restrições do projeto

- Node + Express + MySQL; HTML/JS puro, sem build; CSP em cada página.
- Rotas pelo `registro` de segurança; tabelas novas `web_*` criadas na subida; dinheiro escondido de quem não tem `valores.ver`.
- Cálculo em funções puras em `calculo/`, testadas com `node:test` e banco simulado.
- Consultas independentes ao banco saem juntas (a ida e volta custa ~190 ms).
- O VB não é critério de desenho; não mudar o comportamento dos itens existentes.

## 9. Deixado para quem for construir

Formato exato do JSON da definição, nomes de rotas e funções, layout fino das telas, textos de erro, limites de tamanho (quantidade de componentes, comprimento de fórmula).

## 10. Preparação para as etapas seguintes

- Componente do tipo "modelo" (etapa 2): o JSON deve distinguir o tipo do componente desde já.
- Produção (etapa 3): papel e três dimensões já gravados na fotografia.
- 3D (etapa 4): posição e orientação reservadas, com identificador estável por componente; passam a aceitar as mesmas fórmulas e variáveis.
