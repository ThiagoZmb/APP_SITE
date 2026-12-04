// ==========================================================================
// Extração DETERMINÍSTICA da seção do perfil (ou trilho) a partir dos PIXELS de uma imagem do corte. Módulo PURO (Node e navegador,
// global PerfilPixels): recebe { data, width, height } em RGBA, sem canvas, sem rede e sem IA.
//
// analisar(img)   : cinza (transparência = branco) -> ampliação bilinear (até 4x; imagem grande é reduzida) -> limiar (Otsu para separar
//                   as classes, corte no meio das duas médias, ajustável) -> fechamento leve -> componentes conexos -> escolha do perfil
//                   (muita massa E grande nos dois sentidos: linhas de cota são finas e os textos são pequenos).
// extrair(an,opc) : contorno externo e vazados do componente escolhido (Douglas-Peucker ~0,9 px da imagem original), parede pela espessura
//                   do traço, canal do vidro (ponto clicado, ou reentrância única no topo) e a conta em mm, feita pelo mesmo
//                   montarProposta/validar de calculo/perfil_imagem.js, com cotas sintéticas = ALTURA e LARGURA digitadas.
// Se as escalas dos dois eixos não batem (altura/largura erradas, componente errado, cota encostada no desenho), NADA é proposto.
// Coordenadas de entrada e saída: pixels da imagem ORIGINAL (x para a direita, y para baixo). Medidas: mm.
// A imagem precisa estar na mesma orientação do cadastro; no perfil, o canal do vidro abre para CIMA.
// ==========================================================================
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./perfil_imagem'));
  else raiz.PerfilPixels = fabrica(raiz.PerfilImagem);
})(typeof self !== 'undefined' ? self : this, function (PI) {
  'use strict';

  const LADO_TRABALHO = 1600;     // maior lado da imagem de trabalho (px)
  const AMPLIA_MAX = 4;
  const CONTRASTE_MIN = 45;       // diferença mínima entre as médias de claro e escuro (0..255)
  const MEIOS_TONS_MAX = 0.3;     // acima disso é foto/degradê, não desenho
  const COMPONENTES_MAX = 3000;
  const LADO_MIN_PERFIL = 16;     // px da imagem original
  const TOL_ESCALA = 0.04, TOL_ESCALA_MAX = 0.08;
  const EPS_DP = [0.9, 0.65, 0.45];   // px da imagem original; tenta do mais limpo ao mais fiel até a seção passar na validação
  const VIDRO_MM = 4;
  const CANAL_AUTO = { larguraMin: 4, larguraMax: 10, profundidadeMin: 3 };

  const arred = (v, n = 2) => { const f = Math.pow(10, n); return Math.round(v * f) / f; };
  const fmt = v => String(arred(v, 2)).replace('.', ',');
  const mediana = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const falha = (etapa, erro, extra) => ({ ok: false, etapa, erros: [erro], avisos: [], ...(extra || {}) });

  // ----------------------------------------------------------------------------------------------------------------
  // cinza, reamostragem, limiar
  // ----------------------------------------------------------------------------------------------------------------
  function paraCinza({ data, width, height }) {
    const g = new Float32Array(width * height);
    for (let i = 0; i < g.length; i++) {
      const a = data[4 * i + 3] / 255;
      g[i] = (0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2]) * a + 255 * (1 - a);
    }
    return g;
  }
  function reamostrar(g, W, H, f) {
    const w = Math.max(1, Math.round(W * f)), h = Math.max(1, Math.round(H * f)), r = new Uint8Array(w * h);
    if (f >= 1) { // bilinear (centro do pixel -> centro do pixel)
      for (let y = 0; y < h; y++) {
        const sy = Math.min(H - 1, Math.max(0, (y + 0.5) / f - 0.5)), y0 = Math.floor(sy), y1 = Math.min(H - 1, y0 + 1), ty = sy - y0;
        for (let x = 0; x < w; x++) {
          const sx = Math.min(W - 1, Math.max(0, (x + 0.5) / f - 0.5)), x0 = Math.floor(sx), x1 = Math.min(W - 1, x0 + 1), tx = sx - x0;
          const a = g[y0 * W + x0] * (1 - tx) + g[y0 * W + x1] * tx, b = g[y1 * W + x0] * (1 - tx) + g[y1 * W + x1] * tx;
          r[y * w + x] = Math.round(a * (1 - ty) + b * ty);
        }
      }
    } else { // redução: média da área
      for (let y = 0; y < h; y++) {
        const ya = Math.floor(y / f), yb = Math.min(H, Math.max(ya + 1, Math.floor((y + 1) / f)));
        for (let x = 0; x < w; x++) {
          const xa = Math.floor(x / f), xb = Math.min(W, Math.max(xa + 1, Math.floor((x + 1) / f)));
          let s = 0; for (let j = ya; j < yb; j++) for (let i = xa; i < xb; i++) s += g[j * W + i];
          r[y * w + x] = Math.round(s / ((yb - ya) * (xb - xa)));
        }
      }
    }
    return { g: r, w, h };
  }
  function otsu(hist, total) {
    let soma = 0; for (let i = 0; i < 256; i++) soma += i * hist[i];
    let sb = 0, nb = 0, melhor = -1, t = 127;
    for (let i = 0; i < 256; i++) {
      nb += hist[i]; if (!nb) continue;
      const nf = total - nb; if (!nf) break;
      sb += i * hist[i];
      const d = sb / nb - (soma - sb) / nf, v = nb * nf * d * d;
      if (v > melhor) { melhor = v; t = i; }
    }
    let s0 = 0, n0 = 0, s1 = 0, n1 = 0;
    for (let i = 0; i < 256; i++) { if (i <= t) { n0 += hist[i]; s0 += i * hist[i]; } else { n1 += hist[i]; s1 += i * hist[i]; } }
    return { t, escuro: n0 && n1 ? s0 / n0 : 0, claro: n0 && n1 ? s1 / n1 : 0 };   // uma classe só = sem contraste
  }

  // ----------------------------------------------------------------------------------------------------------------
  // morfologia e componentes
  // ----------------------------------------------------------------------------------------------------------------
  // janela quadrada de raio r, separável; fora da imagem não conta (nem para dilatar nem para erodir)
  function janela(a, w, h, r, dilatar) {
    const passa = (ent, n, m, passo, salto) => {
      const sai = new Uint8Array(ent.length), ac = new Int32Array(n + 1);
      for (let l = 0; l < m; l++) {
        const base = l * salto;
        for (let i = 0; i < n; i++) ac[i + 1] = ac[i] + ent[base + i * passo];
        for (let i = 0; i < n; i++) {
          const a0 = Math.max(0, i - r), a1 = Math.min(n, i + r + 1), s = ac[a1] - ac[a0];
          sai[base + i * passo] = dilatar ? (s > 0 ? 1 : 0) : (s === a1 - a0 ? 1 : 0);
        }
      }
      return sai;
    };
    return passa(passa(a, w, h, 1, w), h, w, w, 1);
  }
  const VIZ4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const VIZ8 = VIZ4.concat([[1, 1], [-1, -1], [1, -1], [-1, 1]]);
  function componentes(a, w, h, valor, viz) {
    const rot = new Int32Array(w * h).fill(-1), lista = [], pilha = new Int32Array(w * h);
    for (let s = 0; s < w * h; s++) {
      if (a[s] !== valor || rot[s] >= 0) continue;
      const id = lista.length, c = { id, n: 0, x0: w, y0: h, x1: -1, y1: -1 };
      let topo = 0; pilha[topo++] = s; rot[s] = id;
      while (topo) {
        const p = pilha[--topo], x = p % w, y = (p - x) / w;
        c.n++;
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        for (const [dx, dy] of viz) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const q = Y * w + X;
          if (a[q] === valor && rot[q] < 0) { rot[q] = id; pilha[topo++] = q; }
        }
      }
      lista.push(c);
    }
    return { rot, lista };
  }

  // moldura da própria imagem (borda de captura de tela): ocupa quase tudo e quase não tem massa
  const ehMoldura = (c, w, h) => (c.x1 - c.x0 + 1) >= 0.97 * w && (c.y1 - c.y0 + 1) >= 0.97 * h && c.n / (w * h) < 0.04;
  const pontuacao = c => c.n * Math.min(c.x1 - c.x0 + 1, c.y1 - c.y0 + 1);

  // ----------------------------------------------------------------------------------------------------------------
  // análise da imagem
  // ----------------------------------------------------------------------------------------------------------------
  // img: { data (RGBA), width, height }. opc: { ajusteLimiar (-100..100; positivo pega traços mais claros) }
  function analisar(img, opc) {
    const o = opc || {};
    if (!img || !img.data || !(img.width >= 8) || !(img.height >= 8) || img.data.length < img.width * img.height * 4) return falha('imagem', 'A imagem está vazia ou é pequena demais.');
    const W = img.width, H = img.height;
    const f = Math.max(W, H) > LADO_TRABALHO ? LADO_TRABALHO / Math.max(W, H) : Math.max(1, Math.min(AMPLIA_MAX, Math.floor(LADO_TRABALHO / Math.max(W, H))));
    const { g, w, h } = reamostrar(paraCinza(img), W, H, f);
    const histograma = () => { const r = new Float64Array(256); for (let i = 0; i < g.length; i++) r[g[i]]++; return r; };
    let hist = histograma(), ot = otsu(hist, g.length);
    // fundo escuro com linhas claras: o escuro é a maioria; inverte
    let escuros = 0; for (let i = 0; i <= ot.t; i++) escuros += hist[i];
    const invertida = ot.claro > ot.escuro && escuros / g.length > 0.55;
    if (invertida) { for (let i = 0; i < g.length; i++) g[i] = 255 - g[i]; hist = histograma(); ot = otsu(hist, g.length); }
    const contraste = ot.claro - ot.escuro;
    if (!(contraste >= CONTRASTE_MIN)) return falha('imagem', 'Não achei um perfil: a imagem está vazia ou sem contraste. Use o desenho do corte em linhas escuras sobre fundo claro.');
    let meios = 0; for (let i = 0; i < 256; i++) if (i > ot.escuro + 0.25 * contraste && i < ot.claro - 0.25 * contraste) meios += hist[i];
    if (meios / g.length > MEIOS_TONS_MAX) return falha('imagem', 'Não achei um perfil: a imagem parece uma foto ou um degradê. Use o desenho do corte, com traço bem definido.');
    const ajuste = Math.max(-100, Math.min(100, Number(o.ajusteLimiar) || 0));
    const limiar = Math.max(1, Math.min(254, (ot.escuro + ot.claro) / 2 + ajuste / 100 * contraste / 2 * 0.9));
    let mask = new Uint8Array(w * h);
    for (let i = 0; i < g.length; i++) mask[i] = g[i] < limiar ? 1 : 0;
    const r = f >= 3 ? 2 : 1;
    mask = janela(janela(mask, w, h, r, true), w, h, r, false);
    const cs = componentes(mask, w, h, 1, VIZ8);
    if (cs.lista.length > COMPONENTES_MAX) return falha('imagem', 'Não achei um perfil: a imagem tem ruído demais. Use o desenho do corte limpo (ou ajuste o limiar).');
    const minLado = LADO_MIN_PERFIL * f;
    const candidatos = cs.lista.filter(c => c.x1 - c.x0 + 1 >= minLado / 2 && c.y1 - c.y0 + 1 >= minLado / 2 && !ehMoldura(c, w, h)).sort((a, b) => pontuacao(b) - pontuacao(a));
    if (!candidatos.length || Math.max(candidatos[0].x1 - candidatos[0].x0, candidatos[0].y1 - candidatos[0].y0) < minLado) return falha('imagem', 'Não achei um perfil na imagem: nenhum desenho grande o bastante. Aproxime o corte ou ajuste o limiar.');
    return { ok: true, W, H, f, w, h, mask, rot: cs.rot, lista: cs.lista, candidatos, invertida };
  }

  // componente apontado por um clique (px originais): traço a até ~3 px; senão o menor candidato cuja caixa contém o ponto
  function componenteNoPonto(an, ponto) {
    const x = Math.round(ponto[0] * an.f), y = Math.round(ponto[1] * an.f), R = Math.max(2, Math.round(3 * an.f));
    const validos = new Set(an.candidatos.map(c => c.id));
    let melhor = null, dist = Infinity;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const X = x + i, Y = y + j;
      if (X < 0 || Y < 0 || X >= an.w || Y >= an.h) continue;
      const id = an.rot[Y * an.w + X], d = i * i + j * j;
      if (id >= 0 && validos.has(id) && d < dist) { dist = d; melhor = id; }
    }
    if (melhor !== null) return { id: melhor, noTraco: true };
    const dentro = an.candidatos.filter(c => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1)
      .sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0));
    return dentro.length ? { id: dentro[0].id, noTraco: false } : null;
  }
  // o que um clique significa com o componente `atual` escolhido: { tipo:'perfil', id } (trocar), { tipo:'canal' } (marcar o canal) ou null
  function classificarClique(an, atual, ponto) {
    const c = an && an.ok ? an.lista[atual] : null;
    if (!c) return null;
    const x = ponto[0] * an.f, y = ponto[1] * an.f, folga = 4 * an.f;
    const naCaixa = x >= c.x0 - folga && x <= c.x1 + folga && y >= c.y0 - folga && y <= c.y1 + folga;
    const alvo = componenteNoPonto(an, ponto);
    if (naCaixa) {
      // traço de OUTRO desenho que não está dentro do atual (ex.: duas seções coladas) troca; o resto é canal
      const o = alvo && alvo.noTraco && alvo.id !== atual ? an.lista[alvo.id] : null;
      if (o && !(o.x0 >= c.x0 && o.x1 <= c.x1 && o.y0 >= c.y0 && o.y1 <= c.y1)) return { tipo: 'perfil', id: alvo.id };
      return { tipo: 'canal' };
    }
    return alvo && alvo.id !== atual ? { tipo: 'perfil', id: alvo.id } : null;
  }

  // ----------------------------------------------------------------------------------------------------------------
  // geometria do componente escolhido
  // ----------------------------------------------------------------------------------------------------------------
  // Recorta o componente (margem de 2 px), tira contatos só pela diagonal, preenche furinhos e separa fora x vazados.
  function recortar(an, id) {
    const c = an.lista[id], M = 2, ox = c.x0 - M, oy = c.y0 - M, w = c.x1 - c.x0 + 1 + 2 * M, h = c.y1 - c.y0 + 1 + 2 * M;
    const m = new Uint8Array(w * h);
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (an.rot[y * an.w + x] === id) m[(y - oy) * w + x - ox] = 1;
    const semDiagonal = () => {
      let mudou = true;
      while (mudou) {
        mudou = false;
        for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
          const i = y * w + x, a = m[i], b = m[i + 1], cc = m[i + w], d = m[i + w + 1];
          if (a && d && !b && !cc) { m[i + 1] = 1; mudou = true; } else if (b && cc && !a && !d) { m[i] = 1; mudou = true; }
        }
      }
    };
    const minimo = Math.max(4, Math.round(2 * an.f * an.f)); // furo menor que ~2 px da imagem original é sujeira
    let fundo = null, fora = -1;
    for (let volta = 0; volta < 2; volta++) {
      semDiagonal();
      fundo = componentes(m, w, h, 0, VIZ4);
      fora = fundo.rot[0];
      let preencheu = false;
      for (let i = 0; i < m.length; i++) { const r = fundo.rot[i]; if (r >= 0 && r !== fora && fundo.lista[r].n < minimo) { m[i] = 1; preencheu = true; } }
      if (!preencheu) break;
    }
    semDiagonal(); fundo = componentes(m, w, h, 0, VIZ4); fora = fundo.rot[0];
    const cheio = new Uint8Array(w * h); // região do contorno externo: tudo que não é o fundo de fora
    for (let i = 0; i < m.length; i++) cheio[i] = fundo.rot[i] === fora ? 0 : 1;
    const furos = fundo.lista.filter(k => k.id !== fora).sort((a, b) => b.n - a.n);
    return { ox, oy, w, h, m, cheio, furos, rotFundo: fundo.rot, bx0: M, by0: M, bx1: w - M, by1: h - M }; // b*: caixa em cantos de pixel
  }
  // laço da fronteira de um conjunto de pixels (coordenadas nos cantos dos pixels); sem contato diagonal, cada região tem um laço externo
  function laco(w, h, dentro, caixa) {
    const prox = new Map(), chave = (x, y) => y * (w + 1) + x;
    const liga = (ax, ay, bx, by) => prox.set(chave(ax, ay), [bx, by]);
    const d = (x, y) => x >= 0 && y >= 0 && x < w && y < h && dentro(x, y);
    let inicio = null;
    for (let y = caixa.y0; y <= caixa.y1; y++) for (let x = caixa.x0; x <= caixa.x1; x++) {
      if (!d(x, y)) continue;
      if (!d(x, y - 1)) { liga(x, y, x + 1, y); if (!inicio) inicio = [x, y]; } // primeiro pixel em ordem de linha: borda externa
      if (!d(x + 1, y)) liga(x + 1, y, x + 1, y + 1);
      if (!d(x, y + 1)) liga(x + 1, y + 1, x, y + 1);
      if (!d(x - 1, y)) liga(x, y + 1, x, y);
    }
    const pts = [];
    let p = inicio;
    while (p) { pts.push(p); const q = prox.get(chave(p[0], p[1])); prox.delete(chave(p[0], p[1])); p = q && !(q[0] === inicio[0] && q[1] === inicio[1]) ? q : null; }
    return pts;
  }
  function douglasPeucker(pts, ini, fim, eps, marca) { // índices em pts (circular: fim pode passar do comprimento)
    const n = pts.length, pilha = [[ini, fim]];
    while (pilha.length) {
      const [i, j] = pilha.pop();
      const a = pts[i % n], b = pts[j % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      let md = 0, mi = -1;
      for (let k = i + 1; k < j; k++) {
        const q = pts[k % n];
        const dist = L ? Math.abs(dx * (a[1] - q[1]) - dy * (a[0] - q[0])) / L : Math.hypot(q[0] - a[0], q[1] - a[1]);
        if (dist > md) { md = dist; mi = k; }
      }
      if (md > eps) { pilha.push([i, mi], [mi, j]); } else marca.add(i % n).add(j % n);
    }
  }
  // simplifica o laço e endireita os lados quase horizontais/verticais (mediana dos pixels do trecho: os cantos ficam exatos)
  function simplificar(pts, eps, minReto) {
    const n = pts.length;
    if (n < 8) return pts.map(p => p.slice());
    let longe = 0, md = -1;
    pts.forEach((p, i) => { const d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]); if (d > md) { md = d; longe = i; } });
    const marca = new Set();
    douglasPeucker(pts, 0, longe, eps, marca);
    douglasPeucker(pts, longe, n, eps, marca);
    const idx = [...marca].sort((a, b) => a - b), r = idx.map(i => pts[i].slice());
    idx.forEach((i, k) => {
      const prox = (k + 1) % idx.length, j = prox ? idx[prox] : idx[0] + n;
      const a = pts[i], b = pts[j % n], dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
      if (Math.hypot(dx, dy) < minReto) return;
      const eixo = dx <= 0.18 * dy ? 0 : dy <= 0.18 * dx ? 1 : -1;
      if (eixo < 0) return;
      const vals = [], corte = Math.floor((j - i) * 0.15);
      for (let t = i + corte; t <= j - corte; t++) vals.push(pts[t % n][eixo]);
      const m = mediana(vals);
      r[k][eixo] = m; r[prox][eixo] = m;
    });
    return r;
  }
  // espessura do traço: mediana das corridas de material (linhas e colunas); as que atravessam a parede são a maioria
  function espessura(rec) {
    const runs = [];
    const varre = (n, m, em) => {
      for (let l = 0; l < m; l++) { let c = 0; for (let i = 0; i <= n; i++) { if (i < n && em(i, l)) c++; else if (c) { runs.push(c); c = 0; } } }
    };
    varre(rec.w, rec.h, (x, y) => rec.m[y * rec.w + x]);
    varre(rec.h, rec.w, (y, x) => rec.m[y * rec.w + x]);
    if (!runs.length) return 0;
    const med = mediana(runs), perto = runs.filter(v => v >= 0.6 * med && v <= 1.4 * med);
    return perto.reduce((s, v) => s + v, 0) / perto.length;
  }

  // Canal do vidro a partir de um ponto (coordenadas do recorte): desce até o fundo e mede as duas paredes nas linhas acima dele.
  function medirCanal(rec, px, py) {
    const { w, cheio, m } = rec, em = (x, y) => cheio[y * w + x] === 1;
    const x = Math.round(px); let y = Math.round(py);
    if (x < rec.bx0 || x >= rec.bx1 || y >= rec.by1) return { erro: 'Esse ponto está fora do perfil. Clique dentro do canal do vidro.' };
    if (y < rec.by0) y = rec.by0;
    if (em(x, y)) return { erro: m[y * w + x] ? 'Esse ponto está em cima do traço. Clique no espaço vazio do canal do vidro.' : 'Esse ponto está dentro de um oco fechado. O canal do vidro é a reentrância aberta para fora.' };
    let chao = y; while (chao < rec.by1 && !em(x, chao)) chao++;
    if (chao >= rec.by1) return { erro: 'Não achei o fundo do canal embaixo desse ponto. Clique dentro do canal do vidro (ele abre para cima).' };
    const linhas = [];
    for (let l = chao - 1; l >= rec.by0; l--) {
      if (em(x, l)) break;
      let e = x; while (e >= rec.bx0 && !em(e, l)) e--;
      let d = x; while (d < rec.bx1 && !em(d, l)) d++;
      if (e >= rec.bx0 && d < rec.bx1) linhas.push({ l, x0: e + 1, x1: d });
      else if (linhas.length) break;
    }
    if (linhas.length < 3) return { erro: 'Não achei as duas paredes do canal nesse ponto. Clique mais perto do fundo, entre as paredes.' };
    const uteis = linhas.slice(Math.floor(linhas.length * 0.15), Math.max(3, Math.ceil(linhas.length * 0.85)));
    const x0 = mediana(uteis.map(k => k.x0)), x1 = mediana(uteis.map(k => k.x1));
    const fundos = [], de = Math.round(x0 + 0.2 * (x1 - x0)), ate = Math.round(x1 - 0.2 * (x1 - x0));
    for (let c = de; c <= ate; c++) { let l = uteis[0].l; while (l < rec.by1 && !em(c, l)) l++; if (l < rec.by1) fundos.push(l); }
    const fundo = fundos.length ? mediana(fundos) : chao;
    let topo = linhas[linhas.length - 1].l;
    if (!(x1 - x0 >= 2 && fundo > topo)) return { erro: 'O canal ficou estreito demais nesse ponto.' };
    return { x0, x1, fundo, topo };
  }
  // sem clique: só aceita quando há UMA reentrância aberta apenas no topo, com largura e fundo de canal de vidro
  function detectarCanal(rec, mmX, mmY) {
    const vazio = new Uint8Array(rec.w * rec.h);
    for (let y = rec.by0; y < rec.by1; y++) for (let x = rec.bx0; x < rec.bx1; x++) vazio[y * rec.w + x] = rec.cheio[y * rec.w + x] ? 0 : 1;
    const bolsos = componentes(vazio, rec.w, rec.h, 1, VIZ4);
    const achados = [];
    for (const b of bolsos.lista) {
      if (!(b.y0 === rec.by0 && b.x0 > rec.bx0 && b.x1 < rec.bx1 - 1)) continue;
      if ((b.y1 - b.y0 + 1) * mmY < CANAL_AUTO.profundidadeMin) continue;
      const meio = Math.round((b.y0 + b.y1) / 2);
      let x = -1, melhor = Infinity;
      for (let i = b.x0; i <= b.x1; i++) if (bolsos.rot[meio * rec.w + i] === b.id && Math.abs(i - (b.x0 + b.x1) / 2) < melhor) { melhor = Math.abs(i - (b.x0 + b.x1) / 2); x = i; }
      if (x < 0) continue;
      const c = medirCanal(rec, x, meio);
      if (c.erro) continue;
      const larg = (c.x1 - c.x0) * mmX;
      if (larg >= CANAL_AUTO.larguraMin && larg <= CANAL_AUTO.larguraMax) achados.push(c);
    }
    return achados.length === 1 ? achados[0] : null;
  }

  // ----------------------------------------------------------------------------------------------------------------
  // extração
  // ----------------------------------------------------------------------------------------------------------------
  function lerMm(v) { const n = typeof v === 'number' ? v : PI.lerValor(v); return n >= 1 && n <= 300 ? n : NaN; }
  const toleranciaEscala = ladoPx => Math.min(TOL_ESCALA_MAX, Math.max(TOL_ESCALA, 1.5 / ladoPx));

  // an: resultado de analisar. opc: { alturaMm, larguraMm, codigo, modelo, tipo?, componente? (id), cliqueCanal? [x,y] }
  // -> { ok:true, etapa:'pronto', secao, ... } | { ok:false, etapa:'medidas'|'imagem'|'escala'|'canal'|'geometria', erros[], rascunho?, ... }
  // Sempre que há um componente escolhido, vêm `componente`, `caixa` (px) e `sobreposicao` para a pessoa ver o que foi achado.
  function extrair(an, opc) {
    const o = opc || {};
    const altura = lerMm(o.alturaMm), largura = lerMm(o.larguraMm);
    if (!(altura > 0) || !(largura > 0)) return falha('medidas', 'Digite a altura e a largura da seção em mm (entre 1 e 300).');
    if (!an || !an.ok) return an || falha('imagem', 'Escolha uma imagem.');
    const trilho = o.tipo === 'trilho', puxador = o.tipo === 'puxador';
    const apoio = puxador && o.encaixe === 'apoio', semCanal = trilho || apoio;
    const escolhido = Number.isInteger(o.componente) && an.lista[o.componente] ? o.componente : an.candidatos[0].id;
    const rec = recortar(an, escolhido), f = an.f;
    const emPx = p => [(p[0] + rec.ox) / f, (p[1] + rec.oy) / f];
    const wPx = (rec.bx1 - rec.bx0) / f, hPx = (rec.by1 - rec.by0) / f;
    const caixa = { x0: (rec.bx0 + rec.ox) / f, y0: (rec.by0 + rec.oy) / f, x1: (rec.bx1 + rec.ox) / f, y1: (rec.by1 + rec.oy) / f };
    const base = { componente: escolhido, caixa, imagem: { largura: an.W, altura: an.H } };
    const cantos = [[caixa.x0, caixa.y0], [caixa.x1, caixa.y0], [caixa.x1, caixa.y1], [caixa.x0, caixa.y1]];

    const tracar = eps => {
      const e = Math.max(1.2, eps * f), minReto = Math.max(4, 2.5 * f);
      const externo = laco(rec.w, rec.h, (x, y) => rec.cheio[y * rec.w + x] === 1, { x0: rec.bx0, y0: rec.by0, x1: rec.bx1 - 1, y1: rec.by1 - 1 });
      const vazados = rec.furos.slice(0, PI.LIM.vazados).map(k => simplificar(laco(rec.w, rec.h, (x, y) => rec.rotFundo[y * rec.w + x] === k.id, k), e, minReto)).filter(v => v.length >= 3);
      return { contorno: simplificar(externo, e, minReto), vazados };
    };

    // escalas dos dois eixos precisam bater
    const kx = largura / wPx, ky = altura / hPx, div = Math.abs(ky / kx - 1), tol = toleranciaEscala(Math.min(wPx, hPx));
    if (div > tol) {
      const g = tracar(EPS_DP[0]);
      const trocadas = Math.abs((largura / hPx) / (altura / wPx) - 1) <= tol;
      return falha('escala', `A altura e a largura digitadas não batem com o desenho (diferença de ${fmt(div * 100)}%): com a largura de ${fmt(largura)} mm, a altura do desenho achado seria ${fmt(hPx * kx)} mm, e foi digitado ${fmt(altura)} mm.` +
        (trocadas ? ' Parece que altura e largura estão trocadas.' : ' Confira os valores (altura primeiro), se o desenho marcado é mesmo o perfil (clique nele para trocar) e se alguma linha de cota encosta no desenho (recorte a imagem).'),
        { ...base, divergencia: div, sobreposicao: { caixa: cantos, contorno: g.contorno.map(emPx), vazados: g.vazados.map(v => v.map(emPx)), canal: null } });
    }

    const mmX = kx / f, mmY = ky / f; // mm por px de trabalho
    const mmPorPxOriginal = (kx + ky) / 2;
    const parede = espessura(rec) / f * mmPorPxOriginal;
    let canal = null, canalAuto = false, erroCanal = '';
    if (!semCanal) {
      if (o.cliqueCanal) {
        const c = medirCanal(rec, o.cliqueCanal[0] * f - rec.ox, o.cliqueCanal[1] * f - rec.oy);
        if (c.erro) erroCanal = c.erro; else canal = c;
      } else { canal = detectarCanal(rec, mmX, mmY); canalAuto = !!canal; }
    }

    let resultado = null;
    for (const eps of EPS_DP) {
      const g = tracar(eps);
      if (g.contorno.length > PI.LIM.pontos || g.vazados.some(v => v.length > PI.LIM.pontos)) { resultado = resultado || { ok: false, erros: ['O contorno ficou com pontos demais. Use uma imagem mais limpa.'] }; continue; }
      const contorno = g.contorno.map(emPx), vazados = g.vazados.map(v => v.map(emPx));
      const xs = contorno.map(p => p[0]), ys = contorno.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      let retCanal = null;
      if (canal) { // lados do canal grudam nos lados do contorno a até 1 px
        const gruda = (v, lista) => { const p = lista.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), lista[0]); return Math.abs(p - v) <= 1 ? p : v; };
        const a = emPx([canal.x0, canal.topo]), b = emPx([canal.x1, canal.fundo]);
        retCanal = { x0: gruda(a[0], xs), x1: gruda(b[0], xs), y0: a[1], y1: gruda(b[1], ys) };
      }
      const leitura = {
        naoEncontrada: false, contorno, vazados, canal: retCanal, junta: null, incertezas: [], observacoes: '', descartadas: 0,
        cotas: [
          { texto: fmt(altura), valor: altura, p1: [x0, y1], p2: [x0, y0], incerteza: 'alta' },
          { texto: fmt(largura), valor: largura, p1: [x0, y1], p2: [x1, y1], incerteza: 'alta' }
        ]
      };
      resultado = PI.montarProposta(leitura, {
        codigo: o.codigo, modelo: o.modelo, largura: an.W, altura: an.H, ...(trilho || puxador ? { tipo: o.tipo } : {}),
        ...(puxador ? { encaixe: o.encaixe, cliqueApoio: o.cliqueApoio || undefined } : {}),
        parede, tolAgrupar: Math.min(0.35, Math.max(0.1, mmPorPxOriginal)), origemPixels: true
      });
      if (resultado.ok || (!trilho && (apoio || !canal) && resultado.rascunho)) break;
    }

    const sobre = resultado.sobreposicao ? { ...resultado.sobreposicao, caixa: cantos, cotas: [] } : { caixa: cantos, contorno: [], vazados: [], canal: null };
    const avisos = (resultado.avisos || []).slice();
    if (apoio && !resultado.ok && resultado.rascunho) {
      return { ...base, ok: false, etapa: 'apoio', sobreposicao: sobre, rascunho: resultado.rascunho, divergencia: div, calibracao: resultado.calibracao || null, erros: resultado.erros, avisos };
    }
    if (!semCanal && !canal) {
      return {
        ...base, ok: false, etapa: 'canal', sobreposicao: sobre, rascunho: resultado.rascunho || null, divergencia: div,
        calibracao: resultado.calibracao || null,
        erros: [erroCanal || 'Clique dentro do canal do vidro (a reentrância onde o vidro encaixa) para marcá-lo.'],
        avisos: avisos.filter(a => !/canal do vidro/i.test(a))
      };
    }
    if (!resultado.ok) return { ...base, ok: false, etapa: 'geometria', sobreposicao: sobre, erros: resultado.erros, avisos, divergencia: div };
    const s = resultado.secao;
    if (canalAuto) avisos.unshift('Canal do vidro detectado sozinho: confira e, se estiver errado, clique dentro do canal certo.');
    if (!semCanal && s.canalVidro.x1 - s.canalVidro.x0 < VIDRO_MM) avisos.unshift(`O canal marcado tem ${fmt(s.canalVidro.x1 - s.canalVidro.x0)} mm, menos que o vidro de ${VIDRO_MM} mm: confira o ponto clicado e a largura digitada.`);
    return { ...base, ok: true, etapa: 'pronto', secao: s, sobreposicao: sobre, calibracao: resultado.calibracao, avisos, canalAuto, divergencia: div, erros: [] };
  }

  return { analisar, extrair, classificarClique, componenteNoPonto, toleranciaEscala };
});
