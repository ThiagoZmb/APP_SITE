const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../js/kit_correr_tela');
const { validarConteudo } = require('../calculo/kit_correr');
const { REGEX_VALOR } = require('../seguranca/valores');
const SIS = 'SISTEMA DE CORRER';

const itemTela = () => ({
  frente: 'Porta de Correr', qtd: 4, altura: 2600, largura: 2400, valor: 1234.5, obs: 'obs', descricao: 'x',
  furos: { lista: [100], lados: ['Esquerdo'] },
  detalhes: { perfil: 'Perfil X', acabamento: 'Anodizado', cor: '', puxador: 'Puxador Y', tipoPuxador: 'Sobreposto', tipoPuxadorNativo: 'Sobreposto',
    posicao: 'Esquerdo', posicoesFolhas: ['Esquerdo', '', '', 'Direito'], acabPux: 'Anodizado', corPux: '', tamanhoPux: '300', revestimento: 'Espelho',
    corRevest: '', divisor: '', divH: 0, divV: 0, pares: false, todaExt: false, sistema: 'Sistema Z', transpasse: '25',
    largurasFolhas: [600, 600], desempenador: true, produto: 'lixo', categoria: '' },
  acessorios: [{ nome: 'Trilho superior', qtd: 1, tamanho: 2400, origem: SIS }, { nome: 'Kit roldana', qtd: 8, tamanho: 0, origem: SIS },
    { nome: 'Amortecedor', qtd: 2, tamanho: 0, origem: 'MANUAL', valorUnitario: 50 }]
});

test('conteúdo do kit: passa na validação, sem medidas nem dinheiro; do sistema só a quantidade editada', () => {
  const c = K.conteudoDoItem(itemTela(), { editadas: ['Kit roldana'] });
  const r = validarConteudo(c);
  assert.equal(r.ok, true, String(r.erros));
  assert.deepEqual(r.conteudo, c);
  assert.deepEqual(c.acessorios, [{ nome: 'Kit roldana', qtd: 8, tamanho: 0, origem: SIS }, { nome: 'Amortecedor', qtd: 2, tamanho: 0, origem: 'MANUAL' }]);
  const texto = JSON.stringify(c);
  for (const proibido of ['altura', 'largura', 'furos', '1234.5']) assert.ok(!texto.includes(proibido), proibido);
  const chaves = o => Object.entries(o).flatMap(([k, v]) => [k, ...(v && typeof v === 'object' ? chaves(v) : [])]);
  assert.ok(!chaves(c).some(k => REGEX_VALOR.test(k)));
});

test('toda extensão não guarda o tamanho do puxador (depende da altura)', () => {
  const item = itemTela();
  item.detalhes.todaExt = true;
  assert.equal(K.conteudoDoItem(item).detalhes.tamanhoPux, '');
});

test('item do kit: mantém folhas e posições; vão vem de fora; sem valor, furos nem larguras', () => {
  const c = validarConteudo(K.conteudoDoItem(itemTela(), { editadas: ['Kit roldana'] })).conteudo;
  const it = K.itemDoKit(c, { altura: 2100, largura: 1800 });
  assert.equal(it.frente, 'Porta de Correr');
  assert.deepEqual([it.qtd, it.altura, it.largura, it.valor, it.obs], [4, 2100, 1800, '', 'obs']);
  assert.deepEqual(it.detalhes.posicoesFolhas, ['Esquerdo', '', '', 'Direito']);
  assert.equal(it.detalhes.posicao, 'Esquerdo');
  assert.equal(it.detalhes.pares, false);
  assert.deepEqual(it.detalhes.largurasFolhas, []);
  assert.deepEqual(it.furos, { lista: [], lados: [] });
  assert.equal(it.acessorios[0].qtd, 8);
  assert.deepEqual(K.itemDoKit(c, { altura: 0, largura: 0 }).altura, '');
  it.detalhes.perfil = 'outro';
  assert.equal(c.detalhes.perfil, 'Perfil X', 'o conteúdo do kit não é alterado');
});

test('formulário com montagem: perfil, puxador, revestimento, divisor ou acessório manual', () => {
  const vazio = { detalhes: {}, acessorios: [{ nome: 't', origem: SIS }] };
  assert.equal(K.formTemMontagem(vazio), false);
  for (const k of ['perfil', 'puxador', 'revestimento', 'divisor']) assert.equal(K.formTemMontagem({ detalhes: { [k]: 'a' } }), true, k);
  assert.equal(K.formTemMontagem({ detalhes: {}, acessorios: [{ nome: 'a', origem: 'MANUAL' }] }), true);
});

test('acessório manual que não é mais permitido fica de fora; linha do sistema passa', () => {
  const r = K.separarAcessorios([{ nome: 'Trilho', origem: SIS }, { nome: 'Amortecedor', origem: 'MANUAL' }, { nome: 'Velho', origem: 'MANUAL' }], ['Amortecedor']);
  assert.deepEqual(r.validos.map(a => a.nome), ['Trilho', 'Amortecedor']);
  assert.deepEqual(r.faltas, ['Velho']);
});

test('texto das faltas usa o rótulo do campo', () => {
  assert.equal(K.textoFaltas([]), '');
  assert.equal(K.textoFaltas([{ campo: 'f-perfil', texto: 'Perfil X' }, { campo: 'acessorio', texto: 'Velho' }]),
    'Ficou de fora do kit:\n• Perfil: Perfil X\n• Acessório: Velho');
});

test('pergunta antes de substituir também com observação, sistema, transpasse ou mais de uma folha', () => {
  const base = () => ({ qtd: 1, obs: '', detalhes: { sistema: 'Sem sistema', transpasse: '' }, acessorios: [] });
  assert.equal(K.formTemMontagem(base()), false);
  assert.equal(K.formTemMontagem({ ...base(), obs: 'texto do vendedor' }), true);
  assert.equal(K.formTemMontagem({ ...base(), qtd: 2 }), true);
  assert.equal(K.formTemMontagem({ ...base(), detalhes: { sistema: 'Sistema Z' } }), true);
  assert.equal(K.formTemMontagem({ ...base(), detalhes: { transpasse: '25' } }), true);
});

// tela mínima só com o que aplicar() toca
function telaFalsa({ reservar = true, confirmar = true, montagem = false } = {}) {
  const ouvintes = {}, ordem = [];
  const no = id => ({ id, value: id === 'kit-select' ? '1' : '', disabled: false, hidden: true, textContent: '',
    addEventListener: (tipo, fn) => { ouvintes[`${id}:${tipo}`] = fn; } });
  const nos = {};
  for (const id of ['kit-select', 'kit-salvar', 'kit-gerenciar', 'kit-aviso']) nos[id] = no(id);
  const avisos = [];
  global.alert = t => avisos.push(t);
  global.confirm = () => confirmar;
  K.ligar({
    raiz: { getElementById: id => nos[id] },
    api: { obter: async () => { ordem.push('buscar'); return { kit: { nome: 'K', conteudo: { qtd: 1, detalhes: {}, acessorios: [] } } }; } },
    deps: { coletar: () => ({ item: { qtd: 1, obs: montagem ? 'algo' : '', detalhes: {}, acessorios: [] }, editadas: [] }), contexto: () => 'c',
      reservar: () => { ordem.push('reservar'); return reservar; }, liberar: () => ordem.push('liberar'),
      aplicar: async () => { ordem.push('aplicar'); return []; }, focarMedida: () => ordem.push('focar') }
  });
  return { escolher: () => ouvintes['kit-select:change'](), select: nos['kit-select'], ordem, avisos };
}

test('escolher o kit já aplica: reserva o formulário antes de buscar o kit e libera no fim', async () => {
  const t = telaFalsa();
  await t.escolher();
  assert.deepEqual(t.ordem, ['reservar', 'buscar', 'aplicar', 'liberar', 'focar']); // o foco só depois de o formulário destravar
});

test('formulário ocupado: não busca nem aplica, e avisa', async () => {
  const t = telaFalsa({ reservar: false });
  await t.escolher();
  assert.deepEqual(t.ordem, ['reservar']);
  assert.match(t.avisos[0], /Aguarde/);
});

test('recusar a substituição: nada muda e a lista volta ao "escolha um kit", para poder escolher de novo', async () => {
  const t = telaFalsa({ confirmar: false, montagem: true });
  await t.escolher();
  assert.deepEqual(t.ordem, ['reservar', 'buscar', 'liberar']);
  assert.equal(t.select.value, '');
});

test('voltar ao item vazio da lista não faz nada', async () => {
  const t = telaFalsa();
  t.select.value = '';
  await t.escolher();
  assert.deepEqual(t.ordem, []); assert.deepEqual(t.avisos, []);
});
