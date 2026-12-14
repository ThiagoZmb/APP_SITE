// POST /fluxo/salvar (gaveta Novo/Editar movimento do financeiro): incluir nunca sobrescreve um lançamento; editar só atualiza o ID informado.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { subir } = require('./apoio/servidor');
const { criarPoolFalso } = require('./apoio/poolFalso');
const { app, pool, acesso, sessoes } = require('../index.js');
const { SID_TESTE, aceitarSidDeTeste } = require('./apoio/sessaoFalsa');
aceitarSidDeTeste(sessoes);

const token = () => jwt.sign({ id: 2, nome: 'Lia', v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api', expiresIn: '1h' });

async function preparar(t, regras) {
  const f = criarPoolFalso(regras);
  pool.execute = f.execute; pool.getConnection = f.getConnection;
  t.mock.method(acesso, 'carregar', async id => ({ codigo: id, nome: 'Lia', cargo: '', empresa: 'ELEGANCE', perfil: null, estados: [], ativo: true,
    permissoes: new Set(['financeiro.lancar', 'financeiro.ver', 'valores.ver']) }));
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  const s = await subir(app);
  t.after(s.fechar);
  const salvar = corpo => fetch(s.url + '/fluxo/salvar', { method: 'POST', body: JSON.stringify(corpo),
    headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' } });
  return { f, salvar };
}

const corpo = extra => ({ id: '', movimento: 'Entrada', nome: 'CLIENTE X', data: '2026-12-01', situacao: 'A Receber', formaPgto: 'PIX', banco: '',
  pedido: '123', pdv: '', preNota: '', notaFiscal: '', valor: 150, observacao: '', codClassificacao: 7, ...extra });
const inserts = f => f.chamadas.filter(c => /^\s*INSERT INTO fluxo_de_caixa/.test(c.sql));
const updates = f => f.chamadas.filter(c => /^\s*UPDATE fluxo_de_caixa/.test(c.sql));
const dup = () => Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY', errno: 1062 });

test('incluir (sem id): INSERT simples, nunca ON DUPLICATE KEY UPDATE', async t => {
  const { f, salvar } = await preparar(t, [[/SELECT MAX\(ID\) AS m FROM fluxo_de_caixa/, [{ m: 41 }]]]);
  const r = await salvar(corpo());
  assert.equal(r.status, 200);
  assert.equal((await r.json()).id, 42);
  const ins = inserts(f);
  assert.equal(ins.length, 1);
  assert.equal(ins[0].params[0], 42);
  assert.ok(!/ON DUPLICATE/i.test(ins[0].sql), 'um lançamento novo nunca pode sobrescrever outro');
  assert.equal(updates(f).length, 0);
});

test('incluir: ID tomado por outro lançamento ao mesmo tempo = tenta o próximo, sem sobrescrever', async t => {
  let maximo = 41, n = 0;
  const { f, salvar } = await preparar(t, [
    [/SELECT MAX\(ID\) AS m FROM fluxo_de_caixa/, () => [{ m: maximo }]],
    [/^\s*INSERT INTO fluxo_de_caixa/, () => { if (++n === 1) { maximo = 42; throw dup(); } return { affectedRows: 1 }; }]]);
  const r = await salvar(corpo());
  assert.equal(r.status, 200);
  assert.equal((await r.json()).id, 43);
  assert.deepEqual(inserts(f).map(c => c.params[0]), [42, 43]);
});

test('incluir: colisão repetida = 409 com mensagem clara e nada sobrescrito', async t => {
  const { f, salvar } = await preparar(t, [
    [/SELECT MAX\(ID\) AS m FROM fluxo_de_caixa/, [{ m: 41 }]],
    [/^\s*INSERT INTO fluxo_de_caixa/, () => { throw dup(); }]]);
  const r = await salvar(corpo());
  assert.equal(r.status, 409);
  assert.match((await r.json()).error, /tente de novo/i);
  assert.ok(inserts(f).every(c => !/ON DUPLICATE/i.test(c.sql)));
  assert.equal(updates(f).length, 0);
});

test('editar (com id): só UPDATE daquele ID, nunca INSERT', async t => {
  const { f, salvar } = await preparar(t, [[/^\s*UPDATE fluxo_de_caixa/, { affectedRows: 1 }]]);
  const r = await salvar(corpo({ id: '77', valor: '200,50', situacao: 'Recebido' }));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).id, 77);
  assert.equal(inserts(f).length, 0);
  const up = updates(f);
  assert.equal(up.length, 1);
  assert.match(up[0].sql, /WHERE ID = \?$/);
  assert.equal(up[0].params.at(-1), 77);
  assert.ok(up[0].params.includes('Recebido'));
});

test('editar um ID que não existe mais = 404 e nada é criado', async t => {
  const { f, salvar } = await preparar(t, [[/^\s*UPDATE fluxo_de_caixa/, { affectedRows: 0 }]]);
  const r = await salvar(corpo({ id: 99999 }));
  assert.equal(r.status, 404);
  assert.match((await r.json()).error, /não encontrado/);
  assert.equal(inserts(f).length, 0);
});

test('id presente mas inválido ("12abc", "abc", negativo, fração) = 400, sem gravar nada; vazio/0/ausente = inclusão', async t => {
  for (const id of ['12abc', 'abc', '-3', -3, '1.5', 'null']) {
    const { f, salvar } = await preparar(t, [[/SELECT MAX\(ID\) AS m FROM fluxo_de_caixa/, [{ m: 41 }]]]);
    const r = await salvar(corpo({ id }));
    assert.equal(r.status, 400, String(id));
    assert.match((await r.json()).error, /registro inválido/i);
    assert.equal(inserts(f).length + updates(f).length, 0, String(id));
  }
  for (const id of ['', 0, '0', undefined, null]) {
    const { f, salvar } = await preparar(t, [[/SELECT MAX\(ID\) AS m FROM fluxo_de_caixa/, [{ m: 41 }]]]);
    const r = await salvar(corpo({ id }));
    assert.equal(r.status, 200, String(id));
    assert.equal(inserts(f).length, 1);
  }
});
