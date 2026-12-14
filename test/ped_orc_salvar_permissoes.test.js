// POST /ped_orc/salvar e "transformar em pedido": situação, financeiro e desconto adicional do PEDIDO só MUDAM com a permissão da ação
// (pedidos.situacao, pedidos.cancelar, clientes.receber, pedidos.desconto). Manter o gravado (ou o padrão do documento novo) não exige nada.
// Editar pedido Cancelado, Entregue/Retirado ou Recebido/Sem custo exige a permissão que fecharia esse estado. Desenho de Pedido exige pedidos.criar.
const test = require('node:test');
const assert = require('node:assert/strict');
const { prepararPedOrc, bancoPedOrc } = require('./apoio/bancoPedOrc');
const { pngSolido } = require('./apoio/png');

const giro = (mudar = {}) => ({ frente: 'Porta de giro', qtd: 2, altura: 2000, largura: 500, profundidade: 0, soldas: 0, obs: '',
  furos: { lista: [100, 900], lados: ['Esquerdo', 'Esquerdo'] },
  detalhes: { perfil: 'Perfil P', acabamento: 'Anodizado', cor: 'Preto', puxador: '', revestimento: 'Vidro V', corRevest: 'Incolor',
    divisor: '', divH: 0, divV: 0, posicoesFolhas: ['', ''] },
  acessorios: [{ nome: 'Fechadura', qtd: 1, origem: 'MANUAL' }], historico: '', valorTela: 705.08, ...mudar });
const corpo = (mudar = {}) => ({ modo: 'novo', tipo: 'Orçamento', clienteCodigo: 7, clienteFinal: '', obsGeral: '',
  descontoPct: 0, totalTela: 1410.16, itens: [giro()], ...mudar });
const pedido = (mudar = {}) => corpo({ tipo: 'Pedido', dataEntrega: '2026-11-05', situacao: 'Em Produção', financeiro: 'A Receber', ...mudar });
const salvar = (chamar, c) => chamar('/ped_orc/salvar', 'POST', c);
// pedido já gravado (cabeçalho como o banco devolve: DESCONTO em texto, financeiro com outra caixa)
const gravado = (banco, mudar = {}) => banco.pedOrc.push({ TIPO: 'Pedido', NUMERO: 5, RAZAO_SOCIAL: 'CLIENTE TESTE', DATA: '2026-11-01 10:00:00',
  DATA_PRONTO: '2026-11-05', SITUACAO: 'Em Produção', FINANCEIRO: 'A receber', SUB_TOTAL: 1410.16, DESCONTO: '10.0000', TOTAL: 1269.14, ...mudar });
const atualizar = (mudar = {}) => pedido({ modo: 'atualizar', numero: 5, manterData: true, descontoPct: 10, ...mudar });

test('pedido novo com os padrões (Em Produção, A Receber, sem desconto) não exige nada além de pedidos.criar', async t => {
  const { banco, chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido' });
  const r = await salvar(chamar, pedido());
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(banco.pedOrc.length, 1);
});

test('pedido novo: financeiro diferente de A Receber exige clientes.receber', async t => {
  for (const financeiro of ['Recebido', 'Sem custo']) {
    const { banco, chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido' });
    const r = await salvar(chamar, pedido({ financeiro }));
    assert.equal(r.status, 403, financeiro);
    const j = await r.json();
    assert.match(j.error, /financeiro/i);
    assert.deepEqual(j.faltando, ['clientes.receber']);
    assert.equal(banco.pedOrc.length, 0, 'nada é gravado');
  }
});

test('pedido novo: situação Entregue/Retirado exige pedidos.situacao; Cancelado exige pedidos.cancelar', async t => {
  for (const [situacao, falta] of [['Entregue', 'pedidos.situacao'], ['Retirado', 'pedidos.situacao'], ['Cancelado', 'pedidos.cancelar']]) {
    const { banco, chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido' });
    const r = await salvar(chamar, pedido({ situacao }));
    assert.equal(r.status, 403, situacao);
    const j = await r.json();
    assert.match(j.error, /situação/i);
    assert.deepEqual(j.faltando, [falta]);
    assert.equal(banco.pedOrc.length, 0);
  }
});

test('pedido novo com desconto adicional exige pedidos.desconto', async t => {
  const { banco, chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido' });
  const r = await salvar(chamar, pedido({ descontoPct: 100 }));
  assert.equal(r.status, 403);
  const j = await r.json();
  assert.match(j.error, /desconto/i);
  assert.deepEqual(j.faltando, ['pedidos.desconto']);
  assert.equal(banco.pedOrc.length, 0);
});

test('orçamento: o desconto adicional continua livre para quem monta orçamento (Vendedor)', async t => {
  const { banco, chamar } = await prepararPedOrc(t, { perfil: 'Vendedor' });
  const r = await salvar(chamar, corpo({ descontoPct: 15 }));
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(Number(banco.pedOrc[0].DESCONTO), 15);
});

test('Administrador muda situação, financeiro e desconto pelo salvar como antes', async t => {
  const { banco, chamar } = await prepararPedOrc(t);
  const r = await salvar(chamar, pedido({ situacao: 'Entregue', financeiro: 'Recebido', descontoPct: 5 }));
  assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual([banco.pedOrc[0].SITUACAO, banco.pedOrc[0].FINANCEIRO, Number(banco.pedOrc[0].DESCONTO)], ['Entregue', 'Recebido', 5]);
});

test('atualizar mantendo o que está gravado (desconto 10, "A receber") não exige permissão a mais', async t => {
  const banco = bancoPedOrc(); gravado(banco);
  const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
  const r = await salvar(chamar, atualizar());
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(Number(banco.pedOrc[0].DESCONTO), 10);
});

test('pedido antigo com situação e financeiro vazios: escolher Em Produção / A Receber ao editar não exige permissão', async t => {
  const banco = bancoPedOrc(); gravado(banco, { SITUACAO: '', FINANCEIRO: null });
  const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
  const r = await salvar(chamar, atualizar());
  assert.equal(r.status, 200, await r.clone().text());
});

test('atualizar mudando desconto, financeiro ou situação exige a permissão de cada ação; nada muda', async t => {
  const casos = [[{ descontoPct: 15 }, 'pedidos.desconto'], [{ financeiro: 'Recebido' }, 'clientes.receber'],
    [{ situacao: 'Retirado' }, 'pedidos.situacao'], [{ situacao: 'Cancelado' }, 'pedidos.cancelar']];
  for (const [mudar, falta] of casos) {
    const banco = bancoPedOrc(); gravado(banco);
    const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
    const r = await salvar(chamar, atualizar(mudar));
    assert.equal(r.status, 403, falta);
    assert.deepEqual((await r.json()).faltando, [falta]);
    assert.deepEqual([banco.pedOrc[0].SITUACAO, banco.pedOrc[0].FINANCEIRO, banco.pedOrc[0].DESCONTO], ['Em Produção', 'A receber', '10.0000'], 'nada muda');
  }
});

test('editar pedido Cancelado, Entregue ou Recebido exige a permissão daquele estado, mesmo sem mudar nada', async t => {
  const casos = [[{ SITUACAO: 'Cancelado' }, { situacao: 'Cancelado' }, 'pedidos.cancelar'], [{ SITUACAO: 'Entregue' }, { situacao: 'Entregue' }, 'pedidos.situacao'],
    [{ FINANCEIRO: 'Recebido' }, { financeiro: 'Recebido' }, 'clientes.receber']];
  for (const [noBanco, noCorpo, falta] of casos) {
    const banco = bancoPedOrc(); gravado(banco, noBanco);
    const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
    const r = await salvar(chamar, atualizar(noCorpo));
    assert.equal(r.status, 403, falta);
    const j = await r.json();
    assert.match(j.error, /pedido nº 5/);
    assert.deepEqual(j.faltando, [falta]);
    assert.equal(banco.listaItens.length, 0, 'itens não regravados');
  }
});

test('o mesmo pedido Recebido pode ser editado por quem tem clientes.receber', async t => {
  const banco = bancoPedOrc(); gravado(banco, { FINANCEIRO: 'Recebido' });
  const { chamar } = await prepararPedOrc(t, { banco });
  const r = await salvar(chamar, atualizar({ financeiro: 'Recebido' }));
  assert.equal(r.status, 200, await r.clone().text());
});

test('orçamento virando pedido pela tela: o desconto do orçamento acompanha sem pedidos.desconto; outro desconto exige', async t => {
  const banco = bancoPedOrc();
  const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
  assert.equal((await salvar(chamar, corpo({ descontoPct: 12 }))).status, 200);
  const conv = mudar => pedido({ descontoPct: 12, origemConversao: { tipo: 'Orçamento', numero: 1, impressao: 'x' }, ...mudar });
  const ok = await salvar(chamar, conv());
  assert.equal(ok.status, 200, await ok.clone().text());
  assert.equal(Number(banco.pedOrc.find(p => p.TIPO === 'Pedido').DESCONTO), 12);
  const outro = await salvar(chamar, conv({ descontoPct: 20 }));
  assert.equal(outro.status, 403);
  assert.deepEqual((await outro.json()).faltando, ['pedidos.desconto']);
});

test('transformar em pedido (menu): financeiro Recebido exige clientes.receber; o padrão passa e leva o desconto do orçamento', async t => {
  const banco = bancoPedOrc();
  const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
  assert.equal((await salvar(chamar, corpo({ descontoPct: 12 }))).status, 200);
  const recebido = await chamar('/ped_orc/orcamentos/1/virar_pedido', 'POST', { dataPronto: '2026-11-05', financeiro: 'Recebido' });
  assert.equal(recebido.status, 403);
  assert.deepEqual((await recebido.json()).faltando, ['clientes.receber']);
  assert.equal(banco.pedOrc.filter(p => p.TIPO === 'Pedido').length, 0);
  const padrao = await chamar('/ped_orc/orcamentos/1/virar_pedido', 'POST', { dataPronto: '2026-11-05' });
  assert.equal(padrao.status, 200, await padrao.clone().text());
  assert.equal(Number(banco.pedOrc.find(p => p.TIPO === 'Pedido').DESCONTO), 12);
});

test('desenho de item de PEDIDO exige pedidos.criar; de orçamento continua com orcamentos.salvar', async t => {
  const banco = bancoPedOrc();
  const { chamar, chamarBruto } = await prepararPedOrc(t, { perfil: 'Vendedor', banco });
  assert.equal((await salvar(chamar, corpo())).status, 200);
  banco.pedOrc.push({ TIPO: 'Pedido', NUMERO: 9, RAZAO_SOCIAL: 'CLIENTE TESTE' });
  banco.listaItens.push({ TIPO: 'Pedido', NUMERO: 9, ITEM: 1, id: 1 });
  const ped = await chamarBruto('/ped_orc/Pedido/9/desenho/1', 'PUT', pngSolido(10, 20), 'image/png');
  assert.equal(ped.status, 403);
  assert.deepEqual((await ped.json()).faltando, ['pedidos.criar']);
  const orc = await chamarBruto('/ped_orc/Orçamento/1/desenho/1', 'PUT', pngSolido(10, 20), 'image/png');
  assert.equal(orc.status, 200, await orc.clone().text());
  assert.deepEqual(banco.desenhos.map(d => d.tipo), ['Orçamento']);
});

test('desconto herdado só vale de origem que existe e é do MESMO cliente; outra origem = exige pedidos.desconto', async t => {
  const banco = bancoPedOrc();
  banco.pedOrc.push({ TIPO: 'Orçamento', NUMERO: 3, RAZAO_SOCIAL: 'LOJA PAULISTA', DESCONTO: '12' },
    { TIPO: 'Pedido', NUMERO: 5, RAZAO_SOCIAL: 'LOJA PAULISTA', DESCONTO: '10', SITUACAO: 'Em Produção', FINANCEIRO: 'A Receber' });
  const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
  for (const extra of [{ descontoPct: 12, origemDesenhos: { tipo: 'Orçamento', numero: 3 } }, { descontoPct: 12, origemConversao: { tipo: 'Orçamento', numero: 3, impressao: 'x' } },
    { descontoPct: 12, origemDesenhos: { tipo: 'Orçamento', numero: 99 } }, { descontoPct: 10, origemDocumento: { tipo: 'Pedido', numero: 5 } }]) {
    const r = await salvar(chamar, pedido(extra));
    assert.equal(r.status, 403, JSON.stringify(extra));
    assert.deepEqual((await r.json()).faltando, ['pedidos.desconto']);
  }
  assert.equal(banco.pedOrc.length, 2, 'nada gravado');
});

test('copiar pedido do mesmo cliente como número novo mantém o desconto dele sem pedidos.desconto', async t => {
  const banco = bancoPedOrc(); gravado(banco);
  const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
  const r = await salvar(chamar, pedido({ descontoPct: 10, origemDocumento: { tipo: 'Pedido', numero: 5 } }));
  assert.equal(r.status, 200, await r.clone().text());
});

test('desenho de pedido Cancelado / Entregue / Recebido exige a mesma permissão de editar o pedido', async t => {
  for (const [noBanco, falta] of [[{ SITUACAO: 'Cancelado' }, 'pedidos.cancelar'], [{ SITUACAO: 'Retirado' }, 'pedidos.situacao'], [{ FINANCEIRO: 'Sem custo' }, 'clientes.receber']]) {
    const banco = bancoPedOrc(); gravado(banco, noBanco);
    banco.listaItens.push({ TIPO: 'Pedido', NUMERO: 5, ITEM: 1, id: 1 });
    const { chamarBruto } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
    const r = await chamarBruto('/ped_orc/Pedido/5/desenho/1', 'PUT', pngSolido(10, 20), 'image/png');
    assert.equal(r.status, 403, falta);
    assert.deepEqual((await r.json()).faltando, [falta]);
    assert.equal(banco.desenhos.length, 0);
  }
  const banco = bancoPedOrc(); gravado(banco);
  banco.listaItens.push({ TIPO: 'Pedido', NUMERO: 5, ITEM: 1, id: 1 });
  const { chamarBruto } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
  assert.equal((await chamarBruto('/ped_orc/Pedido/5/desenho/1', 'PUT', pngSolido(10, 20), 'image/png')).status, 200);
});

test('salvar mantendo Entregue/Retirado preserva a DATA_ENTREGA gravada', async t => {
  for (const situacao of ['Entregue', 'Retirado']) {
    const banco = bancoPedOrc(); gravado(banco, { SITUACAO: situacao, DATA_ENTREGA: '2026-11-20' });
    const { chamar } = await prepararPedOrc(t, { banco });
    const r = await salvar(chamar, atualizar({ situacao }));
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal(banco.pedOrc[0].DATA_ENTREGA, '2026-11-20', situacao);
  }
});

test('pedido Pronto: salvar mantendo "Pronto" grava Pronto e não pede permissão; passar a Pronto exige pedidos.situacao', async t => {
  const banco = bancoPedOrc(); gravado(banco, { SITUACAO: 'Pronto' });
  const { chamar } = await prepararPedOrc(t, { perfil: 'Salva pedido', banco });
  const r = await salvar(chamar, atualizar({ situacao: 'Pronto' }));
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(banco.pedOrc[0].SITUACAO, 'Pronto');
  const b2 = bancoPedOrc(); gravado(b2);
  const c2 = await prepararPedOrc(t, { perfil: 'Salva pedido', banco: b2 });
  const r2 = await salvar(c2.chamar, atualizar({ situacao: 'pronto' }));
  assert.equal(r2.status, 403);
  assert.deepEqual((await r2.json()).faltando, ['pedidos.situacao']);
});

test('orcamentos.html: a lista de situação do pedido tem "Pronto"', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'orcamentos.html'), 'utf8');
  assert.match(html, /<select id="ped-situacao">[^]*?<option>Pronto<\/option>[^]*?<\/select>/);
});
