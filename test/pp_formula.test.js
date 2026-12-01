// test/pp_formula.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../calculo/pp_formula');
const calc = (t, v = {}) => { const c = F.compilar(t); assert.ok(c.ok, c.erro); return F.avaliar(c.ast, v); };
const erro = (t, v, re) => assert.throws(() => calc(t, v), e => e instanceof F.ErroFormula && re.test(e.message), t);

test('aritmética, precedência, unário e parênteses', () => {
  assert.equal(calc('2*(L+A)/1000', { L: 800, A: 600 }), 2.8);
  assert.equal(calc('1+2*3'), 7);
  assert.equal(calc('-2+5'), 3);
  assert.equal(calc('10/4'), 2.5);
});

test('comparações e lógica devolvem 1/0; se() só avalia o ramo escolhido; texto entre aspas', () => {
  assert.equal(calc('L > 1000 e A <= 600', { L: 1200, A: 600 }), 1);
  assert.equal(calc('nao (L = 800) ou A <> 600', { L: 800, A: 600 }), 0);
  assert.equal(calc('se(A > 0, L/A, 0)', { L: 10, A: 0 }), 0);
  assert.equal(calc('led = "3000k"', { led: '3000k' }), 1);
  assert.equal(calc("led <> '6000k'", { led: '3000k' }), 1);
});

test('funções: min, max, arredondar (casas), arredondar_cima/baixo (múltiplo)', () => {
  assert.equal(calc('min(3, 1, 2)'), 1);
  assert.equal(calc('max(3, 1, 2)'), 3);
  assert.equal(calc('arredondar(2.5)'), 3);
  assert.equal(calc('arredondar(1.26, 1)'), 1.3);
  assert.equal(calc('arredondar_cima(2.1)'), 3);
  assert.equal(calc('arredondar_baixo(2.9)'), 2);
  assert.equal(calc('arredondar_cima(1230, 50)'), 1250);
  assert.equal(calc('arredondar_baixo(1230, 50)'), 1200);
});

test('erros de avaliação nunca viram zero', () => {
  erro('L/(A-600)', { L: 800, A: 600 }, /divisão por zero/);
  erro('x + 1', {}, /variável "x" não existe/);
  erro('led + 1', { led: '3000k' }, /texto/);
  erro('led = 3', { led: '3000k' }, /texto/);
});

test('erros de escrita: compilar recusa com mensagem', () => {
  for (const t of ['', '2 +', '(1', 'min()', '1 2', 'L @ 2', 'raiz(4)', 'se(1, 2)', 'arredondar(1, 2, 3)'])
    assert.equal(F.compilar(t).ok, false, t);
  assert.match(F.compilar('0,5 * L').erro, /ponto/);              // vírgula fora de função: decimal é com ponto
  assert.match(F.compilar('raiz(4)').erro, /função "raiz" não existe/);
  assert.equal(F.compilar('x'.repeat(301)).ok, false);
  assert.equal(F.compilar('('.repeat(60) + '1' + ')'.repeat(60)).ok, false);
});

test('variaveis: só as variáveis usadas, sem funções nem repetição', () => {
  assert.deepEqual(F.compilar('se(tem_touch, L, max(A, P, L))').variaveis.sort(), ['A', 'L', 'P', 'tem_touch']);
});

test('sem eval nem Function no código', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'calculo', 'pp_formula.js'), 'utf8');
  assert.doesNotMatch(src, /\beval\s*\(|new\s+Function\s*\(/);
});

// --- texto da fórmula e valores são entrada não confiável ---

test('nomes do protótipo não são variáveis nem funções', () => {
  for (const nome of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    erro(nome + ' + 1', {}, new RegExp(`variável "${nome}" não existe`));
    assert.match(F.compilar(nome + '(1)').erro, new RegExp(`função "${nome}" não existe`));
  }
  assert.deepEqual(F.compilar('constructor').variaveis, ['constructor']);
});

test('valor que não é número finito nem texto, e resultado não finito, lançam ErroFormula', () => {
  for (const v of [undefined, null, {}, () => 1, true, NaN, Infinity]) erro('x', { x: v }, /"x"/);
  erro('x * x', { x: 1e200 }, /finito/);
  assert.throws(() => F.avaliar(F.compilar('x').ast), F.ErroFormula);
});

test('limites exatos, casos de borda de escrita e de texto', () => {
  assert.equal(F.compilar('1' + ' '.repeat(299)).ok, true);
  assert.equal(F.compilar('1' + ' '.repeat(300)).ok, false);
  assert.equal(calc('('.repeat(49) + '1' + ')'.repeat(49)), 1);
  assert.equal(F.compilar('-'.repeat(60) + '1').ok, false);
  assert.equal(F.compilar('nao '.repeat(60) + '1').ok, false);
  for (const t of [null, 5, '   ', '"abc', "'" + 'a'.repeat(61) + "'", '1.', '.5', '1 < 2 < 3', 'se()', 'min(1,)', 'e', 'ou(1)', 'se + 1', 'L(1)'])
    assert.equal(F.compilar(t).ok, false, String(t));
  assert.match(F.compilar('min(1), 2').erro, /ponto/);
  assert.match(F.compilar('(1,5)').erro, /ponto/);
});

test('vírgula colada entre dois dígitos é recusada, mesmo dentro de função', () => {
  for (const t of ['max(L*0,5, 100)', 'arredondar(L*0,5)', 'min(1,2)', 'se(1, 0,5, 2)', '0,5 * L'])
    assert.match(F.compilar(t).erro || '', /ponto.*espaço depois da vírgula/, t);
  assert.equal(calc('min(1, 2)'), 1);
  assert.equal(calc('min(1 ,2)'), 1);
  assert.equal(calc('min(L,2)', { L: 5 }), 2);
  assert.equal(calc('led = "1,5"', { led: '1,5' }), 1);   // dentro de texto não é vírgula da fórmula
});

test('comparações de números ignoram o resto binário', () => {
  assert.equal(calc('0.1+0.2 = 0.3'), 1);
  assert.equal(calc('0.1+0.2 == 0.3'), 1);
  assert.equal(calc('0.1+0.2 <> 0.3'), 0);
  assert.equal(calc('0.1+0.2 != 0.3'), 0);
  assert.equal(calc('0.1+0.2 > 0.3'), 0);
  assert.equal(calc('0.1+0.2 <= 0.3'), 1);
  assert.equal(calc('0.3 < 0.1+0.2'), 0);
  assert.equal(calc('0.3 >= 0.1+0.2'), 1);
  assert.equal(calc('1.0001 > 1'), 1);
});

test('operadores restantes, preguiça de se() e arredondamentos de borda', () => {
  assert.equal(calc('2 == 2'), 1);
  assert.equal(calc('2 != 2'), 0);
  assert.equal(calc('3 >= 4'), 0);
  assert.equal(calc('--3 - -2'), 5);
  assert.equal(calc('se(1, 7, 1/0)'), 7);
  assert.equal(calc('arredondar(1.005, 2)'), 1.01);
  assert.equal(calc('arredondar(-2.5)'), -3);
  assert.equal(calc('arredondar_cima(0.1*3, 0.1)'), 0.3);
  assert.equal(calc('arredondar_baixo(0.7+0.1, 0.1)'), 0.8);
  erro('arredondar_cima(10, 0)', {}, /múltiplo/);
  erro('arredondar_baixo(10, -5)', {}, /múltiplo/);
  erro('arredondar(1, 0.5)', {}, /casas/);
  erro('led > "a"', { led: 'b' }, /texto/);
  erro('led e 1', { led: 'b' }, /texto/);
  erro('min(led, 1)', { led: 'b' }, /texto/);
  erro('se("x", 1, 2)', {}, /texto/);
});
