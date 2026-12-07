// Apresentação 3D: montagem pura da cena (folhas, poses, ambiente).
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/apresentacao_cena.js');

const folha = (extra = {}) => ({ largura: 800, posicoes: [], puxadorTotal: false, ladoFuro: '', ...extra });
const dados = (extra = {}) => ({
  frente: 'Porta de giro', qtd: 1, pares: false,
  geo: { correr: false, altura: 2100, largura: 800, folhas: [folha()], gap: 0, sobraVao: 0, divH: 0, divV: 0,
    puxador: { tem: false, tipo: 'sobreposto', tamanho: 0 }, furos: { lista: [], referenciaInvertida: false }, trilhoSup: null, trilhoInf: null },
  lados: ['Esquerda'], vao: { altura: 2100, largura: 800 }, correr: { comSistema: false, trilhos: [] },
  revestimento: '', corRevestimento: '', ...extra
});
const comFolhas = (n, extra = {}) => {
  const d = dados(extra);
  d.qtd = n; d.geo.folhas = Array.from({ length: n }, () => folha()); if (!extra.lados) d.lados = Array(n).fill('Esquerda');
  return d;
};
const correr = (n, trilhos, extra = {}) => {
  const d = comFolhas(n, { frente: 'Porta de Correr', ...extra });
  d.geo.correr = true; d.vao = { altura: 2133, largura: 800 * n - 30 * (n - 1) };
  d.correr = { comSistema: true, trilhos };
  return d;
};
const semTranspasse = d => { d.vao.largura = d.geo.folhas.reduce((a, f) => a + f.largura, 0); return d; };
const perto = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
// ponto da folha em coordenadas do mundo: dx a partir do centro, dy a partir da base
const ponto = (f, dx, dy) => [f.origem[0] + dx, f.origem[1] + dy, f.origem[2]];
const aberta = (c, p) => C.aplicarPose(p, C.poses(c, c.folhas.map(() => 1))[0]);

test('sem altura ou largura não monta', () => {
  const d = dados(); d.geo = null;
  const r = C.montar(d, {});
  assert.equal(r.ok, false); assert.equal(r.motivo, 'Informe a altura e a largura para ver o 3D.');
});

test('perfil: nas portas de armário o vidro fica na face de fora e o alumínio largo (do caneco) por dentro; correr não muda', () => {
  const com = d => { d.geo.perfil = '1036'; return C.montar(d, {}).folhas[0]; };
  for (const frente of ['Porta de giro', 'Porta basculante', 'Frente de gaveta']) {
    const f = com(dados({ frente }));
    const vidro = f.caixas.find(c => c.tipo === 'vidro'), perfil = f.caixas.find(c => c.tipo === 'perfil');
    assert.ok(vidro.z > 0, `${frente} vidro z=${vidro.z}`);
    const xs = perfil.secao.contorno.filter(p => p[1] === 45).map(p => p[0]);
    assert.equal(Math.min(...xs), 0, `${frente}: a face de 45 mm tem de encostar no lado de dentro`);
    assert.ok(Math.max(...xs) < perfil.secao.largura);
  }
  assert.ok(com(correr(2, [])).caixas.find(c => c.tipo === 'vidro').z < 0);
});

test('giro: dobradiça esquerda e direita abrem para a frente, com a dobradiça parada', () => {
  for (const [lado, sinal] of [['Esquerda', 1], ['Direita', -1]]) {
    const c = C.montar(dados({ lados: [lado] }), {});
    const f = c.folhas[0];
    const livre = aberta(c, ponto(f, sinal * 400, 1000));
    assert.ok(livre[2] > 700, `${lado} z=${livre[2]}`);
    const eixo = ponto(f, -sinal * 400, 1000); eixo[2] += f.espessura / 2;
    const e = aberta(c, eixo); perto(e[0], eixo[0]); perto(e[2], eixo[2]);
  }
});

test('basculante: em cima sobe e vem à frente; embaixo desce e vem à frente', () => {
  const base = { frente: 'Porta basculante' };
  const t = C.montar(dados({ ...base, lados: ['Topo'] }), {});
  const bordaBaixo = aberta(t, ponto(t.folhas[0], 0, 0));
  assert.ok(bordaBaixo[1] > t.folhas[0].origem[1] + 2000 && bordaBaixo[2] > 2000);
  const b = C.montar(dados({ ...base, lados: ['Base'] }), {});
  const bordaCima = aberta(b, ponto(b.folhas[0], 0, 2100));
  assert.ok(bordaCima[1] < b.folhas[0].origem[1] + 100 && bordaCima[2] > 2000);
});

test('giro com Qtd 4 sem par desenha uma folha', () => {
  const c = C.montar(comFolhas(4), {});
  assert.equal(c.folhas.length, 1); assert.equal(c.folhasEscolhiveis, 1);
  const dif = C.montar(comFolhas(2, { lados: ['Esquerda', 'Direita'] }), { folha: 1 });
  assert.equal(dif.folhasEscolhiveis, 2); assert.equal(dif.folhas[0].mov.lado, 'Direita');
});

test('par: duas folhas no armário, sempre com dobradiças para fora', () => {
  for (const lados of [['Direita', 'Esquerda'], ['Esquerda', 'Esquerda'], ['Esquerda', 'Direita']]) {
    const c = C.montar(comFolhas(2, { pares: true, lados }), { cenario: 'divisoria' });
    assert.equal(c.cenario, 'armario'); assert.deepEqual(c.cenarios, ['armario']);
    assert.equal(c.folhas.length, 2);
    assert.ok(c.folhas[0].origem[0] < c.folhas[1].origem[0]);
    assert.deepEqual(c.folhas.map(f => f.mov.lado), ['Esquerda', 'Direita']);
  }
});

test('inverter lado troca a dobradiça e espelha o puxador', () => {
  const d = dados(); d.geo.puxador = { tem: true, tipo: 'sobreposto', tamanho: 300 };
  d.geo.folhas = [folha({ posicoes: ['LATERAL DIREITA CENTRO'] })];
  const px = c => c.folhas[0].caixas.find(x => x.tipo === 'puxador').x;
  assert.ok(px(C.montar(d, {})) > 0);
  const inv = C.montar(d, { invertido: true });
  assert.ok(px(inv) < 0); assert.equal(inv.folhas[0].mov.lado, 'Direita');
});

test('gaveta sai 400 mm para a frente, levando a caixa', () => {
  const d = dados({ frente: 'Frente de gaveta' }); d.geo.altura = 250; d.geo.largura = 600; d.geo.folhas = [folha({ largura: 600 })];
  const c = C.montar(d, {});
  assert.deepEqual(C.poses(c, [1])[0], { tipo: 'deslizar', dx: 0, dy: 0, dz: 400 });
  assert.ok(c.folhas[0].caixas.filter(x => x.papel === 'movel').length >= 4);
});

test('correr: 12 folhas na cena; abertura padrão e escolhida', () => {
  const c = C.montar(correr(12, [{ nome: 'Trilho superior Perfect', qtd: 12, classe: 'Trilho superior' }]), {});
  assert.equal(c.folhas.length, 12); assert.equal(c.abertura, 'recolher-esq');
  const d = C.montar(correr(2, [{ nome: 'Trilho Duplo 1055', qtd: 1, classe: 'Trilho superior' }]), { abertura: 'recolher-dir' });
  assert.equal(d.abertura, 'recolher-dir');
  assert.ok(C.poses(d, [1, 1])[0].dx > 700);
  assert.notEqual(d.folhas[0].origem[2], d.folhas[1].origem[2]);
});

test('correr com 1 folha: inverter troca o lado', () => {
  const t = [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }];
  assert.equal(C.montar(correr(1, t), {}).abertura, 'fora-esq');
  assert.equal(C.montar(correr(1, t), { invertido: true }).abertura, 'fora-dir');
});

test('correr com 3 folhas num trilho: sem movimento e com aviso', () => {
  const c = C.montar(semTranspasse(correr(3, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }])), {});
  assert.deepEqual(c.aberturas, []);
  assert.deepEqual(c.avisos, ['Com estas portas num único trilho não há movimento possível.']);
  assert.ok(C.poses(c, [1, 1, 1]).every(p => p.dx === 0));
});

test('parede e móvel crescem com a porta', () => {
  const alto = dados(); alto.geo.altura = 3200; alto.vao.altura = 3200;
  for (const cenario of ['armario', 'divisoria', 'vao']) {
    const c = C.montar(alto, { cenario });
    c.ambiente.filter(x => x.papel === 'parede').forEach(x => assert.ok(x.y + x.h / 2 >= 3500, `${cenario} ${x.id}`));
  }
  const bas = dados({ frente: 'Porta basculante', lados: ['Topo'] }); bas.geo.altura = 900;
  const c = C.montar(bas, {});
  const parede = Math.max(...c.ambiente.filter(x => x.papel === 'parede').map(x => x.y + x.h / 2));
  assert.ok(parede >= 2650);
  assert.ok(c.ambiente.filter(x => x.papel === 'movel').every(x => x.y + x.h / 2 < parede));
});

test('vidro recebe a aparência do revestimento', () => {
  const v = C.montar(dados({ revestimento: 'Espelho Prata' }), {}).folhas[0].caixas.find(x => x.tipo === 'vidro');
  assert.equal(v.cor, '#c9d1d8'); assert.equal(v.opacidade, 1);
});

test('montar não altera os dados', () => {
  const d = comFolhas(2, { pares: true, lados: ['Direita', 'Direita'] });
  d.geo.folhas[0].posicoes = ['LATERAL DIREITA CENTRO'];
  const copia = structuredClone(d);
  C.montar(d, { invertido: true });
  assert.deepStrictEqual(d, copia);
});

test('o trilho fica sobre as raias das folhas, também quando elas correm por fora', () => {
  const casos = [
    C.montar(correr(2, [{ nome: 'Trilho Duplo 1055', qtd: 1, classe: 'Trilho superior' }]), {}),
    C.montar(correr(1, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }]), {}),
    C.montar(correr(1, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }]), { cenario: 'vao' })
  ];
  for (const c of casos) {
    const t = c.ambiente.find(x => x.id === 'trilho-sup');
    c.folhas.forEach(f => assert.ok(Math.abs(f.origem[2] - t.z) <= t.d / 2, `folha z=${f.origem[2]} trilho z=${t.z} d=${t.d}`));
  }
});

test('vista inicial: o aéreo basculante é visto de baixo; os demais, um pouco de cima', () => {
  assert.ok(C.montar(dados({ frente: 'Porta basculante', lados: ['Topo'] }), {}).vista.el < 0);
  assert.ok(C.montar(dados(), {}).vista.el > 0);
});

test('a força do reflexo do vidro chega à caixa da folha', () => {
  const vidro = nome => C.montar(dados({ revestimento: nome }), {}).folhas[0].caixas.find(x => x.tipo === 'vidro');
  assert.deepEqual([vidro('Espelho Prata').metal, vidro('Espelho Prata').reflexo], [1, 1.4]);
  assert.deepEqual([vidro('Reflecta Bronze 4mm').opacidade, vidro('Reflecta Bronze 4mm').reflexo], [0.5, 0.6]);
  assert.equal(vidro('Vidro Incolor').reflexo, undefined);
});

const zDe = f => [Math.min(...f.caixas.map(c => f.origem[2] + c.z - c.d / 2)), Math.max(...f.caixas.map(c => f.origem[2] + c.z + c.d / 2))];
const comPuxador = d => {
  d.geo.puxador = { tem: true, tipo: 'sobreposto', tamanho: 200 };
  d.geo.folhas = d.geo.folhas.map(() => folha({ posicoes: ['LATERAL ESQUERDA CENTRO', 'LATERAL DIREITA CENTRO'] }));
  return d;
};

test('correr: folhas de raias diferentes não se atravessam nem pelo puxador, e por fora não entram na parede nem no móvel', () => {
  const duplo = [{ nome: 'Trilho Duplo 1055', qtd: 1, classe: 'Trilho superior' }];
  const um = [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }];
  for (const cenario of ['armario', 'vao', 'varanda-sala:gesso']) {
    const c = C.montar(comPuxador(correr(2, duplo)), { cenario });
    const [tras, frente] = c.folhas.map(zDe);
    assert.ok(tras[1] < frente[0], `${cenario}: ${tras} / ${frente}`);
    if (cenario === 'armario') assert.ok(frente[1] <= 0);
    const face = cenario === 'armario' ? 0 : 60;
    for (const r of [C.montar(comPuxador(semTranspasse(correr(2, um))), { cenario }), C.montar(comPuxador(correr(1, um)), { cenario })]) {
      r.folhas.forEach(f => assert.ok(zDe(f)[0] >= face, `${cenario} por fora: ${zDe(f)[0]} < ${face}`));
    }
  }
});

test('correr com 12 trilhos no armário: o móvel fica fundo o bastante para as folhas', () => {
  const c = C.montar(comPuxador(correr(12, [{ nome: 'Trilho superior Perfect', qtd: 12, classe: 'Trilho superior' }])), {});
  const fundo = c.ambiente.find(x => x.id === 'movel-fundo');
  const maisAtras = Math.min(...c.folhas.map(f => zDe(f)[0]));
  c.ambiente.filter(x => x.id.startsWith('movel-prateleira') || x.id === 'cabideiro').forEach(x => assert.ok(x.z + x.d / 2 <= maisAtras, x.id));
  assert.ok(fundo.z + fundo.d / 2 < maisAtras);
});

test('porta única menor que o vão corre dentro do trilho, para os dois lados', () => {
  const d = correr(1, [{ nome: 'Trilho Superior 3086', qtd: 1, classe: 'Trilho superior' }]);
  d.vao.largura = 2000; d.geo.folhas = [folha({ largura: 1000 })];
  for (const abertura of ['fora-dir', 'fora-esq']) {
    const c = C.montar(d, { abertura });
    const xs = [0, 1].map(t => c.folhas[0].origem[0] + C.poses(c, [t])[0].dx);
    xs.forEach(x => assert.ok(x - 500 >= -1000.5 && x + 500 <= 1000.5, `${abertura} ${xs}`));
    assert.equal(Math.round(Math.abs(xs[1] - xs[0])), 1000);
    assert.equal(Math.sign(xs[1] - xs[0]), abertura === 'fora-dir' ? 1 : -1);
  }
});

test('MDF branco é opaco', () => {
  const v = C.montar(dados({ revestimento: 'MDF Branco' }), {}).folhas[0].caixas.find(x => x.tipo === 'vidro');
  assert.equal(v.opacidade, 1);
});

test('divisória: a pessoa não fica dentro dos móveis', () => {
  const c = C.montar(dados(), { cenario: 'divisoria' });
  const cruza = (a, b) => ['x', 'y', 'z'].every((k, i) => Math.abs(a[k] - b[k]) * 2 < a[['w', 'h', 'd'][i]] + b[['w', 'h', 'd'][i]]);
  const objetos = c.ambiente.filter(x => x.papel === 'objeto');
  c.ambiente.filter(x => x.papel === 'pessoa').forEach(p => objetos.forEach(o => assert.ok(!cruza(p, o), `${p.id} x ${o.id}`)));
});

const sup = (nome, qtd) => [{ nome, qtd, classe: 'Trilho superior' }];

test('mão no correr: qualquer folha corre no trilho, até a borda do vão, mesmo a que a abertura deixa parada', () => {
  const c = C.montar(correr(2, sup('Trilho Duplo 1055', 1)), {});
  const fechadas = C.posicoesFechadas(c);
  const dir = C.arrastarCorrer(c, fechadas, 0, 5000);
  assert.equal(Math.round(dir[0] + c.folhas[0].largura), Math.round(c.vao.largura));
  assert.equal(dir[1], fechadas[1]);
  assert.equal(C.arrastarCorrer(c, fechadas, 1, -5000)[1], 0);
  assert.equal(C.poses(c, null, dir)[0].dx, dir[0] - fechadas[0]);
});

test('mão no correr: não atravessa a folha do mesmo trilho', () => {
  const c = C.montar(correr(3, sup('Trilho Duplo 1055', 1)), {});
  const xs = C.arrastarCorrer(c, C.posicoesFechadas(c), 2, -5000);
  assert.equal(Math.round(xs[2]), Math.round(xs[0] + c.folhas[0].largura));
});

test('mão no correr por fora do vão: vai do fechado até o aberto', () => {
  const c = C.montar(correr(1, sup('Trilho Superior 3086', 1)), { abertura: 'fora-esq' });
  const f = C.posicoesFechadas(c);
  assert.equal(C.arrastarCorrer(c, f, 0, -9999)[0], C.posicoesAbertas(c)[0]);
  assert.equal(C.arrastarCorrer(c, f, 0, 9999)[0], f[0]);
});

test('mão no giro: a porta segue o ponteiro ao longo do caminho do ponto segurado', () => {
  const arco = Array.from({ length: 41 }, (_, k) => { const a = k / 40 * Math.PI / 2; return [300 * Math.cos(a), 300 * Math.sin(a)]; });
  const meio = [arco[20][0] - arco[0][0], arco[20][1] - arco[0][1]];
  perto(C.arrastarArco(arco, meio, 0), 0.5, 0.02);
  perto(C.arrastarArco(arco, [0, 0], 0.5), 0.5, 0.02);
  assert.equal(C.arrastarArco(arco, [-900, 900], 0), 1);
  assert.equal(C.arrastarArco(arco, [900, -900], 1), 0);
});

test('mão em caminho quase parado na tela (gaveta vista de frente): arrastar para baixo abre', () => {
  const parado = Array.from({ length: 41 }, () => [100, 100]);
  perto(C.arrastarArco(parado, [0, 100], 0), 0.5, 0.01);
  assert.equal(C.arrastarArco(parado, [0, -100], 0), 0);
});

const Amb = require('../js/apresentacao_ambientes.js');
const cruzam = (a, b) => ['x', 'y', 'z'].every(k => a[k][0] < b[k][1] - 0.5 && b[k][0] < a[k][1] - 0.5);
const volPeca = p => ({ x: [p.x - p.w / 2, p.x + p.w / 2], y: [p.y - p.h / 2, p.y + p.h / 2], z: [p.z - p.d / 2, p.z + p.d / 2] });
const volFolha = (f, dx) => { const m = k => ({ x: 'w', y: 'h', z: 'd' }[k]); const o = { x: f.origem[0] + dx, y: f.origem[1], z: f.origem[2] };
  return Object.fromEntries(['x', 'y', 'z'].map(k => [k, [Math.min(...f.caixas.map(c => o[k] + c[k] - c[m(k)] / 2)), Math.max(...f.caixas.map(c => o[k] + c[k] + c[m(k)] / 2))]])); };

test('correr nos ambientes: porta instalada, sem atravessar pórtico, parede nem pessoa nos móveis', () => {
  const duplo = sup('Trilho Duplo 1055', 1), um = sup('Trilho Superior 3086', 1);
  for (const id of Amb.IDS) {
    const casos = [C.montar(comPuxador(correr(2, duplo)), { cenario: id }), C.montar(comPuxador(correr(1, um)), { cenario: id, abertura: 'fora-esq' }), C.montar(comPuxador(semTranspasse(correr(2, um))), { cenario: id })];
    for (const c of casos) {
      assert.equal(c.cenario, id); assert.equal(c.divisoria.instalacao, id.split(':')[1]);
      assert.equal(c.folhas[0].origem[1] - (c.vao.altura - c.folhas[0].altura) / 2, 0);
      const solidos = c.ambiente.filter(p => p.papel === 'portal' || p.papel === 'parede' && p.forma !== 'plano');
      for (const t of [0, 0.5, 1]) c.folhas.forEach((f, i) => {
        const v = volFolha(f, C.poses(c, c.folhas.map(() => t))[i].dx);
        solidos.forEach(p => assert.ok(!cruzam(v, volPeca(p)), `${id} ${c.abertura} folha ${i} x ${p.id}`));
      });
      const moveis = c.ambiente.filter(p => p.papel === 'movel');
      c.ambiente.filter(p => p.papel === 'pessoa').forEach(a => moveis.forEach(m => assert.ok(!cruzam(volPeca(a), volPeca(m)), `${id} ${a.id} x ${m.id}`)));
    }
  }
  for (const V of [1]) { const estreito = correr(1, um); estreito.vao.largura = 900; estreito.geo.folhas = [folha({ largura: 900 })];
    for (const id of Amb.IDS) { const c = C.montar(estreito, { cenario: id }); const moveis = c.ambiente.filter(p => p.papel === 'movel');
      c.ambiente.filter(p => p.papel === 'pessoa').forEach(a => moveis.forEach(m => assert.ok(!cruzam(volPeca(a), volPeca(m)), `${id} estreito ${m.id}`))); } }
});


test('ambientes: o vão de parede a parede é o inicial, e dá para voltar à parede dos lados', () => {
  const d = correr(3, sup('Trilho Duplo 1055', 1));
  for (const id of Amb.IDS) {
    const c = C.montar(d, { cenario: id }), V = c.vao.largura, borda = V / 2 + (id.endsWith('portal') ? 150 : 0);
    assert.equal(c.divisoria.paredeAParede, true);
    assert.ok(!c.ambiente.some(p => p.id === 'parede-esq' || p.id === 'parede-dir'), id);
    c.ambiente.filter(p => p.id.startsWith('lateral-')).forEach(p => assert.equal(Math.abs(p.x), borda, id));
    c.ambiente.filter(p => p.papel === 'movel' || p.papel === 'pessoa').forEach(p => {
      assert.ok(Math.abs(p.x) + p.w / 2 <= borda + 1, `${id} ${p.id} fora do cômodo`);
      assert.ok(Math.abs(p.z) - p.d / 2 >= 140 || p.papel === 'pessoa', `${id} ${p.id} junto das folhas z=${p.z}`);
    });
    const a = C.montar(d, { cenario: id, paredeAParede: false });
    assert.equal(a.divisoria.paredeAParede, false); assert.ok(a.ambiente.some(p => p.id === 'parede-esq'));
  }
});


test('abertura que sai do vão não cabe de parede a parede: mostra a parede dos lados e avisa', () => {
  const c = C.montar(correr(1, sup('Trilho Superior 3086', 1)), { cenario: 'varanda-sala:gesso' });
  assert.equal(c.divisoria.paredeAParede, false); assert.equal(c.divisoria.podeParedeAParede, false);
  assert.ok(c.avisos.some(a => /parede dos lados/.test(a)));
});



test('medidas editáveis: o cômodo segue o que foi digitado', () => {
  const d = correr(3, sup('Trilho Duplo 1055', 1));
  const medidas = { peDireito: 3100, largura: 4200, compFrente: 5000, compFundo: 2200 };
  const c = C.montar(d, { cenario: 'cozinha-servico:portal', medidas });
  assert.deepEqual(c.divisoria.medidas, medidas); assert.equal(c.divisoria.paredeAParede, false);
  const p = id => c.ambiente.find(a => a.id === id);
  assert.equal(p('lateral-dir-frente').x, 2100); assert.equal(p('piso-frente').d, 5000); assert.equal(p('piso-fundo').d, 2200); assert.equal(p('forro-frente').y, 3100);
  assert.equal(C.montar(d, { cenario: 'cozinha-servico:gesso', medidas }).divisoria.forro, c.vao.altura);
});

test('móveis em tamanho real em qualquer largura; o que não cabe sai com aviso', () => {
  const d = correr(3, sup('Trilho Duplo 1055', 1));
  const larg = C.montar(d, { cenario: 'cozinha-servico:gesso', medidas: { largura: 5000 } }), just = C.montar(d, { cenario: 'cozinha-servico:gesso' });
  for (const id of ['bancada-gabinete', 'maquina']) assert.equal(larg.ambiente.find(p => p.id === id).w, just.ambiente.find(p => p.id === id).w, id);
  const estreito = correr(1, sup('Trilho Superior 3086', 1)); estreito.vao.largura = 1200; estreito.geo.folhas = [folha({ largura: 600 })];
  const c = C.montar(estreito, { cenario: 'cozinha-servico:gesso' });
  assert.ok(!c.ambiente.some(p => p.id.startsWith('torre') || p.id === 'tanque-cuba'));
  assert.ok(c.avisos.some(a => /lado direito/.test(a)) && c.avisos.some(a => /tanque/.test(a)));
});

test('cozinha: três opções para o lado direito, em tamanho real, dentro do cômodo e fora das folhas', () => {
  const d = correr(3, sup('Trilho Duplo 1055', 1));
  const chave = { torres: 'torre-fundo', balcao: 'balcao-tampo', gaveteiro: 'gaveteiro-tampo' };
  for (const id of ['cozinha-servico:gesso', 'cozinha-sala:portal']) for (const lado of Object.keys(chave)) for (const compFrente of [1800, 3000, 6000]) {
    const c = C.montar(d, { cenario: id, lado, medidas: { compFrente } }), meia = c.divisoria.medidas.largura / 2, m = c.divisoria.medidas;
    assert.equal(c.divisoria.lado, lado); assert.ok(c.ambiente.some(p => p.id === chave[lado]), lado + ' ' + compFrente);
    c.ambiente.filter(p => p.papel === 'movel').forEach(p => {
      assert.ok([p.w, p.h, p.d].every(n => n > 0), `${lado} ${compFrente} ${p.id} ${p.w}/${p.h}/${p.d}`);
      assert.ok(Math.abs(p.x) + p.w / 2 <= meia + 1 && p.z + p.d / 2 <= m.compFrente + 1 && p.z - p.d / 2 >= -m.compFundo - 1, `${lado} ${compFrente} ${p.id} fora`);
      assert.ok(Math.abs(p.z) - p.d / 2 >= 140 && p.y + p.h / 2 <= c.divisoria.forro + 1, `${lado} ${compFrente} ${p.id}`);
    });
  }
});

test('a câmera dos ambientes fica à altura dos olhos', () => {
  const c = C.montar(correr(3, sup('Trilho Duplo 1055', 1)), { cenario: 'cozinha-servico:gesso', medidas: { compFrente: 5000 } });
  const v = c.vista; assert.equal(v.fov, 55); assert.equal(v.az, 0); assert.equal(v.dist, 3500);
  perto(v.alvo[1] + v.dist * Math.sin(v.el * Math.PI / 180), 1500);
});

test('vidro canelado aparece canelado', () => {
  const v = C.montar(dados({ revestimento: 'Vidro Canelado' }), {}).folhas[0].caixas.find(x => x.tipo === 'vidro');
  assert.equal(v.listras, true);
});

test('cena: o funcionamento vem do item, dá uma raia por porta e pode ser trocado', () => {
  const d = correr(3, sup('Trilho Superior 3086', 1));
  d.correr.acessorios = ['Kit Inferior (Mão amiga) Sottile 3 Portas D/E'];
  const c = C.montar(d, {});
  assert.equal(c.funcionamento, 'mao-amiga'); assert.equal(new Set(c.folhas.map(f => f.origem[2])).size, 3);
  assert.equal(c.aberturas[0].rotulo, 'Sequência lado esquerdo');
  assert.equal(C.montar(d, { funcionamento: 'independente' }).funcionamento, 'independente');
  const xs = C.arrastarCorrer(c, C.posicoesFechadas(c), 2, -9999);
  assert.deepEqual(xs, C.posicoesAbertas(c));
  assert.deepEqual(C.puxar(c, C.posicoesFechadas(c), 1), C.posicoesAbertas(c));
});

test('mudar as medidas muda paredes, piso e teto; os móveis e a câmera ficam iguais', () => {
  const d = correr(3, sup('Trilho Duplo 1055', 1));
  const arquitetura = /^(luz|coifa-duto|ripa\d+|luminaria\d-fio)$/;
  const a = { peDireito: 2700, largura: 3300, compFrente: 3300, compFundo: 3000 }, b = { peDireito: 3400, largura: 6000, compFrente: 6000, compFundo: 5000 };
  for (const id of Amb.IDS.filter(i => i.endsWith('portal'))) for (const lado of ['torres', 'balcao', 'gaveteiro']) {
    const x = C.montar(d, { cenario: id, lado, medidas: a }), y = C.montar(d, { cenario: id, lado, medidas: b });
    assert.deepEqual(y.vista, { ...x.vista, az: y.vista.az }, id);
    const moveis = c => c.ambiente.filter(p => (p.papel === 'movel' || p.papel === 'objeto' || p.papel === 'pessoa') && !arquitetura.test(p.id));
    const porId = new Map(moveis(y).map(p => [p.id, p]));
    moveis(x).forEach(p => {
      const q = porId.get(p.id);
      assert.ok(q, `${id} ${lado} ${p.id} sumiu no maior`);
      assert.deepEqual([q.w, q.h, q.d], [p.w, p.h, p.d], `${id} ${lado} ${p.id}`);
    });
    assert.notEqual(x.ambiente.find(p => p.id === 'piso-frente').w, y.ambiente.find(p => p.id === 'piso-frente').w);
  }
});

test('cena Perfect Slim: o conjunto alinhado corre pelo vão', () => {
  const d = correr(3, sup('Trilho superior Perfect', 3)); d.correr.sistema = 'Sistema Perfect Slim (Abertura bilateral)';
  const c = C.montar(d, {}), aberta = C.posicoesAbertas(c);
  assert.equal(C.conjunto(c, aberta), 0);
  const x = C.moverConjunto(c, aberta, 99999);
  assert.ok(x[2] + c.folhas[2].largura <= c.vao.largura + 0.5 && x[0] > aberta[0] + 500, String(x));
});

test('deslocar a vista (Shift + botão do meio): a imagem acompanha o ponteiro, para os lados e para cima', () => {
  const alt = 2 * 1000 * Math.tan(55 * Math.PI / 360); // tela em que 1 px = 1 mm
  const frente = C.deslocarVista(0, 0, 1000, 55, alt, 100, 0);
  perto(frente[0], -100); perto(frente[1], 0); perto(frente[2], 0);
  perto(C.deslocarVista(0, 0, 1000, 55, alt, 0, 100)[1], 100);
  const lado = C.deslocarVista(90, 0, 1000, 55, alt, 100, 0); // olhando de lado, "direita" é o eixo z
  perto(lado[0], 0); perto(lado[2], 100);
  const cima = C.deslocarVista(0, 90, 1000, 55, alt, 0, 100); // olhando de cima, "para cima" na tela é para o fundo
  perto(cima[1], 0); perto(cima[2], -100);
});

test('a pessoa tem forma de gente (1700 mm), com partes arredondadas, e não se desmonta ao mudar de lugar', () => {
  const partes = c => c.ambiente.filter(p => p.papel === 'pessoa');
  const largo = C.montar(correr(2, sup('Trilho Duplo 1055', 1)), { cenario: 'varanda-sala:gesso', paredeAParede: false });
  const justo = C.montar(correr(2, sup('Trilho Duplo 1055', 1)), { cenario: 'varanda-sala:gesso' });
  const p = partes(largo);
  assert.ok(p.length >= 14, String(p.length));
  for (const nome of ['cabeca', 'cabelo', 'pescoco', 'tronco', 'quadril', 'braco-esq', 'braco-dir', 'mao-esq', 'mao-dir', 'perna-esq', 'perna-dir', 'sapato-esq', 'sapato-dir']) assert.ok(p.some(x => x.id === `pessoa-${nome}`), nome);
  assert.ok(p.every(x => (x.forma === 'esfera' || x.forma === 'cone') && /^#[0-9a-f]{6}$/i.test(x.cor)));
  perto(Math.max(...p.map(x => x.y + x.h / 2)), 1700, 5); perto(Math.min(...p.map(x => x.y - x.h / 2)), 0, 5);
  const relativo = c => { const r = partes(c).find(x => x.id === 'pessoa-tronco'); return partes(c).map(x => [x.id, Math.round(x.x - r.x), x.y, Math.round(x.z - r.z)]); };
  assert.deepEqual(relativo(justo), relativo(largo));
});

test('palha: o revestimento com "palha" no nome vira trama opaca e fina no lugar do vidro', () => {
  const vidroDe = revestimento => C.montar(dados({ revestimento }), {}).folhas[0].caixas.find(x => x.tipo === 'vidro');
  const p = vidroDe('Palha Sextavada Natural');
  assert.equal(p.trama, true);
  assert.equal(p.opacidade, 1);
  assert.equal(p.d, 1.2);
  assert.equal(p.cor, '#c8a672');
  assert.equal(vidroDe('Palha Sextavada Algodão').cor, '#e6dcc6');
  const v = vidroDe('Vidro Incolor');
  assert.equal(v.trama, undefined);
  assert.equal(v.d, 4);
});

test('palha: receita de acabamento troca o tom, mas não deixa a trama transparente nem com veios', () => {
  const aparencias = { aparencias: [{ lista: 'revestimento', nome: 'Palha Sextavada Natural', tipo: 'madeira', cor: '#aa8855' }], cores: [] };
  const p = C.montar(dados({ revestimento: 'Palha Sextavada Natural', aparencias }), {}).folhas[0].caixas.find(x => x.tipo === 'vidro');
  assert.equal(p.trama, true);
  assert.equal(p.opacidade, 1);
  assert.equal(p.madeira, undefined);
});

// ----- 3D no quadro do orçamento: furos nas folhas (comFuros) -----
const comFurosGiro = (extra = {}) => {
  const d = dados(extra);
  d.geo.altura = 1000; d.geo.largura = 400; d.geo.folhas = d.geo.folhas.map(() => folha({ largura: 400, ladoFuro: 'Esquerda' }));
  d.geo.furos = { lista: [100, 900], referenciaInvertida: false };
  return d;
};
const furosDe = f => f.caixas.filter(c => c.tipo === 'furo');

test('furos: sem comFuros a cena continua sem furo nenhum', () => {
  assert.equal(furosDe(C.montar(comFurosGiro(), { cenario: 'armario' }).folhas[0]).length, 0);
});

test('furos: com comFuros aparecem no lado e na altura da folha', () => {
  const f = furosDe(C.montar(comFurosGiro(), { cenario: 'armario', comFuros: true }).folhas[0]);
  assert.deepStrictEqual(f.map(c => c.y), [900, 100]);
  assert.ok(f.every(c => c.x < 0));
});

test('furos: no par cada folha fura no lado de fora', () => {
  const d = comFurosGiro({ pares: true });
  d.geo.folhas = [folha({ largura: 400, ladoFuro: 'Esquerda' }), folha({ largura: 400, ladoFuro: 'Direita' })];
  d.lados = ['Esquerda', 'Direita'];
  const c = C.montar(d, { cenario: 'armario', comFuros: true });
  assert.deepStrictEqual(c.folhas.map(f => furosDe(f).length), [2, 2]);
  assert.ok(furosDe(c.folhas[0]).every(x => x.x < 0));
  assert.ok(furosDe(c.folhas[1]).every(x => x.x > 0));
});

test('furos: inverter o lado de abrir leva o furo junto', () => {
  const f = furosDe(C.montar(comFurosGiro(), { cenario: 'armario', comFuros: true, invertido: true }).folhas[0]);
  assert.equal(f.length, 2);
  assert.ok(f.every(c => c.x > 0));
});

test('distância do puxador chega à folha da cena; virar a folha espelha o puxador de topo/base', () => {
  const Cena2 = require('../js/apresentacao_cena.js');
  const dados = (posicoes, distancias, frente = 'Porta de giro') => ({
    frente, qtd: 1, pares: false, lados: ['Esquerda'], vao: { altura: 2000, largura: 600 }, correr: { comSistema: false, trilhos: [] },
    geo: { altura: 2000, largura: 600, puxadorReal: true, folhas: [{ largura: 600, posicoes, distancias, puxadorTotal: false }], puxador: { tem: true, tipo: 'sobreposto', tamanho: 200 }, furos: { lista: [] } }
  });
  const pux = (d, e) => Cena2.montar(d, { cenario: 'armario', ...e }).folhas[0].caixas.find(c => c.tipo === 'puxador');
  assert.strictEqual(pux(dados(['Lateral Direita Superior'], [300])).y, 2000 - 400);
  const reto = pux(dados(['Topo Centro'], [50], 'Porta basculante'));
  assert.strictEqual(reto.x, -600 / 2 + 150);
  const virado = pux(dados(['Topo Centro'], [50]), { invertido: true });
  assert.strictEqual(virado.x, 600 / 2 - 150);
});
