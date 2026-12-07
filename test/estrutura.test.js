// Estrutura de alumínio e vidro: modelo, caixa inicial e seção orientada (calculo/estrutura.js).
const test = require('node:test');
const assert = require('node:assert');
const E = require('../calculo/estrutura.js');
const semSecao = () => null;
const base = (extra = {}) => ({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 }, ...extra });

test('novo: caixa inicial = 12 barras (4 por eixo) com o perfil padrão; vazio = nenhuma', () => {
  const r = E.novo(base(), semSecao);
  assert.equal(r.ok, true);
  assert.deepEqual(['x', 'y', 'z'].map(e => r.estrutura.barras.filter(b => b.eixo === e).length), [4, 4, 4]);
  assert.ok(r.estrutura.barras.every(b => b.produto === 'P20' && b.acabamento === 'Bronze'));
  assert.deepEqual(r.estrutura.secoesDigitadas, { P20: { largura: 20, altura: 20 } });
  assert.equal(E.novo(base({ inicio: 'vazio' }), semSecao).estrutura.barras.length, 0);
});
test('novo recusa medida fora de 1..10000, ligação ou início inválidos e perfil sem seção nem medida', () => {
  assert.equal(E.novo(base({ altura: '0' }), semSecao).erro, 'Informe a altura da estrutura em mm (número inteiro de 1 a 10000).');
  assert.equal(E.novo(base({ ligacao: '30' }), semSecao).erro, 'Escolha a ligação dos cantos: 45° ou 90°.');
  assert.equal(E.novo(base({ secao: undefined }), semSecao).erro, 'O perfil P20 não tem desenho na biblioteca: informe a largura e a altura da seção (mm).');
  assert.equal(E.novo(base({ secao: undefined }), p => p === 'P20' ? { largura: 20, altura: 40, contorno: [[0,0],[20,0],[20,40],[0,40]], vazados: [] } : null).ok, true);
});
test('secaoOrientada: giro troca as medidas, virar espelha; abertura acompanha', () => {
  const s = { largura: 20, altura: 40, contorno: [[0, 0], [20, 0], [20, 40], [0, 40]], vazados: [] };
  const o = (giro, virar) => E.secaoOrientada({ giro, virar }, s);
  assert.deepEqual([o(0, false).du, o(0, false).dv, o(90, false).du, o(90, false).dv], [20, 40, 40, 20]);
  assert.deepEqual(o(90, false).contorno[0], [0, 20]);     // (sx 0, sy 0) -> (u = sy, v = largura - sx)
  assert.deepEqual(o(0, true).contorno[0], [0, 40]);       // virar: sy -> altura - sy
  assert.deepEqual([0, 90, 180, 270].map(g => o(g, false).abertura), [{ eixo: 'v', sinal: 1 }, { eixo: 'u', sinal: 1 }, { eixo: 'v', sinal: -1 }, { eixo: 'u', sinal: -1 }]);
  assert.deepEqual(o(0, true).abertura, { eixo: 'v', sinal: -1 });
});
test('caixa inicial: montantes da direita e travessas de cima viradas (abertura para dentro)', () => {
  const { estrutura } = E.novo(base(), semSecao);
  const dir = estrutura.barras.filter(b => b.eixo === 'y' && b.pos.x.de === 'fim');
  assert.equal(dir.length, 2); assert.ok(dir.every(b => b.virar === true));
});

// ---- complementos (mesma regra do brief) ----
test('novo: mensagens de largura e profundidade, início inválido e seção digitada fora de 1..300', () => {
  assert.equal(E.novo(base({ largura: '10001' }), semSecao).erro, 'Informe a largura da estrutura em mm (número inteiro de 1 a 10000).');
  assert.equal(E.novo(base({ profundidade: 'abc' }), semSecao).erro, 'Informe a profundidade da estrutura em mm (número inteiro de 1 a 10000).');
  assert.equal(E.novo(base({ inicio: 'outro' }), semSecao).ok, false);
  assert.equal(E.novo(base({ secao: { largura: 301, altura: 20 } }), semSecao).ok, false);
  assert.equal(E.novo(base({ secao: { largura: 20.5, altura: 20 } }), semSecao).ok, false);
});
test('novo: formato da versão 1 e barras com pos nos eixos cruzados', () => {
  const { estrutura: e } = E.novo(base({ ligacao: '45' }), semSecao);
  assert.equal(e.versao, 1); assert.equal(e.tipo, 'estrutura');
  assert.deepEqual([e.altura, e.largura, e.profundidade], [800, 1200, 400]);
  assert.equal(e.ligacaoPadrao, '45');
  assert.deepEqual(e.padrao, { produto: 'P20', acabamento: 'Bronze' });
  assert.deepEqual([e.vidros, e.leds, e.acessorios], [[], [], []]);
  assert.equal(e.proximoId, 13);
  for (const b of e.barras) {
    assert.deepEqual(Object.keys(b.pos).sort(), [...E.CRUZADOS[b.eixo]].sort());
    assert.equal(b.ini.ligacao, '45'); assert.equal(b.fim.ligacao, '45');
    assert.ok(E.GIROS.includes(b.giro));
  }
  const montantes = e.barras.filter(b => b.eixo === 'y');
  assert.ok(montantes.every(b => b.ini.ref === 'caixa' && b.fim.ref === 'caixa'));
  const ids = new Set(montantes.map(b => b.id));
  assert.ok(e.barras.filter(b => b.eixo !== 'y').every(b => ids.has(b.ini.ref) && ids.has(b.fim.ref)));
  // travessas de cima viradas
  const cima = e.barras.filter(b => b.eixo === 'x' && b.pos.y.de === 'fim');
  assert.equal(cima.length, 2); assert.ok(cima.every(b => b.virar === true));
});
test('secaoDaBarra: biblioteca primeiro, depois a seção digitada vira retângulo sem canal', () => {
  const { estrutura: e } = E.novo(base(), semSecao);
  const b = e.barras[0];
  const s = E.secaoDaBarra(e, b, semSecao);
  assert.deepEqual(s.contorno, [[0, 0], [20, 0], [20, 20], [0, 20]]);
  assert.equal(s.canalVidro, undefined);
  const lib = { largura: 30, altura: 30, contorno: [[0, 0], [30, 0], [30, 30], [0, 30]], vazados: [] };
  assert.equal(E.secaoDaBarra(e, b, () => lib), lib);
  assert.equal(E.secaoDaBarra(e, { ...b, produto: 'X' }, semSecao), null);
});
test('inteiro: mesma regra do Movel', () => {
  assert.equal(E.inteiro('12'), 12); assert.ok(Number.isNaN(E.inteiro('1.5'))); assert.ok(Number.isNaN(E.inteiro(undefined)));
});

// ---- Task 4: resolução das barras ----
const corteDe = (r, eixo) => r.barras.filter(b => b.eixo === eixo).map(b => b.corte);
test('cortes da caixa 800 × 1200 × 400, seção 20 × 20, em 90°: montante contínuo, as outras descontam', () => {
  const r = E.resolver(E.novo(base(), semSecao).estrutura, semSecao);
  assert.deepEqual(corteDe(r, 'y'), [800, 800, 800, 800]);
  assert.deepEqual(corteDe(r, 'x'), [1160, 1160, 1160, 1160]);
  assert.deepEqual(corteDe(r, 'z'), [360, 360, 360, 360]);
  assert.ok(r.barras.every(b => b.ini === '90' && b.fim === '90' && b.erro === null));
});
test('em 45° todas vão até a quina externa', () => {
  const r = E.resolver(E.novo(base({ ligacao: '45' }), semSecao).estrutura, semSecao);
  assert.deepEqual([corteDe(r, 'y')[0], corteDe(r, 'x')[0], corteDe(r, 'z')[0]], [800, 1200, 400]);
  assert.ok(r.barras.every(b => b.ini === '45' && b.fim === '45'));
});
test('seção 20 × 40 deitada: travessa desconta a medida do montante no eixo x (40)', () => {
  const est = E.novo(base({ secao: { largura: 20, altura: 40 } }), semSecao).estrutura;
  assert.equal(corteDe(E.resolver(est, semSecao), 'x')[0], 1200 - 2 * 40);
});
test('pendências: barra sem seção, de comprimento zero e fora da caixa', () => {
  const est = E.novo(base(), semSecao).estrutura;
  est.secoesDigitadas = {};
  assert.match(E.resolver(est, semSecao).pendencias[0], /^Barra nº 1 \(P20\): informe a largura e a altura da seção\.$/);
  const r0 = E.resolver(est, semSecao);
  assert.equal(r0.pendencias.length, 12);
  assert.deepEqual([r0.barras[0].x0, r0.barras[0].corte], [null, null]);

  // comprimento zero: travessa da face esquerda da caixa até a face mais próxima (x = 0) do montante 1 em 90°
  const e2 = JSON.parse(JSON.stringify(E.novo(base(), semSecao).estrutura));
  e2.barras.push({ id: 13, eixo: 'x', produto: 'P20', acabamento: null, giro: 0, virar: false,
    pos: { z: { de: 'inicio', mm: 100 }, y: { de: 'inicio', mm: 100 } },
    ini: { ref: 'caixa', ligacao: '90' }, fim: { ref: 1, ligacao: '90' } });
  // fora da caixa: montante empurrado para além da largura
  e2.barras.push({ id: 14, eixo: 'y', produto: 'P20', acabamento: null, giro: 0, virar: false,
    pos: { z: { de: 'inicio', mm: 100 }, x: { de: 'inicio', mm: 1190 } },
    ini: { ref: 'caixa', ligacao: '90' }, fim: { ref: 'caixa', ligacao: '90' } });
  const r = E.resolver(e2, semSecao);
  assert.deepEqual(r.pendencias, [
    'Barra nº 13: comprimento de corte 0 mm (precisa ser maior que zero).',
    'Barra nº 14 fora da estrutura.'
  ]);
  assert.equal(r.barras[12].erro, 'Barra nº 13: comprimento de corte 0 mm (precisa ser maior que zero).');
  assert.equal(r.barras[13].erro, 'Barra nº 14 fora da estrutura.');
  assert.deepEqual(r.caixa, { x0: 0, x1: 1200, y0: 0, y1: 800, z0: 0, z1: 400 });
  assert.deepEqual(r.avisos, []);
});
test('ref para barra que não existe = trata como caixa (nunca lança)', () => {
  const est = E.novo(base(), semSecao).estrutura;
  const t = est.barras.find(b => b.eixo === 'x');
  t.ini.ref = 999;
  const r = E.resolver(est, semSecao);
  const rt = r.barras.find(b => b.id === t.id);
  assert.deepEqual([rt.x0, rt.x1, rt.corte, rt.erro], [0, 1180, 1180, null]);
});
test('posições cruzadas: de "fim" mede da face máxima da caixa', () => {
  const r = E.resolver(E.novo(base(), semSecao).estrutura, semSecao);
  const m = r.barras.find(b => b.id === 4); // montante x fim, z fim
  assert.deepEqual([m.x0, m.x1, m.z0, m.z1, m.y0, m.y1], [1180, 1200, 380, 400, 0, 800]);
});
