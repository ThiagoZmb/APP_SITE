// Os dois modelos convertidos (modelos3d/): tamanho, pose, peso e licença.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const P = require('../js/apresentacao_pessoa.js');

const arquivo = n => path.join(__dirname, '..', 'modelos3d', n);
function abrir(id) {
  let lido = null;
  vm.runInNewContext(fs.readFileSync(arquivo(`pessoa-${id}.js`), 'utf8'), { ApresentacaoPessoa: { registrar: (i, d) => { assert.equal(i, id); lido = d; } } });
  return P.decodificar(JSON.parse(JSON.stringify(lido)));
}

for (const id of ['homem', 'mulher']) {
  test(`${id}: 1,70 m, de pé no piso, braços ao lado do corpo e arquivo leve`, () => {
    const dados = abrir(id);
    assert.ok(dados, 'decodifica');
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    dados.malhas.forEach(m => m.posicoes.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); }));
    assert.ok(Math.abs(min[1]) <= 5, `pés em ${min[1]}`);
    assert.ok(max[1] >= 1690 && max[1] <= 1710, `altura ${max[1]}`);
    assert.ok(max[0] - min[0] < 650, `largura ${max[0] - min[0]}`);
    assert.ok(max[2] - min[2] < 450, `profundidade ${max[2] - min[2]}`);
    for (const e of [0, 2]) assert.ok(Math.abs((min[e] + max[e]) / 2) < 60, `centro ${e}`);
    assert.ok(fs.statSync(arquivo(`pessoa-${id}.js`)).size <= 700 * 1024, 'peso');
    assert.ok(dados.malhas.some(m => m.recorte) && dados.malhas.some(m => !m.recorte));
    assert.ok(Object.values(dados.texturas).every(t => t.startsWith('data:image/')));
  });
}

test('a licença da Microsoft acompanha os modelos', () => {
  const l = fs.readFileSync(arquivo('LICENCA-Rocketbox.txt'), 'utf8');
  assert.match(l, /MIT License/);
  assert.match(l, /Copyright \(c\) 2020 Microsoft/);
});
