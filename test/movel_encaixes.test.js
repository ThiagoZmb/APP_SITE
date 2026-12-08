const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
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

test('recusa encaixes quando uma folga elimina a área de contato de outro encontro salvo', () => {
  const { validar } = require('../calculo/movel_encaixes');
  const blocos = [
    { id: 1, tipo: 'lateral', x0: 0, x1: 18, y0: 0, y1: 100, z0: 0, z1: 100 },
    { id: 2, tipo: 'tampo', x0: 18, x1: 100, y0: 82, y1: 100, z0: 0, z1: 100 },
    { id: 3, tipo: 'tampo', x0: 0, x1: 18, y0: 100, y1: 118, z0: 0, z1: 100 }
  ];
  const movel = { encaixes: [
    { chave: '1|2|x', tipo: 'a', folga: 2 },
    { chave: '1|3|y', tipo: 'b', folga: 30 }
  ] };
  assert.deepEqual(validar(movel, blocos), {
    blocos, erro: 'O encaixe entre as peças nº 1 e nº 2 perderia o contato entre as faces.'
  });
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

test('o encontro entre tampo e tamponamento revelado por outro encaixe aceita folga', () => {
  const chave = '3|tamp-esquerdo|x';
  const movel = novo('tamponado');
  assert.ok(!Movel.encontros(movel).some(e => e.chave === chave));
  const tampoPassa = Movel.encaixar(movel, '1|3|x', { tipo: 'b' });
  assert.equal(tampoPassa.ok, true, tampoPassa.erro);
  const encontro = Movel.encontros(tampoPassa.movel).find(e => e.chave === chave);
  assert.ok(encontro);

  const editado = Movel.encaixar(tampoPassa.movel, chave, { tipo: encontro.padrao, folga: 2 });
  assert.equal(editado.ok, true, editado.erro);
  const blocos = Movel.resolver(editado.movel).blocos;
  const tampo = blocos.find(b => b.id === 3);
  const lateral = blocos.find(b => b.id === 'tamp-esquerdo');
  assert.equal(tampo.x0 - lateral.x1, 2);
  assert.equal(Movel.encontros(editado.movel).find(e => e.chave === chave).atual.folga, 2);
  assert.equal(Movel.encontros(editado.movel).filter(e => e.a === 1 && e.b === 3).length, 1);

  const restaurado = Movel.encaixar(editado.movel, '1|3|x', { tipo: 'a' });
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
