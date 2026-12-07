// Painel da apresentação 3D: seções que abrem, abas e árvore de objetos (DOM mínimo).
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/apresentacao_painel.js');

function el(tag, props, filhos) {
  const classes = new Set(String((props && props.classe) || '').split(' ').filter(Boolean));
  const e = {
    tag, children: [], attrs: { ...((props && props.attrs) || {}) }, textContent: (props && props.texto) || '', value: '', hidden: false, disabled: false, rolou: 0, ouvintes: {},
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
const botao = (texto, ao, classe) => el('button', { texto, classe, ao: { click: ao } });
const clicar = (b, e) => b.ouvintes.click({ preventDefault() {}, ...e });

test('a seção abre e fecha pelo cabeçalho e mostra o resumo', () => {
  const corpo = el('div');
  const s = P.secao({ el, botao }, 'Portas', [corpo], false);
  const [topo, dentro] = s.raiz.children;
  assert.equal(dentro.hidden, true); assert.equal(topo.attrs['aria-expanded'], 'false');
  clicar(topo);
  assert.equal(dentro.hidden, false); assert.equal(topo.attrs['aria-expanded'], 'true'); assert.equal(s.aberta(), true);
  s.resumo('Independentes');
  assert.ok(topo.children.some(c => c.textContent === 'Independentes'));
  assert.ok(topo.children.some(c => c.textContent === 'Portas'));
  assert.equal(P.secao({ el, botao }, 'Cenário', [], true).aberta(), true);
});

test('abas: uma de cada vez; desligar a aba aberta volta à primeira', () => {
  const a = el('div'), b = el('div');
  const x = P.abas({ el, botao }, [{ id: 'ambiente', rotulo: 'Ambiente', painel: a }, { id: 'objetos', rotulo: 'Objetos', painel: b }]);
  const [lista] = x.raiz.children;
  assert.equal(lista.attrs.role, 'tablist');
  assert.deepEqual([x.atual(), a.hidden, b.hidden], ['ambiente', false, true]);
  clicar(lista.children[1]);
  assert.deepEqual([x.atual(), a.hidden, b.hidden, lista.children[1].attrs['aria-selected']], ['objetos', true, false, 'true']);
  x.ligar('objetos', false);
  assert.deepEqual([x.atual(), a.hidden, lista.children[1].disabled], ['ambiente', false, true]);
  x.escolher('objetos');
  assert.equal(x.atual(), 'ambiente', 'aba desligada não abre');
});

const moveis = () => [{ id: 'mesa', tipo: 'mesa', visivel: true, coube: true }, { id: 'c1', tipo: 'cadeira', visivel: true, coube: true },
  { id: 'c2', tipo: 'cadeira', visivel: false, coube: false }, { id: 'g', tipo: 'geladeira', visivel: false, coube: true }];
const nomes = ['Mesa', 'Cadeira 1', 'Cadeira 2', 'Geladeira'];
function montar() {
  const pedidos = { sel: [], vis: [] };
  const a = P.arvore({ el, botao, aoSelecionar: f => pedidos.sel.push(f(['mesa'])), aoVisivel: (ids, ligar) => pedidos.vis.push([ids, ligar]) });
  a.mostrar(moveis(), nomes);
  const grupo = i => { const [cabeca, corpo] = a.lista.children[i].children; return { cabeca, corpo, linhas: corpo.children }; };
  return { a, grupo, pedidos };
}

test('árvore: grupos, nomes, olhos e item que não coube', () => {
  const { a, grupo } = montar();
  assert.equal(a.lista.children.length, 2);
  assert.equal(grupo(0).cabeca.children[1].textContent, 'Cozinha');
  assert.deepEqual(grupo(1).linhas.map(l => l.children[0].textContent), ['Mesa', 'Cadeira 1', 'Cadeira 2 (não coube)']);
  const [, olho] = grupo(1).linhas[0].children;
  assert.deepEqual([olho.attrs['aria-pressed'], olho.attrs['aria-label']], ['true', 'Esconder Mesa']);
  assert.equal(grupo(1).linhas[2].children[1].disabled, true);
  assert.equal(grupo(0).linhas[0].children[1].attrs['aria-label'], 'Mostrar Geladeira');
});

test('árvore: clicar no nome, no grupo e no olho', () => {
  const { grupo, pedidos } = montar();
  clicar(grupo(1).linhas[1].children[0]);
  clicar(grupo(1).linhas[1].children[0], { ctrlKey: true });
  clicar(grupo(1).cabeca.children[1]);
  assert.deepEqual(pedidos.sel, [['c1'], ['mesa', 'c1'], ['mesa', 'c1']]);
  clicar(grupo(1).linhas[1].children[1]);
  clicar(grupo(1).cabeca.children[2]);
  clicar(grupo(0).cabeca.children[2]);
  assert.deepEqual(pedidos.vis, [[['c1'], false], [['mesa', 'c1'], false], [['g'], true]]);
});

test('árvore: selecionar no desenho abre o grupo fechado, destaca e rola; nada novo não pula', () => {
  const { a, grupo } = montar();
  clicar(grupo(1).cabeca.children[0]);
  assert.equal(grupo(1).corpo.hidden, true);
  assert.equal(a.destacar(['c1']), true);
  assert.equal(grupo(1).corpo.hidden, false);
  const linha = grupo(1).linhas[1];
  assert.deepEqual([linha.classList.contains('selecionado'), linha.attrs['aria-current'], linha.rolou], [true, 'true', 1]);
  assert.equal(a.destacar(['c1']), false);
  assert.equal(linha.rolou, 1);
  a.destacar([]);
  assert.deepEqual([linha.classList.contains('selecionado'), linha.attrs['aria-current']], [false, undefined]);
});

test('árvore: busca filtra, avisa quando não acha, e a mesma lista não é recriada', () => {
  const { a, grupo } = montar();
  const linha = grupo(1).linhas[0];
  a.mostrar(moveis(), nomes);
  assert.equal(grupo(1).linhas[0], linha, 'o foco do teclado fica');
  const [busca, , vazio] = a.raiz.children;
  assert.equal(busca.attrs['aria-label'], 'Buscar objeto');
  busca.value = 'gela'; busca.ouvintes.input();
  assert.equal(a.lista.children.length, 1); assert.equal(vazio.hidden, true);
  busca.value = 'xyz'; busca.ouvintes.input();
  assert.equal(a.lista.children.length, 0); assert.equal(vazio.hidden, false);
});

test('árvore: a aba é mostrada antes de rolar até a linha (escondida não rola)', () => {
  const { a, grupo } = montar();
  const linha = grupo(1).linhas[0];
  const ordem = [];
  linha.scrollIntoView = () => ordem.push('rolar');
  a.destacar(['mesa'], () => ordem.push('mostrar aba'));
  assert.deepEqual(ordem, ['mostrar aba', 'rolar']);
  a.destacar(['mesa'], () => ordem.push('de novo'));
  assert.equal(ordem.length, 2, 'nada novo, nada acontece');
});

test('árvore: selecionar no desenho um objeto que a busca escondeu limpa a busca e mostra a linha', () => {
  const { a, grupo } = montar();
  const [busca] = a.raiz.children;
  busca.value = 'gela'; busca.ouvintes.input();
  a.destacar(['mesa']);
  assert.equal(busca.value, '');
  assert.equal(a.lista.children.length, 2);
  const linha = grupo(1).linhas[0];
  assert.deepEqual([linha.classList.contains('selecionado'), linha.rolou], [true, 1]);
});
