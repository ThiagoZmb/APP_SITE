// Desenho 3D dos TRILHOS (produtos da classe Trilhos): seção sem canal do vidro nem junta, biblioteca separada da dos perfis,
// rotas, leitura por imagem (API SEMPRE simulada), traçador e os dois 3D (desenho3d.js e a apresentação no ambiente).
process.env.JWT_SECRET = process.env.JWT_SECRET || 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { subir } = require('./apoio/servidor');
const { criarPoolFalso } = require('./apoio/poolFalso');
const { criarRegistro } = require('../seguranca/rotas');
const PS = require('../calculo/perfil_secoes');
const D3 = require('../js/desenho3d.js');
const Cena = require('../js/apresentacao_cena.js');
const T = require('../calculo/perfil_traco.js');
const M = require('../calculo/perfil_imagem');
const { registrarPerfilSecoes } = require('../rotas/perfil_secoes');
const { registrarLeituraImagemPerfil, montarPedidoImagem } = require('../leitura/perfil_imagem');
const { png } = require('./apoio/imagemPerfil');
const { dados, correr } = require('./apoio/itensApresentacao.js');

const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const clone = o => JSON.parse(JSON.stringify(o));
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

// trilho superior duplo: um contorno só, com os dois canais abertos para baixo (60 de profundidade x 40 de altura)
const CONTORNO = [[0, 0], [2, 0], [2, 38], [29, 38], [29, 0], [31, 0], [31, 38], [58, 38], [58, 0], [60, 0], [60, 40], [0, 40]];
const trilho = (modelo, extra = {}) => ({
  versao: 2, tipo: 'trilho', codigo: 90, modelo, largura: 60, altura: 40, parede: 2, contorno: clone(CONTORNO), vazados: [],
  cores: { padrao: '#aabbcc', porAcabamento: { 'Anodizado Preto': '#101010' } }, estimada: [], ...extra
});
// trilho inferior baixo (60 x 8)
const baixo = (modelo, extra = {}) => trilho(modelo, { codigo: 91, altura: 8, contorno: [[0, 0], [60, 0], [60, 8], [55, 8], [55, 3], [5, 3], [5, 8], [0, 8]], ...extra });
const registrarPadrao = () => PS.substituirTodas([PS.semente1036(), trilho('TR SUP'), baixo('TR INF')]);

// ================= módulo da seção =================
test('seção de trilho: válida sem canal do vidro e sem junta; junta sempre reta; o perfil continua exigindo o canal', () => {
  const s = trilho('TR SUP'); delete s.junta;
  const n = PS.normalizar(s);
  assert.equal(n.tipo, 'trilho');
  assert.equal(n.junta, 'reta');
  assert.ok(!('canalVidro' in n));
  assert.deepEqual(PS.validar(n), []);
  const forcado = PS.normalizar({ ...s, junta: 'meia_esquadria', canalVidro: { x0: 1, x1: 5, y0: 1 } });
  assert.equal(forcado.junta, 'reta');
  assert.ok(!('canalVidro' in forcado));
  assert.match(PS.validar({ ...s, canalVidro: { x0: 1, x1: 5, y0: 1 } }).join(), /trilho não tem canal/);
  assert.match(PS.validar({ ...s, junta: 'meia_esquadria' }).join(), /corte é sempre reto/);
  assert.match(PS.validar({ ...s, tipo: 'outro' }).join(), /tipo de seção inválido/);
  const perfil = PS.semente1036(); delete perfil.canalVidro;
  assert.match(PS.validar(PS.normalizar(perfil)).join(), /canal do vidro/);
  // perfil gravado antes continua idêntico (não ganha o campo tipo)
  assert.ok(!('tipo' in PS.normalizar(PS.semente1036())));
  assert.ok(!('tipo' in PS.normalizar({ ...PS.semente1036(), tipo: 'perfil' })));
});

test('tipo pela classe do cadastro: Perfil e Trilhos; as outras não têm desenho', () => {
  assert.equal(PS.tipoDaClasse('Perfil'), 'perfil');
  assert.equal(PS.tipoDaClasse(' trilhos '), 'trilho');
  assert.equal(PS.tipoDaClasse('Puxador'), 'puxador');
  assert.equal(PS.tipoDaClasse('Perfil Composto'), null);
});

test('biblioteca: trilho e perfil ficam separados, mesmo com o mesmo modelo', () => {
  PS.substituirTodas([PS.semente1036(), trilho('1036'), trilho('TR SUP')]);
  assert.equal(PS.porModelo('1036').tipo, undefined);
  assert.equal(PS.trilhoPorModelo(' tr sup ').modelo, 'TR SUP');
  assert.equal(PS.trilhoPorModelo('1036').tipo, 'trilho');
  assert.equal(PS.porModelo('TR SUP'), null);
  assert.equal(PS.porCodigo(90), null);
  assert.deepEqual(PS.lista().map(s => s.modelo), ['1036']);
  PS.substituirTodas([PS.semente1036()]);
  assert.equal(PS.trilhoPorModelo('TR SUP'), null, 'apagado sai');
});

// ================= desenho3d.js =================
const geoCorrer = (extra = {}) => ({
  perfil: '', correr: true, altura: 2100, largura: 800, folhas: [{ largura: 800 }, { largura: 800 }], gap: 0,
  trilhoSup: { nome: '1 TR SUP', modelo: 'TR SUP', qtd: 1 }, trilhoInf: { nome: '1 TR INF', modelo: 'TR INF', qtd: 1 }, ...extra
});

test('3D: um perfil de porta NUNCA usa uma seção de trilho (nem por modelo, nem injetada)', () => {
  registrarPadrao();
  const porModelo = D3.montarCaixas(geoCorrer({ perfil: 'TR SUP' }));
  assert.ok(porModelo.caixas.filter(c => c.tipo === 'perfil').every(c => !c.secao));
  const injetada = D3.montarCaixas(geoCorrer({ secao: trilho('X') }));
  assert.ok(injetada.caixas.filter(c => c.tipo === 'perfil').every(c => !c.secao));
});

test('3D: trilhos com seção são extrudados no comprimento do vão, acima e abaixo das folhas, com a cor do acabamento', () => {
  registrarPadrao();
  const r = D3.montarCaixas(geoCorrer({ acabamento: 'anodizado preto' }));
  const sup = r.caixas.find(c => c.id === 'trilho-sup'), inf = r.caixas.find(c => c.id === 'trilho-inf');
  assert.equal(sup.secao.modelo, 'TR SUP');
  assert.equal(sup.junta, 'reta');
  perto(sup.w, 1600); perto(sup.comprimento, 1600); perto(sup.h, 40); perto(sup.d, 60);
  assert.ok(sup.y - sup.h / 2 >= 2100, 'superior não entra nas folhas');
  assert.ok(inf.y + inf.h / 2 <= 0, 'inferior não entra nas folhas');
  perto(inf.h, 8);
  assert.equal(sup.cor, '#101010');
  assert.equal(inf.cor, '#101010');
  assert.equal(D3.montarCaixas(geoCorrer()).caixas.find(c => c.id === 'trilho-sup').cor, '#aabbcc');
  // eixos formam rotação própria (sem espelhar) e a malha ocupa exatamente a caixa; o corte do cadastro fica de pé
  const { sx, sy, sz } = sup.eixos;
  assert.deepEqual([sx[1] * sy[2] - sx[2] * sy[1], sx[2] * sy[0] - sx[0] * sy[2], sx[0] * sy[1] - sx[1] * sy[0]].map(v => v + 0), sz);
  assert.deepEqual(sy, [0, 1, 0]);
  perto(sup.origem[0], 800); perto(sup.origem[1], sup.y - 20); perto(sup.origem[2], sup.z - 30);
});

test('3D: quantidade de trilhos repete a seção lado a lado, sem sobrepor; sem seção continua o bloco', () => {
  registrarPadrao();
  const r = D3.montarCaixas(geoCorrer({ trilhoSup: { nome: '2 TR SUP', modelo: 'TR SUP', qtd: 2 } }));
  const sup = r.caixas.filter(c => c.id.startsWith('trilho-sup'));
  assert.equal(sup.length, 2);
  assert.ok(Math.abs(sup[0].z - sup[1].z) >= 60 - 0.01);
  perto(sup[0].z + sup[1].z, 0);
  PS.substituirTodas([PS.semente1036()]);
  const bloco = D3.montarCaixas(geoCorrer()).caixas.find(c => c.id === 'trilho-sup');
  assert.ok(!bloco.secao);
  perto(bloco.h, D3.TRILHO_MM);
});

test('3D: prévia de um trilho sozinho (sem moldura nem vidro)', () => {
  const s = PS.normalizar(trilho('TR SUP'));
  const r = D3.montarCaixas(T.geometriaPrevia(s, { acabamento: 'Anodizado Preto' }));
  assert.equal(r.ok, true);
  assert.equal(r.caixas.length, 1);
  assert.equal(r.caixas[0].tipo, 'trilho');
  assert.equal(r.caixas[0].cor, '#101010');
  assert.ok(r.caixas[0].comprimento >= 200);
});

// ================= apresentação no ambiente =================
const itemCorrer = (n, extra = {}) => {
  const d = correr(n, extra);
  d.correr = { comSistema: true, trilhos: [{ nome: 'TR SUP', qtd: 1, classe: 'Trilho superior' }, { nome: 'TR INF', qtd: 1, classe: 'Trilho inferior' }] };
  return d;
};
const limitesY = p => [p.y - p.h / 2, p.y + p.h / 2];
const semCruzar = c => {
  const trilhos = c.ambiente.filter(p => p.papel === 'trilho');
  for (const f of c.folhas) {
    const y0 = f.origem[1], y1 = y0 + f.altura;
    for (const t of trilhos) { const [a, b] = limitesY(t); assert.ok(b <= y0 + 0.01 || a >= y1 - 0.01, `${t.id} ${a}..${b} cruza a folha ${y0}..${y1}`); }
  }
};

test('apresentação: armário e vão desenham os trilhos com a seção, sem atravessar as folhas, e a estrutura abre espaço', () => {
  registrarPadrao();
  for (const cenario of ['armario', 'vao']) {
    const c = Cena.montar(itemCorrer(2), { cenario });
    const sup = c.ambiente.find(p => p.id === 'trilho-sup'), inf = c.ambiente.find(p => p.id === 'trilho-inf');
    assert.ok(sup.secao && inf.secao, cenario);
    perto(sup.comprimento, c.vao.largura); perto(sup.w, c.vao.largura); perto(sup.h, 40); perto(sup.d, 60);
    assert.equal(sup.tipo, 'trilho');
    assert.equal(sup.cor, '#aabbcc');
    semCruzar(c);
    const cima = c.ambiente.find(p => p.id === (cenario === 'armario' ? 'movel-topo' : 'parede-verga'));
    assert.ok(limitesY(cima)[0] >= limitesY(sup)[1] - 0.01, `${cenario}: a estrutura não engole o trilho`);
    if (cenario === 'armario') {
      const base = c.ambiente.find(p => p.id === 'movel-base');
      assert.ok(limitesY(base)[1] <= limitesY(inf)[0] + 0.01);
      assert.ok(c.ambiente.every(p => p.h > 0));
    }
  }
});

test('apresentação: sobra suficiente = trilho encostado no alto e no pé do vão; a estrutura não muda', () => {
  registrarPadrao();
  const d = itemCorrer(2); d.vao.altura = 2200; // 50 mm em cima e embaixo
  const c = Cena.montar(d, { cenario: 'armario' });
  perto(limitesY(c.ambiente.find(p => p.id === 'trilho-sup'))[1], c.vao.base + 2200);
  perto(limitesY(c.ambiente.find(p => p.id === 'trilho-inf'))[0], c.vao.base);
  const bloco = (PS.substituirTodas([PS.semente1036()]), Cena.montar(d, { cenario: 'armario' }));
  assert.deepEqual(c.ambiente.filter(p => p.id.startsWith('movel-')), bloco.ambiente.filter(p => p.id.startsWith('movel-')));
});

test('apresentação: divisória (gesso e portal por fora) usa a seção sem atravessar as folhas', () => {
  registrarPadrao();
  const g = Cena.montar(itemCorrer(2), { cenario: 'varanda-sala:gesso' });
  assert.ok(g.ambiente.find(p => p.id === 'trilho-inf').secao);
  semCruzar(g);
  const d = itemCorrer(2); d.correr.trilhos = d.correr.trilhos.map(t => ({ ...t })); d.vao.largura = 1600;
  const p = Cena.montar(d, { cenario: 'varanda-sala:portal', abertura: 'afastar' });
  const um = Cena.montar({ ...itemCorrer(1), vao: { altura: 2133, largura: 800 } }, { cenario: 'varanda-sala:portal' });
  const fora = [p, um].flatMap(c => c.ambiente.filter(x => x.id.startsWith('trilho-fora')));
  assert.ok(fora.length && fora.every(x => x.secao && x.secao.modelo === 'TR SUP'));
  semCruzar(um);
});

test('apresentação: quantidade 2 vira dois trilhos, um sobre cada raia', () => {
  registrarPadrao();
  const d = itemCorrer(2); d.correr.trilhos[0].qtd = 2;
  const c = Cena.montar(d, { cenario: 'armario' });
  const sup = c.ambiente.filter(p => p.id.startsWith('trilho-sup'));
  assert.equal(sup.length, 2);
  assert.ok(Math.abs(sup[0].z - sup[1].z) >= 60 - 0.01);
});

test('apresentação: a biblioteca de acabamentos continua mandando na cor do trilho; sem seção a cena é a de sempre', () => {
  registrarPadrao();
  const d = itemCorrer(2, { aparencias: { aparencias: [{ lista: 'acabamento', nome: 'Pintura', tipo: 'pintura-brilhante', cor: '#c62b2b', brilho: null, transparencia: null }], cores: [] } });
  d.geo.acabamento = 'Pintura';
  const t = Cena.montar(d, {}).ambiente.find(p => p.id === 'trilho-sup');
  assert.deepEqual([t.cor, t.biblioteca, !!t.secao], ['#c62b2b', true, true]);
  PS.substituirTodas([PS.semente1036()]);
  const c = Cena.montar(itemCorrer(2), {});
  const sup = c.ambiente.find(p => p.id === 'trilho-sup');
  assert.ok(!sup.secao);
  perto(sup.h, 16);
});

// ================= traçador =================
test('traçador: trilho salva sem canal nem junta e valida; o perfil continua exigindo o canal', () => {
  const estado = T.estadoDaSecao(trilho('TR SUP'));
  const config = { ...T.configDaSecao(trilho('TR SUP')), junta: 'meia_esquadria', estimada: ['parede', 'junta'] };
  const v = T.validarEditor(estado, config, { codigo: 90, modelo: 'TR SUP', tipo: 'trilho' });
  assert.deepEqual(v.erros, []);
  assert.equal(v.secao.tipo, 'trilho');
  assert.equal(v.secao.junta, 'reta');
  assert.equal(v.secao.canalVidro, undefined);
  assert.deepEqual(v.secao.estimada, ['parede']);
  assert.ok(T.validarEditor(estado, config, { codigo: 13, modelo: '1036' }).erros.some(e => e.onde.tipo === 'canal'));
});

// ================= leitura por imagem =================
const DIM = { largura: 1200, altura: 800 };
const px = ([x, y]) => [300 + x * 10, 600 - y * 10];
const cota = (texto, valor, a, b) => ({ texto, valor, p1: px(a), p2: px(b), incerteza: 'alta' });
const leituraTrilho = () => ({
  contorno: CONTORNO.map(px), vazados: [], cotas: [cota('60', 60, [0, -3], [60, -3]), cota('40', 40, [-3, 0], [-3, 40])],
  canal: null, junta: null, incertezas: [], observacoes: '', descartadas: 0, naoEncontrada: false
});
const respostaTrilho = () => {
  const n = ([x, y]) => [x / DIM.largura * 1000, y / DIM.altura * 1000], l = leituraTrilho();
  return { secaoEncontrada: true, contorno: l.contorno.map(n), vazados: [], cotas: l.cotas.map(c => ({ ...c, p1: n(c.p1), p2: n(c.p2) })), incertezas: [], observacoes: '' };
};

test('leitura: trilho vira seção sem canal e sem pergunta de junta; a mesma imagem como perfil é recusada', () => {
  const p = M.montarProposta(leituraTrilho(), { codigo: 90, modelo: 'TR SUP', tipo: 'trilho', ...DIM });
  assert.equal(p.ok, true, JSON.stringify(p.erros));
  assert.equal(p.secao.tipo, 'trilho');
  assert.equal(p.secao.largura, 60); assert.equal(p.secao.altura, 40);
  assert.equal(p.secao.contorno.length, 12, 'os dois canais ficam no mesmo contorno');
  assert.ok(!('canalVidro' in p.secao));
  assert.equal(p.secao.junta, 'reta');
  assert.ok(!p.secao.estimada.includes('junta'));
  assert.equal(p.sobreposicao.canal, null);
  assert.ok(!p.avisos.some(a => /canal|junta|cantos/i.test(a)), p.avisos.join(' | '));
  const comoPerfil = M.montarProposta(leituraTrilho(), { codigo: 13, modelo: '1036', ...DIM });
  assert.equal(comoPerfil.ok, false);
  assert.match(comoPerfil.erros.join(), /canal do vidro/);
});

test('leitura: o pedido do trilho não fala em canal do vidro nem em junta; o do perfil não mudou', () => {
  const base = { modelo: 'm', imagemBase64: 'AAAA', tipo: 'image/png', largura: 100, altura: 100 };
  const t = montarPedidoImagem({ ...base, tipoSecao: 'trilho' }), p = montarPedidoImagem(base);
  const campos = t.output_config.format.schema;
  assert.ok(!('canalVidro' in campos.properties) && !('junta' in campos.properties));
  assert.ok(!campos.required.includes('canalVidro') && !campos.required.includes('junta'));
  const texto = JSON.stringify([t.system, t.messages]);
  assert.match(texto, /TRILHO/);
  assert.doesNotMatch(texto, /canalVidro|vidro encaixa/);
  assert.match(texto, /um desenho só/i);
  assert.ok('canalVidro' in p.output_config.format.schema.properties);
  assert.match(p.system[0].text, /canalVidro/);
});

// ================= rotas =================
const PRODUTOS = { 13: { CODIGO: 13, MODELO: '1036', CLASSE: 'Perfil' }, 80: { CODIGO: 80, MODELO: 'PUX', CLASSE: 'Puxador' }, 90: { CODIGO: 90, MODELO: 'TR SUP', CLASSE: 'Trilhos' } };
async function montarRotas(t, resposta) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));
  const autenticado = [(req, res, next) => { req.user = { id: 7 }; req.acesso = { nome: 'Caio', permissoes: new Set(['perfis.desenho']) }; next(); }];
  const registro = criarRegistro(app, { autenticado });
  const gravadas = new Map(), chamadas = [];
  const pool = criarPoolFalso([
    [/^SELECT CODIGO, MODELO, CLASSE(, TIPO_PUXADOR)? FROM cadastro_de_produtos/, (sql, [c]) => (PRODUTOS[c] ? [PRODUTOS[c]] : [])],
    [/^INSERT INTO web_perfil_secoes/, (sql, [codigo, modelo, secao]) => { gravadas.set(codigo, { modelo, secao: JSON.parse(secao) }); return { affectedRows: 1 }; }],
    [/INSERT INTO web_auditoria/, { affectedRows: 1 }]
  ]);
  registrarPerfilSecoes({ rota: registro.rota, pool });
  const cliente = { beta: { messages: { stream: params => { chamadas.push(params); return { finalMessage: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(resposta) }], usage: {} }) }; } } } };
  registrarLeituraImagemPerfil({ rota: registro.rota, pool, opcoes: { lerChave: () => 'chave-de-teste', obterCliente: () => cliente } });
  for (const m of ['log', 'warn', 'error']) t.mock.method(console, m, () => {});
  const s = await subir(app);
  t.after(s.fechar);
  const chamar = async (metodo, caminho, corpo, tipo = 'application/json') => {
    const r = await fetch(s.url + caminho, { method: metodo, headers: corpo ? { 'Content-Type': tipo } : {}, body: corpo });
    return { status: r.status, json: await r.json() };
  };
  return { chamar, gravadas, chamadas };
}

test('rota PUT: produto da classe Trilhos grava seção de trilho; a classe do cadastro decide o tipo', async t => {
  const m = await montarRotas(t, respostaTrilho());
  const corpo = trilho('qualquer'); delete corpo.tipo; delete corpo.codigo;
  const r = await m.chamar('PUT', '/perfil_secoes/90', JSON.stringify(corpo));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(m.gravadas.get(90).secao.tipo, 'trilho');
  assert.equal(m.gravadas.get(90).modelo, 'TR SUP');
  assert.ok(!('canalVidro' in m.gravadas.get(90).secao));
  // num Perfil, o tipo enviado no corpo é ignorado: continua exigindo o canal
  assert.equal((await m.chamar('PUT', '/perfil_secoes/13', JSON.stringify(corpo))).status, 400);
  const p = await m.chamar('PUT', '/perfil_secoes/13', JSON.stringify({ ...PS.semente1036(), tipo: 'trilho' }));
  assert.equal(p.status, 200, JSON.stringify(p.json));
  assert.ok(!('tipo' in m.gravadas.get(13).secao));
  assert.equal((await m.chamar('PUT', '/perfil_secoes/80', JSON.stringify(corpo))).status, 422);
});

test('rota ler_imagem: produto Trilhos é lido como trilho; outra classe continua recusada', async t => {
  const m = await montarRotas(t, respostaTrilho());
  const r = await m.chamar('POST', '/perfil_secoes/90/ler_imagem', png(1200, 800), 'image/png');
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.secao.tipo, 'trilho');
  assert.ok(!('canalVidro' in m.chamadas[0].output_config.format.schema.properties));
  const x = await m.chamar('POST', '/perfil_secoes/80/ler_imagem', png(), 'image/png');
  assert.equal(x.status, 422);
  assert.match(x.json.error, /classe Perfil ou Trilhos/);
});

// ================= telas =================
test('produtos.html e editor: aba também para Trilhos; canal, vidro e junta escondidos no trilho', () => {
  const html = ler('produtos.html'), editor = ler('js/perfil_editor.js'), auto = ler('js/perfil_auto.js');
  assert.match(html, /\.pe-trilho \[data-pe-so-perfil\] \{ display: none !important; \}/);
  for (const trecho of [/data-modo="canal" data-pe-so-perfil/, /data-pe-so-perfil><label for="pe-junta"/, /data-pe-so-perfil><label for="pe-vidro"/, /id="pa-junta-box"[^>]*data-pe-so-perfil/, /id="pe-canal-bloco" data-pe-so-perfil/]) assert.match(html, trecho);
  assert.match(html, /data-pe-so-trilho/);
  assert.match(editor, /tipoDaClasse/);
  assert.match(editor, /classList\.toggle\('pe-trilho'/);
  assert.match(auto, /tipoDaClasse|'Trilhos'/);
});

test('orcamentos.html passa o modelo e a quantidade do trilho ao 3D', () => {
  const h = ler('orcamentos.html');
  assert.match(h, /const trilho3D = \(a, padrao\) =>[^\n]*modelo: a\.nome, qtd: a\.qtd/);
});

test('todas as páginas que carregam os scripts alterados usam a versão nova', () => {
  // perfil_secoes.js e desenho3d.js subiram para 202612170000 com a estrutura de alumínio (Tarefa 16)
  for (const [pagina, scripts, v = '202612170000'] of [
    ['orcamentos.html', ['calculo/perfil_secoes.js']],
    ['orcamentos.html', ['js/porta3d_regras.js'], '202612120800'],
    ['orcamentos.html', ['js/desenho3d.js']],
    ['orcamentos.html', ['js/apresentacao_cena.js'], '202612130000'],
    ['orcamentos.html', ['js/gestos3d.js', 'js/porta3d_quadro.js'], '202612140000'],
    ['orcamentos.html', ['js/apresentacao_decoracao.js', 'js/apresentacao_realismo.js'], '202612120500'],
    ['orcamentos.html', ['js/apresentacao_armario.js'], '202612110300'],
    ['orcamentos.html', ['js/apresentacao3d.js'], '202612140000'],
    ['ambientes.html', ['calculo/perfil_secoes.js']],
    ['ambientes.html', ['js/desenho3d.js']],
    ['ambientes.html', ['js/apresentacao_cena.js'], '202612130000'],
    ['ambientes.html', ['js/gestos3d.js'], '202612140000'],
    ['ambientes.html', ['js/apresentacao_decoracao.js', 'js/apresentacao_realismo.js'], '202612120500'],
    ['ambientes.html', ['js/apresentacao_armario.js'], '202612110300'],
    ['ambientes.html', ['js/apresentacao3d.js'], '202612140000'],
    ['produtos.html', ['calculo/perfil_secoes.js', 'js/desenho3d.js']],
    ['produtos.html', ['calculo/perfil_imagem.js', 'calculo/perfil_pixels.js'], '202612120100'],
    ['produtos.html', ['js/perfil_editor.js'], '202612130000'],
    ['produtos.html', ['js/gestos3d.js'], '202612140000'],
    ['produtos.html', ['calculo/perfil_traco.js'], '202612120600'],
    ['produtos.html', ['js/perfil_auto.js'], '202612120300']
  ]) for (const s of scripts) assert.ok(ler(pagina).includes(`src="${s}?v=${v}"`), `${pagina}: ${s}`);
});
