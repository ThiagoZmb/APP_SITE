// Produto pronto no PDF: só a frase no pedido/orçamento; componentes (sem preço) na Guia de Produção.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pdf = require('../pdf/ped_orc');
const { criarPoolFalso } = require('./apoio/poolFalso');
const { carregarCorpoPedOrc } = require('../pdf/carregar_ped_orc');

const COMP = [
  { id: 'perfil', nome: 'Perfil do quadro', produto: 'Perfil Espelho', acabamento: 'Anodizado', cor: 'Preto', quantidade: 1, comprimento: 2800, largura: 0, espessura: 0, valor: 184.8 },
  { id: 'espelho', nome: 'Espelho', produto: 'Espelho 4mm', acabamento: '', cor: '', quantidade: 1, comprimento: 780, largura: 580, espessura: 4, valor: 108.58 },
  { id: 'touch', nome: 'Touch', produto: 'Touch', quantidade: 1, removido: true, valor: null },
  { id: 'x1', nome: 'Touch', produto: 'Touch', quantidade: 1, acrescentado: true, valor: 54 }];
const FRASE = 'Espelho iluminado 800 x 600 mm com LED 3000K e fonte 24V';
const textos = L => L.map(l => l.texto);

test('pedido/orçamento: só a frase', () => {
  assert.deepEqual(textos(pdf.descricaoItem('Produto pronto', { descricao: FRASE, pp: { componentes: COMP }, producao: false })), [FRASE]);
});

test('Guia de Produção: componentes com medidas, sem removidos e sem preço', () => {
  const t = textos(pdf.descricaoItem('Produto pronto', { descricao: FRASE, pp: { componentes: COMP }, producao: true }));
  assert.ok(t.includes('Componentes (por produto):'));
  assert.ok(t.includes('1 - Perfil do quadro: Perfil Espelho Anodizado | Cor: Preto | 2800 mm'));
  assert.ok(t.includes('1 - Espelho: Espelho 4mm | 780 x 580 x 4 mm'));
  assert.ok(t.includes('1 - Touch: Touch (acrescentado)'));
  assert.equal(t.filter(x => /Touch/.test(x)).length, 1);
  assert.doesNotMatch(t.join('|'), /R\$|184|108,58|54,00/);
});

function desenhar(dados, opcoes) {
  const doc = pdf.novoDocumento({ bufferPages: true });
  doc.on('data', () => {});
  const t = pdf.desenharPedOrc(doc, dados, opcoes);
  doc.end();
  return t;
}
const base = (ppDados) => ({
  tipo: 'Pedido', numero: 1, cab: { RAZAO_SOCIAL: 'CLI', CLIENTE_FINAL: 'F', DATA: '2026-10-05', OBS_GERAL: '' },
  itens: [{ ITEM: 1, TIPO_PRODUTO: 'Produto pronto', DESCRICAO: FRASE, QTD: 2 }],
  v4: [], complementos: [], serralheria: [], compSerralheria: [], furos: [], desenhos: {},
  pp: [{ ITEM: 1, DADOS: ppDados }]
});

test('desenharPedOrc liga a linha da lista à fotografia pelo ITEM; DADOS ilegível não derruba', () => {
  const ok = JSON.stringify({ componentes: COMP });
  const g = desenhar(base(ok), { producao: true }).join('|');
  assert.match(g, /Componentes \(por produto\):/);
  assert.match(g, /Perfil do quadro/);
  const ruim = desenhar(base('{x'), { producao: true }).join('|');
  assert.match(ruim, /Espelho iluminado/);
  assert.doesNotMatch(ruim, /Componentes/);
  const cli = desenhar(base(ok), { producao: false }).join('|');
  assert.match(cli, /Espelho iluminado/);
  assert.doesNotMatch(cli, /Perfil do quadro|Componentes|Touch/);
});

test('carregarCorpoPedOrc: só a Guia lê web_pp_itens; cliente/portal não, mesmo com a leitura falhando', async () => {
  const p = criarPoolFalso([[/FROM web_pp_itens/, [{ ITEM: 1, DADOS: '{}' }]]]);
  const g = await carregarCorpoPedOrc(p, { numero: '1', tipo: 'Pedido', cab: {}, producao: true });
  assert.deepEqual(g.pp, [{ ITEM: 1, DADOS: '{}' }]);
  assert.deepEqual(p.chamadas.find(c => /FROM web_pp_itens/.test(c.sql)).params, ['1', 'Pedido']);
  const p2 = criarPoolFalso([]);
  const orig = p2.execute;
  p2.execute = async (sql, params) => { if (/web_pp_itens/.test(sql)) throw new Error('sem tabela'); return orig(sql, params); };
  const c = await carregarCorpoPedOrc(p2, { numero: '1', tipo: 'Pedido', cab: {}, producao: false });
  assert.deepEqual(c.pp, []);
  assert.ok(!p2.chamadas.some(x => /web_pp_itens/.test(x.sql)));
});

test('medida infinita ou inválida não sai no PDF', () => {
  const t = textos(pdf.descricaoItem('Produto pronto', { descricao: FRASE, producao: true,
    pp: { componentes: [{ nome: 'A', produto: 'B', quantidade: 1, comprimento: 1e999, largura: 'x', espessura: 4 }] } })).join('|');
  assert.ok(t.includes('1 - A: B | 4 mm'));
  assert.doesNotMatch(t, /Infinity|NaN/);
});

test('/dados_pdf lê pp do corpo e o passa a desenharPedOrc', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
  assert.match(src, /const \{[^}]*\bpp\b[^}]*\} = await carregarCorpoPedOrc\(pool, \{ numero, tipo, cab, producao \}\)/);
  assert.match(src, /pdfPedOrc\.desenharPedOrc\(doc, \{[^]*?medicao, desenhos, pp\s*\}, \{ verValores, producao \}\)/);
});
