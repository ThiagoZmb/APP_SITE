// Montador de móveis: vãos, medidas das frentes e grupos (calculo/movel_frentes.js).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');

const novo = (modelo, altura, largura) => M.novo({ altura, largura, profundidade: 450, modelo }).movel;
const caixa = (a, l) => novo('caixote', a, l);
const tamp = (a, l) => novo('tamponado', a, l);
const com = (m, tipo, n, x, y) => {
  for (let i = 0; i < n; i++) { const r = F.adicionar(m, tipo, x, y); assert.ok(r.ok, r.erro); m = r.movel; }
  return m;
};
const dims = m => F.medir(m).map(f => [f.altura, f.largura]);
const comPeca = (m, tipo, dados) => { const n = structuredClone(m); M.peca(n, tipo, dados); return n; };
const divisoria = m => comPeca(m, 'divisoria', { pos: { de: 'inicio', mm: 391 }, ini: { ref: 4 }, fim: { ref: 3 } });

test('vão do caixote: entre laterais, base e tampo', () => {
  assert.deepEqual(F.vaoEm(caixa(1200, 800), 400, 600), { esq: 1, dir: 2, baixo: 4, cima: 3 });
  assert.deepEqual(F.vaoEm(novo('vazio', 1200, 800), 400, 600), { esq: 'caixa', dir: 'caixa', baixo: 'caixa', cima: 'caixa' });
});
test('caixote 1200x800, duas portas: reta 13, curva 3, super-curva', () => {
  const m = com(caixa(1200, 800), 'porta', 2, 400, 600);
  assert.deepEqual(dims(m), [[1190, 394], [1190, 394]]);
  assert.deepEqual(dims({ ...m, ferragem: { tipo: 'curva', t: 3 } }), [[1170, 384], [1170, 384]]);
  assert.deepEqual(dims({ ...m, ferragem: { tipo: 'superCurva' } }), [[1160, 379], [1160, 379]]);
  assert.deepEqual(m.frentes.map(f => f.dobradica), ['esquerda', 'direita']);
});
test('tamponado 700x1000: 654 x 476', () => {
  assert.deepEqual(dims(com(tamp(700, 1000), 'porta', 2, 500, 350)), [[654, 476], [654, 476]]);
});
test('vazio: sem peça em volta a frente fica com a folga de embutida', () => {
  assert.deepEqual(dims(com(novo('vazio', 700, 500), 'porta', 1, 250, 350)), [[696, 496]]);
});
test('duplicar vira a porta direita se houver chapa e conserva o lado quando não há apoio', () => {
  for (const [modelo, lado] of [['caixote', 'direita'], ['vazio', 'esquerda']]) {
    const m = com(novo(modelo, 700, 800), 'porta', 1, 250, 350);
    const r = M.duplicar(m, m.frentes[0].id);
    assert.deepEqual(r.movel.frentes.map(f => f.dobradica), ['esquerda', lado]);
    assert.equal(Boolean(r.aviso), lado === 'direita');
  }
});
test('inserir e mover para um vão com apoio só à direita põem a dobradiça à direita', () => {
  const m = comPeca(caixa(700, 800), 'divisaoV', { pos: { de: 'inicio', mm: 400 } });
  const inserida = F.adicionar(m, 'porta', 600, 350);
  const esquerda = F.adicionar(m, 'porta', 200, 350);
  const movida = F.colocarPorta(esquerda.movel, esquerda.id, 600, 350, false);
  for (const r of [inserida, movida]) {
    assert.ok(r.ok, r.erro);
    assert.equal(r.movel.frentes[0].dobradica, 'direita');
    assert.match(r.aviso, /direita/);
  }
});
test('gaveteiro: 4 de 171; fixar uma divide o resto', () => {
  const m = com(caixa(700, 500), 'gaveta', 4, 250, 350);
  const r = F.medir(m);
  assert.deepEqual(r.map(f => f.altura), [171, 171, 171, 171]);
  assert.deepEqual(r.map(f => f.largura), [490, 490, 490, 490]);
  assert.deepEqual([r[0].y0, r[1].y0], [5, 178]);
  m.frentes[0].fixo = 300;
  assert.deepEqual(F.medir(m).map(f => f.altura), [300, 128, 128, 128]);
});
test('rodapé não muda medida', () => {
  const m = com({ ...caixa(1200, 800), rodape: { altura: 100, recuo: 50 } }, 'porta', 2, 400, 600);
  assert.deepEqual(dims(m), [[1190, 394], [1190, 394]]);
});
test('borda independente', () => {
  const m = com(caixa(1200, 800), 'porta', 2, 400, 600);
  m.frentes[0].bordas.baixo = { tipo: 'curva', t: 3 };
  assert.deepEqual(dims(m), [[1180, 394], [1190, 394]]);
  m.frentes[0].bordas.baixo = null;
  m.frentes[0].ferragem = { tipo: 'curva', t: 3 };
  assert.deepEqual(dims(m)[0][0], 1170);
});
test('tampagem nunca passa da chapa', () => {
  const m = com(caixa(700, 500), 'porta', 1, 250, 350);
  m.pecas.forEach(p => { if (p.tipo !== 'fundo') p.espessura = 9; });
  assert.deepEqual(dims(m), [[700, 500]]);
});
test('divisória com porta dos dois lados limita a 8 e avisa; com um lado só cobre 13', () => {
  const um = com(divisoria(caixa(1200, 800)), 'porta', 1, 200, 600);
  assert.deepEqual(dims(um), [[1190, 399]]);
  assert.deepEqual(F.medir(um)[0].avisos, []);
  const dois = com(um, 'porta', 1, 600, 600);
  assert.deepEqual(dims(dois), [[1190, 394], [1190, 394]]);
  F.medir(dois).forEach(f => assert.deepEqual(f.avisos, ['Cobertura limitada a 8 mm nesta chapa; use dobradiça curva.']));
});
test('curva dos dois lados cabe sem limite nem aviso', () => {
  const m = com(com(divisoria({ ...caixa(1200, 800), ferragem: { tipo: 'curva', t: 3 } }), 'porta', 1, 200, 600), 'porta', 1, 600, 600);
  assert.deepEqual(F.medir(m).map(f => [f.largura, f.avisos.length]), [[379, 0], [379, 0]]);
});
const prateleiraEm = (mm, ini, fim) => ({ pos: { de: 'inicio', mm }, ini: { ref: ini }, fim: { ref: fim }, recuoFrente: 0, divideFrente: true });
const naoSeCruzam = r => {
  const ok = r.filter(f => !f.erro);
  ok.forEach((a, i) => ok.slice(i + 1).forEach(b => assert.ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1), `frentes ${a.id} e ${b.id} se cruzam`)));
};
test('vãos distantes em altura não limitam a cobertura da divisória', () => {
  let m = divisoria(caixa(1200, 800));
  m = comPeca(comPeca(m, 'prateleira', prateleiraEm(300, 1, 6)), 'prateleira', prateleiraEm(900, 6, 2));
  m = com(com(m, 'porta', 1, 200, 150), 'porta', 1, 600, 1050);
  assert.deepEqual(F.medir(m).map(f => [f.largura, f.avisos.length]), [[399, 0], [399, 0]]);
});
test('tabuleiro: em baixo à esquerda e em cima à direita não se cruzam no canto; limita e avisa', () => {
  let m = divisoria(caixa(1200, 800));
  m = comPeca(comPeca(m, 'prateleira', prateleiraEm(600, 1, 6)), 'prateleira', prateleiraEm(600, 6, 2));
  m = com(com(m, 'porta', 1, 200, 300), 'porta', 1, 600, 900);
  const r = F.medir(m);
  naoSeCruzam(r);
  assert.deepEqual(r.map(f => [f.erro, f.largura]), [[null, 394], [null, 394]]);
  r.forEach(f => assert.ok(f.avisos.includes('Cobertura limitada a 8 mm nesta chapa; use dobradiça curva.')));
});
const SOBRE = /por cima de outra/;
const recusadas = (m, quantas) => {
  const r = F.medir(m);
  naoSeCruzam(r);
  assert.equal(r.filter(f => f.erro && SOBRE.test(f.erro)).length, quantas, JSON.stringify(r.map(f => f.erro)));
  r.filter(f => f.erro).forEach(f => { assert.equal(f.altura, null); assert.equal(f.largura, null); });
  assert.ok(F.agrupar(r).every(g => g.qtd + quantas <= r.length));
};
test('prateleira que deixa de dividir a frente: porta nova por cima das gavetas é recusada', () => {
  let m = comPeca(caixa(1000, 600), 'prateleira', prateleiraEm(491, 1, 2));
  m = com(com(m, 'gaveta', 1, 300, 200), 'gaveta', 1, 300, 800);
  assert.deepEqual(F.medir(m).map(f => f.erro), [null, null]);
  m.pecas.find(p => p.tipo === 'prateleira').divideFrente = false;
  recusadas(com(m, 'porta', 1, 300, 600), 3);
});
test('apagar a divisória que prendia uma prateleira: frentes que passam a se cobrir são recusadas', () => {
  let m = comPeca(divisoria(caixa(1200, 1000)), 'prateleira', prateleiraEm(600, 1, 6));
  m = com(com(com(m, 'gaveta', 1, 200, 300), 'gaveta', 1, 200, 900), 'gaveta', 1, 700, 600);
  assert.deepEqual(F.medir(m).map(f => f.erro), [null, null, null]);
  recusadas(M.apagar(m, 6), 3);
});
test('divisória inserida em vão ocupado e porta no subvão: as duas são recusadas', () => {
  const m = divisoria(com(caixa(1200, 800), 'porta', 1, 400, 600));
  recusadas(com(m, 'porta', 1, 600, 600), 2);
});
test('misturar porta e gaveta no mesmo vão é erro; com divisão sem chapa funciona e deixa folga 2 entre elas', () => {
  const porta = com(caixa(1200, 800), 'porta', 1, 400, 900);
  const r = F.adicionar(porta, 'gaveta', 400, 300);
  assert.equal(r.ok, false);
  assert.equal(r.erro, 'Neste vão já há frentes em outra direção: use uma Divisão de frentes.');
  let m = comPeca(caixa(1200, 800), 'divisaoH', { pos: { de: 'inicio', mm: 600 }, ini: { ref: 1 }, fim: { ref: 2 } });
  m = com(com(m, 'gaveta', 1, 400, 300), 'porta', 2, 400, 900);
  const [g, p] = F.medir(m);
  assert.equal(p.y0 - g.y1, 2);
  assert.deepEqual([g.altura, p.altura], [594, 594]);
});
test('prateleira interna não divide a frente; marcada "divide a frente", divide', () => {
  const dados = { pos: { de: 'inicio', mm: 782 }, ini: { ref: 1 }, fim: { ref: 2 } };
  assert.deepEqual(dims(com(comPeca(caixa(1200, 800), 'prateleira', dados), 'porta', 2, 400, 400)), [[1190, 394], [1190, 394]]);
  assert.deepEqual(dims(com(comPeca(caixa(1200, 800), 'prateleira', { ...dados, divideFrente: true }), 'porta', 2, 400, 400)), [[790, 394], [790, 394]]);
});
test('divisória posta dentro de um vão já ocupado: a frente avisa', () => {
  const m = divisoria(com(caixa(1200, 800), 'porta', 1, 400, 600));
  assert.deepEqual(F.medir(m)[0].avisos, ['Há uma peça que divide a frente dentro deste vão.']);
});
test('vão impossível vira erro, sem medida', () => {
  const g = com(caixa(700, 500), 'gaveta', 2, 250, 350);
  g.frentes[0].fixo = 900;
  F.medir(g).forEach(f => { assert.ok(f.erro); assert.equal(f.altura, null); assert.equal(f.largura, null); });
  assert.deepEqual(F.agrupar(F.medir(g)), []);
  // laterais que se cruzam: vão negativo não vira medida
  const p = com(caixa(1200, 800), 'porta', 1, 400, 600);
  p.largura = 30;
  assert.ok(F.medir(p)[0].erro);
  assert.equal(F.medir(p)[0].largura, null);
});
test('mesma medida com quantidades diferentes vira grupos distintos e desfaz o par', () => {
  let m = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
  m = F.adicionar(m, 'porta', 400, 600).movel;
  m = F.adicionar(m, 'porta', 400, 600).movel;
  m.frentes[1].qtdDobradicas = 5;
  const separados = F.agrupar(F.medir(m));
  assert.deepEqual(separados.map(g => [g.qtdDobradicas, g.qtd, g.par]), [[3, 1, false], [5, 1, false]]);
  assert.equal(new Set(separados.map(g => g.chave)).size, 2);
  m.frentes[0].qtdDobradicas = 5;
  assert.deepEqual(F.agrupar(F.medir(m)).map(g => [g.qtdDobradicas, g.qtd, g.par]), [[5, 2, true]]);
});

test('par: duas portas iguais abrindo para fora; dois pares somam Qtd 4; porta avulsa separa por dobradiça', () => {
  const curva = divisoria({ ...caixa(1200, 800), ferragem: { tipo: 'curva', t: 3 } });
  const pares = com(com(curva, 'porta', 2, 200, 600), 'porta', 2, 600, 600);
  assert.deepEqual(F.agrupar(F.medir(pares)), [{ chave: 'Porta de giro|1170|188|true|', frente: 'Porta de giro', altura: 1170, largura: 188, qtd: 4, par: true, dobradica: null, qtdDobradicas: 3, avisos: [] }]);
  const avulsas = com(com(curva, 'porta', 1, 200, 600), 'porta', 1, 600, 600);
  avulsas.frentes[1].dobradica = 'direita';
  assert.deepEqual(F.agrupar(F.medir(avulsas)).map(g => [g.dobradica, g.qtd, g.par]), [['esquerda', 1, false], ['direita', 1, false]]);
  const g = com(caixa(700, 500), 'gaveta', 2, 250, 350);
  assert.deepEqual(F.agrupar(F.medir(g)).map(x => [x.frente, x.qtd, x.dobradica]), [['Frente de gaveta', 2, null]]);
  assert.equal(F.agrupar(F.medir(com(caixa(700, 500), 'basculante', 1, 250, 350)))[0].frente, 'Porta basculante');
});
test('o grupo leva os avisos das suas frentes', () => {
  const m = com(com(divisoria(caixa(1200, 800)), 'porta', 1, 200, 600), 'porta', 1, 600, 600);
  F.agrupar(F.medir(m)).forEach(g => assert.deepEqual(g.avisos, ['Cobertura limitada a 8 mm nesta chapa; use dobradiça curva.']));
  assert.deepEqual(F.agrupar(F.medir(com(caixa(1200, 800), 'porta', 2, 400, 600)))[0].avisos, []);
});
