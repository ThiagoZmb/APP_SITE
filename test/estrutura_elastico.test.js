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
  const d = E.definirComprimento(est, 1, '1163,4', semSecao);
  assert.ok(d.ok, d.erro);
  const d2 = E.definirComprimento(d.estrutura, 2, '1163,4', semSecao);
  const r = E.ajustarAoContorno(d2.estrutura, semSecao);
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
