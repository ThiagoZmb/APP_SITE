const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/ambiente_motor.js');
const { exemplo } = require('./apoio/ambienteExemplo.js');

const monta = (op, a = exemplo()) => M.montar(a, { tipo: 'divisoria', vao: { altura: 2400, largura: 1800 }, base: 0, ...op });
const peca = (r, id) => r.pecas.find(p => p.id === id);
const faixa = (p, eixo) => { const d = { x: 'w', y: 'h', z: 'd' }[eixo]; return [p[eixo] - p[d] / 2, p[eixo] + p[d] / 2]; };
const cama = r => r.pecas.filter(p => p.movelId === 'cama1');
const limitesDe = ps => [Math.min(...ps.map(p => faixa(p, 'x')[0])), Math.max(...ps.map(p => faixa(p, 'x')[1]))];

test('vão igual ao de referência: caixas como no arquivo', () => {
  const r = monta({});
  assert.deepEqual(faixa(peca(r, 'div-esq'), 'x'), [-2500, -900]);
  assert.deepEqual(faixa(peca(r, 'verga'), 'y'), [2400, 2700]);
  assert.deepEqual(faixa(peca(r, 'lat-dir'), 'x'), [2500, 2620]);
  const piso = peca(r, 'piso');
  assert.equal(piso.forma, 'plano'); assert.equal(piso.normal, '+y'); assert.equal(piso.h, 0); assert.equal(piso.papel, 'piso');
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.medidas, { teto: 2700, largura: 5000, frente: 3000, fundo: 3000 });
});

test('vão mais largo: paredes e piso esticam, móvel só se desloca', () => {
  const r = monta({ vao: { altura: 2400, largura: 2400 } });
  assert.equal(faixa(peca(r, 'div-esq'), 'x')[1], -1200);
  assert.equal(faixa(peca(r, 'div-dir'), 'x')[0], 1200);
  assert.deepEqual(faixa(peca(r, 'piso'), 'x'), [-2800, 2800]);
  const antes = limitesDe(cama(monta({}))), depois = limitesDe(cama(r));
  assert.deepEqual(depois, [antes[0] - 300, antes[1] - 300]);
});

test('vão mais baixo: a verga desce e o teto continua o de referência menos a diferença', () => {
  const r = monta({ vao: { altura: 2100, largura: 1800 } });
  assert.equal(faixa(peca(r, 'verga'), 'y')[0], 2100);
  assert.equal(faixa(peca(r, 'verga'), 'y')[1], 2400);
  assert.equal(r.medidas.teto, 2400);
});

test('vãos extremos: nada invertido e nenhuma parede dentro do vão', () => {
  for (const largura of [400, 6000]) for (const altura of [1000, 3200]) {
    const r = monta({ vao: { altura, largura } });
    for (const p of r.pecas) {
      assert.ok([p.x, p.y, p.z].every(Number.isFinite), p.id);
      if (p.forma !== 'plano') assert.ok(p.w > 0 && p.h > 0 && p.d > 0, `${p.id} ${largura}x${altura}`);
      if (p.papel === 'parede' && Math.abs(p.z) <= 60) {
        const [x1, x2] = faixa(p, 'x'), [y1] = faixa(p, 'y');
        assert.ok(x2 <= -largura / 2 + 1 || x1 >= largura / 2 - 1 || y1 >= altura - 1, `${p.id} invade ${largura}x${altura}`);
      }
    }
  }
});

test('móvel que entra na passagem some, com aviso', () => {
  const a = exemplo();
  a.moveis.push({ id: 'criado1', tipo: 'criado', tamanho: 'unico', x: 1000, y: 0, z: -300, giro: 0 });
  const r = monta({ vao: { altura: 2400, largura: 4000 } }, a);
  assert.equal(r.pecas.some(p => p.movelId === 'criado1'), false);
  const m = r.moveis.find(x => x.id === 'criado1');
  assert.equal(m.visivel, false); assert.equal(m.coube, false);
  assert.match(r.avisos.join(' '), /^Não coube: Criado-mudo/);
});

test('móvel que atravessaria uma parede some', () => {
  const a = exemplo();
  a.moveis[0].x = -2500;
  assert.equal(monta({}, a).moveis[0].coube, false);
});

test('largura digitada é a final e o móvel encostado acompanha', () => {
  const r = monta({ medidas: { largura: 7000 } });
  assert.equal(faixa(peca(r, 'lat-esq'), 'x')[1], -3500);
  assert.equal(faixa(peca(r, 'lat-dir'), 'x')[0], 3500);
  assert.equal(r.medidas.largura, 7000);
  assert.equal(limitesDe(cama(r))[0], -3475);
  const largo = monta({ vao: { altura: 2400, largura: 2400 }, medidas: { largura: 7000 } });
  assert.equal(faixa(peca(largo, 'lat-esq'), 'x')[1], -3500);
});

test('profundidades e teto digitados; teto nunca abaixo do vão', () => {
  const r = monta({ medidas: { frente: 4000, fundo: 2900, teto: 3000 } });
  assert.deepEqual(faixa(peca(r, 'piso'), 'z'), [-2900, 4000]);
  assert.equal(faixa(peca(r, 'lat-esq'), 'y')[1], 3000);
  assert.equal(r.medidas.teto, 3000);
  assert.equal(monta({ medidas: { teto: 1000 } }).medidas.teto, 2400);
});

test('encaixe girado no arquivo dá as mesmas peças locais', () => {
  const a = exemplo(), giro = (x, z) => [z, -x]; // 90 graus
  a.estrutura = a.estrutura.map(p => {
    const [ax, az] = giro(p.x1, p.z1), [bx, bz] = giro(p.x2, p.z2);
    return { ...p, x1: Math.min(ax, bx), x2: Math.max(ax, bx), z1: Math.min(az, bz), z2: Math.max(az, bz) };
  });
  a.moveis = a.moveis.map(m => { const [x, z] = giro(m.x, m.z); return { ...m, x, z, giro: (m.giro + 90) % 360 }; });
  a.encaixes[0].giro = 90;
  const norm = r => r.pecas.map(p => [p.id, ...['x', 'y', 'z', 'w', 'h', 'd'].map(k => Math.round(p[k]) || 0)]);
  assert.deepEqual(norm(monta({}, a)), norm(monta({})));
});

test('piso trocado, móvel desligado, forro de uma face e tipo inexistente', () => {
  const a = exemplo();
  a.estrutura.push({ id: 'forro', classe: 'forro', material: 'gesso', x1: -2500, x2: 2500, y1: 2700, y2: 2700, z1: -3000, z2: 3000 });
  const r = monta({ piso: 'piso-deck', ocultos: ['cama1'] }, a);
  assert.equal(peca(r, 'piso').material, 'piso-deck');
  assert.equal(cama(r).length, 0); assert.deepEqual(r.avisos, []);
  assert.equal(r.moveis[0].visivel, false); assert.equal(r.moveis[0].coube, true);
  assert.deepEqual([peca(r, 'forro').forma, peca(r, 'forro').normal], ['plano', '-y']);
  assert.deepEqual(M.tiposDe(a), ['divisoria']);
  assert.equal(M.montar(a, { tipo: 'armario', vao: { altura: 2000, largura: 900 } }), null);
});

test('câmera e passeio acompanham o vão', () => {
  const r = monta({ vao: { altura: 2400, largura: 4000 } });
  assert.ok(r.camera.distancia >= 5600);
  assert.equal(r.camera.mira, 1200);
  assert.equal(r.passeio.z, 2000);
});

test('referência baixa (2100): móvel alto de chão fica no piso; só a luminária e o que está acima do vão acompanham', () => {
  const a = exemplo();
  Object.assign(a.encaixes[0], { altura: 2100 });
  a.moveis = [{ id: 'roupa', tipo: 'guarda-roupa', tamanho: 'p', x: -2200, y: 0, z: -1500, giro: 90 },
    { id: 'luz', tipo: 'luminaria', tamanho: 'pendente', x: 0, y: 2080, z: 2000, giro: 0 }];
  for (const altura of [1800, 2700]) {
    const r = M.montar(a, { tipo: 'divisoria', vao: { altura, largura: 1800 } });
    const base = id => Math.min(...r.pecas.filter(p => p.movelId === id).map(p => faixa(p, 'y')[0]));
    assert.equal(Math.round(base('roupa')), 0, String(altura));
    const luzRef = Math.min(...M.montar(a, { tipo: 'divisoria', vao: { altura: 2100, largura: 1800 } }).pecas.filter(p => p.movelId === 'luz').map(p => faixa(p, 'y')[0]));
    assert.equal(Math.round(base('luz') - luzRef), altura - 2100);
  }
});

test('cômodo encolhido: o passeio começa dentro dele', () => {
  const P = require('../calculo/ambiente_passeio.js');
  for (const medidas of [{ frente: 600, fundo: 600 }, { largura: 2000, frente: 900 }]) {
    const r = monta({ medidas });
    const p = P.partida(r.passeio, P.obstaculos(r.pecas, []));
    assert.ok(p.z > 0 && p.z < r.medidas.frente, `z ${p.z} de ${r.medidas.frente}`);
    assert.ok(Math.abs(p.x) < r.medidas.largura / 2, `x ${p.x}`);
  }
});

test('móvel e passeio bem no meio do vão continuam no meio quando o vão muda', () => {
  const a = exemplo();
  a.moveis = [{ id: 'mesa', tipo: 'mesa', tamanho: 'redonda', x: 0, y: 0, z: 2000, giro: 0 }];
  a.encaixes[0].passeio = { x: 0, z: 2800, olharX: 0, olharZ: 0 };
  for (const largura of [1200, 3000]) {
    const r = monta({ vao: { altura: 2400, largura } }, a);
    const [x1, x2] = limitesDe(r.pecas.filter(p => p.movelId === 'mesa'));
    assert.equal(Math.round(x1 + x2) + 0, 0, String(largura));
    assert.deepEqual([r.passeio.x, r.passeio.olharX], [0, 0], String(largura));
  }
});
