const test = require('node:test');
const assert = require('node:assert/strict');
const { traduzirDocumento, impressaoDigital, carimboItens } = require('../calculo/leitura_vb');

const cab = { id: 1, TIPO: 'Pedido', NUMERO: 123, RAZAO_SOCIAL: 'CLIENTE TESTE', CLIENTE_FINAL: 'Fulano', OBS_GERAL: 'obs', DESCONTO: 5,
  DATA: '2026-08-10 14:30:00', DATA_PRONTO: '2026-09-01 00:00:00', SITUACAO: 'Em Produção', FINANCEIRO: 'A Receber' };
const vazio = () => ({ cab, lista: [], itensV4: [], complementos: [], furacao: [], serralheria: [], serralheriaComp: [], vidros: [], perfis: [] });
// configuração de folha no formato do ModPedOrc (ped_orc_itens_v4)
const cfg = (item, k, mudar = {}) => ({ ID: item * 10 + k, TIPO: 'Pedido', NUMERO: 123, TIPO_PRODUTO: 'Porta de giro', ITEM_PEDIDO: item, ITEM: k, PORTA: `Folha ${k}`,
  QTD: 2, ALTURA_VAO: 0, LARGURA_VAO: 0, ALTURA: 2000, LARGURA: 500, PERFIL: 'Perfil P', ACABAMENTO_PERFIL: 'Anodizado', COR_PERFIL: 'Preto',
  USINAGEM_PERFIL: null, REVESTIMENTO: 'Vidro V', COR_REVESTIMENTO: 'Incolor', PUXADOR: 'Puxador X', ACABAMENTO_PUXADOR: 'Escovado', COR_PUXADOR: 'Preto',
  TAM_PUXADOR: 300, USINAGEM_PUXADOR: null, TIPO_PUXADOR: 'Sobreposto', QTD_PUXADOR: 1, POSICAO_PUXADOR: 'Lateral Direita Superior',
  DIVISOR: null, ACABAMENTO_DIVISOR: null, COR_DIVISOR: null, QTD_HORIZONTAL: 0, QTD_VERTICAL: 0, TAM_DIV_HORIZONTAL: 0, TAM_DIV_VERTICAL: 0,
  OBS: null, UNITARIO: 700, TOTAL: 1400, ...mudar });
const linha = (item, mudar = {}) => ({ id: item, TIPO: 'Pedido', NUMERO: 123, ITEM: item, TIPO_PRODUTO: 'Porta de giro', PRODUTO: 'Porta de giro', QTD: 4,
  DESCRICAO: 'Tipo de produto: Porta de giro\r\n', UNITARIO: 700, TOTAL: 2800, OBSERVACAO: null, PORCENTAGEM: '', ...mudar });
const furo = (id, item, n, tam, lado) => ({ id, NUMERO: 123, TIPO: 'Pedido', ITEM: item, FURO: String(n), LADO: lado, TAMANHO: tam });

function giro4() {
  const l = vazio();
  l.lista.push(linha(1));
  l.itensV4.push(cfg(1, 1), cfg(1, 2, { POSICAO_PUXADOR: 'Lateral Esquerda Superior' }));
  l.furacao.push(furo(1, 1, 1, 100, 'Esquerdo'), furo(2, 1, 2, 900, 'Esquerdo'), furo(3, 1, 1, 100, 'Direito'), furo(4, 1, 2, 900, 'Direito'));
  return l;
}

test('cabeçalho', () => {
  const { cabecalho } = traduzirDocumento(vazio(), { sistemas: {} });
  assert.deepEqual(cabecalho, { tipo: 'Pedido', numero: 123, razaoSocial: 'CLIENTE TESTE', clienteFinal: 'Fulano', obsGeral: 'obs', descontoPct: 5,
    data: '2026-08-10 14:30:00', dataEntrega: '2026-09-01', situacao: 'Em Produção', financeiro: 'A Receber' });
});

test('porta de giro com 4 folhas em 2 configurações e furos por configuração', () => {
  const [it] = traduzirDocumento(giro4(), { sistemas: {} }).itens;
  assert.equal(it.travado, undefined);
  assert.deepEqual(it.origem, { item: 1, estado: 'intacto' });
  assert.deepEqual([it.frente, it.qtd, it.altura, it.largura], ['Porta de giro', 4, 2000, 500]);
  assert.deepEqual(it.detalhes.posicoesFolhas, ['Lateral Direita Superior', 'Lateral Direita Superior', 'Lateral Esquerda Superior', 'Lateral Esquerda Superior']);
  assert.deepEqual(it.furos, { lista: [100, 900], lados: ['Esquerdo', 'Esquerdo', 'Direito', 'Direito'], referenciaInvertida: false });
  assert.deepEqual([it.detalhes.perfil, it.detalhes.acabamento, it.detalhes.cor, it.detalhes.puxador, it.detalhes.tamanhoPux, it.detalhes.revestimento],
    ['Perfil P', 'Anodizado', 'Preto', 'Puxador X', '300', 'Vidro V']);
  assert.deepEqual([it.valor, it.valorBase, it.historico], [700, 700, '']);
});

test('% gravada: valor original sem %', () => {
  const l = giro4();
  l.lista[0] = linha(1, { PORCENTAGEM: '+10', UNITARIO: 110 });
  const [it] = traduzirDocumento(l, { sistemas: {} }).itens;
  assert.deepEqual([it.valor, it.valorBase, it.historico], [110, 100, '+10']);
});

const S1 = { descontoAltura: 40, itens: [{ modelo: 'Trilho Sup', classe: 'Trilho superior' }, { modelo: 'Desemp', classe: 'Desempenador' }] };
function correr(mudarCfg = {}, mudarLinha = {}) {
  const l = vazio();
  l.lista.push(linha(1, { TIPO_PRODUTO: 'Porta de correr', PRODUTO: 'Porta de correr', QTD: 1, UNITARIO: 1300, TOTAL: 1300,
    DESCRICAO: 'Tam: 2100x1600mm | Per: Perfil P Anodizado | Sist: S1 | Pux:  | Rev:  | Portas: 2 | Furos: 0', ...mudarLinha }));
  l.itensV4.push(cfg(1, 1, { TIPO_PRODUTO: 'Porta de correr', ALTURA: 2060, LARGURA: 825, ALTURA_VAO: 2100, LARGURA_VAO: 1600,
    PUXADOR: null, ACABAMENTO_PUXADOR: null, COR_PUXADOR: null, TAM_PUXADOR: 0, TIPO_PUXADOR: null, QTD_PUXADOR: 0, POSICAO_PUXADOR: null, REVESTIMENTO: null, COR_REVESTIMENTO: null, ...mudarCfg }));
  l.complementos.push({ id: 1, TIPO: 'Pedido', NUMERO: 123, ITEM_PEDIDO: 1, ITEM: 1, QTD: 2, COMPLEMENTO: 'Trilho Sup', TAMANHO: 1600, UNITARIO: 40 },
    { id: 2, TIPO: 'Pedido', NUMERO: 123, ITEM_PEDIDO: 1, ITEM: 2, QTD: 2, COMPLEMENTO: 'Desemp', TAMANHO: 0, UNITARIO: 60 },
    { id: 3, TIPO: 'Pedido', NUMERO: 123, ITEM_PEDIDO: 1, ITEM: 3, QTD: 1, COMPLEMENTO: 'Fechadura', TAMANHO: 0, UNITARIO: 30 });
  return l;
}

test('porta de correr com sistema: vão na tela, transpasse, desempenador e acessórios por origem', () => {
  const [it] = traduzirDocumento(correr(), { sistemas: { S1 } }).itens;
  assert.equal(it.travado, undefined, it.motivo);
  assert.deepEqual([it.frente, it.qtd, it.altura, it.largura], ['Porta de Correr', 2, 2100, 1600]);
  assert.deepEqual([it.detalhes.sistema, it.detalhes.transpasse, it.detalhes.desempenador], ['S1', '50', true]);
  assert.deepEqual(it.acessorios, [{ nome: 'Trilho Sup', qtd: 2, tamanho: 1600, origem: 'SISTEMA DE CORRER' },
    { nome: 'Desemp', qtd: 2, tamanho: 0, origem: 'SISTEMA DE CORRER' }, { nome: 'Fechadura', qtd: 1, tamanho: 0, origem: 'MANUAL' }]);
  assert.equal(it.valor, 650); // por folha, como a tela mostra
});

test('porta de correr sem vão gravado = Sem sistema, medida da porta', () => {
  const l = correr({ ALTURA: 2100, LARGURA: 1600, ALTURA_VAO: null, LARGURA_VAO: null });
  l.complementos = [];
  const [it] = traduzirDocumento(l, { sistemas: {} }).itens;
  assert.deepEqual([it.detalhes.sistema, it.altura, it.largura, it.detalhes.desempenador], ['Sem sistema', 2100, 1600, false]);
});

test('avulso e serralheria simples são traduzidos', () => {
  const l = vazio();
  l.lista.push(linha(1, { TIPO_PRODUTO: 'Perfil', PRODUTO: '', QTD: 2, UNITARIO: 300, TOTAL: 600 }),
    linha(2, { TIPO_PRODUTO: 'Metalons', PRODUTO: 'Grade', QTD: 1, UNITARIO: 45, TOTAL: 45 }));
  l.itensV4.push(cfg(1, 1, { TIPO_PRODUTO: 'Perfil', PORTA: '1', QTD: 2, ALTURA: 3000, LARGURA: 0, PERFIL: 'Perfil P', ACABAMENTO_PERFIL: null, COR_PERFIL: null, REVESTIMENTO: null, PUXADOR: null }));
  l.serralheria.push({ id: 1, TIPO: 'Pedido', NUMERO: 123, ITEM_PEDIDO: 2, ITEM: 1, QTD_ITENS: 1, PRODUTO: 'Grade', MATERIAL: 'Metalon 20', ACABAMENTO: '', COR: '',
    QTD_ALTURA: 1, ALTURA: 1000, QTD_LARGURA: 1, LARGURA: 500, QTD_PROFUNDIDADE: 1, PROFUNDIDADE: 0, QTD_SOLDAS: 2, UNITARIO: 45, TOTAL: 45, OBS: 'soldar' });
  const [a, s] = traduzirDocumento(l, { sistemas: {} }).itens;
  assert.deepEqual([a.frente, a.qtd, a.altura, a.detalhes.categoria, a.detalhes.avProduto, a.valor], ['Avulso', 2, 3000, 'Perfil', 'Perfil P', 300]);
  assert.deepEqual([s.frente, s.qtd, s.altura, s.largura, s.soldas, s.detalhes.produto, s.detalhes.material, s.obs], ['Serralheria', 1, 1000, 500, 2, 'Grade', 'Metalon 20', 'soldar']);
});

const motivo = (l, sistemas = {}) => { const [it] = traduzirDocumento(l, { sistemas }).itens; assert.equal(it.travado, true, 'devia travar'); return it.motivo; };

test('travas, cada uma com o motivo', () => {
  let l = vazio(); l.lista.push(linha(1, { TIPO_PRODUTO: 'Porta de passagem' }));
  assert.match(motivo(l), /só o VB edita/);
  l = vazio(); l.lista.push(linha(1));
  assert.match(motivo(l), /folhas gravadas/);
  l = giro4(); l.itensV4[1].PERFIL = 'Outro';
  assert.match(motivo(l), /diferentes/);
  l = giro4(); l.furacao[3].TAMANHO = 950;
  assert.match(motivo(l), /furos/);
  l = giro4(); l.itensV4[0].USINAGEM_PERFIL = 'Fresa';
  assert.match(motivo(l), /usinagem/);
  l = correr({}, { DESCRICAO: 'Tam: 2100x1600mm' });
  assert.match(motivo(l, { S1 }), /sistema/);
  l = correr();
  assert.match(motivo(l, {}), /sistema/); // S1 não está no cadastro
});

test('travado traz descrição, quantidade, valor e % para a lista', () => {
  const l = vazio(); l.lista.push(linha(1, { TIPO_PRODUTO: 'Porta de passagem', PORCENTAGEM: '+5', OBSERVACAO: 'x' }));
  const [it] = traduzirDocumento(l, { sistemas: {} }).itens;
  assert.deepEqual({ ...it, motivo: undefined }, { travado: true, motivo: undefined, frente: 'Porta de passagem', qtd: 4, descricao: 'Tipo de produto: Porta de giro\r\n',
    valor: 700, historico: '+5', obs: 'x', origem: { item: 1, estado: 'travado' } });
});

test('serralheria com várias peças no mesmo item vira a lista de peças (frmSerralheria.listaItens)', () => {
  const l = vazio();
  l.lista.push(linha(1, { TIPO_PRODUTO: 'Metalons', PRODUTO: 'Grade', QTD: 1 }));
  const s = { TIPO: 'Pedido', NUMERO: 123, ITEM_PEDIDO: 1, QTD_ITENS: 1, PRODUTO: 'Grade', ACABAMENTO: '', COR: '', QTD_ALTURA: 2, QTD_LARGURA: 3, QTD_PROFUNDIDADE: 1, PROFUNDIDADE: 0, OBS: '' };
  l.serralheria.push({ ...s, id: 2, ITEM: 2, QTD_ITENS: 2, UNITARIO: 90, MATERIAL: 'Cantoneira', ALTURA: 2000, LARGURA: 0, QTD_SOLDAS: 20 },
    { ...s, id: 1, ITEM: 1, UNITARIO: 45, MATERIAL: 'Metalon 20', ALTURA: 1000, LARGURA: 500, QTD_SOLDAS: 10 });
  const [it] = traduzirDocumento(l, { sistemas: {}, componentesSerr: {} }).itens;
  assert.equal(it.travado, undefined, it.motivo);
  assert.deepEqual(it.pecas.map(p => [p.material, p.altura, p.largura, p.soldas, p.qtdAltura]), [['Metalon 20', 1000, 500, 10, 2], ['Cantoneira', 2000, 0, 20, 2]]);
  assert.deepEqual(it.pecas.map(p => [p.qtd, p.valor]), [[1, 45], [2, 90]]);
  // a 1ª peça continua nos campos do item (compatibilidade)
  assert.deepEqual([it.altura, it.detalhes.material, it.detalhes.produto], [1000, 'Metalon 20', 'Grade']);
});

test('ida e volta: quantidade de puxador gravada diferente das posições trava', () => {
  const l = giro4(); l.itensV4[0].QTD_PUXADOR = 2; l.itensV4[1].QTD_PUXADOR = 2;
  assert.match(motivo(l), /não reproduz/);
});

test('ida e volta: sem puxador, o VB grava QTD_PUXADOR=1 e isso não trava (orçamento 21345)', () => {
  const l = vazio();
  l.lista.push(linha(1, { QTD: 1 }));
  l.itensV4.push(cfg(1, 1, { QTD: 1, PUXADOR: '', ACABAMENTO_PUXADOR: '', COR_PUXADOR: '', TAM_PUXADOR: 0, TIPO_PUXADOR: '', QTD_PUXADOR: 1, POSICAO_PUXADOR: '' }));
  const [it] = traduzirDocumento(l, { sistemas: {} }).itens;
  assert.equal(it.travado, undefined);
  assert.equal(it.detalhes.puxador, '');
});

test('ida e volta: com puxador nomeado, QTD_PUXADOR=1 sem posição continua travando', () => {
  const l = vazio();
  l.lista.push(linha(1, { QTD: 1 }));
  l.itensV4.push(cfg(1, 1, { QTD: 1, QTD_PUXADOR: 1, POSICAO_PUXADOR: '' }));
  assert.match(motivo(l), /não reproduz/);
});

test('impressão digital', () => {
  const a = giro4(), b = giro4();
  assert.match(impressaoDigital(a, 'Pedido'), /^[0-9a-f]{64}$/);
  assert.equal(impressaoDigital(a, 'Pedido'), impressaoDigital(b, 'Pedido'));
  b.itensV4[0] = Object.fromEntries(Object.entries(b.itensV4[0]).reverse()); // ordem das colunas não importa
  assert.equal(impressaoDigital(a, 'Pedido'), impressaoDigital(b, 'Pedido'));
  b.furacao[2].TAMANHO = 101;
  assert.notEqual(impressaoDigital(a, 'Pedido'), impressaoDigital(b, 'Pedido'));
  const c = giro4(); c.vidros.push({ id: 1, NUMERO: 123, MODELO: 'V' });
  assert.equal(impressaoDigital(giro4(), 'Orçamento'), impressaoDigital(c, 'Orçamento'));
  assert.notEqual(impressaoDigital(giro4(), 'Pedido'), impressaoDigital(c, 'Pedido'));
});

test('furos gravados fora de ordem pelo VB travam (a web regravaria em ordem)', () => {
  const l = giro4();
  l.furacao = [furo(1, 1, 1, 900, 'Esquerdo'), furo(2, 1, 2, 100, 'Esquerdo'), furo(3, 1, 1, 900, 'Direito'), furo(4, 1, 2, 100, 'Direito')];
  assert.match(motivo(l), /não reproduz/);
});

test('porta de correr de uma folha mais estreita que o vão: reabre com a largura própria da porta e o vão na tela', () => {
  const l = correr({ QTD: 1, LARGURA: 800, LARGURA_VAO: 1500 }, { DESCRICAO: 'Tam: 2100x1500mm | Per: Perfil P Anodizado | Sist: S1 | Pux:  | Rev:  | Portas: 1 | Furos: 0' });
  l.complementos = [{ id: 1, TIPO: 'Pedido', NUMERO: 123, ITEM_PEDIDO: 1, ITEM: 1, QTD: 1, COMPLEMENTO: 'Trilho Sup', TAMANHO: 1500, UNITARIO: 40 }];
  const [it] = traduzirDocumento(l, { sistemas: { S1 } }).itens;
  assert.equal(it.travado, undefined, it.motivo);
  assert.deepEqual([it.qtd, it.largura, it.detalhes.largurasFolhas], [1, 1500, [800]]);
});

test('porta de correr gravada pelo VB com QTD = nº de folhas em cada linha (pedido 23385): lê 3 folhas, não 9', () => {
  const l = vazio();
  l.lista.push(linha(1, { TIPO_PRODUTO: 'Porta de correr', PRODUTO: 'Porta de correr', QTD: 1,
    DESCRICAO: 'Tam: 2270x0mm | Per: Perfil P Anodizado | Sist: Sem sistema | Pux: Puxador X | Rev: Vidro V | Portas: 3 | Furos: 0' }));
  const base = { TIPO_PRODUTO: 'Porta de correr', QTD: 3, ALTURA: 2270, TIPO_PUXADOR: 'Total', TAM_PUXADOR: 2270 };
  l.itensV4.push(cfg(1, 1, { ...base, LARGURA: 612, QTD_PUXADOR: 1, POSICAO_PUXADOR: 'LATERAL ESQUERDA TOTAL' }),
    cfg(1, 2, { ...base, LARGURA: 575, QTD_PUXADOR: 2, POSICAO_PUXADOR: 'LATERAL ESQUERDA TOTAL, LATERAL DIREITA TOTAL' }),
    cfg(1, 3, { ...base, LARGURA: 612, QTD_PUXADOR: 1, POSICAO_PUXADOR: 'LATERAL DIREITA TOTAL' }));
  const [it] = traduzirDocumento(l, { sistemas: {} }).itens;
  assert.equal(it.travado, undefined, it.motivo);
  assert.equal(it.qtd, 3, 'são 3 portas (uma por linha), não 9');
  assert.deepEqual(it.detalhes.posicoesFolhas, ['LATERAL ESQUERDA TOTAL', 'LATERAL ESQUERDA TOTAL, LATERAL DIREITA TOTAL', 'LATERAL DIREITA TOTAL']);
  assert.deepEqual(it.detalhes.largurasFolhas, [0, 575, 0]);
});

test('QTD inflada do VB: só com "Portas: N", N linhas e todas com QTD = N; grupos da web (soma das QTD = N) seguem como estão', () => {
  const { qtdInfladaVB } = require('../calculo/engenharia');
  const L = (...q) => q.map(QTD => ({ QTD }));
  assert.equal(qtdInfladaVB(L(3, 3, 3), 'Tam: 1x1mm | Portas: 3 | Furos: 0'), true);
  assert.equal(qtdInfladaVB(L(2, 2), 'Portas: 2'), true);
  assert.equal(qtdInfladaVB(L(1, 4, 1), 'Portas: 6'), false, 'grupos da web: 1 + 4 + 1 = 6 folhas');
  assert.equal(qtdInfladaVB(L(1, 1, 1), 'Portas: 3'), false, 'QTD já é 1');
  assert.equal(qtdInfladaVB(L(3, 3, 3), 'sem a contagem na descrição'), false);
  assert.equal(qtdInfladaVB(L(3, 3), 'Portas: 3'), false, 'linhas diferentes de N');
  assert.equal(qtdInfladaVB(L(1), 'Portas: 1'), false);
});

test('produto pronto: traduz com a fotografia; sem a linha vira travado; linha órfã ignorada', () => {
  const dados = JSON.stringify({ esquema: 1, medidas: { L: 800, A: 600, P: 0 }, respostas: {}, cores: {}, ajustes: [], extras: [], componentes: [{ id: 'fonte' }], frase: 'F', percentual: 20 });
  const base = { cab: { TIPO: 'Orçamento', NUMERO: 1 }, itensV4: [], complementos: [], furacao: [], serralheria: [], serralheriaComp: [] };
  const pp = { ITEM: 1, MODELO_ID: 3, MODELO_VERSAO: 2, MODELO_NOME: 'Espelho iluminado', DADOS: dados };
  const lista = [{ ITEM: 1, TIPO_PRODUTO: 'Produto pronto', QTD: 2, UNITARIO: 544.18, DESCRICAO: 'F', PORCENTAGEM: '', OBSERVACAO: '' }];
  const ok = traduzirDocumento({ ...base, lista, pp: [pp] }).itens[0];
  assert.deepEqual([ok.frente, ok.pp.modeloId, ok.travado], ['Produto pronto', 3, undefined]);
  assert.deepEqual([ok.qtd, ok.largura, ok.altura, ok.profundidade, ok.valor, ok.valorBase, ok.descricao], [2, 800, 600, 0, 544.18, 544.18, 'F']);
  assert.deepEqual(ok.origem, { item: 1, estado: 'intacto' });
  assert.doesNotMatch(JSON.stringify(ok), /percentual/);
  assert.match(traduzirDocumento({ ...base, lista, pp: [] }).itens[0].motivo, /sem a composição gravada/);
  // documento antigo (sem a chave pp) também trava, sem quebrar
  assert.match(traduzirDocumento({ ...base, lista }).itens[0].motivo, /sem a composição gravada/);
  // fotografia ilegível trava em vez de derrubar a leitura do documento
  const ruim = traduzirDocumento({ ...base, lista, pp: [{ ...pp, DADOS: '{quebrado' }] }).itens[0];
  assert.equal(ruim.travado, true);
  // a fotografia de outro item não serve
  assert.equal(traduzirDocumento({ ...base, lista, pp: [{ ...pp, ITEM: 2 }] }).itens[0].travado, true);
  const porta = traduzirDocumento({ ...base, lista: [{ ITEM: 1, TIPO_PRODUTO: 'Serviço', QTD: 1, UNITARIO: 10 }], itensV4: [{ ITEM_PEDIDO: 1, ITEM: 1, QTD: 1, PERFIL: 'Corte' }], pp: [pp] }).itens[0];
  assert.equal(porta.frente, 'Avulso');   // linha órfã de web_pp_itens não muda o item do VB
});

test('impressão digital: documento sem produto pronto não muda; com produto pronto muda com a fotografia; carimbo ignora web_pp_itens', () => {
  const a = { cab: { NUMERO: 1 }, lista: [{ id: 1, ITEM: 1 }], itensV4: [], complementos: [], furacao: [], serralheria: [], serralheriaComp: [] };
  assert.equal(impressaoDigital({ ...a, pp: [] }, 'Orçamento'), impressaoDigital(a, 'Orçamento'));
  // documento sem produto pronto: linha órfã de web_pp_itens (mesmo ITEM ou outro) nunca muda a impressão
  assert.equal(impressaoDigital({ ...a, pp: [{ id: 2, ITEM: 1, DADOS: 'x' }] }, 'Orçamento'), impressaoDigital(a, 'Orçamento'));
  assert.equal(impressaoDigital({ ...a, pp: [{ id: 2, ITEM: 7, DADOS: 'x' }] }, 'Pedido'), impressaoDigital(a, 'Pedido'));
  // com produto pronto: a fotografia do item entra; a órfã de outro ITEM não
  const comPP = { ...a, lista: [{ id: 1, ITEM: 1, TIPO_PRODUTO: 'Produto pronto' }] };
  const fx = { id: 2, ITEM: 1, DADOS: 'x' }, orfa = { id: 3, ITEM: 2, DADOS: 'z' };
  assert.notEqual(impressaoDigital({ ...comPP, pp: [fx] }, 'Orçamento'), impressaoDigital({ ...comPP, pp: [{ ...fx, DADOS: 'y' }] }, 'Orçamento'));
  assert.notEqual(impressaoDigital({ ...comPP, pp: [fx] }, 'Orçamento'), impressaoDigital(comPP, 'Orçamento'));
  assert.equal(impressaoDigital({ ...comPP, pp: [fx, orfa] }, 'Orçamento'), impressaoDigital({ ...comPP, pp: [fx] }, 'Orçamento'));
  // produto pronto sem a fotografia: mesma regra de antes (sem a tabela)
  assert.equal(impressaoDigital({ ...comPP, pp: [orfa] }, 'Orçamento'), impressaoDigital(comPP, 'Orçamento'));
  assert.equal(carimboItens({ ...a, pp: [{ id: 2, ITEM: 1, DADOS: 'x' }] }), carimboItens(a));
});
