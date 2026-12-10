// Montador de móveis: pesquisa de peças, informações no painel, abrir/fechar com movimento e o simulador "Aberturas".
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const B = require('../js/montador_biblioteca.js');
const S = require('../js/montador_simulador.js');
const { tela } = require('./apoio/telaMontador.js');

const novo = () => M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
const comPortas = () => { let m = novo(); for (let i = 0; i < 2; i++) m = F.adicionar(m, 'porta', 400, 600).movel; return m; };
function montar(movel = comPortas(), extra = {}) {
  const cena = { desenhos: 0, vistas: [] };
  const t = tela({ ...extra, guardado: { montador_movel_rascunho: M.serializar(movel) }, webgl: true,
    criarCena: (_, avisos) => { cena.avisos = avisos; return { zoom() {}, vista: v => cena.vistas.push(v), destruir() {}, ponto: () => null, mmPorPx: () => 1, posicaoSelecionada: () => null, cancelar: () => false, desenhar(caixas, cotas) { cena.caixas = caixas; cena.cotas = cotas; cena.desenhos++; } }; } });
  t.no('mv-abrir').disparar('click');
  const graus = id => { const k = cena.caixas.find(c => c.id === id && c.tipo === 'frente'); return k.rotacao ? k.rotacao.graus : 0; };
  return { ...t, cena, graus, ids: movel.frentes.map(f => f.id) };
}

test('Móvel mostra só as configurações das frentes presentes e revela a folga ao embutir', () => {
  const vazio = montar(novo());
  assert.ok(!vazio.textos('mv-movel').includes('Dobradiças e folgas'));
  const t = montar();
  const textos = () => t.textos('mv-movel');
  assert.ok(textos().includes('Portas de giro'));
  assert.ok(!textos().includes('Montagem das gavetas'));
  assert.ok(!textos().includes('Folga da embutida em cada borda (mm)'));
  t.mudar(t.achar('mv-movel', 'Dobradiça das portas'), 'superCurva');
  assert.ok(textos().includes('Folga da embutida em cada borda (mm)'));
  t.no('mv-desfazer').disparar('click');
  assert.ok(!textos().includes('Folga da embutida em cada borda (mm)'));

  const basc = montar(F.adicionar(novo(), 'basculante', 400, 600).movel);
  assert.ok(basc.textos('mv-movel').includes('Basculantes'));
  assert.ok(!basc.textos('mv-movel').includes('Portas de giro'));
  basc.mudar(basc.achar('mv-movel', 'Dobradiça dos basculantes'), 'superCurva');
  assert.equal(basc.rascunho().movel.ferragemBasculante.tipo, 'superCurva');
  assert.equal(basc.rascunho().movel.ferragem.tipo, 'reta');

  const gaveta = montar(F.adicionar(novo(), 'gaveta', 400, 600).movel);
  assert.ok(gaveta.textos('mv-movel').includes('Montagem das gavetas'));
  assert.ok(!gaveta.textos('mv-movel').includes('Portas de giro'));
});

test('editar dobradiças altera o desenho e o rascunho, com validação e Desfazer', () => {
  const t = montar(), [id] = t.ids;
  t.cena.avisos.aoSelecionar(id);
  const campo = () => t.achar('mv-propriedades', 'Quantidade de dobradiças');
  const guardada = () => t.rascunho().movel.frentes.find(f => f.id === id).qtdDobradicas;
  const desenhadas = () => t.cena.caixas.find(c => c.id === id && c.dobradicas).dobradicas.length;
  assert.equal(campo().value, '3');
  for (const v of ['1', '11', '3.5']) {
    t.mudar(campo(), v);
    assert.equal(guardada(), undefined);
    assert.equal(campo().value, '3');
  }
  t.mudar(campo(), '5');
  assert.equal(guardada(), 5);
  assert.equal(desenhadas(), 5);
  t.botao('mv-propriedades', 'Voltar ao automático').disparar('click');
  assert.equal(guardada(), undefined);
  assert.equal(desenhadas(), 3);
  t.no('mv-desfazer').disparar('click');
  assert.equal(guardada(), 5);
  assert.equal(desenhadas(), 5);
  t.cena.avisos.aoSelecionar(id);
  t.mudar(campo(), '3');
  assert.equal(guardada(), undefined);
});

test('pesquisa: acha pelo nome ou pela aba, sem ligar para acento; vazio não filtra', () => {
  assert.equal(B.filtrar('  '), null);
  assert.deepEqual(B.filtrar('rodape'), ['rodape']);
  assert.deepEqual(B.filtrar('DIVIS'), ['divisoria', 'divisaoH', 'divisaoV']);
  assert.deepEqual(B.filtrar('portas'), ['porta', 'gaveta', 'basculante']);
  assert.deepEqual(B.filtrar('xyz'), []);
});
test('pesquisa na tela: mostra as peças de todas as abas; limpar volta à aba; sem achado avisa', () => {
  const t = tela();
  const grupos = () => t.no('mv-pecas').children.map(g => !g.hidden);
  const buscar = v => { t.no('mv-pesquisa').value = v; t.no('mv-pesquisa').disparar('input'); };
  buscar('base');
  assert.deepEqual(grupos(), [true, false, false]);
  assert.equal(t.botao('mv-pecas', 'Lateral').hidden, true);
  assert.equal(t.botao('mv-pecas', 'Base').hidden, false);
  buscar('gaveta');
  assert.deepEqual(grupos(), [false, false, true]);
  buscar('xyz');
  assert.deepEqual([grupos(), t.no('mv-pesquisa-vazio').hidden], [[false, false, false], false]);
  buscar('');
  assert.deepEqual([grupos(), t.no('mv-pesquisa-vazio').hidden, t.botao('mv-pecas', 'Lateral').hidden], [[true, false, false], true, false]);
});
test('propriedades: dados da peça em seções; sem seleção, o resumo do móvel', () => {
  const t = montar();
  assert.ok(t.semSelecao());
  for (const s of ['MDF 18 mm', '1,768 m²', 'Portas (giro e basculante)']) assert.ok(t.textos('mv-propriedades').includes(s), s);
  t.cena.avisos.aoSelecionar(1);
  for (const s of ['Dimensões', 'Cotas', 'Materiais / Área']) t.secao('mv-propriedades', s);
  for (const s of ['Até a direita', '782 mm', '0,540 m²', '0,0097 m³', 'Fita na borda da frente', '1,20 m']) assert.ok(t.textos('mv-propriedades').includes(s), s);
  t.cena.avisos.aoSelecionar(t.ids[0]);
  t.secao('mv-propriedades', 'Outras');
  for (const s of ['Área da frente', 'Reta (baixa), lado esquerdo', 'cobre 13 mm', 'Ângulo atual', '0°']) assert.ok(t.textos('mv-propriedades').includes(s), s);
});
test('abrir portas sem relógio vai direto ao fim, passa ao 3D e esconde a cota da porta aberta; fechar volta', () => {
  const t = montar();
  t.no('mv-abrir-frentes').disparar('click');
  assert.deepEqual([t.graus(t.ids[0]), t.graus(t.ids[1])], [-110, 110]);
  assert.equal(t.cena.vistas.at(-1), 'livre');
  assert.equal(t.cena.cotas.length, 2);
  assert.equal(t.no('mv-abrir-frentes').textContent, 'Fechar portas');
  t.no('mv-abrir-frentes').disparar('click');
  assert.deepEqual([t.graus(t.ids[0]), t.cena.cotas.length, t.no('mv-abrir-frentes').textContent], [0, 6, 'Abrir portas']);
  assert.equal(t.no('mv-desfazer').disabled, true, 'abrir não entra no Desfazer');
  assert.equal(t.rascunho().movel.abertura, undefined);
});
test('abrir portas anima: passa por ângulos intermediários; clicar de novo no meio volta de onde está', () => {
  const fila = [];
  const t = montar(comPortas(), { quadro: f => fila.push(f) });
  const andar = agora => fila.splice(0).forEach(f => f(agora));
  t.no('mv-abrir-frentes').disparar('click');
  assert.equal(t.no('mv-abrir-frentes').textContent, 'Fechar portas');
  andar(1000); andar(1350);
  const meio = t.graus(t.ids[0]);
  assert.ok(meio < -30 && meio > -80, String(meio));
  t.no('mv-abrir-frentes').disparar('click');
  assert.equal(t.no('mv-abrir-frentes').textContent, 'Abrir portas');
  andar(2000);
  assert.ok(Math.abs(t.graus(t.ids[0]) - meio) < 0.5, 'o fechamento parte de onde estava');
  andar(2800); andar(3000);
  assert.deepEqual([t.graus(t.ids[0]), fila.length], [0, 0]);
});
test('Aberturas: lista as frentes; a escolhida tem controle e campo que abrem o 3D na hora', () => {
  const t = montar();
  const [a, b] = t.ids;
  t.no('mv-ver-aberturas').disparar('click');
  assert.equal(t.no('mv-aberturas').hidden, false);
  t.botao('mv-aberturas', `Porta de giro nº ${a} · H= 1190 x L= 394 mm — 0°`).disparar('click');
  assert.equal(t.no('mv-aberturas').hidden, false, 'escolher a porta continua em Aberturas');
  const barra = t.achar('mv-aberturas', 'Deslize para abrir');
  assert.equal(barra.max, '110');
  barra.value = '40'; barra.disparar('input');
  assert.deepEqual([t.graus(a), t.graus(b)], [-40, 0]);
  assert.ok(t.textos('mv-aberturas').includes('40°'));
  assert.ok(t.textos('mv-aberturas').includes(`Porta de giro nº ${a} · H= 1190 x L= 394 mm — 40°`));
  assert.equal(t.achar('mv-aberturas', 'Deslize para abrir'), barra, 'arrastar não redesenha o controle');
  const campo = t.achar('mv-aberturas', 'Abertura (graus)');
  t.mudar(campo, '500');
  assert.equal(t.graus(a), -110);
  t.mudar(campo, 'abc');
  assert.deepEqual([t.graus(a), campo.value], [-110, '110']);
  assert.equal(t.no('mv-abrir-frentes').textContent, 'Fechar portas');
  t.botao('mv-aberturas', 'Fechar esta').disparar('click');
  assert.deepEqual([t.graus(a), t.no('mv-abrir-frentes').textContent], [0, 'Abrir portas']);
  t.botao('mv-aberturas', 'Abrir todas').disparar('click');
  assert.deepEqual([t.graus(a), t.graus(b)], [-110, 110]);
  t.botao('mv-aberturas', 'Fechar todas').disparar('click');
  assert.deepEqual([t.graus(a), t.graus(b)], [0, 0]);
  t.cena.avisos.aoSelecionar(1);
  assert.equal(t.no('mv-aberturas').hidden, true, 'peça que não abre mostra as propriedades');
});
test('Aberturas: o ângulo atual aparece nas propriedades; batida entre portas abertas avisa e marca no 3D', () => {
  let m = M.inserir(novo(), 'divisoria', 400, 600).movel;
  m = F.adicionar(F.adicionar(m, 'porta', 200, 600).movel, 'porta', 600, 600).movel;
  m.frentes[0].dobradica = 'direita'; m.frentes[1].dobradica = 'esquerda';
  const t = montar(m);
  const [a, b] = t.ids;
  t.cena.avisos.aoSelecionar(a);
  t.no('mv-abrir-frentes').disparar('click');
  assert.ok(t.textos('mv-propriedades').includes('110°'));
  t.no('mv-ver-aberturas').disparar('click');
  assert.ok(t.textos('mv-aberturas').some(s => new RegExp(`Bate em Porta de giro nº ${b}`).test(s)));
  assert.equal(t.cena.caixas.find(c => c.id === a && c.tipo === 'frente').cor, require('../js/montador3d.js').CORES.batida);
});
test('Aberturas sem frente: explica; móvel novo começa fechado', () => {
  const t = montar(novo());
  t.no('mv-ver-aberturas').disparar('click');
  assert.ok(t.textos('mv-aberturas').some(s => /Nenhuma porta/.test(s)));
  t.no('mv-abrir-frentes').disparar('click');
  t.no('mv-novo').disparar('click');
  t.criarMovel();
  assert.equal(t.no('mv-abrir-frentes').textContent, 'Abrir portas');
});
test('diagrama: o ponteiro é convertido para o desenho, centrado e proporcional', () => {
  assert.deepEqual(S.noDesenho({ left: 10, top: 20, width: 340, height: 140 }, '0 0 170 140', 95, 20), { x: 0, y: 0 });
  assert.deepEqual(S.noDesenho({ left: 0, top: 0, width: 340, height: 280 }, '0 0 170 140', 340, 280), { x: 170, y: 140 });
});
test('o botão "Móveis salvos" da faixa abre a biblioteca', () => {
  const t = tela({ biblioteca: { enviar: async () => ({ status: 200, json: { moveis: [] } }) } });
  t.no('mv-abrir').disparar('click');
  t.no('mv-faixa-biblioteca').disparar('click');
  assert.equal(t.no('mv-salvos').hidden, false);
});
test('painel e simulador sem innerHTML e sem dinheiro', () => {
  for (const n of ['js/montador_simulador.js', 'js/montador_paineis.js', 'js/montador_biblioteca.js']) {
    const fonte = fs.readFileSync(path.join(__dirname, '..', n), 'utf8');
    assert.doesNotMatch(fonte, /innerHTML|R\$|formatCurrency/, n);
  }
});

test('seção Medidas mostra a dica', () => {
  const t = montar();
  assert.ok(t.textos('mv-movel').includes('Ao mudar a medida total, as peças se ajustam na proporção.'));
});

const cartoes = linha => linha.children.find(n => n.className === 'mv-encaixe-tipos').children;

test('Encaixes lista os oito encontros do caixote e as opções de cada um', () => {
  const t = montar(novo());
  t.botao('mv-grupos', 'Encaixes').disparar('click');
  const lista = t.no('mv-encaixes');
  assert.equal(lista.hidden, false);
  const encontros = M.encontros(novo());
  assert.equal(lista.children.length, 8);
  for (const [i, linha] of lista.children.entries()) {
    assert.deepEqual(cartoes(linha).map(n => n.value), encontros[i].tiposPossiveis);
    assert.deepEqual(cartoes(linha).filter(n => n['aria-pressed'] === 'true').map(n => n.value), [encontros[i].atual.tipo]);
  }
  assert.ok(t.textos('mv-encaixes').includes('Meia-esquadria 45°'));
  assert.ok(t.textos('mv-encaixes').includes('Fundo em canal'));
  cartoes(lista.children[2]).find(n => n.value === 'canal').disparar('click');
  assert.equal(t.achar('mv-encaixes', 'Canal (mm)').value, '8');
  t.mudar(t.achar('mv-encaixes', 'Canal (mm)'), '10');
  assert.equal(t.rascunho().movel.encaixes[0].canal, 10);
});

test('guia Encaixes: os três encontros da lateral, fora das Propriedades; editar e trocar de peça mantêm a guia', () => {
  const t = montar(novo());
  const linhas = () => t.no('mv-painel-encaixes').children[1].children;
  t.cena.avisos.aoSelecionar(1);
  assert.ok(!t.textos('mv-propriedades').includes('Encaixes'), 'o bloco saiu das Propriedades');
  assert.equal(t.no('mv-painel-encaixes').hidden, true);
  t.no('mv-ver-encaixes').disparar('click');
  assert.deepEqual([t.no('mv-painel-encaixes').hidden, t.no('mv-propriedades').hidden, t.no('mv-ver-encaixes')['aria-pressed']], [false, true, 'true']);
  assert.equal(linhas().length, 3);
  assert.ok(linhas().every(linha => linha.children[0].textContent.includes('Lateral nº 1')));
  t.mudar(t.achar('mv-painel-encaixes', 'Folga (mm)'), '2');
  assert.equal(t.rascunho().movel.encaixes[0].folga, 2);
  assert.equal(t.no('mv-painel-encaixes').hidden, false, 'editar não troca de guia');
  assert.equal(t.achar('mv-painel-encaixes', 'Folga (mm)').value, '2');
  t.cena.avisos.aoSelecionar(3);
  assert.equal(t.no('mv-painel-encaixes').hidden, false, 'escolher outra peça mantém a guia');
  assert.ok(linhas().every(linha => linha.children[0].textContent.includes('Tampo')));
  t.cena.avisos.aoSelecionar(null);
  assert.equal(linhas().length, 8, 'sem seleção, todos');
  t.no('mv-ver-propriedades').disparar('click');
  assert.equal(t.no('mv-painel-encaixes').hidden, true);
});

test('guia Encaixes: peça sem encontro mostra a frase; escolher uma porta volta às Propriedades', () => {
  const t = montar(comPortas());
  t.no('mv-ver-encaixes').disparar('click');
  t.cena.avisos.aoSelecionar(t.ids[0]);
  assert.deepEqual([t.no('mv-painel-encaixes').hidden, t.no('mv-propriedades').hidden], [true, false]);
  t.no('mv-ver-encaixes').disparar('click');
  assert.ok(t.textos('mv-painel-encaixes').includes('Esta peça não encosta em outra: não há encaixes.'));
});
