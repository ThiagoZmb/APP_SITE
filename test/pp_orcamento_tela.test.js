// Frente "Produto pronto" na tela de orçamentos: funções puras de produto_pronto_tela.js e conferência estática de
// orcamentos.html (a tela NÃO foi testada em navegador real com dados reais).
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('../js/produto_pronto_tela.js');
const { MODELO_ESPELHO } = require('./apoio/ppEspelho');

const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const RESPOSTA = { unitario: 544.18, total: 544.18, versao: 2, modeloNome: 'Espelho iluminado', frase: 'Espelho iluminado 800 x 600 mm com LED 3000K, touch de acionamento e fonte 24V',
  componentes: [{ id: 'fonte', nome: 'Fonte', produto: 'Fonte 24V', quantidade: 1, comprimento: 0, largura: 0, espessura: 0, valor: 96 }] };

test('estado inicial com os padrões e payload do cálculo', () => {
  const e = T.estadoInicial(MODELO_ESPELHO);
  assert.deepEqual(e.respostas, { led: '3000k', tem_touch: true });
  assert.deepEqual(T.medidasPadrao(MODELO_ESPELHO.definicao), { L: 800, A: 600, P: 0 });
  const p = T.payloadCalculo(e, { clienteCodigo: '7', cliente: 'CLIENTE TESTE', qtd: 2, L: 800, A: 600, P: 0 });
  assert.deepEqual([p.frente, p.largura, p.altura, p.qtd, p.pp.modeloId, p.percentuais], ['Produto pronto', 800, 600, 2, 3, '']);
  assert.equal(T.payloadCalculo(e, { clienteCodigo: '7', qtd: 1, L: '', A: 600, P: 0 }), null);
});

test('ajustes: remover/restaurar, quantidade marca ajustado, voltar à regra', () => {
  let e = T.estadoInicial(MODELO_ESPELHO);
  e = T.remover(e, 'touch'); assert.deepEqual(e.ajustes, [{ id: 'touch', removido: true }]);
  e = T.restaurar(e, 'touch'); assert.deepEqual(e.ajustes, []);
  e = T.ajustar(e, 'fonte', { quantidade: 2 }); assert.deepEqual(e.ajustes, [{ id: 'fonte', quantidade: 2 }]);
  e = T.voltarRegra(e, 'fonte'); assert.deepEqual(e.ajustes, []);
});

test('item da tela, entrada para gravar e reabertura com aviso de versão', () => {
  const { estado } = T.aplicarCalculo(T.estadoInicial(MODELO_ESPELHO), RESPOSTA);
  const it = T.itemDaTela(estado, { qtd: 2, valor: 544.18, obs: 'sala', L: 800, A: 600, P: 0 });
  assert.deepEqual([it.frente, it.largura, it.altura, it.descricao, it.pp.versao], ['Produto pronto', 800, 600, RESPOSTA.frase, 2]);
  assert.deepEqual(Object.keys(T.entradaParaGravar(it.pp)).sort(), ['ajustes', 'cores', 'extras', 'modeloId', 'respostas', 'versao']);
  const reaberto = T.estadoDoItem(it, { ...MODELO_ESPELHO, versao: 3 });
  assert.equal(reaberto.versaoSalva, 2);
  assert.match(T.aplicarCalculo(reaberto, { ...RESPOSTA, versao: 3 }).avisoVersao, /versão 2.*3/);
  assert.equal(T.medidasDoCard(it), '600 × 800 mm');
});

test('orcamentos.html: frente nova ligada nos pontos certos', () => {
  const h = ler('orcamentos.html');
  assert.match(h, /data-frente="Produto pronto"/);
  assert.ok(h.indexOf('<script src="js/produto_pronto_tela.js') > 0);
  for (const id of ['pp-modelo', 'pp-l', 'pp-a', 'pp-p', 'pp-perguntas', 'pp-cores', 'pp-componentes', 'pp-extras', 'pp-aviso-versao']) assert.ok(h.includes(`id="${id}"`), id);
  assert.match(h, /ProdutoProntoTela\.entradaParaGravar\(it\.pp\)/);
  assert.match(h, /'Produto pronto': 'bf-avulso'/);
  assert.match(h, /ehPorta = !ehSerr && !ehAvulso && !ehPP/);
});

test('produto_pronto_tela.js compila e não usa eval', () => {
  const js = ler('js/produto_pronto_tela.js');
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(js, /eval\(|new Function/);
});

// ---------------- além do brief ----------------
test('payload: P só quando o modelo usa; medida com texto que não é inteiro = null; versão e entradas do item', () => {
  const e = T.estadoInicial(MODELO_ESPELHO);
  const p = T.payloadCalculo(e, { clienteCodigo: '7', cliente: 'C', qtd: 1, L: '800', A: '600', P: '350' });
  assert.deepEqual([p.largura, p.altura, p.profundidade, p.pp.versao], [800, 600, 0, 2]);
  assert.deepEqual(Object.keys(p.pp).sort(), ['ajustes', 'cores', 'extras', 'modeloId', 'respostas', 'versao']);
  assert.equal(T.payloadCalculo(e, { qtd: 1, L: '800,5', A: 600 }), null);
  assert.equal(T.payloadCalculo(e, { qtd: 1, L: 0, A: 600 }), null);
  assert.equal(T.payloadCalculo(null, { qtd: 1, L: 800, A: 600 }), null);
  const comP = { ...MODELO_ESPELHO, definicao: { ...MODELO_ESPELHO.definicao, medidas: { ...MODELO_ESPELHO.definicao.medidas, P: { usa: true, min: 100, max: 600, padrao: 350 } } } };
  const e2 = T.estadoInicial(comP);
  assert.deepEqual(T.medidasPadrao(comP.definicao), { L: 800, A: 600, P: 350 });
  assert.equal(T.payloadCalculo(e2, { qtd: 1, L: 800, A: 600, P: '' }), null);
  assert.equal(T.payloadCalculo(e2, { qtd: 1, L: 800, A: 600, P: 350 }).profundidade, 350);
  assert.equal(T.medidasDoCard({ largura: 800, altura: 600, profundidade: 350 }), '600 × 800 × 350 mm');
});

test('ajustes: acabamento e quantidade juntos, quantidade vazia sai, remover mantém o ajuste; estado nunca é mutado', () => {
  const e0 = T.estadoInicial(MODELO_ESPELHO);
  const e1 = T.ajustar(e0, 'perfil', { acabamento: 'Preto fosco', quantidade: '3' });
  assert.deepEqual(e1.ajustes, [{ id: 'perfil', acabamento: 'Preto fosco', quantidade: 3 }]);
  assert.deepEqual(e0.ajustes, []);
  const e2 = T.ajustar(e1, 'perfil', { quantidade: '' });
  assert.deepEqual(e2.ajustes, [{ id: 'perfil', acabamento: 'Preto fosco' }]);
  const e3 = T.remover(e2, 'perfil');
  assert.deepEqual(e3.ajustes, [{ id: 'perfil', acabamento: 'Preto fosco', removido: true }]);
  assert.deepEqual(T.restaurar(e3, 'perfil').ajustes, [{ id: 'perfil', acabamento: 'Preto fosco' }]);
  // texto que não é inteiro fica como está (o Livro de regras e o servidor recusam, nunca vira outro número)
  assert.deepEqual(T.ajustar(e0, 'fonte', { quantidade: '1,5' }).ajustes, [{ id: 'fonte', quantidade: '1,5' }]);
});

test('itens acrescentados: id novo que não colide com o modelo, editar e tirar', () => {
  let e = T.estadoInicial(MODELO_ESPELHO);
  e = T.acrescentar(e, { produto: 'Touch', cobranca: 'unidade', quantidade: 1 });
  e = T.acrescentar(e, { produto: 'Fonte 24V', cobranca: 'metro', quantidade: 2, comprimento: 500 });
  assert.deepEqual(e.extras.map(x => x.id), ['x1', 'x2']);
  assert.deepEqual(e.extras[0], { id: 'x1', produto: 'Touch', papel: 'ferragem', acabamento: '', cor: '', cobranca: 'unidade', quantidade: 1, comprimento: 0, largura: 0 });
  e = T.editarExtra(e, 'x2', { quantidade: '4', comprimento: '700' });
  assert.deepEqual([e.extras[1].quantidade, e.extras[1].comprimento], [4, 700]);
  e = T.tirarExtra(e, 'x1');
  assert.deepEqual(e.extras.map(x => x.id), ['x2']);
  assert.equal(T.acrescentar(e, { produto: 'Touch' }).extras[1].id, 'x3');
});

test('estadoDoItem: respostas gravadas valem, pergunta nova recebe o padrão, pergunta que saiu some; o cálculo é o gravado', () => {
  const { estado } = T.aplicarCalculo(T.respondida(T.estadoInicial(MODELO_ESPELHO), 'led', '6000k'), RESPOSTA);
  const it = T.itemDaTela(estado, { qtd: 1, valor: 544.18, obs: '', L: 900, A: 700, P: 0 });
  const def = JSON.parse(JSON.stringify(MODELO_ESPELHO.definicao));
  def.perguntas = def.perguntas.filter(p => p.codigo !== 'tem_touch');
  def.perguntas.push({ codigo: 'qtd_tomadas', rotulo: 'Tomadas', tipo: 'numero', min: 0, max: 4, padrao: 1, inteiro: true });
  const r = T.estadoDoItem(it, { ...MODELO_ESPELHO, versao: 5, definicao: def });
  assert.deepEqual(r.respostas, { led: '6000k', qtd_tomadas: 1 });
  assert.deepEqual([r.versao, r.versaoSalva, r.calculo.versao, r.calculo.frase], [5, 2, 2, RESPOSTA.frase]);
  // reaberto sem recalcular: o item continua com a versão gravada (o servidor recusa com 409 se o modelo mudou)
  assert.equal(T.itemDaTela(r, { qtd: 1, valor: 544.18, obs: '', L: 900, A: 700, P: 0 }).pp.versao, 2);
  assert.equal(T.aplicarCalculo(r, { ...RESPOSTA, versao: 2 }).avisoVersao, '');
});

test('aviso ao reabrir: só quando a versão gravada difere da versão do modelo hoje, e diz o que fazer', () => {
  const { estado } = T.aplicarCalculo(T.estadoInicial(MODELO_ESPELHO), RESPOSTA);
  const it = T.itemDaTela(estado, { qtd: 1, valor: 544.18, obs: '', L: 800, A: 600, P: 0 });
  assert.equal(T.avisoAoReabrir(T.estadoDoItem(it, MODELO_ESPELHO)), '');
  const mudou = T.avisoAoReabrir(T.estadoDoItem(it, { ...MODELO_ESPELHO, versao: 4 }));
  assert.match(mudou, /versão 2/);
  assert.match(mudou, /versão 4/);
  assert.match(mudou, /Recalcular valor/);
  assert.equal(T.avisoAoReabrir(null), '');
  assert.equal(T.avisoAoReabrir(T.estadoInicial(MODELO_ESPELHO)), '');
});

test('linhas da tabela: valores só com verValores; removido riscado na hora; sem cálculo mostra os componentes do modelo', () => {
  const resp = { ...RESPOSTA, componentes: [
    { id: 'perfil', nome: 'Perfil do quadro', produto: 'Perfil Espelho', acabamento: 'Anodizado', cobranca: 'metro', quantidade: 1, comprimento: 2800, largura: null, espessura: null, valor: 184.8, ajustado: false },
    { id: 'espelho', nome: 'Espelho', produto: 'Espelho 4mm', cobranca: 'm2', quantidade: 1, comprimento: 780, largura: 580, espessura: 4, valor: 108.58 },
    { id: 'fonte', nome: 'Fonte', produto: 'Fonte 24V', cobranca: 'unidade', quantidade: 2, comprimento: null, largura: null, espessura: null, valor: 192, ajustado: true },
    { id: 'x1', nome: 'Touch', produto: 'Touch', cobranca: 'unidade', quantidade: 1, valor: 54, acrescentado: true }] };
  let { estado } = T.aplicarCalculo(T.estadoInicial(MODELO_ESPELHO), resp);
  estado = T.ajustar(T.remover(estado, 'perfil'), 'fonte', { quantidade: 2 });
  const com = T.linhasDaTabela(estado, { verValores: true });
  assert.deepEqual(com.map(l => [l.id, l.removido, l.ajustado, l.acrescentado]),
    [['perfil', true, false, false], ['espelho', false, false, false], ['fonte', false, true, false], ['x1', false, false, true]]);
  assert.equal(com[1].medidasTexto, '780 × 580 × 4 mm');
  assert.equal(com[2].qtdTexto, '2');
  assert.match(com[2].valorTexto, /192,00/);
  assert.equal(com[0].valorTexto, '—');
  assert.ok(T.linhasDaTabela(estado, { verValores: false }).every(l => l.valorTexto === ''));
  const sem = T.linhasDaTabela(T.estadoInicial(MODELO_ESPELHO), { verValores: true });
  assert.deepEqual(sem.map(l => l.id), ['perfil', 'espelho', 'fita_led', 'fonte', 'touch']);
  assert.deepEqual([sem[2].produto, sem[0].valorTexto], ['Fita LED 3000K', '']);
});

test('aplicarCalculo leva os avisos (ajuste de componente que saiu do modelo) e nunca o percentual', () => {
  const { estado } = T.aplicarCalculo(T.estadoInicial(MODELO_ESPELHO), { ...RESPOSTA, avisos: ['O componente "x" saiu do modelo; o ajuste foi descartado.'], soma: 1, percentual: 20 });
  assert.deepEqual(estado.calculo.avisos, ['O componente "x" saiu do modelo; o ajuste foi descartado.']);
  assert.doesNotMatch(JSON.stringify(estado), /percentual|"soma"/);
  const it = T.itemDaTela(estado, { qtd: 1, valor: 1, obs: '', L: 800, A: 600, P: 0 });
  assert.doesNotMatch(JSON.stringify(it), /percentual/);
});

test('orcamentos.html: todo teste "é porta?" exclui também o produto pronto; o produto pronto não chama perfis nem acessórios', () => {
  const h = ler('orcamentos.html');
  // nenhum teste de porta escrito só com Serralheria e Avulso (cada um precisa citar o produto pronto na mesma linha)
  const linhas = h.split('\n').filter(l => /frenteAtual !== 'Serralheria' && frenteAtual !== 'Avulso'|frenteAtual === 'Serralheria' \|\| frenteAtual === 'Avulso'/.test(l));
  for (const l of linhas) assert.match(l, /Produto pronto|ehPP|FRENTE_PP/, l.trim());
  assert.match(h, /const ehPorta = !ehSerr && !ehAvulso && !ehPP/);
  assert.match(h, /secao-pp/);
  assert.match(h, /id="pp-componentes"/);
  assert.ok(/<div class="tabela-wrap[^"]*">\s*<table[^>]*id="pp-componentes"/.test(h), 'tabela dos componentes dentro de .tabela-wrap');
  assert.match(h, /data-perm="valores.ver"[^>]*>Valor/);
  assert.match(h, /\['pp-a', 'Altura \(A\)'\], \['pp-l', 'Largura \(L\)'\]/);
  // altura antes da largura na ordem dos campos (o Tab segue o DOM) e no card do item
  assert.ok(h.indexOf('id="pp-a"') < h.indexOf('id="pp-l"'));
  assert.ok(h.indexOf('id="f-altura"') < h.indexOf('id="f-largura"'));
  assert.match(h, /'Altura × Largura × Profundidade' : 'Altura × Largura',/);
  assert.doesNotMatch(h, /Largura × Altura/);
});

// ---- revisão final (T12): DOM falso mínimo para ligar() ----
function domFalso() {
  const els = {};
  const elem = () => {
    const e = { value: '', hidden: false, disabled: false, options: [], children: [], ouvintes: {}, textContent: '', classList: { toggle() {} },
      setAttribute() {}, append(...c) { e.children.push(...c); }, replaceChildren(...c) { e.children = c; },
      addEventListener(t, f) { (e.ouvintes[t] = e.ouvintes[t] || []).push(f); } };
    e.tBodies = [e];
    return e;
  };
  const doc = { getElementById: id => (els[id] = els[id] || elem()), createElement: () => elem() };
  const texto = id => (els[id] ? els[id].children.map(c => c.textContent).join(' ') : '');
  return { doc, els, texto };
}
const apiFalsa = ({ modeloFalha = false } = {}) => ({ obter: async caminho => {
  if (/modelos\?ativos=1/.test(caminho)) return { modelos: [{ id: 3, nome: 'Espelho iluminado' }] };
  if (modeloFalha) throw new Error('rede');
  return { modelo: { ...MODELO_ESPELHO, percentual: 20 } };
} });

test('tela: "＋ Item acrescentado" chama o recálculo (o valor antigo sai e "Adicionar" trava até recalcular)', async () => {
  const d = domFalso();
  let recalculos = 0;
  const tela = T.ligar({ api: apiFalsa(), raiz: d.doc, verValores: true, aoMudar: () => { recalculos++; } });
  await tela.abrirModelo('3');
  const antes = recalculos;
  d.els['btn-pp-extra'].ouvintes.click.forEach(f => f());
  assert.equal(tela.estado().extras.length, 1);
  assert.equal(recalculos, antes + 1);
});

test('tela: item reaberto com o modelo ilegível fica "indisponível", com mensagem clara; abrir outro modelo ou limpar tira a marca', async () => {
  const d = domFalso();
  const tela = T.ligar({ api: apiFalsa({ modeloFalha: true }), raiz: d.doc, verValores: true, aoMudar: () => {} });
  assert.equal(tela.indisponivel(), false);
  await tela.preencher({ frente: 'Produto pronto', largura: 800, altura: 600, pp: { modeloId: 3, versao: 2 } });
  assert.equal(tela.indisponivel(), true);
  assert.equal(tela.estado(), null);
  assert.match(d.texto('pp-aviso-versao'), /Modelo indisponível/);
  tela.limpar();
  assert.equal(tela.indisponivel(), false);
  const ok = T.ligar({ api: apiFalsa(), raiz: domFalso().doc, verValores: true, aoMudar: () => {} });
  await ok.preencher({ frente: 'Produto pronto', largura: 800, altura: 600, pp: { modeloId: 3, versao: 2 } });
  assert.equal(ok.indisponivel(), false);
});

test('orcamentos.html (T12): debug no cálculo do produto pronto, trava do desconto fixo, modelo indisponível e usos protegidos', () => {
  const h = ler('orcamentos.html');
  const corpoFn = h.slice(h.indexOf('async function pedirCalculoProdutoPronto'), h.indexOf('function calcularPrecoProdutoPronto'));
  assert.match(corpoFn, /debug: true/);
  const calc = h.slice(h.indexOf('function calcularPrecoProdutoPronto'), h.indexOf('function conferirRecalculoEdicao'));
  assert.match(calc, /descontoJaAplicado = !!\(d\.diag && d\.diag\.isFixo && d\.diag\.descontoCliente > 0\);\s*atualizarTravaDesconto\(\);/);
  // adicionar/atualizar item: modelo indisponível (ou módulo ausente) avisa antes do "Informe o valor" e não grava nada
  const add = h.indexOf("const item = coletarForm();");
  const guarda = h.lastIndexOf('ppTela.indisponivel()', add);
  assert.ok(guarda > 0 && add - guarda < 800, 'guarda do modelo indisponível logo antes de coletar o item');
  assert.match(h, /if \(ehPP\) return ppTela \? ppTela\.coletar\(/);
  assert.match(h, /window\.ProdutoProntoTela \? ProdutoProntoTela\.medidasDoCard\(it\)/);
  assert.match(h, /window\.ProdutoProntoTela \? ProdutoProntoTela\.entradaParaGravar\(it\.pp\)/);
});
