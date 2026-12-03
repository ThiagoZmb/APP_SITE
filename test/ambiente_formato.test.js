const test = require('node:test');
const assert = require('node:assert');
const F = require('../calculo/ambiente_formato.js');
const { exemplo } = require('./apoio/ambienteExemplo.js');

const CAT = { cama: { tamanhos: { casal: {} } } };
const com = mexer => { const a = exemplo(); mexer(a); return F.validar(a, CAT); };
const recusa = (mexer, re) => { const r = com(mexer); assert.equal(r.ok, false); assert.match(r.erros.join(' '), re); };

test('o exemplo é aceito e volta como cópia', () => {
  const a = exemplo(), r = F.validar(a, CAT);
  assert.equal(r.ok, true, JSON.stringify(r.erros));
  assert.deepEqual(r.ambiente, a); assert.notStrictEqual(r.ambiente.moveis, a.moveis);
});

test('campo desconhecido em qualquer nível é recusado pelo nome', () => {
  recusa(a => { a.extra = 1; }, /extra/);
  recusa(a => { a.encaixes[0].codigo = 'x'; }, /codigo/);
  recusa(a => { a.encaixes[0].comodo.sobra = 1; }, /sobra/);
  recusa(a => { a.estrutura[1].onclick = 'x'; }, /onclick/);
  recusa(a => { a.moveis[0].preco = 1; }, /preco/);
});

test('cabeçalho: formato, versão, nome e encaixes', () => {
  recusa(a => { a.formato = 'outro'; }, /formato/i);
  recusa(a => { a.versao = 2; }, /vers/i);
  recusa(a => { a.nome = '  '; }, /nome/i);
  recusa(a => { a.nome = 'x'.repeat(81); }, /nome/i);
  recusa(a => { a.encaixes = []; }, /encaixe/i);
  recusa(a => { a.encaixes.push({ ...a.encaixes[0] }); }, /encaixe/i);
  assert.equal(F.validar(null, CAT).ok, false);
  assert.equal(F.validar([], CAT).ok, false);
});

test('números inválidos e caixas invertidas são recusados', () => {
  for (const v of [NaN, Infinity, '10', 30001, -30001]) recusa(a => { a.estrutura[1].x1 = v; }, /x1/);
  recusa(a => { a.estrutura[1].x2 = a.estrutura[1].x1; }, /div-esq/);
  recusa(a => { a.estrutura[1].y2 = a.estrutura[1].y1; }, /div-esq/);
  recusa(a => { a.encaixes[0].largura = 0; }, /largura/);
  assert.equal(com(() => {}).ok, true); // piso sem espessura (y2 == y1) é aceito
});

test('listas fechadas: material, classe, móvel, tamanho e giro', () => {
  recusa(a => { a.estrutura[1].material = 'ouro'; }, /material/i);
  recusa(a => { a.estrutura[1].classe = 'coluna'; }, /classe/i);
  recusa(a => { a.moveis[0].tipo = 'piano'; }, /piano/);
  recusa(a => { a.moveis[0].tamanho = 'gigante'; }, /gigante/);
  recusa(a => { a.moveis[0].tipo = 'toString'; }, /toString/);
  recusa(a => { a.moveis[0].giro = 45; }, /giro/);
  recusa(a => { a.encaixes[0].giro = 45; }, /giro/);
  recusa(a => { a.encaixes[0].tipo = 'janela'; }, /tipo/i);
  recusa(a => { a.moveis[0].id = 'piso'; }, /repetido/);
});

test('limites: 600 peças, 200 KB, JSON quebrado e no máximo 20 erros', () => {
  recusa(a => { for (let i = 0; i < 600; i++) a.estrutura.push({ ...a.estrutura[1], id: `p${i}` }); }, /600/);
  assert.equal(F.lerTexto(JSON.stringify(exemplo()) + ' '.repeat(204800), CAT).ok, false);
  assert.equal(F.lerTexto('{', CAT).ok, false);
  assert.equal(F.lerTexto(JSON.stringify(exemplo()), CAT).ok, true);
  const r = com(a => { a.estrutura.forEach(p => { p.material = 'ouro'; p.classe = 'x'; p.x1 = 'a'; p.z1 = 'b'; }); });
  assert.equal(r.erros.length, 20);
});

test('nada pode ficar dentro do vão', () => {
  const dentro = classe => a => { a.estrutura.push({ id: 'meio', classe, material: 'parede', x1: -100, x2: 100, y1: 0, y2: 1000, z1: -60, z2: 60 }); };
  for (const c of ['parede', 'janela', 'detalhe']) recusa(dentro(c), /dentro do vão/);
  assert.equal(com(dentro('piso')).ok, true);
});

test('paraLocal: subtrai o centro e desfaz o giro', () => {
  assert.deepEqual(F.paraLocal({ x1: 1000, x2: 1100, y1: 0, y2: 10, z1: 500, z2: 700 }, { x: 1000, z: 500, giro: 0 }), { x1: 0, x2: 100, y1: 0, y2: 10, z1: 0, z2: 200 });
  // encaixe girado 90: o "para a direita" local aponta para -z do arquivo
  assert.deepEqual(F.paraLocal({ x1: -10, x2: 10, y1: 0, y2: 10, z1: -300, z2: -100 }, { x: 0, z: 0, giro: 90 }), { x1: 100, x2: 300, y1: 0, y2: 10, z1: -10, z2: 10 });
});
