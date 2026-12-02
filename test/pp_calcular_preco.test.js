// Frente "Produto pronto" em POST /calcular_preco e a conferência do Livro com o modelo.
const test = require('node:test');
const assert = require('node:assert');
const { bancoPedOrc, prepararPedOrc } = require('./apoio/bancoPedOrc');
const { semearEspelho } = require('./apoio/ppEspelho');

const corpo = (extra = {}) => ({ frente: 'Produto pronto', clienteCodigo: 7, qtd: 1, largura: 800, altura: 600, profundidade: 0, percentuais: '',
  pp: { modeloId: 3, versao: 2, respostas: { led: '3000k', tem_touch: true }, cores: { cor_perfil: 'Preto' }, ajustes: [], extras: [] }, ...extra });
const banco = () => { const b = bancoPedOrc(); semearEspelho(b); return b; };
const comModelo = id => corpo({ pp: { ...corpo().pp, modeloId: id } });

test('vendedor calcula: componentes com o % embutido, sem percentual nem soma na resposta', async t => {
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: banco() });
  const j = await (await chamar('/calcular_preco', 'POST', corpo())).json();
  assert.deepEqual([j.unitario, j.total, j.versao, j.componentes.length], [544.18, 544.18, 2, 5]);
  assert.ok(!('percentual' in j) && !('soma' in j));
  assert.equal(j.modeloNome, 'Espelho iluminado');
  assert.equal(typeof j.frase, 'string');
  assert.deepEqual(j.avisos, []);
  assert.ok(j.componentes.every(c => c.valor > 0));
});

test('ajuste de componente que saiu do modelo volta em avisos', async t => {
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: banco() });
  const j = await (await chamar('/calcular_preco', 'POST', corpo({ pp: { ...corpo().pp, ajustes: [{ id: 'sumiu', quantidade: 2 }] } }))).json();
  assert.equal(j.total, 544.18);
  assert.equal(j.avisos.length, 1);
  assert.match(j.avisos[0], /sumiu.*saiu do modelo/);
});

test('administrador recebe soma e percentual; auditoria de quem não gere esconde o número', async t => {
  const { chamar } = await prepararPedOrc(t, { perfil: 'Administrador', banco: banco() });
  const j = await (await chamar('/calcular_preco', 'POST', corpo())).json();
  assert.deepEqual([j.soma, j.percentual], [544.18, 20]);
  const comRastro = await (await chamar('/calcular_preco', 'POST', corpo({ auditoria: true }))).json();
  assert.match(JSON.stringify(comRastro.auditoria), /20% do modelo/);
  // 'Interno completo' tem administrativo.ver e não tem produtos_prontos.gerir
  const s = await prepararPedOrc(t, { perfil: 'Interno completo', banco: banco() });
  const a = await (await s.chamar('/calcular_preco', 'POST', corpo({ auditoria: true }))).json();
  assert.ok(a.auditoria.passos.some(p => p.etapa === 'pp_componente'));
  assert.ok(a.auditoria.leituras.some(l => l.fonte === 'produto'));
  assert.doesNotMatch(JSON.stringify(a), /20\s*%|"percentual"/);
  assert.ok(!('soma' in a) && !('percentual' in a));
});

test('modelo inexistente 400; erro de componente 400 com o nome', async t => {
  const b = banco(); b.produtos.find(p => p.MODELO === 'Touch').VALOR_FIXO = 0;
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: b });
  for (const c of [comModelo(99), comModelo(undefined), corpo({ pp: undefined })]) {
    const sem = await chamar('/calcular_preco', 'POST', c);
    assert.equal(sem.status, 400);
    assert.equal((await sem.json()).error, 'Modelo de produto pronto não encontrado.');
  }
  const r = await chamar('/calcular_preco', 'POST', corpo());
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /Componente "Touch"/);
});

test('modelo ilegível no banco = 503 erro_cadastro nas duas rotas', async t => {
  const b = banco(); b.estado.ppModelos[0].definicao = '{';
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: b });
  for (const rota of ['/calcular_preco', '/regras/verificar_item']) {
    const r = await chamar(rota, 'POST', corpo());
    assert.equal(r.status, 503, rota);
    assert.equal((await r.json()).codigo, 'erro_cadastro');
  }
});

test('verificar_item: medida fora do modelo bloqueia pelo Livro; modelo inexistente 400; cópia não é conferida', async t => {
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: banco() });
  const j = await (await chamar('/regras/verificar_item', 'POST', corpo({ largura: 300 }))).json();
  assert.deepEqual(j.regras.filter(r => r.codigo === 'pp_medida_fora_limites').map(r => r.nivel), ['bloqueia']);
  assert.deepEqual((await (await chamar('/regras/verificar_item', 'POST', corpo())).json()).regras, []);
  const sem = await chamar('/regras/verificar_item', 'POST', comModelo(99));
  assert.equal(sem.status, 400);
  assert.equal((await sem.json()).error, 'Modelo de produto pronto não encontrado.');
  const copia = await chamar('/regras/verificar_item', 'POST', { ...comModelo(99), origem: { estado: 'intacto' } });
  assert.deepEqual([copia.status, (await copia.json()).regras], [200, []]);
});

test('debug: diag só com isFixo e descontoCliente (sem dinheiro nem percentual); sem debug não há diag', async t => {
  const b = banco();
  b.clientes.push({ CODIGO: 9, RAZAO_SOCIAL: 'LOJA FIXA', MEDICAO: '', TIPO_DESCONTO: 'Desconto FIXO', DESCONTO: 10, COMISSAO: '0', REPRESENTANTE: 'MARIA', ESTADO: 'RJ' });
  const { chamar } = await prepararPedOrc(t, { perfil: 'Vendedor', banco: b });
  const fixo = await (await chamar('/calcular_preco', 'POST', corpo({ clienteCodigo: 9, debug: true }))).json();
  assert.deepEqual(fixo.diag, { isFixo: true, descontoCliente: 10 });
  assert.equal(fixo.unitario, 489.76);   // 544,18 × 0,9: o desconto do cliente de desconto fixo já está no item
  const comum = await (await chamar('/calcular_preco', 'POST', corpo({ debug: true }))).json();
  assert.deepEqual(comum.diag, { isFixo: false, descontoCliente: 0 });
  assert.ok(!('diag' in (await (await chamar('/calcular_preco', 'POST', corpo())).json())));
  assert.ok(!('percentual' in fixo) && !('soma' in fixo));
});
