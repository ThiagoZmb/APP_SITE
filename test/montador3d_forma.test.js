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

// ---- arestas "de verdade" da barra (arestasDaForma): sem diagonais de triangulação nem segmentos repetidos
function segmentos(a) {
  const s = [];
  for (let i = 0; i < a.length; i += 6) s.push([a.slice(i, i + 3), a.slice(i + 3, i + 6)]);
  return s;
}
const chave = ([p, q]) => [p, q].map(v => v.map(n => Math.round(n * 1e6) / 1e6).join(',')).sort().join('|');

test('arestasDaForma: 20 × 20 com vazado, eixo y: anéis nas duas pontas + 4 linhas ao longo, sem diagonais', () => {
  const f = { ...forma('y', 20, 20, 800), vazados: [[[5, 5], [15, 5], [15, 15], [5, 15]]] };
  const seg = segmentos(C.arestasDaForma(f));
  // contorno 4 + vazado 4, em cada ponta = 16; cantos do contorno ao longo = 4
  assert.equal(seg.length, 20);
  assert.equal(new Set(seg.map(chave)).size, seg.length, 'segmento repetido');
  for (const [p, q] of seg) {
    const muda = [0, 1, 2].filter(k => Math.abs(p[k] - q[k]) > 1e-9);
    // eixo y: ao longo = índice 1; nas pontas, só um dos eixos da seção muda (lados retos, nada na diagonal)
    assert.ok(muda.length === 1, `diagonal: ${p} -> ${q}`);
    if (muda[0] === 1) assert.ok(Math.abs(Math.abs(p[1] - q[1]) - 800) < 1e-9);
    else assert.ok(Math.abs(Math.abs(p[1]) - 400) < 1e-9);
  }
  // todas as linhas cabem na caixa da malha
  for (const v of seg.flat()) { assert.ok(Math.abs(v[0]) <= 10 && Math.abs(v[2]) <= 10 && Math.abs(v[1]) <= 400); }
});

test('arestasDaForma: ponto colinear no contorno não vira linha ao longo; 45° segue a ponta cortada', () => {
  const contorno = [[0, 0], [10, 0], [20, 0], [20, 40], [0, 40]]; // (10,0) é colinear
  const f = { ...forma('y', 20, 40, 800, { ini: { eixo: 'v', base: 0, sinal: 1 }, fim: null }), contorno };
  const seg = segmentos(C.arestasDaForma(f));
  const aoLongo = seg.filter(([p, q]) => Math.abs(p[1] - q[1]) > 1e-9 && Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[2] - q[2]) < 1e-9);
  assert.equal(aoLongo.length, 4);
  // ponta inicial em 45°: o lado v = 40 (x = +20) recua 40 mm (começa em −400 + 40)
  const ini = aoLongo.map(([p, q]) => [p[0], Math.min(p[1], q[1])]);
  assert.ok(ini.some(([x, y]) => x === 20 && Math.abs(y - (-360)) < 1e-9));
  assert.ok(ini.some(([x, y]) => x === -20 && Math.abs(y - (-400)) < 1e-9));
});

test('arestasDaForma: sem forma válida devolve lista vazia', () => {
  assert.deepEqual(C.arestasDaForma(null), []);
  assert.deepEqual(C.arestasDaForma({ eixo: 'w' }), []);
});
