// 3D no quadro do orçamento: contas puras do arraste.
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/porta3d_regras.js');

const base = { altura: 1000, largura: 400, referenciaInvertida: false };

test('furo: no giro a medida sai do topo ou, invertida, da base, em mm inteiros', () => {
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 899.6, lado: 'Esquerda' }), 100);
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 100, lado: 'Direita', referenciaInvertida: true }), 100);
});

test('furo: na basculante a medida corre na largura, da esquerda', () => {
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 120.4, y: 980, lado: 'Topo' }), 120);
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 999, y: 10, lado: 'Base' }), 399);
});

test('furo: nunca sai da folha', () => {
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: 5000, lado: 'Esquerda' }), 1);
  assert.strictEqual(R.medidaDoFuro({ ...base, x: 20, y: -50, lado: 'Esquerda' }), 999);
});

test('mover furo troca só aquele e recusa cair em cima de outro', () => {
  assert.deepStrictEqual(R.moverFuro([100, 900], 0, 150), [150, 900]);
  assert.strictEqual(R.moverFuro([100, 900], 0, 900), null);
  assert.strictEqual(R.moverFuro([100, 900], 5, 150), null);
});

test('toque curto é menos de 6 px; a partir disso é arraste', () => {
  assert.strictEqual(R.foiToque(3, 4), true);
  assert.strictEqual(R.foiToque(6, 0), false);
});

test('enquadramento: junta a porta fechada com a posição atual (folha aberta não sai do quadro)', () => {
  const fechado = { min: { x: -500, y: 0, z: -20 }, max: { x: 500, y: 450, z: 20 } };
  const l = R.unirLimites(fechado, { min: { x: -500, y: 400, z: -20 }, max: { x: 500, y: 480, z: 450 } });
  assert.deepStrictEqual(l.tamanho, { x: 1000, y: 480, z: 470 });
  assert.deepStrictEqual(l.centro, { x: 0, y: 240, z: 215 });
});

test('posição laranja nunca fica fina demais para ver e tocar numa montagem grande', () => {
  assert.strictEqual(R.ladoMinimoFantasma(400, 500), 14);
  assert.strictEqual(R.ladoMinimoFantasma(7200, 2100), 130);
});

// ----- entrega 2: puxador em posição livre e cotas até os limites da porta -----
const D3p = require('../js/desenho3d.js');

test('retângulo do puxador com distância: lateral conta do topo, topo/base da esquerda, e nunca sai da folha', () => {
  assert.deepStrictEqual(D3p.retanguloPuxador('LATERAL DIREITA SUPERIOR', 400, 1000, 10, 0, 200, 250), [390, 250, 10, 200]);
  assert.strictEqual(D3p.retanguloPuxador('LATERAL DIREITA SUPERIOR', 400, 1000, 10, 0, 200, 5000)[1], 800);
  assert.strictEqual(D3p.retanguloPuxador('TOPO CENTRO', 600, 1000, 10, 0, 200, 70)[0], 70);
  assert.deepStrictEqual(D3p.retanguloPuxador('LATERAL DIREITA CENTRO', 400, 1000, 10, 0, 200, null), [390, 400, 10, 200]);
  assert.deepStrictEqual(D3p.retanguloPuxador('LATERAL DIREITA TOTAL', 400, 1000, 10, 0, 200, 250), [390, 0, 10, 1000]);
});

test('na cena a distância move o puxador; com puxadorReal o comprimento é o verdadeiro (as cotas batem com o desenho)', () => {
  const geo = extra => ({ altura: 2000, largura: 400, folhas: [{ largura: 400, posicoes: ['Lateral Direita Superior'], distancias: [300] }],
    puxador: { tem: true, tipo: 'sobreposto', tamanho: 150 }, ...extra });
  const pux = g => D3p.montarCaixas(g).caixas.find(c => c.tipo === 'puxador');
  const real = pux(geo({ puxadorReal: true }));
  assert.strictEqual(real.h, 150);
  assert.strictEqual(real.y, 2000 - 300 - 75);
  const g = geo({ puxadorReal: true }); delete g.folhas[0].distancias;
  assert.strictEqual(pux(g).y, 2000 - 75, 'sem distância fica no superior');
});

test('distância padrão de cada nome e encaixe a até 15 mm', () => {
  assert.strictEqual(R.distanciaPadrao('Lateral Direita Superior', 1000, 200), 0);
  assert.strictEqual(R.distanciaPadrao('Lateral Direita Centro', 1000, 200), 400);
  assert.strictEqual(R.distanciaPadrao('Lateral Direita Inferior', 1000, 200), 800);
  assert.strictEqual(R.distanciaPadrao('Topo Esquerda', 600, 200), 0);
  assert.strictEqual(R.distanciaPadrao('Base Direita', 600, 200), 400);
  assert.deepStrictEqual(R.posicaoDaDistancia('Lateral Direita Centro', 12, 1000, 200), { nome: 'Lateral Direita Superior', distancia: null });
  assert.deepStrictEqual(R.posicaoDaDistancia('Lateral Direita Centro', 250, 1000, 200), { nome: 'Lateral Direita Superior', distancia: 250 });
  assert.deepStrictEqual(R.posicaoDaDistancia('Topo Esquerda', 300, 1000, 200), { nome: 'Topo Centro', distancia: 300 });
  assert.deepStrictEqual(R.posicaoDaDistancia('LATERAL ESQUERDA SUPERIOR', 790.4, 1000, 200), { nome: 'Lateral Esquerda Inferior', distancia: null });
  assert.deepStrictEqual(R.posicaoDaDistancia('Lateral Direita Superior', -30, 1000, 200), { nome: 'Lateral Direita Superior', distancia: null });
});

test('dois puxadores na mesma folha nunca ficam com o mesmo nome', () => {
  const r = R.posicaoDaDistancia('Lateral Direita Superior', 5, 2000, 200, ['LATERAL DIREITA SUPERIOR']);
  assert.notStrictEqual(r.nome, 'Lateral Direita Superior');
  assert.strictEqual(r.distancia, 5);
});

test('distância que não cabe é ajustada', () => {
  assert.deepStrictEqual(R.caberDistancia(700, 600, 200), { distancia: 400, ajustada: true });
  assert.deepStrictEqual(R.caberDistancia(100, 600, 200), { distancia: 100, ajustada: false });
});

test('cotas: do limite da porta até o puxador, dos dois lados', () => {
  assert.deepStrictEqual(R.cotasDoPuxador({ nome: 'Lateral Direita Superior', distancia: 250, lado: 1000, comp: 200 }), { deitado: false, inicio: 250, antes: 250, depois: 550 });
  assert.deepStrictEqual(R.cotasDoPuxador({ nome: 'Topo Centro', distancia: null, lado: 600, comp: 200 }), { deitado: true, inicio: 200, antes: 200, depois: 200 });
});

test('digitar numa cota posiciona o puxador por aquele lado, sem sair da porta', () => {
  assert.strictEqual(R.inicioDaCota('antes', 120, 1000, 200), 120);
  assert.strictEqual(R.inicioDaCota('depois', 100, 1000, 200), 700);
  assert.strictEqual(R.inicioDaCota('depois', 5000, 1000, 200), 0);
});

test('arrastar: o lado só muda para um permitido e claramente mais perto', () => {
  const todas = ['Lateral Esquerda Superior', 'Lateral Direita Superior', 'Topo Centro', 'Base Centro'];
  const base = { largura: 600, altura: 1000, permitidas: todas, atual: 'Lateral Direita Superior' };
  assert.strictEqual(R.ladoMaisProximo({ ...base, x: 590, y: 500 }), 'Lateral Direita');
  assert.strictEqual(R.ladoMaisProximo({ ...base, x: 10, y: 500 }), 'Lateral Esquerda');
  assert.strictEqual(R.ladoMaisProximo({ ...base, x: 590, y: 998 }), 'Lateral Direita', 'junto ao canto não pula');
  assert.strictEqual(R.ladoMaisProximo({ ...base, x: 300, y: 990 }), 'Topo');
  assert.strictEqual(R.ladoMaisProximo({ ...base, x: 10, y: 500, permitidas: ['Lateral Direita Superior'] }), 'Lateral Direita', 'lado bloqueado nunca sai');
});

test('digitar o valor exato não encaixa: só vira posição padrão quando é igual a ela', () => {
  assert.deepStrictEqual(R.posicaoDaDistancia('Lateral Direita Superior', 12, 1000, 200, [], 0), { nome: 'Lateral Direita Superior', distancia: 12 });
  assert.deepStrictEqual(R.posicaoDaDistancia('Lateral Direita Superior', 400, 1000, 200, [], 0), { nome: 'Lateral Direita Centro', distancia: null });
});

test('arraste: o puxador segue o ponteiro sem saltar e troca de lado pelo meio dele', () => {
  const base = { largura: 600, altura: 1000, comp: 200, nome: 'Lateral Direita Superior', agarrado: 50, ocupados: [],
    permitidas: ['Lateral Direita Superior', 'Topo Centro'] };
  assert.deepStrictEqual(R.alvoDoArraste({ ...base, x: 590, y: 700 }), { nome: 'Lateral Direita Superior', distancia: 250, agarrado: 50 });
  assert.deepStrictEqual(R.alvoDoArraste({ ...base, x: 300, y: 995 }), { nome: 'Topo Centro', distancia: null, agarrado: 100 });
  assert.strictEqual(R.alvoDoArraste({ ...base, comp: 700, x: 300, y: 995 }).nome.startsWith('Lateral'), true, 'não vai para um lado onde não cabe');
});

test('linhas de cota: do topo ao puxador e do puxador à base, com um rótulo em cada trecho', () => {
  const c = R.linhasDeCota({ nome: 'Lateral Direita Superior', largura: 600, altura: 1000, inicio: 250, comp: 200 });
  assert.deepStrictEqual(c.rotulos.map(r => [r.qual, r.mm]), [['antes', 250], ['depois', 550]]);
  assert.deepStrictEqual(c.rotulos.map(r => r.y), [875, 275]);
  assert.ok(c.rotulos.every(r => r.x > 0 && r.x < 300), 'por dentro da porta, do lado do puxador');
  assert.ok(c.segmentos.some(([x1, y1, x2, y2]) => x1 === x2 && y1 === 1000 && y2 === 750));
  assert.ok(c.segmentos.some(([x1, y1, x2, y2]) => x1 === x2 && y1 === 550 && y2 === 0));
  const t = R.linhasDeCota({ nome: 'Base Centro', largura: 600, altura: 1000, inicio: 100, comp: 200 });
  assert.deepStrictEqual(t.rotulos.map(r => [r.qual, r.x, r.mm]), [['antes', -250, 100], ['depois', 150, 300]]);
  assert.ok(t.rotulos.every(r => r.y > 0 && r.y < 500));
});

test('formulário: mover o puxador troca o nome e guarda a distância; no par a outra folha espelha', () => {
  const espelhar = (nome, d) => ({ nome: nome.replace(/Direita|Esquerda/, m => (m === 'Direita' ? 'Esquerda' : 'Direita')), distancia: d });
  const r = R.moverPuxador({ posicoes: ['Lateral Direita Superior', 'Lateral Esquerda Superior'], mapas: [], folha: 0, k: 0,
    nome: 'Lateral Direita Centro', distancia: 300, pares: true, espelhar });
  assert.deepStrictEqual(r.posicoes, ['Lateral Direita Centro', 'Lateral Esquerda Centro']);
  assert.deepStrictEqual(R.distanciasAlinhadas(r.posicoes, r.mapas), [[300], [300]]);
  const s = R.moverPuxador({ posicoes: r.posicoes, mapas: r.mapas, folha: 1, k: 0, nome: 'Lateral Esquerda Inferior', distancia: null, pares: false, espelhar });
  assert.deepStrictEqual(R.distanciasAlinhadas(s.posicoes, s.mapas), [[300], [null]]);
  assert.strictEqual(R.temDistancia(R.distanciasAlinhadas(['Lateral Direita Centro'], [])), false);
});

test('formulário: correr com dois puxadores na folha, cada um com a sua distância, e a ida e volta do item', () => {
  const posicoes = ['LATERAL ESQUERDA SUPERIOR, LATERAL DIREITA CENTRO'];
  const mapas = R.mapasDeAlinhadas(posicoes, [[120, null]]);
  assert.deepStrictEqual(R.distanciasAlinhadas(posicoes, mapas), [[120, null]]);
  const r = R.moverPuxador({ posicoes, mapas, folha: 0, k: 1, nome: 'Lateral Direita Superior', distancia: 90, pares: false });
  assert.strictEqual(r.posicoes[0], 'LATERAL ESQUERDA SUPERIOR, Lateral Direita Superior');
  assert.deepStrictEqual(R.distanciasAlinhadas(r.posicoes, r.mapas), [[120, 90]]);
});

test('porta menor depois da distância: ajusta para caber, avisa, e tira a de puxador que virou total', () => {
  const posicoes = ['Lateral Direita Superior', 'Lateral Direita Superior', 'Lateral Direita Superior'];
  const mapas = R.mapasDeAlinhadas(posicoes, [[700], [50], [100]]);
  const r = R.ajustarMapas(posicoes, mapas, f => (f === 2 ? null : { lado: 400, comp: 200 }));
  assert.deepStrictEqual(R.distanciasAlinhadas(posicoes, r.mapas), [[200], [50], [null]]);
  assert.strictEqual(r.ajustada, 200);
  const semMedida = R.ajustarMapas(posicoes, mapas, () => undefined);
  assert.deepStrictEqual(R.distanciasAlinhadas(posicoes, semMedida.mapas), [[700], [50], [100]], 'sem medidas ainda, nada muda');
  assert.strictEqual(semMedida.ajustada, null);
});
