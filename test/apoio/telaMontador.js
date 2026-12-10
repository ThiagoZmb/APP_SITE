// DOM de mentira da camada do montador (test/montador_tela.test.js e test/montador_salvos.test.js).
const assert = require('node:assert');
const M = require('../../calculo/movel.js');
const T = require('../../js/montador_tela.js');

// DOM de mentira: só o que a camada usa (também usado sozinho por test/montador_parametros.test.js)
function domFalso() {
  const nos = new Map();
  function criar(tag = 'div') {
    const ouvintes = {};
    return {
      tag, children: [], textContent: '', className: '', type: '', value: '', checked: false, disabled: false, hidden: false, style: {},
      appendChild(c) { this.children.push(c); return c; },
      replaceChildren(...c) { this.children = c; },
      setAttribute(k, v) { this[k] = v; },
      addEventListener(t, f) { (ouvintes[t] = ouvintes[t] || []).push(f); },
      disparar(t, e = {}) { (ouvintes[t] || []).forEach(f => f({ type: t, preventDefault() {}, ...e })); },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 })
    };
  }
  const no = id => { if (!nos.has(id)) { const n = criar(); n.id = id; nos.set(id, n); } return nos.get(id); };
  const teclas = [];
  const doc = { getElementById: no, createElement: criar, addEventListener(t, f) { if (t === 'keydown') teclas.push(f); } };
  const todos = n => [n, ...n.children.flatMap(todos)];
  return { no, doc, teclas, todos };
}

function tela({ guardado = {}, webgl = false, criarCena, biblioteca, confirmar = () => true, armazem: outroArmazem, estreito, quadro } = {}) {
  const aplicados = [];
  const { no, doc, teclas, todos } = domFalso();
  const tecla = (key, extra = {}) => teclas.forEach(f => f({ key, preventDefault() {}, target: {}, ...extra }));
  // menu de mentira: guarda o que foi aberto
  const menu = { atual: null, aberto: () => !!menu.atual, fechar() { menu.atual = null; }, abrir(o) { menu.atual = o; },
    rotulos: () => menu.atual.itens.map(i => i.rotulo),
    escolher(rotulo) { const i = menu.atual.itens.find(q => q.rotulo === rotulo); assert.ok(i, `item ${rotulo}`); menu.atual = null; i.fn(); } };
  const mapa = new Map(Object.entries(guardado));
  const armazem = outroArmazem || { getItem: k => mapa.get(k) ?? null, setItem: (k, v) => mapa.set(k, v) };
  const ctl = T.ligar({ doc, armazem, deps: { aplicar: async g => { aplicados.push(g); }, webgl: () => webgl, criarCena, menu, biblioteca, confirmar, depois: f => f(), estreito: estreito && (() => true), quadro } });
  const textos = id => todos(no(id)).map(n => n.textContent).filter(Boolean);
  const achar = (id, rotulo) => {
    const l = todos(no(id)).find(n => n.tag === 'label' && n.children[0] && n.children[0].textContent === rotulo);
    assert.ok(l, `campo ${rotulo} em ${id}`);
    return l.children[1];
  };
  const botao = (id, texto) => { const b = todos(no(id)).find(n => n.tag === 'button' && n.textContent === texto); assert.ok(b, `botão ${texto} em ${id}`); return b; };
  const mudar = (campo, valor) => { campo.value = valor; campo.disparar('change'); };
  const secao = (id, titulo) => { const d = todos(no(id)).find(n => n.tag === 'details' && n.children[0].textContent === titulo); assert.ok(d, `seção ${titulo} em ${id}`); return d; };
  const criarMovel = (a = '1200', l = '800', p = '450', modelo = 'caixote') => {
    no('mv-abrir').disparar('click');
    Object.entries({ 'mv-altura': a, 'mv-largura': l, 'mv-profundidade': p, 'mv-modelo': modelo }).forEach(([id, v]) => { no(id).value = v; });
    no('mv-criar').disparar('click');
  };
  // cartões de tipo de encaixe dentro de `id`: o primeiro com aquele tipo, e o que está marcado no primeiro encontro
  const cartaoDeTipo = (id, tipo) => { const b = todos(no(id)).find(n => n.className === 'mv-encaixe-tipo' && n.value === tipo); assert.ok(b, `cartão ${tipo} em ${id}`); return b; };
  const tipoMarcado = id => { const b = todos(no(id)).find(n => n.className === 'mv-encaixe-tipo' && n['aria-pressed'] === 'true'); return b ? b.value : null; };
  const rascunho = () => M.restaurar(mapa.get('montador_movel_rascunho'));
  // o painel mostra o resumo do móvel (nada escolhido)
  const semSelecao = () => textos('mv-propriedades').includes('Resumo do móvel');
  return { cartaoDeTipo, tipoMarcado, no, ctl, mapa, aplicados, textos, achar, botao, secao, mudar, criarMovel, rascunho, tecla, menu, semSelecao };
}

module.exports = { tela, domFalso };
