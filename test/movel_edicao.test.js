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
  assert.equal(bloco(M.mover(movel, id, -500, 600, 10, true).movel, id).x0, 0);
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
test('móvel reduzido: peça que ficou de fora vira erro e a frente presa a ela não é medida', () => {
  const p = inserir(caixa(), 'prateleira', 400, 900);
  let m = M.prender(com(p.movel, 'porta', 1, 400, 500), p.movel.proximoId, 'cima', p.id);
  const r = M.redimensionar(m, { altura: 600, largura: 800, profundidade: 450 });
  assert.deepEqual(M.resolver(r.movel).erros.map(e => e.id), [p.id]);
  assert.ok(F.medir(r.movel)[0].erro);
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
