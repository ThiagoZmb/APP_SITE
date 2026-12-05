// Montador de móveis: caixas da cena, cotas e o que o ponteiro pega (montador3d.js, partes puras).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const C = require('../montador3d.js');

const novo = (modelo, altura, largura) => M.novo({ altura, largura, profundidade: 450, modelo }).movel;
const com = (m, tipo, n, x, y) => { for (let i = 0; i < n; i++) m = F.adicionar(m, tipo, x, y).movel; return m; };
const portas = () => com(novo('caixote', 1200, 800), 'porta', 2, 400, 600);
const da = (caixas, id) => caixas.filter(c => c.id === id);
const frenteZ = c => c.z + c.d / 2;

test('frente = 4 barras de alumínio e vidro de 4 mm, com a medida calculada', () => {
  const m = portas(), caixas = C.caixasDaCena(m, {});
  const p = da(caixas, m.frentes[0].id);
  assert.deepEqual(p.map(c => c.tipo).sort(), ['frente', 'frente', 'frente', 'frente', 'vidro']);
  assert.equal(p.find(c => c.tipo === 'vidro').d, 4);
  assert.equal(Math.min(...p.map(c => c.x - c.w / 2)), 5);
  assert.equal(Math.max(...p.map(c => c.x + c.w / 2)), 399);
  assert.equal(Math.min(...p.map(c => c.y - c.h / 2)), 5);
  assert.equal(Math.max(...p.map(c => c.y + c.h / 2)), 1195);
});
test('sobreposta fica à frente da caixa; no tamponado a face alinha com o revestimento; embutida fica dentro', () => {
  const m = portas(), id = m.frentes[0].id;
  assert.equal(Math.min(...da(C.caixasDaCena(m, {}), id).filter(c => c.tipo === 'frente').map(c => c.z - c.d / 2)), 450);
  const t = com(novo('tamponado', 700, 1000), 'porta', 2, 500, 350);
  assert.equal(Math.max(...da(C.caixasDaCena(t, {}), t.frentes[0].id).map(frenteZ)), 450);
  const e = { ...m, ferragem: { tipo: 'superCurva' } };
  assert.equal(Math.max(...da(C.caixasDaCena(e, {}), id).map(frenteZ)), 450);
});
test('aberta: porta gira no lado da dobradiça, gaveta avança, basculante gira no topo', () => {
  const m = portas();
  const c = C.caixasDaCena(m, { abertas: true });
  const [a, b] = m.frentes.map(f => da(c, f.id)[0].rotacao);
  assert.deepEqual([a.eixo, a.pivo.x, a.graus < 0], ['y', 5, true]);
  assert.deepEqual([b.eixo, b.pivo.x, b.graus > 0], ['y', 795, true]);
  const g = com(novo('caixote', 700, 500), 'gaveta', 1, 250, 350);
  assert.ok(da(C.caixasDaCena(g, { abertas: true }), g.frentes[0].id)[0].z > da(C.caixasDaCena(g, {}), g.frentes[0].id)[0].z + 100);
  const bas = com(novo('caixote', 700, 500), 'basculante', 1, 250, 350);
  const r = da(C.caixasDaCena(bas, { abertas: true }), bas.frentes[0].id)[0].rotacao;
  assert.deepEqual([r.eixo, r.pivo.y, r.graus < 0], ['x', 695, true]);
  assert.equal(da(C.caixasDaCena(bas, {}), bas.frentes[0].id)[0].rotacao, undefined);
});
test('peça selecionada com cor de destaque; rodapé abaixo de zero; frente com erro aparece marcada', () => {
  const m = { ...portas(), rodape: { altura: 100, recuo: 50 } };
  const c = C.caixasDaCena(m, { selecionado: 1 });
  assert.equal(da(c, 1)[0].cor, C.CORES.selecao);
  assert.notEqual(da(c, 2)[0].cor, C.CORES.selecao);
  const r = da(c, 'rodape')[0];
  assert.equal(r.y + r.h / 2, 0);
  m.frentes[0].fixo = 5000;
  assert.deepEqual(da(C.caixasDaCena(m, {}), m.frentes[0].id).map(x => x.tipo), ['erro']);
});
test('cotas: altura antes da largura, do móvel e de cada frente', () => {
  assert.deepEqual(C.cotas(portas()).map(c => c.texto), ['A 1200', 'L 800', 'A 1190', 'L 394', 'A 1190', 'L 394']);
});
test('ponteiro: pega a frente antes da peça, a peça fina antes do fundo e a alça da frente selecionada', () => {
  const m = portas(), caixas = C.caixasDaCena(m, {});
  assert.equal(C.pegar(caixas, 200, 600, 5).id, m.frentes[0].id);
  const p = M.inserir(novo('caixote', 1200, 800), 'prateleira', 400, 600);
  const cx = C.caixasDaCena(p.movel, {});
  assert.equal(C.pegar(cx, 400, 612, 8).id, p.id);
  assert.equal(C.pegar(cx, 400, 900, 8).id, 5);
  assert.equal(C.pegar(cx, 2000, 900, 8), null);
  const f = F.medir(m)[0];
  assert.deepEqual(C.alcas(f).map(a => [a.lado, a.x, a.y]), [['esq', 5, 600], ['dir', 399, 600], ['baixo', 202, 5], ['cima', 202, 1195]]);
});
test('vista de frente: o quadro cabe o móvel com as cotas e a tela converte em milímetros', () => {
  const q = C.enquadrar(C.caixasDaCena(portas(), {}), 1);
  assert.ok(q.x0 < 0 && q.x1 > 800 && q.y0 < 0 && q.y1 > 1200);
  assert.ok(Math.abs((q.x1 - q.x0) - (q.y1 - q.y0)) < 1e-6);
  const rect = { left: 10, top: 20, width: 500, height: 500 };
  assert.deepEqual(C.pontoNaVista(rect, { x0: 0, x1: 1000, y0: 0, y1: 1000 }, 260, 145), { x: 500, y: 750 });
});
