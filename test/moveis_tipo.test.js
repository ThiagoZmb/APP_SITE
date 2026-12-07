// Biblioteca de móveis com tipo (mdf | estrutura): coluna web_moveis.tipo e validação por tipo nas rotas.
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepararMoveis } = require('./apoio/bancoMoveis');
const { instalarTabelas } = require('../seguranca/instalacao');
const { criarPoolFalso } = require('./apoio/poolFalso');
const M = require('../calculo/movel.js');
const E = require('../calculo/estrutura.js');

const movel = (altura = 1200) => M.novo({ altura, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
const estrutura = (altura = '800') => E.novo({ altura, largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20',
  acabamento: 'Bronze', secao: { largura: 20, altura: 20 } }, () => null).estrutura;
const INVALIDA = 'A estrutura não pôde ser lida.';

test('instalação: CREATE com tipo e ADD COLUMN só quando falta (nunca tabela do VB)', async () => {
  let pool = criarPoolFalso();
  await instalarTabelas(pool);
  const ddl = pool.chamadas.map(c => c.sql).find(s => /CREATE TABLE IF NOT EXISTS/.test(s) && s.includes('`web_moveis`'));
  assert.ok(ddl, 'DDL ausente');
  assert.match(ddl, /nome VARCHAR\(80\) NOT NULL,\s*tipo VARCHAR\(12\) NOT NULL DEFAULT 'mdf',/);
  assert.ok(ddl.includes('UNIQUE KEY uq_movel_nome (nome)'), 'um índice só para o nome');
  const consulta = pool.chamadas.map(c => c.sql).find(s => /information_schema\.COLUMNS/.test(s) && s.includes("'web_moveis'"));
  assert.equal(consulta, "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'web_moveis' AND COLUMN_NAME = 'tipo'");
  const alters = pool.chamadas.map(c => c.sql).filter(s => /^ALTER TABLE web_moveis/.test(s));
  assert.deepEqual(alters, ["ALTER TABLE web_moveis ADD COLUMN tipo VARCHAR(12) NOT NULL DEFAULT 'mdf' AFTER nome"]);
  for (const s of pool.chamadas.map(c => c.sql).filter(s => /^\s*(ALTER|DROP)\b/i.test(s))) assert.match(s, /(ALTER|DROP)\s+TABLE\s+(IF EXISTS\s+)?`?web_/i, s);
  // tabela que já tem a coluna: nenhum ALTER em web_moveis
  pool = criarPoolFalso([[/information_schema\.COLUMNS.*web_moveis/, [{ n: 1 }]]]);
  await instalarTabelas(pool);
  assert.equal(pool.chamadas.filter(c => /^ALTER TABLE web_moveis/.test(c.sql)).length, 0);
});

test('salvar estrutura com tipo; GET /moveis (sem tipo) não a mostra; ?tipo=estrutura mostra; GET /moveis/:id traz tipo', async t => {
  const { banco, chamar } = await prepararMoveis(t);
  assert.equal((await chamar('/moveis', 'POST', { nome: 'Balcão', movel: movel() })).status, 201);
  const r = await chamar('/moveis', 'POST', { nome: 'Prateleira', tipo: 'estrutura', movel: { ...estrutura(), valor: 9 } });
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { id: 2, versao: 1 });
  assert.deepEqual(banco.moveis.map(k => [k.id, k.tipo]), [[1, 'mdf'], [2, 'estrutura']]);
  assert.deepEqual([banco.moveis[1].altura, banco.moveis[1].largura, banco.moveis[1].profundidade], [800, 1200, 400]);
  assert.deepEqual(JSON.parse(banco.moveis[1].dados), estrutura());
  const a = banco.auditoria.at(-1);
  assert.equal(a.acao, 'movel_biblioteca_criado');
  assert.deepEqual(a.detalhe, { id: 2, altura: 800, largura: 1200, profundidade: 400, qtdBarras: estrutura().barras.length, qtdVidros: 0, qtdLeds: 0, qtdAcessorios: 0 });

  const sem = (await (await chamar('/moveis')).json()).moveis;
  assert.deepEqual(sem.map(k => [k.id, k.nome, k.tipo]), [[1, 'Balcão', 'mdf']]);
  const mdf = (await (await chamar('/moveis?tipo=mdf')).json()).moveis;
  assert.deepEqual(mdf.map(k => k.id), [1]);
  const est = (await (await chamar('/moveis?tipo=estrutura')).json()).moveis;
  assert.deepEqual(est.map(k => [k.id, k.nome, k.tipo, k.altura]), [[2, 'Prateleira', 'estrutura', 800]]);
  assert.deepEqual((await (await chamar('/moveis?tipo=estrutura&todos=1')).json()).moveis.map(k => k.id), [2]);

  const um = (await (await chamar('/moveis/2')).json()).movel;
  assert.equal(um.tipo, 'estrutura');
  assert.deepEqual(um.dados, estrutura());
  assert.equal((await (await chamar('/moveis/1')).json()).movel.tipo, 'mdf');

  const ruim = await chamar('/moveis?tipo=vidro');
  assert.equal(ruim.status, 400);
  assert.equal((await ruim.json()).error, 'Tipo de móvel inválido.');
});

test('estrutura inválida = 400; móvel de MDF com tipo estrutura = 400; tipo desconhecido = 400', async t => {
  const { banco, chamar } = await prepararMoveis(t);
  const inval = await chamar('/moveis', 'POST', { nome: 'X', tipo: 'estrutura', movel: { barras: 'não' } });
  assert.equal(inval.status, 400);
  assert.deepEqual(await inval.json(), { error: INVALIDA, erros: [INVALIDA] });
  const mdfComoEstrutura = await chamar('/moveis', 'POST', { nome: 'Y', tipo: 'estrutura', movel: movel() });
  assert.equal(mdfComoEstrutura.status, 400);
  assert.deepEqual((await mdfComoEstrutura.json()).erros, [INVALIDA]);
  const desconhecido = await chamar('/moveis', 'POST', { nome: 'Z', tipo: 'vidro', movel: movel() });
  assert.equal(desconhecido.status, 400);
  assert.equal((await desconhecido.json()).error, 'Tipo de móvel inválido.');
  // estrutura enviada como MDF (sem tipo) também não passa pelo validador do MDF
  assert.equal((await chamar('/moveis', 'POST', { nome: 'W', movel: estrutura() })).status, 400);
  assert.equal(banco.moveis.length, 0);
  assert.equal(banco.auditoria.length, 0);
});

test('PUT valida pelo tipo da linha: mandar um MDF por cima de uma estrutura = 400 e nada muda', async t => {
  const { banco, chamar } = await prepararMoveis(t);
  await chamar('/moveis', 'POST', { nome: 'Prateleira', tipo: 'estrutura', movel: estrutura() });
  const antes = JSON.stringify(banco.moveis);
  const r = await chamar('/moveis/1', 'PUT', { versao: 1, tipo: 'mdf', movel: movel(900) });
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { error: INVALIDA, erros: [INVALIDA] });
  assert.equal(JSON.stringify(banco.moveis), antes);
  assert.equal(banco.auditoria.length, 1);
  // a estrutura certa grava, e o tipo da linha não muda
  const ok = await chamar('/moveis/1', 'PUT', { versao: 1, tipo: 'mdf', movel: estrutura('900') });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { id: 1, versao: 2 });
  assert.deepEqual([banco.moveis[0].tipo, banco.moveis[0].altura], ['estrutura', 900]);
  const a = banco.auditoria.at(-1);
  assert.equal(a.acao, 'movel_biblioteca_alterado');
  assert.deepEqual([a.detalhe.antes.altura, a.detalhe.depois.altura, a.detalhe.depois.qtdBarras], [800, 900, estrutura().barras.length]);
  // um MDF continua validado como MDF
  await chamar('/moveis', 'POST', { nome: 'Balcão', movel: movel() });
  assert.equal((await chamar('/moveis/2', 'PUT', { versao: 1, movel: estrutura() })).status, 400);
  assert.equal(banco.moveis[1].versao, 1);
});

test('nome único entre os tipos: estrutura "Balcão" com MDF "Balcão" existente = 409 nome_repetido', async t => {
  const { banco, chamar } = await prepararMoveis(t);
  await chamar('/moveis', 'POST', { nome: 'Balcão', movel: movel() });
  const r = await chamar('/moveis', 'POST', { nome: 'balcão', tipo: 'estrutura', movel: estrutura() });
  assert.equal(r.status, 409);
  const j = await r.json();
  assert.equal(j.erro, 'nome_repetido');
  // o outro é de outro tipo (não está na lista que a pessoa vê): a mensagem diz qual é
  assert.equal(j.error, 'Já existe um móvel de MDF chamado "balcão". Escolha outro nome.');
  assert.equal(banco.moveis.length, 1);
  // o contrário: MDF com o nome de uma estrutura
  await chamar('/moveis', 'POST', { nome: 'Vitrine', tipo: 'estrutura', movel: estrutura() });
  const m = await chamar('/moveis', 'POST', { nome: 'vitrine', movel: movel() });
  assert.equal(m.status, 409);
  const jm = await m.json();
  assert.equal(jm.erro, 'nome_repetido');
  assert.equal(jm.error, 'Já existe uma estrutura de alumínio chamada "vitrine". Escolha outro nome.');
  // mesmo tipo: a mensagem de sempre
  const e = await chamar('/moveis', 'POST', { nome: 'VITRINE', tipo: 'estrutura', movel: estrutura() });
  assert.equal(e.status, 409);
  assert.equal((await e.json()).error, 'Já existe um móvel chamado "VITRINE". Escolha outro nome.');
  assert.equal(banco.moveis.length, 2);
});
