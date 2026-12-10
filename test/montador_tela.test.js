// Montador de móveis: camada na tela de orçamentos (montador_tela.js) e ligação em orcamentos.html.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const T = require('../js/montador_tela.js');
const MM = require('../js/montador_menu.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8').replace(/\r\n/g, '\n');
const fonte = fs.readFileSync(path.join(__dirname, '..', 'js/montador_tela.js'), 'utf8');

const { tela } = require('./apoio/telaMontador.js');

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
  assert.ok(t.textos('mv-pendentes').includes('2 × Porta de giro · H= 1190 x L= 394 mm · par · 3 dobradiças'));
  assert.ok(t.textos('mv-propriedades').includes('H= 1190 x L= 394 mm'));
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
  assert.ok(t.textos('mv-pendentes').some(s => /H= 1190 x L=/.test(s)));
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
    'mv-corpo', 'mv-pecas', 'mv-quadro', 'mv-msg', 'mv-propriedades', 'mv-movel', 'mv-frente', 'mv-girar', 'mv-abrir-frentes', 'mv-desfazer', 'mv-cotas', 'mv-novo',
    'mv-titulo-medidas', 'mv-cartao-corpo', 'mv-barra-acoes', 'mv-ver-movel', 'mv-ver-pecas', 'mv-levar', 'mv-modelo-caixote', 'mv-modelo-tamponado', 'mv-modelo-vazio', 'mv-vista', 'mv-menos', 'mv-fundo', 'mv-palco', 'mv-mais',
    'mv-resumo', 'mv-cartao', 'mv-cartao-titulo', 'mv-cartao-fechar', 'mv-lista', 'mv-aberturas', 'mv-ver-aberturas', 'mv-ver-encaixes', 'mv-painel-encaixes', 'mv-ver-propriedades', 'mv-status-sel', 'mv-pesquisa', 'mv-pesquisa-vazio', 'mv-faixa-biblioteca', 'mv-grupos', 'mv-salvar', 'mv-biblioteca-abrir', 'mv-biblioteca-inicio', 'mv-salvos']) assert.equal(html.split(`id="${id}"`).length, 2, id);
  assert.doesNotMatch(html, /mv-acoes-peca|id="mv-duplicar"|id="mv-copiar|id="mv-apagar"/, 'a barrinha flutuante saiu');
  const ordem = ['js/gestos3d.js', 'js/menu_contexto.js', 'calculo/movel.js', 'calculo/movel_frentes.js', 'calculo/movel_info.js', 'calculo/movel_aberturas.js', 'js/montador_menu.js', 'calculo/movel_salvo.js', 'js/montador_envio.js', 'js/montador3d.js', 'js/montador_biblioteca.js', 'js/montador_paineis.js', 'js/montador_simulador.js', 'js/montador_salvos.js', 'js/montador_tela.js'].map(s => html.indexOf(`<script src="${s}`));
  assert.ok(ordem.every((p, i) => p > 0 && (!i || p > ordem[i - 1])), String(ordem));
  assert.ok(html.indexOf('id="mv-altura"') < html.indexOf('id="mv-largura"'));
  assert.ok(html.indexOf('id="mv-camada"') > html.indexOf('</form>', html.indexOf('id="form-item"')), 'a camada fica fora do formulário (limparForm esvazia os campos dele)');
  assert.match(html, /montador\.mostrar\(frenteAtual\)/);
  assert.match(html, /async function aplicarFrenteDoMovel\(grupo, memoria\)/);
  assert.match(html, /montador\.itemAdicionado\(item\)/);
  assert.ok(html.includes('css/montador.css'));
  assert.match(html, /try \{ return window\.MontadorTela/, 'um erro no montador não pode parar a tela de orçamentos');
});
test('a camada não usa innerHTML nem mostra dinheiro', () => {
  assert.equal(/innerHTML/.test(fonte), false);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'js/montador_menu.js'), 'utf8'), /MenuContexto\.montar\(/);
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
  assert.ok(volta.textos('mv-resumo').some(s => /Cobertura limitada/.test(s)));
  assert.ok(volta.textos('mv-pendentes').some(s => /Cobertura limitada/.test(s)));
});

// cena de mentira: guarda o último desenho e deixa o teste "clicar" numa peça
function comCena(guardado, extra = {}) {
  const cena = {};
  const t = tela({ ...extra, guardado, webgl: true, criarCena: (_, avisos) => { cena.clicar = id => avisos.aoSelecionar(id); cena.avisos = avisos; cena.zooms = []; cena.vistas = []; cena.arrastando = false; return { zoom: p => cena.zooms.push(p), vista: v => cena.vistas.push(v), destruir() {}, ponto: () => cena.ponto || null, mmPorPx: () => 1, posicaoSelecionada: () => ({ x: 111, y: 222 }), cancelar() { const a = cena.arrastando; cena.arrastando = false; return a; }, desenhar(caixas, cotas, guias, frente, medidas, cotasVivas) { cena.caixas = caixas; cena.guias = guias; cena.cotasVivas = cotasVivas; } }; } });
  return { ...t, cena };
}
test('cada parte da divisória abre as medidas de corte e a altura lógica editável', () => {
  const m = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
  const divisoria = M.inserir(m, 'divisoria', 400, 600);
  const prateleira = M.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encontro = M.encontros(prateleira.movel).find(e => e.a === divisoria.id && e.b === prateleira.id);
  const encaixado = M.encaixar(prateleira.movel, encontro.chave, { tipo: 'b', folga: 2 });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const t = comCena({ montador_movel_rascunho: M.serializar(encaixado.movel) });
  t.no('mv-abrir').disparar('click');
  const altura = () => t.achar('mv-propriedades', 'Altura (mm)');
  const partes = t.cena.caixas.filter(c => c.id === divisoria.id);
  assert.equal(partes.length, 2);
  for (const parte of partes) {
    t.cena.clicar(parte.id);
    assert.equal(altura().value, '1164');
    assert.deepEqual(t.cena.cotasVivas.linhas.map(linha => linha.de.y), [600, 600]);
    const textos = t.textos('mv-propriedades');
    const inicio = textos.indexOf('Partes para corte: 2');
    assert.ok(inicio > textos.indexOf('Altura (mm)') && inicio < textos.indexOf('Cotas'));
    assert.deepEqual(textos.slice(inicio + 1, inicio + 3), [
      'H= 571 x L= 18 x P= 441 mm', 'H= 571 x L= 18 x P= 441 mm'
    ]);
  }
  t.mudar(altura(), '1163');
  assert.equal(altura().value, '1163');
  assert.deepEqual(t.rascunho().movel.encaixes, encaixado.movel.encaixes);
});

test('clique no tamponamento no desenho abre as propriedades daquele lado, editáveis', () => {
  const t = comCena();
  t.criarMovel('1500', '1000', '400', 'tamponado');
  t.cena.clicar('tamp-cima');
  assert.ok(t.textos('mv-propriedades').includes('Tamponamento em cima'));
  t.mudar(t.achar('mv-propriedades', 'Espessura (mm)'), '12');
  assert.equal(t.rascunho().movel.tamponado.cima.espessura, 12);
  t.mudar(t.achar('mv-propriedades', 'Recuo da caixa interna (mm)'), '30');
  assert.equal(t.rascunho().movel.tamponado.recuo, 30);
  t.botao('mv-propriedades', 'Apagar').disparar('click');
  assert.equal(t.rascunho().movel.tamponado.cima.ligado, false);
  assert.ok(t.semSelecao());
});
test('clique no rodapé no desenho abre altura e recuo; apagar tira o rodapé; desligar fora do painel limpa a seleção', () => {
  const t = comCena();
  t.criarMovel();
  t.botao('mv-pecas', 'Rodapé').disparar('click');
  t.cena.clicar('rodape');
  t.mudar(t.achar('mv-propriedades', 'Altura do rodapé (mm)'), '150');
  t.mudar(t.achar('mv-propriedades', 'Recuo do rodapé (mm)'), '20');
  assert.deepEqual(t.rascunho().movel.rodape, { altura: 150, recuo: 20 });
  assert.ok(t.cena.caixas.some(c => c.id === 'rodape' && c.selecionada));
  const marca = t.achar('mv-movel', 'Com rodapé');
  marca.checked = false; marca.disparar('change');
  assert.ok(t.semSelecao());
  t.botao('mv-pecas', 'Rodapé').disparar('click');
  t.cena.clicar('rodape');
  t.botao('mv-propriedades', 'Apagar').disparar('click');
  assert.equal(t.rascunho().movel.rodape, null);
});
test('painel: de início mostra o resumo do móvel; cada ferramenta troca o conteúdo; tocar na aberta recolhe', () => {
  const t = comCena();
  t.criarMovel();
  const visivel = () => ['mv-propriedades', 'mv-movel', 'mv-lista', 'mv-aberturas'].filter(id => !t.no(id).hidden);
  assert.deepEqual([t.no('mv-cartao-corpo').hidden, visivel(), t.semSelecao()], [false, ['mv-propriedades'], true]);
  t.cena.clicar(1);
  assert.ok(t.textos('mv-propriedades').includes('Lateral'));
  assert.equal(t.no('mv-status-sel').textContent, 'Selecionado: Lateral nº 1 (H= 1200 x L= 18 x P= 450 mm)');
  t.no('mv-ver-movel').disparar('click');
  assert.deepEqual(visivel(), ['mv-movel']);
  assert.equal(t.no('mv-ver-movel')['aria-pressed'], 'true');
  t.no('mv-ver-movel').disparar('click');
  assert.equal(t.no('mv-cartao-corpo').hidden, true);
  assert.match(t.no('mv-cartao').className, /mv-recolhido/);
  t.no('mv-ver-pecas').disparar('click');
  t.botao('mv-lista', 'Fundo nº 5: H= 1164 x L= 764 x P= 9 mm').disparar('click');
  assert.deepEqual(visivel(), ['mv-propriedades']);
  assert.ok(t.textos('mv-propriedades').includes('Fundo'));
  t.no('mv-cartao-fechar').disparar('click');
  assert.equal(t.no('mv-cartao-corpo').hidden, true);
  t.cena.clicar(2);
  assert.equal(t.no('mv-cartao-corpo').hidden, true, 'na tela larga o desenho não reabre o painel recolhido');
  t.no('mv-cartao-fechar').disparar('click');
  assert.equal(t.no('mv-cartao-corpo').hidden, false);
});
test('tela estreita: o painel começa recolhido, abre ao escolher a peça e recolhe no vazio', () => {
  const t = comCena(undefined, { estreito: true });
  t.criarMovel();
  assert.equal(t.no('mv-cartao-corpo').hidden, true);
  t.cena.clicar(1);
  assert.equal(t.no('mv-cartao-corpo').hidden, false);
  t.cena.clicar(null);
  assert.equal(t.no('mv-cartao-corpo').hidden, true);
  t.no('mv-ver-propriedades').disparar('click');
  assert.ok(t.semSelecao());
  t.tecla('Escape');
  assert.deepEqual([t.no('mv-cartao-corpo').hidden, t.no('mv-camada').hidden], [true, false]);
  t.tecla('Escape');
  assert.equal(t.no('mv-camada').hidden, true);
});
test('árvore: caixa, interior e frentes, com tamponamento e rodapé', () => {
  const P = require('../js/montador_paineis.js');
  let m = M.novo({ altura: 700, largura: 1000, profundidade: 450, modelo: 'tamponado' }).movel;
  m = { ...m, rodape: { altura: 100, recuo: 50 } };
  const a = P.arvore(m);
  assert.deepEqual(a.map(g => g.grupo), ['Caixa', 'MDF', 'Portas']);
  assert.ok(a[0].itens.some(i => i.id === 'tamp-cima' && i.texto === 'Tamponamento em cima'));
  assert.ok(a[0].itens.some(i => i.id === 'rodape'));
});
test('resumo e botão de levar contam as frentes; clicar no grupo seleciona', () => {
  const t = comCena();
  t.criarMovel();
  assert.equal(t.no('mv-levar').disabled, true);
  t.botao('mv-pecas', 'Porta').disparar('click');
  t.botao('mv-pecas', 'Porta').disparar('click');
  assert.equal(t.no('mv-levar').textContent, 'Levar ao orçamento (2)');
  t.no('mv-cartao-fechar').disparar('click');
  t.botao('mv-resumo', '2 × Porta de giro: H= 1190 x L= 394 mm · 3 dobradiças').disparar('click');
  assert.ok(t.textos('mv-propriedades').includes('H= 1190 x L= 394 mm'));
  t.no('mv-levar').disparar('click');
  assert.equal(t.no('mv-camada').hidden, true);
});
test('seção aberta continua aberta depois de editar; seleção que deixa de existir fecha o cartão', () => {
  const t = comCena();
  t.criarMovel();
  t.no('mv-ver-movel').disparar('click');
  const secao = () => t.secao('mv-movel', 'Tamponamento');
  secao().open = true; secao().disparar('toggle');
  const marca = t.achar('mv-movel', 'Em cima'); marca.checked = true; marca.disparar('change');
  assert.equal(secao().open, true);
  t.cena.clicar('tamp-cima');
  t.no('mv-desfazer').disparar('click');
  assert.ok(t.semSelecao());
});
test('espessura por combobox', () => {
  const t = comCena();
  t.criarMovel();
  t.cena.clicar(1);
  t.mudar(t.achar('mv-propriedades', 'Espessura (mm)'), '15');
  assert.equal(t.rascunho().movel.pecas.find(p => p.id === 1).espessura, 15);
});
test('biblioteca: a aba escolhe o grupo visível', () => {
  const t = tela();
  const visiveis = () => t.no('mv-pecas').children.map(g => !g.hidden);
  assert.deepEqual(visiveis(), [true, false, false]);
  t.botao('mv-grupos', 'Portas').disparar('click');
  assert.deepEqual(visiveis(), [false, false, true]);
  assert.equal(t.botao('mv-grupos', 'Portas')['aria-pressed'], 'true');
});
test('Esc solta primeiro a peça e só depois fecha a camada; título mostra altura antes da largura', () => {
  const t = comCena();
  t.criarMovel();
  assert.equal(t.no('mv-titulo-medidas').textContent, 'H= 1200 x L= 800 x P= 450 mm');
  t.cena.clicar(1);
  t.tecla('Escape');
  assert.deepEqual([t.semSelecao(), t.no('mv-camada').hidden], [true, false]);
  t.tecla('Escape');
  assert.equal(t.no('mv-camada').hidden, true);
});
test('cartões de modelo escolhem o começo', () => {
  const t = tela();
  t.no('mv-abrir').disparar('click');
  t.no('mv-modelo-tamponado').disparar('click');
  assert.equal(t.no('mv-modelo').value, 'tamponado');
  assert.equal(t.no('mv-modelo-tamponado')['aria-pressed'], 'true');
});
test('menu do botão direito: seleciona a peça e abre no ponteiro; Duplicar e Apagar; no rodapé só Apagar', () => {
  const t = comCena();
  t.criarMovel();
  t.cena.clicar(1);
  assert.equal(t.menu.aberto(), false, 'só selecionar não abre menu');
  t.cena.avisos.aoMenu(2, 400, 300);
  assert.deepEqual([t.menu.atual.x, t.menu.atual.y, t.menu.atual.titulo], [400, 300, 'Lateral nº 2']);
  assert.ok(t.textos('mv-propriedades').includes('Lateral'));
  assert.deepEqual(t.menu.rotulos(), ['Duplicar', 'Copiar', 'Encaixar com…', 'Bloquear peça', 'Apagar']);
  t.menu.escolher('Apagar');
  assert.equal(t.rascunho().movel.pecas.length, 4);
  t.cena.avisos.aoMenu(5, 1, 1);
  assert.deepEqual(t.menu.rotulos(), ['Duplicar', 'Encaixar com…', 'Bloquear peça', 'Apagar']);
  t.menu.escolher('Duplicar');
  assert.match(t.no('mv-msg').textContent, /sobre a peça/);
  assert.equal(t.rascunho().movel.pecas.length, 4);
  t.botao('mv-pecas', 'Rodapé').disparar('click');
  t.cena.avisos.aoMenu('rodape', 1, 1);
  assert.deepEqual([t.menu.atual.titulo, t.menu.rotulos()], ['Rodapé', ['Encaixar com…', 'Bloquear peça', 'Apagar']]);
});
test('duplicar lateral sobreposta avisa e preserva seleção, rascunho e histórico', () => {
  const base = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
  const { movel } = M.encaixar(base, '2|3|x', { tipo: 'b' });
  const t = comCena({ montador_movel_rascunho: M.serializar(movel) });
  t.no('mv-abrir').disparar('click');
  t.cena.avisos.aoMenu(2, 1, 1);
  t.menu.escolher('Duplicar');
  assert.match(t.no('mv-msg').textContent, /sobre a peça/);
  assert.deepEqual(t.rascunho().movel, movel);
  assert.equal(t.no('mv-desfazer').disabled, true);
  assert.ok(t.textos('mv-propriedades').includes('Lateral'));
});
test('apagar e encaixar recusados avisam sem gravar nem limpar a seleção', () => {
  const base = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
  const { movel } = M.inserir(base, 'divisoria', 50, 600);
  movel.pecas[0].pos.mm = 100;
  const t = comCena({ montador_movel_rascunho: M.serializar(movel) });
  t.no('mv-abrir').disparar('click');
  t.cena.avisos.aoMenu(5, 1, 1);
  t.menu.escolher('Apagar');
  assert.match(t.no('mv-msg').textContent, /peça nº 6 ficaria fora do móvel/);
  assert.ok(t.textos('mv-propriedades').includes('Fundo'));
  assert.deepEqual(t.rascunho().movel, movel);

  assert.equal(t.no('mv-desfazer').disabled, true);

  base.pecas.find(p => p.id === 4).espessura = 15;
  const encaixe = comCena({ montador_movel_rascunho: M.serializar(base) });
  encaixe.no('mv-abrir').disparar('click');
  encaixe.cena.clicar(4);
  encaixe.no('mv-ver-encaixes').disparar('click');
  encaixe.cartaoDeTipo('mv-painel-encaixes', '45').disparar('click');
  assert.equal(encaixe.no('mv-msg').textContent, 'Meia-esquadria só em canto, com as duas chapas da mesma espessura.');
  assert.ok(encaixe.textos('mv-painel-encaixes').some(x => x.includes('Base')));
  assert.equal(encaixe.tipoMarcado('mv-painel-encaixes'), 'a');
  assert.deepEqual(encaixe.rascunho().movel, base);
  assert.equal(encaixe.no('mv-desfazer').disabled, true);
});
test('bloqueada: o botão direito nela abre só o menu do vazio (Desbloquear tudo); a mensagem não manda usar o botão direito', () => {
  const t = comCena();
  t.criarMovel();
  t.cena.avisos.aoMenu(2, 400, 300);
  t.menu.escolher('Bloquear peça');
  assert.equal(t.cena.avisos.aoMenu(2, 9, 9), true);
  assert.deepEqual([t.menu.atual.titulo, t.menu.rotulos()], ['Desenho', ['Desbloquear tudo']]);
  t.cena.avisos.aoSelecionar(2);
  assert.doesNotMatch(t.no('mv-msg').textContent, /botão direito|toque e segure/i);
  assert.match(t.no('mv-msg').textContent, /bloqueada/i);
});
test('menu pelo teclado: Shift+F10 e a tecla de menu, com peça selecionada; Esc fecha só o menu; fechar a camada fecha o menu', () => {
  const t = comCena();
  t.criarMovel();
  t.tecla('ContextMenu');
  assert.equal(t.menu.aberto(), false, 'sem peça selecionada não abre');
  t.cena.clicar(1);
  t.tecla('F10');
  assert.equal(t.menu.aberto(), false, 'F10 sem Shift não');
  t.tecla('F10', { shiftKey: true });
  assert.deepEqual([t.menu.atual.x, t.menu.atual.y], [111, 222]);
  const antes = t.rascunho().movel.pecas.length;
  t.tecla('Delete');
  assert.equal(t.rascunho().movel.pecas.length, antes, 'com o menu aberto as teclas são dele');
  t.tecla('Escape');
  assert.deepEqual([t.menu.aberto(), t.no('mv-cartao').hidden, t.no('mv-camada').hidden], [false, false, false]);
  t.tecla('ContextMenu');
  t.no('mv-fechar').disparar('click');
  assert.equal(t.menu.aberto(), false);
});
test('itens do menu: as mesmas condições de antes por tipo; o modo armado fica marcado', () => {
  const nada = () => {};
  const itens = (id, pode, armada) => MM.itens({ id, pode, armada, duplicar: nada, copiar: nada, apagar: nada });
  assert.deepEqual(itens(7, { todas: true }, null).map(i => i.rotulo), ['Duplicar', 'Copiar', 'Copiar todas', 'Apagar']);
  assert.deepEqual(itens(5, null, null).map(i => i.rotulo), ['Duplicar', 'Apagar']);
  assert.deepEqual(itens('tamp-cima', null, null).map(i => i.rotulo), ['Apagar']);
  assert.equal(itens(7, { todas: true }, { id: 7, todas: true }).find(i => i.rotulo === 'Copiar todas').icone, '✔');
  assert.ok(itens(7, null, null).find(i => i.rotulo === 'Apagar').perigo);
});
test('tela estreita: arrastando no desenho a folha sai da frente e volta ao soltar', () => {
  const t = comCena(undefined, { estreito: true });
  t.criarMovel();
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  t.cena.avisos.aoArrastar(6, 400, 300, true);
  assert.equal(t.no('mv-cartao').style.visibility, 'hidden');
  t.cena.avisos.aoSoltar();
  assert.equal(t.no('mv-cartao').style.visibility, '');
  t.cena.avisos.aoArrastar(6, 400, 500, true);
  t.no('mv-fechar').disparar('click');
  assert.equal(t.no('mv-cartao').style.visibility, '');
});
test('escolher outra peça começa do alto do cartão', () => {
  const t = comCena();
  t.criarMovel();
  t.cena.clicar(1);
  t.no('mv-cartao-corpo').scrollTop = 500;
  t.cena.clicar(2);
  assert.equal(t.no('mv-cartao-corpo').scrollTop, 0);
});
test('inserção recusada não fecha o cartão aberto; rodapé da biblioteca é selecionado', () => {
  const t = comCena();
  t.criarMovel();
  t.botao('mv-pecas', 'Porta').disparar('click');
  t.no('mv-ver-movel').disparar('click');
  t.botao('mv-pecas', 'Gaveta').disparar('click');
  assert.ok(t.no('mv-msg').textContent);
  assert.deepEqual([t.no('mv-cartao').hidden, t.no('mv-movel').hidden], [false, false]);
  t.botao('mv-pecas', 'Rodapé').disparar('click');
  assert.ok(t.textos('mv-propriedades').includes('Rodapé'));
  assert.equal(t.no('mv-propriedades').hidden, false);
});
test('resumo: grupos de mesma medida e lados diferentes se distinguem e selecionam portas diferentes', () => {
  const t = comCena();
  t.criarMovel();
  for (let i = 0; i < 3; i++) t.botao('mv-pecas', 'Porta').disparar('click');
  const chips = t.no('mv-resumo').children.filter(n => n.tag === 'button');
  assert.ok(chips.length > 1);
  assert.equal(new Set(chips.map(c => c.textContent)).size, chips.length);
  const lados = chips.map(c => { c.disparar('click'); return t.achar('mv-propriedades', 'Lado da dobradiça').value; });
  assert.ok(new Set(lados).size > 1);
});
test('móvel novo volta o zoom; soltar peça em cima do cartão não insere escondido', () => {
  const t = comCena();
  t.criarMovel();
  assert.equal(t.cena.zooms.at(-1), 0);
  t.cena.clicar(1);
  const ret = (left, right) => () => ({ left, right, top: 0, bottom: 600, width: right - left, height: 600 });
  t.no('mv-quadro').getBoundingClientRect = ret(0, 800);
  t.no('mv-cartao').getBoundingClientRect = ret(500, 800);
  t.cena.ponto = { x: 400, y: 600 };
  const antes = t.rascunho().movel.pecas.length;
  const largar = x => { const b = t.botao('mv-pecas', 'Prateleira'); b.disparar('pointerdown', { clientX: 0, clientY: 700 }); b.disparar('pointerup', { clientX: x, clientY: 300 }); };
  largar(600);
  assert.equal(t.rascunho().movel.pecas.length, antes);
  assert.match(t.no('mv-msg').textContent, /área livre/);
  largar(200);
  assert.equal(t.rascunho().movel.pecas.length, antes + 1);
});

// ---------- copiar arrastando ----------
// divisória no meio e duas prateleiras à esquerda (ids 7 e 8)
function comPrateleiras() {
  let m = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
  for (const [tipo, x, y] of [['divisoria', 400, 600], ['prateleira', 200, 400], ['prateleira', 200, 800]]) m = M.inserir(m, tipo, x, y).movel;
  const t = comCena({ montador_movel_rascunho: M.serializar(m) });
  t.no('mv-abrir').disparar('click');
  const pecas = () => t.rascunho().movel.pecas;
  const quantas = () => pecas().filter(p => p.tipo === 'prateleira').length;
  const marcadas = () => t.cena.caixas.filter(c => c.selecionada).map(c => c.id);
  const arrastar = (id, x, y, modo) => { t.cena.avisos.aoSelecionar(id); t.cena.avisos.aoArrastar(id, x, y, false, modo); };
  return { ...t, pecas, quantas, marcadas, arrastar };
}
const ARME = 'Arraste a peça para copiar.';

test('Shift + arrastar porta para o vão direito troca a dobradiça e avisa ao soltar', () => {
  const caixa = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
  const dividido = M.inserir(caixa, 'divisaoV', 400, 600).movel;
  const porta = F.adicionar(dividido, 'porta', 200, 600);
  porta.movel.frentes[0].bordas.esq = { tipo: 'curva', t: 3 };
  const t = comCena({ montador_movel_rascunho: M.serializar(porta.movel) });
  t.no('mv-abrir').disparar('click');
  t.cena.clicar(porta.id);
  t.cena.avisos.aoArrastar(porta.id, 600, 600, false, 'uma');
  assert.equal(t.rascunho().movel.frentes.length, 1);
  assert.ok(t.cena.caixas.some(c => c.fantasma));
  t.cena.avisos.aoSoltar();
  const [original, copia] = t.rascunho().movel.frentes;
  assert.equal(original.dobradica, 'esquerda');
  assert.equal(copia.dobradica, 'direita');
  assert.deepEqual(copia.bordas.dir, original.bordas.esq);
  assert.deepEqual(t.cena.caixas.find(c => c.id === copia.id && c.dobradicas).dobradicas[0].normal, [-1, 0, 0]);
  assert.match(t.no('mv-msg').textContent, /Dobradiça movida para a direita/);

  t.mudar(t.achar('mv-propriedades', 'Lado da dobradiça'), 'esquerda');
  t.cena.avisos.aoArrastar(copia.id, 610, 600, false, 'mover');
  t.cena.avisos.aoSoltar();
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  assert.equal(t.rascunho().movel.frentes[1].dobradica, 'esquerda');
});

test('Ctrl + Shift + arrastar copia as prateleiras do lado; fantasma de todas e a matriz parada; um passo de desfazer', () => {
  const t = comPrateleiras();
  const matriz = () => t.cena.caixas.filter(c => (c.id === 7 || c.id === 8) && !c.fantasma).map(c => [c.x, c.y]);
  t.cena.clicar(7);
  const antes = matriz();
  t.arrastar(7, 600, 400, 'todas');
  assert.deepEqual(t.cena.caixas.filter(c => c.fantasma).map(c => c.id), [9, 10], 'fantasma de todas');
  assert.deepEqual(matriz(), antes, 'a matriz não anda');
  assert.deepEqual(t.marcadas(), []);
  assert.equal(t.quantas(), 2, 'nada gravado antes de soltar');
  t.cena.avisos.aoSoltar();
  assert.equal(t.quantas(), 4);
  assert.deepEqual(t.marcadas(), [9]);
  assert.equal(t.cena.caixas.some(c => c.fantasma), false);
  t.no('mv-desfazer').disparar('click');
  assert.equal(t.quantas(), 2);
  assert.equal(t.no('mv-desfazer').disabled, true);
});
test('Shift + clique sem arrastar não copia; soltar em cima da matriz avisa e não entra no desfazer', () => {
  const t = comPrateleiras();
  t.cena.clicar(7);
  assert.equal(t.quantas(), 2);
  t.arrastar(7, 204.5, 400, 'uma');
  assert.equal(t.cena.caixas.filter(c => c.fantasma).length, 1, 'o fantasma aparece alinhado na matriz');
  assert.equal(t.cena.guias.length, 1);
  t.cena.avisos.aoSoltar();
  assert.equal(t.quantas(), 2);
  assert.equal(t.no('mv-msg').textContent, 'A cópia ficaria em cima de outra peça.');
  assert.equal(t.no('mv-desfazer').disabled, true);
});
test('Copiar pelo menu arma, desarma, e o próximo arraste copia uma vez', () => {
  const t = comPrateleiras();
  const menu = rotulo => { t.cena.avisos.aoMenu(7, 1, 1); t.menu.escolher(rotulo); };
  menu('Copiar');
  assert.deepEqual([t.cena.avisos.armada(), t.no('mv-msg').textContent], [7, ARME]);
  menu('Copiar');
  assert.deepEqual([t.cena.avisos.armada(), t.no('mv-msg').textContent], [null, '']);
  menu('Copiar');
  t.arrastar(7, 600, 400, null);
  t.cena.avisos.aoSoltar();
  assert.deepEqual([t.quantas(), t.cena.avisos.armada(), t.no('mv-msg').textContent], [3, null, '']);
  t.arrastar(7, 204.5, 500, null);
  t.cena.avisos.aoSoltar();
  assert.equal(t.quantas(), 3, 'o arraste seguinte só move');
});
test('botões do cartão (toque): Copiar todas arma, mostra o estado e o arraste copia o grupo', () => {
  const t = comPrateleiras();
  t.cena.clicar(7);
  t.botao('mv-propriedades', 'Copiar todas').disparar('click');
  assert.equal(t.botao('mv-propriedades', 'Copiar todas')['aria-pressed'], 'true');
  assert.equal(t.botao('mv-propriedades', 'Copiar')['aria-pressed'], 'false');
  assert.equal(t.no('mv-cartao').hidden, false);
  t.arrastar(7, 600, 400, null);
  t.cena.avisos.aoSoltar();
  assert.equal(t.quantas(), 4);
  assert.equal(t.botao('mv-propriedades', 'Copiar todas')['aria-pressed'], 'false');
});
test('o modo armado cai ao mudar a seleção, no Esc (sem fechar o cartão), no desfazer e ao fechar', () => {
  const t = comPrateleiras();
  const armar = () => { t.cena.clicar(7); t.botao('mv-propriedades', 'Copiar').disparar('click'); };
  const solto = motivo => {
    t.no('mv-camada').hidden && t.no('mv-abrir').disparar('click');
    t.cena.clicar(7);
    assert.equal(t.botao('mv-propriedades', 'Copiar')['aria-pressed'], 'false', motivo);
    assert.notEqual(t.no('mv-msg').textContent, ARME, motivo);
  };
  armar(); t.cena.clicar(8); solto('outra peça');
  armar(); t.tecla('Escape');
  assert.deepEqual([t.no('mv-cartao').hidden, t.no('mv-camada').hidden], [false, false], 'o Esc só desarma');
  solto('Esc');
  armar(); t.no('mv-desfazer').disparar('click'); solto('desfazer');
  armar(); t.no('mv-fechar').disparar('click'); solto('fechar');
});
test('armar na vista em 3D fica no 3D, e trocar de vista não desarma; o arraste lá copia, com a guia no plano da peça', () => {
  const t = comPrateleiras();
  t.no('mv-girar').disparar('click');
  t.cena.clicar(7);
  t.botao('mv-propriedades', 'Copiar').disparar('click');
  assert.equal(t.no('mv-girar')['aria-pressed'], 'true');
  t.no('mv-frente').disparar('click'); t.no('mv-girar').disparar('click');
  assert.equal(t.cena.avisos.armada(), 7);
  t.cena.avisos.aoArrastar(7, 600, 404, false, null, 430);
  assert.ok(t.cena.guias.length && t.cena.guias.every(g => g.z === 430));
  t.cena.avisos.aoSoltar();
  assert.equal(t.quantas(), 3);
});
test('Esc no meio do arraste não cria nada, não fecha o cartão nem a camada; arraste interrompido também não grava', () => {
  const t = comPrateleiras();
  t.cena.arrastando = true;
  t.arrastar(7, 600, 400, 'uma');
  t.tecla('Escape');
  assert.deepEqual([t.quantas(), t.cena.caixas.some(c => c.fantasma), t.no('mv-cartao').hidden, t.no('mv-camada').hidden, t.no('mv-cartao').style.visibility], [2, false, false, false, '']);
  t.cena.avisos.aoSoltar();
  assert.equal(t.quantas(), 2);
  t.arrastar(7, 600, 400, 'uma');
  t.cena.avisos.aoCancelar();
  t.cena.avisos.aoSoltar();
  assert.equal(t.quantas(), 2);
  assert.equal(t.no('mv-desfazer').disabled, true);
});
test('quem se copia: peça arrastável ou porta de giro; Copiar todas só em prateleira', () => {
  const t = comPrateleiras();
  const rotulos = () => t.textos('mv-propriedades').filter(s => /^Copiar/.test(s));
  t.cena.clicar(1);
  assert.deepEqual(rotulos(), ['Copiar']);
  t.cena.clicar(5);
  assert.deepEqual(rotulos(), []);
  t.botao('mv-pecas', 'Rodapé').disparar('click');
  assert.deepEqual(rotulos(), []);
  t.botao('mv-pecas', 'Porta').disparar('click');
  assert.deepEqual(rotulos(), ['Copiar']);
});

test('barra vertical: ferramenta escolhida vai à cena; órbita liga o 3D; vistas prontas; atalhos; Esc volta a Selecionar', () => {
  const log = { ferr: [], ang: [], vistas: [] };
  const t = tela({ webgl: true, criarCena: () => ({ zoom() {}, vista: v => log.vistas.push(v), ferramenta: f => log.ferr.push(f), angulo: (a, e) => log.ang.push([a, e]), destruir() {}, ponto: () => null, mmPorPx: () => 1, posicaoSelecionada: () => null, cancelar: () => false, desenhar() {} }) });
  t.criarMovel();
  t.no('mv-abrir').disparar('click');
  assert.deepEqual(log.ferr, ['selecionar'], 'a cena nasce com a ferramenta atual');
  t.no('mv-f-mover').disparar('click');
  assert.equal(log.ferr.at(-1), 'mover');
  assert.equal(t.no('mv-f-mover')['aria-pressed'], 'true');
  assert.equal(t.no('mv-f-selecionar')['aria-pressed'], 'false');
  t.no('mv-f-orbita').disparar('click');
  assert.equal(log.vistas.at(-1), 'livre', 'girar só existe no 3D');
  t.no('mv-f-iso').disparar('click');
  t.no('mv-f-topo').disparar('click');
  assert.deepEqual(log.ang, [[35, 25], [0, 80]]);
  t.tecla('h');
  assert.equal(log.ferr.at(-1), 'mao');
  t.tecla('Escape');
  assert.equal(log.ferr.at(-1), 'selecionar');
  assert.equal(t.no('mv-camada').hidden, false, 'o Esc só voltou à ferramenta, não fechou');
});

// ---------- medidas elásticas: abrir ajustado ao contorno e arrastar a casca ----------
test('rascunho antigo com folga vazia abre ajustado e avisa', () => {
  const m = M.novo({ altura: 800, largura: 1200, profundidade: 450, modelo: 'caixote' }).movel;
  m.pecas[0].pos.mm = 36;
  const t = tela({ guardado: { montador_movel_rascunho: M.serializar(m) } });
  t.no('mv-abrir').disparar('click');
  assert.equal(t.no('mv-msg').textContent, 'Medidas ajustadas ao contorno das peças: 1200 → 1164 de largura');
  assert.equal(t.no('mv-titulo-medidas').textContent, 'H= 800 x L= 1164 x P= 450 mm');
  assert.equal(t.rascunho().movel.largura, 1164);
  // fechar e abrir de novo: o aviso não se repete
  t.no('mv-fechar').disparar('click');
  t.no('mv-abrir').disparar('click');
  assert.equal(t.no('mv-msg').textContent, '');
});
test('reabrir o rascunho salvo com fundo ancorado no fim mantém a profundidade', () => {
  const caixa = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
  const { movel, id } = M.inserir(caixa, 'prateleira', 400, 600);
  for (const p of movel.pecas.slice(0, 4)) p.recuoFrente = 150;
  movel.pecas.find(p => p.tipo === 'fundo').pos = { de: 'fim', mm: 200 };
  const chave = 'montador_movel_rascunho';
  let guardado = { [chave]: M.serializar(movel) };
  const profundidades = [];
  for (let abertura = 0; abertura < 3; abertura++) {
    const t = tela({ guardado });
    t.no('mv-abrir').disparar('click');
    const salvo = t.rascunho().movel;
    profundidades.push(salvo.profundidade);
    const b = M.resolver(salvo).blocos.find(p => p.id === id);
    assert.equal(b.z1 - b.z0, 180);
    guardado = Object.fromEntries(t.mapa);
  }
  assert.deepEqual(profundidades, [300, 300, 300]);
});

test('rascunho sem folga abre sem aviso e sem mudança', () => {
  const m = M.novo({ altura: 800, largura: 1200, profundidade: 450, modelo: 'caixote' }).movel;
  const t = tela({ guardado: { montador_movel_rascunho: M.serializar(m) } });
  t.no('mv-abrir').disparar('click');
  assert.equal(t.no('mv-msg').textContent, '');
  assert.equal(t.no('mv-titulo-medidas').textContent, 'H= 800 x L= 1200 x P= 450 mm');
  assert.equal(t.no('mv-desfazer').disabled, true);
});
test('arrastar a lateral para fora: título com a largura nova durante o arraste e depois; um Ctrl+Z volta 800', () => {
  const t = comCena();
  t.criarMovel();
  const antes = t.rascunho().movel;
  t.cena.avisos.aoSelecionar(2);
  t.cena.avisos.aoArrastar(2, 900, 600, true);
  assert.equal(t.no('mv-titulo-medidas').textContent, 'H= 1200 x L= 909 x P= 450 mm', 'durante o arraste');
  assert.equal(t.rascunho().movel.largura, 800, 'nada gravado antes de soltar');
  t.cena.avisos.aoSoltar();
  assert.equal(t.no('mv-titulo-medidas').textContent, 'H= 1200 x L= 909 x P= 450 mm', 'depois de soltar');
  assert.equal(t.rascunho().movel.largura, 909);
  t.tecla('z', { ctrlKey: true });
  assert.equal(t.no('mv-titulo-medidas').textContent, 'H= 1200 x L= 800 x P= 450 mm');
  assert.deepEqual(t.rascunho().movel.pecas, antes.pecas, 'medida e peças voltam juntas');
  assert.equal(t.rascunho().movel.largura, 800);
  assert.equal(t.no('mv-desfazer').disabled, true, 'um passo só');
});
test('Esc no meio do arraste que cresce a caixa volta o título', () => {
  const t = comCena();
  t.criarMovel();
  t.cena.avisos.aoArrastar(2, 900, 600, true);
  t.cena.avisos.aoCancelar();
  assert.equal(t.no('mv-titulo-medidas').textContent, 'H= 1200 x L= 800 x P= 450 mm');
});

test('desligar e religar uma chapa opcional recria seus encaixes sem a folga anterior', () => {
  const casos = [
    { modelo: 'caixote', chave: '1|rodape|y', rotulo: 'Com rodapé' },
    { modelo: 'tamponado', chave: 'tamp-cima|tamp-esquerdo|x', rotulo: 'À esquerda' }
  ];
  for (const { modelo, chave, rotulo } of casos) {
    const movel = M.novo({ modelo, altura: 1200, largura: 800, profundidade: 450 }).movel;
    if (modelo === 'caixote') movel.rodape = { altura: 100, recuo: 50 };
    const encontro = M.encontros(movel).find(e => e.chave === chave);
    assert.ok(encontro, rotulo);
    const salvo = M.encaixar(movel, encontro.chave, { tipo: encontro.padrao, folga: 2 });
    assert.equal(salvo.ok, true, salvo.erro);
    const t = tela({ guardado: { montador_movel_rascunho: M.serializar(salvo.movel) } });
    t.no('mv-abrir').disparar('click');
    const marcar = checked => {
      const campo = t.achar('mv-movel', rotulo);
      campo.checked = checked;
      campo.disparar('change');
    };
    assert.equal(M.encontros(t.rascunho().movel).find(e => e.chave === encontro.chave).atual.folga, 2);
    marcar(false);
    assert.deepEqual(t.rascunho().movel.encaixes, [], rotulo);
    marcar(true);
    assert.equal(M.encontros(t.rascunho().movel).find(e => e.chave === encontro.chave).atual.folga, 0);
  }
});

test('recuar o rodapé até perder o contato descarta a folga antes de recriar o encontro', () => {
  const movel = M.novo({ modelo: 'caixote', altura: 1200, largura: 800, profundidade: 450 }).movel;
  movel.rodape = { altura: 100, recuo: 50 };
  const chave = '1|rodape|y';
  const salvo = M.encaixar(movel, chave, { tipo: 'b', folga: 2 });
  assert.equal(salvo.ok, true, salvo.erro);
  const t = tela({ guardado: { montador_movel_rascunho: M.serializar(salvo.movel) } });
  t.no('mv-abrir').disparar('click');
  const recuar = valor => t.mudar(t.achar('mv-movel', 'Recuo do rodapé (mm)'), valor);
  recuar('450');
  const afastado = t.rascunho().movel;
  assert.equal(afastado.rodape.recuo, 450);
  assert.ok(!M.encontros(afastado).some(e => e.chave === chave));
  assert.deepEqual(afastado.encaixes, []);
  recuar('50');
  assert.equal(M.encontros(t.rascunho().movel).find(e => e.chave === chave).atual.folga, 0);
});

test('alterar encaixes grava e redesenha, zera a folga no 45° e permite desfazer em um passo', () => {
  const t = comCena();
  t.criarMovel();
  t.botao('mv-grupos', 'Encaixes').disparar('click');
  const antes = t.cena.caixas;
  t.mudar(t.achar('mv-encaixes', 'Folga (mm)'), '2');
  assert.equal(t.rascunho().movel.encaixes[0].folga, 2);
  assert.notDeepEqual(t.cena.caixas, antes);
  t.cartaoDeTipo('mv-encaixes', '45').disparar('click');
  assert.deepEqual(t.rascunho().movel.encaixes[0], { chave: '1|3|x', tipo: '45', folga: 0, canal: 8 });
  assert.equal(t.achar('mv-encaixes', 'Folga (mm)').disabled, true);
  assert.ok(t.cena.caixas.some(c => c.forma));
  t.cena.clicar(1);
  assert.ok(t.textos('mv-propriedades').includes('Corte 45° em cima'));
  t.no('mv-desfazer').disparar('click');
  assert.equal(t.achar('mv-encaixes', 'Folga (mm)').value, '2');
  t.mudar(t.achar('mv-encaixes', 'Folga (mm)'), '51');
  assert.match(t.no('mv-msg').textContent, /folga/i);
  assert.equal(t.achar('mv-encaixes', 'Folga (mm)').value, '2');
});

test('passar o mouse no encontro destaca ambos os ids e preserva a seleção', () => {
  const t = comCena();
  t.criarMovel();
  t.cena.clicar(2);
  t.botao('mv-grupos', 'Encaixes').disparar('click');
  const linha = t.no('mv-encaixes').children[0];
  linha.disparar('mouseenter');
  assert.deepEqual(t.cena.caixas.filter(c => c.destacada).map(c => c.id), [1, 3]);
  assert.deepEqual(t.cena.caixas.filter(c => c.selecionada).map(c => c.id), [2]);
  linha.disparar('mouseleave');
  assert.ok(t.cena.caixas.every(c => !c.destacada));
  linha.disparar('mouseenter');
  t.botao('mv-grupos', 'Caixa').disparar('click');
  assert.equal(t.no('mv-encaixes').hidden, true);
  assert.ok(t.cena.caixas.every(c => !c.destacada));
});
test('Shift + arrastar a lateral para dentro: a cópia entra como divisória e a tela avisa', () => {
  const t = comPrateleiras();
  t.arrastar(1, 300, 600, 'uma');
  t.cena.avisos.aoSoltar();
  const nova = t.pecas().find(p => p.id === 9);
  assert.equal(nova && nova.tipo, 'divisoria');
  assert.equal(t.no('mv-msg').textContent, 'Dentro do móvel, a cópia da lateral virou divisória.');
  assert.equal(t.no('mv-desfazer').disabled, false);
});

// ---------- Empurrar/Puxar ----------
test('Empurrar/Puxar: tecla P liga a ferramenta; puxar a ponta da prateleira grava, a cota digitada dá a medida exata e o Desfazer volta', () => {
  const t = comCena();
  t.criarMovel();
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  t.tecla('p');
  assert.equal(t.no('mv-f-puxar')['aria-pressed'], 'true');
  const b = () => M.resolver(t.rascunho().movel).blocos.find(q => q.id === 6);
  t.cena.avisos.aoSelecionar(6);
  t.cena.avisos.aoPuxarFace(6, 'x1', 500, true);
  assert.equal(t.cena.cotasVivas.linhas.length, 1);
  assert.equal(t.cena.cotasVivas.linhas[0].mm, 482);
  assert.equal(t.cena.cotasVivas.editavel, false);
  t.cena.avisos.aoSoltar();
  assert.deepEqual([b().x0, b().x1], [18, 500]);
  assert.equal(t.cena.cotasVivas.editavel, true);
  t.cena.avisos.aoDigitarCota(6, 'depois', '300');
  assert.deepEqual([b().x0, b().x1], [18, 318]);
  t.cena.avisos.aoDigitarCota(6, 'depois', '5000');
  assert.notEqual(t.no('mv-msg').textContent, '');
  assert.deepEqual([b().x0, b().x1], [18, 318], 'medida impossível não muda nada');
  t.no('mv-desfazer').disparar('click');
  assert.deepEqual([b().x0, b().x1], [18, 500]);
});
test('Empurrar/Puxar: peça bloqueada não se puxa e avisa', () => {
  const m = M.inserir(M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel, 'prateleira', 400, 600);
  const t = comCena({ montador_movel_rascunho: M.serializar(M.bloquear(m.movel, m.id)) });
  t.no('mv-abrir').disparar('click');
  t.tecla('p');
  t.cena.avisos.aoPuxarFace(m.id, 'x1', 500, true);
  t.cena.avisos.aoSoltar();
  assert.match(t.no('mv-msg').textContent, /bloqueada/);
  assert.equal(M.resolver(t.rascunho().movel).blocos.find(q => q.id === m.id).x1, 782);
});
test('Empurrar/Puxar: o painel mostra o Recuo atrás e editar grava recuoTras', () => {
  const t = comCena();
  t.criarMovel();
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  const campo = t.achar('mv-propriedades', 'Recuo atrás (mm)');
  assert.equal(campo.value, '0');
  t.mudar(campo, '30');
  assert.equal(t.rascunho().movel.pecas.find(p => p.id === 6).recuoTras, 30);
});
