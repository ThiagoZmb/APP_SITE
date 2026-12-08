const test = require('node:test');
const assert = require('node:assert/strict');
const Movel = require('../calculo/movel');
const { encontros, chaveDe } = require('../calculo/movel_encaixes');

function novo(modelo = 'caixote') {
  return Movel.novo({ altura: 1200, largura: 800, profundidade: 450, modelo }).movel;
}

function detectar(movel) {
  return encontros(movel, Movel.resolver(movel).blocos);
}

test('caixote tem os oito encontros atuais e as laterais passam pelo tampo e pela base', () => {
  const lista = detectar(novo());
  assert.equal(lista.length, 8);
  assert.deepEqual(lista.map(e => e.chave).sort(), [
    '1|3|x', '1|4|x', '1|5|x', '2|3|x', '2|4|x', '2|5|x', '3|5|y', '4|5|y'
  ]);
  for (const e of lista.filter(e => e.b !== 5)) {
    assert.equal(e.padrao, 'a');
    assert.equal(e.forma, 'canto');
    assert.deepEqual(e.tiposPossiveis, ['a', 'b', '45']);
  }
  for (const e of lista.filter(e => e.b === 5)) {
    assert.equal(e.padrao, 'a');
    assert.ok(e.tiposPossiveis.includes('canal'));
    assert.ok(e.tiposPossiveis.includes('sobreposto'));
  }
});

test('tampo por cima passa pelas duas laterais', () => {
  const lista = detectar(Movel.junta(novo(), 'tampo', 'porCima'));
  const cantos = lista.filter(e => e.b === 3);
  assert.deepEqual(cantos.map(e => e.chave).sort(), ['1|3|y', '2|3|y']);
  assert.ok(cantos.every(e => e.padrao === 'b' && e.forma === 'canto'));
});

test('prateleira entre divisória e lateral forma dois encontros em T', () => {
  const divisoria = Movel.inserir(novo(), 'divisoria', 400, 600);
  assert.ok(divisoria.ok);
  const prateleira = Movel.inserir(divisoria.movel, 'prateleira', 200, 600);
  assert.ok(prateleira.ok);
  const pontas = detectar(prateleira.movel).filter(e => e.b === prateleira.id && e.eixo === 'x');
  assert.equal(pontas.length, 2);
  assert.deepEqual(pontas.map(e => e.a).sort(), [1, divisoria.id]);
  for (const e of pontas) {
    assert.equal(e.forma, 'T');
    assert.equal(e.padrao, 'a');
    assert.deepEqual(e.tiposPossiveis, ['a', 'b']);
  }
});

test('os quatro tamponamentos encostam entre si e na casca', () => {
  const lista = detectar(novo('tamponado'));
  const entreTamponamentos = lista.filter(e => String(e.a).startsWith('tamp-') && String(e.b).startsWith('tamp-'));
  assert.deepEqual(entreTamponamentos.map(e => e.chave).sort(), [
    'tamp-baixo|tamp-direito|x', 'tamp-baixo|tamp-esquerdo|x',
    'tamp-cima|tamp-direito|x', 'tamp-cima|tamp-esquerdo|x'
  ]);
  assert.ok(entreTamponamentos.every(e => e.forma === 'canto' && e.padrao === 'b'));
  const comCasca = lista.filter(e => typeof e.a === 'number' && String(e.b).startsWith('tamp-'));
  assert.deepEqual(comCasca.map(e => e.chave).sort(), [
    '1|tamp-baixo|y', '1|tamp-cima|y', '1|tamp-esquerdo|x',
    '2|tamp-baixo|y', '2|tamp-cima|y', '2|tamp-direito|x',
    '3|tamp-cima|y', '4|tamp-baixo|y'
  ]);
});

test('tamponamento superior passa em profundidade pelo tampo montado por cima', () => {
  const movel = Movel.junta(novo('tamponado'), 'tampo', 'porCima');
  const encontro = detectar(movel).find(e => e.chave === '3|tamp-cima|y');
  assert.equal(encontro?.padrao, 'b');
});

test('contato entre faces paralelas favorece A no empate de extremidades', () => {
  const a = { id: 1, tipo: 'base', x0: 0, x1: 100, y0: 0, y1: 18, z0: 0, z1: 100 };
  const b = { id: 2, tipo: 'tampo', x0: 10, x1: 100, y0: 18, y1: 36, z0: 0, z1: 120 };
  assert.equal(encontros({}, [a, b])[0]?.padrao, 'a');
});

test('rodapé encosta nas duas laterais e na base', () => {
  const lista = detectar({ ...novo(), rodape: { altura: 100, recuo: 50 } });
  assert.deepEqual(lista.filter(e => e.b === 'rodape').map(e => e.chave).sort(), [
    '1|rodape|y', '2|rodape|y', '4|rodape|y'
  ]);
});

test('rodapé passa pela base com ou sem recuo', () => {
  const movel = novo();
  for (const recuo of [0, 50]) {
    const lista = detectar({ ...movel, rodape: { altura: 100, recuo } });
    const encontro = lista.find(e => e.chave === '4|rodape|y');
    assert.equal(encontro?.padrao, 'b', `recuo de ${recuo} mm`);
  }
});

test('chaves e pares ordenam ids como texto, independentemente da ordem dos blocos', () => {
  assert.equal(chaveDe(2, 10, 'x'), '10|2|x');
  assert.equal(chaveDe('tamp-cima', 2, 'y'), '2|tamp-cima|y');
  const blocos = [
    { id: 2, tipo: 'lateral', x0: 0, x1: 18, y0: 0, y1: 100, z0: 0, z1: 100 },
    { id: 10, tipo: 'tampo', x0: 18, x1: 100, y0: 82, y1: 100, z0: 0, z1: 100 }
  ];
  const lista = encontros({}, blocos);
  assert.deepEqual(lista, encontros({}, blocos.slice().reverse()));
  assert.deepEqual([lista[0].a, lista[0].b, lista[0].chave, lista[0].padrao], [10, 2, '10|2|x', 'b']);
});

test('só aceita contato com área positiva e zero ou a folga gravada para o par e eixo', () => {
  const lateral = Object.freeze({ id: 1, tipo: 'lateral', x0: 0, x1: 18, y0: 0, y1: 100, z0: 0, z1: 100 });
  const tampo = Object.freeze({ id: 2, tipo: 'tampo', x0: 21, x1: 100, y0: 82, y1: 100, z0: 0, z1: 100 });
  const blocos = Object.freeze([lateral, tampo]);
  const encaixe = Object.freeze({ chave: '1|2|x', folga: 3 });
  const movel = Object.freeze({ encaixes: Object.freeze([encaixe]) });
  assert.equal(encontros(movel, blocos).length, 1);
  assert.deepEqual(encontros({}, blocos), []);
  assert.deepEqual(encontros({ encaixes: [{ ...encaixe, chave: '1|2|y' }] }, blocos), []);
  assert.equal(encontros(movel, [lateral, { ...tampo, x0: 18 }]).length, 1);
  assert.deepEqual(encontros(movel, [lateral, { ...tampo, y0: 100, y1: 118 }]), []);
  assert.deepEqual(encontros(movel, [lateral, { ...tampo, x0: 17 }]), []);
  assert.deepEqual(encontros(movel, [lateral, { ...tampo, tipo: 'porta' }]), []);
});

test('contato pela face larga do fundo oferece canal e sobreposto', () => {
  const fundo = { id: 1, tipo: 'fundo', x0: 0, x1: 100, y0: 0, y1: 100, z0: 0, z1: 9 };
  const lateral = { id: 2, tipo: 'lateral', x0: 0, x1: 18, y0: 0, y1: 100, z0: 9, z1: 100 };
  assert.deepEqual(encontros({}, [fundo, lateral]), [{
    chave: '1|2|z', a: 1, b: 2, eixo: 'z', forma: 'face', padrao: 'sobreposto',
    tiposPossiveis: ['a', 'b', 'canal', 'sobreposto']
  }]);
});
