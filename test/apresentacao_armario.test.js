// Mover o armário no 3D: contas puras (parede, posição, altura, cantos, troca de parede, pessoa) e a cena.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../js/apresentacao_armario.js');
const C = require('../js/apresentacao_cena.js');
const Cotas = require('../js/apresentacao_cotas.js');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const perto = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
const pontoPerto = (a, b, tol = 1) => a.forEach((x, i) => perto(x, b[i], tol));

// porta de 800: parede do fundo de 3200, móvel de 600 de fundo
const SALA = { V: 800, P: 600, painel: 18, largura: 3200, frente: 3000, altura: 2700, ext: { esq: 418, dir: 418 }, yMin: 0, yMax: 2178 };
const em = (parede, pos = 0, h = 0) => ({ parede, pos, h });
const mundo = (e, p) => A.paraMundo(A.transformacao(SALA, e), p);

test('no lugar original a transformação não muda nada', () => {
  pontoPerto(mundo(A.ORIGEM, [120, 900, -300]), [120, 900, -300]);
  assert.equal(A.noLugar(A.ORIGEM), true);
  assert.equal(A.noLugar(em('fundo', 10)), false);
});

test('nas laterais as costas encostam na parede e a frente olha para o ambiente', () => {
  pontoPerto(mundo(em('esquerda', 900), [0, 100, -600]), [-1600, 100, 900]);   // costas
  pontoPerto(mundo(em('esquerda', 900), [0, 100, 0]), [-1000, 100, 900]);      // frente para +x
  pontoPerto(mundo(em('esquerda', 900), [418, 0, -600]), [-1600, 0, 482]);     // lado direito do armário vai ao fundo do cômodo
  pontoPerto(mundo(em('direita', 900), [0, 100, -600]), [1600, 100, 900]);
  pontoPerto(mundo(em('direita', 900), [0, 100, 0]), [1000, 100, 900]);
  pontoPerto(mundo(em('direita', 900), [-418, 0, -600]), [1600, 0, 482]);
  pontoPerto(mundo(em('fundo', 300, 250), [0, 0, -600]), [300, 250, -600]);
});

test('paraLocal desfaz paraMundo; direcao não leva a translação', () => {
  for (const e of [em('fundo', 200, 100), em('esquerda', 700, 50), em('direita', 1200)]) {
    const t = A.transformacao(SALA, e);
    pontoPerto(A.paraLocal(t, A.paraMundo(t, [33, 444, -55])), [33, 444, -55], 1e-6);
  }
  pontoPerto(A.direcao(A.transformacao(SALA, em('esquerda', 700)), [100, 0, 0]), [0, 0, -100], 1e-6);
});

test('não atravessa os cantos, o chão nem o alto da parede', () => {
  perto(A.ajustar(SALA, em('fundo', -9999)).pos, -1600 + 418);
  perto(A.ajustar(SALA, em('fundo', 9999)).pos, 1600 - 418);
  for (const parede of ['esquerda', 'direita']) {
    perto(A.ajustar(SALA, em(parede, -9999)).pos, -600 + 418);
    perto(A.ajustar(SALA, em(parede, 9999)).pos, 3000 - 418);
  }
  assert.equal(A.ajustar(SALA, em('fundo', 0, -500)).h, 0);
  assert.equal(A.ajustar(SALA, em('fundo', 0, 9999)).h, 2700 - 2178);
});

test('curso que sai do vão conta de um lado só, no lado certo de cada parede', () => {
  const sala = { ...SALA, ext: { esq: 900, dir: 418 } };
  perto(A.ajustar(sala, em('fundo', -9999)).pos, -1600 + 900);
  perto(A.ajustar(sala, em('esquerda', -9999)).pos, -600 + 418); // na esquerda é o lado direito que vai ao canto
  perto(A.ajustar(sala, em('direita', -9999)).pos, -600 + 900);
});

test('perto da altura original assenta; o aéreo desce até o chão', () => {
  assert.equal(A.ajustar(SALA, em('fundo', 0, 60)).h, 0);
  assert.equal(A.ajustar(SALA, em('fundo', 0, 200)).h, 200);
  const aereo = { ...SALA, yMin: 1432, yMax: 2368 };
  assert.equal(A.ajustar(aereo, em('fundo', 0, -9999)).h, -1432);
  assert.equal(A.ajustar(aereo, em('fundo', 0, -50)).h, 0);
  assert.equal(A.ajustar(aereo, em('fundo', 0, -300)).h, -300);
});

// raio de um olho para um ponto
const raio = (olho, alvo) => [olho, alvo.map((x, i) => x - olho[i])];

test('o raio escolhe a parede vista por dentro', () => {
  const olho = [0, 1500, 2500];
  let r = A.alvoDoRaio(SALA, ...raio(olho, [300, 1000, -600]), 0);
  assert.equal(r.parede, 'fundo'); perto(r.ao, 300); perto(r.y, 1000);
  r = A.alvoDoRaio(SALA, ...raio(olho, [-1600, 900, 800]), 0);
  assert.equal(r.parede, 'esquerda'); perto(r.ao, 800); perto(r.y, 900);
  r = A.alvoDoRaio(SALA, ...raio(olho, [1600, 900, 400]), 0);
  assert.equal(r.parede, 'direita'); perto(r.ao, 400);
});

test('de fora da parede lateral (escondida), passar do canto leva a ela', () => {
  const olho = [2600, 1500, 4500];
  const r = A.alvoDoRaio(SALA, ...raio(olho, [2100, 1000, -600]), 0);
  assert.equal(r.parede, 'direita'); perto(r.ao, -600 + 500);
  assert.equal(A.alvoDoRaio(SALA, ...raio(olho, [200, 1000, -600]), 0).parede, 'fundo');
  assert.equal(A.alvoDoRaio(SALA, [0, 1500, 2000], [0, 0, 1], 0), null);
});

test('arrastar: sem andar fica onde está; andando acompanha; no canto troca de parede', () => {
  const olho = [0, 1500, 4000], ponto = [100, 1200, 0]; // na frente do armário
  const p = A.pegar(SALA, A.ORIGEM, ...raio(olho, ponto), ponto);
  assert.deepEqual(A.arrastar(SALA, p, ...raio(olho, ponto)), A.ORIGEM);
  const andou = A.arrastar(SALA, p, ...raio(olho, [500, 1200, 0]));
  assert.equal(andou.parede, 'fundo'); perto(andou.pos, 400); assert.equal(andou.h, 0);
  const subiu = A.arrastar(SALA, p, ...raio(olho, [100, 1600, 0]));
  perto(subiu.h, 400);
  const lado = A.arrastar(SALA, p, ...raio(olho, [-1400, 1200, 400]));
  assert.equal(lado.parede, 'esquerda'); assert.ok(lado.pos >= -600 + 418);
  const dir = A.arrastar(SALA, p, ...raio(olho, [1400, 1200, 900]));
  assert.equal(dir.parede, 'direita');
});

test('junto ao canto a porta de giro abre menos, sem entrar na parede', () => {
  perto(A.folgaDaDobradica(SALA, A.ORIGEM, 'Esquerda', -400), 1200);
  perto(A.folgaDaDobradica(SALA, em('fundo', -1182), 'Esquerda', -400), 18);
  perto(A.folgaDaDobradica(SALA, em('esquerda', -182), 'Direita', 400), 18);
  assert.equal(A.folgaDaDobradica(SALA, em('esquerda', -182), 'Esquerda', -400), Infinity);
  perto(A.folgaDaDobradica(SALA, em('direita', -182), 'Esquerda', -400), 18);
  assert.equal(A.anguloGiro(1200, 800, 30), 100);
  assert.equal(A.anguloGiro(Infinity, 800, 30), 100);
  const a = A.anguloGiro(18, 800, 30);
  assert.ok(a < 91 && a >= 80, String(a));
  assert.ok(-800 * Math.cos(a * Math.PI / 180) + 30 * Math.sin(a * Math.PI / 180) <= 18);
});

test('a pessoa fica no lugar de sempre e sai quando o armário o ocupa ou fica na frente dele', () => {
  assert.deepEqual(A.posicaoPessoa(SALA, A.ORIGEM), { x: -1050, z: 350 });
  for (const e of [em('fundo', -1182), em('esquerda', 350), em('direita', 350), em('esquerda', 2500), em('fundo', 1182)]) {
    const p = A.posicaoPessoa(SALA, e);
    const [lx, , lz] = A.paraLocal(A.transformacao(SALA, e), [p.x, 0, p.z]);
    assert.ok(Math.abs(lx) >= 400 + 260 || lz < -600 - 260, `${e.parede} ${e.pos}: ${lx} ${lz}`);
    assert.ok(Math.abs(p.x) <= 1600 - 250 && p.z >= -600 + 200, `${e.parede} ${e.pos}: ${p.x} ${p.z}`);
  }
});

test('a pessoa nunca sai do piso, nem com armário largo numa lateral', () => {
  const sala = { ...SALA, V: 3000, P: 600, largura: 9000, altura: 2900, ext: { esq: 1518, dir: 1518 } };
  for (const e of [em('esquerda', 1518), em('direita', 1518), em('esquerda', 900), em('fundo', 2900)]) {
    const p = A.posicaoPessoa(sala, A.ajustar(sala, e)), onde = JSON.stringify([e, p]);
    assert.ok(Math.abs(p.x) <= sala.largura / 2 - 300 && p.z >= -sala.P + 250 && p.z <= sala.frente - 100, onde);
    const l = A.paraLocal(A.transformacao(sala, A.ajustar(sala, e)), [p.x, 0, p.z]);
    assert.ok(!(Math.abs(l[0]) < 1500 + 18 + 270 && l[2] > -600 - 270 && l[2] < 600), `dentro ou colado no armário: ${onde}`);
  }
});

test('vistas: Frente e Perspectiva seguem a parede; a lateral de fora some', () => {
  assert.equal(A.azimute('fundo', 28), 28); assert.equal(A.azimute('fundo', 0), 0);
  assert.equal(A.azimute('esquerda', 0), 90); assert.equal(A.azimute('direita', 0), -90);
  assert.equal(A.azimute('esquerda', 28), 62); assert.equal(A.azimute('direita', 28), -62);
  assert.equal(A.veDeFrente('esquerda', 28), true);
  assert.equal(A.veDeFrente('direita', 28), false);
  assert.equal(A.veDeFrente('fundo', 90), false);
  assert.deepEqual(A.paredesEscondidas(SALA, 2400), { esquerda: false, direita: true });
  assert.deepEqual(A.paredesEscondidas(SALA, -2400), { esquerda: true, direita: false });
  assert.deepEqual(A.paredesEscondidas(SALA, 0), { esquerda: false, direita: false });
});

test('sombra de contato só com o armário no chão, no contorno dele', () => {
  const a = A.apoio(SALA, em('esquerda', 900));
  perto(a.x1, -1600); perto(a.x2, -1000); perto(a.z1, 900 - 418); perto(a.z2, 900 + 418);
  assert.equal(A.apoio(SALA, em('fundo', 0, 300)), null);
  assert.equal(A.apoio({ ...SALA, yMin: 1432 }, A.ORIGEM), null);
  assert.ok(A.apoio({ ...SALA, yMin: 1432 }, em('fundo', 0, -1432)));
});

test('Ctrl + clique pega o armário pelo móvel ou pela porta; parede e piso não', () => {
  const acerto = (dados, extra) => ({ object: { isMesh: true, visible: true, userData: dados, material: {}, ...extra } });
  assert.equal(A.noAcerto([acerto({ armario: true })]), true);
  assert.equal(A.noAcerto([acerto({ pessoa: true }), acerto({ armario: true, folha: 0 }, { material: { transparent: true } })]), true);
  assert.equal(A.noAcerto([acerto({}, { visible: false }), acerto({ armario: true })]), true);
  assert.equal(A.noAcerto([acerto({}), acerto({ armario: true })]), false);
  assert.equal(A.noAcerto([]), false);
});

// ----- cena -----
const folha = () => ({ largura: 800, posicoes: [], puxadorTotal: false, ladoFuro: '' });
const dados = (extra = {}, n = 1) => ({
  frente: 'Porta de giro', qtd: n, pares: false,
  geo: { correr: false, altura: 2100, largura: 800, folhas: Array.from({ length: n }, folha), gap: 0, sobraVao: 0, divH: 0, divV: 0,
    puxador: { tem: false, tipo: 'sobreposto', tamanho: 0 }, furos: { lista: [], referenciaInvertida: false }, trilhoSup: null, trilhoInf: null },
  lados: Array(n).fill('Esquerda'), vao: { altura: 2100, largura: 800 }, correr: { comSistema: false, trilhos: [] },
  revestimento: '', corRevestimento: '', ...extra
});
const correr = (n, qtd, vao) => {
  const d = dados({ frente: 'Porta de Correr', correr: { comSistema: true, trilhos: [{ nome: 'Trilho Superior', qtd, classe: 'Trilho superior' }] } }, n);
  d.geo.correr = true; d.vao = { altura: 2133, largura: vao || 800 * n - 30 * (n - 1) };
  return d;
};
const ids = c => c.ambiente.map(p => p.id);

test('cena: paredes laterais só no cenário Armário', () => {
  const c = C.montar(dados(), {});
  assert.ok(ids(c).includes('parede-lado-esq') && ids(c).includes('parede-lado-dir'));
  assert.ok(c.armario && A.noLugar(c.armario.estado));
  const fundo = c.ambiente.find(p => p.id === 'parede-fundo');
  assert.equal(fundo.w, 800 + 2 * 1200); // a largura de hoje
  const esq = c.ambiente.find(p => p.id === 'parede-lado-esq');
  perto(esq.x + esq.w / 2, -fundo.w / 2);
  assert.ok(esq.z + esq.d / 2 >= 3000);
  for (const outra of [C.montar(correr(2, 2), { cenario: 'vao' }), C.montar(correr(2, 2), { cenario: 'varanda-sala:gesso' })]) {
    assert.equal(outra.armario, null);
    assert.ok(!ids(outra).some(i => i.startsWith('parede-lado')) && !outra.ambiente.some(p => p.doArmario));
  }
});

test('cena: móvel, prateleiras, cabideiro e trilhos são do armário; piso, paredes e pessoa não', () => {
  const c = C.montar(correr(2, 2), {});
  const dele = c.ambiente.filter(p => p.doArmario).map(p => p.id);
  for (const i of ['movel-lado-esq', 'movel-topo', 'movel-prateleira-alta', 'trilho-sup']) assert.ok(dele.includes(i), i);
  assert.ok(C.montar(dados({}), {}).ambiente.every(p => !!p.doArmario === (p.papel === 'movel' || p.papel === 'trilho' || p.id === 'cabideiro')));
  assert.ok(!c.ambiente.some(p => p.doArmario && ['piso', 'parede', 'pessoa'].includes(p.papel)));
});

test('cena: mover não muda o móvel no referencial dele, ajusta aos limites e leva a pessoa', () => {
  const antes = C.montar(dados(), {}), depois = C.montar(dados(), { armario: { parede: 'esquerda', pos: -9999, h: 0 } });
  const movel = c => c.ambiente.filter(p => p.doArmario);
  assert.deepEqual(movel(depois), movel(antes));
  assert.deepEqual(depois.folhas.map(f => f.origem), antes.folhas.map(f => f.origem));
  assert.equal(depois.armario.estado.parede, 'esquerda');
  perto(depois.armario.estado.pos, -600 + 418);
  const tronco = c => c.ambiente.find(p => p.id === 'pessoa-tronco');
  assert.equal(tronco(antes).x, -1050); assert.equal(tronco(antes).z, 350);
  assert.notEqual(tronco(depois).z, 350);
});

test('cena: basculante e gaveta partem da própria altura e assentam no chão', () => {
  const basc = C.montar(dados({ frente: 'Porta basculante', lados: ['Topo'] }), { armario: { parede: 'fundo', pos: 0, h: -9999 } });
  const base = Math.min(...basc.ambiente.filter(p => p.doArmario).map(p => p.y - p.h / 2));
  perto(base + basc.armario.estado.h, 0);
  const gav = dados({ frente: 'Frente de gaveta' }); gav.geo.altura = 250;
  assert.equal(C.montar(gav, { armario: { parede: 'direita', pos: 300, h: -9999 } }).armario.estado.h, 0);
});

test('cena: no canto a porta de giro não entra na parede; longe dele abre 100 graus', () => {
  const longe = C.montar(dados(), {});
  assert.equal(Math.abs(C.poses(longe, [1])[0].angulo), 100);
  const canto = C.montar(dados(), { armario: { parede: 'fundo', pos: -9999, h: 0 } });
  const f = canto.folhas[0], t = canto.armario.t;
  assert.ok(Math.abs(C.poses(canto, [1])[0].angulo) < 100);
  for (let dx = -400; dx <= 400; dx += 100) {
    const p = A.paraMundo(t, C.aplicarPose([f.origem[0] + dx, f.origem[1], f.origem[2]], C.poses(canto, [1])[0]));
    assert.ok(p[0] >= -1600 - 0.5, String(p[0]));
  }
});

test('cena: correr que sai do vão reserva o curso da folha no canto', () => {
  const d = correr(1, 1, 800);
  const c = C.montar(d, { armario: { parede: 'fundo', pos: -9999, h: 0 } });
  const f = c.folhas[0], p = C.poses(c, [1])[0];
  assert.ok(f.origem[0] + p.dx - f.largura / 2 + c.armario.estado.pos >= -c.armario.sala.largura / 2 - 0.5);
  assert.ok(c.armario.sala.ext.esq > 1000);
});

test('cotas acompanham o armário', () => {
  const antes = Cotas.cotas(C.montar(dados(), {}));
  const c = C.montar(dados(), { armario: { parede: 'esquerda', pos: 900, h: 0 } });
  const depois = Cotas.cotas(c);
  depois.forEach((cota, i) => {
    pontoPerto(cota.de, A.paraMundo(c.armario.t, antes[i].de));
    pontoPerto(cota.ate, A.paraMundo(c.armario.t, antes[i].ate));
    assert.equal(cota.texto, antes[i].texto);
  });
});

test('tela: script carregado antes da cena, botões, Ctrl + clique e nada gravado', () => {
  for (const pagina of ['orcamentos.html', 'ambientes.html']) {
    const h = ler(pagina), a = h.indexOf('<script src="js/apresentacao_armario.js');
    assert.ok(a > 0 && a < h.indexOf('<script src="js/apresentacao_cena.js'), pagina);
  }
  const js = ler('js/apresentacao3d.js');
  for (const t of ["'Mover armário'", "'Voltar ao lugar'", 'Armario.pegar(', 'Armario.arrastar(', 'Armario.noAcerto(', 'Armario.paredesEscondidas(', 'Armario.azimute(', 'Armario.paraLocal(', 'Armario.apoio(']) assert.ok(js.includes(t), t);
  assert.doesNotMatch(ler('js/apresentacao_armario.js'), /fetch\(|XMLHttpRequest|innerHTML|localStorage|document\.|R\$|valor|preco|preço|desconto/i);
});
