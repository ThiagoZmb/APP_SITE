// Estrutura de alumínio e vidro: menu da peça (js/estrutura_menu.js) e painéis de propriedades, peças e materiais
// (js/estrutura_paineis.js), com o DOM de mentira do montador. Caixa 800 × 1200 × 400, seção 20 × 20, P20 Bronze.
// Ids da caixa: montantes 1 a 4 (y), travessas 5 a 8 (x), profundidade 9 a 12 (z).
const test = require('node:test');
const assert = require('node:assert');
const E = require('../calculo/estrutura.js');
const P = require('../calculo/estrutura_pecas.js');
const Menu = require('../js/estrutura_menu.js');
const Paineis = require('../js/estrutura_paineis.js');
const { domFalso } = require('./apoio/telaMontador.js');

const semSecao = () => null;
const caixa = (secaoDe = semSecao) => E.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 } }, secaoDe).estrutura;
const desenho = { largura: 20, altura: 20, contorno: [[0, 0], [20, 0], [20, 20], [0, 20]], vazados: [] };
const comDesenho = p => (p === 'P20' || p === 'P30' ? desenho : null);
const catalogo = { barras: [{ produto: 'P20', classe: 'Perfil' }, { produto: 'P30', classe: 'Perfil' }, { produto: 'P40', classe: 'Perfil AC' }], vidros: ['Incolor 4', 'Fumê 6'], leds: ['Fita LED', 'Perfil LED 2'], acessorios: ['Fonte 12V', 'Dobradiça'], acabamentosGerais: ['Bronze', 'Preto'] };
const espera = () => new Promise(r => setImmediate(r));

// painel ligado a uma estrutura em memória: aplicar guarda o resultado e troca a estrutura quando ok
function painel({ est, sel = null, secaoDe = semSecao } = {}) {
  const { no, doc, todos } = domFalso();
  const estado = { est, sel, aplicados: [] };
  const ctx = {
    estrutura: () => estado.est, selecionado: () => estado.sel, catalogo: () => catalogo, secaoDe,
    aplicar(r) { estado.aplicados.push(r); if (r && r.ok) estado.est = r.estrutura; },
    selecionar(id) { estado.sel = id; },
    acabamentos: produto => Promise.resolve(produto === 'P30' ? ['Natural', 'Preto'] : ['Bronze', 'Preto'])
  };
  const ctl = Paineis.ligar({ doc, ctx });
  const corpo = () => no(Paineis.IDS.corpo);
  const nos = () => todos(corpo());
  const textos = () => nos().map(n => n.textContent).filter(Boolean);
  const campo = rotulo => {
    const l = nos().find(n => n.tag === 'label' && n.children[0] && n.children[0].textContent === rotulo);
    assert.ok(l, `campo ${rotulo}`);
    return l.children[1];
  };
  const temCampo = rotulo => nos().some(n => n.tag === 'label' && n.children[0] && n.children[0].textContent === rotulo);
  const botao = texto => { const b = nos().find(n => n.tag === 'button' && n.textContent === texto); assert.ok(b, `botão ${texto}`); return b; };
  const mudar = (c, v) => { if (c.type === 'checkbox') c.checked = v; else c.value = v; c.disparar('change'); };
  const opcoes = c => c.children.map(o => o.value);
  return { no, estado, ctl, corpo, nos, textos, campo, temCampo, botao, mudar, opcoes };
}

test('menu da barra: Girar, Virar, ligação mostra a outra opção, Bloquear/Apagar; vazio só com bloqueadas', () => {
  const feitos = [];
  const acoes = {};
  for (const k of ['girar', 'virar', 'trocarPerfil', 'duplicar', 'copiar', 'bloquear', 'apagar', 'desbloquearTudo']) acoes[k] = () => feitos.push(k);
  acoes.mudarLigacao = (ponta, tipo) => feitos.push(`ligacao ${ponta} ${tipo}`);
  const est = E.mudarLigacao(caixa(), 5, 'fim', '45', semSecao).estrutura;
  const barra = est.barras.find(b => b.id === 5);
  const l = Menu.itens({ id: 5, tipo: 'barra', armada: null, barra, haBloqueadas: false, acoes });
  assert.deepEqual(l.map(i => i.rotulo), ['Girar 90°', 'Virar', 'Trocar perfil…', 'Ligação no início: 45°', 'Ligação no fim: 90°', 'Duplicar', 'Copiar', 'Bloquear', 'Apagar']);
  l.forEach(i => i.fn());
  assert.deepEqual(feitos, ['girar', 'virar', 'trocarPerfil', 'ligacao ini 45', 'ligacao fim 90', 'duplicar', 'copiar', 'bloquear', 'apagar']);
  assert.equal(l.find(i => i.rotulo === 'Apagar').perigo, true);
  // cópia armada desta barra: marca o Copiar
  assert.equal(Menu.itens({ id: 5, tipo: 'barra', armada: { id: 5 }, barra, acoes }).find(i => i.rotulo === 'Copiar').icone, '✔');
  // vidro, LED e acessório: só Apagar
  for (const tipo of ['vidro', 'led', 'acessorio']) assert.deepEqual(Menu.itens({ id: 13, tipo, armada: null, acoes }).map(i => i.rotulo), ['Apagar']);
  // vazio: Desbloquear tudo só se há bloqueadas
  assert.deepEqual(Menu.itens({ id: null, tipo: null, armada: null, haBloqueadas: false, acoes }), []);
  const vazio = Menu.itens({ id: null, tipo: null, armada: null, haBloqueadas: true, acoes });
  assert.deepEqual(vazio.map(i => i.rotulo), ['Desbloquear tudo']);
  feitos.length = 0; vazio[0].fn();
  assert.deepEqual(feitos, ['desbloquearTudo']);
});

test('painel da barra: trocar o acabamento aplica Estrutura.trocarProduto; perfil sem desenho mostra Medidas da seção', async () => {
  const t = painel({ est: caixa(), sel: 5 });
  t.ctl.mostrar('peca');
  assert.equal(t.no(Paineis.IDS.titulo).textContent, 'Propriedades');
  assert.ok(t.textos().includes('Barra nº 5'));
  // dados: corte e Altura × Largura × Profundidade da barra (travessa de baixo, atrás)
  assert.ok(t.textos().includes('1160 mm'));
  assert.ok(t.textos().includes('Altura 20 × Largura 1160 × Profundidade 20 mm'));
  // perfil: o do cadastro, com a barra escolhida
  assert.deepEqual(t.opcoes(t.campo('Perfil')), ['P20', 'P30', 'P40']);
  assert.equal(t.campo('Perfil').value, 'P20');
  // P20 sem desenho na biblioteca: Medidas da seção (mm) com Altura e Largura digitadas
  assert.ok(t.textos().includes('Medidas da seção (mm)'));
  assert.equal(t.campo('Altura').value, '20');
  assert.equal(t.campo('Largura').value, '20');
  t.mudar(t.campo('Largura'), '25');
  assert.deepEqual(t.estado.aplicados.at(-1), E.digitarSecao(caixa(), 'P20', { largura: '25', altura: '20' }));
  // acabamento: as opções chegam depois (ctx.acabamentos); trocar aplica trocarProduto só nesta barra
  t.estado.est = caixa(); t.estado.aplicados.length = 0;
  t.ctl.mostrar('peca');
  await espera();
  const acab = t.campo('Acabamento');
  assert.deepEqual(t.opcoes(acab), ['', 'Bronze', 'Preto']);
  assert.equal(acab.value, 'Bronze');
  t.mudar(acab, 'Preto');
  assert.equal(t.estado.aplicados.length, 1);
  assert.deepEqual(t.estado.aplicados[0], E.trocarProduto(caixa(), [5], 'P20', 'Preto', undefined, semSecao));
  assert.deepEqual(t.estado.est.barras.filter(b => b.acabamento === 'Preto').map(b => b.id), [5]);
  // ligação de cada ponta e giro
  t.ctl.mostrar('peca');
  t.mudar(t.campo('Ligação no início'), '45');
  assert.equal(t.estado.est.barras.find(b => b.id === 5).ini.ligacao, '45');
  t.ctl.mostrar('peca');
  t.botao('Girar 90°').disparar('click');
  assert.equal(t.estado.est.barras.find(b => b.id === 5).giro, 90);
  t.ctl.mostrar('peca');
  t.mudar(t.campo('Espelhar'), true);
  assert.equal(t.estado.est.barras.find(b => b.id === 5).virar, true);
  // com desenho na biblioteca: sem Medidas da seção
  const d = painel({ est: caixa(comDesenho), sel: 5, secaoDe: comDesenho });
  d.ctl.mostrar('peca');
  assert.ok(!d.textos().includes('Medidas da seção (mm)'));
  assert.ok(!d.temCampo('Altura'));
  // trocar para um perfil sem desenho nem medida digitada pede a seção antes de aplicar
  d.mudar(d.campo('Perfil'), 'P40');
  assert.equal(d.estado.aplicados.length, 0);
  assert.ok(d.textos().includes('Medidas da seção (mm)'));
  assert.ok(d.nos().some(n => n.className === 'mv-aviso' && n.textContent === 'O perfil P40 não tem desenho na biblioteca: informe a altura e a largura da seção (mm).'));
  d.mudar(d.campo('Altura'), '30');
  assert.equal(d.estado.aplicados.length, 0);
  d.mudar(d.campo('Largura'), '40');
  assert.deepEqual(d.estado.aplicados, [E.trocarProduto(caixa(comDesenho), [5], 'P40', 'Bronze', { largura: '40', altura: '30' }, comDesenho)]);
  assert.equal(d.estado.est.barras.find(b => b.id === 5).produto, 'P40');
  assert.ok(!t.textos().join(' ').includes('R$'));
});

test('painel do vidro, LED e acessório: campos editáveis e a medida calculada', () => {
  let est = P.inserirVidro(caixa(), 'xy', 600, 400, 'Incolor 4', semSecao).estrutura;   // 13
  est = P.inserirLed(est, [8], 'Fita LED', null).estrutura;                              // 14
  est = P.inserirAcessorio(est, 'Dobradiça', '4').estrutura;                             // 15
  const t = painel({ est, sel: 13 });
  t.ctl.mostrar('peca');
  assert.ok(t.textos().includes('Vidro nº 13'));
  assert.ok(t.nos().some(n => n.className === 'mv-aviso' && n.textContent === 'Vidro nº 13: informe a profundidade do canal.'));
  assert.equal(t.campo('Canal (mm)').value, '');
  t.mudar(t.campo('Canal (mm)'), '8');
  assert.deepEqual(t.estado.aplicados.at(-1), P.editarVidro(est, 13, 'canal', '8'));
  t.ctl.mostrar('peca');
  assert.ok(t.textos().includes('Altura 774 × Largura 1174 mm'));
  for (const [rotulo, valor] of [['Espessura (mm)', '4'], ['Folga (mm)', '2'], ['Recuo (mm)', '0']]) assert.equal(t.campo(rotulo).value, valor);
  assert.equal(t.campo('Montagem').value, 'encaixado');
  t.mudar(t.campo('Vidro'), 'Fumê 6');
  assert.equal(t.estado.est.vidros[0].produto, 'Fumê 6');
  // LED
  t.estado.sel = 14; t.ctl.mostrar('peca');
  assert.ok(t.textos().includes('LED nº 14'));
  assert.ok(t.textos().includes('1,16 m'));
  // produto do LED vem da lista leds do catálogo (classe Perfil), não dos acessórios
  assert.deepEqual(t.opcoes(t.campo('LED')), ['Fita LED', 'Perfil LED 2']);
  t.mudar(t.campo('LED'), 'Perfil LED 2');
  assert.equal(t.estado.est.leds[0].produto, 'Perfil LED 2');
  t.ctl.mostrar('peca');
  t.mudar(t.campo('Comprimento (mm)'), '2000');
  assert.equal(t.estado.est.leds[0].comprimento, 2000);
  // acessório
  t.estado.sel = 15; t.ctl.mostrar('peca');
  assert.deepEqual(t.opcoes(t.campo('Acessório')), ['Fonte 12V', 'Dobradiça']);
  assert.equal(t.campo('Quantidade').value, '4');
  t.mudar(t.campo('Quantidade'), '6');
  assert.equal(t.estado.est.acessorios[0].quantidade, 6);
  assert.ok(!t.textos().join(' ').includes('R$'));
});

test('lista de materiais: grupo P20 Bronze, 9,28 m, cortes, pendências e o texto da próxima etapa; nenhum R$', () => {
  const t = painel({ est: caixa() });
  t.ctl.mostrar('materiais');
  assert.equal(t.no(Paineis.IDS.titulo).textContent, 'Materiais');
  assert.deepEqual(t.textos(), [
    'Perfis', 'P20 Bronze', '12 barras · 9,28 m',
    'Corte 1160 mm (90°/90°) × 4', 'Corte 800 mm (90°/90°) × 4', 'Corte 360 mm (90°/90°) × 4',
    'Preço e item no orçamento: próxima etapa.'
  ]);
  // vidro sem canal (pendência) e um com medida, LED e acessório
  let est = P.inserirVidro(caixa(), 'xy', 600, 400, 'Incolor 4', semSecao).estrutura;   // 13 sem canal
  est = P.inserirVidro(est, 'xz', 600, 700, 'Incolor 4', semSecao).estrutura;            // 14
  est = P.editarVidro(est, 14, 'montagem', 'sobreposto').estrutura;
  est = P.inserirLed(est, [8], 'Fita LED', 'Branco frio').estrutura;
  est = P.inserirAcessorio(est, 'Dobradiça', '4').estrutura;
  t.estado.est = est;
  t.ctl.mostrar('materiais');
  assert.deepEqual(t.textos(), [
    'Perfis', 'P20 Bronze', '12 barras · 9,28 m',
    'Corte 1160 mm (90°/90°) × 4', 'Corte 800 mm (90°/90°) × 4', 'Corte 360 mm (90°/90°) × 4',
    'Vidros', 'Incolor 4 · 4 mm · sobreposto', '0,48 m²', 'Profundidade 400 × Largura 1200 mm × 1',
    'LED', 'Fita LED Branco frio: 1,16 m',
    'Acessórios', 'Dobradiça: 4 un.',
    'Pendências', 'Vidro nº 13: informe a profundidade do canal.',
    'Preço e item no orçamento: próxima etapa.'
  ]);
  assert.deepEqual(t.nos().filter(n => n.className === 'mv-aviso').map(n => n.textContent), ['Vidro nº 13: informe a profundidade do canal.']);
  assert.ok(!t.textos().join(' ').includes('R$'));
});

test('marcar duas barras e trocar perfil das marcadas muda as duas num só passo', async () => {
  const est = E.bloquear(caixa(comDesenho), 7);
  const t = painel({ est, secaoDe: comDesenho });
  t.ctl.mostrar('lista');
  assert.equal(t.no(Paineis.IDS.titulo).textContent, 'Peças da estrutura');
  // peças numeradas, cadeado e Desbloquear
  assert.ok(t.textos().includes('Barra nº 5 · P20 Bronze'));
  assert.ok(t.textos().includes('🔒 Barra nº 7 · P20 Bronze'));
  t.botao('Barra nº 5 · P20 Bronze').disparar('click');
  assert.equal(t.estado.sel, 5);
  t.botao('Desbloquear nº 7').disparar('click');
  assert.deepEqual(t.estado.aplicados.at(-1), { ok: true, estrutura: E.bloquear(est, 7, false) });
  t.estado.est = est; t.estado.aplicados.length = 0;
  t.ctl.mostrar('lista');
  assert.equal(t.botao('Desbloquear tudo').textContent, 'Desbloquear tudo');
  const trocar = t.botao('Trocar perfil e acabamento das marcadas');
  assert.equal(trocar.disabled, true);
  t.mudar(t.campo('Marcar barra nº 5'), true);
  t.mudar(t.campo('Marcar barra nº 6'), true);
  t.mudar(t.campo('Novo perfil'), 'P30');
  await espera();
  assert.deepEqual(t.opcoes(t.campo('Novo acabamento')), ['', 'Natural', 'Preto']);
  t.mudar(t.campo('Novo acabamento'), 'Natural');
  const botaoAgora = t.botao('Trocar perfil e acabamento das marcadas');
  assert.equal(botaoAgora.disabled, false);
  botaoAgora.disparar('click');
  assert.equal(t.estado.aplicados.length, 1);
  assert.deepEqual(t.estado.aplicados[0], E.trocarProduto(est, [5, 6], 'P30', 'Natural', undefined, comDesenho));
  assert.deepEqual(t.estado.est.barras.filter(b => b.produto === 'P30').map(b => [b.id, b.acabamento]), [[5, 'Natural'], [6, 'Natural']]);
  // depois da troca as marcas se limpam
  t.ctl.mostrar('lista');
  assert.equal(t.campo('Marcar barra nº 5').checked, false);
  assert.ok(!t.textos().join(' ').includes('R$'));
});

// no navegador select.children/options são HTMLCollection (sem .map): só neste teste o select de mentira imita isso
function colecao(lista) {
  const c = { get length() { return lista.length; }, [Symbol.iterator]: () => lista[Symbol.iterator]() };
  return new Proxy(c, { get: (alvo, k) => (typeof k === 'string' && /^\d+$/.test(k) ? lista[Number(k)] : alvo[k]) });
}
function domComColecao() {
  const base = domFalso();
  const criar = base.doc.createElement;
  base.doc.createElement = tag => {
    const n = criar(tag);
    if (tag !== 'select') return n;
    const itens = [];
    n.appendChild = c => { itens.push(c); return c; };
    Object.defineProperty(n, 'children', { get: () => colecao(itens) });
    Object.defineProperty(n, 'options', { get: () => colecao(itens) });
    return n;
  };
  return base;
}

test('acabamento com HTMLCollection (navegador): as opções chegam e nenhuma rejeição fica solta', async () => {
  const soltas = [];
  const aoRejeitar = e => soltas.push(e);
  process.on('unhandledRejection', aoRejeitar);
  try {
    const { no, doc } = domComColecao();
    const estado = { est: caixa(), sel: 5 };
    const ctx = {
      estrutura: () => estado.est, selecionado: () => estado.sel, catalogo: () => catalogo, secaoDe: semSecao,
      aplicar(r) { if (r && r.ok) estado.est = r.estrutura; }, selecionar() {},
      acabamentos: () => Promise.resolve(['Bronze', 'Preto', 'Natural'])
    };
    Paineis.ligar({ doc, ctx }).mostrar('peca');
    await espera(); await espera();
    const percorrer = n => [n, ...Array.from(n.children || []).flatMap(percorrer)];
    const label = percorrer(no(Paineis.IDS.corpo)).find(n => n.tag === 'label' && Array.from(n.children)[0].textContent === 'Acabamento');
    assert.ok(label, 'campo Acabamento');
    const sel = Array.from(label.children)[1];
    assert.equal(typeof sel.children.map, 'undefined');
    assert.deepEqual(Array.from(sel.children, o => o.value), ['', 'Bronze', 'Preto', 'Natural']);
    assert.equal(sel.value, 'Bronze');
    assert.deepEqual(soltas, []);
  } finally {
    process.off('unhandledRejection', aoRejeitar);
  }
});

test('Medidas mostra a dica', () => {
  const t = painel({ est: caixa() });
  t.ctl.mostrar('estrutura');
  assert.ok(t.textos().includes('Ao mudar a medida total, as peças se ajustam na proporção.'));
  const dica = t.nos().find(n => n.textContent === 'Ao mudar a medida total, as peças se ajustam na proporção.');
  assert.equal(dica.tag, 'p');
});
