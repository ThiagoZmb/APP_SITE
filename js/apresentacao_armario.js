// ==========================================================================
// Apresentação 3D: MOVER O ARMÁRIO (puro, sem DOM). O armário é montado sempre no mesmo referencial (o do
// "armário": costas em z = -P, centrado em x = 0, altura original); a posição é uma transformação só.
// Estado = { parede: 'fundo'|'esquerda'|'direita', pos: centro ao longo da parede (x no fundo, z nas laterais),
// h: quanto subiu (ou desceu) da altura original }. Sala = { V, P, painel, largura, frente, altura,
// ext: { esq, dir } (quanto o armário ocupa para cada lado), yMin, yMax }. Nada é gravado.
// Spec: docs/superpowers/specs/2026-12-03-armario-mover-3d-design.md
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ApresentacaoArmario = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ASSENTO = 80;        // mm: perto da altura original, assenta nela
  const APOIADO = 60;        // mm do piso: abaixo disso há sombra de contato
  const ANGULO = { fundo: 0, esquerda: 90, direita: -90 }; // graus em volta de y; a frente olha para o ambiente
  const SENTIDO = { fundo: 1, esquerda: -1, direita: 1 };  // quanto o x do armário anda ao longo da parede
  const RAIO_PESSOA = 270, VISTA_MAXIMA = 70, GIRO = 100, GIRO_MINIMO = 60;
  const ORIGEM = Object.freeze({ parede: 'fundo', pos: 0, h: 0 });

  const entre = (v, a, b) => Math.min(Math.max(v, a), b);
  const paredeDe = e => (e && ANGULO[e.parede] !== undefined ? e.parede : 'fundo');

  function limites(sala, parede) {
    const { esq, dir } = sala.ext, meia = sala.largura / 2;
    let posMin, posMax;
    if (parede === 'fundo') { posMin = -meia + esq; posMax = meia - dir; }
    else { // o canto do fundo fica do lado direito do armário na parede esquerda, e do esquerdo na direita
      const noCanto = parede === 'esquerda' ? dir : esq, naPonta = parede === 'esquerda' ? esq : dir;
      posMin = -sala.P + noCanto; posMax = sala.frente - naPonta;
    }
    return { posMin, posMax: Math.max(posMin, posMax), hMin: -Math.max(0, sala.yMin), hMax: Math.max(0, sala.altura - sala.yMax) };
  }

  function ajustar(sala, estado) {
    const parede = paredeDe(estado), l = limites(sala, parede);
    const numero = x => (Number.isFinite(Number(x)) ? Number(x) : 0);
    const pos = entre(Math.round(numero(estado && estado.pos)) || 0, l.posMin, l.posMax);
    let h = Math.round(numero(estado && estado.h)) || 0;
    h = Math.abs(h) <= ASSENTO ? 0 : entre(h, l.hMin, l.hMax);
    return { parede, pos, h: h || 0 };
  }
  const noLugar = e => !e || (paredeDe(e) === 'fundo' && Math.abs(e.pos) < 1 && Math.abs(e.h) < 1);

  // ----- referencial do armário <-> mundo -----
  function transformacao(sala, estado) {
    const parede = paredeDe(estado), meia = sala.largura / 2, angulo = ANGULO[parede];
    if (parede === 'fundo') return { angulo, x: estado.pos, y: estado.h, z: 0 };
    return { angulo, x: (parede === 'esquerda' ? -1 : 1) * (meia - sala.P), y: estado.h, z: estado.pos };
  }
  const quartos = { 0: [1, 0], 90: [0, 1], [-90]: [0, -1] }; // [cos, sen] exatos
  function direcao(t, v) {
    const [c, s] = quartos[t.angulo];
    return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
  }
  function paraMundo(t, p) {
    const r = direcao(t, p);
    return [r[0] + t.x, r[1] + t.y, r[2] + t.z];
  }
  function paraLocal(t, p) {
    const [c, s] = quartos[t.angulo], x = p[0] - t.x, y = p[1] - t.y, z = p[2] - t.z;
    return [x * c - z * s, y, x * s + z * c];
  }

  // ----- arrastar -----
  // ponto das paredes apontado pelo raio, com os planos afastados k das paredes (a fundura do ponto segurado).
  // Vale a parede vista por dentro; passando do canto sem nenhuma (a lateral está escondida), segue nela.
  function alvoDoRaio(sala, o, d, k) {
    const x = sala.largura / 2 - k, z = -sala.P + k, achados = [];
    const em = t => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
    const tFundo = d[2] < 0 ? (z - o[2]) / d[2] : -1;
    const fundo = tFundo > 0 ? em(tFundo) : null;
    if (fundo && Math.abs(fundo[0]) <= x + 1e-6) achados.push({ t: tFundo, parede: 'fundo', ao: fundo[0], y: fundo[1] });
    [['esquerda', -1], ['direita', 1]].forEach(([parede, lado]) => {
      if (!(d[0] * lado > 0)) return;
      const t = (lado * x - o[0]) / d[0];
      if (!(t > 0)) return;
      const p = em(t);
      if (p[2] >= z - 1e-6) achados.push({ t, parede, ao: p[2], y: p[1] });
    });
    if (achados.length) {
      const { parede, ao, y } = achados.sort((a, b) => a.t - b.t)[0];
      return { parede, ao, y };
    }
    if (!fundo) return null;
    return { parede: fundo[0] > 0 ? 'direita' : 'esquerda', ao: z + Math.abs(fundo[0]) - x, y: fundo[1] };
  }

  // guarda onde o armário foi segurado (no referencial dele), para o ponto seguir o ponteiro mesmo trocando de parede
  function pegar(sala, estado, o, d, ponto) {
    const local = paraLocal(transformacao(sala, estado), ponto);
    const k = entre(local[2] + sala.P, 0, sala.largura / 2 - 100);
    const r = alvoDoRaio(sala, o, d, k), mesma = r && r.parede === paredeDe(estado);
    return { k, lx: mesma ? SENTIDO[r.parede] * (r.ao - estado.pos) : local[0], ly: mesma ? r.y - estado.h : local[1] };
  }
  function arrastar(sala, p, o, d) {
    const r = alvoDoRaio(sala, o, d, p.k);
    return r ? ajustar(sala, { parede: r.parede, pos: r.ao - SENTIDO[r.parede] * p.lx, h: r.y - p.ly }) : null;
  }

  // ----- porta de giro junto ao canto -----
  // distância da dobradiça (x no referencial do armário) à parede vizinha daquele lado; sem parede, infinito
  function folgaDaDobradica(sala, estado, lado, x) {
    const parede = paredeDe(estado), esq = lado === 'Esquerda', meia = sala.largura / 2;
    if (parede === 'fundo') return esq ? estado.pos + x + meia : meia - (estado.pos + x);
    if (parede === 'esquerda') return esq ? Infinity : estado.pos - x + sala.P;
    return esq ? estado.pos + x + sala.P : Infinity;
  }
  // quanto a porta abre (graus) sem a ponta, ou o puxador (saliência à frente), passar da folga
  function anguloGiro(folga, largura, saliencia) {
    let a = GIRO;
    while (a > GIRO_MINIMO && -largura * Math.cos(a * Math.PI / 180) + saliencia * Math.sin(a * Math.PI / 180) > folga) a--;
    return a;
  }

  // ----- pessoa: no lugar de sempre; sai quando o armário o ocupa ou ela fica na frente dele -----
  function posicaoPessoa(sala, estado) {
    const t = transformacao(sala, estado), meia = sala.largura / 2, caixa = sala.V / 2 + sala.painel, ao = sala.V / 2 + 650;
    const noPiso = ([x, z]) => Math.abs(x) <= meia - 300 && z >= -sala.P + 250 && z <= sala.frente - 100;
    const fora = ([x, z], ate) => { // fora do armário e do que há à frente dele até "ate"
      const l = paraLocal(t, [x, 0, z]);
      return !(Math.abs(l[0]) < caixa + RAIO_PESSOA && l[2] > -sala.P - RAIO_PESSOA && l[2] < ate);
    };
    const doArmario = x => { const p = paraMundo(t, [x, 0, 350]); return [p[0], p[2]]; };
    const paraOFundo = paredeDe(estado) === 'esquerda' ? 1 : -1; // numa lateral, de preferência para o lado do canto do fundo: tapa menos
    const lugares = [[-ao, 350], doArmario(paraOFundo * ao), doArmario(-paraOFundo * ao), [-meia + 400, sala.frente - 500], [meia - 400, sala.frente - 500], [0, sala.frente - 200],
      [meia - 400, -sala.P + 260], [-meia + 400, -sala.P + 260]].filter(noPiso);
    // sem lugar fora da frente do armário (muito largo), aceita ficar à frente, afastada; nunca fora do piso
    const [x, z] = lugares.find(p => fora(p, Infinity)) || lugares.find(p => fora(p, 600)) || [0, sala.frente - 200];
    return { x: Math.round(x), z: Math.round(z) };
  }

  // ----- vistas -----
  // az pensado para a parede do fundo (0 = Frente) levado para a parede do armário, sempre por dentro do cômodo
  function azimute(parede, az) {
    const a = ANGULO[parede] || 0;
    if (!a) return az;
    return a - Math.sign(a) * Math.abs(az);
  }
  const veDeFrente = (parede, az) => Math.abs((((az - (ANGULO[parede] || 0)) % 360) + 540) % 360 - 180) <= VISTA_MAXIMA;
  // vista de fora, a parede lateral some: nunca fica entre quem olha e o armário
  const paredesEscondidas = (sala, x) => ({ esquerda: x < -sala.largura / 2, direita: x > sala.largura / 2 });
  function foco(sala, estado, centro) {
    const p = paraMundo(transformacao(sala, estado), [centro.x, centro.y - estado.h / 2, centro.z]);
    return [p[0], Math.max(500, p[1]), p[2]];
  }

  // contorno no chão para a sombra de contato; suspenso = null
  function apoio(sala, estado) {
    if (sala.yMin + estado.h > APOIADO) return null;
    const t = transformacao(sala, estado), x = sala.V / 2 + sala.painel;
    const cantos = [[-x, -sala.P], [x, -sala.P], [-x, 0], [x, 0]].map(([a, b]) => paraMundo(t, [a, 0, b]));
    const faixa = i => cantos.map(c => c[i]);
    return { x1: Math.min(...faixa(0)), x2: Math.max(...faixa(0)), z1: Math.min(...faixa(2)), z2: Math.max(...faixa(2)) };
  }

  // acertos do raio, do mais perto ao mais longe: o que é do armário (porta e vidro inclusive) vale; parede e piso seguram
  function noAcerto(acertos) {
    for (const { object: o } of acertos) {
      if (!o.isMesh || o.visible === false) continue;
      const d = o.userData || {};
      if (d.armario || d.folha !== undefined) return true;
      if (d.pessoa || d.contorno || (o.material && o.material.transparent)) continue;
      return false;
    }
    return false;
  }

  return { ORIGEM, ASSENTO, limites, ajustar, noLugar, transformacao, direcao, paraMundo, paraLocal, alvoDoRaio, pegar, arrastar,
    folgaDaDobradica, anguloGiro, posicaoPessoa, azimute, veDeFrente, paredesEscondidas, foco, apoio, noAcerto };
});
