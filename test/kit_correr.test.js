process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validarNome, validarConteudo } = require('../calculo/kit_correr');

const completo = () => ({
  esquema: 1, qtd: 3, obs: 'Montar com cuidado',
  detalhes: { perfil: 'Perfil X', acabamento: 'Anodizado natural', cor: '', puxador: 'Puxador Y', tipoPuxador: 'Sobreposto', tipoPuxadorNativo: 'Sobreposto',
    posicoesFolhas: ['Esquerdo', '', 'Direito'], acabPux: 'Anodizado natural', corPux: '', tamanhoPux: '300', revestimento: 'Espelho 4mm', corRevest: '',
    divisor: '', divH: 1, divV: 0, pares: false, todaExt: true, sistema: 'Sistema Z', transpasse: '25', desempenador: true },
  acessorios: [{ nome: 'Trilho superior', qtd: 1, tamanho: 0, origem: 'SISTEMA DE CORRER' }, { nome: 'Amortecedor', qtd: 2, tamanho: 0, origem: 'MANUAL' }]
});

test('conteúdo completo volta igual', () => {
  const r = validarConteudo(completo());
  assert.equal(r.ok, true);
  assert.deepEqual(r.conteudo, completo());
});

test('medidas, valores e chaves desconhecidas são descartados', () => {
  const sujo = completo();
  Object.assign(sujo, { altura: 2600, largura: 2400, valor: 999, furos: { lista: [1] } });
  sujo.detalhes.largurasFolhas = [800, 800];
  sujo.detalhes.valorTotal = 10;
  sujo.acessorios[0].valorUnitario = 50;
  sujo.acessorios[0].valorTotal = 50;
  assert.deepEqual(validarConteudo(sujo).conteudo, completo());
});

test('origem desconhecida do acessório vira MANUAL', () => {
  const c = completo();
  c.acessorios[0].origem = 'outra';
  assert.equal(validarConteudo(c).conteudo.acessorios[0].origem, 'MANUAL');
});

test('"Sem sistema" é aceito', () => {
  const c = completo();
  c.detalhes.sistema = 'Sem sistema';
  assert.equal(validarConteudo(c).ok, true);
});

test('sem perfil é recusado', () => {
  const c = completo();
  c.detalhes.perfil = '  ';
  const r = validarConteudo(c);
  assert.equal(r.ok, false);
  assert.match(r.erros.join(' '), /perfil/);
});

test('quantidade, números e listas fora do limite são recusados', () => {
  const casos = [
    c => { c.qtd = 0; }, c => { c.qtd = 2.5; }, c => { c.qtd = 51; },
    c => { c.detalhes.divH = -1; }, c => { c.detalhes.transpasse = '2,5'; }, c => { c.detalhes.tamanhoPux = '123456'; },
    c => { c.detalhes.cor = 'x'.repeat(191); }, c => { c.obs = 'x'.repeat(1001); },
    c => { c.acessorios = Array.from({ length: 61 }, () => ({ nome: 'a', qtd: 1, tamanho: 0, origem: 'MANUAL' })); },
    c => { c.acessorios[0].nome = ''; }, c => { c.acessorios[0].qtd = 0; }, c => { c.acessorios[0].tamanho = 100001; },
    c => { c.detalhes.posicoesFolhas = Array(51).fill(''); }, c => { c.detalhes.cor = { a: 1 }; }
  ];
  for (const estragar of casos) {
    const c = completo();
    estragar(c);
    assert.equal(validarConteudo(c).ok, false, String(estragar));
  }
});

test('corpo que não é objeto é recusado', () => {
  for (const v of [null, 'x', 3, [], undefined]) assert.equal(validarConteudo(v).ok, false);
});

test('nome: aparado, obrigatório e até 80 caracteres', () => {
  assert.deepEqual(validarNome('  Closet  '), { ok: true, nome: 'Closet' });
  assert.equal(validarNome('   ').ok, false);
  assert.equal(validarNome(5).ok, false);
  assert.equal(validarNome('x'.repeat(81)).ok, false);
  assert.equal(validarNome('x'.repeat(80)).ok, true);
});
