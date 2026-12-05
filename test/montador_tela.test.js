// Montador de móveis: camada na tela de orçamentos (montador_tela.js) e ligação em orcamentos.html.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../calculo/movel.js');
const T = require('../montador_tela.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8').replace(/\r\n/g, '\n');
const fonte = fs.readFileSync(path.join(__dirname, '..', 'montador_tela.js'), 'utf8');

// DOM de mentira: só o que a camada usa
function tela({ guardado = {}, webgl = false } = {}) {
  const nos = new Map(), aplicados = [];
  function criar(tag = 'div') {
    const ouvintes = {};
    return {
      tag, children: [], textContent: '', className: '', type: '', value: '', checked: false, disabled: false, hidden: false, style: {},
      appendChild(c) { this.children.push(c); return c; },
      replaceChildren(...c) { this.children = c; },
      setAttribute(k, v) { this[k] = v; },
      addEventListener(t, f) { (ouvintes[t] = ouvintes[t] || []).push(f); },
      disparar(t, e = {}) { (ouvintes[t] || []).forEach(f => f({ type: t, preventDefault() {}, ...e })); },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 })
    };
  }
  const no = id => { if (!nos.has(id)) { const n = criar(); n.id = id; nos.set(id, n); } return nos.get(id); };
  const doc = { getElementById: no, createElement: criar, addEventListener() {} };
  const mapa = new Map(Object.entries(guardado));
  const armazem = { getItem: k => mapa.get(k) ?? null, setItem: (k, v) => mapa.set(k, v) };
  const ctl = T.ligar({ doc, armazem, deps: { aplicar: async g => { aplicados.push(g); }, webgl: () => webgl, confirmar: () => true, depois: f => f() } });
  const todos = n => [n, ...n.children.flatMap(todos)];
  const textos = id => todos(no(id)).map(n => n.textContent).filter(Boolean);
  const achar = (id, rotulo) => {
    const l = todos(no(id)).find(n => n.tag === 'label' && n.children[0] && n.children[0].textContent === rotulo);
    assert.ok(l, `campo ${rotulo} em ${id}`);
    return l.children[1];
  };
  const botao = (id, texto) => { const b = todos(no(id)).find(n => n.tag === 'button' && n.textContent === texto); assert.ok(b, `botão ${texto} em ${id}`); return b; };
  const mudar = (campo, valor) => { campo.value = valor; campo.disparar('change'); };
  const criarMovel = (a = '1200', l = '800', p = '450', modelo = 'caixote') => {
    no('mv-abrir').disparar('click');
    Object.entries({ 'mv-altura': a, 'mv-largura': l, 'mv-profundidade': p, 'mv-modelo': modelo }).forEach(([id, v]) => { no(id).value = v; });
    no('mv-criar').disparar('click');
  };
  const rascunho = () => M.restaurar(mapa.get('montador_movel_rascunho'));
  return { no, ctl, mapa, aplicados, textos, achar, botao, mudar, criarMovel, rascunho };
}

test('botão "Montar móvel" só em giro, basculante e frente de gaveta', () => {
  const t = tela();
  for (const [frente, escondido] of [['Porta de giro', false], ['Porta basculante', false], ['Frente de gaveta', false], ['Porta de Correr', true], ['Serralheria', true], ['Avulso', true]]) {
    t.ctl.mostrar(frente);
    assert.equal(t.no('mv-formulario').hidden, escondido, frente);
  }
});
test('começo: medida inválida mostra mensagem; medida certa cria o móvel e grava o rascunho', () => {
  const t = tela();
  t.criarMovel('', '800');
  assert.match(t.no('mv-erro').textContent, /altura/);
  assert.equal(t.rascunho(), null);
  t.criarMovel();
  assert.equal(t.no('mv-inicio').hidden, true);
  assert.equal(t.no('mv-corpo').hidden, false);
  assert.equal(t.rascunho().movel.pecas.length, 5);
});
test('sem WebGL: mensagem no quadro; peças, propriedades e lista continuam funcionando', () => {
  const t = tela();
  t.criarMovel();
  assert.ok(t.textos('mv-quadro').some(s => /WebGL/.test(s)));
  t.botao('mv-pecas', 'Porta').disparar('click');
  t.botao('mv-pecas', 'Porta').disparar('click');
  assert.ok(t.textos('mv-pendentes').includes('2 × Porta de giro · Altura 1190 × Largura 394 · par'));
  assert.ok(t.textos('mv-propriedades').includes('Altura 1190 × Largura 394 mm'));
  t.botao('mv-pendentes', 'Usar').disparar('click');
  assert.equal(t.aplicados[0].qtd, 2);
  assert.equal(t.no('mv-camada').hidden, true, 'usar fecha a camada');
});
test('editar medida do móvel; texto inválido é recusado e o valor anterior fica; desfazer volta', () => {
  const t = tela();
  t.criarMovel();
  t.botao('mv-pecas', 'Porta').disparar('click');
  t.mudar(t.achar('mv-movel', 'Altura (mm)'), '1000');
  assert.equal(t.rascunho().movel.altura, 1000);
  t.mudar(t.achar('mv-movel', 'Altura (mm)'), '12,5');
  assert.equal(t.rascunho().movel.altura, 1000);
  assert.match(t.no('mv-msg').textContent, /altura/);
  assert.equal(t.achar('mv-movel', 'Altura (mm)').value, '1000');
  t.no('mv-desfazer').disparar('click');
  assert.equal(t.rascunho().movel.altura, 1200);
});
test('peça selecionada: editar e apagar; rodapé não muda a frente', () => {
  const t = tela();
  t.criarMovel();
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  t.mudar(t.achar('mv-propriedades', 'Largura (mm)'), '300');
  assert.equal(M.resolver(t.rascunho().movel).blocos.find(b => b.id === 6).x1, 318);
  t.botao('mv-propriedades', 'Apagar').disparar('click');
  assert.equal(t.rascunho().movel.pecas.length, 5);
  t.botao('mv-pecas', 'Porta').disparar('click');
  t.botao('mv-pecas', 'Rodapé').disparar('click');
  assert.deepEqual(t.rascunho().movel.rodape, { altura: 100, recuo: 50 });
  assert.ok(t.textos('mv-movel').some(s => /Altura total com rodapé: 1300 mm/.test(s)));
  assert.ok(t.textos('mv-pendentes').some(s => /Altura 1190 × Largura/.test(s)));
});
test('clique repetido não esconde a prateleira nova atrás da anterior', () => {
  const t = tela();
  t.criarMovel();
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  const p = t.rascunho().movel.pecas.filter(q => q.tipo === 'prateleira');
  assert.equal(p.length, 2);
  assert.notEqual(p[0].pos.mm, p[1].pos.mm);
});
test('tampagem: número fora da faixa é recusado; dobradiça do móvel, por borda e medida fixa', () => {
  const t = tela();
  t.criarMovel();
  t.botao('mv-pecas', 'Porta').disparar('click');
  t.mudar(t.achar('mv-movel', 'Tampagem das portas (mm)'), '99');
  assert.equal(t.rascunho().movel.ferragem.t, 13);
  assert.match(t.no('mv-msg').textContent, /5 a 15/);
  t.mudar(t.achar('mv-movel', 'Dobradiça das portas'), 'curva');
  assert.deepEqual(t.rascunho().movel.ferragem, { tipo: 'curva', t: 3 });
  t.mudar(t.achar('mv-propriedades', 'Borda de baixo'), 'superCurva');
  assert.deepEqual(t.rascunho().movel.frentes[0].bordas.baixo, { tipo: 'superCurva' });
  t.mudar(t.achar('mv-propriedades', 'Largura fixa (mm)'), '200');
  assert.equal(t.rascunho().movel.frentes[0].fixo, 200);
  t.mudar(t.achar('mv-propriedades', 'Largura fixa (mm)'), '');
  assert.equal(t.rascunho().movel.frentes[0].fixo, null);
});
test('rascunho volta ao abrir de novo; corrompido abre no começo; item adicionado marca e fica no rascunho', async () => {
  const t = tela();
  t.criarMovel();
  t.botao('mv-pecas', 'Porta').disparar('click');
  t.botao('mv-pendentes', 'Usar').disparar('click');
  await new Promise(r => setImmediate(r));
  t.ctl.itemAdicionado({ frente: 'Porta de giro', altura: 1190, largura: 790, qtd: 1, detalhes: {} });
  assert.equal(t.rascunho().feitos.length, 1);
  const volta = tela({ guardado: Object.fromEntries(t.mapa) });
  assert.ok(volta.textos('mv-pendentes').includes('Adicionado ✓'));
  const ruim = tela({ guardado: { montador_movel_rascunho: '{x' } });
  ruim.no('mv-abrir').disparar('click');
  assert.equal(ruim.no('mv-inicio').hidden, false);
  assert.equal(ruim.no('mv-corpo').hidden, true);
});
test('orcamentos.html: IDs, scripts na ordem, altura antes da largura e a ligação com o formulário', () => {
  for (const id of ['mv-formulario', 'mv-abrir', 'mv-pendentes', 'mv-camada', 'mv-fechar', 'mv-inicio', 'mv-altura', 'mv-largura', 'mv-profundidade', 'mv-modelo', 'mv-criar', 'mv-erro',
    'mv-corpo', 'mv-pecas', 'mv-quadro', 'mv-msg', 'mv-propriedades', 'mv-movel', 'mv-frente', 'mv-girar', 'mv-abrir-frentes', 'mv-desfazer', 'mv-cotas', 'mv-novo']) assert.ok(html.includes(`id="${id}"`), id);
  const ordem = ['calculo/movel.js', 'calculo/movel_frentes.js', 'montador_envio.js', 'montador3d.js', 'montador_tela.js'].map(s => html.indexOf(`<script src="${s}`));
  assert.ok(ordem.every((p, i) => p > 0 && (!i || p > ordem[i - 1])), String(ordem));
  assert.ok(html.indexOf('id="mv-altura"') < html.indexOf('id="mv-largura"'));
  assert.ok(html.indexOf('id="mv-camada"') > html.indexOf('</form>', html.indexOf('id="form-item"')), 'a camada fica fora do formulário (limparForm esvazia os campos dele)');
  assert.match(html, /montador\.mostrar\(frenteAtual\)/);
  assert.match(html, /async function aplicarFrenteDoMovel\(grupo, memoria\)/);
  assert.match(html, /montador\.itemAdicionado\(item\)/);
  assert.ok(html.includes('montador.css'));
  assert.match(html, /try \{ return window\.MontadorTela/, 'um erro no montador não pode parar a tela de orçamentos');
});
test('a camada não usa innerHTML nem mostra dinheiro', () => {
  assert.equal(/innerHTML/.test(fonte), false);
  assert.equal(/R\$|f-valor|formatCurrency/.test(fonte), false);
});
test('resumo das frentes na camada mostra o aviso de cobertura', () => {
  const t = tela();
  t.criarMovel();
  t.botao('mv-pecas', 'Divisória').disparar('click');
  const m = t.rascunho().movel;
  const F = require('../calculo/movel_frentes.js');
  const duas = F.adicionar(F.adicionar(m, 'porta', 100, 600).movel, 'porta', 700, 600).movel;
  const volta = tela({ guardado: { montador_movel_rascunho: M.serializar(duas) } });
  volta.no('mv-abrir').disparar('click');
  assert.ok(volta.textos('mv-movel').some(s => /Cobertura limitada/.test(s)));
  assert.ok(volta.textos('mv-pendentes').some(s => /Cobertura limitada/.test(s)));
});
