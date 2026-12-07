'use strict';
// Gizmo de mover em 3 eixos (js/gizmo3d.js): parte pura, sem DOM nem THREE.
const { test } = require('node:test');
const assert = require('node:assert');
const Gizmo = require('../js/gizmo3d.js');
const Montador3D = require('../js/montador3d.js');
const Movel = require('../calculo/movel.js');
const Estrutura = require('../calculo/estrutura.js');

const perto = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('cores das setas = cores das linhas de eixo da cena (x largura, y altura vertical, z profundidade)', () => {
  assert.strictEqual(Gizmo.CORES.x, Montador3D.CORES.eixoLargura);
  assert.strictEqual(Gizmo.CORES.y, Montador3D.CORES.eixoAltura);
  assert.strictEqual(Gizmo.CORES.z, Montador3D.CORES.eixoProfundidade);
  assert.notStrictEqual(Gizmo.CORES.destaque, Gizmo.CORES.x);
});

test('rótulos com o nome do eixo do sistema, altura antes da largura na ordem', () => {
  assert.deepStrictEqual(Gizmo.ORDEM, ['y', 'x', 'z']);
  assert.strictEqual(Gizmo.rotulo('y'), 'Mover na altura');
  assert.strictEqual(Gizmo.rotulo('x', 'movendo'), 'Movendo na largura');
  assert.strictEqual(Gizmo.rotulo('z', 'copiar'), 'Copiar na profundidade');
  assert.strictEqual(Gizmo.rotulo('w'), null);
});

test('deslocamentoNoEixo: raio de frente (vista de frente) dá a coordenada do ponteiro no eixo', () => {
  const dir = { x: 0, y: 0, z: -1 }, centro = { x: 100, y: 200, z: 50 };
  perto(Gizmo.deslocamentoNoEixo({ x: 130, y: 999, z: 5000 }, dir, centro, 'x'), 30);
  perto(Gizmo.deslocamentoNoEixo({ x: -5, y: 150, z: 5000 }, dir, centro, 'y'), -50);
});

test('deslocamentoNoEixo: raio inclinado (vista 3D) cai no plano mais de frente que contém o eixo', () => {
  // câmera acima e à frente, olhando para baixo; eixo x: o plano é o que contém x e é perpendicular à parte do raio fora de x
  const origem = { x: 0, y: 1000, z: 1000 }, alvo = { x: 250, y: 0, z: 0 };
  const dir = { x: alvo.x - origem.x, y: alvo.y - origem.y, z: alvo.z - origem.z };
  perto(Gizmo.deslocamentoNoEixo(origem, dir, { x: 0, y: 0, z: 0 }, 'x'), 250);
  // eixo vertical (y) visto de cima e de lado: o ponto do eixo mais perto do raio
  const d2 = Gizmo.deslocamentoNoEixo({ x: 0, y: 500, z: 1000 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 }, 'y');
  perto(d2, 500);
  // vetor qualquer como eixo (é normalizado)
  perto(Gizmo.deslocamentoNoEixo(origem, dir, { x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }), 250);
});

test('deslocamentoNoEixo: olhando ao longo do eixo ou com o plano atrás da câmera = null', () => {
  assert.strictEqual(Gizmo.deslocamentoNoEixo({ x: 0, y: 0, z: 5000 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 }, 'z'), null);
  assert.strictEqual(Gizmo.deslocamentoNoEixo({ x: 0, y: 0, z: 5000 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 0 }, 'x'), null);
  assert.strictEqual(Gizmo.deslocamentoNoEixo({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 'x'), null);
});

test('distanciaRaioSegmento: perpendicular, além da ponta e atrás da origem', () => {
  const a = { x: 0, y: 0, z: 0 }, b = { x: 100, y: 0, z: 0 };
  const r = Gizmo.distanciaRaioSegmento({ x: 50, y: 10, z: 500 }, { x: 0, y: 0, z: -1 }, a, b);
  perto(r.dist, 10); perto(r.u, 0.5);
  perto(Gizmo.distanciaRaioSegmento({ x: 130, y: 0, z: 500 }, { x: 0, y: 0, z: -1 }, a, b).dist, 30);
  // o segmento está atrás da origem do raio: conta a origem
  perto(Gizmo.distanciaRaioSegmento({ x: 50, y: 0, z: -100 }, { x: 0, y: 0, z: -1 }, a, b).dist, 100);
});

test('setaNoRaio: escolhe a seta sob o raio, com tolerância; só eixos ativos; o meio (onde se juntam) não escolhe', () => {
  const c = { x: 0, y: 0, z: 0 }, L = 100, dir = { x: 0, y: 0, z: -1 };
  const em = (x, y) => ({ x, y, z: 1000 });
  assert.strictEqual(Gizmo.setaNoRaio(em(70, 3), dir, c, L, ['x', 'y'], 6), 'x');
  assert.strictEqual(Gizmo.setaNoRaio(em(-2, 60), dir, c, L, ['x', 'y'], 6), 'y');
  assert.strictEqual(Gizmo.setaNoRaio(em(70, 9), dir, c, L, ['x', 'y'], 6), null);
  // toque: tolerância maior alcança
  assert.strictEqual(Gizmo.setaNoRaio(em(70, 9), dir, c, L, ['x', 'y'], 20), 'x');
  // eixo inativo não é escolhido
  assert.strictEqual(Gizmo.setaNoRaio(em(70, 3), dir, c, L, ['y'], 6), null);
  // perto do centro, nenhuma
  assert.strictEqual(Gizmo.setaNoRaio(em(2, 2), dir, c, L, ['x', 'y'], 6), null);
  // além da ponta, nenhuma
  assert.strictEqual(Gizmo.setaNoRaio(em(140, 0), dir, c, L, ['x', 'y'], 6), null);
});

test('pecaDoGizmo: só UMA peça escolhida, arrastável e não bloqueada', () => {
  const k = (id, extra) => ({ id, tipo: 'prateleira', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, ...extra });
  const arr = Montador3D.arrastavel;
  assert.strictEqual(Gizmo.pecaDoGizmo([k(1), k(2, { selecionada: true })], arr).id, 2);
  assert.strictEqual(Gizmo.pecaDoGizmo([k(1)], arr), null);
  assert.strictEqual(Gizmo.pecaDoGizmo([k(1, { selecionada: true, bloqueada: true })], arr), null);
  assert.strictEqual(Gizmo.pecaDoGizmo([k(1, { selecionada: true }), k(2, { selecionada: true })], arr), null);
  // frente escolhida (quatro barras) e fundo não levam gizmo
  assert.strictEqual(Gizmo.pecaDoGizmo([k(3, { tipo: 'frente', selecionada: true })], arr), null);
  assert.strictEqual(Gizmo.pecaDoGizmo([k(4, { tipo: 'fundo', selecionada: true })], arr), null);
  // o fantasma da cópia não conta
  assert.strictEqual(Gizmo.pecaDoGizmo([k(5, { selecionada: true }), k(6, { selecionada: true, fantasma: true })], arr).id, 5);
});

test('mmPorPixel: ortográfica = altura da vista / px; perspectiva cresce com a distância e cai com o zoom', () => {
  perto(Gizmo.mmPorPixel({ ortografica: true, alturaMm: 2000, alturaPx: 500 }), 4);
  const a = Gizmo.mmPorPixel({ fov: 35, zoom: 1, alturaPx: 600, distancia: 3000 });
  perto(Gizmo.mmPorPixel({ fov: 35, zoom: 1, alturaPx: 600, distancia: 6000 }), 2 * a);
  perto(Gizmo.mmPorPixel({ fov: 35, zoom: 2, alturaPx: 600, distancia: 3000 }), a / 2);
});

test('arrastar pela seta usa o mover de sempre: o centro só anda no eixo e respeita os limites', () => {
  const m = Movel.novo({ altura: '700', largura: '600', profundidade: '500', modelo: 'caixote' });
  assert.ok(m.ok, 'móvel criado');
  const r = Movel.inserir(m.movel, 'prateleira', 300, 300);
  assert.ok(r.ok, 'prateleira inserida');
  const base = r.movel, p = base.pecas.find(q => q.id === r.id);
  assert.deepStrictEqual(Movel.eixosDoMover(base, p.id), ['y', 'x']);
  const antes = Movel.resolver(base).blocos.find(b => b.id === p.id);
  const cy = (antes.y0 + antes.y1) / 2, cx = (antes.x0 + antes.x1) / 2;
  // 150 mm para cima pela seta da altura (sem ímã)
  const depois = Movel.resolver(Movel.mover(base, p.id, cx, cy + 150, 0, true).movel).blocos.find(b => b.id === p.id);
  perto((depois.y0 + depois.y1) / 2, cy + 150, 1);
  // muito além do móvel: a interna nunca sai de dentro
  const fora = Movel.resolver(Movel.mover(base, p.id, cx, cy + 99999, 0, true).movel);
  const pf = fora.blocos.find(b => b.id === p.id);
  assert.ok(pf.y1 <= fora.caixa.y1, 'prateleira dentro do móvel');
});

test('eixosDoMover: bloqueada ou inexistente não anda; lateral só no próprio eixo; estrutura segue MOVE', () => {
  const movel = { pecas: [{ id: 1, tipo: 'lateral' }, { id: 2, tipo: 'prateleira' }, { id: 3, tipo: 'fundo' }, { id: 4, tipo: 'divisoria' }], bloqueadas: [2] };
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 1), ['x']);
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 2), []);
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 3), []);
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 4), ['x', 'y']);
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 99), []);
  const est = { barras: [{ id: 1, eixo: 'x' }, { id: 2, eixo: 'y' }, { id: 3, eixo: 'z' }, { id: 4, eixo: 'x' }], bloqueadas: [4] };
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 1), ['y']);
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 2), ['x']);
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 3), ['x', 'y']);
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 4), []);
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 9), []);
});
