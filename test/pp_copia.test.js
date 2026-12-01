// Produtos prontos: copiar, renumerar e transformar em pedido levam a fotografia gravada (web_pp_itens), com o banco simulado.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bancoPedOrc, prepararPedOrc } = require('./apoio/bancoPedOrc');
const { semearEspelho } = require('./apoio/ppEspelho');
const OrcamentoPedido = require('../calculo/orcamento_pedido');

const PP = { modeloId: 3, versao: 2, respostas: { led: '3000k', tem_touch: true }, cores: { cor_perfil: 'Preto' }, ajustes: [], extras: [] };
const itemPP = (extra = {}) => ({ frente: 'Produto pronto', qtd: 2, largura: 800, altura: 600, profundidade: 0, detalhes: {}, acessorios: [], historico: '', obs: 'parede da sala', valorTela: 544.18, pp: PP, ...extra });
const doc = (tipo, itens, extra = {}) => ({ modo: 'novo', tipo, clienteCodigo: 7, dataEntrega: '2026-12-20', situacao: 'Em Produção', financeiro: 'A Receber', descontoPct: 0, itens, ...extra });
const banco = () => { const b = bancoPedOrc(); semearEspelho(b); return b; };
const porta = { frente: 'Avulso', qtd: 1, altura: 0, largura: 0, detalhes: { categoria: 'Serviço', avProduto: 'Serviço corte' }, acessorios: [], historico: '', obs: '', valorTela: 25 };
const fotoDe = (b, tipo) => b.ppItens.find(x => x.TIPO === tipo);

test('itemParaGravar: produto pronto leva o pp; as outras frentes não ganham a chave', () => {
  const pp = { modeloId: 3, versao: 2 };
  assert.deepEqual(OrcamentoPedido.itemParaGravar({ frente: 'Produto pronto', qtd: 1, pp, valor: 10 }).pp, pp);
  assert.equal('pp' in OrcamentoPedido.itemParaGravar({ frente: 'Avulso', qtd: 1, valor: 10 }), false);
});

test('remover o item 1 renumera: a fotografia do produto pronto passa a ser o item 1', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [porta, itemPP()]));
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const dados = b.ppItens[0].DADOS;
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [{ ...aberto.itens[1], valorTela: aberto.itens[1].valor }], { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
  assert.equal(r.status, 200);
  assert.deepEqual(b.ppItens.map(x => [x.ITEM, x.DADOS === dados]), [[1, true]]);
  assert.deepEqual(b.listaItens.map(x => [x.ITEM, x.TIPO_PRODUTO]), [[1, 'Produto pronto']]);
});

test('só % e "salvar como novo" a partir do aberto levam a mesma fotografia', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const dados = b.ppItens[0].DADOS;
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  // só %: nova porcentagem sobre o valor gravado; a fotografia não muda
  const soPct = { ...aberto.itens[0], origem: { item: 1, estado: 'so_pct' }, historico: '+10' };
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [soPct], { modo: 'atualizar', numero: 1, impressao: aberto.impressao }));
  assert.equal(r.status, 200);
  const l = b.listaItens.find(x => x.TIPO === 'Orçamento' && x.NUMERO === 1);
  assert.deepEqual([l.UNITARIO, l.PORCENTAGEM], [598.6, '+10']);
  assert.deepEqual(b.ppItens.map(x => [x.NUMERO, x.ITEM, x.DADOS === dados]), [[1, 1, true]]);
  // salvar como novo a partir do aberto: o documento 2 tem a sua linha com a mesma fotografia
  const de = await (await chamar('/ped_orc/Orçamento/1')).json();
  const r2 = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [de.itens[0]], { origemDocumento: { tipo: 'Orçamento', numero: 1 }, impressao: de.impressao }));
  assert.equal(r2.status, 200);
  assert.equal((await r2.json()).numero, 2);
  const dois = b.ppItens.find(x => x.NUMERO === 2);
  assert.deepEqual([dois.TIPO, dois.ITEM, dois.DADOS === dados], ['Orçamento', 1, true]);
  assert.equal(b.ppItens.length, 2);
});

test('transformar em pedido copia a fotografia mesmo com o modelo já mudado', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  Object.assign(b.estado.ppModelos[0], { versao: 3, percentual: '50.00' });
  const r = await chamar('/ped_orc/orcamentos/1/virar_pedido', 'POST', { dataPronto: '2026-12-20' });
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  assert.equal((await r.json()).avisos, undefined, 'valor igual ao da fotografia: sem aviso de divergência');
  const [orc, ped] = ['Orçamento', 'Pedido'].map(tp => fotoDe(b, tp));
  assert.deepEqual([ped.MODELO_VERSAO, ped.DADOS === orc.DADOS], [2, true]);
  assert.deepEqual([ped.NUMERO, ped.ITEM, ped.MODELO_ID, ped.MODELO_NOME, ped.TEM_PERFIL, ped.TEM_VIDRO], [1, 1, 3, 'Espelho iluminado', 1, 1]);
  const l = b.listaItens.find(x => x.TIPO === 'Pedido');
  assert.equal(l.UNITARIO, 544.18);
  assert.deepEqual([l.PRODUTO, l.DESCRICAO, l.QTD, l.TOTAL], ['Espelho iluminado', JSON.parse(orc.DADOS).frase, 2, 1088.36]);
  assert.deepEqual([b.itensV4.length, b.vidros.length, b.perfis.length], [0, 0, 0]);
});

test('transformar em pedido funciona mesmo com o modelo apagado (a fotografia basta)', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [porta, itemPP()]));
  b.estado.ppModelos.length = 0;
  const r = await chamar('/ped_orc/orcamentos/1/virar_pedido', 'POST', { dataPronto: '2026-12-20' });
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  const ped = fotoDe(b, 'Pedido');
  assert.deepEqual([ped.ITEM, ped.DADOS === fotoDe(b, 'Orçamento').DADOS], [2, true]);
  assert.deepEqual(b.listaItens.filter(x => x.TIPO === 'Pedido').map(x => [x.ITEM, x.TIPO_PRODUTO]), [[1, 'Serviço'], [2, 'Produto pronto']]);
});

test('conversão pela tela (tipo trocado, item intacto) também copia', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  Object.assign(b.estado.ppModelos[0], { versao: 3, percentual: '50.00' });
  const it = aberto.itens[0];
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Pedido', [{ ...it, valorTela: it.valor, conversaoDe: { item: 1, estado: 'intacto' }, desenhoDe: 1 }],
    { origemConversao: { tipo: 'Orçamento', numero: 1, impressao: aberto.impressao } }));
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  const [orc, ped] = ['Orçamento', 'Pedido'].map(tp => fotoDe(b, tp));
  assert.deepEqual([ped.MODELO_VERSAO, ped.DADOS === orc.DADOS], [2, true]);
  assert.equal(b.listaItens.find(l => l.TIPO === 'Pedido').UNITARIO, 544.18);
});

test('conversão pela tela com só %: a % e o valor vêm do corpo, a fotografia do orçamento', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP()]));
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const it = aberto.itens[0];
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Pedido', [{ ...it, historico: '+10', valorTela: 598.6, conversaoDe: { item: 1, estado: 'so_pct' } }],
    { origemConversao: { tipo: 'Orçamento', numero: 1, impressao: aberto.impressao } }));
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  const j = await r.json();
  assert.equal(j.avisos, undefined, '598,60 = 544,18 × 1,1: sem divergência');
  const l = b.listaItens.find(x => x.TIPO === 'Pedido');
  assert.deepEqual([l.UNITARIO, l.PORCENTAGEM], [598.6, '+10']);
  assert.equal(fotoDe(b, 'Pedido').DADOS, fotoDe(b, 'Orçamento').DADOS);
});

test('ppGravado vindo do cliente é ignorado: o item é recalculado', async t => {
  const b = banco(); const { chamar } = await prepararPedOrc(t, { banco: b });
  const falso = { MODELO_ID: 3, MODELO_VERSAO: 2, MODELO_NOME: 'X', TEM_PERFIL: 0, TEM_VIDRO: 0, DADOS: '{"frase":"HACK","componentes":[]}' };
  const r = await chamar('/ped_orc/salvar', 'POST', doc('Orçamento', [itemPP({ ppGravado: falso })]));
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(b.ppItens[0].DADOS).componentes.length, 5);
  assert.notEqual(b.listaItens[0].DESCRICAO, 'HACK');
  assert.equal(b.ppItens[0].MODELO_NOME, 'Espelho iluminado');
  // nem num pedido convertido pela tela: o item marcado é remontado do banco e a fotografia falsa some
  const aberto = await (await chamar('/ped_orc/Orçamento/1')).json();
  const it = aberto.itens[0];
  const r2 = await chamar('/ped_orc/salvar', 'POST', doc('Pedido', [{ ...it, valorTela: it.valor, conversaoDe: { item: 1, estado: 'intacto' }, ppGravado: falso }],
    { origemConversao: { tipo: 'Orçamento', numero: 1, impressao: aberto.impressao } }));
  assert.equal(r2.status, 200);
  const ped = fotoDe(b, 'Pedido');
  assert.deepEqual([ped.MODELO_NOME, ped.DADOS === fotoDe(b, 'Orçamento').DADOS], ['Espelho iluminado', true]);
  assert.notEqual(b.listaItens.find(x => x.TIPO === 'Pedido').DESCRICAO, 'HACK');
});
