process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const { erroDeConexao, esperaDaTentativa, comRepeticao, criarPortao, ESPERAS_MS } = require('../seguranca/subida');

test('erroDeConexao: timeout e recusa são de conexão; erro de SQL, acesso negado e erro sem código não', () => {
  assert.equal(erroDeConexao({ code: 'ETIMEDOUT' }), true);
  assert.equal(erroDeConexao({ code: 'ECONNREFUSED' }), true);
  assert.equal(erroDeConexao({ code: 'ER_CON_COUNT_ERROR' }), true);
  assert.equal(erroDeConexao({ code: 'ER_ACCESS_DENIED_ERROR' }), false);
  assert.equal(erroDeConexao({ code: 'ER_PARSE_ERROR' }), false);
  assert.equal(erroDeConexao(new Error('x')), false);
  assert.equal(erroDeConexao(null), false);
});

test('esperaDaTentativa: cresce e fica na última (120 s)', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 99].map(n => esperaDaTentativa(n)), [5000, 15000, 30000, 60000, 120000, 120000, 120000]);
  assert.equal(esperaDaTentativa(-3), ESPERAS_MS[0]);
});

test('comRepeticao: repete erro de conexão com a espera crescente e devolve o resultado', async () => {
  const esperou = [], falhas = [];
  let n = 0;
  const r = await comRepeticao(async () => { n += 1; if (n < 4) { const e = new Error('segredo'); e.code = 'ETIMEDOUT'; throw e; } return 'ok'; },
    { dormir: async ms => { esperou.push(ms); }, aoFalhar: (err, t, ms) => falhas.push([err.code, t, ms]) });
  assert.equal(r, 'ok');
  assert.equal(n, 4);
  assert.deepEqual(esperou, [5000, 15000, 30000]);
  assert.deepEqual(falhas, [['ETIMEDOUT', 1, 5000], ['ETIMEDOUT', 2, 15000], ['ETIMEDOUT', 3, 30000]]);
});

test('comRepeticao: erro que não é de conexão sobe na hora, sem esperar nem repetir', async () => {
  let n = 0, dormiu = 0;
  const erro = Object.assign(new Error('sql'), { code: 'ER_PARSE_ERROR' });
  await assert.rejects(comRepeticao(async () => { n += 1; throw erro; }, { dormir: async () => { dormiu += 1; } }), e => e === erro);
  assert.equal(n, 1);
  assert.equal(dormiu, 0);
});

test('criarPortao: nasce aberto; fechado responde 503 com Retry-After e não chama o próximo; reabre', () => {
  const p = criarPortao();
  let seguiu = 0;
  const res = { cab: {}, set(k, v) { this.cab[k] = v; return this; }, status(c) { this.codigo = c; return this; }, json(c) { this.corpo = c; return this; } };
  p.middleware({}, res, () => { seguiu += 1; });
  assert.equal(seguiu, 1);
  p.fechar();
  assert.equal(p.aberto, false);
  p.middleware({}, res, () => { seguiu += 1; });
  assert.equal(seguiu, 1);
  assert.equal(res.codigo, 503);
  assert.equal(res.cab['Retry-After'], '30');
  assert.equal(res.corpo.codigo, 'banco_indisponivel');
  p.abrir();
  p.middleware({}, res, () => { seguiu += 1; });
  assert.equal(seguiu, 2);
});

test('descobrirIpDeSaida: devolve o IP; resposta estranha, erro HTTP e falha de rede viram null', async () => {
  const { descobrirIpDeSaida } = require('../seguranca/subida');
  const resp = (ok, texto) => async () => ({ ok, text: async () => texto });
  assert.equal(await descobrirIpDeSaida({ buscar: resp(true, '203.0.113.7\n') }), '203.0.113.7');
  assert.equal(await descobrirIpDeSaida({ buscar: resp(true, '2001:db8::1') }), '2001:db8::1');
  assert.equal(await descobrirIpDeSaida({ buscar: resp(true, '<html>erro</html>') }), null);
  assert.equal(await descobrirIpDeSaida({ buscar: resp(false, '1.2.3.4') }), null);
  assert.equal(await descobrirIpDeSaida({ buscar: async () => { throw new Error('rede'); } }), null);
  assert.equal(await descobrirIpDeSaida({ buscar: null }), null);
});
