// Mover e apagar móveis na aba 3D (só enquanto o 3D está aberto): contas do motor, histórico e ligações na tela.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Motor = require('../calculo/ambiente_motor.js');
const I = require('../js/apresentacao_importados.js');
const R = require('../js/apresentacao_realismo.js');
const { exemplo } = require('./apoio/ambienteExemplo.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const OPCOES = { tipo: 'divisoria', vao: { altura: 2400, largura: 1800 } };
function ambiente() {
  const a = exemplo();
  a.moveis = [{ id: 'c1', tipo: 'cadeira', tamanho: 'unica', x: 0, y: 0, z: 1500, giro: 0 },
    { id: 'c2', tipo: 'cadeira', tamanho: 'unica', x: 1500, y: 0, z: 1500, giro: 0 }];
  return a;
}
const montar = deslocados => Motor.montar(ambiente(), { ...OPCOES, deslocados });
const movel = (m, id) => m.moveis.find(x => x.id === id);
const peca = (m, id) => m.pecas.find(p => p.movelId === id);

test('o deslocamento leva o móvel inteiro, só ele', () => {
  const antes = montar(), depois = montar({ c1: { dx: 300, dz: 200 } });
  assert.deepEqual([movel(depois, 'c1').x, movel(depois, 'c1').z], [movel(antes, 'c1').x + 300, movel(antes, 'c1').z + 200]);
  assert.deepEqual([peca(depois, 'c1').x, peca(depois, 'c1').z, peca(depois, 'c1').y], [peca(antes, 'c1').x + 300, peca(antes, 'c1').z + 200, peca(antes, 'c1').y]);
  assert.deepEqual(peca(depois, 'c2'), peca(antes, 'c2'));
});

test('arrastar para na parede e continua deslizando no outro sentido', () => {
  const m = montar(), c2 = movel(m, 'c2');
  const r = Motor.arrastar(m, ['c2'], 5000, 300);
  assert.ok(c2.x + r.dx + c2.w / 2 <= 2500 + 20, `atravessou a parede lateral: ${r.dx}`);
  assert.ok(c2.x + r.dx + c2.w / 2 >= 2500 - 30, `parou longe da parede: ${r.dx}`);
  assert.equal(r.dz, 300);
  assert.equal(movel(montar({ c2: r }), 'c2').coube, true);
});

test('arrastar não entra na passagem da porta nem salta a parede da divisória', () => {
  const m = montar();
  const r = Motor.arrastar(m, ['c1'], 0, -4000);
  const c1 = movel(m, 'c1');
  assert.ok(c1.z + r.dz - c1.d / 2 >= 600 - 20, `entrou na passagem: ${r.dz}`);
  assert.equal(movel(montar({ c1: r }), 'c1').visivel, true);
  const r2 = Motor.arrastar(m, ['c2'], 0, -4000);
  assert.ok(movel(m, 'c2').z + r2.dz - c1.d / 2 >= 60 - 20, `atravessou a divisória: ${r2.dz}`);
});

test('vários selecionados andam juntos e param quando o primeiro encosta', () => {
  const m = montar(), r = Motor.arrastar(m, ['c1', 'c2'], 5000, 0);
  const c2 = movel(m, 'c2');
  assert.ok(c2.x + r.dx + c2.w / 2 <= 2520);
  assert.ok(r.dx > 500);
});

test('móvel que o item novo não comporta no lugar mexido volta ao lugar do arquivo, sem sumir', () => {
  const m = Motor.montar(ambiente(), { ...OPCOES, deslocados: { c1: { dx: 0, dz: -1500 } } }); // no meio da passagem
  assert.equal(movel(m, 'c1').visivel, true);
  assert.equal(movel(m, 'c1').z, movel(montar(), 'c1').z);
});

test('histórico: mover e apagar entram, desfazer volta um passo, original limpa tudo', () => {
  let e = { deslocados: {}, ocultos: [] };
  const h = I.historico();
  h.guardar(e); e = I.deslocar(e, ['c1'], 100, 50);
  h.guardar(e); e = I.deslocar(e, ['c1', 'c2'], 10, -10);
  assert.deepEqual(e.deslocados, { c1: { dx: 110, dz: 40 }, c2: { dx: 10, dz: -10 } });
  h.guardar(e); e = I.apagar(e, ['c2']);
  h.guardar(e); e = I.apagar(e, ['c2', 'c1']);
  assert.deepEqual(e.ocultos, ['c2', 'c1']);
  e = h.desfazer(); assert.deepEqual(e.ocultos, ['c2']);
  e = h.desfazer(); assert.deepEqual(e.ocultos, []);
  assert.equal(h.vazio(), false);
  h.limpar(); assert.equal(h.vazio(), true); assert.equal(h.desfazer(), null);
  assert.equal(I.mudou({ deslocados: {}, ocultos: [] }), false);
  assert.equal(I.mudou({ deslocados: {}, ocultos: ['a'] }), true);
  assert.equal(I.mudou({ deslocados: { a: { dx: 1, dz: 0 } }, ocultos: [] }), true);
});

test('a sombra de contato sabe de que móvel é, para andar junto', () => {
  assert.equal(R.sombras([{ movelId: 'c1', x: 0, y: 200, z: 0, w: 100, h: 400, d: 100 }])[0].movelId, 'c1');
});

test('a tela: arrastar o selecionado, Delete, Ctrl+Z e os botões; nada é gravado', () => {
  const js = ler('js/apresentacao3d.js');
  for (const t of ['AmbienteMotor', 'Motor.arrastar(', 'Importados.deslocar(', 'Importados.apagar(', 'historico.desfazer()', "'Delete'", "'Backspace'", "'KeyZ'", "'Apagar'", "'Desfazer'", "'Voltar ao original'", 'sombraDe', 'intersectPlane']) assert.ok(js.includes(t), t);
  assert.ok(ler('js/apresentacao_cena.js').includes('deslocados'));
});
