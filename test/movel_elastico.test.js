// Montador de móveis: medidas elásticas (a caixa segue o contorno das peças; calculo/movel.js).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');

const caixa = (a = 1200, l = 800) => M.novo({ altura: a, largura: l, profundidade: 450, modelo: 'caixote' }).movel;
const copia = o => JSON.parse(JSON.stringify(o));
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
test('ajuste em z: toda a casca recuada 150 encolhe a profundidade sem cortar as prateleiras', () => {
  let m = caixa();
  const p1 = inserir(m, 'prateleira', 400, 400); m = p1.movel;
  const p2 = inserir(m, 'prateleira', 400, 800); m = p2.movel;
  for (const p of m.pecas) if (['lateral', 'tampo', 'base'].includes(p.tipo)) p.recuoFrente = 150;
  m.pecas.find(p => p.id === p1.id).recuoFrente = 170;
  m.pecas.find(p => p.id === p2.id).recuoFrente = 150;
  const r = M.ajustarAoContorno(m);
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.mudou, [{ campo: 'profundidade', de: 450, para: 300 }]);
  const recuo = id => r.movel.pecas.find(p => p.id === id).recuoFrente;
  assert.deepEqual([recuo(1), recuo(2), recuo(3), recuo(4), recuo(p1.id), recuo(p2.id)], [0, 0, 0, 0, 20, 0]);
  assert.equal(M.textoDoAjuste(r.mudou), 'Medidas ajustadas ao contorno das peças: 450 → 300 de profundidade');
  assert.deepEqual(M.ajustarAoContorno(r.movel).mudou, []);
});
test('ajuste em z: fundo ancorado no fim acompanha o ajuste sem reduzir a prateleira', () => {
  const { movel, id } = inserir(caixa(), 'prateleira', 400, 600);
  for (const p of movel.pecas.slice(0, 4)) p.recuoFrente = 150;
  movel.pecas.find(p => p.tipo === 'fundo').pos = { de: 'fim', mm: 200 };
  const antes = copia(movel);
  const profundidade = m => bloco(m, id).z1 - bloco(m, id).z0;

  const primeiro = M.ajustarAoContorno(movel);
  assert.ok(primeiro.ok, primeiro.erro);
  const segundo = M.ajustarAoContorno(primeiro.movel);
  assert.deepEqual(segundo.mudou, []);
  assert.deepEqual(segundo.movel, primeiro.movel);
  assert.equal(primeiro.movel.profundidade, 300);
  assert.equal(profundidade(primeiro.movel), profundidade(movel));
  assert.deepEqual(movel, antes);
});

test('edição recusa nova sobreposição entre prateleiras quando uma tem largura fixa', () => {
  const fixa = inserir(caixa(), 'prateleira', 400, 400);
  const outra = inserir(editar(fixa.movel, fixa.id, 'largura', '700'), 'prateleira', 400, 800);
  const m = outra.movel;
  const antes = copia(m);
  const erro = { ok: false, erro: `A peça nº ${fixa.id} ficaria sobre a peça nº ${outra.id}.` };
  assert.deepEqual(M.editar(m, fixa.id, 'posicao', String(bloco(m, outra.id).y0)), erro);
  assert.deepEqual(M.editar(m, outra.id, 'posicao', String(bloco(m, fixa.id).y0)), erro);
  assert.deepEqual(m, antes);

  const ladoALado = editar(m, fixa.id, 'largura', '300');
  const vizinha = ladoALado.pecas.find(p => p.id === outra.id);
  vizinha.pos = { ...ladoALado.pecas.find(p => p.id === fixa.id).pos };
  vizinha.ini = { mm: 400 };
  assert.deepEqual(M.editar(ladoALado, fixa.id, 'largura', '700'), erro);

  vizinha.ini = { mm: 250 }; // sobreposição já presente num rascunho antigo
  assert.ok(M.editar(ladoALado, fixa.id, 'largura', '290').ok);
});

test('arraste de prateleira de largura fixa para ao encostar em outra prateleira', () => {
  const fixa = inserir(caixa(), 'prateleira', 400, 400);
  const outra = inserir(editar(fixa.movel, fixa.id, 'largura', '700'), 'prateleira', 400, 800);
  const r = M.mover(outra.movel, fixa.id, 400, 800, 10, true);
  assert.equal(bloco(r.movel, fixa.id).y1, bloco(r.movel, outra.id).y0);
});

test('rascunho antigo: contorno e abertura preservam a profundidade digitada da prateleira', () => {
  const { tela } = require('./apoio/telaMontador.js');
  const { movel, id } = inserir(caixa(), 'prateleira', 400, 600);
  const m = M.editar(movel, id, 'profundidade', '430').movel;
  for (const p of m.pecas.slice(0, 4)) p.recuoFrente = 150;
  const profundidade = modelo => bloco(modelo, id).z1 - bloco(modelo, id).z0;
  const chave = 'montador_movel_rascunho';
  const t = tela({ guardado: { [chave]: M.serializar(m, []) } });
  assert.equal(profundidade(t.rascunho().movel), 430);
  assert.equal(t.rascunho().movel.profundidade, 439);

  const a = M.ajustarAoContorno(m);
  assert.ok(a.ok, a.erro);
  assert.equal(profundidade(a.movel), 430);
  assert.deepEqual(M.ajustarAoContorno(a.movel).mudou, []);
});

test('posição, cota direita e largura recusam nova sobreposição de prateleira fixa com a casca', () => {
  const p = inserir(caixa(), 'prateleira', 400, 600);
  const m = M.editar(p.movel, p.id, 'largura', '700').movel;
  const antes = copia(m);
  const falha = { ok: false, erro: `A peça nº ${p.id} ficaria sobre a peça nº 2.` };
  const resultados = [
    M.editar(m, 2, 'posicao', '70'),
    M.afastar(m, 2, 'depois', '70'),
    M.editar(m, p.id, 'largura', '770')
  ];
  assert.deepEqual(resultados, [falha, falha, falha]);
  assert.deepEqual(m, antes);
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

// ---- Tarefa 2: a casca move e mede sem ser limitada pela caixa ----
const editar = (m, id, campo, v) => { const r = M.editar(m, id, campo, v); assert.ok(r.ok, r.erro); return r.movel; };

test('arrastar a lateral direita para fora cresce a largura; o tampo entre as laterais estica', () => {
  const r = M.mover(caixa(), 2, 900, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 2).x0, bloco(r, 3).x1, bloco(r, 1).x0, r.pecas[1].pos.mm], [909, 891, 891, 0, 0]);
});
test('recolher a lateral encolhe a largura', () => {
  const r = M.mover(caixa(), 2, 709, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 2).x0, bloco(r, 3).x1], [718, 700, 700]);
});
test('a casca não atravessa a divisória: para encostada nela', () => {
  const { movel } = inserir(caixa(), 'divisoria', 400, 600);  // 391..409
  const r = M.mover(movel, 2, 300, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 2).x0], [427, 409]);
});
test('crescer para a esquerda não mexe nada na tela', () => {
  const d = inserir(caixa(), 'divisoria', 400, 600);
  const r = M.mover(d.movel, 1, -91, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 1).x0, bloco(r, d.id).x0, bloco(r, 2).x1, bloco(r, 3).x0], [900, 0, 491, 900, 18]);
});
test('subir o tampo estica as laterais', () => {
  const r = M.mover(caixa(), 3, 400, 1300, 10, true).movel;
  assert.deepEqual([r.altura, bloco(r, 3).y0, bloco(r, 1).y1, bloco(r, 2).y1], [1309, 1291, 1309, 1309]);
});
test('arraste para longe para em 10000 mm, sem erro', () => {
  const r = M.mover(caixa(), 2, 20000, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, 2).x1], [10000, 10000]);
  assert.deepEqual(M.resolver(r).erros, []);
});
test('digitar a largura do tampo maior: a lateral presa vai junto (face anda v − vão)', () => {
  const r = editar(caixa(), 3, 'largura', '900');
  assert.deepEqual([r.largura, bloco(r, 3).x1, bloco(r, 2).x0, bloco(r, 4).x1], [936, 918, 918, 918]);
  assert.equal(editar(caixa(), 3, 'largura', '500').largura, 800, 'menor que o vão: a caixa não muda');
  assert.deepEqual(M.editar(caixa(), 3, 'largura', '10000'), { ok: false, erro: 'O móvel passaria de 10000 mm.' });
});
test('tampo por cima (preso à caixa): digitar 1000 leva a largura a 1000', () => {
  const r = editar(M.junta(caixa(), 'tampo', 'porCima'), 3, 'largura', '1000');
  assert.deepEqual([r.largura, bloco(r, 3).x0, bloco(r, 3).x1, bloco(r, 2).x1], [1000, 0, 1000, 1000]);
});
test('altura da lateral com o tampo por cima: o tampo vai junto (face anda v − vão)', () => {
  const r = editar(M.junta(caixa(), 'tampo', 'porCima'), 1, 'altura', '1282');
  assert.deepEqual([r.altura, bloco(r, 1).y1, bloco(r, 3).y0, bloco(r, 2).y1], [1300, 1282, 1282, 1282]);
});
test('profundidade da lateral maior cresce o móvel em z sem mexer nas outras; voltar a 450 encolhe', () => {
  const r = editar(caixa(), 1, 'profundidade', '600');
  assert.deepEqual([r.profundidade, bloco(r, 1).z1, bloco(r, 3).z1], [600, 600, 450]);
  const v = editar(r, 1, 'profundidade', '450');
  assert.deepEqual([v.profundidade, bloco(v, 1).z1, bloco(v, 3).z1, v.pecas[2].recuoFrente], [450, 450, 450, 0]);
  assert.deepEqual(M.editar(caixa(), 1, 'profundidade', '10001'), { ok: false, erro: 'O móvel passaria de 10000 mm.' });
});
test('profundidade da lateral maior: a prateleira recuada 20 fica no mesmo lugar (recuo 20 → 170)', () => {
  const p = inserir(caixa(), 'prateleira', 400, 600);
  const r = editar(p.movel, 1, 'profundidade', '600');
  const recuo = id => r.pecas.find(q => q.id === id).recuoFrente;
  assert.deepEqual([recuo(1), recuo(2), recuo(p.id), bloco(r, p.id).z1], [0, 150, 170, 430]);
});
test('posição da casca vai até a vizinha', () => {
  assert.deepEqual(M.editar(caixa(), 1, 'posicao', '765'), { ok: false, erro: 'A posição vai de 0 a 764 mm.' });
  const { movel } = inserir(caixa(), 'divisoria', 400, 600);  // 391..409
  assert.deepEqual(M.editar(movel, 2, 'posicao', '374'), { ok: false, erro: 'A posição vai de 0 a 373 mm.' });
  const r = editar(movel, 2, 'posicao', '373');
  assert.deepEqual([r.largura, bloco(r, 2).x0, r.pecas[1].pos.mm], [427, 409, 0]);
});
test('inserir não cresce a caixa; prateleira continua limitada pelas laterais', () => {
  const vazio = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'vazio' }).movel;
  const l = inserir(vazio, 'lateral', 5000, 600);
  assert.deepEqual([l.movel.largura, bloco(l.movel, l.id).x0], [800, 782]);
  const p = inserir(caixa(), 'prateleira', 400, 600);
  const r = M.mover(p.movel, p.id, -500, 600, 10, true).movel;
  assert.deepEqual([r.largura, bloco(r, p.id).x0], [800, 18]);
});
test('vazio: a primeira lateral (ou o primeiro tampo) não encolhe a caixa', () => {
  const vazio = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'vazio' }).movel;
  const l = inserir(vazio, 'lateral', 100, 600);
  assert.deepEqual([l.movel.largura, l.movel.altura, bloco(l.movel, l.id).x0], [800, 1200, 0]);
  const t = inserir(vazio, 'tampo', 400, 600);
  assert.deepEqual([t.movel.largura, t.movel.altura], [800, 1200]);
  const duas = inserir(l.movel, 'lateral', 700, 600);
  assert.deepEqual([duas.movel.largura, bloco(duas.movel, duas.id).x1], [800, 800]);
});
test('copiar arrastando a lateral para fora cresce a caixa; o fantasma acompanha a origem nova', () => {
  const r = M.copiarArrastando(caixa(), 2, false, 900, 600, 10, true);
  assert.deepEqual([r.movel.largura, bloco(r.movel, r.id).x0, r.fantasmas[0].x0], [909, 891, 891]);
  const e = M.copiarArrastando(caixa(), 1, false, -91, 600, 10, true);
  assert.deepEqual([e.movel.largura, bloco(e.movel, e.id).x0, e.fantasmas[0].x0], [900, 0, 0]);
});
test('o ímã na casca: a guia sai nas coordenadas do móvel já ajustado', () => {
  const r = M.mover(caixa(), 1, -5, 600, 10, false);  // a face de dentro encosta no 0 antigo: cresce 18 para a esquerda
  assert.deepEqual([r.movel.largura, bloco(r.movel, 1).x0, r.guias], [818, 0, [{ eixo: 'x', mm: 18 }]]);
});
test('junta, apagar e afastar saem ajustados; duplicar base sobre o fundo é recusado', () => {
  const m = caixa(800, 1200); m.pecas[0].pos.mm = 36;   // como um móvel salvo com folga
  const t = M.junta(caixa(), 'tampo', 'porCima'); t.pecas[2].pos.mm = 50;   // tampo por cima abaixo da face de cima
  assert.equal(M.junta(t, 'base', 'porCima').altura, 1150);
  assert.equal(M.apagar(m, 5).largura, 1164);
  assert.deepEqual(M.duplicar(m, 4), { movel: m, erro: 'A peça nº 6 ficaria sobre a peça nº 5.' });
  const a = M.afastar(m, 2, 'depois', '0');
  assert.ok(a.ok, a.erro);
  assert.equal(a.movel.largura, 1164);
});
test('apagar e junta devolvem os dados originais e o erro quando o ajuste falha', () => {
  const d = inserir(caixa(), 'divisoria', 50, 600);   // 41..59
  const m = d.movel; m.pecas[0].pos.mm = 100;          // lateral recuada à direita da divisória (móvel antigo)
  assert.deepEqual(M.resolver(m).erros, []);
  assert.deepEqual(M.ajustarAoContorno(m), { ok: false, erro: `O móvel não se ajusta ao contorno: a peça nº ${d.id} ficaria fora do móvel.` });
  const antes = structuredClone(m);
  const erro = `O móvel não se ajusta ao contorno: a peça nº ${d.id} ficaria fora do móvel.`;
  assert.deepEqual(M.apagar(m, 5), { ...antes, erro });
  assert.deepEqual(m, antes);
  const comPrateleira = inserir(caixa(), 'prateleira', 27, 18).movel;
  comPrateleira.pecas[3].pos.mm = 50;
  const antesDaJunta = structuredClone(comPrateleira);
  assert.deepEqual(M.resolver(comPrateleira).erros, []);
  assert.deepEqual(M.junta(comPrateleira, 'base', 'porCima'), { ...antesDaJunta, erro });
  assert.deepEqual(comPrateleira, antesDaJunta);
  assert.deepEqual(M.mover(m, 2, 700, 600, 10, true), { movel: m, guias: [] });
  assert.equal(M.editar(m, 3, 'espessura', '15').ok, false);
});
test('copiar arrastando a lateral para fora: a original fica no lugar, a cópia vai à face nova', () => {
  const m = caixa(900, 600);                               // lateral direita 582..600
  const r = M.copiarArrastando(m, 2, false, 700, 450, 10, true);
  assert.deepEqual([r.movel.largura, bloco(r.movel, 2).x0, bloco(r.movel, 2).x1, bloco(r.movel, r.id).x0, bloco(r.movel, r.id).x1], [709, 582, 600, 691, 709]);
  assert.deepEqual(M.resolver(r.movel).erros, []);
  const e = M.copiarArrastando(m, 1, false, -91, 450, 10, true); // para a esquerda: a original não vai com a face
  assert.deepEqual([e.movel.largura, bloco(e.movel, e.id).x0, bloco(e.movel, 1).x0, bloco(e.movel, 2).x1], [700, 0, 100, 700]);
  assert.deepEqual(M.resolver(e.movel).erros, []);
  assert.equal(M.mover(m, 2, 700, 450, 10, true).movel.pecas[1].pos.mm, 0, 'mover continua levando a encostada com a face');
});
test('eixo que a casca não fecha: a peça arrastada para na caixa, sem erro (móvel vazio)', () => {
  const vazio = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'vazio' }).movel;
  const l = inserir(vazio, 'lateral', 100, 600);
  for (const x of [1500, 20000]) {
    const r = M.mover(l.movel, l.id, x, 600, 10, true).movel;
    assert.deepEqual([r.largura, bloco(r, l.id).x1, M.resolver(r).erros], [800, 800, []], `x ${x}`);
  }
  const t = inserir(vazio, 'tampo', 400, 600);
  const rt = M.mover(t.movel, t.id, 400, 1500, 10, true).movel;
  assert.deepEqual([rt.altura, bloco(rt, t.id).y1, M.resolver(rt).erros], [1200, 1200, []]);
  const c = M.copiarArrastando(l.movel, l.id, false, 1500, 600, 10, true);  // com a cópia, as duas laterais fecham o eixo
  assert.deepEqual(M.resolver(c.movel).erros, []);
  assert.ok(c.movel.largura <= 10000);
});
test('arraste que criaria erro para na última posição válida, sem pular de volta', () => {
  const m = M.apagar(M.junta(caixa(), 'tampo', 'porCima'), 2);   // sem lateral direita: base e fundo vão até a face
  assert.equal(bloco(M.mover(m, 1, 790, 600, 10, true).movel, 1).x0, 781);
  for (const x of [791, 5000]) {
    const r = M.mover(m, 1, x, 600, 10, true).movel;
    assert.ok(bloco(r, 1).x0 >= 781, `x ${x}: ${bloco(r, 1).x0}`);
    assert.deepEqual(M.resolver(r).erros, [], `x ${x}`);
  }
  // a cópia da lateral entra no móvel como divisória, na última posição sem sobrepor a base e o fundo
  const c = M.copiarArrastando(m, 1, false, 5000, 600, 10, true);
  assert.deepEqual(c.virou, { de: 'lateral', para: 'divisoria' });
  assert.deepEqual([bloco(c.movel, c.id).x0, bloco(c.movel, c.id).x1, M.resolver(c.movel).erros], [781, 799, []]);
});
test('lateral puxada para dentro para encostada na prateleira de comprimento fixo, sem sobrepor (os dois lados e a cópia)', () => {
  const p = inserir(caixa(), 'prateleira', 400, 600);
  const m = editar(p.movel, p.id, 'largura', '700');                 // 18..718
  const r = M.mover(m, 2, 400, 600, 10, true).movel;
  assert.deepEqual([bloco(r, 2).x0, r.largura, bloco(r, p.id).x1, M.resolver(r).erros], [718, 736, 718, []]);
  const espelho = copia(m); espelho.pecas.find(q => q.id === p.id).ini = { mm: 82 };   // 82..782, encostada na direita
  const e = M.mover(espelho, 1, 400, 600, 10, true).movel;
  assert.deepEqual([bloco(e, 1).x0, bloco(e, 1).x1, e.largura, bloco(e, p.id).x0, M.resolver(e).erros], [0, 18, 736, 18, []]);
  const livre = copia(m);
  // Abre espaço na casca até a borda da prateleira, mantendo a lateral original no lugar.
  for (const peca of livre.pecas.filter(p => [3, 4, 5].includes(p.id))) peca.fim = { mm: 700 };
  const c = M.copiarArrastando(livre, 2, false, 400, 600, 10, true);
  // solta dentro do móvel, a cópia vira divisória no vão em que caiu (entre a base e a prateleira), sem sobrepor
  assert.deepEqual(c.virou, { de: 'lateral', para: 'divisoria' });
  const bc = bloco(c.movel, c.id);
  assert.deepEqual([bc.x0, bc.y0, bc.y1, c.movel.largura, M.resolver(c.movel).erros], [391, 18, 591, 800, []]);
});

// ---- redimensionar: a medida total reajusta as peças na proporção ----
test('proporcional: divisória no centro de 1200 vai ao centro de 1500; os dois vãos crescem igual; volta exata', () => {
  const d = inserir(caixa(800, 1200), 'divisoria', 600, 400);       // 591..609
  const r = M.redimensionar(d.movel, { altura: 800, largura: 1500, profundidade: 450 }).movel;
  assert.deepEqual([bloco(r, d.id).x0, bloco(r, d.id).x1, bloco(r, d.id).x0 - 18, 1482 - bloco(r, d.id).x1], [741, 759, 723, 723]);
  const v = M.redimensionar(r, { altura: 800, largura: 1200, profundidade: 450 }).movel;
  assert.deepEqual([bloco(v, d.id).x0, bloco(v, d.id).x1], [591, 609]);
  assert.equal(d.movel.largura, 1200, 'a entrada não muda');
});
test('proporcional: encostadas ficam encostadas; espessuras e recuos não mudam; já sai no contorno', () => {
  const p = inserir(caixa(1200, 800), 'prateleira', 400, 600);
  const r = M.redimensionar(p.movel, { altura: 1500, largura: 1000, profundidade: 500 });
  assert.ok(r.ok, r.erro);
  const m = r.movel;
  assert.deepEqual([bloco(m, 1).x0, bloco(m, 1).x1, bloco(m, 2).x0, bloco(m, 2).x1, bloco(m, 3).y0], [0, 18, 982, 1000, 1482]);
  assert.deepEqual(m.pecas.map(q => q.espessura), p.movel.pecas.map(q => q.espessura));
  assert.deepEqual(m.pecas.map(q => q.recuoFrente), p.movel.pecas.map(q => q.recuoFrente));
  assert.equal(m.pecas.find(q => q.id === p.id).recuoFrente, 20);
  assert.deepEqual([bloco(m, p.id).y0, M.resolver(m).erros], [741, []]);   // centro 600 de 1200 → 750 de 1500
  assert.deepEqual(M.ajustarAoContorno(m).mudou, []);
});
test('proporcional: largura fixa cresce na proporção do vão dela (300 em 764 → 379); bloqueada mantém 300', () => {
  const p = inserir(caixa(), 'prateleira', 400, 600);
  const m = M.editar(p.movel, p.id, 'largura', '300').movel;
  const medidas = { altura: 1200, largura: 1000, profundidade: 450 };
  const r = M.redimensionar(m, medidas).movel;
  assert.deepEqual([bloco(r, p.id).x0, bloco(r, p.id).x1 - bloco(r, p.id).x0], [18, 379]);
  const b = M.redimensionar(M.bloquear(m, p.id), medidas).movel;
  assert.equal(bloco(b, p.id).x1 - bloco(b, p.id).x0, 300);
});
test('encolher: a largura fixa encolhe pelo vão e não atravessa a divisória (300 em 373 → 220)', () => {
  const d = inserir(caixa(), 'divisoria', 400, 600);                // 391..409
  const p = inserir(d.movel, 'prateleira', 200, 600);
  const m = M.editar(p.movel, p.id, 'largura', '300').movel;
  const r = M.redimensionar(m, { altura: 1200, largura: 600, profundidade: 450 });
  assert.ok(r.ok, r.erro);
  assert.deepEqual([bloco(r.movel, d.id).x0, bloco(r.movel, d.id).x1, bloco(r.movel, p.id).x0, bloco(r.movel, p.id).x1], [291, 309, 18, 238]);
  assert.deepEqual(M.resolver(r.movel).erros, []);
});
test('recusas: menor que as chapas e acima de 10000, sem gravar nada', () => {
  const m = caixa(), antes = copia(m);
  assert.deepEqual(M.redimensionar(m, { altura: 1200, largura: 30, profundidade: 450 }),
    { ok: false, erro: 'O móvel não cabe nessa medida: a peça nº 3 ficaria sem medida.' });
  assert.equal(M.redimensionar(m, { altura: 1200, largura: 10001, profundidade: 450 }).erro,
    'Informe a largura do móvel em mm (número inteiro de 1 a 10000).');
  assert.deepEqual(m, antes);
});
test('mesmas medidas: valida e ajusta ao contorno (como caber e semLado da tela usam)', () => {
  const m = caixa(800, 1200); m.pecas[0].pos.mm = 36;
  const r = M.redimensionar(m, m);
  assert.ok(r.ok, r.erro);
  assert.deepEqual([r.movel.largura, bloco(r.movel, 1).x0, M.resolver(r.movel).erros], [1164, 0, []]);
  const t = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'tamponado' }).movel;
  t.tamponado.esquerdo.ligado = false;
  assert.deepEqual(M.ajustarAoContorno(M.redimensionar(t, t).movel).mudou, []);
});
