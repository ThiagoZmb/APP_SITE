// Rotas da biblioteca de móveis (banco simulado em test/apoio/bancoMoveis.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepararMoveis } = require('./apoio/bancoMoveis');
const { PERFIS_INICIAIS, CATALOGO } = require('../seguranca/permissoes');
const M = require('../calculo/movel.js');

const movel = (altura = 1200) => M.novo({ altura, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
const NOVO = { nome: 'Balcão', movel: movel() };

test('salvar, listar e abrir; o autor é o usuário do token; a auditoria não leva o JSON', async t => {
  const { banco, chamar } = await prepararMoveis(t);
  const r = await chamar('/moveis', 'POST', { nome: ' Balcão ', movel: { ...movel(), valor: 9, vinculo: 'x' }, criado_por: 99 });
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { id: 1, versao: 1 });
  assert.equal(banco.moveis[0].criado_por, 7);
  assert.doesNotMatch(banco.moveis[0].dados, /valor|vinculo/);
  const { moveis } = await (await chamar('/moveis')).json();
  assert.deepEqual(moveis.map(k => [k.id, k.nome, k.altura, k.largura, k.profundidade, k.autor, k.podeAlterar, k.ativo]), [[1, 'Balcão', 1200, 800, 450, 'Caio', true, true]]);
  assert.equal(moveis[0].dados, undefined);
  const um = (await (await chamar('/moveis/1')).json()).movel;
  assert.equal(um.dados.pecas.length, 5);
  assert.equal(um.versao, 1);
  assert.equal(banco.auditoria[0].acao, 'movel_biblioteca_criado');
  assert.doesNotMatch(JSON.stringify(banco.auditoria), /pecas"|tamponado/);
});

test('só o autor ou quem gerencia altera; outro vendedor lê, salva o próprio e recebe 403', async t => {
  const { banco, chamar, como } = await prepararMoveis(t);
  await chamar('/moveis', 'POST', NOVO);
  como(8, 'Bia', 'Vendedor');
  assert.equal((await chamar('/moveis/1')).status, 200);
  assert.equal((await (await chamar('/moveis')).json()).moveis[0].podeAlterar, false);
  const tentativas = [['/moveis/1', 'PUT', { versao: 1, movel: movel(900) }], ['/moveis/1/renomear', 'POST', { nome: 'Meu', versao: 1 }], ['/moveis/1/ativo', 'POST', { ativo: false }]];
  for (const [c, m, corpo] of tentativas) assert.equal((await chamar(c, m, corpo)).status, 403, c);
  assert.deepEqual([banco.moveis[0].versao, banco.moveis[0].nome, banco.moveis[0].ativo], [1, 'Balcão', 1]);
  assert.equal((await chamar('/moveis', 'POST', { ...NOVO, nome: 'Da Bia' })).status, 201);
  como(9, 'Gil', 'Gestor');
  assert.equal((await chamar('/moveis/1', 'PUT', { versao: 1, movel: movel(900) })).status, 200);
  assert.equal(banco.moveis[0].criado_por, 7, 'o autor não muda');
  como(10, 'Op', 'Operador');
  assert.equal((await chamar('/moveis')).status, 403);
  assert.equal((await chamar('/moveis', 'POST', { ...NOVO, nome: 'Z' })).status, 403);
  assert.equal((await chamar('/moveis/1/ativo', 'POST', { ativo: false })).status, 403);
});

test('salvar por cima sobe a versão; versão velha = 409 sem sobrescrever (também ao renomear)', async t => {
  const { banco, chamar } = await prepararMoveis(t);
  await chamar('/moveis', 'POST', NOVO);
  assert.deepEqual(await (await chamar('/moveis/1', 'PUT', { versao: 1, movel: movel(900) })).json(), { id: 1, versao: 2 });
  const velho = await chamar('/moveis/1', 'PUT', { versao: 1, movel: movel(700) });
  assert.equal(velho.status, 409);
  assert.equal((await velho.json()).erro, 'alterado');
  assert.equal((await chamar('/moveis/1/renomear', 'POST', { nome: 'Outro', versao: 1 })).status, 409);
  assert.deepEqual([banco.moveis[0].altura, banco.moveis[0].nome], [900, 'Balcão']);
  assert.equal(JSON.parse(banco.moveis[0].dados).altura, 900);
  const a = banco.auditoria.at(-1);
  assert.equal(a.acao, 'movel_biblioteca_alterado');
  assert.deepEqual([a.detalhe.antes.altura, a.detalhe.depois.altura], [1200, 900]);
});

test('nome repetido = 409 com mensagem clara, inclusive contra desativado', async t => {
  const { banco, chamar } = await prepararMoveis(t);
  await chamar('/moveis', 'POST', NOVO);
  const r = await chamar('/moveis', 'POST', { ...NOVO, nome: ' balcão ' });
  assert.equal(r.status, 409);
  const j = await r.json();
  assert.equal(j.erro, 'nome_repetido');
  assert.match(j.error, /Já existe um móvel chamado "balcão"/);
  await chamar('/moveis/1/ativo', 'POST', { ativo: false });
  assert.match((await (await chamar('/moveis', 'POST', NOVO)).json()).error, /desativado/);
  await chamar('/moveis', 'POST', { ...NOVO, nome: 'B' });
  assert.equal((await chamar('/moveis/2/renomear', 'POST', { nome: 'BALCÃO', versao: 1 })).status, 409);
  assert.equal(banco.moveis.length, 2);
});

test('desativar e reativar: some da lista; só autor e gestor veem os desativados', async t => {
  const { banco, chamar, como } = await prepararMoveis(t);
  await chamar('/moveis', 'POST', NOVO);
  assert.deepEqual(await (await chamar('/moveis/1/ativo', 'POST', { ativo: false })).json(), { id: 1, versao: 2 });
  const nomes = async c => (await (await chamar(c)).json()).moveis.map(k => k.nome);
  assert.deepEqual(await nomes('/moveis'), []);
  assert.deepEqual(await nomes('/moveis?todos=1'), ['Balcão']);
  como(8, 'Bia', 'Vendedor');
  assert.deepEqual(await nomes('/moveis?todos=1'), []);
  assert.equal((await chamar('/moveis/1')).status, 404);
  como(1, 'Adm', 'Administrador');
  assert.deepEqual(await nomes('/moveis?todos=1'), ['Balcão']);
  assert.equal((await chamar('/moveis/1/ativo', 'POST', { ativo: true })).status, 200);
  assert.deepEqual(await nomes('/moveis'), ['Balcão']);
  assert.equal(banco.moveis.length, 1);
});

test('entrada inválida = 400; id inexistente = 404', async t => {
  const { banco, chamar } = await prepararMoveis(t);
  for (const corpo of [{}, { ...NOVO, nome: '' }, { ...NOVO, movel: null }, { ...NOVO, movel: { ...movel(), altura: -1 } }]) {
    const r = await chamar('/moveis', 'POST', corpo);
    assert.equal(r.status, 400);
    assert.ok((await r.json()).erros.length);
  }
  assert.equal((await chamar('/moveis/1', 'PUT', { movel: movel() })).status, 400);
  assert.equal((await chamar('/moveis/1/renomear', 'POST', { nome: 'x' })).status, 400);
  assert.equal((await chamar('/moveis/1/ativo', 'POST', { ativo: 'sim' })).status, 400);
  for (const c of ['/moveis/9', '/moveis/abc']) assert.equal((await chamar(c)).status, 404);
  assert.equal((await chamar('/moveis/9', 'PUT', { versao: 1, movel: movel() })).status, 404);
  assert.equal(banco.moveis.length, 0);
});

test('permissão moveis_biblioteca.gerir: no catálogo, não administrativa e só no perfil Administrador', () => {
  const p = CATALOGO.find(x => x.codigo === 'moveis_biblioteca.gerir');
  assert.equal(p.area, 'Produtos');
  assert.ok(p.descricao);
  assert.equal(p.administrativa, false);
  assert.ok(PERFIS_INICIAIS.find(x => x.nome === 'Administrador').permissoes.includes('moveis_biblioteca.gerir'));
  for (const nome of ['Interno completo', 'Vendedor', 'Representante', 'Operador']) assert.ok(!PERFIS_INICIAIS.find(x => x.nome === nome).permissoes.includes('moveis_biblioteca.gerir'), nome);
});
