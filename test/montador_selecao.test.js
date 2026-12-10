// Montador de móveis: duas peças escolhidas (Ctrl + clique), os desenhos dos encaixes e os nomes editáveis das peças.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');
const S = require('../calculo/movel_salvo.js');
const Info = require('../calculo/movel_info.js');
const D = require('../js/montador_encaixe_desenho.js');
const Cena = require('../js/montador3d.js');
const P = require('../js/montador_paineis.js');
const { tela } = require('./apoio/telaMontador.js');

// caixote: 1 lateral esq., 2 lateral dir., 3 tampo, 4 base, 5 fundo
const novo = (modelo = 'caixote') => M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo }).movel;
function montar(movel = novo()) {
  const cena = {};
  const t = tela({ guardado: { montador_movel_rascunho: M.serializar(movel) }, webgl: true,
    criarCena: (_, avisos) => { cena.avisos = avisos; return { zoom() {}, vista() {}, destruir() {}, ponto: () => null, mmPorPx: () => 1, posicaoSelecionada: () => null, cancelar: () => false, desenhar(caixas) { cena.caixas = caixas; } }; } });
  t.no('mv-abrir').disparar('click');
  const marcadas = campo => [...new Set(cena.caixas.filter(c => c[campo]).map(c => c.id))];
  const escolhidas = () => [marcadas('selecionada'), marcadas('par')];
  const linhas = () => t.no('mv-painel-encaixes').children[1].children;
  return { ...t, cena, escolhidas, linhas, clicar: id => cena.avisos.aoSelecionar(id), somar: id => cena.avisos.aoSomar(id) };
}

test('Ctrl + clique soma a segunda peça, abre a guia Encaixes e mostra só o encontro das duas', () => {
  const t = montar();
  t.clicar(1);
  t.somar(3);
  assert.deepEqual(t.escolhidas(), [[1], [3]]);
  assert.equal(t.no('mv-painel-encaixes').hidden, false);
  assert.equal(t.linhas().length, 1);
  assert.ok(t.textos('mv-painel-encaixes').includes('Encaixe entre Lateral nº 1 e Tampo nº 3.'));
  assert.ok(t.textos('mv-painel-encaixes').includes('Canto superior esquerdo'));
  assert.equal(t.no('mv-status-sel').textContent, 'Selecionadas: Lateral nº 1 + Tampo nº 3');
  t.cartaoDeTipo('mv-painel-encaixes', 'b').disparar('click');
  assert.equal(t.tipoMarcado('mv-painel-encaixes'), 'b');
  assert.deepEqual(t.escolhidas(), [[1], [3]], 'trocar o tipo mantém as duas');
});

test('Ctrl + clique de novo tira a peça; clique normal volta a uma; Esc limpa; Delete não apaga com duas', () => {
  const t = montar();
  t.clicar(1); t.somar(3); t.somar(3);
  assert.deepEqual(t.escolhidas(), [[1], []]);
  t.somar(3); t.somar(1);
  assert.deepEqual(t.escolhidas(), [[3], []], 'tirar a primeira deixa a segunda');
  t.somar(2);
  t.tecla('Delete');
  assert.equal(t.rascunho().movel.pecas.length, 5);
  t.clicar(4);
  assert.deepEqual(t.escolhidas(), [[4], []]);
  t.somar(2);
  t.tecla('Escape');
  assert.deepEqual(t.escolhidas(), [[], []]);
  assert.equal(t.no('mv-camada').hidden, false);
  t.somar(2);
  assert.deepEqual(t.escolhidas(), [[2], []], 'sem nada escolhido, Ctrl + clique escolhe uma');
});

test('duas peças que não se encostam: frase curta', () => {
  const t = montar();
  t.clicar(1); t.somar(2);
  assert.ok(t.textos('mv-painel-encaixes').includes('Estas duas peças não se encostam: não há encaixe entre elas.'));
});

test('Shift+F10 e o menu do ponteiro voltam a uma peça antes de Apagar', () => {
  const t = montar();
  t.clicar(1); t.somar(3);
  t.tecla('F10', { shiftKey: true });
  assert.deepEqual(t.escolhidas(), [[1], []]);
  assert.ok(t.menu.rotulos().includes('Apagar'));
  assert.equal(t.rascunho().movel.pecas.length, 5);
  t.tecla('Escape');
  t.somar(3);
  t.cena.avisos.aoMenu(3, 10, 10);
  assert.deepEqual(t.escolhidas(), [[3], []]);
  t.menu.escolher('Apagar');
  assert.deepEqual(t.rascunho().movel.pecas.map(p => p.id), [1, 2, 4, 5]);
});

test('menu "Encaixar com…": a peça tocada em seguida vira a segunda', () => {
  const t = montar();
  t.cena.avisos.aoMenu(1, 10, 10);
  t.menu.escolher('Encaixar com…');
  assert.match(t.no('mv-msg').textContent, /outra peça para encaixar com Lateral nº 1/);
  t.clicar(3);
  assert.deepEqual(t.escolhidas(), [[1], [3]]);
  assert.equal(t.linhas().length, 1);
});

test('lista de peças: Ctrl + clique soma', () => {
  const t = montar();
  t.no('mv-ver-pecas').disparar('click');
  t.botao('mv-lista', 'Lateral nº 1: H= 1200 x L= 18 x P= 450 mm').disparar('click');
  t.no('mv-ver-pecas').disparar('click');
  t.botao('mv-lista', 'Tampo nº 3: H= 18 x L= 764 x P= 450 mm').disparar('click', { ctrlKey: true });
  assert.deepEqual(t.escolhidas(), [[1], [3]]);
});

test('Encaixar com… mantém o pedido durante o arraste e completa no clique seguinte', () => {
  for (const [botao, plano] of [['mv-frente', undefined], ['mv-girar', 430]]) {
    const t = montar(M.inserir(novo(), 'prateleira', 400, 600).movel);
    t.no(botao).disparar('click');
    const a = t.cena.avisos;
    a.aoMenu(1, 10, 10);
    t.menu.escolher('Encaixar com…');
    assert.equal(a.aguardaPar(), true);
    a.aoSelecionar(6, false);
    a.aoArrastar(6, 400, 700, true, 'mover', plano);
    a.aoSoltar();
    assert.deepEqual(t.escolhidas(), [[6], []]);
    assert.equal(M.blocoLogico(M.resolver(t.rascunho().movel).blocos, 6).y0, 691);
    assert.equal(a.aguardaPar(), true);
    if (plano === undefined) a.aoSomar(3);
    else a.aoSelecionar(3);
    assert.deepEqual(t.escolhidas(), [[1], [3]]);
  }
});

test('só a segunda peça ganha a marca "par" na cena', () => {
  const caixas = Cena.caixasDaCena(novo(), { selecionado: 1, par: 3 });
  assert.deepEqual(caixas.filter(c => c.par).map(c => c.id), [3]);
  assert.deepEqual(caixas.filter(c => c.selecionada).map(c => c.id), [1]);
});

const descrever = (m, chave) => D.descrever(m, M.encontros(m).find(e => e.chave === chave));

test('o lugar do encontro sai da geometria: os quatro cantos, o T, a vista de cima e a de lado', () => {
  const m = novo();
  assert.equal(descrever(m, '1|3|x').rotulo, 'Canto superior esquerdo');
  assert.equal(descrever(m, '2|3|x').rotulo, 'Canto superior direito');
  assert.equal(descrever(m, '1|4|x').rotulo, 'Canto inferior esquerdo');
  assert.equal(descrever(m, '2|4|x').rotulo, 'Canto inferior direito');
  assert.equal(descrever(m, '1|5|x').rotulo, 'Canto traseiro esquerdo (visto de cima)');
  assert.equal(descrever(m, '2|5|x').rotulo, 'Canto traseiro direito (visto de cima)');
  assert.equal(descrever(m, '3|5|y').rotulo, 'Canto superior traseiro (visto de lado)');
  const comPrateleira = M.inserir(m, 'prateleira', 400, 600).movel;
  assert.equal(descrever(comPrateleira, '1|6|x').rotulo, 'Encontro em T à esquerda');
  assert.equal(descrever(comPrateleira, '2|6|x').rotulo, 'Encontro em T à direita');
  // não depende do tipo escolhido
  const trocado = M.encaixar(m, '1|3|x', { tipo: 'b' }).movel;
  assert.equal(descrever(trocado, '1|3|x').rotulo, 'Canto superior esquerdo');
});

test('o desenho mostra quem passa: chega à quina externa; a coberta para na face; 45° divide pela diagonal', () => {
  for (const [chave, quinaX] of [['1|3|x', 0], ['2|3|x', 72]]) {
    const d = descrever(novo(), chave);
    const cantoDoTopo = (tipo, cor) => D.formas(d, tipo).poligonos.filter(p => p.cor === cor).some(p => p.pontos.some(([x, y]) => x === quinaX && y === 0));
    // cor 1 = a lateral (em pé), cor 2 = o tampo
    assert.deepEqual([cantoDoTopo('a', 1), cantoDoTopo('a', 2)], [true, false], 'lateral passa');
    assert.deepEqual([cantoDoTopo('b', 1), cantoDoTopo('b', 2)], [false, true], 'tampo passa');
    assert.deepEqual([cantoDoTopo('45', 1), cantoDoTopo('45', 2)], [true, true], 'meia-esquadria');
  }
  const fundo = descrever(novo(), '1|5|x');
  assert.notDeepEqual(D.formas(fundo, 'canal'), D.formas(fundo, 'sobreposto'));
  assert.equal(D.formas(fundo, 'sobreposto').linhas.length, 1);
});

test('todo encontro de um móvel tamponado com rodapé tem desenho para cada tipo', () => {
  const m = M.inserir(novo('tamponado'), 'prateleira', 400, 600).movel;
  m.rodape = { altura: 100, recuo: 50 };
  for (const e of M.encontros(m)) {
    const d = D.descrever(m, e);
    for (const tipo of e.tiposPossiveis) {
      const f = D.formas(d, tipo);
      assert.ok(f.poligonos.length >= 2, `${e.chave} ${tipo}`);
      assert.ok(f.poligonos.every(p => p.pontos.every(q => q.every(Number.isFinite))), `${e.chave} ${tipo}`);
    }
  }
});

test('dois fundos paralelos mostram o rasgo no Canal e o parafuso no Sobreposto', () => {
  const m = novo('vazio');
  M.peca(m, 'fundo');
  M.peca(m, 'fundo', { pos: { de: 'inicio', mm: 9 } });
  const fundos = descrever(m, '1|2|z');
  const canal = D.formas(fundos, 'canal'), sobreposto = D.formas(fundos, 'sobreposto');
  assert.ok(canal.poligonos.some(p => p.pontos.length > 4));
  assert.ok(sobreposto.poligonos.every(p => p.pontos.length === 4));
  assert.equal(canal.linhas.length, 0);
  assert.equal(sobreposto.linhas.length, 1);
});

test('nome: grava só quando preenchido, aparado em 40; vazio volta ao automático', () => {
  const m = novo();
  assert.equal(Info.nomeDe(m, 3), 'Tampo nº 3');
  const r = M.renomear(m, 3, `  Tampo   de cima ${'x'.repeat(60)}`).movel;
  assert.equal(r.nomes[3].length, M.NOME_MAX);
  assert.ok(Info.nomeDe(r, 3).startsWith('Tampo de cima x'));
  assert.equal(M.renomear(r, 3, '   ').movel.nomes, undefined);
  assert.equal(m.nomes, undefined, 'não muda o móvel de entrada');
  const rotulos = P.arvore(M.renomear(M.renomear(m, 3, 'Chapéu').movel, 1, 'Lado A').movel)[0].itens.map(i => i.texto);
  assert.deepEqual(rotulos.slice(0, 3), ['Lado A', 'Lateral nº 2', 'Chapéu']);
});

test('nome persiste no rascunho e na biblioteca; móvel antigo continua igual; lixo é descartado', () => {
  const m = M.renomear(novo(), 3, 'Chapéu').movel;
  assert.deepEqual(M.restaurar(M.serializar(m)).movel.nomes, { 3: 'Chapéu' });
  assert.deepEqual(S.validarMovel(m).movel.nomes, { 3: 'Chapéu' });
  assert.equal(S.validarMovel(novo()).movel.nomes, undefined);
  assert.equal(M.serializar(novo()).includes('nomes'), false);
  const sujo = { ...novo(), nomes: { 3: 'ok', 99: 'órfão', 1: 7, outra: 'x', rodape: 'Saia' } };
  assert.deepEqual(S.validarMovel(sujo).movel.nomes, { 3: 'ok' });
  assert.deepEqual(M.restaurar(JSON.stringify({ versao: 1, movel: sujo })).movel.nomes, { 3: 'ok' });
  assert.equal(M.restaurar(M.serializar({ ...novo(), nomes: 'texto' })).movel.nomes, undefined);
});

test('rodapé apagado perde o nome ao recriar, com ou sem reabertura do rascunho', () => {
  for (const reabrir of [false, true]) {
    const t = montar();
    t.botao('mv-pecas', 'Rodapé').disparar('click');
    t.mudar(t.achar('mv-propriedades', 'Nome'), 'Saia');
    assert.equal(t.rascunho().movel.nomes.rodape, 'Saia');
    t.botao('mv-propriedades', 'Apagar').disparar('click');
    assert.equal(t.rascunho().movel.nomes, undefined);
    const destino = reabrir ? montar(t.rascunho().movel) : t;
    destino.botao('mv-pecas', 'Rodapé').disparar('click');
    assert.equal(Info.nomeDe(destino.rascunho().movel, 'rodape'), 'Rodapé');
  }
});

test('a cópia nasce com o nome automático e as mensagens citam o nome dado', () => {
  const m = M.renomear(M.inserir(novo(), 'prateleira', 400, 600).movel, 6, 'Sapateira').movel;
  const d = M.duplicar(m, 6);
  assert.equal(Info.nomeDe(d.movel, d.id), `Prateleira nº ${d.id}`);
  assert.equal(Info.comNomes(m, 'O encaixe faria a peça nº 6 ficar sobre a peça nº 3.'), 'O encaixe faria a peça “Sapateira” ficar sobre a peça nº 3.');
  assert.equal(Info.comNomes(m, 'A folga entre as peças nº 1 e nº 6 não cabe.'), 'A folga entre as peças nº 1 e “Sapateira” não cabe.');
});

test('campo Nome nas Propriedades: grava, aparece na lista, nos encaixes e no rodapé, e o Desfazer volta', () => {
  const t = montar();
  t.clicar(3);
  t.mudar(t.achar('mv-propriedades', 'Nome'), 'Chapéu');
  assert.deepEqual(t.rascunho().movel.nomes, { 3: 'Chapéu' });
  assert.equal(t.no('mv-status-sel').textContent.startsWith('Selecionado: Chapéu ('), true);
  assert.ok(t.textos('mv-lista').includes('Chapéu: H= 18 x L= 764 x P= 450 mm'));
  t.somar(1);
  assert.ok(t.textos('mv-painel-encaixes').includes('Chapéu passa'));
  t.no('mv-desfazer').disparar('click');
  assert.equal(t.rascunho().movel.nomes, undefined);
  assert.ok(t.textos('mv-lista').includes('Tampo nº 3: H= 18 x L= 764 x P= 450 mm'));
});

test('nome repetido ganha o primeiro número livre, sem ligar para maiúsculas e espaços', () => {
  let m = M.renomear(novo(), 1, 'Porta direita').movel;
  const dois = M.renomear(m, 2, '  porta   DIREITA ');
  assert.equal(dois.movel.nomes[2], 'porta DIREITA 1');
  assert.ok(dois.aviso.includes('porta DIREITA 1'));
  m = M.renomear(m, 2, 'Porta direita').movel;
  assert.equal(M.renomear(m, 3, 'Porta direita').movel.nomes[3], 'Porta direita 2');
  assert.equal(M.renomear(m, 3, 'Porta direita 1').movel.nomes[3], 'Porta direita 2');
  assert.deepEqual(M.renomear(m, 2, 'Porta direita 1'), { ok: true, movel: m }, 'regravar o próprio nome não muda nada');
  assert.equal(M.renomear(m, 1, 'Porta direita').aviso, undefined);
});

test('nome repetido: respeita 40 caracteres e os automáticos das outras peças', () => {
  const longo = 'x'.repeat(M.NOME_MAX);
  const m = M.renomear(M.renomear(novo(), 1, longo).movel, 2, longo).movel;
  assert.equal(m.nomes[2], 'x'.repeat(M.NOME_MAX - 2) + ' 1');
  assert.equal(M.renomear(novo(), 1, 'tampo nº 3').movel.nomes[1], 'tampo nº 3 1');
  assert.equal(M.renomear(novo(), 3, 'Tampo nº 3').aviso, undefined);
});

test('o nome automático de peça nova não repete um nome dado', () => {
  const base = novo(), proximo = base.proximoId;
  const m = M.renomear(base, 1, `Prateleira nº ${proximo}`).movel;
  const com = M.inserir(m, 'prateleira', 400, 600).movel;
  assert.equal(Info.nomeDe(com, proximo), `Prateleira nº ${proximo} 1`);
  assert.equal(Info.nomeDe(com, 1), `Prateleira nº ${proximo}`);
  assert.ok(P.arvore(com).flatMap(g => g.itens).some(i => i.texto === `Prateleira nº ${proximo} 1`));
});

test('móvel antigo com nomes repetidos abre único, sempre igual, e o servidor aceita', () => {
  const antigo = { ...novo(), nomes: { 1: 'Lado', 2: 'lado', 3: 'Lado 1', 4: 'LADO' } };
  const aberto = M.restaurar(JSON.stringify({ versao: 1, movel: antigo })).movel;
  assert.deepEqual(aberto.nomes, { 1: 'Lado', 2: 'lado 2', 3: 'Lado 1', 4: 'LADO 3' });
  assert.deepEqual(M.restaurar(M.serializar(aberto)).movel.nomes, aberto.nomes);
  const salvo = S.validarMovel(antigo);
  assert.equal(salvo.ok, true);
  assert.deepEqual(salvo.movel.nomes, aberto.nomes);
});

test('campo Nome repetido mostra o nome que ficou e avisa', () => {
  const t = montar();
  t.clicar(1);
  t.mudar(t.achar('mv-propriedades', 'Nome'), 'Porta direita');
  t.clicar(2);
  t.mudar(t.achar('mv-propriedades', 'Nome'), 'Porta direita');
  assert.equal(t.achar('mv-propriedades', 'Nome').value, 'Porta direita 1');
  assert.ok(t.no('mv-msg').textContent.includes('Porta direita 1'));
});
