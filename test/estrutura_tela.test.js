// Estrutura de alumínio e vidro: o controlador da camada (js/estrutura_tela.js), com o DOM de mentira.
// Caixa 800 (altura) × 1200 (largura) × 400 (profundidade), P20 sem desenho, seção digitada 20 × 20.
// Ids da caixa: montantes 1 a 4 (y), travessas 5 a 8 (x), profundidade 9 a 12 (z).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../calculo/estrutura.js');
const T = require('../js/estrutura_tela.js');
const { tela, catalogoFalso, espera } = require('./apoio/telaEstrutura.js');

const fonte = fs.readFileSync(path.join(__dirname, '..', 'js/estrutura_tela.js'), 'utf8');
const semSecao = () => null;
const corte = (est, id) => E.resolver(est, semSecao).barras.find(b => b.id === id).corte;

test('catálogo de peças e chaves exportados', () => {
  assert.deepEqual(T.CATALOGO_PECAS, {
    GRUPOS: [['Barras', ['barraX', 'barraY', 'barraZ']], ['Vidros', ['vidroXY', 'vidroYZ', 'vidroXZ']], ['Iluminação e acessórios', ['led', 'acessorio']]],
    NOMES: { barraX: 'Barra deitada (largura)', barraY: 'Barra em pé (altura)', barraZ: 'Barra de profundidade', vidroXY: 'Vidro de frente',
      vidroYZ: 'Vidro lateral', vidroXZ: 'Vidro deitado (tampo ou prateleira)', led: 'Fita de LED', acessorio: 'Acessório' }
  });
  assert.equal(T.CHAVE, 'montador_estrutura_rascunho');
  assert.equal(T.CHAVE_TIPO, 'montador_tipo_ativo');
});

test('comecar: grava o tipo ativo, abre o início e carrega o catálogo uma vez', async () => {
  const t = tela({ secaoDe: p => (p === 'P30' ? { largura: 30, altura: 30, contorno: [[0, 0], [30, 0], [30, 30], [0, 30]], vazados: [] } : null) });
  assert.equal(t.no('es-camada').hidden, true);
  assert.equal(t.ctl.ativa(), false);
  t.ctl.comecar();
  assert.equal(t.mapa.get('montador_tipo_ativo'), 'estrutura');
  assert.equal(t.ctl.ativa(), true);
  assert.equal(t.no('es-camada').hidden, false);
  assert.equal(t.no('es-inicio').hidden, false);
  assert.equal(t.no('es-corpo').hidden, true);
  await espera();
  t.ctl.fechar();
  assert.equal(t.no('es-camada').hidden, true);
  t.ctl.comecar();
  t.ctl.abrir();
  await espera();
  assert.equal(t.catalogo.leituras, 1);
  assert.equal(t.no('es-erro').textContent, '');
  // perfis do catálogo, o primeiro escolhido; acabamentos do produto
  assert.deepEqual(t.no('es-perfil').children.map(o => o.value), ['P20', 'P30']);
  assert.equal(t.no('es-perfil').value, 'P20');
  assert.deepEqual(t.no('es-acabamento').children.map(o => o.value), ['', 'Bronze', 'Preto']);
  // padrões: caixa com as 12 barras e ligação 90°
  assert.equal(t.no('es-partida-caixa')['aria-pressed'], 'true');
  assert.equal(t.no('es-partida-vazio')['aria-pressed'], 'false');
  assert.equal(t.no('es-ligacao-90')['aria-pressed'], 'true');
  assert.equal(t.no('es-ligacao-45')['aria-pressed'], 'false');
  // P20 sem desenho pede as medidas da seção; P30 com desenho não
  assert.equal(t.no('es-secao').hidden, false);
  t.no('es-perfil').value = 'P30'; t.no('es-perfil').disparar('change');
  assert.equal(t.no('es-secao').hidden, true);
});

test('catálogo que falha: mensagem em es-erro; a próxima abertura tenta de novo', async () => {
  const catalogo = catalogoFalso({ falhar: true });
  const t = tela({ catalogo });
  t.ctl.comecar();
  await espera();
  assert.equal(t.no('es-erro').textContent, 'Não foi possível carregar os produtos do cadastro.');
  catalogo.falhar = false;
  t.ctl.fechar();
  t.ctl.comecar();
  await espera();
  assert.equal(catalogo.leituras, 2);
  assert.equal(t.no('es-erro').textContent, '');
  assert.deepEqual(t.no('es-perfil').children.map(o => o.value), ['P20', 'P30']);
});

test('criar estrutura com caixa 90°: 12 barras no desenho, rascunho gravado, lista de materiais com 9,28 m', async () => {
  const t = tela({ webgl: true });
  t.ctl.comecar();
  await espera();
  t.criar({ altura: '' });
  assert.equal(t.no('es-erro').textContent, 'Informe a altura da estrutura em mm (número inteiro de 1 a 10000).');
  assert.equal(t.mapa.has(T.CHAVE), false);
  t.criar();
  assert.equal(t.no('es-erro').textContent, '');
  assert.equal(t.no('es-inicio').hidden, true);
  assert.equal(t.no('es-corpo').hidden, false);
  const est = t.rascunho();
  assert.equal(est.barras.length, 12);
  assert.deepEqual([est.altura, est.largura, est.profundidade, est.ligacaoPadrao], [800, 1200, 400, '90']);
  assert.deepEqual(est.padrao, { produto: 'P20', acabamento: 'Bronze' });
  assert.deepEqual(est.secoesDigitadas, { P20: { largura: 20, altura: 20 } });
  assert.equal(typeof est.vinculo, 'string');
  assert.equal(t.no('es-titulo-medidas').textContent, 'A 800 × L 1200 × P 400');
  // desenho: 12 barras com a seção, cotas Altura e Largura, sem frentes, eixos
  const [caixas, cotas, guias, selecionado, frentes, vivas, eixos] = t.cena.ultimo();
  assert.equal(caixas.filter(c => c.tipo === 'barra' && c.forma).length, 12);
  assert.equal(caixas.length, 12);
  assert.deepEqual(cotas.map(c => c.texto), ['A 800', 'L 1200']);
  assert.deepEqual([guias, selecionado, frentes, vivas], [[], null, [], null]);
  assert.equal(eixos.length, 6);
  // sem pendência
  assert.equal(t.no('es-pendencias').hidden, true);
  // lista de materiais
  t.clicar('es-ver-materiais');
  assert.equal(t.no('es-painel-titulo').textContent, 'Materiais');
  const textos = t.textos('es-painel');
  assert.ok(textos.includes('P20 Bronze'));
  assert.ok(textos.includes('12 barras · 9,28 m'));
  assert.ok(textos.includes('Corte 1160 mm (90°/90°) × 4'));
  assert.ok(textos.includes('Corte 800 mm (90°/90°) × 4'));
  assert.ok(textos.includes('Corte 360 mm (90°/90°) × 4'));
});

test('arrastar pela cena (avisos.aoArrastar/aoSoltar) move a barra num passo; Ctrl+Z volta', async () => {
  const t = tela({ webgl: true });
  t.ctl.comecar();
  await espera();
  t.criar();
  assert.equal(t.no('es-desfazer').disabled, true);
  const a = t.cena.avisos;
  // montante 1 (esquerda, atrás) até o meio da largura, sem ímã: face esquerda em 590
  a.aoSelecionar(1);
  a.aoArrastar(1, 600, 400, true, null);
  assert.deepEqual(t.rascunho().barras.find(b => b.id === 1).pos.x, { de: 'inicio', mm: 0 }, 'enquanto arrasta, o rascunho não muda');
  const durante = t.cena.ultimo()[0].find(c => c.id === 1);
  assert.equal(durante.x, 600);
  a.aoSoltar();
  let est = t.rascunho();
  assert.deepEqual(est.barras.find(b => b.id === 1).pos.x, { de: 'inicio', mm: 590 });
  assert.equal(corte(est, 5), 570, 'a travessa presa ao montante encolhe junto');
  assert.equal(t.no('es-desfazer').disabled, false);
  // Ctrl+Z volta tudo num passo só
  t.tecla('z', { ctrlKey: true });
  est = t.rascunho();
  assert.deepEqual(est.barras.find(b => b.id === 1).pos.x, { de: 'inicio', mm: 0 });
  assert.equal(corte(est, 5), 1160);
  assert.equal(t.no('es-desfazer').disabled, true);
  // arrastar copiando (Shift = 'uma'): a original fica, a cópia nasce no lugar solto
  a.aoArrastar(1, 600, 400, true, 'uma');
  assert.equal(t.cena.ultimo()[0].filter(c => c.fantasma).length, 1);
  a.aoSoltar();
  est = t.rascunho();
  assert.equal(est.barras.length, 13);
  assert.deepEqual(est.barras.find(b => b.id === 1).pos.x, { de: 'inicio', mm: 0 });
  assert.deepEqual(est.barras.find(b => b.id === 13).pos.x, { de: 'inicio', mm: 590 });
  // cota digitada: montante 13 a 100 mm do montante da esquerda
  a.aoDigitarCota(13, 'antes', '100');
  assert.deepEqual(t.rascunho().barras.find(b => b.id === 13).pos.x, { de: 'inicio', mm: 120 });
});

test('LED sem barra escolhida avisa; com barra escolhida entra preso a ela', async () => {
  const t = tela({ webgl: true });
  t.ctl.comecar();
  await espera();
  t.criar();
  t.botao('es-pecas', 'Fita de LED').disparar('click');
  assert.equal(t.no('es-msg').textContent, 'Escolha uma barra para a fita de LED.');
  assert.equal(t.rascunho().leds.length, 0);
  t.cena.avisos.aoSelecionar(5);
  t.botao('es-pecas', 'Fita de LED').disparar('click');
  assert.equal(t.no('es-msg').textContent, '');
  assert.deepEqual(t.rascunho().leds, [{ id: 13, produto: 'Fita LED', acabamento: null, barras: [5], comprimento: null }]);
  assert.ok(t.textos('es-painel').includes('LED nº 13'), 'o LED novo fica escolhido');
  // vidro de frente: o primeiro vidro do catálogo, no quadro da frente; acessório: o primeiro, quantidade 1
  t.botao('es-pecas', 'Vidro de frente').disparar('click');
  assert.deepEqual(t.rascunho().vidros, [{ id: 14, produto: 'Incolor 4', espessura: 4, montagem: 'encaixado', folga: 2, recuo: 0, canal: null, quadro: { plano: 'xy', barras: [6, 8, 2, 4] } }]);
  t.botao('es-pecas', 'Acessório').disparar('click');
  assert.deepEqual(t.rascunho().acessorios, [{ id: 15, produto: 'Fonte 12V', quantidade: 1, ligadoA: null }]);
  // apagar o acessório escolhido pela tecla Delete
  t.tecla('Delete');
  assert.deepEqual(t.rascunho().acessorios, []);
});

test('ligação 45° sem barra encontrando aparece nas pendências', async () => {
  const t = tela({ webgl: true });
  t.ctl.comecar();
  await espera();
  t.criar({ partida: 'vazio', ligacao: '45' });
  assert.equal(t.rascunho().barras.length, 0);
  t.botao('es-pecas', 'Barra deitada (largura)').disparar('click');
  assert.equal(t.rascunho().barras.length, 1);
  assert.equal(t.no('es-pendencias').hidden, true);
  // menu pelo teclado (Shift+F10) na barra nova, que ficou escolhida
  t.tecla('F10', { shiftKey: true });
  assert.deepEqual(t.menu.rotulos(), ['Girar 90°', 'Virar', 'Trocar perfil…', 'Ligação no início: 45°', 'Ligação no fim: 45°', 'Duplicar', 'Copiar', 'Bloquear', 'Apagar']);
  t.menu.escolher('Ligação no início: 45°');
  assert.equal(t.rascunho().barras[0].ini.ligacao, '45');
  assert.equal(t.no('es-pendencias').hidden, false);
  assert.deepEqual(t.textos('es-pendencias'), ['Ligação 45° da barra nº 1 sem barra encontrando.']);
});

test('teclas: ferramenta pela letra, Delete apaga a barra, Esc solta e depois fecha', async () => {
  const t = tela({ webgl: true });
  t.ctl.comecar();
  await espera();
  t.criar();
  t.tecla('m');
  assert.equal(t.no('es-f-mover')['aria-pressed'], 'true');
  assert.equal(t.no('es-f-selecionar')['aria-pressed'], 'false');
  assert.equal(t.cena.ferr, 'mover');
  t.tecla('v');
  t.cena.avisos.aoSelecionar(5);
  t.tecla('Delete');
  assert.equal(t.rascunho().barras.length, 11);
  assert.equal(t.rascunho().barras.some(b => b.id === 5), false);
  t.cena.avisos.aoSelecionar(6);
  t.tecla('Escape');
  assert.equal(t.no('es-camada').hidden, false, 'o primeiro Esc só solta a barra');
  t.tecla('Escape');
  assert.equal(t.no('es-camada').hidden, true);
  assert.equal(t.cena.destruida, true);
});

test('rascunho estragado: abre no início, sem erro (Review Focus)', () => {
  const t = tela({ guardado: { montador_estrutura_rascunho: '{"versao":1,"estrutura":{"barras":"x"}}' } });
  t.ctl.abrir();
  assert.equal(t.no('es-inicio').hidden, false);
  assert.equal(t.no('es-corpo').hidden, true);
  const ruim = tela({ guardado: { montador_estrutura_rascunho: '{x' } });
  ruim.ctl.abrir();
  assert.equal(ruim.no('es-inicio').hidden, false);
});

test('abrir com rascunho válido vai direto ao desenho; sem WebGL, aviso e painéis funcionando', () => {
  const est = E.novo({ altura: 800, largura: 1200, profundidade: 400, inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 } }).estrutura;
  const t = tela({ guardado: { montador_estrutura_rascunho: E.serializar(est) } });
  t.ctl.abrir();
  assert.equal(t.no('es-inicio').hidden, true);
  assert.equal(t.no('es-corpo').hidden, false);
  assert.deepEqual(t.textos('es-quadro'), ['Este navegador não tem WebGL: o desenho 3D não está disponível. As peças, as propriedades e a lista continuam funcionando.']);
  t.clicar('es-ver-lista');
  t.botao('es-painel', 'Barra nº 7 · P20 Bronze').disparar('click');
  assert.equal(t.no('es-painel-titulo').textContent, 'Propriedades');
  assert.ok(t.textos('es-painel').includes('Barra nº 7'));
  t.clicar('es-ver-materiais');
  assert.ok(t.textos('es-painel').includes('12 barras · 9,28 m'));
});

test('"Móvel em MDF" grava o tipo mdf, fecha a camada e chama voltarAoMdf', async () => {
  const t = tela();
  t.ctl.comecar();
  await espera();
  t.clicar('es-mdf');
  assert.equal(t.mapa.get('montador_tipo_ativo'), 'mdf');
  assert.equal(t.ctl.ativa(), false);
  assert.equal(t.no('es-camada').hidden, true);
  assert.equal(t.voltas.length, 1);
});

test('não há botão Levar ao orçamento nem texto com R$', async () => {
  const t = tela({ webgl: true });
  t.ctl.comecar();
  await espera();
  t.criar();
  t.cena.avisos.aoSelecionar(5);
  for (const p of ['Fita de LED', 'Vidro de frente', 'Acessório']) t.botao('es-pecas', p).disparar('click');
  const vistos = [];
  for (const id of ['es-ver-peca', 'es-ver-lista', 'es-ver-estrutura', 'es-ver-materiais']) { t.clicar(id); vistos.push(...t.tudo()); }
  assert.ok(vistos.length > 50);
  assert.equal(vistos.some(s => /R\$|Levar ao orçamento/.test(s)), false);
  assert.equal(T.IDS.some(id => /levar/.test(id)), false);
  assert.equal(/R\$|Levar ao orçamento|levar|innerHTML|VALOR_FIXO/.test(fonte), false);
});
