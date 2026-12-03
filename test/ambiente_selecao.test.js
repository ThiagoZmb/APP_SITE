// Seleção de móveis na aba 3D (Ctrl + clique): quem é escolhido, a lista lateral com destaque e as ligações na tela.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../apresentacao_importados.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const acerto = (dados, extra) => ({ object: { isMesh: true, visible: true, userData: dados, material: {}, ...extra } });
const MOVEIS = [
  { id: 'mesa', rotulo: 'Mesa', coube: true, visivel: true },
  { id: 'c1', rotulo: 'Cadeira', coube: true, visivel: true },
  { id: 'c2', rotulo: 'Cadeira', coube: true, visivel: false },
  { id: 'c3', rotulo: 'Cadeira', coube: false, visivel: false }
];

test('Ctrl + clique soma à seleção e, no mesmo móvel, desmarca', () => {
  let s = I.alternarSelecao([], 'c1');
  s = I.alternarSelecao(s, 'mesa');
  assert.deepEqual(s, ['c1', 'mesa']);
  assert.deepEqual(I.alternarSelecao(s, 'c1'), ['mesa']);
  assert.deepEqual(I.alternarSelecao(s, null), s);
});

test('só móvel à vista fica selecionado', () => {
  assert.deepEqual(I.selecaoValida(['c1', 'c2', 'c3', 'sumiu', 'mesa'], MOVEIS), ['c1', 'mesa']);
  assert.deepEqual(I.selecaoValida(['c1'], null), []);
});

test('o clique atravessa porta, vidro, pessoa e contorno; parede e piso seguram', () => {
  const movel = acerto({ movel: 'c1' });
  assert.equal(I.movelDoAcerto([movel]), 'c1');
  assert.equal(I.movelDoAcerto([acerto({ folha: 0 }), acerto({}, { material: { transparent: true } }), acerto({ pessoa: true }), movel]), 'c1');
  assert.equal(I.movelDoAcerto([acerto({}, { visible: false }), acerto({}, { isMesh: false }), movel]), 'c1');
  assert.equal(I.movelDoAcerto([acerto({}), movel]), null);
  assert.equal(I.movelDoAcerto([]), null);
});

test('móveis repetidos ganham número, para saber qual é qual', () => {
  assert.deepEqual(I.rotulos(MOVEIS), ['Mesa', 'Cadeira 1', 'Cadeira 2', 'Cadeira 3']);
});

function elemento(tag, props, filhos) {
  const classes = new Set(String((props && props.classe) || '').split(' ').filter(Boolean));
  const e = {
    tag, children: [], attrs: { ...((props && props.attrs) || {}) }, textContent: (props && props.texto) || '', hidden: false, rolou: 0, ouvintes: {},
    classList: { toggle(c, v) { if (v) classes.add(c); else classes.delete(c); }, contains: c => classes.has(c) },
    setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(t, f) { this.ouvintes[t] = f; },
    append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; },
    scrollIntoView() { this.rolou++; }
  };
  e.append(...(filhos || []));
  Object.assign(e.ouvintes, (props && props.ao) || {});
  return e;
}
const botao = (texto, ao, classe) => elemento('button', { texto, classe, ao: { click: ao } });
const montar = extra => I.controles({ el: elemento, botao, teclas: new Set(), aoAndar() {}, aoMedida() {}, aoPiso() {}, aoMovel() {}, aoSelecionar() {}, ...extra });
const importado = { id: 1, moveis: MOVEIS, medidas: { teto: 1, largura: 1, frente: 1, fundo: 1 } };

test('a lista lateral destaca os selecionados e rola até o último', () => {
  const c = montar();
  c.mostrar(importado, {});
  const linhas = c.listaMoveis.children;
  assert.deepEqual(linhas.map(l => l.children[1].textContent), ['Mesa', 'Cadeira 1', 'Cadeira 2', 'Cadeira 3 (não coube)']);
  c.destacar(['mesa', 'c1']);
  assert.deepEqual(linhas.map(l => l.classList.contains('selecionado')), [true, true, false, false]);
  assert.equal(linhas[1].attrs['aria-current'], 'true');
  assert.equal(linhas[1].rolou, 1);
  c.destacar(['c1']);
  assert.deepEqual(linhas.map(l => l.classList.contains('selecionado')), [false, true, false, false]);
  assert.equal(linhas[0].attrs['aria-current'], undefined);
  assert.equal(linhas[1].rolou, 1, 'nada novo: a lista não pula');
});

test('Ctrl + clique na linha da lista seleciona sem ligar ou desligar o móvel; clique comum segue igual', () => {
  const pedidos = [];
  const c = montar({ aoSelecionar: id => pedidos.push(id) });
  c.mostrar(importado, {});
  const linha = c.listaMoveis.children[1];
  let barrado = 0;
  linha.ouvintes.click({ ctrlKey: true, preventDefault: () => barrado++ });
  linha.ouvintes.click({ metaKey: true, preventDefault: () => barrado++ });
  linha.ouvintes.click({ preventDefault: () => barrado++ });
  assert.deepEqual(pedidos, ['c1', 'c1']);
  assert.equal(barrado, 2);
});

test('a tela: Ctrl + clique, contorno laranja, Esc limpa antes de fechar e botão de limpar', () => {
  const js = ler('apresentacao3d.js'), css = ler('apresentacao3d.css');
  for (const t of ['e.ctrlKey || e.metaKey', 'Importados.movelDoAcerto(', 'Importados.alternarSelecao(', 'Importados.selecaoValida(', 'imp.destacar(', 'userData.movel', 'userData.contorno', 'T.BackSide', "'#ff7a1a'", 'Limpar seleção', 'Ctrl + clique']) assert.ok(js.includes(t), t);
  assert.match(css, /\.ap3d-moveis \.selecionado \{[^}]*border-color: #ff7a1a/);
});
