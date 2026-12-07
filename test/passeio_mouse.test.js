// Passear em primeira pessoa: a câmera acompanha o mouse (mouse preso, como num jogo).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../js/apresentacao_importados.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const parado = { x: 0, z: 0, az: 0, el: 0 }; // olhando para -z: a direita é +x

test('mouse para a direita vira para a direita; para cima olha para cima', () => {
  const direita = I.mira(I.olharComMouse(parado, 100, 0));
  assert.ok(direita.alvo.x > 0, `virou para o lado errado: ${direita.alvo.x}`);
  assert.ok(I.mira(I.olharComMouse(parado, -100, 0)).alvo.x < 0);
  assert.ok(I.mira(I.olharComMouse(parado, 0, -100)).alvo.y > I.mira(parado).alvo.y);
  assert.ok(I.mira(I.olharComMouse(parado, 0, 100)).alvo.y < I.mira(parado).alvo.y);
});

test('a inclinação tem limite e um salto absurdo do navegador é ignorado', () => {
  let p = parado;
  for (let i = 0; i < 20; i++) p = I.olharComMouse(p, 0, -200);
  assert.equal(p.el, 60);
  assert.deepEqual(I.olharComMouse(parado, 2000, 0), parado);
  assert.deepEqual(I.olharComMouse(parado, 0, -900), parado);
  assert.deepEqual(I.olharComMouse(parado, undefined, undefined), parado);
});

test('a tela prende o mouse no Passear, solta ao sair e mira pelo centro', () => {
  const js = ler('js/apresentacao3d.js');
  for (const t of ['requestPointerLock', 'exitPointerLock', 'pointerlockchange', 'pointerLockElement', 'movementX', 'Importados.olharComMouse(', 'ap3d-mira']) assert.ok(js.includes(t), t);
  assert.ok(ler('css/apresentacao3d.css').includes('.ap3d-mira'));
});
