// Controles das vistas 3D (gestos3d.js): o que cada botão, tecla e toque faz, e as ligações nas telas.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../js/gestos3d.js');

const ler = n => fs.readFileSync(path.join(__dirname, '..', n), 'utf8');
const mouse = (button, extra = {}) => ({ pointerType: 'mouse', button, altKey: false, shiftKey: false, ...extra });

test('mouse: só o botão do meio ou Alt + esquerdo giram; com Shift deslocam; esquerdo é ação; direito nada', () => {
  assert.equal(G.classificar(mouse(1)), 'girar');
  assert.equal(G.classificar(mouse(1, { shiftKey: true })), 'deslocar');
  assert.equal(G.classificar(mouse(1, { altKey: true })), 'girar');
  assert.equal(G.classificar(mouse(0, { altKey: true })), 'girar');
  assert.equal(G.classificar(mouse(0, { altKey: true, shiftKey: true })), 'deslocar');
  assert.equal(G.classificar(mouse(0)), 'acao');
  assert.equal(G.classificar(mouse(0, { shiftKey: true })), 'acao');
  assert.equal(G.classificar(mouse(0, { ctrlKey: true })), 'acao');
  for (const b of [2, 3, 4]) assert.equal(G.classificar(mouse(b)), 'nada', String(b));
  assert.equal(G.classificar(mouse(2, { altKey: true })), 'nada');
});

test('toque e caneta continuam como antes; sem pointerType vale como mouse', () => {
  assert.equal(G.classificar({ pointerType: 'touch', button: 0 }), 'toque');
  assert.equal(G.classificar({ pointerType: 'pen', button: 0, altKey: true }), 'toque');
  assert.equal(G.classificar({ button: 0 }), 'acao');
  assert.equal(G.ehCamera('girar') && G.ehCamera('deslocar'), true);
  assert.equal(G.ehCamera('acao') || G.ehCamera('toque') || G.ehCamera('nada'), false);
});

test('o menu do navegador não abre ao soltar o Alt usado num gesto; um Alt comum passa', () => {
  const ouvintes = [];
  const doc = { addEventListener: (t, f) => ouvintes.push([t, f]) };
  const soltarAlt = () => { let barrado = false; ouvintes.forEach(([t, f]) => t === 'keyup' && f({ key: 'Alt', preventDefault() { barrado = true; } })); return barrado; };
  G.usouAlt(doc); G.usouAlt(doc);
  assert.equal(ouvintes.length, 1, 'um ouvinte por documento');
  assert.equal(soltarAlt(), true);
  assert.equal(soltarAlt(), false);
  G.usouAlt(null);
});

test('botão do meio não liga a rolagem automática da página', () => {
  let fn;
  G.semRolagemDoMeio({ addEventListener: (t, f) => { assert.equal(t, 'mousedown'); fn = f; } });
  let n = 0;
  fn({ button: 1, preventDefault() { n++; } });
  fn({ button: 0, preventDefault() { n++; } });
  assert.equal(n, 1);
});

function relogio() {
  const fila = new Map(); let id = 0;
  return { agendar: f => { fila.set(++id, f); return id; }, desagendar: i => fila.delete(i), passar: () => { const l = [...fila.values()]; fila.clear(); l.forEach(f => f()); } };
}
test('toque longo: dispara parado; não dispara se andar, soltar, vier outro dedo ou for mouse', () => {
  const r = relogio(), feitos = [];
  const t = G.toqueLongo({ disparar: p => feitos.push(p), agendar: r.agendar, desagendar: r.desagendar });
  const dedo = (x, y, pointerId = 1) => ({ pointerType: 'touch', pointerId, clientX: x, clientY: y });
  t.apertar(dedo(10, 20)); t.mover(dedo(14, 23)); r.passar();
  assert.deepEqual(feitos, [{ clientX: 10, clientY: 20 }]);
  t.apertar(dedo(10, 20)); t.mover(dedo(40, 20)); r.passar();
  t.apertar(dedo(10, 20)); t.soltar(); r.passar();
  t.apertar(dedo(10, 20)); t.apertar(dedo(50, 50, 2)); r.passar();
  t.apertar({ pointerType: 'mouse', clientX: 1, clientY: 1 }); r.passar();
  assert.equal(feitos.length, 1);
});

test('deslocar a vista: arrastar para a direita leva o olhar para a esquerda; para baixo, para cima', () => {
  const [x, y, z] = G.deslocarVista(0, 0, 1000, 90, 1000, 10, 20);
  assert.ok(Math.abs(x + 20) < 1e-6 && Math.abs(y - 40) < 1e-6 && Math.abs(z) < 1e-6, [x, y, z].join(' '));
  assert.strictEqual(require('../js/apresentacao_cena.js').deslocarVista, G.deslocarVista);
});

test('toda página que carrega uma vista 3D carrega gestos3d.js antes, e todas as vistas o usam', () => {
  for (const pagina of ['orcamentos.html', 'ambientes.html', 'produtos.html']) {
    const h = ler(pagina), a = h.indexOf('<script src="js/gestos3d.js?v='), b = h.indexOf('<script src="js/desenho3d.js');
    assert.ok(a > 0 && a < b, pagina);
    const adiado = marca => /\bdefer\b/.test(h.slice(marca, h.indexOf('</script>', marca)));
    assert.equal(adiado(a), adiado(b), `${pagina}: mesma forma de carregar`);
  }
  for (const n of ['js/desenho3d.js', 'js/montador3d.js', 'js/porta3d_quadro.js', 'js/apresentacao3d.js']) assert.match(ler(n), /\.classificar\(e\)/, n);
});

test('nenhum texto de ajuda promete girar arrastando com o botão esquerdo', () => {
  const textos = ler('orcamentos.html') + ler('js/apresentacao3d.js') + ler('js/perfil_editor.js');
  assert.doesNotMatch(textos, /Arraste para girar|\(fora dela, gira\)|Botão do meio gira/);
  assert.match(ler('orcamentos.html'), /id="quadro-3d-dica">[^<]*botão do meio ou Alt \+ arrastar/i);
  assert.match(ler('js/apresentacao3d.js'), /botão do meio ou Alt \+ arrastar/i);
  assert.match(ler('js/perfil_editor.js'), /botão do meio ou Alt \+ arrastar/i);
});
