// Tela de cadastro de modelos de produtos prontos: conferência estática do HTML, do menu e do script
// (a tela no navegador real não tem teste automático) e as funções puras de produtos_prontos.js.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const semComentarios = js => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
global.PPDefinicao = require('../calculo/pp_definicao');

test('produtos_prontos.html: CSP, tema.css por último, sem script nem estilo inline, scripts na ordem', () => {
  const h = ler('produtos_prontos.html');
  assert.match(h, /Content-Security-Policy/);
  assert.match(h, /connect-src 'self' https:\/\/elegance-server-backend.onrender\.com/);
  const folhas = [...h.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m => m[1]);
  assert.equal(folhas[folhas.length - 1], 'css/tema.css');
  assert.ok(folhas.includes('css/produtos_prontos.css'));
  assert.doesNotMatch(h, /<style[\s>]|\sstyle=|\son[a-z]+=/);
  assert.doesNotMatch(h, /<script(?![^>]*\bsrc=)[^>]*>/);
  const s = [...h.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
  assert.ok(s.indexOf('calculo/pp_formula.js') < s.indexOf('calculo/pp_definicao.js') && s.indexOf('calculo/pp_definicao.js') < s.indexOf('js/produtos_prontos.js'));
  for (const id of ['pp-lista', 'pp-editor', 'pp-componentes', 'pp-frase', 'pp-testar', 'btn-pp-salvar', 'toasts']) assert.ok(h.includes(`id="${id}"`), id);
  assert.match(h, /class="[^"]*\btabela-wrap\b/);
  // um primário só
  assert.equal((h.match(/\bbtn-primary\b/g) || []).length, 1);
  assert.match(h, /id="btn-pp-salvar"[^>]*|class="[^"]*btn-primary[^"]*"[^>]*id="btn-pp-salvar"/);
  // mesma CSP das outras páginas
  const csp = h.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.equal(csp, ler('regras.html').match(/Content-Security-Policy" content="([^"]+)"/)[1]);
  // ajuda das fórmulas com as quatro regras combinadas
  assert.match(h, /ponto/);
  assert.match(h, /espaço depois da vírgula/);
  assert.match(h, /se\(/);
  assert.match(h, /aspas/);
});

test('layout.js: subitem de Produtos e página com produtos_prontos.gerir', () => {
  const l = ler('js/layout.js');
  assert.equal((l.match(/'produtos_prontos\.html': \['produtos_prontos\.gerir'\]/g) || []).length, 1);
  assert.match(l, /href: 'produtos_prontos\.html', texto: 'Produtos prontos'[^}]*sub: true/);
  assert.ok(l.indexOf("href: 'produtos_prontos.html'") > l.indexOf("href: 'pesos.html'") && l.indexOf("href: 'produtos_prontos.html'") < l.indexOf("href: 'fornecedores.html'"));
  assert.ok(l.indexOf("'produtos_prontos.html': [") > l.indexOf("'pesos.html': ["));
});

test('produtos_prontos.js: compila, sem eval nem innerHTML com dado do servidor; funções puras', () => {
  const js = ler('js/produtos_prontos.js');
  assert.doesNotThrow(() => new vm.Script(js));
  const codigo = semComentarios(js);
  assert.doesNotMatch(codigo, /eval\(|new Function|localStorage\.setItem/);
  assert.doesNotMatch(codigo, /innerHTML\s*=\s*(?!'')/, 'innerHTML só para limpar');
  assert.doesNotMatch(codigo, /insertAdjacentHTML|outerHTML/);
  assert.match(codigo, /\/produtos_prontos\/testar/);
  assert.match(codigo, /versao/);
  const T = require('../js/produtos_prontos.js');
  assert.equal(T.idDoNome('Fita de LED', []), 'fita_de_led');
  assert.equal(T.idDoNome('Fita de LED', ['fita_de_led']), 'fita_de_led_2');
  assert.equal(T.idDoNome('3 Prateleiras', []), 'c_3_prateleiras');
  const c = T.aplicarAtalho(T.componenteNovo('Espelho', []), 'area', -20);
  assert.deepEqual([c.cobranca, c.formulas.comprimento, c.formulas.largura], ['m2', 'L-20', 'A-20']);
});

test('idDoNome: acentos, vazio, reservadas, 30 caracteres e sufixos', () => {
  const T = require('../js/produtos_prontos.js');
  assert.equal(T.idDoNome('Puxador Ação Ímã', []), 'puxador_acao_ima');
  assert.equal(T.idDoNome('  --  ', []), 'c');
  assert.equal(T.idDoNome('', ['c']), 'c_2');
  assert.equal(T.idDoNome('Se', []), 'c_se');
  assert.equal(T.idDoNome('max', []), 'c_max');
  assert.equal(T.idDoNome('constructor', []), 'c_constructor');
  const longo = T.idDoNome('Perfil de alumínio anodizado fosco extra longo', []);
  assert.ok(longo.length <= 30, longo);
  assert.match(longo, /^[a-z][a-z0-9_]*[a-z0-9]$/);
  const rep = T.idDoNome('Perfil de alumínio anodizado fosco extra longo', [longo, longo.slice(0, 28) + '_2']);
  assert.ok(rep.length <= 30 && rep.endsWith('_3'), rep);
  assert.equal(T.idDoNome('Fita', ['fita', 'fita_2']), 'fita_3');
  // todo id gerado passa na regra do código do modelo
  for (const n of ['Fita de LED', '3 Prateleiras', 'Ímã', 'e', 'a-b-c', 'Ñandú 2000 X']) assert.match(T.idDoNome(n, []), /^[a-z][a-z0-9_]{0,29}$/);
});

test('componenteNovo e aplicarAtalho: padrão, folga, quantidade mantida, folga inválida', () => {
  const T = require('../js/produtos_prontos.js');
  const c = T.componenteNovo('Espelho', ['espelho']);
  assert.equal(c.id, 'espelho_2');
  assert.equal(c.nome, 'Espelho');
  assert.equal(c.tipo, 'produto');
  assert.equal(c.papel, 'ferragem');
  assert.equal(c.origem, 'cadastro');
  assert.equal(c.cobranca, 'unidade');
  assert.deepEqual(c.formulas, { quantidade: '1', comprimento: '', largura: '', espessura: '', condicao: '' });
  const p = T.aplicarAtalho({ ...c, formulas: { ...c.formulas, quantidade: '2', condicao: 'L > 100' } }, 'perimetro', 5);
  assert.equal(p.cobranca, 'metro');
  assert.equal(p.formulas.comprimento, '2*(L+A)+5');
  assert.equal(p.formulas.largura, '');
  assert.equal(p.formulas.quantidade, '2');
  assert.equal(p.formulas.condicao, 'L > 100');
  const u = T.aplicarAtalho(p, 'unidade', '');
  assert.deepEqual([u.cobranca, u.formulas.comprimento], ['unidade', '']);
  assert.throws(() => T.aplicarAtalho(c, 'largura', 'abc'), /Folga inválida/);
  assert.equal(c.formulas.comprimento, '', 'não muda o original');
});

test('linhasDoTeste: medidas, removido e resposta vazia', () => {
  const T = require('../js/produtos_prontos.js');
  const linhas = T.linhasDoTeste({ componentes: [
    { nome: 'Espelho', produto: 'ESPELHO 4MM', quantidade: 1, comprimento: 980, largura: 580, espessura: 4, valor: 120.5, removido: false },
    { nome: 'Fita', produto: 'FITA LED', quantidade: 2, comprimento: 1000, largura: null, espessura: null, valor: 30, removido: false },
    { nome: 'Puxador', produto: 'PUX', quantidade: 3, comprimento: null, largura: null, espessura: null, valor: 9 },
    { nome: 'Tirado', produto: 'X', quantidade: null, comprimento: null, largura: null, espessura: null, valor: null, removido: true }
  ] });
  assert.deepEqual(linhas, [
    { nome: 'Espelho', produto: 'ESPELHO 4MM', quantidade: 1, medidas: '980 × 580 × 4 mm', valor: 120.5, removido: false },
    { nome: 'Fita', produto: 'FITA LED', quantidade: 2, medidas: '1000 mm', valor: 30, removido: false },
    { nome: 'Puxador', produto: 'PUX', quantidade: 3, medidas: '', valor: 9, removido: false },
    { nome: 'Tirado', produto: 'X', quantidade: null, medidas: '', valor: null, removido: true }
  ]);
  assert.deepEqual(T.linhasDoTeste(null), []);
  assert.deepEqual(T.linhasDoTeste({}), []);
});

test('lerNumero, errosDoModelo, camposDaFrase e corpoDoTeste', () => {
  const T = require('../js/produtos_prontos.js');
  assert.equal(T.lerNumero(''), null);
  assert.equal(T.lerNumero(' 12 '), 12);
  assert.equal(T.lerNumero('1,5'), 1.5);
  assert.equal(T.lerNumero('-3'), -3);
  assert.ok(Number.isNaN(T.lerNumero('1a')));

  const def = T.definicaoNova();
  def.componentes.push(T.componenteNovo('Espelho', []));
  def.componentes[0].produto = 'ESPELHO';
  def.perguntas.push({ codigo: 'gavetas', rotulo: 'Gavetas', tipo: 'numero', min: 0, max: 4, padrao: 1, inteiro: true });
  def.frase = 'Espelho {L} x {A}';
  assert.deepEqual(T.errosDoModelo({ nome: 'Espelho', percentual: '10', definicao: def }), []);
  const erros = T.errosDoModelo({ nome: '', percentual: '999', definicao: { ...def, componentes: [] } });
  assert.ok(erros.some(e => /nome do modelo/.test(e)));
  assert.ok(erros.some(e => /pelo menos um componente/.test(e)));

  assert.deepEqual(T.camposDaFrase(def), ['{A}', '{L}', '{gavetas}', '[gavetas: texto]', '[#espelho: texto]']);
  const comP = { ...def, medidas: { ...def.medidas, P: { usa: true, min: 1, max: 10, padrao: 5 } } };
  assert.ok(T.camposDaFrase(comP).includes('{P}'));

  const corpo = T.corpoDoTeste({ percentual: ' 10 ', definicao: def },
    { L: '1000', A: ' 600 ', P: '50', respostas: { gavetas: '2' }, cores: { x: 'Preto' } });
  assert.equal(corpo.percentual, '10');
  assert.equal(corpo.definicao, def);
  assert.equal(corpo.item.largura, 1000);
  assert.equal(corpo.item.altura, 600);
  assert.equal(corpo.item.profundidade, undefined, 'sem P quando o modelo não usa');
  assert.equal(corpo.item.qtd, 1);
  assert.deepEqual(corpo.item.pp, { respostas: { gavetas: 2 }, cores: { x: 'Preto' } });
  const c2 = T.corpoDoTeste({ percentual: '0', definicao: comP }, { L: '1000', A: '600', P: '50', respostas: {}, cores: {} });
  assert.equal(c2.item.profundidade, 50);
});

test('mensagemDeErro: 413, 409 alterado, lista do servidor e sem conexão', () => {
  const T = require('../js/produtos_prontos.js');
  const e413 = Object.assign(new Error('Erro HTTP 413'), { status: 413 });
  assert.match(T.mensagemDeErro(e413).texto, /grande demais/);
  assert.match(T.mensagemDeErro(e413).texto, /reduza/i);
  const alt = Object.assign(new Error('O modelo foi alterado por outra pessoa.'), { status: 409, dados: { erro: 'alterado' } });
  assert.equal(T.mensagemDeErro(alt).recarregar, true);
  const rep = Object.assign(new Error('Já existe um modelo chamado "X".'), { status: 409, dados: { error: 'Já existe' } });
  assert.equal(T.mensagemDeErro(rep).recarregar, false);
  const v = Object.assign(new Error('a b'), { status: 400, dados: { erros: ['a', 'b'] } });
  assert.deepEqual(T.mensagemDeErro(v).lista, ['a', 'b']);
  assert.match(T.mensagemDeErro(new Error('Sem conexão. Tente de novo.')).texto, /Sem conexão/);
});

test('códigos gravados: travadosDe marca perguntas, opções e cores (não cálculos nem componentes) e o aviso é o combinado', () => {
  const T = require('../js/produtos_prontos.js');
  const def = T.definicaoNova();
  def.perguntas.push({ codigo: 'luz', rotulo: 'Luz', tipo: 'escolha', padrao: 'a', opcoes: [{ codigo: 'a', rotulo: 'A', produto: 'X' }] });
  def.cores.push({ codigo: 'moldura', rotulo: 'Moldura' });
  def.calculos.push({ codigo: 'c1', formula: 'L' });
  def.componentes.push(T.componenteNovo('Fita', []));
  const t = T.travadosDe(def);
  assert.ok(t.has(def.perguntas[0]) && t.has(def.perguntas[0].opcoes[0]) && t.has(def.cores[0]));
  assert.ok(!t.has(def.calculos[0]) && !t.has(def.componentes[0]));
  assert.equal(T.travadosDe(null).size, 0);
  assert.equal(T.AVISO_TRAVADO, 'Já usado em orçamentos: para mudar, duplique o modelo e inative este.');
  const js = semComentarios(ler('js/produtos_prontos.js'));
  assert.match(js, /forcar: true/, 'Recarregar só limpa o "sujo" depois de reabrir');
});

test('alvoDoErro: acha a seção, o item (por nome ou número) e o campo que a mensagem aponta', () => {
  const { alvoDoErro } = require('../js/produtos_prontos');
  assert.deepEqual(alvoDoErro('Frase: o campo "led" não é uma medida nem uma pergunta do modelo.'), { secao: 'frase' });
  assert.deepEqual(alvoDoErro('Informe o nome do modelo.'), { secao: 'nome' });
  assert.deepEqual(alvoDoErro('Percentual do modelo: use de 0 a 100, com até 2 casas.'), { secao: 'percentual' });
  assert.deepEqual(alvoDoErro('Largura (L): o padrão precisa ficar entre o mínimo e o máximo.'), { secao: 'medida', chave: 'L', rotulo: 'Largura (L)' });
  assert.deepEqual(alvoDoErro('O modelo precisa de pelo menos um componente.'), { secao: 'componentes' });
  assert.deepEqual(alvoDoErro('Componente "Fita": comprimento usa a variável "x", que não existe ou vem depois.'), { secao: 'componente', nome: 'Fita', campo: 'comprimento' });
  assert.deepEqual(alvoDoErro('Componente 3: informe a fórmula de quantidade.'), { secao: 'componente', indice: 2, campo: 'quantidade' });
  assert.equal(alvoDoErro('Componente "Touch": a cor "azul" não está nas cores do modelo.').campo, 'cor');
  assert.equal(alvoDoErro('Componente "Fonte": informe de onde vem o produto (cadastro ou pergunta).').campo, 'produto');
  assert.equal(alvoDoErro('Componente "Fita": a condição usa "P", mas o modelo não usa profundidade.').campo, 'condicao');
  assert.deepEqual(alvoDoErro('Pergunta "LED": código "Led" inválido (comece com letra minúscula).'), { secao: 'pergunta', nome: 'LED', campo: 'codigo' });
  assert.deepEqual(alvoDoErro('Cor 2: código repetido.'), { secao: 'cor', indice: 1 });
  assert.deepEqual(alvoDoErro('Cálculo "metros": a fórmula compila mal.'), { secao: 'calculo', nome: 'metros', campo: 'formula' });
  assert.equal(alvoDoErro('A lista de perguntas é inválida.'), null);
  assert.equal(alvoDoErro(''), null);
});

test('erros em vermelho: o CSS pinta o item e o campo no tom da caixa de erros e o script liga as mensagens aos campos', () => {
  const css = ler('css/produtos_prontos.css'), js = ler('js/produtos_prontos.js');
  assert.match(css, /\.pp-erro-campo\s*\{[^}]*var\(--danger-color\)/);
  assert.match(css, /\.pp-erro-item\s*\{[^}]*var\(--danger-color\)/);
  for (const trecho of ['desmarcarErros', 'alvosDoErro', 'revalidarAoVivo', 'mostrarErrosLocais', "classList.add(x.campo ? 'pp-erro-campo' : 'pp-erro-item')"]) assert.ok(js.includes(trecho), trecho);
});
