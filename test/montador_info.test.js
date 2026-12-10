// Montador de móveis: informações da peça, resumo do móvel e linha de status (calculo/movel_info.js).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const I = require('../calculo/movel_info.js');

const novo = (modelo = 'caixote', altura = 1200, largura = 800) => M.novo({ altura, largura, profundidade: 450, modelo }).movel;
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const portas = () => { let m = novo(); for (let i = 0; i < 2; i++) m = F.adicionar(m, 'porta', 400, 600).movel; return m; };

test('lateral: medidas, distâncias aos limites, área, volume, perímetro e fita da borda da frente', () => {
  const i = I.peca(novo(), 1);
  assert.deepEqual([i.nome, i.altura, i.largura, i.profundidade, i.espessura], ['Lateral nº 1', 1200, 18, 450, 18]);
  assert.deepEqual(i.limites, { esquerda: 0, direita: 782, piso: 0, topo: 0, frente: 0, fundo: 0 });
  perto(i.areaChapa, 0.54); perto(i.areaFrente, 0.0216); perto(i.volume, 0.00972); perto(i.perimetro, 3.3); perto(i.fita, 1.2);
});
test('tampo usa largura × profundidade; fundo não tem fita e fica longe da frente', () => {
  const t = I.peca(novo(), 3);
  perto(t.areaChapa, 0.764 * 0.45); perto(t.fita, 0.764);
  assert.deepEqual([t.limites.esquerda, t.limites.piso, t.limites.topo], [18, 1182, 0]);
  const f = I.peca(novo(), 5);
  perto(f.areaChapa, 0.764 * 1.164);
  assert.deepEqual([f.fita, f.limites.frente, f.limites.fundo], [null, 441, 0]);
});
test('divisão de frentes e rodapé não são chapa; tamponamento é, com fita na borda da frente', () => {
  const d = M.inserir(novo(), 'divisaoH', 400, 600);
  const i = I.peca(d.movel, d.id);
  assert.deepEqual([i.espessura, i.areaChapa, i.volume, i.fita], [null, null, null, null]);
  const r = I.peca({ ...novo(), rodape: { altura: 100, recuo: 50 } }, 'rodape');
  assert.deepEqual([r.nome, r.altura, r.largura, r.profundidade, r.areaChapa, r.limites.piso], ['Rodapé', 100, 800, 400, null, -100]);
  const t = I.peca(novo('tamponado', 700, 1000), 'tamp-cima');
  assert.deepEqual([t.nome, t.espessura], ['Tamponamento em cima', 18]);
  perto(t.fita, t.largura / 1000);
  assert.equal(I.peca(novo(), 999), null);
});
test('porta: área, tipo, dobradiça e sobreposição ou folga em cada borda', () => {
  const m = portas(), i = I.peca(m, m.frentes[0].id);
  assert.deepEqual([i.tipo, i.nome, i.altura, i.largura, i.dobradica, i.ferragem, i.espessura], ['frente', `Porta de giro nº ${m.frentes[0].id}`, 1190, 394, 'esquerda', 'Reta (baixa)', null]);
  perto(i.areaFrente, 1.19 * 0.394);
  assert.deepEqual(i.limites, { esquerda: 5, direita: 401, piso: 5, topo: 5 });
  assert.deepEqual(i.bordas.map(b => [b.lado, b.texto]), [['Cima', 'cobre 13 mm'], ['Baixo', 'cobre 13 mm'], ['Esquerda', 'cobre 13 mm'], ['Direita', 'junto de outra frente (folga 2 mm)']]);
  const e = I.peca({ ...m, ferragem: { tipo: 'superCurva' } }, m.frentes[0].id);
  assert.equal(e.bordas[0].texto, 'folga de 2 mm até o vão');
});
test('porta com erro: sem medida, com o motivo', () => {
  const m = portas(); m.frentes[0].fixo = 5000;
  const i = I.peca(m, m.frentes[0].id);
  assert.deepEqual([i.altura, i.largura, i.areaFrente], [null, null, null]);
  assert.ok(i.erro);
});
test('resumo: peças por tipo, m² por espessura, fita e portas', () => {
  const r = I.resumo(portas());
  assert.deepEqual(r.pecas, [['Lateral', 2], ['Tampo', 1], ['Base', 1], ['Fundo', 1]]);
  assert.deepEqual(r.mdf.map(x => x.espessura), [9, 18]);
  perto(r.mdf[0].area, 0.764 * 1.164); perto(r.mdf[1].area, 2 * 0.54 + 2 * 0.764 * 0.45);
  perto(r.fita, 2 * 1.2 + 2 * 0.764);
  assert.deepEqual([r.portas, r.frentes, r.comErro], [2, [['Porta de giro', 2]], 0]);
  const t = I.resumo(novo('tamponado', 700, 1000));
  assert.ok(t.pecas.some(p => p[0] === 'Tamponamento' && p[1] === 4));
});
test('textos: número em pt-BR e linha de status com altura antes da largura', () => {
  assert.deepEqual([I.m2(0.54), I.m3(0.00972), I.metros(3.3)], ['0,540 m²', '0,0097 m³', '3,30 m']);
  assert.equal(I.status(novo(), 1), 'Selecionado: Lateral nº 1 (H= 1200 x L= 18 x P= 450 mm)');
  const m = portas();
  assert.equal(I.status(m, m.frentes[0].id), `Selecionado: Porta de giro nº ${m.frentes[0].id} (H= 1190 x L= 394 mm)`);
  assert.equal(I.status(m, null), 'Nada selecionado · móvel H= 1200 x L= 800 x P= 450 mm');
});
test('sem dinheiro e sem peso', () => {
  const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'calculo', 'movel_info.js'), 'utf8');
  assert.doesNotMatch(fonte, /R\$|valor_|pre[çc]o|kg\b/i);
});

test('informações mostram o corte 45° na ponta de cada peça', () => {
  const inicial = novo('tamponado');
  const resultado = M.encaixar(inicial, 'tamp-cima|tamp-esquerdo|x', { tipo: '45' });
  assert.equal(resultado.ok, true, resultado.erro);
  assert.deepEqual(I.peca(resultado.movel, 'tamp-esquerdo').cortes, ['Corte 45° em cima']);
  assert.deepEqual(I.peca(resultado.movel, 'tamp-cima').cortes, ['Corte 45° à esquerda']);
  assert.equal(I.peca(inicial, 'tamp-cima').cortes, undefined);
});

test('informações listam as medidas das duas partes da divisória atravessada', () => {
  const divisoria = M.inserir(novo(), 'divisoria', 400, 600);
  const prateleira = M.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encontro = M.encontros(prateleira.movel).find(e => e.a === divisoria.id && e.b === prateleira.id);
  const editado = M.encaixar(prateleira.movel, encontro.chave, { tipo: 'b', folga: 2 });
  assert.equal(editado.ok, true, editado.erro);
  const info = I.peca(editado.movel, divisoria.id);
  assert.deepEqual([info.altura, info.largura, info.profundidade], [1164, 18, 441]);
  assert.deepEqual([info.limites.piso, info.limites.topo], [18, 18]);
  perto(info.areaFrente, 1142 * 18 / 1e6);
  perto(info.areaChapa, 1142 * 441 / 1e6);
  perto(info.volume, 1142 * 18 * 441 / 1e9);
  perto(info.perimetro, 2 * (1142 + 2 * 441) / 1000);
  perto(info.fita, 1142 / 1000);
  assert.deepEqual(info.partes, [
    { altura: 571, largura: 18, profundidade: 441 },
    { altura: 571, largura: 18, profundidade: 441 }
  ]);
  assert.equal(I.peca(divisoria.movel, divisoria.id).partes, undefined);
  const resumo = I.resumo(editado.movel);
  assert.deepEqual(resumo.pecas.find(([nome]) => nome === 'Divisória'), ['Divisória', 2]);
  const semPrateleira = I.resumo(divisoria.movel);
  assert.deepEqual(semPrateleira.pecas.find(([nome]) => nome === 'Divisória'), ['Divisória', 1]);
});
