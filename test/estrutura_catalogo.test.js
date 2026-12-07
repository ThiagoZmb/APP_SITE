// Catálogo da estrutura (js/estrutura_catalogo.js): produtos e acabamentos pelas rotas atuais.
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/estrutura_catalogo.js');

test('montar: classes certas, sem repetição, em ordem', () => {
  const r = C.montar({
    catalogos: {
      perfis: ['Perfil Ômega', 'Perfil 1036', 'Ângulo 20'],
      materiais_serr: ['Tubo 20x20', 'Perfil 1036'],
      puxadores: ['Puxador Total', 'angulo 10'],
      revestimentos: ['Vidro Incolor', 'Espelho'],
      acabamentos: ['Anodizado', 'Preto fosco'],
      sistemas: ['ignorado']
    },
    trilhos: ['Trilho superior', 'Tubo 20x20'],
    acessorios: ['Fita LED', 'Fonte 12V']
  });
  assert.deepStrictEqual(r.barras, [
    { produto: 'angulo 10', classe: 'Puxador' },
    { produto: 'Ângulo 20', classe: 'Perfil' },
    { produto: 'Perfil 1036', classe: 'Perfil' },      // o primeiro (perfis) vence o Perfil AC
    { produto: 'Perfil Ômega', classe: 'Perfil' },
    { produto: 'Puxador Total', classe: 'Puxador' },
    { produto: 'Trilho superior', classe: 'Trilhos' },
    { produto: 'Tubo 20x20', classe: 'Perfil AC' }     // o primeiro (materiais_serr) vence o Trilhos
  ]);
  assert.deepStrictEqual(r.vidros, ['Vidro Incolor', 'Espelho']);
  assert.deepStrictEqual(r.acessorios, ['Fita LED', 'Fonte 12V']);
  assert.deepStrictEqual(r.acabamentosGerais, ['Anodizado', 'Preto fosco']);
  assert.deepStrictEqual(r.leds, ['Ângulo 20', 'Perfil 1036', 'Perfil Ômega']); // sem LED: toda a lista de perfis
});

test('montar: listas ausentes ou com lixo viram vazias', () => {
  const r = C.montar({ catalogos: { perfis: ['A', '', null, 5] }, trilhos: null, acessorios: undefined });
  assert.deepStrictEqual(r, { barras: [{ produto: 'A', classe: 'Perfil' }], vidros: [], acessorios: [], acabamentosGerais: [], leds: ['A'] });
  assert.deepStrictEqual(C.montar({}), { barras: [], vidros: [], acessorios: [], acabamentosGerais: [], leds: [] });
});

test('montar: LED (palavra inteira, sem acento e sem caixa) vem da classe Perfil e sai das barras', () => {
  const r = C.montar({ catalogos: { perfis: ['Fita LED 24V', 'Perfil 20x20', 'fita led rgb'] }, trilhos: [], acessorios: [] });
  assert.deepStrictEqual(r.leds, ['Fita LED 24V', 'fita led rgb']);
  assert.deepStrictEqual(r.barras, [{ produto: 'Perfil 20x20', classe: 'Perfil' }]);
});

test('montar: sem nenhum nome com LED, leds é a lista de perfis inteira e as barras não mudam', () => {
  const r = C.montar({
    catalogos: { perfis: ['Perfil Ômega', 'Perfil 1036'], materiais_serr: ['Tubo 20x20'], puxadores: [] },
    trilhos: ['T1'],
    acessorios: []
  });
  assert.deepStrictEqual(r.leds, ['Perfil 1036', 'Perfil Ômega']);
  assert.deepStrictEqual(r.barras, [
    { produto: 'Perfil 1036', classe: 'Perfil' },
    { produto: 'Perfil Ômega', classe: 'Perfil' },
    { produto: 'T1', classe: 'Trilhos' },
    { produto: 'Tubo 20x20', classe: 'Perfil AC' }
  ]);
});

test('montar: PELEDRO não é LED (LED precisa ser palavra inteira)', () => {
  const r = C.montar({ catalogos: { perfis: ['PELEDRO', 'Fita LED'] }, trilhos: [], acessorios: [] });
  assert.deepStrictEqual(r.leds, ['Fita LED']);
  assert.deepStrictEqual(r.barras, [{ produto: 'PELEDRO', classe: 'Perfil' }]);
});

test('acabamentos: os permitidos do produto; lista vazia = gerais', () => {
  assert.deepStrictEqual(C.acabamentosDe(['Branco'], ['Anodizado', 'Preto']), ['Branco']);
  assert.deepStrictEqual(C.acabamentosDe([], ['Anodizado', 'Preto']), ['Anodizado', 'Preto']);
  assert.deepStrictEqual(C.acabamentosDe(null, ['Anodizado']), ['Anodizado']);
});

function apiFalsa(respostas) {
  const chamadas = [];
  let pendentes = 0, maxSimultaneas = 0;
  return {
    chamadas,
    get maxSimultaneas() { return maxSimultaneas; },
    falhar: false,
    async obter(caminho) {
      chamadas.push(caminho);
      const falha = this.falhar; // decidido na hora da chamada
      pendentes++; maxSimultaneas = Math.max(maxSimultaneas, pendentes);
      await new Promise(r => setImmediate(r));
      pendentes--;
      if (falha) throw new Error('rede');
      if (!(caminho in respostas)) throw new Error('caminho inesperado ' + caminho);
      return respostas[caminho];
    }
  };
}

const RESPOSTAS = {
  '/catalogos': { perfis: ['P1'], materiais_serr: [], puxadores: [], revestimentos: ['Vidro'], acabamentos: ['Anodizado', 'Preto'] },
  '/catalogos_filtro?campo=avulsos&chave=Trilhos': ['T1'],
  '/catalogos_filtro?campo=avulsos&chave=Acess%C3%B3rio': ['Fita LED'],
  '/catalogos_filtro?campo=acabamentos&chave=P1': ['Branco'],
  '/catalogos_filtro?campo=acabamentos&chave=T1': []
};

test('criar: três leituras juntas e uma vez só; acabamentos em cache; falha permite tentar de novo', async () => {
  assert.strictEqual(C.CAMINHO_ACESSORIOS, '/catalogos_filtro?campo=avulsos&chave=Acess%C3%B3rio');
  const api = apiFalsa(RESPOSTAS);
  const cat = C.criar(api);

  // falha primeiro: rejeita com a mensagem e não guarda a promessa
  api.falhar = true;
  await assert.rejects(cat.carregar(), { message: 'Não foi possível carregar os produtos do cadastro.' });
  assert.strictEqual(api.chamadas.length, 3);
  assert.strictEqual(api.maxSimultaneas, 3);

  api.falhar = false;
  api.chamadas.length = 0;
  const [a, b] = await Promise.all([cat.carregar(), cat.carregar()]);
  const c = await cat.carregar();
  assert.strictEqual(a, b);
  assert.strictEqual(a, c);
  assert.deepStrictEqual(api.chamadas, [
    '/catalogos',
    '/catalogos_filtro?campo=avulsos&chave=Trilhos',
    '/catalogos_filtro?campo=avulsos&chave=Acess%C3%B3rio'
  ]);
  assert.deepStrictEqual(a, {
    barras: [{ produto: 'P1', classe: 'Perfil' }, { produto: 'T1', classe: 'Trilhos' }],
    vidros: ['Vidro'], acessorios: ['Fita LED'], acabamentosGerais: ['Anodizado', 'Preto'], leds: ['P1']
  });

  api.chamadas.length = 0;
  assert.deepStrictEqual(await cat.acabamentos('P1'), ['Branco']);
  assert.deepStrictEqual(await cat.acabamentos('P1'), ['Branco']);
  assert.deepStrictEqual(await cat.acabamentos('T1'), ['Anodizado', 'Preto']); // sem permitidos = gerais
  assert.deepStrictEqual(api.chamadas, [
    '/catalogos_filtro?campo=acabamentos&chave=P1',
    '/catalogos_filtro?campo=acabamentos&chave=T1'
  ]);
});

test('criar: nome do produto vai codificado no caminho; falha nos acabamentos tenta de novo', async () => {
  const api = apiFalsa({
    ...RESPOSTAS,
    '/catalogos_filtro?campo=acabamentos&chave=Perfil%20%C3%82ngulo%20%26%201': ['Fosco']
  });
  const cat = C.criar(api);
  api.falhar = true;
  await assert.rejects(cat.acabamentos('Perfil Ângulo & 1'), { message: 'Não foi possível carregar os produtos do cadastro.' });
  api.falhar = false;
  api.chamadas.length = 0;
  assert.deepStrictEqual(await cat.acabamentos('Perfil Ângulo & 1'), ['Fosco']);
  // carregou os gerais (3 leituras) e os permitidos do produto
  assert.deepStrictEqual(api.chamadas.slice().sort(), [
    '/catalogos',
    '/catalogos_filtro?campo=acabamentos&chave=Perfil%20%C3%82ngulo%20%26%201',
    '/catalogos_filtro?campo=avulsos&chave=Acess%C3%B3rio',
    '/catalogos_filtro?campo=avulsos&chave=Trilhos'
  ]);
});
