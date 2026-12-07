// Painel da apresentação 3D: regras puras (grupos dos objetos, busca, seleção e resumos).
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/apresentacao_painel.js');

const m = (id, tipo, extra) => ({ id, tipo, visivel: true, coube: true, ...extra });
const moveis = [m('p', 'planta'), m('x', 'foguete'), m('c1', 'cadeira'), m('g', 'geladeira'), m('ml', 'maquina-lavar'), m('mesa', 'mesa')];
const nomes = ['Planta', 'Foguete', 'Cadeira', 'Geladeira', 'Máquina de lavar', 'Mesa'];
const grupos = () => P.agrupar(moveis, nomes);

test('grupos na ordem combinada, só os que têm objeto; tipo desconhecido vai para Outros', () => {
  assert.deepEqual(grupos().map(g => g.rotulo), ['Cozinha', 'Mesa e cadeiras', 'Área de serviço', 'Decoração', 'Outros']);
  assert.deepEqual(grupos()[1].itens.map(i => i.nome), ['Cadeira', 'Mesa']);
  assert.deepEqual(grupos().at(-1).itens.map(i => i.id), ['x']);
  assert.equal(P.agrupar([], []).length, 0);
});

test('busca ignora acento e caixa; o nome do grupo traz o grupo inteiro', () => {
  assert.deepEqual(P.filtrar(grupos(), 'MAQUINA').flatMap(g => g.itens.map(i => i.id)), ['ml']);
  assert.deepEqual(P.filtrar(grupos(), 'cadeiras').flatMap(g => g.itens.map(i => i.id)), ['c1', 'mesa']);
  assert.equal(P.filtrar(grupos(), '  ').length, 5);
  assert.equal(P.filtrar(grupos(), 'zzz').length, 0);
});

test('clicar no nome seleciona só aquele; com Ctrl soma ou tira', () => {
  assert.deepEqual(P.selecionarNome([], 'a', false), ['a']);
  assert.deepEqual(P.selecionarNome(['a'], 'a', false), []);
  assert.deepEqual(P.selecionarNome(['a', 'b'], 'a', false), ['a']);
  assert.deepEqual(P.selecionarNome(['a'], 'b', true), ['a', 'b']);
  assert.deepEqual(P.selecionarNome(['a', 'b'], 'b', true), ['a']);
});

test('o grupo só mexe nos objetos que cabem', () => {
  const g = P.agrupar([m('a', 'cadeira'), m('b', 'cadeira', { visivel: false }), m('c', 'mesa', { visivel: false, coube: false })], ['A', 'B', 'C'])[0];
  assert.deepEqual(P.selecionarGrupo(['z'], g, false), ['a']);
  assert.deepEqual(P.selecionarGrupo(['z'], g, true), ['z', 'a']);
  assert.deepEqual(P.visibilidadeDoGrupo(g), { ids: ['a', 'b'], ligar: false });
  const escondido = { itens: g.itens.map(i => ({ ...i, visivel: false })) };
  assert.deepEqual(P.visibilidadeDoGrupo(escondido), { ids: ['a', 'b'], ligar: true });
});

test('resumo das medidas: altura antes da largura', () => {
  assert.equal(P.resumoMedidas({ importado: { medidas: { teto: 2450, largura: 4570 } } }), 'Teto 2450 × L 4570');
  assert.equal(P.resumoMedidas({ divisoria: { medidas: { peDireito: 2600, largura: 3000 } } }), 'Teto 2600 × L 3000');
  assert.equal(P.resumoMedidas({ vao: { altura: 2240, largura: 2040 } }), 'Vão A 2240 × L 2040');
  assert.equal(P.resumoMedidas({}), '');
});
