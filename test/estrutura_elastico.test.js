// Estrutura de alumínio e vidro: medidas elásticas (a caixa segue o contorno das barras; calculo/estrutura.js).
// Fixtures iguais às de test/estrutura_edicao.test.js: caixa 800 (altura) × 1200 (largura) × 400 (profundidade),
// seção 20 × 20, 90°. Montantes 1 (esq, trás), 2 (esq, frente), 3 (dir, trás), 4 (dir, frente); travessas 5 a 8;
// profundidade 9 (baixo, esq), 10 (baixo, dir), 11 (cima, esq), 12 (cima, dir).
const test = require('node:test');
const assert = require('node:assert');
const E = require('../calculo/estrutura.js');
const M = require('../calculo/movel.js');
const semSecao = () => null;
const base = { altura: '800', largura: '1200', profundidade: '400', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 } };
const caixa = (extra = {}) => E.novo({ ...base, inicio: 'caixa', ...extra }, semSecao).estrutura;
const vazia = () => E.novo({ ...base, inicio: 'vazio' }, semSecao).estrutura;
const res = (est, id) => E.resolver(est, semSecao).barras.find(b => b.id === id);
const barra = (est, id) => est.barras.find(b => b.id === id);
const copia = o => JSON.parse(JSON.stringify(o));
function comModulos() {
  let est = E.inserirBarra(caixa(), 'y', 600, 400, semSecao).estrutura;
  est = E.inserirBarra(est, 'x', 300, 400, semSecao).estrutura;
  return E.inserirBarra(est, 'x', 900, 400, semSecao).estrutura;
}

test('ajuste: caixa nova e comModulos não mudam; vazia mantém a caixa', () => {
  for (const est of [caixa(), comModulos(), caixa({ ligacao: '45' })]) {
    assert.deepEqual(E.ajustarAoContorno(est, semSecao), { ok: true, estrutura: est, mudou: [] });
  }
  const v = vazia();
  assert.deepEqual(E.ajustarAoContorno(v, semSecao), { ok: true, estrutura: v, mudou: [] });
});

test('ajuste: montantes da direita recuados 36 encolhem a largura; travessas acompanham; idempotente', () => {
  const est = caixa();
  // o lado direito inteiro recua 36: montantes 3 e 4 e as barras de profundidade da direita (10 e 12)
  for (const id of [3, 4, 10, 12]) barra(est, id).pos.x = { de: 'fim', mm: 36 };
  const antes = copia(est);
  const r = E.ajustarAoContorno(est, semSecao);
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.mudou, [{ campo: 'largura', de: 1200, para: 1164 }]);
  assert.equal(M.textoDoAjuste(r.mudou), 'Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura');
  assert.deepEqual([r.estrutura.largura, res(r.estrutura, 3).x1, res(r.estrutura, 5).corte, barra(r.estrutura, 3).pos.x.mm], [1164, 1164, 1124, 0]);
  assert.deepEqual(E.ajustarAoContorno(r.estrutura, semSecao).mudou, []);
  assert.deepEqual(est, antes, 'a entrada não muda');
});

test('ajuste: barra além da face de início (pos.x inicio -100) cresce para a esquerda; o resto fica no lugar na tela', () => {
  const est = comModulos();
  for (const id of [1, 2]) barra(est, id).pos.x = { de: 'inicio', mm: -100 };
  const r = E.ajustarAoContorno(est, semSecao);
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.mudou, [{ campo: 'largura', de: 1200, para: 1300 }]);
  assert.deepEqual([r.estrutura.largura, res(r.estrutura, 13).x0, res(r.estrutura, 3).x1, res(r.estrutura, 5).corte], [1300, 690, 1300, 1260]);
  assert.deepEqual([barra(r.estrutura, 1).pos.x.mm, res(r.estrutura, 1).x0], [0, 0]);
  assert.deepEqual(E.resolver(r.estrutura, semSecao).pendencias, []);
  assert.deepEqual(E.ajustarAoContorno(r.estrutura, semSecao).mudou, []);
});

test('ajuste: passar de 10000 é recusado', () => {
  const est = caixa();
  barra(est, 3).pos.x = { de: 'fim', mm: -9000 };
  assert.deepEqual(E.ajustarAoContorno(est, semSecao), { ok: false, erro: 'A estrutura passaria de 10000 mm.' });
});

test('ajuste: travessa sozinha não encolhe a estrutura para a seção dela (o eixo não fecha)', () => {
  const r0 = E.inserirBarra(vazia(), 'x', 600, 400, semSecao);
  assert.ok(r0.ok, r0.erro);
  const r = E.ajustarAoContorno(r0.estrutura, semSecao);
  assert.deepEqual([r.ok, r.mudou], [true, []]);
  // duas travessas no mesmo nível (trás e frente, embaixo) também não fecham a altura; a profundidade fica (0..400)
  let est = vazia();
  est = E.inserirBarra(est, 'x', 600, 10, semSecao).estrutura;
  est = E.inserirBarra(est, 'x', 600, 10, semSecao).estrutura;
  barra(est, 2).pos.z = { de: 'inicio', mm: 0 };
  assert.deepEqual(E.ajustarAoContorno(est, semSecao).mudou, []);
  // montante sozinho: a largura e a profundidade ficam
  const m = E.inserirBarra(vazia(), 'y', 300, 400, semSecao).estrutura;
  assert.deepEqual(E.ajustarAoContorno(m, semSecao).mudou, []);
});

test('ajuste: travessas embaixo e em cima fecham a altura; a de cima rebaixada encolhe a altura', () => {
  let est = vazia();
  est = E.inserirBarra(est, 'x', 600, 10, semSecao).estrutura;   // id 1, embaixo
  est = E.inserirBarra(est, 'x', 600, 790, semSecao).estrutura;  // id 2, em cima (y de 'fim', mm 0)
  assert.deepEqual(E.ajustarAoContorno(est, semSecao).mudou, []);
  barra(est, 2).pos.y = { de: 'fim', mm: 50 };
  const r = E.ajustarAoContorno(est, semSecao);
  assert.deepEqual(r.mudou, [{ campo: 'altura', de: 800, para: 750 }]);
  assert.deepEqual([res(r.estrutura, 2).y1, barra(r.estrutura, 2).pos.y.mm], [750, 0]);
});

test('ajuste: barra sem medida (sem seção) não conta no contorno; vários eixos na ordem altura, largura, profundidade', () => {
  const est = caixa();
  barra(est, 3).pos.x = { de: 'fim', mm: 36 }; barra(est, 4).pos.x = { de: 'fim', mm: 36 };
  barra(est, 10).pos.x = { de: 'fim', mm: 36 }; barra(est, 12).pos.x = { de: 'fim', mm: 36 };
  for (const id of [7, 8, 11, 12]) barra(est, id).pos.y = { de: 'fim', mm: 100 };
  for (const id of [1, 2, 3, 4]) barra(est, id).comprimento = 700; // montantes só até as travessas de cima
  const r = E.ajustarAoContorno(est, semSecao);
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.mudou, [{ campo: 'altura', de: 800, para: 700 }, { campo: 'largura', de: 1200, para: 1164 }]);
  assert.equal(M.textoDoAjuste(r.mudou), 'Medidas ajustadas ao contorno das peças: 800 → 700 de altura, 1200 → 1164 de largura');
  // perfil sem seção: a barra fica sem medida e não entra no contorno
  const s = caixa();
  barra(s, 3).produto = 'SEM'; barra(s, 4).produto = 'SEM';
  const r2 = E.ajustarAoContorno(s, semSecao);
  assert.deepEqual([r2.ok, r2.mudou], [true, []]);
});

test('ajuste: comprimento fixo com casa decimal fica dentro da caixa (sem pendência nova)', () => {
  let est = vazia();
  est = E.inserirBarra(est, 'x', 600, 10, semSecao).estrutura;
  est = E.inserirBarra(est, 'x', 600, 790, semSecao).estrutura;
  // medidas elásticas (2026-12-08): definirComprimento já termina ajustado, então o comprimento entra direto no modelo
  for (const id of [1, 2]) barra(est, id).comprimento = 1163.4;
  const r = E.ajustarAoContorno(est, semSecao);
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.mudou, [{ campo: 'largura', de: 1200, para: 1164 }]);
  assert.deepEqual(E.resolver(r.estrutura, semSecao).pendencias, []);
  assert.deepEqual(E.ajustarAoContorno(r.estrutura, semSecao).mudou, []);
});

test('ajuste: pendência que já existia não impede o ajuste; o ajuste nunca cria pendência nova', () => {
  const est = caixa();
  for (const id of [3, 4, 10, 12]) barra(est, id).pos.x = { de: 'fim', mm: 36 };
  barra(est, 12).produto = 'SEM'; // sem seção: pendência antes e depois
  const antes = new Set(E.resolver(est, semSecao).barras.filter(b => b.erro).map(b => b.id));
  const r = E.ajustarAoContorno(est, semSecao);
  assert.ok(r.ok, r.erro);
  const depois = E.resolver(r.estrutura, semSecao).barras.filter(b => b.erro).map(b => b.id);
  assert.ok(depois.every(id => antes.has(id)), 'nenhuma pendência nova');
  // modelos variados (inserir, mover, comprimento fixo, 45°): o ajuste nunca acrescenta pendência
  const casos = [comModulos(), caixa({ ligacao: '45' })];
  casos.push(E.mover(comModulos(), 13, 200, 400, 10, true, semSecao).estrutura);
  casos.push(E.definirComprimento(comModulos(), 13, '500', semSecao).estrutura);
  for (const c of casos) {
    for (const id of [1, 2, 9, 11]) barra(c, id).pos.x = { de: 'inicio', mm: 40 };
    const a = new Set(E.resolver(c, semSecao).barras.filter(b => b.erro).map(b => b.id));
    const x = E.ajustarAoContorno(c, semSecao);
    assert.ok(x.ok, x.erro);
    assert.deepEqual(x.mudou, [{ campo: 'largura', de: 1200, para: 1160 }]);
    assert.ok(E.resolver(x.estrutura, semSecao).barras.filter(b => b.erro).every(b => a.has(b.id)));
  }
});

// ---------------------------------------------------------------------------------------------------------------
// Barras livres e comprimento que empurra a face (Tarefa 5)
// ---------------------------------------------------------------------------------------------------------------
test('digitar 1500 numa travessa: os montantes da direita vão junto e as outras travessas esticam', () => {
  const r = E.definirComprimento(caixa(), 5, '1500', semSecao).estrutura;
  assert.deepEqual([r.largura, res(r, 5).corte, res(r, 3).x0, res(r, 6).corte, res(r, 7).corte, res(r, 8).corte], [1540, 1500, 1520, 1500, 1500, 1500]);
});
test('comprimento fixo menor que o vão não mexe na caixa; maior que o vão empurra só o necessário', () => {
  const curta = E.definirComprimento(caixa(), 5, '500', semSecao).estrutura;
  assert.equal(curta.largura, 1200);
  assert.equal(E.definirComprimento(curta, 5, '5000', semSecao).estrutura.largura, 5040);
  assert.deepEqual(E.definirComprimento(curta, 5, '9999', semSecao), { ok: false, erro: 'A estrutura passaria de 10000 mm.' });
});
test('travessa presa a um montante do meio: só passa da face o que sobrar', () => {
  const est = comModulos();
  assert.equal(E.definirComprimento(est, 14, '1000', semSecao).estrutura.largura, 1200);
  assert.equal(E.definirComprimento(est, 14, '1300', semSecao).estrutura.largura, 1320);
});
test('arrastar o montante da frente para fora: a face anda, o de trás encostado vai junto, as travessas esticam', () => {
  const r = E.mover(caixa(), 4, 1300, 400, 10, true, semSecao).estrutura;
  assert.deepEqual([r.largura, res(r, 4).x0, res(r, 3).x0, res(r, 5).corte], [1310, 1290, 1290, 1270]);
});
test('crescer para a esquerda pelo gizmo não mexe o resto na tela', () => {
  const r = E.moverNoEixo(comModulos(), 1, 'x', -90, 10, true, semSecao).estrutura;
  assert.deepEqual([r.largura, res(r, 2).x0, res(r, 13).x0, res(r, 3).x1, res(r, 5).corte], [1300, 0, 690, 1300, 1260]);
});
test('arraste para longe para em 10000; inserir fora não cresce a caixa', () => {
  assert.equal(E.mover(caixa(), 4, 20000, 400, 10, true, semSecao).estrutura.largura, 10000);
  assert.equal(E.inserirBarra(caixa(), 'y', 5000, 400, semSecao).estrutura.largura, 1200);
});
test('copiar arrastando para fora: a original fica no lugar na tela; só a cópia vai com a face nova', () => {
  const c = E.copiarArrastando(caixa(), 4, 1400, 400, 10, true, semSecao);
  assert.deepEqual([c.id, c.estrutura.largura, res(c.estrutura, 4).x0, res(c.estrutura, 13).x0, res(c.estrutura, 3).x0], [13, 1410, 1180, 1390, 1390]);
  assert.deepEqual(c.fantasmas.map(q => q.x0), [1390]);
  assert.deepEqual(E.resolver(c.estrutura, semSecao).pendencias, []);
  // para longe: a cópia para em 10000 (sem erro), a original continua onde estava
  const g = E.copiarNoEixo(caixa(), 4, 'x', 20000, 10, true, semSecao);
  assert.deepEqual([g.estrutura.largura, res(g.estrutura, 4).x0], [10000, 1180]);
});
test('arraste: eixo que as barras não fecham para na caixa; barra de comprimento fixo não fica sobreposta; entrada intacta', () => {
  const v = E.inserirBarra(vazia(), 'x', 600, 400, semSecao).estrutura;
  const mv = E.mover(v, 1, 600, 5000, 10, true, semSecao).estrutura;
  assert.deepEqual([mv.altura, res(mv, 1).y1], [800, 800]);
  // travessa 15 fixa em 300 (610..910): o montante novo (16) arrastado para a esquerda para encostado nela
  let est = E.definirComprimento(comModulos(), 15, '300', semSecao).estrutura;
  est = E.inserirBarra(est, 'y', 1100, 400, semSecao).estrutura;
  const antes = copia(est);
  assert.equal(res(E.mover(est, 16, 700, 400, 10, true, semSecao).estrutura, 16).x0, 910);
  assert.deepEqual(est, antes, 'a entrada não muda');
});
