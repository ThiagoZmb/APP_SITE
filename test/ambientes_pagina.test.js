// Tela Ambientes (ambientes.html): texto colado, portas de teste da pré-visualização e ligações na página.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../js/ambientes.js');
const Formato = require('../calculo/ambiente_formato.js');
const Moveis = require('../calculo/ambiente_moveis.js');
const Cena = require('../js/apresentacao_cena.js');
const { exemplo } = require('./apoio/ambienteExemplo.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const conferir = texto => Formato.lerTexto(T.extrairJson(texto), Moveis.CATALOGO);
const JSON_BOM = JSON.stringify(exemplo(), null, 2);

test('resposta colada do Claude, com cercas e frases em volta, é aceita', () => {
  for (const texto of [
    JSON_BOM,
    'Aqui está o ambiente:\n\n```json\n' + JSON_BOM + '\n```\n\nSe quiser, ajusto as medidas.',
    '```\n' + JSON_BOM + '\n```',
    'Use assim: ```js\nconst a = 1;\n``` e o arquivo é ```json\n' + JSON_BOM + '\n```',
    'Segue: ' + JSON_BOM + ' (fim)',
    '﻿' + JSON_BOM
  ]) assert.equal(conferir(texto).ok, true, texto.slice(0, 60));
});

test('texto sem ambiente ou JSON quebrado dá erro legível, sem lançar', () => {
  for (const texto of ['oi', '', null, '```json\n' + JSON_BOM.slice(0, -40) + '\n```', '{ "formato": ']) {
    const r = conferir(texto);
    assert.equal(r.ok, false);
    assert.ok(r.erros[0].length > 10, String(texto).slice(0, 30));
  }
});

test('a porta de teste monta no ambiente de cada encaixe', () => {
  const folhas = { divisoria: 3, vao: 3, armario: 2 };
  for (const tipo of Formato.TIPOS) {
    const d = T.portaDeTeste(tipo), a = exemplo();
    a.encaixes = [{ ...a.encaixes[0], tipo }];
    const r = Cena.montar(d, { cenario: `amb:1:${tipo}`, importado: { id: 1, ambiente: a } });
    assert.equal(r.ok, true, tipo);
    assert.equal(r.importado && r.importado.tipo, tipo);
    assert.equal(r.folhas.length, folhas[tipo]);
  }
  assert.deepEqual([T.portaDeTeste('divisoria').geo.altura, T.portaDeTeste('divisoria').geo.largura], [2200, 700]);
  assert.deepEqual([T.portaDeTeste('armario').geo.altura, T.portaDeTeste('armario').geo.largura, T.portaDeTeste('armario').pares], [2100, 500, true]);
});

test('a página: CSP sem inline, scripts na ordem, tema.css por último', () => {
  const h = ler('ambientes.html');
  const csp = h.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /script-src 'self' https:\/\/cdn\.jsdelivr\.net;/);
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(h, /<style|\sstyle=|\son[a-z]+=|<script(?![^>]*\ssrc=)/i);
  const ordem = ['js/layout.js', 'js/entregas_comum.js', 'js/desenho3d.js', 'js/apresentacao_regras.js', 'calculo/ambiente_formato.js', 'calculo/ambiente_moveis.js',
    'calculo/ambiente_motor.js', 'calculo/ambiente_passeio.js', 'js/apresentacao_cena.js', 'js/apresentacao_importados.js', 'js/apresentacao3d.js', 'js/ambientes.js'];
  const pos = ordem.map(n => h.indexOf(`<script src="${n}`));
  assert.ok(pos.every((p, i) => p > 0 && (!i || p > pos[i - 1])), String(pos));
  const estilos = Array.from(h.matchAll(/rel="stylesheet" href="([^"?]+)/g), m => m[1]);
  assert.deepEqual(estilos, ['css/apresentacao3d.css', 'css/ambientes.css', 'css/tema.css']);
});

test('a tela não usa innerHTML e não apaga ambientes', () => {
  const js = ler('js/ambientes.js');
  assert.doesNotMatch(js, /innerHTML|eval\(|new Function|'DELETE'/);
  for (const t of ['Pré-visualizar', 'Renomear', 'Substituir', 'Desativar', 'Ativar', '/renomear', '/ativo', 'todos=1']) assert.ok(js.includes(t), t);
  assert.match(ler('ambientes.html'), /Importar arquivo[^]*Colar o texto/);
});

test('o menu tem o subitem de Produtos com a permissão', () => {
  const l = ler('js/layout.js');
  assert.match(l, /href: 'ambientes\.html', texto: 'Ambientes do 3D', icone: 'produtos', sub: true/);
  assert.match(l, /'ambientes\.html': \['ambientes\.gerir'\]/);
});

test('o texto de edição de um ambiente salvo é uma peça por linha e volta idêntico', () => {
  const a = exemplo();
  const texto = T.textoDoAmbiente(a);
  assert.deepEqual(JSON.parse(texto), a);
  for (const p of [...a.encaixes, ...a.estrutura, ...a.moveis]) assert.ok(texto.split('\n').some(l => l.trim().replace(/,$/, '') === JSON.stringify(p)));
  assert.deepEqual(JSON.parse(T.textoDoAmbiente({ ...a, moveis: [] })).moveis, []);
});

test('clicar no ambiente salvo carrega o texto; alterações não somem sem perguntar', () => {
  const js = ler('js/ambientes.js');
  for (const t of ["botao('Editar'", 'textoDoAmbiente(', 'Salvar alterações', 'Descartar as alterações', "closest('button')"]) assert.ok(js.includes(t), t);
  assert.doesNotMatch(js, /d\.erro === 'alterado'\) \{ substituir\(null\)/);
  assert.ok(ler('ambientes.html').includes('js/ambientes.js?v=202612032100'));
});

test('a página traz o guia de edição: o que mudar, em qual campo, e todos os materiais', () => {
  const h = ler('ambientes.html');
  const guia = h.slice(h.indexOf('<details class="amb-ajuda"'), h.indexOf('</details>'));
  for (const t of ['Como editar o texto', 'Altura e largura do vão', 'Tamanho do cômodo', 'Posição de um móvel', 'Tamanho de uma parede ou peça', 'Piso ou acabamento', 'a conferência recusa', 'milímetros']) assert.ok(guia.includes(t), t);
  for (const campo of ['altura', 'largura', 'encaixes', 'comodo', 'teto', 'esq', 'dir', 'frente', 'fundo', 'x', 'z', 'giro', 'moveis', 'y1', 'y2', 'x1', 'x2', 'z1', 'z2', 'estrutura', 'material', ...Formato.MATERIAIS]) assert.ok(guia.includes(`<code>${campo}</code>`), campo);
  assert.ok(ler('js/ambientes.js').includes("$('amb-ajuda').open = true"));
});
