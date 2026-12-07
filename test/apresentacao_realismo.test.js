// Realismo do 3D (nível 1): o que se testa no Node são as contas de acabamento e as ligações. O visual é conferido no navegador.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../js/apresentacao_realismo.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const cor = () => ({ vezes: 0, convertSRGBToLinear() { this.vezes++; return this; } });

test('as cores da cena são convertidas uma única vez, mesmo com material repetido', () => {
  const material = { color: cor(), emissive: cor(), userData: {} };
  const outro = { color: cor(), userData: {}, map: { encoding: 0 } };
  const malhas = [{ material }, { material }, { material: [outro] }, {}];
  const raiz = { traverse: f => malhas.forEach(f) };
  R.converter(raiz, 3001);
  R.converter(raiz, 3001);
  assert.deepEqual([material.color.vezes, material.emissive.vezes, outro.color.vezes], [1, 1, 1]);
  assert.equal(outro.map.encoding, 3001);
});

test('cada peça do ambiente recebe o acabamento pelo material', () => {
  const de = (material, extra) => R.acabamento({ material, ...extra });
  assert.equal(de('piso-madeira', { forma: 'plano' }).piso, 'piso-madeira');
  assert.equal(de('piso-porcelanato', { forma: 'plano' }).piso, 'piso-porcelanato');
  assert.equal(de('piso-deck', { forma: 'plano' }).piso, 'piso-deck');
  assert.equal(de('piso-madeira').piso, undefined, 'peça que não é plano não vira piso');
  assert.ok(de('madeira-escura').madeira);
  assert.equal(de('ceu').semTom, true);
  assert.equal(de('gesso', { forma: 'plano', normal: '-y' }).teto, true);
  assert.equal(de('gesso').teto, undefined);
  assert.equal(de('inox').metal, 1);
  assert.ok(de('tecido').rugosidade >= 0.95);
  assert.ok(de('luz').brilho > 1);
  assert.deepEqual(de('parede'), {});
  assert.deepEqual(R.acabamento({ papel: 'movel' }), {});
});

test('sombra de contato: só móvel apoiado no chão e com altura', () => {
  const p = (movelId, y, h, w = 400, x = 0, z = 0) => ({ movelId, x, y, z, w, h, d: 300 });
  const s = R.sombras([p('a', 200, 400), p('a', 600, 400, 400, 500), p('tapete', 5, 10), p('lustre', 2200, 300), p(undefined, 200, 400)]);
  assert.equal(s.length, 1);
  assert.deepEqual([s[0].x1, s[0].x2, s[0].z1, s[0].z2], [-200, 700, -150, 150]);
});

test('o realismo não mexe na configuração global do Three, usada pelo outro 3D', () => {
  const js = ler('js/apresentacao_realismo.js');
  assert.doesNotMatch(js, /ColorManagement/);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|innerHTML|localStorage|TextureLoader|new Image|\.(png|jpe?g|glb)|R\$|valor|preco|preço|desconto/i);
});

test('sem suporte do aparelho, o 3D abre como antes', () => {
  assert.equal(R.criar({}, {}), null);
});

test('as duas páginas carregam o realismo antes da apresentação, e a apresentação o usa e libera', () => {
  for (const pagina of ['orcamentos.html', 'ambientes.html']) {
    const h = ler(pagina);
    const a = h.indexOf('<script src="js/apresentacao_realismo.js'), b = h.indexOf('<script src="js/apresentacao3d.js');
    assert.ok(a > 0 && a < b, pagina);
  }
  const js = ler('js/apresentacao3d.js');
  for (const t of ['Realismo.criar(', 'realismo.construido(', 'realismo.liberar()']) assert.ok(js.includes(t), t);
});
