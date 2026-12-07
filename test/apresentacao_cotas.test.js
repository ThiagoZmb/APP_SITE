// Cotas da apresentação 3D (puro) e o transpasse na cena.
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/apresentacao_cena.js');
const K = require('../js/apresentacao_cotas.js');

const folha = l => ({ largura: l, posicoes: [], puxadorTotal: false, ladoFuro: '' });
const correr = (n, V, t, trilhos = n, H = 2167) => {
  const w = Math.round((V + t * (n - 1)) / n);
  return { frente: 'Porta de Correr', geo: { correr: true, altura: H, largura: w, folhas: Array.from({ length: n }, () => folha(w)), divH: 0, divV: 0, puxador: { tem: false }, furos: { lista: [] } },
    lados: [], vao: { altura: H + 33, largura: V }, correr: { comSistema: true, trilhos: [{ nome: 'Trilho Simples', qtd: trilhos, classe: 'Trilho superior' }] } };
};
const bordas = c => c.folhas.map(f => [f.origem[0] - f.largura / 2 + c.vao.largura / 2, f.origem[0] + f.largura / 2 + c.vao.largura / 2]);
const por = (lista, id) => lista.find(k => k.id === id);

test('o transpasse digitado vale na cena, também com um trilho só no orçamento', () => {
  for (const [n, V, t, trilhos] of [[2, 2000, 40, 2], [2, 2000, 40, 1], [3, 3000, 45, 1], [3, 3000, 200, 3], [3, 3000, 45, 2]]) {
    const c = C.montar(correr(n, V, t, trilhos), {}), b = bordas(c);
    for (let i = 1; i < n; i++) assert.ok(Math.abs(b[i - 1][1] - b[i][0] - t) <= 1, `${n}/${t}/${trilhos}: ${b}`);
    assert.ok(Math.abs(b[0][0]) <= 1 && Math.abs(b[n - 1][1] - V) <= 1, String(b));
    assert.ok(new Set(c.folhas.map(f => f.origem[2])).size >= 2);
  }
});

test('cotas das portas: altura e largura das folhas, vão, transpasse e passagem livre que muda com a porta', () => {
  const c = C.montar(correr(2, 2000, 40), {}), f = C.posicoesFechadas(c);
  const k = K.cotas(c, f);
  assert.equal(por(k, 'folha-altura').texto, 'A 2167'); assert.equal(por(k, 'folha0-largura').texto, 'L 1020'); assert.equal(por(k, 'folha1-largura').texto, 'L 1020');
  assert.equal(por(k, 'vao').texto, 'vão A 2200 × L 2000'); assert.equal(por(k, 'transpasse0').texto, 'transpasse 40');
  assert.equal(por(k, 'passagem'), undefined);
  assert.ok(k.every(x => !x.chave), 'porta não se edita');
  const aberta = K.cotas(c, C.arrastarCorrer(c, f, 1, 0));
  assert.equal(por(aberta, 'passagem').texto, 'passagem 980');
  assert.equal(por(aberta, 'transpasse0'), undefined);
  const andou = por(aberta, 'folha1-largura'); assert.ok(andou.de[0] < por(k, 'folha1-largura').de[0] - 900);
});

test('cotas do ambiente: clicáveis (menos o teto no gesso); sem ambiente não há', () => {
  const d = correr(3, 3000, 45);
  const g = K.cotas(C.montar(d, { cenario: 'cozinha-sala:gesso', medidas: { largura: 4900, compFundo: 3650 } }), null);
  assert.equal(por(g, 'amb-largura').texto, 'largura 4900'); assert.equal(por(g, 'amb-largura').chave, 'largura');
  assert.equal(por(g, 'amb-compFrente').chave, 'compFrente'); assert.equal(por(g, 'amb-compFundo').texto, 'comp. Sala 3650');
  assert.match(por(g, 'amb-compFrente').texto, /^comp\. Cozinha \d+$/);
  assert.equal(por(g, 'amb-teto').texto, 'teto 2200'); assert.equal(por(g, 'amb-teto').chave, null);
  const p = K.cotas(C.montar(d, { cenario: 'cozinha-sala:portal' }), null);
  assert.equal(por(p, 'amb-teto').chave, 'peDireito');
  assert.ok(!K.cotas(C.montar(d, { cenario: 'armario' }), null).some(x => x.id.startsWith('amb-')));
  assert.ok(g.every(x => x.de.concat(x.ate).every(Number.isFinite)));
});

test('cotas de giro: altura e largura da porta', () => {
  const d = { frente: 'Porta de giro', geo: { altura: 2100, largura: 800, folhas: [folha(800)], puxador: { tem: false }, furos: { lista: [] } }, lados: ['Esquerda'], vao: { altura: 2100, largura: 800 }, correr: {} };
  const k = K.cotas(C.montar(d, {}), null);
  assert.equal(por(k, 'folha-altura').texto, 'A 2100'); assert.equal(por(k, 'folha0-largura').texto, 'L 800');
});
