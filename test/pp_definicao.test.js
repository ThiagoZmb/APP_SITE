const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../calculo/pp_definicao');
const { DEF_ESPELHO, comp } = require('./apoio/ppEspelho');
const clone = o => JSON.parse(JSON.stringify(o));
const errosDe = def => { const r = D.validarDefinicao(def); assert.equal(r.ok, false); return r.erros.join(' | '); };

test('espelho é válido; normaliza posição e espessura do vidro', () => {
  const r = D.validarDefinicao(clone(DEF_ESPELHO));
  assert.ok(r.ok, JSON.stringify(r.erros));
  assert.equal(r.definicao.componentes.find(c => c.id === 'espelho').formulas.espessura, '4');
  assert.deepEqual(r.definicao.componentes[0].posicao, { x: null, y: null, z: null, orientacao: null });
});

test('erros citam o que está errado', () => {
  const d1 = clone(DEF_ESPELHO); d1.cores.push({ codigo: 'led', rotulo: 'X' });
  assert.match(errosDe(d1), /código "led" repetido/);
  const d2 = clone(DEF_ESPELHO); d2.calculos = [{ codigo: 'a1', formula: 'b1*2' }, { codigo: 'b1', formula: 'L' }];
  assert.match(errosDe(d2), /Cálculo "a1".*"b1"/);
  const d3 = clone(DEF_ESPELHO); d3.componentes[3].formulas.comprimento = 'P+1';
  assert.match(errosDe(d3), /Componente "Fonte".*P/);
  const d4 = clone(DEF_ESPELHO); d4.componentes[1].formulas.espessura = '6';
  assert.match(errosDe(d4), /Vidro é sempre 4 mm/);
  const d5 = clone(DEF_ESPELHO); d5.componentes[2].pergunta = 'tem_touch';
  assert.match(errosDe(d5), /Componente "Fita de LED".*escolha/);
  const d6 = clone(DEF_ESPELHO); d6.componentes[0].tipo = 'modelo';
  assert.match(errosDe(d6), /ainda não disponível/);
  const d7 = clone(DEF_ESPELHO); d7.frase = 'Espelho {x}[#nada: y]';
  assert.match(errosDe(d7), /"x"/); assert.match(errosDe(d7), /"nada"/);
  const d8 = clone(DEF_ESPELHO); d8.componentes = Array.from({ length: 61 }, (_, i) => comp('c' + i, 'C' + i, 'ferragem', { produto: 'Fonte 24V' }));
  assert.match(errosDe(d8), /60 componentes/);
  const d9 = clone(DEF_ESPELHO); d9.componentes[0].formulas.comprimento = '';
  assert.match(errosDe(d9), /Componente "Perfil do quadro".*comprimento/);
});

test('junta todos os erros e não quebra com tipos errados', () => {
  const d = clone(DEF_ESPELHO); d.componentes[0].formulas.comprimento = ''; d.componentes[1].papel = 'x'; d.medidas.L.padrao = 100;
  const r = D.validarDefinicao(d);
  assert.equal(r.erros.length, 3, r.erros.join(' | '));
  for (const lixo of [null, undefined, 5, 'x', [], {}, { medidas: [], componentes: 'x', perguntas: {}, cores: 'a', calculos: 3, frase: 4 },
    { medidas: { L: null, A: 'x', P: [] }, perguntas: [null, 'x', [], { tipo: 'escolha', opcoes: 'x' }, { tipo: 'escolha', opcoes: [null] }],
      cores: [null], calculos: [null, { codigo: {}, formula: [] }], componentes: [null, 'x', [], { formulas: 'x', nome: { toString: 1 } }], frase: [] }]) {
    const s = D.validarDefinicao(lixo);
    assert.equal(s.ok, false);
    assert.ok(s.erros.length && s.erros.every(m => typeof m === 'string'));
  }
});

test('recusa códigos reservados e nomes do protótipo', () => {
  for (const codigo of ['min', 'se', 'constructor', '__proto__', 'toString', 'prototype', 'Maiusculo', '1a']) {
    const d = clone(DEF_ESPELHO); d.cores.push({ codigo, rotulo: 'X' });
    assert.match(errosDe(d), /código/, codigo);
    const c = clone(DEF_ESPELHO); c.componentes[3].id = codigo;
    assert.match(errosDe(c), /Componente "Fonte".*código/, codigo);
  }
  const d = clone(DEF_ESPELHO); d.componentes[3].formulas.quantidade = 'constructor';
  assert.match(errosDe(d), /"constructor"/);
  const f = clone(DEF_ESPELHO); f.frase = 'x {constructor}[#toString: y]';
  assert.match(errosDe(f), /"constructor".*"toString"/);
});

test('opção de escolha precisa de produto quando um componente usa a pergunta; padrão existente', () => {
  const d = clone(DEF_ESPELHO); d.perguntas[0].opcoes[1].produto = '';
  assert.match(errosDe(d), /Componente "Fita de LED".*produto/);
  const p = clone(DEF_ESPELHO); p.perguntas[0].padrao = '9000k';
  assert.match(errosDe(p), /Pergunta "LED".*padrão/);
});

test('P em uso é aceito; pergunta de número é conferida', () => {
  const d = clone(DEF_ESPELHO);
  d.medidas.P = { usa: true, min: 100, max: 600, padrao: 300 };
  d.perguntas.push({ codigo: 'qtd_prat', rotulo: 'Prateleiras', tipo: 'numero', min: 0, max: 5, padrao: 2, inteiro: true });
  d.componentes[3].formulas.quantidade = 'qtd_prat + P/300';
  const r = D.validarDefinicao(d);
  assert.ok(r.ok, JSON.stringify(r.erros));
  assert.deepEqual(r.definicao.medidas.P, { usa: true, min: 100, max: 600, padrao: 300 });
  d.perguntas[2].padrao = 9;
  assert.match(errosDe(d), /Pergunta "Prateleiras"/);
});

test('medidasForaDoModelo', () => {
  assert.deepEqual(D.medidasForaDoModelo(DEF_ESPELHO, { L: 800, A: 600 }), []);
  assert.deepEqual(D.medidasForaDoModelo(DEF_ESPELHO, { L: 300, A: 600 }), ['Largura (L) fora do modelo: use de 400 a 1600 mm.']);
  assert.match(D.medidasForaDoModelo(DEF_ESPELHO, { L: '800.5', A: 600 })[0], /Largura \(L\).*inteiro/);
  assert.match(D.medidasForaDoModelo(DEF_ESPELHO, { L: 800 })[0], /Altura \(A\)/);
  assert.equal(D.medidasForaDoModelo(DEF_ESPELHO, null).length, 2);
});

test('atalhos das fórmulas comuns', () => {
  assert.deepEqual(D.formulasDoAtalho('unidade'), { cobranca: 'unidade', quantidade: '1', comprimento: '', largura: '' });
  assert.deepEqual(D.formulasDoAtalho('largura', -20), { cobranca: 'metro', quantidade: '1', comprimento: 'L-20', largura: '' });
  assert.deepEqual(D.formulasDoAtalho('altura'), { cobranca: 'metro', quantidade: '1', comprimento: 'A', largura: '' });
  assert.deepEqual(D.formulasDoAtalho('perimetro', 10), { cobranca: 'metro', quantidade: '1', comprimento: '2*(L+A)+10', largura: '' });
  assert.deepEqual(D.formulasDoAtalho('area', -20), { cobranca: 'm2', quantidade: '1', comprimento: 'L-20', largura: 'A-20' });
});

test('frase: campos, trechos por resposta e por presença de componente', () => {
  const { partes } = D.analisarFrase(DEF_ESPELHO.frase);
  const ctx = presentes => ({ valores: { L: 800, A: 600 }, rotulos: { led: '3000K' }, verdade: {}, presentes: new Set(presentes) });
  assert.equal(D.montarFrase(partes, ctx(['touch'])), 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V');
  assert.equal(D.montarFrase(partes, ctx([])), 'Espelho iluminado 800 x 600 mm com LED 3000K e fonte 24V');
  const r = D.analisarFrase('Com[tem_touch: , touch]');
  assert.equal(D.montarFrase(r.partes, { valores: {}, rotulos: {}, verdade: { tem_touch: true }, presentes: new Set() }), 'Com, touch');
});

test('frase: sim/não, número, um só espaço descartado e erros de escrita', () => {
  const r = D.analisarFrase('{n} portas, touch: {t}[t:  com {n}]');
  assert.equal(D.montarFrase(r.partes, { valores: { n: 0 }, rotulos: {}, verdade: { t: true, n: false }, presentes: new Set() }), '0 portas, touch: Sim com 0');
  for (const t of ['', '   ', null, 5, 'a {L', 'a }', '{}', 'a ]', '[t: a', '[t a]', '[t: [u: x]]', '[: x]', '[#: x]', 'x'.repeat(401)])
    assert.equal(D.analisarFrase(t).ok, false, String(t));
});

test('validarCabecalho', () => {
  assert.deepEqual(D.validarCabecalho({ nome: ' Espelho ', percentual: '12,5' }), { ok: true, nome: 'Espelho', percentual: 12.5 });
  assert.equal(D.validarCabecalho({ nome: '', percentual: 0 }).ok, false);
  assert.equal(D.validarCabecalho({ nome: 'X', percentual: 301 }).ok, false);
  assert.equal(D.validarCabecalho({ nome: 'X', percentual: -1 }).ok, false);
  for (const percentual of ['', null, '1,234', 1.234, 'abc', [5], NaN]) assert.equal(D.validarCabecalho({ nome: 'X', percentual }).ok, false, String(percentual));
  assert.equal(D.validarCabecalho(null).ok, false);
  assert.equal(D.validarCabecalho({ nome: 'x'.repeat(81), percentual: 0 }).ok, false);
});

test('comparar pergunta de escolha com texto que não é opção é erro, em qualquer fórmula', () => {
  for (const campo of ['quantidade', 'comprimento', 'largura', 'espessura', 'condicao']) {
    const d = clone(DEF_ESPELHO); d.componentes[3].formulas[campo] = 'se(led = "4000k", 1, 2)';
    assert.match(errosDe(d), /Componente "Fonte".*pergunta "LED".*"4000k"/, campo);
  }
  for (const op of ['=', '==', '<>', '!=']) {
    const d = clone(DEF_ESPELHO); d.calculos.push({ codigo: 'c2', formula: `"3000K" ${op} led` });
    assert.match(errosDe(d), /Cálculo "c2".*pergunta "LED".*"3000K"/, op);
  }
  const ok = clone(DEF_ESPELHO); ok.componentes[3].formulas.condicao = 'led = "3000k" ou "6000k" <> led';
  ok.calculos.push({ codigo: 'c2', formula: 'se(tem_touch, led, "6000k")' });
  assert.ok(D.validarDefinicao(ok).ok, JSON.stringify(D.validarDefinicao(ok).erros));
});

test('pergunta de escolha direto numa conta é erro', () => {
  for (const f of ['led + 1', '2 * led', '-led', 'nao led', 'led > 1', 'led e tem_touch', 'max(1, led)', 'arredondar(led)', 'se(led, 1, 2)']) {
    const d = clone(DEF_ESPELHO); d.componentes[3].formulas.quantidade = f;
    assert.match(errosDe(d), /Componente "Fonte".*pergunta de escolha "LED".*conta/, f);
  }
});

test('mensagens dizem "condição", com acento', () => {
  const d = clone(DEF_ESPELHO); d.componentes[4].formulas.condicao = 'nada';
  const m = errosDe(d);
  assert.match(m, /Componente "Touch": condição usa a variável "nada"/);
  d.componentes[4].formulas.condicao = '1 +';
  assert.match(errosDe(d), /Componente "Touch": condição:/);
  assert.doesNotMatch(m + errosDe(d), /condicao/);
});

test('folga do atalho: aceita inteiro em número ou texto, recusa o resto sem virar zero', () => {
  const comp = f => D.formulasDoAtalho('largura', f).comprimento;
  assert.deepEqual([comp('-20'), comp(' +10 '), comp('-20,0'), comp('15.00')], ['L-20', 'L+10', 'L-20', 'L+15']);
  assert.deepEqual([comp(undefined), comp(null), comp(''), comp('  '), comp(0), comp('-0')], ['L', 'L', 'L', 'L', 'L', 'L']);
  for (const f of ['-20,5', 'abc', '2.5', 1.5, NaN, Infinity, '1e3', {}, [], true]) {
    assert.throws(() => D.formulasDoAtalho('largura', f), /Folga inválida/, String(f));
  }
});
