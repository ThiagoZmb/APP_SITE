// Traçador de puxador (calculo/perfil_traco.js): ponto de apoio, virar/girar, seção e prévia.
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../calculo/perfil_traco');
const D3 = require('../js/desenho3d.js');

const est = () => T.estadoDaSecao({ tipo: 'puxador', contorno: [[0, 0], [24, 0], [24, 30], [10, 30]], vazados: [], apoio: [4, 10] });
const meta = encaixe => ({ codigo: 81, modelo: 'SOB', tipo: 'puxador', encaixe });

test('virar e girar levam o apoio junto', () => {
  const e = est();
  assert.deepEqual(T.orientar(e, 'horizontal').apoio, [20, 10]);
  assert.deepEqual(T.orientar(e, 'vertical').apoio, [4, 20]);
  const g = T.orientar(e, 'girar');
  assert.deepEqual(g.apoio, [10, 20]);
  assert.deepEqual(T.caixaDoContorno(g.contorno.pontos), { largura: 30, altura: 24 });
  assert.deepEqual(T.orientar(T.orientar(e, 'horizontal'), 'horizontal'), e);
  assert.deepEqual(e.apoio, [4, 10]);
});

test('seção do editor por encaixe', () => {
  const s = T.secaoDoEditor(est(), T.configPadrao(), meta('apoio'));
  assert.equal(s.tipo, 'puxador'); assert.deepEqual(s.apoio, [4, 10]); assert.equal(s.canalVidro, undefined); assert.equal(s.junta, 'reta');
  const t = T.secaoDoEditor({ ...est(), canal: { x0: 1, x1: 5, y0: 1 } }, T.configPadrao(), meta('canal'));
  assert.ok(t.canalVidro); assert.equal(t.apoio, undefined);
  assert.deepEqual(T.validarEditor(est(), T.configPadrao(), meta('apoio')).erros, []);
  const e = T.validarEditor({ ...est(), apoio: null }, T.configPadrao(), meta('apoio'));
  assert.equal(T.errosDe(e.erros, 'apoio').length, 1); assert.equal(e.erros.length, 1);
  assert.ok(T.errosDe(T.validarEditor(est(), T.configPadrao(), meta('canal')).erros, 'canal').length);
});

test('clique do apoio gruda no vértice; campos x e y editam; encostar na origem leva junto', () => {
  assert.deepEqual(T.aplicarClique(est(), 'apoio', [23.6, 0.3], { tolMm: 1 }).estado.apoio, [24, 0]);
  assert.deepEqual(T.aplicarClique(est(), 'apoio', [5, 5], { tolMm: 1 }).estado.apoio, [5, 5]);
  assert.deepEqual(T.editarApoio(est(), 'y', '12,5').apoio, [4, 12.5]);
  assert.equal(T.editarApoio(est(), 'x', 'abc'), null);
  const longe = { ...est(), apoio: [14, 20] };
  longe.contorno.pontos = longe.contorno.pontos.map(p => [p[0] + 10, p[1] + 10]);
  assert.deepEqual(T.encostarNaOrigem(longe).apoio, [4, 10]);
});

test('prévia mostra o puxador desenhado numa porta', () => {
  const s = T.secaoDoEditor(est(), T.configPadrao(), meta('apoio'));
  assert.ok(D3.montarCaixas(T.geometriaPrevia(s)).caixas.some(c => c.tipo === 'puxador' && c.secao));
  const t = T.secaoDoEditor({ ...est(), canal: { x0: 1, x1: 5, y0: 12 } }, T.configPadrao(), meta('canal'));
  const r = D3.montarCaixas(T.geometriaPrevia(t));
  assert.ok(r.caixas.some(c => c.tipo === 'puxador' && c.secao)); assert.ok(!r.caixas.some(c => c.id === 'f1-perfil-esq'));
});

test('a porta de referência da prévia do puxador é um perfil de 20 mm, com canal e vidro de 4 mm', () => {
  const s = T.secaoDoEditor(est(), T.configPadrao(), meta('apoio'));
  const g = T.geometriaPrevia(s);
  assert.deepEqual(require('../calculo/perfil_secoes').validar(g.secao), []);
  const r = D3.montarCaixas(g);
  assert.equal(r.espessuraPorta, 20);
  const perfis = r.caixas.filter(c => c.tipo === 'perfil');
  assert.equal(perfis.length, 4);
  assert.ok(perfis.every(c => c.secao && c.d === 20));
  assert.equal(r.caixas.find(c => c.tipo === 'vidro').d, 4);
  const pux = r.caixas.find(c => c.tipo === 'puxador');
  assert.equal(pux.z - pux.d / 2, 10 - s.apoio[0], 'o apoio encosta na face da frente (+10)');
  assert.notEqual(perfis[0].cor, '#c3c8cd', 'tom diferente do cinza padrão, para o puxador não se confundir');
});

test('a prévia mostra a porta pelo lado de fora: vidro na face da frente, e o puxador nela', () => {
  const D3 = require('../js/desenho3d.js'), S = require('../calculo/perfil_secoes.js');
  const traco = require('../calculo/perfil_traco.js');
  const pux = { tipo: 'puxador', modelo: 'Pux', largura: 24, altura: 30, parede: 0.35, junta: 'reta', apoio: [0, 30],
    contorno: [[0, 0], [24, 0], [24, 4], [6, 4], [6, 30], [0, 30]], vazados: [], cores: { padrao: '#c0c4c8' } };
  const geoP = traco.geometriaPrevia(pux, {});
  const perfil = traco.geometriaPrevia(S.porModelo('1036'), {});
  for (const [nome, geo] of [['puxador', geoP], ['perfil', perfil]]) {
    const caixas = D3.montarCaixas(geo).caixas;
    const vidro = caixas.find(c => c.tipo === 'vidro'), barra = caixas.find(c => c.id === 'f1-perfil-esq');
    assert.ok(vidro.z > barra.z, `${nome}: vidro ${vidro.z} atrás do centro do perfil ${barra.z}`);
    if (nome === 'puxador') assert.ok(caixas.find(c => c.tipo === 'puxador').z > vidro.z);
  }
});
