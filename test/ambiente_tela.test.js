// Ambientes importados na aba 3D: lista de opções, leitura com cache, passeio e ligações no HTML.
// O desenho WebGL em si não é testável no Node.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../js/apresentacao_importados.js');
const R = require('../js/apresentacao_regras.js');
const P = require('../calculo/ambiente_passeio.js');
const { exemplo } = require('./apoio/ambienteExemplo.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const LISTA = [{ id: 3, nome: 'Closet', tipos: ['armario', 'divisoria'] }, { id: 5, nome: 'Sala', tipos: ['vao'] }, { id: 8, nome: 'Vazio', tipos: [] }];

test('só entram na lista os encaixes que servem para a frente', () => {
  const de = (frente, par) => I.compativeis(LISTA, R.cenarios(frente, par)).map(o => o.cenario);
  assert.deepEqual(de('Porta de Correr'), ['amb:3:armario', 'amb:3:divisoria', 'amb:5:vao']);
  assert.deepEqual(de('Porta de giro'), ['amb:3:armario', 'amb:3:divisoria', 'amb:5:vao']);
  assert.deepEqual(de('Porta de giro', true), ['amb:3:armario']);
  assert.deepEqual(de('Porta basculante'), ['amb:3:armario']);
  assert.deepEqual(I.compativeis(null, R.cenarios('Porta de giro')), []);
});

test('o rótulo diz o encaixe só quando o ambiente tem mais de um na lista', () => {
  const o = I.compativeis(LISTA, R.cenarios('Porta de Correr'));
  assert.deepEqual(o.map(x => x.rotulo), ['Closet · armário', 'Closet · divisória', 'Sala']);
});

test('o ambiente é lido uma vez e guardado', async () => {
  let n = 0;
  const l = I.leitor(async id => { n++; assert.equal(id, 3); return exemplo(); });
  const [a, b] = await Promise.all([l.carregar(3), l.carregar(3)]);
  await l.carregar(3);
  assert.equal(n, 1);
  assert.equal(a.ok, true); assert.equal(b.ambiente.nome, 'Closet');
});

test('falha na leitura ou arquivo inválido devolve ok:false, sem lançar nem guardar', async () => {
  const respostas = [() => { throw new Error('rede'); }, () => Promise.reject(new Error('404')), () => ({ formato: 'outro' }), () => null, exemplo];
  let n = 0;
  const l = I.leitor(async () => respostas[n++]());
  for (let i = 0; i < 4; i++) assert.deepEqual(await l.carregar(1), { ok: false }, String(i));
  assert.equal((await l.carregar(1)).ok, true);
  assert.deepEqual(await I.leitor(undefined).carregar(1), { ok: false });
});

test('passeio: começa olhando para o ponto do arquivo', () => {
  const p = I.iniciarPasseio({ x: 0, z: 2000, olharX: 0, olharZ: 0 }, []);
  assert.deepEqual([p.x, p.z, Math.round(p.az) + 0, p.el], [0, 2000, 0, 0]);
  const olho = I.mira(p);
  assert.equal(olho.posicao.y, P.OLHOS);
  assert.ok(olho.alvo.z < 2000); assert.ok(Math.abs(olho.alvo.x) < 1e-6);
  assert.equal(Math.round(I.iniciarPasseio({ x: 0, z: 0, olharX: 100, olharZ: 0 }, []).az), -90);
});

test('passeio: anda 2000 mm por segundo na direção do olhar, de lado e sem somar a diagonal', () => {
  const p = { x: 0, z: 0, az: 0, el: 0 };
  const r = (teclas, base = p) => { const q = I.andarPasseio(base, new Set(teclas), 0.5, []); return [Math.round(q.x) + 0, Math.round(q.z) + 0]; };
  assert.deepEqual(r(['frente']), [0, -1000]);
  assert.deepEqual(r(['tras']), [0, 1000]);
  assert.deepEqual(r(['direita']), [1000, 0]);
  assert.deepEqual(r(['esquerda']), [-1000, 0]);
  assert.deepEqual(r(['frente', 'direita']), [707, -707]);
  assert.deepEqual(r(['frente'], { ...p, az: 90 }), [-1000, 0]);
  assert.deepEqual(r([]), [0, 0]);
});

test('passeio: arrastar olha, com o olhar vertical limitado', () => {
  const p = I.olharPasseio({ x: 1, z: 2, az: 0, el: 0 }, 100, 10000);
  assert.deepEqual([p.x, p.z, p.el], [1, 2, 60]);
  assert.ok(p.az > 0);
  assert.equal(I.olharPasseio(p, 0, -100000).el, -60);
});

test('teclas do passeio', () => {
  assert.deepEqual(['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight', 'KeyQ', 'Escape'].map(I.tecla),
    ['frente', 'frente', 'tras', 'tras', 'esquerda', 'esquerda', 'direita', 'direita', null, null]);
});

test('orcamentos.html carrega os scripts na ordem e entrega a lista à apresentação', () => {
  const h = ler('orcamentos.html');
  const ordem = ['calculo/ambiente_formato.js', 'calculo/ambiente_moveis.js', 'calculo/ambiente_motor.js', 'calculo/ambiente_passeio.js',
    'js/apresentacao_cena.js', 'js/apresentacao_importados.js', 'js/apresentacao3d.js'];
  const pos = ordem.map(n => h.indexOf(`<script src="${n}`));
  assert.ok(pos.every((p, i) => p > 0 && (!i || p > pos[i - 1])), String(pos));
  assert.match(h, /\/ambientes`\)/);
  assert.match(h, /ambientes, lerAmbiente/);
});

test('textos da tela e o que os arquivos não podem fazer', () => {
  const js = ler('js/apresentacao_importados.js'), tela = ler('js/apresentacao3d.js') + ler('js/apresentacao_painel.js');
  for (const t of ['Ambientes importados', 'Passear', 'Não foi possível carregar o ambiente.', 'Profundidade da frente', 'Profundidade do fundo', 'Do ambiente', 'Porcelanato', 'Deck', 'não coube']) {
    assert.ok((js + tela).includes(t), t);
  }
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|innerHTML|localStorage|eval\(|R\$|valor|preco|preço|desconto/i);
});

test('lista de ambientes: não segura a abertura do 3D e reaproveita a última boa', async () => {
  const respostas = [];
  const pedir = () => new Promise((ok, nao) => respostas.push({ ok, nao }));
  const lista = I.listador(pedir, 20);
  assert.deepEqual(await lista(), []);                 // servidor parado: abre sem os importados
  const segundo = lista();                             // o pedido ainda pendente é o mesmo
  assert.equal(respostas.length, 1);
  respostas[0].ok(LISTA);
  assert.deepEqual(await segundo, LISTA);
  assert.deepEqual(await lista(), LISTA);              // já tem lista: devolve na hora e atualiza por trás
  assert.equal(respostas.length, 2);
  respostas[1].nao(new Error('rede'));
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(await lista(), LISTA);              // falha não apaga a lista boa
  respostas[2].ok([]);
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(await lista(), []);
  assert.deepEqual(await I.listador(() => { throw new Error('x'); }, 20)(), []);
});

test('orcamentos.html pede a lista junto com as seções dos perfis, sem esperar uma pela outra', () => {
  const h = ler('orcamentos.html');
  assert.ok(h.includes('ApresentacaoImportados.listador('));
  const a = h.indexOf('async function abrirApresentacao');
  assert.ok(h.indexOf('const pedidoAmbientes = listarAmbientes()', a) > a);
  assert.ok(h.indexOf('const pedidoAmbientes = listarAmbientes()', a) < h.indexOf('await carregarSecoesPerfis()', a));
});
