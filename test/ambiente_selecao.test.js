// Seleção de móveis na aba 3D (Ctrl + clique): quem é escolhido, a lista lateral com destaque e as ligações na tela.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../js/apresentacao_importados.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const acerto = (dados, extra) => ({ object: { isMesh: true, visible: true, userData: dados, material: {}, ...extra } });
const MOVEIS = [
  { id: 'mesa', rotulo: 'Mesa', coube: true, visivel: true },
  { id: 'c1', rotulo: 'Cadeira', coube: true, visivel: true },
  { id: 'c2', rotulo: 'Cadeira', coube: true, visivel: false },
  { id: 'c3', rotulo: 'Cadeira', coube: false, visivel: false }
];

test('Ctrl + clique soma à seleção e, no mesmo móvel, desmarca', () => {
  let s = I.alternarSelecao([], 'c1');
  s = I.alternarSelecao(s, 'mesa');
  assert.deepEqual(s, ['c1', 'mesa']);
  assert.deepEqual(I.alternarSelecao(s, 'c1'), ['mesa']);
  assert.deepEqual(I.alternarSelecao(s, null), s);
});

test('só móvel à vista fica selecionado', () => {
  assert.deepEqual(I.selecaoValida(['c1', 'c2', 'c3', 'sumiu', 'mesa'], MOVEIS), ['c1', 'mesa']);
  assert.deepEqual(I.selecaoValida(['c1'], null), []);
});

test('o clique atravessa porta, vidro, pessoa e contorno; parede e piso seguram', () => {
  const movel = acerto({ movel: 'c1' });
  assert.equal(I.movelDoAcerto([movel]), 'c1');
  assert.equal(I.movelDoAcerto([acerto({ folha: 0 }), acerto({}, { material: { transparent: true } }), acerto({ pessoa: true }), movel]), 'c1');
  assert.equal(I.movelDoAcerto([acerto({}, { visible: false }), acerto({}, { isMesh: false }), movel]), 'c1');
  assert.equal(I.movelDoAcerto([acerto({}), movel]), null);
  assert.equal(I.movelDoAcerto([]), null);
});

test('móveis repetidos ganham número, para saber qual é qual', () => {
  assert.deepEqual(I.rotulos(MOVEIS), ['Mesa', 'Cadeira 1', 'Cadeira 2', 'Cadeira 3']);
});

test('a tela: Ctrl + clique, contorno laranja, Esc limpa antes de fechar e botão de limpar', () => {
  const js = ler('js/apresentacao3d.js'), css = ler('css/apresentacao3d.css');
  for (const t of ['e.ctrlKey || e.metaKey', 'Importados.movelDoAcerto(', 'Importados.alternarSelecao(', 'Importados.selecaoValida(', 'objetos.destacar(', 'userData.movel', 'userData.contorno', 'T.BackSide', "'#ff7a1a'", 'Limpar seleção', 'Ctrl + clique']) assert.ok(js.includes(t), t);
  assert.match(css, /\.ap3d-moveis \.selecionado \{[^}]*border-color: #ff7a1a/);
});
