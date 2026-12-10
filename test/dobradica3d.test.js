// Montador de móveis: as dobradiças desenhadas no 3D (reta, curva e super-curva).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const C = require('../js/montador3d.js');
const D = require('../js/dobradica3d.js');

const novo = () => M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
const com = (m, tipo, n) => { for (let i = 0; i < n; i++) m = F.adicionar(m, tipo, 400, 600).movel; return m; };
const portas = ferragem => ({ ...com(novo(), 'porta', 2), ...(ferragem ? { ferragem: { tipo: ferragem } } : {}) });
const dobradicas = (m, op) => C.caixasDaCena(m, op || {}).filter(c => c.dobradicas).map(c => c.dobradicas);
const maiorN = d => Math.max(...d.fixas.filter(p => p.parte === 'braco').flatMap(p => [p.de[0], p.ate[0]])) - d.face;

test('basculante usa a largura para o automático e desenha a quantidade escolhida', () => {
  const m = com(novo(), 'basculante', 1);
  assert.equal(dobradicas(m)[0].length, 2);
  m.frentes[0].qtdDobradicas = 5;
  assert.equal(dobradicas(m)[0].length, 5);
});

test('dobradiças em lotes respeitam os tetos de triângulos e objetos', () => {
  // Contagem pelas dimensões e subdivisões passadas ao Three, sem dependência de WebGL/CDN.
  class Geometria {
    constructor(triangulos) { this.triangulos = triangulos; }
    dispose() {}
    translate() {}
    setAttribute() { return this; }
    getAttribute() { return { count: 2 }; }
  }
  class Vetor {
    clone() { return new Vetor(); }
    sub() { return this; }
    add() { return this; }
    multiplyScalar() { return this; }
    crossVectors() { return this; }
    normalize() { return this; }
    fromBufferAttribute() { return this; }
    applyMatrix4() { return this; }
    length() { return 1; }
    lengthSq() { return 1; }
  }
  class Matriz {
    makeBasis() { return this; }
    makeRotationY() { return this; }
    makeTranslation() { return this; }
    premultiply() { return this; }
    multiply() { return this; }
  }
  class Malha {
    instanceMatrix = {};
    constructor(geometry, material, count = 1) { Object.assign(this, { geometry, material, count }); }
    setMatrixAt() {}
  }
  const T = {
    Vector3: Vetor, Vector2: Vetor, Matrix4: Matriz,
    Object3D: class {
      position = { copy() {} };
      scale = { set() {} };
      quaternion = { setFromUnitVectors() {}, setFromRotationMatrix() {} };
      matrix = new Matriz();
      updateMatrix() {}
    },
    BoxGeometry: class extends Geometria { constructor() { super(12); } },
    CylinderGeometry: class extends Geometria { constructor(a, b, h, n) { super(4 * n); } },
    TorusGeometry: class extends Geometria { constructor(r, t, n, m) { super(2 * n * m); } },
    ExtrudeGeometry: class extends Geometria {
      constructor({ pontos, holes }, { curveSegments }) {
        // Estimativa superior para os pontos dos furos elípticos e contornos.
        super(4 * (pontos.length + holes.length * 2 * curveSegments) + 4 * holes.length - 4);
      }
    },
    Shape: class { constructor(pontos) { this.pontos = pontos; this.holes = []; } },
    Path: class { absellipse() {} },
    BufferGeometry: Geometria, EdgesGeometry: Geometria, Float32BufferAttribute: Geometria,
    Color: class { multiplyScalar() { return this; } },
    MeshStandardMaterial: class {}, LineBasicMaterial: class {},
    InstancedMesh: Malha, LineSegments: Malha
  };
  function medir(lista) {
    const nos = [];
    D.desenhar(T, lista, { add: no => nos.push(no) });
    const malhas = nos.slice(0, -1);
    return {
      objetos: nos.length,
      triangulos: malhas.reduce((total, m) => total + m.geometry.triangulos * m.count, 0),
      geometrias: new Set(malhas.map(m => m.geometry)).size,
      materiais: new Set(malhas.map(m => m.material)).size
    };
  }
  const lista = dobradicas(portas(), { abertas: true })[0];
  const uma = medir(lista.slice(0, 1));
  const tres = medir(lista);
  assert.ok(uma.triangulos <= 2600, JSON.stringify(uma));
  assert.ok(uma.objetos <= 16, JSON.stringify(uma));
  assert.ok(uma.geometrias < uma.objetos - 1);
  assert.ok(uma.materiais < uma.objetos - 1);
  assert.deepEqual(tres, { ...uma, triangulos: 3 * uma.triangulos });
});

test('quantidade cresce com o tamanho da porta; as das pontas a 100 mm das bordas', () => {
  assert.deepEqual([600, 900, 1200, 1600, 1900, 2400].map(D.quantidade), [2, 2, 3, 3, 4, 5]);
  assert.deepEqual(D.posicoes(5, 1195), [105, 600, 1095]);
  assert.deepEqual(D.posicoes(0, 200), [50, 150]);
});

test('cada porta leva as suas no lado em que abre, presas na face interna da lateral', () => {
  const [a, b] = dobradicas(portas());
  assert.equal(a.length, 3);
  assert.equal(b.length, 3);
  assert.deepEqual([a[0].tipo, a[0].face, a[0].normal], ['reta', 18, [1, 0, 0]]);
  assert.deepEqual([b[0].face, b[0].normal], [782, [-1, 0, 0]]);
});

test('o braço de cada tipo: reta quase plano, curva com joelho, super-curva com o maior', () => {
  const altura = tipo => maiorN(dobradicas(portas(tipo))[0][0]);
  const [r, c, s] = ['reta', 'curva', 'superCurva'].map(altura);
  assert.ok(r < c && c < s, `${r} < ${c} < ${s}`);
  assert.equal(dobradicas(portas('curva'))[0][0].tipo, 'curva');
  assert.equal(dobradicas(portas('superCurva'))[0][0].tipo, 'superCurva');
});

test('porta aberta: o caneco gira com a porta e o braço continua ligado a ele', () => {
  const m = portas();
  const fechada = dobradicas(m)[0][0], aberta = dobradicas(m, { abertas: true })[0][0];
  assert.equal(fechada.rotacao, null);
  assert.equal(aberta.rotacao.eixo, 'y');
  const elo = d => d.fixas.find(p => p.parte === 'elo');
  assert.deepEqual(elo(aberta).de, elo(fechada).de);
  assert.notDeepEqual(elo(aberta).ate, elo(fechada).ate);
});

test('basculante tem dobradiça no topo; gaveta não tem', () => {
  const [bas] = dobradicas(com(novo(), 'basculante', 1));
  assert.deepEqual(bas[0].normal, [0, -1, 0]);
  assert.equal(bas[0].face, 1182);
  assert.equal(dobradicas(com(novo(), 'gaveta', 1)).length, 0);
});

test('as dobradiças não viram peças: nenhuma caixa nova na cena', () => {
  const m = portas(), caixas = C.caixasDaCena(m, {});
  assert.equal(caixas.filter(c => c.id === m.frentes[0].id).length, 5);
});
