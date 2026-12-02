// Produto pronto x etapas de produção (Task 10): classificação, aplicabilidade, corte automático e fila.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../calculo/etapas_producao');
const V = require('./apoio/bancoVidros');
const { prepararEtapas, bancoEtapas, regrasEtapas, regrasItens } = require('./apoio/bancoEtapas');

const lista = tipos => tipos.map((t, i) => ({ ITEM: i + 1, TIPO_PRODUTO: t }));
const sem = { qtdPecas: 0, qtdPendencias: 0 };

test('produto pronto: perfil/vidro pelos papéis da fotografia, montagem sempre', () => {
  const comTudo = E.classificarItens(lista(['Produto pronto']), [], [{ ITEM: 1, TEM_PERFIL: 1, TEM_VIDRO: 1 }]);
  assert.deepEqual([comTudo.qtdProntos, comTudo.qtdProntosPerfil, comTudo.qtdProntosVidro, comTudo.qtdDesconhecidos], [1, 1, 1, 0]);
  assert.deepEqual(E.aplicabilidade({ perfil: sem, vidro: sem, itens: comTudo }), { perfil: true, vidro: true, montagem: true });
  const soEletrico = E.classificarItens(lista(['Produto pronto']), [], [{ ITEM: 1, TEM_PERFIL: 0, TEM_VIDRO: 0 }]);
  assert.deepEqual(E.aplicabilidade({ perfil: sem, vidro: sem, itens: soEletrico }), { perfil: false, vidro: false, montagem: true });
  const serrMaisPronto = E.classificarItens(lista(['Metalons', 'Produto pronto']), [], [{ ITEM: 2, TEM_PERFIL: 0, TEM_VIDRO: 1 }]);
  assert.deepEqual(E.aplicabilidade({ perfil: sem, vidro: sem, itens: serrMaisPronto }), { perfil: true, vidro: true, montagem: true });
});

test('linha órfã não conta: fotografia de item que não é produto pronto é ignorada', () => {
  const r = E.classificarItens(lista(['Porta de giro']), [], [{ ITEM: 1, TEM_PERFIL: 1, TEM_VIDRO: 1 }]);
  assert.deepEqual([r.qtdProntos, r.qtdProntosPerfil, r.qtdProntosVidro, r.qtdPortas], [0, 0, 0, 1]);
});

test('corte automático não marca perfil nem vidro em pedido com produto pronto', () => {
  assert.equal(E.corteAutomaticoAplica('vidro', { qtdSerralheria: 0, qtdProntos: 1 }), false);
  assert.equal(E.corteAutomaticoAplica('perfil', { qtdSerralheria: 0, qtdProntos: 1 }), false);
  assert.equal(E.corteAutomaticoAplica('vidro', { qtdSerralheria: 3, qtdProntos: 0 }), true);
});

test('pedido misto (porta + produto pronto): corte de vidro completo NÃO marca "Vidro cortado"', async t => {
  const resultados = [];
  for (const comPronto of [false, true]) {
    const b = V.bancoVidros();
    b.semear.pedido(); b.semear.item({ ITEM_PEDIDO: 1, REVESTIMENTO: 'Incolor 4mm' }); b.semear.vidro({ ITEM: 1, QTD: 2, MODELO: 'Incolor 4mm', TAMANHO: '1000 x 500' });
    const est = { etapas: [], eventos: [] };
    const lis = [{ NUMERO: 100, TIPO: 'Pedido', ITEM: 1, TIPO_PRODUTO: 'Porta de giro' }];
    const pp = [];
    if (comPronto) { lis.push({ NUMERO: 100, TIPO: 'Pedido', ITEM: 2, TIPO_PRODUTO: 'Produto pronto' }); pp.push({ NUMERO: 100, TIPO: 'Pedido', ITEM: 2, TEM_PERFIL: 0, TEM_VIDRO: 1 }); }
    b.regras.unshift(...regrasEtapas(est), ...regrasItens({ lista: lis, serralheria: [], pp }));
    const { chamar } = await V.prepararVidros(t, { banco: b });
    const previa = await (await chamar('/corte_vidros/pedido/100')).json();
    const salvo = await (await chamar('/corte_vidros/pedido/100/salvar', 'POST', { impressao: previa.impressao, retalhosUsados: previa.retalhosUsados, escolhas: {} })).json();
    const plano = await (await chamar(`/corte_vidros/plano/${salvo.id}`)).json();
    const marcas = plano.plano.grupos.flatMap(g => g.chapas.flatMap((c, ci) => c.pecas.map((_, pi) => ({ grupo: g.chave, chapa: ci, peca: pi, cortada: true }))));
    assert.equal((await chamar(`/corte_vidros/plano/${salvo.id}/pecas`, 'PUT', { marcas })).status, 200);
    const baixas = plano.plano.grupos.filter(g => g.chapas.some(c => c.tipo === 'chapa')).map(g => ({ chave: g.chave, produtoCodigo: g.produtoCodigo }));
    const r = await chamar(`/corte_vidros/plano/${salvo.id}/confirmar`, 'POST', await V.corpoConfirmacao(chamar, salvo.id, { baixas }));
    assert.equal(r.status, 200);
    resultados.push(est.etapas.find(e => e.numero === 100 && e.etapa === 'vidro_cortado'));
  }
  assert.equal(resultados[0] && resultados[0].estado, 'ok', 'sem o produto pronto o mesmo roteiro marca OK');
  assert.equal(resultados[1], undefined, 'com produto pronto não marca');
});

test('fila: pedido com produto pronto só elétrico mostra Perfil/Vidro N/A e Montadas pendente', async t => {
  const banco = bancoEtapas();
  banco.semear.pedido({ NUMERO: 100 });
  banco.semear.listaItem({ NUMERO: 100, ITEM: 1, TIPO_PRODUTO: 'Produto pronto' });
  banco.estado.pp.push({ NUMERO: 100, TIPO: 'Pedido', ITEM: 1, TEM_PERFIL: 0, TEM_VIDRO: 0 });
  banco.semear.pedido({ NUMERO: 101 });
  banco.semear.listaItem({ NUMERO: 101, ITEM: 1, TIPO_PRODUTO: 'Produto pronto' });
  banco.estado.pp.push({ NUMERO: 101, TIPO: 'Pedido', ITEM: 1, TEM_PERFIL: 1, TEM_VIDRO: 1 });
  const { chamar } = await prepararEtapas(t, { banco });
  const d = await (await chamar('/etapas/fila')).json();
  const por = n => d.pedidos.find(p => p.numero === n).etapas.map(e => e.estado);
  assert.deepEqual(por(100), ['na', 'na', 'na', 'na', 'pendente', 'pendente']);
  assert.deepEqual(por(101), ['pendente', 'pendente', 'pendente', 'pendente', 'pendente', 'pendente']);
});

// ---- gatilho do corte: custo em idas ao banco (revisão final) ----
const { criarPoolFalso } = require('./apoio/poolFalso');
const etapasBanco = require('../rotas/etapas_banco');
const PLANO_OK = { qtdPecas: 2, qtdPendencias: 0, plano: { id: 9, situacao: 'conferido', impressaoConfere: true, qtdPecasPlano: 2, qtdCortadas: 2 } };
const PLANO_INCOMPLETO = { ...PLANO_OK, plano: { ...PLANO_OK.plano, qtdCortadas: 1 } };
function poolDoGatilho({ lista = [{ NUMERO: 100, TIPO: 'Pedido', ITEM: 1, TIPO_PRODUTO: 'Porta de giro' }] } = {}) {
  const est = { etapas: [], eventos: [] };
  const pool = criarPoolFalso([...regrasEtapas(est), ...regrasItens({ lista, serralheria: [], pp: [] }),
    [/^SELECT NUMERO, RAZAO_SOCIAL, SITUACAO FROM ped_orc/, [{ NUMERO: 100, RAZAO_SOCIAL: 'X', SITUACAO: 'Em Produção' }]]]);
  return { pool, est, itens: () => pool.chamadas.filter(c => /ped_orc_lista_itens|ped_orc_serralheria|web_pp_itens/.test(c.sql)).map(c => c.sql) };
}

test('gatilho do corte: vidro lê no máximo uma linha da lista (nunca web_pp_itens nem serralheria); perfil não lê web_pp_itens', async () => {
  for (const [grupo, esperado] of [['vidro', 1], ['perfil', 2]]) {
    const g = poolDoGatilho();
    const r = await etapasBanco.reavaliarEtapaCorte(g.pool, { numero: 100, grupo, quem: 'x', estadoCorte: async () => PLANO_OK });
    assert.equal(r.mudou, true, grupo);
    assert.equal(g.itens().length, esperado, `${grupo}: ${g.itens().join(' | ')}`);
    assert.ok(!g.itens().some(s => /web_pp_itens/.test(s)), grupo);
    if (grupo === 'vidro') assert.ok(!g.itens().some(s => /ped_orc_serralheria/.test(s)));
  }
});

test('gatilho do corte: corte incompleto não lê os itens do pedido', async () => {
  for (const grupo of ['vidro', 'perfil']) {
    const g = poolDoGatilho();
    await etapasBanco.reavaliarEtapaCorte(g.pool, { numero: 100, grupo, quem: 'x', estadoCorte: async () => PLANO_INCOMPLETO });
    assert.deepEqual(g.itens(), [], grupo);
  }
});

test('gatilho do corte: com produto pronto na lista nem vidro nem perfil marcam', async () => {
  const lista = [{ NUMERO: 100, TIPO: 'Pedido', ITEM: 1, TIPO_PRODUTO: 'Porta de giro' }, { NUMERO: 100, TIPO: 'Pedido', ITEM: 2, TIPO_PRODUTO: 'Produto pronto' }];
  for (const grupo of ['vidro', 'perfil']) {
    const g = poolDoGatilho({ lista });
    const r = await etapasBanco.reavaliarEtapaCorte(g.pool, { numero: 100, grupo, quem: 'x', estadoCorte: async () => PLANO_OK });
    assert.deepEqual([r.mudou, r.completo], [false, false], grupo);
    assert.deepEqual(g.est.etapas, [], grupo);
  }
});
