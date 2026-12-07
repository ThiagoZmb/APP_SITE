// Pessoa realista da apresentação 3D: escolha, posição, formato do arquivo e carregamento por <script>.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/apresentacao_pessoa.js');

const b64 = (Tipo, v) => Buffer.from(new Tipo(v).buffer).toString('base64');
const triangulo = () => ({
  versao: 1, texturas: { corpo: 'data:image/webp;base64,AAAA' },
  malhas: [{ textura: 'corpo', recorte: false, p: b64(Int16Array, [0, 0, 0, 1000, 0, 0, 0, 17000, 0]), n: b64(Int8Array, [0, 0, 127, 0, 0, 127, 0, 0, 127]), uv: b64(Float32Array, [0, 0, 1, 0, 0, 1]), i: b64(Uint16Array, [0, 1, 2]), i32: false }]
});

test('a escolha inválida ou antiga vira homem', () => {
  assert.equal(P.escolhida('mulher'), 'mulher');
  for (const v of [undefined, 'x', 2, null]) assert.equal(P.escolhida(v), 'homem');
  assert.deepEqual(P.PESSOAS.map(p => [p.id, p.rotulo]), [['homem', 'Homem'], ['mulher', 'Mulher']]);
});

test('a pessoa fica onde estava o boneco, com os pés no piso', () => {
  assert.deepEqual(P.posicao([{ id: 'parede' }, { id: 'pessoa-tronco', x: -5, y: 1180, z: 7 }]), { x: -5, y: 0, z: 7 });
  assert.equal(P.posicao([]), null);
});

test('o arquivo é lido: posições em mm, normais e índices', () => {
  const m = P.decodificar(triangulo()).malhas[0];
  assert.deepEqual([...m.posicoes], [0, 0, 0, 100, 0, 0, 0, 1700, 0]);
  assert.deepEqual([...m.normais].slice(0, 3), [0, 0, 1]);
  assert.deepEqual([...m.indices], [0, 1, 2]);
  assert.deepEqual([...m.uvs], [0, 0, 1, 0, 0, 1]);
  assert.deepEqual([m.textura, m.recorte], ['corpo', false]);
});

test('arquivo estragado não vira pessoa', () => {
  const com = f => { const d = triangulo(); f(d); return P.decodificar(d); };
  assert.equal(com(d => { d.versao = 2; }), null);
  assert.equal(com(d => { d.malhas[0].i = b64(Uint16Array, [0, 1, 3]); }), null, 'índice fora da malha');
  assert.equal(com(d => { d.malhas[0].textura = 'nada'; }), null);
  assert.equal(com(d => { d.texturas.corpo = 'https://fora/x.png'; }), null, 'textura de fora');
  assert.equal(com(d => { d.malhas[0].uv = b64(Float32Array, [0, 0]); }), null);
  assert.equal(P.decodificar(null), null);
});

function documento() {
  const scripts = [];
  return {
    scripts,
    createElement: () => { const s = { removido: false, remove() { this.removido = true; } }; return s; },
    head: { appendChild: s => scripts.push(s) }
  };
}

test('um script por pessoa; o segundo pedido espera o mesmo', async () => {
  const d = documento(), carregar = P.carregador(d);
  const a = carregar('mulher'), b = carregar('mulher');
  assert.equal(d.scripts.length, 1);
  assert.equal(d.scripts[0].src, P.PESSOAS[1].arquivo);
  P.registrar('mulher', triangulo());
  d.scripts[0].onload();
  assert.equal((await a).malhas.length, 1);
  assert.equal(await a, await b);
});

test('falha devolve nada, tira o script e deixa tentar de novo', async () => {
  const d = documento(), carregar = P.carregador(d);
  const a = carregar('homem');
  d.scripts[0].onerror();
  assert.equal(await a, null);
  assert.equal(d.scripts[0].removido, true);
  const b = carregar('homem');
  assert.equal(d.scripts.length, 2);
  d.scripts[1].onload(); // carregou mas não registrou nada
  assert.equal(await b, null);
});

function threeFalso() {
  class Obj { constructor() { this.children = []; this.userData = {}; } add(o) { this.children.push(o); } }
  return {
    Group: Obj,
    Mesh: class extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
    BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(n, a) { this.attributes[n] = a; } setIndex(a) { this.index = a; } },
    BufferAttribute: class { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; } },
    MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); } },
    TextureLoader: class { load(url, pronto) { const t = { url, userData: {} }; if (pronto) pronto(t); return t; } },
    DoubleSide: 2, sRGBEncoding: 3001
  };
}

test('montar: uma malha por parte, textura em sRGB e recorte no cabelo', () => {
  const d = triangulo();
  d.texturas.recorte = 'data:image/webp;base64,BBBB';
  d.malhas.push({ ...d.malhas[0], textura: 'recorte', recorte: true });
  const g = P.montar(threeFalso(), P.decodificar(d));
  assert.equal(g.children.length, 2);
  assert.ok(g.children.every(m => m.userData.pessoa && m.castShadow && m.material.map.encoding === 3001));
  assert.deepEqual([g.children[0].material.alphaTest || 0, g.children[1].material.alphaTest > 0, g.children[1].material.side], [0, true, 2]);
  assert.equal(g.children[0].geometry.attributes.position.itemSize, 3);
});

test('montar de novo reaproveita as texturas e avisa quando a imagem chega', () => {
  const dados = P.decodificar(triangulo()), cache = new Map();
  let avisos = 0;
  const a = P.montar(threeFalso(), dados, { cache, aoCarregar: () => avisos++ });
  const b = P.montar(threeFalso(), dados, { cache, aoCarregar: () => avisos++ });
  assert.equal(a.children[0].material.map, b.children[0].material.map);
  assert.equal(a.children[0].material.map.userData.manter, true);
  assert.equal(avisos, 1);
  assert.equal(P.montar(threeFalso(), dados, { srgb: false }).children[0].material.map.encoding, undefined);
});
