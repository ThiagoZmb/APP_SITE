// PDF, Guia e portal imprimem a distância do puxador em posição livre; sem distância a linha é a de sempre.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { criarPoolFalso } = require('./apoio/poolFalso');
const pdf = require('../pdf/ped_orc');
const { carregarCorpoPedOrc } = require('../pdf/carregar_ped_orc');

const folha = (posicao, extra = {}) => ({ ITEM_PEDIDO: 1, ALTURA: 1000, LARGURA: 400, PERFIL: 'P', ACABAMENTO_PERFIL: 'A', COR_PERFIL: '', REVESTIMENTO: '',
  PUXADOR: 'X', ACABAMENTO_PUXADOR: 'A', COR_PUXADOR: '', QTD_PUXADOR: 1, POSICAO_PUXADOR: posicao, TAM_PUXADOR: 200, QTD: 1, ...extra });
const posicoes = (tipo, v4, distancias) => pdf.descricaoItem(tipo, { v4, distancias }).map(l => l.texto).filter(t => t.startsWith('Posição:'));

test('giro com distância: lateral conta do topo, topo/base da esquerda', () => {
  assert.deepEqual(posicoes('Porta de giro', [folha('Lateral Direita Superior')], [[250]]),
    ['Posição: Lateral Direita Superior, a 250 mm do topo   |   Tamanho: 200 mm']);
  assert.deepEqual(posicoes('Porta basculante', [folha('Base Centro')], [[90]]),
    ['Posição: Base Centro, a 90 mm da esquerda   |   Tamanho: 200 mm']);
});

test('sem distância o texto é o de sempre, byte a byte', () => {
  const v4 = [folha('Lateral Direita Superior, Lateral Esquerda Centro')];
  const hoje = pdf.descricaoItem('Porta de giro', { v4 });
  assert.deepEqual(pdf.descricaoItem('Porta de giro', { v4, distancias: null }), hoje);
  assert.deepEqual(pdf.descricaoItem('Porta de giro', { v4, distancias: [[null, null]] }), hoje);
});

test('correr: cada linha imprime a sua distância; folhas da mesma linha repetem a dela', () => {
  const v4 = [folha('Lateral Direita Superior', { QTD: 2 }), folha('Lateral Direita Superior'), folha('Lateral Direita Superior, Lateral Esquerda Superior')];
  assert.deepEqual(posicoes('Porta de correr', v4, [[250], [null], [null, 60]]), [
    'Posição: Lateral Direita Superior, a 250 mm do topo', 'Posição: Lateral Direita Superior, a 250 mm do topo', 'Posição: Lateral Direita Superior',
    'Posição: Lateral Direita Superior + Lateral Esquerda Superior, a 60 mm do topo']);
});

const documento = dist => ({ tipo: 'Pedido', numero: 1, cab: { RAZAO_SOCIAL: 'C', SUB_TOTAL: 0, TOTAL: 0, DESCONTO: 0 },
  itens: [{ id: 51, ITEM: 1, QTD: 1, TIPO_PRODUTO: 'Porta de giro', UNITARIO: 0, TOTAL: 0 }], v4: [folha('Lateral Direita Superior', { ITEM: 1 })],
  complementos: [], serralheria: [], compSerralheria: [], furos: [], medicao: '', desenhos: {}, dist });
const desenhar = dados => { const doc = pdf.novoDocumento(); const t = pdf.desenharPedOrc(doc, dados, { verValores: false, producao: false }); doc.end(); return t.join('\n'); };

test('o PDF usa a linha gravada do item e ignora a de outra gravação', () => {
  const linha = id => [{ ITEM: 1, DADOS: JSON.stringify({ linha: id, linhas: [[250]] }) }];
  assert.match(desenhar(documento(linha(51))), /a 250 mm do topo/);
  assert.doesNotMatch(desenhar(documento(linha(7))), /do topo/);
  assert.doesNotMatch(desenhar(documento(undefined)), /do topo/);
});

test('carregar o corpo traz a distância; falha na tabela não derruba o PDF', async () => {
  const regras = [[/FROM web_puxador_posicao/, [{ ITEM: 1, DADOS: '{}' }]], [/./, []]];
  const bom = await carregarCorpoPedOrc(criarPoolFalso(regras), { numero: '1', tipo: 'Pedido', cab: {}, producao: false });
  assert.equal(bom.dist.length, 1);
  const p = criarPoolFalso(regras), orig = p.execute;
  p.execute = async (sql, params) => { if (/web_puxador_posicao/.test(sql)) throw new Error('sem tabela'); return orig(sql, params); };
  assert.deepEqual((await carregarCorpoPedOrc(p, { numero: '1', tipo: 'Pedido', cab: {}, producao: false })).dist, []);
});

test('/dados_pdf e o portal repassam a distância ao desenho', () => {
  const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(ler('index.js'), /desenharPedOrc\(doc, \{[^]*?\bdist, medicao, desenhos, pp\s*\}/);
  assert.match(ler('rotas/portal_documentos.js'), /dist: corpo\.dist/);
});
