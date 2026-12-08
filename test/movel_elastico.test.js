// Montador de móveis: medidas elásticas (a caixa segue o contorno das peças; calculo/movel.js).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');

const caixa = (a = 1200, l = 800) => M.novo({ altura: a, largura: l, profundidade: 450, modelo: 'caixote' }).movel;
const bloco = (m, id) => M.resolver(m).blocos.find(b => b.id === id);
const inserir = (m, tipo, x, y) => { const r = M.inserir(m, tipo, x, y); assert.ok(r.ok, r.erro); return r; };

test('ajuste: móvel novo (caixote, tamponado, vazio) não muda', () => {
  for (const modelo of ['caixote', 'tamponado', 'vazio']) {
    const m = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo }).movel;
    const r = M.ajustarAoContorno(m);
    assert.deepEqual([r.ok, r.mudou, r.movel], [true, [], m]);
  }
});
test('ajuste: lateral recuada 36 encolhe a largura e avisa; ajustar de novo não muda nada', () => {
  const m = caixa(800, 1200); m.pecas[0].pos.mm = 36;
  const r = M.ajustarAoContorno(m);
  assert.deepEqual(r.mudou, [{ campo: 'largura', de: 1200, para: 1164 }]);
  assert.equal(M.textoDoAjuste(r.mudou), 'Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura');
  assert.deepEqual([bloco(r.movel, 1).x0, r.movel.pecas[0].pos.mm, bloco(r.movel, 2).x1], [0, 0, 1164]);
  assert.deepEqual(M.ajustarAoContorno(r.movel).mudou, []);
  assert.equal(m.largura, 1200, 'a entrada não muda');
});
test('ajuste: lateral direita recuada 36 encolhe pela direita', () => {
  const m = caixa(800, 1200); m.pecas[1].pos.mm = 36;
  const r = M.ajustarAoContorno(m);
  assert.deepEqual(r.mudou, [{ campo: 'largura', de: 1200, para: 1164 }]);
  assert.deepEqual([bloco(r.movel, 1).x0, r.movel.pecas[1].pos.mm, bloco(r.movel, 2).x1, bloco(r.movel, 3).x1], [0, 0, 1164, 1146]);
});
test('ajuste: lateral além da face esquerda (pos.mm -100) cresce para a esquerda, e as outras ficam no lugar na tela', () => {
  const { movel, id } = inserir(caixa(), 'divisoria', 400, 600);
  assert.deepEqual([bloco(movel, id).x0, bloco(movel, id).x1], [391, 409]);
  movel.pecas[0].pos.mm = -100;
  const r = M.ajustarAoContorno(movel);
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.mudou, [{ campo: 'largura', de: 800, para: 900 }]);
  assert.deepEqual([r.movel.largura, bloco(r.movel, 1).x0, r.movel.pecas[0].pos.mm, bloco(r.movel, id).x0, bloco(r.movel, 2).x1], [900, 0, 0, 491, 900]);
  assert.equal(bloco(r.movel, 3).x0, 18, 'o tampo entre as laterais estica junto');
  assert.deepEqual(M.resolver(r.movel).erros, []);
});
test('ajuste com tamponado: a lateral empurra a caixa interna e o tamponamento vai junto', () => {
  const m = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'tamponado' }).movel;
  m.pecas[0].pos.mm = -30;
  const r = M.ajustarAoContorno(m);
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.mudou, [{ campo: 'largura', de: 800, para: 830 }]);
  const tamp = M.resolver(r.movel).blocos.find(b => b.id === 'tamp-esquerdo');
  assert.deepEqual([tamp.x0, tamp.x1, bloco(r.movel, 1).x0, r.movel.pecas[0].pos.mm], [0, 18, 18, 0]);
});
test('ajuste em y: tampo por cima das laterais, abaixo da face de cima, encolhe a altura', () => {
  const m = M.junta(caixa(), 'tampo', 'porCima'); m.pecas[2].pos.mm = 50;
  const r = M.ajustarAoContorno(m);
  assert.deepEqual(r.mudou, [{ campo: 'altura', de: 1200, para: 1150 }]);
  assert.deepEqual([r.movel.pecas[2].pos.mm, bloco(r.movel, 3).y1, bloco(r.movel, 1).y1], [0, 1150, 1132]);
});
test('ajuste em z: toda a casca recuada 150 encolhe a profundidade e tira 150 dos recuos (prateleira 20 → mínimo 0)', () => {
  let m = caixa();
  const p1 = inserir(m, 'prateleira', 400, 400); m = p1.movel;
  const p2 = inserir(m, 'prateleira', 400, 800); m = p2.movel;
  for (const p of m.pecas) if (['lateral', 'tampo', 'base'].includes(p.tipo)) p.recuoFrente = 150;
  m.pecas.find(p => p.id === p1.id).recuoFrente = 170;
  const r = M.ajustarAoContorno(m);
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.mudou, [{ campo: 'profundidade', de: 450, para: 300 }]);
  const recuo = id => r.movel.pecas.find(p => p.id === id).recuoFrente;
  assert.deepEqual([recuo(1), recuo(2), recuo(3), recuo(4), recuo(p1.id), recuo(p2.id)], [0, 0, 0, 0, 20, 0]);
  assert.equal(M.textoDoAjuste(r.mudou), 'Medidas ajustadas ao contorno das peças: 450 → 300 de profundidade');
  assert.deepEqual(M.ajustarAoContorno(r.movel).mudou, []);
});
test('ajuste em z: com tamponamento ligado a profundidade não muda', () => {
  const m = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'tamponado' }).movel;
  for (const p of m.pecas) if (p.tipo !== 'fundo') p.recuoFrente = 100;
  assert.deepEqual(M.ajustarAoContorno(m).mudou, []);
});
test('ajuste: móvel sem casca mantém a caixa; passar de 10000 é recusado', () => {
  const vazio = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'vazio' }).movel;
  const { movel } = inserir(vazio, 'prateleira', 400, 600);
  const r = M.ajustarAoContorno(movel);
  assert.deepEqual([r.ok, r.mudou], [true, []]);
  const grande = caixa(); grande.pecas[0].pos.mm = -9500;
  assert.deepEqual(M.ajustarAoContorno(grande), { ok: false, erro: 'O móvel passaria de 10000 mm.' });
  assert.equal(grande.largura, 800, 'a entrada não muda');
});
test('textoDoAjuste: vazio e vários eixos na ordem altura, largura, profundidade', () => {
  assert.equal(M.textoDoAjuste([]), '');
  assert.equal(M.textoDoAjuste([{ campo: 'altura', de: 1200, para: 1150 }, { campo: 'largura', de: 800, para: 900 }]),
    'Medidas ajustadas ao contorno das peças: 1200 → 1150 de altura, 800 → 900 de largura');
});
