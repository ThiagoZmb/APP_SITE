// Montador de móveis: lista de frentes pendentes e envio ao formulário do orçamento (montador_envio.js).
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/montador_envio.js');

function criar(tag = 'div') {
  const ouvintes = {};
  return {
    tag, children: [], textContent: '', className: '', type: '', disabled: false,
    appendChild(c) { this.children.push(c); return c; },
    replaceChildren(...c) { this.children = c; },
    addEventListener(t, f) { (ouvintes[t] = ouvintes[t] || []).push(f); },
    disparar(t) { return Promise.all((ouvintes[t] || []).map(f => f({ type: t }))); }
  };
}
const todos = n => [n, ...n.children.flatMap(todos)];
function tela(aplicar) {
  const lista = criar(), chamadas = [];
  const doc = { getElementById: id => id === 'mv-pendentes' ? lista : null, createElement: criar };
  const ctl = E.ligar({ doc, deps: { aplicar: aplicar || (async (g, m) => { chamadas.push([g.chave, m]); }) } });
  const textos = () => todos(lista).map(n => n.textContent).filter(Boolean);
  const botoes = () => todos(lista).filter(n => n.tag === 'button');
  return { lista, ctl, chamadas, textos, botoes };
}
const par = (altura = 1190, qtd = 2) => ({ chave: `Porta de giro|${altura}|394|true|`, frente: 'Porta de giro', altura, largura: 394, qtd, par: true, dobradica: null });
const gaveta = { chave: 'Frente de gaveta|171|490|false|', frente: 'Frente de gaveta', altura: 171, largura: 490, qtd: 4, par: false, dobradica: null };
const item = (g, extra = {}) => ({ frente: g.frente, altura: g.altura, largura: g.largura, qtd: g.qtd,
  valor: 99, detalhes: { perfil: '1036', acabamento: 'Anodizado', cor: 'Preto', puxador: '2015', acabPux: 'Anodizado', corPux: 'Preto', tamanhoPux: '150', revestimento: 'Vidro', corRevest: 'Incolor', divisor: '', posicoesFolhas: ['x'], pares: true }, ...extra });

test('uma linha por grupo, na ordem Altura × Largura, com par e dobradiça', () => {
  const t = tela();
  t.ctl.definir([par(), { ...gaveta }, { chave: 'k', frente: 'Porta de giro', altura: 500, largura: 300, qtd: 1, par: false, dobradica: 'direita' }]);
  for (const s of ['2 × Porta de giro · Altura 1190 × Largura 394 · par', '4 × Frente de gaveta · Altura 171 × Largura 490', '1 × Porta de giro · Altura 500 × Largura 300 · dobradiça direita']) assert.ok(t.textos().includes(s), s);
  assert.equal(t.botoes().length, 3);
  t.ctl.definir([]);
  assert.ok(t.textos().includes('Nenhuma frente no móvel ainda.'));
});
test('Usar aplica o grupo; o item igual marca feito e vira memória das escolhas, sem valor nem posição', async () => {
  const t = tela(); t.ctl.definir([par(), gaveta]);
  await t.botoes()[0].disparar('click');
  assert.deepEqual(t.chamadas[0], [par().chave, null]);
  t.ctl.itemAdicionado(item(par(), { qtd: 3 }));
  assert.equal(t.botoes().length, 2, 'item com quantidade diferente não marca');
  t.ctl.itemAdicionado(item(par()));
  assert.ok(t.textos().includes('Adicionado ✓'));
  assert.equal(t.botoes().length, 1);
  await t.botoes()[0].disparar('click');
  assert.deepEqual(t.chamadas[1][1], { detalhes: { perfil: '1036', acabamento: 'Anodizado', cor: 'Preto', puxador: '2015', acabPux: 'Anodizado', corPux: 'Preto', tamanhoPux: '150', todaExt: '', revestimento: 'Vidro', corRevest: 'Incolor', divisor: '' } });
});
test('item adicionado sem ter usado um grupo não marca nem vira memória', async () => {
  const t = tela(); t.ctl.definir([par()]);
  t.ctl.itemAdicionado(item(par()));
  assert.equal(t.botoes().length, 1);
  await t.botoes()[0].disparar('click');
  assert.equal(t.chamadas[0][1], null);
});
test('mesma medida mantém a marca; medida ou quantidade mudada tira a marca e avisa', async () => {
  const t = tela(); t.ctl.definir([par()]);
  await t.botoes()[0].disparar('click'); t.ctl.itemAdicionado(item(par()));
  t.ctl.definir([par(), gaveta]);
  assert.ok(t.textos().includes('Adicionado ✓'));
  assert.equal(t.textos().some(s => /itens já adicionados/.test(s)), false);
  t.ctl.definir([par(1000), gaveta]);
  assert.equal(t.textos().includes('Adicionado ✓'), false);
  assert.ok(t.textos().includes('O móvel mudou: itens já adicionados ao orçamento não se atualizam sozinhos.'));
  assert.deepEqual(t.ctl.feitos(), []);
});
test('feitos: ida e volta; lista vazia limpa o aviso', () => {
  const t = tela();
  t.ctl.restaurarFeitos([{ chave: par().chave, qtd: 2 }, null, 'lixo']);
  t.ctl.definir([par()]);
  assert.ok(t.textos().includes('Adicionado ✓'));
  assert.deepEqual(t.ctl.feitos(), [{ chave: par().chave, qtd: 2 }]);
  t.ctl.definir([par(1190, 4)]);
  t.ctl.restaurarFeitos([]); t.ctl.definir([par(1190, 4)]);
  assert.equal(t.textos().some(s => /itens já adicionados/.test(s)), false);
});
test('frentes com erro não vão ao orçamento e a lista avisa; falha ao aplicar aparece na lista', async () => {
  const t = tela(async () => { throw new Error('sem rede'); });
  t.ctl.definir([par()], 2);
  assert.ok(t.textos().includes('2 frente(s) com erro não vão ao orçamento.'));
  await t.botoes()[0].disparar('click');
  assert.ok(t.textos().some(s => /Não foi possível levar ao orçamento: sem rede/.test(s)));
  t.ctl.itemAdicionado(item(par()));
  assert.equal(t.textos().includes('Adicionado ✓'), false);
});
test('a lista do formulário mostra o aviso da frente', () => {
  const t = tela();
  t.ctl.definir([{ ...par(), avisos: ['Cobertura limitada a 8 mm nesta chapa; use dobradiça curva.'] }]);
  assert.ok(t.textos().some(s => /Cobertura limitada a 8 mm/.test(s)));
});
test('toda extensão entra na memória das escolhas', async () => {
  const t = tela(); t.ctl.definir([par(), gaveta]);
  await t.botoes()[0].disparar('click');
  const i = item(par());
  t.ctl.itemAdicionado({ ...i, detalhes: { ...i.detalhes, todaExt: true } });
  await t.botoes()[0].disparar('click');
  assert.equal(t.chamadas[1][1].detalhes.todaExt, true);
});

// ---------- "Adicionar as restantes" (montador_lote.js) ----------
const porta = (altura, qtd, dobradica) => ({ chave: `Porta de giro|${altura}|394|false|${dobradica}`, frente: 'Porta de giro', altura, largura: 394, qtd, par: false, dobradica });
function telaLote({ resposta = true, estado } = {}) {
  const lista = criar(), log = { perguntas: [], avisos: [], preenchidos: [], depois: [] };
  const doc = { getElementById: id => id === 'mv-pendentes' ? lista : null, createElement: criar };
  let ctl, atual = null;
  const lote = {
    estado: estado || (() => ({ editando: false, cliente: '7', ocupado: false })),
    travar() {}, destravar() {},
    async preencher(item) { atual = item; log.preenchidos.push([item.frente, item.altura, item.detalhes.posicoesFolhas[0]]); await new Promise(r => setTimeout(r, 5)); },
    async aguardarPreco() { return { valor: 100 }; },
    async adicionar() { ctl.itemAdicionado({ ...atual, valor: 100 }); return { ok: true }; },
    limpar() {}
  };
  ctl = E.ligar({ doc, deps: { aplicar: async () => {}, lote, confirmar: t => { log.perguntas.push(t); return resposta; },
    avisar: t => log.avisos.push(t), depois: f => log.depois.push(f) } });
  const textos = () => todos(lista).map(n => n.textContent).filter(Boolean);
  const botoes = () => todos(lista).filter(n => n.tag === 'button');
  const botao = re => botoes().find(b => re.test(b.textContent));
  return { ctl, log, textos, botoes, botao };
}
const itemPorta = (g, pos = 'Lateral Direita Superior') => ({ ...item(g), detalhes: { ...item(g).detalhes, posicao: pos, posicoesFolhas: Array(g.qtd).fill(pos), pares: false },
  furos: { lista: [], lados: [], referenciaInvertida: false }, acessorios: [] });

test('depois do item vindo do Usar, pergunta pelas outras frentes do mesmo tipo e adiciona só elas', async () => {
  const t = telaLote();
  const a = porta(1190, 1, 'esquerda'), b = porta(1190, 1, 'direita'), c = porta(700, 2, 'esquerda');
  t.ctl.definir([a, b, c, gaveta]);
  await t.botoes()[0].disparar('click');
  t.ctl.itemAdicionado(itemPorta(a));
  assert.equal(t.log.depois.length, 1, 'a pergunta vem depois do item entrar');
  await t.log.depois[0]();
  assert.match(t.log.perguntas[0], /outras 3 frentes com a mesma configuração/);
  assert.deepEqual(t.log.preenchidos, [['Porta de giro', 1190, 'Lateral Esquerda Superior'], ['Porta de giro', 700, 'Lateral Direita Superior']]);
  assert.equal(t.textos().filter(s => s === 'Adicionado ✓').length, 3);
  assert.equal(t.botoes().length, 1, 'a gaveta segue com o próprio Usar');
  assert.equal(t.botoes()[0].textContent, 'Usar');
  assert.match(t.log.avisos[0], /3 de 3 frentes entraram/);
  assert.ok(t.textos().some(s => /3 de 3 frentes entraram/.test(s)));
});

test('resposta "não": nada entra e a lista oferece "Adicionar as restantes (N)"; clique duplo roda uma vez só', async () => {
  const t = telaLote({ resposta: false });
  const a = porta(1190, 1, 'esquerda'), b = porta(1190, 1, 'direita'), c = porta(700, 2, 'esquerda');
  t.ctl.definir([a, b, c, gaveta]);
  await t.botoes()[0].disparar('click');
  t.ctl.itemAdicionado(itemPorta(a));
  await t.log.depois[0]();
  assert.equal(t.log.preenchidos.length, 0);
  const botao = t.botao(/^Adicionar as restantes/);
  assert.equal(botao.textContent, 'Adicionar as restantes (3)');
  await Promise.all([botao.disparar('click'), botao.disparar('click')]);
  assert.equal(t.log.preenchidos.length, 2);
  assert.equal(t.botao(/^Adicionar as restantes/), undefined);
});

test('sem item vindo do Usar não há pergunta nem botão; móvel novo esquece a configuração', async () => {
  const t = telaLote();
  const a = porta(1190, 1, 'esquerda'), b = porta(1190, 1, 'direita');
  t.ctl.definir([a, b]);
  t.ctl.itemAdicionado(itemPorta(a));
  assert.equal(t.log.depois.length, 0);
  assert.equal(t.botao(/^Adicionar as restantes/), undefined);
  const r = telaLote({ resposta: false });
  r.ctl.definir([a, b]);
  await r.botoes()[0].disparar('click');
  r.ctl.itemAdicionado(itemPorta(a));
  assert.ok(r.botao(/^Adicionar as restantes/));
  r.ctl.restaurarFeitos([]);
  r.ctl.definir([a, b]);
  assert.equal(r.botao(/^Adicionar as restantes/), undefined);
});

test('item em edição: o lote não começa e a lista diz por quê', async () => {
  const t = telaLote({ estado: () => ({ editando: true, cliente: '7', ocupado: false }) });
  const a = porta(1190, 1, 'esquerda'), b = porta(1190, 1, 'direita');
  t.ctl.definir([a, b]);
  await t.botoes()[0].disparar('click');
  t.ctl.itemAdicionado(itemPorta(a));
  await t.log.depois[0]();
  assert.equal(t.log.preenchidos.length, 0);
  assert.ok(t.textos().some(s => /item sendo editado/.test(s)));
});
