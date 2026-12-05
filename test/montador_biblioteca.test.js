// Montador de móveis: biblioteca de peças (montador_biblioteca.js).
const test = require('node:test');
const assert = require('node:assert');
const B = require('../montador_biblioteca.js');

test('toda peça aparece num grupo, uma vez, com nome e desenho', () => {
  const tipos = B.GRUPOS.flatMap(g => g[1]);
  assert.deepEqual(B.GRUPOS.map(g => g[0]), ['Caixa', 'Interior', 'Frentes']);
  assert.equal(tipos.length, 12);
  assert.equal(new Set(tipos).size, 12);
  for (const t of tipos) { assert.ok(B.NOMES[t], t); assert.ok(B.ICONES[t].length > 0, t); }
});
