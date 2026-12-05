// ==========================================================================
// Montador de móveis: cena 3D e arraste.
//  1) PURA (testada no Node): caixas da cena em mm (centro e dimensões), cotas, o que o ponteiro pega.
//  2) NAVEGADOR: criar(container, avisos) monta a cena Three.js (a mesma biblioteca do desenho3d.js).
// Vista "frente": câmera sem perspectiva, aceita arraste. Vista "livre": arrastar gira; clicar seleciona a peça.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./calculo/movel.js') : raiz.Movel, noNode ? require('./calculo/movel_frentes.js') : raiz.MovelFrentes, raiz);
  if (noNode) module.exports = lib;
  else raiz.Montador3D = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes, raiz) {
  'use strict';

  const CORES = { interior: '#d6d0c4', revestimento: '#a9805a', selecao: '#d9822b', aluminio: '#c3c8cd', vidro: '#5fc9e8', divisao: '#7a8791', erro: '#c0392b', contorno: '#55585c', cota: '#c0392b', guia: '#1f7f9c' };
  const ESP_FRENTE = 20, PERFIL = 45, ESP_VIDRO = 4, AFASTO_COTA = 70, MARGEM = 140;
  const ZOOM_MIN = 0.4, ZOOM_MAX = 4, PASSO_ZOOM = 1.25, MAX_OCUPADO = 0.6;
  const SEM_OCUPADO = { esq: 0, dir: 0, cima: 0, baixo: 0 };

  const caixa = (b, extra) => ({
    id: b.id, tipo: b.tipo, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2,
    w: b.x1 - b.x0, h: b.y1 - b.y0, d: b.z1 - b.z0, ...extra
  });

  function embutida(movel, f) {
    const fe = f.ferragem || (f.tipo === 'gaveta' ? movel.ferragemGaveta : movel.ferragem);
    return !!(Movel.FERRAGENS[fe.tipo] || {}).embutida;
  }
  function faixaZ(movel, r, f) {
    const tamponado = r.caixa.z1 < movel.profundidade;
    if (embutida(movel, f)) return [r.caixa.z1 - ESP_FRENTE, r.caixa.z1];
    return tamponado ? [movel.profundidade - ESP_FRENTE, movel.profundidade] : [r.caixa.z1, r.caixa.z1 + ESP_FRENTE];
  }

  // o fundo um tom abaixo das outras peças: dá profundidade na vista de frente
  const escurecer = (hex, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');

  function caixasDaCena(movel, { abertas, selecionado } = {}) {
    const r = Movel.resolver(movel), cores = { ...CORES, ...(movel.cores || {}) }, saida = [];
    for (const b of r.blocos) {
      const divisao = b.tipo === 'divisaoV' || b.tipo === 'divisaoH';
      const fora = b.tipo === 'tamponamento' || b.tipo === 'rodape';
      const cor = divisao ? CORES.divisao : fora ? cores.revestimento : cores.interior;
      const marca = b.id === selecionado ? { selecionada: true } : {};
      if (b.tipo === 'fundo') { saida.push(caixa(b, { cor: escurecer(cor, 0.86), ...marca })); continue; }
      if (divisao) {
        const eixo = b.tipo === 'divisaoV' ? 'x' : 'y';
        saida.push(caixa({ ...b, [eixo + '0']: b[eixo + '0'] - 1, [eixo + '1']: b[eixo + '1'] + 1 }, { cor, opacidade: 0.5, ...marca }));
      } else saida.push(caixa(b, { cor, ...marca }));
    }
    for (const m of Frentes.medir(movel)) {
      const f = movel.frentes.find(q => q.id === m.id);
      if (m.erro) {
        saida.push(caixa({ id: m.id, tipo: 'erro', x0: m.x0, x1: Math.max(m.x1, m.x0 + 4), y0: m.y0, y1: Math.max(m.y1, m.y0 + 4), z0: r.caixa.z1, z1: r.caixa.z1 + 2 }, { cor: CORES.erro, opacidade: 0.35 }));
        continue;
      }
      let [z0, z1] = faixaZ(movel, r, f);
      let rotacao;
      if (abertas) {
        if (f.tipo === 'gaveta') { const avanco = Math.round(movel.profundidade * 0.7); z0 += avanco; z1 += avanco; }
        else if (f.tipo === 'basculante') rotacao = { eixo: 'x', pivo: { x: 0, y: m.y1, z: z0 }, graus: -80 };
        else rotacao = { eixo: 'y', pivo: { x: f.dobradica === 'direita' ? m.x1 : m.x0, y: 0, z: z0 }, graus: f.dobradica === 'direita' ? 100 : -100 };
      }
      const P = Math.min(PERFIL, m.largura / 3, m.altura / 3);
      const marca = m.id === selecionado ? { selecionada: true } : {};
      const barra = (x0, x1, y0, y1) => saida.push(caixa({ id: m.id, tipo: 'frente', x0, x1, y0, y1, z0, z1 }, { cor: CORES.aluminio, ...marca, ...(rotacao ? { rotacao } : {}) }));
      barra(m.x0, m.x0 + P, m.y0, m.y1);
      barra(m.x1 - P, m.x1, m.y0, m.y1);
      barra(m.x0 + P, m.x1 - P, m.y0, m.y0 + P);
      barra(m.x0 + P, m.x1 - P, m.y1 - P, m.y1);
      const zv = (z0 + z1) / 2;
      saida.push(caixa({ id: m.id, tipo: 'vidro', x0: m.x0 + P, x1: m.x1 - P, y0: m.y0 + P, y1: m.y1 - P, z0: zv - ESP_VIDRO / 2, z1: zv + ESP_VIDRO / 2 }, { cor: CORES.vidro, opacidade: 0.4, ...(rotacao ? { rotacao } : {}) }));
    }
    return saida;
  }

  function cotas(movel) {
    const z = movel.profundidade + ESP_FRENTE + 5, A = movel.altura, L = movel.largura;
    const linha = (texto, x0, y0, x1, y1) => ({ texto, de: { x: x0, y: y0, z }, ate: { x: x1, y: y1, z } });
    const saida = [linha(`A ${A}`, -AFASTO_COTA, 0, -AFASTO_COTA, A), linha(`L ${L}`, 0, A + AFASTO_COTA, L, A + AFASTO_COTA)];
    for (const f of Frentes.medir(movel)) {
      if (f.erro) continue;
      const x = f.x0 + f.largura * 0.28, y = f.y0 + f.altura * 0.32;
      saida.push(linha(`A ${f.altura}`, x, f.y0, x, f.y1), linha(`L ${f.largura}`, f.x0, y, f.x1, y));
    }
    return saida;
  }

  // o que está sob o ponteiro na vista de frente: a face mais à frente; o fundo só se não houver mais nada
  function pegar(caixas, x, y, folga) {
    const sob = (c, f) => Math.abs(x - c.x) <= c.w / 2 + f && Math.abs(y - c.y) <= c.h / 2 + f;
    const achados = caixas.filter(c => c.id !== undefined && sob(c, folga));
    // tamponamento e rodapé alcançados só pela folga não passam na frente da peça ao lado
    const fora = c => c.tipo === 'tamponamento' || c.tipo === 'rodape';
    const ordem = c => [c.tipo === 'fundo' ? 2 : fora(c) && !sob(c, 0) ? 1 : 0, -(c.z + c.d / 2), c.w * c.h];
    achados.sort((a, b) => { const p = ordem(a), q = ordem(b); return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; });
    return achados[0] || null;
  }

  function alcas(f) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    return [{ lado: 'esq', x: f.x0, y: my }, { lado: 'dir', x: f.x1, y: my }, { lado: 'baixo', x: mx, y: f.y0 }, { lado: 'cima', x: mx, y: f.y1 }];
  }

  // retângulo (mm) do quadro inteiro: o móvel e as cotas ficam centrados na área que o cartão e os botões deixam livre
  function enquadrar(caixas, aspecto, livre = SEM_OCUPADO) {
    const x0 = Math.min(0, ...caixas.map(c => c.x - c.w / 2)) - MARGEM, x1 = Math.max(100, ...caixas.map(c => c.x + c.w / 2)) + MARGEM;
    const y0 = Math.min(0, ...caixas.map(c => c.y - c.h / 2)) - MARGEM, y1 = Math.max(100, ...caixas.map(c => c.y + c.h / 2)) + MARGEM;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const fx = 1 - livre.esq - livre.dir, fy = 1 - livre.cima - livre.baixo, aspectoLivre = aspecto * fx / fy;
    const alt = Math.max(y1 - y0, (x1 - x0) / aspectoLivre), larg = alt * aspectoLivre;
    const W = larg / fx, H = alt / fy, esq = cx - larg / 2 - livre.esq * W, baixo = cy - alt / 2 - livre.baixo * H;
    return { x0: esq, x1: esq + W, y0: baixo, y1: baixo + H };
  }

  // fração do quadro coberta pelos botões (px em `extras`) e pelo cartão: ao lado conta à direita; folha larga, embaixo
  function ocupado(quadro, cartao, extras) {
    if (!(quadro.width > 0 && quadro.height > 0)) return { ...SEM_OCUPADO };
    const o = { esq: 0, dir: 0, cima: (extras.cima || 0) / quadro.height, baixo: (extras.baixo || 0) / quadro.height };
    if (cartao) {
      // a folha cobre também o que estava embaixo: vale o maior, não a soma
      if (cartao.width >= quadro.width * 0.8) o.baixo = Math.max(o.baixo, (quadro.bottom - cartao.top) / quadro.height);
      else o.dir = Math.max(0, quadro.right - cartao.left) / quadro.width;
    }
    for (const [a, b] of [['esq', 'dir'], ['cima', 'baixo']]) {
      const soma = o[a] + o[b];
      if (soma > MAX_OCUPADO) { o[a] *= MAX_OCUPADO / soma; o[b] *= MAX_OCUPADO / soma; }
    }
    return o;
  }

  const limitarZoom = z => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
  // roda ou touchpad: aproxima na proporção do giro, no máximo um passo por evento
  const fatorDaRoda = deltaY => Math.pow(PASSO_ZOOM, -Math.min(100, Math.max(-100, deltaY)) / 100);
  // aproxima (zoom > 1) ou afasta em volta de `meio` (o centro do retângulo, se não vier)
  function ampliar(q, zoom, meio = { x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 }) {
    const t = (v, m) => m + (v - m) / zoom;
    return { x0: t(q.x0, meio.x), x1: t(q.x1, meio.x), y0: t(q.y0, meio.y), y1: t(q.y1, meio.y) };
  }

  // ponto da tela (px) logo acima da peça, a partir dos cantos dela projetados
  function ancora(pontos, w, h) {
    if (!pontos.length) return null;
    const xs = pontos.map(p => p.x), meio = (Math.min(...xs) + Math.max(...xs)) / 2, topo = Math.min(...pontos.map(p => p.y));
    return { x: Math.min(w - 8, Math.max(8, meio)), y: Math.min(h - 8, Math.max(56, topo)) };
  }

  function pontoNaVista(rect, q, clientX, clientY) {
    return {
      x: q.x0 + (clientX - rect.left) / rect.width * (q.x1 - q.x0),
      y: q.y1 - (clientY - rect.top) / rect.height * (q.y1 - q.y0)
    };
  }

  // Ctrl (ou Cmd) + arrastar copia; com Shift, todas as prateleiras do lado
  const modoDeCopia = e => e.ctrlKey || e.metaKey ? (e.shiftKey ? 'todas' : 'uma') : null;
  // um tremor ainda é clique (não move nem copia); o modo de cópia é o do primeiro movimento de verdade
  function passoDoArraste(a, e) {
    if (a.andou) return true;
    if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < 4) return false;
    a.andou = true;
    a.copia = modoDeCopia(e);
    return true;
  }

  // ---------------------------------------------------------------- navegador
  function criar(container, avisos) {
    const c = { T: null, renderer: null, cena: null, camera: null, grupo: null, malhas: [], livre: SEM_OCUPADO, zoom: 1, quadro: null, caixas: [], cotas: [], guias: [], vista: 'frente', az: 30, el: 15, arraste: null, vivo: true, obs: null };
    const doc = container.ownerDocument;

    function tamanho() {
      const r = container.getBoundingClientRect();
      return { w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) };
    }

    function descartar() {
      if (!c.grupo) return;
      c.grupo.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      });
      c.cena.remove(c.grupo);
      c.grupo = null;
    }

    function texto(T, escrito, alturaMm) {
      const tela = doc.createElement('canvas'); tela.width = 256; tela.height = 64;
      const g = tela.getContext('2d');
      g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.strokeStyle = '#fff'; g.strokeText(escrito, 128, 32);
      g.fillStyle = CORES.cota; g.fillText(escrito, 128, 32);
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(tela), depthTest: false }));
      s.scale.set(alturaMm * 4, alturaMm, 1);
      s.renderOrder = 10;
      return s;
    }

    function linha(T, pontos, cor, tracejada) {
      const geom = new T.BufferGeometry().setFromPoints(pontos.map(p => new T.Vector3(p.x, p.y, p.z)));
      const mat = tracejada ? new T.LineDashedMaterial({ color: cor, dashSize: 30, gapSize: 18, depthTest: false })
        : new T.LineBasicMaterial({ color: cor, depthTest: false });
      const l = new T.Line(geom, mat);
      if (tracejada) l.computeLineDistances();
      l.renderOrder = 9;
      return l;
    }

    // barras finas nas 12 arestas: contorno visível da peça escolhida, sem trocar o material dela
    function contorno(T, k, espessura) {
      const no = new T.Group(), mat = new T.MeshBasicMaterial({ color: new T.Color(CORES.selecao), depthTest: false });
      const medidas = [k.w, k.h, k.d];
      for (let eixo = 0; eixo < 3; eixo++) {
        const [a, b] = [0, 1, 2].filter(i => i !== eixo);
        for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
          const tam = [espessura, espessura, espessura]; tam[eixo] = medidas[eixo] + espessura;
          const m = new T.Mesh(new T.BoxGeometry(...tam), mat);
          const pos = [0, 0, 0]; pos[a] = sa * medidas[a] / 2; pos[b] = sb * medidas[b] / 2;
          m.position.set(...pos);
          m.renderOrder = 8;
          no.add(m);
        }
      }
      // preenchimento semitransparente da caixa inteira (fora de c.malhas: não recebe clique)
      const preenchimento = new T.Mesh(new T.BoxGeometry(Math.max(k.w, 0.5), Math.max(k.h, 0.5), Math.max(k.d, 0.5)), new T.MeshBasicMaterial({ color: new T.Color(CORES.selecao), transparent: true, opacity: 0.4, depthTest: false, depthWrite: false }));
      preenchimento.renderOrder = 7;
      no.add(preenchimento);
      return no;
    }

    // a peça (ou a frente inteira: as quatro barras juntas) escolhida, como uma caixa só
    function selecionadas() {
      const s = c.caixas.filter(k => k.selecionada && k.tipo !== 'vidro');
      if (!s.length) return null;
      const faixa = (p, t) => { const a = Math.min(...s.map(k => k[p] - k[t] / 2)), b = Math.max(...s.map(k => k[p] + k[t] / 2)); return [(a + b) / 2, b - a]; };
      const [x, w] = faixa('x', 'w'), [y, h] = faixa('y', 'h'), [z, d] = faixa('z', 'd');
      return { x, y, z, w, h, d, rotacao: s[0].rotacao };
    }

    // coloca o nó no centro da caixa; frente aberta gira em volta da dobradiça
    function colocar(T, no, k) {
      if (!k.rotacao) { no.position.set(k.x, k.y, k.z); c.grupo.add(no); return; }
      const p = k.rotacao.pivo, giro = new T.Group();
      const meio = { x: k.rotacao.eixo === 'y' ? p.x : 0, y: k.rotacao.eixo === 'x' ? p.y : 0, z: p.z };
      giro.position.set(meio.x, meio.y, meio.z);
      giro.rotation[k.rotacao.eixo] = k.rotacao.graus * Math.PI / 180;
      no.position.set(k.x - meio.x, k.y - meio.y, k.z - meio.z);
      giro.add(no);
      c.grupo.add(giro);
    }

    // piso: só uma sombra suave debaixo do móvel (não se clica nele)
    function piso(T) {
      if (!c.caixas.length) return;
      const x0 = Math.min(...c.caixas.map(k => k.x - k.w / 2)), x1 = Math.max(...c.caixas.map(k => k.x + k.w / 2));
      const y0 = Math.min(...c.caixas.map(k => k.y - k.h / 2)), d = Math.max(...c.caixas.map(k => k.z + k.d / 2));
      const tela = doc.createElement('canvas'); tela.width = tela.height = 128;
      const g = tela.getContext('2d'), grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
      grad.addColorStop(0, 'rgba(0,0,0,.65)'); grad.addColorStop(0.55, 'rgba(0,0,0,.3)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      const m = new T.Mesh(new T.PlaneGeometry((x1 - x0) * 1.9, Math.max(d, 200) * 3), new T.MeshBasicMaterial({ map: new T.CanvasTexture(tela), transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, y0 - 1, d / 2);
      c.grupo.add(m);
    }

    function montar() {
      const T = c.T;
      descartar();
      c.grupo = new T.Group();
      c.malhas = [];
      for (const cx of c.caixas) {
        const geom = new T.BoxGeometry(Math.max(cx.w, 0.5), Math.max(cx.h, 0.5), Math.max(cx.d, 0.5));
        const clara = cx.opacidade !== undefined;
        const malha = new T.Mesh(geom, new T.MeshStandardMaterial({ color: new T.Color(cx.cor), roughness: cx.tipo === 'frente' ? 0.45 : 0.75, metalness: cx.tipo === 'frente' ? 0.4 : 0, transparent: clara, opacity: clara ? cx.opacidade : 1, depthWrite: !clara }));
        const bordas = new T.LineSegments(new T.EdgesGeometry(geom), new T.LineBasicMaterial({ color: new T.Color(CORES.contorno), transparent: true, opacity: 0.6 }));
        const no = new T.Group();
        no.add(malha, bordas);
        malha.userData.id = cx.id;
        c.malhas.push(malha);
        colocar(T, no, cx);
      }
      const q = c.quadro, mmPorPx = (q.y1 - q.y0) / tamanho().h, tique = 6 * mmPorPx;
      const s = selecionadas();
      if (s) colocar(T, contorno(T, s, 3 * mmPorPx), s);
      piso(T);
      for (const k of c.cotas) {
        const emPe = k.de.x === k.ate.x;
        c.grupo.add(linha(T, [k.de, k.ate], CORES.cota));
        for (const p of [k.de, k.ate]) {
          c.grupo.add(linha(T, [{ ...p, x: p.x - (emPe ? tique : 0), y: p.y - (emPe ? 0 : tique) }, { ...p, x: p.x + (emPe ? tique : 0), y: p.y + (emPe ? 0 : tique) }], CORES.cota));
        }
        const s = texto(T, k.texto, 18 * mmPorPx);
        s.position.set((k.de.x + k.ate.x) / 2, (k.de.y + k.ate.y) / 2, k.de.z);
        c.grupo.add(s);
      }
      const z = (c.cotas[0] && c.cotas[0].de.z) || 0;
      for (const g of c.guias) {
        const pontos = g.eixo === 'x' ? [{ x: g.mm, y: q.y0, z }, { x: g.mm, y: q.y1, z }] : [{ x: q.x0, y: g.mm, z }, { x: q.x1, y: g.mm, z }];
        c.grupo.add(linha(T, pontos, CORES.guia, true));
      }
      c.cena.add(c.grupo);
    }

    function quadroAtual() {
      const t = tamanho();
      // durante o arraste o enquadramento não muda, senão a peça foge do ponteiro
      if (!c.arraste || !c.quadro) {
        const q = enquadrar(c.caixas, t.w / t.h, c.livre), l = c.livre;
        c.quadro = ampliar(q, c.zoom, meioLivre(q, l));
      }
      return c.quadro;
    }
    const meioLivre = (q, l) => ({ x: q.x0 + (0.5 + (l.esq - l.dir) / 2) * (q.x1 - q.x0), y: q.y0 + (0.5 + (l.baixo - l.cima) / 2) * (q.y1 - q.y0) });

    // posição (px) da peça escolhida na tela, para a barrinha de ações
    function posicaoDaSelecionada() {
      const s = selecionadas();
      if (!s) return null;
      const T = c.T, t = tamanho(), no = new T.Object3D(), pai = new T.Group(), grupo = c.grupo;
      c.grupo = pai; colocar(T, no, s); c.grupo = grupo;
      pai.updateMatrixWorld(true);
      const pontos = [];
      for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
        const v = new T.Vector3(i * s.w / 2, j * s.h / 2, k * s.d / 2).applyMatrix4(no.matrixWorld).project(c.camera);
        pontos.push({ x: (v.x + 1) / 2 * t.w, y: (1 - v.y) / 2 * t.h });
      }
      return ancora(pontos, t.w, t.h);
    }

    function render() {
      if (!c.renderer || !c.vivo) return;
      const T = c.T, t = tamanho(), q = quadroAtual();
      c.renderer.setSize(t.w, t.h, false);
      montar();
      const centro = new T.Vector3((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, 200);
      const w = q.x1 - q.x0, h = q.y1 - q.y0;
      if (c.vista === 'frente') {
        c.camera = new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, 100000);
        c.camera.position.set(centro.x, centro.y, 20000);
        c.camera.lookAt(centro.x, centro.y, 0);
      } else {
        c.camera = new T.PerspectiveCamera(35, t.w / t.h, 10, 100000);
        const dist = h / 2 / Math.tan(35 * Math.PI / 360) * 1.15, a = c.az * Math.PI / 180, e = c.el * Math.PI / 180;
        const l = c.livre, m = meioLivre(q, l);
        centro.set(m.x, m.y, 200);
        c.camera.position.set(centro.x + dist * Math.sin(a) * Math.cos(e), centro.y + dist * Math.sin(e), centro.z + dist * Math.cos(a) * Math.cos(e));
        c.camera.lookAt(centro);
        // o centro do giro aparece no meio da área livre, não no meio do quadro
        c.camera.setViewOffset(t.w, t.h, -(l.esq - l.dir) / 2 * t.w, -(l.cima - l.baixo) / 2 * t.h, t.w, t.h);
      }
      c.renderer.render(c.cena, c.camera);
      if (avisos.aoRender) avisos.aoRender(posicaoDaSelecionada());
    }

    function zoom(passo) {
      aplicarZoom(passo === 0 ? 1 : c.zoom * (passo > 0 ? PASSO_ZOOM : 1 / PASSO_ZOOM));
    }
    function aplicarZoom(valor) {
      c.zoom = limitarZoom(valor);
      c.quadro = null;
      redesenhar();
    }

    function ponto(clientX, clientY) {
      if (!c.renderer || c.vista !== 'frente' || !c.quadro) return null;
      return pontoNaVista(c.renderer.domElement.getBoundingClientRect(), c.quadro, clientX, clientY);
    }
    const folgaMm = e => (e.pointerType === 'touch' ? 18 : 6) * (c.quadro.y1 - c.quadro.y0) / tamanho().h;
    // vista livre: a peça mais próxima da câmera no ponto clicado (null = nenhuma)
    function pecaNoRaio(clientX, clientY) {
      const r = c.renderer.domElement.getBoundingClientRect();
      const raio = new c.T.Raycaster();
      raio.setFromCamera(new c.T.Vector2((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2), c.camera);
      const achado = raio.intersectObjects(c.malhas, false)[0];
      return achado ? achado.object.userData.id : null;
    }

    function apertou(e) {
      if (e.button > 0) return;
      // com tecla de cópia o navegador não pode selecionar texto; o campo aberto no cartão ainda precisa gravar
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
      }
      try { e.target.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ }
      if (c.vista === 'livre') { c.arraste = { tipo: 'girar', x: e.clientX, y: e.clientY, andou: false, folga: e.pointerType === 'touch' ? 10 : 4 }; return; }
      const p = ponto(e.clientX, e.clientY);
      if (!p) return;
      const folga = folgaMm(e);
      const sel = c.selecionado, frente = sel && c.frentes.find(f => f.id === sel && !f.erro);
      const alca = frente && alcas(frente).find(a => Math.hypot(a.x - p.x, a.y - p.y) <= folga * 2.5);
      if (alca) { c.arraste = { tipo: 'borda', id: sel, lado: alca.lado, x: e.clientX, y: e.clientY, andou: false }; return; }
      const achado = pegar(c.caixas, p.x, p.y, folga);
      // tamponamento e rodapé se escolhem, mas não se arrastam (id em texto)
      const peca = achado && Number.isInteger(achado.id) && !['frente', 'vidro', 'erro'].includes(achado.tipo) ? achado : null;
      c.arraste = peca ? { tipo: 'peca', id: peca.id, dx: peca.x - p.x, dy: peca.y - p.y, x: e.clientX, y: e.clientY, andou: false } : { tipo: 'nada' };
      avisos.aoSelecionar(achado ? achado.id : null);
    }
    function moveu(e) {
      const a = c.arraste;
      if (!a) return;
      if (a.tipo === 'girar') {
        // um tremor pequeno ainda é clique: não gira nem perde a seleção
        if (!a.andou && Math.hypot(e.clientX - a.x, e.clientY - a.y) < a.folga) return;
        a.andou = true;
        c.az -= (e.clientX - a.x) * 0.5;
        c.el = Math.min(80, Math.max(-20, c.el + (e.clientY - a.y) * 0.5));
        a.x = e.clientX; a.y = e.clientY;
        render();
        return;
      }
      if (a.tipo === 'nada') return;
      if (!passoDoArraste(a, e)) return;
      const p = ponto(e.clientX, e.clientY);
      if (!p) return;
      if (a.tipo === 'peca') avisos.aoArrastar(a.id, p.x + a.dx, p.y + a.dy, e.altKey, a.copia);
      else avisos.aoArrastarBorda(a.id, a.lado, p.x, p.y);
    }
    function soltou(e) {
      const a = c.arraste;
      c.arraste = null;
      if (!a) return;
      if (a.tipo === 'girar') {
        if (!a.andou && e.type === 'pointerup' && c.renderer) avisos.aoSelecionar(pecaNoRaio(e.clientX, e.clientY));
        return;
      }
      if (a.andou) avisos.aoSoltar();
      // o enquadramento ficou parado durante o toque (o cartão pode ter aberto): agora se ajusta
      redesenhar();
    }

    function marcarAlcas() {
      const f = c.selecionado && c.frentes.find(q => q.id === c.selecionado && !q.erro);
      if (!f || c.vista !== 'frente' || !c.grupo) return;
      const T = c.T, lado = 10 * (c.quadro.y1 - c.quadro.y0) / tamanho().h;
      for (const a of alcas(f)) {
        const m = new T.Mesh(new T.PlaneGeometry(lado, lado), new T.MeshBasicMaterial({ color: new T.Color(CORES.selecao), depthTest: false }));
        m.position.set(a.x, a.y, 0);
        m.renderOrder = 11;
        c.grupo.add(m);
      }
      c.renderer.render(c.cena, c.camera);
    }
    function redesenhar() { render(); marcarAlcas(); }

    async function iniciar() {
      c.T = await raiz.Desenho3D.carregarThree();
      if (!c.vivo) return;
      c.renderer = new c.T.WebGLRenderer({ antialias: true, alpha: true });
      c.renderer.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, 2));
      c.cena = new c.T.Scene();
      c.cena.add(new c.T.AmbientLight(0xffffff, 0.42));
      c.cena.add(new c.T.HemisphereLight(0xffffff, 0x4a4038, 0.3));
      const l1 = new c.T.DirectionalLight(0xffffff, 0.38); l1.position.set(1500, 3000, 4000); c.cena.add(l1);
      const l2 = new c.T.DirectionalLight(0xffffff, 0.2); l2.position.set(-2500, 800, 1000); c.cena.add(l2);
      const el = c.renderer.domElement;
      el.style.width = '100%'; el.style.height = '100%'; el.style.touchAction = 'none'; el.style.display = 'block';
      container.appendChild(el);
      el.addEventListener('pointerdown', apertou);
      el.addEventListener('pointermove', moveu);
      el.addEventListener('pointerup', soltou);
      el.addEventListener('pointercancel', soltou);
      // no Mac, Ctrl + clique abriria o menu do navegador em cima do arraste
      el.addEventListener('contextmenu', e => e.preventDefault());
      el.addEventListener('wheel', e => { e.preventDefault(); if (!c.arraste && e.deltaY) aplicarZoom(c.zoom * fatorDaRoda(e.deltaY * (e.deltaMode === 1 ? 33 : 1))); }, { passive: false });
      if (typeof ResizeObserver === 'function') { c.obs = new ResizeObserver(redesenhar); c.obs.observe(container); }
      redesenhar();
    }

    const pronto = iniciar().catch(e => { if (avisos.aoErro) avisos.aoErro(e.message || 'Não foi possível abrir o 3D.'); });

    return {
      pronto,
      desenhar(caixas, cotasNovas, guias, selecionado, frentes) {
        c.caixas = caixas; c.cotas = cotasNovas; c.guias = guias || []; c.selecionado = selecionado || null; c.frentes = frentes || [];
        redesenhar();
      },
      vista(nome) { c.vista = nome === 'livre' ? 'livre' : 'frente'; c.zoom = 1; c.quadro = null; redesenhar(); },
      // área coberta por botões e cartão (vale no próximo desenho; durante um arraste o quadro não se mexe)
      livre(l) { c.livre = l || SEM_OCUPADO; if (!c.arraste) c.quadro = null; },
      zoom,
      ponto,
      mmPorPx: () => c.quadro ? (c.quadro.y1 - c.quadro.y0) / tamanho().h : 0,
      destruir() {
        c.vivo = false;
        if (c.obs) c.obs.disconnect();
        if (c.renderer) {
          descartar();
          c.renderer.dispose();
          try { c.renderer.forceContextLoss(); } catch (_) { /* já perdido */ }
          c.renderer.domElement.remove();
          c.renderer = null;
        }
      }
    };
  }

  return { CORES, ESP_FRENTE, caixasDaCena, cotas, pegar, alcas, enquadrar, ocupado, ampliar, limitarZoom, fatorDaRoda, ancora, pontoNaVista, modoDeCopia, passoDoArraste, criar };
});
