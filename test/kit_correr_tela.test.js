const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../kit_correr_tela');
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
