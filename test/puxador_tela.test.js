// Aba "Desenho 3D" dos puxadores (produtos.html, perfil_editor.js, perfil_auto.js): funções puras, ligações estáticas e o FLUXO
// da extração num DOM de mentira (Total pede o canal; Sobreposto/Embutido pede o ponto de apoio).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PA = require('../js/perfil_auto.js');
const D = require('./apoio/desenhoPerfil');
const { montarTelaAuto } = require('./apoio/telaPerfilAuto');

const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const html = ler('produtos.html');
const editor = ler('js/perfil_editor.js');

test('textos e medidas: etapa do apoio não é erro; ponto de apoio entra na tabela depois da altura', () => {
  const r = { ok: false, etapa: 'apoio', erros: ['Clique no ponto de apoio: o ponto do desenho que encosta no canto da porta.'], componente: 0 };
  const t = PA.textoResultado(r, 'pux-apoio');
  assert.equal(t.situacao, r.erros[0]);
  assert.equal(t.erro, '');
  assert.match(PA.textoResultado({ ok: true }, 'pux-apoio').situacao, /Ponto de apoio marcado.*Nada foi salvo/);
  assert.match(PA.textoResultado({ ok: true }, true).situacao, /^Desenho extraído\./, 'true continua sendo trilho');
  assert.match(PA.textoResultado({ ok: true }, 'trilho').situacao, /^Desenho extraído\./);
  assert.match(PA.textoResultado({ ok: true, canalAuto: true }, 'pux-total').situacao, /Canal do vidro detectado sozinho/);
  const l = PA.linhasMedidas({ altura: 30, largura: 24, apoio: [4, 10], parede: 1.5, vazados: [] });
  assert.deepEqual(l.slice(0, 3), [['Altura', '30 mm'], ['Largura', '24 mm'], ['Ponto de apoio (x; y)', '4; 10 mm']]);
});

test('página: controles do puxador e o tipo salvo enviado ao editor', () => {
  for (const id of ['pe-virar-h', 'pe-virar-v', 'pe-girar', 'pe-apoio-x', 'pe-apoio-y', 'pe-apoio-erro']) assert.equal(html.split(`id="${id}"`).length, 2, id);
  assert.match(html, /data-modo="apoio" data-pe-so-apoio>Ponto de apoio</);
  assert.match(html, />Virar na horizontal</); assert.match(html, />Virar na vertical</); assert.match(html, />Girar 90°</);
  assert.match(html, /id="pa-junta-box"[^>]*data-pe-junta/);
  assert.match(html, /data-pe-junta data-pe-so-perfil><label for="pe-junta">/);
  assert.match(html, /tipoPuxador: \$\('f-tipo-pux'\)\.value, tipoPuxadorSalvo/);
  assert.match(html, /\$\('f-tipo-pux'\)\.addEventListener\('change', \(\) => avisarEditorPerfil\(false\)\)/);
  assert.match(html, /#pe-raiz:not\(\.pe-apoio\) \[data-pe-so-apoio\] \{ display: none !important; \}/);
  assert.match(html, /\.pe-apoio \[data-pe-so-perfil\]/);
  assert.match(html, /\.pe-pux \[data-pe-junta\]/);
});

test('editor: decide pela classe e pelo tipo salvo, com os textos do plano', () => {
  assert.match(editor, /especieDoDesenho\(/);
  for (const t of ['Escolha o Tipo de puxador no cadastro, salve o produto e volte aqui.', 'Salve o produto com o novo Tipo de puxador e volte aqui.',
    'O Tipo de puxador mudou: marque o encaixe de novo e salve. Até lá o 3D mostra o bloco.', 'Este puxador ainda não tem desenho cadastrado: no 3D dos orçamentos ele aparece como bloco.',
    'Remover o desenho deste puxador?']) assert.ok(editor.includes(t), t);
  assert.match(editor, /classList\.toggle\('pe-pux'/);
  assert.match(editor, /classList\.toggle\('pe-apoio'/);
});

const IMG = D.perfil(8);
const produtoPux = tipo => ({ classe: 'Puxador', tipoPuxador: tipo, tipoPuxadorSalvo: tipo });

test('fluxo Sobreposto: extrai, pede o clique no apoio, o clique libera e aceitar não pergunta a junta', async t => {
  const T = await montarTelaAuto({ imagem: IMG, produto: produtoPux('Sobreposto') }); t.after(T.restaurar);
  const { els } = T;
  await T.escolherArquivo(); await T.extrair('23', '19,5');
  assert.match(els['pa-situacao'].textContent, /ponto de apoio/i);
  assert.equal(els['pa-erro'].hidden, true);
  assert.equal(els['pa-aceitar'].disabled, true);
  assert.equal(els['pa-ajustar'].disabled, false, 'dá para marcar o apoio à mão no traçador');
  assert.equal(T.ed.carregou.length, 0);
  await T.clicar(0.3, 22.7);
  assert.equal(T.ed.carregou.length, 1);
  const { secao } = T.ed.carregou[0];
  assert.equal(secao.tipo, 'puxador');
  assert.ok(Array.isArray(secao.apoio) && !secao.canalVidro);
  assert.match(els['pa-situacao'].textContent, /Ponto de apoio marcado/);
  assert.match(els['pa-medidas'].querySelector('tbody').textContent, /Ponto de apoio \(x; y\)/);
  await els['pa-aceitar'].click(); await T.esperar();
  assert.equal(T.confirmacoes.length, 0, 'puxador não pergunta junta');
  assert.equal(T.ed.salvou, 1);
});

test('fluxo Total: canal como no perfil, seção de puxador e sem pergunta de junta', async t => {
  const T = await montarTelaAuto({ imagem: IMG, produto: produtoPux('Total') }); t.after(T.restaurar);
  await T.escolherArquivo(); await T.extrair('23', '19,5');
  const { secao } = T.ed.carregou[0];
  assert.equal(secao.tipo, 'puxador');
  assert.ok(secao.canalVidro && !secao.apoio);
  await T.els['pa-aceitar'].click(); await T.esperar();
  assert.equal(T.confirmacoes.length, 0);
  assert.equal(T.ed.salvou, 1);
});

test('“Remover desenho” some quando não há desenho (.btn tem display próprio e vencia o atributo hidden)', () => {
  assert.ok(html.includes('#pe-raiz .btn[hidden] { display: none; }'));
});

const area = itens => ({ read: async () => itens });
const itemDe = (...tipos) => ({ types: tipos, getType: async t => new Blob(['x'], { type: t }) });

for (const alvo of ['pa-colar', 'pa-miniatura']) {
  test('colar com o mouse (' + alvo + '): a imagem da área de transferência vira a imagem do corte', async t => {
    const T = await montarTelaAuto({ imagem: IMG, produto: produtoPux('Sobreposto'), areaDeTransferencia: area([itemDe('text/html', 'image/png')]) }); t.after(T.restaurar);
    await T.els[alvo].click(); await T.esperar();
    assert.equal(T.els['pa-mini'].hidden, false);
    assert.deepEqual(T.toasts, []);
    await T.extrair('23', '19,5');
    assert.match(T.els['pa-situacao'].textContent, /ponto de apoio/i);
  });
}

test('colar sem imagem copiada, ou sem liberação do navegador, avisa o que fazer', async t => {
  const semImagem = await montarTelaAuto({ imagem: IMG, produto: { ...produtoPux('Sobreposto'), temImagem: false }, areaDeTransferencia: area([itemDe('text/plain')]) });
  await semImagem.els['pa-colar'].click(); await semImagem.esperar(); semImagem.restaurar();
  assert.match(semImagem.toasts[0][0], /Não há imagem na área de transferência/);
  const negado = await montarTelaAuto({ imagem: IMG, produto: produtoPux('Sobreposto'), areaDeTransferencia: { read: async () => { throw new Error('NotAllowedError'); } } }); t.after(negado.restaurar);
  await negado.els['pa-colar'].click(); await negado.esperar();
  assert.match(negado.toasts[0][0], /Ctrl \+ V/);
});

test('sem a permissão de desenho o clique não lê a área de transferência', async t => {
  let leu = 0;
  const T = await montarTelaAuto({ imagem: IMG, pode: () => false, areaDeTransferencia: { read: async () => { leu++; return []; } } }); t.after(T.restaurar);
  await T.els['pa-miniatura'].click(); await T.esperar();
  assert.equal(leu, 0);
});

test('página: botão Colar imagem, miniatura clicável e a dica do Ctrl + V', () => {
  assert.match(html, /id="pa-colar">Colar imagem</);
  assert.match(html, /id="pa-miniatura" tabindex="0" role="button"/);
  assert.match(html, /id="pa-solta"[^>]*>[^<]*Ctrl \+ V/);
});
