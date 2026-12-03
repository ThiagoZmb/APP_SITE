// Apoio dos testes da extração por pixels: desenha polígonos em mm (y para cima) numa imagem RGBA com antialias (supersampling),
// mais retângulos em px (linhas de cota e "textos").
function dentro(x, y, p) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}
// opc: { escala (px por mm), largura, altura (mm da seção), margem (px), contorno, vazados, extra:[{x,y,w,h}] (px),
//        transparente, invertida, extraSecoes:[{dx (px), contorno, vazados}] }
function desenhar(opc) {
  const e = opc.escala, M = opc.margem === undefined ? 24 : opc.margem;
  const W = opc.W || Math.ceil(opc.largura * e) + 2 * M, H = opc.H || Math.ceil(opc.altura * e) + 2 * M;
  const secoes = [{ dx: 0, contorno: opc.contorno, vazados: opc.vazados || [] }, ...(opc.extraSecoes || [])];
  const data = new Uint8ClampedArray(W * H * 4), S = opc.amostras || 4;
  const origem = { x: M, y: M + opc.altura * e };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let n = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const px = x + (i + 0.5) / S, py = y + (j + 0.5) / S;
      let m = (opc.extra || []).some(r => px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
      for (const s of secoes) {
        if (m) break;
        const mx = (px - origem.x - s.dx) / e, my = (origem.y - py) / e;
        m = dentro(mx, my, s.contorno) && !s.vazados.some(v => dentro(mx, my, v));
      }
      if (m) n++;
    }
    const cob = n / (S * S), k = 4 * (y * W + x);
    if (opc.transparente) { data[k] = data[k + 1] = data[k + 2] = 40; data[k + 3] = Math.round(255 * cob); }
    else {
      let v = Math.round(255 - 205 * cob);
      if (opc.invertida) v = 255 - v;
      data[k] = data[k + 1] = data[k + 2] = v; data[k + 3] = 255;
    }
  }
  const paraPx = (x, y) => [origem.x + x * e, origem.y - y * e];
  return { data, width: W, height: H, paraPx };
}

// ---- perfil de teste: 23 (altura) x 19,5 (largura), parede 1,1, canal do vidro 4,9 x 5 no topo, prateleira com dente e dente no topo ----
const CONTORNO = [[0, 0], [19.5, 0], [19.5, 23], [6.4, 23], [6.4, 18], [1.5, 18], [1.5, 23], [0, 23]];
const OCO = [[1.1, 1.1], [18.4, 1.1], [18.4, 5], [13.5, 5], [13.5, 8.4], [14.7, 8.4], [14.7, 6.2], [18.4, 6.2], [18.4, 21.9], [15, 21.9], [15, 18.6], [13.8, 18.6], [13.8, 21.9], [7.5, 21.9], [7.5, 16.9], [1.1, 16.9]];
const perfil = (escala, extra = {}) => desenhar({ escala, largura: 19.5, altura: 23, contorno: CONTORNO, vazados: [OCO], ...extra });
// linhas de cota (finas, com traços nas pontas) e blocos de "texto", fora da seção
function comCotas(escala, M = 90) {
  const e = escala, w = 19.5 * e, h = 23 * e;
  const extra = [
    { x: M, y: M + h + 30, w, h: 3 }, { x: M, y: M + h + 20, w: 3, h: 22 }, { x: M + w - 3, y: M + h + 20, w: 3, h: 22 },
    { x: M + w + 30, y: M, w: 3, h }, { x: M + w + 20, y: M, w: 22, h: 3 }, { x: M + w + 20, y: M + h - 3, w: 22, h: 3 }
  ];
  for (let i = 0; i < 4; i++) extra.push({ x: M + w / 2 - 50 + i * 26, y: M + h + 50, w: 18, h: 32 }, { x: M + w + 48, y: M + h / 2 - 50 + i * 26, w: 30, h: 18 });
  return perfil(escala, { margem: M, extra });
}

module.exports = { desenhar, perfil, comCotas, CONTORNO, OCO };
