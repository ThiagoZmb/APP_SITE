# Cenários de divisória para correr: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Seis cenários de divisória (três pares de ambientes × gesso ou portal) na apresentação 3D das portas de correr.

**Architecture:** Um módulo puro novo descreve cada ambiente como peças (caixas, planos de uma face, cilindros) com uma chave de material; `apresentacao_cena.js` o usa no lugar da divisória simples; o navegador só traduz material em cor/textura gerada em canvas.

**Tech Stack:** HTML/CSS/JS puro, Three.js 0.149.0 já carregado, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-02-cenarios-correr-design.md`

## Global Constraints

- Só leitura; nenhum preço; nada no servidor; sem biblioteca, modelo ou imagem externa; texto só por `textContent`.
- UMD como os outros módulos; mm; x direita, y cima (piso 0), z observador; vão centrado em x = 0, parede em z = 0.
- Altura antes da largura nos textos. Commits na `main`; sem push sem pedido.

## Review Focus

- Vão muito largo (6000) e muito estreito (900): móveis continuam fora da passagem e dentro do cômodo.
- Porta alta (3000): no gesso o forro sobe junto; no portal a parede acima nunca fica negativa.
- 1 porta ou "afastar" no portal: a folha corre na frente do pórtico sem atravessá-lo.
- 12 trilhos: o pórtico e o rasgo cobrem todas as raias.
- Trocar de cenário várias vezes: texturas e geometrias liberadas.

---

### Task 1: Ambientes puros

**Files:** Create `apresentacao_ambientes.js`, `test/apresentacao_ambientes.test.js`. Modify `apresentacao_regras.js` (`cenarios`), `test/apresentacao_regras.test.js`.

**Interfaces (produces, global `ApresentacaoAmbientes`):**
- `PARES = [{id:'varanda-sala', rotulo:'Varanda ↔ Sala', frente:'varanda', fundo:'sala'}, {id:'cozinha-servico', rotulo:'Cozinha ↔ Área de serviço', ...}, {id:'cozinha-sala', rotulo:'Cozinha ↔ Sala', ...}]`
- `idCenario(par, instalacao /*'gesso'|'portal'*/) -> 'par:instalacao'`; `ler(id) -> {par, instalacao} | null`; `IDS` = os 6.
- `montar({id, vao:{altura, largura}, raias, passo, zs:number[]}) -> {pecas, forro /*altura*/, face /*z da frente do vão: 60 no gesso, meia profundidade do portal*/}`
- Peça: `{id, papel, material, x, y, z, w, h, d, forma?: 'caixa'|'cilindro'|'plano', normal?: '+x'|'-x'|'+y'|'-y'|'+z'|'-z', ambiente?: 'frente'|'fundo'}`. Papéis: `parede, piso, forro, movel, portal, rasgo, ceu`.
- `ApresentacaoRegras.cenarios('Porta de Correr') -> ['armario', ...6 ids, 'vao']`; giro e demais iguais.

**Valores:** cômodo com meia-largura `V/2 + max(1200, V)`, profundidade 3500 de cada lado. Gesso: `forro = A`, sem verga; rasgo escuro de 4 mm no forro, comprimento V, profundidade `raias*passo+20`, sobre as raias. Portal: laterais e verga 150; profundidade `max(200, 2*max|z das raias dentro do vão| + passo + 40)`; `forro = max(2700, A + 450)`; parede acima da verga até o forro. Forro, paredes laterais e de fundo do cômodo e céu são `forma:'plano'` com a normal para dentro (somem vistos por fora). Nenhuma peça `movel` entra na passagem (|x| < V/2 + 200 e |z| < 900). Móveis: varanda (guarda-corpo de vidro e corrimão no fundo do cômodo, céu, mesa e 2 cadeiras, 2 vasos com planta); sala (sofá com assento, encosto e braços, tapete, mesa de centro, estante com prateleiras e objetos); cozinha (gabinetes, tampo, cooktop, forno, cuba, aéreos, geladeira); serviço (tanque com cuba e torneira, máquina de lavar com visor redondo, varal, prateleira). Pisos: sala `piso-madeira`; cozinha e serviço `piso-porcelanato`; varanda `piso-deck`.

- [ ] **Step 1: Testes:** os 6 ids e `ler`; para cada id com vãos `[900,2000,6000]` × alturas `[2200,3000]`: números finitos e dimensões > 0 (planos têm uma dimensão 0); nenhum `movel` na passagem nem cruzando outro limite do cômodo; nada acima do forro; gesso: `forro === A`, existe `rasgo` cobrindo `zs`, nenhuma peça `portal`; portal: 2 laterais + verga com material `portal`, internas ao vão por fora (|x| ≥ V/2), cobrindo as raias, `forro >= A+450`; cada ambiente tem suas peças-chave por id (`guarda-corpo`, `sofa-assento`, `geladeira`, `maquina`); 12 raias. Em regras: correr devolve 8 cenários.
- [ ] **Step 2:** rodar, ver falhar. **Step 3:** implementar. **Step 4:** passar. **Step 5:** commit `feat(apresentacao 3d): ambientes das divisorias de correr`.

### Task 2: Ligação na cena

**Files:** Modify `apresentacao_cena.js`, `test/apresentacao_cena.test.js`.

**Interfaces:** `montar` com cenário `par:instalacao`: `base = 0`; `cena.ambiente = montarAmbientes.pecas` + pessoa (sem `trilho-sup`; `trilho-inf` mantido quando houver); folhas por fora usam `face` do ambiente; `cena.divisoria = {par, instalacao, forro}`; `cena.vista = {az: 18, el: 4}`; limites dentro do cômodo.

- [ ] **Step 1: Testes:** correr 2 folhas em cada id: ambiente contém peças do par; portal com 1 folha em `fora-esq` e 2 em `afastar`: nenhuma caixa de folha cruza peça `portal` (z); recolher: raias dentro da profundidade do portal; pessoa não cruza `movel`; porta A=3000 no gesso com forro 3000. Giro continua com `divisoria` antiga.
- [ ] **Step 2-4:** falhar, implementar, passar. **Step 5:** commit.

### Task 3: Tela

**Files:** Modify `apresentacao3d.js`, `apresentacao3d.css`, `orcamentos.html` (script novo antes de `apresentacao_cena.js`, `?v=202612022100`), `test/apresentacao_tela.test.js`.

**Comportamento:** no correr os botões são "Armário", "Divisória de ambientes", "Vão na parede"; com divisória escolhida aparecem os selects "Ambientes" (3) e "Instalação" ("No gesso", "Em portal") e, no portal, bolinhas "Portal": amadeirado claro, amadeirado escuro, preto, branco (guardadas junto das outras cores). Planos = `PlaneGeometry` com `FrontSide`; cilindros = `CylinderGeometry`. Materiais por chave, com texturas de piso e madeira desenhadas em canvas (sem imagem externa), liberadas no `soltarGrupo`/`fechar`. "Outro lado" nos cenários novos.

- [ ] **Step 1: Testes:** `orcamentos.html` carrega `apresentacao_ambientes.js` antes da cena; arquivo novo sem termos proibidos; `apresentacao3d.js` libera texturas (`.map.dispose()` ou `textura.dispose()`). **Steps 2-4.** `npm test`: só as 3 falhas antigas. **Step 5:** commit.

### Task 4: Conferência visual e documentação

- [ ] Fotografar os 6 cenários no Edge headless, olhar cada um (porta instalada, trilho/portal, móveis, nada tapando) e corrigir (com teste quando for geometria).
- [ ] Atualizar `docs/regras/apresentacao-3d.md`; commit.
