// Montador3D.malhaDaForma: caixa com `forma` (estrutura de alumínio) vira perfil extrudado, centrado na caixa.
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/montador3d.js');

// leque: basta para contornos convexos sem vazados
const triangular = contorno => Array.from({ length: contorno.length - 2 }, (_, i) => [0, i + 1, i + 2]);
const retangulo = (du, dv) => [[0, 0], [du, 0], [du, dv], [0, dv]];
const forma = (eixo, du, dv, comprimento, pontas) => ({
  eixo, comprimento, du, dv, u0: 1000, v0: 2000, contorno: retangulo(du, dv), vazados: [], pontas: pontas || { ini: null, fim: null }
});

function limites(pos) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
  return { mn, mx };
}
// volume pelo teorema da divergência: positivo só com os triângulos voltados para fora
function volume(pos) {
  let v = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9);
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v / 6;
}
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('malhaDaForma: barra de eixo y, seção 20 × 40, 800 mm: caixa envolvente 40 (x) × 800 (y) × 20 (z), centrada', () => {
  // eixo y: u = z, v = x
  const m = C.malhaDaForma(forma('y', 20, 40, 800), triangular);
  assert.equal(m.posicoes.length, m.normais.length);
  assert.equal(m.posicoes.length % 9, 0);
  const { mn, mx } = limites(m.posicoes);
  assert.deepEqual(mn, [-20, -400, -10]);
  assert.deepEqual(mx, [20, 400, 10]);
  perto(volume(m.posicoes), 20 * 40 * 800);
});

test('malhaDaForma: eixo x (u = z, v = y) e eixo z (u = x, v = y) também centrados e voltados para fora', () => {
  const mx = C.malhaDaForma(forma('x', 20, 40, 600), triangular);
  const lx = limites(mx.posicoes);
  assert.deepEqual(lx.mn, [-300, -20, -10]);
  assert.deepEqual(lx.mx, [300, 20, 10]);
  perto(volume(mx.posicoes), 20 * 40 * 600);
  const mz = C.malhaDaForma(forma('z', 20, 40, 300), triangular);
  const lz = limites(mz.posicoes);
  assert.deepEqual(lz.mn, [-10, -20, -150]);
  assert.deepEqual(lz.mx, [10, 20, 150]);
  perto(volume(mz.posicoes), 20 * 40 * 300);
});

test('malhaDaForma em 45° nas duas pontas: volume = área × (comprimento − altura da seção)', () => {
  // corte em v (altura 40): ini { sinal +1, base 0 } recua v; fim igual; o lado v = 0 fica com 800, o v = 40 com 720
  const p = { ini: { eixo: 'v', base: 0, sinal: 1 }, fim: { eixo: 'v', base: 0, sinal: 1 } };
  const m = C.malhaDaForma(forma('y', 20, 40, 800, p), triangular);
  perto(volume(m.posicoes), 20 * 40 * (800 - 40));
  const { mn, mx } = limites(m.posicoes);
  assert.deepEqual(mn, [-20, -400, -10]);
  assert.deepEqual(mx, [20, 400, 10]);
  // na face v = dv (x = +20) a barra vai de -360 a 360
  const ys = [];
  for (let i = 0; i < m.posicoes.length; i += 3) if (m.posicoes[i] === 20) ys.push(m.posicoes[i + 1]);
  assert.equal(Math.min(...ys), -360);
  assert.equal(Math.max(...ys), 360);
  // sinal −1 com base = altura: o lado v = 40 fica inteiro e o v = 0 recua
  const q = { ini: { eixo: 'v', base: 40, sinal: -1 }, fim: null };
  const m2 = C.malhaDaForma(forma('x', 20, 40, 600, q), triangular);
  perto(volume(m2.posicoes), 20 * 40 * (600 - 20));
  const xs = [];
  for (let i = 0; i < m2.posicoes.length; i += 3) if (m2.posicoes[i + 1] === -20) xs.push(m2.posicoes[i]);
  assert.equal(Math.min(...xs), -260);
  assert.equal(Math.max(...xs), 300);
});

test('malhaDaForma: corte em u (eixo da ponta = u) usa a primeira coordenada', () => {
  const p = { ini: { eixo: 'u', base: 0, sinal: 1 }, fim: { eixo: 'u', base: 0, sinal: 1 } };
  const m = C.malhaDaForma(forma('z', 20, 40, 300, p), triangular);
  perto(volume(m.posicoes), 20 * 40 * (300 - 20));
});

test('arrastavel: barra sim; vidro, led e erro não; tipos do MDF como antes', () => {
  assert.equal(C.arrastavel({ id: 1, tipo: 'barra' }), true);
  assert.equal(C.arrastavel({ id: 1, tipo: 'led' }), false);
  assert.equal(C.arrastavel({ id: 1, tipo: 'vidro' }), false);
  assert.equal(C.arrastavel({ id: 1, tipo: 'erro' }), false);
  assert.equal(C.arrastavel({ id: 1, tipo: 'prateleira' }), true);
  assert.equal(C.arrastavel({ id: 1, tipo: 'fundo' }), false);
  assert.equal(C.arrastavel({ id: 1, tipo: 'frente' }), false);
});
