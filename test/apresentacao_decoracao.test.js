// Cenário Armário realista: objetos do armário, peças do cômodo e enquadramento (apresentacao_decoracao.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const Cena = require('../js/apresentacao_cena.js');
const D = require('../js/apresentacao_decoracao.js');

const folha = (extra = {}) => ({ largura: 396, posicoes: [], puxadorTotal: false, ladoFuro: 'Esquerda', ...extra });
const dados = (A, L, extra = {}) => ({
  frente: 'Porta de giro', qtd: 1, pares: false,
  geo: { correr: false, altura: A, largura: L, folhas: [folha({ largura: L })], gap: 0, sobraVao: 0, divH: 0, divV: 0,
    puxador: { tem: false, tipo: 'sobreposto', tamanho: 0 }, furos: { lista: [], referenciaInvertida: false }, trilhoSup: null, trilhoInf: null },
  lados: ['Esquerda'], vao: { altura: A, largura: L }, correr: { comSistema: false, trilhos: [] }, revestimento: '', corRevestimento: '', ...extra
});
const correr3 = () => {
  const d = dados(2067, 820, { frente: 'Porta de Correr', correr: { comSistema: true, trilhos: [{ nome: 'Trilho Superior Triplo', qtd: 1, classe: 'Trilho Sup' }] }, vao: { altura: 2100, largura: 2400 } });
  d.geo.correr = true; d.geo.folhas = [0, 1, 2].map(() => folha({ largura: 820 }));
  return d;
};
const montado = d => {
  const c = Cena.montar(d, {});
  assert.ok(c.ok, c.motivo);
  const esq = c.ambiente.find(p => p.id === 'movel-lado-esq'), dir = c.ambiente.find(p => p.id === 'movel-lado-dir');
  return { pecas: c.ambiente, V: (dir.x - dir.w / 2) - (esq.x + esq.w / 2) };
};
const CASOS = { giro: dados(1196, 396), basculante: dados(300, 900, { frente: 'Porta basculante' }), estreita: dados(1196, 250), correr: correr3() };
const cruzam = (a, b) => ['x', 'y', 'z'].every((e, i) => Math.abs(a[e] - b[e]) * 2 < a['whd'[i]] + b['whd'[i]] - 0.5);

test('giro: há objetos nos vãos', () => {
  assert.ok(D.interior(montado(CASOS.giro)).length >= 3);
});

test('nada atravessa o móvel', () => {
  for (const [nome, d] of Object.entries(CASOS)) {
    const m = montado(d), prat = m.pecas.find(p => p.id.startsWith('movel-prateleira'));
    const solidas = m.pecas.filter(p => /^movel-(prateleira|base|topo)/.test(p.id));
    for (const o of D.interior(m)) {
      assert.ok(Math.abs(o.x) + o.w / 2 <= m.V / 2 + 0.5, `${nome} ${o.id} passa da lateral`);
      assert.ok(o.z + o.d / 2 <= prat.z + prat.d / 2 + 0.5 && o.z - o.d / 2 >= prat.z - prat.d / 2 - 0.5, `${nome} ${o.id} sai da profundidade`);
      solidas.forEach(s => assert.ok(!cruzam(o, s), `${nome} ${o.id} atravessa ${s.id}`));
      assert.ok(o.w > 0 && o.h > 0 && o.d > 0 && o.papel === 'deco' && o.doArmario === true && o.id.startsWith('deco-int-'));
    }
  }
});

test('correr: tudo atrás das raias, com roupas no cabideiro', () => {
  const m = montado(CASOS.correr), cab = m.pecas.find(p => p.id === 'cabideiro'), prat = m.pecas.find(p => p.id === 'movel-prateleira-alta');
  const objetos = D.interior(m);
  assert.ok(objetos.every(o => o.z + o.d / 2 <= prat.z + prat.d / 2 + 0.5));
  const penduradas = objetos.filter(o => { const folga = (cab.y - cab.h / 2) - (o.y + o.h / 2); return folga >= 0 && folga < 60 && Math.abs(o.y + o.h / 2 - cab.y) < 60; });
  assert.ok(penduradas.length >= 3, String(penduradas.length));
});

test('vão pequeno fica vazio, e sem prateleira (gaveta) também', () => {
  assert.deepEqual(D.interior(montado(dados(1196, 190))), []);
  assert.deepEqual(D.interior(montado(dados(140, 600, { frente: 'Porta basculante' }))), []);
  assert.deepEqual(D.interior(montado(dados(200, 600, { frente: 'Frente de gaveta' }))), []);
});

test('determinístico', () => {
  assert.deepStrictEqual(D.interior(montado(CASOS.giro)), D.interior(montado(CASOS.giro)));
});

const realista = (d, extra = {}) => Cena.montar(d, { realista: true, objetos: true, ...extra });
const deco = (c, re) => c.ambiente.filter(p => re.test(p.id));

test('sem realista a cena é a de sempre', () => {
  const c = Cena.montar(CASOS.giro, {});
  assert.equal(deco(c, /^deco-/).length, 0);
  assert.equal(c.vista.enquadra, undefined);
  assert.ok(c.armario.sala.largura < 4500);
});

test('realista: cômodo largo, rodapé, vaso, planta e quadro, e câmera no móvel', () => {
  const c = realista(CASOS.giro), sala = c.armario.sala;
  assert.ok(sala.largura >= 4500);
  for (const re of [/^deco-rodape-/, /^deco-vaso$/, /^deco-planta$/, /^deco-quadro/, /^deco-int-/]) assert.ok(deco(c, re).length, String(re));
  deco(c, /^deco-(vaso|planta|quadro)/).forEach(p => {
    assert.equal(p.oculta, false, p.id);
    assert.ok(!p.doArmario && Math.abs(p.x) + p.w / 2 <= sala.largura / 2, p.id);
  });
  assert.deepEqual(c.vista.enquadra, { w: sala.ext.esq + sala.ext.dir, h: sala.yMax - sala.yMin, p: sala.P });
  assert.equal(c.limites.centro.y, (sala.yMin + sala.yMax) / 2);
});

test('objetos desligados tiram só o que é de dentro', () => {
  const c = realista(CASOS.giro, { objetos: false });
  assert.equal(deco(c, /^deco-int-/).length, 0);
  assert.equal(deco(c, /^deco-vaso$/).length, 1);
});

test('os objetos acompanham o armário quando ele muda de parede', () => {
  const c = realista(CASOS.giro, { armario: { parede: 'esquerda', pos: 600, h: 0 } });
  const objetos = deco(c, /^deco-int-/);
  assert.ok(objetos.length && objetos.every(o => o.doArmario === true));
});

test('o que ficaria dentro do armário some, onde quer que ele vá', () => {
  const base = realista(CASOS.giro), vaso = deco(base, /^deco-vaso$/)[0];
  const emCima = realista(CASOS.giro, { armario: { parede: 'fundo', pos: vaso.x, h: 0 } });
  assert.equal(deco(emCima, /^deco-vaso$/)[0].oculta, true);
  assert.equal(deco(emCima, /^deco-planta$/)[0].oculta, true);
  assert.ok(deco(emCima, /^deco-rodape-/).every(p => !p.oculta));
  const Armario = require('../js/apresentacao_armario.js');
  for (const estado of [{ parede: 'direita', pos: 0, h: 0 }, { parede: 'esquerda', pos: 200, h: 0 }, { parede: 'fundo', pos: -1400, h: 700 }]) {
    const c = realista(CASOS.giro, { armario: estado }), { sala, t } = c.armario;
    deco(c, /^deco-(vaso|planta|quadro)/).filter(p => !p.oculta).forEach(p => {
      const l = Armario.paraLocal(t, [p.x, p.y, p.z]);
      assert.ok(!(l[0] > -sala.ext.esq && l[0] < sala.ext.dir && l[2] > -sala.P && l[2] < 0 && p.y > sala.yMin + c.armario.estado.h && p.y < sala.yMax + c.armario.estado.h), p.id);
    });
  }
});

test('o móvel ocupa cerca de dois terços da altura, e o largo cabe na largura', () => {
  const tanV = Math.tan(17.5 * Math.PI / 180);
  const a = D.distancia({ w: 432, h: 1300, p: 600 }, 35, 1.8);
  const fracao = 1300 / (2 * (a - 600) * tanV);
  assert.ok(fracao > 0.62 && fracao < 0.70, String(fracao));
  const b = D.distancia({ w: 2400, h: 2100, p: 600 }, 35, 0.8);
  assert.ok(2400 / (2 * (b - 600) * tanV * 0.8) < 0.85);
});

test('divisória e vão ignoram realista', () => {
  const c = Cena.montar(CASOS.correr, { realista: true, cenario: 'vao' });
  assert.equal(c.cenario, 'vao');
  assert.equal(deco(c, /^deco-/).length, 0);
  assert.equal(c.vista.enquadra, undefined);
});

const fs = require('node:fs');
const path = require('node:path');
const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');

test('preferências antigas ou inválidas: piso de madeira e objetos ligados', () => {
  for (const bruto of [null, undefined, {}, { pisoArmario: 'x', objetos: 'não' }]) {
    assert.deepEqual(D.preferencias(bruto), { pisoArmario: 'madeira', objetos: true });
  }
  assert.deepEqual(D.preferencias({ pisoArmario: 'liso', objetos: false }), { pisoArmario: 'liso', objetos: false });
  assert.equal(D.preferencias({ pisoArmario: 'porcelanato' }).pisoArmario, 'porcelanato');
});

test('acabamento do móvel: madeira com veios, branco e grafite em laca', () => {
  const R = require('../js/apresentacao_realismo.js');
  for (const i of [1, 2]) assert.equal(R.acabamentoMovel(i).veios, true, String(i));
  for (const i of [0, 3]) assert.ok(!R.acabamentoMovel(i).veios && R.acabamentoMovel(i).rugosidade < 0.5, String(i));
});

test('as páginas carregam a decoração antes da cena', () => {
  for (const pagina of ['orcamentos.html', 'ambientes.html']) {
    const h = ler(pagina);
    const pos = ['js/apresentacao_armario.js', 'js/apresentacao_decoracao.js', 'js/apresentacao_cena.js'].map(n => h.indexOf(`<script src="${n}`));
    assert.ok(pos[0] > 0 && pos[0] < pos[1] && pos[1] < pos[2], `${pagina} ${pos}`);
  }
});

test('a tela liga o realismo do Armário e oferece piso e objetos em Aparência', () => {
  const js = ler('js/apresentacao3d.js');
  assert.match(js, /escolhas\.realista = true/);
  for (const texto of ["'Objetos no armário'", "'Piso'", "'Madeira'", "'Porcelanato'", "'Liso'"]) assert.ok(js.includes(texto), texto);
  assert.match(js, /deco-rodape-esq/);
  assert.match(js, /realismo\.armario\(/);
  assert.match(js, /Decoracao\.distancia\(/);
  assert.doesNotMatch(ler('js/apresentacao_decoracao.js'), /fetch\(|XMLHttpRequest|innerHTML|localStorage|document\.|R\$|valor|preco|preço|desconto/i);
});

test('a planta é feita de folhas pequenas, não de uma bola só', () => {
  const folhas = deco(realista(CASOS.giro), /^deco-planta/);
  assert.ok(folhas.length >= 5, String(folhas.length));
  assert.ok(folhas.every(p => p.w <= 220 && p.d <= 220));
});

test('o quadro cabe no que a câmera mostra, em armário baixo ou alto', () => {
  for (const d of [dados(1000, 400), CASOS.giro, CASOS.correr, CASOS.basculante]) {
    const c = realista(d), q = deco(c, /^deco-quadro$/)[0], topoVisivel = c.limites.centro.y + 0.75 * c.vista.enquadra.h;
    assert.ok(q.y + q.h / 2 <= topoVisivel, `${q.y + q.h / 2} > ${topoVisivel}`);
    assert.ok(q.y - q.h / 2 > 300);
  }
});

test('móvel com veios contínuos (sem emendas de tábua) e, no Armário, sem vazio escuro atrás das paredes', () => {
  const real = ler('js/apresentacao_realismo.js');
  assert.match(real, /if \(movel\.veios\) veiosDeMovel\(m\);/);
  assert.match(ler('js/apresentacao3d.js'), /mundo\.background\.set\(v\.cena\.armario \?/);
});

test('a luz de janela acompanha o armário: vem sempre da frente e do mesmo lado dele', () => {
  const Armario = require('../js/apresentacao_armario.js');
  for (const parede of ['fundo', 'esquerda', 'direita']) {
    const { t } = realista(CASOS.giro, { armario: { parede, pos: 0, h: 0 } }).armario;
    const local = Armario.paraLocal({ ...t, x: 0, y: 0, z: 0 }, D.solDoArmario(t.angulo));
    [4800, 4200, 2600].forEach((v, i) => assert.ok(Math.abs(local[i] - v) < 0.5, `${parede} ${local}`));
  }
});

test('móvel baixo ganha folga em cima e embaixo, para as cotas não saírem do quadro', () => {
  const d = D.distancia({ w: 1036, h: 500, p: 350 }, 35, 1.9);
  assert.ok(500 / (2 * (d - 350) * Math.tan(17.5 * Math.PI / 180)) < 0.55);
});
