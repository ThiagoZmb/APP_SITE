# Pessoa realista no 3D — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o boneco de bolas e cones da apresentação 3D por um homem ou uma mulher realistas (Microsoft Rocketbox), escolhidos na seção Aparência.

**Architecture:** Os modelos são convertidos uma vez e entram no repositório como arquivos `.js` de dados (geometria já na pose e texturas em `data:`), carregados por `<script>` só quando o 3D abre: sem `fetch`, sem carregador 3D externo, sem mudar a CSP. `apresentacao_pessoa.js` decodifica, carrega e monta; `apresentacao_cena.js` não muda (o boneco atual segue sendo o espaço ocupado e a reserva).

**Tech Stack:** HTML/CSS/JS puro, Three.js 0.149 (global), node:test; conversão no Edge sem janela com o FBXLoader do three 0.147 (só ferramenta, não vai para o site).

**Spec:** `docs/superpowers/specs/2026-12-03-pessoa-realista-design.md` (aprovado pelo dono em 2026-12-03).

## Global Constraints

- Modelos: homem = `Male_Adult_08`, mulher = `Female_Adult_05`, de https://github.com/microsoft/Microsoft-Rocketbox (MIT); o aviso de licença completo vai junto em `modelos3d/LICENCA-Rocketbox.txt`.
- As duas com 1700 mm, em pé, braços ao lado do corpo, sem animação.
- Cada arquivo de pessoa com no máximo 700 KB; só o da escolhida é carregado, e só com o 3D aberto.
- Sem dependência nova de CDN, sem rota, nada no servidor, CSP igual.
- Os arquivos `apresentacao*.js` seguem sem `fetch`, `XMLHttpRequest`, `innerHTML` e sem dinheiro (as palavras "valor", "preço" e "desconto" também não); `localStorage` só em `apresentacao3d.js`.
- Carregando ou com falha: o boneco atual.
- Downloads ficam em pasta nova do scratchpad; os scripts de conversão ficam fora dela.
- Commits na `main`, sem push.

## Review Focus

1. Arquivo do modelo que não carrega (rede caiu): boneco atual, nenhum erro na tela, tenta de novo na próxima vez.
2. Trocar Homem/Mulher depressa, antes de carregar: fica a última escolha, uma pessoa só na cena.
3. Fechar o 3D durante o carregamento: nada é montado depois.
4. Escolha guardada inválida ou antiga: vira "homem".
5. Botão "Pessoa" desligado: nem modelo nem boneco, e nada é baixado.

---

### Task 1: Formato, escolha e carregamento

**Files:** Create `apresentacao_pessoa.js`, `test/apresentacao_pessoa.test.js`

**Interfaces — Produces** (UMD `ApresentacaoPessoa`):
- `PESSOAS = [{id:'homem', rotulo:'Homem', arquivo:'modelos3d/pessoa-homem.js?v=202612040600'}, {id:'mulher', rotulo:'Mulher', arquivo:'modelos3d/pessoa-mulher.js?v=202612040600'}]`
- `escolhida(id) -> 'homem'|'mulher'`
- `posicao(partes) -> {x, y, z} | null`: do item `pessoa-tronco` (`y = tronco.y - 1180`); `null` sem ele.
- `decodificar(dados) -> {malhas:[{posicoes:Float32Array(mm), normais:Float32Array, uvs:Float32Array, indices:Uint16Array|Uint32Array, textura:string, recorte:boolean}], texturas:{nome: dataUrl}} | null`
- Formato do arquivo: `ApresentacaoPessoa.registrar('<id>', {versao:1, texturas:{...}, malhas:[{textura, recorte, p, n, uv, i, i32}]})`; `p` = base64 de Int16 em décimos de mm; `n` = base64 de Int8 (x127); `uv` = base64 de Float32; `i` = base64 de Uint16 (Uint32 se `i32`).
- `registrar(id, dados)`; `carregador(documento) -> carregar(id) -> Promise<decodificado|null>`: um `<script>` por pessoa; falha resolve `null` e permite tentar de novo.

- [ ] **Step 1: testes**: `escolhida('mulher')='mulher'`, `escolhida(undefined|'x'|2)='homem'`; `posicao([{id:'pessoa-tronco',x:-5,y:1180,z:7}])` = `{x:-5,y:0,z:7}` e `posicao([])=null`; `decodificar` de um triângulo montado com `Buffer` devolve posições em mm e índices; `decodificar` com versão errada, índice fora da malha ou textura ausente = `null`; `carregador` com documento falso: dois pedidos da mesma pessoa criam um `<script>` com o `src` de `PESSOAS`; `onload` depois de `registrar` resolve os dados; `onerror` resolve `null`, remove o script e o pedido seguinte cria outro; `onload` sem registro resolve `null`.
- [ ] **Step 2:** `node --test test/apresentacao_pessoa.test.js` — Expected: FAIL (módulo não existe).
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** mesmo comando — Expected: PASS.
- [ ] **Step 5:** Commit `feat(3d): formato e carregamento das pessoas`.

### Task 2: Converter os dois modelos

**Files:** Create `ferramentas/pessoa/converter.js` (roda no navegador), `ferramentas/pessoa/LEIA-ME.txt`, `modelos3d/pessoa-homem.js`, `modelos3d/pessoa-mulher.js`, `modelos3d/LICENCA-Rocketbox.txt`; Test `test/apresentacao_pessoa_modelos.test.js`

**Interfaces — Consumes:** formato da Task 1.

- [ ] **Step 1: testes** (para `homem` e `mulher`, executando o arquivo com `vm` e um `registrar` falso): decodifica; menor Y entre -5 e 5 e maior Y entre 1690 e 1710; largura em X menor que 650 (braços baixados); profundidade em Z menor que 450; centro em X e Z a menos de 60 de zero; arquivo ≤ 700 × 1024 bytes; texturas começam com `data:image/`; licença contém "MIT License" e "Copyright (c) 2020 Microsoft".
- [ ] **Step 2:** rodar — Expected: FAIL (arquivos não existem).
- [ ] **Step 3:** converter: baixar FBX e texturas de cor (corpo, cabeça, recorte) para pasta nova do scratchpad; girar os ossos dos braços para baixo; assar a pele na pose; escalar para 1700 mm, pés em y=0, frente para +z; reduzir texturas (WebP; até 1024 px, reduzir mais se passar do peso); gravar os dois arquivos.
- [ ] **Step 4:** rodar — Expected: PASS.
- [ ] **Step 5:** olhar as duas no Edge sem janela (frente, lado, costas); corrigir o que estiver torto. Se não ficar bom ou não couber no peso, parar e avisar o dono.
- [ ] **Step 6:** Commit `feat(3d): modelos de pessoa convertidos (Rocketbox, MIT)`.

### Task 3: Ligar na apresentação e documentar

**Files:** Modify `apresentacao3d.js`, `apresentacao_pessoa.js`, `orcamentos.html`, `ambientes.html`, `test/apresentacao_tela.test.js`, `docs/regras/apresentacao-3d.md`, `CLAUDE.md`, spec

**Interfaces — Consumes:** Task 1 e 2. Produces: `ApresentacaoPessoa.montar(THREE, decodificado) -> Group` (pés na origem).

- [ ] **Step 1: testes**: `apresentacao_pessoa.js` entra na lista `NOVOS` de `apresentacao_tela.test.js`; as duas páginas o carregam antes de `apresentacao3d.js` e **não** carregam `modelos3d/`; `apresentacao3d.js` tem o seletor `'Pessoa'` com as opções de `PESSOAS`, guarda `cores.pessoa` e só chama o carregador com `v.pessoa` ligado; testes de `montar` com um THREE falso: uma malha por item, `userData.pessoa`, recorte com `alphaTest`.
- [ ] **Step 2:** rodar — Expected: FAIL.
- [ ] **Step 3:** implementar: em `construir`, com o modelo pronto da escolha atual, pular as peças `papel:'pessoa'` e pôr o grupo em `posicao(...)`; sem ele, desenhar o boneco e pedir o carregamento; ao chegar, redesenhar só se a apresentação segue aberta. Texturas em sRGB como o resto do realismo. Subir `?v=202612040600`.
- [ ] **Step 4:** `npm test` — Expected: só as 3 falhas conhecidas.
- [ ] **Step 5:** Edge sem janela: cozinha importada com homem e com mulher, e um cenário do sistema.
- [ ] **Step 6:** documentar (regras, CLAUDE.md, spec "aprovado e construído", não testado em celular/tablet). Commit `feat(3d): pessoa realista na apresentação`.
