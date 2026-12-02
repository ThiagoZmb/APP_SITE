// Produtos prontos: gravar, reabrir, regravar e excluir o item (rotas/ped_orc.js + web_pp_itens), com o banco simulado.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bancoPedOrc, prepararPedOrc } = require('./apoio/bancoPedOrc');
const { semearEspelho } = require('./apoio/ppEspelho');

const PP = { modeloId: 3, versao: 2, respostas: { led: '3000k', tem_touch: true }, cores: { cor_perfil: 'Preto' }, ajustes: [], extras: [] };
const itemPP = (extra = {}) => ({ frente: 'Produto pronto', qtd: 2, largura: 800, altura: 600, profundidade: 0, detalhes: {}, acessorios: [], historico: '', obs: 'parede da sala', valorTela: 544.18, pp: PP, ...extra });
const doc = (tipo, itens, extra = {}) => ({ modo: 'novo', tipo, clienteCodigo: 7, dataEntrega: '2026-12-20', situacao: 'Em Produção', financeiro: 'A Receber', descontoPct: 0, itens, ...extra });
const banco = () => { const b = bancoPedOrc(); semearEspelho(b); return b; };
// item de porta simples (Avulso) para conferir que as outras frentes não mudam
const avulso = () => ({ frente: 'Avulso', qtd: 1, altura: 0, largura: 0, detalhes: { categoria: 'Serviço', avProduto: 'Serviço corte' }, acessorios: [], historico: '' });

test('salvar pedido: linha da lista com a frase e a fotografia em web_pp_itens; nada em itens_v4, vidros, perfis', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Pedido', [itemPP()]));
  assert.equal(r.status, 200);
  const l = b.listaItens[0];
  assert.deepEqual([l.TIPO_PRODUTO, l.PRODUTO, l.QTD, l.UNITARIO, l.TOTAL], ['Produto pronto', 'Espelho iluminado', 2, 544.18, 1088.36]);
  assert.equal(l.DESCRICAO, 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V');
  const pp = b.ppItens[0];
  assert.deepEqual([pp.TIPO, pp.ITEM, pp.MODELO_VERSAO, pp.TEM_PERFIL, pp.TEM_VIDRO], ['Pedido', 1, 2, 1, 1]);
  assert.equal(JSON.parse(pp.DADOS).componentes.length, 5);
  assert.deepEqual([b.itensV4.length, b.vidros.length, b.perfis.length], [0, 0, 0]);
});

test('fotografia: unitarioBase = unitário do motor, sem a % da linha (que fica na PORCENTAGEM da lista)', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ historico: '+10', valorTela: null, percentuais: '+50' })]));
  assert.equal(r.status, 200);
  const dados = JSON.parse(b.ppItens[0].DADOS);
  assert.equal(dados.unitarioBase, 544.18);
  assert.deepEqual([dados.modeloId, dados.medidas], [undefined, { L: 800, A: 600, P: 0 }]);
  // sem valor de tela: vale o calculado com a % do histórico (544,18 × 1,1); a "percentuais" enviada não entra
  assert.equal(b.listaItens[0].UNITARIO, 598.6);
  assert.equal(b.listaItens[0].PORCENTAGEM, '+10');
});

test('reabrir: item com componentes e valor gravados, nunca o percentual', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const texto = await (await chamar('/ped_orc/Orçamento/1')).text();
  const it = JSON.parse(texto).itens[0];
  assert.deepEqual([it.frente, it.valor, it.largura, it.altura, it.pp.versao, it.pp.componentes.length], ['Produto pronto', 544.18, 800, 600, 2, 5]);
  assert.deepEqual([it.origem, it.obs, it.qtd], [{ item: 1, estado: 'intacto' }, 'parede da sala', 2]);
  assert.doesNotMatch(texto, /percentual/);
});

test('reabrir sem valores.ver: a rota recusa (o valor dos componentes nunca sai)', async t => {
  const b = banco();
  const adm = await prepararPedOrc(t, { banco: b });
  await adm.chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const sem = await prepararPedOrc(t, { banco: b, perfil: 'Monta sem valores' });
  const r = await sem.chamar('/ped_orc/Orçamento/1');
  assert.equal(r.status, 403);
  assert.doesNotMatch(await r.text(), /544/);
});

test('atualizar com o item intacto copia a fotografia; excluir apaga', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const dados = b.ppItens[0].DADOS;
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [{ ...aberto.itens[0], valorTela: aberto.itens[0].valor }], { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
  assert.equal(r.status, 200);
  assert.deepEqual(b.ppItens.map(x => [x.NUMERO, x.ITEM, x.DADOS === dados]), [[1, 1, true]]);
  assert.equal((await chamar('/ped_orc/Orçamento/1', 'DELETE')).status, 200);
  assert.equal(b.ppItens.length, 0);
});

test('atualizar mudando a ordem: a fotografia acompanha o item na posição nova', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [avulso(), itemPP()]));
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const [a, p] = aberto.itens;
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [p, a], { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
  assert.equal(r.status, 200);
  assert.deepEqual(b.ppItens.map(x => x.ITEM), [1]);
  assert.deepEqual(b.listaItens.map(x => [x.ITEM, x.TIPO_PRODUTO]), [[1, 'Produto pronto'], [2, 'Serviço']]);
});

test('número reaproveitado: documento NOVO apaga a fotografia órfã do mesmo tipo e número antes de gravar', async t => {
  const b = banco();
  // o VB excluiu o Orçamento 1 sem limpar web_pp_itens: sobrou a linha órfã (a do Pedido 1 não é deste documento)
  b.ppItens.push({ id: 1, TIPO: 'Orçamento', NUMERO: 1, ITEM: 1, MODELO_ID: 3, MODELO_VERSAO: 1, MODELO_NOME: 'Velho', TEM_PERFIL: 0, TEM_VIDRO: 0, DADOS: '{}' },
    { id: 2, TIPO: 'Orçamento', NUMERO: 1, ITEM: 2, MODELO_ID: 3, MODELO_VERSAO: 1, MODELO_NOME: 'Velho', TEM_PERFIL: 0, TEM_VIDRO: 0, DADOS: '{}' },
    { id: 3, TIPO: 'Pedido', NUMERO: 1, ITEM: 1, MODELO_ID: 3, MODELO_VERSAO: 1, MODELO_NOME: 'Outro', TEM_PERFIL: 0, TEM_VIDRO: 0, DADOS: '{}' });
  const { chamar } = await prepararPedOrc(t, { banco: b });
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]))).status, 200);
  assert.deepEqual(b.ppItens.map(x => [x.TIPO, x.NUMERO, x.ITEM, x.MODELO_NOME]), [['Pedido', 1, 1, 'Outro'], ['Orçamento', 1, 1, 'Espelho iluminado']]);
  // documento novo SEM produto pronto não toca em web_pp_itens (nenhuma ida ao banco a mais): a sobra fica, ignorada
  b.ppItens.push({ id: 9, TIPO: 'Orçamento', NUMERO: 2, ITEM: 1, MODELO_ID: 3, MODELO_VERSAO: 1, MODELO_NOME: 'Velho', TEM_PERFIL: 0, TEM_VIDRO: 0, DADOS: '{}' },
    { id: 10, TIPO: 'Orçamento', NUMERO: 2, ITEM: 2, MODELO_ID: 3, MODELO_VERSAO: 1, MODELO_NOME: 'Velho', TEM_PERFIL: 0, TEM_VIDRO: 0, DADOS: '{}' });
  b.f.chamadas.length = 0;
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [avulso()]))).status, 200);
  assert.deepEqual(b.f.chamadas.filter(c => /web_pp_itens/.test(c.sql)), []);
  assert.deepEqual(b.ppItens.map(x => [x.TIPO, x.NUMERO, x.ITEM]), [['Pedido', 1, 1], ['Orçamento', 1, 1], ['Orçamento', 2, 1], ['Orçamento', 2, 2]]);
  // e a sobra não aparece na leitura do documento novo (a impressão digital não muda por causa dela)
  const aberto = await (await chamar('/ped_orc/Orçamento/2')).json();
  assert.equal(aberto.itens[0].frente, 'Avulso');
  // ATUALIZAR acrescentando um produto pronto (na posição 2, a mesma da sobra): as sobras saem antes de gravar, sem colidir na chave única
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [{ ...aberto.itens[0] }, itemPP()], { modo: 'atualizar', numero: 2, impressao: aberto.impressao }));
  assert.equal(r.status, 200);
  assert.deepEqual(b.ppItens.filter(x => x.NUMERO === 2).map(x => [x.ITEM, x.MODELO_NOME]), [[2, 'Espelho iluminado']]);
});

test('documento SEM produto pronto: novo, atualizar, salvar como novo e transformar em pedido não consultam web_pp_itens', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const pp = () => b.f.chamadas.filter(c => /web_pp_itens/.test(c.sql)).map(c => c.sql);
  b.f.chamadas.length = 0;
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [avulso()]))).status, 200);
  assert.deepEqual(pp(), [], 'novo');
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const itens = aberto.itens.map(i => ({ ...i, valorTela: i.valor }));
  b.f.chamadas.length = 0;
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', itens, { modo: 'atualizar', numero: 1, impressao: aberto.impressao }))).status, 200);
  assert.deepEqual(pp(), [], 'atualizar');
  const de = await (await chamar('/ped_orc/Orçamento/1')).json();
  b.f.chamadas.length = 0;
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', de.itens, { origemDocumento: { tipo: 'Orçamento', numero: 1 }, impressao: de.impressao }))).status, 200);
  assert.deepEqual(pp(), [], 'salvar como novo (cópia)');
  b.f.chamadas.length = 0;
  assert.equal((await chamar('/ped_orc/orcamentos/1/virar_pedido', 'POST', { dataPronto: '2026-12-20' })).status, 200);
  // a leitura pelo pool fora da transação (como no GET) continua lendo a fotografia; nada dentro da transação
  assert.deepEqual(pp().filter(s => !/^SELECT \* FROM web_pp_itens/.test(s)), [], 'transformar em pedido');
});

test('documento do VB com fotografia órfã: copiar o item intacto não leva a órfã; regravar sem produto pronto não a toca', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [avulso()]));
  b.ppItens.push({ id: 5, TIPO: 'Orçamento', NUMERO: 1, ITEM: 1, MODELO_ID: 3, MODELO_VERSAO: 1, MODELO_NOME: 'Velho', TEM_PERFIL: 0, TEM_VIDRO: 0, DADOS: '{}' });
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  assert.equal(aberto.itens[0].frente, 'Avulso');
  // cópia para um documento novo (Salvar como novo): a órfã fica para trás
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [aberto.itens[0]], { origemDocumento: { tipo: 'Orçamento', numero: 1 }, impressao: aberto.impressao }));
  assert.equal(r.status, 200);
  assert.deepEqual(b.ppItens.map(x => x.NUMERO), [1]);
  // regravar o próprio documento sem produto pronto não consulta web_pp_itens: a órfã fica (ignorada em tudo) e o documento reabre igual
  b.f.chamadas.length = 0;
  const r2 = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [aberto.itens[0]], { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
  assert.equal(r2.status, 200);
  assert.deepEqual(b.f.chamadas.filter(c => /web_pp_itens/.test(c.sql)), []);
  assert.deepEqual(b.ppItens.map(x => [x.NUMERO, x.ITEM]), [[1, 1]]);
  const de = await (await chamar('/ped_orc/Orçamento/1')).json();
  assert.equal(de.itens[0].frente, 'Avulso');
  // e o mesmo documento ganhando um produto pronto no item 1 (onde está a órfã): a órfã sai antes de gravar
  const r3 = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()], { modo: 'atualizar', numero: 1, impressao: de.impressao }));
  assert.equal(r3.status, 200);
  assert.deepEqual(b.ppItens.map(x => [x.NUMERO, x.ITEM, x.MODELO_NOME]), [[1, 1, 'Espelho iluminado']]);
});

test('item novo/editado com o modelo em outra versão: 409 pedindo recalcular, nada gravado', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ pp: { ...PP, versao: 1 } })]));
  assert.equal(r.status, 409);
  const j = await r.json();
  assert.equal(j.erro, 'modelo_mudou');
  assert.equal(j.item, 1);
  assert.match(j.error, /^Item 1: o modelo "Espelho iluminado" mudou \(versão 1 → 2\)/);
  assert.match(j.error, /Recalcular valor/);
  assert.deepEqual([b.pedOrc.length, b.ppItens.length], [0, 0]);
});

test('sem os dados do produto pronto: 400; modelo inexistente: 422; medida fora do modelo: 400 pelo Livro', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  for (const pp of [undefined, null, 'x', {}, { modeloId: 0 }, { modeloId: '3' }, { modeloId: 2.5 }]) {
    const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ pp })]));
    assert.equal(r.status, 400, JSON.stringify(pp));
    assert.equal((await r.json()).error, 'Item 1: faltam os dados do produto pronto.');
  }
  const r2 = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [avulso(), itemPP({ pp: { ...PP, modeloId: 99 } })]));
  assert.equal(r2.status, 422);
  assert.equal((await r2.json()).error, 'Item 2: modelo de produto pronto não encontrado.');
  const r3 = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ largura: 300 })]));
  assert.equal(r3.status, 400);
  assert.match((await r3.json()).error, /^Item 1: .*Largura/);
  assert.deepEqual([b.pedOrc.length, b.ppItens.length, b.listaItens.length], [0, 0, 0]);
});

test('erro do motor vira 422 com o número do item', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ pp: { ...PP, respostas: { tem_touch: true } } })]));
  assert.equal(r.status, 422);
  assert.equal((await r.json()).error, 'Item 1: Responda a pergunta "LED".');
  assert.equal(b.pedOrc.length, 0);
});

test('modelo inativo continua aceito no servidor', async t => {
  const b = banco();
  b.estado.ppModelos[0].ativo = 0;
  const { chamar } = await prepararPedOrc(t, { banco: b });
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]))).status, 200);
  assert.equal(b.ppItens.length, 1);
});

test('o cliente nunca injeta a fotografia: ppGravado do corpo é ignorado', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const falsa = { modeloId: 3, versao: 2, modeloNome: 'Espelho iluminado', temPerfil: false, temVidro: false, dados: { componentes: [], frase: 'falsa', unitarioBase: 1 } };
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ ppGravado: falsa })]));
  assert.equal(r.status, 200);
  const dados = JSON.parse(b.ppItens[0].DADOS);
  assert.deepEqual([dados.componentes.length, dados.unitarioBase, b.ppItens[0].TEM_PERFIL], [5, 544.18, 1]);
  assert.match(b.listaItens[0].DESCRICAO, /^Espelho iluminado 800 x 600/);
});

test('valor da tela diferente do calculado: grava o da tela e avisa (como as outras frentes)', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const j = await (await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ valorTela: 500 })]))).json();
  assert.deepEqual(j.avisos.precoDivergente.map(d => [d.item, d.valorTela, d.valorCalculado]), [[1, 500, 544.18]]);
  assert.equal(b.listaItens[0].UNITARIO, 500);
});

test('produto zerado depois: o intacto mantém o valor; editado bloqueia citando o componente', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  b.produtos.find(p => p.MODELO === 'Touch').VALOR_FIXO = 0;
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const base = { modo: 'atualizar', numero: 1, impressao: aberto.impressao };
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [{ ...aberto.itens[0], valorTela: aberto.itens[0].valor }], base))).status, 200);
  assert.equal(b.listaItens[0].UNITARIO, 544.18);
  const de = await (await chamar('/ped_orc/Orçamento/1')).json();
  const editado = { ...de.itens[0], origem: { item: 1, estado: 'editado' }, valorTela: 544.18 };
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [editado], { ...base, impressao: de.impressao }));
  assert.equal(r.status, 422);
  assert.match((await r.json()).error, /Componente "Touch"/);
});

test('item editado reaberto (componentes vindos da tela) regrava a fotografia nova', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const de = await (await chamar('/ped_orc/Orçamento/1')).json();
  const editado = { ...de.itens[0], origem: { item: 1, estado: 'editado' }, pp: { ...de.itens[0].pp, respostas: { led: '3000k', tem_touch: false } }, valorTela: null };
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [editado], { modo: 'atualizar', numero: 1, impressao: de.impressao }));
  assert.equal(r.status, 200);
  assert.equal(b.ppItens.length, 1);
  assert.equal(JSON.parse(b.ppItens[0].DADOS).componentes.length, 4);
  assert.equal(b.listaItens[0].DESCRICAO, 'Espelho iluminado 800 x 600 mm com LED 3000K e fonte 24V');
});

test('impressão digital do documento muda quando a fotografia é mexida por fora', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  b.ppItens[0].DADOS += ' ';   // só a fotografia mudou (lista, cabeçalho e itens do VB iguais)
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [{ ...aberto.itens[0], valorTela: aberto.itens[0].valor }], { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
  assert.equal(r.status, 409);
  assert.equal((await r.json()).erro, 'alterado');
});

test('peso: produto pronto fica sem cálculo, como avulso', async t => {
  const { chamar } = await prepararPedOrc(t, { banco: banco() });
  const j = await (await chamar('/peso/itens', 'POST', { itens: [{ frente: 'Produto pronto', qtd: 1 }, { frente: 'Avulso', qtd: 1 }] })).json();
  assert.deepEqual(j.itens[0], j.itens[1]);
  assert.deepEqual(j.itens[0], { pesoPorUnidadeKg: null, pesoKg: null, parcial: false, pendencias: null, motivo: 'sem cálculo de peso para este tipo' });
  assert.equal(j.pesoDocumentoKg, null);
  assert.equal(j.parcial, false);
});

// ---- leituras do documento que não precisam da fotografia (revisão da Task 7) ----
const { carimboItens } = require('../calculo/leitura_vb');
const consultasPP = b => b.f.chamadas.filter(c => /web_pp_itens/.test(c.sql));
const selectsPP = b => consultasPP(b).filter(c => /^SELECT/.test(c.sql));

test('ações sobre o documento (situação, data de pronto, desconto, cancelar, excluir) não leem web_pp_itens', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Pedido', [itemPP()]))).status, 200);
  const acoes = [
    ['/ped_orc/Pedido/1/situacao', 'POST', { situacao: 'Pronto' }],
    ['/ped_orc/Pedido/1/data_pronto', 'POST', { dataPronto: '2026-12-28' }],
    ['/ped_orc/Pedido/1/desconto', 'POST', { descontoPct: 5, conferencia: { descontoPct: 0, total: 1088.36 } }],
    ['/ped_orc/Pedido/1/cancelar', 'POST', {}]
  ];
  for (const [caminho, metodo, corpo] of acoes) {
    b.f.chamadas.length = 0;
    const r = await chamar(caminho, metodo, corpo);
    assert.equal(r.status, 200, caminho);
    assert.deepEqual(consultasPP(b), [], caminho);
  }
  b.f.chamadas.length = 0;
  assert.equal((await chamar('/ped_orc/Pedido/1', 'DELETE')).status, 200);
  assert.deepEqual(selectsPP(b), []);
  assert.equal(b.ppItens.length, 0);   // o DELETE de TABELAS_ITENS continua apagando
});

for (const comPP of [true, false]) {
  test(`impressão do GET confere no salvar, com desenho copiado (releitura do carimbo sem web_pp_itens): ${comPP ? 'com' : 'sem'} produto pronto`, async t => {
    const b = banco();
    const { chamar } = await prepararPedOrc(t, { banco: b });
    assert.equal((await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', comPP ? [avulso(), itemPP()] : [avulso()]))).status, 200);
    // desenho guardado do item 1, com o carimbo atual dos itens
    const doDoc = l => l.filter(x => x.TIPO === 'Orçamento' && x.NUMERO === 1);
    b.desenhos.push({ tipo: 'Orçamento', numero: 1, item: 1, png: 'png', carimbo: carimboItens({ lista: doDoc(b.listaItens), itensV4: doDoc(b.itensV4), furacao: doDoc(b.furacao) }), criado_em: '' });
    for (let vez = 1; vez <= 2; vez++) {
      const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
      b.f.chamadas.length = 0;
      const itens = aberto.itens.map(i => ({ ...i, valorTela: i.valor }));
      const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', itens, { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
      assert.equal(r.status, 200, `vez ${vez}`);
      // só a leitura do documento de origem (impressão + cópia) lê a fotografia, e só se a lista tem produto pronto; a releitura do carimbo do desenho não
      assert.equal(selectsPP(b).length, comPP ? 1 : 0, `vez ${vez}`);
      if (!comPP) assert.deepEqual(consultasPP(b), [], `vez ${vez}: sem produto pronto, nenhuma consulta a web_pp_itens`);
      assert.equal(b.desenhos.length, 1, `vez ${vez}: desenho copiado`);
    }
    assert.equal(b.ppItens.length, comPP ? 1 : 0);
  });
}

test('versão do modelo é conferida antes do Livro; versão ausente aparece como "?"', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ largura: 300, pp: { ...PP, versao: 1 } })]));
  assert.equal(r.status, 409);
  assert.equal((await r.json()).erro, 'modelo_mudou');
  for (const versao of [undefined, 'abc']) {
    const pp = { ...PP, versao };
    const j = await (await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ pp })]))).json();
    assert.match(j.error, /\(versão \? → 2\)/, String(versao));
  }
});

test('bloqueio do Livro no produto pronto traz o mesmo "Para resolver" do validar', async t => {
  const b = banco();
  const { chamar } = await prepararPedOrc(t, { banco: b });
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [avulso(), itemPP({ largura: 300 })]));
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'Item 2: Largura (L) fora do modelo: use de 400 a 1600 mm. Para resolver, abra o item 2 (✏️) e clique em Atualizar.');
});
