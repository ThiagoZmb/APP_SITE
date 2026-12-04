// Extração do desenho de puxador (calculo/perfil_imagem.js e calculo/perfil_pixels.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const PI = require('../calculo/perfil_imagem');
const P = require('../calculo/perfil_pixels');
const D = require('./apoio/desenhoPerfil');

const cota = (valor, p1, p2) => ({ texto: String(valor), valor, p1, p2, incerteza: 'alta' });
const leitura = () => ({ naoEncontrada: false, contorno: [[0, 0], [240, 0], [240, 300], [0, 300]], vazados: [], canal: null, junta: null, incertezas: [], observacoes: '', descartadas: 0,
  cotas: [cota(30, [0, 300], [0, 0]), cota(24, [0, 300], [240, 300])] });
const meta = x => ({ codigo: 81, modelo: 'SOB', largura: 400, altura: 400, tipo: 'puxador', encaixe: 'apoio', origemPixels: true, ...x });

test('sem clique: pede o apoio e devolve rascunho', () => {
  const r = PI.montarProposta(leitura(), meta());
  assert.equal(r.ok, false);
  assert.match(r.erros[0], /ponto de apoio/);
  assert.equal(r.rascunho.tipo, 'puxador'); assert.equal(r.rascunho.apoio, undefined);
  assert.ok(r.calibracao);
});

test('clique: gruda no vértice próximo, senão vale o ponto; fora do desenho é preso à caixa', () => {
  const ap = c => { const r = PI.montarProposta(leitura(), meta({ cliqueApoio: c })); assert.equal(r.ok, true, String(r.erros)); assert.ok(r.sobreposicao.apoio); return r.secao.apoio; };
  assert.deepEqual(ap([5, 296]), [0, 0]);
  assert.deepEqual(ap([42, 202]), [4.2, 9.8]);
  assert.deepEqual(ap([-100, 900]), [0, 0]);
  assert.deepEqual(ap([900, -900]), [24, 30]);
});

test('Total usa o canal como o perfil, com junta reta e sem estimar a junta', () => {
  const r = PI.montarProposta({ ...leitura(), canal: { x0: 40, y0: 0, x1: 100, y1: 200 } }, meta({ encaixe: 'canal' }));
  assert.equal(r.ok, true, String(r.erros));
  assert.equal(r.secao.tipo, 'puxador'); assert.equal(r.secao.junta, 'reta');
  assert.ok(r.secao.canalVidro && !r.secao.apoio);
  assert.ok(!r.secao.estimada.includes('junta'));
});

test('pixels: sem o apoio pede o clique; com o clique no canto devolve o ponto', () => {
  const img = D.perfil(10), an = P.analisar(img);
  const opc = { alturaMm: '23', larguraMm: '19,5', codigo: 81, modelo: 'SOB', tipo: 'puxador', encaixe: 'apoio' };
  const sem = P.extrair(an, opc);
  assert.equal(sem.ok, false); assert.equal(sem.etapa, 'apoio', String(sem.erros));
  assert.equal(sem.rascunho.tipo, 'puxador'); assert.ok(sem.calibracao && sem.sobreposicao);
  const com = P.extrair(an, { ...opc, cliqueApoio: img.paraPx(0, 0) });
  assert.equal(com.ok, true, String(com.erros));
  assert.deepEqual(com.secao.apoio, [0, 0]);
  assert.equal(com.secao.canalVidro, undefined);
});

test('pixels: puxador Total detecta o canal como o perfil', () => {
  const r = P.extrair(P.analisar(D.perfil(10)), { alturaMm: '23', larguraMm: '19,5', codigo: 80, modelo: 'TOT', tipo: 'puxador', encaixe: 'canal' });
  assert.equal(r.ok, true, String(r.erros));
  assert.equal(r.secao.tipo, 'puxador'); assert.ok(r.secao.canalVidro);
});
