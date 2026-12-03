// Aparência dos materiais (calculo/aparencia.js): tipos, cor da tabela `cores`, validação e composição.
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../calculo/aparencia.js');

test('tipos na ordem combinada e listas', () => {
  assert.deepEqual(A.TIPOS.map(t => t.id), ['pintura-fosca', 'pintura-brilhante', 'anodizado', 'metalico', 'espelho', 'vidro-transparente', 'vidro-fume', 'acrilico', 'madeira']);
  assert.deepEqual(A.LISTAS, ['acabamento', 'revestimento']);
  const t = id => A.TIPOS.find(x => x.id === id);
  assert.deepEqual([t('anodizado').metal, t('anodizado').rugosidade, t('anodizado').opacidade], [0.65, 0.42, 1]);
  assert.equal(t('vidro-transparente').opacidade, 0.35);
  assert.equal(t('madeira').madeira, true);
});

test('cor da tabela: ARGB de 8 dígitos ou RGB de 6; o resto não vale', () => {
  assert.equal(A.hexDeRef('FFC62B2B'), '#c62b2b');
  assert.equal(A.hexDeRef('B8860B'), '#b8860b');
  for (const r of ['', null, undefined, 'preto', 'FFF', 'FFC62B2', 'GG000000']) assert.equal(A.hexDeRef(r), null, String(r));
});

test('validar limpa a receita', () => {
  const r = A.validar({ lista: 'acabamento', nome: ' Anodizado Preto ', tipo: 'anodizado', cor: '#11AA11' });
  assert.deepEqual(r, { ok: true, receita: { lista: 'acabamento', nome: 'Anodizado Preto', tipo: 'anodizado', cor: '#11aa11', brilho: null, transparencia: null } });
  assert.equal(A.validar({ lista: 'acabamento', nome: 'X', tipo: 'pintura-fosca', transparencia: 50 }).receita.transparencia, null);
  assert.equal(A.validar({ lista: 'revestimento', nome: 'X', tipo: 'vidro-fume', transparencia: 50, brilho: 0 }).receita.transparencia, 50);
});

test('validar recusa um erro por campo errado', () => {
  const base = { lista: 'acabamento', nome: 'X', tipo: 'anodizado' };
  for (const ruim of [{ lista: 'cor' }, { nome: '   ' }, { nome: 'a'.repeat(101) }, { tipo: 'ouro' }, { cor: 'red' }, { brilho: 101 }, { brilho: 1.5 }, { brilho: '10' }, { transparencia: 96, tipo: 'vidro-fume' }]) {
    const r = A.validar({ ...base, ...ruim });
    assert.equal(r.ok, false, JSON.stringify(ruim));
    assert.equal(r.erros.length, 1, JSON.stringify(ruim));
  }
  assert.equal(A.validar(null).ok, false);
});

test('material: a cor do item vence; brilho e transparência ajustam o tipo', () => {
  const receita = { tipo: 'anodizado', cor: '#111111', brilho: null, transparencia: null };
  assert.deepEqual(A.material(receita, '#c62b2b'), { tipo: 'anodizado', cor: '#c62b2b', metal: 0.65, rugosidade: 0.42, opacidade: 1, madeira: false });
  assert.equal(A.material(receita, null).cor, '#111111');
  assert.equal(A.material({ ...receita, brilho: 100 }).rugosidade, 0.02);
  assert.equal(A.material({ ...receita, brilho: 0 }).rugosidade, 1);
  assert.equal(A.material({ tipo: 'vidro-fume', transparencia: 40 }).opacidade, 0.6);
  assert.equal(A.material({ tipo: 'madeira' }).madeira, true);
  assert.equal(A.material({ tipo: 'inexistente' }), null);
});

const biblioteca = () => A.criarBiblioteca({
  aparencias: [{ lista: 'acabamento', nome: 'Pintura Sólida Alumínio', tipo: 'pintura-fosca', cor: null, brilho: null, transparencia: null },
    { lista: 'revestimento', nome: 'Vidro Fumê', tipo: 'vidro-fume', cor: '#333333', brilho: null, transparencia: null }],
  cores: [{ nome: 'Onix ', hex: '#000001', listavel: false }, { nome: 'Onix ', hex: '#464646', listavel: true }]
});

test('biblioteca casa nomes sem ligar para acento, caixa e espaço; cor repetida vence a listável', () => {
  assert.equal(biblioteca().material('acabamento', 'PINTURA  SOLIDA ALUMINIO', ' onix').cor, '#464646');
});

test('sem cor conhecida nunca vira preto; sem receita não há material', () => {
  const b = biblioteca();
  assert.equal(b.material('acabamento', 'Pintura Sólida Alumínio', 'Inexistente').cor, null);
  assert.equal(b.material('acabamento', 'Pintura Sólida Alumínio', '').cor, null);
  assert.equal(b.material('revestimento', 'vidro fume', 'Inexistente').cor, '#333333');
  assert.equal(b.material('acabamento', 'Anodizado Bronze', 'Onix'), null);
  assert.equal(b.material('acabamento', '', 'Onix'), null);
  assert.equal(b.material('revestimento', 'Pintura Sólida Alumínio', 'Onix'), null);
  for (const entrada of [undefined, null, {}, { aparencias: 'x', cores: 3 }, { aparencias: [null, {}], cores: [null] }]) {
    assert.equal(A.criarBiblioteca(entrada).material('acabamento', 'x', 'y'), null);
  }
});

test('amostra da esfera é só CSS, com a cor; vidro mostra transparência', () => {
  for (const t of A.TIPOS) {
    const css = A.amostra(A.material({ tipo: t.id }, '#c62b2b'), '#c3c8cd');
    assert.match(css, /gradient\(/, t.id);
    assert.match(css, /198, ?43, ?43/, t.id);
    assert.doesNotMatch(css, /url\(/);
  }
  assert.match(A.amostra(A.material({ tipo: 'vidro-transparente' }, '#c62b2b'), '#c3c8cd'), /rgba\(198, 43, 43, 0\.35\)/);
  assert.match(A.amostra(A.material({ tipo: 'anodizado' }), '#c3c8cd'), /195, ?200, ?205/);
  assert.match(A.amostra(null, '#c3c8cd'), /195, ?200, ?205/);
});
