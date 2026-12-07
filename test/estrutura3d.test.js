// Estrutura de alumínio e vidro: cena pura (js/estrutura3d.js), caixas com a seção real e as pontas de 45°.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../calculo/estrutura.js');
const P = require('../calculo/estrutura_pecas.js');
const M3 = require('../js/montador3d.js');
const E3 = require('../js/estrutura3d.js');
const semSecao = () => null;
const base = (extra = {}) => ({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 }, ...extra });
const nova = extra => E.novo(base(extra), semSecao).estrutura;
const geo = c => [c.x, c.y, c.z, c.w, c.h, c.d];

test('caixa 90°: 12 caixas de barra com forma; nenhuma de erro; montante 20 × 800 × 20', () => {
  const caixas = E3.caixasDaCena(nova(), semSecao);
  assert.equal(caixas.length, 12);
  assert.ok(caixas.every(c => c.tipo === 'barra' && c.cor === E3.COR_ALUMINIO && c.corAresta === E3.COR_ARESTA && c.forma));
  assert.equal(caixas.filter(c => c.tipo === 'erro').length, 0);
  // montante 1: esquerda, de trás (x 0..20, z 0..20), de ponta a ponta
  const m1 = caixas.find(c => c.id === 1);
  assert.deepEqual(geo(m1), [10, 400, 10, 20, 800, 20]);
  assert.deepEqual(m1.forma, {
    eixo: 'y', comprimento: 800, du: 20, dv: 20, u0: 0, v0: 0,
    contorno: [[0, 0], [20, 0], [20, 20], [0, 20]], vazados: [],
    pontas: { ini: null, fim: null }
  });
  assert.equal(m1.selecionada, undefined); assert.equal(m1.bloqueada, undefined); assert.equal(m1.opacidade, undefined);
  // montante 4: direita, da frente, virado (abertura para dentro): contorno espelhado em v
  const m4 = caixas.find(c => c.id === 4);
  assert.deepEqual(geo(m4), [1190, 400, 390, 20, 800, 20]);
  assert.deepEqual([m4.forma.u0, m4.forma.v0], [380, 1180]);
  assert.deepEqual(m4.forma.contorno, [[0, 20], [20, 20], [20, 0], [0, 0]]);
  // travessa 5 (de baixo, de trás) desconta os montantes: 1160 mm
  const t5 = caixas.find(c => c.id === 5);
  assert.deepEqual(geo(t5), [600, 10, 10, 1160, 20, 20]);
  assert.deepEqual([t5.forma.eixo, t5.forma.comprimento, t5.forma.u0, t5.forma.v0], ['x', 1160, 0, 0]);
  // barra de profundidade 9: 360 mm
  assert.deepEqual(geo(caixas.find(c => c.id === 9)), [10, 10, 200, 20, 20, 360]);
});

test('canto em L em 45°: a travessa de baixo recua pela altura (eixo v = y, base 0, sinal +1) nas duas pontas', () => {
  // travessa de baixo eixo x; parceiro no início = montante esquerdo (eixo y) -> { eixo: 'v', base: 0, sinal: 1 }
  const est = nova({ ligacao: '45' });
  const r = E.resolver(est, semSecao);
  const baixo = E3.pontasDaBarra(est, r, 5, semSecao);
  assert.deepEqual(baixo, { ini: { eixo: 'v', base: 0, sinal: 1 }, fim: { eixo: 'v', base: 0, sinal: 1 }, avisos: [] });
  // travessa de cima: a parceira continua para baixo -> base na face de cima (20), sinal -1
  assert.deepEqual(E3.pontasDaBarra(est, r, 7, semSecao), { ini: { eixo: 'v', base: 20, sinal: -1 }, fim: { eixo: 'v', base: 20, sinal: -1 }, avisos: [] });
  // montante esquerdo (pontas na caixa): a parceira é a travessa que se prende a ele (primeiro x, depois z); u = z, v = x
  assert.deepEqual(E3.pontasDaBarra(est, r, 1, semSecao), { ini: { eixo: 'v', base: 0, sinal: 1 }, fim: { eixo: 'v', base: 0, sinal: 1 }, avisos: [] });
  // montante direito: as travessas continuam para a esquerda -> base 20, sinal -1
  assert.deepEqual(E3.pontasDaBarra(est, r, 3, semSecao).ini, { eixo: 'v', base: 20, sinal: -1 });
  // barra de profundidade 9 (u = x, v = y): parceiro = montante 1 (eixo y) -> v; o montante 1 continua para cima
  assert.deepEqual(E3.pontasDaBarra(est, r, 9, semSecao).ini, { eixo: 'v', base: 0, sinal: 1 });
  // na cena: a travessa vai até a quina externa (1200) e leva as pontas
  const t5 = E3.caixasDaCena(est, semSecao).find(c => c.id === 5);
  assert.deepEqual(geo(t5), [600, 10, 10, 1200, 20, 20]);
  assert.deepEqual(t5.forma.pontas, { ini: { eixo: 'v', base: 0, sinal: 1 }, fim: { eixo: 'v', base: 0, sinal: 1 } });
  // em 90° não há corte
  const est90 = nova();
  assert.deepEqual(E3.pontasDaBarra(est90, E.resolver(est90, semSecao), 5, semSecao), { ini: null, fim: null, avisos: [] });
});

test('ligação 45° sem barra encontrando: ponta null e aviso', () => {
  const est = nova({ inicio: 'vazio', ligacao: '45' });
  est.barras.push({ id: 1, eixo: 'x', produto: 'P20', acabamento: null, giro: 0, virar: false,
    pos: { z: { de: 'inicio', mm: 0 }, y: { de: 'inicio', mm: 100 } },
    ini: { ref: 'caixa', ligacao: '45' }, fim: { ref: 'caixa', ligacao: '90' } });
  est.proximoId = 2;
  const p = E3.pontasDaBarra(est, E.resolver(est, semSecao), 1, semSecao);
  assert.deepEqual(p, { ini: null, fim: null, avisos: ['Ligação 45° da barra nº 1 sem barra encontrando.'] });
});

test('barra sem seção = caixa de erro fina, sem forma; vidro com erro não aparece; LED aparece', () => {
  let est = nova();
  // vidro encaixado sem canal (seção digitada não tem canal) = erro, não desenhado
  const v = P.inserirVidro(est, 'xy', 600, 400, 'V4', semSecao);
  est = v.estrutura;
  assert.equal(E3.caixasDaCena(est, semSecao).filter(c => c.tipo === 'vidro').length, 0);
  // com a profundidade do canal (10) e folga 2: 1178 × 778, espessura 4, no meio das barras da frente (z 390)
  est = P.editarVidro(est, v.id, 'canal', '10').estrutura;
  const vidros = E3.caixasDaCena(est, semSecao).filter(c => c.tipo === 'vidro');
  assert.equal(vidros.length, 1);
  assert.deepEqual(geo(vidros[0]), [600, 400, 390, 1178, 778, 4]);
  assert.deepEqual([vidros[0].id, vidros[0].cor, vidros[0].opacidade], [v.id, M3.CORES.vidro, 0.4]);
  assert.equal(vidros[0].forma, undefined);
  // LED na travessa 5 (abertura em +y): 8 mm em z, 3 mm em y, encostado na face y = 20
  const l = P.inserirLed(est, [5], 'LED', null);
  est = l.estrutura;
  const led = E3.caixasDaCena(est, semSecao).find(c => c.tipo === 'led');
  assert.deepEqual(geo(led), [600, 21.5, 10, 1160, 3, 8]);
  assert.deepEqual([led.id, led.cor], [l.id, '#ffe08a']);
  // barra 1 sem seção: caixa de erro de 4 mm na linha dela (x 0..4, z 0..4), de ponta a ponta
  est.barras.find(b => b.id === 1).produto = 'SEM';
  const caixas = E3.caixasDaCena(est, semSecao);
  const erro = caixas.find(c => c.id === 1);
  assert.equal(erro.tipo, 'erro');
  assert.deepEqual(geo(erro), [2, 400, 2, 4, 800, 4]);
  assert.deepEqual([erro.cor, erro.opacidade, erro.forma], [M3.CORES.erro, 0.35, undefined]);
  assert.equal(caixas.filter(c => c.tipo === 'erro').length, 1);
  // barra de comprimento zero: erro fino de 4 mm centrado na linha dela
  const e2 = nova();
  e2.barras.push({ id: 13, eixo: 'x', produto: 'P20', acabamento: null, giro: 0, virar: false,
    pos: { z: { de: 'inicio', mm: 100 }, y: { de: 'inicio', mm: 100 } },
    ini: { ref: 'caixa', ligacao: '90' }, fim: { ref: 1, ligacao: '90' } });
  e2.proximoId = 14;
  const zero = E3.caixasDaCena(e2, semSecao).find(c => c.id === 13);
  assert.equal(zero.tipo, 'erro');
  assert.deepEqual(geo(zero), [2, 110, 110, 4, 4, 4]);
});

test('fantasmas e selecionada seguem o padrão do montador (fantasma: true, selecionada: true)', () => {
  const est = E.bloquear(nova(), 3);
  const fantasmas = E.copiarArrastando(nova(), 5, 600, 400, 10, true, semSecao).fantasmas;
  assert.equal(fantasmas.length, 1);
  const caixas = E3.caixasDaCena(est, semSecao, { selecionado: 5, fantasmas });
  assert.equal(caixas.length, 13);
  assert.deepEqual(caixas.filter(c => c.selecionada).map(c => c.id), [5]);
  assert.equal(caixas.find(c => c.id === 5).selecionada, true);
  assert.deepEqual(caixas.filter(c => c.bloqueada).map(c => c.id), [3]);
  const f = caixas[12];
  assert.deepEqual([f.tipo, f.fantasma, f.opacidade, f.cor, f.forma], ['barra', true, 0.45, M3.CORES.selecao, undefined]);
  assert.deepEqual([f.w, f.h, f.d], [1160, 20, 20]);
});

test('cor: a da biblioteca pelo acabamento; senão cores.aluminio (opção) ou E3.COR_ALUMINIO', () => {
  const lib = { largura: 20, altura: 20, contorno: [[0, 0], [20, 0], [20, 20], [0, 20]], vazados: [[[5, 5], [15, 5], [15, 15], [5, 15]]],
    cores: { padrao: '#111111', porAcabamento: { Bronze: '#7a5c3a' } } };
  const est = nova();
  const caixas = E3.caixasDaCena(est, () => lib);
  assert.ok(caixas.every(c => c.cor === '#7a5c3a'));
  assert.deepEqual(caixas[0].forma.vazados, [[[5, 5], [15, 5], [15, 15], [5, 15]]]);
  est.barras[0].acabamento = 'Preto';
  assert.equal(E3.caixasDaCena(est, () => lib)[0].cor, '#111111');
  assert.ok(E3.caixasDaCena(nova(), semSecao, { cores: { aluminio: '#abcdef' } }).every(c => c.cor === '#abcdef'));
});

test('cotas (Altura antes) e eixos sem rodapé', () => {
  assert.deepEqual(E3.cotas(nova()), [
    { texto: 'A 800', de: { x: -70, y: 0, z: 405 }, ate: { x: -70, y: 800, z: 405 } },
    { texto: 'L 1200', de: { x: 0, y: 870, z: 405 }, ate: { x: 1200, y: 870, z: 405 } }
  ]);
  assert.deepEqual(E3.eixos(nova()), M3.eixos({ rodape: null }));
});

test('cores da barra: alumínio (não madeira), aresta grafite escura e a seleção não troca a cor da aresta', () => {
  assert.notEqual(E3.COR_ALUMINIO, M3.CORES.revestimento);
  assert.notEqual(E3.COR_ARESTA, M3.CORES.selecao);
  // aresta bem mais escura que o material: contraste visível nos dois fundos
  const luz = h => [1, 3, 5].reduce((a, i) => a + parseInt(h.slice(i, i + 2), 16), 0) / 3;
  assert.ok(luz(E3.COR_ALUMINIO) - luz(E3.COR_ARESTA) > 120);
  const sem = E3.caixasDaCena(nova(), semSecao);
  const com = E3.caixasDaCena(nova(), semSecao, { selecionado: 5 });
  const b5 = com.find(c => c.id === 5);
  assert.equal(b5.selecionada, true);
  assert.equal(b5.corAresta, E3.COR_ARESTA);
  assert.equal(b5.cor, sem.find(c => c.id === 5).cor);
  assert.ok(com.filter(c => c.tipo === 'barra').every(c => c.corAresta === E3.COR_ARESTA));
});
