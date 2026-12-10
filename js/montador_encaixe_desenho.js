// ==========================================================================
// Montador de móveis: o desenho de cada tipo de encaixe (os cartões da guia Encaixes).
// PURO até `svg`: pela posição REAL das duas peças descobre de onde se olha (de frente, de cima ou de lado), em que
// canto (ou T) elas se encontram, e monta os polígonos de cada tipo. O desenho é esquemático (não está em escala).
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode ? fabrica(require('../calculo/movel.js'), require('../calculo/movel_encaixes.js')) : fabrica(raiz.Movel, raiz.MovelEncaixes);
  if (noNode) module.exports = lib;
  else raiz.MontadorEncaixeDesenho = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Encaixes) {
  'use strict';

  const LARGURA = 72, ALTURA = 56;         // área da frente do desenho
  const CHAPA = 15, CHAPA_FUNDO = 8;       // espessura desenhada
  const FUNDURA = { x: 13, y: -10 };       // para onde vai a perspectiva (para cima e à direita)
  const FOLGA = 0.5;                       // mm

  // de onde se olha: u = para a direita na figura; v = para cima (sinal -1: o eixo cresce para baixo na figura)
  const VISTAS = {
    frente: { u: 'x', v: 'y', sinal: 1, sufixo: '' },
    cima: { u: 'x', v: 'z', sinal: -1, sufixo: ' (visto de cima)' },
    lado: { u: 'z', v: 'y', sinal: 1, sufixo: ' (visto de lado)' }
  };
  const vistaDe = eixos => !eixos.includes('z') ? 'frente' : !eixos.includes('y') ? 'cima' : 'lado';

  // dirH: para que lado a peça deitada sai da peça em pé (+1 direita, -1 esquerda, 0 os dois);
  // dirV: para que lado a peça em pé sai da deitada (+1 para cima, -1 para baixo, 0 os dois)
  const H_NOME = { frente: ['esquerdo', 'direito'], cima: ['esquerdo', 'direito'], lado: ['traseiro', 'dianteiro'] };
  const V_NOME = { frente: ['superior', 'inferior'], cima: ['traseiro', 'dianteiro'], lado: ['superior', 'inferior'] };
  const H_T = { frente: ['à esquerda', 'à direita'], cima: ['à esquerda', 'à direita'], lado: ['atrás', 'na frente'] };
  const V_T = { frente: ['em cima', 'embaixo'], cima: ['atrás', 'na frente'], lado: ['em cima', 'embaixo'] };
  function nomeDoLocal(vista, dirH, dirV) {
    const h = dirH === 1 ? 0 : 1, v = dirV === -1 ? 0 : 1;
    const texto = dirH && dirV ? `Canto ${V_NOME[vista][v]} ${H_NOME[vista][h]}`
      : dirH ? `Encontro em T ${H_T[vista][h]}`
      : dirV ? `Encontro em T ${V_T[vista][v]}`
      : 'Cruzamento no meio';
    return texto + VISTAS[vista].sufixo;
  }

  // onde e como as duas peças do encontro estão. Pecas: [0] cor 1 (a que fica em pé na figura), [1] cor 2.
  function descrever(movel, encontro) {
    // sem os encaixes escolhidos: o lugar não muda quando a pessoa troca o tipo
    const blocos = Movel.resolver({ ...movel, encaixes: [] }).blocos;
    const a = Movel.blocoLogico(blocos, encontro.a), b = Movel.blocoLogico(blocos, encontro.b);
    if (!a || !b) return null;
    const ca = Encaixes.eixoDaChapa(a), cb = Encaixes.eixoDaChapa(b);
    const paralelo = ca === cb;
    const vista = vistaDe(paralelo ? [ca, ca === 'x' ? 'y' : ca === 'y' ? 'x' : 'y'] : [ca, cb]);
    const { u, v, sinal } = VISTAS[vista];
    const alto = q => sinal === 1 ? [q[v + '0'], q[v + '1']] : [-q[v + '1'], -q[v + '0']];
    if (paralelo) {
      const emPe = ca === u;
      const meio = q => emPe ? (q[u + '0'] + q[u + '1']) / 2 : -(alto(q)[0] + alto(q)[1]) / 2;
      return { encontro, vista, paralelo, emPe, aPrimeiro: meio(a) <= meio(b), pecas: [a, b], rotulo: 'Face com face' + VISTAS[vista].sufixo };
    }
    const [pe, deitada] = ca === u ? [a, b] : [b, a];
    const [pe0, pe1] = alto(pe), [d0, d1] = alto(deitada);
    const acima = pe1 > d1 + FOLGA, abaixo = pe0 < d0 - FOLGA;
    const direita = deitada[u + '1'] > pe[u + '1'] + FOLGA, esquerda = deitada[u + '0'] < pe[u + '0'] - FOLGA;
    const dirV = acima && !abaixo ? 1 : abaixo && !acima ? -1 : 0;
    const dirH = direita && !esquerda ? 1 : esquerda && !direita ? -1 : 0;
    return { encontro, vista, paralelo, dirH, dirV, pecas: [pe, deitada], rotulo: nomeDoLocal(vista, dirH, dirV) };
  }

  const retangulo = (cor, x0, x1, y0, y1) => ({ cor, pontos: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
  const espessura = bloco => bloco.tipo === 'fundo' ? CHAPA_FUNDO : CHAPA;

  function paralelas(d, tipo) {
    const [a, b] = d.pecas, ea = espessura(a), eb = espessura(b);
    // trocar quem passa troca a ordem das chapas (a que passa vai para fora)
    const aPrimeiro = tipo === d.encontro.padrao || !['a', 'b'].includes(tipo) ? d.aPrimeiro : !d.aPrimeiro;
    const passaA = tipo === 'a';
    const comprimento = d.emPe ? ALTURA : LARGURA, curta = 12;
    const inicio = ((d.emPe ? LARGURA : ALTURA) - ea - eb) / 2;
    const ponto = (c, t) => d.emPe ? [t, c] : [c, t];
    const contato = inicio + (aPrimeiro ? ea : eb), sentido = aPrimeiro ? 1 : -1;
    if (tipo === 'canal') {
      const rasgo = contato + sentido * eb / 2, ponta = contato + sentido * eb;
      const borda = contato - sentido * ea, fim = comprimento - curta;
      const p = (cor, pontos) => ({ cor, pontos: pontos.map(([c, t]) => ponto(c, t)) });
      return { poligonos: [
        p(2, [[0, contato], [curta, contato], [curta, rasgo], [fim, rasgo], [fim, contato], [comprimento, contato], [comprimento, ponta], [0, ponta]]),
        p(1, [[curta, borda], [fim, borda], [fim, rasgo], [curta, rasgo]])
      ], linhas: [] };
    }
    const faixa = (cor, de, esp, passa) => {
      const c0 = passa ? 0 : curta, c1 = passa ? comprimento : comprimento - curta;
      return d.emPe ? retangulo(cor, de, de + esp, c0, c1) : retangulo(cor, c0, c1, de, de + esp);
    };
    const fa = faixa(1, aPrimeiro ? inicio : inicio + eb, ea, passaA);
    const fb = faixa(2, aPrimeiro ? inicio + ea : inicio, eb, !passaA);
    const linhas = tipo === 'sobreposto'
      ? [[ponto(comprimento / 2, contato + sentido * eb), ponto(comprimento / 2, contato - sentido * ea / 2)]] : [];
    return { poligonos: aPrimeiro ? [fa, fb] : [fb, fa], linhas };
  }

  // polígonos (coordenadas da figura, y para baixo) do tipo pedido
  function formas(d, tipo) {
    if (d.paralelo) return paralelas(d, tipo);
    const [pe, deitada] = d.pecas, ev = espessura(pe), eh = espessura(deitada);
    const vx0 = d.dirH === 1 ? 0 : d.dirH === -1 ? LARGURA - ev : (LARGURA - ev) / 2;
    const hy0 = d.dirV === -1 ? 0 : d.dirV === 1 ? ALTURA - eh : (ALTURA - eh) / 2;
    const vx1 = vx0 + ev, hy1 = hy0 + eh;
    const peInteira = () => retangulo(1, vx0, vx1, 0, ALTURA);
    const deitadaInteira = () => retangulo(2, 0, LARGURA, hy0, hy1);
    // a peça coberta para na face da que passa (e vira duas quando a atravessa de um lado ao outro)
    const peCortada = () => [d.dirV !== -1 && retangulo(1, vx0, vx1, 0, hy0), d.dirV !== 1 && retangulo(1, vx0, vx1, hy1, ALTURA)].filter(Boolean);
    const deitadaCortada = () => [d.dirH !== 1 && retangulo(2, 0, vx0, hy0, hy1), d.dirH !== -1 && retangulo(2, vx1, LARGURA, hy0, hy1)].filter(Boolean);
    const idPasso = tipo === 'a' ? d.encontro.a : tipo === 'b' ? d.encontro.b : null;

    if (tipo === '45') {
      const h = d.dirH || 1, v = d.dirV || -1;
      const [fora, dentro] = h === 1 ? [vx0, vx1] : [vx1, vx0];
      const [cima, baixo] = v === -1 ? [hy0, hy1] : [hy1, hy0];
      const longeY = v === -1 ? ALTURA : 0, longeX = h === 1 ? LARGURA : 0;
      return { poligonos: [
        { cor: 1, pontos: [[fora, cima], [dentro, baixo], [dentro, longeY], [fora, longeY]] },
        { cor: 2, pontos: [[fora, cima], [longeX, cima], [longeX, baixo], [dentro, baixo]] }
      ], linhas: [] };
    }
    const fundoEmPe = pe.tipo === 'fundo';
    if (tipo === 'canal') {
      // a outra peça passa; o fundo entra num rasgo dela, um pouco para dentro da ponta
      const entra = (fundoEmPe ? eh : ev) / 2;
      if (fundoEmPe) {
        const x = vx0 + (d.dirH || 1) * 9;
        const [y0, y1] = d.dirV === 1 ? [0, hy0 + entra] : [hy1 - entra, ALTURA];
        return { poligonos: [deitadaInteira(), retangulo(1, x, x + ev, y0, y1)], linhas: [] };
      }
      const y = hy0 - (d.dirV || -1) * 9;
      const [x0, x1] = d.dirH === -1 ? [0, vx0 + entra] : [vx1 - entra, LARGURA];
      return { poligonos: [peInteira(), retangulo(2, x0, x1, y, y + eh)], linhas: [] };
    }
    const pePassa = tipo === 'sobreposto' ? fundoEmPe : idPasso === pe.id;
    const poligonos = pePassa ? [peInteira(), ...deitadaCortada()] : [deitadaInteira(), ...peCortada()];
    const linhas = [];
    if (tipo === 'sobreposto') {
      // o parafuso: atravessa o fundo e entra na outra peça
      if (pePassa) {
        const y = (hy0 + hy1) / 2, h = d.dirH || 1;
        linhas.push(h === 1 ? [[vx0, y], [vx1 + 12, y]] : [[vx1, y], [vx0 - 12, y]]);
      } else {
        const x = (vx0 + vx1) / 2, v = d.dirV || -1;
        linhas.push(v === -1 ? [[x, hy0], [x, hy1 + 12]] : [[x, hy1], [x, hy0 - 12]]);
      }
    }
    return { poligonos, linhas };
  }

  // as faces de lado e de cima que a perspectiva mostra, a partir do polígono da frente
  function laterais(pontos) {
    const area = pontos.reduce((s, [x, y], i) => { const [x2, y2] = pontos[(i + 1) % pontos.length]; return s + x * y2 - x2 * y; }, 0);
    const sinal = area > 0 ? 1 : -1, faces = [];
    pontos.forEach(([x, y], i) => {
      const [x2, y2] = pontos[(i + 1) % pontos.length];
      const nx = sinal * (y2 - y), ny = -sinal * (x2 - x);
      if (nx * FUNDURA.x + ny * FUNDURA.y <= 0) return;
      faces.push({ topo: Math.abs(ny) > Math.abs(nx), pontos: [[x, y], [x2, y2], [x2 + FUNDURA.x, y2 + FUNDURA.y], [x + FUNDURA.x, y + FUNDURA.y]] });
    });
    return faces;
  }

  // elemento <svg> do desenho (null onde não há SVG, como no DOM de teste)
  function svg(doc, desenho) {
    if (!doc.createElementNS) return null;
    const NS = 'http://www.w3.org/2000/svg';
    const no = (tag, atributos) => {
      const n = doc.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, String(v));
      return n;
    };
    const raizSvg = no('svg', { viewBox: `-3 ${FUNDURA.y - 3} ${LARGURA + FUNDURA.x + 6} ${ALTURA - FUNDURA.y + 6}`, class: 'mv-enc-svg', 'aria-hidden': 'true', focusable: 'false' });
    const poligono = (pontos, classe) => raizSvg.appendChild(no('polygon', { points: pontos.map(p => p.join(',')).join(' '), class: classe }));
    const faces = desenho.poligonos.flatMap(p => laterais(p.pontos).map(f => ({ ...f, cor: p.cor })));
    // lados primeiro e topos por cima (o topo de uma peça cobre o lado da vizinha); as frentes por último
    for (const f of faces.sort((a, b) => a.topo - b.topo)) poligono(f.pontos, `mv-enc-p${f.cor} ${f.topo ? 'mv-enc-topo' : 'mv-enc-lado'}`);
    for (const p of desenho.poligonos) poligono(p.pontos, `mv-enc-p${p.cor}`);
    for (const [[x1, y1], [x2, y2]] of desenho.linhas) raizSvg.appendChild(no('line', { x1, y1, x2, y2, class: 'mv-enc-parafuso' }));
    return raizSvg;
  }

  return { descrever, formas, svg };
});
