process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { subir } = require('./apoio/servidor');
const { criarPoolFalso } = require('./apoio/poolFalso');
const { SID_TESTE, aceitarSidDeTeste } = require('./apoio/sessaoFalsa');
const { app, pool, acesso, sessoes, registro } = require('../index.js');

test('folha de serralheria carrega dados do pedido e gera PDF com a mesma restrição de acesso', async t => {
  aceitarSidDeTeste(sessoes);
  const falso = criarPoolFalso([
    [/FROM ped_orc WHERE NUMERO/, (_sql, [numero, tipo]) => numero === '123' && tipo === 'Pedido' ? [{ RAZAO_SOCIAL: 'Cliente SP' }] : []],
    [/SELECT ESTADO, MEDICAO/, [{ ESTADO: 'SP', MEDICAO: '2,35 m' }]],
    [/SELECT DISTINCT MODELO.*Perfil AC/, [{ MODELO: 'Perfil quadrado' }]],
    [/SELECT NOME_COR, TIPO/, [{ NOME_COR: 'Preto', TIPO: 'Sólida' }, { NOME_COR: 'Outra', TIPO: 'Eletrostática' }]]
  ]);
  t.mock.method(pool, 'execute', falso.execute);
  t.mock.method(acesso, 'carregar', async id => ({
    codigo: id, nome: 'Usuário', ativo: true, perfil: { id, nome: 'Perfil' },
    estados: id === 3 ? ['RJ'] : [],
    permissoes: new Set(id === 2 ? ['pedidos.ver'] : ['pedidos.pdf'])
  }));
  assert.doesNotThrow(() => registro.verificar());
  const servidor = await subir(app);
  t.after(servidor.fechar);
  const chamar = (id, corpo, numero = 123) => {
    const token = jwt.sign({ id, v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api', expiresIn: '1h' });
    return fetch(servidor.url + `/pedidos/${numero}/folha-serralheria`, {
      method: corpo ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined
    });
  };
  const dados = { data: '2026-12-11', materiais: ['Perfil quadrado'], qtd: '3', esmalte: true, obs: 'Conferir medidas' };
  for (const corpo of [undefined, dados]) {
    assert.equal((await chamar(2, corpo)).status, 403);
    assert.equal((await chamar(3, corpo)).status, 403);
    assert.equal((await chamar(1, corpo, 999)).status, 404);
  }
  const formulario = await chamar(1);
  assert.equal(formulario.status, 200);
  assert.deepEqual(await formulario.json(), {
    numero: '123', cliente: 'Cliente SP', medicao: '2,35 m', materiais: ['Perfil quadrado'], cores: ['Preto']
  });
  assert.equal((await chamar(1, { ...dados, qtd: '-3' })).status, 400);
  const pdf = await chamar(1, dados);
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get('content-type'), /^application\/pdf/);
  assert.match(pdf.headers.get('content-disposition'), /Controle_Serralheria_123\.pdf/);
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
});
