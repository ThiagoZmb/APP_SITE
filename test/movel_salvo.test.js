// Biblioteca de móveis: o que pode ser guardado (calculo/movel_salvo.js, puro).
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const S = require('../calculo/movel_salvo.js');

const movel = () => F.adicionar(M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel, 'porta', 400, 600).movel;

test('nome: aparado, obrigatório, até 80 caracteres', () => {
  assert.deepEqual(S.validarNome('  Balcão  '), { ok: true, nome: 'Balcão' });
  for (const v of ['', '   ', null, 5, 'x'.repeat(81)]) assert.equal(S.validarNome(v).ok, false, String(v));
});

test('móvel válido passa igual; chaves desconhecidas, vínculo da tela e dinheiro são descartados', () => {
  const m = movel();
  m.cores = { interior: '#aabbcc', ruim: 'url(x)' };
  m.rodape = { altura: 100, recuo: 50, valor: 1 };
  const sujo = { ...m, vinculo: 'abc', valor: 999, pecas: m.pecas.map(p => ({ ...p, preco: 3 })) };
  const r = S.validarMovel(sujo);
  assert.equal(r.ok, true, JSON.stringify(r.erros));
  assert.deepEqual(r.movel.cores, { interior: '#aabbcc' });
  assert.deepEqual(r.movel.rodape, { altura: 100, recuo: 50 });
  assert.equal(r.movel.vinculo, undefined);
  assert.doesNotMatch(JSON.stringify(r.movel), /valor|preco|url/);
  assert.deepEqual(r.movel.pecas, m.pecas);
  assert.deepEqual(r.movel.frentes, m.frentes);
  assert.deepEqual(F.medir(r.movel), F.medir(m));
  assert.equal(S.texto(sujo), S.texto(r.movel));
});

test('móvel inválido, grande demais ou com ids repetidos é recusado', () => {
  const com = fn => { const m = movel(); fn(m); return m; };
  const casos = [null, 'x', [], {}, com(m => { m.altura = 0; }), com(m => { m.pecas = 'x'; }), com(m => { m.versao = 2; }),
    com(m => { m.pecas[0].tipo = 'nave'; }), com(m => { m.pecas[1].id = m.pecas[0].id; }), com(m => { m.proximoId = 1; }),
    com(m => { m.pecas[0].pos.mm = 1e12; }), com(m => { m.pecas[0].pos.de = '<b>'; }),
    com(m => { for (let i = 0; i < S.LIMITES.pecas; i++) M.peca(m, 'prateleira', {}); }),
    com(m => { m.lixo = 'x'.repeat(S.LIMITES.bytes); })];
  casos.forEach((c, i) => { const r = S.validarMovel(c); assert.equal(r.ok, false, 'caso ' + i); assert.ok(r.erros.length); });
});

test('resumo, texto das medidas (altura antes da largura) e busca sem acento', () => {
  assert.deepEqual(S.resumo(movel()), { altura: 1200, largura: 800, profundidade: 450, qtdPecas: 5, qtdFrentes: 1 });
  assert.equal(S.textoMedidas(movel()), 'Altura 1200 × Largura 800 × Profundidade 450 mm');
  const lista = [{ nome: 'Balcão da pia' }, { nome: 'Closet' }];
  assert.deepEqual(S.filtrar(lista, 'balcao'), [lista[0]]);
  assert.deepEqual(S.filtrar(lista, ''), lista);
});
