// Montador de móveis: modelo do móvel e posições das peças (calculo/movel.js).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');

const caixote = () => M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
const bloco = (r, tipo, n = 0) => r.blocos.filter(b => b.tipo === tipo)[n];

test('caixote: laterais inteiras, tampo e base entre elas, fundo de 9', () => {
  const r = M.resolver(caixote());
  assert.deepEqual(r.erros, []);
  assert.deepEqual([bloco(r, 'lateral').y0, bloco(r, 'lateral').y1], [0, 1200]);
  assert.deepEqual([bloco(r, 'tampo').x0, bloco(r, 'tampo').x1, bloco(r, 'tampo').y0], [18, 782, 1182]);
  assert.equal(bloco(r, 'fundo').z1 - bloco(r, 'fundo').z0, 9);
});
test('tampo por cima das laterais, e de volta entre elas', () => {
  const por = M.junta(caixote(), 'tampo', 'porCima');
  const r = M.resolver(por);
  assert.deepEqual([bloco(r, 'tampo').x0, bloco(r, 'tampo').x1, bloco(r, 'lateral').y1, bloco(r, 'lateral', 1).y1], [0, 800, 1182, 1182]);
  const de = M.resolver(M.junta(por, 'tampo', 'entre'));
  assert.deepEqual([bloco(de, 'tampo').x0, bloco(de, 'lateral').y1], [18, 1200]);
  const base = M.resolver(M.junta(caixote(), 'base', 'porCima'));
  assert.deepEqual([bloco(base, 'base').x0, bloco(base, 'base').x1, bloco(base, 'lateral').y0], [0, 800, 18]);
});
test('tamponado: caixa interna descontada nos quatro lados e recuada 20', () => {
  const r = M.resolver(M.novo({ altura: 700, largura: 1000, profundidade: 450, modelo: 'tamponado' }).movel);
  assert.deepEqual(r.caixa, { x0: 18, x1: 982, y0: 18, y1: 682, z0: 0, z1: 430 });
  assert.equal(r.blocos.filter(b => b.tipo === 'tamponamento').length, 4);
  assert.deepEqual([bloco(r, 'lateral').x0, bloco(r, 'lateral').y0, bloco(r, 'lateral').y1, bloco(r, 'lateral').z1], [18, 18, 682, 430]);
});
test('rodapé fica abaixo e não muda a caixa', () => {
  const r = M.resolver({ ...caixote(), rodape: { altura: 100, recuo: 50 } });
  assert.deepEqual([bloco(r, 'rodape').y0, bloco(r, 'rodape').y1, r.caixa.y0, r.caixa.y1], [-100, 0, 0, 1200]);
});
test('medida inválida é erro; vazio nasce sem peças', () => {
  for (const altura of [0, -5, 1.5, '', 'abc', '12,5']) assert.equal(M.novo({ altura, largura: 800, profundidade: 450, modelo: 'caixote' }).ok, false);
  assert.equal(M.novo({ altura: '1200', largura: '800', profundidade: '450', modelo: 'vazio' }).movel.pecas.length, 0);
});
test('peça sem comprimento vira erro e não vira bloco; referência perdida cai na caixa', () => {
  const m = caixote();
  m.pecas.push({ id: 90, tipo: 'prateleira', espessura: 18, pos: { de: 'inicio', mm: 600 }, ini: { mm: 0 }, fim: { mm: 0 }, recuoFrente: 20, divideFrente: false });
  m.pecas.push({ id: 91, tipo: 'prateleira', espessura: 18, pos: { de: 'inicio', mm: 900 }, ini: { ref: 999 }, fim: { ref: 'caixa' }, recuoFrente: 20, divideFrente: false });
  const r = M.resolver(m);
  assert.deepEqual(r.erros.map(e => e.id), [90]);
  assert.equal(r.blocos.some(b => b.id === 90), false);
  const p = r.blocos.find(b => b.id === 91);
  assert.deepEqual([p.x0, p.x1, p.z0, p.z1], [0, 800, 9, 430]);
});
