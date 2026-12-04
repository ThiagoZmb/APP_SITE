// Distância do puxador gravada com o item (web_puxador_posicao): salvar, reabrir, copiar, transformar, excluir e validar. Banco simulado.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bancoPedOrc, prepararPedOrc } = require('./apoio/bancoPedOrc');

const D = 'Lateral Direita Superior', E = 'Lateral Esquerda Superior';
const porta = (distanciasPux, { qtd = 1, posicoes = [D], detalhes = {}, ...extra } = {}) => ({ frente: 'Porta de giro', qtd, altura: 1000, largura: 400,
  profundidade: 0, soldas: 0, obs: '', furos: { lista: [], lados: [] }, acessorios: [], historico: '', valorTela: 1000,
  detalhes: { perfil: 'Perfil P', acabamento: 'Anodizado', cor: '', puxador: 'Puxador X', tipoPuxador: 'Sobreposto', acabPux: 'Anodizado', corPux: '',
    tamanhoPux: '200', posicao: posicoes[0], posicoesFolhas: posicoes, revestimento: 'Vidro V', corRevest: '', divisor: '', divH: 0, divV: 0,
    ...(distanciasPux ? { distanciasPux } : {}), ...detalhes }, ...extra });
const corpo = (tipo, itens, extra = {}) => ({ modo: 'novo', tipo, clienteCodigo: 7, clienteFinal: 'F', obsGeral: '', descontoPct: 0, itens,
  ...(tipo === 'Pedido' ? { dataEntrega: '2026-12-20', situacao: 'Em Produção', financeiro: 'A Receber' } : {}), ...extra });
const ORC = `/ped_orc/${encodeURIComponent('Orçamento')}`;
const ok = async r => { assert.equal(r.status, 200, JSON.stringify(await r.clone().json())); return r.json(); };

async function preparar(t) {
  const banco = bancoPedOrc();
  const { chamar } = await prepararPedOrc(t, { banco });
  const salvar = async (itens, extra, tipo = 'Orçamento') => ok(await chamar('/ped_orc/salvar', 'POST', corpo(tipo, itens, extra)));
  const abrir = async (n = 1, tipo = 'Orçamento') => ok(await chamar(`/ped_orc/${encodeURIComponent(tipo)}/${n}`));
  const reenviar = j => j.itens.map(({ origem, ...i }) => ({ ...i, valorTela: i.valor }));
  return { banco, chamar, salvar, abrir, reenviar };
}

test('salvar grava a distância e reabrir devolve', async t => {
  const { banco, salvar, abrir } = await preparar(t);
  await salvar([porta([[250]])]);
  assert.deepEqual(banco.puxPos.map(l => [l.TIPO, l.NUMERO, l.ITEM]), [['Orçamento', 1, 1]]);
  const it = (await abrir()).itens[0];
  assert.equal(it.travado, undefined, it.motivo);
  assert.deepEqual(it.detalhes.distanciasPux, [[250]]);
});

test('item sem distância: nenhuma linha gravada e nenhum campo novo ao reabrir', async t => {
  const { banco, salvar, abrir } = await preparar(t);
  await salvar([porta(null)]);
  await salvar([porta([[null]])]);
  assert.equal(banco.puxPos.length, 0);
  assert.equal('distanciasPux' in (await abrir(2)).itens[0].detalhes, false);
});

test('folhas com distâncias diferentes viram linhas diferentes e cada uma volta na sua', async t => {
  const { banco, salvar, abrir } = await preparar(t);
  await salvar([porta([[250], [null], [250]], { qtd: 3, posicoes: [D, D, D] })]);
  assert.deepEqual(banco.itensV4.map(l => l.QTD), [2, 1]);
  const it = (await abrir()).itens[0];
  assert.equal(it.travado, undefined, `${it.motivo} ${it.detalheTecnico}`);
  assert.deepEqual(it.detalhes.distanciasPux, [[250], [250], [null]]);
});

test('salvar de novo sem distância apaga a linha', async t => {
  const { banco, salvar, abrir, reenviar } = await preparar(t);
  await salvar([porta([[250]])]);
  const j = await abrir();
  const [it] = reenviar(j);
  delete it.detalhes.distanciasPux;
  await salvar([it], { modo: 'atualizar', numero: 1, impressao: j.impressao });
  assert.equal(banco.puxPos.length, 0);
});

test('item intacto: atualizar e salvar como novo levam a distância', async t => {
  const { banco, salvar, abrir } = await preparar(t);
  await salvar([porta([[250]])]);
  const j = await abrir();
  await salvar(j.itens, { modo: 'atualizar', numero: 1, impressao: j.impressao });
  assert.deepEqual((await abrir()).itens[0].detalhes.distanciasPux, [[250]]);
  const j2 = await abrir();
  await salvar(j2.itens, { origemDocumento: { tipo: 'Orçamento', numero: 1 }, impressao: j2.impressao });
  assert.deepEqual((await abrir(2)).itens[0].detalhes.distanciasPux, [[250]]);
  assert.equal(banco.puxPos.length, 2);
});

test('virar pedido leva a distância e o orçamento continua com a dele', async t => {
  const { chamar, salvar, abrir } = await preparar(t);
  await salvar([porta([[250]])]);
  await ok(await chamar('/ped_orc/orcamentos/1/virar_pedido', 'POST', { dataPronto: '2026-12-20' }));
  assert.deepEqual((await abrir(1, 'Pedido')).itens[0].detalhes.distanciasPux, [[250]]);
  assert.deepEqual((await abrir(1)).itens[0].detalhes.distanciasPux, [[250]]);
});

test('excluir o documento apaga a distância', async t => {
  const { banco, chamar, salvar } = await preparar(t);
  await salvar([porta([[250]])]);
  await ok(await chamar(`${ORC}/1`, 'DELETE'));
  assert.equal(banco.puxPos.length, 0);
});

test('linha órfã de número reaproveitado não vale para o documento novo e não impede gravar', async t => {
  const { banco, salvar, abrir } = await preparar(t);
  banco.puxPos.push({ id: 1, TIPO: 'Orçamento', NUMERO: 1, ITEM: 1, DADOS: JSON.stringify({ linha: 999999, linhas: [[250]] }) });
  await salvar([porta(null)]);
  assert.equal('distanciasPux' in (await abrir()).itens[0].detalhes, false);
  banco.pedOrc.length = 0; banco.listaItens.length = 0; banco.itensV4.length = 0; // o VB excluiu sem limpar a tabela da web
  await salvar([porta([[300]])]);
  assert.deepEqual((await abrir()).itens[0].detalhes.distanciasPux, [[300]]);
});

test('o preço não muda com a distância', async t => {
  const { banco, salvar } = await preparar(t);
  await salvar([porta(null, { valorTela: null })]);
  await salvar([porta([[250]], { valorTela: null })]);
  assert.equal(banco.listaItens[1].UNITARIO, banco.listaItens[0].UNITARIO);
});

test('distância que passa da folha é recusada e nada é gravado', async t => {
  const { banco, chamar } = await preparar(t);
  const r = await chamar('/ped_orc/salvar', 'POST', corpo('Orçamento', [porta([[900]])]));
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /Folha 1: o puxador a 900 mm não cabe na folha\./);
  assert.equal(banco.pedOrc.length, 0);
});
