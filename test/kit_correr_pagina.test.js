const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8').replace(/\r\n/g, '\n');
const botao = id => (new RegExp(`<button[^>]*id="${id}"[^>]*>`).exec(html) || [''])[0];

test('quadro do kit fica na seção da porta de correr e o módulo é carregado', () => {
  const secao = html.slice(html.indexOf('class="secao-item secao-correr"'), html.indexOf('<!-- SERRALHERIA: produto'));
  for (const id of ['kit-select', 'kit-salvar', 'kit-gerenciar', 'kit-aviso']) assert.ok(secao.includes(`id="${id}"`), id);
  assert.match(html, /<script src="js\/kit_correr_tela\.js\?v=\d+"><\/script>/);
});

test('salvar e gerenciar só com a permissão; escolher (já aplica), não; sem botão Aplicar', () => {
  for (const id of ['kit-salvar', 'kit-gerenciar']) assert.ok(botao(id).includes('data-perm="kits_correr.gerir"'), id);
  assert.ok(!html.includes('kit-aplicar'));
});

test('modo estrito dos combos é desligado em finally e não insere opção ausente', () => {
  assert.match(html, /faltasKit = faltas\w*;\s*try \{[^}]*preencherForm\([^;]*;\s*\} finally \{ faltasKit = null; \}/);
  assert.match(html, /if \(faltasKit\) \{ faltasKit\.push\(\{ campo: id, texto \}\); return false; \}/);
});

test('mexer no quadro do kit não libera sozinho o recálculo do item aberto', () => {
  assert.match(html, /BOTOES_SEM_RECALCULO = new Set\(\[[^\]]*'kit-salvar', 'kit-gerenciar'/);
  assert.match(html, /el\.id === 'kit-select'/);
});

const corpo = nome => { const i = html.indexOf(nome); assert.ok(i > 0, nome); return html.slice(i, html.indexOf('\n        }\n', i)); };

test('enquanto o kit é aplicado ninguém mais preenche o formulário', () => {
  assert.match(corpo('function reservarFormParaKit'), /if \(aplicandoKit \|\| consultandoRegras \|\| isCarregandoEdicao \|\| adicionandoLote\) return false;[\s\S]*\.inert = true/);
  assert.match(corpo('function liberarFormDoKit'), /\.inert = false/);
  assert.ok(corpo('async function adicionarItem').includes('if (aplicandoKit) return false;'));
  assert.ok(corpo('function editarItem').includes('if (aplicandoKit) return;'));
  assert.match(html, /contexto: \(\) => frenteAtual \+ '\|' \+ val\('sel-cliente'\) \+ '\|' \+ editandoIndex/);
});

test('falha de rede durante o kit não vira "ficou de fora"; o formulário só é limpo se já tinha sido mexido', () => {
  assert.match(corpo('async function catalogoFiltro'), /if \(faltasKit\) throw err;/);
  assert.match(corpo('async function buscarTipoPuxador'), /if \(faltasKit\) throw err;/);
  const a = corpo('async function aplicarKitCorrer');
  assert.match(a, /if \(mexeu\) limparForm\(\);/);
  assert.match(a, /!sistemaCorrer\) throw new Error/);
});

test('sistema ausente fica vazio e "Adicionar" exige escolher', () => {
  assert.match(corpo('async function aplicarKitCorrer'), /kitSemSistema = sistemaAusente;/);
  assert.match(corpo('async function preencherForm'), /^async function preencherForm\(item\) \{\s+kitSemSistema = false;/);
  assert.ok(!corpo('async function aplicarKitCorrer').includes("d.sistema = 'Sem sistema';\n                // item"));
  assert.match(corpo('async function adicionarItem'), /if \(kitSemSistema && ehCorrer\(\) && !val\('f-sistema'\)\)/);
  assert.match(corpo('function limparForm'), /kitSemSistema = false/);
});

test('depois de aplicar o kit o foco vai para a Altura', () => {
  assert.match(html, /focarMedida: \(\) => \{[^}]*getElementById\('f-altura'\)[^}]*\.focus\(\)/);
});
