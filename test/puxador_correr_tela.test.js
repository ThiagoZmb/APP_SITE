// Porta de correr em orcamentos.html: fantasmas do puxador somem quando todas as folhas têm puxador e o tamanho
// padrão (150 mm) entra no campo. As funções são tiradas do próprio HTML e rodadas com um DOM de mentira.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8').replace(/\r\n/g, '\n');
function funcao(nome) {
  const m = html.match(new RegExp(`\\n        function ${nome}\\([^\\n]*?(\\}\\n|\\n[\\s\\S]*?\\n        \\}\\n)`));
  assert.ok(m, `função ${nome} em orcamentos.html`);
  return m[0];
}

function tela({ frente = 'Porta de Correr', tipo = 'Sobreposto', folhas = 2, tamanho = '0', altura = '2500' } = {}) {
  const campos = { 'f-tamanho-pux': { value: tamanho, readOnly: false } };
  const ctx = {
    campos, avisos: [], visual: [],
    document: { getElementById: id => campos[id] || null },
    val: id => id === 'f-puxador' ? '2015' : id === 'f-altura' ? altura : id === 'f-largura' ? '2000' : String(campos[id]?.value ?? ''),
    alert: t => ctx.avisos.push(t)
  };
  vm.createContext(ctx);
  vm.runInContext(`
    let frenteAtual = ${JSON.stringify(frente)}, tipoPuxadorAtual = ${JSON.stringify(tipo)}, isCarregandoEdicao = false;
    let modoPuxador = false, posicoesFolhas = Array(${folhas}).fill(''), distanciasPux = [];
    const PUX_TAM_PADRAO = 150, PUX_TAM_MIN = 80, PUX_EMBUTIDO_MAX = 400;
    const listaPos = p => String(p || '').split(',').map(s => s.trim()).filter(Boolean);
    const ehCorrer = () => frenteAtual === 'Porta de Correr', ehBasculante = () => false;
    const temPuxador = () => true, todaExtensao = () => false;
    const nativoTotal = () => tipoPuxadorAtual === 'Total', nativoEmbutido = () => tipoPuxadorAtual === 'Embutido';
    const garantirFolhas = () => {}, aposMudarPosicao = () => {}, sincronizarFurosComMemoria = () => {};
    const aplicarRegrasPuxador = () => atualizarTravaTamanhoPuxador(), calcularPrecoAutomatico = () => {}, desenharVisualizacao = () => {};
    const atualizarVisualModoPux = () => visual.push(modoPuxador);
    ${['referenciaTamanhoPux', 'atualizarTravaTamanhoPuxador', 'alternarPuxadorCorrer', 'definirModoPuxador'].map(funcao).join('\n')}
  `, ctx);
  ctx.roda = codigo => vm.runInContext(codigo, ctx);
  return ctx;
}

test('correr: o campo vazio recebe o tamanho padrão de 150 mm (sobreposto)', () => {
  const t = tela();
  t.roda('atualizarTravaTamanhoPuxador()');
  assert.equal(t.campos['f-tamanho-pux'].value, 150);
});

test('correr: valor digitado é mantido; abaixo do mínimo sobe para 80; embutido continua sem tamanho', () => {
  const a = tela({ tamanho: '600' }); a.roda('atualizarTravaTamanhoPuxador()');
  assert.equal(String(a.campos['f-tamanho-pux'].value), '600');
  const b = tela({ tamanho: '50' }); b.roda('atualizarTravaTamanhoPuxador()');
  assert.equal(b.campos['f-tamanho-pux'].value, 80);
  const c = tela({ tipo: 'Embutido' }); c.roda('atualizarTravaTamanhoPuxador()');
  assert.deepEqual([c.campos['f-tamanho-pux'].value, c.campos['f-tamanho-pux'].readOnly], [0, true]);
});

test('correr: os fantasmas somem quando a última folha recebe puxador', () => {
  const t = tela();
  t.roda('definirModoPuxador(true); alternarPuxadorCorrer(0, "Lateral Esquerda Centro")');
  assert.equal(t.roda('modoPuxador'), true);
  t.roda('alternarPuxadorCorrer(1, "Lateral Direita Centro")');
  assert.equal(t.roda('modoPuxador'), false);
  assert.equal(t.visual.at(-1), false);
});

test('correr: ligar o botão de novo mantém os puxadores e o modo segue aberto para o segundo puxador', () => {
  const t = tela();
  t.roda('posicoesFolhas = ["LATERAL ESQUERDA CENTRO", "LATERAL DIREITA CENTRO"]; definirModoPuxador(true)');
  assert.deepEqual([...t.roda('posicoesFolhas')], ['LATERAL ESQUERDA CENTRO', 'LATERAL DIREITA CENTRO']);
  t.roda('alternarPuxadorCorrer(0, "Lateral Direita Centro")');
  assert.equal(t.roda('modoPuxador'), true);
});

test('giro: ligar o botão continua limpando as posições', () => {
  const t = tela({ frente: 'Porta de giro' });
  t.roda('posicoesFolhas = ["Lateral Esquerda Centro", ""]; definirModoPuxador(true)');
  assert.deepEqual([...t.roda('posicoesFolhas')], ['', '']);
});
