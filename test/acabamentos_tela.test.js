// Tela Acabamentos (acabamentos.html): funções puras e ligações na página.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../js/acabamentos.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const linhas = [{ nome: 'Pintura Sólida Alumínio', versao: 0, receita: null },
  { nome: 'Anodizado Preto', versao: 3, receita: { tipo: 'anodizado', cor: '#111111', brilho: 40, transparencia: null } }];

test('a busca ignora acento e caixa; "só sem aparência" esconde os cadastrados', () => {
  assert.deepEqual(T.filtrar(linhas, 'SOLIDA aluminio', false).map(l => l.nome), ['Pintura Sólida Alumínio']);
  assert.equal(T.filtrar(linhas, '', false).length, 2);
  assert.deepEqual(T.filtrar(linhas, ' ', true).map(l => l.nome), ['Pintura Sólida Alumínio']);
});

test('o editor parte da receita; salvar leva a versão da linha e respeita "sem cor própria"', () => {
  assert.deepEqual(T.camposDe(linhas[0]), { tipo: '', cor: null, brilho: null, transparencia: null });
  assert.deepEqual(T.camposDe(linhas[1]), { tipo: 'anodizado', cor: '#111111', brilho: 40, transparencia: null });
  assert.deepEqual(T.corpoSalvar('acabamento', linhas[1], { tipo: 'espelho', cor: null, brilho: null, transparencia: null }),
    { lista: 'acabamento', nome: 'Anodizado Preto', tipo: 'espelho', cor: null, brilho: null, transparencia: null, versao: 3 });
  assert.equal(T.corpoSalvar('revestimento', linhas[0], { tipo: 'espelho', cor: '#abcdef', brilho: 0, transparencia: null }).brilho, 0);
});

test('a página carrega o módulo antes da tela e o tema por último, sem biblioteca de fora', () => {
  const h = ler('acabamentos.html');
  const a = h.indexOf('<script src="calculo/aparencia.js'), b = h.indexOf('<script src="js/acabamentos.js');
  assert.ok(a > 0 && a < b);
  const estilos = [...h.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m => m[1]);
  assert.equal(estilos[estilos.length - 1], 'css/tema.css');
  assert.doesNotMatch(h, /cdn\.jsdelivr|<script>/);
  assert.match(h, /script-src 'self'/);
});

test('a tela não usa innerHTML, não fala em dinheiro e usa as rotas do cadastro', () => {
  const js = ler('js/acabamentos.js');
  assert.doesNotMatch(js, /innerHTML|R\$|preco|preço/i);
  for (const t of ["'/aparencias/gestao'", "'/aparencias'", "'/aparencias/limpar'", "'alterado'"]) assert.ok(js.includes(t), t);
});

test('menu: subitem de Produtos, só com acabamentos.gerir', () => {
  const l = ler('js/layout.js');
  assert.match(l, /href: 'acabamentos\.html', texto: 'Acabamentos', icone: 'produtos', sub: true/);
  assert.match(l, /'acabamentos\.html': \['acabamentos\.gerir'\]/);
});
