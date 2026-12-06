// Montador de móveis: movimento das frentes (calculo/movel_aberturas.js), só de visualização.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const A = require('../calculo/movel_aberturas.js');

const novo = (modelo = 'caixote', altura = 1200, largura = 800) => M.novo({ altura, largura, profundidade: 450, modelo }).movel;
const com = (m, tipo, n, x, y) => { for (let i = 0; i < n; i++) m = F.adicionar(m, tipo, x, y).movel; return m; };
const portas = () => com(novo(), 'porta', 2, 400, 600);

test('porta de giro abre até 110 graus, pela dobradiça, com o pivô na face da frente', () => {
  const m = portas(), [a, b] = A.movimentos(m);
  assert.deepEqual([a.movimento, a.max, a.unidade, a.limitado], ['giro', 110, '°', false]);
  const ra = A.transformacao(a, 1).rotacao, rb = A.transformacao(b, 1).rotacao;
  assert.deepEqual([ra.eixo, ra.pivo.x, ra.pivo.z, ra.graus], ['y', 5, 470, -110]);
  assert.deepEqual([rb.pivo.x, rb.graus], [795, 110]);
  assert.deepEqual(A.transformacao(a, 0), {});
  assert.equal(A.transformacao(a, 0.5).rotacao.graus, -55);
});
test('basculante vai a 90 graus, girando no topo; gaveta sai o curso inteiro da corrediça', () => {
  const [b] = A.movimentos(com(novo('caixote', 700, 500), 'basculante', 1, 250, 350));
  assert.deepEqual([b.movimento, b.max, A.transformacao(b, 1).rotacao.eixo, A.transformacao(b, 1).rotacao.graus, A.transformacao(b, 1).rotacao.pivo.y], ['basculante', 90, 'x', -90, 695]);
  const [g] = A.movimentos(com(novo('caixote', 700, 500), 'gaveta', 1, 250, 350));
  assert.deepEqual([g.movimento, g.max, g.unidade], ['gaveta', 400, 'mm']); // 450 de caixa menos 9 de fundo, em passos de 50
  assert.deepEqual(A.transformacao(g, 0.5), { avanco: 200 });
});
test('o móvel limita o ângulo quando o tamponamento passa muito à frente de uma porta embutida', () => {
  let m = com(novo('tamponado', 700, 1000), 'porta', 1, 500, 350);
  m = { ...m, ferragem: { tipo: 'superCurva' } };
  assert.equal(A.movimentos(m)[0].max, 110, 'recuo padrão não atrapalha');
  const fundo = A.movimentos({ ...m, tamponado: { ...m.tamponado, recuo: 100 } })[0];
  assert.ok(fundo.max >= 90 && fundo.max < 110, String(fundo.max));
  assert.equal(fundo.limitado, true);
});
test('frente com erro não se move; valor digitado em graus ou mm vira fração limitada', () => {
  const m = portas(); m.frentes[0].fixo = 5000;
  assert.equal(A.movimento(m, m.frentes[0].id), null);
  const g = A.movimentos(com(novo('caixote', 700, 500), 'gaveta', 1, 250, 350))[0];
  assert.equal(A.fracao(g, '200'), 0.5);
  assert.equal(A.fracao(g, '9999'), 1);
  assert.equal(A.fracao(g, '-5'), 0);
  assert.equal(A.fracao(g, 'abc'), null);
  assert.equal(A.fracao(g, ''), null);
  assert.deepEqual([A.valor(g, 0.5), A.texto(g, 0.5)], [200, '200 mm · 50%']);
  assert.equal(A.texto(A.movimentos(portas())[0], 40 / 110), '40°');
});
test('batida: duas portas com dobradiça na mesma divisória se encontram; um par com dobradiças para fora, não', () => {
  const p = portas();
  const ids = p.frentes.map(f => f.id);
  assert.deepEqual(A.batidas(p, { [ids[0]]: 1, [ids[1]]: 1 }), []);
  let m = M.inserir(novo(), 'divisoria', 400, 600).movel;
  m = com(com(m, 'porta', 1, 200, 600), 'porta', 1, 600, 600);
  const [e, d] = m.frentes;
  e.dobradica = 'direita'; d.dobradica = 'esquerda';
  const b = A.batidas(m, { [e.id]: 1, [d.id]: 1 });
  assert.deepEqual(b.map(x => [x.id, x.com]).sort(), [[e.id, d.id], [d.id, e.id]].sort());
  assert.ok(b[0].em > 60 && b[0].em <= 110, String(b[0].em));
  assert.deepEqual(A.batidas(m, { [e.id]: 1 }), [], 'a outra fechada não conta');
});
test('diagrama da porta: folha fechada, pivô, arco, folha no ângulo e rótulo; o ponteiro volta o ângulo', () => {
  const [a, b] = A.movimentos(portas());
  const d = A.diagrama(a, 40 / 110);
  assert.equal(d.rotulo, '40°');
  assert.equal(d.vista, 'Vista de cima');
  assert.ok(d.fechada.x2 > d.pivo.x && d.fechada.y2 === d.pivo.y);
  assert.ok(Math.abs(Math.atan2(d.folha.y2 - d.pivo.y, d.folha.x2 - d.pivo.x) * 180 / Math.PI - 40) < 0.2);
  assert.match(d.arco, /^M /);
  assert.ok(Math.abs(A.fracaoDoPonto(a, d.folha.x2, d.folha.y2) - 40 / 110) < 0.01);
  assert.ok(A.diagrama(b, 0).fechada.x2 < A.diagrama(b, 0).pivo.x, 'dobradiça à direita espelha');
  assert.equal(A.fracaoDoPonto(a, d.pivo.x + 50, d.pivo.y - 30), 0, 'atrás da porta fechada = fechada');
  assert.equal(A.fracaoDoPonto(a, d.pivo.x - 50, d.pivo.y - 5), 1, 'além do arco = toda aberta');
  const [x, y, w, h] = d.caixa.split(' ').map(Number);
  for (const f of [0, 0.5, 1]) { const q = A.diagrama(a, f).folha; assert.ok(q.x2 >= x && q.x2 <= x + w && q.y2 >= y && q.y2 <= y + h, String(f)); }
});
test('diagrama da basculante é de lado; o da gaveta mostra o curso', () => {
  const [b] = A.movimentos(com(novo('caixote', 700, 500), 'basculante', 1, 250, 350));
  const d = A.diagrama(b, 0.5);
  assert.deepEqual([d.vista, d.rotulo, d.fechada.x2 === d.pivo.x, d.fechada.y2 > d.pivo.y], ['Vista de lado', '45°', true, true]);
  assert.ok(Math.abs(A.fracaoDoPonto(b, d.folha.x2, d.folha.y2) - 0.5) < 0.01);
  const [g] = A.movimentos(com(novo('caixote', 700, 500), 'gaveta', 1, 250, 350));
  const e = A.diagrama(g, 0.5);
  assert.ok(e.folha.x1 > e.fechada.x1);
  assert.ok(Math.abs(A.fracaoDoPonto(g, e.folha.x1, 10) - 0.5) < 0.01);
});
test('animação suave: começa em 0, termina em 1, simétrica', () => {
  assert.deepEqual([A.suave(0), A.suave(0.5), A.suave(1), A.suave(7)], [0, 0.5, 1, 1]);
  assert.ok(A.suave(0.1) < 0.1 && A.suave(0.9) > 0.9);
});
