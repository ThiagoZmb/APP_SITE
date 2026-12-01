// Decisão do dono (2026-12-01): na porta de correr, a bandeira de acabamento incluída pelo sistema é SEMPRE 2 (uma de cada
// lado do trilho), seja qual for o nº de folhas, o QTD/multiplicador do cadastro ou a quantidade de trilhos da config.
const test = require('node:test');
const assert = require('node:assert');
const { acessoriosDoSistema } = require('../calculo/engenharia');

const sistema = (mult, qtdBandeira = 2) => [
  { classe: 'Sistema de correr', modelo: 'KIT AL86', qtd: 1, multiplicador: mult },
  { classe: 'Trilho superior', modelo: 'Trilho Superior 3086', qtd: 1, multiplicador: mult },
  { classe: 'Bandeira de acabamento', modelo: 'Bandeira de acabamento AL86', qtd: qtdBandeira, multiplicador: mult }
];
const quantidades = (itens, config, folhas) => Object.fromEntries(
  acessoriosDoSistema(itens, config, { larguraVao: 2420, folhas, incluirDesempenador: false }).map(a => [a.nome, a.qtd]));

test('bandeira é sempre 2; trilho e kit continuam como antes', () => {
  for (const mult of [null, 'Sim']) {
    for (const folhas of [1, 2, 3, 4, 8]) {
      assert.deepEqual(quantidades(sistema(mult), { qtdTrilhoSup: 3, qtdTrilhoInf: 0 }, folhas),
        { 'KIT AL86': folhas, 'Trilho Superior 3086': 3, 'Bandeira de acabamento AL86': 2 }, `${folhas} folhas, mult ${mult}`);
    }
  }
  assert.equal(quantidades(sistema(null), null, 3)['Bandeira de acabamento AL86'], 2);
  assert.equal(quantidades(sistema('Sim', 1), { qtdTrilhoSup: 1, qtdTrilhoInf: 0 }, 3)['Bandeira de acabamento AL86'], 2);
});

test('bandeira reconhecida só pelo nome também é 2, com o tamanho do vão', () => {
  const r = acessoriosDoSistema([{ classe: 'Acabamento', modelo: 'Bandeira X', qtd: 4, multiplicador: 'Sim' }],
    { qtdTrilhoSup: 4 }, { larguraVao: 1800, folhas: 4, incluirDesempenador: false });
  assert.deepEqual(r, [{ nome: 'Bandeira X', classe: 'Acabamento', qtd: 2, tamanho: 1800 }]);
});

test('bandeira com QTD 0 no cadastro continua de fora', () => {
  assert.equal('Bandeira de acabamento AL86' in quantidades(sistema(null, 0), { qtdTrilhoSup: 3 }, 3), false);
});
