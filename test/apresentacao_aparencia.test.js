// O 3D da apresentação usando a biblioteca de acabamentos: contas na cena e ligações na tela.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Cena = require('../js/apresentacao_cena.js');
const Regras = require('../js/apresentacao_regras.js');
const { dados, correr } = require('./apoio/itensApresentacao.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const r = (lista, nome, tipo, extra) => ({ lista, nome, tipo, cor: null, brilho: null, transparencia: null, ...extra });
const biblioteca = () => ({
  aparencias: [r('acabamento', 'Pintura Sólida Alumínio', 'pintura-brilhante'), r('acabamento', 'Anodizado Preto', 'anodizado', { cor: '#111111' }),
    r('revestimento', 'Vidro Fumê', 'vidro-fume', { transparencia: 20 }), r('revestimento', 'MDF Carvalho', 'madeira', { cor: '#a57a4c' })],
  cores: [{ nome: 'Berlim', hex: '#c62b2b', listavel: true }, { nome: 'Branco', hex: '#ffffff', listavel: true }]
});
function item(extra = {}, base = dados()) {
  const d = { ...base, aparencias: biblioteca(), corPerfil: 'Berlim', acabPux: 'Anodizado Preto', corPux: '', ...extra };
  d.geo = { ...d.geo, acabamento: extra.acabamento ?? 'Pintura Sólida Alumínio', divH: 1, puxador: { tem: true, tipo: 'sobreposto', tamanho: 200 },
    folhas: d.geo.folhas.map(f => ({ ...f, posicoes: ['LATERAL DIREITA'] })) };
  return d;
}
const caixas = (cena, tipo) => cena.folhas.flatMap(f => f.caixas).filter(c => c.tipo === tipo);

test('perfil e divisor seguem o acabamento com a cor escolhida', () => {
  const c = Cena.montar(item(), {});
  const pecas = [...caixas(c, 'perfil'), ...caixas(c, 'divisor')];
  assert.ok(pecas.length >= 5);
  for (const p of pecas) assert.deepEqual([p.cor, p.metal, p.rugosidade, p.biblioteca], ['#c62b2b', 0.15, 0.22, true], p.id);
});

test('no correr com sistema os trilhos seguem o perfil', () => {
  const base = correr(2);
  base.correr = { comSistema: true, trilhos: [{ nome: 'Trilho superior', qtd: 1 }, { nome: 'Trilho inferior', qtd: 1 }] };
  const c = Cena.montar(item({}, base), {});
  const trilhos = c.ambiente.filter(p => p.papel === 'trilho');
  assert.ok(trilhos.length >= 1);
  for (const t of trilhos) assert.deepEqual([t.cor, t.biblioteca], ['#c62b2b', true]);
});

test('puxador e revestimento têm aparência própria; puxador sem escolha herda a do perfil', () => {
  const c = Cena.montar(item({ revestimento: 'Vidro Fumê', corRevestimento: '' }), {});
  const pux = caixas(c, 'puxador')[0], vidro = caixas(c, 'vidro')[0];
  assert.deepEqual([pux.cor, pux.metal, pux.biblioteca], ['#111111', 0.65, true]);
  assert.deepEqual([vidro.cor, vidro.opacidade, vidro.biblioteca], [Regras.aparencia('Vidro Fumê', '').cor, 0.8, true]);
  const herdado = caixas(Cena.montar(item({ acabPux: '', corPux: '' }), {}), 'puxador')[0];
  assert.deepEqual([herdado.cor, herdado.metal], ['#c62b2b', 0.15]);
  const mdf = caixas(Cena.montar(item({ revestimento: 'MDF Carvalho', corRevestimento: 'Cor que não existe' }), {}), 'vidro')[0];
  assert.deepEqual([mdf.cor, mdf.opacidade, mdf.madeira], ['#a57a4c', 1, true]);
});

test('sem biblioteca ou sem receita a cena é a de sempre', () => {
  const sem = item({ revestimento: 'Vidro Bronze' });
  delete sem.aparencias;
  const hoje = Cena.montar(sem, {});
  assert.deepEqual(Cena.montar({ ...sem, aparencias: null }, {}), hoje);
  assert.deepEqual(Cena.montar({ ...sem, aparencias: { aparencias: [], cores: [] } }, {}), hoje);
  const outros = item({ revestimento: 'Vidro Bronze', acabamento: 'Sem receita', acabPux: 'Sem receita' });
  assert.deepEqual(Cena.montar(outros, {}), Cena.montar({ ...outros, aparencias: undefined }, {}));
});

test('o espelho do cadastro reflete forte (não parece vidro fumê); o vidro comum segue como antes', () => {
  const R = require('../js/apresentacao_realismo.js');
  assert.equal(R.reflexoDoCadastro({ metalness: 1, roughness: 0.05 }, 0.6), 2.2);
  assert.equal(R.reflexoDoCadastro({ metalness: 0, roughness: 0.08 }, 0.6), 0.6);
  assert.equal(R.reflexoDoCadastro({ metalness: 0.9, roughness: 0.28 }, 0.8), 0.8);
  const real = ler('js/apresentacao_realismo.js');
  assert.equal(real.match(/reflexoDoCadastro\(m, 0\.[68]\)/g).length, 2);
});

test('a tela pede a biblioteca sem travar o 3D e envia as escolhas de cor', () => {
  const h = ler('orcamentos.html');
  assert.match(h, /fetchAutenticado\(`\$\{API_BASE\}\/aparencias`\)[^]{0,200}?catch[^]{0,200}?return null/);
  for (const t of ["corPerfil: val('f-cor')", "acabPux: val('f-acab-pux')", "corPux: val('f-cor-pux')"]) assert.ok(h.includes(t), t);
  for (const pagina of ['orcamentos.html', 'ambientes.html']) {
    const p = ler(pagina), a = p.indexOf('<script src="calculo/aparencia.js'), b = p.indexOf('<script src="js/apresentacao_cena.js');
    assert.ok(a > 0 && a < b, pagina);
  }
});

test('o desenho obedece ao material, o realismo não o substitui e sem realismo o metal é contido', () => {
  const d3 = ler('js/desenho3d.js');
  for (const t of ['num(cx.rugosidade, 0.55)', 'num(cx.metal, 0.45)', 'userData.biblioteca', 'userData.madeira']) assert.ok(d3.includes(t), t);
  const real = ler('js/apresentacao_realismo.js');
  assert.match(real, /userData\.biblioteca/);
  assert.match(real, /userData\.madeira/);
  const tela = ler('js/apresentacao3d.js');
  assert.ok(tela.includes('Math.min(c.metal, 0.3)'));
});

test('o reflexo do vidro pelo nome vale no realismo e, sem ele, o metal é contido para não ficar preto', () => {
  assert.ok(ler('js/desenho3d.js').includes('userData.reflexo = cx.reflexo'));
  assert.ok(ler('js/apresentacao_realismo.js').includes('m.envMapIntensity = o.userData.reflexo'));
  assert.ok(ler('js/apresentacao3d.js').includes('(c.biblioteca || c.reflexo !== undefined)'));
});
