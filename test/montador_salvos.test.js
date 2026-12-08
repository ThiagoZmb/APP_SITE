// Biblioteca de móveis na camada do montador (montador_salvos.js + montador_tela.js), com DOM e API de mentira.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../calculo/movel.js');
const { tela } = require('./apoio/telaMontador.js');

const pausa = () => new Promise(r => setImmediate(r));
const clicar = async (t, texto, onde = 'mv-salvos') => { t.botao(onde, texto).disparar('click'); await pausa(); };
const abrirDe = async (t, id) => { t.no(id).disparar('click'); await pausa(); };
const movel = (a = 900) => M.novo({ altura: a, largura: 600, profundidade: 350, modelo: 'caixote' }).movel;
const item = (extra = {}) => ({ id: 3, nome: 'Balcão', ativo: true, versao: 4, altura: 900, largura: 600, profundidade: 350, autor: 'Bia', criadoEm: '2026-12-05 10:00:00', podeAlterar: true, ...extra });

function api({ lista = [item()], respostas = {} } = {}) {
  const chamadas = [];
  return { chamadas, enviar: async (metodo, caminho, corpo) => {
    chamadas.push([metodo, caminho, corpo && JSON.parse(JSON.stringify(corpo))]);
    const r = respostas[`${metodo} ${caminho}`];
    if (r) return typeof r === 'function' ? r() : r;
    if (metodo === 'GET' && caminho.startsWith('/moveis?') || caminho === '/moveis' && metodo === 'GET') return { status: 200, json: { moveis: lista } };
    if (metodo === 'GET') return { status: 200, json: { movel: { ...lista[0], dados: movel() } } };
    if (metodo === 'POST' && caminho === '/moveis') return { status: 201, json: { id: 8, versao: 1 } };
    return { status: 200, json: { id: 8, versao: (corpo.versao || lista[0].versao) + 1 } };
  } };
}

test('salvar novo pede o nome; depois oferece Atualizar (com a versão) ou Salvar como novo', async () => {
  const a = api(), t = tela({ biblioteca: a });
  t.criarMovel();
  await abrirDe(t, 'mv-salvar');
  assert.equal(t.no('mv-salvos').hidden, false);
  await clicar(t, 'Salvar');
  assert.equal(a.chamadas.length, 0, 'sem nome não envia');
  t.achar('mv-salvos', 'Nome do móvel').value = ' Closet ';
  await clicar(t, 'Salvar');
  assert.deepEqual([a.chamadas[0][0], a.chamadas[0][1], a.chamadas[0][2].nome, a.chamadas[0][2].movel.altura], ['POST', '/moveis', 'Closet', 1200]);
  assert.equal(a.chamadas[0][2].movel.vinculo, undefined);
  assert.equal(t.no('mv-salvos').hidden, true);
  assert.match(t.no('mv-msg').textContent, /Closet/);
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  await abrirDe(t, 'mv-salvar');
  assert.ok(t.botao('mv-salvos', 'Salvar como novo'));
  await clicar(t, 'Atualizar “Closet”');
  assert.deepEqual([a.chamadas[1][0], a.chamadas[1][1], a.chamadas[1][2].versao, a.chamadas[1][2].movel.pecas.length], ['PUT', '/moveis/8', 1, 6]);
  // recarregar a página mantém a ligação com a biblioteca e a versão nova
  const b = api(), volta = tela({ guardado: Object.fromEntries(t.mapa), biblioteca: b });
  volta.no('mv-abrir').disparar('click');
  await abrirDe(volta, 'mv-salvar');
  await clicar(volta, 'Atualizar “Closet”');
  assert.equal(b.chamadas[0][2].versao, 2);
});

test('conflito, nome repetido e API fora: a janela mostra o motivo e o montador segue', async () => {
  let fora = false;
  const a = api({ respostas: { 'POST /moveis': () => { if (fora) throw new TypeError('fetch'); return { status: 409, json: { error: 'Já existe um móvel chamado "X". Escolha outro nome.' } }; } } });
  const t = tela({ biblioteca: a });
  t.criarMovel();
  await abrirDe(t, 'mv-salvar');
  t.achar('mv-salvos', 'Nome do móvel').value = 'X';
  await clicar(t, 'Salvar');
  assert.ok(t.textos('mv-salvos').some(s => /Já existe um móvel/.test(s)));
  assert.equal(t.no('mv-salvos').hidden, false);
  fora = true;
  await clicar(t, 'Salvar');
  assert.ok(t.textos('mv-salvos').some(s => /Não foi possível falar com o servidor/.test(s)));
  assert.equal(t.botao('mv-salvos', 'Salvar').disabled, false);
  const sem = tela();
  sem.criarMovel();
  await abrirDe(sem, 'mv-biblioteca-abrir');
  assert.ok(sem.textos('mv-salvos').some(s => /Não foi possível carregar/.test(s)));
  sem.botao('mv-pecas', 'Prateleira').disparar('click');
  assert.equal(sem.rascunho().movel.pecas.length, 6);
});

test('lista: carregando, vazia, erro com "Tentar de novo", medidas com altura antes, autor, data e busca', async () => {
  let vez = 0;
  const a = api({ respostas: { 'GET /moveis': () => ++vez === 1 ? { status: 500, json: {} } : { status: 200, json: { moveis: [item(), item({ id: 4, nome: 'Closet', podeAlterar: false })] } } } });
  const t = tela({ biblioteca: a });
  t.no('mv-abrir').disparar('click');
  t.no('mv-biblioteca-inicio').disparar('click');
  assert.ok(t.textos('mv-salvos').includes('Carregando…'));
  await pausa();
  assert.ok(t.textos('mv-salvos').some(s => /Não foi possível carregar/.test(s)));
  await clicar(t, 'Tentar de novo');
  const textos = t.textos('mv-salvos');
  assert.ok(textos.includes('Altura 900 × Largura 600 × Profundidade 350 mm'));
  assert.ok(textos.includes('Salvo por Bia em 05/12/2026'));
  assert.equal(textos.filter(s => s === 'Renomear').length, 1, 'só quem pode renomeia');
  const busca = t.achar('mv-salvos', 'Buscar por nome');
  busca.value = 'balcao'; busca.disparar('input');
  assert.ok(!t.textos('mv-salvos').includes('Closet'));
  busca.value = 'zzz'; busca.disparar('input');
  assert.ok(t.textos('mv-salvos').includes('Nenhum móvel com esse nome.'));
  const vazia = tela({ biblioteca: api({ lista: [] }) });
  vazia.no('mv-abrir').disparar('click');
  await abrirDe(vazia, 'mv-biblioteca-inicio');
  assert.ok(vazia.textos('mv-salvos').includes('Nenhum móvel salvo ainda.'));
});

test('abrir carrega uma cópia, confirma se há trabalho não salvo e o Desfazer volta (com a ligação certa)', async () => {
  let resposta = false;
  const perguntas = [], a = api(), t = tela({ biblioteca: a, confirmar: p => { perguntas.push(p); return resposta; } });
  t.criarMovel();
  await abrirDe(t, 'mv-biblioteca-abrir');
  await clicar(t, 'Abrir');
  assert.equal(perguntas.length, 1);
  assert.equal(t.rascunho().movel.altura, 1200);
  resposta = true;
  await clicar(t, 'Abrir');
  assert.equal(t.rascunho().movel.altura, 900);
  assert.equal(t.no('mv-salvos').hidden, true);
  // aberto e sem mudança: abrir de novo não pergunta
  await abrirDe(t, 'mv-biblioteca-abrir');
  await clicar(t, 'Abrir');
  assert.equal(perguntas.length, 2);
  await abrirDe(t, 'mv-salvar');
  assert.ok(t.botao('mv-salvos', 'Atualizar “Balcão”'));
  await clicar(t, 'Cancelar');
  t.no('mv-desfazer').disparar('click');
  t.no('mv-desfazer').disparar('click');
  assert.equal(t.rascunho().movel.altura, 1200);
  await abrirDe(t, 'mv-salvar');
  assert.ok(!t.textos('mv-salvos').some(s => /Atualizar/.test(s)), 'o móvel anterior não está ligado à biblioteca');
});

test('móvel de outra pessoa só salva como novo; teclas não mexem no móvel com a janela aberta', async () => {
  const a = api({ lista: [item({ podeAlterar: false })] }), t = tela({ biblioteca: a });
  t.no('mv-abrir').disparar('click');
  await abrirDe(t, 'mv-biblioteca-inicio');
  await clicar(t, 'Abrir');
  assert.equal(t.rascunho().movel.altura, 900, 'abre mesmo sem móvel em montagem');
  t.botao('mv-pecas', 'Prateleira').disparar('click');
  await abrirDe(t, 'mv-salvar');
  assert.ok(!t.textos('mv-salvos').some(s => /Atualizar/.test(s)));
  assert.ok(t.textos('mv-salvos').some(s => /outra pessoa/.test(s)));
  t.tecla('z', { ctrlKey: true });
  t.tecla('Delete');
  assert.equal(t.rascunho().movel.pecas.length, 6);
  t.tecla('Escape');
  assert.equal(t.no('mv-salvos').hidden, true);
  assert.equal(t.no('mv-camada').hidden, false);
});

test('renomear, desativar com confirmação, ver desativados e reativar', async () => {
  const lista = [item()];
  const a = api({ lista }), t = tela({ biblioteca: a });
  t.no('mv-abrir').disparar('click');
  await abrirDe(t, 'mv-biblioteca-inicio');
  await clicar(t, 'Renomear');
  t.achar('mv-salvos', 'Novo nome').value = 'Pia';
  await clicar(t, 'Salvar nome');
  assert.deepEqual(a.chamadas.find(c => c[1] === '/moveis/3/renomear')[2], { nome: 'Pia', versao: 4 });
  await clicar(t, 'Desativar');
  assert.deepEqual(a.chamadas.find(c => c[1] === '/moveis/3/ativo')[2], { ativo: false });
  lista[0] = item({ ativo: false });
  const ver = t.achar('mv-salvos', 'Mostrar desativados');
  ver.checked = true; ver.disparar('change');
  await pausa();
  assert.ok(a.chamadas.some(c => c[1] === '/moveis?todos=1'));
  assert.ok(t.textos('mv-salvos').includes('Balcão (desativado)'));
  assert.ok(!t.textos('mv-salvos').includes('Abrir'));
  await clicar(t, 'Reativar');
  assert.deepEqual(a.chamadas.filter(c => c[1] === '/moveis/3/ativo').at(-1)[2], { ativo: true });
});

test('a biblioteca não usa innerHTML nem mostra dinheiro; a página liga a API com o token', () => {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'js/montador_salvos.js'), 'utf8');
  assert.doesNotMatch(fonte, /innerHTML|R\$|formatCurrency/);
  const html = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8');
  assert.match(html, /biblioteca: \{ enviar: enviarComStatus \}/);
});

test('abrir móvel com folga vazia: aviso "Cópia de “X” aberta. Medidas ajustadas..." e abrir outro em seguida pede confirmação', async () => {
  const folga = movel();
  folga.pecas[0].pos.mm = 36;
  const perguntas = [];
  const a = api({ respostas: { 'GET /moveis/3': { status: 200, json: { movel: { ...item(), dados: folga } } } } });
  const t = tela({ biblioteca: a, confirmar: p => { perguntas.push(p); return true; } });
  t.no('mv-abrir').disparar('click');
  await abrirDe(t, 'mv-biblioteca-inicio');
  await clicar(t, 'Abrir');
  assert.equal(t.no('mv-msg').textContent, 'Cópia de “Balcão” aberta. Medidas ajustadas ao contorno das peças: 600 → 564 de largura');
  assert.equal(t.rascunho().movel.largura, 564);
  assert.equal(perguntas.length, 0);
  await abrirDe(t, 'mv-biblioteca-abrir');
  await clicar(t, 'Abrir');
  assert.equal(perguntas.length, 1, 'o móvel ajustado tem mudanças não salvas');
});

test('abrir móvel sem folga: só o aviso de sempre', async () => {
  const t = tela({ biblioteca: api() });
  t.no('mv-abrir').disparar('click');
  await abrirDe(t, 'mv-biblioteca-inicio');
  await clicar(t, 'Abrir');
  assert.equal(t.no('mv-msg').textContent, 'Cópia de “Balcão” aberta.');
});

test('rascunho com encaixe restaura o mesmo móvel e descarta registros inválidos', () => {
  const original = movel();
  const encontro = M.encontros(original).find(e => e.tiposPossiveis.includes('45'));
  const resultado = M.encaixar(original, encontro.chave, { tipo: '45' });
  assert.equal(resultado.ok, true, resultado.erro);
  const comEncaixe = resultado.movel;
  const feitos = [1];
  assert.deepEqual(M.restaurar(M.serializar(comEncaixe, feitos)), { movel: comEncaixe, feitos });

  const sujo = { ...comEncaixe, encaixes: [
    { ...comEncaixe.encaixes[0], preco: 123 },
    { ...comEncaixe.encaixes[0], tipo: 'inválido' },
    { chave: '1|6|z', tipo: 'a', folga: 0, canal: 8 },
    null
  ] };
  const textoSujo = JSON.stringify({ versao: 1, movel: sujo, feitos });
  assert.deepEqual(M.restaurar(textoSujo), { movel: comEncaixe, feitos });
  assert.equal(M.serializar(sujo, feitos), M.serializar(comEncaixe, feitos));
});

test('rascunho preserva o corte válido ao descartar meia-esquadria de espessuras diferentes', () => {
  const original = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'tamponado' }).movel;
  original.tamponado.cima.espessura = 25;
  const valido = M.encaixar(original, '1|3|x', { tipo: '45' });
  assert.equal(valido.ok, true, valido.erro);
  const sujo = { ...original, encaixes: [
    ...valido.movel.encaixes,
    { chave: 'tamp-cima|tamp-esquerdo|x', tipo: '45', folga: 0, canal: 8 }
  ] };
  const textoSujo = JSON.stringify({ versao: 1, movel: sujo, feitos: [] });
  const restaurado = M.restaurar(textoSujo);
  assert.deepEqual(restaurado.movel.encaixes, valido.movel.encaixes);
  assert.deepEqual(M.resolver(restaurado.movel), M.resolver(valido.movel));
  assert.equal(M.serializar(sujo), M.serializar(valido.movel));
});
