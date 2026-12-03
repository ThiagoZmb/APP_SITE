# Ambientes importados, etapa 1 (motor e visual): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Importar ambientes descritos em JSON, encaixar neles as portas do item na aba 3D, ajustar medidas, cores, pisos e móveis, e passear em primeira pessoa.

**Architecture:** Módulos puros UMD em `calculo/` (formato, móveis, motor, passeio) usados no servidor, no navegador e nos testes. `apresentacao_cena.js` ganha um cenário importado que reaproveita as folhas e o movimento atuais. Ambientes guardados em `web_ambientes` e geridos por uma tela própria.

**Tech Stack:** HTML/CSS/JS sem build, Three.js 0.149 (já carregado por `desenho3d.js`), Express 4, mysql2, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-03-ambientes-importados-design.md`. Etapas 2 (decorar e salvar) e 3 ficam fora deste plano; `web_ambiente_itens` **não** é criada agora.

## Global Constraints

- Nenhum valor em dinheiro na apresentação. Nada muda no item, preço, 2D ou PDF.
- Arquivo de ambiente é só dado: nunca `eval`, nunca `innerHTML`; texto entra por `textContent`.
- Limites: arquivo até 200 KB (204800 bytes em UTF-8), até 600 peças (estrutura + móveis), nome 1 a 80 caracteres, coordenadas e medidas finitas em [-30000, 30000] mm.
- Medidas em mm; Altura antes da Largura em rótulos e textos. Vidro sempre 4 mm.
- Nenhuma tabela do VB é alterada. Rotas só por `registro.rota`. Permissão nova com descrição.
- Visual por `DESIGN.md`/`tema.css`; CSP de cada página mantida; sem script nem estilo inline em página nova.
- Os cenários atuais continuam funcionando sem mudança.
- Todo arquivo de front alterado sobe o `?v=` nas páginas que o carregam.
- Linha de base de `npm test` antes de começar: 3 falhas conhecidas (modo atendimento, selo "Entrega a agendar", análise de estoque). Nenhuma outra pode aparecer.
- Commits na `main`, locais. **Push só com o dono confirmando** (publica o front; o backend no Render é publicado à mão).

## Review Focus

1. Vão do item muito menor ou muito maior que o de referência (400 mm ou 6000 mm num ambiente desenhado com 1800): nenhuma caixa invertida; móvel que não cabe some com aviso. (Tarefa 3)
2. Texto colado do Claude com cercas ```` ```json ````, frase antes ou depois, ou JSON quebrado: as cercas são aceitas; o resto vira erro legível, nunca tela travada. (Tarefa 8)
3. Ponto de partida do passeio dentro de móvel ou parede depois de redimensionar: a pessoa começa no ponto livre mais próximo, nunca presa. (Tarefa 5)
4. Falha de rede ou ambiente desativado ao escolher um cenário importado: a cena atual continua e aparece aviso. (Tarefa 7)
5. Item que muda de frente (correr para basculante) com ambiente lembrado sem encaixe compatível: volta ao cenário padrão. (Tarefa 4)

## Convenções do formato (valem para todas as tarefas)

Sistema do arquivo: x para a direita, y para cima (piso em 0), z para o observador. Cada **encaixe** define um sistema local: origem no centro do vão no piso, parede no plano z = 0, frente em +z; `giro` (0, 90, 180, 270) gira o local em torno de y.

```json
{
  "formato": "elegance-ambiente", "versao": 1, "nome": "Closet",
  "encaixes": [{
    "tipo": "divisoria", "x": 0, "z": 0, "giro": 0, "altura": 2400, "largura": 1800, "parede": 120,
    "comodo": { "esq": -2500, "dir": 2500, "frente": 3000, "fundo": -3000, "teto": 2700 },
    "camera": { "az": 18, "el": 6, "distancia": 3500, "mira": 1200 },
    "passeio": { "x": 0, "z": 2000, "olharX": 0, "olharZ": 0 }
  }],
  "estrutura": [{ "id": "p1", "classe": "parede", "material": "parede", "x1": -2500, "x2": -900, "y1": 0, "y2": 2700, "z1": -60, "z2": 60 }],
  "moveis": [{ "id": "cama1", "tipo": "cama", "tamanho": "casal", "x": -1500, "y": 0, "z": -2000, "giro": 90 }]
}
```

`comodo` e `camera`/`passeio` são do sistema local do encaixe. `estrutura` e `moveis` são do sistema do arquivo. `encaixe.altura` é o topo do vão a partir do piso. Um encaixe por tipo.

---

### Task 1: Formato e validação

**Files:** Create `calculo/ambiente_formato.js`; Test `test/ambiente_formato.test.js`

**Interfaces:**
- Produces (UMD `AmbienteFormato`): `LIMITES = { bytes: 204800, pecas: 600, nome: 80, coord: 30000 }`; `TIPOS = ['divisoria','armario','vao']`; `CLASSES = ['piso','parede','forro','janela','detalhe']`; `MATERIAIS` = `['gesso','parede','piso-madeira','piso-porcelanato','piso-deck','madeira','madeira-clara','madeira-escura','branco','cinza','pedra','preto','inox','tecido','almofada','luz','tapete','planta','vidro-guarda','ceu']`; `validar(objeto, catalogo) -> { ok:true, ambiente } | { ok:false, erros:string[] }` (`ambiente` é cópia só com os campos conhecidos); `lerTexto(texto, catalogo)` mesmo retorno. `catalogo` = `AmbienteMoveis.CATALOGO` (Tarefa 2); nos testes desta tarefa usar `{ cama: { tamanhos: { casal: {} } } }`.

- [ ] **Step 1: Testes que falham.** Usar o JSON das convenções como `base`. Asserções:
  - `validar(base).ok === true`; campo extra em qualquer nível → `ok:false` e erro citando o nome do campo.
  - `formato` ou `versao` diferentes; `nome` vazio ou com 81 caracteres; `encaixes` vazio ou dois do mesmo tipo → erro.
  - número `NaN`, `Infinity`, `"10"` ou 30001 → erro; caixa com `x2 <= x1` (idem y, z), exceto `classe: 'piso'` e `'forro'`, que aceitam `y2 == y1` → erro nos demais.
  - material, classe, tipo de móvel, tamanho ou `giro: 45` fora das listas → erro.
  - 601 peças → erro; `lerTexto` com mais de 204800 bytes → erro; `lerTexto('{')` → `ok:false` sem lançar.
  - estrutura de classe `parede`, `janela` ou `detalhe` que invada em mais de 1 mm o retângulo do vão (|x local| < largura/2, 0 < y < altura, |z local| < parede/2) de um encaixe `divisoria`/`vao` → erro "dentro do vão".
  - `id` repetido em estrutura+móveis → erro; no máximo 20 erros na lista.
- [ ] **Step 2:** `node --test test/ambiente_formato.test.js` → FAIL (módulo inexistente).
- [ ] **Step 3: Implementar** no padrão UMD de `apresentacao_ambientes.js`, sem dependências.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** `git add` dos dois arquivos mais o spec e este plano; `git commit -m "feat(ambientes): formato e validacao do arquivo de ambiente"`.

### Task 2: Biblioteca de móveis

**Files:** Create `calculo/ambiente_moveis.js`; Test `test/ambiente_moveis.test.js`

**Interfaces:**
- Consumes: `AmbienteFormato.MATERIAIS`.
- Produces (UMD `AmbienteMoveis`): `CATALOGO[tipo] = { rotulo, tamanhos: { [id]: { rotulo, w, h, d } } }`; `montar(tipo, tamanho) -> pecas[]` com `{ id, material, x, y, z, w, h, d, forma?, eixo? }` (centro de cada peça; móvel centrado em x = z = 0, base em y = 0, frente em +z), no formato de `Ambientes.montar`.
- Tipos e tamanhos (A × L × P em mm → `h, w, d`): `cama` solteiro 1050×900×1980, casal 1050×1580×2080, king 1050×1980×2130; `criado` unico 550×500×450; `guarda-roupa` p 2200×1200×600, m 2200×1800×600, g 2200×2400×600; `sofa` dois 850×1600×900, tres 850×2200×900; `poltrona` unica 850×800×800; `mesa` redonda 760×1100×1100, retangular 760×1600×900, reuniao 760×2400×1100; `cadeira` unica 900×450×450; `tapete` p 12×1200×800, m 12×2000×1500, g 12×3000×2000; `estante` p 2100×800×360, g 2100×1800×360; `tv` media 720×1250×60; `bancada` p 900×1500×600, g 900×2400×600; `torre` unica 2200×600×600; `geladeira` unica 1850×700×700; `maquina-lavar` unica 960×680×640; `tanque` unico 910×600×550; `vaso-sanitario` unico 800×380×650; `pia` unica 900×600×450; `box` unico 1900×900×900; `planta` p 700×300×300, g 1200×500×500; `luminaria` pendente 600×220×220.

- [ ] **Step 1: Testes que falham.** Para todo tipo e tamanho: ao menos 1 peça; todo material em `MATERIAIS`; a caixa envolvente das peças cabe em `w×h×d` (tolerância 1 mm) e encosta em y = 0 (exceto `luminaria`, que encosta no topo `h`); ids únicos dentro do móvel; a lista de tipos é exatamente a acima; `montar('x','y')` devolve `[]`.
- [ ] **Step 2:** `node --test test/ambiente_moveis.test.js` → FAIL.
- [ ] **Step 3: Implementar**, aproveitando os desenhos de `apresentacao_ambientes.js` (`MOVEIS`) e do artefato "Apartamento 3D" (cama, guarda-roupa, cadeira, poltrona, vaso, pia, box, planta, luminária).
- [ ] **Step 4:** PASS. **Step 5:** commit `feat(ambientes): biblioteca de moveis`.

### Task 3: Motor (ajuste ao vão e ao cômodo)

**Files:** Create `calculo/ambiente_motor.js`; Test `test/ambiente_motor.test.js`

**Interfaces:**
- Consumes: `AmbienteFormato`, `AmbienteMoveis`.
- Produces (UMD `AmbienteMotor`):
  - `tiposDe(ambiente) -> string[]`
  - `montar(ambiente, { tipo, vao:{altura,largura}, base, medidas:{teto,largura,frente,fundo}, piso, ocultos }) -> { pecas, camera:{az,el,distancia,mira}, passeio:{x,z,olharX,olharZ}, medidas, moveis:[{id,tipo,rotulo,visivel}], avisos }`
  - Peças no formato de `Ambientes.montar`, já no sistema local do encaixe, com `papel` = `piso|parede|forro|janela|detalhe|movel`; peça de móvel leva `movelId`; forro vira `forma:'plano', normal:'-y'`; piso sem espessura vira plano `+y`.
  - `topo = base + vao.altura`. `piso` = material que substitui o de todas as peças `piso` (ou vazio). `ocultos` = ids de móveis desligados.
- Algoritmo (nesta ordem):
  1. Levar tudo ao sistema local (subtrair `x,z`, girar por `-giro`).
  2. **Cômodo:** para cada limite com medida informada (largura move `esq` e `dir` por metade; `frente` e `fundo` são as profundidades; `teto`), toda borda de estrutura no limite ou além dele (tolerância 1 mm) anda com o limite; móvel a até 100 mm do limite anda junto.
  3. **Vão em x**, `dW = vao.largura - encaixe.largura`: borda inicial `x1 >= 0` vai para `x1 + dW/2`, senão `x1 - dW/2`; borda final `x2 > 0` vai para `x2 + dW/2`, senão `x2 - dW/2`; com `dW < 0` nenhuma borda cruza 0. Móvel só desloca o centro por `sinal(x) * dW/2` (0 fica em 0).
  4. **Vão em y**, `dH = topo - encaixe.altura`: borda `y >= encaixe.altura` soma `dH`; borda abaixo fica em `min(y, topo)` quando `dH < 0`. Móvel não muda em y (luminária e peças com `y > altura` somam `dH`).
  5. Descartar caixas com dimensão ≤ 0,5 mm (planos mantêm a dimensão zero própria).
  6. **Não coube:** esconder móvel (exceto altura ≤ 30 mm) que sobreponha em mais de 20 mm uma parede, ou que entre na passagem: `|x| < vao.largura/2` e `|z| < 600` (`divisoria`/`vao`) ou `0 < z < 900` (`armario`). Aviso `Não coube: <rótulos separados por vírgula>.`

- [ ] **Step 1: Testes que falham.** Fixture: sala 5000×6000 com duas paredes divisórias (|x| de 900 a 2500), verga de y 2400 a 2700, paredes laterais, piso de x -2500 a 2500, cama encostada em `esq`, encaixe das convenções.
  - vão igual à referência: caixas idênticas às do arquivo.
  - largura 2400: paredes divisórias com borda interna em ±1200; piso de -2800 a 2800; cama desloca 300 e mantém `w`.
  - altura 2100: verga começa em 2100; teto fica em 2400.
  - larguras 400 e 6000 e alturas 1000 e 3200: toda peça não plana com `w,h,d > 0`; nenhuma parede invade o vão.
  - móvel em x = 1000 com vão 4000: não aparece, `moveis[i].visivel === false`, aviso começa com `Não coube:`.
  - `medidas.largura: 7000`: paredes laterais em ±3500 e a cama continua encostada.
  - `giro: 90` com o mesmo desenho girado no arquivo dá as mesmas peças locais que `giro: 0`.
  - `piso: 'piso-deck'` troca o material; `ocultos: ['cama1']` retira as peças sem aviso.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `node --test test/ambiente_motor.test.js` → PASS.
- [ ] **Step 5:** commit `feat(ambientes): motor de ajuste ao vao e ao comodo`.

### Task 4: Cenário importado na cena

**Files:** Modify `apresentacao_regras.js`, `apresentacao_cena.js`; Test `test/ambiente_cena.test.js`

**Interfaces:**
- Consumes: `AmbienteMotor.montar/tiposDe`.
- Produces: `ApresentacaoRegras.cenarioImportado(id) -> { id:number, tipo } | null` para `amb:<id>:<tipo>`; `Cena.montar(dados, escolhas)` aceita `escolhas.importado = { id, ambiente, medidas, piso, ocultos }` e devolve `importado: { id, tipo, nome, medidas, moveis, passeio } | null`.
- Regras: o cenário vale só se `tipo` estiver em `Regras.cenarios(frente, pares)` traduzido (`armario`→`armario`, `divisoria`→`divisoria` ou qualquer divisória do correr, `vao`→`vao`) e em `tiposDe(ambiente)`; senão, cai no cenário padrão. Folhas: `armario` calcula como hoje; `divisoria`/`vao` calculam como `vao`, com a face da parede = `encaixe.parede/2` quando corre por fora. `ambiente` final = peças do motor + móvel do armário (peças `movel-*` e `cabideiro` de `montarAmbiente`, só no tipo `armario`) + trilhos + pessoa. `vista` = `{ az, el, fov: 55, alvo: [0, mira, 0], dist: distancia }`.

- [ ] **Step 1: Testes que falham** (helpers de item copiados de `test/apresentacao_cena.test.js`): correr 3 folhas em `amb:7:divisoria` devolve as mesmas `folhas[i].origem[0]` do cenário `vao` e peças do arquivo; giro simples em `amb:7:armario` contém `movel-lado-esq` e não contém `parede-fundo` nem o `piso` de `montarAmbiente`; basculante com `importado` só `divisoria` → `importado === null` e `cenario === 'armario'`; abertura que sai do vão põe as folhas em `z > encaixe.parede/2`; sem `escolhas.importado` os resultados atuais não mudam (rodar `test/apresentacao_*.test.js`).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `node --test test/ambiente_cena.test.js "test/apresentacao_*.test.js"` → PASS.
- [ ] **Step 5:** commit `feat(ambientes): cenario importado na cena`.

### Task 5: Passeio e paredes que tapam a vista

**Files:** Create `calculo/ambiente_passeio.js`; Test `test/ambiente_passeio.test.js`

**Interfaces:**
- Consumes: peças de `Cena.montar`, `Cena.poses`, `Cena.aplicarPose`.
- Produces (UMD `AmbientePasseio`): `RAIO = 170`, `OLHOS = 1600`; `obstaculos(pecas, folhasPosadas) -> [{x1,x2,z1,z2}]` (só o que cruza y entre 100 e 1600; planos de parede contam; piso, forro, tapete e `pessoa` não); `folhasPosadas(cena, poses) -> caixas` (envolvente de cada folha na pose atual); `andar(pos, dx, dz, obs) -> {x,z}` (eixo por eixo, em passos de no máximo 100 mm); `livre(pos, obs) -> boolean`; `partida(pos, obs) -> {x,z}` (o próprio, ou o ponto livre mais próximo em anéis de 100 mm até 5000); `tapando(pecas, olho, alvo) -> Set<id>` (paredes cujo volume corta o segmento olho→alvo, menos as que tocam o plano |z| ≤ 100).

- [ ] **Step 1: Testes que falham:** parede barra o avanço e deixa deslizar ao longo dela; passo de 3000 mm não atravessa parede de 120; porta de correr fechada barra o vão e aberta deixa passar pelo lado livre; `partida` dentro de um móvel devolve ponto com `livre === true`; sem obstáculo, `andar` soma o deslocamento; parede lateral entre a câmera e o vão está em `tapando`, a divisória não.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(ambientes): passeio com colisao`.

### Task 6: Banco, permissão e rotas

**Files:** Create `rotas/ambientes.js`; Modify `seguranca/instalacao.js` (tabela e `acrescentarPermissoesAmbientes`, marcador `permissoes_ambientes`), `seguranca/permissoes.js` (`ambientes.gerir`, área Produtos, nome "Importar e gerenciar ambientes do 3D", linha em `DESCRICOES`), `index.js` (registro, subida, e `app.use('/ambientes', express.json({ limit: '300kb' }))` **antes** do `express.json` global da linha 146); Test `test/ambientes_rotas.test.js`

**Interfaces:**
- Produces: `registrarAmbientes({ rota, pool })`. Tabela `web_ambientes (id, nome VARCHAR(80) NOT NULL único, ativo, versao, definicao MEDIUMTEXT, criado_em, criado_por, alterado_em, alterado_por)`.
- Rotas (modelo: `rotas/kits_correr.js`, mesmos códigos de resposta, transação, auditoria sem a definição): `GET /ambientes` → `{ ambientes:[{id,nome,ativo,versao,tipos}] }` (`?todos=1` só para quem gerencia); `GET /ambientes/:id` → `{ ambiente:{id,nome,ativo,versao,definicao} }`; `POST /ambientes {definicao}` (201; nome = `definicao.nome`); `PUT /ambientes/:id {definicao, versao}`; `POST /ambientes/:id/renomear {nome}`; `POST /ambientes/:id/ativo {ativo}`. Ver = `algum: ['orcamentos.criar','ambientes.gerir']`; gravar = `ambientes.gerir`. Validação sempre por `AmbienteFormato.validar(def, AmbienteMoveis.CATALOGO)`; grava a cópia limpa. Renomear atualiza também `definicao.nome`.

- [ ] **Step 1: Testes que falham** (modelo: `test/kits_correr_rotas.test.js`): sem permissão 403; criar válido 201; inválido 400 com `erros`; corpo de 150 KB válido é aceito; nome repetido 409 `nome_repetido`; `PUT` com versão antiga 409 `alterado`; inativo some da lista e dá 404 a quem não gerencia; id inválido 404; permissão no catálogo com descrição e dada só ao Administrador.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → só as 3 falhas conhecidas (testes de registro e de catálogo de permissões podem pedir atualização). **Step 5:** commit `feat(ambientes): tabela, permissao e rotas`.

### Task 7: Aba 3D (lista, ajustes e Passear)

**Files:** Create `apresentacao_importados.js` (controles do cenário importado e do passeio, para `apresentacao3d.js` não crescer mais); Modify `apresentacao3d.js`, `apresentacao3d.css`, `orcamentos.html`; Test `test/ambiente_tela.test.js`

**Interfaces:**
- Consumes: Tarefas 3 a 6.
- Produces: `Apresentacao3D.abrir(dados, { titulo, aoErro, ambientes: [{id,nome,tipos}], lerAmbiente: async id => definicao, cenarioInicial? })`. `orcamentos.html` busca `GET /ambientes` antes de abrir (falha → abre sem importados).
- Tela: grupo "Ambientes importados" na combobox, só os compatíveis; escolher chama `lerAmbiente` (uma vez por sessão aberta, guarda em memória) e, se falhar, mantém a cena e mostra "Não foi possível carregar o ambiente." Seção Medidas: Altura do teto, Largura, Profundidade da frente, Profundidade do fundo. Seção Aparência: "Piso" (Do ambiente, Madeira, Porcelanato, Deck). Seção "Móveis": uma caixa por móvel, desligada e com "não coube" quando for o caso. Vista: botão "Passear" (fov 70, altura `OLHOS`, arrastar olha, W A S D/setas e quatro botões na tela andam a 2000 mm/s, Esc continua fechando; "Frente" ou "Perspectiva" saem do passeio). Forro só visível de dentro; na vista orbital, esconder `tapando(...)`. Com o passeio ligado, toque curto numa porta continua abrindo.

- [ ] **Step 1: Testes que falham** (estilo de `test/apresentacao_tela.test.js`): scripts novos carregados em `orcamentos.html` na ordem formato, móveis, motor, passeio antes de `apresentacao_cena.js`; textos "Ambientes importados", "Passear", "Não foi possível carregar o ambiente."; nenhum `innerHTML` nem `valor|preco|preço|R\$` nos arquivos novos; função pura exportada `compativeis(lista, cenarios)` filtra por tipo; `carregar(id)` com `lerAmbiente` rejeitando devolve `{ ok:false }` sem lançar e não guarda no cache.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → só as 3 conhecidas.
- [ ] **Step 5: Conferir no Edge sem janela** com ambiente de exemplo (correr 3 folhas e giro): capturas das vistas orbital e passeio, sem erro no console. Registrar o que não foi testado (celular, tablet).
- [ ] **Step 6:** commit `feat(ambientes): cenarios importados e passeio na aba 3D`.

### Task 8: Tela Ambientes

**Files:** Create `ambientes.html`, `ambientes.js`, `ambientes.css`; Modify `layout.js` (subitem de Produtos, `'ambientes.html': ['ambientes.gerir']`); Test `test/ambientes_pagina.test.js`

**Interfaces:**
- Consumes: rotas da Tarefa 6, `AmbienteFormato.lerTexto`, `Apresentacao3D.abrir`.
- Produces: `AmbientesTela.extrairJson(texto) -> string` (tira cercas ```` ```json ```` e texto fora do primeiro `{` ao último `}`); `AmbientesTela.portaDeTeste(tipo) -> dados` (correr 3 folhas A 2200 × L 700 para `divisoria`/`vao`; giro em par A 2100 × L 500 para `armario`).
- Tela: "Importar arquivo" (.json) e caixa "Colar o texto"; erros em lista; "Pré-visualizar" antes de salvar; salvar; na lista: pré-visualizar, renomear, substituir (nova versão), ativar/desativar. Sem apagar. Padrões de tela de `DESIGN.md` (cabeçalho fixo da tabela).

- [ ] **Step 1: Testes que falham:** `extrairJson` com cercas e frases em volta devolve JSON que `lerTexto` aceita; `extrairJson('oi')` leva a erro legível sem lançar; para cada tipo, `Cena.montar(portaDeTeste(tipo), {}).ok === true`; página com CSP, sem script/estilo inline, `tema.css` por último; `layout.js` contém o item.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → só as 3 conhecidas. **Step 5:** conferir no Edge sem janela com API simulada. **Step 6:** commit `feat(ambientes): tela de importacao`.

### Task 9: Três ambientes, modelo para o Claude desktop e documentação

**Files:** Create `ambientes_exemplo/closet.json`, `ambientes_exemplo/sala-varanda.json`, `ambientes_exemplo/cozinha-servico.json`, `docs/modelo_ambiente_claude.md`, `docs/regras/ambientes.md`; Modify `CLAUDE.md` (item na seção 1, resumo na 5, pastas na 2); Test `test/ambientes_exemplos.test.js`

**Interfaces:** Consumes: `lerTexto`, `AmbienteMotor.montar`, `CATALOGO`, `MATERIAIS`.

- Closet: encaixes `armario` e `divisoria`. Sala com varanda e cozinha com área de serviço: `divisoria` e `vao`.
- Modelo: instruções para colar no Claude desktop, em português: o formato, as listas, os limites, o exemplo, e o pedido de um artefato com pré-visualização 3D simples e botão "Exportar ambiente" que baixa o `.json` **e** mostra o texto para copiar.

- [ ] **Step 1: Testes que falham:** os 3 arquivos passam em `lerTexto`; cada encaixe monta com larguras 1200, 1800, 3000 sem aviso "Não coube" na largura de referência e com `partida` livre; o modelo contém todo item de `MATERIAIS`, todo `tipo` e todo id de tamanho, e o bloco ```` ```json ```` de exemplo é aceito por `lerTexto`.
- [ ] **Step 2:** FAIL. **Step 3:** escrever os arquivos. **Step 4:** `npm test` → só as 3 conhecidas.
- [ ] **Step 5:** capturas no Edge sem janela dos 3 ambientes para o dono avaliar o visual.
- [ ] **Step 6:** commit `docs(ambientes): exemplos, modelo para o Claude desktop e regras`. **Pedir confirmação antes do push**; lembrar o dono do deploy no Render e de importar os 3 exemplos pela tela.
