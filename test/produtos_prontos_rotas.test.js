// Rotas dos modelos de produtos prontos (banco simulado em test/apoio/bancoProdutosProntos.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { bancoProdutosProntos, prepararProdutosProntos } = require('./apoio/bancoProdutosProntos');
const { criarPoolFalso } = require('./apoio/poolFalso');
const { DEF_ESPELHO, MODELO_ESPELHO, comp } = require('./apoio/ppEspelho');
const { REGEX_VALOR } = require('../seguranca/valores');
const { ErroCadastro } = require('../calculo/precos');
const { lerModelo, lerModelos } = require('../rotas/produtos_prontos');

const NOVO = { nome: 'Espelho iluminado', percentual: 20, definicao: DEF_ESPELHO };
const ITEM = { qtd: 1, largura: 800, altura: 600, profundidade: 0, percentuais: '',
  pp: { respostas: { led: '3000k', tem_touch: true }, cores: { cor_perfil: 'Preto' }, ajustes: [], extras: [] } };
const chaves = (o, saida = []) => {
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (!Array.isArray(o)) saida.push(k); chaves(v, saida); }
  return saida;
};

test('criar, nome repetido e definição inválida', async t => {
  const { banco, chamar } = await prepararProdutosProntos(t, { perfil: 'Administrador' });
  const r = await chamar('/produtos_prontos/modelos', 'POST', NOVO);
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { id: 1, versao: 1 });
  assert.equal(banco.auditoria[0].acao, 'pp_modelo_criado');
  assert.equal((await chamar('/produtos_prontos/modelos', 'POST', { ...NOVO, nome: ' espelho iluminado ' })).status, 409);
  const ruim = await chamar('/produtos_prontos/modelos', 'POST', { ...NOVO, nome: 'Outro', definicao: { ...DEF_ESPELHO, componentes: [] } });
  assert.equal(ruim.status, 400);
  assert.ok(Array.isArray((await ruim.json()).erros));
  for (const corpo of [{ ...NOVO, nome: '' }, { ...NOVO, nome: 'x'.repeat(81) }, { ...NOVO, nome: 'P', percentual: 301 }, { ...NOVO, nome: 'D', definicao: 'texto' }, {}]) {
    const x = await chamar('/produtos_prontos/modelos', 'POST', corpo);
    assert.equal(x.status, 400);
    assert.ok((await x.json()).erros.length);
  }
  assert.equal(banco.modelos.length, 1);
  assert.equal(banco.auditoria.length, 1);
});

test('nome repetido que só o índice do banco pega (ER_DUP_ENTRY) vira 409', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 });
  const execute = banco.f.getConnection;
  banco.f.getConnection = async () => {
    const conn = await execute();
    const original = conn.execute;
    // a consulta prévia não enxerga o outro (gravado no meio do caminho)
    conn.execute = (sql, p) => (/^SELECT id FROM web_pp_modelos/.test(sql) ? Promise.resolve([[], []]) : original(sql, p));
    return conn;
  };
  const { chamar } = await prepararProdutosProntos(t, { banco });
  assert.equal((await chamar('/produtos_prontos/modelos', 'POST', NOVO)).status, 409);
  assert.equal(banco.modelos.length, 1);
});

test('definição com o máximo de componentes e textos longos cabe no limite do corpo', async t => {
  const longo = i => `Componente ${i} `.padEnd(80, 'x');
  const componentes = Array.from({ length: 60 }, (_, i) => comp('c' + i, longo(i), 'ferragem', { produto: 'P'.repeat(200), quantidade: '1' }));
  const definicao = { ...DEF_ESPELHO, componentes, frase: 'Espelho {L} x {A}' };
  const { banco, chamar } = await prepararProdutosProntos(t);
  assert.equal((await chamar('/produtos_prontos/modelos', 'POST', { ...NOVO, definicao })).status, 201);
  assert.equal(JSON.parse(banco.modelos[0].definicao).componentes.length, 60);
});

test('edição concorrente: versão antiga recebe 409 e nada é sobrescrito', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1, versao: 4 });
  const { chamar } = await prepararProdutosProntos(t, { perfil: 'Administrador', banco });
  const ok = await chamar('/produtos_prontos/modelos/1', 'PUT', { ...NOVO, percentual: 25, versao: 4 });
  assert.deepEqual(await ok.json(), { id: 1, versao: 5 });
  const velho = await chamar('/produtos_prontos/modelos/1', 'PUT', { ...NOVO, percentual: 99, versao: 4 });
  assert.equal(velho.status, 409);
  assert.equal((await velho.json()).erro, 'alterado');
  assert.deepEqual([banco.modelos[0].versao, Number(banco.modelos[0].percentual)], [5, 25]);
  assert.equal(banco.auditoria.length, 1);
  assert.equal(banco.auditoria[0].acao, 'pp_modelo_alterado');
  assert.deepEqual(banco.auditoria[0].detalhe, { id: 1, nome: 'Espelho iluminado', versaoDe: 4, versaoPara: 5, percentualDe: 20, percentualPara: 25, qtdComponentes: 5 });
});

test('editar: 404, 400 e nome de outro modelo = 409, sem gravar', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 }); banco.semear.modelo({ id: 2, nome: 'Outro' });
  const { chamar } = await prepararProdutosProntos(t, { banco });
  assert.equal((await chamar('/produtos_prontos/modelos/9', 'PUT', { ...NOVO, nome: 'N', versao: 2 })).status, 404);
  assert.equal((await chamar('/produtos_prontos/modelos/abc', 'PUT', { ...NOVO, versao: 2 })).status, 404);
  assert.equal((await chamar('/produtos_prontos/modelos/1', 'PUT', NOVO)).status, 400);
  assert.equal((await chamar('/produtos_prontos/modelos/1', 'PUT', { ...NOVO, versao: '2' })).status, 400);
  assert.equal((await chamar('/produtos_prontos/modelos/1', 'PUT', { ...NOVO, definicao: null, versao: 2 })).status, 400);
  const repetido = await chamar('/produtos_prontos/modelos/1', 'PUT', { ...NOVO, nome: ' OUTRO ', versao: 2 });
  assert.equal(repetido.status, 409);
  assert.equal((await repetido.json()).erro, undefined);
  assert.deepEqual(banco.modelos.map(m => [m.nome, m.versao]), [['Espelho iluminado', 2], ['Outro', 2]]);
  assert.equal(banco.auditoria.length, 0);
});

test('vendedor lista e abre sem o percentual; ativos=1 esconde inativos; operador sem acesso', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 }); banco.semear.modelo({ id: 2, nome: 'Velho', ativo: 0 });
  const { chamar } = await prepararProdutosProntos(t, { perfil: 'Vendedor', banco });
  const lista = await (await chamar('/produtos_prontos/modelos?ativos=1')).json();
  assert.deepEqual(lista.modelos.map(m => m.nome), ['Espelho iluminado']);
  const um = await (await chamar('/produtos_prontos/modelos/1')).json();
  assert.doesNotMatch(JSON.stringify([lista, um]), /percentual/);
  assert.ok(um.modelo.definicao.componentes.length === 5);
  const todos = await (await chamar('/produtos_prontos/modelos')).json();
  assert.deepEqual(todos.modelos, [{ id: 1, nome: 'Espelho iluminado', ativo: true, versao: 2 }, { id: 2, nome: 'Velho', ativo: false, versao: 2 }]);
  // modelo inativo continua abrindo: orçamentos antigos precisam dele
  assert.equal((await (await chamar('/produtos_prontos/modelos/2')).json()).modelo.ativo, false);
  assert.equal((await chamar('/produtos_prontos/modelos/9')).status, 404);
  assert.equal((await chamar('/produtos_prontos/modelos/1abc')).status, 404);
  for (const [metodo, caminho, corpo] of [['POST', '/produtos_prontos/modelos', NOVO], ['PUT', '/produtos_prontos/modelos/1', { ...NOVO, versao: 2 }],
    ['POST', '/produtos_prontos/modelos/1/ativo', { ativo: false }], ['POST', '/produtos_prontos/modelos/1/duplicar', { nome: 'C' }]]) {
    assert.equal((await chamar(caminho, metodo, corpo)).status, 403, `${metodo} ${caminho}`);
  }
  assert.equal(banco.modelos.length, 2);
});

test('quem gere vê o percentual; sem valores.ver a definição chega inteira; operador recebe 403', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 });
  const adm = await prepararProdutosProntos(t, { banco });
  assert.equal((await (await adm.chamar('/produtos_prontos/modelos')).json()).modelos[0].percentual, 20);
  assert.equal((await (await adm.chamar('/produtos_prontos/modelos/1')).json()).modelo.percentual, 20);
  const semValores = await prepararProdutosProntos(t, { banco, perfil: 'Sem valores' });
  assert.deepEqual((await (await semValores.chamar('/produtos_prontos/modelos/1')).json()).modelo.definicao, DEF_ESPELHO);
  const operador = await prepararProdutosProntos(t, { banco, perfil: 'Operador' });
  for (const caminho of ['/produtos_prontos/modelos', '/produtos_prontos/modelos/1', '/produtos_prontos/produtos']) {
    assert.equal((await operador.chamar(caminho)).status, 403, caminho);
  }
});

test('ativar/inativar, duplicar (cópia inativa) e testar (não grava)', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 });
  const { chamar } = await prepararProdutosProntos(t, { banco });
  let r = await chamar('/produtos_prontos/modelos/1/ativo', 'POST', { ativo: false });
  assert.deepEqual(await r.json(), { id: 1, ativo: false });
  assert.equal(banco.modelos[0].ativo, 0);
  assert.equal(banco.modelos[0].versao, 2);
  assert.equal(banco.auditoria.at(-1).acao, 'pp_modelo_ativo');
  assert.equal((await chamar('/produtos_prontos/modelos/1/ativo', 'POST', { ativo: 'false' })).status, 400);
  assert.equal((await chamar('/produtos_prontos/modelos/9/ativo', 'POST', { ativo: true })).status, 404);
  await chamar('/produtos_prontos/modelos/1/ativo', 'POST', { ativo: true });
  assert.equal(banco.modelos[0].ativo, 1);

  r = await chamar('/produtos_prontos/modelos/1/duplicar', 'POST', { nome: ' Espelho 2 ' });
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { id: 2 });
  const [original, dup] = banco.modelos;
  assert.deepEqual([dup.nome, dup.ativo, dup.versao, Number(dup.percentual)], ['Espelho 2', 0, 1, 20]);
  assert.equal(dup.definicao, original.definicao);
  assert.equal(banco.auditoria.at(-1).acao, 'pp_modelo_duplicado');
  assert.equal((await chamar('/produtos_prontos/modelos/1/duplicar', 'POST', { nome: 'espelho 2' })).status, 409);
  assert.equal((await chamar('/produtos_prontos/modelos/1/duplicar', 'POST', {})).status, 400);
  assert.equal((await chamar('/produtos_prontos/modelos/9/duplicar', 'POST', { nome: 'Z' })).status, 404);
  assert.equal(banco.modelos.length, 2);

  const antes = JSON.stringify([banco.modelos, banco.auditoria]);
  r = await chamar('/produtos_prontos/testar', 'POST', { definicao: DEF_ESPELHO, percentual: 20, item: ITEM });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual([j.soma, j.unitario, j.percentual], [544.18, 544.18, 20]);
  assert.equal(j.frase, 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V');
  assert.equal(j.componentes.length, 5);
  assert.deepEqual(j.avisos, []);
  assert.equal(JSON.stringify([banco.modelos, banco.auditoria]), antes);
});

test('testar: erros viram 400, falha do cadastro 503, e exige gerir + valores.ver', async t => {
  const banco = bancoProdutosProntos();
  const { chamar } = await prepararProdutosProntos(t, { banco });
  const testar = corpo => chamar('/produtos_prontos/testar', 'POST', { definicao: DEF_ESPELHO, percentual: 20, item: ITEM, ...corpo });
  let r = await testar({ definicao: { ...DEF_ESPELHO, componentes: [] } });
  assert.equal(r.status, 400);
  assert.ok((await r.json()).erros.length);
  assert.equal((await testar({ percentual: -1 })).status, 400);
  assert.equal((await testar({ item: null })).status, 400);
  r = await testar({ item: { ...ITEM, largura: 100 } });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /Largura \(L\)/);
  r = await testar({ item: { ...ITEM, pp: { ...ITEM.pp, ajustes: [{ id: 'sumiu', removido: true }] } } });
  assert.equal((await r.json()).avisos.length, 1);

  const original = banco.f.execute;
  const { pool } = require('../index.js');
  pool.execute = async (sql, p) => { if (/FROM cadastro_de_produtos/.test(sql)) throw new Error('caiu'); return original(sql, p); };
  r = await testar({});
  assert.equal(r.status, 503);
  assert.equal((await r.json()).erro, 'erro_cadastro');

  for (const perfil of ['Vendedor', 'Gerir sem valores', 'Operador']) {
    const outro = await prepararProdutosProntos(t, { perfil });
    assert.equal((await outro.chamar('/produtos_prontos/testar', 'POST', { definicao: DEF_ESPELHO, percentual: 20, item: ITEM })).status, 403, perfil);
  }
});

test('busca de produtos: só ativos, até 50, LIKE escapado, sem campo de dinheiro', async t => {
  const banco = bancoProdutosProntos();
  banco.produtos.length = 0;
  banco.semear.produto({ MODELO: 'Perfil 50%', CLASSE: 'Perfis' });
  banco.semear.produto({ MODELO: 'Perfil 500', CLASSE: 'Perfis' });
  banco.semear.produto({ MODELO: 'Perfil 50% velho', SITUACAO: 'Inativo' });
  banco.semear.produto({ MODELO: 'a_b' });
  banco.semear.produto({ MODELO: 'axb' });
  for (let i = 0; i < 60; i++) banco.semear.produto({ MODELO: `Parafuso ${String(i).padStart(2, '0')}` });
  const { chamar } = await prepararProdutosProntos(t, { perfil: 'Vendedor', banco });
  const buscar = async termo => (await (await chamar('/produtos_prontos/produtos?busca=' + encodeURIComponent(termo))).json()).produtos;
  const j = await buscar('50%');
  assert.deepEqual(j, [{ nome: 'Perfil 50%', classe: 'Perfis' }]);
  assert.deepEqual((await buscar('a_b')).map(p => p.nome), ['a_b']);
  const muitos = await buscar('Parafuso');
  assert.equal(muitos.length, 50);
  assert.deepEqual(chaves(muitos).filter(k => REGEX_VALOR.test(k)), []);
  assert.equal((await buscar('')).length, 50);
  const sql = banco.f.chamadas.find(c => /FROM cadastro_de_produtos/.test(c.sql)).sql;
  assert.match(sql, /SITUACAO = 'Ativo'/);
  assert.match(sql, /LIMIT 50/);
  assert.doesNotMatch(sql, /VALOR/);
});

test('lerModelo/lerModelos: JSON ilegível e falha do banco viram ErroCadastro; ids vazios não consultam', async () => {
  const linha = { id: 3, nome: 'Espelho iluminado', ativo: 1, percentual: '20.00', versao: 2, definicao: JSON.stringify(DEF_ESPELHO) };
  const bom = criarPoolFalso([[/FROM web_pp_modelos/, [linha]]]);
  assert.deepEqual(await lerModelo(bom, 3), MODELO_ESPELHO);
  assert.equal(bom.chamadas[0].sql, 'SELECT id, nome, ativo, percentual, versao, definicao FROM web_pp_modelos WHERE id = ?');
  const mapa = await lerModelos(bom, [3, '3', 4]);
  assert.deepEqual(mapa.get(3), MODELO_ESPELHO);
  assert.match(bom.chamadas[1].sql, /WHERE id IN \(\?,\?\)$/);
  assert.deepEqual(bom.chamadas[1].params, [3, 4]);

  const vazio = criarPoolFalso();
  for (const id of [0, -1, 1.5, 'abc', '1abc', null, undefined, [3], true]) assert.equal(await lerModelo(vazio, id), null);
  assert.equal((await lerModelos(vazio, [])).size, 0);
  assert.equal((await lerModelos(vazio, [0, 'x'])).size, 0);
  assert.equal((await lerModelos(vazio, undefined)).size, 0);
  assert.equal(vazio.chamadas.length, 0);
  assert.equal(await lerModelo(vazio, 8), null);

  const ehCadastro = e => e instanceof ErroCadastro && e.origem === 'produtos prontos';
  for (const definicao of ['{quebrado', 'null', '[]']) {
    const ruim = criarPoolFalso([[/FROM web_pp_modelos/, [{ ...linha, definicao }]]]);
    await assert.rejects(lerModelo(ruim, 3), ehCadastro);
    await assert.rejects(lerModelos(ruim, [3]), ehCadastro);
  }
  const caiu = criarPoolFalso([[/FROM web_pp_modelos/, () => { throw new Error('caiu'); }]]);
  await assert.rejects(lerModelo(caiu, 3), ehCadastro);
  await assert.rejects(lerModelos(caiu, [3]), ehCadastro);
});

test('GET de modelo com definição ilegível no banco responde 503 sem detalhe interno', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 }); banco.modelos[0].definicao = '{';
  const { chamar } = await prepararProdutosProntos(t, { banco });
  const r = await chamar('/produtos_prontos/modelos/1');
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { error: 'Erro ao ler o cadastro (produtos prontos).', erro: 'erro_cadastro' });
});

// ---------- códigos gravados travados (perguntas, opções, cores e tipo da pergunta) ----------
const clonar = o => JSON.parse(JSON.stringify(o));
const comDef = muda => { const d = clonar(DEF_ESPELHO); muda(d); return { ...NOVO, definicao: d, versao: 2 }; };

test('modelo gravado: trocar código, tipo ou tirar pergunta/opção/cor = 400 com o nome, nada gravado', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 });
  const { chamar } = await prepararProdutosProntos(t, { banco });
  const antes = JSON.stringify(banco.modelos);
  const casos = [
    [d => { d.perguntas[1].codigo = 'touch_novo'; d.componentes[4].formulas.condicao = 'touch_novo'; }, /tem_touch/],
    [d => { d.perguntas[1] = { codigo: 'tem_touch', rotulo: 'Touch', tipo: 'numero', min: 0, max: 1, padrao: 1, inteiro: true }; }, /tipo/],
    [d => { d.perguntas[0].opcoes.pop(); }, /6000k/],
    [d => { d.perguntas[0].opcoes[1].codigo = '6500k'; }, /6000k/],
    [d => { d.cores = []; d.componentes[0].cor = ''; }, /cor_perfil/]
  ];
  for (const [muda, nome] of casos) {
    const r = await chamar('/produtos_prontos/modelos/1', 'PUT', comDef(muda));
    assert.equal(r.status, 400);
    const j = await r.json();
    assert.match(j.error, nome);
    assert.match(j.error, /duplique o modelo e inative este/);
    assert.ok(Array.isArray(j.erros) && j.erros.length);
  }
  assert.equal(JSON.stringify(banco.modelos), antes);
  assert.equal(banco.auditoria.length, 0);
});

test('modelo gravado: acrescentar pergunta/opção/cor e mudar rótulos, fórmulas e componentes é aceito', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1 });
  const { chamar } = await prepararProdutosProntos(t, { banco });
  const r = await chamar('/produtos_prontos/modelos/1', 'PUT', comDef(d => {
    d.perguntas[0].rotulo = 'Cor da luz';
    d.perguntas[0].opcoes[0].rotulo = 'Quente';
    d.perguntas[0].opcoes.push({ codigo: '4000k', rotulo: '4000K', produto: 'Fita LED 4000K' });
    d.perguntas.push({ codigo: 'gavetas', rotulo: 'Gavetas', tipo: 'numero', min: 0, max: 3, padrao: 0, inteiro: true });
    d.cores.push({ codigo: 'cor_moldura', rotulo: 'Moldura' });
    d.cores[0].rotulo = 'Perfil';
    d.calculos[0].codigo = 'm_led'; d.componentes[2].formulas.comprimento = 'm_led*1000';
    d.componentes.pop(); d.frase = 'Espelho {L} x {A}';
  }));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { id: 1, versao: 3 });
});

test('cópia nunca gravada (versão 1, inativa, sem uso) aceita trocar códigos; com uso em orçamento, não', async t => {
  const banco = bancoProdutosProntos(); banco.semear.modelo({ id: 1, versao: 1, ativo: 0 }); banco.semear.modelo({ id: 2, nome: 'Usado', versao: 1, ativo: 0 });
  banco.ppItens.push({ MODELO_ID: 2 });
  const { chamar } = await prepararProdutosProntos(t, { banco });
  const renomear = d => { d.cores[0].codigo = 'cor_nova'; d.componentes[0].cor = 'cor_nova'; };
  assert.equal((await (await chamar('/produtos_prontos/modelos/1')).json()).modelo.travado, false);
  assert.equal((await (await chamar('/produtos_prontos/modelos/2')).json()).modelo.travado, true);
  const livre = await chamar('/produtos_prontos/modelos/1', 'PUT', { ...comDef(renomear), versao: 1 });
  assert.equal(livre.status, 200);
  assert.equal((await (await chamar('/produtos_prontos/modelos/1')).json()).modelo.travado, true, 'depois de salvar trava');
  const usado = await chamar('/produtos_prontos/modelos/2', 'PUT', { ...comDef(renomear), nome: 'Usado', versao: 1 });
  assert.equal(usado.status, 400);
});
