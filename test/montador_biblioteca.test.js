// Montador de móveis: biblioteca de peças (montador_biblioteca.js).
const test = require('node:test');
const assert = require('node:assert');
const B = require('../js/montador_biblioteca.js');

test('toda peça aparece num grupo, uma vez, com nome e desenho', () => {
  const tipos = B.GRUPOS.flatMap(g => g[1]);
  assert.deepEqual(B.GRUPOS.map(g => g[0]), ['Caixa', 'MDF', 'Portas']);
  assert.equal(tipos.length, 12);
  assert.equal(new Set(tipos).size, 12);
  for (const t of tipos) { assert.ok(B.NOMES[t], t); assert.ok(B.ICONES[t].length > 0, t); }
});

// ---------- fantasma do arraste ----------
// DOM de mentira com body e remoção, só para a faixa
function faixaFalsa(catalogo) {
  const ouvintesDoc = [];
  const criar = tag => {
    const ouvintes = {};
    return {
      tag, children: [], style: {}, hidden: false, value: '', className: '', textContent: '', pai: null,
      appendChild(c) { c.pai = this; this.children.push(c); return c; },
      replaceChildren(...c) { this.children = c; },
      remove() { this.pai.children = this.pai.children.filter(n => n !== this); },
      setAttribute(k, v) { this[k] = v; },
      addEventListener(t, f) { (ouvintes[t] = ouvintes[t] || []).push(f); },
      disparar(t, e = {}) { (ouvintes[t] || []).forEach(f => f({ preventDefault() {}, stopPropagation() {}, ...e })); }
    };
  };
  const nos = new Map();
  const doc = {
    body: criar('body'), createElement: criar, createElementNS: (_, tag) => criar(tag),
    getElementById: id => { if (!nos.has(id)) nos.set(id, criar('div')); return nos.get(id); },
    addEventListener: (t, f, captura) => ouvintesDoc.push({ t, f, captura }),
    removeEventListener: (t, f) => { const i = ouvintesDoc.findIndex(o => o.t === t && o.f === f); if (i >= 0) ouvintesDoc.splice(i, 1); }
  };
  const inseridas = [], soltas = [];
  const faixa = B.ligar({ doc, catalogo, deps: { inserir: t => inseridas.push(t), soltar: (...a) => soltas.push(a) } });
  const todos = n => [n, ...n.children.flatMap(todos)];
  const peca = nome => todos(doc.getElementById('mv-pecas')).find(n => n.tag === 'button' && n.textContent === nome);
  const ponteiro = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'mouse', ...extra });
  return { doc, faixa, peca, ponteiro, inseridas, soltas, ouvintesDoc, fantasmas: () => doc.body.children };
}

test('arrastar a miniatura cria um fantasma com o desenho dela, que segue o ponteiro e some ao soltar', () => {
  const t = faixaFalsa(), b = t.peca('Porta');
  b.disparar('pointerdown', t.ponteiro(10, 10));
  b.disparar('pointermove', t.ponteiro(13, 12));
  assert.equal(t.fantasmas().length, 0, 'tremida de clique não cria');
  b.disparar('pointermove', t.ponteiro(40, 90));
  b.disparar('pointermove', t.ponteiro(200, 300));
  assert.equal(t.fantasmas().length, 1);
  const f = t.fantasmas()[0];
  assert.equal(f.className, 'mv-fantasma');
  assert.equal(f.children[0].tag, 'svg');
  assert.equal(f.children[0].children.length, B.ICONES.porta.length);
  assert.deepEqual([f.style.left, f.style.top], ['200px', '300px']);
  b.disparar('pointerup', t.ponteiro(200, 300));
  b.disparar('click');
  assert.equal(t.fantasmas().length, 0);
  assert.deepEqual(t.soltas, [['porta', 200, 300]]);
  assert.deepEqual(t.inseridas, []);
  assert.equal(t.ouvintesDoc.length, 0, 'o ouvinte do Esc sai junto');
});

test('clique simples continua inserindo, sem fantasma; botão direito não arrasta', () => {
  const t = faixaFalsa(), b = t.peca('Porta');
  b.disparar('pointerdown', t.ponteiro(10, 10));
  b.disparar('pointerup', t.ponteiro(11, 10));
  b.disparar('click');
  assert.deepEqual(t.inseridas, ['porta']);
  b.disparar('pointerdown', t.ponteiro(10, 10, { button: 2 }));
  b.disparar('pointermove', t.ponteiro(80, 80, { button: -1 }));
  assert.equal(t.fantasmas().length, 0);
  assert.deepEqual(t.soltas, []);
});

test('Esc cancela o arraste: some o fantasma, a tecla não chega à tela e nada é inserido', () => {
  const t = faixaFalsa(), b = t.peca('Gaveta');
  b.disparar('pointerdown', t.ponteiro(10, 10));
  b.disparar('pointermove', t.ponteiro(80, 80));
  assert.equal(t.ouvintesDoc[0].captura, true);
  let parou = false;
  t.ouvintesDoc[0].f({ key: 'Escape', preventDefault() {}, stopPropagation() { parou = true; } });
  assert.ok(parou);
  assert.equal(t.fantasmas().length, 0);
  b.disparar('pointermove', t.ponteiro(90, 90));
  b.disparar('pointerup', t.ponteiro(90, 90));
  b.disparar('click');
  assert.equal(t.fantasmas().length, 0);
  assert.deepEqual([t.soltas, t.inseridas], [[], []]);
});

test('ponteiro cancelado (rolagem no toque), captura perdida e camada fechada tiram o fantasma', () => {
  for (const como of ['pointercancel', 'lostpointercapture', 'fechar']) {
    const t = faixaFalsa(), b = t.peca('Basculante');
    b.disparar('pointerdown', t.ponteiro(10, 10, { pointerType: 'touch' }));
    b.disparar('pointermove', t.ponteiro(10, 60, { pointerType: 'touch' }));
    assert.equal(t.fantasmas()[0].className, 'mv-fantasma mv-fantasma-toque', como);
    if (como === 'fechar') t.faixa.cancelarArraste(); else b.disparar(como);
    assert.equal(t.fantasmas().length, 0, como);
    b.disparar('pointerup', t.ponteiro(10, 200));
    assert.deepEqual(t.soltas, [], como);
  }
});

test('catálogo sem desenhos (estrutura de alumínio): o fantasma leva o nome da peça', () => {
  const t = faixaFalsa({ GRUPOS: [['Barras', ['barraX']]], NOMES: { barraX: 'Barra deitada' } }), b = t.peca('Barra deitada');
  b.disparar('pointerdown', t.ponteiro(10, 10));
  b.disparar('pointermove', t.ponteiro(80, 80));
  assert.deepEqual(t.fantasmas()[0].children.map(n => n.textContent), ['Barra deitada']);
});

test('o fantasma não intercepta o ponteiro', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'css', 'montador.css'), 'utf8');
  assert.match(css, /\.mv-fantasma \{[^}]*pointer-events: none/);
});
