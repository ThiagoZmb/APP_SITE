// Montador de móveis: edição, ímã, desfazer e rascunho (calculo/movel.js).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');

const caixa = (a = 1200, l = 800) => M.novo({ altura: a, largura: l, profundidade: 450, modelo: 'caixote' }).movel;
const bloco = (m, id) => M.resolver(m).blocos.find(b => b.id === id);
const inserir = (m, tipo, x, y) => { const r = M.inserir(m, tipo, x, y); assert.ok(r.ok, r.erro); return r; };
const editar = (m, id, campo, v) => { const r = M.editar(m, id, campo, v); assert.ok(r.ok, r.erro); return r.movel; };
const com = (m, tipo, n, x, y) => { for (let i = 0; i < n; i++) { const r = F.adicionar(m, tipo, x, y); assert.ok(r.ok, r.erro); m = r.movel; } return m; };

test('ímã: prende no candidato mais próximo dentro da tolerância', () => {
  assert.deepEqual(M.ima(371, [373, 400], 10), { valor: 373, preso: 373 });
  assert.deepEqual(M.ima(350, [373, 400], 10), { valor: 350, preso: null });
});
test('mover: encosta em faces e centros das vizinhas; semIma ignora; Limite do móvel segura', () => {
  const { movel, id } = inserir(caixa(), 'divisoria', 300, 600);
  const preso = M.mover(movel, id, 404, 600, 10, false);       // centro do móvel = 400
  assert.deepEqual([bloco(preso.movel, id).x0, bloco(preso.movel, id).x1], [391, 409]);
  assert.deepEqual(preso.guias, [{ eixo: 'x', mm: 400 }]);
  const solto = M.mover(movel, id, 404, 600, 10, true);
  assert.equal(bloco(solto.movel, id).x0, 395);
  assert.deepEqual(solto.guias, []);
  assert.equal(bloco(M.mover(movel, id, -500, 600, 10, true).movel, id).x0, 18, 'para na face interna da lateral');
  const face = M.mover(movel, id, 33, 600, 10, false);          // face interna da lateral = 18
  assert.equal(bloco(face.movel, id).x0, 18);
  assert.equal(bloco(movel, id).x0, 291, 'o móvel recebido não muda');
});
test('mover para outro vão estica a peça até os limites dele', () => {
  const d = inserir(caixa(), 'divisoria', 400, 600);
  const p = inserir(d.movel, 'prateleira', 200, 600);
  assert.deepEqual([bloco(p.movel, p.id).x0, bloco(p.movel, p.id).x1], [18, 391]);
  const outro = M.mover(p.movel, p.id, 600, 300, 10, true).movel;
  assert.deepEqual([bloco(outro, p.id).x0, bloco(outro, p.id).x1, bloco(outro, p.id).y0], [409, 782, 291]);
});
test('prateleira inserida estica entre as laterais e acompanha o redimensionamento', () => {
  const { movel, id } = inserir(caixa(), 'prateleira', 400, 600);
  assert.deepEqual([bloco(movel, id).x0, bloco(movel, id).x1, bloco(movel, id).y0], [18, 782, 591]);
  const r = M.redimensionar(movel, { altura: 1200, largura: 1000, profundidade: 450 });
  assert.equal(r.ok, true);
  assert.deepEqual([bloco(r.movel, id).x0, bloco(r.movel, id).x1], [18, 982]);
  assert.equal(bloco(r.movel, 2).x1, 1000, 'a lateral direita acompanha');
});
test('móvel reduzido: a prateleira vai na proporção (900 de 1200 → 450 de 600) e a frente presa a ela continua medida', () => {
  const p = inserir(caixa(), 'prateleira', 400, 900);
  let m = M.prender(com(p.movel, 'porta', 1, 400, 500), p.movel.proximoId, 'cima', p.id);
  const r = M.redimensionar(m, { altura: 600, largura: 800, profundidade: 450 });
  assert.ok(r.ok, r.erro);
  assert.deepEqual([bloco(r.movel, p.id).y0, M.resolver(r.movel).erros], [441, []]);
  assert.ok(!F.medir(r.movel)[0].erro, F.medir(r.movel)[0].erro);
});
test('redimensionar recusa medida inválida', () => {
  const m = caixa();
  for (const altura of ['', '-1', '12,5', 'abc', 0]) assert.equal(M.redimensionar(m, { altura, largura: 800, profundidade: 450 }).ok, false);
});
test('apagar a divisória: prateleira e portas presas passam ao próximo limite', () => {
  const d = inserir(caixa(), 'divisoria', 400, 600);
  const p = inserir(d.movel, 'prateleira', 200, 600);
  const m = com(com(p.movel, 'porta', 1, 600, 900), 'porta', 1, 200, 900);
  const sem = M.apagar(m, d.id);
  assert.deepEqual(M.resolver(sem).erros, []);
  assert.deepEqual([bloco(sem, p.id).x0, bloco(sem, p.id).x1], [18, 782]);
  const f = F.medir(sem);
  assert.ok(f.every(q => !q.erro));
  assert.ok(f[1].x0 < f[0].x0, 'a porta que estava à esquerda continua à esquerda');
  assert.deepEqual(f.map(q => q.largura), [394, 394]);
});
test('apagar o tampo por cima devolve as laterais à altura do móvel; apagar frente', () => {
  const m = M.apagar(M.junta(caixa(), 'tampo', 'porCima'), 3);
  assert.equal(bloco(m, 1).y1, 1200);
  const c = com(caixa(), 'porta', 2, 400, 600);
  assert.equal(M.apagar(c, c.frentes[0].id).frentes.length, 1);
});
test('editar: número inválido é recusado e o móvel recebido fica intacto', () => {
  const { movel, id } = inserir(caixa(), 'prateleira', 400, 600);
  const antes = JSON.stringify(movel);
  for (const v of ['', '-3', '12,5', 'abc']) {
    for (const campo of ['largura', 'profundidade', 'posicao', 'recuoFrente', 'espessura']) {
      const r = M.editar(movel, id, campo, v);
      assert.equal(r.ok, false, `${campo} ${v}`);
      assert.ok(r.erro);
    }
  }
  assert.equal(M.editar(movel, id, 'espessura', '10').ok, false);
  assert.equal(M.editar(movel, id, 'largura', '5000').ok, false);
  assert.equal(M.editar(movel, id, 'altura', '100').ok, false);
  assert.equal(JSON.stringify(movel), antes);
});
test('editar: medidas, posição e espessura', () => {
  const { movel, id } = inserir(caixa(), 'prateleira', 400, 600);
  let m = editar(movel, id, 'largura', '300');
  assert.deepEqual([bloco(m, id).x0, bloco(m, id).x1], [18, 318]);
  m = editar(m, id, 'posicao', '400');
  m = editar(m, id, 'espessura', '15');
  assert.deepEqual([bloco(m, id).y0, bloco(m, id).y1], [400, 415]);
  m = editar(m, id, 'profundidade', '300');
  assert.equal(bloco(m, id).z1 - bloco(m, id).z0, 300);
  assert.equal(bloco(editar(m, id, 'recuoFrente', '0'), id).z1, 450);
  const fundo = editar(caixa(), 5, 'altura', '500');
  assert.deepEqual([bloco(fundo, 5).y0, bloco(fundo, 5).y1], [18, 518]);
});
test('espessura: a face do lado de fora do móvel fica parada e a peça diminui para dentro', () => {
  const m = caixa(); // laterais 1 e 2, tampo 3, base 4; largura 800, altura 1200
  const esq = editar(m, 1, 'espessura', '15');
  assert.deepEqual([bloco(esq, 1).x0, bloco(esq, 1).x1], [0, 15]);
  assert.equal(bloco(esq, 3).x0, 15, 'o tampo acompanha a face interna');
  const dir = editar(m, 2, 'espessura', '15');
  assert.deepEqual([bloco(dir, 2).x0, bloco(dir, 2).x1], [785, 800]);
  assert.equal(bloco(dir, 3).x1, 785);
  const tampo = editar(m, 3, 'espessura', '15');
  assert.deepEqual([bloco(tampo, 3).y0, bloco(tampo, 3).y1], [1185, 1200]);
  const base = editar(m, 4, 'espessura', '15');
  assert.deepEqual([bloco(base, 4).y0, bloco(base, 4).y1], [0, 15]);
});
test('espessura: lateral levada para a outra borda (Ctrl + arrastar) mantém a face daquela borda', () => {
  // medidas elásticas (2026-12-08): a lateral não atravessa a outra; o tampo por cima segura a largura; sem base e fundo (ficariam sem medida)
  const soTampo = sem => [sem, 4, 5].reduce((m, id) => M.apagar(m, id), M.junta(caixa(), 'tampo', 'porCima'));
  const praEsquerda = M.mover(soTampo(1), 2, 9, 600, 10, true).movel; // a lateral direita (presa no fim) foi para a esquerda
  assert.deepEqual([bloco(praEsquerda, 2).x0, bloco(praEsquerda, 2).x1], [0, 18]);
  const e = editar(praEsquerda, 2, 'espessura', '15');
  assert.deepEqual([bloco(e, 2).x0, bloco(e, 2).x1], [0, 15]);
  const praDireita = M.mover(soTampo(2), 1, 791, 600, 10, true).movel; // medidas elásticas (2026-12-08); a esquerda (presa no início) foi para a direita
  assert.deepEqual([bloco(praDireita, 1).x0, bloco(praDireita, 1).x1], [782, 800]);
  const d = editar(praDireita, 1, 'espessura', '12');
  assert.deepEqual([bloco(d, 1).x0, bloco(d, 1).x1], [788, 800]);
});
test('prender o lado de cima das portas numa prateleira interna muda a altura da pilha toda', () => {
  const p = inserir(caixa(), 'prateleira', 400, 791);
  assert.deepEqual([bloco(p.movel, p.id).y0, bloco(p.movel, p.id).y1], [782, 800]);
  const m = com(p.movel, 'porta', 2, 400, 400);
  assert.deepEqual(F.medir(m).map(f => f.altura), [1190, 1190]);
  const preso = M.prender(m, m.frentes[0].id, 'cima', p.id);
  assert.deepEqual(F.medir(preso).map(f => f.altura), [790, 790]);
  // borda interna da pilha ou peça de outra direção não mudam nada
  assert.deepEqual(M.prender(m, m.frentes[0].id, 'dir', 2), m);
  assert.deepEqual(M.prender(m, m.frentes[0].id, 'cima', 2), m);
});
test('duplicar peça e frente', () => {
  const p = inserir(caixa(), 'prateleira', 400, 600);
  const d = M.duplicar(p.movel, p.id);
  assert.notEqual(d.id, p.id);
  assert.equal(bloco(d.movel, d.id).y0, bloco(p.movel, p.id).y0 + 100);
  const c = com(caixa(700, 500), 'gaveta', 1, 250, 350);
  assert.equal(M.duplicar(c, c.frentes[0].id).movel.frentes.length, 2);
});
test('inserir: lateral, tampo e base vão para a borda; divisão sem chapa e fundo', () => {
  const vazio = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'vazio' }).movel;
  const l = inserir(vazio, 'lateral', 400, 600);
  assert.ok([0, 782].includes(bloco(l.movel, l.id).x0));
  const t = inserir(l.movel, 'tampo', 400, 600);
  assert.equal(bloco(t.movel, t.id).y1, 1200);
  const d = inserir(caixa(), 'divisaoH', 400, 600);
  assert.deepEqual([bloco(d.movel, d.id).y0, bloco(d.movel, d.id).y1], [600, 600]);
  const f = inserir(vazio, 'fundo', 400, 600);
  assert.deepEqual([bloco(f.movel, f.id).x1, bloco(f.movel, f.id).z1], [800, 9]);
  assert.equal(M.inserir(vazio, 'porta', 1, 1).ok, false);
});
test('inserir: divisão encosta em outra divisão sem folga nem sobreposição', () => {
  const horizontal = inserir(caixa(), 'divisaoH', 400, 600);
  const vertical = inserir(horizontal.movel, 'divisaoV', 300, 300);
  const base = bloco(vertical.movel, horizontal.id), nova = bloco(vertical.movel, vertical.id);
  assert.deepEqual([nova.x0, nova.x1, nova.y0, nova.y1], [300, 300, 18, base.y0]);
  assert.equal(nova.y1, 600);
});
test('inserir: recusa chapa quando outra ocupa toda a faixa livre', () => {
  const cheia = inserir(caixa(1200, 54), 'divisoria', 27, 600);
  assert.deepEqual(M.inserir(cheia.movel, 'divisoria', 27, 600), {
    ok: false,
    erro: 'Não há espaço livre entre as peças para inserir esta chapa.'
  });
});
test('regressão: divisória ocupa o vão acima da prateleira com folga zero', () => {
  const p = inserir(caixa(), 'prateleira', 400, 400);
  const d = inserir(p.movel, 'divisoria', 400, 800);
  const nova = bloco(d.movel, d.id);
  assert.deepEqual([nova.x0, nova.y0, nova.y1], [391, 409, 1182]);
  assert.deepEqual(M.ajustarAoContorno(d.movel).movel, d.movel);
});
test('regressão: editar posição recusa prateleiras coincidentes e aceita contato', () => {
  const p = inserir(caixa(), 'prateleira', 400, 400);
  const q = inserir(p.movel, 'prateleira', 400, 800);
  assert.deepEqual(M.editar(q.movel, q.id, 'posicao', '391'), {
    ok: false,
    erro: `A peça nº ${q.id} ficaria sobre a peça nº ${p.id}.`
  });
  const encostada = editar(q.movel, q.id, 'posicao', '409');
  assert.equal(bloco(encostada, q.id).y0, bloco(encostada, p.id).y1);
});
test('regressão: lateral na borda ocupada é recusada se não cabe no caixote', () => {
  assert.deepEqual(M.inserir(caixa(), 'lateral', 5, 400), {
    ok: false,
    erro: 'Não há espaço livre entre as peças para inserir esta chapa.'
  });
  const vazio = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'vazio' }).movel;
  const primeira = inserir(vazio, 'lateral', 5, 400);
  const segunda = inserir(primeira.movel, 'lateral', 5, 400);
  const nova = bloco(segunda.movel, segunda.id);
  assert.deepEqual([nova.x0, nova.x1], [18, 36]);
});
test('desfazer: volta passo a passo, até 50', () => {
  const h = M.historico(caixa());
  assert.equal(h.podeDesfazer(), false);
  for (let i = 1; i <= 60; i++) h.aplicar(caixa(1000 + i));
  let n = 0;
  while (h.podeDesfazer()) { h.desfazer(); n++; }
  assert.equal(n, 50);
  assert.equal(h.atual().altura, 1010);
});
test('rascunho: ida e volta; corrompido ou de outra versão é ignorado', () => {
  const m = com(caixa(), 'porta', 2, 400, 600);
  assert.deepEqual(M.restaurar(M.serializar(m, ['a'])), { movel: m, feitos: ['a'] });
  for (const s of ['{x', '{"versao":9}', null, '', 'null', '{"versao":1}', '{"versao":1,"movel":{"versao":1,"altura":10}}',
    JSON.stringify({ versao: 1, movel: { ...m, pecas: [{ tipo: 'nave' }] }, feitos: [] }),
    JSON.stringify({ versao: 1, movel: { ...m, frentes: [{ id: 1, tipo: 'porta' }] }, feitos: [] })]) {
    assert.equal(M.restaurar(s), null, String(s));
  }
});
test('rascunho com número ou referência estragados é ignorado', () => {
  const F = require('../calculo/movel_frentes.js');
  const bom = F.adicionar(M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel, 'porta', 400, 600).movel;
  assert.ok(M.restaurar(M.serializar(bom)));
  for (const [nome, estragar] of Object.entries({
    'borda presa no rodapé': m => { m.frentes[0].vao.esq = 'rodape'; },
    'borda presa no tamponamento': m => { m.frentes[0].vao.esq = 'tamp-esquerdo'; },
    'medida fixa em texto': m => { m.frentes[0].fixo = 'abc'; },
    'folga entre em texto': m => { m.folgaEntre = 'a'; },
    'folga embutida ausente': m => { delete m.folgaEmbutida; },
    'posição em texto': m => { m.pecas[0].pos.mm = 'x'; },
    'limite em texto': m => { m.pecas[2].ini = { mm: 'x' }; },
    'recuo em texto': m => { m.pecas[0].recuoFrente = 'x'; },
    'tampagem em texto': m => { m.ferragem.t = 'x'; },
    'dobradiça desconhecida na borda': m => { m.frentes[0].bordas.baixo = { tipo: 'zzz' }; },
    'tampagem em texto na frente': m => { m.frentes[0].ferragem = { tipo: 'curva', t: 'x' }; },
    'tamponamento sem espessura': m => { delete m.tamponado.cima.espessura; },
    'recuo do tamponado em texto': m => { m.tamponado.recuo = 'x'; },
    'rodapé sem altura': m => { m.rodape = {}; }
  })) {
    const m = structuredClone(bom); estragar(m);
    assert.equal(M.restaurar(M.serializar(m)), null, nome);
  }
});

// ---------- copiar arrastando ----------
// divisória no meio (391..409); prateleiras de 18..391 nas alturas dadas
function comDivisoria(...esquerda) {
  const d = inserir(caixa(), 'divisoria', 400, 600);
  let m = d.movel;
  const ids = esquerda.map(y => { const r = inserir(m, 'prateleira', 200, y); m = r.movel; return r.id; });
  return { movel: m, ids, divisoria: d.id };
}
const prateleiras = m => m.pecas.filter(p => p.tipo === 'prateleira').map(p => bloco(m, p.id));
const lugar = b => [b.x0, b.x1, b.y0];

test('copiar uma prateleira para o outro lado da divisória: largura ajustada ao vão e original intacta', () => {
  const { movel, ids: [p] } = comDivisoria(600);
  const antes = JSON.stringify(movel);
  const r = M.copiarArrastando(movel, p, false, 600, 600, 10, false);
  assert.notEqual(r.id, p);
  assert.deepEqual(r.ids, [r.id]);
  assert.deepEqual(lugar(bloco(r.movel, r.id)), [409, 782, 591]);
  assert.deepEqual(lugar(bloco(r.movel, p)), [18, 391, 591]);
  assert.equal(r.movel.proximoId, r.id + 1);
  assert.equal(JSON.stringify(movel), antes, 'o móvel recebido não muda');
});
test('copiar arrastando na horizontal: o ímã mantém a altura exata da original; sem ímã vale o ponteiro', () => {
  const { movel, ids: [p] } = comDivisoria(600);
  const r = M.copiarArrastando(movel, p, false, 600, 606, 10, false);
  assert.equal(bloco(r.movel, r.id).y0, 591);
  assert.deepEqual(r.guias, [{ eixo: 'y', mm: 591 }]);
  const longe = M.copiarArrastando(movel, p, false, 600, 760, 10, false);
  assert.equal(bloco(longe.movel, longe.id).y0, 751, 'fora da tolerância a altura segue o ponteiro');
  const solto = M.copiarArrastando(movel, p, false, 600, 606, 10, true);
  assert.equal(bloco(solto.movel, solto.id).y0, 597);
  assert.deepEqual(solto.guias, []);
});
test('copiar todas: só as prateleiras do mesmo lado, com as alturas entre si preservadas', () => {
  const base = comDivisoria(300, 600, 900);
  const outra = inserir(base.movel, 'prateleira', 600, 450);
  assert.deepEqual(M.prateleirasDoLado(outra.movel, base.ids[1]), base.ids);
  assert.deepEqual(M.prateleirasDoLado(outra.movel, outra.id), [outra.id]);
  assert.deepEqual(M.prateleirasDoLado(outra.movel, 999), []);
  const igual = M.copiarArrastando(outra.movel, base.ids[1], true, 600, 600, 10, false);
  assert.equal(igual.ids.length, 3);
  assert.equal(igual.ids[0], igual.id);
  assert.deepEqual(igual.ids.map(i => lugar(bloco(igual.movel, i))).sort((a, b) => a[2] - b[2]), [[409, 782, 291], [409, 782, 591], [409, 782, 891]]);
  assert.equal(bloco(igual.movel, igual.id).y0, 591, 'a arrastada é a cópia da que se pegou');
  assert.deepEqual(base.ids.map(i => lugar(bloco(igual.movel, i))), [[18, 391, 291], [18, 391, 591], [18, 391, 891]]);
  assert.equal(prateleiras(igual.movel).length, 7);
  const sobe = M.copiarArrastando(outra.movel, base.ids[1], true, 600, 700, 10, true);
  assert.deepEqual(sobe.ids.map(i => bloco(sobe.movel, i).y0).sort((a, b) => a - b), [391, 691, 991]);
});
test('copiar: soltar no mesmo lugar não cria nada', () => {
  const { movel, ids: [p] } = comDivisoria(600, 900);
  for (const todas of [false, true]) {
    const r = M.copiarArrastando(movel, p, todas, 204.5, 603, 10, false);
    assert.deepEqual([r.id, r.ids], [null, []]);
    assert.deepEqual(r.movel, movel);
  }
});
test('copiar na vertical dentro do mesmo vão', () => {
  const { movel, ids: [p] } = comDivisoria(600);
  const r = M.copiarArrastando(movel, p, false, 210, 700, 10, true);
  assert.deepEqual(lugar(bloco(r.movel, r.id)), [18, 391, 691]);
  assert.deepEqual(lugar(bloco(r.movel, p)), [18, 391, 591]);
});
test('copiar perto do topo: o grupo para na caixa sem sair dela nem empilhar cópias', () => {
  const { movel, ids } = comDivisoria(600, 900);
  const r = M.copiarArrastando(movel, ids[0], true, 204.5, 5000, 10, false);
  const b = r.ids.map(i => bloco(r.movel, i));
  assert.deepEqual(b.map(q => q.y0), [864, 1164]);
  assert.ok(b.every(q => q.y1 <= 1182), 'abaixo do tampo');
  assert.deepEqual(M.resolver(r.movel).erros, []);
  const baixo = M.copiarArrastando(movel, ids[1], true, 204.5, -5000, 10, true);
  assert.deepEqual(baixo.ids.map(i => bloco(baixo.movel, i).y0), [318, 18]);
});
test('copiar: a cópia que cairia exatamente em cima de uma peça igual não é criada; as outras são', () => {
  const base = comDivisoria(300, 600);
  const ocupada = inserir(base.movel, 'prateleira', 600, 300);
  const r = M.copiarArrastando(ocupada.movel, base.ids[1], true, 600, 600, 10, false);
  assert.deepEqual(r.ids, [r.id]);
  assert.equal(prateleiras(r.movel).length, 4);
  const arrastada = M.copiarArrastando(ocupada.movel, base.ids[0], true, 600, 300, 10, false);
  assert.equal(arrastada.id, null, 'a arrastada caiu em cima da outra');
  assert.equal(arrastada.ids.length, 1);
  assert.deepEqual(lugar(bloco(arrastada.movel, arrastada.ids[0])), [409, 782, 591]);
});
test('copiar: outra peça vai sozinha com a regra de mover; fundo e id inexistente não fazem nada', () => {
  const { movel, ids: [p], divisoria } = comDivisoria(600);
  const d = M.copiarArrastando(movel, divisoria, true, 600, 600, 10, true);
  assert.deepEqual(d.ids, [d.id]);
  assert.deepEqual(lugar(bloco(d.movel, d.id)), [591, 609, 18]);
  const lat = M.copiarArrastando(movel, 1, false, -91, 600, 10, true);
  assert.deepEqual([bloco(lat.movel, lat.id).y0, bloco(lat.movel, lat.id).y1], [bloco(movel, 1).y0, bloco(movel, 1).y1]);
  for (const id of [5, 999, 'rodape', p + 100]) {
    const r = M.copiarArrastando(movel, id, true, 600, 600, 10, false);
    assert.deepEqual([r.id, r.ids, r.guias], [null, [], []]);
    assert.deepEqual(r.movel, movel);
  }
});

// ---------- fantasma da cópia e ímã na matriz ----------
test('copiar: os fantasmas são todas as cópias pretendidas, mesmo a que cairia em cima da original', () => {
  const { movel, ids: [p] } = comDivisoria(600);
  const longe = M.copiarArrastando(movel, p, false, 600, 760, 10, false);
  assert.deepEqual(longe.fantasmas.map(b => [b.x0, b.x1, b.y0]), [[409, 782, 751]]);
  const emCima = M.copiarArrastando(movel, p, false, 204.5, 603, 10, false);
  assert.deepEqual([emCima.ids, emCima.fantasmas.map(b => [b.x0, b.x1, b.y0])], [[], [[18, 391, 591]]]);
  assert.deepEqual(M.copiarArrastando(movel, 5, false, 600, 600, 10, false).fantasmas, []);
  const duas = comDivisoria(300, 900);
  assert.deepEqual(M.copiarArrastando(duas.movel, duas.ids[0], true, 600, 300, 10, false).fantasmas.map(b => b.y0).sort((a, b) => a - b), [291, 891]);
});
test('copiar: perto da altura da matriz o fantasma alinha nela, com guia, também no mesmo vão (nunca meio por cima)', () => {
  const { movel, ids: [p] } = comDivisoria(600);
  for (const y of [607, 611, 589]) {
    const r = M.copiarArrastando(movel, p, false, 204.5, y, 20, false);
    assert.deepEqual([r.fantasmas[0].y0, r.guias, r.ids], [591, [{ eixo: 'y', mm: 591 }], []], String(y));
  }
  const encostada = M.copiarArrastando(movel, p, false, 204.5, 618, 20, false);
  assert.equal(bloco(encostada.movel, encostada.id).y0, 609, 'o ímã de encostar na peça continua');
  const solta = M.copiarArrastando(movel, p, false, 204.5, 607, 20, true);
  assert.deepEqual(solta.ids, [], 'Alt desliga o ímã e continua impedindo sobreposição');
  const livre = M.copiarArrastando(movel, p, false, 204.5, 619, 20, true);
  assert.equal(bloco(livre.movel, livre.id).y0, 610, 'sem sobreposição, Alt deixa a posição seguir o ponteiro');
});
test('copiar divisória para o vão de cima: perto do prumo da matriz, fica no mesmo prumo, com guia', () => {
  const corte = inserir(caixa(), 'divisaoH', 400, 600);
  const div = inserir(corte.movel, 'divisoria', 300, 300);
  const x0 = bloco(div.movel, div.id).x0;
  const r = M.copiarArrastando(div.movel, div.id, false, x0 + 9 + 7, 900, 10, false);
  assert.deepEqual([bloco(r.movel, r.id).x0, r.guias], [x0, [{ eixo: 'x', mm: x0 }]]);
  assert.equal(r.fantasmas[0].z1, bloco(div.movel, div.id).z1, 'a profundidade é a da matriz');
});
test('copiar a lateral ou o tampo para dentro do caixote: a cópia se encaixa no vão, sem atravessar a casca', () => {
  const m = M.novo({ altura: 1000, largura: 980, profundidade: 500, modelo: 'caixote' }).movel;
  const lateral = m.pecas.find(p => p.tipo === 'lateral').id;
  const r = M.copiarArrastando(m, lateral, false, 490, 500, 10, true);
  assert.equal(r.ids.length, 1, 'a cópia é criada');
  const b = bloco(r.movel, r.id);
  assert.deepEqual([b.x0, b.x1, b.y0, b.y1, b.z0], [481, 499, 18, 982, 9], 'entre a base e o tampo, à frente do fundo');
  assert.equal(r.movel.pecas.find(p => p.id === r.id).tipo, 'divisoria');
  assert.deepEqual(r.virou, { de: 'lateral', para: 'divisoria' });
  assert.deepEqual(lugar(bloco(r.movel, lateral)), [0, 18, 0], 'a original fica');
  const tampo = m.pecas.find(p => p.tipo === 'tampo').id;
  const t = M.copiarArrastando(m, tampo, false, 490, 500, 10, true);
  assert.equal(t.ids.length, 1);
  const bt = bloco(t.movel, t.id);
  assert.deepEqual([bt.x0, bt.x1, bt.y0, bt.y1], [18, 962, 491, 509]);
  assert.deepEqual(t.virou, { de: 'tampo', para: 'prateleira' });
  assert.equal(t.movel.pecas.find(p => p.id === t.id).recuoFrente, 0, 'mantém o recuo da original');
  const fora = M.copiarArrastando(m, lateral, false, -200, 500, 10, true);
  assert.equal(fora.virou, null, 'fora do móvel continua lateral');
});
