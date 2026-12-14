// Observações do cliente na tela de orçamentos: rota e janela no meio da tela.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { readFileSync } = require('node:fs');
const { app, pool, acesso, sessoes } = require('../index');
const { subir } = require('./apoio/servidor');
const { SID_TESTE, aceitarSidDeTeste } = require('./apoio/sessaoFalsa');
const ObsCliente = require('../js/obs_cliente');

test('GET /clientes/observacao/:codigo: permissão, estados do usuário e só a observação', async t => {
  aceitarSidDeTeste(sessoes);
  let permissoes = ['orcamentos.criar'], estados = [];
  t.mock.method(acesso, 'carregar', async () => ({ ativo: true, nome: 'Ana', permissoes: new Set(permissoes), estados }));
  t.mock.method(pool, 'execute', async (sql, p) => {
    assert.match(sql, /FROM cadastro_clientes WHERE CODIGO = \?/);
    return [String(p[0]) === '5' ? [{ OBSERVACAO: ' Cobrar antes de produzir \r\nligar ', ESTADO: 'SP' }] : []];
  });
  const servidor = await subir(app);
  t.after(servidor.fechar);
  const token = jwt.sign({ id: 7, nome: 'Ana', v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api' });
  const chamar = codigo => fetch(`${servidor.url}/clientes/observacao/${codigo}`, { headers: { Authorization: 'Bearer ' + token } });
  const ok = await chamar(5);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { observacao: 'Cobrar antes de produzir \r\nligar' });
  assert.equal((await chamar(9)).status, 404);
  estados = ['RJ'];
  assert.equal((await chamar(5)).status, 403);
  estados = []; permissoes = ['estoque.ver'];
  assert.equal((await chamar(5)).status, 403);
});

function tela(respostas) {
  const ouvintes = {}, timers = [];
  const sel = { value: '', selectedOptions: [{ text: 'Cliente A' }], addEventListener: (n, f) => { ouvintes[n] = f; } };
  const el = { textContent: '' };
  const dialogo = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const ids = { 'sel-cliente': sel, 'obs-cliente': dialogo, 'obs-cliente-nome': { textContent: '' }, 'obs-cliente-texto': el, 'obs-cliente-ok': { addEventListener() {} } };
  const win = { document: { getElementById: id => ids[id] }, setTimeout: f => timers.push(f), clearTimeout: n => { timers[n - 1] = null; } };
  const pedidos = [];
  ObsCliente.iniciar(win, async codigo => { pedidos.push(codigo); return respostas[codigo](); });
  const escolher = (codigo, isTrusted = true) => { sel.value = codigo; ouvintes.change({ isTrusted }); };
  const rodar = async () => { for (const f of timers.splice(0)) if (f) f(); await new Promise(setImmediate); await new Promise(setImmediate); };
  return { sel, el, dialogo, pedidos, escolher, rodar };
}

test('janela: abre com o texto quando o usuário escolhe um cliente com observação', async () => {
  const t = tela({ 1: () => ({ observacao: 'Ligar antes' }), 2: () => ({ observacao: '' }) });
  t.escolher('1'); await t.rodar();
  assert.equal(t.dialogo.open, true);
  assert.equal(t.el.textContent, 'Ligar antes');
  t.dialogo.close();
  t.escolher('2'); await t.rodar();
  assert.equal(t.dialogo.open, false);
});

test('janela: digitação no seletor consulta só o último; abrir documento e placeholder não consultam; resposta velha é descartada', async () => {
  let soltar;
  const t = tela({ 1: () => new Promise(r => { soltar = r; }), 2: () => ({ observacao: '' }), 3: () => ({ observacao: 'x' }) });
  t.escolher('3'); t.escolher('2'); await t.rodar();
  assert.deepEqual(t.pedidos, ['2']);
  t.escolher('3', false); t.escolher(''); await t.rodar();
  assert.deepEqual(t.pedidos, ['2']);
  t.escolher('1'); await t.rodar();
  t.escolher('2'); await t.rodar();
  soltar({ observacao: 'atrasada' }); await t.rodar();
  assert.equal(t.dialogo.open, false);
});

test('orcamentos.html: janela e script ligados', () => {
  const html = readFileSync(require.resolve('../orcamentos.html'), 'utf8');
  assert.match(html, /<dialog id="obs-cliente"/);
  assert.match(html, /js\/obs_cliente\.js\?v=/);
  assert.match(html, /ObsCliente\.iniciar\(window/);
});
