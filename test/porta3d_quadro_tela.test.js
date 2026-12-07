// 3D no quadro do orçamento: o que se monta (só portas e trilhos) e as ligações na página.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Q = require('../js/porta3d_quadro.js');

const ler = n => fs.readFileSync(path.join(__dirname, '..', n), 'utf8');
const folha = (extra = {}) => ({ largura: 400, posicoes: [], puxadorTotal: false, ladoFuro: 'Esquerda', ...extra });
const dados = (n, extra = {}) => ({
  frente: 'Porta de giro', qtd: n, pares: false,
  geo: { correr: false, altura: 1000, largura: 400, folhas: Array.from({ length: n }, () => folha()), gap: 0, sobraVao: 0, divH: 0, divV: 0,
    puxador: { tem: false, tipo: 'sobreposto', tamanho: 0 }, furos: { lista: [100, 900], referenciaInvertida: false }, trilhoSup: null, trilhoInf: null },
  lados: Array(n).fill('Esquerda'), vao: { altura: 1000, largura: 400 }, correr: { comSistema: false, trilhos: [] }, revestimento: '', corRevestimento: '', ...extra
});
const tipos = q => new Set(q.folhas.flatMap(f => f.caixas.map(c => c.tipo)));

test('só as portas: gaveta sem a caixa, sem cômodo, móveis ou pessoa', () => {
  const q = Q.montarQuadro(dados(1, { frente: 'Frente de gaveta' }));
  assert.ok(q.ok);
  assert.ok(!tipos(q).has('gaveta'));
  assert.deepStrictEqual(q.trilhos, []);
});

test('todas as folhas aparecem lado a lado, com os furos', () => {
  const q = Q.montarQuadro(dados(3));
  assert.deepStrictEqual(q.folhas.map(f => f.indice), [0, 1, 2]);
  assert.ok(q.folhas[0].origem[0] < q.folhas[1].origem[0] && q.folhas[1].origem[0] < q.folhas[2].origem[0]);
  assert.ok(q.folhas[1].origem[0] - q.folhas[0].origem[0] > 400);
  assert.strictEqual(q.folhas[2].caixas.filter(c => c.tipo === 'furo').length, 2);
});

test('par: cada folha sabe o seu número, mesmo quando a cena troca a ordem', () => {
  const d = dados(2, { pares: true, lados: ['Direita', 'Esquerda'] });
  const q = Q.montarQuadro(d);
  assert.deepStrictEqual(q.folhas.map(f => f.indice), [1, 0]);
  assert.deepStrictEqual(q.folhas.map(f => f.ladoFuro), ['Esquerda', 'Direita']);
});

test('correr com sistema mostra os trilhos', () => {
  const d = dados(2, { frente: 'Porta de Correr', correr: { comSistema: true, trilhos: [{ nome: 'Trilho Superior', qtd: 1, classe: 'Trilho Sup' }] } });
  d.geo.correr = true; d.geo.furos = { lista: [] }; d.vao = { altura: 1033, largura: 770 };
  const q = Q.montarQuadro(d);
  assert.strictEqual(q.folhas.length, 2);
  assert.ok(q.trilhos.length > 0 && q.trilhos.every(t => t.papel === 'trilho' && t.cor));
});

test('sem medidas devolve o motivo', () => {
  assert.deepStrictEqual(Q.montarQuadro({ frente: 'Porta de giro', falta: 'Informe a altura e a largura para ver o 3D.' }).motivo, 'Informe a altura e a largura para ver o 3D.');
});

test('o módulo não envia nada, não usa innerHTML e não fala em dinheiro', () => {
  assert.doesNotMatch(ler('js/porta3d_quadro.js'), /fetch\(|XMLHttpRequest|innerHTML|R\$|valor|preco|preço|desconto/i);
});

test('a página tem o quadro 3D, o botão Ver no ambiente e carrega os arquivos em ordem', () => {
  const h = ler('orcamentos.html');
  for (const id of ['quadro-3d', 'quadro-3d-linha', 'btn-ambiente', 'btn-3d-frente', 'btn-3d-perspectiva']) assert.ok(h.includes(`id="${id}"`), id);
  const pos = ['js/apresentacao_cena.js', 'js/porta3d_regras.js', 'js/porta3d_quadro.js'].map(n => h.indexOf(`<script src="${n}`));
  assert.ok(pos.every(p => p > 0) && pos[0] < pos[1] && pos[1] < pos[2], String(pos));
  assert.ok(h.includes('href="css/porta3d_quadro.css'));
  assert.match(h, /getElementById\('btn-ambiente'\)\??\.addEventListener\('click', abrirApresentacao\)/);
});

test('só mover furo ou escolher posição libera o recálculo; mostrar o 3D não', () => {
  const h = ler('orcamentos.html');
  const trecho = (de, ate) => h.slice(h.indexOf(de), h.indexOf(ate, h.indexOf(de)));
  assert.doesNotMatch(trecho('async function mostrarQuadro3D', 'function moverFuroNo3D'), /liberarRecalculoEdicao|calcularPrecoAutomatico/);
  assert.match(trecho('function moverFuroNo3D', 'function escolherPosicao'), /liberarRecalculoEdicao\(\)/);
  assert.match(trecho('function escolherPosicao', '// picDesenho_MouseClick'), /liberarRecalculoEdicao\(\)/);
});

test('sem 3D no navegador a página volta ao 2D e avisa', () => {
  const h = ler('orcamentos.html');
  const t = h.slice(h.indexOf('function semQuadro3D'), h.indexOf('async function mostrarQuadro3D'));
  assert.match(t, /mostrarQuadro3D\(false\)/); assert.match(t, /viz-status/);
});

test('posicionando o puxador as folhas ficam fechadas e o toque não abre; trocar de porta fecha tudo', () => {
  const js = ler('js/porta3d_quadro.js');
  assert.match(js, /if \(posicionando\(\) \|\| chave !== c\.chave\) fechar\(\)/);
  assert.match(js, /if \(posicionando\(\)\) return;[^\n]*\n\s*tocar\(/);
});

const correr3 = () => {
  const d = dados(3, { frente: 'Porta de Correr', correr: { comSistema: true, trilhos: [{ nome: 'Trilho Superior Duplo', qtd: 1, classe: 'Trilho Sup' }] }, vao: { altura: 2100, largura: 2400 } });
  d.geo.correr = true; d.geo.furos = { lista: [] }; d.geo.altura = 2067; d.geo.largura = 820;
  d.geo.folhas = [0, 1, 2].map(() => folha({ largura: 820 }));
  return Q.montarQuadro(d).folhas[0].cena;
};

test('correr: toda folha reage ao toque, inclusive a da ponta, e o segundo toque fecha', () => {
  const c = correr3(), fechadas = c.plano.map(f => f.xFechada);
  for (let i = 0; i < 3; i++) {
    const aberta = Q.tocarCorrer(c, fechadas, i);
    assert.ok(Math.abs(aberta[i] - fechadas[i]) > 100, `folha ${i} não se mexeu`);
    assert.ok(Math.abs(Q.tocarCorrer(c, aberta, i)[i] - fechadas[i]) < 1, `folha ${i} não fechou`);
  }
});

test('correr: tocando várias folhas, duas do mesmo trilho nunca se atravessam', () => {
  const c = correr3();
  let xs = c.plano.map(f => f.xFechada);
  for (const i of [0, 2, 1, 0, 2, 2, 0, 1, 2, 0]) {
    xs = Q.tocarCorrer(c, xs, i);
    c.plano.forEach((a, p) => c.plano.forEach((b, q) => {
      if (p < q && a.raia === b.raia) assert.ok(xs[p] + a.largura <= xs[q] + 0.5, `folhas ${p} e ${q}: ${xs}`);
    }));
  }
});

test('o quadro 3D tem fundo claro, como o desenho 2D', () => {
  const css = ler('css/porta3d_quadro.css'), tema = ler('css/tema.css');
  const doDesenho = /body #cv-visualizacao \{[^}]*background: (#[0-9a-f]{6})/.exec(tema)[1];
  assert.strictEqual(doDesenho, '#fbfbfd');
  assert.match(css, /#quadro-3d \{[^}]*background: #eef1f4;/);
});

test('cursor: posição do puxador e porta são clicáveis (dedo), furo mostra o sentido do arraste, o resto fica parado', () => {
  const folhaV = { ladoFuro: 'Esquerda' }, folhaH = { ladoFuro: 'Topo' };
  assert.strictEqual(Q.cursorSobre({ tipo: 'fantasma', folha: folhaV }, true, false), 'pointer');
  assert.strictEqual(Q.cursorSobre({ tipo: 'fantasma', folha: folhaV }, true, true), 'pointer');
  assert.strictEqual(Q.cursorSobre({ tipo: 'furo', folha: folhaV }, false, false), 'ns-resize');
  assert.strictEqual(Q.cursorSobre({ tipo: 'furo', folha: folhaH }, false, true), 'ew-resize');
  assert.strictEqual(Q.cursorSobre({ tipo: 'perfil', folha: folhaV }, false, false), 'pointer');
  assert.strictEqual(Q.cursorSobre({ tipo: 'perfil', folha: folhaV }, false, true), 'pointer');
  assert.strictEqual(Q.cursorSobre({ tipo: 'perfil', folha: folhaV }, true, false), 'default', 'escolhendo o puxador a porta não abre');
  assert.strictEqual(Q.cursorSobre(null, false, false), 'default');
});

test('câmera, como no 3D grande: gesto decidido no começo, nunca pega peça, o esquerdo sozinho não gira e a página não rola', () => {
  const js = ler('js/porta3d_quadro.js');
  assert.match(js, /const gesto = Gestos\.comShift\(Gestos\.classificar\(e\), e\)/);
  assert.match(js, /const peca = soCamera \? null : sob\(e\);/);
  assert.match(js, /if \(m\.gesto === 'deslocar'\) deslocar\(e, ant\);\s*else if \(m\.gesto === 'girar' \|\| m\.gesto === 'toque'\) girar\(e, ant\);/);
  assert.match(js, /Cena\.deslocarVista\(/);
  assert.match(js, /Gestos\.semRolagemDoMeio\(tela\)/);
  assert.match(js, /c\.zoom = 1; c\.pan = \[0, 0, 0\];/, 'Frente e Perspectiva voltam ao centro');
});

test('contorno do quadro: linha escura nas peças claras e médias, clara nas quase pretas', () => {
  for (const c of ['#c3c8cd', '#6b6d70', '#5f6670', '#b8860b']) assert.strictEqual(Q.corDoContorno(c), '#14171b', c);
  for (const c of ['#2b2f33', '#000000', '#1a1a1a']) assert.strictEqual(Q.corDoContorno(c), '#cdd3da', c);
});

test('contorno do quadro: pinta as linhas da peça e afasta a face para a linha não sumir; o vidro fica como está', () => {
  const montar = () => {
    const face = { isMesh: true, material: {} }, linha = { isLineSegments: true, material: { color: { v: '', set(x) { this.v = x; } } } };
    return { face, linha, grupo: { traverse: fn => [face, linha].forEach(fn) } };
  };
  for (const tipo of ['perfil', 'puxador', 'divisor', 'trilho']) {
    const m = montar();
    Q.realcarContorno(m.grupo, { tipo, cor: '#c3c8cd' });
    assert.strictEqual(m.linha.material.color.v, '#14171b', tipo);
    assert.strictEqual(m.face.material.polygonOffset, true, tipo);
  }
  const v = montar();
  Q.realcarContorno(v.grupo, { tipo: 'vidro', cor: '#5fc9e8' });
  assert.strictEqual(v.linha.material.color.v, '');
  assert.strictEqual(v.face.material.polygonOffset, undefined);
  assert.strictEqual(ler('js/porta3d_quadro.js').split('realcarContorno(').length - 1, 3, 'definição + folhas + trilhos');
});

test('o furo fica só na parede de trás do perfil, com ou sem o desenho dele', () => {
  const D3 = require('../js/desenho3d.js');
  for (const perfil of ['', '1036']) for (const vidroNaFrente of [true, false]) {
    const caixas = D3.montarCaixas({ ...dados(1).geo, perfil, vidroNaFrente }).caixas;
    const barra = caixas.find(c => c.id === 'f1-perfil-esq'), tras = barra.z - barra.d / 2;
    const furos = caixas.filter(c => c.tipo === 'furo');
    assert.strictEqual(furos.length, 2);
    for (const f of furos) {
      assert.ok(f.z - f.d / 2 < tras && f.z - f.d / 2 > tras - 1, `aparece rente atrás (${perfil} ${vidroNaFrente})`);
      assert.ok(f.z + f.d / 2 < tras + 2, `não atravessa o perfil (${perfil} ${vidroNaFrente})`);
    }
  }
});

test('de frente o furo escondido não é pego; de trás, sim', () => {
  const R = require('../js/porta3d_regras.js');
  const h = (tipo, distance) => ({ distance, peca: { tipo } });
  assert.strictEqual(R.pecaSobPonteiro([h('vidro', 900), h('perfil', 905), h('furo', 920)]).tipo, 'vidro');
  assert.strictEqual(R.pecaSobPonteiro([h('furo', 900), h('perfil', 900.2)]).tipo, 'furo');
  assert.strictEqual(R.pecaSobPonteiro([h('perfil', 900), h('furo', 900.4)]).tipo, 'furo');
  assert.strictEqual(R.pecaSobPonteiro([h('perfil', 900), h('fantasma', 940)]).tipo, 'fantasma');
  assert.strictEqual(R.pecaSobPonteiro([]), null);
});

test('no quadro o puxador sai no comprimento verdadeiro e na distância informada, inclusive no par e no correr', () => {
  const com = (n, extra) => {
    const d = dados(n, extra);
    d.geo.puxador = { tem: true, tipo: 'sobreposto', tamanho: 50 }; d.geo.furos = { lista: [] };
    d.geo.folhas = d.geo.folhas.map(f => ({ ...f, posicoes: ['Lateral Direita Superior'], distancias: [300], ladoFuro: '' }));
    return Q.montarQuadro(d).folhas.map(f => f.caixas.find(c => c.tipo === 'puxador'));
  };
  for (const p of [...com(1), ...com(2, { pares: true, lados: ['Esquerda', 'Direita'] }), ...com(2, { frente: 'Porta de Correr', correr: { comSistema: false, trilhos: [] }, vao: { altura: 1000, largura: 800 } })]) {
    assert.strictEqual(p.h, 50);
    assert.strictEqual(p.y, 1000 - 300 - 25);
  }
});

test('clicando no puxador, as posições oferecidas são as dos outros lados (no mesmo lado ele é arrastado)', () => {
  const R = require('../js/porta3d_regras.js');
  const permitidas = ['Lateral Direita Superior', 'Lateral Direita Centro', 'Topo Centro', 'Lateral Esquerda Centro'];
  assert.deepStrictEqual(R.posicoesDeTroca({ nome: 'LATERAL DIREITA SUPERIOR', movel: true, permitidas, usados: ['Lateral Direita Superior'] }), ['Topo Centro', 'Lateral Esquerda Centro']);
  assert.deepStrictEqual(R.posicoesDeTroca({ nome: 'Lateral Direita Superior', movel: false, permitidas, usados: ['Lateral Direita Superior', 'Lateral Esquerda Centro'] }), ['Lateral Direita Centro', 'Topo Centro']);
});

test('cursor no puxador: dedo para clicar; escolhido ou pego, seta no sentido em que ele corre', () => {
  const folha = {};
  assert.strictEqual(Q.cursorSobre({ tipo: 'puxador', folha, nome: 'Lateral Direita Centro', movel: true }, false, false, false), 'pointer');
  assert.strictEqual(Q.cursorSobre({ tipo: 'puxador', folha, nome: 'Lateral Direita Centro', movel: true }, false, false, true), 'ns-resize');
  assert.strictEqual(Q.cursorSobre({ tipo: 'puxador', folha, nome: 'Topo Centro', movel: true }, false, true, false), 'ew-resize');
  assert.strictEqual(Q.cursorSobre({ tipo: 'puxador', folha, nome: 'Lateral Direita Total', movel: false }, false, true, true), 'pointer');
});

test('a página liga o puxador do 3D: mover e trocar liberam o recálculo e o preço só sai ao soltar', () => {
  const h = ler('orcamentos.html');
  const trecho = (de, ate) => h.slice(h.indexOf(de), h.indexOf(ate, h.indexOf(de)));
  assert.match(h, /aoMoverPuxador: moverPuxadorNo3D, aoSoltarPuxador: soltarPuxadorNo3D/);
  assert.match(trecho('function moverPuxadorNo3D', 'function soltarPuxadorNo3D'), /liberarRecalculoEdicao\(\)/);
  assert.doesNotMatch(trecho('function moverPuxadorNo3D', 'function soltarPuxadorNo3D'), /calcularPrecoAutomatico/);
  assert.match(h, /id="pux-distancias"/);
  assert.match(h, /id="quadro-3d-dica">[^<]*Clique no puxador para ver as cotas/);
  assert.match(trecho('function coletarForm', 'function preencherForm'), /distanciasDoItem()/);
  assert.match(trecho('function geometria3D', 'function agendar3D'), /distancias:/);
});

test('as cotas são rótulos com texto puro, que se digitam', () => {
  const js = ler('js/porta3d_quadro.js');
  assert.match(js, /R\.linhasDeCota\(/);
  assert.match(js, /R\.inicioDaCota\(/);
  assert.match(js, /e\.key === 'Escape'/);
  assert.match(ler('css/porta3d_quadro.css'), /\.q3d-cota/);
});
