// Cenários de divisória das portas de correr (ambientes puros).
const test = require('node:test');
const assert = require('node:assert');
const A = require('../js/apresentacao_ambientes.js');
const R = require('../js/apresentacao_regras.js');

const CHAVES = { 'varanda-sala': ['guarda-corpo', 'sofa-assento'], 'cozinha-servico': ['bancada', 'maquina'], 'cozinha-sala': ['bancada', 'sofa-assento'] };
const montar = (id, V = 2000, H = 2200, extra = {}) => A.montar({ id, vao: { altura: H, largura: V }, raias: 2, passo: 48, zs: [-24, 24], porFora: false, ...extra });
const lim = (p, k) => { const m = p[{ x: 'w', y: 'h', z: 'd' }[k]] / 2; return [p[k] - m, p[k] + m]; };

test('seis cenários, e o correr oferece armário, os seis e o vão', () => {
  assert.equal(A.IDS.length, 6);
  assert.deepEqual(A.ler('cozinha-sala:portal'), { par: 'cozinha-sala', instalacao: 'portal' });
  assert.equal(A.ler('divisoria'), null); assert.equal(A.ler('x:gesso'), null);
  assert.deepEqual(R.cenarios('Porta de Correr', false), ['armario', ...A.IDS, 'vao']);
  assert.deepEqual(R.cenarios('Porta de giro', false), ['armario', 'divisoria', 'vao']);
});

test('peças válidas, móveis fora da passagem e dentro do cômodo, nada acima do forro', () => {
  for (const id of A.IDS) for (const V of [900, 2000, 6000]) for (const H of [2200, 3000]) {
    const r = montar(id, V, H), meia = V / 2 + Math.max(1200, V), quem = `${id} ${V}x${H}`;
    for (const p of r.pecas) {
      assert.ok([p.x, p.y, p.z, p.w, p.h, p.d].every(Number.isFinite), `${quem} ${p.id}`);
      const zeros = [p.w, p.h, p.d].filter(n => n === 0).length;
      assert.ok([p.w, p.h, p.d].every(n => n >= 0) && zeros === (p.forma === 'plano' ? 1 : 0), `${quem} ${p.id} ${p.w}/${p.h}/${p.d}`);
      assert.ok(lim(p, 'y')[1] <= r.forro + 1, `${quem} ${p.id} acima do forro`);
      if (p.papel !== 'movel') continue;
      const [x0, x1] = lim(p, 'x'), [z0, z1] = lim(p, 'z');
      assert.ok(Math.abs(p.z) - p.d / 2 >= 140, `${quem} ${p.id} junto das folhas`);
      assert.ok(x0 >= -r.medidas.largura / 2 - 1 && x1 <= r.medidas.largura / 2 + 1 && z0 >= -r.medidas.compFundo - 1 && z1 <= r.medidas.compFrente + 1, `${quem} ${p.id} fora do cômodo`);
    }
    CHAVES[A.ler(id).par].forEach(k => assert.ok(r.pecas.some(p => p.id.startsWith(k)), `${quem} falta ${k}`));
  }
});

test('gesso: forro na altura do vão, só o rasgo do trilho sobre as raias, sem pórtico', () => {
  const r = montar('varanda-sala:gesso', 2000, 3000);
  assert.equal(r.forro, 3000); assert.equal(r.face, 60);
  const g = r.pecas.find(p => p.papel === 'rasgo');
  assert.equal(g.w, 2000); assert.ok(lim(g, 'z')[0] <= -24 && lim(g, 'z')[1] >= 24);
  assert.ok(!r.pecas.some(p => p.papel === 'portal'));
});

test('portal: pórtico por fora do vão, cobrindo as raias, com parede acima', () => {
  for (const [raias, zs] of [[2, [-24, 24]], [12, Array.from({ length: 12 }, (_, i) => (i - 5.5) * 48)]]) {
    const r = montar('cozinha-sala:portal', 2000, 3000, { raias, zs, medidas: { peDireito: 3600 } });
    const p = r.pecas.filter(x => x.papel === 'portal');
    assert.equal(p.length, 3); assert.ok(p.every(x => x.material === 'portal'));
    p.filter(x => x.id !== 'portal-verga').forEach(x => assert.ok(Math.min(Math.abs(lim(x, 'x')[0]), Math.abs(lim(x, 'x')[1])) >= 1000 - 0.5 && x.w === 150));
    const verga = p.find(x => x.id === 'portal-verga');
    assert.equal(lim(verga, 'y')[0], 3000); assert.ok(verga.d / 2 >= Math.max(...zs) + 20, `${verga.d}`);
    assert.ok(r.forro >= 3150); assert.ok(r.pecas.some(x => x.id === 'parede-acima'));
  }
});

test('portal com porta por fora: o pórtico não cresce e o trilho aparece sobre ela', () => {
  const r = montar('varanda-sala:portal', 2000, 2200, { raias: 1, zs: [124], porFora: true });
  assert.equal(r.face, 100);
  assert.equal(r.pecas.find(p => p.id === 'portal-verga').d, 200);
  assert.ok(r.pecas.some(p => p.papel === 'trilho' && Math.abs(p.z - 124) < 1));
  assert.equal(A.face('gesso'), 60); assert.equal(A.face('portal'), 100);
});

test('micro-ondas no meio do armário aéreo, à vista de quem está na cozinha', () => {
  const r = montar('cozinha-servico:gesso', 1500, 2400, { paredeAParede: false, medidas: { largura: 2200 } });
  const m = r.pecas.find(p => p.id === 'microondas'), bancada = r.pecas.find(p => p.id === 'bancada-tampo');
  assert.ok(m.z + m.d / 2 <= bancada.z + bancada.d / 2 - 400, `${m.z}`);
  r.pecas.filter(p => p.id.startsWith('aereo-baixo')).forEach(a => assert.ok(Math.abs(a.z - m.z) >= (a.d + m.d) / 2 - 1, a.id));
});

test('o que fica pendurado na parede do fundo é marcado para sumir quando a câmera passa por trás', () => {
  for (const id of A.IDS) {
    const r = montar(id, 2000, 2200, { paredeAParede: false, medidas: { largura: 5000 } });
    const naParede = r.pecas.filter(p => /^(quadro|janela)/.test(p.id));
    assert.ok(A.ler(id).par === 'varanda-sala' || naParede.length > 0, id);
    assert.ok(naParede.every(p => p.noFundo === true), id);
  }
});
