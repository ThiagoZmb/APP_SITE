// Apresentação 3D: montagem pura da cena (folhas, poses, ambiente).
const test = require('node:test');
const assert = require('node:assert');
const C = require('../apresentacao_cena.js');

const folha = (extra = {}) => ({ largura: 800, posicoes: [], puxadorTotal: false, ladoFuro: '', ...extra });
const dados = (extra = {}) => ({
  frente: 'Porta de giro', qtd: 1, pares: false,
  geo: { correr: false, altura: 2100, largura: 800, folhas: [folha()], gap: 0, sobraVao: 0, divH: 0, divV: 0,
    puxador: { tem: false, tipo: 'sobreposto', tamanho: 0 }, furos: { lista: [], referenciaInvertida: false }, trilhoSup: null, trilhoInf: null },
  lados: ['Esquerda'], vao: { altura: 2100, largura: 800 }, correr: { comSistema: false, trilhos: [] },
  revestimento: '', corRevestimento: '', ...extra
});
const comFolhas = (n, extra = {}) => {
  const d = dados(extra);
  d.qtd = n; d.geo.folhas = Array.from({ length: n }, () => folha()); if (!extra.lados) d.lados = Array(n).fill('Esquerda');
  return d;
};
const correr = (n, trilhos, extra = {}) => {
  const d = comFolhas(n, { frente: 'Porta de Correr', ...extra });
  d.geo.correr = true; d.vao = { altura: 2133, largura: 800 * n - 30 * (n - 1) };
  d.correr = { comSistema: true, trilhos };
  return d;
};
const perto = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
// ponto da folha em coordenadas do mundo: dx a partir do centro, dy a partir da base
const ponto = (f, dx, dy) => [f.origem[0] + dx, f.origem[1] + dy, f.origem[2]];
const aberta = (c, p) => C.aplicarPose(p, C.poses(c, c.folhas.map(() => 1))[0]);

test('sem altura ou largura não monta', () => {
  const d = dados(); d.geo = null;
  const r = C.montar(d, {});
  assert.equal(r.ok, false); assert.equal(r.motivo, 'Informe a altura e a largura para ver o 3D.');
});

test('giro: dobradiça esquerda e direita abrem para a frente, com a dobradiça parada', () => {
  for (const [lado, sinal] of [['Esquerda', 1], ['Direita', -1]]) {
    const c = C.montar(dados({ lados: [lado] }), {});
    const f = c.folhas[0];
    const livre = aberta(c, ponto(f, sinal * 400, 1000));
    assert.ok(livre[2] > 700, `${lado} z=${livre[2]}`);
    const eixo = ponto(f, -sinal * 400, 1000); eixo[2] += f.espessura / 2;
    const e = aberta(c, eixo); perto(e[0], eixo[0]); perto(e[2], eixo[2]);
  }
});

test('basculante: em cima sobe e vem à frente; embaixo desce e vem à frente', () => {
  const base = { frente: 'Porta basculante' };
  const t = C.montar(dados({ ...base, lados: ['Topo'] }), {});
  const bordaBaixo = aberta(t, ponto(t.folhas[0], 0, 0));
  assert.ok(bordaBaixo[1] > t.folhas[0].origem[1] + 2000 && bordaBaixo[2] > 2000);
  const b = C.montar(dados({ ...base, lados: ['Base'] }), {});
  const bordaCima = aberta(b, ponto(b.folhas[0], 0, 2100));
  assert.ok(bordaCima[1] < b.folhas[0].origem[1] + 100 && bordaCima[2] > 2000);
});

test('giro com Qtd 4 sem par desenha uma folha', () => {
  const c = C.montar(comFolhas(4), {});
  assert.equal(c.folhas.length, 1); assert.equal(c.folhasEscolhiveis, 1);
  const dif = C.montar(comFolhas(2, { lados: ['Esquerda', 'Direita'] }), { folha: 1 });
  assert.equal(dif.folhasEscolhiveis, 2); assert.equal(dif.folhas[0].mov.lado, 'Direita');
});

test('par: duas folhas no armário, sempre com dobradiças para fora', () => {
  for (const lados of [['Direita', 'Esquerda'], ['Esquerda', 'Esquerda'], ['Esquerda', 'Direita']]) {
    const c = C.montar(comFolhas(2, { pares: true, lados }), { cenario: 'divisoria' });
    assert.equal(c.cenario, 'armario'); assert.deepEqual(c.cenarios, ['armario']);
    assert.equal(c.folhas.length, 2);
    assert.ok(c.folhas[0].origem[0] < c.folhas[1].origem[0]);
    assert.deepEqual(c.folhas.map(f => f.mov.lado), ['Esquerda', 'Direita']);
  }
});

test('inverter lado troca a dobradiça e espelha o puxador', () => {
  const d = dados(); d.geo.puxador = { tem: true, tipo: 'sobreposto', tamanho: 300 };
  d.geo.folhas = [folha({ posicoes: ['LATERAL DIREITA CENTRO'] })];
  const px = c => c.folhas[0].caixas.find(x => x.tipo === 'puxador').x;
  assert.ok(px(C.montar(d, {})) > 0);
  const inv = C.montar(d, { invertido: true });
  assert.ok(px(inv) < 0); assert.equal(inv.folhas[0].mov.lado, 'Direita');
});

test('gaveta sai 400 mm para a frente, levando a caixa', () => {
  const d = dados({ frente: 'Frente de gaveta' }); d.geo.altura = 250; d.geo.largura = 600; d.geo.folhas = [folha({ largura: 600 })];
  const c = C.montar(d, {});
  assert.deepEqual(C.poses(c, [1])[0], { tipo: 'deslizar', dx: 0, dy: 0, dz: 400 });
  assert.ok(c.folhas[0].caixas.filter(x => x.papel === 'movel').length >= 4);
});

test('correr: 12 folhas na cena; abertura padrão e escolhida', () => {
  const c = C.montar(correr(12, [{ nome: 'Trilho superior Perfect', qtd: 12, classe: 'Trilho superior' }]), {});
  assert.equal(c.folhas.length, 12); assert.equal(c.abertura, 'recolher-esq');
  const d = C.montar(correr(2, [{ nome: 'Trilho Duplo 1055', qtd: 1, classe: 'Trilho superior' }]), { abertura: 'recolher-dir' });
  assert.equal(d.abertura, 'recolher-dir');
  assert.ok(C.poses(d, [1, 1])[0].dx > 700);
  assert.notEqual(d.folhas[0].origem[2], d.folhas[1].origem[2]);
});

test('correr com 1 folha: inverter troca o lado', () => {
  const t = [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }];
  assert.equal(C.montar(correr(1, t), {}).abertura, 'fora-esq');
  assert.equal(C.montar(correr(1, t), { invertido: true }).abertura, 'fora-dir');
});

test('correr com 3 folhas num trilho: sem movimento e com aviso', () => {
  const c = C.montar(correr(3, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }]), {});
  assert.deepEqual(c.aberturas, []);
  assert.deepEqual(c.avisos, ['Com estas portas num único trilho não há movimento possível.']);
  assert.ok(C.poses(c, [1, 1, 1]).every(p => p.dx === 0));
});

test('parede e móvel crescem com a porta', () => {
  const alto = dados(); alto.geo.altura = 3200; alto.vao.altura = 3200;
  for (const cenario of ['armario', 'divisoria', 'vao']) {
    const c = C.montar(alto, { cenario });
    c.ambiente.filter(x => x.papel === 'parede').forEach(x => assert.ok(x.y + x.h / 2 >= 3500, `${cenario} ${x.id}`));
  }
  const bas = dados({ frente: 'Porta basculante', lados: ['Topo'] }); bas.geo.altura = 900;
  const c = C.montar(bas, {});
  const parede = Math.max(...c.ambiente.filter(x => x.papel === 'parede').map(x => x.y + x.h / 2));
  assert.ok(parede >= 2650);
  assert.ok(c.ambiente.filter(x => x.papel === 'movel').every(x => x.y + x.h / 2 < parede));
});

test('vidro recebe a aparência do revestimento', () => {
  const v = C.montar(dados({ revestimento: 'Espelho Prata' }), {}).folhas[0].caixas.find(x => x.tipo === 'vidro');
  assert.equal(v.cor, '#c9d1d8'); assert.equal(v.opacidade, 1);
});

test('montar não altera os dados', () => {
  const d = comFolhas(2, { pares: true, lados: ['Direita', 'Direita'] });
  d.geo.folhas[0].posicoes = ['LATERAL DIREITA CENTRO'];
  const copia = structuredClone(d);
  C.montar(d, { invertido: true });
  assert.deepStrictEqual(d, copia);
});

test('o trilho fica sobre as raias das folhas, também quando elas correm por fora', () => {
  const casos = [
    C.montar(correr(2, [{ nome: 'Trilho Duplo 1055', qtd: 1, classe: 'Trilho superior' }]), {}),
    C.montar(correr(1, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }]), {}),
    C.montar(correr(1, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }]), { cenario: 'vao' })
  ];
  for (const c of casos) {
    const t = c.ambiente.find(x => x.id === 'trilho-sup');
    c.folhas.forEach(f => assert.ok(Math.abs(f.origem[2] - t.z) <= t.d / 2, `folha z=${f.origem[2]} trilho z=${t.z} d=${t.d}`));
  }
});

test('vista inicial: o aéreo basculante é visto de baixo; os demais, um pouco de cima', () => {
  assert.ok(C.montar(dados({ frente: 'Porta basculante', lados: ['Topo'] }), {}).vista.el < 0);
  assert.ok(C.montar(dados(), {}).vista.el > 0);
});

test('espelho não fica preto: sem mapa de ambiente o metal precisa ser baixo', () => {
  const v = C.montar(dados({ revestimento: 'Espelho Prata' }), {}).folhas[0].caixas.find(x => x.tipo === 'vidro');
  assert.ok(v.metal <= 0.35, String(v.metal));
});
