// Biblioteca de móveis: o que pode ser guardado (calculo/movel_salvo.js, puro).
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../calculo/movel.js');
const F = require('../calculo/movel_frentes.js');
const S = require('../calculo/movel_salvo.js');
const Encaixes = require('../calculo/movel_encaixes.js');

const movel = () => F.adicionar(M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'caixote' }).movel, 'porta', 400, 600).movel;

test('biblioteca valida e preserva a quantidade manual sem acrescentar a automática', () => {
  const m = movel(), f = m.frentes[0];
  m.ferragemBasculante = { tipo: 'curva', t: 8 };
  f.qtdDobradicas = 6;
  const salvo = S.validarMovel(m);
  assert.equal(salvo.ok, true);
  assert.equal(salvo.movel.frentes[0].qtdDobradicas, 6);
  assert.deepEqual(salvo.movel.ferragemBasculante, m.ferragemBasculante);
  const copia = M.duplicar(salvo.movel, f.id);
  assert.equal(copia.movel.frentes.at(-1).qtdDobradicas, 6);
  assert.equal(M.restaurar(M.serializar(salvo.movel)).movel.frentes[0].qtdDobradicas, 6);
  f.qtdDobradicas = 3;
  assert.equal(S.validarMovel(m).movel.frentes[0].qtdDobradicas, undefined);
  for (const v of [1, 11, 2.5, '5', null]) {
    f.qtdDobradicas = v;
    assert.equal(S.validarMovel(m).ok, false, String(v));
  }
});

test('nome: aparado, obrigatório, até 80 caracteres', () => {
  assert.deepEqual(S.validarNome('  Balcão  '), { ok: true, nome: 'Balcão' });
  for (const v of ['', '   ', null, 5, 'x'.repeat(81)]) assert.equal(S.validarNome(v).ok, false, String(v));
});

test('móvel válido passa igual; chaves desconhecidas, vínculo da tela e dinheiro são descartados', () => {
  const m = movel();
  m.cores = { interior: '#aabbcc', ruim: 'url(x)' };
  m.rodape = { altura: 100, recuo: 50, valor: 1 };
  const sujo = { ...m, vinculo: 'abc', valor: 999, pecas: m.pecas.map(p => ({ ...p, preco: 3 })) };
  const r = S.validarMovel(sujo);
  assert.equal(r.ok, true, JSON.stringify(r.erros));
  assert.deepEqual(r.movel.cores, { interior: '#aabbcc' });
  assert.deepEqual(r.movel.rodape, { altura: 100, recuo: 50 });
  assert.equal(r.movel.vinculo, undefined);
  assert.doesNotMatch(JSON.stringify(r.movel), /valor|preco|url/);
  assert.deepEqual(r.movel.pecas, m.pecas);
  assert.deepEqual(r.movel.frentes, m.frentes);
  assert.deepEqual(F.medir(r.movel), F.medir(m));
  assert.equal(S.texto(sujo), S.texto(r.movel));
});

test('móvel inválido, grande demais ou com ids repetidos é recusado', () => {
  const com = fn => { const m = movel(); fn(m); return m; };
  const casos = [null, 'x', [], {}, com(m => { m.altura = 0; }), com(m => { m.pecas = 'x'; }), com(m => { m.versao = 2; }),
    com(m => { m.pecas[0].tipo = 'nave'; }), com(m => { m.pecas[1].id = m.pecas[0].id; }), com(m => { m.proximoId = 1; }),
    com(m => { m.pecas[0].pos.mm = 1e12; }), com(m => { m.pecas[0].pos.de = '<b>'; }),
    com(m => { for (let i = 0; i < S.LIMITES.pecas; i++) M.peca(m, 'prateleira', {}); }),
    com(m => { m.lixo = 'x'.repeat(S.LIMITES.bytes); })];
  casos.forEach((c, i) => { const r = S.validarMovel(c); assert.equal(r.ok, false, 'caso ' + i); assert.ok(r.erros.length); });
});

test('resumo, texto das medidas (altura antes da largura) e busca sem acento', () => {
  assert.deepEqual(S.resumo(movel()), { altura: 1200, largura: 800, profundidade: 450, qtdPecas: 5, qtdFrentes: 1 });
  assert.equal(S.textoMedidas(movel()), 'Altura 1200 × Largura 800 × Profundidade 450 mm');
  const lista = [{ nome: 'Balcão da pia' }, { nome: 'Closet' }];
  assert.deepEqual(S.filtrar(lista, 'balcao'), [lista[0]]);
  assert.deepEqual(S.filtrar(lista, ''), lista);
});

test('móvel antigo mantém o mesmo JSON e a versão 1 na biblioteca', () => {
  const original = movel();
  const salvo = S.validarMovel(original);
  assert.equal(salvo.ok, true);
  assert.equal(JSON.stringify(salvo.movel), JSON.stringify(original));
});

test('biblioteca guarda só os campos válidos das exceções de encaixe', () => {
  const original = movel();
  const encontro = M.encontros(original).find(e => e.tiposPossiveis.includes('45'));
  const registro = { chave: encontro.chave, tipo: '45', folga: 0, canal: 8 };
  const canal = { chave: '1|5|x', tipo: 'canal', folga: 0, canal: 8 };
  original.encaixes = [
    { ...registro, valor: 300 },
    { ...registro, tipo: 'inválido' },
    { ...registro, chave: 'inválida' },
    { ...registro, folga: 1 },
    { ...registro, tipo: 'a', folga: 51 },
    { ...registro, canal: 0 },
    { ...canal, canal: 18 },
    { ...canal, canal: 1.5 },
    canal,
    null
  ];
  const salvo = S.validarMovel(original);
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  assert.deepEqual(salvo.movel.encaixes, [registro, canal]);
  assert.equal(original.encaixes[0].valor, 300);
});

test('biblioteca guarda só o último registro válido de cada chave antes do limite de 400', () => {
  const original = movel();
  const corte = { chave: '1|3|x', tipo: '45', folga: 0, canal: 8 };
  const substituto = { ...corte, tipo: 'b' };
  const outro = { ...corte, chave: '2|3|x' };
  original.encaixes = [corte, substituto];
  const salvo = S.validarMovel(original);
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  assert.deepEqual(salvo.movel.encaixes, [substituto]);
  assert.deepEqual(M.resolver(salvo.movel), M.resolver({ ...original, encaixes: [substituto] }));

  original.encaixes = [...Array(400).fill(corte), substituto, outro, { ...substituto, tipo: 'inválido' }];
  const repetidos = S.validarMovel(original);
  assert.equal(repetidos.ok, true, JSON.stringify(repetidos.erros));
  assert.deepEqual(repetidos.movel.encaixes, [substituto, outro]);
});

test('rascunho e biblioteca descartam o órfão sem perder o corte superior do tamponamento', () => {
  const original = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'tamponado' }).movel;
  const validos = [
    { chave: 'tamp-cima|tamp-direito|x', tipo: '45', folga: 0, canal: 8 },
    { chave: '2|3|x', tipo: '45', folga: 0, canal: 8 },
    { chave: '3|tamp-direito|x', tipo: 'a', folga: 2, canal: 8 }
  ];
  for (const chave of ['98|99|x', '1|2|x']) {
    original.encaixes = [...validos, { chave, tipo: 'a', folga: 0, canal: 8 }];
    const salvo = S.validarMovel(original);
    assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
    const direto = M.restaurar(JSON.stringify({ versao: 1, movel: original }));
    const rascunho = M.restaurar(M.serializar(original));
    for (const [origem, resultado] of [['biblioteca', salvo], ['JSON direto', direto], ['rascunho', rascunho]]) {
      const tampo = M.resolver(resultado.movel).blocos.find(b => b.id === 'tamp-cima');
      assert.equal(tampo.cortes?.x1, '45', origem + ' / ' + chave);
      assert.deepEqual(resultado.movel.encaixes, validos, origem + ' / ' + chave);
    }
  }
});

test('rascunho e biblioteca preservam o canal válido quando a duplicata é funda demais', () => {
  const original = movel();
  const canal = { chave: '1|5|x', tipo: 'canal', folga: 0, canal: 8 };
  original.encaixes = [canal, { ...canal, canal: 18 }];
  const salvo = S.validarMovel(original);
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  const direto = M.restaurar(JSON.stringify({ versao: 1, movel: original }));
  const rascunho = M.restaurar(M.serializar(original));
  for (const [origem, resultado] of [['biblioteca', salvo], ['JSON direto', direto], ['rascunho', rascunho]]) {
    assert.deepEqual(resultado?.movel.encaixes, [canal], origem);
  }
});

test('biblioteca tenta só os três canais mais recentes de uma chave em um caixote de 200 peças', t => {
  const original = M.novo({ altura: 8000, largura: 800, profundidade: 450, modelo: 'caixote' }).movel;
  while (original.pecas.length < 200) {
    M.peca(original, 'prateleira', {
      pos: { de: 'inicio', mm: original.pecas.length * 30 },
      ini: { mm: 30 }, fim: { mm: 30 }, recuoFrente: 30
    });
  }
  const canal = { chave: '1|5|x', tipo: 'canal', folga: 0, canal: 8 };
  const fundoDemais = { ...canal, canal: 18 };
  original.encaixes = [...Array(398).fill(fundoDemais), canal, fundoDemais, fundoDemais];
  const resolver = t.mock.method(Encaixes, 'resolverEncontros');
  const salvo = S.validarMovel(original);
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  assert.deepEqual(salvo.movel.encaixes, [canal]);
  assert.ok(resolver.mock.callCount() <= 7, `Chamadas ao resolvedor: ${resolver.mock.callCount()}`);
});

test('biblioteca ignora registros brutos anteriores aos últimos 400', t => {
  const original = movel();
  const canal = { chave: '1|5|x', tipo: 'canal', folga: 0, canal: 8 };
  const fundoDemais = { ...canal, canal: 18 };
  const resolver = t.mock.method(Encaixes, 'resolverEncontros');
  const salvo = S.validarMovel({ ...original, encaixes: [canal, ...Array(400).fill(null)] });
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  assert.deepEqual(salvo.movel.encaixes, []);
  assert.equal(resolver.mock.callCount(), 0);

  const repetidos = S.validarMovel({ ...original, encaixes: [canal, ...Array(400).fill(fundoDemais)] });
  assert.equal(repetidos.ok, true, JSON.stringify(repetidos.erros));
  assert.deepEqual(repetidos.movel.encaixes, []);
  assert.ok(resolver.mock.callCount() <= 3, `Chamadas ao resolvedor: ${resolver.mock.callCount()}`);
});

test('biblioteca descarta o quarto candidato mais recente mesmo dentro da janela bruta', t => {
  const canal = { chave: '1|5|x', tipo: 'canal', folga: 0, canal: 8 };
  const fundoDemais = { ...canal, canal: 18 };
  const resolver = t.mock.method(Encaixes, 'resolverEncontros');
  const salvo = S.validarMovel({ ...movel(), encaixes: [canal, fundoDemais, fundoDemais, fundoDemais] });
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  assert.ok(resolver.mock.callCount() <= 3, `Chamadas ao resolvedor: ${resolver.mock.callCount()}`);
  assert.deepEqual(salvo.movel.encaixes, []);
});

test('biblioteca descarta meia-esquadria entre chapas de 25 e 18 mm e mantém o outro corte', () => {
  const original = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'tamponado' }).movel;
  original.tamponado.cima.espessura = 25;
  const chave = 'tamp-cima|tamp-esquerdo|x';
  const valido = M.encaixar(original, '1|3|x', { tipo: '45' });
  assert.equal(valido.ok, true, valido.erro);
  const salvo = S.validarMovel({ ...original, encaixes: [
    { chave, tipo: '45', folga: 0, canal: 8 },
    ...valido.movel.encaixes
  ] });
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  assert.deepEqual(salvo.movel.encaixes, valido.movel.encaixes);
  assert.deepEqual(M.resolver(salvo.movel), M.resolver(valido.movel));
});

test('biblioteca descarta encaixe órfão, tipo indisponível e encaixe que sobrepõe terceira chapa', () => {
  const original = movel();
  original.pecas[0].recuoFrente = 20;
  Object.assign(original.pecas[4], {
    pos: { de: 'inicio', mm: 430 },
    ini: { mm: 0 }, fim: { mm: 18 },
    ini2: { mm: 1182 }, fim2: { mm: 18 }
  });
  const valido = M.encaixar(original, '2|3|x', { tipo: '45' });
  assert.equal(valido.ok, true, valido.erro);
  const salvo = S.validarMovel({ ...original, encaixes: [
    { chave: '1|6|z', tipo: 'a', folga: 0, canal: 8 },
    { chave: '1|3|x', tipo: 'sobreposto', folga: 0, canal: 8 },
    { chave: '1|3|x', tipo: 'b', folga: 0, canal: 8 },
    ...valido.movel.encaixes
  ] });
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  assert.deepEqual(salvo.movel.encaixes, valido.movel.encaixes);
  assert.deepEqual(M.resolver(salvo.movel), M.resolver(valido.movel));
});

test('rascunho e biblioteca preservam os blocos dos encaixes dependentes em qualquer ordem', () => {
  let movel = M.novo({ altura: 1200, largura: 800, profundidade: 450, modelo: 'tamponado' }).movel;
  const primeiro = 'tamp-baixo|tamp-direito|x';
  for (const [chave, tipo] of [[primeiro, 'a'], ['2|4|x', 'b'], ['4|tamp-direito|x', '45'], [primeiro, 'a']]) {
    const editado = M.encaixar(movel, chave, { tipo, folga: 0 });
    assert.equal(editado.ok, true, editado.erro);
    movel = editado.movel;
  }
  const [base, corte, tamponamento] = movel.encaixes;
  assert.equal(corte.tipo, '45');
  const { blocos } = M.resolver(movel);
  const ordens = [
    [base, corte, tamponamento], [base, tamponamento, corte],
    [corte, base, tamponamento], [corte, tamponamento, base],
    [tamponamento, base, corte], [tamponamento, corte, base]
  ];
  const orfao = { chave: '98|99|x', tipo: 'a', folga: 0, canal: 8 };
  for (const encaixes of [...ordens, ...ordens.map(ordem => [orfao, ...ordem])]) {
    const entrada = { ...movel, encaixes };
    const salvo = S.validarMovel(entrada);
    assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
    const rascunho = M.serializar(entrada);
    const jsonSalvo = JSON.stringify({ versao: 1, movel: salvo.movel });
    const jsonDireto = JSON.stringify({ versao: 1, movel: entrada });
    for (const [origem, texto] of [['JSON direto', jsonDireto], ['rascunho', rascunho], ['biblioteca', jsonSalvo]]) {
      const restaurado = M.restaurar(texto);
      const caso = origem + ' / ' + encaixes.map(e => e.chave).join(', ');
      assert.equal(restaurado?.movel.encaixes.length, 3, caso);
      assert.deepEqual(M.resolver(restaurado.movel).blocos, blocos, caso);
    }
  }
});

test('biblioteca guarda recuo atrás positivo e omite zero ou ausência', () => {
  const original = movel();
  original.pecas[0].recuoTras = 30;
  original.pecas[1].recuoTras = 0;
  const salvo = S.validarMovel(original);
  assert.equal(salvo.ok, true, JSON.stringify(salvo.erros));
  assert.equal(salvo.movel.pecas[0].recuoTras, 30);
  assert.equal('recuoTras' in salvo.movel.pecas[1], false);
  assert.equal('recuoTras' in salvo.movel.pecas[2], false);
});
