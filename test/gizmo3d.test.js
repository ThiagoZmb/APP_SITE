'use strict';
// Gizmo de mover em 3 eixos (js/gizmo3d.js): parte pura, sem DOM nem THREE.
const { test } = require('node:test');
const assert = require('node:assert');
const Gizmo = require('../js/gizmo3d.js');
const Montador3D = require('../js/montador3d.js');
const Movel = require('../calculo/movel.js');
const Estrutura = require('../calculo/estrutura.js');

const perto = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('cores das setas = cores das linhas de eixo da cena (x largura, y altura vertical, z profundidade)', () => {
  assert.strictEqual(Gizmo.CORES.x, Montador3D.CORES.eixoLargura);
  assert.strictEqual(Gizmo.CORES.y, Montador3D.CORES.eixoAltura);
  assert.strictEqual(Gizmo.CORES.z, Montador3D.CORES.eixoProfundidade);
  assert.notStrictEqual(Gizmo.CORES.destaque, Gizmo.CORES.x);
});

test('rótulos com o nome do eixo do sistema, altura antes da largura na ordem', () => {
  assert.deepStrictEqual(Gizmo.ORDEM, ['y', 'x', 'z']);
  assert.strictEqual(Gizmo.rotulo('y'), 'Mover na altura');
  assert.strictEqual(Gizmo.rotulo('x', 'movendo'), 'Movendo na largura');
  assert.strictEqual(Gizmo.rotulo('z', 'copiar'), 'Copiar na profundidade');
  assert.strictEqual(Gizmo.rotulo('w'), null);
});

test('deslocamentoNoEixo: raio de frente (vista de frente) dá a coordenada do ponteiro no eixo', () => {
  const dir = { x: 0, y: 0, z: -1 }, centro = { x: 100, y: 200, z: 50 };
  perto(Gizmo.deslocamentoNoEixo({ x: 130, y: 999, z: 5000 }, dir, centro, 'x'), 30);
  perto(Gizmo.deslocamentoNoEixo({ x: -5, y: 150, z: 5000 }, dir, centro, 'y'), -50);
});

test('deslocamentoNoEixo: raio inclinado (vista 3D) cai no plano mais de frente que contém o eixo', () => {
  // câmera acima e à frente, olhando para baixo; eixo x: o plano é o que contém x e é perpendicular à parte do raio fora de x
  const origem = { x: 0, y: 1000, z: 1000 }, alvo = { x: 250, y: 0, z: 0 };
  const dir = { x: alvo.x - origem.x, y: alvo.y - origem.y, z: alvo.z - origem.z };
  perto(Gizmo.deslocamentoNoEixo(origem, dir, { x: 0, y: 0, z: 0 }, 'x'), 250);
  // eixo vertical (y) visto de cima e de lado: o ponto do eixo mais perto do raio
  const d2 = Gizmo.deslocamentoNoEixo({ x: 0, y: 500, z: 1000 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 }, 'y');
  perto(d2, 500);
  // vetor qualquer como eixo (é normalizado)
  perto(Gizmo.deslocamentoNoEixo(origem, dir, { x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }), 250);
});

test('deslocamentoNoEixo: olhando ao longo do eixo ou com o plano atrás da câmera = null', () => {
  assert.strictEqual(Gizmo.deslocamentoNoEixo({ x: 0, y: 0, z: 5000 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 }, 'z'), null);
  assert.strictEqual(Gizmo.deslocamentoNoEixo({ x: 0, y: 0, z: 5000 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 0 }, 'x'), null);
  assert.strictEqual(Gizmo.deslocamentoNoEixo({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 'x'), null);
});

test('distanciaRaioSegmento: perpendicular, além da ponta e atrás da origem', () => {
  const a = { x: 0, y: 0, z: 0 }, b = { x: 100, y: 0, z: 0 };
  const r = Gizmo.distanciaRaioSegmento({ x: 50, y: 10, z: 500 }, { x: 0, y: 0, z: -1 }, a, b);
  perto(r.dist, 10); perto(r.u, 0.5);
  perto(Gizmo.distanciaRaioSegmento({ x: 130, y: 0, z: 500 }, { x: 0, y: 0, z: -1 }, a, b).dist, 30);
  // o segmento está atrás da origem do raio: conta a origem
  perto(Gizmo.distanciaRaioSegmento({ x: 50, y: 0, z: -100 }, { x: 0, y: 0, z: -1 }, a, b).dist, 100);
});

test('setaNoRaio: escolhe a seta sob o raio, com tolerância; só eixos ativos; o meio (onde se juntam) não escolhe', () => {
  const c = { x: 0, y: 0, z: 0 }, L = 100, dir = { x: 0, y: 0, z: -1 };
  const em = (x, y) => ({ x, y, z: 1000 });
  assert.strictEqual(Gizmo.setaNoRaio(em(70, 3), dir, c, L, ['x', 'y'], 6), 'x');
  assert.strictEqual(Gizmo.setaNoRaio(em(-2, 60), dir, c, L, ['x', 'y'], 6), 'y');
  assert.strictEqual(Gizmo.setaNoRaio(em(70, 9), dir, c, L, ['x', 'y'], 6), null);
  // toque: tolerância maior alcança
  assert.strictEqual(Gizmo.setaNoRaio(em(70, 9), dir, c, L, ['x', 'y'], 20), 'x');
  // eixo inativo não é escolhido
  assert.strictEqual(Gizmo.setaNoRaio(em(70, 3), dir, c, L, ['y'], 6), null);
  // perto do centro, nenhuma
  assert.strictEqual(Gizmo.setaNoRaio(em(2, 2), dir, c, L, ['x', 'y'], 6), null);
  // além da ponta, nenhuma
  assert.strictEqual(Gizmo.setaNoRaio(em(140, 0), dir, c, L, ['x', 'y'], 6), null);
});

test('pecaDoGizmo: só UMA peça escolhida, arrastável e não bloqueada', () => {
  const k = (id, extra) => ({ id, tipo: 'prateleira', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, ...extra });
  const arr = Montador3D.arrastavel;
  assert.strictEqual(Gizmo.pecaDoGizmo([k(1), k(2, { selecionada: true })], arr).id, 2);
  assert.strictEqual(Gizmo.pecaDoGizmo([k(1)], arr), null);
  assert.strictEqual(Gizmo.pecaDoGizmo([k(1, { selecionada: true, bloqueada: true })], arr), null);
  assert.strictEqual(Gizmo.pecaDoGizmo([k(1, { selecionada: true }), k(2, { selecionada: true })], arr), null);
  // frente escolhida (quatro barras) e fundo não levam gizmo
  assert.strictEqual(Gizmo.pecaDoGizmo([k(3, { tipo: 'frente', selecionada: true })], arr), null);
  assert.strictEqual(Gizmo.pecaDoGizmo([k(4, { tipo: 'fundo', selecionada: true })], arr), null);
  // o fantasma da cópia não conta
  assert.strictEqual(Gizmo.pecaDoGizmo([k(5, { selecionada: true }), k(6, { selecionada: true, fantasma: true })], arr).id, 5);
});

test('mmPorPixel: ortográfica = altura da vista / px; perspectiva cresce com a distância e cai com o zoom', () => {
  perto(Gizmo.mmPorPixel({ ortografica: true, alturaMm: 2000, alturaPx: 500 }), 4);
  const a = Gizmo.mmPorPixel({ fov: 35, zoom: 1, alturaPx: 600, distancia: 3000 });
  perto(Gizmo.mmPorPixel({ fov: 35, zoom: 1, alturaPx: 600, distancia: 6000 }), 2 * a);
  perto(Gizmo.mmPorPixel({ fov: 35, zoom: 2, alturaPx: 600, distancia: 3000 }), a / 2);
});

test('arrastar pela seta usa o mover de sempre: o centro só anda no eixo e respeita os limites', () => {
  const m = Movel.novo({ altura: '700', largura: '600', profundidade: '500', modelo: 'caixote' });
  assert.ok(m.ok, 'móvel criado');
  const r = Movel.inserir(m.movel, 'prateleira', 300, 300);
  assert.ok(r.ok, 'prateleira inserida');
  const base = r.movel, p = base.pecas.find(q => q.id === r.id);
  assert.deepStrictEqual(Movel.eixosDoMover(base, p.id), ['y', 'x']);
  const antes = Movel.resolver(base).blocos.find(b => b.id === p.id);
  const cy = (antes.y0 + antes.y1) / 2, cx = (antes.x0 + antes.x1) / 2;
  // 150 mm para cima pela seta da altura (sem ímã)
  const depois = Movel.resolver(Movel.mover(base, p.id, cx, cy + 150, 0, true).movel).blocos.find(b => b.id === p.id);
  perto((depois.y0 + depois.y1) / 2, cy + 150, 1);
  // muito além do móvel: a interna nunca sai de dentro
  const fora = Movel.resolver(Movel.mover(base, p.id, cx, cy + 99999, 0, true).movel);
  const pf = fora.blocos.find(b => b.id === p.id);
  assert.ok(pf.y1 <= fora.caixa.y1, 'prateleira dentro do móvel');
});

test('eixosDoMover: bloqueada ou inexistente não anda; lateral só no próprio eixo; na estrutura, os três eixos', () => {
  const movel = { pecas: [{ id: 1, tipo: 'lateral' }, { id: 2, tipo: 'prateleira' }, { id: 3, tipo: 'fundo' }, { id: 4, tipo: 'divisoria' }], bloqueadas: [2] };
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 1), ['x']);
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 2), []);
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 3), []);
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 4), ['x', 'y']);
  assert.deepStrictEqual(Movel.eixosDoMover(movel, 99), []);
  const est = { barras: [{ id: 1, eixo: 'x' }, { id: 2, eixo: 'y' }, { id: 3, eixo: 'z' }, { id: 4, eixo: 'x' }], bloqueadas: [4] };
  // estrutura: toda barra anda nos três eixos pela seta
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 1), ['x', 'y', 'z']);
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 2), ['x', 'y', 'z']);
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 3), ['x', 'y', 'z']);
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 4), []);
  assert.deepStrictEqual(Estrutura.eixosDoMover(est, 9), []);
});

// ---- estrutura: mover pela seta nos 3 eixos (Estrutura.moverNoEixo) ----
const QUAD = { largura: 20, altura: 20, contorno: [[0, 0], [20, 0], [20, 20], [0, 20]], vazados: [] };
const secaoDe = () => QUAD;
const caixaEst = () => Estrutura.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: '', secao: { largura: 20, altura: 20 } }, secaoDe).estrutura;
const rb = (est, id) => Estrutura.resolver(est, secaoDe).barras.find(b => b.id === id);
const inserir = (est, eixo, x, y) => { const r = Estrutura.inserirBarra(est, eixo, x, y, secaoDe); assert.ok(r.ok, r.erro); return r; };

test('estrutura: montante (barra em pé) sobe e desce pela seta, de vão em vão, sem sair da caixa', () => {
  let est = caixaEst();
  est = inserir(est, 'x', 600, 400).estrutura;            // travessa do meio, na altura 400
  const m = inserir(est, 'y', 300, 200); est = m.estrutura; // montante curto: da travessa de baixo até a do meio
  const antes = rb(est, m.id);
  assert.ok(antes.y1 <= 400 && !antes.erro);
  const subiu = Estrutura.moverNoEixo(est, m.id, 'y', 600, 0, true, secaoDe).estrutura;
  const s = rb(subiu, m.id);
  assert.ok(s.y0 >= 400 && s.y1 <= 800 && !s.erro, 'subiu para o vão de cima');
  assert.strictEqual(s.x0, antes.x0); assert.strictEqual(s.z0, antes.z0); // só a altura mudou
  const desceu = rb(Estrutura.moverNoEixo(subiu, m.id, 'y', 100, 0, true, secaoDe).estrutura, m.id);
  assert.deepStrictEqual([desceu.y0, desceu.y1], [antes.y0, antes.y1]);
  // além da caixa: fica no último vão, nunca fora
  const alto = rb(Estrutura.moverNoEixo(est, m.id, 'y', 99999, 0, true, secaoDe).estrutura, m.id);
  assert.ok(alto.y1 <= 800 && !alto.erro);
});

test('estrutura: barra de profundidade anda na profundidade', () => {
  let est = caixaEst();
  const t = inserir(est, 'x', 600, 400); est = t.estrutura;
  est = Estrutura.moverNoEixo(est, t.id, 'z', 150, 0, true, secaoDe).estrutura; // travessa a 150 mm do fundo
  const p = inserir(est, 'z', 600, 400); est = p.estrutura;
  const antes = rb(est, p.id);
  assert.ok(antes.z0 >= 150 && !antes.erro, 'da travessa até a face da frente');
  const depois = rb(Estrutura.moverNoEixo(est, p.id, 'z', 50, 0, true, secaoDe).estrutura, p.id);
  assert.ok(depois.z0 >= 0 && depois.z1 <= 150 && !depois.erro, 'foi para trás da travessa');
  assert.strictEqual(depois.x0, antes.x0); assert.strictEqual(depois.y0, antes.y0);
});

test('estrutura: travessa anda na largura e na profundidade', () => {
  let est = caixaEst();
  est = inserir(est, 'y', 600, 400).estrutura;            // montante do meio, na frente
  const t = inserir(est, 'x', 300, 400); est = t.estrutura; // travessa entre o montante da esquerda e o do meio
  const antes = rb(est, t.id);
  assert.ok(antes.x1 <= 600);
  const lado = rb(Estrutura.moverNoEixo(est, t.id, 'x', 900, 0, true, secaoDe).estrutura, t.id);
  assert.ok(lado.x0 >= 600 && lado.x1 <= 1200 && !lado.erro, 'foi para o vão da direita');
  assert.strictEqual(lado.y0, antes.y0);
  const fundo = rb(Estrutura.moverNoEixo(est, t.id, 'z', 150, 0, true, secaoDe).estrutura, t.id);
  assert.strictEqual(fundo.z0 + 10, 150);
  assert.strictEqual(fundo.y0, antes.y0);
  assert.ok(!fundo.erro && fundo.z0 >= 0);
});

test('estrutura: ímã na seta da profundidade, cópia pela seta e desfazer', () => {
  let est = caixaEst();
  const t = inserir(est, 'x', 600, 400); est = t.estrutura;
  const r = Estrutura.moverNoEixo(est, t.id, 'z', 195, 10, false, secaoDe);
  assert.strictEqual((rb(r.estrutura, t.id).z0 + rb(r.estrutura, t.id).z1) / 2, 200, 'preso no meio da profundidade');
  assert.ok(r.guias.some(g => g.eixo === 'z' && g.mm === 200));
  const semIma = Estrutura.moverNoEixo(est, t.id, 'z', 195, 10, true, secaoDe);
  assert.strictEqual((rb(semIma.estrutura, t.id).z0 + rb(semIma.estrutura, t.id).z1) / 2, 195);
  // cópia no eixo: a original fica
  const c = Estrutura.copiarNoEixo(est, t.id, 'z', 100, 0, true, secaoDe);
  assert.strictEqual(c.ids.length, 1);
  assert.deepStrictEqual(rb(c.estrutura, t.id), rb(est, t.id));
  assert.strictEqual((rb(c.estrutura, c.id).z0 + rb(c.estrutura, c.id).z1) / 2, 100);
  // bloqueada não anda
  const bloq = Estrutura.bloquear(est, t.id);
  assert.deepStrictEqual(rb(Estrutura.moverNoEixo(bloq, t.id, 'z', 100, 0, true, secaoDe).estrutura, t.id), rb(bloq, t.id));
  // desfazer: o histórico de sempre volta ao estado antes do arraste
  const h = Estrutura.historico(est);
  h.aplicar(r.estrutura);
  assert.ok(h.podeDesfazer());
  assert.strictEqual(h.desfazer(), est);
});

test('estrutura: arrasto livre (Ctrl + arrastar) segue no plano de sempre', () => {
  const est = caixaEst();
  // montante da frente à esquerda (id 2: x início, z fim): o arrasto livre não muda a altura nem a profundidade
  const antes = rb(est, 2);
  const d = rb(Estrutura.mover(est, 2, 300, 650, 0, true, secaoDe).estrutura, 2);
  assert.strictEqual(d.y0, antes.y0); assert.strictEqual(d.y1, antes.y1); assert.strictEqual(d.z0, antes.z0);
  assert.strictEqual((d.x0 + d.x1) / 2, 300);
});
