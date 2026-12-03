// Os três ambientes de exemplo e o modelo para o Claude desktop: o que se entrega ao dono tem de ser aceito.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Formato = require('../calculo/ambiente_formato.js');
const Moveis = require('../calculo/ambiente_moveis.js');
const Motor = require('../calculo/ambiente_motor.js');
const Passeio = require('../calculo/ambiente_passeio.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const EXEMPLOS = { closet: ['armario', 'divisoria'], 'sala-varanda': ['divisoria', 'vao'], 'cozinha-servico': ['divisoria', 'vao'] };
const abrir = nome => Formato.lerTexto(ler(`ambientes_exemplo/${nome}.json`), Moveis.CATALOGO);

test('os três exemplos são aceitos e têm os encaixes combinados', () => {
  const nomes = new Set();
  for (const [arquivo, tipos] of Object.entries(EXEMPLOS)) {
    const r = abrir(arquivo);
    assert.deepEqual(r.erros, undefined, arquivo);
    assert.deepEqual(r.ambiente.encaixes.map(e => e.tipo).sort(), tipos, arquivo);
    assert.ok(r.ambiente.moveis.length >= 5, arquivo);
    nomes.add(r.ambiente.nome);
  }
  assert.equal(nomes.size, 3);
});

test('cada encaixe monta com vãos de 1200, 1800 e 3000; na referência tudo cabe e o passeio começa livre', () => {
  for (const arquivo of Object.keys(EXEMPLOS)) {
    const a = abrir(arquivo).ambiente;
    for (const e of a.encaixes) {
      for (const largura of [1200, 1800, 3000, e.largura]) {
        const m = Motor.montar(a, { tipo: e.tipo, vao: { altura: e.altura, largura }, base: e.tipo === 'armario' ? 60 : 0 });
        const onde = `${arquivo} ${e.tipo} ${largura}`;
        assert.ok(m.pecas.length > 10, onde);
        if (largura === e.largura) assert.deepEqual(m.avisos, [], onde);
        assert.ok(Passeio.livre(m.passeio, Passeio.obstaculos(m.pecas, [])), `${onde}: passeio começa dentro de algo`);
      }
    }
  }
});

test('o modelo para o Claude desktop traz as listas do motor e um exemplo aceito', () => {
  const md = ler('docs/modelo_ambiente_claude.md');
  for (const m of Formato.MATERIAIS) assert.ok(md.includes(`\`${m}\``), `material ${m}`);
  for (const c of Formato.CLASSES) assert.ok(md.includes(`\`${c}\``), `classe ${c}`);
  for (const [tipo, item] of Object.entries(Moveis.CATALOGO)) {
    const linha = md.split('\n').find(l => l.startsWith(`| \`${tipo}\` |`));
    assert.ok(linha, `móvel ${tipo}`);
    for (const [id, t] of Object.entries(item.tamanhos)) assert.ok(linha.includes(`\`${id}\` ${t.h} × ${t.w} × ${t.d}`), `${tipo} ${id}`);
  }
  const blocos = Array.from(md.matchAll(/```json\r?\n([\s\S]*?)```/g), m => m[1]);
  assert.equal(blocos.length, 1);
  assert.deepEqual(Formato.lerTexto(blocos[0], Moveis.CATALOGO).erros, undefined);
  assert.ok(md.includes('Exportar ambiente'));
  assert.ok(md.includes(String(Formato.LIMITES.pecas)) && md.includes('200 KB'));
});

test('exemplos com o cômodo no mínimo: o passeio continua começando dentro', () => {
  for (const arquivo of Object.keys(EXEMPLOS)) {
    const a = abrir(arquivo).ambiente;
    for (const e of a.encaixes) for (const largura of [900, e.largura, 3000]) {
      const m = Motor.montar(a, { tipo: e.tipo, vao: { altura: e.altura, largura }, base: e.tipo === 'armario' ? 60 : 0, medidas: { frente: 600, fundo: 600 } });
      const p = Passeio.partida(m.passeio, Passeio.obstaculos(m.pecas, []));
      assert.ok(p.z > 0 && p.z < 600 && Math.abs(p.x) < Math.max(m.medidas.largura, largura + 200), `${arquivo} ${e.tipo} ${largura}: ${p.x},${p.z}`);
    }
  }
});
