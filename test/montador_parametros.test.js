// Biblioteca de peças e janela de salvos parametrizadas (prefixo, catálogo, tipo, módulo): a mesma peça de tela
// serve o montador de móveis (MDF, padrão) e a estrutura de alumínio. Sem os parâmetros novos, nada muda.
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../js/montador_biblioteca.js');
const S = require('../js/montador_salvos.js');
const M = require('../calculo/movel.js');
const E = require('../calculo/estrutura.js');
const ES = require('../calculo/estrutura_salva.js');
const { domFalso } = require('./apoio/telaMontador.js');

const pausa = () => new Promise(r => setImmediate(r));

// catálogo da estrutura (o mesmo que js/estrutura_tela.js exportará), aqui só como dado
const CATALOGO = {
  GRUPOS: [['Barras', ['barraX', 'barraY', 'barraZ']], ['Vidros', ['vidroXY', 'vidroYZ', 'vidroXZ']], ['Iluminação e acessórios', ['led', 'acessorio']]],
  NOMES: { barraX: 'Barra deitada (largura)', barraY: 'Barra em pé (altura)', barraZ: 'Barra de profundidade', vidroXY: 'Vidro de frente',
    vidroYZ: 'Vidro lateral', vidroXZ: 'Vidro deitado (tampo ou prateleira)', led: 'Fita de LED', acessorio: 'Acessório' }
};

test('biblioteca de peças com prefixo e catálogo próprios; sem parâmetros = MDF de sempre', () => {
  const d = domFalso(), inseridos = [];
  B.ligar({ doc: d.doc, deps: { inserir: t => inseridos.push(t), soltar() {} }, prefixo: 'es', catalogo: CATALOGO });
  assert.deepEqual(d.no('es-grupos').children.map(a => a.textContent), ['Barras', 'Vidros', 'Iluminação e acessórios']);
  assert.equal(d.no('mv-grupos').children.length, 0, 'a instância da estrutura não mexe nos ids do MDF');
  assert.equal(d.no('mv-pecas').children.length, 0);
  const botoes = d.todos(d.no('es-pecas')).filter(n => n.tag === 'button');
  assert.deepEqual(botoes.map(b => b.textContent), ['Barra deitada (largura)', 'Barra em pé (altura)', 'Barra de profundidade', 'Vidro de frente',
    'Vidro lateral', 'Vidro deitado (tampo ou prateleira)', 'Fita de LED', 'Acessório']);
  // só a primeira aba aparece
  assert.deepEqual(d.no('es-pecas').children.map(g => g.hidden), [false, true, true]);
  botoes.find(b => b.textContent === 'Vidro lateral').disparar('click');
  assert.deepEqual(inseridos, ['vidroYZ']);
  // busca no catálogo próprio
  const busca = d.no('es-pesquisa');
  busca.value = 'vidro'; busca.disparar('input');
  assert.deepEqual(botoes.filter(b => !b.hidden).map(b => b.textContent), ['Vidro de frente', 'Vidro lateral', 'Vidro deitado (tampo ou prateleira)']);
  assert.equal(d.no('es-pesquisa-vazio').hidden, true);
  busca.value = 'zzz'; busca.disparar('input');
  assert.equal(d.no('es-pesquisa-vazio').hidden, false);
  assert.deepEqual(B.filtrar('acess', CATALOGO), ['led', 'acessorio'], 'o nome da aba também vale');
  assert.deepEqual(B.filtrar('led', CATALOGO), ['led']);
  assert.equal(B.filtrar('', CATALOGO), null);
  // padrão: MDF
  assert.deepEqual(B.filtrar('lateral'), ['lateral']);
  assert.deepEqual(B.filtrar('barra'), [], 'o catálogo do MDF não tem barras');
  const m = domFalso();
  B.ligar({ doc: m.doc, deps: { inserir() {}, soltar() {} } });
  assert.deepEqual(m.no('mv-grupos').children.map(a => a.textContent), ['Caixa', 'MDF', 'Portas']);
  assert.equal(m.todos(m.no('mv-pecas')).filter(n => n.tag === 'button').length, 12);
});

// ---------- salvos ----------
function api(respostaAbrir) {
  const chamadas = [];
  const lista = [{ id: 3, nome: 'Estante', ativo: true, versao: 2, altura: 2000, largura: 1000, profundidade: 400, autor: 'Bia', criadoEm: '2026-12-07 10:00:00', podeAlterar: true }];
  return { chamadas, enviar: async (metodo, caminho, corpo) => {
    chamadas.push([metodo, caminho, corpo === undefined ? undefined : JSON.parse(JSON.stringify(corpo))]);
    if (metodo === 'GET' && caminho.startsWith('/moveis/')) return { status: 200, json: { movel: respostaAbrir() } };
    if (metodo === 'GET') return { status: 200, json: { moveis: lista } };
    if (metodo === 'POST' && caminho === '/moveis') return { status: 201, json: { id: 8, versao: 1 } };
    return { status: 200, json: { versao: 2 } };
  } };
}
function instalar({ atual, respostaAbrir, ...extra }) {
  const d = domFalso(), mapa = new Map(), carregados = [], avisos = [];
  const armazem = { getItem: k => mapa.get(k) ?? null, setItem: (k, v) => mapa.set(k, v) };
  const a = api(respostaAbrir);
  const ctl = S.ligar({ doc: d.doc, armazem, ...extra,
    deps: { api: a, movel: () => atual, carregar: m => carregados.push(m), avisar: t => avisos.push(t), confirmar: () => true } });
  const botao = (id, texto) => { const b = d.todos(d.no(id)).find(n => n.tag === 'button' && n.textContent === texto); assert.ok(b, `botão ${texto} em ${id}`); return b; };
  const campo = (id, rotulo) => { const l = d.todos(d.no(id)).find(n => n.tag === 'label' && n.children[0].textContent === rotulo); assert.ok(l, rotulo); return l.children[1]; };
  const textos = id => d.todos(d.no(id)).map(n => n.textContent).filter(Boolean);
  return { d, mapa, a, ctl, carregados, avisos, botao, campo, textos };
}
const estrutura = () => ({ ...E.novo({ altura: 2000, largura: 1000, profundidade: 400, inicio: 'caixa', ligacao: '45', produto: 'P20', secao: { largura: 20, altura: 20 } }).estrutura, vinculo: 'v-est' });
const MODULO_ESTRUTURA = { validar: ES.validarEstrutura, chave: 'estrutura', texto: ES.texto, textoMedidas: ES.textoMedidas, validarNome: ES.validarNome,
  filtrar: ES.filtrar, LIMITES: ES.LIMITES, restaurar: d => { const l = E.restaurar(E.serializar(d)); return l ? l.estrutura : null; } };

test('salvos da estrutura: lista em /moveis?tipo=estrutura, POST com tipo, chave própria, janela es-salvos', async () => {
  const atual = estrutura();
  const t = instalar({ atual, prefixo: 'es', tipo: 'estrutura', modulo: MODULO_ESTRUTURA,
    respostaAbrir: () => ({ id: 3, nome: 'Estante', versao: 2, podeAlterar: true, tipo: 'estrutura', dados: estrutura() }) });
  t.ctl.salvar();
  assert.equal(t.d.no('es-salvos').hidden, false);
  assert.equal(t.d.no('mv-salvos').children.length, 0, 'a janela do MDF não é usada');
  assert.ok(t.textos('es-salvos').includes('Altura 2000 × Largura 1000 × Profundidade 400 mm'));
  t.campo('es-salvos', 'Nome do móvel').value = ' Estante ';
  t.botao('es-salvos', 'Salvar').disparar('click');
  await pausa();
  const [metodo, caminho, corpo] = t.a.chamadas[0];
  assert.deepEqual([metodo, caminho, Object.keys(corpo)], ['POST', '/moveis', ['nome', 'tipo', 'movel']]);
  assert.equal(corpo.nome, 'Estante');
  assert.equal(corpo.tipo, 'estrutura');
  assert.deepEqual(corpo.movel, ES.validarEstrutura(atual).estrutura);
  assert.equal(corpo.movel.vinculo, undefined);
  assert.equal(t.d.no('es-salvos').hidden, true);
  assert.deepEqual(JSON.parse(t.mapa.get('montador_estrutura_biblioteca')).vinculo, 'v-est');
  assert.equal(t.mapa.has('montador_movel_biblioteca'), false);
  // depois de salvo, oferece Atualizar com PUT (sem tipo: o servidor mantém o da linha)
  t.ctl.salvar();
  t.botao('es-salvos', 'Atualizar “Estante”').disparar('click');
  await pausa();
  assert.deepEqual([t.a.chamadas[1][0], t.a.chamadas[1][1], Object.keys(t.a.chamadas[1][2])], ['PUT', '/moveis/8', ['versao', 'movel']]);
  // lista e desativados
  t.ctl.abrir();
  await pausa();
  assert.deepEqual(t.a.chamadas[2], ['GET', '/moveis?tipo=estrutura', undefined]);
  const desat = t.campo('es-salvos', 'Mostrar desativados');
  desat.checked = true; desat.disparar('change');
  await pausa();
  assert.deepEqual(t.a.chamadas[3], ['GET', '/moveis?tipo=estrutura&todos=1', undefined]);
  // abrir carrega a estrutura restaurada, com vínculo novo
  t.botao('es-salvos', 'Abrir').disparar('click');
  await pausa();
  assert.deepEqual(t.a.chamadas[4], ['GET', '/moveis/3', undefined]);
  assert.equal(t.carregados.length, 1);
  assert.equal(t.carregados[0].tipo, 'estrutura');
  assert.equal(t.carregados[0].barras.length, estrutura().barras.length);
  assert.ok(t.carregados[0].vinculo && t.carregados[0].vinculo !== 'v-est');
  assert.equal(t.avisos.at(-1), 'Cópia de “Estante” aberta.');
});

test('abrir móvel de outro tipo: mensagem e nada carregado', async () => {
  // estrutura que recebe um móvel de MDF
  const t = instalar({ atual: estrutura(), prefixo: 'es', tipo: 'estrutura', modulo: MODULO_ESTRUTURA,
    respostaAbrir: () => ({ id: 3, nome: 'Balcão', versao: 2, podeAlterar: true, tipo: 'mdf', dados: M.novo({ altura: 900, largura: 600, profundidade: 350, modelo: 'caixote' }).movel }) });
  t.ctl.abrir();
  await pausa();
  t.botao('es-salvos', 'Abrir').disparar('click');
  await pausa();
  assert.equal(t.carregados.length, 0);
  assert.equal(t.d.no('es-salvos').hidden, false);
  assert.ok(t.textos('es-salvos').includes('Este móvel é de outro tipo.'));
  // MDF que recebe uma estrutura
  const m = instalar({ atual: null, respostaAbrir: () => ({ id: 3, nome: 'Estante', versao: 2, podeAlterar: true, tipo: 'estrutura', dados: estrutura() }) });
  m.ctl.abrir();
  await pausa();
  m.botao('mv-salvos', 'Abrir').disparar('click');
  await pausa();
  assert.equal(m.carregados.length, 0);
  assert.ok(m.textos('mv-salvos').includes('Este móvel é de outro tipo.'));
});

test('salvos do MDF: mesmas chamadas de antes (sem tipo no corpo, sem ?tipo)', async () => {
  const atual = { ...M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel, vinculo: 'v-mdf' };
  const t = instalar({ atual, respostaAbrir: () => ({ id: 3, nome: 'Balcão', versao: 2, podeAlterar: true, tipo: 'mdf', dados: M.novo({ altura: 900, largura: 600, profundidade: 350, modelo: 'caixote' }).movel }) });
  t.ctl.salvar();
  assert.equal(t.d.no('mv-salvos').hidden, false);
  t.campo('mv-salvos', 'Nome do móvel').value = 'Closet';
  t.botao('mv-salvos', 'Salvar').disparar('click');
  await pausa();
  const [metodo, caminho, corpo] = t.a.chamadas[0];
  assert.deepEqual([metodo, caminho, Object.keys(corpo)], ['POST', '/moveis', ['nome', 'movel']]);
  assert.equal(corpo.movel.altura, 1200);
  assert.equal(JSON.parse(t.mapa.get('montador_movel_biblioteca')).vinculo, 'v-mdf');
  assert.equal(t.mapa.has('montador_estrutura_biblioteca'), false);
  t.ctl.abrir();
  await pausa();
  assert.deepEqual(t.a.chamadas[1], ['GET', '/moveis', undefined]);
  const desat = t.campo('mv-salvos', 'Mostrar desativados');
  desat.checked = true; desat.disparar('change');
  await pausa();
  assert.deepEqual(t.a.chamadas[2], ['GET', '/moveis?todos=1', undefined]);
  t.botao('mv-salvos', 'Abrir').disparar('click');
  await pausa();
  assert.equal(t.carregados.length, 1);
  assert.equal(t.carregados[0].altura, 900);
  // móvel antigo, sem tipo na resposta: abre como sempre
  const v = instalar({ atual: null, respostaAbrir: () => ({ id: 3, nome: 'Balcão', versao: 2, podeAlterar: true, dados: M.novo({ altura: 700, largura: 600, profundidade: 350, modelo: 'caixote' }).movel }) });
  v.ctl.abrir();
  await pausa();
  v.botao('mv-salvos', 'Abrir').disparar('click');
  await pausa();
  assert.equal(v.carregados[0].altura, 700);
  assert.equal(S.CHAVE, 'montador_movel_biblioteca');
});
