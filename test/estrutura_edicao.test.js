// Estrutura de alumínio e vidro: edição das barras, ligações, cotas, histórico e rascunho (calculo/estrutura.js).
// caixa 800 (altura) × 1200 (largura) × 400 (profundidade), seção 20 × 20, 90°, vista de frente.
// Ids da caixa: montantes 1 (esq, trás), 2 (esq, frente), 3 (dir, trás), 4 (dir, frente);
// travessas 5 (baixo, trás), 6 (baixo, frente), 7 (cima, trás), 8 (cima, frente); profundidade 9 a 12.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../calculo/estrutura.js');
const semSecao = () => null;
const caixa = (extra = {}) => E.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 }, ...extra }, semSecao).estrutura;
const res = (est, id) => E.resolver(est, semSecao).barras.find(b => b.id === id);
const barra = (est, id) => est.barras.find(b => b.id === id);
const copia = o => JSON.parse(JSON.stringify(o));

// montante no meio (id 13) e travessas à esquerda (14) e à direita (15) dele, a meia altura
function comModulos() {
  let est = E.inserirBarra(caixa(), 'y', 600, 400, semSecao).estrutura;
  est = E.inserirBarra(est, 'x', 300, 400, semSecao).estrutura;
  return E.inserirBarra(est, 'x', 900, 400, semSecao).estrutura;
}

test('inserir montante no meio: pontas presas às travessas de baixo e de cima, corte 760', () => {
  const r = E.inserirBarra(caixa(), 'y', 600, 400, semSecao);
  assert.equal(r.ok, true);
  const b = r.estrutura.barras.at(-1);
  assert.deepEqual([b.ini.ligacao, b.fim.ligacao], ['90', '90']);
  assert.deepEqual([b.ini.ref, b.fim.ref], [6, 8]);
  assert.deepEqual([b.id, b.produto, b.acabamento, r.estrutura.proximoId], [13, 'P20', 'Bronze', 14]);
  assert.deepEqual(b.pos.z, { de: 'fim', mm: 0 });
  const rb = res(r.estrutura, b.id);
  assert.equal(rb.corte, 760);
  assert.deepEqual([rb.x0, rb.x1, rb.y0, rb.y1, rb.z0, rb.z1], [590, 610, 20, 780, 380, 400]);
});
test('inserir: travessa entre o montante da caixa e o do meio; profundidade presa ao de trás e ao da frente', () => {
  const est = comModulos();
  assert.deepEqual([barra(est, 14).ini.ref, barra(est, 14).fim.ref], [2, 13]);
  assert.deepEqual([barra(est, 15).ini.ref, barra(est, 15).fim.ref], [13, 4]);
  assert.deepEqual([res(est, 14).corte, res(est, 15).corte], [570, 570]);
  // barra de profundidade no canto de baixo à esquerda, por dentro: presa aos montantes 1 e 2
  const r = E.inserirBarra(caixa(), 'z', 10, 10, semSecao);
  const z = r.estrutura.barras.at(-1);
  assert.deepEqual([z.ini.ref, z.fim.ref], [1, 2]);
  assert.equal(res(r.estrutura, z.id).corte, 360);
  // sem perfil padrão com seção: recusa (mensagem da Tarefa 3); eixo inválido: recusa
  const semMedida = caixa();
  semMedida.secoesDigitadas = {};
  assert.equal(E.inserirBarra(semMedida, 'y', 600, 400, semSecao).erro, 'O perfil P20 não tem desenho na biblioteca: informe a largura e a altura da seção (mm).');
  assert.equal(E.inserirBarra(caixa(), 'w', 10, 10, semSecao).ok, false);
});
test('inserir numa caixa em 45°: as pontas da barra nova nascem em 90° (corte 760)', () => {
  const r = E.inserirBarra(caixa({ ligacao: '45' }), 'y', 600, 400, semSecao);
  const b = r.estrutura.barras.at(-1);
  assert.deepEqual([b.ini.ligacao, b.fim.ligacao], ['90', '90']);
  assert.equal(res(r.estrutura, b.id).corte, 760);
});
test('mover o montante do meio: as travessas presas a ele acompanham (módulos assimétricos)', () => {
  const est = comModulos();
  const antes = copia(est);
  const hist = E.historico(est);
  const r = E.mover(est, 13, 400, 400, 10, true, semSecao);
  assert.deepEqual(r.guias, []);
  hist.aplicar(r.estrutura);
  assert.deepEqual(est, antes); // a entrada não muda
  assert.deepEqual([res(r.estrutura, 13).x0, res(r.estrutura, 13).x1], [390, 410]);
  assert.equal(res(r.estrutura, 14).corte, 400 - 20 - 10); // 370
  assert.equal(res(r.estrutura, 15).corte, 1180 - 410);    // 770
  assert.equal(res(r.estrutura, 13).corte, 760);
  // um passo só no histórico
  assert.equal(hist.desfazer(), est);
  assert.equal(hist.podeDesfazer(), false);
  assert.equal(res(hist.atual(), 14).corte, 570);
});
test('mover: fica dentro da caixa, o ímã puxa para as faces e centros; montante andando só em x', () => {
  const est = comModulos();
  const fora = E.mover(est, 13, 5000, 9999, 10, true, semSecao).estrutura;
  // medidas elásticas (2026-12-08): para no montante 4 (vizinho paralelo), largura 1200. O brief pedia [1160, 1180],
  // mas ali a travessa 15 (13 → 4) ficaria com corte 0 (pendência nova): o arraste para na última posição válida
  assert.deepEqual([res(fora, 13).x0, res(fora, 13).x1, fora.largura], [1159, 1179, 1200]);
  assert.deepEqual(E.resolver(fora, semSecao).pendencias, []);
  const comIma = E.mover(est, 13, 607, 400, 10, false, semSecao);
  assert.equal(res(comIma.estrutura, 13).x0, 600);
  assert.deepEqual(comIma.guias, [{ eixo: 'x', mm: 600 }]);
  assert.equal(res(E.mover(est, 13, 607, 400, 10, true, semSecao).estrutura, 13).x0, 597);
});
test('mover: a ponta cujo apoio deixou de cruzar a barra se prende de novo, mantendo a ligação', () => {
  // barra de profundidade no canto de baixo à esquerda (presa aos montantes 1 e 2), levada para o meio
  let est = E.inserirBarra(caixa(), 'z', 10, 10, semSecao).estrutura;
  est.barras.at(-1).fim.ligacao = '45';
  const r = E.mover(est, 13, 600, 400, 10, true, semSecao).estrutura;
  const z = barra(r, 13);
  assert.deepEqual([z.ini.ref, z.fim.ref, z.fim.ligacao], ['caixa', 'caixa', '45']);
  assert.equal(res(r, 13).corte, 400);
  // levada para a frente de baixo no meio: atravessa as travessas 5 (trás) e 6 (frente)
  const r2 = E.mover(est, 13, 600, 10, 10, true, semSecao).estrutura;
  assert.deepEqual([barra(r2, 13).ini.ref, barra(r2, 13).fim.ref], [5, 6]);
  assert.equal(res(r2, 13).corte, 400 - 20); // 45° na ponta da frente: até a face de fora da travessa 6
});
test('apagar barra de apoio: pontas reencaixam na caixa/na próxima, vidro perde o quadro, LED perde a barra', () => {
  const est = comModulos();
  est.vidros.push({ id: 16, produto: 'V4', espessura: 4, montagem: 'encaixado', folga: 2, recuo: 0, canal: null, quadro: { plano: 'xy', barras: [6, 14, 2, 13] } });
  est.vidros.push({ id: 17, produto: 'V4', espessura: 4, montagem: 'encaixado', folga: 2, recuo: 0, canal: null, quadro: { plano: 'xy', barras: [14, 8, 2, 4] } });
  est.leds.push({ id: 18, produto: 'LED', acabamento: null, barras: [13, 8], comprimento: null });
  est.proximoId = 19;
  const antes = copia(est);
  const r = E.apagar(est, 13, semSecao);
  assert.equal(r.ok, true);
  assert.deepEqual(est, antes);
  assert.equal(barra(r.estrutura, 13), undefined);
  assert.deepEqual([barra(r.estrutura, 14).ini.ref, barra(r.estrutura, 14).fim.ref], [2, 4]);
  assert.deepEqual([barra(r.estrutura, 15).ini.ref, barra(r.estrutura, 15).fim.ref], [2, 4]);
  assert.deepEqual([res(r.estrutura, 14).corte, res(r.estrutura, 15).corte], [1160, 1160]);
  assert.equal(r.estrutura.vidros[0].quadro, null);
  assert.deepEqual(r.estrutura.vidros[1].quadro, { plano: 'xy', barras: [14, 8, 2, 4] });
  assert.deepEqual(r.estrutura.leds[0].barras, [8]);
  // apagar um montante da caixa: a travessa presa a ele vai até a caixa
  const r2 = E.apagar(caixa(), 2, semSecao).estrutura;
  assert.equal(barra(r2, 6).ini.ref, 'caixa');
  assert.equal(res(r2, 6).corte, 1180);
});
test('mudarLigacao no canto: a ponta da outra barra muda junto; 90 -> 45 alonga a travessa para 1200', () => {
  const est = caixa();
  const r1 = E.mudarLigacao(est, 6, 'ini', '45', semSecao);
  assert.equal(r1.ok, true);
  assert.equal(barra(r1.estrutura, 6).ini.ligacao, '45');
  assert.equal(barra(r1.estrutura, 2).ini.ligacao, '45');  // montante do mesmo canto (ponta na caixa)
  assert.equal(barra(r1.estrutura, 2).fim.ligacao, '90');
  assert.equal(barra(r1.estrutura, 8).ini.ligacao, '90');
  assert.equal(res(r1.estrutura, 6).corte, 1180);
  const r2 = E.mudarLigacao(r1.estrutura, 6, 'fim', '45', semSecao);
  assert.equal(res(r2.estrutura, 6).corte, 1200);
  assert.equal(barra(r2.estrutura, 4).ini.ligacao, '45');
  assert.equal(res(r2.estrutura, 2).corte, 800);
  // pela ponta do montante (na caixa): muda só UMA outra barra, a da vista de frente (travessa 6); a de profundidade 9 não
  const r3 = E.mudarLigacao(est, 2, 'ini', '45', semSecao).estrutura;
  assert.deepEqual([barra(r3, 6).ini.ligacao, barra(r3, 9).fim.ligacao, barra(r3, 8).ini.ligacao], ['45', '90', '90']);
  assert.equal(res(r3, 6).corte, 1180);
  assert.equal(res(r3, 9).corte, 360);
  assert.equal(E.mudarLigacao(est, 6, 'meio', '45', semSecao).ok, false);
  assert.equal(E.mudarLigacao(est, 6, 'ini', '30', semSecao).ok, false);
});
test('mudarLigacao é simétrico: pelo montante 2 (ini) ou pela travessa 6 (ini) dá a mesma estrutura', () => {
  const est = caixa();
  const pelaMontante = E.mudarLigacao(est, 2, 'ini', '45', semSecao).estrutura;
  const pelaTravessa = E.mudarLigacao(est, 6, 'ini', '45', semSecao).estrutura;
  assert.deepEqual(pelaMontante, pelaTravessa);
  const mudadas = pelaMontante.barras.flatMap(b => ['ini', 'fim'].filter(k => b[k].ligacao === '45').map(k => b.id + k));
  assert.deepEqual(mudadas, ['2ini', '6ini']);
});
test('girar 4 vezes volta ao começo; virar duas vezes volta; bloqueada não se move nem se apaga', () => {
  const est = comModulos();
  let g = est;
  const giros = [];
  for (let i = 0; i < 4; i++) { g = E.girar(g, 13).estrutura; giros.push(barra(g, 13).giro); }
  assert.deepEqual(giros, [90, 180, 270, 0]);
  assert.deepEqual(g, est);
  const v1 = E.virar(est, 13).estrutura;
  assert.equal(barra(v1, 13).virar, true);
  assert.deepEqual(E.virar(v1, 13).estrutura, est);
  const b = E.bloquear(est, 13, true);
  assert.deepEqual(b.bloqueadas, [13]);
  assert.equal(E.bloqueada(b, 13), true);
  assert.deepEqual(E.mover(b, 13, 400, 400, 10, true, semSecao).estrutura, b);
  assert.deepEqual(E.copiarArrastando(b, 13, 300, 400, 10, true, semSecao).ids, []);
  assert.equal(E.apagar(b, 13, semSecao).ok, false);
  assert.equal(E.girar(b, 13).ok, false);
  assert.equal(E.bloqueada(E.desbloquearTudo(b), 13), false);
  assert.equal(E.desbloquearTudo(b).bloqueadas, undefined);
  assert.equal(E.bloquear(b, 13, false).bloqueadas, undefined);
});
test('copiar arrastando cria uma barra igual na nova posição; sobre outra igual não cria (ids vazios)', () => {
  const est = comModulos();
  const r = E.copiarArrastando(est, 13, 300, 400, 10, true, semSecao);
  assert.deepEqual([r.id, r.ids], [16, [16]]);
  assert.deepEqual(r.guias, []);
  assert.equal(r.fantasmas.length, 1);
  assert.deepEqual([r.fantasmas[0].x0, r.fantasmas[0].x1, r.fantasmas[0].corte], [290, 310, 760]);
  const c = barra(r.estrutura, 16);
  assert.deepEqual([c.ini.ref, c.fim.ref, c.produto, c.eixo], [6, 8, 'P20', 'y']);
  assert.equal(r.estrutura.proximoId, 17);
  // a travessa 14 continua presa ao montante 13 (corte 570)
  assert.equal(res(r.estrutura, 14).corte, 570);
  const sobre = E.copiarArrastando(est, 13, 600, 400, 10, true, semSecao);
  assert.deepEqual([sobre.id, sobre.ids], [null, []]);
  assert.deepEqual(sobre.estrutura, est);
  assert.equal(sobre.fantasmas.length, 1);
  // duplicar: 100 mm no eixo de movimento
  const d = E.duplicar(est, 13, semSecao);
  assert.equal(d.id, 16);
  assert.deepEqual([res(d.estrutura, 16).x0, res(d.estrutura, 16).x1], [690, 710]);
  // duplicar perto da borda: limitada à caixa
  const borda = E.mover(est, 13, 1150, 400, 10, true, semSecao).estrutura;
  assert.deepEqual([res(E.duplicar(borda, 13, semSecao).estrutura, 16).x0], [1180]);
});
test('cota: afastar além do vão ajusta ao máximo e avisa (ajustada)', () => {
  const est = E.inserirBarra(caixa(), 'y', 600, 400, semSecao).estrutura;
  assert.deepEqual(E.folgas(est, 13, semSecao), { eixo: 'x', limite0: 20, limite1: 1180, antes: 570, depois: 570 });
  const longe = E.afastar(est, 13, 'antes', '2000', semSecao);
  assert.deepEqual([longe.ok, longe.ajustada], [true, 1140]);
  assert.deepEqual([res(longe.estrutura, 13).x0, res(longe.estrutura, 13).x1], [1160, 1180]);
  const perto = E.afastar(est, 13, 'depois', '100', semSecao);
  assert.deepEqual([perto.ok, perto.ajustada], [true, null]);
  assert.deepEqual([res(perto.estrutura, 13).x0, res(perto.estrutura, 13).x1], [1060, 1080]);
  assert.equal(E.afastar(est, 13, 'antes', '1,5', semSecao).ok, false);
  assert.equal(E.afastar(E.bloquear(est, 13), 13, 'antes', '10', semSecao).ok, false);
  // travessa anda em y; barra de profundidade, em x
  assert.equal(E.folgas(est, 6, semSecao).eixo, 'y');
  assert.equal(E.folgas(est, 9, semSecao).eixo, 'x');
  assert.equal(E.folgas(est, 999, semSecao), null);
});
test('trocarProduto, digitarSecao e redimensionar', () => {
  const est = caixa();
  const semMedida = E.trocarProduto(est, [6, 8], 'P40', null, undefined, semSecao);
  assert.equal(semMedida.erro, 'O perfil P40 não tem desenho na biblioteca: informe a largura e a altura da seção (mm).');
  const ruim = E.trocarProduto(est, [6], 'P40', null, { largura: 301, altura: 20 }, semSecao);
  assert.equal(ruim.erro, 'A seção do perfil P40 precisa de largura e altura em mm (números inteiros de 1 a 300).');
  const r = E.trocarProduto(est, [6, 8], 'P40', 'Preto', { largura: '40', altura: '20' }, semSecao);
  assert.equal(r.ok, true);
  assert.deepEqual([barra(r.estrutura, 6).produto, barra(r.estrutura, 8).acabamento, barra(r.estrutura, 7).produto], ['P40', 'Preto', 'P20']);
  assert.deepEqual(r.estrutura.secoesDigitadas.P40, { largura: 40, altura: 20 });
  const lib = { largura: 30, altura: 30, contorno: [[0, 0], [30, 0], [30, 30], [0, 30]], vazados: [] };
  assert.equal(E.trocarProduto(est, [6], 'P30', null, undefined, p => p === 'P30' ? lib : null).ok, true);
  const ds = E.digitarSecao(est, 'P20', { largura: '25', altura: '25' });
  assert.deepEqual(ds.estrutura.secoesDigitadas.P20, { largura: 25, altura: 25 });
  assert.equal(E.digitarSecao(est, 'P20', { largura: '0', altura: '25' }).ok, false);
  const rd = E.redimensionar(est, { altura: '900', largura: '1000', profundidade: '400' }, semSecao);
  assert.equal(rd.ok, true);
  assert.deepEqual([res(rd.estrutura, 6).corte, res(rd.estrutura, 2).corte], [960, 900]);
  assert.equal(E.redimensionar(est, { altura: '0', largura: '1000', profundidade: '400' }, semSecao).erro, 'Informe a altura da estrutura em mm (número inteiro de 1 a 10000).');
});
test('restaurar: texto estragado, ref quebrada ou id repetido = null; serializar/restaurar ida e volta', () => {
  assert.equal(E.restaurar('{'), null);
  const est = caixa();
  assert.deepEqual(E.restaurar(E.serializar(est)).estrutura, est);
  assert.deepEqual(JSON.parse(E.serializar(est)), { versao: 1, estrutura: est });
  const estragar = f => { const e = copia(est); f(e); return E.restaurar(JSON.stringify({ versao: 1, estrutura: e })); };
  assert.equal(estragar(e => { e.barras[5].ini.ref = 99; }), null);
  assert.equal(estragar(e => { e.barras[5].ini.ref = '3'; }), null);
  assert.equal(estragar(e => { e.barras[1].id = 1; }), null);
  assert.equal(estragar(e => { e.proximoId = 12; }), null);
  assert.equal(estragar(e => { e.barras[0].eixo = 'w'; }), null);
  assert.equal(estragar(e => { e.barras[0].giro = 45; }), null);
  assert.equal(estragar(e => { e.barras[0].ini.ligacao = '30'; }), null);
  assert.equal(estragar(e => { e.altura = 0; }), null);
  assert.equal(estragar(e => { e.vidros.push({ id: 13, produto: 'V', espessura: 4, montagem: 'colado', folga: 2, recuo: 0, canal: null, quadro: null }); e.proximoId = 14; }), null);
  assert.equal(estragar(e => { e.leds.push({ id: 13, produto: 'L', acabamento: null, barras: [99], comprimento: null }); e.proximoId = 14; }), null);
  assert.equal(estragar(e => { e.acessorios.push({ id: 13, produto: 'A', quantidade: 0, ligadoA: null }); e.proximoId = 14; }), null);
  assert.equal(E.restaurar(JSON.stringify({ versao: 2, estrutura: est })), null);
  // vidros, LEDs e acessórios válidos passam
  const ok = copia(est);
  ok.vidros.push({ id: 13, produto: 'V', espessura: 4, montagem: 'sobreposto', folga: 2, recuo: 0, canal: 10, quadro: { plano: 'xy', barras: [6, 8, 2, 4] } });
  ok.leds.push({ id: 14, produto: 'L', acabamento: 'Branco', barras: [8], comprimento: 1000 });
  ok.acessorios.push({ id: 15, produto: 'A', quantidade: 2, ligadoA: null });
  ok.proximoId = 16; ok.bloqueadas = [6];
  assert.deepEqual(E.restaurar(E.serializar(ok)).estrutura, ok);
  assert.equal(E.historico, require('../calculo/movel.js').historico);
});
