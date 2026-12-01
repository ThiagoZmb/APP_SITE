// test/pp_motor.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../calculo/pp_motor');
const { ErroPreco } = require('../calculo/precos');
const { MODELO_ESPELHO, PRECOS_ESPELHO, DEF_ESPELHO, comp } = require('./apoio/ppEspelho');
const clone = o => JSON.parse(JSON.stringify(o));
function leitor(precos = PRECOS_ESPELHO) {
  const lidos = [];
  return { lidos, produto: async n => { lidos.push(n); return precos[n] === undefined ? null : { valorFixo: precos[n] }; },
    taxaAcabamento: async a => (a === 'Anodizado' ? 10 : 0) };
}
const item = (pp = {}, extra = {}) => ({ frente: 'Produto pronto', qtd: 2, largura: 800, altura: 600, profundidade: 0, percentuais: '',
  pp: { modeloId: 3, versao: 2, respostas: { led: '3000k', tem_touch: true }, cores: { cor_perfil: 'Preto' }, ajustes: [], extras: [], ...pp }, ...extra });
const calc = (it, cliente = null, l = leitor(), modelo = MODELO_ESPELHO, op) => M.calcularProdutoPronto({ modelo, item: it }, cliente, l, op);
const rejeita = (p, re) => assert.rejects(p, e => e instanceof ErroPreco && re.test(e.message));

test('espelho 800 x 600: cada componente arredondado com o % do acabamento e do modelo; unitário = soma', async () => {
  const l = leitor();
  const r = await calc(item(), null, l);
  assert.deepEqual(r.componentes.map(c => [c.id, c.valor]), [['perfil', 184.8], ['espelho', 108.58], ['fita_led', 100.8], ['fonte', 96], ['touch', 54]]);
  assert.deepEqual([r.soma, r.unitario, r.total], [544.18, 544.18, 1088.36]);
  assert.equal(r.frase, 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V');
  const vidro = r.componentes.find(c => c.id === 'espelho');
  assert.deepEqual([vidro.comprimento, vidro.largura, vidro.espessura], [780, 580, 4]);
  assert.equal(r.componentes.find(c => c.id === 'perfil').cor, 'Preto');
  assert.deepEqual([r.temPerfil, r.temVidro, r.versao], [true, true, 2]);
  assert.equal(new Set(l.lidos).size, l.lidos.length, 'cada produto lido uma vez');
});

test('escolha troca o produto; sem touch sai da soma e da frase; removido fica riscado e não conta', async () => {
  assert.equal((await calc(item({ respostas: { led: '6000k', tem_touch: true } }))).componentes.find(c => c.id === 'fita_led').valor, 107.52);
  const semTouch = await calc(item({ respostas: { led: '3000k', tem_touch: false } }));
  assert.ok(!semTouch.componentes.some(c => c.id === 'touch'));
  assert.equal(semTouch.soma, 490.18);
  const removido = await calc(item({ ajustes: [{ id: 'touch', removido: true }] }));
  const t = removido.componentes.find(c => c.id === 'touch');
  assert.deepEqual([t.removido, t.valor], [true, null]);
  assert.equal(removido.soma, 490.18);
  assert.equal(removido.frase, 'Espelho iluminado 800 x 600 mm com LED 3000K e fonte 24V');
});

test('ajuste de quantidade/acabamento e item acrescentado (leva o % do modelo, fora da frase)', async () => {
  const r = await calc(item({ ajustes: [{ id: 'fonte', quantidade: 2 }],
    extras: [{ id: 'x1', produto: 'Touch', papel: 'eletrico', acabamento: '', cor: '', cobranca: 'unidade', quantidade: 1, comprimento: 0, largura: 0 }] }));
  const f = r.componentes.find(c => c.id === 'fonte');
  assert.deepEqual([f.quantidade, f.valor, f.ajustado], [2, 192, true]);
  const x = r.componentes.find(c => c.id === 'x1');
  assert.deepEqual([x.acrescentado, x.valor], [true, 54]);
  assert.doesNotMatch(r.frase, /x1/);
});

test('desconto fixo, percentuais da linha e do modelo', async () => {
  assert.deepEqual([(await calc(item(), { isFixo: true, desconto: 10 })).unitario], [489.76]);
  assert.equal((await calc(item(), { isFixo: false, desconto: 10 })).unitario, 544.18);
  assert.equal((await calc(item({}, { percentuais: '+10' }), { isFixo: true, desconto: 10 })).unitario, 538.74);
  const r = await calc(item(), { isFixo: true, desconto: 10 });
  assert.equal(r.componentes.find(c => c.id === 'fonte').valor, 96, 'componente mostrado sem o desconto do cliente');
  assert.equal(r.total, 979.52);
});

test('erros de fórmula dependentes da medida', async () => {
  const def = clone(DEF_ESPELHO);
  def.componentes.push(comp('tampa', 'Tampa', 'chapa', { produto: 'Fonte 24V', cobranca: 'metro', comprimento: 'L/(A-600)*100' }));
  await rejeita(calc(item(), null, leitor(), { ...MODELO_ESPELHO, definicao: def }), /Componente "Tampa".*divisão por zero/);
  const def2 = clone(DEF_ESPELHO); def2.componentes[1].formulas.comprimento = 'L-900';
  await rejeita(calc(item(), null, leitor(), { ...MODELO_ESPELHO, definicao: def2 }), /Componente "Espelho".*negativ/);
  const def3 = clone(DEF_ESPELHO); def3.componentes[3].formulas.quantidade = 'L/320';
  await rejeita(calc(item(), null, leitor(), { ...MODELO_ESPELHO, definicao: def3 }), /Componente "Fonte".*inteira/);
});

test('produto inexistente ou sem preço bloqueia dizendo qual componente', async () => {
  await rejeita(calc(item(), null, leitor({ ...PRECOS_ESPELHO, Touch: 0 })), /Componente "Touch".*sem preço/);
  const { 'Fonte 24V': _, ...semFonte } = PRECOS_ESPELHO;
  await rejeita(calc(item(), null, leitor(semFonte)), /Componente "Fonte".*não encontrado/);
});

test('medida, resposta, cor e composição vazia', async () => {
  await rejeita(calc(item({}, { largura: 300 })), /Largura \(L\)/);
  await rejeita(calc(item({ respostas: { led: '3000k' } })), /Responda a pergunta "Touch de acionamento"/);
  await rejeita(calc(item({ cores: {} })), /cor "Cor do perfil"/);
  await rejeita(calc(item({ ajustes: ['perfil', 'espelho', 'fita_led', 'fonte', 'touch'].map(id => ({ id, removido: true })) })), /sem nenhum componente/);
});

test('auditoria: o número do % do modelo só aparece para quem gere modelos', async () => {
  const sem = { passos: [], leituras: [] }, com = { passos: [], leituras: [] };
  await calc(item(), null, leitor(), MODELO_ESPELHO, { aud: sem, mostrarPercentual: false });
  await calc(item(), null, leitor(), MODELO_ESPELHO, { aud: com, mostrarPercentual: true });
  assert.ok(sem.passos.some(p => p.etapa === 'pp_componente'));
  assert.doesNotMatch(JSON.stringify(sem), /20\s*%|"percentual"/);
  assert.match(JSON.stringify(com), /20\s*%/);
});

test('fotografia e item para a tela: a tela nunca recebe o percentual', async () => {
  const r = await calc(item());
  const dados = M.dadosParaGravar(r, M.entradaDoItem(item()), MODELO_ESPELHO);
  assert.equal(dados.percentual, 20);
  assert.equal(dados.unitarioBase, 544.18);
  const tela = M.ppParaTela({ MODELO_ID: 3, MODELO_VERSAO: 2, MODELO_NOME: 'Espelho iluminado', DADOS: JSON.stringify(dados) });
  assert.deepEqual([tela.modeloId, tela.versao, tela.componentes.length, tela.frase], [3, 2, 5, r.frase]);
  assert.doesNotMatch(JSON.stringify(tela), /percentual/);
});

test('entrada: forma inválida do item vira ErroPreco, nunca é ignorada', async () => {
  const lanca = (pp, re) => assert.throws(() => M.entradaDoItem(item(pp)), e => e instanceof ErroPreco && re.test(e.message));
  lanca({ ajustes: 'touch' }, /ajustes/);
  lanca({ extras: {} }, /acrescentados/);
  lanca({ ajustes: Array.from({ length: 61 }, (_, i) => ({ id: `c${i}`, removido: true })) }, /no máximo 60/);
  lanca({ extras: Array.from({ length: 21 }, (_, i) => ({ id: `x${i}`, produto: 'Touch', cobranca: 'unidade', quantidade: 1 })) }, /no máximo 20/);
  lanca({ ajustes: [{ id: 'fonte', quantidade: 1.5 }] }, /inteiro de 1 a 9999/);
  lanca({ ajustes: [{ id: 'fonte', quantidade: 0 }] }, /inteiro de 1 a 9999/);
  lanca({ ajustes: [{ id: 'fonte', removido: 'sim' }] }, /removido/);
  lanca({ ajustes: [{ id: 'fonte' }, { id: 'fonte' }] }, /duas vezes/);
  lanca({ extras: [{ id: 'x1', produto: 'Touch', papel: 'outro', cobranca: 'unidade', quantidade: 1 }] }, /papel/);
  lanca({ extras: [{ id: 'x1', produto: 'Touch', cobranca: 'litro', quantidade: 1 }] }, /cobrança/);
  assert.throws(() => M.entradaDoItem({ qtd: 1 }), ErroPreco);
  assert.equal(M.entradaDoItem(item({ extras: [{ id: 'x1', produto: 'Touch', cobranca: 'unidade', quantidade: 1 }] })).extras[0].papel, 'ferragem');
});

test('ajuste de componente inexistente, extra com id do modelo e extra por metro sem comprimento', async () => {
  await rejeita(calc(item({ extras: [{ id: 'fonte', produto: 'Touch', cobranca: 'unidade', quantidade: 1 }] })), /já é de um componente/);
  await rejeita(calc(item({ extras: [{ id: 'x1', produto: 'Perfil Espelho', cobranca: 'metro', quantidade: 1, comprimento: 0 }] })), /comprimento/);
  const r = await calc(item({ extras: [{ id: 'x1', produto: 'Perfil Espelho', papel: 'perfil', cobranca: 'metro', quantidade: 2, comprimento: 1000 }] }));
  assert.equal(r.componentes.find(c => c.id === 'x1').valor, 120);
});

test('fórmula que dá texto onde precisa de número, e resposta fora do intervalo', async () => {
  const def = clone(DEF_ESPELHO); def.componentes[3].formulas.quantidade = 'led';
  await rejeita(calc(item(), null, leitor(), { ...MODELO_ESPELHO, definicao: def }), /Componente "Fonte": quantidade .*número/);
  const def2 = clone(DEF_ESPELHO);
  def2.perguntas.push({ codigo: 'gavetas', rotulo: 'Gavetas', tipo: 'numero', min: 0, max: 4, padrao: 1, inteiro: true });
  const m2 = { ...MODELO_ESPELHO, definicao: def2 };
  await rejeita(calc(item({ respostas: { led: '3000k', tem_touch: true, gavetas: 9 } }), null, leitor(), m2), /Gavetas.*de 0 a 4/);
  await rejeita(calc(item({ respostas: { led: '3000k', tem_touch: true, gavetas: 1.5 } }), null, leitor(), m2), /Gavetas.*inteiro/);
  await rejeita(calc(item({ respostas: { led: 'azul', tem_touch: true } })), /Responda a pergunta "LED"/);
  await rejeita(calc(item({ respostas: { led: '3000k', tem_touch: 1 } })), /Responda a pergunta "Touch/);
});

test('ajuste de quantidade continua valendo quando a medida muda; modelo com percentual inválido bloqueia', async () => {
  const r = await calc(item({ ajustes: [{ id: 'perfil', quantidade: 2, acabamento: '' }] }, { largura: 1000 }));
  const p = r.componentes.find(c => c.id === 'perfil');
  assert.deepEqual([p.quantidade, p.comprimento, p.acabamento, p.ajustado, p.valor], [2, 3200, '', true, 384]);
  await rejeita(calc(item(), null, leitor(), { ...MODELO_ESPELHO, percentual: 'abc' }), /percentual inválido/);
});

test('ajuste de componente que saiu do modelo é descartado com aviso e não vai para a fotografia', async () => {
  const it = item({ ajustes: [{ id: 'saiu', removido: true }, { id: 'fonte', quantidade: 2 }] });
  const r = await calc(it);
  assert.deepEqual(r.avisos, ['O componente "saiu" saiu do modelo; o ajuste foi descartado.']);
  assert.equal(r.componentes.find(c => c.id === 'fonte').valor, 192);
  const dados = M.dadosParaGravar(r, M.entradaDoItem(it), MODELO_ESPELHO);
  assert.deepEqual(dados.ajustes.map(a => a.id), ['fonte']);
  assert.ok(!('avisos' in dados));
  assert.deepEqual((await calc(item())).avisos, []);
  await rejeita(calc(item({ ajustes: [{ id: 'x1', quantidade: 2 }],
    extras: [{ id: 'x1', produto: 'Touch', cobranca: 'unidade', quantidade: 1 }] })), /acrescentado/);
});

test('item acrescentado com medida negativa é recusado', () => {
  for (const v of [-5, '-5']) {
    assert.throws(() => M.entradaDoItem(item({ extras: [{ id: 'x1', produto: 'Perfil Espelho', cobranca: 'metro', quantidade: 1, comprimento: v }] })),
      e => e instanceof ErroPreco && /de 0 a 10000/.test(e.message));
    assert.throws(() => M.entradaDoItem(item({ extras: [{ id: 'x1', produto: 'Espelho 4mm', cobranca: 'm2', quantidade: 1, comprimento: 100, largura: v }] })),
      e => e instanceof ErroPreco && /de 0 a 10000/.test(e.message));
  }
});

test('resto binário de uma medida calculada vira zero, não "negativo"', async () => {
  const def = clone(DEF_ESPELHO);
  def.componentes[3].formulas.espessura = '0.3-0.1-0.2';   // -2.7e-17 em ponto flutuante
  const r = await calc(item(), null, leitor(), { ...MODELO_ESPELHO, definicao: def });
  assert.equal(r.componentes.find(c => c.id === 'fonte').espessura, 0);
});
