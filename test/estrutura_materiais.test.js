// Estrutura de alumínio e vidro: lista de materiais ao vivo, sem preço (calculo/estrutura_materiais.js).
// caixa 800 (altura) × 1200 (largura) × 400 (profundidade), seção 20 × 20.
// Ids da caixa: montantes 1 a 4 (eixo y), travessas 5 a 8 (eixo x), profundidade 9 a 12 (eixo z).
const test = require('node:test');
const assert = require('node:assert');
const E = require('../calculo/estrutura.js');
const P = require('../calculo/estrutura_pecas.js');
const L = require('../calculo/estrutura_materiais.js');
const semSecao = () => null;
const caixa = (ligacao = '90') => E.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao, produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 } }, semSecao).estrutura;
const copia = o => JSON.parse(JSON.stringify(o));

test('caixa 90°: um grupo P20 Bronze com 12 barras, 9,28 m e cortes 1160 ×4, 800 ×4, 360 ×4', () => {
  const l = L.listar(caixa(), semSecao);
  assert.deepEqual(l.perfis.map(p => [p.produto, p.acabamento, p.barras, p.metros]), [['P20', 'Bronze', 12, 9.28]]);
  assert.deepEqual(l.perfis[0].cortes.map(c => [c.comprimento, c.ini, c.fim, c.quantidade]), [[1160, '90', '90', 4], [800, '90', '90', 4], [360, '90', '90', 4]]);
  assert.deepEqual([l.vidros, l.leds, l.acessorios, l.pendencias, l.avisos], [[], [], [], [], []]);
  assert.equal(l.valida, true);
  assert.equal(L.textoCorte(l.perfis[0].cortes[0]), 'Corte 1160 mm (90°/90°) × 4');
});

test('caixa 45°: 9,6 m; texto do corte mostra 45°/45°', () => {
  const l = L.listar(caixa('45'), semSecao);
  assert.deepEqual(l.perfis.map(p => [p.produto, p.acabamento, p.barras, p.metros]), [['P20', 'Bronze', 12, 9.6]]);
  assert.deepEqual(l.perfis[0].cortes.map(c => [c.comprimento, c.ini, c.fim, c.quantidade]), [[1200, '45', '45', 4], [800, '45', '45', 4], [400, '45', '45', 4]]);
  assert.deepEqual(l.perfis[0].cortes.map(L.textoCorte), ['Corte 1200 mm (45°/45°) × 4', 'Corte 800 mm (45°/45°) × 4', 'Corte 400 mm (45°/45°) × 4']);
  assert.equal(l.valida, true);
});

test('cortes iguais com pontas trocadas (45/90 e 90/45) somam juntos', () => {
  const est = copia(caixa());
  // travessa 5 com ini 45 e travessa 6 com fim 45: mesmo comprimento (1180) e mesmas pontas sem importar a ordem
  est.barras.find(b => b.id === 5).ini.ligacao = '45';
  est.barras.find(b => b.id === 6).fim.ligacao = '45';
  const l = L.listar(est, semSecao);
  assert.deepEqual(l.perfis[0].cortes.map(c => [c.comprimento, c.ini, c.fim, c.quantidade]), [[1180, '45', '90', 2], [1160, '90', '90', 2], [800, '90', '90', 4], [360, '90', '90', 4]]);
  assert.deepEqual([l.perfis[0].barras, l.perfis[0].metros], [12, 9.32]);
});

test('acabamentos diferentes viram grupos separados; vidros: m² da peça 774 × 1174 = 0,9087', () => {
  let est = copia(caixa());
  for (const id of [1, 2, 3, 4]) est.barras.find(b => b.id === id).acabamento = 'Preto';
  let l = L.listar(est, semSecao);
  assert.deepEqual(l.perfis.map(p => [p.produto, p.acabamento, p.barras, p.metros]), [['P20', 'Preto', 4, 3.2], ['P20', 'Bronze', 8, 6.08]]);
  // vidro encaixado com canal 8 na frente: 774 × 1174
  est = P.inserirVidro(est, 'xy', 600, 400, 'Incolor 4', semSecao).estrutura;
  est = P.editarVidro(est, 13, 'canal', '8').estrutura;
  // tampa de cima (horizontal, sobreposto): Profundidade 400 × Largura 1200 = 0,48 m²
  est = P.inserirVidro(est, 'xz', 600, 700, 'Incolor 4', semSecao).estrutura;
  est = P.editarVidro(est, 14, 'montagem', 'sobreposto').estrutura;
  l = L.listar(est, semSecao);
  assert.deepEqual(l.vidros, [
    { produto: 'Incolor 4', espessura: 4, montagem: 'encaixado', pecas: [{ dim1: 774, dim2: 1174, nomes: ['Altura', 'Largura'], quantidade: 1 }], m2: 0.9087 },
    { produto: 'Incolor 4', espessura: 4, montagem: 'sobreposto', pecas: [{ dim1: 400, dim2: 1200, nomes: ['Profundidade', 'Largura'], quantidade: 1 }], m2: 0.48 }
  ]);
  assert.equal(L.textoVidro(l.vidros[0].pecas[0]), 'Altura 774 × Largura 1174 mm × 1');
  // duas peças iguais somam quantidade e m²
  est = P.inserirVidro(est, 'xy', 600, 400, 'Incolor 4', semSecao).estrutura;   // 15, mesmo quadro da frente
  est = P.editarVidro(est, 15, 'canal', '8').estrutura;
  l = L.listar(est, semSecao);
  assert.deepEqual(l.vidros[0].pecas, [{ dim1: 774, dim2: 1174, nomes: ['Altura', 'Largura'], quantidade: 2 }]);
  assert.equal(l.vidros[0].m2, 1.8174);
  assert.equal(L.textoVidro(l.vidros[0].pecas[0]), 'Altura 774 × Largura 1174 mm × 2');
});

test('LEDs por produto + acabamento e acessórios por produto', () => {
  let est = caixa();
  est = P.inserirLed(est, [8], 'Fita LED', 'Branco frio').estrutura;   // 1,16
  est = P.inserirLed(est, [6], 'Fita LED', 'Branco frio').estrutura;   // 1,16
  est = P.inserirLed(est, [5], 'Fita LED', 'Branco quente').estrutura;
  est = P.inserirAcessorio(est, 'Dobradiça', '4').estrutura;
  est = P.inserirAcessorio(est, 'Puxador', '1').estrutura;
  est = P.inserirAcessorio(est, 'Dobradiça', '2').estrutura;
  const l = L.listar(est, semSecao);
  assert.deepEqual(l.leds, [{ produto: 'Fita LED', acabamento: 'Branco frio', metros: 2.32 }, { produto: 'Fita LED', acabamento: 'Branco quente', metros: 1.16 }]);
  assert.deepEqual(l.acessorios, [{ produto: 'Dobradiça', unidades: 6 }, { produto: 'Puxador', unidades: 1 }]);
  assert.equal(l.valida, true);
});

test('pendência tira a peça das somas e valida = false; nenhum campo de dinheiro', () => {
  assert.doesNotMatch(JSON.stringify(L.listar(caixa(), semSecao)), /"(valor|preco|total|unitario)/);
  // barra 1 com perfil sem seção: fora das somas. As travessas 5 e 7 e as de profundidade 9 e 11 estão presas
  // a ela (ini): o resolver as estende até a face da caixa (comprimento inventado), então também saem das somas.
  // Ficam 2, 3, 4 (800) + 6, 8 (1160) + 10, 12 (360) = 2,4 + 2,32 + 0,72 = 5,44 m em 7 barras
  let est = copia(caixa());
  est.barras.find(b => b.id === 1).produto = 'P99';
  // vidro encaixado sem canal (13) e LED numa barra que não existe (14): pendências, fora das somas
  est = P.inserirVidro(est, 'xy', 600, 400, 'Incolor 4', semSecao).estrutura;   // 13
  est = P.inserirLed(est, [8], 'Fita LED', null).estrutura;                     // 14
  est.leds[0].barras = [99];
  const l = L.listar(est, semSecao);
  assert.deepEqual(l.perfis.map(p => [p.produto, p.acabamento, p.barras, p.metros]), [['P20', 'Bronze', 7, 5.44]]);
  assert.deepEqual(l.perfis[0].cortes.map(c => [c.comprimento, c.ini, c.fim, c.quantidade]), [[1160, '90', '90', 2], [800, '90', '90', 3], [360, '90', '90', 2]]);
  assert.deepEqual([l.vidros, l.leds], [[], []]);
  assert.deepEqual(l.pendencias, [
    'Barra nº 1 (P99): informe a largura e a altura da seção.',
    'Barra nº 5: presa à barra nº 1, que está com pendência.',
    'Barra nº 7: presa à barra nº 1, que está com pendência.',
    'Barra nº 9: presa à barra nº 1, que está com pendência.',
    'Barra nº 11: presa à barra nº 1, que está com pendência.',
    'Vidro nº 13: informe a profundidade do canal.',
    'LED nº 14: comprimento da barra nº 99 desconhecido.'
  ]);
  assert.equal(l.valida, false);
  assert.doesNotMatch(JSON.stringify(l), /"(valor|preco|total|unitario)/);
});

test('barra presa pelo fim a barra com pendência; as duas pontas quebradas citam a do início', () => {
  // barra 3 sem seção: 5 e 7 presas pelo fim (ref 3), 10 e 12 pelo início (ref 3)
  let est = copia(caixa());
  est.barras.find(b => b.id === 3).produto = 'P99';
  let l = L.listar(est, semSecao);
  assert.deepEqual(l.pendencias, [
    'Barra nº 3 (P99): informe a largura e a altura da seção.',
    'Barra nº 5: presa à barra nº 3, que está com pendência.',
    'Barra nº 7: presa à barra nº 3, que está com pendência.',
    'Barra nº 10: presa à barra nº 3, que está com pendência.',
    'Barra nº 12: presa à barra nº 3, que está com pendência.'
  ]);
  // 1, 2, 4 (800) + 6, 8 (1160) + 9, 11 (360) = 2,4 + 2,32 + 0,72
  assert.deepEqual(l.perfis.map(p => [p.barras, p.metros]), [[7, 5.44]]);
  // barras 1 e 3 sem seção: 5 e 7 dependem das duas e citam a do início (1)
  est.barras.find(b => b.id === 1).produto = 'P99';
  l = L.listar(est, semSecao);
  assert.deepEqual(l.pendencias, [
    'Barra nº 1 (P99): informe a largura e a altura da seção.',
    'Barra nº 3 (P99): informe a largura e a altura da seção.',
    'Barra nº 5: presa à barra nº 1, que está com pendência.',
    'Barra nº 7: presa à barra nº 1, que está com pendência.',
    'Barra nº 9: presa à barra nº 1, que está com pendência.',
    'Barra nº 10: presa à barra nº 3, que está com pendência.',
    'Barra nº 11: presa à barra nº 1, que está com pendência.',
    'Barra nº 12: presa à barra nº 3, que está com pendência.'
  ]);
  // sobram 2, 4 (800) + 6, 8 (1160) = 1,6 + 2,32
  assert.deepEqual(l.perfis.map(p => [p.barras, p.metros]), [[4, 3.92]]);
  assert.equal(l.valida, false);
});

test('acessório sem produto ou com quantidade inválida (rascunho/JSON) = pendência, fora das somas', () => {
  let est = P.inserirAcessorio(caixa(), 'Dobradiça', '4').estrutura;   // 13
  est = P.inserirAcessorio(est, 'Puxador', '2').estrutura;              // 14
  est = P.inserirAcessorio(est, 'Dobradiça', '1').estrutura;            // 15
  est = P.inserirAcessorio(est, 'Pé', '3').estrutura;                   // 16
  est = P.inserirAcessorio(est, 'Pé', '3').estrutura;                   // 17
  est = copia(est);
  est.acessorios.find(a => a.id === 14).produto = ' ';
  est.acessorios.find(a => a.id === 15).quantidade = 0;
  est.acessorios.find(a => a.id === 16).quantidade = 2.5;
  est.acessorios.find(a => a.id === 17).quantidade = '3';
  let l = L.listar(est, semSecao);
  assert.deepEqual(l.acessorios, [{ produto: 'Dobradiça', unidades: 4 }]);
  assert.deepEqual(l.pendencias, [
    'Acessório nº 14: escolha o produto.',
    'Acessório nº 15: quantidade inválida.',
    'Acessório nº 16: quantidade inválida.',
    'Acessório nº 17: quantidade inválida.'
  ]);
  assert.equal(l.valida, false);
  // acima de 999 e sem quantidade também
  est.acessorios = [{ id: 13, produto: 'Dobradiça', quantidade: 1000, ligadoA: null }, { id: 14, produto: 'Puxador', ligadoA: null }];
  l = L.listar(est, semSecao);
  assert.deepEqual([l.acessorios, l.pendencias], [[], ['Acessório nº 13: quantidade inválida.', 'Acessório nº 14: quantidade inválida.']]);
});

test('aviso do vidro vai para avisos e a peça continua na soma; entrada intacta', () => {
  const comCanal = { largura: 20, altura: 20, contorno: [[0, 0], [20, 0], [20, 20], [0, 20]], vazados: [], canalVidro: { x0: 8, x1: 12, y0: 12 } };
  const secao = p => p === 'P20' ? comCanal : null;
  let est = E.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 } }, secao).estrutura;
  est = P.inserirVidro(est, 'xy', 600, 400, 'Incolor 6', secao).estrutura;
  est = P.editarVidro(est, 13, 'espessura', '6').estrutura;
  const antes = copia(est);
  const l = L.listar(est, secao);
  assert.deepEqual(l.avisos, ['Vidro nº 13: espessura 6 mm maior que o canal (4 mm).']);
  assert.deepEqual(l.vidros.map(v => [v.espessura, v.m2]), [[6, 0.9087]]);
  assert.equal(l.valida, true);
  assert.deepEqual(est, antes);
});
