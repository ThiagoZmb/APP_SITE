// Montador de móveis: "Adicionar as restantes" (montador_lote.js): plano de cada grupo e o lote com dependências falsas.
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/montador_lote.js');

const grupo = (altura, largura, qtd, extra = {}) => ({ chave: `Porta de giro|${altura}|${largura}|${!!extra.par}|${extra.dobradica || ''}`,
  frente: 'Porta de giro', altura, largura, qtd, par: false, dobradica: 'esquerda', ...extra });
const gaveta = (altura, largura, qtd) => ({ chave: `Frente de gaveta|${altura}|${largura}|false|`, frente: 'Frente de gaveta', altura, largura, qtd, par: false, dobradica: null });

// item como o coletarForm devolve, de 1 porta de giro com dobradiça à esquerda (puxador à direita, a 120 mm do topo)
function itemGiro(extra = {}, det = {}) {
  return { frente: 'Porta de giro', qtd: 1, altura: 1190, largura: 394, profundidade: 0, soldas: 0, qtdAltura: 1, qtdLargura: 1, qtdProfundidade: 1,
    complementos: [], furos: { lista: [100, 1090], lados: ['Esquerdo'], referenciaInvertida: false },
    detalhes: { perfil: '1036', acabamento: 'Anodizado', cor: 'Preto', puxador: '2015', tipoPuxador: 'Sobreposto', tipoPuxadorNativo: 'Sobreposto',
      posicao: 'Lateral Direita Superior', posicoesFolhas: ['Lateral Direita Superior'], distanciasPux: [[120]], acabPux: 'Anodizado', corPux: 'Preto',
      tamanhoPux: '150', revestimento: 'Vidro', corRevest: 'Incolor', divisor: 'D1', divH: 1, divV: 0, pares: false, todaExt: false, sistema: '',
      transpasse: '', largurasFolhas: [], desempenador: false, ...det },
    acessorios: [{ nome: 'Amortecedor', qtd: 2, tamanho: 0, origem: 'MANUAL' }], valor: 321.5, obs: 'só do primeiro', descricao: 'x',
    confirmacoes: ['porta_medida_pequena'], ...extra };
}

test('furação do grupo prevalece no envio e no lote, com o eixo e os lados da frente', () => {
  const par = grupo(1200, 400, 2, { par: true, qtdDobradicas: 5 });
  const furos = { lista: [100, 350, 600, 850, 1100], lados: ['Esquerdo', 'Direito'], referenciaInvertida: false };
  assert.deepEqual(L.furacaoDoGrupo(par), furos);
  const plano = L.planejar(L.modeloDoItem(itemGiro()), par);
  assert.equal(plano.furosAuto, 5);
  assert.deepEqual(plano.item.furos, furos);

  const basc = { ...par, frente: 'Porta basculante', qtd: 1, par: false, largura: 600, qtdDobradicas: 3 };
  assert.deepEqual(L.furacaoDoGrupo(basc), { lista: [100, 300, 500], lados: ['Superior'], referenciaInvertida: false });
  const estreito = L.furacaoDoGrupo({ ...basc, largura: 160, qtdDobradicas: 4 });
  assert.deepEqual(estreito.lista, [40, 67, 93, 120]);
  assert.equal(L.furacaoDoGrupo({ ...basc, largura: 1 }), null);
});

test('modelo do item: sem valor, observação, descrição nem confirmações', () => {
  const m = L.modeloDoItem(itemGiro());
  for (const c of ['valor', 'obs', 'descricao', 'confirmacoes']) assert.equal(c in m, false, c);
  assert.equal(m.detalhes.perfil, '1036');
  m.detalhes.perfil = 'outro';
  assert.equal(itemGiro().detalhes.perfil, '1036');
});

test('2 portas com dobradiças opostas: a outra leva o puxador do lado oposto à dobradiça dela, na mesma altura', () => {
  const m = L.modeloDoItem(itemGiro());
  const p = L.planejar(m, grupo(1190, 394, 1, { dobradica: 'direita' }));
  assert.equal(p.ok, true);
  assert.deepEqual(p.item.detalhes.posicoesFolhas, ['Lateral Esquerda Superior']);
  assert.equal(p.item.detalhes.posicao, 'Lateral Esquerda Superior');
  assert.deepEqual(p.item.detalhes.distanciasPux, [[120]]);
  assert.deepEqual(p.item.furos, { lista: [100, 1090], lados: ['Direito'], referenciaInvertida: false }, 'mesma altura: mesmos furos, lado do grupo');
  assert.equal(p.item.valor, 0, 'o preço nunca vem do primeiro item');
  assert.equal(p.item.obs, '');
  assert.equal(p.item.detalhes.divisor, 'D1');
  assert.equal(p.item.detalhes.divH, 1);
  assert.deepEqual(p.item.acessorios, [{ nome: 'Amortecedor', qtd: 2, tamanho: 0, origem: 'MANUAL' }]);
  assert.deepEqual(p.avisos, []);
});

test('par: cada folha com o puxador do lado oposto à própria dobradiça; dobradiça esquerda na 1ª', () => {
  const m = L.modeloDoItem(itemGiro());
  const p = L.planejar(m, grupo(1190, 394, 4, { par: true, dobradica: null }));
  assert.deepEqual(p.item.detalhes.posicoesFolhas, ['Lateral Direita Superior', 'Lateral Esquerda Superior', 'Lateral Direita Superior', 'Lateral Esquerda Superior']);
  assert.deepEqual(p.item.detalhes.distanciasPux, [[120], [120], [120], [120]]);
  assert.equal(p.item.detalhes.pares, true);
  assert.deepEqual(p.item.furos.lados, ['Esquerdo', 'Direito', 'Esquerdo', 'Direito']);
});

test('puxador no topo/base mantém a posição; no par a 2ª folha espelha como o formulário', () => {
  const m = L.modeloDoItem(itemGiro({}, { posicao: 'Topo Esquerda', posicoesFolhas: ['Topo Esquerda'], distanciasPux: [[30]] }));
  const so = L.planejar(m, grupo(1190, 500, 1, { dobradica: 'direita' }));
  assert.deepEqual(so.item.detalhes.posicoesFolhas, ['Topo Esquerda']);
  assert.deepEqual(so.item.detalhes.distanciasPux, [[30]]);
  const par = L.planejar(m, grupo(1190, 500, 2, { par: true, dobradica: null }));
  assert.deepEqual(par.item.detalhes.posicoesFolhas, ['Topo Esquerda', 'Topo Direita']);
  assert.deepEqual(par.item.detalhes.distanciasPux, [[30], [500 - 150 - 30]]);
});

test('sem distância (posição padrão) não leva distância; o nome segue a regra do lado', () => {
  const m = L.modeloDoItem(itemGiro({}, { distanciasPux: undefined, posicoesFolhas: ['Lateral Direita Centro'], posicao: 'Lateral Direita Centro' }));
  const p = L.planejar(m, grupo(700, 394, 2, { dobradica: 'direita' }));
  assert.deepEqual(p.item.detalhes.posicoesFolhas, ['Lateral Esquerda Centro', 'Lateral Esquerda Centro']);
  assert.equal('distanciasPux' in p.item.detalhes, false);
});

test('mesma distância do topo; o nome da posição acompanha a distância nesta porta (como ao digitar a distância)', () => {
  const m = L.modeloDoItem(itemGiro({}, { posicao: 'Lateral Direita Centro', posicoesFolhas: ['Lateral Direita Centro'], distanciasPux: [[500]] }));
  const baixa = L.planejar(m, grupo(794, 794, 1));
  assert.deepEqual(baixa.item.detalhes.posicoesFolhas, ['Lateral Direita Inferior']);
  assert.deepEqual(baixa.item.detalhes.distanciasPux, [[500]]);
  // exatamente numa posição padrão: fica o nome, sem distância (o formulário grava assim)
  const exata = L.planejar(m, grupo(1150, 394, 1, { dobradica: 'direita' }));
  assert.deepEqual(exata.item.detalhes.posicoesFolhas, ['Lateral Esquerda Centro']);
  assert.equal('distanciasPux' in exata.item.detalhes, false);
});

test('puxador que não cabe na mesma altura: o grupo falha com o motivo, sem ajuste', () => {
  const m = L.modeloDoItem(itemGiro({}, { distanciasPux: [[600]] }));
  const p = L.planejar(m, grupo(700, 394, 1, { dobradica: 'direita' }));
  assert.equal(p.ok, false);
  assert.match(p.motivo, /600 mm do topo não cabe na porta de 700 mm/);
  const m2 = L.modeloDoItem(itemGiro({}, { distanciasPux: undefined, tamanhoPux: '800' }));
  const p2 = L.planejar(m2, grupo(700, 394, 1));
  assert.equal(p2.ok, false);
  assert.match(p2.motivo, /puxador de 800 mm não cabe na porta de 700 mm/);
  const total = L.modeloDoItem(itemGiro({}, { distanciasPux: undefined, tamanhoPux: '1190', todaExt: true }));
  assert.equal(L.planejar(total, grupo(700, 394, 1)).ok, true, 'toda extensão acompanha a porta');
});

test('furos: divididos por igual são refeitos pelo modo automático; digitados à mão em outra altura não são copiados (aviso)', () => {
  const auto = L.modeloDoItem(itemGiro({ furos: { lista: [100, 595, 1090], lados: ['Esquerdo'], referenciaInvertida: false } }));
  assert.deepEqual(L.furosAutomaticos(1190, 3), [100, 595, 1090]);
  const p = L.planejar(auto, grupo(700, 394, 1));
  assert.equal(p.furosAuto, 3);
  assert.deepEqual(p.item.furos.lista, [100, 350, 600]);
  assert.deepEqual(p.avisos, []);
  const manual = L.modeloDoItem(itemGiro({ furos: { lista: [120, 900], lados: ['Esquerdo'], referenciaInvertida: true } }));
  const q = L.planejar(manual, grupo(700, 394, 1));
  assert.equal(q.ok, true);
  assert.deepEqual(q.item.furos.lista, []);
  assert.equal(q.furosAuto, 0);
  assert.match(q.avisos[0], /sem furação/);
  const igual = L.planejar(manual, grupo(1190, 394, 1, { dobradica: 'direita' }));
  assert.deepEqual(igual.item.furos, { lista: [120, 900], lados: ['Direito'], referenciaInvertida: true });
});

test('acessórios: a quantidade é do item inteiro e acompanha a quantidade de frentes; divisão que não fecha falha', () => {
  const m = L.modeloDoItem(itemGiro({ qtd: 2, detalhes: { ...itemGiro().detalhes, posicoesFolhas: ['Lateral Direita Superior', 'Lateral Direita Superior'], distanciasPux: [[120], [120]] },
    acessorios: [{ nome: 'Amortecedor', qtd: 4, tamanho: 0, origem: 'MANUAL' }] }));
  assert.deepEqual(L.planejar(m, grupo(1190, 394, 3)).item.acessorios, [{ nome: 'Amortecedor', qtd: 6, tamanho: 0, origem: 'MANUAL' }]);
  const m3 = L.modeloDoItem(itemGiro({ acessorios: [{ nome: 'Fecho', qtd: 1, tamanho: 0, origem: 'MANUAL' }], qtd: 2 }));
  const p = L.planejar(m3, grupo(1190, 394, 3));
  assert.equal(p.ok, false);
  assert.match(p.motivo, /Fecho/);
});

test('gaveta: posição horizontal mantida, sem furos e sem par', () => {
  const m = L.modeloDoItem({ ...itemGiro(), frente: 'Frente de gaveta', altura: 171, largura: 490, furos: { lista: [], lados: [], referenciaInvertida: false },
    detalhes: { ...itemGiro().detalhes, posicao: 'Topo Centro', posicoesFolhas: ['Topo Centro'], distanciasPux: undefined } });
  const p = L.planejar(m, gaveta(240, 490, 2));
  assert.deepEqual(p.item.detalhes.posicoesFolhas, ['Topo Centro', 'Topo Centro']);
  assert.deepEqual(p.item.furos.lista, []);
  assert.equal(L.planejar(m, grupo(700, 394, 1)).ok, false, 'outra frente nunca usa este modelo');
});

test('pergunta: soma das quantidades e avisos', () => {
  const m = L.modeloDoItem(itemGiro({ furos: { lista: [120, 900], lados: ['Esquerdo'], referenciaInvertida: false } }));
  const t = L.textoPergunta(m, [grupo(1190, 394, 1, { dobradica: 'direita' }), grupo(700, 394, 2)]);
  assert.match(t, /^Adicionar também as outras 3 frentes com a mesma configuração\?/);
  assert.match(t, /sem furação/);
  assert.match(L.textoPergunta(m, [grupo(1190, 394, 1)]), /^Adicionar também a outra frente com a mesma configuração\?/);
});

// ---------- lote ----------
// formulário falso com a mesma regra do real: cada cálculo ganha um número e só o mais novo escreve o valor
function formFalso({ precoDe = it => it.altura * it.largura / 1000, atraso = () => 5, falharPreco = () => false, recusar = () => '' } = {}) {
  const f = { seq: 0, item: null, valor: 0, lista: [], travado: false, travas: 0, limpezas: 0, preenchidos: [], editando: false, cliente: '7', ocupado: false };
  const deps = {
    estado: () => ({ editando: f.editando, cliente: f.cliente, ocupado: f.ocupado }),
    travar: () => { f.travado = true; f.travas++; },
    destravar: () => { f.travado = false; },
    async preencher(item) { f.item = JSON.parse(JSON.stringify(item)); f.preenchidos.push(f.item); f.valor = 0; const meu = ++f.seq;
      const it = f.item; setTimeout(() => { if (meu === f.seq) f.valor = falharPreco(it) ? 0 : precoDe(it); f.pronto = meu; }, atraso(it)); f.pronto = 0; f.meu = meu; },
    async aguardarPreco() { while (f.pronto !== f.meu) await new Promise(r => setTimeout(r, 1)); return f.valor > 0 ? { valor: f.valor } : { valor: 0, erro: 'Erro no cálculo' }; },
    async adicionar(g) { const motivo = recusar(f.item); if (motivo) return { ok: false, motivo };
      f.lista.push({ ...f.item, valor: f.valor }); f.item = null; return { ok: true }; },
    limpar: () => { f.limpezas++; f.item = null; f.seq++; }
  };
  return { f, deps };
}
function rodar(grupos, opcoes = {}, situacao, mexer) {
  const { f, deps } = formFalso(opcoes);
  const feitos = new Set();
  const lote = { ...deps, situacao: situacao || (g => feitos.has(g.chave) ? 'feito' : 'pendente'), emUso: () => {} };
  const ad = lote.adicionar;
  lote.adicionar = async g => { const r = await ad(g); if (r.ok) feitos.add(g.chave); return r; };
  if (mexer) mexer(lote, f);
  const modelo = L.modeloDoItem(opcoes.modelo || itemGiro());
  return { f, promessa: L.rodar({ grupos, modelo, deps: lote }), lote };
}

test('3 grupos de alturas diferentes: cada um com o próprio preço, mesmo com a resposta anterior atrasada', async () => {
  const gs = [grupo(1190, 394, 1, { dobradica: 'direita' }), grupo(700, 394, 2), grupo(500, 300, 1, { dobradica: 'direita' })];
  const { f, promessa } = rodar(gs, { atraso: it => (it.altura === 700 ? 40 : 2) });
  const r = await promessa;
  assert.equal(r.entraram.length, 3);
  assert.deepEqual(f.lista.map(i => [i.altura, i.largura, i.qtd, i.valor]), [[1190, 394, 1, 1190 * 394 / 1000], [700, 394, 2, 700 * 394 / 1000], [500, 300, 1, 150]]);
  // 120 mm do topo: no terço de cima nas duas primeiras; na de 500 mm (livre 350) já é o terço do meio
  assert.deepEqual(f.lista.map(i => i.detalhes.posicoesFolhas), [['Lateral Esquerda Superior'], ['Lateral Direita Superior', 'Lateral Direita Superior'], ['Lateral Esquerda Centro']]);
  assert.deepEqual(f.lista.map(i => i.detalhes.distanciasPux), [[[120]], [[120], [120]], [[120]]]);
  assert.equal(f.travado, false);
  assert.equal(f.travas, 1);
  assert.match(L.linhasResumo(r).join('\n'), /4 de 4 frentes entraram/);
});

test('recusa no Livro de regras de um grupo: ele falta, os outros entram, resumo diz o motivo', async () => {
  const gs = [grupo(1190, 394, 1, { dobradica: 'direita' }), grupo(700, 394, 2), grupo(500, 300, 1)];
  const { f, promessa } = rodar(gs, { recusar: it => it.altura === 700 ? 'Regra: porta pequena.' : '' });
  const r = await promessa;
  assert.deepEqual(f.lista.map(i => i.altura), [1190, 500]);
  assert.equal(r.faltaram.length, 1);
  assert.equal(r.faltaram[0].motivo, 'Regra: porta pequena.');
  assert.ok(f.limpezas >= 1, 'o formulário recusado é limpo');
  const texto = L.linhasResumo(r).join('\n');
  assert.match(texto, /2 de 4 frentes entraram/);
  assert.match(texto, /Faltou 2 × Porta de giro · H= 700 x L= 394 mm · dobradiça esquerda: Regra: porta pequena\./);
});

test('preço que falha ou vem zero: o grupo não entra e nada é adicionado com valor velho', async () => {
  const gs = [grupo(1190, 394, 1, { dobradica: 'direita' }), grupo(700, 394, 2)];
  let adicionou = 0;
  const { f, promessa } = rodar(gs, { falharPreco: it => it.altura === 1190 }, null, lote => { const ad = lote.adicionar; lote.adicionar = async g => { adicionou++; return ad(g); }; });
  const r = await promessa;
  assert.deepEqual(f.lista.map(i => i.altura), [700]);
  assert.match(r.faltaram[0].motivo, /sem preço: Erro no cálculo/);
  assert.equal(adicionou, 1);
});

test('puxador que não cabe: aquele grupo falha sem ir ao formulário; os outros entram', async () => {
  const modelo = itemGiro({}, { distanciasPux: [[600]] });
  const { f, promessa } = rodar([grupo(1190, 394, 1, { dobradica: 'direita' }), grupo(700, 394, 1)], { modelo });
  const r = await promessa;
  assert.deepEqual(f.preenchidos.map(i => i.altura), [1190]);
  assert.match(r.faltaram[0].motivo, /não cabe/);
});

test('item em edição, sem cliente ou formulário ocupado: não começa nem trava', async () => {
  for (const [campo, valor, texto] of [['editando', true, /editado/], ['cliente', '', /cliente/], ['ocupado', true, /ocupado/]]) {
    const { f, deps } = formFalso();
    f[campo] = valor;
    const r = await L.rodar({ grupos: [grupo(700, 394, 1)], modelo: L.modeloDoItem(itemGiro()), deps: { ...deps, situacao: () => 'pendente', emUso: () => {} } });
    assert.match(r.abortado, texto);
    assert.equal(f.travas, 0);
    assert.equal(f.preenchidos.length, 0);
  }
});

test('cliente trocado ou móvel mudado no meio: para e lista o resto; destrava sempre', async () => {
  const gs = [grupo(1190, 394, 1, { dobradica: 'direita' }), grupo(700, 394, 2), grupo(500, 300, 1)];
  const a = rodar(gs, {}, null, (lote, f) => { const ad = lote.adicionar; lote.adicionar = async g => { const r = await ad(g); f.cliente = '9'; return r; }; });
  const r = await a.promessa;
  assert.equal(r.entraram.length, 1);
  assert.match(r.abortado, /cliente mudou/);
  assert.equal(r.faltaram.length, 2);
  assert.equal(a.f.travado, false);
  let n = 0;
  const b = rodar(gs, {}, () => (n++ >= 2 ? 'sumiu' : 'pendente'));
  const r2 = await b.promessa;
  assert.match(r2.abortado, /móvel mudou/);
  assert.equal(b.f.travado, false);
});

test('grupo já adicionado não entra de novo; erro inesperado destrava e vira falta', async () => {
  const gs = [grupo(1190, 394, 1, { dobradica: 'direita' }), grupo(700, 394, 2)];
  const a = rodar(gs, {}, g => (g.altura === 1190 ? 'feito' : 'pendente'));
  const r = await a.promessa;
  assert.deepEqual(a.f.lista.map(i => i.altura), [700]);
  assert.equal(r.faltaram.length, 0);
  const b = rodar(gs, {}, null, lote => { lote.preencher = async () => { throw new Error('rede caiu'); }; });
  const r2 = await b.promessa;
  assert.equal(r2.faltaram.length, 2);
  assert.match(r2.faltaram[0].motivo, /rede caiu/);
  assert.equal(b.f.travado, false);
});
