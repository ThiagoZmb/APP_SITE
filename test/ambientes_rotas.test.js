// Rotas dos ambientes importados do 3D (banco simulado em test/apoio/bancoAmbientes.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepararAmbientes } = require('./apoio/bancoAmbientes');
const { exemplo } = require('./apoio/ambienteExemplo');
const { CATALOGO, PERFIS_INICIAIS } = require('../seguranca/permissoes');
const { acrescentarPermissoesAmbientes } = require('../seguranca/instalacao');
const { criarPoolFalso } = require('./apoio/poolFalso');

const outro = nome => ({ ...exemplo(), nome });

test('criar, listar com os tipos e ler a definição limpa', async t => {
  const { banco, chamar } = await prepararAmbientes(t);
  const r = await chamar('/ambientes', 'POST', { definicao: outro(' Closet ') });
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { id: 1, versao: 1 });
  assert.deepEqual(await (await chamar('/ambientes')).json(), { ambientes: [{ id: 1, nome: 'Closet', ativo: true, versao: 1, tipos: ['divisoria'] }] });
  const { ambiente } = await (await chamar('/ambientes/1')).json();
  assert.equal(ambiente.definicao.nome, 'Closet');
  assert.equal(ambiente.definicao.estrutura.length, 6);
  assert.equal(banco.auditoria[0].acao, 'ambiente_criado');
  assert.equal(JSON.stringify(banco.auditoria[0]).includes('div-esq'), false);
});

test('vendedor lê e não grava; operador não lê', async t => {
  const { banco, chamar, trocarPerfil } = await prepararAmbientes(t);
  await chamar('/ambientes', 'POST', { definicao: exemplo() });
  trocarPerfil('Vendedor');
  assert.equal((await chamar('/ambientes')).status, 200);
  assert.equal((await chamar('/ambientes/1')).status, 200);
  for (const [caminho, metodo, corpo] of [['/ambientes', 'POST', { definicao: outro('B') }], ['/ambientes/1', 'PUT', { versao: 1, definicao: exemplo() }],
    ['/ambientes/1/renomear', 'POST', { nome: 'C' }], ['/ambientes/1/ativo', 'POST', { ativo: false }]]) {
    assert.equal((await chamar(caminho, metodo, corpo)).status, 403, caminho);
  }
  trocarPerfil('Operador');
  assert.equal((await chamar('/ambientes')).status, 403);
  assert.equal(banco.ambientes.length, 1);
  assert.equal(banco.ambientes[0].versao, 1);
});

test('definição inválida = 400 com a lista de erros, sem gravar', async t => {
  const { banco, chamar } = await prepararAmbientes(t);
  for (const definicao of [{ ...exemplo(), encaixes: [] }, { ...exemplo(), script: 'x' }, null, 'texto']) {
    const r = await chamar('/ambientes', 'POST', { definicao });
    assert.equal(r.status, 400);
    const j = await r.json();
    assert.ok(j.erros.length > 0);
  }
  assert.equal(banco.ambientes.length, 0);
});

test('corpo de 150 KB é aceito; arquivo acima de 200 KB é recusado', async t => {
  const { chamar } = await prepararAmbientes(t);
  const grande = JSON.stringify({ definicao: exemplo() }) + ' '.repeat(150 * 1024);
  assert.equal((await chamar('/ambientes', 'POST', grande)).status, 201);
  const enorme = JSON.stringify({ definicao: outro('X'), sobra: 'a'.repeat(320 * 1024) });
  assert.equal((await chamar('/ambientes', 'POST', enorme)).status, 413);
});

test('nome repetido = 409 com o id e a versão do existente', async t => {
  const { banco, chamar } = await prepararAmbientes(t);
  await chamar('/ambientes', 'POST', { definicao: exemplo() });
  const r = await chamar('/ambientes', 'POST', { definicao: outro(' CLOSET ') });
  assert.equal(r.status, 409);
  const j = await r.json();
  assert.deepEqual([j.erro, j.id, j.versao], ['nome_repetido', 1, 1]);
  assert.equal(banco.ambientes.length, 1);
});

test('substituir sobe a versão; versão velha = 409 sem gravar', async t => {
  const { banco, chamar } = await prepararAmbientes(t);
  await chamar('/ambientes', 'POST', { definicao: exemplo() });
  assert.deepEqual(await (await chamar('/ambientes/1', 'PUT', { versao: 1, definicao: outro('Closet novo') })).json(), { id: 1, versao: 2 });
  const velho = await chamar('/ambientes/1', 'PUT', { versao: 1, definicao: outro('Outro') });
  assert.equal(velho.status, 409);
  assert.equal((await velho.json()).erro, 'alterado');
  assert.equal(banco.ambientes[0].nome, 'Closet novo');
  assert.equal(banco.auditoria.at(-1).acao, 'ambiente_alterado');
  assert.equal((await chamar('/ambientes/1', 'PUT', { definicao: exemplo() })).status, 400);
});

test('renomear muda o nome também dentro da definição; nome vazio ou longo = 400', async t => {
  const { banco, chamar } = await prepararAmbientes(t);
  await chamar('/ambientes', 'POST', { definicao: exemplo() });
  assert.equal((await chamar('/ambientes/1/renomear', 'POST', { nome: ' Quarto ' })).status, 200);
  assert.equal(banco.ambientes[0].nome, 'Quarto');
  assert.equal(JSON.parse(banco.ambientes[0].definicao).nome, 'Quarto');
  for (const nome of ['', '  ', 'a'.repeat(81), 5]) assert.equal((await chamar('/ambientes/1/renomear', 'POST', { nome })).status, 400, String(nome));
});

test('inativo some da lista e dá 404 a quem não gerencia; ?todos=1 só para quem gerencia', async t => {
  const { chamar, trocarPerfil } = await prepararAmbientes(t);
  await chamar('/ambientes', 'POST', { definicao: exemplo() });
  assert.equal((await chamar('/ambientes/1/ativo', 'POST', { ativo: 'nao' })).status, 400);
  assert.equal((await chamar('/ambientes/1/ativo', 'POST', { ativo: false })).status, 200);
  assert.deepEqual((await (await chamar('/ambientes')).json()).ambientes, []);
  assert.equal((await (await chamar('/ambientes?todos=1')).json()).ambientes.length, 1);
  assert.equal((await chamar('/ambientes/1')).status, 200);
  trocarPerfil('Vendedor');
  assert.deepEqual((await (await chamar('/ambientes?todos=1')).json()).ambientes, []);
  assert.equal((await chamar('/ambientes/1')).status, 404);
});

test('id inválido ou inexistente = 404', async t => {
  const { chamar } = await prepararAmbientes(t);
  for (const id of ['0', 'abc', '-1', '99']) assert.equal((await chamar(`/ambientes/${id}`)).status, 404, id);
  assert.equal((await chamar('/ambientes/99/ativo', 'POST', { ativo: false })).status, 404);
});

test('definição estragada no banco não derruba a lista', async t => {
  const { banco, chamar } = await prepararAmbientes(t);
  await chamar('/ambientes', 'POST', { definicao: exemplo() });
  banco.ambientes.push({ id: 2, nome: 'Quebrado', ativo: 1, versao: 1, definicao: '{' });
  const r = await chamar('/ambientes');
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).ambientes.map(a => a.tipos), [['divisoria'], []]);
});

test('permissão no catálogo, com descrição, e dada só ao Administrador', async () => {
  const p = CATALOGO.find(c => c.codigo === 'ambientes.gerir');
  assert.deepEqual([p.area, p.nome], ['Produtos', 'Importar e gerenciar ambientes do 3D']);
  assert.ok(p.descricao);
  assert.deepEqual(PERFIS_INICIAIS.filter(x => x.permissoes.includes('ambientes.gerir')).map(x => x.nome), ['Administrador']);
  const pool = criarPoolFalso([[/FROM web_auditoria/, []], [/FROM web_perfis/, [{ id: 1 }]]]);
  assert.equal((await acrescentarPermissoesAmbientes(pool)).feito, true);
  const dadas = pool.chamadas.filter(c => /web_perfil_permissoes/.test(c.sql));
  assert.ok(dadas.length > 0 && dadas.every(c => c.params.includes('ambientes.gerir')));
});

test('a lista não lê as definições guardadas; os encaixes ficam na própria linha', async t => {
  const { banco, chamar } = await prepararAmbientes(t);
  await chamar('/ambientes', 'POST', { definicao: exemplo() });
  assert.equal(banco.ambientes[0].tipos, 'divisoria');
  const novo = exemplo();
  novo.encaixes = [{ ...novo.encaixes[0], tipo: 'vao' }];
  await chamar('/ambientes/1', 'PUT', { versao: 1, definicao: novo });
  banco.f.chamadas.length = 0;
  const { ambientes } = await (await chamar('/ambientes')).json();
  assert.deepEqual(ambientes[0].tipos, ['vao']);
  assert.equal(banco.f.chamadas.some(c => /definicao/.test(c.sql)), false);
});

test('corpo aninhado demais = 400, sem derrubar o servidor', async t => {
  const { banco, chamar } = await prepararAmbientes(t);
  const fundo = '{"definicao":' + '['.repeat(140000) + ']'.repeat(140000) + '}';
  for (const [caminho, metodo] of [['/ambientes', 'POST'], ['/ambientes/1', 'PUT']]) {
    const r = await chamar(caminho, metodo, fundo);
    assert.equal(r.status, 400, metodo);
    assert.ok((await r.json()).error);
  }
  assert.equal(banco.ambientes.length, 0);
});
