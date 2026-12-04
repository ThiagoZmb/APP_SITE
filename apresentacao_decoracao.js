// ==========================================================================
// Apresentação 3D: DECORAÇÃO do cenário Armário (puro, sem DOM). Calcula os objetos de dentro do armário, as peças do
// cômodo e o enquadramento; quem desenha é apresentacao3d.js. Tudo em mm, sem arquivo externo e sem nenhum dinheiro.
// Spec: docs/superpowers/specs/2026-12-04-cenario-armario-realista-design.md
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./apresentacao_armario.js') : raiz.ApresentacaoArmario);
  if (noNode) module.exports = lib;
  else raiz.ApresentacaoDecoracao = lib;
})(typeof self !== 'undefined' ? self : this, function (Armario) {
  'use strict';

  const BORDA = 30, ENTRE = 40, FOLGA = 30; // mm: da lateral, entre grupos e até a prateleira de cima
  const VAO_MINIMO = 150, LARGURA_MINIMA = 200;
  const LIVROS = ['#7b3b34', '#2f4a63', '#c9b27c', '#41584a', '#d8d2c6'];
  const ROUPAS = ['#e9e6e0', '#39465a', '#8a5a4a', '#a9b4a6', '#2e3033', '#c7a98c'];

  // ----- grupos postos em pé sobre a prateleira: cada um devolve { w, pecas } a partir de x (borda esquerda) -----
  const peca = (forma, cor, x, y0, z, w, h, d, extra) => ({ forma, cor, x: x + w / 2, y: y0 + h / 2, z, w, h, d, ...extra });
  const GRUPOS = [
    function livros(x, y0, z, alto, fundo) {
      const d = Math.min(180, fundo), pecas = [];
      let ate = x;
      [30, 38, 28, 40, 32].forEach((w, i) => {
        pecas.push(peca('caixa', LIVROS[i], ate, y0, z, w, Math.min(alto, [270, 245, 300, 225, 260][i]), d));
        ate += w + 2;
      });
      return { w: ate - 2 - x, pecas };
    },
    function pratos(x, y0, z, alto, fundo) {
      const w = Math.min(240, fundo), h = Math.min(alto, 90);
      return { w, pecas: [peca('cone', '#eceae4', x, y0, z, w, h, w, { base: 0.8 })] };
    },
    function caixa(x, y0, z, alto, fundo) {
      return { w: 260, pecas: [peca('caixa', '#a88f72', x, y0, z, 260, Math.min(alto, 180), Math.min(300, fundo))] };
    },
    function vaso(x, y0, z, alto, fundo) {
      const w = Math.min(130, fundo);
      return { w, pecas: [peca('cone', '#5f7f86', x, y0, z, w, Math.min(alto, 260), w, { base: 0.6 })] };
    }
  ];

  function enfileirar(V, y0, alto, z, fundo, comeco) {
    const pecas = [], fim = V / 2 - BORDA;
    let x = -V / 2 + BORDA, recusados = 0;
    for (let i = comeco; recusados < GRUPOS.length; i++) {
      const g = GRUPOS[i % GRUPOS.length](x, y0, z, alto, fundo);
      if (x + g.w > fim) { recusados++; continue; }
      recusados = 0;
      pecas.push(...g.pecas);
      x += g.w + ENTRE;
    }
    return pecas;
  }

  function pendurar(V, y0, cabideiro, z, fundo) {
    const topo = cabideiro.y - cabideiro.h / 2 - 20, h = Math.min(900, topo - y0 - FOLGA), pecas = [];
    if (h < 250) return pecas;
    for (let x = -V / 2 + BORDA, i = 0; x + 32 <= V / 2 - BORDA; x += 74, i++) {
      const alto = h * [1, 0.82, 0.93, 0.76][i % 4];
      pecas.push(peca('caixa', ROUPAS[i % ROUPAS.length], x, topo - alto, z, 32, alto, Math.min(420, fundo)));
    }
    return pecas;
  }

  // objetos nos vãos entre base, prateleiras e topo do móvel; sem prateleira (gaveta) não há onde pôr
  function interior({ pecas, V }) {
    const prateleira = pecas.find(p => p.id.startsWith('movel-prateleira'));
    if (!prateleira || !(V >= LARGURA_MINIMA)) return [];
    const planos = pecas.filter(p => /^movel-(prateleira|base|topo)/.test(p.id)).sort((a, b) => a.y - b.y);
    const cabideiro = pecas.find(p => p.id === 'cabideiro'), z = prateleira.z, fundo = prateleira.d;
    const saida = [];
    for (let i = 0; i + 1 < planos.length; i++) {
      const y0 = planos[i].y + planos[i].h / 2, y1 = planos[i + 1].y - planos[i + 1].h / 2;
      if (y1 - y0 < VAO_MINIMO) continue;
      const aqui = cabideiro && cabideiro.y > y0 && cabideiro.y < y1;
      saida.push(...(aqui ? pendurar(V, y0, cabideiro, z, fundo) : enfileirar(V, y0, y1 - y0 - FOLGA, z, fundo, i)));
    }
    return saida.map((p, i) => ({ id: `deco-int-${i}`, papel: 'deco', ...p, doArmario: true }));
  }

  // ----- cômodo: rodapé, vaso com planta e quadro na parede do fundo -----
  // o armário muda de lugar; o que ficaria dentro dele (o grupo inteiro) fica marcado como oculto
  function dentroDoArmario(sala, estado, p) {
    const t = Armario.transformacao(sala, estado);
    const cantos = [[-sala.ext.esq, -sala.P], [sala.ext.dir, -sala.P], [-sala.ext.esq, 0], [sala.ext.dir, 0]].map(([x, z]) => Armario.paraMundo(t, [x, 0, z]));
    const cruza = (c, meio, i) => c - meio < Math.max(...cantos.map(k => k[i])) && c + meio > Math.min(...cantos.map(k => k[i]));
    return cruza(p.x, p.w / 2, 0) && cruza(p.z, p.d / 2, 2) && p.y - p.h / 2 < sala.yMax + estado.h && p.y + p.h / 2 > sala.yMin + estado.h;
  }

  function comodo({ sala, estado }) {
    const meia = sala.largura / 2, P = sala.P, fundo = sala.frente + P, zMeio = (sala.frente - P) / 2;
    const parte = (id, grupo, forma, cor, x, y, z, w, h, d, extra) => ({ id, grupo, papel: 'deco', forma, cor, x, y, z, w, h, d, ...extra });
    const rodape = (id, x, z, w, d) => parte(`deco-rodape-${id}`, null, 'caixa', '#f4f2ee', x, 40, z, w, 80, d);
    const xv = sala.ext.dir + 420, zv = -P + 280, xq = -(sala.ext.esq + 650);
    // o quadro acompanha a altura do móvel, para não sair cortado do que a câmera mostra
    const alto = sala.yMax - sala.yMin, yq = Math.max(700, Math.min(1500, (sala.yMin + sala.yMax) / 2 + 0.75 * alto - 250));
    // folhas em volta do vaso: [x, y, z, largura, altura, inclinação em graus, tom]
    const folhas = [[0, 640, 0, 170, 520, 0, '#4f6e41'], [-105, 560, 30, 130, 400, 28, '#5d7f4b'], [108, 575, -25, 130, 420, -26, '#466339'],
      [-45, 600, -80, 120, 430, 12, '#688a54'], [60, 520, 85, 140, 330, -14, '#587947'], [-130, 450, -30, 110, 280, 50, '#4a683c'], [135, 455, 40, 110, 270, -48, '#63854f']];
    const planta = folhas.map(([dx, y, dz, w, h, graus, cor], i) => parte(i ? `deco-planta-${i}` : 'deco-planta', 'vaso', 'esfera', cor, xv + dx, y, zv + dz, w, h, w * 0.7, { inclinado: graus }));
    const pecas = [
      rodape('fundo', 0, -P + 8, sala.largura, 16), rodape('esq', -meia + 8, zMeio, 16, fundo), rodape('dir', meia - 8, zMeio, 16, fundo),
      parte('deco-vaso', 'vaso', 'cone', '#b9674a', xv, 190, zv, 300, 380, 300, { base: 0.68 }),
      ...planta,
      parte('deco-quadro', 'quadro', 'caixa', '#3b332c', xq, yq, -P + 14, 600, 440, 28),
      parte('deco-quadro-tela', 'quadro', 'caixa', '#b7c4c2', xq, yq, -P + 31, 530, 370, 6)
    ].filter(p => Math.abs(p.x) + p.w / 2 <= meia + 0.5);
    const tapados = new Set(pecas.filter(p => p.grupo && dentroDoArmario(sala, estado, p)).map(p => p.grupo));
    return pecas.map(({ grupo, ...p }) => ({ ...p, oculta: tapados.has(grupo) }));
  }

  // distância da câmera para o móvel ocupar dois terços da altura do quadro (ou 80% da largura, se for largo);
  // móvel baixo conta como de 700 mm, para sobrar lugar às cotas em volta
  function distancia({ w, h, p }, fovGraus, aspecto) {
    const meioV = fovGraus * Math.PI / 360, tanV = Math.tan(meioV), tanH = tanV * (aspecto > 0 ? aspecto : 1);
    return Math.max(Math.max(h, 700) / 2 / (2 / 3) / tanV, w / 2 / 0.8 / tanH) + p;
  }

  // preferências do cenário guardadas no navegador: o que faltar ou vier errado cai no padrão
  const PISOS = ['madeira', 'porcelanato', 'liso'];
  function preferencias(bruto) {
    const b = bruto || {};
    return { pisoArmario: PISOS.includes(b.pisoArmario) ? b.pisoArmario : 'madeira', objetos: b.objetos !== false };
  }

  // luz de janela do cenário: pensada para o armário na parede do fundo e girada junto com ele
  const SOL = [4800, 4200, 2600];
  function solDoArmario(angulo) {
    const a = angulo * Math.PI / 180, [x, y, z] = SOL;
    return [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
  }

  return { interior, comodo, distancia, preferencias, solDoArmario };
});
