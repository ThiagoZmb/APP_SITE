const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8').replace(/\r\n/g, '\n');
const botao = id => (new RegExp(`<button[^>]*id="${id}"[^>]*>`).exec(html) || [''])[0];

test('quadro do kit fica na seção da porta de correr e o módulo é carregado', () => {
  const secao = html.slice(html.indexOf('class="secao-item secao-correr"'), html.indexOf('<!-- SERRALHERIA: produto'));
  for (const id of ['kit-select', 'kit-aplicar', 'kit-salvar', 'kit-gerenciar', 'kit-aviso']) assert.ok(secao.includes(`id="${id}"`), id);
  assert.match(html, /<script src="kit_correr_tela\.js\?v=\d+"><\/script>/);
});

test('salvar e gerenciar só com a permissão; aplicar e escolher, não', () => {
  for (const id of ['kit-salvar', 'kit-gerenciar']) assert.ok(botao(id).includes('data-perm="kits_correr.gerir"'), id);
  assert.ok(!botao('kit-aplicar').includes('data-perm'));
});

test('modo estrito dos combos é desligado em finally e não insere opção ausente', () => {
  assert.match(html, /faltasKit = faltas\w*;\s*try \{[^}]*preencherForm\([^;]*;\s*\} finally \{ faltasKit = null; \}/);
  assert.match(html, /if \(faltasKit\) \{ faltasKit\.push\(\{ campo: id, texto \}\); return false; \}/);
});

test('mexer no quadro do kit não libera sozinho o recálculo do item aberto', () => {
  assert.match(html, /BOTOES_SEM_RECALCULO = new Set\(\[[^\]]*'kit-aplicar', 'kit-salvar', 'kit-gerenciar'/);
  assert.match(html, /el\.id === 'kit-select'/);
});
