const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const Movel = require('../calculo/movel');
const Frentes = require('../calculo/movel_frentes');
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
  const lateral = { id: 2, tipo: 'lateral', x0: 10, x1: 28, y0: 0, y1: 100, z0: 9, z1: 100 };
  assert.deepEqual(encontros({}, [fundo, lateral]), [{
    chave: '1|2|z', a: 1, b: 2, eixo: 'z', forma: 'T', padrao: 'sobreposto',
    tiposPossiveis: ['a', 'b', 'canal', 'sobreposto']
  }]);
});

test('resolver sem encaixes preserva caixa, blocos e erros da versão anterior', () => {
  const caixote = novo();
  const comDivisoria = Movel.inserir(caixote, 'divisoria', 400, 600).movel;
  const casos = [
    ['caixote', caixote, '25ea81e7664745035e2797d7e73731e734e1e638a19baa3f7c42a89678c9dcfc'],
    ['tamponado', novo('tamponado'), '7585efb06aa82b240db86a4d075f1bd186fe964e762b52a1443f8dac975bdc11'],
    ['vazio', novo('vazio'), 'b2c1358370d10f647b695ed7986802701b72689441918ae537b1b0ff395e262f'],
    ['tampo por cima', Movel.junta(caixote, 'tampo', 'porCima'), '76abb6b30abd802c13376c8bd4e282fdbd5cdd21cfa5f4493dbdb5a953417ea0'],
    ['prateleira com divisória', Movel.inserir(comDivisoria, 'prateleira', 200, 600).movel, '499c4696f42ad047783cbcab38736135ccfdee97857ac80a68a749fa0c66cb73'],
    ['rodapé', { ...caixote, rodape: { altura: 100, recuo: 50 } }, 'd44214ffaafea35d7dfe63af2560b0fd5e79c39faef8d13e745d108c47adddfb']
  ];
  for (const [nome, movel, esperado] of casos) {
    const resolvido = JSON.stringify(Movel.resolver(movel));
    assert.equal(createHash('sha256').update(resolvido).digest('hex'), esperado, nome);
  }
});

test('tampo passa pelas duas laterais sem mudar o contorno do caixote', () => {
  const inicial = Object.freeze(novo());
  const esq = Movel.encaixar(inicial, '1|3|x', { tipo: 'b' });
  assert.equal(esq.ok, true, esq.erro);
  const dir = Movel.encaixar(esq.movel, '2|3|x', { tipo: 'b' });
  assert.equal(dir.ok, true, dir.erro);
  const { caixa, blocos } = Movel.resolver(dir.movel);
  const [lateralEsq, lateralDir, tampo] = blocos;
  assert.deepEqual(caixa, Movel.resolver(inicial).caixa);
  assert.deepEqual([dir.movel.altura, dir.movel.largura, dir.movel.profundidade], [1200, 800, 450]);
  assert.deepEqual([tampo.x0, tampo.x1, tampo.y1], [0, 800, 1200]);
  assert.equal(lateralEsq.y1 - lateralEsq.y0, 1182);
  assert.equal(lateralDir.y1 - lateralDir.y0, 1182);
  assert.equal(Movel.resolver(esq.movel).blocos[1].y1, 1200);
});

test('folga de 2 mm separa tampo e lateral e o encontro mantém a chave original', () => {
  const chave = '1|3|x';
  const editado = Movel.encaixar(novo(), chave, { tipo: 'b', folga: 2 });
  assert.equal(editado.ok, true, editado.erro);
  const [lateral, , tampo] = Movel.resolver(editado.movel).blocos;
  assert.equal(tampo.y0 - lateral.y1, 2);
  assert.deepEqual(Movel.encontros(editado.movel).find(e => e.chave === chave).atual,
    { tipo: 'b', folga: 2, canal: 8 });
});

test('voltar ao padrão retira a exceção e recupera a geometria anterior', () => {
  const inicial = novo();
  const chave = '1|3|x';
  const editado = Movel.encaixar(inicial, chave, { tipo: 'b' });
  assert.equal(editado.ok, true, editado.erro);
  const restaurado = Movel.encaixar(editado.movel, chave, { tipo: 'a' });
  assert.equal(restaurado.ok, true, restaurado.erro);
  assert.deepEqual(restaurado.movel.encaixes, []);
  assert.deepEqual(Movel.resolver(restaurado.movel), Movel.resolver(inicial));
});

test('chave inexistente é ignorada pelo resolver e recusada na edição', () => {
  const inicial = novo();
  const semPar = { ...inicial, encaixes: [{ chave: '1|99|x', tipo: 'b', folga: 0, canal: 8 }] };
  assert.deepEqual(Movel.resolver(semPar), Movel.resolver(inicial));
  assert.deepEqual(Movel.encaixar(semPar, '1|99|x', { tipo: 'b' }),
    { ok: false, erro: 'Este encaixe não existe mais.' });
  const editado = Movel.encaixar(semPar, '1|3|x', { tipo: 'b' });
  assert.equal(editado.ok, true, editado.erro);
  assert.deepEqual(editado.movel.encaixes.map(e => e.chave), ['1|3|x']);
});

test('apagar a peça retira apenas os encaixes que deixaram de existir', () => {
  const primeiro = Movel.encaixar(novo(), '1|3|x', { tipo: 'b' });
  assert.equal(primeiro.ok, true, primeiro.erro);
  const segundo = Movel.encaixar(primeiro.movel, '2|4|x', { tipo: 'b' });
  assert.equal(segundo.ok, true, segundo.erro);
  const apagado = Movel.apagar(segundo.movel, 3);
  assert.deepEqual(apagado.encaixes.map(e => e.chave), ['2|4|x']);
});

test('duplicar a lateral direita recusa a sobreposição que desativa o encaixe do tampo', () => {
  const encaixado = Movel.encaixar(novo(), '2|3|x', { tipo: 'b' });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const entrada = encaixado.movel;
  const antes = structuredClone(entrada);
  const blocosAntes = Movel.resolver(entrada).blocos;
  const tampo = blocosAntes.find(b => b.id === 3);
  assert.equal(tampo.x1 - tampo.x0, 782);

  const resultado = Movel.duplicar(entrada, 2);
  assert.equal(resultado.erro, 'O encaixe faria a peça nº 3 ficar sobre a peça nº 6.');
  assert.equal(resultado.id, undefined);
  assert.deepEqual(resultado.movel, antes);
  assert.deepEqual(Movel.resolver(resultado.movel).blocos, blocosAntes);
  assert.deepEqual(entrada, antes);
});

test('historico desfaz a troca de encaixe em um passo', () => {
  const inicial = novo();
  const historico = Movel.historico(inicial);
  const editado = Movel.encaixar(historico.atual(), '1|3|x', { tipo: 'b' });
  assert.equal(editado.ok, true, editado.erro);
  historico.aplicar(editado.movel);
  assert.equal(historico.podeDesfazer(), true);
  assert.deepEqual(historico.desfazer(), inicial);
  assert.equal(historico.podeDesfazer(), false);
});

test('encaixe que cria sobreposição com uma terceira chapa é recusado sem gravar', () => {
  const movel = novo();
  movel.pecas[0].recuoFrente = 20;
  Object.assign(movel.pecas[4], {
    pos: { de: 'inicio', mm: 430 },
    ini: { mm: 0 }, fim: { mm: 18 },
    ini2: { mm: 1182 }, fim2: { mm: 18 }
  });
  assert.deepEqual(Movel.encaixar(movel, '1|3|x', { tipo: 'b' }),
    { ok: false, erro: 'O encaixe faria a peça nº 3 ficar sobre a peça nº 5.' });
  assert.equal(movel.encaixes, undefined);
});

test('redimensionar recusa largura incompatível com as duas folgas salvas do tampo', () => {
  const esquerda = Movel.encaixar(novo(), '1|3|x', { tipo: 'a', folga: 50 });
  assert.equal(esquerda.ok, true, esquerda.erro);
  const direita = Movel.encaixar(esquerda.movel, '2|3|x', { tipo: 'a', folga: 50 });
  assert.equal(direita.ok, true, direita.erro);

  const antes = structuredClone(direita.movel);
  const medidas = { altura: 1200, largura: 100, profundidade: 450 };
  assert.deepEqual(Movel.redimensionar(direita.movel, medidas),
    { ok: false, erro: 'O encaixe deixaria a peça nº 3 sem medida.' });
  assert.deepEqual(direita.movel, antes);

  const valido = Movel.redimensionar(direita.movel, { ...medidas, largura: 200 });
  assert.equal(valido.ok, true, valido.erro);
  const [lateralEsq, lateralDir, tampo] = Movel.resolver(valido.movel).blocos;
  assert.equal(tampo.x0 - lateralEsq.x1, 50);
  assert.equal(lateralDir.x0 - tampo.x1, 50);
});

test('descarta o encaixe quando uma folga de outro par elimina a área de contato', () => {
  const { resolverEncontros } = require('../calculo/movel_encaixes');
  const blocos = [
    { id: 1, tipo: 'lateral', x0: 0, x1: 18, y0: 0, y1: 100, z0: 0, z1: 100 },
    { id: 2, tipo: 'tampo', x0: 18, x1: 100, y0: 82, y1: 100, z0: 0, z1: 100 },
    { id: 3, tipo: 'tampo', x0: 0, x1: 18, y0: 100, y1: 118, z0: 0, z1: 100 }
  ];
  const movel = { encaixes: [
    { chave: '1|2|x', tipo: 'a', folga: 2 },
    { chave: '1|3|y', tipo: 'b', folga: 30 }
  ] };
  const resultado = resolverEncontros(movel, blocos);
  assert.equal(resultado.erro, undefined);
  assert.ok(!resultado.lista.some(e => e.chave === '1|2|x'));
  assert.deepEqual(resultado.blocos, [{ ...blocos[0], y1: 70 }, blocos[1], blocos[2]]);
});

test('editar largura do tampo aplica a medida final com o encaixe à esquerda', () => {
  const encaixado = Movel.encaixar(novo(), '1|3|x', { tipo: 'b' });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const editado = Movel.editar(encaixado.movel, 3, 'largura', 800);
  assert.equal(editado.ok, true, editado.erro);
  const tampo = Movel.resolver(editado.movel).blocos.find(b => b.id === 3);
  assert.equal(tampo.x1 - tampo.x0, 800);
  const lateralDireita = Movel.resolver(editado.movel).blocos.find(b => b.id === 2);
  assert.equal(tampo.x1, lateralDireita.x0);
  assert.equal(editado.movel.largura, lateralDireita.x1);
  assert.deepEqual(editado.movel.encaixes, encaixado.movel.encaixes);
});

test('redimensionar com tampo fixo preserva o encaixe direito e sua folga', () => {
  const fixo = Movel.editar(novo(), 3, 'largura', 764);
  assert.equal(fixo.ok, true, fixo.erro);
  const chave = '2|3|x';
  const encaixado = Movel.encaixar(fixo.movel, chave, { tipo: 'b', folga: 10 });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const antes = structuredClone(encaixado.movel);
  const medidas = { altura: 1200, largura: 1000, profundidade: 450 };
  const padrao = Movel.redimensionar(fixo.movel, medidas);
  assert.equal(padrao.ok, true, padrao.erro);
  assert.ok(Movel.encontros(padrao.movel).some(e => e.chave === chave));

  const resultado = Movel.redimensionar(encaixado.movel, medidas);
  assert.deepEqual(encaixado.movel, antes);
  assert.equal(resultado.ok, true, resultado.erro);
  assert.equal(resultado.movel.largura, 1000);
  assert.deepEqual(resultado.movel.encaixes, antes.encaixes);
  const [, lateral, tampo] = Movel.resolver(resultado.movel).blocos;
  assert.equal(tampo.x1, lateral.x1);
  assert.equal(tampo.y0 - lateral.y1, 10);
});

test('o encontro entre tampo e tamponamento recusa folga que impede o tampo de cobrir a lateral', () => {
  const chave = '3|tamp-esquerdo|x';
  const movel = novo('tamponado');
  assert.ok(!Movel.encontros(movel).some(e => e.chave === chave));
  const tampoPassa = Movel.encaixar(movel, '1|3|x', { tipo: 'b' });
  assert.equal(tampoPassa.ok, true, tampoPassa.erro);
  const encontro = Movel.encontros(tampoPassa.movel).find(e => e.chave === chave);
  assert.ok(encontro);

  const antes = structuredClone(tampoPassa.movel);
  const editado = Movel.encaixar(tampoPassa.movel, chave, { tipo: encontro.padrao, folga: 2 });
  assert.equal(editado.ok, false);
  assert.match(editado.erro, /face externa/);
  assert.deepEqual(tampoPassa.movel, antes);
  assert.equal(Movel.resolver(tampoPassa.movel).blocos.find(b => b.id === 3).x0, 18);

  const restaurado = Movel.encaixar(tampoPassa.movel, '1|3|x', { tipo: 'a' });
  assert.equal(restaurado.ok, true, restaurado.erro);
  assert.deepEqual(restaurado.movel.encaixes, []);
});

test('recusa folga entre lateral e tamponamento quando ela reduziria a espessura da lateral', () => {
  const movel = novo('tamponado');
  const chave = '1|tamp-esquerdo|x';
  const antes = Movel.resolver(movel).blocos;
  assert.equal(antes[0].x1 - antes[0].x0, 18);
  const resultado = Movel.encaixar(movel, chave, { tipo: 'b', folga: 2 });
  assert.equal(resultado.ok, false);
  assert.match(resultado.erro, /folga.*espessura/i);
  assert.deepEqual(Movel.resolver(movel).blocos, antes);
  assert.equal(movel.encaixes, undefined);
});

test('redimensionar descarta o encaixe do rodapé quando a profundidade elimina o contato', () => {
  const movel = { ...novo(), rodape: { altura: 100, recuo: 50 } };
  const chave = '1|rodape|y';
  const salvo = Movel.encaixar(movel, chave, { tipo: 'b', folga: 2 });
  assert.equal(salvo.ok, true, salvo.erro);
  const menor = Movel.redimensionar(salvo.movel, { ...movel, profundidade: 50 });
  assert.equal(menor.ok, true, menor.erro);
  assert.deepEqual(menor.movel.encaixes, []);
  const restaurado = Movel.redimensionar(menor.movel, movel);
  assert.equal(restaurado.ok, true, restaurado.erro);
  assert.equal(Movel.encontros(restaurado.movel).find(e => e.chave === chave).atual.folga, 0);
  assert.equal(salvo.movel.encaixes[0].folga, 2);
});

test('prateleira atravessa a divisória, que continua uma peça ao selecionar e apagar', () => {
  const divisoria = Movel.inserir(novo(), 'divisoria', 400, 600);
  const prateleira = Movel.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encontro = Movel.encontros(prateleira.movel).find(e => e.a === divisoria.id && e.b === prateleira.id);
  const editado = Movel.encaixar(prateleira.movel, encontro.chave, { tipo: 'b', folga: 2 });
  assert.equal(editado.ok, true, editado.erro);
  const blocos = Movel.resolver(editado.movel).blocos;
  const partes = blocos.filter(b => b.id === divisoria.id);
  const chapa = blocos.find(b => b.id === prateleira.id);
  assert.equal(partes.length, 2);
  assert.deepEqual(partes.map(b => b.parte), [1, 2]);
  assert.equal(chapa.y0 - partes[0].y1, 2);
  assert.equal(partes[1].y0 - chapa.y1, 2);
  assert.equal(chapa.x1, partes[0].x1);
  assert.equal(chapa.x1, partes[1].x1);
  for (const b of partes) {
    assert.equal(Movel.vaoEm(editado.movel, 200, (b.y0 + b.y1) / 2).dir, divisoria.id);
  }
  const copia = Movel.copiarArrastando(editado.movel, divisoria.id, false, 600, 900, 0, true);
  assert.equal(copia.ids.length, 1);
  const copiada = Movel.resolver(copia.movel).blocos.filter(b => b.id === copia.id);
  assert.deepEqual(copiada.map(b => [b.y0, b.y1, b.parte]), [[18, 1182, undefined]]);
  const movida = Movel.mover(editado.movel, divisoria.id, 450, 900, 0, true);
  assert.deepEqual(Movel.resolver(movida.movel).blocos.filter(b => b.id === divisoria.id)
    .map(b => [b.x0, b.y0, b.y1]), partes.map(b => [b.x0 + 50, b.y0, b.y1]));
  const apagado = Movel.apagar(editado.movel, prateleira.id);
  assert.deepEqual(apagado.encaixes, []);
  assert.deepEqual(Movel.resolver(apagado).blocos.filter(b => b.id === divisoria.id),
    Movel.resolver(divisoria.movel).blocos.filter(b => b.id === divisoria.id));
});

test('mover para além da altura da divisória dividida para antes de criar sobreposição elástica', () => {
  const divisoria = Movel.inserir(novo(), 'divisoria', 400, 600);
  const prateleira = Movel.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encontro = Movel.encontros(prateleira.movel).find(e => e.a === divisoria.id && e.b === prateleira.id);
  const encaixado = Movel.encaixar(prateleira.movel, encontro.chave, { tipo: 'b', folga: 2 });
  const altura = Movel.editar(encaixado.movel, divisoria.id, 'altura', 1000);
  const alta = Movel.inserir(altura.movel, 'prateleira', 600, 1050);
  assert.equal(alta.ok, true, alta.erro);

  const movida = Movel.mover(alta.movel, divisoria.id, 600, 1034.5, 0, true);
  const blocos = Movel.resolver(movida.movel).blocos;
  const partes = blocos.filter(b => b.id === divisoria.id);
  const obstaculo = blocos.find(b => b.id === alta.id);
  assert.equal(obstaculo.y0, 1041);
  assert.deepEqual(partes.map(b => [b.y0, b.y1]), [[18, 589], [611, 1018]]);
  assert.ok(partes[0].x0 > 391 && partes[0].x0 < 591, 'avança até a última posição válida');
});

test('editar a altura lógica da divisória encurta a parte superior e preserva o encaixe', () => {
  const divisoria = Movel.inserir(novo(), 'divisoria', 400, 600);
  const prateleira = Movel.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encontro = Movel.encontros(prateleira.movel).find(e => e.a === divisoria.id && e.b === prateleira.id);
  const encaixado = Movel.encaixar(prateleira.movel, encontro.chave, { tipo: 'b', folga: 2 });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const partes = m => Movel.resolver(m).blocos.filter(b => b.id === divisoria.id);
  const antes = structuredClone(encaixado.movel);
  const altura = Movel.editar(encaixado.movel, divisoria.id, 'altura', 1163);
  assert.equal(altura.ok, true, altura.erro);
  assert.deepEqual(partes(altura.movel).map(b => [b.y0, b.y1]), [[18, 589], [611, 1181]]);
  assert.deepEqual(altura.movel.encaixes, antes.encaixes);
  assert.deepEqual(encaixado.movel, antes);

  const profundidade = Movel.editar(altura.movel, divisoria.id, 'profundidade', 440);
  assert.equal(profundidade.ok, true, profundidade.erro);
  assert.deepEqual(partes(profundidade.movel).map(b => b.z1 - b.z0), [440, 440]);
  const posicao = Movel.editar(profundidade.movel, divisoria.id, 'posicao', 420);
  assert.equal(posicao.ok, true, posicao.erro);
  assert.deepEqual(partes(posicao.movel).map(b => b.x0), [420, 420]);
});

test('editar a largura lógica da prateleira mantém as partes separadas pela divisória', () => {
  const prateleira = Movel.inserir(novo(), 'prateleira', 200, 600);
  const divisoria = Movel.inserir(prateleira.movel, 'divisoria', 400, 900);
  const encontro = Movel.encontros(divisoria.movel).find(e => e.a === prateleira.id && e.b === divisoria.id);
  const encaixado = Movel.encaixar(divisoria.movel, encontro.chave, { tipo: 'b', folga: 2 });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const editado = Movel.editar(encaixado.movel, prateleira.id, 'largura', 763);
  assert.equal(editado.ok, true, editado.erro);
  assert.deepEqual(Movel.resolver(editado.movel).blocos.filter(b => b.id === prateleira.id)
    .map(b => [b.x0, b.x1]), [[18, 389], [411, 781]]);
  assert.deepEqual(editado.movel.encaixes, encaixado.movel.encaixes);
});

test('copiar todas agrupa prateleiras do mesmo vão lógico mesmo com a matriz em partes', () => {
  const baixa = Movel.inserir(novo(), 'prateleira', 200, 300);
  const alta = Movel.inserir(baixa.movel, 'prateleira', 200, 600);
  const superior = Movel.inserir(alta.movel, 'divisoria', 400, 900);
  const cruzada = Movel.inserir(superior.movel, 'divisoria', 250, 750);
  const encaixado = Movel.encaixar(cruzada.movel, chaveDe(alta.id, cruzada.id, 'y'), { tipo: 'b', folga: 2 });
  assert.equal(encaixado.ok, true, encaixado.erro);
  assert.equal(Movel.resolver(encaixado.movel).blocos.filter(b => b.id === alta.id).length, 2);
  const copia = Movel.copiarArrastando(encaixado.movel, alta.id, true, 200, 500, 0, true);
  assert.equal(copia.ids.length, 2);
  const blocos = Movel.resolver(copia.movel).blocos;
  assert.deepEqual(copia.ids.map(id => {
    const b = blocos.find(q => q.id === id);
    return (b.y0 + b.y1) / 2;
  }), [500, 200]);
});

test('faces de um vão usam o limite externo da peça referenciada em partes', () => {
  const movel = novo(), r = Movel.resolver(movel);
  const divisoria = { id: 6, x0: 391, x1: 409 };
  r.blocos.push({ ...divisoria, parte: 1 }, { ...divisoria, parte: 2, x1: 411 });
  const faces = Frentes.faces(movel, r, { esq: 6, dir: 'caixa', baixo: 'caixa', cima: 'caixa' });
  assert.deepEqual(faces.esq, { ref: 6, mm: 411 });
});

test('inserir junto à parte superior e apagar a divisória respeita a peça inteira', () => {
  const divisoria = Movel.inserir(novo(), 'divisoria', 400, 600);
  const prateleira = Movel.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encontro = Movel.encontros(prateleira.movel).find(e => e.a === divisoria.id && e.b === prateleira.id);
  const encaixado = Movel.encaixar(prateleira.movel, encontro.chave, { tipo: 'b', folga: 2 });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const inserida = Movel.inserir(encaixado.movel, 'divisoria', 400, 900);
  assert.equal(inserida.ok, true, inserida.erro);
  const blocos = Movel.resolver(inserida.movel).blocos;
  const vizinha = blocos.find(b => b.id === inserida.id);
  const superior = blocos.find(b => b.id === divisoria.id && b.parte === 2);
  assert.deepEqual([vizinha.x1, vizinha.y0, vizinha.y1], [superior.x0, 609, 1182]);

  const frente = Frentes.adicionar(encaixado.movel, 'porta', 200, 900);
  assert.equal(frente.ok, true, frente.erro);
  assert.equal(frente.movel.frentes[0].vao.dir, divisoria.id);
  const apagada = Movel.apagar(frente.movel, divisoria.id);
  assert.equal(apagada.erro, undefined);
  assert.equal(apagada.frentes[0].vao.dir, 2);
  assert.equal(apagada.pecas.find(p => p.id === prateleira.id).fim.ref, 2);
  assert.deepEqual(apagada.encaixes, []);
});

test('a cota lateral da divisória dividida considera vizinhas de qualquer parte', () => {
  const divisoria = Movel.inserir(novo(), 'divisoria', 400, 600);
  const prateleira = Movel.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encontro = Movel.encontros(prateleira.movel).find(e => e.a === divisoria.id && e.b === prateleira.id);
  const encaixado = Movel.encaixar(prateleira.movel, encontro.chave, { tipo: 'b', folga: 2 });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const vizinha = Movel.inserir(encaixado.movel, 'divisoria', 200, 900);
  assert.equal(vizinha.ok, true, vizinha.erro);
  const blocos = Movel.resolver(vizinha.movel).blocos;
  const limite = blocos.find(b => b.id === vizinha.id).x1;
  for (const parte of blocos.filter(b => b.id === divisoria.id)) {
    assert.equal(Movel.folgas(vizinha.movel, parte).limite0, limite);
  }
  const afastada = Movel.afastar(vizinha.movel, divisoria.id, 'antes', 10);
  assert.equal(afastada.ok, true, afastada.erro);
  assert.deepEqual(Movel.resolver(afastada.movel).blocos.filter(b => b.id === divisoria.id)
    .map(b => b.x0), [limite + 10, limite + 10]);
});

test('copiar divisória dividida sobre a prateleira passante impede o cruzamento', () => {
  const divisoria = Movel.inserir(novo(), 'divisoria', 400, 600);
  const prateleira = Movel.inserir(divisoria.movel, 'prateleira', 200, 600);
  const encaixado = Movel.encaixar(prateleira.movel, chaveDe(divisoria.id, prateleira.id, 'x'), { tipo: 'b', folga: 2 });
  assert.equal(encaixado.ok, true, encaixado.erro);
  const antes = structuredClone(encaixado.movel);
  const copia = Movel.copiarArrastando(encaixado.movel, divisoria.id, false, 300, 600, 10, false);
  assert.equal(copia.id, null);
  assert.deepEqual(copia.movel, antes);
  assert.deepEqual(encaixado.movel, antes);
});

test('editar prateleira elástica recusa sobreposição com outra elástica', () => {
  const baixa = Movel.inserir(novo(), 'prateleira', 200, 300);
  const alta = Movel.inserir(baixa.movel, 'prateleira', 200, 600);
  assert.match(Movel.editar(alta.movel, alta.id, 'posicao', 291).erro, /ficaria sobre/);
});

test('duplicar prateleira elástica recusa destino ocupado por outra elástica', () => {
  const baixa = Movel.inserir(novo(), 'prateleira', 200, 300);
  const alta = Movel.inserir(baixa.movel, 'prateleira', 200, 400);
  const copia = Movel.duplicar(alta.movel, baixa.id);
  assert.match(copia.erro, /ficaria sobre/);
  assert.deepEqual(copia.movel, alta.movel);
});

test('apagar divisória recusa a expansão de duas prateleiras para o mesmo espaço', () => {
  const divisoria = Movel.inserir(novo(), 'divisoria', 400, 600);
  const esquerda = Movel.inserir(divisoria.movel, 'prateleira', 200, 600);
  const direita = Movel.inserir(esquerda.movel, 'prateleira', 600, 600);
  const apagado = Movel.apagar(direita.movel, divisoria.id);
  assert.match(apagado.erro, /ficaria sobre/);
  assert.deepEqual(apagado.pecas, direita.movel.pecas);
});

test('junta por cima recusa tampo que avançaria sobre um fundo', () => {
  const movel = novo();
  Object.assign(movel.pecas[4], {
    pos: { de: 'inicio', mm: 430 },
    ini: { mm: 0 }, fim: { mm: 18 },
    ini2: { mm: 1182 }, fim2: { mm: 18 }
  });
  movel.pecas[0].recuoFrente = 20;
  const resultado = Movel.junta(movel, 'tampo', 'porCima');
  assert.match(resultado.erro, /ficaria sobre/);
  assert.deepEqual(resultado.pecas, movel.pecas);
});

test('redimensionar recusa altura que sobreporia duas prateleiras elásticas', () => {
  const baixa = Movel.inserir(novo(), 'prateleira', 200, 300);
  const alta = Movel.inserir(baixa.movel, 'prateleira', 200, 330);
  const resultado = Movel.redimensionar(alta.movel, { ...alta.movel, altura: 600 });
  assert.match(resultado.erro, /ficaria sobre/);
});

test('ajustar ao contorno recusa nova sobreposição ao encolher a caixa', () => {
  const movel = novo();
  const divisoria = Movel.inserir(movel, 'divisoria', 709, 600);
  const prateleira = Movel.inserir(divisoria.movel, 'prateleira', 300, 600);
  const modelo = prateleira.movel;
  const chapa = id => modelo.pecas.find(p => p.id === id);
  modelo.pecas = modelo.pecas.filter(p => [1, 2, divisoria.id, prateleira.id].includes(p.id));
  chapa(2).pos = { de: 'inicio', mm: 600 };
  chapa(divisoria.id).pos = { de: 'fim', mm: 0 };
  Object.assign(chapa(prateleira.id), { fim: { mm: 532 } });
  const resultado = Movel.ajustarAoContorno(modelo);
  assert.match(resultado.erro, /ficaria sobre/);
});

test('validar sem callback recusa sobreposição nova entre prateleiras', () => {
  const { validar } = require('../calculo/movel_encaixes');
  const blocos = [
    { id: 1, tipo: 'divisoria', x0: 10, x1: 28, y0: 0, y1: 100, z0: 0, z1: 100 },
    { id: 2, tipo: 'prateleira', x0: 0, x1: 10, y0: 40, y1: 58, z0: 0, z1: 150 },
    { id: 3, tipo: 'prateleira', x0: 20, x1: 60, y0: 40, y1: 58, z0: 110, z1: 150 }
  ];
  const movel = { encaixes: [{ chave: '1|2|x', tipo: 'b', folga: 2 }] };
  assert.deepEqual(validar(movel, blocos), {
    blocos, erro: 'O encaixe faria a peça nº 2 ficar sobre a peça nº 3.'
  });
});

test('canal de 8 mm aumenta fundo de 9 mm na ponta e mantém lateral de 18 mm', () => {
  const inicial = novo();
  const antes = Movel.resolver(inicial).blocos;
  const chave = '1|5|x';
  const resultado = Movel.encaixar(inicial, chave, { tipo: 'canal' });
  assert.equal(resultado.ok, true, resultado.erro);
  const depois = Movel.resolver(resultado.movel).blocos;
  assert.deepEqual(depois[0], antes[0]);
  assert.deepEqual(depois[4], { ...antes[4], x0: antes[4].x0 - 8 });
  assert.deepEqual(Movel.encontros(resultado.movel).find(e => e.chave === chave).atual,
    { tipo: 'canal', folga: 0, canal: 8 });
  const raso = Movel.encaixar(resultado.movel, chave, { tipo: 'canal', canal: 5, folga: 2 });
  assert.equal(raso.ok, true, raso.erro);
  assert.equal(Movel.resolver(raso.movel).blocos[4].x0, antes[4].x0 - 3);
});

test('canal de 18 mm é recusado numa lateral de 18 mm', () => {
  assert.deepEqual(Movel.encaixar(novo(), '1|5|x', { tipo: 'canal', canal: 18 }),
    { ok: false, erro: 'Canal mais fundo que a chapa.' });
});

test('canal no fundo da prateleira preserva uma parede no eixo da profundidade', () => {
  const inserida = Movel.inserir(novo(), 'prateleira', 200, 600);
  assert.equal(inserida.ok, true, inserida.erro);
  const rasa = Movel.editar(inserida.movel, inserida.id, 'profundidade', 3);
  assert.equal(rasa.ok, true, rasa.erro);
  const chave = '5|6|z';
  for (const canal of [8, 3]) {
    const resultado = Movel.encaixar(rasa.movel, chave, { tipo: 'canal', canal });
    assert.equal(resultado.ok, false, `canal de ${canal} mm`);
    assert.equal(resultado.erro, 'Canal mais fundo que a chapa.');
  }

  const resultado = Movel.encaixar(rasa.movel, chave, { tipo: 'canal', canal: 2 });
  assert.equal(resultado.ok, true, resultado.erro);
  const blocos = Movel.resolver(resultado.movel).blocos;
  assert.equal(blocos.find(b => b.id === 5).z1, 11);
  assert.equal(blocos.find(b => b.id === inserida.id).z1, 12);
});

test('canal no fundo da prateleira respeita os 18 mm de espessura da chapa', () => {
  const inserida = Movel.inserir(novo(), 'prateleira', 200, 600);
  assert.equal(inserida.ok, true, inserida.erro);
  const chave = '5|6|z';
  const antes = Movel.resolver(inserida.movel).blocos;
  const resultado = Movel.encaixar(inserida.movel, chave, { tipo: 'canal', canal: 17 });
  assert.equal(resultado.ok, true, resultado.erro);
  const depois = Movel.resolver(resultado.movel).blocos;
  assert.equal(antes.find(b => b.id === 5).z1, 9);
  assert.equal(depois.find(b => b.id === 5).z1, 26);
  assert.deepEqual(depois.find(b => b.id === inserida.id), antes.find(b => b.id === inserida.id));

  for (const canal of [100, 18]) {
    assert.deepEqual(Movel.encaixar(inserida.movel, chave, { tipo: 'canal', canal }),
      { ok: false, erro: 'Canal mais fundo que a chapa.' }, `canal de ${canal} mm`);
  }
});

test('canal de 8 mm recusa folga que impede a entrada do fundo', () => {
  for (const folga of [20, 8]) {
    assert.deepEqual(Movel.encaixar(novo(), '1|5|x', { tipo: 'canal', canal: 8, folga }),
      { ok: false, erro: 'A folga não pode ser maior que o canal.' });
  }
});

test('canais na lateral e no tampo acompanham a geometria final do fundo', () => {
  const inicial = novo();
  const antes = Movel.resolver(inicial).blocos;
  const lateral = Movel.encaixar(inicial, '1|5|x', { tipo: 'canal' });
  assert.equal(lateral.ok, true, lateral.erro);
  const tampo = Movel.encaixar(lateral.movel, '3|5|y', { tipo: 'canal' });
  assert.equal(tampo.ok, true, tampo.erro);
  assert.deepEqual(Movel.resolver(tampo.movel).blocos, [
    ...antes.slice(0, 4), { ...antes[4], x0: antes[4].x0 - 8, y1: antes[4].y1 + 8 }
  ]);
});

test('sobreposto traz o fundo recuado para trás e desfazer restaura o recuo', () => {
  const recuado = Movel.editar(novo(), 5, 'posicao', 20);
  assert.equal(recuado.ok, true, recuado.erro);
  const antes = Movel.resolver(recuado.movel).blocos;
  assert.deepEqual([antes[4].z0, antes[4].z1], [20, 29]);
  const historico = Movel.historico(recuado.movel);
  const resultado = Movel.encaixar(historico.atual(), '1|5|x', { tipo: 'sobreposto' });
  assert.equal(resultado.ok, true, resultado.erro);
  historico.aplicar(resultado.movel);
  const depois = Movel.resolver(historico.atual()).blocos;
  assert.deepEqual(depois[4], { ...antes[4], x0: antes[0].x0, z0: 0, z1: 9 });
  assert.deepEqual(depois[0], { ...antes[0], z0: 9 });
  assert.equal(depois[0].z1 - depois[0].z0, 441);
  assert.deepEqual(Movel.resolver(historico.desfazer()).blocos, antes);
});

test('folga no sobreposto da prateleira mantém o recuo do fundo', () => {
  const recuado = Movel.editar(novo(), 5, 'posicao', 20);
  assert.equal(recuado.ok, true, recuado.erro);
  const prateleira = Movel.inserir(recuado.movel, 'prateleira', 200, 600);
  assert.equal(prateleira.ok, true, prateleira.erro);
  const antes = Movel.resolver(prateleira.movel).blocos;
  const fundo = antes.find(b => b.id === 5);
  const chapa = antes.find(b => b.id === prateleira.id);
  assert.deepEqual([fundo.z0, fundo.z1], [20, 29]);
  assert.equal(chapa.z1 - chapa.z0, 401);

  const chave = chaveDe(5, prateleira.id, 'z');
  const encontro = Movel.encontros(prateleira.movel).find(e => e.chave === chave);
  assert.equal(encontro.atual.tipo, 'sobreposto');
  const resultado = Movel.encaixar(prateleira.movel, chave, { ...encontro.atual, folga: 1 });
  assert.equal(resultado.ok, true, resultado.erro);
  const depois = Movel.resolver(resultado.movel).blocos;
  assert.deepEqual(depois.find(b => b.id === 5), fundo);
  assert.deepEqual(depois.find(b => b.id === prateleira.id), { ...chapa, z0: fundo.z1 + 1 });
  assert.equal(chapa.z1 - (fundo.z1 + 1), 400);
});

test('fundo sobreposto cobre a lateral e reduz a profundidade dela em 9 mm', () => {
  const inicial = novo();
  const antes = Movel.resolver(inicial).blocos;
  const resultado = Movel.encaixar(inicial, '1|5|x', { tipo: 'sobreposto' });
  assert.equal(resultado.ok, true, resultado.erro);
  const depois = Movel.resolver(resultado.movel).blocos;
  assert.deepEqual(depois[0], { ...antes[0], z0: antes[0].z0 + 9 });
  assert.deepEqual(depois[4], { ...antes[4], x0: antes[0].x0 });
});

test('rodapé de 100 mm entre as laterais deixa as laterais com 1300 mm', () => {
  let movel = { ...novo(), rodape: { altura: 100, recuo: 50 } };
  for (const chave of ['1|rodape|y', '2|rodape|y']) {
    const resultado = Movel.encaixar(movel, chave, { tipo: 'a' });
    assert.equal(resultado.ok, true, resultado.erro);
    movel = resultado.movel;
  }
  const { blocos } = Movel.resolver(movel);
  for (const lateral of blocos.slice(0, 2)) {
    assert.deepEqual([lateral.y0, lateral.y1], [-100, 1200]);
  }
  const rodape = blocos.find(b => b.id === 'rodape');
  assert.deepEqual([rodape.x0, rodape.x1], [18, 782]);
  assert.equal(movel.altura, 1200);
});

test('tamponamento superior pode passar pelo lateral usando os ids sintéticos', () => {
  const inicial = novo('tamponado');
  const chave = 'tamp-cima|tamp-esquerdo|x';
  const resultado = Movel.encaixar(inicial, chave, { tipo: 'a' });
  assert.equal(resultado.ok, true, resultado.erro);
  const { blocos } = Movel.resolver(resultado.movel);
  assert.equal(blocos.find(b => b.id === 'tamp-cima').x0, 0);
  assert.equal(blocos.find(b => b.id === 'tamp-esquerdo').y1, 1182);
});

test('meia-esquadria de 18 mm leva ambos os tamponamentos ao canto externo', () => {
  const inicial = novo('tamponado');
  const chave = 'tamp-cima|tamp-esquerdo|x';
  const antes = Movel.resolver(inicial);
  const resultado = Movel.encaixar(inicial, chave, { tipo: '45' });
  assert.equal(resultado.ok, true, resultado.erro);
  const depois = Movel.resolver(resultado.movel);
  const contorno = ({ blocos }) => ['x', 'y', 'z'].flatMap(eixo => [
    Math.min(...blocos.map(b => b[eixo + '0'])), Math.max(...blocos.map(b => b[eixo + '1']))
  ]);
  assert.deepEqual(contorno(depois), contorno(antes));
  assert.deepEqual(depois.blocos, antes.blocos.map(b => {
    if (b.id === 'tamp-cima') return { ...b, x0: 0, cortes: { x0: '45' } };
    if (b.id === 'tamp-esquerdo') return { ...b, cortes: { y1: '45' } };
    return b;
  }));
  assert.equal(Movel.encontros(resultado.movel).find(e => e.chave === chave).atual.tipo, '45');
  assert.equal(inicial.encaixes, undefined);
  const direita = Movel.encaixar(resultado.movel, 'tamp-cima|tamp-direito|x', { tipo: '45' });
  assert.equal(direita.ok, true, direita.erro);
  assert.deepEqual(Movel.resolver(direita.movel).blocos.find(b => b.id === 'tamp-cima').cortes,
    { x0: '45', x1: '45' });
  const historico = Movel.historico(inicial);
  historico.aplicar(resultado.movel);
  assert.deepEqual(Movel.resolver(historico.desfazer()), antes);
});

test('meia-esquadria recusa folga informada, inclusive em um canto já editado', () => {
  const inicial = novo('tamponado');
  const chave = 'tamp-cima|tamp-esquerdo|x';
  const erro = { ok: false, erro: 'Meia-esquadria não leva folga.' };
  assert.deepEqual(Movel.encaixar(inicial, chave, { tipo: '45', folga: 2 }), erro);
  const canto = Movel.encaixar(inicial, chave, { tipo: '45' });
  assert.equal(canto.ok, true, canto.erro);
  assert.deepEqual(Movel.encaixar(canto.movel, chave, { tipo: '45', folga: 2 }), erro);
});

test('trocar para meia-esquadria exige zerar a folga já gravada', () => {
  const inicial = novo('tamponado');
  const chave = 'tamp-cima|tamp-esquerdo|x';
  const comFolga = Movel.encaixar(inicial, chave, { tipo: 'b', folga: 2 });
  assert.equal(comFolga.ok, true, comFolga.erro);
  assert.deepEqual(Movel.encaixar(comFolga.movel, chave, { tipo: '45' }),
    { ok: false, erro: 'Meia-esquadria não leva folga.' });
  assert.equal(Movel.encaixar(comFolga.movel, chave, { tipo: '45', folga: 0 }).ok, true);
});

test('validação recusa meia-esquadria com folga já gravada e preserva os blocos originais', () => {
  const { validar } = require('../calculo/movel_encaixes');
  const inicial = novo('tamponado');
  const blocos = Movel.resolver(inicial).blocos;
  const movel = { ...inicial, encaixes: [{ chave: 'tamp-cima|tamp-esquerdo|x', tipo: '45', folga: 2 }] };
  assert.deepEqual(validar(movel, blocos), { blocos, erro: 'Meia-esquadria não leva folga.' });
  assert.deepEqual(Movel.resolver(movel).blocos, blocos);
});

test('meia-esquadria recusa canto de 18 e 15 mm e encontro em T', () => {
  const erro = { ok: false, erro: 'Meia-esquadria só em canto, com as duas chapas da mesma espessura.' };
  const inicial = novo('tamponado');
  inicial.tamponado.cima.espessura = 15;
  assert.deepEqual(Movel.encaixar(inicial, 'tamp-cima|tamp-esquerdo|x', { tipo: '45' }), erro);

  const prateleira = Movel.inserir(novo(), 'prateleira', 200, 600);
  const encontro = Movel.encontros(prateleira.movel).find(e => e.a === 1 && e.b === prateleira.id);
  assert.equal(encontro.forma, 'T');
  assert.deepEqual(Movel.encaixar(prateleira.movel, encontro.chave, { tipo: '45' }), erro);
});

test('meia-esquadria marca apenas a parte da divisória que encontra o fundo', () => {
  const { resolverEncontros } = require('../calculo/movel_encaixes');
  const originais = [
    { id: 1, tipo: 'divisoria', x0: 10, x1: 28, y0: 0, y1: 100, z0: 0, z1: 100 },
    { id: 2, tipo: 'prateleira', x0: 0, x1: 10, y0: 40, y1: 58, z0: 18, z1: 100 },
    { id: 3, tipo: 'fundo', x0: 28, x1: 100, y0: 60, y1: 100, z0: 0, z1: 18 }
  ];
  const { blocos, erro } = resolverEncontros({ encaixes: [
    { chave: '1|2|x', tipo: 'b', folga: 0 },
    { chave: '1|3|x', tipo: '45', folga: 0 }
  ] }, originais);
  assert.equal(erro, undefined);
  assert.deepEqual(blocos.filter(b => b.id === 1).map(b => [b.y0, b.y1, b.cortes]), [
    [0, 40, undefined],
    [58, 100, { z0: '45' }]
  ]);
  assert.deepEqual(blocos.find(b => b.id === 3).cortes, { x0: '45' });
});

test('encaixe que perde contato na divisão volta à geometria padrão', () => {
  const { resolverEncontros } = require('../calculo/movel_encaixes');
  const fundo = { id: 3, tipo: 'fundo', x0: 28, x1: 100, y0: 40, y1: 58, z0: 0, z1: 18 };
  const originais = [
    { id: 1, tipo: 'divisoria', x0: 10, x1: 28, y0: 0, y1: 100, z0: 0, z1: 100 },
    { id: 2, tipo: 'prateleira', x0: 0, x1: 10, y0: 40, y1: 58, z0: 18, z1: 100 },
    fundo
  ];
  for (const tipo of ['45', 'b']) {
    const { blocos, lista, erro } = resolverEncontros({ encaixes: [
      { chave: '1|2|x', tipo: 'b', folga: 0 },
      { chave: '1|3|x', tipo, folga: 0 }
    ] }, originais);
    assert.equal(erro, undefined);
    assert.ok(!lista.some(e => e.chave === '1|3|x'), tipo);
    assert.deepEqual(blocos.find(b => b.id === fundo.id), fundo);
    assert.deepEqual(blocos.filter(b => b.id === 1).map(b => [b.y0, b.y1, b.cortes]), [
      [0, 40, undefined], [58, 100, undefined]
    ]);
  }
});

test('fundo e lateral que terminam na mesma borda aceitam meia-esquadria', () => {
  const { resolverEncontros } = require('../calculo/movel_encaixes');
  const fundo = { id: 1, tipo: 'fundo', x0: 0, x1: 100, y0: 0, y1: 100, z0: 0, z1: 18 };
  const lateral = { id: 2, tipo: 'lateral', x0: 0, x1: 18, y0: 0, y1: 100, z0: 18, z1: 200 };
  const chave = '1|2|z';
  const [encontro] = encontros({}, [fundo, lateral]);
  assert.equal(encontro.forma, 'canto');
  assert.equal(encontro.padrao, 'sobreposto');
  assert.ok(encontro.tiposPossiveis.includes('45'));
  const { blocos, erro } = resolverEncontros({ encaixes: [{ chave, tipo: '45', folga: 0 }] }, [fundo, lateral]);
  assert.equal(erro, undefined);
  assert.deepEqual(blocos, [
    { ...fundo, cortes: { x0: '45' } },
    { ...lateral, z0: 0, cortes: { z0: '45' } }
  ]);
});

test('editar o encaixe da prateleira retira a meia-esquadria sem contato do móvel', () => {
  const { movel } = Movel.novo({ altura: 100, largura: 100, profundidade: 100, modelo: 'vazio' });
  const divisoria = Movel.peca(movel, 'divisoria', { pos: { de: 'inicio', mm: 10 } });
  const prateleira = Movel.peca(movel, 'prateleira', {
    pos: { de: 'inicio', mm: 40 }, fim: { ref: divisoria.id }
  });
  const fundo = Movel.peca(movel, 'fundo', {
    espessura: 18, ini: { mm: 10 }, ini2: { mm: 40 }, fim2: { mm: 18 }
  });
  const chave45 = chaveDe(divisoria.id, fundo.id, 'z');
  const canto = Movel.encaixar(movel, chave45, { tipo: '45' });
  assert.equal(canto.ok, true, canto.erro);
  assert.deepEqual(Movel.resolver(canto.movel).blocos.find(b => b.id === fundo.id).cortes, { x0: '45' });

  const chavePrateleira = chaveDe(divisoria.id, prateleira.id, 'x');
  const editado = Movel.encaixar(canto.movel, chavePrateleira, { tipo: 'b' });
  assert.equal(editado.ok, true, editado.erro);
  assert.deepEqual(editado.movel.encaixes.map(e => e.chave), [chavePrateleira]);
  assert.ok(!Movel.encontros(editado.movel).some(e => e.chave === chave45));
  const blocos = Movel.resolver(editado.movel).blocos;
  assert.deepEqual(blocos.find(b => b.id === fundo.id), Movel.resolver(movel).blocos.find(b => b.id === fundo.id));
  assert.deepEqual(blocos.filter(b => b.id === divisoria.id).map(b => [b.y0, b.y1, b.z0, b.cortes]), [
    [0, 40, 18, undefined], [58, 100, 18, undefined]
  ]);
});

test('a trava de meia-esquadria só libera o volume do canto para aquele par', () => {
  const { resolverEncontros, sobreposicaoNova } = require('../calculo/movel_encaixes');
  const inicial = novo('tamponado');
  const originais = Movel.resolver(inicial).blocos;
  const chave = 'tamp-cima|tamp-esquerdo|x';
  const { blocos, volumesPermitidos } = resolverEncontros({
    ...inicial, encaixes: [{ chave, tipo: '45', folga: 0 }]
  }, originais);
  const cima = blocos.find(b => b.id === 'tamp-cima');
  const esquerda = blocos.find(b => b.id === 'tamp-esquerdo');
  assert.deepEqual(volumesPermitidos, [{ chave, volume: { x0: 0, x1: 18, y0: 1182, y1: 1200, z0: 0, z1: 450 } }]);
  assert.equal(sobreposicaoNova(originais, blocos, [], volumesPermitidos), null);
  assert.deepEqual(sobreposicaoNova(originais, [
    { ...esquerda, x1: 19 }, cima
  ], [], volumesPermitidos), { a: esquerda.id, b: cima.id });
  assert.deepEqual(sobreposicaoNova(blocos, [
    { ...esquerda, x1: 19 }, cima
  ], volumesPermitidos, volumesPermitidos), { a: esquerda.id, b: cima.id });
  assert.deepEqual(sobreposicaoNova(originais, [
    esquerda, { ...cima, id: 99 }
  ], [], volumesPermitidos), { a: esquerda.id, b: 99 });
});

test('canal só permite sobreposição dentro do rasgo daquele par', () => {
  const { validar } = require('../calculo/movel_encaixes');
  const blocos = [
    { id: 1, tipo: 'lateral', x0: 0, x1: 18, y0: 0, y1: 100, z0: 0, z1: 100 },
    { id: 2, tipo: 'fundo', x0: 18, x1: 100, y0: 18, y1: 100, z0: 0, z1: 9 },
    { id: 3, tipo: 'base', x0: 18, x1: 100, y0: 0, y1: 18, z0: 0, z1: 100 },
    { id: 4, tipo: 'prateleira', x0: 10, x1: 18, y0: 0, y1: 18, z0: 0, z1: 100 }
  ];
  const movel = { encaixes: [
    { chave: '1|2|x', tipo: 'canal', folga: 0, canal: 8 },
    { chave: '2|3|y', tipo: 'canal', folga: 0, canal: 8 }
  ] };
  assert.deepEqual(validar(movel, blocos), {
    blocos, erro: 'O encaixe faria a peça nº 2 ficar sobre a peça nº 4.'
  });
});

test('folga entre dois fundos sobrepostos preserva as duas chapas de 9 mm', () => {
  const inserido = Movel.inserir(novo(), 'fundo', 400, 600);
  assert.equal(inserido.ok, true, inserido.erro);
  const antes = Movel.resolver(inserido.movel).blocos;
  const original = antes.find(b => b.id === inserido.id);
  assert.deepEqual([original.z0, original.z1], [9, 18]);

  const resultado = Movel.encaixar(inserido.movel, '5|6|z', { tipo: 'sobreposto', folga: 1 });
  assert.equal(resultado.ok, true, resultado.erro);
  const depois = Movel.resolver(resultado.movel).blocos;
  assert.deepEqual(depois, antes.map(b => b.id === inserido.id ? { ...b, z0: 10, z1: 19 } : b));

  const terceiro = Movel.inserir(inserido.movel, 'fundo', 400, 600);
  assert.equal(terceiro.ok, true, terceiro.erro);
  assert.deepEqual(Movel.encaixar(terceiro.movel, '5|6|z', { tipo: 'sobreposto', folga: 1 }),
    { ok: false, erro: 'O encaixe faria a peça nº 6 ficar sobre a peça nº 7.' });
});

test('sobrepostos na prateleira e na lateral acompanham o fundo em qualquer ordem', () => {
  const recuado = Movel.editar(novo(), 5, 'posicao', 20);
  assert.equal(recuado.ok, true, recuado.erro);
  const prateleira = Movel.inserir(recuado.movel, 'prateleira', 200, 600);
  assert.equal(prateleira.ok, true, prateleira.erro);
  const escolhas = [
    ['5|6|z', { tipo: 'sobreposto', folga: 1 }],
    ['1|5|x', { tipo: 'sobreposto' }]
  ];

  const blocos = [escolhas, escolhas.slice().reverse()].map(ordem => {
    const movel = ordem.reduce((atual, [chave, escolha]) => {
      const resultado = Movel.encaixar(atual, chave, escolha);
      assert.equal(resultado.ok, true, resultado.erro);
      return resultado.movel;
    }, prateleira.movel);
    assert.equal(movel.encaixes.length, escolhas.length);
    return Movel.resolver(movel).blocos;
  });
  assert.deepEqual(blocos[0], blocos[1]);
  assert.deepEqual(blocos[0].filter(b => [1, 5, 6].includes(b.id)).map(b => [b.id, b.z0, b.z1]),
    [[1, 9, 450], [5, 0, 9], [6, 10, 430]]);
});
