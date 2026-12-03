// O PDF do pedido/orçamento/Guia cita o material do divisor de cada porta (pedido do dono, 2026-12-01).
const test = require('node:test');
const assert = require('node:assert/strict');
const { descricaoItem } = require('../pdf/ped_orc');

const textos = (tipo, v4) => descricaoItem(tipo, { v4 }).map(l => l.texto);
const doDivisor = t => t.filter(x => x.startsWith('Divisor') || x.startsWith('Qtd de divisores'));
const folha = extra => ({ ALTURA: 2200, LARGURA: 663, PERFIL: 'Sottile', ACABAMENTO_PERFIL: 'Pintura', COR_PERFIL: 'Preto', REVESTIMENTO: 'Canelado 4mm',
  DIVISOR: 'Divisor 3034', ACABAMENTO_DIVISOR: 'Pintura', COR_DIVISOR: 'Preto', QTD_HORIZONTAL: 1, QTD_VERTICAL: 0, ...extra });

test('porta de correr: cada folha do grupo cita o divisor, depois da medida e do puxador', () => {
  const t = textos('Porta de correr', [folha({ QTD: 2, PUXADOR: '8015', QTD_PUXADOR: 1, POSICAO_PUXADOR: 'E', TAM_PUXADOR: 300 })]);
  assert.deepEqual(doDivisor(t), ['Divisor: Divisor 3034 Pintura | Cor: Preto', 'Qtd de divisores: 1 Divisor 3034 horizontal',
    'Divisor: Divisor 3034 Pintura | Cor: Preto', 'Qtd de divisores: 1 Divisor 3034 horizontal']);
  assert.equal(t[t.indexOf('Divisor: Divisor 3034 Pintura | Cor: Preto') - 1], 'Tamanho: 300 mm');
});

test('porta de correr: folhas com divisores diferentes (ou sem) saem cada uma com o seu', () => {
  const t = textos('Porta de correr', [folha(), folha({ DIVISOR: 'Divisor 2000', QTD_HORIZONTAL: 2, QTD_VERTICAL: 1 }), folha({ DIVISOR: null, QTD_HORIZONTAL: 0 })]);
  assert.deepEqual(doDivisor(t), ['Divisor: Divisor 3034 Pintura | Cor: Preto', 'Qtd de divisores: 1 Divisor 3034 horizontal',
    'Divisor: Divisor 2000 Pintura | Cor: Preto', 'Qtd de divisores: 2 Divisor 2000 horizontais | 1 Divisor 2000 vertical']);
});

test('giro, basculante e gaveta citam o divisor antes do tamanho', () => {
  for (const tipo of ['Porta de giro', 'Porta basculante', 'Frente de gaveta']) {
    const t = textos(tipo, [folha({ QTD_HORIZONTAL: 0, QTD_VERTICAL: 2 })]);
    assert.deepEqual(doDivisor(t), ['Divisor: Divisor 3034 Pintura | Cor: Preto', 'Qtd de divisores: 2 Divisor 3034 verticais'], tipo);
    assert.ok(t.indexOf('Qtd de divisores: 2 Divisor 3034 verticais') < t.indexOf('Tamanho: H = 2200 x L = 663 mm'), tipo);
  }
});

test('acabamento e cor do divisor vazios usam os do perfil; sem cor nenhuma não sai "Cor:"', () => {
  assert.equal(doDivisor(textos('Porta de giro', [folha({ ACABAMENTO_DIVISOR: null, COR_DIVISOR: '' })]))[0], 'Divisor: Divisor 3034 Pintura | Cor: Preto');
  assert.equal(doDivisor(textos('Porta de giro', [folha({ COR_DIVISOR: '', COR_PERFIL: null })]))[0], 'Divisor: Divisor 3034 Pintura');
});

test('sem material, ou sem quantidade, nada de divisor é impresso', () => {
  for (const extra of [{ DIVISOR: null }, { DIVISOR: '  ' }, { QTD_HORIZONTAL: 0, QTD_VERTICAL: 0 }])
    for (const tipo of ['Porta de giro', 'Porta de correr']) assert.deepEqual(doDivisor(textos(tipo, [folha(extra)])), []);
});
