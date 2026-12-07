// Apresentação 3D: ligações no HTML, o que os arquivos novos não podem fazer e o ciclo abrir/fechar.
// O desenho WebGL em si não é testável no Node.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const NOVOS = ['js/apresentacao_pessoa.js', 'js/apresentacao_painel.js', 'js/apresentacao_regras.js', 'js/apresentacao_ambientes.js', 'js/apresentacao_decoracao.js', 'js/apresentacao_cena.js', 'js/apresentacao_realismo.js', 'js/apresentacao_armario.js', 'js/apresentacao3d.js'];

test('orcamentos.html: o botão Ver no ambiente abre a apresentação', () => {
  const h = ler('orcamentos.html');
  const pos = ['js/desenho3d.js', 'js/apresentacao_regras.js', 'js/apresentacao_ambientes.js', 'js/apresentacao_cena.js', 'js/apresentacao3d.js'].map(n => h.indexOf(`<script src="${n}`));
  assert.ok(pos.every(p => p > 0) && pos.every((p, i) => !i || p > pos[i - 1]), String(pos));
  assert.ok(h.includes('href="css/apresentacao3d.css'));
  assert.ok(h.includes('id="aba-3d"') && h.includes('function dadosApresentacao'));
  const a = h.indexOf('async function abrirApresentacao');
  const secoes = h.indexOf('await carregarSecoesPerfis()', a), abrir = h.indexOf('Apresentacao3D.abrir(', a);
  assert.ok(a > 0 && secoes > a && abrir > secoes);
  assert.match(ler('js/apresentacao3d.js'), /type: 'range'/);
  assert.match(ler('js/apresentacao3d.js'), /'Parede a parede'/);
  assert.match(ler('css/apresentacao3d.css'), /\.ap3d-guia \{[^}]*width: 33vw/);
  assert.match(ler('js/apresentacao3d.js'), /arrastarCorrer[^]*?arrastarArco|arrastarArco[^]*?arrastarCorrer/);
  assert.ok(!h.includes('id="viz3d"') && !h.includes('viz3d.ctl'));
});

test('os arquivos da apresentação não enviam nada, não usam innerHTML e não falam em dinheiro', () => {
  for (const n of NOVOS) {
    const js = ler(n);
    assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|innerHTML|R\$|valor|preco|preço|desconto/i, n);
    if (n !== 'js/apresentacao3d.js') assert.doesNotMatch(js, /localStorage/, n);
  }
  const usos = ler('js/apresentacao3d.js').match(/localStorage\.\w+\([^,)]*/g) || [];
  assert.ok(usos.length && usos.every(u => u.endsWith('(CHAVE_CORES')), usos.join(' '));
  assert.match(ler('js/apresentacao3d.js'), /CHAVE_CORES = 'apresentacao3d_cores'/);
});

test('texturas dos ambientes são desenhadas em canvas e liberadas', () => {
  const js = ler('js/apresentacao3d.js');
  assert.match(js, /CanvasTexture/); assert.match(js, /\.map\.dispose\(\)/);
  assert.doesNotMatch(js, /TextureLoader|new Image|\.(png|jpe?g|glb)/i);
  assert.match(js, /'aria-label': 'Cenário'/); assert.match(js, /el\('optgroup'/); assert.match(js, /'Instalação'/);
});

test('desenho3d.js exporta o que a apresentação reaproveita', () => {
  const D3 = require('../js/desenho3d.js');
  assert.equal(typeof D3.criarMalhas, 'function');
  assert.equal(typeof D3.carregarThree, 'function');
});

// DOM mínimo para o ciclo abrir/fechar
function elemento(tag) {
  const el = {
    tagName: tag.toUpperCase(), children: [], parentNode: null, style: {}, attrs: {}, textContent: '', value: '', hidden: false, inert: false,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
    addEventListener() {}, removeEventListener() {}, focus() {},
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    append(...cs) { cs.forEach(c => this.appendChild(c)); },
    replaceChildren(...cs) { this.children = []; this.append(...cs); },
    removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    getBoundingClientRect: () => ({ width: 800, height: 600 })
  };
  return el;
}
const todos = el => [el, ...el.children.flatMap(todos)];
function montarDom() {
  const body = elemento('body'), fundo = elemento('div');
  body.appendChild(fundo);
  globalThis.document = { body, activeElement: null, createElement: elemento, addEventListener() {}, removeEventListener() {} };
  return { body, fundo };
}
const camadas = body => body.children.filter(c => c.className === 'ap3d');

test('abrir duas vezes deixa uma camada; fechar antes de o Three.js chegar não monta nada', async () => {
  const D3 = require('../js/desenho3d.js');
  const A = require('../js/apresentacao3d.js');
  const { body, fundo } = montarDom();
  const original = { w: D3.webglDisponivel, t: D3.carregarThree };
  let entregar, criados = 0;
  D3.webglDisponivel = () => true;
  D3.carregarThree = () => new Promise(ok => { entregar = ok; });
  try {
    const dados = { frente: 'Porta de giro', geo: null };
    const p1 = A.abrir(dados, { titulo: 'x' }), p2 = A.abrir(dados, { titulo: 'x' });
    assert.equal(camadas(body).length, 1);
    assert.equal(fundo.inert, true);
    assert.equal(body.style.overflow, 'hidden'); // sem a barra de rolagem da página atrás da apresentação
    A.fechar();
    assert.equal(camadas(body).length, 0);
    assert.equal(fundo.inert, false);
    assert.equal(body.style.overflow, '');
    entregar({ WebGLRenderer: function () { criados++; } });
    assert.equal(await p1, false); assert.equal(await p2, false);
    assert.equal(criados, 0);
    assert.ok(!todos(body).some(e => e.tagName === 'CANVAS'));
    A.fechar(); // sem nada aberto: não faz nada
  } finally { D3.webglDisponivel = original.w; D3.carregarThree = original.t; delete globalThis.document; }
});

test('sem altura e largura abre só o aviso; sem WebGL avisa e não deixa camada', async () => {
  const D3 = require('../js/desenho3d.js');
  const A = require('../js/apresentacao3d.js');
  const { body } = montarDom();
  const original = D3.webglDisponivel;
  try {
    assert.equal(await A.abrir({ falta: 'Informe a altura e a largura para ver o 3D.' }, { titulo: 'Porta de giro' }), true);
    assert.ok(todos(body).some(e => e.textContent === 'Informe a altura e a largura para ver o 3D.'));
    A.fechar();
    D3.webglDisponivel = () => false;
    let erro = '';
    assert.equal(await A.abrir({ frente: 'Porta de giro' }, { titulo: 'x', aoErro: m => { erro = m; } }), false);
    assert.match(erro, /WebGL/);
    assert.equal(camadas(body).length, 0);
  } finally { D3.webglDisponivel = original; delete globalThis.document; }
});

test('medidas do ambiente: campos na ordem altura, largura, comprimentos; lado direito e canelado', () => {
  const js = ler('js/apresentacao3d.js');
  const pos = ["'Altura do teto'", "'Largura'", "'compFrente', 'Comprimento'", "'compFundo', 'Comprimento'"].map(t => js.indexOf(t));
  assert.ok(pos.every((p, i) => p > 0 && (!i || p > pos[i - 1])), String(pos));
  assert.match(js, /'Lado direito'/); assert.match(js, /listras/);
  assert.match(ler('js/desenho3d.js'), /userData\.listras/);
});

test('configurações agrupadas num painel lateral, que pode ser escondido', () => {
  const js = ler('js/apresentacao3d.js'), css = ler('css/apresentacao3d.css');
  for (const t of ["'Cenário'", "'Portas'", "'Medidas (mm)'", "'Aparência'"]) assert.ok(js.includes(`secao(${t}`), t);
  for (const t of ["rotulo: 'Ambiente'", "rotulo: 'Objetos'", 'Painel.abas(', 'Painel.arvore(', 'ap3d-barra', "'Frente'", "'Perspectiva'", "'Passear'", "'Pessoa'", "'Cotas'", "'Tela cheia'"]) assert.ok(js.includes(t), t);
  assert.doesNotMatch(js, /secao\('Vista'|'Mostrar cotas'/);
  for (const pagina of ['orcamentos.html', 'ambientes.html']) {
    const h = ler(pagina), a = h.indexOf('<script src="js/apresentacao_painel.js');
    assert.ok(a > 0 && a < h.indexOf('<script src="js/apresentacao3d.js'), pagina);
  }
  assert.match(js, /ap3d-painel/); assert.match(js, /'Painel'/);
  assert.match(css, /\.ap3d-painel \{[^}]*overflow: auto/); assert.match(css, /@media \(max-width: 860px\)/);
});

test('gesto de câmera nunca segura uma porta; o esquerdo sozinho não gira; no passeio vale o de sempre', () => {
  const js = ler('js/apresentacao3d.js');
  assert.match(js, /const soCamera = v\.passeio \? e\.button === 1 : Gestos\.ehCamera\(gesto\);/);
  assert.match(js, /mao = [^;]*soCamera \? null : segurar\(e\)/);
  assert.match(js, /daCamera === 'deslocar'/); assert.match(js, /deslocarVista/);
  assert.match(js, /else if \(daCamera === 'girar' \|\| Gestos\.ehDedo\(e\)\)/);
  assert.match(js, /Gestos\.semRolagemDoMeio\(tela\)/);
});

test('a tela azul da varanda mostra o mar, desenhado na hora, com o horizonte na altura dos olhos', () => {
  const js = ler('js/apresentacao3d.js');
  assert.match(js, /function vistaDoMar\(largura, altura\)/);
  assert.match(js, /1 - 1500 \/ altura/);
  assert.match(js, /c\.material === 'ceu'\) \{?\s*mat\.map = vistaDoMar\(c\.w, c\.h\)/);
});

test('cotas na tela: botão, carregadas antes da apresentação, e o Esc do campo não fecha tudo', () => {
  const js = ler('js/apresentacao3d.js'), h = ler('orcamentos.html');
  assert.ok(h.indexOf('<script src="js/apresentacao_cotas.js') > 0 && h.indexOf('<script src="js/apresentacao_cotas.js') < h.indexOf('<script src="js/apresentacao3d.js'));
  assert.match(js, /'Cotas'/); assert.match(js, /c\.divisoria\.nomes/); assert.match(js, /createElementNS/); assert.match(js, /ap3d-cota-campo/);
  assert.doesNotMatch(ler('js/apresentacao_cotas.js'), /fetch\(|innerHTML|R\$|valor|preco|preço|desconto/i);
});

test('as linhas das cotas são vermelho vivo, das portas e do ambiente', () => {
  const css = ler('css/apresentacao3d.css');
  assert.match(css, /\.ap3d-cotas path \{[^}]*stroke: #ff0000/);
  assert.match(css, /\.ap3d-cotas path\.ambiente \{ stroke: #ff0000/);
  assert.match(css, /\.ap3d \.ap3d-cota \{[^}]*border: 1\.5px solid #ff0000/);
});

test('pessoa realista: escolha na Aparência, guardada, e baixada só com o botão Pessoa ligado', () => {
  const js = ler('js/apresentacao3d.js');
  assert.match(js, /'aria-label': 'Pessoa'/); assert.match(js, /Pessoa\.PESSOAS\.map/);
  assert.match(js, /cores\.pessoa = selPessoa/);
  assert.match(js, /if \(v\.pessoa && onde && !modelo\) pedirPessoa\(/);
  assert.match(js, /userData\.manter/);
  for (const pagina of ['orcamentos.html', 'ambientes.html']) {
    const h = ler(pagina), a = h.indexOf('<script src="js/apresentacao_pessoa.js');
    assert.ok(a > 0 && a < h.indexOf('<script src="js/apresentacao3d.js'), pagina);
    assert.doesNotMatch(h, /modelos3d\//, pagina);
  }
});

test('palha: o desenho marca a malha, tira a borda de vidro e a apresentação pinta a trama', () => {
  assert.match(ler('js/desenho3d.js'), /userData\.trama/);
  assert.match(ler('js/desenho3d.js'), /cx\.tipo === 'vidro' && !cx\.trama/);
  assert.match(ler('js/apresentacao3d.js'), /tramaPalha\(/);
});
