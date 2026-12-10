const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('órbita, pan e zoom preservam as malhas e compartilham o próximo frame', async () => {
  const frames = new Map(), renders = [];
  let id = 0, caixasConstruidas = 0;
  let geometriasDescartadas = 0, materiaisDescartados = 0, lotesDescartados = 0;
  const eventos = new Map();
  const doc = {
    createElement: () => ({
      style: {}, appendChild() {}, addEventListener() {}, remove() {},
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} })
    })
  };
  const tela = {
    style: {}, ownerDocument: doc,
    addEventListener: (tipo, fn) => eventos.set(tipo, fn), remove() {}
  };
  class Vetor {
    constructor(x, y, z) { this.set(x, y, z); }
    set(x, y, z) { Object.assign(this, { x, y, z }); }
  }
  class No {
    constructor() {
      this.children = [];
      this.position = new Vetor();
      this.rotation = {};
      this.userData = {};
    }
    add(...nos) { this.children.push(...nos); }
    remove(no) { this.children.splice(this.children.indexOf(no), 1); }
    traverse(fn) { fn(this); this.children.forEach(no => no.traverse(fn)); }
    updateMatrixWorld() {}
  }
  class Camera extends No {
    lookAt() {}
    updateProjectionMatrix() {}
  }
  class Recurso { dispose() {} }
  const T = {
    Scene: No, Group: No, AmbientLight: No, HemisphereLight: No, DirectionalLight: No, Vector3: Vetor,
    OrthographicCamera: class extends Camera { isOrthographicCamera = true; },
    PerspectiveCamera: class extends Camera {
      isPerspectiveCamera = true;
      setViewOffset(w, h, x, y) { this.offset = [x, y]; }
    },
    BoxGeometry: class extends Recurso { constructor() { super(); caixasConstruidas++; } },
    PlaneGeometry: Recurso, EdgesGeometry: Recurso, CanvasTexture: Recurso, Color: Recurso,
    MeshStandardMaterial: Recurso, MeshBasicMaterial: Recurso, LineBasicMaterial: Recurso,
    LineSegments: class extends No { constructor(geometry, material) { super(); Object.assign(this, { geometry, material }); } },
    WebGLRenderer: class {
      domElement = tela;
      setPixelRatio() {}
      setSize() {}
      dispose() {}
      render(cena, camera) {
        renders.push({ grupo: cena.children.at(-1), pos: { ...camera.position }, offset: camera.offset, zoom: camera.zoom });
      }
    }
  };
  T.Mesh = T.LineSegments;
  const navegador = {
    Desenho3D: { carregarThree: async () => T },
    Dobradica3D: {
      desenhar(T, lista, grupo) {
        const geom = { dispose: () => geometriasDescartadas++ };
        const mat = { dispose: () => materiaisDescartados++ };
        for (const dobradica of lista) {
          const lote = new T.Mesh(geom, mat);
          lote.isInstancedMesh = true;
          lote.dispose = () => lotesDescartados++;
          grupo.add(lote);
        }
      }
    },
    MovelAberturas: require('../calculo/movel_aberturas'),
    Gestos3D: { ...require('../js/gestos3d'), ligarCursor: () => null },
    requestAnimationFrame: fn => { frames.set(++id, fn); return id; },
    cancelAnimationFrame: id => frames.delete(id)
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/montador3d'), 'utf8'), navegador);
  const cena = navegador.Montador3D.criar({
    ownerDocument: doc, appendChild() {},
    getBoundingClientRect: () => ({ width: 800, height: 600 })
  }, {});
  function frame() {
    assert.equal(frames.size, 1);
    const [[id, fn]] = frames;
    frames.delete(id);
    fn();
  }
  function gesto(shiftKey) {
    const e = { button: 1, pointerId: 1, pointerType: 'mouse', shiftKey, clientX: 0, clientY: 0, target: tela, preventDefault() {} };
    eventos.get('pointerdown')(e);
    eventos.get('pointermove')({ ...e, clientX: 20, clientY: 10 });
    eventos.get('pointermove')({ ...e, clientX: 40, clientY: 20 });
    eventos.get('pointerup')({ ...e, type: 'pointerup' });
  }
  await cena.pronto;
  cena.desenhar([{ id: 1, x: 50, y: 50, z: 10, w: 100, h: 100, d: 20, dobradicas: [{}, {}] }], []);
  cena.vista('livre');
  frame();
  gesto(false);
  gesto(true);
  cena.zoom(1);
  cena.zoom(1);
  assert.equal(renders.length, 1);
  assert.equal(caixasConstruidas, 1);
  assert.equal(geometriasDescartadas, 0);
  frame();
  assert.equal(renders[1].grupo, renders[0].grupo);
  assert.notDeepEqual(renders[1].pos, renders[0].pos);
  assert.notDeepEqual(renders[1].offset, renders[0].offset);
  assert.ok(renders[1].zoom > renders[0].zoom);
  cena.zoom(0);
  cena.destruir();
  assert.equal(frames.size, 0);
  assert.deepEqual([geometriasDescartadas, materiaisDescartados, lotesDescartados], [1, 1, 2]);
});
