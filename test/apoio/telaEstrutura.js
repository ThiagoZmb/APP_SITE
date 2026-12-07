// DOM de mentira da camada da estrutura de alumínio (test/estrutura_tela.test.js). Mesmo molde de telaMontador.js, ids es-*.
const assert = require('node:assert');
const E = require('../../calculo/estrutura.js');
const T = require('../../js/estrutura_tela.js');
const { domFalso } = require('./telaMontador.js');

// catálogo de mentira (o formato de EstruturaCatalogo.carregar); conta as leituras
function catalogoFalso({ falhar = false } = {}) {
  const c = {
    leituras: 0, falhar,
    carregar() {
      c.leituras++;
      if (c.falhar) return Promise.reject(new Error('Não foi possível carregar os produtos do cadastro.'));
      return Promise.resolve({ barras: [{ produto: 'P20', classe: 'Perfil' }, { produto: 'P30', classe: 'Perfil' }], vidros: ['Incolor 4', 'Fumê 6'],
        leds: ['Fita LED'], acessorios: ['Fonte 12V'], acabamentosGerais: ['Bronze', 'Preto'] });
    },
    acabamentos: () => Promise.resolve(['Bronze', 'Preto'])
  };
  return c;
}

// cena de mentira: guarda os avisos e o último desenho
function cenaFalsa() {
  const cena = { avisos: null, desenhos: [], destruida: false, vistaAtual: null, ferr: null,
    vista(v) { cena.vistaAtual = v; }, ferramenta(f) { cena.ferr = f; }, fundo() {}, zoom() {},
    desenhar(...a) { cena.desenhos.push(a); }, destruir() { cena.destruida = true; },
    mmPorPx: () => 2, ponto: () => null, cancelar: () => false, ultimo: () => cena.desenhos[cena.desenhos.length - 1] };
  return { cena, criar: (container, avisos) => { cena.avisos = avisos; return cena; } };
}

function tela({ guardado = {}, webgl = false, catalogo = catalogoFalso(), secaoDe = () => null, confirmar = () => true, carregarSecoes } = {}) {
  const { no, doc, teclas, todos } = domFalso();
  const tecla = (key, extra = {}) => teclas.forEach(f => f({ key, preventDefault() {}, target: {}, ...extra }));
  const menu = { atual: null, aberto: () => !!menu.atual, fechar() { menu.atual = null; }, abrir(o) { menu.atual = o; },
    rotulos: () => menu.atual.itens.map(i => i.rotulo),
    escolher(rotulo) { const i = menu.atual.itens.find(q => q.rotulo === rotulo); assert.ok(i, `item ${rotulo}`); menu.atual = null; i.fn(); } };
  const mapa = new Map(Object.entries(guardado));
  const armazem = { getItem: k => mapa.get(k) ?? null, setItem: (k, v) => mapa.set(k, v) };
  const falsa = cenaFalsa();
  const voltas = [];
  const ctl = T.ligar({ doc, armazem, deps: { catalogo, secaoDe, menu, confirmar, webgl: () => webgl, criarCena: falsa.criar,
    voltarAoMdf: () => voltas.push(1), estreito: () => false, ...(carregarSecoes ? { carregarSecoes } : {}) } });
  const textos = id => todos(no(id)).map(n => n.textContent).filter(Boolean);
  const botao = (id, texto) => { const b = todos(no(id)).find(n => n.tag === 'button' && n.textContent === texto); assert.ok(b, `botão ${texto} em ${id}`); return b; };
  const clicar = id => no(id).disparar('click');
  const rascunho = () => { const r = E.restaurar(mapa.get(T.CHAVE)); return r && r.estrutura; };
  // preenche o começo e cria (caixa 800 × 1200 × 400, P20 sem desenho, seção 20 × 20)
  const criar = ({ altura = '800', largura = '1200', profundidade = '400', partida = 'caixa', ligacao = '90', acabamento = 'Bronze' } = {}) => {
    Object.entries({ 'es-altura': altura, 'es-largura': largura, 'es-profundidade': profundidade }).forEach(([id, v]) => { no(id).value = v; });
    clicar('es-partida-' + partida);
    clicar('es-ligacao-' + ligacao);
    no('es-perfil').value = 'P20'; no('es-perfil').disparar('change');
    no('es-acabamento').value = acabamento;
    no('es-secao-altura').value = '20'; no('es-secao-largura').value = '20';
    clicar('es-criar');
  };
  // todos os textos que a camada põe na tela
  const tudo = () => T.IDS.flatMap(id => todos(no(id)).map(n => n.textContent).filter(Boolean));
  return { no, ctl, mapa, textos, botao, clicar, criar, rascunho, tecla, menu, cena: falsa.cena, catalogo, voltas, tudo };
}

const espera = () => new Promise(r => setImmediate(r));

module.exports = { tela, catalogoFalso, espera };
