const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { juntarBancos } = require('../calculo/fluxo_bancos');

const CADASTRADOS = ['Banco do Brasil', 'BANESTES', 'Itaú Consignado', 'Santander', 'Bradesco BBI', 'Inter', 'Xp',
  'Caixa Econômica Federal', 'Caixa da empresa', 'Cooperativo Sicredi', 'Stone Instituição de Pagamento S.A.'];

test('banco cadastrado sem movimento aparece (Stone e Bradesco BBI, o bug)', () => {
  const movimentos = ['Banco do Brasil', 'BANESTES', 'Itaú Consignado', 'Santander', 'Inter', 'Xp',
    'Caixa Econômica Federal', 'Caixa da empresa', 'Cooperativo Sicredi'];
  const lista = juntarBancos(CADASTRADOS, movimentos);
  assert.ok(lista.includes('Stone Instituição de Pagamento S.A.'));
  assert.ok(lista.includes('Bradesco BBI'));
  assert.equal(lista.length, 11);
});

test('valores que só existem nos movimentos continuam aparecendo (movimentos antigos)', () => {
  const lista = juntarBancos(CADASTRADOS, ['Banco Antigo Extinto', 'Xp Investimentos S.A']);
  assert.ok(lista.includes('Banco Antigo Extinto'));
  assert.ok(lista.includes('Xp Investimentos S.A'));
  assert.ok(lista.includes('Xp'));
});

test('sem duplicar quando o mesmo nome vem do cadastro e dos movimentos, ignorando caixa e espaços', () => {
  const lista = juntarBancos(['Inter', 'Santander'], ['inter ', ' SANTANDER', 'Inter']);
  assert.deepEqual(lista, ['Inter', 'Santander']);
});

test('entradas vazias, nulas ou só com espaço são descartadas; sem cadastro a lista vem dos movimentos', () => {
  assert.deepEqual(juntarBancos(null, ['', '   ', null, 'Caixa da empresa']), ['Caixa da empresa']);
  assert.deepEqual(juntarBancos(undefined, undefined), []);
});

test('ordem alfabética em português', () => {
  assert.deepEqual(juntarBancos(['Xp', 'Inter', 'Édson'], ['Bradesco']), ['Bradesco', 'Édson', 'Inter', 'Xp']);
});

test('o servidor junta o cadastro com os movimentos em /fluxo/opcoes e não some com o combo se o cadastro falhar', () => {
  const idx = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
  const rota = idx.slice(idx.indexOf("registro.rota('get', '/fluxo/opcoes'"), idx.indexOf("// Árvore de categorias"));
  assert.match(rota, /juntarBancos\(cadastrados, bancosMovimentos\)/);
  assert.match(rota, /\.catch\(err => \{ console\.error\('Erro \/fluxo\/opcoes \(cadastro de bancos\):'/);
  assert.match(rota, /FROM \$\{TABELA_BANCOS_CADASTRO\}/);
});
