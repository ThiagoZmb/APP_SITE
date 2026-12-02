// Rotas dos kits de porta de correr (banco simulado em test/apoio/bancoKits.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepararKits } = require('./apoio/bancoKits');
const { PERFIS_INICIAIS, CATALOGO } = require('../seguranca/permissoes');

const CONTEUDO = { qtd: 2, obs: '', detalhes: { perfil: 'Perfil X', sistema: 'Sem sistema' }, acessorios: [] };
const NOVO = { nome: 'Closet 2 folhas', conteudo: CONTEUDO };

test('criar, listar e ler; o conteúdo é o validado', async t => {
  const { banco, chamar } = await prepararKits(t);
  const r = await chamar('/kits_correr', 'POST', { nome: ' Closet 2 folhas ', conteudo: { ...CONTEUDO, valor: 999, altura: 2600 } });
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { id: 1, versao: 1 });
  assert.deepEqual(await (await chamar('/kits_correr')).json(), { kits: [{ id: 1, nome: 'Closet 2 folhas', ativo: true, versao: 1 }] });
  const { kit } = await (await chamar('/kits_correr/1')).json();
  assert.equal(kit.conteudo.detalhes.perfil, 'Perfil X');
  assert.equal(kit.conteudo.valor, undefined);
  assert.equal(kit.conteudo.altura, undefined);
  assert.equal(banco.auditoria[0].acao, 'kit_correr_criado');
});

test('vendedor lê e não grava; operador não lê', async t => {
  const { banco, chamar, trocarPerfil } = await prepararKits(t);
  await chamar('/kits_correr', 'POST', NOVO);
  trocarPerfil('Vendedor');
  assert.equal((await chamar('/kits_correr')).status, 200);
  assert.equal((await chamar('/kits_correr/1')).status, 200);
  for (const [caminho, metodo, corpo] of [['/kits_correr', 'POST', { ...NOVO, nome: 'B' }], ['/kits_correr/1', 'PUT', { versao: 1, conteudo: CONTEUDO }],
    ['/kits_correr/1/renomear', 'POST', { nome: 'C' }], ['/kits_correr/1/ativo', 'POST', { ativo: false }]]) {
    assert.equal((await chamar(caminho, metodo, corpo)).status, 403, caminho);
  }
  trocarPerfil('Operador');
  assert.equal((await chamar('/kits_correr')).status, 403);
  assert.equal(banco.kits.length, 1);
  assert.equal(banco.kits[0].versao, 1);
});

test('nome repetido = 409 com o id e a versão do kit existente', async t => {
  const { banco, chamar } = await prepararKits(t);
  await chamar('/kits_correr', 'POST', NOVO);
  const r = await chamar('/kits_correr', 'POST', { ...NOVO, nome: ' closet 2 FOLHAS ' });
  assert.equal(r.status, 409);
  const j = await r.json();
  assert.deepEqual([j.erro, j.id, j.versao], ['nome_repetido', 1, 1]);
  assert.equal(banco.kits.length, 1);
});

test('substituir sobe a versão; versão velha = 409 sem gravar', async t => {
  const { banco, chamar } = await prepararKits(t);
  await chamar('/kits_correr', 'POST', NOVO);
  const novo = { ...CONTEUDO, qtd: 4 };
  assert.deepEqual(await (await chamar('/kits_correr/1', 'PUT', { versao: 1, conteudo: novo })).json(), { id: 1, versao: 2 });
  const velho = await chamar('/kits_correr/1', 'PUT', { versao: 1, conteudo: { ...CONTEUDO, qtd: 9 } });
  assert.equal(velho.status, 409);
  assert.equal((await velho.json()).erro, 'alterado');
  assert.equal(JSON.parse(banco.kits[0].dados).qtd, 4);
  assert.equal(banco.auditoria.at(-1).acao, 'kit_correr_alterado');
});

test('renomear e desativar; inativo some da lista e dá 404 a quem não gere', async t => {
  const { chamar, trocarPerfil } = await prepararKits(t);
  await chamar('/kits_correr', 'POST', NOVO);
  await chamar('/kits_correr', 'POST', { ...NOVO, nome: 'Outro' });
  assert.equal((await chamar('/kits_correr/2/renomear', 'POST', { nome: 'closet 2 folhas' })).status, 409);
  assert.equal((await chamar('/kits_correr/2/renomear', 'POST', { nome: 'Sala' })).status, 200);
  assert.equal((await chamar('/kits_correr/2/ativo', 'POST', { ativo: false })).status, 200);
  assert.equal((await chamar('/kits_correr/2/ativo', 'POST', { ativo: 'não' })).status, 400);
  const nomes = async c => (await (await chamar(c)).json()).kits.map(k => k.nome);
  assert.deepEqual(await nomes('/kits_correr'), ['Closet 2 folhas']);
  assert.deepEqual(await nomes('/kits_correr?todos=1'), ['Closet 2 folhas', 'Sala']);
  assert.equal((await chamar('/kits_correr/2')).status, 200);
  trocarPerfil('Vendedor');
  assert.deepEqual(await nomes('/kits_correr?todos=1'), ['Closet 2 folhas']);
  assert.equal((await chamar('/kits_correr/2')).status, 404);
});

test('conteúdo ou nome inválido = 400; id inexistente = 404', async t => {
  const { banco, chamar } = await prepararKits(t);
  for (const corpo of [{ ...NOVO, nome: '' }, { ...NOVO, conteudo: null }, { ...NOVO, conteudo: { ...CONTEUDO, qtd: 0 } }, {}]) {
    const r = await chamar('/kits_correr', 'POST', corpo);
    assert.equal(r.status, 400);
    assert.ok((await r.json()).erros.length);
  }
  assert.equal((await chamar('/kits_correr/1', 'PUT', { conteudo: CONTEUDO })).status, 400);
  for (const c of ['/kits_correr/9', '/kits_correr/abc']) assert.equal((await chamar(c)).status, 404);
  assert.equal((await chamar('/kits_correr/9', 'PUT', { versao: 1, conteudo: CONTEUDO })).status, 404);
  assert.equal(banco.kits.length, 0);
});

test('permissão kits_correr.gerir: no catálogo, não administrativa e no perfil Administrador', () => {
  const p = CATALOGO.find(x => x.codigo === 'kits_correr.gerir');
  assert.equal(p.area, 'Produtos');
  assert.ok(p.descricao);
  assert.equal(p.administrativa, false);
  assert.ok(PERFIS_INICIAIS.find(x => x.nome === 'Administrador').permissoes.includes('kits_correr.gerir'));
  for (const nome of ['Interno completo', 'Vendedor', 'Representante', 'Operador']) assert.ok(!PERFIS_INICIAIS.find(x => x.nome === nome).permissoes.includes('kits_correr.gerir'), nome);
});
