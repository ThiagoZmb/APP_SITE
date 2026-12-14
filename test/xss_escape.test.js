const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const files = fs.readdirSync(root).filter(file => file.endsWith('.html'));
files.push(...fs.readdirSync(path.join(root, 'js')).filter(file => file.endsWith('.js')).map(file => path.join('js', file)));
files.push(...fs.readdirSync(path.join(root, 'portal/public'), { recursive: true })
  .filter(file => /\.(html|js)$/.test(file)).map(file => path.join('portal/public', file)));

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
let found = 0;
for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const declarations = /^([ \t]*)(?:function (escapeHtml|escHtml|esc\d*)\(\w+\)\s*\{[^\n]*(?:\n[\s\S]*?^\1\})?|const (escapeHtml|escHtml|esc\d*) = (\w+ => [^\r\n]+));?\r?$/gm;
  for (const match of source.matchAll(declarations)) {
    const name = match[2] || match[3];
    if (match[4] && !/replace\(|textContent/.test(match[4])) continue;
    found++;
    test(file + ' ' + name + ' escapa texto e atributos', () => {
      const document = {
        createElement() {
          return { get innerHTML() { return this.textContent.replace(/[&<>]/g, c => entities[c]); } };
        }
      };
      const escape = vm.runInNewContext(match[0] + '\n' + name, { document });
      for (const [character, entity] of Object.entries(entities)) {
        assert.ok([entity, '&#' + character.charCodeAt(0) + ';'].includes(escape(character)), character);
      }
      assert.equal(escape(''), '');
    });
  }
}
test('encontra as funções de escape do front', () => assert.ok(found >= 15));

test('CSV do financeiro protege texto e mantém o formato do valor negativo', () => {
  const source = fs.readFileSync(path.join(root, 'financeiro.html'), 'utf8');
  const serializer = source.match(/^        const celulaCsv = [\s\S]*?^        };/m);
  const celulaCsv = vm.runInNewContext(serializer[0] + '\ncelulaCsv');
  for (const prefix of ['=', '+', '-', '@', '\t', '\r']) {
    assert.equal(celulaCsv(prefix + 'texto'), `"'${prefix}texto"`);
  }
  assert.equal(celulaCsv('A;"B"'), '"A;""B"""');
  assert.equal(celulaCsv('-12,50', true), '"-12,50"');
  assert.equal(celulaCsv(-2), '"-2"');
});

test('CSV de EPIs protege texto e mantém quantidades negativas', () => {
  const { csvHistorico } = require('../js/epis.js');
  const csv = csvHistorico([{
    funcionarioNome: '@nome', observacao: '\ttexto', fotos: [],
    itens: [{ nome: '=nome', ca: '-12', quantidade: -2 }]
  }]);
  assert.ok(csv.endsWith(`";"'@nome";"'=nome";"'-12";"-2";"'\ttexto";"Entregue";"Não"`));
});
