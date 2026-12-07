// Estrutura de alumínio e vidro em orcamentos.html: scripts, camada #es-camada, ligação e os ganchos do montador de MDF
// (js/montador_tela.js, deps.estrutura). Sem deps.estrutura o MDF é o de sempre.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../js/montador_tela.js');
const ET = require('../js/estrutura_tela.js');
const { domFalso } = require('./apoio/telaMontador.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8');

const NOVOS = ['calculo/estrutura.js', 'calculo/estrutura_pecas.js', 'calculo/estrutura_materiais.js', 'calculo/estrutura_salva.js',
  'js/estrutura3d.js', 'js/estrutura_catalogo.js', 'js/estrutura_menu.js', 'js/estrutura_paineis.js', 'js/estrutura_tela.js'];
// ?v= de antes desta entrega: os tocados precisam de um maior
const ANTES = { 'js/desenho3d.js': 202612130000, 'js/montador3d.js': 202612161500, 'js/montador_biblioteca.js': 202612150100,
  'js/montador_salvos.js': 202612150100, 'js/montador_tela.js': 202612161400, 'calculo/perfil_secoes.js': 202612120100 };

const escapar = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function script(src) {
  const re = new RegExp(`<script src="${escapar(src)}\\?v=(\\d+)"></script>`, 'g');
  const achados = [...html.matchAll(re)];
  assert.equal(achados.length, 1, `script ${src} uma vez só`);
  return { pos: achados[0].index, v: Number(achados[0][1]) };
}
// trecho do HTML de um elemento (da tag de abertura até o fechamento correspondente)
function bloco(id) {
  const ini = html.indexOf(`id="${id}"`);
  assert.ok(ini > 0, `elemento ${id}`);
  const abre = html.lastIndexOf('<', ini);
  const tag = html.slice(abre + 1).match(/^\w+/)[0];
  const re = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
  re.lastIndex = abre;
  let nivel = 0, m;
  while ((m = re.exec(html))) {
    nivel += m[0].startsWith('</') ? -1 : 1;
    if (nivel === 0) return html.slice(abre, m.index + m[0].length);
  }
  assert.fail(`fechamento de ${id}`);
}

test('orcamentos.html: scripts da estrutura depois do montador e de desenho3d/perfil_secoes; camada es-camada; botão de tipo', () => {
  const tela = script('js/montador_tela.js');
  let antes = tela.pos;
  for (const src of NOVOS) {
    const s = script(src);
    // estrutura_tela.js subiu depois (revisão final: biblioteca de seções e troca de tipo); estrutura3d.js (cores e arestas)
    // calculo/estrutura.js subiu com eixosDoMover (gizmo de mover); estrutura_salva.js e estrutura_paineis.js com o comprimento da barra
    const subiram = ['js/estrutura_tela.js', 'js/estrutura3d.js', 'calculo/estrutura.js', 'calculo/estrutura_salva.js', 'js/estrutura_paineis.js'];
    if (subiram.includes(src)) assert.ok(s.v > 202612070000, `?v de ${src}`);
    else assert.equal(s.v, 202612070000, `?v de ${src}`);
    assert.ok(s.pos > antes, `${src} na ordem, depois do anterior`);
    antes = s.pos;
  }
  for (const [src, v] of Object.entries(ANTES)) {
    const s = script(src);
    assert.ok(s.v > v, `${src} com ?v novo (${s.v} > ${v})`);
    assert.ok(s.pos < script('calculo/estrutura.js').pos, `${src} antes dos scripts da estrutura`);
  }
  // a ligação (bloco inline de sempre) vem depois de todos os scripts
  const ligacao = html.indexOf('EstruturaTela.ligar(');
  assert.ok(ligacao > script('js/estrutura_tela.js').pos);

  // camada: todos os ids do controlador, uma vez cada, dentro de #es-camada, nas classes do montador
  const camada = bloco('es-camada');
  assert.match(camada, /^<div id="es-camada" class="mv-camada"[^>]*hidden>/);
  for (const id of ET.IDS) {
    assert.equal(html.split(`id="${id}"`).length - 1, 1, `id ${id} uma vez no HTML`);
    assert.ok(camada.includes(`id="${id}"`), `id ${id} dentro de #es-camada`);
  }
  assert.match(bloco('es-perfil'), /^<select/);
  assert.match(bloco('es-acabamento'), /^<select/);
  const secao = bloco('es-secao');
  assert.ok(secao.includes('id="es-secao-altura"') && secao.includes('id="es-secao-largura"'));
  assert.ok(secao.indexOf('es-secao-altura') < secao.indexOf('es-secao-largura'), 'seção: altura antes da largura');
  const cartao = bloco('es-cartao');
  assert.ok(cartao.includes('id="es-painel-titulo"') && cartao.includes('id="es-painel"'));
  const inicio = bloco('es-inicio');
  const [a, l, p] = ['es-altura', 'es-largura', 'es-profundidade'].map(id => inicio.indexOf(`id="${id}"`));
  assert.ok(a > 0 && a < l && l < p, 'Altura, Largura, Profundidade nessa ordem');
  assert.match(bloco('es-partida-caixa'), /aria-pressed="true"/);
  assert.match(bloco('es-partida-vazio'), /aria-pressed="false"/);
  // o canto (45°/90°) não é escolhido no começo: só por ponta, no menu da barra
  assert.doesNotMatch(html, /id="es-ligacao-/);
  assert.doesNotMatch(inicio, /Cantos a/);
  // sem dinheiro e sem mandar nada ao orçamento
  assert.doesNotMatch(camada, /levar|Levar ao orçamento|R\$/i);
  // fora da camada nenhum es-* (a biblioteca e o menu usam os próprios ids)
  assert.equal(html.indexOf('id="es-salvos"'), html.lastIndexOf('id="es-salvos"'));

  // botões de tipo no começo do MDF, antes dos modelos
  const mvInicio = bloco('mv-inicio');
  const iMdf = mvInicio.indexOf('id="mv-tipo-mdf"'), iEst = mvInicio.indexOf('id="mv-tipo-estrutura"'), iModelos = mvInicio.indexOf('class="mv-modelos"');
  assert.ok(iMdf > 0 && iMdf < iEst && iEst < iModelos, 'mv-tipo-mdf, mv-tipo-estrutura e depois .mv-modelos');
  assert.match(bloco('mv-tipo-mdf'), /aria-pressed="true"/);
  assert.match(bloco('mv-tipo-estrutura'), /aria-pressed="false"/);
  assert.match(bloco('mv-tipo-estrutura'), /\shidden[\s>]/, 'escondido até o montador ligar a estrutura');
  // o CSS da camada (só cores do tema) carregado com ?v novo
  const css = html.match(/css\/montador\.css\?v=(\d+)/);
  assert.ok(Number(css[1]) > 202612161400, 'montador.css com ?v novo');
});

test('orcamentos.html: nenhum script inline novo; ligação da estrutura em try/catch', () => {
  // o único <script> sem src continua sendo o bloco de sempre
  const inline = html.match(/<script(?![^>]*\bsrc=)[^>]*>/g) || [];
  assert.equal(inline.length, 1, 'um só <script> sem src');
  // nenhum style="" nem on*="" dentro das camadas novas
  for (const id of ['es-camada', 'mv-inicio']) {
    assert.doesNotMatch(bloco(id), /\sstyle="/, `sem estilo inline em ${id}`);
    assert.doesNotMatch(bloco(id), /\son[a-z]+="/, `sem tratador inline em ${id}`);
  }
  // a ligação: function que devolve null em erro, com catch que só registra
  const m = html.match(/const estrutura = \(\(\) => \{\s*try \{([\s\S]*?)\}\s*catch \(err\) \{([\s\S]*?)\}\s*\}\)\(\);/);
  assert.ok(m, 'ligação da estrutura dentro de try/catch');
  const [, corpo, captura] = m;
  assert.match(corpo, /window\.EstruturaTela \? EstruturaTela\.ligar\(\{ doc: document, armazem: localStorage, deps: \{/);
  assert.match(corpo, /catalogo: EstruturaCatalogo\.criar\(\{ obter: c => fetchAutenticado\(API_BASE \+ c\) \}\)/);
  assert.match(corpo, /biblioteca: \{ enviar: enviarComStatus \}/);
  assert.match(corpo, /secaoDe: m => PerfilSecoes\.porModelo\(m\) \|\| PerfilSecoes\.trilhoPorModelo\(m\) \|\| PerfilSecoes\.puxadorPorModelo\(m\)/);
  assert.match(corpo, /voltarAoMdf: \(\) => montador && montador\.abrirInicio\(\)/);
  // a estrutura carrega a biblioteca de seções dos perfis (a mesma da aba 3D) ao abrir
  assert.match(corpo, /carregarSecoes: carregarSecoesPerfis/);
  assert.match(html, /function carregarSecoesPerfis\(\)/);
  assert.doesNotMatch(corpo, /MontadorTela\.ligar/, 'a do montador fica no try/catch dela');
  assert.match(captura, /console\.error\('Estrutura de alumínio:', err\); return null;/);
  // a estrutura é ligada antes do montador, que a recebe em deps.estrutura
  const iEst = html.indexOf('const estrutura = (() =>'), iMv = html.indexOf('const montador = (() =>');
  assert.ok(iEst > 0 && iEst < iMv, 'estrutura antes do montador');
  assert.match(html.slice(iMv, iMv + 600), /MontadorTela\.ligar\(\{[^]*?deps: \{[^]*?estrutura: estrutura \|\| undefined/);
});

// montador de MDF com o DOM de mentira; estrutura = deps.estrutura (opcional)
function telaMdf(estrutura) {
  const { no, doc } = domFalso();
  const mapa = new Map();
  const armazem = { getItem: k => mapa.get(k) ?? null, setItem: (k, v) => mapa.set(k, v) };
  const menu = { aberto: () => false, fechar() {}, abrir() {} };
  const deps = { aplicar: async () => {}, webgl: () => false, menu, confirmar: () => true, depois: f => f() };
  if (estrutura) deps.estrutura = estrutura;
  const ctl = T.ligar({ doc, armazem, deps });
  return { no, ctl, mapa };
}
function estruturaFalsa(ativa) {
  const chamadas = [];
  return { chamadas, ativa: () => ativa, abrir: () => chamadas.push('abrir'), comecar: () => chamadas.push('comecar') };
}

test('montador_tela sem deps.estrutura: botão de tipo escondido e Montar móvel abre o MDF (comportamento de antes)', () => {
  const t = telaMdf();
  assert.equal(t.no('mv-tipo-estrutura').hidden, true);
  assert.equal(t.no('mv-tipo-mdf').hidden, true, 'sem estrutura não há o que escolher');
  assert.equal(t.no('mv-camada').hidden, true);
  t.no('mv-abrir').disparar('click');
  assert.equal(t.no('mv-camada').hidden, false);
  assert.equal(t.no('mv-inicio').hidden, false);
  // nada de tipo ativo gravado pelo MDF sem a estrutura
  t.no('mv-altura').value = '700'; t.no('mv-largura').value = '600'; t.no('mv-profundidade').value = '500'; t.no('mv-modelo').value = 'caixote';
  t.no('mv-criar').disparar('click');
  assert.equal(t.no('mv-corpo').hidden, false);
  assert.equal(t.mapa.has('montador_tipo_ativo'), false);
  assert.equal(typeof t.ctl.abrirInicio, 'function');
});

test('montador_tela com deps.estrutura ativa: Montar móvel delega; botão Estrutura fecha o MDF e começa a estrutura', () => {
  const est = estruturaFalsa(true);
  const t = telaMdf(est);
  assert.equal(t.no('mv-tipo-estrutura').hidden, false);
  assert.equal(t.no('mv-tipo-mdf').hidden, false);
  // estrutura ativa: Montar móvel abre a estrutura, não o MDF
  t.no('mv-abrir').disparar('click');
  assert.deepEqual(est.chamadas, ['abrir']);
  assert.equal(t.no('mv-camada').hidden, true);

  // estrutura não ativa: Montar móvel abre o MDF de sempre
  const est2 = estruturaFalsa(false);
  const u = telaMdf(est2);
  u.no('mv-abrir').disparar('click');
  assert.deepEqual(est2.chamadas, []);
  assert.equal(u.no('mv-camada').hidden, false);
  // "Estrutura de alumínio": fecha o MDF e começa a estrutura
  u.no('mv-tipo-estrutura').disparar('click');
  assert.equal(u.no('mv-camada').hidden, true);
  assert.deepEqual(est2.chamadas, ['comecar']);
  // "Móvel em MDF": grava o tipo mdf e continua no MDF
  u.ctl.abrirInicio();
  u.no('mv-tipo-mdf').disparar('click');
  assert.equal(u.mapa.get('montador_tipo_ativo'), 'mdf');
  assert.equal(u.no('mv-camada').hidden, false);
  assert.equal(u.no('mv-tipo-mdf')['aria-pressed'], 'true');
  assert.equal(u.no('mv-tipo-estrutura')['aria-pressed'], 'false');
  // criar o móvel de MDF também deixa o MDF ativo
  u.mapa.set('montador_tipo_ativo', 'estrutura');
  u.no('mv-altura').value = '700'; u.no('mv-largura').value = '600'; u.no('mv-profundidade').value = '500'; u.no('mv-modelo').value = 'caixote';
  u.no('mv-criar').disparar('click');
  assert.equal(u.mapa.get('montador_tipo_ativo'), 'mdf');
  assert.equal(u.no('mv-corpo').hidden, false);
});

// revisão final (mudança de propósito): a volta da estrutura não descarta o móvel em montagem; sem móvel, o começo
test('abrirInicio (Estrutura -> MDF): com um móvel em montagem abre o desenho e o rascunho não muda; sem móvel, o começo', () => {
  const t = telaMdf(estruturaFalsa(false));
  t.no('mv-abrir').disparar('click');
  t.no('mv-altura').value = '700'; t.no('mv-largura').value = '600'; t.no('mv-profundidade').value = '500'; t.no('mv-modelo').value = 'caixote';
  t.no('mv-criar').disparar('click');
  assert.equal(t.no('mv-corpo').hidden, false);
  const rascunho = t.mapa.get('montador_movel_rascunho');
  t.no('mv-fechar').disparar('click');
  assert.equal(t.no('mv-camada').hidden, true);
  t.ctl.abrirInicio();
  assert.equal(t.no('mv-camada').hidden, false);
  assert.equal(t.no('mv-inicio').hidden, true, 'não volta ao começo');
  assert.equal(t.no('mv-corpo').hidden, false);
  assert.equal(t.no('mv-titulo-medidas').textContent !== '', true);
  assert.equal(t.mapa.get('montador_movel_rascunho'), rascunho, 'o rascunho guardado é o mesmo');
  // sem móvel em montagem: o começo, com o MDF marcado no par de tipos
  const u = telaMdf(estruturaFalsa(false));
  u.ctl.abrirInicio();
  assert.equal(u.no('mv-inicio').hidden, false);
  assert.equal(u.no('mv-corpo').hidden, true);
  assert.equal(u.no('mv-tipo-mdf')['aria-pressed'], 'true');
  assert.equal(u.no('mv-tipo-estrutura')['aria-pressed'], 'false');
});

test('MDF -> Estrutura -> MDF: o botão de tipo não apaga o móvel em montagem', () => {
  const est = estruturaFalsa(false);
  const t = telaMdf(est);
  t.no('mv-abrir').disparar('click');
  t.no('mv-altura').value = '700'; t.no('mv-largura').value = '600'; t.no('mv-profundidade').value = '500'; t.no('mv-modelo').value = 'caixote';
  t.no('mv-criar').disparar('click');
  const rascunho = t.mapa.get('montador_movel_rascunho');
  t.no('mv-tipo-estrutura').disparar('click');
  assert.deepEqual(est.chamadas, ['comecar']);
  assert.equal(t.no('mv-camada').hidden, true);
  assert.equal(t.mapa.get('montador_movel_rascunho'), rascunho);
  t.ctl.abrirInicio(); // "Móvel em MDF" da estrutura
  assert.equal(t.no('mv-corpo').hidden, false);
  assert.equal(t.mapa.get('montador_movel_rascunho'), rascunho);
});
