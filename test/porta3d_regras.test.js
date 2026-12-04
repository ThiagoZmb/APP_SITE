// 3D no quadro do orçamento: contas puras do arraste.
const test = require('node:test');
const assert = require('node:assert');
const R = require('../porta3d_regras.js');

const base = { altura: 1000, largura: 400, referenciaInvertida: false };

test('furo: no giro a medida sai do topo ou, invertida, da base, em mm inteiros', () => {
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 899.6, lado: 'Esquerda' }), 100);
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 100, lado: 'Direita', referenciaInvertida: true }), 100);
});

test('furo: na basculante a medida corre na largura, da esquerda', () => {
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 120.4, y: 980, lado: 'Topo' }), 120);
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 999, y: 10, lado: 'Base' }), 399);
});

test('furo: nunca sai da folha', () => {
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 5000, lado: 'Esquerda' }), 1);
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: -50, lado: 'Esquerda' }), 999);
});

test('mover furo troca só aquele e recusa cair em cima de outro', () => {
  assert.deepStrictEqual(R.moverFuro([100, 900], 0, 150), [150, 900]);
  assert.strictEqual(R.moverFuro([100, 900], 0, 900), null);
  assert.strictEqual(R.moverFuro([100, 900], 5, 150), null);
});

test('toque curto é menos de 6 px; a partir disso é arraste', () => {
  assert.strictEqual(R.foiToque(3, 4), true);
  assert.strictEqual(R.foiToque(6, 0), false);
});

test('enquadramento: junta a porta fechada com a posição atual (folha aberta não sai do quadro)', () => {
  const fechado = { min: { x: -500, y: 0, z: -20 }, max: { x: 500, y: 450, z: 20 } };
  const l = R.unirLimites(fechado, { min: { x: -500, y: 400, z: -20 }, max: { x: 500, y: 480, z: 450 } });
  assert.deepStrictEqual(l.tamanho, { x: 1000, y: 480, z: 470 });
  assert.deepStrictEqual(l.centro, { x: 0, y: 240, z: 215 });
});

test('posição laranja nunca fica fina demais para ver e tocar numa montagem grande', () => {
  assert.strictEqual(R.ladoMinimoFantasma(400, 500), 14);
  assert.strictEqual(R.ladoMinimoFantasma(7200, 2100), 130);
});
