// Decisão do dono (2026-12-01): trilhos (superior e inferior) e bandeira de acabamento do SISTEMA de correr são pintados no
// acabamento do perfil da porta e levam o mesmo % do perfil. Kit, amortecedor, desempenador, acessórios manuais e Avulso não mudam.
// Os divisores também levam o acabamento do perfil.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { prepararPedOrc, bancoPedOrc } = require('./apoio/bancoPedOrc');
const { calcularPrecoItem, precoComAcessorios, precificarAcessorios, novoRastro, leitorRegistrado } = require('../calculo/precos');

const PRODUTOS = { P: { valorFixo: 100, descontoVidro: 20, descontoPerfilPux: 0, tipoPuxador: '' },
  'Divisor D': { valorFixo: 40 }, 'Trilho S': { valorFixo: 40 }, 'Trilho I': { valorFixo: 10 }, 'Bandeira B': { valorFixo: 50 },
  KIT: { valorFixo: 300 }, Amort: { valorFixo: 70 }, Desemp: { valorFixo: 60 } };
const ACAB = { Pintado: 30, Preto: 10 };
const leitor = { produto: async n => PRODUTOS[n] || null, taxaAcabamento: async n => ACAB[n] || 0 };
const sis = (nome, classe, qtd, tamanho) => ({ nome, classe, qtd, tamanho, origem: 'SISTEMA DE CORRER' });
const ACESSORIOS = [sis('Trilho S', 'Trilho superior', 1, 1600), sis('Trilho I', 'Trilho inferior', 1, 1600),
  sis('Bandeira B', 'Bandeira de acabamento', 2, 1600), sis('KIT', 'Sistema de correr', 2, 0), sis('Amort', 'Amortecedores', 2, 0),
  sis('Desemp', 'Desempenador', 2, 0), { nome: 'Trilho S', qtd: 1, tamanho: 1000, origem: 'MANUAL' }];
const porta = (acabPerfil, frente = 'Porta de Correr') => ({ frente, altura: 2000, largura: 800, qtd: 2, perfil: 'P', acabPerfil });
const semDesconto = { isFixo: false, desconto: 0 };
const totais = r => r.acessorios.map(a => a.valorTotal);

test('trilhos e bandeira do sistema levam o % do perfil, uma vez; kit, amortecedor, desempenador e manual não', async () => {
  const sem = await precoComAcessorios(porta(''), semDesconto, leitor, ACESSORIOS);
  const com = await precoComAcessorios(porta('Pintado'), semDesconto, leitor, ACESSORIOS);
  assert.deepEqual(totais(sem), [64, 16, 160, 600, 140, 120, 40]);
  assert.deepEqual(totais(com), [83.2, 20.8, 208, 600, 140, 120, 40]);
  assert.deepEqual(com.acessorios.map(a => a.valorTabela), [52, 13, 65, 300, 70, 60, 40]);
  // a porta leva o mesmo % (perfil): a diferença do total é a da porta + a dos três itens pintados
  const portaSem = await calcularPrecoItem(porta(''), semDesconto, leitor);
  const portaCom = await calcularPrecoItem(porta('Pintado'), semDesconto, leitor);
  assert.equal(Math.round((com.total - sem.total) * 100) / 100, Math.round((portaCom.total - portaSem.total + 19.2 + 4.8 + 48) * 100) / 100);
});

test('desconto fixo do cliente continua igual e vem junto com o % (sem aplicar duas vezes)', async () => {
  const r = await precoComAcessorios(porta('Pintado'), { isFixo: true, desconto: 10 }, leitor, ACESSORIOS);
  assert.deepEqual(totais(r), [74.88, 18.72, 187.2, 540, 126, 108, 36]);
});

test('folhas com larguras diferentes (cálculo por grupos) também pintam o trilho pelo perfil', async () => {
  const r = await precoComAcessorios({ ...porta('Preto'), largurasFolhas: [700, 900] }, semDesconto, leitor, ACESSORIOS);
  assert.deepEqual(totais(r), [70.4, 17.6, 176, 600, 140, 120, 40]);
});

test('fora da porta de correr nada é pintado; preço dos acessórios sem perfil escolhido também não', async () => {
  const giro = await precoComAcessorios(porta('Pintado', 'Porta de giro'), semDesconto, leitor, ACESSORIOS);
  assert.deepEqual(totais(giro), [64, 16, 160, 600, 140, 120, 40]);
  const so = await precificarAcessorios(semDesconto, leitor, ACESSORIOS);
  assert.deepEqual(so.precificados.map(a => a.valorTotal), [64, 16, 160, 600, 140, 120, 40]);
});

test('rastro: passo do trilho mostra a pintura e os valores são os mesmos', async () => {
  const sem = await precoComAcessorios(porta('Pintado'), semDesconto, leitor, ACESSORIOS);
  const aud = novoRastro();
  const com = await precoComAcessorios(porta('Pintado'), semDesconto, leitorRegistrado(leitor, aud), ACESSORIOS, aud);
  assert.deepEqual(com, sem);
  const passos = aud.passos.filter(p => p.etapa === 'acessorio');
  assert.match(passos[0].formula, /1 \+ 30\/100.*acabamento do perfil "Pintado"/);
  assert.equal(passos[0].taxaAcabamento, 30);
  assert.doesNotMatch(passos[3].formula, /acabamento/);
  assert.doesNotMatch(passos[6].formula, /acabamento/);
});

test('divisor leva o % do acabamento do perfil', async () => {
  const e = acab => ({ ...porta(acab), divisor: 'Divisor D', qtdDivH: 1 });
  const dif = async acab => (await calcularPrecoItem(e(acab), semDesconto, leitor)).unitario - (await calcularPrecoItem(porta(acab), semDesconto, leitor)).unitario;
  // divisor: (800 − 20) mm = 0,78 m × 40 = 31,20; com +30% = 40,56
  assert.equal(Math.round((await dif('')) * 100) / 100, 31.2);
  assert.equal(Math.round((await dif('Pintado')) * 100) / 100, 40.56);
});

// ---------- rotas: tela (/calcular_preco), lista do sistema e gravação dão o mesmo valor ----------
function banco() {
  const b = bancoPedOrc();
  b.estado.acabamentos.push({ ACABAMENTO: 'Anodizado', VALOR: 0 }, { ACABAMENTO: 'Pintado', VALOR: 30 }, { ACABAMENTO: 'Preto', VALOR: 10 });
  return b;
}
const item = (acabamento, valorTela) => ({ frente: 'Porta de Correr', confirmacoes: ['sem_revestimento'], qtd: 2, altura: 2100, largura: 1600, obs: '',
  furos: { lista: [], lados: [] }, detalhes: { perfil: 'Perfil P', acabamento, cor: 'Preto', puxador: '', revestimento: '', sistema: 'S1', transpasse: '50',
    desempenador: false, posicoesFolhas: ['', ''] }, acessorios: [], historico: '', valorTela });
const calcTela = async (chamar, acabPerfil) => {
  const lista = await (await chamar(`/ped_orc/sistema_correr?nome=S1&folhas=2&larguraVao=1600&clienteCodigo=7&acabPerfil=${acabPerfil}`)).json();
  const r = await chamar('/calcular_preco', 'POST', { frente: 'Porta de Correr', clienteCodigo: 7, altura: 2060, largura: 825, qtd: 2, perfil: 'Perfil P', acabPerfil,
    acessorios: lista.acessorios.map(a => ({ nome: a.nome, classe: a.classe, qtd: a.qtd, tamanho: a.tamanho, origem: 'SISTEMA DE CORRER' })) });
  return { lista, preco: await r.json() };
};

test('tela e gravação iguais; cada item de correr usa o acabamento do seu perfil; complemento grava o preço pintado', async t => {
  const { banco: b, chamar } = await prepararPedOrc(t, { banco: banco() });
  const a = await calcTela(chamar, 'Pintado'), p = await calcTela(chamar, 'Preto');
  assert.deepEqual(a.lista.acessorios.map(x => [x.nome, x.valorTabela, x.valorTotal]), [['Trilho Sup', 52, 166.4], ['Roldana', 15, 60]]);
  assert.deepEqual(a.preco.acessorios.map(x => x.valorTotal), [166.4, 60]);
  assert.deepEqual(p.preco.acessorios.map(x => x.valorTotal), [140.8, 60]);
  // porta: 5,77 m × 100 × 2 folhas = 1154; + 30% = 1500,20; + 166,40 + 60 = 1726,60
  assert.equal(a.preco.total, 1726.6);
  const r = await chamar('/ped_orc/salvar', 'POST', { modo: 'novo', tipo: 'Orçamento', clienteCodigo: 7, descontoPct: 0,
    totalTela: a.preco.total + p.preco.total, itens: [item('Pintado', a.preco.unitario), item('Preto', p.preco.unitario)] });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.avisos && j.avisos.precoDivergente, undefined);
  assert.deepEqual(b.complementos.map(c => [c.ITEM_PEDIDO, c.COMPLEMENTO, c.UNITARIO]),
    [[1, 'Trilho Sup', 52], [1, 'Roldana', 15], [2, 'Trilho Sup', 44], [2, 'Roldana', 15]]);
});

test('tela: manda a classe dos acessórios e o acabamento do perfil ao calcular e ao buscar o sistema', () => {
  const h = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8');
  assert.equal((h.match(/acessoriosItem\.map\(a => \(\{ nome: a\.nome, classe: a\.classe, qtd: a\.qtd, tamanho: a\.tamanho \|\| 0, origem: a\.origem \}\)\)/g) || []).length, 2);
  assert.match(h, /somenteAcessorios: true, acabPerfil: g\('f-acab'\)/);
  assert.match(h, /clienteCodigo: val\('sel-cliente'\), acabPerfil: val\('f-acab'\)/);
});
