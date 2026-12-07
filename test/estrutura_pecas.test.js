// Estrutura de alumínio e vidro: vidros, LED e acessórios (calculo/estrutura_pecas.js).
// caixa 800 (altura) × 1200 (largura) × 400 (profundidade), seção 20 × 20, 90°.
// Ids da caixa: montantes 1 (esq, trás), 2 (esq, frente), 3 (dir, trás), 4 (dir, frente);
// travessas 5 (baixo, trás), 6 (baixo, frente), 7 (cima, trás), 8 (cima, frente); profundidade 9 a 12.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../calculo/estrutura.js');
const P = require('../calculo/estrutura_pecas.js');
const semSecao = () => null;
const caixa = (secaoDe = semSecao) => E.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 } }, secaoDe).estrutura;
const medir = (est, secaoDe = semSecao) => P.medir(est, E.resolver(est, secaoDe), secaoDe);
const copia = o => JSON.parse(JSON.stringify(o));
const comCanal = { largura: 20, altura: 20, contorno: [[0, 0], [20, 0], [20, 20], [0, 20]], vazados: [], canalVidro: { x0: 8, x1: 12, y0: 12 } };
const secaoCanal = p => p === 'P20' ? comCanal : null;

test('constantes', () => {
  assert.deepEqual([P.ESPESSURA_PADRAO, P.FOLGA_PADRAO, P.RECUO_PADRAO, P.PLANOS], [4, 2, 0, ['xy', 'yz', 'xz']]);
});
test('acharQuadro: frente, lateral pelo lado do x, horizontal na altura mais próxima; fora = null', () => {
  const est = caixa();
  assert.deepEqual(P.acharQuadro(est, 'xy', 600, 400, semSecao), { plano: 'xy', barras: [6, 8, 2, 4] });
  assert.deepEqual(P.acharQuadro(est, 'yz', 100, 400, semSecao), { plano: 'yz', barras: [9, 11, 1, 2] });
  assert.deepEqual(P.acharQuadro(est, 'yz', 1100, 400, semSecao), { plano: 'yz', barras: [10, 12, 3, 4] });
  assert.deepEqual(P.acharQuadro(est, 'xz', 600, 700, semSecao), { plano: 'xz', barras: [7, 8, 11, 12] });
  assert.deepEqual(P.acharQuadro(est, 'xz', 600, 100, semSecao), { plano: 'xz', barras: [5, 6, 9, 10] });
  assert.equal(P.acharQuadro(est, 'xy', 1500, 400, semSecao), null);
  assert.equal(P.acharQuadro(est, 'ab', 600, 400, semSecao), null);
});
test('encaixado com canal digitado 8: 760 + 16 - 2 = 774 (altura) por 1160 + 16 - 2 = 1174 (largura)', () => {
  let est = caixa();
  const r = P.inserirVidro(est, 'xy', 600, 400, 'Incolor 4', semSecao);
  assert.equal(r.ok, true);
  est = r.estrutura;
  assert.deepEqual(est.vidros[0], { id: 13, produto: 'Incolor 4', espessura: 4, montagem: 'encaixado', folga: 2, recuo: 0, canal: null, quadro: { plano: 'xy', barras: [6, 8, 2, 4] } });
  assert.equal(est.proximoId, 14);
  est = P.editarVidro(est, est.vidros[0].id, 'canal', '8').estrutura;
  const m = medir(est);
  const v = m.vidros[0];
  assert.deepEqual([v.dim1, v.dim2, v.nomes], [774, 1174, ['Altura', 'Largura']]);
  assert.deepEqual([v.id, v.plano, v.erro, v.aviso], [13, 'xy', null, null]);
  // centrado no vão (folga 1 de cada lado) e no meio das barras da frente (z 380..400)
  assert.deepEqual([v.x0, v.x1, v.y0, v.y1, v.z0, v.z1], [13, 1187, 13, 787, 388, 392]);
  assert.deepEqual([m.pendencias, m.avisos], [[], []]);
});
test('sobreposto: externa 800 × 1200; recuo 5 em cada borda = 790 × 1190', () => {
  let est = P.inserirVidro(caixa(), 'xy', 600, 400, 'Incolor 4', semSecao).estrutura;
  est = P.editarVidro(est, 13, 'montagem', 'sobreposto').estrutura;
  let v = medir(est).vidros[0];
  assert.deepEqual([v.dim1, v.dim2, v.erro], [800, 1200, null]);
  est = P.editarVidro(est, 13, 'recuo', '5').estrutura;
  v = medir(est).vidros[0];
  assert.deepEqual([v.dim1, v.dim2], [790, 1190]);
  // na face de fora do quadro da frente (borda mais próxima = frente)
  assert.deepEqual([v.x0, v.x1, v.y0, v.y1, v.z0, v.z1], [5, 1195, 5, 795, 400, 404]);
  // horizontal: em cima do quadro (y 800..804); nomes Profundidade × Largura
  let h = P.inserirVidro(caixa(), 'xz', 600, 700, 'Incolor 4', semSecao).estrutura;
  h = P.editarVidro(h, 13, 'montagem', 'sobreposto').estrutura;
  const vh = medir(h).vidros[0];
  assert.deepEqual([vh.dim1, vh.dim2, vh.nomes, vh.y0, vh.y1], [400, 1200, ['Profundidade', 'Largura'], 800, 804]);
  // lateral esquerda: virado para fora (x -4..0); Altura × Profundidade
  let l = P.inserirVidro(caixa(), 'yz', 100, 400, 'Incolor 4', semSecao).estrutura;
  l = P.editarVidro(l, 13, 'montagem', 'sobreposto').estrutura;
  const vl = medir(l).vidros[0];
  assert.deepEqual([vl.dim1, vl.dim2, vl.nomes, vl.x0, vl.x1], [800, 400, ['Altura', 'Profundidade'], -4, 0]);
});
test('canal pela seção só quando a abertura aponta para o quadro; espessura maior que o canal = aviso, não erro', () => {
  // seção { largura: 20, altura: 20, canalVidro: { x0: 8, x1: 12, y0: 12 } } -> canal 8, largura 4; vidro de 6 mm -> aviso
  let est = P.inserirVidro(caixa(secaoCanal), 'xy', 600, 400, 'Incolor 6', secaoCanal).estrutura;
  let m = medir(est, secaoCanal);
  assert.deepEqual([m.vidros[0].dim1, m.vidros[0].dim2, m.vidros[0].erro, m.vidros[0].aviso], [774, 1174, null, null]);
  est = P.editarVidro(est, 13, 'espessura', '6').estrutura;
  m = medir(est, secaoCanal);
  assert.deepEqual([m.vidros[0].dim1, m.vidros[0].dim2, m.vidros[0].erro], [774, 1174, null]);
  assert.equal(m.vidros[0].aviso, 'Vidro nº 13: espessura 6 mm maior que o canal (4 mm).');
  assert.deepEqual([m.pendencias, m.avisos], [[], ['Vidro nº 13: espessura 6 mm maior que o canal (4 mm).']]);
  // montante da esquerda girado 180°: a abertura fica para fora; sem canal digitado = pendência
  est = E.girar(E.girar(est, 2).estrutura, 2).estrutura;
  m = medir(est, secaoCanal);
  assert.equal(m.vidros[0].erro, 'Vidro nº 13: informe a profundidade do canal.');
  assert.deepEqual([m.vidros[0].dim1, m.vidros[0].dim2], [null, null]);
  // com canal digitado 5 nesse lado: 1160 + 5 + 8 - 2 = 1171; a altura segue pela seção
  est = P.editarVidro(est, 13, 'canal', '5').estrutura;
  m = medir(est, secaoCanal);
  assert.deepEqual([m.vidros[0].dim1, m.vidros[0].dim2, m.vidros[0].erro], [774, 1171, null]);
});
test('encaixado sem canal conhecido = pendência; vidro sem quadro = pendência', () => {
  let est = E.inserirBarra(caixa(), 'y', 600, 400, semSecao).estrutura;   // montante 13
  est = P.inserirVidro(est, 'xy', 300, 400, 'Incolor 4', semSecao).estrutura;   // vidro 14
  let m = medir(est);
  assert.deepEqual(m.pendencias, ['Vidro nº 14: informe a profundidade do canal.']);
  assert.equal(m.vidros[0].erro, 'Vidro nº 14: informe a profundidade do canal.');
  est = E.apagar(est, 13, semSecao).estrutura;
  m = medir(est);
  assert.equal(est.vidros[0].quadro, null);
  assert.deepEqual(m.pendencias, ['Vidro nº 14: sem quadro fechado.']);
  assert.deepEqual([m.vidros[0].plano, m.vidros[0].dim1, m.vidros[0].x0], [null, null, null]);
  // quadro com barra que não existe mais
  const fantasma = copia(est);
  fantasma.vidros[0].quadro = { plano: 'xy', barras: [6, 8, 2, 99] };
  assert.deepEqual(medir(fantasma).pendencias, ['Vidro nº 14: sem quadro fechado.']);
  // sem barras: não há quadro
  const vazio = E.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'vazio', ligacao: '90', produto: 'P20', secao: { largura: 20, altura: 20 } }, semSecao).estrutura;
  assert.deepEqual(P.inserirVidro(vazio, 'xy', 600, 400, 'Incolor 4', semSecao), { ok: false, erro: 'Não há quadro fechado de barras nesse ponto.' });
});
test('editarVidro: limites e entrada intacta', () => {
  const est = P.inserirVidro(caixa(), 'xy', 600, 400, 'Incolor 4', semSecao).estrutura;
  const antes = copia(est);
  assert.equal(P.editarVidro(est, 13, 'espessura', '0').erro, 'Informe a espessura do vidro em mm (número inteiro de 1 a 50).');
  assert.equal(P.editarVidro(est, 13, 'espessura', '51').ok, false);
  assert.equal(P.editarVidro(est, 13, 'folga', '101').erro, 'Informe a folga do vidro em mm (número inteiro de 0 a 100).');
  assert.equal(P.editarVidro(est, 13, 'recuo', '-1').erro, 'Informe o recuo do vidro em mm (número inteiro de 0 a 100).');
  assert.equal(P.editarVidro(est, 13, 'canal', 'x').erro, 'Informe a profundidade do canal em mm (número inteiro de 0 a 100).');
  assert.equal(P.editarVidro(est, 13, 'montagem', 'colado').erro, 'Escolha a montagem do vidro: encaixado ou sobreposto.');
  assert.equal(P.editarVidro(est, 13, 'produto', ' ').erro, 'Escolha o vidro.');
  assert.equal(P.editarVidro(est, 99, 'folga', '1').erro, 'Vidro não encontrado.');
  assert.equal(P.editarVidro(est, 13, 'cor', '1').erro, 'Campo do vidro inválido.');
  const c = P.editarVidro(P.editarVidro(est, 13, 'canal', '8').estrutura, 13, 'canal', '').estrutura;
  assert.equal(c.vidros[0].canal, null);
  assert.deepEqual(P.editarVidro(est, 13, 'espessura', 6).estrutura.vidros[0].espessura, 6);
  assert.deepEqual(est, antes);
  assert.equal(P.inserirVidro(est, 'ab', 600, 400, 'Incolor 4', semSecao).erro, 'Escolha o plano do vidro.');
  assert.equal(P.inserirVidro(est, 'xy', 600, 400, '', semSecao).erro, 'Escolha o vidro.');
  // o rascunho com vidro, LED e acessório volta igual
  let todos = P.inserirLed(est, [8], 'Fita LED', null).estrutura;
  todos = P.inserirAcessorio(todos, 'Dobradiça', '4').estrutura;
  assert.deepEqual(E.restaurar(E.serializar(todos)).estrutura, todos);
});
test('mover o montante do meio reajusta os vidros dos dois módulos (Review Focus)', () => {
  // dois quadros frontais separados por um montante em x = 600; mover para 400: largura do esquerdo diminui 200, a do direito aumenta 200
  let est = E.inserirBarra(caixa(), 'y', 600, 400, semSecao).estrutura;   // montante 13 (x 590..610)
  est = P.inserirVidro(est, 'xy', 300, 400, 'Incolor 4', semSecao).estrutura;   // 14: [6, 8, 2, 13]
  est = P.inserirVidro(est, 'xy', 900, 400, 'Incolor 4', semSecao).estrutura;   // 15: [6, 8, 13, 4]
  assert.deepEqual(est.vidros.map(v => v.quadro.barras), [[6, 8, 2, 13], [6, 8, 13, 4]]);
  est = P.editarVidro(est, 14, 'canal', '8').estrutura;
  est = P.editarVidro(est, 15, 'canal', '8').estrutura;
  let m = medir(est);
  assert.deepEqual(m.vidros.map(v => [v.dim1, v.dim2]), [[774, 584], [774, 584]]);   // 570 + 16 - 2
  est = E.mover(est, 13, 400, 400, 10, true, semSecao).estrutura;
  m = medir(est);
  assert.deepEqual(m.vidros.map(v => [v.dim1, v.dim2]), [[774, 384], [774, 784]]);
  assert.deepEqual(m.pendencias, []);
});
test('LED na travessa de cima da frente = 1,16 m; comprimento digitado manda; acessório recusa quantidade 0', () => {
  const base = caixa();
  let r = P.inserirLed(base, [8], 'Fita LED', 'Branco frio');
  assert.equal(r.ok, true);
  let est = r.estrutura;
  assert.deepEqual(est.leds[0], { id: 13, produto: 'Fita LED', acabamento: 'Branco frio', barras: [8], comprimento: null });
  let m = medir(est);
  assert.deepEqual(m.leds, [{ id: 13, metros: 1.16, erro: null }]);
  est = P.editarLed(est, 13, 'barras', [8, 6]).estrutura;
  assert.deepEqual(medir(est).leds[0].metros, 2.32);
  est = P.editarLed(est, 13, 'comprimento', '1500').estrutura;
  assert.deepEqual(medir(est).leds[0], { id: 13, metros: 1.5, erro: null });
  est = P.editarLed(est, 13, 'comprimento', '').estrutura;
  assert.equal(est.leds[0].comprimento, null);
  est = P.editarLed(est, 13, 'acabamento', '').estrutura;
  assert.equal(est.leds[0].acabamento, null);
  // barra apagada: o LED perde a barra
  const sem = E.apagar(P.inserirLed(base, [8], 'Fita LED', null).estrutura, 8, semSecao).estrutura;
  m = medir(sem);
  assert.deepEqual(m.leds, [{ id: 13, metros: null, erro: 'LED nº 13: sem barra.' }]);
  assert.deepEqual(m.pendencias, ['LED nº 13: sem barra.']);
  assert.equal(P.inserirLed(base, [], 'Fita LED', null).erro, 'Escolha as barras do LED.');
  assert.equal(P.inserirLed(base, [99], 'Fita LED', null).erro, 'Escolha as barras do LED.');
  assert.equal(P.inserirLed(base, [8], '', null).erro, 'Escolha o LED.');
  assert.equal(P.editarLed(est, 13, 'comprimento', '0').erro, 'Informe o comprimento do LED em mm (número inteiro de 1 a 100000).');
  assert.equal(P.editarLed(est, 99, 'produto', 'X').erro, 'LED não encontrado.');
  // acessórios
  assert.equal(P.inserirAcessorio(base, 'Dobradiça', '0').erro, 'Informe a quantidade (número inteiro de 1 a 999).');
  assert.equal(P.inserirAcessorio(base, 'Dobradiça', '1000').ok, false);
  assert.equal(P.inserirAcessorio(base, '', '2').erro, 'Escolha o acessório.');
  const a = P.inserirAcessorio(base, 'Dobradiça', '4').estrutura;
  assert.deepEqual(a.acessorios, [{ id: 13, produto: 'Dobradiça', quantidade: 4, ligadoA: null }]);
  assert.equal(P.editarAcessorio(a, 13, 'quantidade', '0').erro, 'Informe a quantidade (número inteiro de 1 a 999).');
  assert.equal(P.editarAcessorio(a, 13, 'quantidade', '7').estrutura.acessorios[0].quantidade, 7);
  assert.equal(P.editarAcessorio(a, 13, 'produto', 'Puxador').estrutura.acessorios[0].produto, 'Puxador');
  assert.equal(P.editarAcessorio(a, 99, 'quantidade', '2').erro, 'Acessório não encontrado.');
  assert.deepEqual(base.leds.concat(base.acessorios), []);
});
test('folga ou recuo maior que o quadro = pendência, sem medida (nunca zero nem negativo)', () => {
  const estreita = largura => E.novo({ altura: '800', largura, profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', secao: { largura: 20, altura: 20 } }, semSecao).estrutura;
  // encaixado: vão 10 (largura 50), canal 0, folga 100 -> 10 + 0 - 100 = -90
  let est = P.inserirVidro(estreita('50'), 'xy', 25, 400, 'Incolor 4', semSecao).estrutura;
  est = P.editarVidro(est, 13, 'canal', '0').estrutura;
  est = P.editarVidro(est, 13, 'folga', '100').estrutura;
  let m = medir(est);
  assert.deepEqual(m.pendencias, ['Vidro nº 13: folga ou recuo maior que o quadro.']);
  assert.deepEqual([m.vidros[0].plano, m.vidros[0].dim1, m.vidros[0].dim2, m.vidros[0].x0, m.vidros[0].z1, m.vidros[0].aviso], ['xy', null, null, null, null, null]);
  // a mesma com folga 2: 10 + 0 - 2 = 8
  m = medir(P.editarVidro(est, 13, 'folga', '2').estrutura);
  assert.deepEqual([m.vidros[0].dim1, m.vidros[0].dim2, m.pendencias], [758, 8, []]);
  // sobreposto: externa 41 (largura 41), recuo 100 -> 41 - 200 = -159
  est = P.inserirVidro(estreita('41'), 'xy', 20.5, 400, 'Incolor 4', semSecao).estrutura;
  est = P.editarVidro(est, 13, 'montagem', 'sobreposto').estrutura;
  est = P.editarVidro(est, 13, 'recuo', '100').estrutura;
  m = medir(est);
  assert.deepEqual(m.pendencias, ['Vidro nº 13: folga ou recuo maior que o quadro.']);
  assert.deepEqual([m.vidros[0].dim1, m.vidros[0].dim2, m.vidros[0].y0], [null, null, null]);
  // recuo 20: 41 - 40 = 1 e 800 - 40 = 760
  m = medir(P.editarVidro(est, 13, 'recuo', '20').estrutura);
  assert.deepEqual([m.vidros[0].dim1, m.vidros[0].dim2, m.pendencias], [760, 1, []]);
});
