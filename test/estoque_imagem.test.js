process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { subir } = require('./apoio/servidor');
const { criarPoolFalso } = require('./apoio/poolFalso');
const { app, pool, acesso, sessoes } = require('../index.js');
const { SID_TESTE, aceitarSidDeTeste } = require('./apoio/sessaoFalsa');
const { codigoDoItem, tipoDaImagem } = require('../calculo/estoque_imagem');
aceitarSidDeTeste(sessoes);

const JPEG = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 0xFF, 0xD9]);
const PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0]);
const USUARIOS = {
  1: new Set(['estoque.ver', 'estoque.editar', 'valores.ver']),
  2: new Set(['estoque.ver']),
  3: new Set(['produtos.ver', 'produtos.editar'])
};
const ITEM = [/FROM estoque WHERE CODIGO = \?/, [{ CODIGO: 7, NOME_PRODUTO: 'Perfil', QTD_ESTOQUE: 3 }]];
const semTabela = () => { throw Object.assign(new Error('tabela inexistente'), { code: 'ER_NO_SUCH_TABLE' }); };

async function preparar(t, regras = []) {
  const f = criarPoolFalso(regras);
  pool.execute = f.execute; pool.getConnection = f.getConnection;
  t.mock.method(acesso, 'carregar', async id => USUARIOS[id] &&
    { codigo: id, nome: 'U' + id, cargo: '', empresa: 'ELEGANCE', perfil: { id, nome: 'P' }, estados: [], ativo: true, permissoes: USUARIOS[id] });
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  const s = await subir(app);
  t.after(s.fechar);
  const token = id => jwt.sign({ id, nome: 'U' + id, v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api', expiresIn: '1h' });
  const chamar = (id, caminho, opcoes = {}) => fetch(s.url + caminho, {
    ...opcoes, headers: { Authorization: 'Bearer ' + token(id), ...(opcoes.headers || {}) } });
  const enviar = (id, codigo, corpo, tipo = 'image/jpeg') => chamar(id, '/estoque/imagem/' + codigo, { method: 'PUT', body: corpo, headers: { 'Content-Type': tipo } });
  return { f, chamar, enviar };
}
const gravacoes = f => f.chamadas.filter(c => /INSERT INTO web_estoque_imagens/.test(c.sql));

test('código do item: só inteiro positivo', () => {
  assert.equal(codigoDoItem('7'), 7);
  for (const v of ['0', '-1', '7abc', '1.5', '', undefined, '12345678901']) assert.equal(codigoDoItem(v), null, String(v));
});

test('tipo da imagem pelos bytes', () => {
  assert.equal(tipoDaImagem(JPEG), 'image/jpeg');
  assert.equal(tipoDaImagem(PNG), 'image/png');
  for (const v of [Buffer.from('<html></html>'), Buffer.alloc(0), {}, undefined]) assert.equal(tipoDaImagem(v), null);
});

test('PUT grava JPEG e PNG do item existente na tabela da web, sem tocar na tabela estoque', async t => {
  const { f, enviar } = await preparar(t, [ITEM]);
  assert.equal((await enviar(1, 7, JPEG)).status, 200);
  assert.equal((await enviar(1, 7, PNG, 'image/png')).status, 200);
  assert.equal(gravacoes(f).length, 2);
  assert.equal(gravacoes(f)[0].params[0], 7);
  assert.ok(gravacoes(f)[0].params[1].equals(JPEG));
  assert.ok(!f.chamadas.some(c => /(UPDATE|INSERT INTO|ALTER TABLE)\s+estoque\b/i.test(c.sql)));
});

test('PUT de item inexistente ou código inválido = 404 e nada é gravado', async t => {
  const { f, enviar } = await preparar(t);
  assert.equal((await enviar(1, 999, JPEG)).status, 404);
  assert.equal((await enviar(1, '7abc', JPEG)).status, 404);
  assert.equal(gravacoes(f).length, 0);
});

test('PUT recusa conteúdo que não é imagem, outro Content-Type e mais de 3 MB', async t => {
  const { f, enviar } = await preparar(t, [ITEM]);
  assert.equal((await enviar(1, 7, Buffer.from('isto não é imagem'))).status, 400);
  assert.equal((await enviar(1, 7, JPEG, 'text/plain')).status, 400);
  assert.equal((await enviar(1, 7, Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024)]))).ok, false);
  assert.equal(gravacoes(f).length, 0);
});

test('permissões: ver só lê; sem estoque.ver nem lê', async t => {
  const { enviar, chamar } = await preparar(t, [ITEM, [/SELECT imagem FROM web_estoque_imagens/, [{ imagem: JPEG }]]]);
  assert.equal((await enviar(2, 7, JPEG)).status, 403);
  assert.equal((await chamar(2, '/estoque/imagem/7')).status, 200);
  assert.equal((await chamar(3, '/estoque/imagem/7')).status, 403);
});

test('GET devolve os bytes com o tipo certo e sem cache; sem foto = 404', async t => {
  const { chamar } = await preparar(t, [[/SELECT imagem FROM web_estoque_imagens/, (sql, [c]) => c === 7 ? [{ imagem: PNG }] : []]]);
  const r = await chamar(1, '/estoque/imagem/7');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/png');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.ok(Buffer.from(await r.arrayBuffer()).equals(PNG));
  assert.equal((await chamar(1, '/estoque/imagem/8')).status, 404);
});

test('ficha do item informa temImagem', async t => {
  const { chamar } = await preparar(t, [[/FROM web_estoque_imagens/, [{ codigo: 7 }]], ITEM]);
  assert.equal((await (await chamar(1, '/estoque/item/7')).json()).temImagem, true);
});

test('sem a tabela de fotos a ficha e a lista continuam funcionando', async t => {
  const { chamar, enviar } = await preparar(t, [[/web_estoque_imagens/, semTabela], ITEM, [/FROM estoque/, [{ CODIGO: 7, NOME_PRODUTO: 'Perfil' }]]]);
  const ficha = await chamar(1, '/estoque/item/7');
  assert.equal(ficha.status, 200);
  assert.equal((await ficha.json()).temImagem, false);
  assert.equal((await chamar(1, '/estoque')).status, 200);
  assert.equal((await chamar(1, '/estoque/imagem/7')).status, 404);
  assert.equal((await enviar(1, 7, JPEG)).status, 400);
});

const NOVO = JSON.stringify({ codBarras: '7890000000001', produto: 'Novo', classe: 'Perfil', unidade: 'Vara', valor: 5 });
const salvar = chamar => chamar(1, '/estoque/salvar', { method: 'POST', body: NOVO, headers: { 'Content-Type': 'application/json' } });

test('item novo apaga foto que tenha sobrado no mesmo código', async t => {
  const { f, chamar } = await preparar(t, [[/INSERT INTO estoque/, { insertId: 42 }]]);
  assert.equal((await salvar(chamar)).status, 200);
  assert.deepEqual(f.chamadas.find(c => /DELETE FROM web_estoque_imagens/.test(c.sql)).params, [42]);
});

const passos = f => f.chamadas.map(c => c.sql.match(/^(BEGIN|COMMIT|ROLLBACK)$|INSERT INTO estoque|DELETE FROM web_estoque_imagens/)?.[0]).filter(Boolean);

test('item novo é salvo mesmo sem a tabela de fotos', async t => {
  const { f, chamar } = await preparar(t, [[/web_estoque_imagens/, semTabela], [/INSERT INTO estoque/, { insertId: 42 }]]);
  const r = await salvar(chamar);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).codigo, 42);
  assert.deepEqual(passos(f), ['BEGIN', 'INSERT INTO estoque', 'DELETE FROM web_estoque_imagens', 'COMMIT']);
});

test('falha ao apagar a foto antiga desfaz o item novo', async t => {
  const falha = () => { throw Object.assign(new Error('conexão caiu'), { code: 'ECONNRESET' }); };
  const { f, chamar } = await preparar(t, [[/web_estoque_imagens/, falha], [/INSERT INTO estoque/, { insertId: 42 }]]);
  assert.equal((await salvar(chamar)).status, 500);
  assert.deepEqual(passos(f), ['BEGIN', 'INSERT INTO estoque', 'DELETE FROM web_estoque_imagens', 'ROLLBACK']);
});
