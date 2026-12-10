// Montador de móveis: mover com Ctrl, cotas ao vivo, bloquear peça, cursor de modo, fundo claro, eixos e abas.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const MS = require('../calculo/movel_salvo.js');
const C = require('../js/montador3d.js');
const G = require('../js/gestos3d.js');
const B = require('../js/montador_biblioteca.js');
const MM = require('../js/montador_menu.js');
const { tela } = require('./apoio/telaMontador.js');

const ler = n => fs.readFileSync(path.join(__dirname, '..', n), 'utf8').replace(/\r\n/g, '\n');
const novo = (altura = 1200, largura = 800) => M.novo({ altura, largura, profundidade: 450, modelo: 'caixote' }).movel;
const com = (m, tipo, x, y) => M.inserir(m, tipo, x, y).movel; // no caixote: peças 1 a 5, a próxima é a 6
const bloco = (m, id) => M.resolver(m).blocos.find(b => b.id === id);

// ---------- o que o esquerdo faz ----------
test('mouse sem modificador só seleciona; Ctrl ou Cmd move; Shift copia; Copiar armado copia; dedo move só na Frente', () => {
  const mouse = extra => ({ pointerType: 'mouse', button: 0, ...extra });
  const dedo = { pointerType: 'touch', button: 0 };
  const acao = (e, o = {}) => C.acaoNaPeca(e, o);
  assert.equal(acao(mouse()), null);
  assert.equal(acao(mouse({ ctrlKey: true })), 'mover');
  assert.equal(acao(mouse({ metaKey: true }), { livre: true }), 'mover');
  assert.equal(acao(mouse({ shiftKey: true })), 'uma');
  assert.equal(acao(mouse({ shiftKey: true, ctrlKey: true })), 'todas');
  assert.equal(acao(mouse({ altKey: true, ctrlKey: true })), null);
  assert.equal(acao(mouse(), { armada: true }), 'armada');
  assert.equal(acao(mouse({ ctrlKey: true }), { armada: true }), 'mover');
  assert.equal(acao(dedo), 'dedo');
  assert.equal(acao(dedo, { livre: true }), null);
  assert.equal(acao(dedo, { livre: true, armada: true }), 'armada');
});

// ---------- sempre dentro ----------
test('mover: a peça interna para dentro das laterais, do tampo e da base, com ou sem ímã', () => {
  const m = com(novo(), 'prateleira', 400, 600);
  for (const semIma of [false, true]) {
    assert.equal(bloco(M.mover(m, 6, 400, -500, 10, semIma).movel, 6).y0, 18);
    assert.equal(bloco(M.mover(m, 6, 400, 5000, 10, semIma).movel, 6).y1, 1182);
  }
  const d = com(novo(), 'divisoria', 400, 600);
  assert.equal(bloco(M.mover(d, 6, -900, 600, 10, true).movel, 6).x0, 18);
  assert.equal(bloco(M.mover(d, 6, 9000, 600, 10, true).movel, 6).x1, 782);
});
test('mover: ponteiro fora do móvel na outra direção não deixa a peça sem medida', () => {
  const m = com(novo(), 'prateleira', 400, 600);
  for (const x of [-900, 5, 797, 9000]) {
    const b = bloco(M.mover(m, 6, x, 500, 10, true).movel, 6);
    assert.deepEqual([b.x0, b.x1, b.y0], [18, 782, 491], String(x));
  }
});
test('mover: lateral, tampo e base continuam indo até a borda do móvel', () => {
  assert.equal(bloco(M.mover(novo(), 1, -900, 600, 10, true).movel, 1).x0, 0);
  assert.equal(bloco(M.mover(novo(), 4, 400, -900, 10, true).movel, 4).y0, 0);
});

// ---------- cotas ----------
test('folgas: distância até as peças vizinhas do vão, ou até a borda do móvel', () => {
  let m = com(novo(), 'prateleira', 400, 400); // 6: y 391 a 409
  m = com(m, 'prateleira', 400, 900);          // 7: y 891 a 909
  const f = M.folgas(m, bloco(m, 6));
  assert.deepEqual([f.eixo, f.antes, f.depois, f.limite0, f.limite1], ['y', 373, 482, 18, 891]);
  const d = com(novo(), 'divisoria', 400, 600);
  assert.deepEqual([M.folgas(d, bloco(d, 6)).antes, M.folgas(d, bloco(d, 6)).depois], [373, 373]);
  assert.equal(M.folgas(m, bloco(m, 5)), null, 'o fundo não tem cota');
  const lateral = M.folgas(novo(), bloco(novo(), 1));
  assert.deepEqual([lateral.antes, lateral.depois], [0, 764]);
});
test('folgas do fantasma da cópia: a original conta como limite', () => {
  const m = com(novo(), 'prateleira', 400, 400);
  const r = M.copiarArrastando(m, 6, false, 400, 900, 10, true);
  const f = M.folgas(m, r.fantasmas[0]);
  assert.deepEqual([f.antes, f.depois], [482, 273]);
});
test('afastar: distância digitada move a peça, limitada ao vão; texto inválido é recusado', () => {
  const m = com(novo(), 'prateleira', 400, 400);
  assert.equal(bloco(M.afastar(m, 6, 'antes', '100').movel, 6).y0, 118);
  assert.equal(bloco(M.afastar(m, 6, 'depois', '100').movel, 6).y1, 1082);
  const longe = M.afastar(m, 6, 'antes', '5000');
  assert.deepEqual([longe.ok, longe.ajustada, bloco(longe.movel, 6).y1], [true, 1146, 1182]);
  assert.equal(M.afastar(m, 6, 'antes', '100').ajustada, null);
  for (const texto of ['', '1,5', '-3', 'abc']) assert.equal(M.afastar(m, 6, 'antes', texto).ok, false, texto);
  assert.equal(M.afastar(m, 5, 'antes', '1').ok, false);
  assert.equal(M.afastar(M.bloquear(m, 6), 6, 'antes', '1').ok, false);
});
test('cotas da peça na cena: uma linha de cada lado, no eixo em que ela anda', () => {
  const m = com(novo(), 'prateleira', 400, 400), b = bloco(m, 6);
  const [a, d] = C.cotasDaPeca(b, M.folgas(m, b));
  assert.deepEqual([a.qual, a.mm, a.de.y, a.ate.y, d.qual, d.mm, d.de.y, d.ate.y], ['antes', 373, 18, 391, 'depois', 773, 409, 1182]);
  assert.equal(a.de.x, a.ate.x);
  assert.match(a.rotulo, /baixo/);
  const v = com(novo(), 'divisoria', 400, 600), bv = bloco(v, 6);
  const [e] = C.cotasDaPeca(bv, M.folgas(v, bv));
  assert.equal(e.de.y, e.ate.y);
  assert.match(e.rotulo, /esquerda/);
});

// ---------- bloqueio ----------
test('bloquear: a lista fica no móvel; não move, não copia e não entra no Copiar todas', () => {
  let m = com(novo(), 'prateleira', 400, 400);
  m = com(m, 'prateleira', 400, 800);
  const t = M.bloquear(m, 7);
  assert.deepEqual([t.bloqueadas, M.bloqueada(t, 7), M.bloqueada(t, 6), m.bloqueadas], [[7], true, false, undefined]);
  assert.deepEqual(M.mover(t, 7, 400, 100, 10, true).movel, t);
  assert.equal(M.copiarArrastando(t, 7, false, 400, 100, 10, true).ids.length, 0);
  const r = M.copiarArrastando(t, 6, true, 400, 600, 10, true);
  assert.equal(r.ids.length, 1);
  assert.equal(M.bloqueada(r.movel, r.ids[0]), false, 'a cópia nasce solta');
  assert.equal('bloqueadas' in M.bloquear(t, 7, false), false);
  assert.equal('bloqueadas' in M.desbloquearTudo(M.bloquear(t, 'rodape')), false);
});
test('bloqueio: redimensionar o móvel mantém a regra de posição da peça bloqueada', () => {
  const m = M.bloquear(com(novo(), 'prateleira', 400, 400), 6);
  const r = M.redimensionar(m, { altura: 1500, largura: 1000, profundidade: 450 }).movel;
  assert.deepEqual([bloco(r, 6).y0, bloco(r, 6).x1, r.bloqueadas], [491, 982, [6]]);   // 400 de 1200 → 500 de 1500
});
test('bloqueio no rascunho e na biblioteca; móvel antigo sem o campo continua valendo; valor estranho é recusado', () => {
  const m = M.bloquear(M.bloquear(com(novo(), 'prateleira', 400, 400), 6), 'tamp-cima');
  assert.deepEqual(M.restaurar(M.serializar(m)).movel.bloqueadas, [6, 'tamp-cima']);
  assert.deepEqual(MS.validarMovel(m).movel.bloqueadas, [6, 'tamp-cima']);
  assert.equal('bloqueadas' in MS.validarMovel(novo()).movel, false);
  assert.deepEqual(MS.validarMovel({ ...novo(), bloqueadas: [1, 1, 999, 'rodape'] }).movel.bloqueadas, [1, 'rodape']);
  assert.notEqual(MS.texto(m), MS.texto(M.desbloquearTudo(m)));
  for (const ruim of ['x', [{}], ['qualquer'], [-1], [1.5]]) assert.equal(M.restaurar(M.serializar({ ...novo(), bloqueadas: ruim })), null, JSON.stringify(ruim));
});
test('cena: a peça bloqueada é marcada e o ponteiro passa por ela (a de trás ou o vazio)', () => {
  const m = M.bloquear(com(novo(), 'prateleira', 400, 600), 6), caixas = C.caixasDaCena(m, {});
  assert.equal(caixas.find(c => c.id === 6).bloqueada, true);
  assert.equal(caixas.find(c => c.id === 1).bloqueada, undefined);
  assert.equal(C.pegar(caixas, 400, 600, 5).tipo, 'fundo');
  let p = F.adicionar(novo(), 'porta', 400, 600).movel;
  const id = p.frentes[0].id;
  assert.ok(C.caixasDaCena(M.bloquear(p, id), {}).filter(c => c.id === id).every(c => c.bloqueada));
});

// ---------- menu ----------
test('menu: Bloquear na peça solta; no vazio só Desbloquear tudo (a bloqueada não tem menu)', () => {
  const nada = () => {};
  const itens = extra => MM.itens({ id: 7, pode: { todas: false }, duplicar: nada, copiar: nada, apagar: nada, bloquear: nada, desbloquearTudo: nada, ...extra }).map(i => i.rotulo);
  assert.deepEqual(itens({}), ['Duplicar', 'Copiar', 'Bloquear peça', 'Apagar']);
  assert.deepEqual(itens({ haBloqueadas: true }), ['Duplicar', 'Copiar', 'Bloquear peça', 'Desbloquear tudo', 'Apagar']);
  assert.deepEqual(itens({ id: null, haBloqueadas: true }), ['Desbloquear tudo']);
});

// ---------- cursor ----------
test('cursor do modo: câmera com Shift ou durante o gesto; cópia e mover sobre a peça', () => {
  const c = e => { const r = G.cursorDoModo(e); return r && [r.cursor, r.rotulo]; };
  assert.deepEqual(c({ gesto: 'deslocar' }), ['move', 'Movendo a câmera']);
  assert.deepEqual(c({ gesto: 'girar' }), ['grabbing', 'Girando a câmera']);
  assert.deepEqual(c({ gesto: 'mover' }), ['move', 'Movendo a peça']);
  assert.deepEqual(c({ gesto: 'copiar' }), ['copy', 'Copiando a peça']);
  assert.deepEqual(c({ shift: true }), ['move', 'Movendo a câmera']);
  assert.deepEqual(c({ shift: true, copiar: true }), ['copy', 'Copiar a peça']);
  assert.deepEqual(c({ shift: true, ctrl: true, copiar: true }), ['copy', 'Copiar a peça']);
  assert.deepEqual(c({ ctrl: true, mover: true }), ['move', 'Mover a peça']);
  assert.deepEqual(c({ armada: true, copiar: true }), ['copy', 'Copiar a peça']);
  assert.deepEqual(c({ alt: true, shift: true, copiar: true }), ['move', 'Movendo a câmera']);
  assert.deepEqual(c({ alt: true }), ['grab', 'Girar a câmera']);
  assert.equal(c({ alt: true, podeGirar: false }), null);
  assert.equal(c({ ctrl: true }), null);
  assert.equal(c({ mover: true, copiar: true }), null);
});
test('nas outras vistas Shift + arrastar com o esquerdo desloca a câmera', () => {
  assert.equal(G.comShift('acao', { shiftKey: true }), 'deslocar');
  assert.equal(G.comShift('acao', { shiftKey: true, ctrlKey: true }), 'acao');
  assert.equal(G.comShift('acao', {}), 'acao');
  assert.equal(G.comShift('toque', { shiftKey: true }), 'toque');
  assert.equal(G.comShift('girar', { shiftKey: true }), 'girar');
});

function domDoCursor() {
  const ouvintes = alvo => ({ alvo, mapa: {}, addEventListener(t, f) { (this.mapa[t] = this.mapa[t] || []).push(f); }, removeEventListener(t, f) { this.mapa[t] = (this.mapa[t] || []).filter(x => x !== f); }, disparar(t, e = {}) { (this.mapa[t] || []).slice().forEach(f => f({ type: t, ...e })); } });
  const doc = { activeElement: null, createElement: () => ({ style: {}, setAttribute() {}, remove() { this.removido = true; } }) };
  const el = Object.assign(ouvintes('el'), { style: { cursor: '' }, ownerDocument: doc });
  const janela = ouvintes('janela'), caixa = { filhos: [], appendChild(n) { this.filhos.push(n); return n; } };
  return { doc, el, janela, caixa };
}
test('ligação do cursor: aparece com a tecla e o ponteiro no desenho; some ao soltar, ao sair ou sem foco', () => {
  const d = domDoCursor();
  const ctl = G.ligarCursor({ el: d.el, caixa: d.caixa, janela: d.janela, consultar: e => G.cursorDoModo(e) });
  const rotulo = d.caixa.filhos[0];
  const estado = () => [d.el.style.cursor, rotulo.hidden ? '' : rotulo.textContent];
  d.janela.disparar('keydown', { shiftKey: true });
  assert.deepEqual(estado(), ['', ''], 'ponteiro fora do desenho');
  d.el.disparar('pointermove', { pointerType: 'mouse', shiftKey: true, clientX: 1, clientY: 2 });
  assert.deepEqual(estado(), ['move', 'Movendo a câmera']);
  d.janela.disparar('keyup', { shiftKey: false });
  assert.deepEqual(estado(), ['', '']);
  d.janela.disparar('keydown', { shiftKey: true });
  d.janela.disparar('blur');
  assert.deepEqual(estado(), ['', '']);
  ctl.gesto('girar');
  assert.deepEqual(estado(), ['grabbing', 'Girando a câmera']);
  ctl.gesto(null);
  assert.deepEqual(estado(), ['', '']);
  d.doc.activeElement = { tagName: 'INPUT' };
  d.el.disparar('pointermove', { pointerType: 'mouse', shiftKey: false });
  d.janela.disparar('keydown', { shiftKey: true });
  assert.deepEqual(estado(), ['', ''], 'digitando num campo');
  d.doc.activeElement = null;
  d.el.disparar('pointermove', { pointerType: 'touch', shiftKey: true });
  assert.deepEqual(estado(), ['', ''], 'no toque não há cursor');
  ctl.destruir();
  assert.equal(rotulo.removido, true);
  assert.equal((d.janela.mapa.keydown || []).length, 0);
});

// ---------- eixos ----------
test('eixos: origem no canto inferior esquerdo de trás, no piso; positivo contínuo, negativo pontilhado', () => {
  const e = C.eixos({ ...novo(), rodape: { altura: 100, recuo: 50 } });
  assert.equal(e.length, 6);
  for (const l of e) assert.deepEqual(l.de, { x: 0, y: -100, z: 0 });
  assert.deepEqual(e.filter(l => !l.tracejada).map(l => [l.eixo, l.ate.x > 0, l.ate.y > -100, l.ate.z > 0]), [['x', true, false, false], ['y', false, true, false], ['z', false, false, true]]);
  const cor = eixo => e.find(l => l.eixo === eixo).cor;
  assert.deepEqual([cor('x'), cor('y'), cor('z')], [C.CORES.eixoLargura, C.CORES.eixoAltura, C.CORES.eixoProfundidade]);
  assert.ok(e.filter(l => l.tracejada).every(l => Math.min(l.ate.x, l.ate.y + 100, l.ate.z) < -10000));
});

// ---------- telas ----------
function comCena(guardado) {
  const cena = { fundos: [] };
  const t = tela({ guardado, webgl: true, criarCena: (_, avisos) => { cena.avisos = avisos; return { zoom() {}, vista() {}, fundo: c => cena.fundos.push(c), destruir() {}, ponto: () => null, mmPorPx: () => 1, posicaoSelecionada: () => ({ x: 1, y: 1 }), cancelar: () => false, desenhar(caixas, cotas, guias, sel, frentes, vivas) { cena.caixas = caixas; cena.vivas = vivas; } }; } });
  return { ...t, cena };
}
function comPrateleira() {
  const m = com(com(novo(), 'prateleira', 400, 400), 'prateleira', 400, 800);
  const t = comCena({ montador_movel_rascunho: M.serializar(m) });
  t.no('mv-abrir').disparar('click');
  return t;
}
const y0 = (t, id) => bloco(t.rascunho().movel, id).y0;

test('tela: Ctrl + arrastar move e as cotas acompanham ao vivo', () => {
  const t = comPrateleira();
  t.cena.avisos.aoSelecionar(6);
  assert.deepEqual(t.cena.vivas.linhas.map(l => l.mm), [373, 382]);
  assert.equal(t.cena.vivas.id, 6);
  t.cena.avisos.aoArrastar(6, 400, 200, true, 'mover');
  assert.deepEqual(t.cena.vivas.linhas.map(l => l.mm), [173, 582]);
  t.cena.avisos.aoSoltar();
  assert.equal(y0(t, 6), 191);
  assert.equal(t.rascunho().movel.pecas.length, 7);
});
test('tela: copiando, as cotas são as do fantasma', () => {
  const t = comPrateleira();
  t.cena.avisos.aoSelecionar(6);
  t.cena.avisos.aoArrastar(6, 400, 600, true, 'uma');
  assert.deepEqual(t.cena.vivas.linhas.map(l => l.mm), [182, 182]);
  t.cena.avisos.aoCancelar();
});
test('tela: botão Cotas esconde as cotas da peça parada, mas não as do arraste; frente não tem cota viva', () => {
  const t = comPrateleira();
  t.cena.avisos.aoSelecionar(6);
  t.no('mv-cotas').disparar('click');
  assert.equal(t.cena.vivas, null);
  t.cena.avisos.aoArrastar(6, 400, 200, true, 'mover');
  assert.ok(t.cena.vivas);
  t.cena.avisos.aoCancelar();
  t.no('mv-cotas').disparar('click');
  t.botao('mv-pecas', 'Porta').disparar('click');
  assert.equal(t.cena.vivas, null);
});
test('tela: distância digitada na cota move a peça, com um passo no Desfazer', () => {
  const t = comPrateleira();
  t.cena.avisos.aoSelecionar(6);
  t.cena.avisos.aoDigitarCota(6, 'antes', '100');
  assert.equal(y0(t, 6), 118);
  t.cena.avisos.aoDigitarCota(6, 'antes', '9999');
  assert.equal(y0(t, 6), 773);
  assert.match(t.no('mv-msg').textContent, /ajustada para 755 mm/);
  t.cena.avisos.aoDigitarCota(6, 'antes', '1,5');
  assert.equal(y0(t, 6), 773);
  t.no('mv-desfazer').disparar('click');
  assert.equal(y0(t, 6), 118);
});
test('tela: bloquear pelo menu fecha o cartão; a bloqueada não é selecionada, apagada nem tem menu; desbloquear tudo', () => {
  const t = comPrateleira();
  t.cena.avisos.aoMenu(6, 1, 1);
  t.menu.escolher('Bloquear peça');
  assert.deepEqual(t.rascunho().movel.bloqueadas, [6]);
  assert.ok(t.semSelecao());
  t.cena.avisos.aoSelecionar(6);
  assert.ok(t.semSelecao());
  assert.match(t.no('mv-msg').textContent, /bloqueada/i);
  assert.doesNotMatch(t.no('mv-msg').textContent, /botão direito/i);
  t.tecla('Delete');
  assert.equal(t.rascunho().movel.pecas.length, 7);
  assert.equal(t.cena.avisos.aoMenu(6, 2, 2), true);
  assert.deepEqual(t.menu.rotulos(), ['Desbloquear tudo'], 'o ponteiro não acerta a bloqueada: o menu é o do vazio');
  assert.ok(t.semSelecao(), 'o menu não seleciona a bloqueada');
  t.menu.escolher('Desbloquear tudo');
  assert.equal(t.rascunho().movel.bloqueadas, undefined);
  t.no('mv-desfazer').disparar('click');
  assert.deepEqual(t.rascunho().movel.bloqueadas, [6], 'o bloqueio entra no Desfazer');
});
test('tela: direito no vazio só abre com bloqueadas; Desbloquear tudo solta todas', () => {
  const t = comPrateleira();
  assert.equal(t.cena.avisos.aoMenu(null, 1, 1), false);
  assert.equal(t.menu.aberto(), false);
  for (const id of [6, 7]) { t.cena.avisos.aoMenu(id, 1, 1); t.menu.escolher('Bloquear peça'); }
  assert.equal(t.cena.avisos.aoMenu(null, 1, 1), true);
  t.menu.escolher('Desbloquear tudo');
  assert.equal(t.rascunho().movel.bloqueadas, undefined);
});
test('tela: a lista solta a peça de texto (rodapé) pelo botão Desbloquear, sem o desenho', () => {
  const base = com(com(novo(), 'prateleira', 400, 400), 'prateleira', 400, 800);
  const m = M.bloquear({ ...base, rodape: { altura: 100, recuo: 50 } }, 'rodape');
  const t = comCena({ montador_movel_rascunho: M.serializar(m) });
  t.no('mv-abrir').disparar('click');
  t.no('mv-ver-pecas').disparar('click');
  t.botao('mv-lista', 'Desbloquear Rodapé').disparar('click');
  assert.equal(t.rascunho().movel.bloqueadas, undefined);
});
test('tela: a lista do cartão marca a bloqueada e permite desbloquear sem o desenho', () => {
  const t = comPrateleira();
  t.cena.avisos.aoMenu(6, 1, 1);
  t.menu.escolher('Bloquear peça');
  t.no('mv-ver-pecas').disparar('click');
  t.botao('mv-lista', '🔒 Prateleira nº 6: H= 18 x L= 764 x P= 421 mm').disparar('click');
  assert.equal(t.no('mv-lista').hidden, false, 'a lista continua aberta');
  t.botao('mv-lista', 'Desbloquear nº 6').disparar('click');
  assert.equal(t.rascunho().movel.bloqueadas, undefined);
});
test('tela: fundo claro alterna, é lembrado e sem armazenamento não quebra', () => {
  const t = comPrateleira();
  assert.equal(t.no('mv-fundo')['aria-pressed'], 'false');
  t.no('mv-fundo').disparar('click');
  assert.equal(t.mapa.get('montador_fundo'), 'claro');
  assert.match(t.no('mv-palco').className, /mv-claro/);
  assert.equal(t.cena.fundos.at(-1), true);
  const outra = comCena(Object.fromEntries(t.mapa));
  outra.no('mv-abrir').disparar('click');
  assert.equal(outra.no('mv-fundo')['aria-pressed'], 'true');
  assert.equal(outra.cena.fundos.at(-1), true);
  const quebrado = tela({ armazem: { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } } });
  quebrado.no('mv-fundo').disparar('click');
  assert.equal(quebrado.no('mv-fundo')['aria-pressed'], 'true');
});

test('abas MDF e Portas, "Abrir portas", fundo na barra de vista e sem o botão Ajustar', () => {
  assert.deepEqual(B.GRUPOS.map(g => g[0]), ['Caixa', 'MDF', 'Portas']);
  const html = ler('orcamentos.html');
  assert.match(html, /id="mv-abrir-frentes"[^>]*>Abrir portas</);
  assert.match(html, /id="mv-fundo"[^>]*>Fundo claro</);
  assert.match(html, /id="mv-palco"/);
  assert.doesNotMatch(html, /mv-ajustar|Abrir frentes/);
  const t = comPrateleira();
  t.no('mv-abrir-frentes').disparar('click');
  assert.equal(t.no('mv-abrir-frentes').textContent, 'Fechar portas');
});
test('todas as vistas pedidas usam o cursor de modo', () => {
  for (const n of ['js/montador3d.js', 'js/porta3d_quadro.js', 'js/apresentacao3d.js']) assert.match(ler(n), /\.ligarCursor\(/, n);
  for (const n of ['css/montador.css', 'css/porta3d_quadro.css', 'css/apresentacao3d.css']) assert.match(ler(n), /\.g3d-modo/, n);
});
