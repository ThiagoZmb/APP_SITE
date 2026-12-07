// Pessoa do 3D (boneco e realista) EM STAND BY (decisão do dono, 2026-12-04): nada aparece em nenhum cenário e as opções
// somem da tela. O código e os modelos continuam; religar = PESSOA_ATIVA = true em apresentacao3d.js.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const js = fs.readFileSync(path.join(__dirname, '..', 'js/apresentacao3d.js'), 'utf8');

test('a pessoa está desligada por uma única chave', () => {
  assert.strictEqual(js.match(/const PESSOA_ATIVA = (true|false);/g).join(), 'const PESSOA_ATIVA = false;');
});

test('o desenho começa sem pessoa e o botão e o campo da Aparência ficam escondidos', () => {
  assert.match(js, /pessoa: PESSOA_ATIVA,/);
  assert.match(js, /bPessoa\.hidden = grupoPessoa\.hidden = !PESSOA_ATIVA;/);
  assert.doesNotMatch(js, /v\.pessoa = true/);
});
