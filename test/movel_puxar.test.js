const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../calculo/movel');

const novo = () => M.novo({ altura: 1000, largura: 980, profundidade: 500, modelo: 'caixote' }).movel;
const prateleira = (m = novo(), x = 400) => M.inserir(m, 'prateleira', x, 500);
const bloco = (m, id) => M.blocoLogico(M.resolver(m).blocos, id);
const peca = (m, id) => m.pecas.find(p => p.id === id);

test('ponta direita encurta em mm e a esquerda continua presa', () => {
  const { movel, id } = prateleira();
  const r = M.puxarFace(movel, id, 'x1', 700);
  assert.equal(r.ok, true, r.erro);
  const { x0, x1 } = bloco(r.movel, id);
  assert.deepEqual([x0, x1], [18, 700]);
  assert.deepEqual(peca(r.movel, id).ini, { ref: 1 });
  assert.deepEqual(peca(r.movel, id).fim, { mm: 682 });
  assert.equal(bloco(movel, id).x1, 962);
});

test('arraste além da lateral para na lateral', () => {
  const { movel, id } = prateleira();
  const r = M.puxarFace(movel, id, 'x1', 2000);
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.mm, 962);
  assert.equal(bloco(r.movel, id).x1, 962);
});

test('espessura pula para 15 mm com a face oposta parada', () => {
  const { movel, id } = prateleira();
  const { y0 } = bloco(movel, id);
  const r = M.puxarFace(movel, id, 'y1', y0 + 14);
  assert.equal(r.ok, true, r.erro);
  assert.equal(peca(r.movel, id).espessura, 15);
  assert.equal(bloco(r.movel, id).y0, y0);
  assert.equal(bloco(r.movel, id).y1, y0 + 15);
});

test('frente vira recuo', () => {
  const { movel, id } = prateleira();
  const r = M.puxarFace(movel, id, 'z1', 400);
  assert.equal(r.ok, true, r.erro);
  assert.equal(peca(r.movel, id).recuoFrente, 100);
  assert.equal(bloco(r.movel, id).z1, 400);
});

test('trás cria recuoTras a partir do fundo e voltar a zero apaga a chave', () => {
  const { movel, id } = prateleira(), fundo = bloco(movel, 5).z1;
  const r = M.puxarFace(movel, id, 'z0', fundo + 50);
  assert.equal(r.ok, true, r.erro);
  assert.equal(peca(r.movel, id).recuoTras, 50);
  assert.equal(bloco(r.movel, id).z0, fundo + 50);
  const volta = M.puxarFace(r.movel, id, 'z0', fundo);
  assert.equal(volta.ok, true, volta.erro);
  assert.equal('recuoTras' in peca(volta.movel, id), false);
  assert.equal(bloco(volta.movel, id).z0, fundo);
});

test('lateral puxada para cima cresce o móvel e mantém a base parada', () => {
  const r = M.puxarFace(novo(), 1, 'y1', 1100);
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.movel.altura, 1100);
  assert.equal(bloco(r.movel, 1).y1, 1100);
  assert.equal(bloco(r.movel, 4).y0, 0);
});

test('bloqueada retorna o erro e uma cópia intacta', () => {
  const movel = M.bloquear(novo(), 1);
  const r = M.puxarFace(movel, 1, 'y1', 1100);
  assert.deepEqual(r, { ok: false, erro: 'A peça nº 1 está bloqueada.', movel });
  assert.notEqual(r.movel, movel);
});

test('exato fora do limite falha com uma cópia intacta', () => {
  const { movel, id } = prateleira();
  const r = M.puxarFace(movel, id, 'x1', 963, { exato: true });
  assert.equal(r.ok, false);
  assert.ok(r.erro);
  assert.deepEqual(r.movel, movel);
  assert.notEqual(r.movel, movel);
});

test('ímã prende na face da divisória e devolve a guia', () => {
  const d = M.inserir(novo(), 'divisoria', 500, 500);
  const { movel, id } = prateleira(d.movel, 300), mm = bloco(movel, d.id).x0;
  const r = M.puxarFace(movel, id, 'x1', mm - 6, { tolerancia: 10 });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.mm, mm);
  assert.deepEqual(r.guias, [{ eixo: 'x', mm }]);
});

test('medida exata com meia-esquadria corresponde ao bloco resolvido', () => {
  const { movel } = M.encaixar(novo(), '1|3|x', { tipo: '45' });
  const info = M.infoFace(movel, 3, 'x1');
  assert.equal(info.oposta, 0);
  const r = M.puxarFace(movel, 3, 'x1', info.oposta + 700, { exato: true });
  assert.equal(r.ok, true, r.erro);
  const { x0, x1 } = bloco(r.movel, 3);
  assert.deepEqual([x0, x1], [0, 700]);
  assert.deepEqual(r.movel.encaixes, movel.encaixes);
});

test('infoFace informa as coordenadas e o limite da ponta direita', () => {
  const { movel, id } = prateleira();
  const { ok, eixo, tipo, mm, oposta, max } = M.infoFace(movel, id, 'x1');
  assert.deepEqual({ ok, eixo, tipo, mm, oposta, max }, {
    ok: true, eixo: 'x', tipo: 'comprimento', mm: 962, oposta: 18, max: 962
  });
});

test('crescer pela borda inferior muda a origem e mantém as outras chapas na tela', () => {
  const movel = novo();
  const r = M.puxarFace(movel, 1, 'y0', -100, { exato: true });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.movel.altura, 1100);
  assert.equal(r.mm, -100);
  for (const id of [2, 3, 4, 5]) {
    const antes = bloco(movel, id), depois = bloco(r.movel, id);
    assert.deepEqual([depois.y0 - 100, depois.y1 - 100], [antes.y0, antes.y1]);
  }
});

test('crescer pela frente mantém os outros limites de profundidade', () => {
  const { movel, id } = prateleira();
  const r = M.puxarFace(movel, 1, 'z1', 650, { exato: true });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.movel.profundidade, 650);
  assert.equal(bloco(r.movel, 1).z1, 650);
  for (const outra of [2, 3, 4, 5, id]) {
    const antes = bloco(movel, outra), depois = bloco(r.movel, outra);
    assert.deepEqual([depois.z0, depois.z1], [antes.z0, antes.z1]);
  }
});

test('edição de recuo atrás respeita a profundidade restante e omite zero', () => {
  const { movel, id } = prateleira();
  assert.equal(M.editar(movel, id, 'recuoTras', 471).ok, false);
  const r = M.editar(movel, id, 'recuoTras', 470);
  assert.equal(r.ok, true, r.erro);
  assert.equal(bloco(r.movel, id).z0, 479);
  const volta = M.editar(r.movel, id, 'recuoTras', 0);
  assert.equal(volta.ok, true, volta.erro);
  assert.equal('recuoTras' in peca(volta.movel, id), false);
});
