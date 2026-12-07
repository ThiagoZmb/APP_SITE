const test = require('node:test');
const assert = require('node:assert');
const P = require('../calculo/ambiente_passeio.js');
const C = require('../js/apresentacao_cena.js');
const { correr } = require('./apoio/itensApresentacao.js');
const { exemplo } = require('./apoio/ambienteExemplo.js');

const caixa = (id, papel, x1, x2, y1, y2, z1, z2) => ({ id, papel, x: (x1 + x2) / 2, y: (y1 + y2) / 2, z: (z1 + z2) / 2, w: x2 - x1, h: y2 - y1, d: z2 - z1 });
const parede = caixa('p', 'parede', -2000, 2000, 0, 2700, -60, 60);

test('só barra o que está na altura do corpo', () => {
  const pecas = [parede, caixa('piso', 'piso', -1, 1, 0, 0, -1, 1), caixa('forro', 'forro', -1, 1, 2700, 2700, -1, 1),
    caixa('tapete', 'movel', -500, 500, 0, 12, 500, 900), caixa('verga', 'parede', -500, 500, 2100, 2700, 900, 960), caixa('pe', 'pessoa', 0, 100, 0, 1700, 800, 900)];
  assert.equal(P.obstaculos(pecas, []).length, 1);
});

test('parede barra o avanço e deixa deslizar ao longo dela', () => {
  const obs = P.obstaculos([parede], []);
  const r = P.andar({ x: 0, z: 300 }, 200, -200, obs);
  assert.ok(r.z >= 60 + P.RAIO); assert.equal(r.x, 200);
});

test('passo grande não atravessa a parede; sem obstáculo soma o deslocamento', () => {
  assert.ok(P.andar({ x: 0, z: 1500 }, 0, -3000, P.obstaculos([parede], [])).z > 0);
  assert.deepEqual(P.andar({ x: 10, z: 20 }, 300, -450, []), { x: 310, z: -430 });
});

test('porta de correr fechada barra o vão; aberta deixa passar pelo lado livre', () => {
  const d = correr(2), a = exemplo(); a.moveis = [];
  const cena = C.montar(d, { cenario: 'amb:1:divisoria', importado: { id: 1, ambiente: a } });
  const V = cena.vao.largura, x = V / 4;
  const obsEm = estado => P.obstaculos(cena.ambiente, P.folhasPosadas(cena, C.poses(cena, null, estado)));
  assert.ok(P.andar({ x, z: 1000 }, 0, -2000, obsEm(C.posicoesFechadas(cena))).z > 0);
  assert.equal(cena.abertura, 'recolher-esq');
  assert.equal(P.andar({ x, z: 1000 }, 0, -2000, obsEm(C.posicoesAbertas(cena))).z, -1000);
});

test('partida dentro de um móvel vai para o ponto livre mais próximo', () => {
  const obs = P.obstaculos([caixa('m', 'movel', -500, 500, 0, 900, 1500, 2500)], []);
  const r = P.partida({ x: 0, z: 2000 }, obs);
  assert.ok(P.livre(r, obs)); assert.ok(Math.hypot(r.x, r.z - 2000) <= 800);
  assert.deepEqual(P.partida({ x: 3000, z: 0 }, obs), { x: 3000, z: 0 });
});

test('paredes que tapam a vista, menos a da própria divisória', () => {
  const lateral = caixa('lat', 'parede', 2500, 2620, 0, 2700, -3000, 3000);
  const t = P.tapando([parede, lateral], [5000, 1500, 1000], [0, 1200, 0]);
  assert.deepEqual(Array.from(t), ['lat']);
  assert.equal(P.tapando([lateral], [0, 1500, 3500], [0, 1200, 0]).size, 0);
});
