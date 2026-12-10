// Montador de móveis: caixas da cena, cotas e o que o ponteiro pega (montador3d.js, partes puras).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const C = require('../js/montador3d.js');

const novo = (modelo, altura, largura) => M.novo({ altura, largura, profundidade: 450, modelo }).movel;
const com = (m, tipo, n, x, y) => { for (let i = 0; i < n; i++) m = F.adicionar(m, tipo, x, y).movel; return m; };
const portas = () => com(novo('caixote', 1200, 800), 'porta', 2, 400, 600);
const da = (caixas, id) => caixas.filter(c => c.id === id);
const frenteZ = c => c.z + c.d / 2;

test('arraste e gizmo usam o centro e o plano da peça lógica dividida', () => {
  const Gizmo = require('../js/gizmo3d');
  const id = 6;
  const partes = [
    { id, tipo: 'divisoria', selecionada: true, x: 400, y: 200, z: 200, w: 18, h: 300, d: 300 },
    { id, tipo: 'divisoria', selecionada: true, x: 400, y: 800, z: 250, w: 18, h: 300, d: 400 }
  ];
  const logica = C.caixaDaPeca(partes, id);
  assert.deepEqual([logica.x, logica.y, logica.z, logica.h, frenteZ(logica)], [400, 500, 250, 900, 450]);
  assert.deepEqual(Gizmo.pecaDoGizmo(partes, C.arrastavel, C.caixaDaPeca), logica);
  assert.equal(Gizmo.pecaDoGizmo([...partes, { ...partes[0], id: 7 }], C.arrastavel, C.caixaDaPeca), null);
});

test('na vista de frente, arrastar a metade superior desloca o centro lógico da divisória', () => {
  const divisoria = M.inserir(novo('caixote', 1200, 800), 'divisoria', 400, 600);
  const prateleira = M.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encontro = M.encontros(prateleira.movel).find(e => e.a === divisoria.id && e.b === prateleira.id);
  const encaixado = M.encaixar(prateleira.movel, encontro.chave, { tipo: 'b', folga: 2 });
  const altura = M.editar(encaixado.movel, divisoria.id, 'altura', 1000);
  const alta = M.inserir(altura.movel, 'prateleira', 600, 1050);
  const caixas = C.caixasDaCena(alta.movel, {});
  const ponto = { x: 400, y: 814.5 };
  const parte = C.pegar(caixas, ponto.x, ponto.y, 0);
  assert.equal(parte.id, divisoria.id);
  assert.equal(parte.y, ponto.y);
  const { dx, dy } = C.desvioDoArraste(caixas, parte.id, ponto);
  const alvo = { x: ponto.x + 200 + dx, y: ponto.y + 220 + dy };
  assert.deepEqual(alvo, { x: 600, y: 738 });
  const movida = M.mover(alta.movel, divisoria.id, alvo.x, alvo.y, 0, true);
  const partes = M.resolver(movida.movel).blocos.filter(b => b.id === divisoria.id);
  assert.deepEqual(partes.map(b => [b.x0, b.y0, b.y1]), [[591, 18, 589], [591, 611, 1018]]);
});

test('bloqueada: o ponteiro não a acerta; passa para a peça de trás ou para o vazio', () => {
  const fundo = { id: 1, tipo: 'fundo', x: 400, y: 600, z: 0, w: 800, h: 1200, d: 4 };
  const frente = { id: 2, tipo: 'prateleira', x: 400, y: 600, z: 200, w: 100, h: 100, d: 20, bloqueada: true };
  assert.equal(C.pegar([fundo, frente], 400, 600, 5).id, 1);
  assert.equal(C.pegar([frente], 400, 600, 5), null);
});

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
test('peça selecionada marcada sem trocar a cor; rodapé abaixo de zero; frente com erro aparece marcada', () => {
  const m = { ...portas(), rodape: { altura: 100, recuo: 50 } };
  const c = C.caixasDaCena(m, { selecionado: 1 });
  assert.equal(da(c, 1)[0].selecionada, true);
  assert.equal(da(c, 2)[0].selecionada, undefined);
  assert.equal(da(c, 1)[0].cor, da(C.caixasDaCena(m, {}), 1)[0].cor);
  const r = da(c, 'rodape')[0];
  assert.equal(r.y + r.h / 2, 0);
  m.frentes[0].fixo = 5000;
  assert.deepEqual(da(C.caixasDaCena(m, {}), m.frentes[0].id).map(x => x.tipo), ['erro']);
});
test('cotas: altura antes da largura, do móvel e de cada frente', () => {
  assert.deepEqual(C.cotas(portas()).map(c => c.texto), ['A 1200', 'L 800', 'H= 1190 mm', 'L= 394 mm', 'H= 1190 mm', 'L= 394 mm']);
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

test('ponteiro: tamponamento e rodapé também são pegos; a lateral ganha quando o tamponamento só entra pela folga', () => {
  const m = { ...novo('tamponado', 700, 1000), rodape: { altura: 100, recuo: 50 } };
  const caixas = C.caixasDaCena(m, {});
  assert.equal(C.pegar(caixas, 9, 350, 8).id, 'tamp-esquerdo');
  assert.equal(C.pegar(caixas, 500, -50, 8).id, 'rodape');
  const lateral = M.resolver(m).blocos.find(b => b.tipo === 'lateral' && b.x0 === 18);
  assert.equal(C.pegar(caixas, 21, 350, 8).id, lateral.id);
});
test('área livre: o móvel fica centrado no espaço que sobra do cartão', () => {
  const caixas = C.caixasDaCena(portas(), {});
  const cheio = C.enquadrar(caixas, 2), q = C.enquadrar(caixas, 2, { esq: 0, dir: 0.4, cima: 0, baixo: 0 });
  const meio = r => (r.x0 + r.x1) / 2, larg = r => r.x1 - r.x0;
  assert.ok(Math.abs((q.x0 + larg(q) * 0.3) - meio(cheio)) < 1e-6);
  assert.ok(Math.abs(larg(q) / (q.y1 - q.y0) - 2) < 1e-6);
});
test('ocupado: cartão ao lado conta à direita, folha embaixo conta embaixo, nunca passa de 0,6', () => {
  const q = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500 };
  const lado = { left: 660, top: 60, width: 320, height: 400, right: 980, bottom: 460 };
  assert.deepEqual(C.ocupado(q, lado, { cima: 50, baixo: 0 }), { esq: 0, dir: 0.34, cima: 0.1, baixo: 0 });
  const folha = { left: 0, top: 250, width: 1000, height: 250, right: 1000, bottom: 500 };
  const f = C.ocupado(q, folha, { cima: 100, baixo: 0 });
  assert.equal(f.dir, 0);
  assert.ok(f.cima + f.baixo <= 0.6 + 1e-9);
  assert.deepEqual(C.ocupado(q, null, { cima: 0, baixo: 0 }), { esq: 0, dir: 0, cima: 0, baixo: 0 });
});
test('zoom em volta do centro, com limites; âncora acima da peça, presa na tela', () => {
  assert.deepEqual(C.ampliar({ x0: 0, x1: 100, y0: 0, y1: 200 }, 2), { x0: 25, x1: 75, y0: 50, y1: 150 });
  assert.deepEqual([C.limitarZoom(9), C.limitarZoom(0.01)], [4, 0.4]);
  assert.deepEqual(C.ancora([{ x: 100, y: 300 }, { x: 200, y: 120 }], 800, 600), { x: 150, y: 120 });
  assert.deepEqual(C.ancora([{ x: -50, y: 2 }], 800, 600), { x: 8, y: 56 });
  assert.equal(C.ancora([], 800, 600), null);
});
test('folha embaixo já cobre o resumo: não soma os dois', () => {
  const q = { left: 0, top: 0, width: 400, height: 600, right: 400, bottom: 600 };
  const folha = { left: 0, top: 300, width: 400, height: 300, right: 400, bottom: 600 };
  assert.equal(C.ocupado(q, folha, { cima: 0, baixo: 60 }).baixo, 0.5);
});
test('roda do mouse: o zoom é proporcional ao giro, no máximo um passo por evento', () => {
  assert.ok(Math.abs(C.fatorDaRoda(-100) - 1.25) < 1e-9);
  assert.ok(Math.abs(C.fatorDaRoda(500) - 0.8) < 1e-9);
  assert.ok(C.fatorDaRoda(-10) < 1.03);
});

test('arraste: abaixo do limiar não é arraste; no toque o limiar é maior (cabe o toque longo)', () => {
  const a = { x: 100, y: 100, andou: false };
  assert.equal(C.passoDoArraste(a, { clientX: 102, clientY: 101 }), false);
  assert.equal(C.passoDoArraste({ x: 100, y: 100, andou: false, folga: 10 }, { clientX: 108, clientY: 100 }), false);
  assert.equal(C.passoDoArraste(a, { clientX: 108, clientY: 100 }), true);
  assert.equal(C.passoDoArraste(a, { clientX: 100, clientY: 100 }), true, 'depois de andar, voltar perto continua arraste');
});
test('cópia: Shift + arrastar copia; com Ctrl (ou Cmd) junto, todas; Ctrl sozinho não copia mais', () => {
  for (const [tecla, modo] of [[{}, null], [{ ctrlKey: true }, null], [{ metaKey: true }, null], [{ shiftKey: true }, 'uma'], [{ ctrlKey: true, shiftKey: true }, 'todas'], [{ metaKey: true, shiftKey: true }, 'todas'], [{ shiftKey: true, altKey: true }, null]]) {
    assert.equal(C.modoDeCopia(tecla), modo, JSON.stringify(tecla));
  }
});
test('ponteiro na vista 3D: raio contra o plano da face da peça; de perfil ou para trás não há ponto', () => {
  assert.deepEqual(C.noPlano({ x: 0, y: 0, z: 1000 }, { x: 0.6, y: 0, z: -0.8 }, 200), { x: 600, y: 0 });
  assert.equal(C.noPlano({ x: 0, y: 0, z: 1000 }, { x: 0.99, y: 0, z: -0.1 }, 200), null, 'quase paralelo: a peça não salta');
  assert.equal(C.noPlano({ x: 0, y: 0, z: 1000 }, { x: 0, y: 0, z: 1 }, 200), null, 'plano atrás de quem olha');
});
test('deslocar a vista de frente: o desenho acompanha o ponteiro', () => {
  assert.deepEqual(C.deslocarQuadro({ x0: 0, x1: 100, y0: 0, y1: 200 }, { x: 10, y: 5 }, 2), { x0: -20, x1: 80, y0: 10, y1: 210 });
});
test('fantasma da cópia: caixas semitransparentes a mais, que não se pegam; o móvel fica como estava', () => {
  const m = M.inserir(novo('caixote', 1200, 800), 'prateleira', 400, 600).movel;
  const r = M.copiarArrastando(m, 6, false, 400, 900, 10, true);
  const sem = C.caixasDaCena(m, {}), com = C.caixasDaCena(m, { fantasmas: r.fantasmas });
  assert.deepEqual(com.slice(0, sem.length), sem);
  const f = com.slice(sem.length);
  assert.equal(f.length, 1);
  assert.ok(f[0].fantasma && f[0].opacidade > 0 && f[0].opacidade < 1 && !f[0].selecionada);
  assert.equal(C.pegar(com, 400, f[0].y, 2).tipo, 'fundo');
});

test('as duas caixas com corte de 45° geram formas com a mesma face inclinada', () => {
  const m = novo('caixote', 1200, 800);
  const r = M.encaixar(m, '1|3|x', { tipo: '45', folga: 0 });
  assert.ok(r.ok, r.erro);
  const caixas = C.caixasDaCena(r.movel);
  const [lateral, tampo] = [1, 3].map(id => caixas.find(c => c.id === id));
  for (const caixa of [lateral, tampo]) {
    assert.ok(caixa.forma);
    const pontos = C.arestasDaForma(caixa.forma);
    const face = new Set();
    for (let i = 0; i < pontos.length; i += 3) {
      const x = caixa.x + pontos[i], y = caixa.y + pontos[i + 1], z = caixa.z + pontos[i + 2];
      if (y === 1200 - x && x <= 18) face.add(`${x},${y},${z}`);
    }
    assert.deepEqual([...face].sort(), ['0,1200,0', '0,1200,450', '18,1182,0', '18,1182,450']);
  }
  assert.equal(caixas.find(c => c.id === 2).forma, undefined);
});

test('o tampo recuado deixa os 100 mm dianteiros da lateral com espessura inteira', () => {
  const recuado = M.editar(novo('caixote', 1200, 800), 3, 'recuoFrente', 100);
  assert.ok(recuado.ok);
  const r = M.encaixar(recuado.movel, '1|3|x', { tipo: '45', folga: 0 });
  assert.ok(r.ok, r.erro);
  const caixas = C.caixasDaCena(r.movel);
  // a peça pode vir em fatias (chanfro só onde o tampo encontra a lateral): junta os cantos de todas
  const cantosDoTopo = id => {
    const cantos = new Set();
    for (const c of caixas.filter(caixa => caixa.id === id)) {
      const arestas = C.arestasDaForma(c.forma || { vertices: [0, 1, 2, 3, 4, 5, 6, 7].map(i => [
        (i & 1 ? 1 : -1) * c.w / 2, (i & 2 ? 1 : -1) * c.h / 2, (i & 4 ? 1 : -1) * c.d / 2]) });
      for (let i = 0; i < arestas.length; i += 3) {
        const x = c.x + arestas[i], y = c.y + arestas[i + 1], z = c.z + arestas[i + 2];
        if (x === 18 && y >= 1182) cantos.add(`${y},${z}`);
      }
    }
    return [...cantos].sort();
  };
  assert.deepEqual(cantosDoTopo(1), ['1182,0', '1182,350', '1200,350', '1200,450']);
  assert.deepEqual(cantosDoTopo(3), ['1182,0', '1182,350']);
});

test('Empurrar/Puxar: a face mais perto do ponto; na Frente só as bordas; placa sobre a face', () => {
  const k = { id: 6, tipo: 'prateleira', x: 490, y: 500, z: 250, w: 944, h: 18, d: 480 };
  assert.equal(C.faceDoPonto(k, { x: 300, y: 509, z: 300 }), 'y1');
  assert.equal(C.faceDoPonto(k, { x: 300, y: 500, z: 490 }), 'z1');
  assert.equal(C.faceDoPonto(k, { x: 960, y: 500, z: 250 }, ['x', 'y']), 'x1');
  assert.equal(C.faceDoPonto(k, { x: 490, y: 495, z: 490 }, ['x', 'y']), 'y0');
  assert.equal(C.coordDaFace(k, 'x0'), 18);
  assert.equal(C.coordDaFace(k, 'z1'), 490);
  assert.deepEqual(C.placaDaFace(k, 'x1', 2), { x: 962, y: 500, z: 250, w: 2, h: 18, d: 480 });
  // a distância conta em proporção ao tamanho: a 21 mm da ponta de uma prateleira de 18 mm, vale a ponta
  assert.equal(C.faceDoPonto(k, { x: 941, y: 500, z: 250 }, ['x', 'y']), 'x1');
  assert.equal(C.faceDoPonto(k, { x: 490, y: 508, z: 250 }, ['x', 'y']), 'y1');
  // na vista plana a placa vai para dentro da peça, com espessura que se veja
  assert.deepEqual(C.placaDaFace(k, 'x1', 10, true), { x: 957, y: 500, z: 250, w: 10, h: 18, d: 480 });
  assert.deepEqual(C.placaDaFace(k, 'y0', 4, true), { x: 490, y: 493, z: 250, w: 944, h: 4, d: 480 });
});

test('Empurrar/Puxar: só peças do móvel se puxam (não a bloqueada, o fantasma, a frente nem o rodapé)', () => {
  const k = { id: 6, tipo: 'prateleira', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 };
  assert.equal(C.puxavel(k), true);
  assert.equal(C.puxavel({ ...k, bloqueada: true }), false);
  assert.equal(C.puxavel({ ...k, fantasma: true }), false);
  assert.equal(C.puxavel({ ...k, tipo: 'frente' }), false);
  assert.equal(C.puxavel({ ...k, id: 'rodape', tipo: 'rodape' }), false);
  assert.equal(C.puxavel(null), false);
});

test('Empurrar/Puxar: com a cena real, a ponta direita da prateleira está na coordenada da face', () => {
  const m = M.inserir(novo('caixote', 1000, 980), 'prateleira', 490, 500).movel;
  const id = m.pecas.find(p => p.tipo === 'prateleira').id;
  const k = C.caixaDaPeca(C.caixasDaCena(m, {}), id);
  assert.equal(C.faceDoPonto(k, { x: k.x + k.w / 2 - 1, y: k.y, z: k.z }, ['x', 'y']), 'x1');
  assert.equal(C.coordDaFace(k, 'x1'), 962);
});
