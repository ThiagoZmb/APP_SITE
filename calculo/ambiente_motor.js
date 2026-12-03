// ==========================================================================
// Ambientes importados do 3D: MOTOR (PURO). Leva o ambiente ao sistema local do encaixe, ajusta ao vão do item
// (paredes e pisos esticam; móvel só se desloca), depois às medidas digitadas no cômodo (a digitada é a final) e
// esconde o móvel que não couber. Peças no formato de apresentacao_ambientes.js.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./ambiente_formato.js') : raiz.AmbienteFormato,
    noNode ? require('./ambiente_moveis.js') : raiz.AmbienteMoveis);
  if (noNode) module.exports = lib;
  else raiz.AmbienteMotor = lib;
})(typeof self !== 'undefined' ? self : this, function (Formato, Moveis) {
  'use strict';

  const PASSAGEM = { divisoria: [-600, 600], vao: [-600, 600], armario: [0, 900] };
  const ENCOSTADO = 100, SOBRA = 20, MAXIMO = 15000, FOLGA = 300, PASSO = 20; // mm

  const sinal = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
  // afasta (d > 0) ou aproxima (d < 0) um valor do eixo central, sem nunca atravessá-lo
  const abrir = (v, lado, d) => (lado < 0 ? Math.min(0, v - d) : Math.max(0, v + d));
  // move um limite do cômodo: o que está nele ou além anda junto; ao encolher, o que sobraria para fora é aparado
  const mover = (v, limite, novo, lado) => {
    const d = novo - limite;
    if ((v - limite) * lado >= -1) return v + d;
    return (v - novo) * lado > 0 ? novo : v;
  };

  const tiposDe = ambiente => ambiente.encaixes.map(e => e.tipo);
  const cruza = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1) > SOBRA;
  const caixaDe = (m, dx = 0, dz = 0) => ({ x1: m.x + dx - m.w / 2, x2: m.x + dx + m.w / 2, y1: m.y, y2: m.y + m.h, z1: m.z + dz - m.d / 2, z2: m.z + dz + m.d / 2 });
  const toca = (b, p) => cruza(b.x1, b.x2, p.x1, p.x2) && cruza(b.y1, b.y2, p.y1, p.y2) && cruza(b.z1, b.z2, p.z1, p.z2);
  const naPassagem = (b, p) => cruza(b.x1, b.x2, p.x1, p.x2) && cruza(b.z1, b.z2, p.z1, p.z2) && b.y1 < p.y2;

  // Quanto os móveis escolhidos podem andar no piso, juntos, na direção pedida: um eixo de cada vez (encostou num, segue
  // deslizando no outro). Não entram em parede nem na passagem, nem saem do cômodo; o que já estava assim não piora.
  function arrastar(montagem, ids, dx, dz) {
    const { paredes, passagem, sala } = montagem.limites;
    const escolhidos = montagem.moveis.filter(m => m.visivel && ids.includes(m.id));
    const pode = (x, z) => escolhidos.every(m => {
      const de = caixaDe(m), b = caixaDe(m, x, z);
      if (b.x1 < Math.min(sala.esq, de.x1) - SOBRA || b.x2 > Math.max(sala.dir, de.x2) + SOBRA) return false;
      if (b.z1 < Math.min(sala.fundo, de.z1) - SOBRA || b.z2 > Math.max(sala.frente, de.z2) + SOBRA) return false;
      if (paredes.some(p => toca(b, p) && !toca(de, p))) return false;
      return !(m.h > 30 && naPassagem(b, passagem) && !naPassagem(de, passagem));
    });
    const ate = (alvo, livre) => {
      const total = Math.max(-MAXIMO, Math.min(MAXIMO, Number(alvo) || 0));
      let feito = 0;
      while (feito !== total) {
        const prox = Math.abs(total - feito) <= PASSO ? total : feito + sinal(total) * PASSO;
        if (!livre(prox)) break;
        feito = prox;
      }
      return Math.round(feito);
    };
    const x = ate(dx, v => pode(v, 0));
    return { dx: x, dz: ate(dz, v => pode(x, v)) };
  }

  function montar(ambiente, opcoes) {
    const { tipo, vao, base = 0, medidas = {}, piso = '', ocultos = [], deslocados = {} } = opcoes;
    const enc = ambiente.encaixes.find(e => e.tipo === tipo);
    if (!enc) return null;
    const topo = base + vao.altura, dW = (vao.largura - enc.largura) / 2, dH = topo - enc.altura;
    const emX = (v, lado) => abrir(v, lado, dW);
    const emPonto = v => (v ? emX(v, sinal(v)) : 0); // o que está bem no meio fica no meio
    const emY = v => (v >= enc.altura ? v + dH : dH < 0 ? Math.min(v, topo) : v);

    // 1 e 2: sistema local e ajuste ao vão
    const caixas = ambiente.estrutura.map(p => {
      const b = Formato.paraLocal(p, enc);
      return { id: p.id, classe: p.classe, material: p.material,
        x1: emX(b.x1, b.x1 >= 0 ? 1 : -1), x2: emX(b.x2, b.x2 > 0 ? 1 : -1),
        y1: emY(b.y1), y2: emY(b.y2), z1: b.z1, z2: b.z2 };
    });
    const c = enc.comodo;
    const atual = { esq: emX(c.esq, -1), dir: emX(c.dir, 1), frente: c.frente, fundo: c.fundo, teto: emY(c.teto) };
    const moveis = ambiente.moveis.map(m => {
      const tam = Moveis.CATALOGO[m.tipo].tamanhos[m.tamanho];
      const giro = (m.giro - enc.giro + 360) % 360, deLado = giro === 90 || giro === 270;
      let [x, z] = Formato.pontoLocal(m.x, m.z, enc);
      x = emPonto(x);
      // só o que pende do teto ou está acima do vão acompanha a altura; móvel alto de chão fica no piso
      const y = m.tipo === 'luminaria' || m.y > enc.altura ? m.y + dH : m.y;
      return { ...m, x, y, z, giro, w: deLado ? tam.d : tam.w, d: deLado ? tam.w : tam.d, h: tam.h };
    });

    // 3: medidas do cômodo (a digitada é a final)
    const pedida = (v, min, padrao) => (Number(v) > 0 ? Math.min(MAXIMO, Math.max(min, Math.round(Number(v)))) : padrao);
    const largura = pedida(medidas.largura, vao.largura + 200, atual.dir - atual.esq);
    const meio = (largura - (atual.dir - atual.esq)) / 2;
    const novo = {
      esq: atual.esq - meio, dir: atual.dir + meio,
      frente: pedida(medidas.frente, 600, atual.frente), fundo: -pedida(medidas.fundo, 600, -atual.fundo),
      teto: pedida(medidas.teto, topo, atual.teto)
    };
    const eixos = [['esq', 'x', -1], ['dir', 'x', 1], ['frente', 'z', 1], ['fundo', 'z', -1], ['teto', 'y', 1]];
    eixos.forEach(([nome, e, lado]) => {
      if (Math.abs(novo[nome] - atual[nome]) < 1e-9) return;
      caixas.forEach(b => [`${e}1`, `${e}2`].forEach(k => { b[k] = mover(b[k], atual[nome], novo[nome], lado); }));
      const meia = e === 'x' ? 'w' : e === 'z' ? 'd' : null;
      moveis.forEach(m => {
        const borda = e === 'y' ? m.y + m.h : m[e] + lado * m[meia] / 2;
        if ((borda - atual[nome]) * lado >= -ENCOSTADO) m[e] += novo[nome] - atual[nome];
      });
    });

    // 4: caixas -> peças (piso e forro viram planos de uma face)
    const pecas = [];
    const paredes = [];
    caixas.forEach(b => {
      const plana = b.classe === 'piso' || b.classe === 'forro';
      const w = b.x2 - b.x1, h = b.y2 - b.y1, d = b.z2 - b.z1;
      if (w <= 0.5 || d <= 0.5 || (!plana && h <= 0.5)) return;
      const p = { id: b.id, papel: b.classe, material: b.classe === 'piso' && piso ? piso : b.material,
        x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2, z: (b.z1 + b.z2) / 2, w, h, d };
      if (b.classe === 'piso') Object.assign(p, { y: b.y2, h: 0, forma: 'plano', normal: '+y' });
      if (b.classe === 'forro') Object.assign(p, { y: b.y1, h: 0, forma: 'plano', normal: '-y' });
      if (b.classe === 'parede') paredes.push(b);
      pecas.push(p);
    });

    // 5: móveis; o que atravessa parede ou entra na passagem some
    const passagem = { x1: -vao.largura / 2, x2: vao.largura / 2, y2: topo, z1: PASSAGEM[tipo][0], z2: PASSAGEM[tipo][1] };
    const batendo = m => { const b = caixaDe(m); return m.h > 30 && (paredes.some(p => toca(b, p)) || naPassagem(b, passagem)); };
    const naoCouberam = [];
    const lista = moveis.map(original => {
      // lugar mexido pelo usuário; se o vão ou o cômodo mudou e ali não cabe mais, volta ao lugar do arquivo
      let m = original, desloc = { dx: 0, dz: 0 };
      const pedido = deslocados[original.id];
      if (pedido) {
        const mexido = { ...original, x: original.x + pedido.dx, z: original.z + pedido.dz };
        if (!batendo(mexido) || batendo(original)) { m = mexido; desloc = { dx: pedido.dx, dz: pedido.dz }; }
      }
      const bate = batendo(m);
      const rotulo = Moveis.CATALOGO[m.tipo].rotulo;
      const ligado = !ocultos.includes(m.id);
      if (bate && ligado) naoCouberam.push(rotulo);
      if (!bate && ligado) {
        const g = m.giro;
        Moveis.montar(m.tipo, m.tamanho).forEach(p => {
          const px = g === 90 ? p.z : g === 180 ? -p.x : g === 270 ? -p.z : p.x;
          const pz = g === 90 ? -p.x : g === 180 ? -p.z : g === 270 ? p.x : p.z;
          const deLado = g === 90 || g === 270;
          const q = { ...p, id: `${m.id}.${p.id}`, movelId: m.id, papel: 'movel', x: m.x + px, y: m.y + p.y, z: m.z + pz, w: deLado ? p.d : p.w, d: deLado ? p.w : p.d };
          if (q.eixo === 'z' && deLado) q.eixo = 'x';
          pecas.push(q);
        });
      }
      return { id: m.id, tipo: m.tipo, rotulo, coube: !bate, visivel: !bate && ligado, x: m.x, y: m.y, z: m.z, w: m.w, h: m.h, d: m.d, desloc };
    });

    const camera = { ...enc.camera, distancia: Math.max(enc.camera.distancia, vao.largura * 1.4) };
    const p = enc.passeio;
    // o passeio começa dentro do cômodo, mesmo que ele tenha sido encolhido
    const dentro = (v, de, ate) => Math.min(ate - FOLGA, Math.max(de + FOLGA, v));
    const passeio = { x: dentro(emPonto(p.x), novo.esq, novo.dir), z: dentro(p.z, novo.fundo, novo.frente), olharX: emPonto(p.olharX), olharZ: p.olharZ };
    return {
      pecas, camera, passeio, moveis: lista,
      limites: { paredes, passagem, sala: { esq: novo.esq, dir: novo.dir, fundo: novo.fundo, frente: novo.frente } },
      medidas: { teto: Math.round(novo.teto), largura: Math.round(novo.dir - novo.esq), frente: Math.round(novo.frente), fundo: Math.round(-novo.fundo) },
      avisos: naoCouberam.length ? [`Não coube: ${Array.from(new Set(naoCouberam)).join(', ')}.`] : []
    };
  }

  return { tiposDe, montar, arrastar };
});
