// Rotas da biblioteca de acabamentos (banco simulado em test/apoio/bancoAparencias.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepararAparencias } = require('./apoio/bancoAparencias');
const { CATALOGO, PERFIS_INICIAIS } = require('../seguranca/permissoes');
const { acrescentarPermissoesAcabamentos, instalarTabelas } = require('../seguranca/instalacao');
const { criarPoolFalso } = require('./apoio/poolFalso');

const pintura = extra => ({ lista: 'acabamento', nome: 'Pintura Sólida Alumínio', tipo: 'pintura-brilhante', cor: null, brilho: null, transparencia: null, versao: 0, ...extra });

test('salvar e ler: receitas ativas e cores com referência válida', async t => {
  const { banco, chamar } = await prepararAparencias(t);
  const r = await chamar('/aparencias', 'PUT', pintura({ nome: ' pintura sólida alumínio ' }));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { versao: 1 });
  const j = await (await chamar('/aparencias')).json();
  assert.deepEqual(j.aparencias, [{ lista: 'acabamento', nome: 'Pintura Sólida Alumínio', tipo: 'pintura-brilhante', cor: null, brilho: null, transparencia: null }]);
  assert.deepEqual(j.cores, [{ nome: 'Berlim', hex: '#c62b2b', listavel: true }, { nome: 'Bronzita', hex: '#b8860b', listavel: true }, { nome: '185C PERFIL VIDRO', hex: '#000000', listavel: false }]);
  assert.equal(banco.auditoria[0].acao, 'aparencia_salva');
  assert.equal(banco.auditoria[0].detalhe.antes, null);
});

test('gestão lista os nomes do sistema: acabamentos ativos ou com receita, e os revestimentos', async t => {
  const { chamar } = await prepararAparencias(t);
  await chamar('/aparencias', 'PUT', pintura({ nome: 'Pintura Antiga' }));
  const j = await (await chamar('/aparencias/gestao')).json();
  assert.deepEqual(j.acabamentos.map(a => a.nome), ['Anodizado Preto', 'Pintura Antiga', 'Pintura Sólida Alumínio']);
  assert.deepEqual(j.acabamentos[0], { nome: 'Anodizado Preto', classe: 'Porcentagem AL', situacao: 'Ativo', versao: 0, receita: null });
  assert.equal(j.acabamentos[1].receita.tipo, 'pintura-brilhante');
  assert.deepEqual(j.revestimentos, [{ nome: 'Espelho Prata', versao: 0, receita: null }, { nome: 'Vidro Fumê', versao: 0, receita: null }]);
  assert.equal(j.cores.length, 3);
});

test('vendedor só lê; operador não lê; nada é gravado', async t => {
  const { banco, chamar, trocarPerfil } = await prepararAparencias(t);
  const tentativas = [['/aparencias/gestao', 'GET'], ['/aparencias', 'PUT', pintura()], ['/aparencias/limpar', 'POST', { lista: 'acabamento', nome: 'x', versao: 1 }]];
  trocarPerfil('Vendedor');
  assert.equal((await chamar('/aparencias')).status, 200);
  for (const [c, m, b] of tentativas) assert.equal((await chamar(c, m, b)).status, 403, c);
  trocarPerfil('Operador');
  assert.equal((await chamar('/aparencias')).status, 403);
  for (const [c, m, b] of tentativas) assert.equal((await chamar(c, m, b)).status, 403, c);
  assert.equal(banco.linhas.length, 0);
});

test('nome fora do sistema e corpo inválido = 400 sem gravar', async t => {
  const { banco, chamar } = await prepararAparencias(t);
  for (const corpo of [pintura({ nome: 'Inventado' }), pintura({ lista: 'revestimento' }), pintura({ tipo: 'ouro' }), pintura({ versao: '0' }), pintura({ cor: 'red' })]) {
    const r = await chamar('/aparencias', 'PUT', corpo);
    assert.equal(r.status, 400, JSON.stringify(corpo));
    assert.ok((await r.json()).error);
  }
  assert.equal(banco.linhas.length, 0);
});

test('versão velha = 409 sem sobrescrever', async t => {
  const { banco, chamar } = await prepararAparencias(t);
  await chamar('/aparencias', 'PUT', pintura());
  for (const versao of [0, 5]) {
    const r = await chamar('/aparencias', 'PUT', pintura({ tipo: 'espelho', versao }));
    assert.equal(r.status, 409);
    assert.equal((await r.json()).erro, 'alterado');
  }
  assert.equal((await chamar('/aparencias/limpar', 'POST', { lista: 'acabamento', nome: 'Pintura Sólida Alumínio', versao: 9 })).status, 409);
  assert.deepEqual([banco.linhas[0].tipo, banco.linhas[0].ativo], ['pintura-brilhante', 1]);
});

test('limpar desativa e salvar de novo reaproveita a mesma linha', async t => {
  const { banco, chamar } = await prepararAparencias(t);
  await chamar('/aparencias', 'PUT', pintura());
  const l = await chamar('/aparencias/limpar', 'POST', { lista: 'acabamento', nome: 'Pintura Sólida Alumínio', versao: 1 });
  assert.deepEqual(await l.json(), { versao: 2 });
  assert.deepEqual((await (await chamar('/aparencias')).json()).aparencias, []);
  const g = await (await chamar('/aparencias/gestao')).json();
  const linha = g.acabamentos.find(a => a.nome === 'Pintura Sólida Alumínio');
  assert.deepEqual([linha.versao, linha.receita], [2, null]);
  assert.equal((await chamar('/aparencias', 'PUT', pintura({ tipo: 'anodizado', versao: 2 }))).status, 200);
  assert.deepEqual([banco.linhas.length, banco.linhas[0].ativo, banco.linhas[0].tipo, banco.linhas[0].versao], [1, 1, 'anodizado', 3]);
  assert.deepEqual(banco.auditoria.map(a => a.acao), ['aparencia_salva', 'aparencia_limpa', 'aparencia_salva']);
  assert.equal((await chamar('/aparencias/limpar', 'POST', { lista: 'revestimento', nome: 'Vidro Fumê', versao: 1 })).status, 404);
});

test('só grava na tabela nova e não devolve dinheiro', async t => {
  const { banco, chamar } = await prepararAparencias(t);
  await chamar('/aparencias', 'PUT', pintura());
  const textos = [await (await chamar('/aparencias')).text(), await (await chamar('/aparencias/gestao')).text()];
  for (const sql of banco.sqls) assert.doesNotMatch(sql, /(INSERT\s+(IGNORE\s+)?INTO|UPDATE|DELETE\s+FROM)\s+`?(cores|acabamentos|revestimentos_permitidos)\b/i);
  for (const t2 of textos) assert.doesNotMatch(t2, /valor|preco/i);
});

test('permissão começa só no Administrador e a tabela é criada na subida', async () => {
  const p = CATALOGO.find(c => c.codigo === 'acabamentos.gerir');
  assert.equal(p.area, 'Produtos');
  assert.ok(p.descricao);
  assert.deepEqual(PERFIS_INICIAIS.filter(x => x.permissoes.includes('acabamentos.gerir')).map(x => x.nome), ['Administrador']);
  const f = criarPoolFalso([[/^SELECT id FROM web_auditoria/, () => []], [/^SELECT id FROM web_perfis/, () => [{ id: 1 }]], [/.*/, () => ({ affectedRows: 1 })]]);
  const dadas = [];
  const conectar = f.getConnection;
  f.getConnection = async () => { const c = await conectar(); const ex = c.execute; c.execute = (sql, params) => { if (/web_perfil_permissoes/.test(sql)) dadas.push(params[1]); return ex.call(c, sql, params); }; return c; };
  assert.equal((await acrescentarPermissoesAcabamentos(f)).feito, true);
  assert.deepEqual(dadas, ['acabamentos.gerir']);
  assert.equal(typeof instalarTabelas, 'function');
  const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'seguranca', 'instalacao.js'), 'utf8');
  assert.match(fonte, /CREATE TABLE IF NOT EXISTS \\`web_acabamentos\\`[^]*?UNIQUE KEY uq_acabamento_lista_nome \(lista, nome\)/);
});
