// Apresentação 3D: regras puras (cenários, raias, aberturas, movimento do correr, aparência do revestimento).
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/apresentacao_regras.js');

const ids = (n, r) => R.aberturas(n, r).map(a => a.id);

test('cenários por frente', () => {
  assert.deepEqual(R.cenarios('Porta de giro', true), ['armario']);
  assert.deepEqual(R.cenarios('Porta de giro', false), ['armario', 'divisoria', 'vao']);
  assert.equal(R.cenarios('Porta de Correr', false).length, 8);
  assert.deepEqual(R.cenarios('Porta basculante', false), ['armario']);
  assert.deepEqual(R.cenarios('Frente de gaveta', false), ['armario']);
});

test('raias saem dos trilhos dos acessórios', () => {
  assert.equal(R.raias(false, []), 2);
  assert.equal(R.raias(true, []), 2);
  assert.equal(R.raias(true, [{ nome: 'Trilho Duplo 1050', qtd: 1, classe: 'Trilho inferior' }, { nome: 'Trilho Duplo 1055', qtd: 1, classe: 'Trilho superior' }]), 2);
  assert.equal(R.raias(true, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }]), 1);
  assert.equal(R.raias(true, [{ nome: 'Trilho Simples 2051', qtd: 3, classe: 'Trilho superior' }]), 3);
});

test('aberturas oferecem só o que é possível', () => {
  assert.deepEqual(ids(1, 1), ['fora-esq', 'fora-dir']);
  assert.deepEqual(ids(1, 2), ['fora-esq', 'fora-dir']);
  assert.deepEqual(ids(2, 1), ['afastar']);
  assert.deepEqual(ids(2, 2), ['recolher-esq', 'recolher-dir']);
  assert.deepEqual(ids(4, 2), ['recolher-esq', 'recolher-dir', 'centro']);
  assert.deepEqual(ids(5, 2), ['recolher-esq', 'recolher-dir']);
  assert.deepEqual(ids(3, 1), []);
});

test('2 folhas com transpasse: a da direita vai para junto da esquerda', () => {
  const p = R.planoCorrer([1020, 1020], 2000, 2, 'recolher-esq');
  assert.deepEqual(p.map(f => [f.raia, f.xFechada, f.xAberta]), [[0, 0, 0], [1, 980, 0]]);
  const d = R.planoCorrer([1020, 1020], 2000, 2, 'recolher-dir');
  assert.deepEqual(d.map(f => [f.xFechada, f.xAberta]), [[0, 980], [980, 980]]);
});

test('3 folhas em 2 raias: abertura parcial e a 3ª não atravessa a 1ª', () => {
  const q = R.planoCorrer([700, 700, 700], 2000, 2, 'recolher-esq');
  assert.deepEqual(q.map(f => f.xAberta), [0, 0, 700]);
  assert.deepEqual(R.posicoesCorrer(q, [0, 0, 1]), [0, 650, 700]);
});

test('1 folha corre para fora do vão; 2 em 1 raia ficam lado a lado e se afastam', () => {
  assert.equal(R.planoCorrer([900], 900, 1, 'fora-esq')[0].xAberta, -900);
  assert.equal(R.planoCorrer([900], 900, 1, 'fora-dir')[0].xAberta, 900);
  const a = R.planoCorrer([1000, 1000], 2000, 1, 'afastar');
  assert.deepEqual(a.map(f => [f.xFechada, f.xAberta]), [[0, -1000], [1000, 2000]]);
});

test('nenhuma abertura faz folhas da mesma raia se atravessarem (1 a 12 folhas)', () => {
  const passos = [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1];
  for (let n = 1; n <= 12; n++) {
    for (let r = 1; r <= n; r++) {
      const larguras = Array(n).fill((2000 + 30 * (n - 1)) / n);
      for (const ab of R.aberturas(n, r)) {
        const plano = R.planoCorrer(larguras, 2000, r, ab.id);
        const casos = passos.map(t => Array(n).fill(t)).concat(larguras.map((_, i) => larguras.map((__, j) => (i === j ? 1 : 0))));
        for (const prog of casos) {
          const xs = R.posicoesCorrer(plano, prog);
          assert.ok(xs.every(Number.isFinite));
          for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
            if (plano[i].raia !== plano[j].raia) continue;
            const sobre = Math.min(xs[i] + larguras[i], xs[j] + larguras[j]) - Math.max(xs[i], xs[j]);
            assert.ok(sobre <= 0.5, `n=${n} r=${r} ${ab.id} folhas ${i}/${j} sobrepõem ${sobre} (${prog})`);
          }
        }
      }
    }
  }
});

test('larguras que somam menos que o vão: sem sobreposição negativa', () => {
  const p = R.planoCorrer([500, 500], 2000, 2, 'recolher-esq');
  assert.deepEqual(p.map(f => f.xFechada), [0, 500]);
});

test('sem abertura as folhas não saem do lugar', () => {
  const p = R.planoCorrer([700, 700, 700], 2000, 1, null);
  assert.ok(p.every(f => f.xAberta === f.xFechada));
});

test('aparência pelo nome do revestimento e cor escolhida', () => {
  assert.equal(R.aparencia('Espelho Prata', '').tipo, 'espelho');
  assert.equal(R.aparencia('Espelho Bronze', '').cor, '#b79c80');
  assert.equal(R.aparencia('Vidro Fumê', '').tipo, 'fume');
  assert.equal(R.aparencia('Vidro Bronze', '').tipo, 'bronze');
  assert.equal(R.aparencia('Vidro Pintado', 'Preto').cor, '#1d1f21');
  assert.equal(R.aparencia('Vidro Pintado', 'Off White').cor, '#ece8dd');
  assert.equal(R.aparencia('Vidro Leitoso', '').cor, '#f2f2ef');
  assert.equal(R.aparencia('MDF', 'cor inexistente').cor, '#d8dbde');
  assert.equal(R.aparencia('', '').tipo, 'incolor');
  assert.equal(R.aparencia('Vidro Incolor', '').opacidade, .5);
});

const KIT = 'Kit Inferior (Mão amiga) Sottile 3 Portas D/E';
const plano = (abertura, funcionamento, n = 3) => R.planoCorrer(Array(n).fill(700), 2000, n, abertura, funcionamento);

test('funcionamento vem do item: Mão Amiga, Perfect Slim ou portas soltas', () => {
  assert.equal(R.funcionamentoDe('AL31 trilho sobreposto', [KIT]), 'mao-amiga');
  assert.equal(R.funcionamentoDe('Sistema Perfect Slim (Abertura bilateral)', []), 'sincronizado');
  assert.equal(R.funcionamentoDe('AL53', ['Amortecedor']), 'independente');
  assert.equal(R.funcionamentoDe(undefined, undefined), 'independente');
});

test('montagem: a porta A fica no trilho do fundo, do lado da sequência', () => {
  assert.deepEqual(plano('recolher-esq', 'mao-amiga').map(f => f.raia), [0, 1, 2]);
  assert.deepEqual(plano('recolher-dir', 'mao-amiga').map(f => f.raia), [2, 1, 0]);
  assert.deepEqual(plano('recolher-dir', 'independente').map(f => f.raia), [2, 1, 0]);
  assert.deepEqual(plano('centro', 'sincronizado', 4).map(f => f.raia), [0, 1, 1, 0]);
});

test('abertas: no Sottile (mão amiga) ficam com degrau de 57 mm; no Perfect Slim alinham perfeitamente', () => {
  assert.deepEqual(plano('recolher-esq', 'mao-amiga').map(f => f.xAberta), [0, 57, 114]);
  assert.deepEqual(plano('recolher-dir', 'sincronizado').map(f => f.xAberta), [1300, 1300, 1300]);
  assert.deepEqual(plano('recolher-esq', 'sincronizado').map(f => f.xAberta), [0, 0, 0]);
  assert.deepEqual(plano('recolher-dir', 'mao-amiga').map(f => f.xAberta), [1186, 1243, 1300]);
  assert.deepEqual(plano('centro', 'sincronizado', 4).map(f => f.xAberta), [0, 0, 1300, 1300]);
});

test('mão amiga: a da frente anda sozinha até quase alinhar; depois leva a seguinte', () => {
  const p = plano('recolher-esq', 'mao-amiga'), f = p.map(x => x.xFechada); // 0, 650, 1300
  assert.deepEqual(R.moverFolha(p, f, 2, 900, 'mao-amiga'), [0, 650, 900]);
  assert.deepEqual(R.moverFolha(p, f, 2, 400, 'mao-amiga'), [0, 343, 400]);
  assert.deepEqual(R.moverFolha(p, f, 2, -999, 'mao-amiga'), [0, 57, 114]);
});

test('mão amiga ao fechar: a da frente sai primeiro e puxa a seguinte quando o engate alcança', () => {
  const p = plano('recolher-esq', 'mao-amiga'), aberta = p.map(x => x.xAberta);
  assert.deepEqual(R.moverFolha(p, aberta, 2, 600, 'mao-amiga'), [0, 57, 600]);
  assert.deepEqual(R.moverFolha(p, aberta, 2, 1000, 'mao-amiga'), [0, 350, 1000]);
  assert.deepEqual(R.moverFolha(p, aberta, 2, 5000, 'mao-amiga'), [0, 650, 1300]);
});

test('sincronizado: puxar uma leva todas na mesma proporção, nos dois sentidos da bilateral', () => {
  const p = plano('recolher-esq', 'sincronizado'), f = p.map(x => x.xFechada);
  assert.deepEqual(R.moverFolha(p, f, 2, 650, 'sincronizado'), [0, 325, 650]);
  const c = plano('centro', 'sincronizado', 4), cf = c.map(x => x.xFechada);
  const meio = R.moverFolha(c, cf, 1, c[1].xAberta, 'sincronizado');
  assert.deepEqual(meio, c.map(x => x.xAberta));
});

test('puxar (botão e guia): mão amiga puxa a porta da frente; abrir e fechar chegam nas pontas', () => {
  const p = plano('recolher-dir', 'mao-amiga'), f = p.map(x => x.xFechada);
  const parte = R.puxar(p, f, 0.2, 'mao-amiga');
  assert.ok(parte[0] > f[0] && parte[1] === f[1] && parte[2] === f[2], String(parte));
  const toda = R.puxar(p, parte, 1, 'mao-amiga');
  assert.deepEqual(toda, p.map(x => x.xAberta));
  assert.deepEqual(R.puxar(p, toda, 0, 'mao-amiga'), f);
  assert.equal(R.fracaoAberta(p, toda, 'mao-amiga'), 1); assert.equal(R.fracaoAberta(p, f, 'mao-amiga'), 0);
});

test('mão amiga: a primeira porta da sequência (A) abre e fecha sozinha, só até a própria largura', () => {
  const p = plano('recolher-esq', 'mao-amiga'), f = p.map(x => x.xFechada);
  assert.deepEqual(R.moverFolha(p, f, 0, 5000, 'mao-amiga'), [700, 650, 1300]);
  assert.deepEqual(R.moverFolha(p, f, 0, -999, 'mao-amiga'), f);
  const d = plano('recolher-dir', 'mao-amiga'), fd = d.map(x => x.xFechada);
  assert.deepEqual(R.moverFolha(d, fd, 2, -5000, 'mao-amiga'), [0, 650, 600]);
  // com a A aberta, a sequência continua medida pelo lugar dela; botão e guia devolvem a A ao lugar
  const comA = R.moverFolha(p, f, 0, 400, 'mao-amiga');
  assert.deepEqual(R.moverFolha(p, comA, 2, -999, 'mao-amiga'), [400, 57, 114]);
  assert.deepEqual(R.puxar(p, comA, 0, 'mao-amiga'), f);
});

test('Perfect Slim: alinhadas, todas correm juntas para um lado e para o outro', () => {
  const p = plano('recolher-esq', 'sincronizado'), aberta = p.map(x => x.xAberta), f = p.map(x => x.xFechada);
  assert.equal(R.conjunto(p, aberta, 'sincronizado'), 0);
  assert.equal(R.conjunto(p, f, 'sincronizado'), null);
  assert.equal(R.conjunto(p, aberta, 'mao-amiga'), null);
  const ate = R.moverConjunto(p, aberta, 5000, 2000);
  assert.deepEqual(ate, [1300, 1300, 1300]);
  assert.equal(R.conjunto(p, ate, 'sincronizado'), 1300);
  assert.equal(R.fracaoAberta(p, ate, 'sincronizado'), 1);
  assert.deepEqual(R.moverConjunto(p, ate, -5000, 2000), aberta);
  const d = plano('recolher-dir', 'sincronizado');
  assert.deepEqual(R.moverConjunto(d, d.map(x => x.xAberta), -5000, 2000), [0, 0, 0]);
  const c = plano('centro', 'sincronizado', 4);
  assert.equal(R.conjunto(c, c.map(x => x.xAberta), 'sincronizado'), null); // bilateral: duas pilhas
});

test('vidros: Reflecta 50/50, pintado opaco com pouco reflexo, espelho com reflexo total', () => {
  for (const nome of ['Reflecta Incolor 4mm', 'Reflecta Bronze 4mm', 'Reflecta Fumê 4mm', 'Reflecta Bronze 6mm']) {
    const v = R.aparencia(nome, '');
    assert.deepEqual([v.tipo, v.opacidade, v.metal], ['reflecta', 0.5, 0.5], nome);
  }
  assert.equal(new Set(['Incolor', 'Bronze', 'Fumê'].map(t => R.aparencia(`Reflecta ${t} 4mm`, '').cor)).size, 3);
  for (const nome of ['Reflecta Bronze Pintado Metálico 4mm', 'Reflecta Fumê Pintado Sólido 4mm', 'Pintado Sólido (Extra Clear) 4mm', 'Pintado Metálico (Comum) 4mm', 'Canelado 4mm Pintado Sólido']) {
    const v = R.aparencia(nome, 'Preto');
    assert.deepEqual([v.tipo, v.opacidade, v.metal], ['pintado', 1, 0], nome);
    assert.ok(v.reflexo < 0.6, nome);
  }
  assert.equal(R.aparencia('Pintado Sólido (Extra Clear) 4mm', 'Preto').cor, '#1d1f21');
  assert.equal(R.aparencia('Reflecta Bronze Pintado Sólido 4mm', '').cor, R.aparencia('Reflecta Bronze 4mm', '').cor);
  assert.equal(R.aparencia('Canelado 4mm Pintado Sólido', '').listras, true);
  for (const nome of ['Espelho Prata 4mm', 'Espelho Bronze 4mm', 'Espelho Fumê 4mm', 'Espelho Prata com Verniz 4mm']) {
    const v = R.aparencia(nome, '');
    assert.deepEqual([v.tipo, v.opacidade, v.metal], ['espelho', 1, 1], nome);
    assert.ok(v.rugosidade <= 0.05 && v.reflexo > 1, nome);
  }
  // chapa e tela não são vidro
  for (const nome of ['Chapa Perfurada (0,9mm) Pintado Sólido', 'Tela expandida (1,5mm) Pintado Metálico']) assert.equal(R.aparencia(nome, '').reflexo, undefined, nome);
});
