const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/ambiente_moveis.js');
const F = require('../calculo/ambiente_formato.js');

// A (h) x L (w) x P (d) de cada tamanho
const ESPERADO = {
  cama: { solteiro: [1050, 900, 1980], casal: [1050, 1580, 2080], king: [1050, 1980, 2130] },
  criado: { unico: [550, 500, 450] },
  'guarda-roupa': { p: [2200, 1200, 600], m: [2200, 1800, 600], g: [2200, 2400, 600] },
  sofa: { dois: [850, 1600, 900], tres: [850, 2200, 900] },
  poltrona: { unica: [850, 800, 800] },
  mesa: { redonda: [760, 1100, 1100], retangular: [760, 1600, 900], reuniao: [760, 2400, 1100] },
  cadeira: { unica: [900, 450, 450] },
  tapete: { p: [12, 1200, 800], m: [12, 2000, 1500], g: [12, 3000, 2000] },
  estante: { p: [2100, 800, 360], g: [2100, 1800, 360] },
  tv: { media: [720, 1250, 60] },
  bancada: { p: [900, 1500, 600], g: [900, 2400, 600] },
  torre: { unica: [2200, 600, 600] },
  geladeira: { unica: [1850, 700, 700] },
  'maquina-lavar': { unica: [960, 680, 640] },
  tanque: { unico: [910, 600, 550] },
  'vaso-sanitario': { unico: [800, 380, 650] },
  pia: { unica: [900, 600, 450] },
  box: { unico: [1900, 900, 900] },
  planta: { p: [700, 300, 300], g: [1200, 500, 500] },
  luminaria: { pendente: [600, 220, 220] }
};

test('o catálogo tem exatamente os tipos e tamanhos combinados', () => {
  assert.deepEqual(Object.keys(M.CATALOGO).sort(), Object.keys(ESPERADO).sort());
  for (const [tipo, tamanhos] of Object.entries(ESPERADO)) {
    assert.ok(M.CATALOGO[tipo].rotulo);
    assert.deepEqual(Object.fromEntries(Object.entries(M.CATALOGO[tipo].tamanhos).map(([k, t]) => [k, [t.h, t.w, t.d]])), tamanhos, tipo);
    Object.values(M.CATALOGO[tipo].tamanhos).forEach(t => assert.ok(t.rotulo));
  }
});

test('todo móvel tem peças dentro da própria caixa, com material conhecido e ids únicos', () => {
  for (const [tipo, tamanhos] of Object.entries(ESPERADO)) {
    for (const [tam, [h, w, d]] of Object.entries(tamanhos)) {
      const pecas = M.montar(tipo, tam), nome = `${tipo}/${tam}`;
      assert.ok(pecas.length > 0, nome);
      assert.equal(new Set(pecas.map(p => p.id)).size, pecas.length, nome);
      let baixo = Infinity, alto = -Infinity;
      for (const p of pecas) {
        assert.ok(F.MATERIAIS.includes(p.material), `${nome} ${p.material}`);
        assert.ok(p.w > 0 && p.h > 0 && p.d > 0, `${nome} ${p.id}`);
        assert.ok(Math.abs(p.x) + p.w / 2 <= w / 2 + 1, `${nome} ${p.id} x`);
        assert.ok(Math.abs(p.z) + p.d / 2 <= d / 2 + 1, `${nome} ${p.id} z`);
        assert.ok(p.y - p.h / 2 >= -1 && p.y + p.h / 2 <= h + 1, `${nome} ${p.id} y`);
        baixo = Math.min(baixo, p.y - p.h / 2); alto = Math.max(alto, p.y + p.h / 2);
      }
      if (tipo === 'luminaria') assert.ok(Math.abs(alto - h) <= 1, nome);
      else assert.ok(Math.abs(baixo) <= 1, nome);
    }
  }
});

test('tipo ou tamanho desconhecido não monta nada', () => {
  assert.deepEqual(M.montar('x', 'y'), []);
  assert.deepEqual(M.montar('cama', 'y'), []);
  assert.deepEqual(M.montar('toString', 'length'), []);
});
