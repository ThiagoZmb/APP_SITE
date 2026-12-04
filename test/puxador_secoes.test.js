// Seção de puxador na biblioteca de desenhos do 3D (calculo/perfil_secoes.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const PS = require('../calculo/perfil_secoes');

const base = extra => ({ versao: 2, tipo: 'puxador', codigo: 80, modelo: 'PX', largura: 24, altura: 30, parede: 1.5,
  contorno: [[0, 0], [24, 0], [24, 30], [0, 30]], vazados: [], ...extra });
const apoio = base({ apoio: [4, 10] }), total = base({ canalVidro: { x0: 2, x1: 8, y0: 20 } });

test('classe e tipo do puxador', () => {
  assert.equal(PS.tipoDaClasse(' puxador '), 'puxador');
  for (const [t, e] of [['Total', 'canal'], ['PUXADOR TOTAL', 'canal'], ['Sobreposto', 'apoio'], ['embutido', 'apoio'], ['', null], ['0', null], ['Lateral', null], [null, null]]) assert.equal(PS.encaixeDoTipo(t), e, String(t));
  assert.equal(PS.especieDoDesenho('Puxador', 'Total'), 'pux-total');
  assert.equal(PS.especieDoDesenho('Puxador', 'Embutido'), 'pux-apoio');
  assert.equal(PS.especieDoDesenho('Puxador', ''), 'pux-sem-tipo');
  assert.equal(PS.especieDoDesenho('Perfil', ''), 'perfil');
  assert.equal(PS.especieDoDesenho('Trilhos', ''), 'trilho');
  assert.equal(PS.especieDoDesenho('Revestimento', ''), null);
});

test('puxador exige canal OU apoio, nunca os dois nem nenhum', () => {
  assert.deepEqual(PS.validar(PS.normalizar(apoio)), []);
  assert.deepEqual(PS.validar(PS.normalizar(total)), []);
  assert.ok(PS.validar(PS.normalizar(base({}))).length);
  assert.ok(PS.validar(PS.normalizar(base({ apoio: [4, 10], canalVidro: total.canalVidro }))).length);
  for (const ruim of [[25, 1], [-1, 0], [1], 'x']) assert.ok(PS.validar(PS.normalizar(base({ apoio: ruim }))).some(e => /apoio/.test(e)), JSON.stringify(ruim));
});

test('normalizar: junta sempre reta no puxador; perfil não guarda apoio', () => {
  assert.equal(PS.normalizar({ ...total, junta: 'meia_esquadria' }).junta, 'reta');
  assert.ok(!('canalVidro' in PS.normalizar(apoio)));
  assert.ok(!('apoio' in PS.normalizar({ ...PS.semente1036(), apoio: [1, 1] })));
});

test('biblioteca própria: puxador nunca é perfil nem trilho, mesmo com o mesmo modelo', () => {
  PS.substituirTodas([PS.semente1036(), { ...apoio, modelo: '1036' }]);
  assert.equal(PS.porModelo('1036').tipo, undefined);
  assert.equal(PS.puxadorPorModelo(' 1036 ').tipo, 'puxador');
  assert.equal(PS.trilhoPorModelo('1036'), null);
  assert.equal(PS.lista().length, 1);
  assert.equal(PS.listaPuxadores().length, 1);
});
