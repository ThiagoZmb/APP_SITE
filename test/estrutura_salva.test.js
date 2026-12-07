// Biblioteca de estruturas de alumínio (calculo/estrutura_salva.js): o que pode ser guardado.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../calculo/estrutura.js');
const S = require('../calculo/estrutura_salva.js');
const MovelSalvo = require('../calculo/movel_salvo.js');

const semSecao = () => null;
const caixa = (extra = {}) => E.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 }, ...extra }, semSecao).estrutura;
const GRANDE = 'A estrutura é grande demais para a biblioteca.';
const QTD = 'A biblioteca aceita até 240 barras, 80 vidros, 40 LEDs e 60 acessórios por estrutura.';
const INVALIDA = 'A estrutura não pôde ser lida.';
const recusa = erro => ({ ok: false, erros: [erro] });

// estrutura com n itens extras na lista dada (ids novos, válidos)
function comItens(lista, n, fazer) {
  const e = caixa();
  for (let i = 0; i < n; i++) e[lista].push(fazer(e.proximoId++));
  return e;
}
const vidro = id => ({ id, produto: 'V4', espessura: 4, montagem: 'encaixado', folga: 2, recuo: 0, canal: null, quadro: null });
const led = id => ({ id, produto: 'L1', acabamento: null, barras: [1], comprimento: null });
const acessorio = id => ({ id, produto: 'A1', quantidade: 1, ligadoA: null });
const barra = id => ({ id, eixo: 'x', produto: 'P', acabamento: null, giro: 0, virar: false, pos: { z: { de: 'inicio', mm: 0 }, y: { de: 'inicio', mm: 0 } }, ini: { ref: 'caixa', ligacao: '90' }, fim: { ref: 'caixa', ligacao: '90' } });

test('LIMITES e reexportações', () => {
  assert.deepEqual(S.LIMITES, { nome: 80, bytes: 60000, barras: 240, vidros: 80, leds: 40, acessorios: 60, secoesDigitadas: 30, numero: 100000 });
  assert.equal(S.validarNome, MovelSalvo.validarNome);
  assert.equal(S.filtrar, MovelSalvo.filtrar);
  assert.deepEqual(S.validarNome('  Prateleira  '), { ok: true, nome: 'Prateleira' });
});

test('grava só o que conhece: sem vinculo nem valor; ida e volta igual', () => {
  const r = S.validarEstrutura({ ...caixa(), vinculo: 'x', valor: 9 });
  assert.equal(r.ok, true); assert.equal(r.estrutura.vinculo, undefined); assert.equal(r.estrutura.valor, undefined);
  assert.deepEqual(r.estrutura, caixa());
  const r2 = S.validarEstrutura(r.estrutura);
  assert.deepEqual(r2, { ok: true, estrutura: caixa() });
});

test('campos estranhos dentro dos itens somem; itens completos voltam iguais', () => {
  const e = caixa();
  e.barras[0].preco = 10; e.barras[0].pos.z.extra = 1; e.barras[0].ini.x = 2; e.padrao.valor = 3;
  e.secoesDigitadas.P20.custo = 5;
  e.vidros.push({ ...vidro(e.proximoId++), valor: 1, quadro: { plano: 'xy', barras: [1, 2, 3, 4], extra: 1 } });
  e.leds.push({ ...led(e.proximoId++), valor: 1 });
  e.acessorios.push({ ...acessorio(e.proximoId++), valor: 1 });
  e.bloqueadas = [1, 2];
  const r = S.validarEstrutura(e);
  assert.equal(r.ok, true);
  const esperado = caixa();
  esperado.vidros.push({ ...vidro(13), quadro: { plano: 'xy', barras: [1, 2, 3, 4] } });
  esperado.leds.push(led(14));
  esperado.acessorios.push(acessorio(15));
  esperado.proximoId = 16;
  esperado.bloqueadas = [1, 2];
  assert.deepEqual(r.estrutura, esperado);
  assert.deepEqual(S.validarEstrutura(r.estrutura).estrutura, esperado);
});

test('bloqueadas: só ids que existem, sem repetição; vazio = sem o campo', () => {
  const e = caixa(); e.bloqueadas = [3, 3, 11];
  assert.deepEqual(S.validarEstrutura(e).estrutura.bloqueadas, [3, 11]);
  const e2 = caixa(); e2.bloqueadas = [];
  assert.equal('bloqueadas' in S.validarEstrutura(e2).estrutura, false);
});

test('recusa móvel de MDF, tipo errado, id repetido e acima dos limites', () => {
  assert.equal(S.validarEstrutura(require('../calculo/movel.js').novo({ altura: 800, largura: 600, profundidade: 400, modelo: 'caixote' }).movel).ok, false);
  assert.deepEqual(S.validarEstrutura({ ...caixa(), tipo: 'movel' }), recusa(INVALIDA));
  const rep = caixa(); rep.barras[1].id = rep.barras[0].id;
  assert.deepEqual(S.validarEstrutura(rep), recusa(INVALIDA));
  assert.deepEqual(S.validarEstrutura(null), recusa(INVALIDA));
  assert.deepEqual(S.validarEstrutura('texto'), recusa(INVALIDA));
  const longe = caixa(); longe.barras[0].pos.z.mm = 100001;
  assert.deepEqual(S.validarEstrutura(longe), recusa(INVALIDA));
});

test('limite de barras com barras reais: 240 passa, 241 recusa com a mensagem de quantidade', () => {
  const real = n => {
    const e = caixa({ produto: 'PERFIL-1036', acabamento: 'Preto Fosco' });
    for (let i = e.barras.length; i < n; i++) e.barras.push({ ...barra(e.proximoId++), produto: 'PERFIL-1036', acabamento: 'Preto Fosco' });
    return e;
  };
  assert.equal(real(240).barras.length, 240);
  const r = S.validarEstrutura(real(240));
  assert.equal(r.ok, true);
  assert.equal(r.estrutura.barras.length, 240);
  assert.deepEqual(S.validarEstrutura(real(241)), recusa(QTD));
});

test('limite de vidros: 80 passa, 81 recusa', () => {
  assert.equal(S.validarEstrutura(comItens('vidros', 80, vidro)).ok, true);
  assert.deepEqual(S.validarEstrutura(comItens('vidros', 81, vidro)), recusa(QTD));
});

test('limite de LEDs: 40 passa, 41 recusa', () => {
  assert.equal(S.validarEstrutura(comItens('leds', 40, led)).ok, true);
  assert.deepEqual(S.validarEstrutura(comItens('leds', 41, led)), recusa(QTD));
});

test('limite de acessórios: 60 passa, 61 recusa', () => {
  assert.equal(S.validarEstrutura(comItens('acessorios', 60, acessorio)).ok, true);
  assert.deepEqual(S.validarEstrutura(comItens('acessorios', 61, acessorio)), recusa(QTD));
});

test('limite de seções digitadas: 30 passa, 31 recusa', () => {
  const com = n => { const e = caixa(); for (let i = 1; i < n; i++) e.secoesDigitadas['X' + i] = { largura: 20, altura: 20 }; return e; };
  assert.equal(Object.keys(com(30).secoesDigitadas).length, 30);
  assert.equal(S.validarEstrutura(com(30)).ok, true);
  assert.deepEqual(S.validarEstrutura(com(31)), recusa(GRANDE));
});

test('limite de bytes: acima de 60000 recusa', () => {
  const e = caixa(); e.padrao.produto = 'P'.repeat(60000);
  assert.deepEqual(S.validarEstrutura(e), recusa(GRANDE));
});

test('resumo sem o JSON e sem dinheiro', () => {
  assert.deepEqual(S.resumo(caixa()), { altura: 800, largura: 1200, profundidade: 400, qtdBarras: 12, qtdVidros: 0, qtdLeds: 0, qtdAcessorios: 0 });
});

test('textoMedidas igual ao do móvel; texto comparável sem campos estranhos', () => {
  assert.equal(S.textoMedidas(caixa()), 'Altura 800 × Largura 1200 × Profundidade 400 mm');
  assert.equal(S.textoMedidas(caixa()), MovelSalvo.textoMedidas(caixa()));
  assert.equal(S.texto({ ...caixa(), vinculo: 'x' }), JSON.stringify(caixa()));
  assert.equal(S.texto({ a: 1 }), JSON.stringify({ a: 1 }));
});
