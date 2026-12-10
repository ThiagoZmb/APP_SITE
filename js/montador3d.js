// ==========================================================================
// Montador de móveis: cena 3D e arraste.
//  1) PURA (testada no Node): caixas da cena em mm (centro e dimensões), cotas, o que o ponteiro pega.
//  2) NAVEGADOR: criar(container, avisos) monta a cena Three.js (a mesma biblioteca do desenho3d.js).
// Nas duas vistas, com o mouse: o esquerdo só seleciona; Ctrl + arrastar move; Shift + arrastar copia (fora de uma peça
// que se copie, desloca a câmera). No toque, arrastar move na vista "frente". Peça bloqueada não é alcançada por ponteiro nenhum (clique, menu, toque ou cursor): o ponteiro passa por ela.
// Câmera (gestos3d.js): botão do meio ou Alt + arrastar gira (só na livre); com Shift desloca (nas duas); um dedo gira.
// Gizmo de mover (gizmo3d.js): na UMA peça escolhida e solta, setas dos 3 eixos; arrastar uma seta (mouse ou dedo) move
// só naquele eixo pelo mesmo avisos.aoArrastar, que recebe também { eixo, mm } (com Shift, copia no eixo). Sem Gizmo3D carregado, tudo segue como antes.
// Empurrar/Puxar (ferramenta 'puxar'): a face sob o ponteiro acende; arrastar chama avisos.aoPuxarFace(id, face, mm, semIma),
// com mm = coordenada pedida para a face (no eixo dela); soltar = avisos.aoSoltar. Na Frente só as bordas (x e y).
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('../calculo/movel.js') : raiz.Movel, noNode ? require('../calculo/movel_frentes.js') : raiz.MovelFrentes,
    noNode ? require('../calculo/movel_aberturas.js') : raiz.MovelAberturas, noNode ? require('./gestos3d.js') : raiz.Gestos3D, raiz,
    noNode ? require('./gizmo3d.js') : raiz.Gizmo3D, noNode ? require('./dobradica3d.js') : raiz.Dobradica3D);
  if (noNode) module.exports = lib;
  else raiz.Montador3D = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes, Aberturas, Gestos, raiz, Gizmo, Dobradica) {
  'use strict';

  const CORES = { interior: '#d6d0c4', revestimento: '#a9805a', selecao: '#d9822b', aluminio: '#c3c8cd', vidro: '#5fc9e8', divisao: '#7a8791', erro: '#c0392b', contorno: '#55585c', cota: '#c0392b', guia: '#1f7f9c', batida: '#e0483a',
    contornoClaro: '#2f3236', cotaViva: '#c2410c', bloqueada: '#8d949c', contornoBloqueada: '#46617d',
    eixoLargura: '#d93025', eixoProfundidade: '#1e9e4a', eixoAltura: '#2f7bf5' };
  const LONGE = 30000; // comprimento dos eixos (mm)
  const ESP_FRENTE = Aberturas.ESP_FRENTE, PERFIL = 45, ESP_VIDRO = 4, AFASTO_COTA = 70, MARGEM = 140;
  const ZOOM_MIN = 0.4, ZOOM_MAX = 4, PASSO_ZOOM = 1.25, MAX_OCUPADO = 0.6;
  const SEM_OCUPADO = { esq: 0, dir: 0, cima: 0, baixo: 0 };
  const SEM_PAN = { x: 0, y: 0 }, MAX_PAN = 4000; // px
  const MIN_CONTRA_PLANO = 0.15; // abaixo disso o raio corre quase junto do plano e o ponto fugiria

  const caixa = (b, extra) => ({
    id: b.id, tipo: b.tipo, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2,
    w: b.x1 - b.x0, h: b.y1 - b.y0, d: b.z1 - b.z0, ...extra
  });

  // o fundo um tom abaixo das outras peças: dá profundidade na vista de frente
  const escurecer = (hex, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');
  const misturar = (a, b, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - f) + parseInt(b.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');

  const EIXOS = ['x', 'y', 'z'];
  const FACES_CAIXA = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];
  function eixoDaChapa(b) {
    if (b.tipo === 'rodape') return 'y';
    if (b.tipo === 'tamponamento') return b.id === 'tamp-cima' || b.id === 'tamp-baixo' ? 'y' : 'x';
    return Movel.eixoDe(b.tipo);
  }
  // a outra chapa do canto em 45° na face `face` de b (sobreposta a b nos três eixos), ou undefined
  function outraDoCanto(b, face, blocosChanfrados, paresChanfrados) {
    const normal = eixoDaChapa(b), eixo = face[0];
    return blocosChanfrados.find(p => p.id !== b.id && eixoDaChapa(p) === eixo &&
      paresChanfrados.has([String(b.id), String(p.id)].sort().join('|')) &&
      p[face] === b[face] && EIXOS.every(e => Math.min(b[e + '1'], p[e + '1']) > Math.max(b[e + '0'], p[e + '0'])) &&
      [0, 1].some(lado => p.cortes[normal + lado] === '45' && p[normal + lado] === b[normal + lado]));
  }
  // o chanfro só vale onde as duas chapas se encontram: corta b em fatias no terceiro eixo, nos limites de cada encontro
  function fatiasDoChanfro(b, blocosChanfrados, paresChanfrados) {
    let fatias = [b];
    const normal = eixoDaChapa(b);
    for (const [face, corte] of Object.entries(b.cortes || {})) {
      if (corte !== '45') continue;
      const outro = outraDoCanto(b, face, blocosChanfrados, paresChanfrados);
      if (!outro) continue;
      const terceiro = EIXOS.find(e => e !== normal && e !== face[0]);
      const limites = [Math.max(b[terceiro + '0'], outro[terceiro + '0']), Math.min(b[terceiro + '1'], outro[terceiro + '1'])];
      for (const corteEm of limites) {
        fatias = fatias.flatMap(f => f[terceiro + '0'] < corteEm && corteEm < f[terceiro + '1']
          ? [{ ...f, [terceiro + '1']: corteEm }, { ...f, [terceiro + '0']: corteEm }] : [f]);
      }
    }
    return fatias;
  }
  function formaDoMdf(b, blocosChanfrados, paresChanfrados) {
    if (!b.cortes) return {};
    const normal = eixoDaChapa(b), espessura = b[normal + '1'] - b[normal + '0'];
    // A face cortada da outra chapa indica de que lado fica a aresta externa do canto.
    const chanfrar = Object.entries(b.cortes).flatMap(([face, corte]) => {
      if (corte !== '45') return [];
      const eixo = face[0];
      const outro = outraDoCanto(b, face, blocosChanfrados, paresChanfrados);
      if (!outro) return [];
      const externa = outro.cortes[normal + '0'] === '45' && outro[normal + '0'] === b[normal + '0'] ? 0 : 1;
      return [{ eixo, lado: Number(face[1]), externa }];
    });
    if (!chanfrar.length) return {};
    const vertices = Array.from({ length: 8 }, (_, i) => {
      const lados = Object.fromEntries(EIXOS.map((eixo, indice) => [eixo, (i >> indice) & 1]));
      const v = Object.fromEntries(EIXOS.map(eixo => [eixo, lados[eixo] ? (b[eixo + '1'] - b[eixo + '0']) / 2 : (b[eixo + '0'] - b[eixo + '1']) / 2]));
      for (const { eixo, lado, externa } of chanfrar) {
        if (lados[eixo] === lado && lados[normal] !== externa) v[eixo] += lado ? -espessura : espessura;
      }
      return EIXOS.map(eixo => v[eixo]);
    });
    return { forma: { vertices } };
  }

  // abertas = todas as frentes abertas; aberturas = { id: fração de 0 a 1 }; batendo = ids das que se encontram abertas
  function caixasDaCena(movel, { abertas, aberturas, batendo, selecionado, par, fantasmas, destaques = [] } = {}) {
    const r = Movel.resolver(movel), cores = { ...CORES, ...(movel.cores || {}) }, saida = [];
    const blocosChanfrados = r.blocos.filter(b => b.cortes);
    const paresChanfrados = new Set((movel.encaixes || []).filter(e => e.tipo === '45').map(e => e.chave.slice(0, -2)));
    for (const b of r.blocos.flatMap(q => q.cortes ? fatiasDoChanfro(q, blocosChanfrados, paresChanfrados) : [q])) {
      const divisao = b.tipo === 'divisaoV' || b.tipo === 'divisaoH';
      const fora = b.tipo === 'tamponamento' || b.tipo === 'rodape';
      const cor = divisao ? CORES.divisao : fora ? cores.revestimento : cores.interior;
      const marca = b.id === selecionado ? { selecionada: true } : {};
      if (destaques.includes(b.id)) marca.destacada = true;
      if (par !== undefined && par !== null && b.id === par) marca.par = true; // a segunda peça escolhida (Ctrl + clique)
      if (b.cortes) Object.assign(marca, formaDoMdf(b, blocosChanfrados, paresChanfrados));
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
      let [z0, z1] = Aberturas.faixaZ(movel, r, f);
      const fechada = [z0, z1];
      const aberta = aberturas && aberturas[m.id] !== undefined ? aberturas[m.id] : abertas ? 1 : 0;
      const mov = aberta > 0 ? Aberturas.movimento(movel, m.id) : null;
      const { rotacao, avanco } = mov ? Aberturas.transformacao(mov, aberta) : {};
      if (avanco) { z0 += avanco; z1 += avanco; }
      const bate = !!batendo && batendo.includes(m.id);
      const P = Math.min(PERFIL, m.largura / 3, m.altura / 3);
      const marca = m.id === selecionado ? { selecionada: true } : {};
      const barra = (x0, x1, y0, y1) => saida.push(caixa({ id: m.id, tipo: 'frente', x0, x1, y0, y1, z0, z1 }, { cor: bate ? CORES.batida : CORES.aluminio, ...marca, ...(f.tipo === 'porta' && !rotacao ? { portaArrastavel: true } : {}), ...(rotacao ? { rotacao } : {}) }));
      const primeira = saida.length;
      barra(m.x0, m.x0 + P, m.y0, m.y1);
      barra(m.x1 - P, m.x1, m.y0, m.y1);
      barra(m.x0 + P, m.x1 - P, m.y0, m.y0 + P);
      barra(m.x0 + P, m.x1 - P, m.y1 - P, m.y1);
      // as dobradiças vão junto da primeira barra: são só desenho, não viram peças da cena
      const dobradicas = Dobradica ? Dobradica.daFrente(movel, r, m, fechada, rotacao) : [];
      if (dobradicas.length) saida[primeira].dobradicas = dobradicas;
      const zv = (z0 + z1) / 2;
      saida.push(caixa({ id: m.id, tipo: 'vidro', x0: m.x0 + P, x1: m.x1 - P, y0: m.y0 + P, y1: m.y1 - P, z0: zv - ESP_VIDRO / 2, z1: zv + ESP_VIDRO / 2 }, { cor: bate ? CORES.batida : CORES.vidro, opacidade: 0.4, ...(rotacao ? { rotacao } : {}) }));
    }
    for (const k of saida) if (Movel.bloqueada(movel, k.id)) k.bloqueada = true;
    // cópias em arraste: semitransparentes, por cima do móvel, que continua como está
    for (const b of fantasmas || []) {
      const eixo = b.tipo === 'divisaoV' ? 'x' : b.tipo === 'divisaoH' ? 'y' : null;
      saida.push(caixa(eixo ? { ...b, [eixo + '0']: b[eixo + '0'] - 1, [eixo + '1']: b[eixo + '1'] + 1 } : b, { cor: CORES.selecao, opacidade: 0.45, fantasma: true }));
    }
    return saida;
  }

  // ocultar = frentes abertas: a cota delas ficaria solta no ar
  function cotas(movel, ocultar = []) {
    const z = movel.profundidade + ESP_FRENTE + 5, A = movel.altura, L = movel.largura;
    const linha = (texto, x0, y0, x1, y1) => ({ texto, de: { x: x0, y: y0, z }, ate: { x: x1, y: y1, z } });
    const saida = [linha(`A ${A}`, -AFASTO_COTA, 0, -AFASTO_COTA, A), linha(`L ${L}`, 0, A + AFASTO_COTA, L, A + AFASTO_COTA)];
    for (const f of Frentes.medir(movel)) {
      if (f.erro || ocultar.includes(f.id)) continue;
      const x = f.x0 + f.largura * 0.28, y = f.y0 + f.altura * 0.32;
      saida.push(linha(`H= ${f.altura} mm`, x, f.y0, x, f.y1), linha(`L= ${f.largura} mm`, f.x0, y, f.x1, y));
    }
    return saida;
  }

  // cotas ao vivo da peça (ou do fantasma): do vizinho de cada lado até ela, na face da frente (folgas de Movel.folgas)
  function cotasDaPeca(b, f) {
    const emY = f.eixo === 'y', meio = emY ? (b.x0 + b.x1) / 2 : (b.y0 + b.y1) / 2, z = b.z1 + 2;
    const em = v => emY ? { x: meio, y: v, z } : { x: v, y: meio, z };
    const linha = (qual, onde, de, ate) => ({ qual, mm: f[qual], rotulo: `Distância ${onde} da peça (mm)`, de: em(de), ate: em(ate) });
    return [linha('antes', emY ? 'abaixo' : 'à esquerda', f.limite0, b[f.eixo + '0']), linha('depois', emY ? 'acima' : 'à direita', b[f.eixo + '1'], f.limite1)];
  }

  // eixos como no SketchUp, do canto inferior esquerdo de trás, no piso: positivo contínuo, negativo pontilhado.
  // Vermelho = largura (x), azul = altura (y), verde = profundidade (z). Não entram no enquadramento nem no clique.
  function eixos(movel) {
    const origem = { x: 0, y: movel.rodape ? -movel.rodape.altura : 0, z: 0 };
    return [['x', CORES.eixoLargura], ['y', CORES.eixoAltura], ['z', CORES.eixoProfundidade]].flatMap(([eixo, cor]) =>
      [1, -1].map(s => ({ eixo, cor, de: { ...origem }, ate: { ...origem, [eixo]: origem[eixo] + s * LONGE }, tracejada: s < 0 })));
  }

  // o que está sob o ponteiro na vista de frente: a face mais à frente; o fundo só se não houver mais nada.
  // a peça bloqueada não é alcançada: o ponteiro passa por ela (para o que estiver atrás ou para o vazio)
  function pegar(caixas, x, y, folga) {
    const sob = (c, f) => Math.abs(x - c.x) <= c.w / 2 + f && Math.abs(y - c.y) <= c.h / 2 + f;
    const achados = caixas.filter(c => c.id !== undefined && !c.fantasma && !c.bloqueada && sob(c, folga));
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

  // Shift + arrastar copia; com Ctrl (ou Cmd) junto, todas as prateleiras do lado. Decidido ao apertar; Alt é da câmera.
  const modoDeCopia = e => e.shiftKey && !e.altKey ? (e.ctrlKey || e.metaKey ? 'todas' : 'uma') : null;
  // o que o esquerdo (ou o dedo) faz sobre uma peça que se arrasta: 'uma' | 'todas' (copiar), 'mover' (Ctrl ou Cmd),
  // 'armada' (botão Copiar), 'dedo' (toque na vista de frente) ou null (só seleciona)
  function acaoNaPeca(e, { livre, armada } = {}) {
    const copia = modoDeCopia(e);
    if (copia) return copia;
    if (e.altKey) return null;
    if (e.ctrlKey || e.metaKey) return 'mover';
    if (armada) return 'armada';
    return Gestos.ehDedo(e) && !livre ? 'dedo' : null;
  }
  // um tremor ainda é clique (não move nem copia)
  function passoDoArraste(a, e) {
    if (a.andou) return true;
    if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < (a.folga || 4)) return false;
    a.andou = true;
    return true;
  }
  const arrastavel = k => Number.isInteger(k.id) && !k.fantasma &&
    (k.portaArrastavel || !['fundo', 'frente', 'vidro', 'erro', 'led'].includes(k.tipo));
  function caixaEnvolvente(partes) {
    const [primeira] = partes;
    if (partes.length <= 1) return primeira;
    const faixa = (p, t) => {
      const a = Math.min(...partes.map(k => k[p] - k[t] / 2));
      const b = Math.max(...partes.map(k => k[p] + k[t] / 2));
      return [(a + b) / 2, b - a];
    };
    const [x, w] = faixa('x', 'w'), [y, h] = faixa('y', 'h'), [z, d] = faixa('z', 'd');
    return { ...primeira, x, y, z, w, h, d };
  }
  const caixaDaPeca = (caixas, id) => caixaEnvolvente(caixas.filter(k => k.id === id && arrastavel(k) && !k.bloqueada));
  // ----- Empurrar/Puxar: face da peça (nome da coordenada do bloco: 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1') -----
  const TAMANHO = { x: 'w', y: 'h', z: 'd' };
  const PUXAVEIS = ['lateral', 'tampo', 'base', 'divisoria', 'prateleira', 'divisaoV', 'divisaoH', 'fundo'];
  const puxavel = k => !!k && typeof k.id === 'number' && PUXAVEIS.includes(k.tipo) && !k.bloqueada && !k.fantasma;
  // coordenada (mm) da face da caixa {x, y, z, w, h, d}
  const coordDaFace = (k, face) => k[face[0]] + (face[1] === '1' ? 1 : -1) * k[TAMANHO[face[0]]] / 2;
  // a face mais perto do ponto, só nos eixos dados (na vista de Frente, x e y: as bordas do retângulo)
  // a distância vale em proporção à metade da peça naquele eixo: numa prateleira de 18 mm a ponta se pega a uns
  // centímetros dela, e a face de cima só bem perto da borda
  function faceDoPonto(k, p, eixos = EIXOS) {
    let melhor = null, dist = Infinity;
    for (const e of eixos) {
      for (const lado of ['0', '1']) {
        const d = Math.abs(p[e] - coordDaFace(k, e + lado)) / Math.max(k[TAMANHO[e]] / 2, 0.5);
        if (d < dist) { dist = d; melhor = e + lado; }
      }
    }
    return melhor;
  }
  // placa fina sobre a face (o destaque laranja); `dentro` = encostada na face pelo lado de dentro da peça (vista plana,
  // em que a face aparece de perfil e precisa de espessura para ser vista)
  function placaDaFace(k, face, espessura = 1, dentro = false) {
    const e = face[0], placa = { x: k.x, y: k.y, z: k.z, w: k.w, h: k.h, d: k.d };
    placa[e] = coordDaFace(k, face) - (dentro ? (face[1] === '1' ? 1 : -1) * espessura / 2 : 0);
    placa[TAMANHO[e]] = espessura;
    return placa;
  }

  function desvioDoArraste(caixas, id, ponto) {
    const caixa = caixaDaPeca(caixas, id);
    return { dx: caixa.x - ponto.x, dy: caixa.y - ponto.y };
  }

  // Estrutura de alumínio: caixa com `forma` (estrutura3d.js) vira o perfil extrudado, em mm, com origem no centro da
  // caixa. Local da malha (Desenho3D.montarMalhaPeca): x = u, y = v, z = ao longo do eixo; daí a permutação fixa
  // (u, v, eixo) -> (x, y, z) de Estrutura.CRUZADOS. Ponta de 45°: { eixo: 'u'|'v', base, sinal } recua sinal × (q − base).
  // `triangular(contorno, buracos)` como em montarMalhaPeca. Sem Desenho3D carregado: null (fica a caixa de sempre).
  const CRUZADOS = { x: ['z', 'y'], y: ['z', 'x'], z: ['x', 'y'] };
  function malhaDaForma(forma, triangular) {
    if (forma?.vertices) {
      const posicoes = FACES_CAIXA.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap(i => forma.vertices[i]));
      return { posicoes };
    }
    const D = typeof module === 'object' && module.exports ? require('./desenho3d.js') : raiz.Desenho3D;
    if (!D || !forma || !CRUZADOS[forma.eixo]) return null;
    const L = forma.comprimento, p = forma.pontas || {};
    const recuo = (pt, q) => pt ? pt.sinal * (q[pt.eixo === 'u' ? 0 : 1] - pt.base) : 0;
    const pontas = q => [recuo(p.ini, q), L - recuo(p.fim, q)];
    // junta meia_esquadria só para montarMalhaPeca tirar a normal das tampas inclinadas dos próprios vértices
    const secao = { contorno: forma.contorno, vazados: forma.vazados || [], junta: p.ini || p.fim ? 'meia_esquadria' : 'reta' };
    const m = D.montarMalhaPeca(secao, L, triangular, pontas);
    const [u, v] = CRUZADOS[forma.eixo], indice = { x: 0, y: 1, z: 2 };
    const iu = indice[u], iv = indice[v], iw = indice[forma.eixo];
    const cu = forma.du / 2, cv = forma.dv / 2, cw = L / 2;
    // eixo x: (u, v, eixo) -> (z, y, x) é uma troca (reflexão); os triângulos invertem para seguir voltados para fora
    const reflete = forma.eixo === 'x';
    const posicoes = new Array(m.posicoes.length), normais = new Array(m.normais.length);
    for (let k = 0; k < m.posicoes.length / 3; k++) {
      const r = k % 3, origem = reflete && r ? k - r + 3 - r : k; // troca o 2º e o 3º vértice do triângulo
      const a = origem * 3, b = k * 3;
      posicoes[b + iu] = m.posicoes[a] - cu; posicoes[b + iv] = m.posicoes[a + 1] - cv; posicoes[b + iw] = m.posicoes[a + 2] - cw;
      normais[b + iu] = m.normais[a]; normais[b + iv] = m.normais[a + 1]; normais[b + iw] = m.normais[a + 2];
    }
    return { posicoes, normais };
  }
  // Arestas "de verdade" da barra da estrutura, no mesmo referencial de malhaDaForma ([x,y,z, x,y,z, ...], pares = um
  // segmento): o contorno da seção e dos vazados nas duas pontas (já cortadas em 45°, se for o caso) e as linhas ao
  // longo da barra só nos cantos vivos do contorno (virada >= LIMIAR_CANTO). Sem triangulação: nunca há diagonais.
  const LIMIAR_CANTO = 25; // graus
  function arestasDaForma(forma) {
    if (forma?.vertices) return FACES_CAIXA.flatMap(face => face.flatMap((a, i) => {
      const b = face[(i + 1) % face.length];
      return a < b ? [...forma.vertices[a], ...forma.vertices[b]] : [];
    }));
    if (!forma || !CRUZADOS[forma.eixo] || !Array.isArray(forma.contorno) || forma.contorno.length < 3) return [];
    const L = forma.comprimento, p = forma.pontas || {};
    const recuo = (pt, q) => pt ? pt.sinal * (q[pt.eixo === 'u' ? 0 : 1] - pt.base) : 0;
    const z0 = q => recuo(p.ini, q), z1 = q => L - recuo(p.fim, q);
    const [u, v] = CRUZADOS[forma.eixo], indice = { x: 0, y: 1, z: 2 };
    const iu = indice[u], iv = indice[v], iw = indice[forma.eixo];
    const cu = forma.du / 2, cv = forma.dv / 2, cw = L / 2;
    const saida = [];
    const ponto = (q, w) => { const r = [0, 0, 0]; r[iu] = q[0] - cu; r[iv] = q[1] - cv; r[iw] = w - cw; saida.push(...r); };
    const seg = (a, wa, b, wb) => { ponto(a, wa); ponto(b, wb); };
    const mesmo = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
    const aneis = [forma.contorno, ...(forma.vazados || [])]
      .map(a => a.filter((q, i) => !mesmo(q, a[(i + 1) % a.length]))).filter(a => a.length >= 3);
    for (const anel of aneis) {
      for (let i = 0; i < anel.length; i++) {
        const a = anel[i], b = anel[(i + 1) % anel.length];
        seg(a, z0(a), b, z0(b));
        seg(a, z1(a), b, z1(b));
      }
    }
    const c = aneis[0];
    if (c) {
      const cosLim = Math.cos(LIMIAR_CANTO * Math.PI / 180);
      for (let i = 0; i < c.length; i++) {
        const a = c[(i - 1 + c.length) % c.length], q = c[i], b = c[(i + 1) % c.length];
        const d1 = [q[0] - a[0], q[1] - a[1]], d2 = [b[0] - q[0], b[1] - q[1]];
        const cos = (d1[0] * d2[0] + d1[1] * d2[1]) / (Math.hypot(...d1) * Math.hypot(...d2));
        if (cos <= cosLim) seg(q, z0(q), q, z1(q));
      }
    }
    return saida;
  }
  // vista 3D: onde o raio do ponteiro corta o plano z (a face da peça); null se o plano está de perfil ou atrás
  function noPlano(origem, direcao, z) {
    const n = Math.hypot(direcao.x, direcao.y, direcao.z);
    if (!n || Math.abs(direcao.z) / n < MIN_CONTRA_PLANO) return null;
    const t = (z - origem.z) / direcao.z;
    return t > 0 ? { x: origem.x + direcao.x * t, y: origem.y + direcao.y * t } : null;
  }
  // vista de frente deslocada de (x, y) px: o desenho acompanha o ponteiro
  function deslocarQuadro(q, pan, mmPorPx) {
    const dx = pan.x * mmPorPx, dy = pan.y * mmPorPx;
    return { x0: q.x0 - dx, x1: q.x1 - dx, y0: q.y0 + dy, y1: q.y1 + dy };
  }

  // ---------------------------------------------------------------- navegador
  function criar(container, avisos) {
    const c = { T: null, renderer: null, cena: null, camera: null, grupo: null, malhas: [], livre: SEM_OCUPADO, emUso: SEM_OCUPADO, zoom: 1, pan: SEM_PAN, base: null, quadro: null, caixas: [], cotas: [], guias: [], vista: 'frente', ferr: 'selecionar', az: 30, el: 15, arraste: null, dedo: false, sobODedo: null, vivo: true, obs: null,
      vivas: null, eixos: [], claro: false, camada: null, rotulos: {}, cursor: null, gizmo: null, gizmoSobre: null, faceSobre: null };
    const doc = container.ownerDocument;
    let quadroPendente = null, ajustesDaVista = [], noGizmo = null, tamanhoRender;

    function tamanho() {
      const r = container.getBoundingClientRect();
      return { w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) };
    }

    function descartar() {
      if (!c.grupo) return;
      const recursos = new Set();
      c.grupo.traverse(o => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry) recursos.add(o.geometry);
        if (o.material) {
          if (o.material.map) recursos.add(o.material.map);
          recursos.add(o.material);
        }
      });
      for (const recurso of recursos) recurso.dispose();
      ajustesDaVista = [];
      noGizmo = null;
      c.cena.remove(c.grupo);
      c.grupo = null;
      c.malhas = [];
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

    function linha(T, pontos, cor, tracejada, traco = 30, opacidade = 1) {
      const geom = new T.BufferGeometry().setFromPoints(pontos.map(p => new T.Vector3(p.x, p.y, p.z)));
      const transparencia = opacidade < 1 ? { transparent: true, opacity: opacidade } : {};
      const mat = tracejada ? new T.LineDashedMaterial({ color: cor, dashSize: traco, gapSize: traco * 0.6, depthTest: false, ...transparencia })
        : new T.LineBasicMaterial({ color: cor, depthTest: false, ...transparencia });
      const l = new T.Line(geom, mat);
      if (tracejada) l.computeLineDistances();
      l.renderOrder = 9;
      return l;
    }

    // cópia em arraste: aparece por cima de tudo e não recebe clique (fica fora de c.malhas)
    function fantasma(T, geom, k) {
      const no = new T.Group(), cor = new T.Color(k.cor);
      const corpo = new T.Mesh(geom, new T.MeshBasicMaterial({ color: cor, transparent: true, opacity: k.opacidade, depthTest: false, depthWrite: false }));
      const bordas = new T.LineSegments(new T.EdgesGeometry(geom), new T.LineBasicMaterial({ color: cor, depthTest: false }));
      corpo.renderOrder = 8; bordas.renderOrder = 9;
      no.add(corpo, bordas);
      return no;
    }

    // barras finas nas 12 arestas: contorno visível da peça escolhida, sem trocar o material dela.
    // `leve` (barras da estrutura): sem o preenchimento laranja e um pouco afastado da peça, para as arestas escuras
    // do perfil continuarem legíveis por dentro do destaque
    function contorno(T, k, leve) {
      const no = new T.Group(), mat = new T.MeshBasicMaterial({ color: new T.Color(CORES.selecao), depthTest: false });
      const medidas = [k.w, k.h, k.d];
      for (let eixo = 0; eixo < 3; eixo++) {
        const [a, b] = [0, 1, 2].filter(i => i !== eixo);
        for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
          const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), mat);
          ajustesDaVista.push(mm => {
            const espessura = (leve ? 2 : 3) * mm, folga = leve ? espessura * 3 : 0;
            const tam = [espessura, espessura, espessura]; tam[eixo] += medidas[eixo] + folga;
            const pos = [0, 0, 0]; pos[a] = sa * (medidas[a] + folga) / 2; pos[b] = sb * (medidas[b] + folga) / 2;
            m.scale.set(...tam);
            m.position.set(...pos);
          });
          m.renderOrder = 8;
          no.add(m);
        }
      }
      // preenchimento semitransparente da caixa inteira (fora de c.malhas: não recebe clique)
      if (leve) return no;
      const preenchimento = new T.Mesh(new T.BoxGeometry(Math.max(k.w, 0.5), Math.max(k.h, 0.5), Math.max(k.d, 0.5)), new T.MeshBasicMaterial({ color: new T.Color(CORES.selecao), transparent: true, opacity: 0.4, depthTest: false, depthWrite: false }));
      preenchimento.renderOrder = 7;
      no.add(preenchimento);
      return no;
    }

    // a peça (ou a frente inteira: as quatro barras juntas) escolhida, como uma caixa só
    function selecionadas() {
      const s = c.caixas.filter(k => k.selecionada && k.tipo !== 'vidro');
      if (!s.length) return null;
      return { ...caixaEnvolvente(s), leve: s.every(k => !!k.corAresta) };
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
      const m = new T.Mesh(new T.PlaneGeometry((x1 - x0) * 1.9, Math.max(d, 200) * 3), new T.MeshBasicMaterial({ map: new T.CanvasTexture(tela), transparent: true, opacity: c.claro ? 0.4 : 1, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, y0 - 1, d / 2);
      c.grupo.add(m);
    }

    function montar() {
      const T = c.T;
      descartar();
      c.grupo = new T.Group();
      c.malhas = [];
      const dobradicas = [];
      const pt = q => new T.Vector2(q[0], q[1]);
      const triangular = (cont, bur) => T.ShapeUtils.triangulateShape(cont.map(pt), bur.map(b => b.map(pt)));
      for (const cx of c.caixas) {
        // barra da estrutura: o perfil extrudado; sem forma ou sem Desenho3D, a caixa de sempre
        const perfil = cx.forma ? malhaDaForma(cx.forma, triangular) : null;
        const aluminio = perfil && !cx.forma.vertices;
        let geom;
        if (perfil) {
          geom = new T.BufferGeometry();
          geom.setAttribute('position', new T.Float32BufferAttribute(perfil.posicoes, 3));
          if (perfil.normais) geom.setAttribute('normal', new T.Float32BufferAttribute(perfil.normais, 3));
          else geom.computeVertexNormals();
        } else geom = new T.BoxGeometry(Math.max(cx.w, 0.5), Math.max(cx.h, 0.5), Math.max(cx.d, 0.5));
        if (cx.fantasma) { colocar(T, fantasma(T, geom, cx), cx); continue; }
        const clara = cx.opacidade !== undefined;
        // bloqueada: cor acinzentada e arestas tracejadas, sem esconder a peça
        const cor = cx.destacada ? misturar(cx.cor, CORES.guia, 0.65) : cx.bloqueada ? misturar(cx.cor, CORES.bloqueada, 0.45) : cx.cor;
        const mat = new T.MeshStandardMaterial({ color: new T.Color(cor), roughness: cx.tipo === 'frente' ? 0.45 : aluminio ? 0.5 : 0.75, metalness: cx.tipo === 'frente' ? 0.4 : aluminio ? 0.15 : 0, transparent: clara, opacity: clara ? cx.opacidade : 1, depthWrite: !clara });
        // barra da estrutura escolhida: material e arestas não mudam (alumínio continua alumínio); o destaque é o contorno laranja afastado
        const malha = new T.Mesh(geom, mat);
        // barra da estrutura: só as arestas de verdade (contorno nas pontas e cantos vivos ao longo), sem diagonais
        const linhasPerfil = perfil ? arestasDaForma(cx.forma) : null;
        let geomBordas;
        if (linhasPerfil && linhasPerfil.length) {
          geomBordas = new T.BufferGeometry();
          geomBordas.setAttribute('position', new T.Float32BufferAttribute(linhasPerfil, 3));
        } else geomBordas = new T.EdgesGeometry(geom, cx.corAresta ? LIMIAR_CANTO : 1);
        const corBorda = cx.corAresta || (c.claro ? CORES.contornoClaro : CORES.contorno);
        const bordas = new T.LineSegments(geomBordas, cx.bloqueada
          ? new T.LineDashedMaterial({ color: new T.Color(CORES.contornoBloqueada), dashSize: 7, gapSize: 5 })
          : new T.LineBasicMaterial({ color: new T.Color(corBorda), transparent: !cx.corAresta, opacity: cx.corAresta ? 1 : c.claro ? 0.85 : 0.6 }));
        if (cx.bloqueada) {
          bordas.computeLineDistances();
          ajustesDaVista.push(mm => { bordas.material.dashSize = 7 * mm; bordas.material.gapSize = 5 * mm; });
        }
        const no = new T.Group();
        no.add(malha, bordas);
        malha.userData.id = cx.id;
        malha.userData.bloqueada = !!cx.bloqueada;
        c.malhas.push(malha);
        colocar(T, no, cx);
        if (cx.dobradicas) dobradicas.push(...cx.dobradicas);
      }
      if (dobradicas.length) Dobradica.desenhar(T, dobradicas, c.grupo);
      const s = selecionadas();
      if (s) colocar(T, contorno(T, s, s.leve), s);
      const segunda = c.caixas.filter(k => k.par && k.tipo !== 'vidro');
      if (segunda.length) { const k = caixaEnvolvente(segunda); colocar(T, contorno(T, k), k); }
      piso(T);
      for (const e of c.eixos) {
        // em pedaços: na perspectiva a ponta fica atrás da câmera e um traço único de 30 m não era desenhado
        const pontos = Array.from({ length: 101 }, (_, i) => ({ x: e.de.x + (e.ate.x - e.de.x) * i / 100, y: e.de.y + (e.ate.y - e.de.y) * i / 100, z: e.de.z + (e.ate.z - e.de.z) * i / 100 }));
        const l = linha(T, pontos, e.cor, e.tracejada, 7, 0.5);
        if (e.tracejada) ajustesDaVista.push(mm => { l.material.dashSize = 7 * mm; l.material.gapSize = 4.2 * mm; });
        l.renderOrder = 6;
        c.grupo.add(l);
      }
      const medida = (k, cor) => {
        const emPe = k.de.x === k.ate.x;
        c.grupo.add(linha(T, [k.de, k.ate], cor));
        for (const p of [k.de, k.ate]) {
          const d = { x: emPe ? 1 : 0, y: emPe ? 0 : 1, z: 0 };
          const l = linha(T, [{ x: -d.x, y: -d.y, z: 0 }, d], cor);
          l.position.set(p.x, p.y, p.z);
          ajustesDaVista.push(mm => l.scale.setScalar(6 * mm));
          c.grupo.add(l);
        }
      };
      for (const k of c.vivas ? c.vivas.linhas : []) medida(k, CORES.cotaViva); // os números são os campos sobre o desenho
      for (const k of c.cotas) {
        medida(k, CORES.cota);
        const s = texto(T, k.texto, 18);
        ajustesDaVista.push(mm => s.scale.set(72 * mm, 18 * mm, 1));
        s.position.set((k.de.x + k.ate.x) / 2, (k.de.y + k.ate.y) / 2, k.de.z);
        c.grupo.add(s);
      }
      const z = (c.cotas[0] && c.cotas[0].de.z) || 0;
      for (const g of c.guias) {
        if (g.eixo !== 'x' && g.eixo !== 'y') continue; // guia de profundidade não tem linha na vista
        const gz = g.z === undefined ? z : g.z;
        const vertical = g.eixo === 'x', l = linha(T, [{ x: 0, y: 0, z: 0 }, { x: vertical ? 0 : 1, y: vertical ? 1 : 0, z: 0 }], CORES.guia, true);
        ajustesDaVista.push((mm, q) => {
          const comprimento = vertical ? q.y1 - q.y0 : q.x1 - q.x0;
          l.position.set(vertical ? g.mm : q.x0, vertical ? q.y0 : g.mm, gz);
          l.scale.set(vertical ? 1 : comprimento, vertical ? comprimento : 1, 1);
          l.material.scale = comprimento;
        });
        c.grupo.add(l);
      }
      c.cena.add(c.grupo);
    }

    function quadroAtual(t) {
      // durante o arraste o enquadramento não muda, senão a peça foge do ponteiro
      if (!c.arraste || !c.base) {
        const l = c.emUso = c.livre, q = enquadrar(c.caixas, t.w / t.h, l);
        c.hSemZoom = q.y1 - q.y0; // vista livre: o zoom amplia a imagem (camera.zoom); a câmera não se aproxima
        c.base = ampliar(q, c.zoom, meioLivre(q, l));
      }
      // o deslocamento da vista entra aqui na de frente; na livre, na projeção da câmera
      c.quadro = c.vista === 'frente' ? deslocarQuadro(c.base, c.pan, (c.base.y1 - c.base.y0) / t.h) : c.base;
      return c.quadro;
    }
    const meioLivre = (q, l) => ({ x: q.x0 + (0.5 + (l.esq - l.dir) / 2) * (q.x1 - q.x0), y: q.y0 + (0.5 + (l.baixo - l.cima) / 2) * (q.y1 - q.y0) });

    // posição (px) da peça escolhida no quadro, para o menu aberto pelo teclado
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

    // ----- gizmo de mover (gizmo3d.js): na UMA peça escolhida, solta e que anda em algum eixo; tamanho constante na tela -----
    // Setas ativas = avisos.eixosDoGizmo(id) (sem ele, x e y); as outras aparecem apagadas e não se escolhem.
    function colocarGizmo() {
      const antes = c.gizmo && c.gizmo.id;
      c.gizmo = null;
      if (!Gizmo || c.ferr === 'puxar' || c.caixas.some(k => k.par)) return; // com duas escolhidas não há o que mover pelas setas
      const k = Gizmo.pecaDoGizmo(c.caixas, k => !k.portaArrastavel && arrastavel(k), caixaDaPeca);
      const ativos = k && !k.rotacao ? (avisos.eixosDoGizmo ? avisos.eixosDoGizmo(k.id) || [] : ['x', 'y']).filter(e => e === 'x' || e === 'y' || e === 'z') : [];
      if (!ativos.length) { c.gizmoSobre = null; return; }
      if (antes !== k.id) c.gizmoSobre = null;
      const centro = { x: k.x, y: k.y, z: k.z };
      noGizmo = Gizmo.montar(c.T, { centro, comprimento: 1, ativos, destaque: (c.arraste && c.arraste.eixo) || c.gizmoSobre });
      c.grupo.add(noGizmo);
      c.gizmo = { id: k.id, centro, faceFrontal: k.z + k.d / 2, ativos };
    }

    function ajustarGizmo(h) {
      if (!noGizmo) return;
      const { centro } = c.gizmo;
      const mm = c.vista === 'frente' ? Gizmo.mmPorPixel({ ortografica: true, alturaMm: c.quadro.y1 - c.quadro.y0, alturaPx: h })
        : Gizmo.mmPorPixel({ fov: c.camera.fov, zoom: c.camera.zoom, alturaPx: h, distancia: c.camera.position.distanceTo(new c.T.Vector3(centro.x, centro.y, centro.z)) });
      const comprimento = Gizmo.COMPRIMENTO_PX * mm;
      Object.assign(c.gizmo, { comprimento, mm });
      noGizmo.scale.setScalar(comprimento);
    }
    // a seta sob o ponteiro (null = nenhuma); o dedo tem área de toque maior
    function setaEm(e) {
      const g = c.gizmo;
      if (!g || !c.renderer || !c.camera) return null;
      const r = raioNoPonto(e.clientX, e.clientY).ray;
      const tol = g.mm * (Gestos.ehDedo(e) ? Gizmo.TOLERANCIA_PX.toque : Gizmo.TOLERANCIA_PX.mouse);
      return Gizmo.setaNoRaio(r.origin, r.direction, g.centro, g.comprimento, g.ativos, tol);
    }
    // mouse parado sobre uma seta: ela fica amarela (só redesenha quando muda)
    function sobreGizmo(e) {
      if (c.arraste || Gestos.ehDedo(e)) return;
      const eixo = e.altKey ? null : setaEm(e);
      if (eixo !== c.gizmoSobre) { c.gizmoSobre = eixo; redesenhar(); }
    }
    const copiaNoGizmo = a => a.copia === 'uma' || a.copia === 'todas';

    function atualizarVista() {
      if (!c.renderer || !c.vivo) return;
      const T = c.T, t = tamanho(), q = quadroAtual(t);
      if (!tamanhoRender || t.w !== tamanhoRender.w || t.h !== tamanhoRender.h) {
        c.renderer.setSize(t.w, t.h, false);
        tamanhoRender = t;
      }
      const centro = new T.Vector3((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, 200);
      const w = q.x1 - q.x0, h = q.y1 - q.y0;
      if (c.vista === 'frente') {
        if (!c.camera || !c.camera.isOrthographicCamera) c.camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 100000);
        Object.assign(c.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
        c.camera.updateProjectionMatrix();
        c.camera.position.set(centro.x, centro.y, 20000);
        c.camera.lookAt(centro.x, centro.y, 0);
      } else {
        if (!c.camera || !c.camera.isPerspectiveCamera) c.camera = new T.PerspectiveCamera(35, t.w / t.h, 10, 100000);
        c.camera.zoom = c.zoom;
        const dist = (c.hSemZoom || h) / 2 / Math.tan(35 * Math.PI / 360) * 1.15, a = c.az * Math.PI / 180, e = c.el * Math.PI / 180;
        const l = c.emUso, m = meioLivre(q, l);
        centro.set(m.x, m.y, 200);
        c.camera.position.set(centro.x + dist * Math.sin(a) * Math.cos(e), centro.y + dist * Math.sin(e), centro.z + dist * Math.cos(a) * Math.cos(e));
        c.camera.lookAt(centro);
        // o centro do giro aparece no meio da área livre, não no meio do quadro
        c.camera.setViewOffset(t.w, t.h, -(l.esq - l.dir) / 2 * t.w - c.pan.x, -(l.cima - l.baixo) / 2 * t.h - c.pan.y, t.w, t.h);
      }
      c.camera.updateMatrixWorld();
      ajustarGizmo(t.h);
      if (quadroPendente === null) quadroPendente = raiz.requestAnimationFrame(() => {
        quadroPendente = null;
        if (!c.vivo) return;
        const q = c.quadro, mm = (q.y1 - q.y0) / tamanhoRender.h;
        for (const ajustar of ajustesDaVista) ajustar(mm, q);
        posicionarCotas();
        c.renderer.render(c.cena, c.camera);
      });
    }

    // ----- cotas ao vivo: campos sobre o desenho, no meio de cada trecho; clicar digita a distância -----
    function criarRotulo(qual) {
      const e = doc.createElement('input');
      e.type = 'text'; e.inputMode = 'numeric'; e.readOnly = true; e.hidden = true; e.className = 'mv-cota'; e.autocomplete = 'off';
      const aplicar = () => {
        if (e.readOnly) return;
        e.readOnly = true;
        const digitado = e.value.replace(/mm/i, '').trim();
        if (c.vivo && digitado !== '' && digitado !== e.dataset.mm && avisos.aoDigitarCota) avisos.aoDigitarCota(Number(e.dataset.peca), qual, digitado);
        else redesenhar();
      };
      e.addEventListener('focus', () => {
        if (!c.vivas || !c.vivas.editavel) return;
        e.readOnly = false; e.dataset.peca = String(c.vivas.id); e.value = e.dataset.mm; e.select();
      });
      e.addEventListener('blur', aplicar);
      e.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') { ev.preventDefault(); e.blur(); }
        else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); e.readOnly = true; e.blur(); redesenhar(); }
      });
      return e;
    }
    function posicionarCotas() {
      if (!c.camada) return;
      const t = tamanho();
      for (const qual of ['antes', 'depois']) {
        const e = c.rotulos[qual], k = c.vivas && c.vivas.linhas.find(l => l.qual === qual);
        if (!k) { e.readOnly = true; e.hidden = true; continue; }
        const v = new c.T.Vector3((k.de.x + k.ate.x) / 2, (k.de.y + k.ate.y) / 2, k.de.z).project(c.camera);
        e.hidden = false;
        e.style.left = Math.round((v.x + 1) / 2 * t.w) + 'px';
        e.style.top = Math.round((1 - v.y) / 2 * t.h) + 'px';
        if (!e.readOnly) continue; // digitando
        e.dataset.mm = String(k.mm);
        e.value = k.mm + ' mm';
        e.tabIndex = c.vivas.editavel ? 0 : -1;
        e.setAttribute('aria-label', k.rotulo);
      }
    }

    function zoom(passo) {
      if (passo === 0) c.pan = SEM_PAN;
      aplicarZoom(passo === 0 ? 1 : c.zoom * (passo > 0 ? PASSO_ZOOM : 1 / PASSO_ZOOM));
    }
    function aplicarZoom(valor) {
      const novo = limitarZoom(valor), k = novo / c.zoom;
      c.pan = { x: c.pan.x * k, y: c.pan.y * k }; // o que estava no meio continua no meio
      c.zoom = novo;
      c.base = null;
      atualizarVista();
    }

    function ponto(clientX, clientY) {
      if (!c.renderer || c.vista !== 'frente' || !c.quadro) return null;
      return pontoNaVista(c.renderer.domElement.getBoundingClientRect(), c.quadro, clientX, clientY);
    }
    const folgaMm = e => (e.pointerType === 'touch' ? 18 : 6) * (c.quadro.y1 - c.quadro.y0) / tamanho().h;
    function raioNoPonto(clientX, clientY) {
      const r = c.renderer.domElement.getBoundingClientRect();
      const raio = new c.T.Raycaster();
      raio.setFromCamera(new c.T.Vector2((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2), c.camera);
      return raio;
    }
    // vista livre: a peça mais próxima da câmera no ponto clicado (null = nenhuma)
    function pecaNoRaio(clientX, clientY) {
      const achado = raioNoPonto(clientX, clientY).intersectObjects(c.malhas, false).find(h => !h.object.userData.bloqueada);
      return achado ? achado.object.userData.id : null;
    }
    function ponto3d(clientX, clientY, z) {
      const r = raioNoPonto(clientX, clientY).ray;
      return noPlano(r.origin, r.direction, z);
    }
    // o que está sob o ponteiro, em qualquer das vistas (null = nada)
    function idEm(e) {
      if (!c.renderer || !c.camera) return null;
      if (c.vista === 'livre') return pecaNoRaio(e.clientX, e.clientY);
      const p = ponto(e.clientX, e.clientY), achado = p && pegar(c.caixas, p.x, p.y, folgaMm(e));
      return achado ? achado.id : null;
    }
    // Empurrar/Puxar: a peça e a face sob o ponteiro, com o ponto apertado (mm); null = nada que se puxe
    function faceEm(e) {
      if (!c.renderer || !c.camera) return null;
      if (c.vista === 'livre') {
        const h = raioNoPonto(e.clientX, e.clientY).intersectObjects(c.malhas, false).find(x => !x.object.userData.bloqueada);
        const k = h && caixaDaPeca(c.caixas, h.object.userData.id);
        if (!puxavel(k)) return null;
        const ponto = { x: h.point.x, y: h.point.y, z: h.point.z };
        return { id: k.id, k, ponto, face: faceDoPonto(k, ponto) };
      }
      // a peça que está de fato sob o ponteiro vem antes da vizinha alcançada só pela folga (a ponta da prateleira
      // encostada na lateral é da prateleira)
      const p = ponto(e.clientX, e.clientY), achado = p && (pegar(c.caixas, p.x, p.y, 0) || pegar(c.caixas, p.x, p.y, folgaMm(e)));
      const k = achado && caixaDaPeca(c.caixas, achado.id);
      if (!puxavel(k)) return null;
      const pt = { x: p.x, y: p.y, z: k.z + k.d / 2 };
      return { id: k.id, k, ponto: pt, face: faceDoPonto(k, pt, ['x', 'y']) };
    }
    function sobreFace(e) {
      if (c.arraste || c.ferr !== 'puxar' || Gestos.ehDedo(e)) return;
      const f = e.altKey || e.shiftKey || e.ctrlKey || e.metaKey ? null : faceEm(e);
      const novo = f ? { id: f.id, face: f.face } : null;
      if (JSON.stringify(novo) === JSON.stringify(c.faceSobre)) return;
      c.faceSobre = novo;
      redesenhar();
      if (avisos.aoSobreFace) avisos.aoSobreFace(novo && novo.id, novo && novo.face);
    }
    const estaArmada = id => !!avisos.armada && avisos.armada() === id;
    // cursor e rótulo do modo (Gestos.cursorDoModo), conforme as teclas e o que há sob o ponteiro
    function consultar(estado) {
      const a = c.arraste;
      if (a && a.tipo === 'face') return { cursor: 'crosshair', rotulo: 'Puxando a face' };
      if (c.ferr === 'puxar' && !estado.gesto && !estado.alt && !estado.shift && !estado.ctrl && c.faceSobre) return { cursor: 'crosshair', rotulo: 'Empurrar/Puxar a face' };
      if (estado.gesto && a && a.eixo) return { cursor: copiaNoGizmo(a) ? 'copy' : 'move', rotulo: Gizmo.rotulo(a.eixo, copiaNoGizmo(a) ? 'copiando' : 'movendo') };
      if (!estado.gesto && !estado.alt && c.gizmoSobre && c.gizmo) {
        const copiar = estado.shift || c.ferr === 'copiar';
        return { cursor: copiar ? 'copy' : 'move', rotulo: Gizmo.rotulo(c.gizmoSobre, copiar ? 'copiar' : 'mover') };
      }
      if (estado.gesto) return Gestos.cursorDoModo({ gesto: estado.gesto });
      const id = idEm({ clientX: estado.x, clientY: estado.y, pointerType: 'mouse' });
      const pega = c.caixas.some(k => k.id === id && arrastavel(k) && !k.bloqueada);
      // a ferramenta da barra faz o papel da tecla que falta (a tecla de verdade sempre vale)
      const o = estado.shift || estado.ctrl || estado.alt ? {} : modificadoresDaFerramenta(c.ferr, pega);
      return Gestos.cursorDoModo({ shift: estado.shift || !!o.shiftKey, ctrl: estado.ctrl || !!o.ctrlKey, alt: estado.alt || !!o.altKey, mover: pega, copiar: pega, armada: pega && estaArmada(id), podeGirar: c.vista === 'livre' });
    }
    // ferramentas da barra vertical = teclas simuladas: mover (Ctrl), copiar (Shift), órbita (Alt), mão (Alt + Shift).
    // Mover e copiar só valem sobre uma peça que se arraste; fora dela o esquerdo continua só escolhendo.
    function modificadoresDaFerramenta(ferr, sobrePeca) {
      if (ferr === 'mover') return sobrePeca ? { ctrlKey: true } : {};
      if (ferr === 'copiar') return sobrePeca ? { shiftKey: true } : {};
      if (ferr === 'orbita') return { altKey: true };
      if (ferr === 'mao') return { altKey: true, shiftKey: true };
      return {};
    }
    function comFerramenta(e) {
      if (c.ferr === 'selecionar' || e.button !== 0 || e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || Gestos.ehDedo(e)) return e;
      let sobrePeca = false;
      if (c.ferr === 'mover' || c.ferr === 'copiar') { const id = idEm(e); sobrePeca = c.caixas.some(k => k.id === id && arrastavel(k) && !k.bloqueada); }
      const o = modificadoresDaFerramenta(c.ferr, sobrePeca);
      if (!Object.keys(o).length) return e;
      return new Proxy(e, { get(alvo, k) { if (k in o) return o[k]; const v = alvo[k]; return typeof v === 'function' ? v.bind(alvo) : v; } });
    }
    // o modo do arraste que começa ou acaba, para o cursor (o dedo não tem cursor)
    function marcarGesto() {
      if (!c.cursor) return;
      const a = c.dedo ? null : c.arraste;
      const modo = !a ? null : a.tipo === 'deslocar' ? 'deslocar' : a.tipo === 'girar' && c.vista === 'livre' ? 'girar'
        : a.tipo !== 'peca' ? null : a.copia === 'uma' || a.copia === 'todas' || (!a.copia && estaArmada(a.id)) ? 'copiar' : 'mover';
      c.cursor.gesto(modo);
    }
    function largar() { c.arraste = null; marcarGesto(); }
    // dedo parado em cima de uma peça: o menu dela
    const longo = Gestos.toqueLongo({
      disparar(onde) {
        const id = c.sobODedo, a = c.arraste;
        // no vazio só há menu quando existe peça bloqueada
        if (!c.vivo || (id === null && !c.caixas.some(k => k.bloqueada))) return;
        largar();
        if (a && a.andou) avisos.aoCancelar();
        avisos.aoMenu(id, onde.clientX, onde.clientY);
      }
    });

    function apertou(e) {
      // Ctrl (ou Cmd) de verdade, sem outra tecla: se soltar sem andar, soma a peça à seleção (avisos.aoSomar);
      // andando, é o mover de sempre. Decidido antes da ferramenta Mover, que só imita o Ctrl.
      const somar = !!avisos.aoSomar && e.button === 0 && !!(e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && !Gestos.ehDedo(e);
      const aguardaPar = avisos.aguardaPar && avisos.aguardaPar();
      e = comFerramenta(e);
      // a cota que está sendo digitada grava antes de a seleção mudar
      if (doc.activeElement && doc.activeElement.className === 'mv-cota') doc.activeElement.blur();
      const gesto = Gestos.classificar(e); // decidido aqui, no começo do gesto
      if (e.altKey) Gestos.usouAlt(doc);
      // um segundo dedo não troca o arraste que já corre
      if (c.arraste && c.arraste.pointerId !== e.pointerId) { longo.soltar(); return; }
      c.dedo = Gestos.ehDedo(e);
      c.sobODedo = null;
      if (gesto === 'nada') return; // o direito é do menu (contextmenu)
      const camera = Gestos.ehCamera(gesto);
      // com tecla ou botão do meio o navegador não pode selecionar texto nem rolar; o campo aberto no cartão ainda precisa gravar
      if (camera || e.shiftKey || e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
      }
      try { e.target.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ }
      const base = { x: e.clientX, y: e.clientY, andou: false, pointerId: e.pointerId, folga: c.dedo ? 10 : 4 };
      if (camera) { c.arraste = { ...base, tipo: gesto }; marcarGesto(); return; }
      // Empurrar/Puxar: a face sob o ponteiro anda no eixo dela (mouse ou dedo)
      if (Gizmo && c.ferr === 'puxar' && !e.ctrlKey && !e.shiftKey && !e.metaKey) {
        const f = faceEm(e), r = f && raioNoPonto(e.clientX, e.clientY).ray;
        const t0 = f ? Gizmo.deslocamentoNoEixo(r.origin, r.direction, f.ponto, f.face[0]) : null;
        if (t0 !== null) {
          e.preventDefault();
          c.arraste = { ...base, tipo: 'face', id: f.id, face: f.face, ponto: f.ponto, t0, mm0: coordDaFace(f.k, f.face) };
          c.faceSobre = { id: f.id, face: f.face };
          marcarGesto();
          if (aguardaPar) c.arraste.soma = f.id;
          else avisos.aoSelecionar(f.id, false);
          return;
        }
      }
      // seta do gizmo (mouse ou dedo): move só naquele eixo; com Shift (ou a ferramenta Copiar), copia no eixo
      const seta = e.altKey ? null : setaEm(e);
      if (seta) {
        const g = c.gizmo, r = raioNoPonto(e.clientX, e.clientY).ray;
        const t0 = Gizmo.deslocamentoNoEixo(r.origin, r.direction, g.centro, seta);
        if (t0 !== null) {
          e.preventDefault();
          c.arraste = { ...base, tipo: 'peca', id: g.id, eixo: seta, centro: { ...g.centro }, t0,
            copia: modoDeCopia(e) || (c.ferr === 'copiar' ? 'uma' : 'mover'), plano: c.vista === 'livre' ? g.faceFrontal : undefined };
          if (somar || aguardaPar) c.arraste.soma = idEm(e);
          c.gizmoSobre = seta;
          marcarGesto();
          return;
        }
      }
      longo.apertar(e);
      if (c.dedo) c.sobODedo = idEm(e); // a bloqueada não é alcançada: o toque longo nela abre o menu do vazio
      const comModo = acao => acao === 'uma' || acao === 'todas' || acao === 'mover' ? acao : null;
      // Shift fora de uma peça que se copie: o esquerdo desloca a câmera (sem arrastar, só escolhe)
      const peloShift = !c.dedo && e.shiftKey;
      if (c.vista === 'livre') {
        const id = idEm(e);
        const k = caixaDaPeca(c.caixas, id);
        const acao = k && acaoNaPeca(e, { livre: true, armada: estaArmada(id) });
        if (acao) {
          const plano = k.z + k.d / 2, p = ponto3d(e.clientX, e.clientY, plano);
          if (p) {
            c.arraste = { ...base, tipo: 'peca', id, plano, dx: k.x - p.x, dy: k.y - p.y, copia: comModo(acao) };
            marcarGesto();
            if (somar || aguardaPar) c.arraste.soma = id; // a seleção só muda ao saber se foi clique ou arraste
            else avisos.aoSelecionar(id, false);
            return;
          }
        }
        if (somar) { c.arraste = { ...base, tipo: 'clique', soma: idEm(e) }; return; }
        // o dedo gira; o mouse sem modificador só escolhe
        c.arraste = { ...base, tipo: c.dedo ? 'girar' : peloShift ? 'deslocar' : 'clique', escolhe: true };
        marcarGesto();
        return;
      }
      const p = ponto(e.clientX, e.clientY);
      if (!p) return;
      const folga = folgaMm(e);
      const sel = c.selecionado, frente = sel && c.frentes.find(f => f.id === sel && !f.erro);
      const alca = frente && alcas(frente).find(a => Math.hypot(a.x - p.x, a.y - p.y) <= folga * 2.5);
      const achado = pegar(c.caixas, p.x, p.y, folga);
      // tamponamento e rodapé se escolhem, mas não se arrastam (id em texto)
      const peca = achado && caixaDaPeca(c.caixas, achado.id);
      const acao = peca && acaoNaPeca(e, { armada: estaArmada(peca.id) });
      if (alca && !(acao && peca.portaArrastavel && (acao !== 'dedo'))) {
        longo.soltar(); c.arraste = { ...base, tipo: 'borda', id: sel, lado: alca.lado }; return;
      }
      if (acao) c.arraste = { ...base, tipo: 'peca', id: peca.id, ...desvioDoArraste(c.caixas, peca.id, p), copia: comModo(acao) };
      else c.arraste = { ...base, tipo: peloShift ? 'deslocar' : 'nada', escolhe: peloShift };
      marcarGesto();
      if (somar || aguardaPar) c.arraste.soma = achado ? achado.id : null;
      else if (c.arraste.tipo !== 'deslocar') avisos.aoSelecionar(achado ? achado.id : null);
    }
    function moveu(e) {
      longo.mover(e);
      const a = c.arraste;
      if (!a) { sobreGizmo(e); sobreFace(e); }
      if (!a || a.pointerId !== e.pointerId) return;
      if (e.altKey) Gestos.usouAlt(doc);
      if (a.tipo === 'nada' && a.soma === undefined) return;
      if (!passoDoArraste(a, e)) return;
      longo.soltar();
      if (a.soma !== undefined) {
        // andou: não era Ctrl + clique; a peça arrastada vira a escolhida, como sempre
        delete a.soma;
        if ((a.tipo === 'peca' && !a.eixo) || a.tipo === 'face') avisos.aoSelecionar(a.id, false);
      }
      if (a.tipo === 'nada') return;
      if (a.tipo === 'girar' || a.tipo === 'deslocar' || a.tipo === 'clique') {
        const dx = e.clientX - a.x, dy = e.clientY - a.y;
        a.x = e.clientX; a.y = e.clientY;
        if (a.tipo === 'girar' && c.vista === 'livre') {
          c.az -= dx * 0.5;
          c.el = Math.min(80, Math.max(-20, c.el + dy * 0.5));
          atualizarVista();
        } else if (a.tipo === 'deslocar') {
          const lim = v => Math.min(MAX_PAN, Math.max(-MAX_PAN, v));
          c.pan = { x: lim(c.pan.x + dx), y: lim(c.pan.y + dy) };
          atualizarVista();
        }
        return;
      }
      if (a.tipo === 'face') {
        // o raio do ponteiro projetado na reta perpendicular à face, a partir do ponto apertado
        const r = raioNoPonto(e.clientX, e.clientY).ray;
        const t = Gizmo.deslocamentoNoEixo(r.origin, r.direction, a.ponto, a.face[0]);
        if (t === null) return;
        avisos.aoPuxarFace(a.id, a.face, Math.round(a.mm0 + t - a.t0), e.altKey);
        return;
      }
      if (a.eixo) {
        // pela seta: o raio do ponteiro projetado na reta do eixo; o centro só anda nesse eixo
        const r = raioNoPonto(e.clientX, e.clientY).ray;
        const t = Gizmo.deslocamentoNoEixo(r.origin, r.direction, a.centro, a.eixo);
        if (t === null) return; // olhando ao longo do eixo: a peça fica onde estava
        const novo = { ...a.centro };
        novo[a.eixo] += t - a.t0;
        // o 7º argumento ({ eixo, mm }) leva também a profundidade; quem não o usa segue com (x, y)
        avisos.aoArrastar(a.id, novo.x, novo.y, e.altKey, a.copia, a.plano, { eixo: a.eixo, mm: novo[a.eixo] });
        return;
      }
      const p = a.plano === undefined ? ponto(e.clientX, e.clientY) : ponto3d(e.clientX, e.clientY, a.plano);
      if (!p) return; // plano de perfil: a peça fica onde estava
      if (a.tipo === 'peca') avisos.aoArrastar(a.id, p.x + a.dx, p.y + a.dy, e.altKey, a.copia, a.plano);
      else avisos.aoArrastarBorda(a.id, a.lado, p.x, p.y);
    }
    function soltou(e) {
      longo.soltar();
      const a = c.arraste;
      if (!a || a.pointerId !== e.pointerId) return;
      largar();
      if (a.soma !== undefined && !a.andou) {
        if (e.type === 'pointerup') {
          if (a.soma !== null) avisos.aoSomar(a.soma);
          else if (avisos.aguardaPar && avisos.aguardaPar()) avisos.aoSelecionar(null);
        }
        redesenhar();
        return;
      }
      if (a.tipo === 'nada') { redesenhar(); return; }
      if (a.tipo === 'girar' || a.tipo === 'clique' || a.tipo === 'deslocar') {
        if (a.escolhe && !a.andou && e.type === 'pointerup' && c.renderer) avisos.aoSelecionar(idEm(e));
        // o enquadramento pode ter ficado parado durante o arraste
        if (a.andou) atualizarVista();
        return;
      }
      if (a.andou) { if (e.type === 'pointerup') avisos.aoSoltar(); else avisos.aoCancelar(); }
      // o enquadramento ficou parado durante o toque (o cartão pode ter aberto): agora se ajusta
      redesenhar();
    }
    // botão direito (o toque longo do dedo é tratado acima, também onde o navegador não avisa)
    function pediuMenu(e) {
      e.preventDefault();
      // no Mac, Ctrl + clique também pede o menu: aí o Ctrl é de mover a peça
      if (c.dedo || (c.arraste && (c.arraste.andou || e.ctrlKey))) return;
      largar();
      avisos.aoMenu(idEm(e), e.clientX, e.clientY); // no vazio (null) só abre se houver bloqueada
    }
    // Esc no meio de um arraste: larga sem aplicar. Devolve se havia arraste de peça ou borda.
    function cancelar() {
      if (!c.arraste || !['peca', 'borda', 'face'].includes(c.arraste.tipo)) return false;
      longo.soltar();
      largar();
      return true;
    }

    function marcarAlcas() {
      const f = c.selecionado && c.frentes.find(q => q.id === c.selecionado && !q.erro);
      if (!f) return;
      const T = c.T;
      for (const a of alcas(f)) {
        const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: new T.Color(CORES.selecao), depthTest: false }));
        m.position.set(a.x, a.y, 0);
        m.renderOrder = 11;
        ajustesDaVista.push(mm => { m.visible = c.vista === 'frente'; m.scale.set(10 * mm, 10 * mm, 1); });
        c.grupo.add(m);
      }
    }
    // destaque laranja da face sob o ponteiro (ou da que está sendo puxada), sobre o desenho
    function marcarFace() {
      const a = c.arraste, f = a && a.tipo === 'face' ? a : c.ferr === 'puxar' ? c.faceSobre : null;
      const k = f && c.grupo && caixaDaPeca(c.caixas, f.id);
      if (!k) return;
      const T = c.T;
      const m = new T.Mesh(new T.BoxGeometry(1, 1, 1),
        new T.MeshBasicMaterial({ color: new T.Color(CORES.selecao), transparent: true, opacity: 0.45, depthTest: false, depthWrite: false }));
      ajustesDaVista.push(mm => {
        const plana = c.vista === 'frente';
        const esp = plana ? Math.min(5 * mm, k[TAMANHO[f.face[0]]]) : 1.5;
        const p = placaDaFace(k, f.face, esp, plana);
        m.position.set(p.x, p.y, p.z);
        m.scale.set(Math.max(p.w, 0.5), Math.max(p.h, 0.5), Math.max(p.d, 0.5));
      });
      m.renderOrder = 12;
      c.grupo.add(m);
    }

    function redesenhar() {
      if (!c.renderer || !c.vivo) return;
      montar();
      colocarGizmo();
      marcarAlcas();
      marcarFace();
      atualizarVista();
      // O raycast pode acontecer antes do próximo frame.
      c.grupo.updateMatrixWorld(true);
    }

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
      el.addEventListener('contextmenu', pediuMenu);
      el.addEventListener('pointerleave', () => { if ((c.gizmoSobre || c.faceSobre) && !c.arraste) { c.gizmoSobre = null; c.faceSobre = null; redesenhar(); } });
      Gestos.semRolagemDoMeio(el);
      el.addEventListener('wheel', e => { e.preventDefault(); if (!c.arraste && e.deltaY) aplicarZoom(c.zoom * fatorDaRoda(e.deltaY * (e.deltaMode === 1 ? 33 : 1))); }, { passive: false });
      c.camada = doc.createElement('div');
      c.camada.className = 'mv-cotas';
      for (const qual of ['antes', 'depois']) { c.rotulos[qual] = criarRotulo(qual); c.camada.appendChild(c.rotulos[qual]); }
      container.appendChild(c.camada);
      // depois dos ouvintes do desenho: o cursor do modo vale por cima
      c.cursor = Gestos.ligarCursor({ el, caixa: container, janela: raiz, consultar });
      if (typeof ResizeObserver === 'function') { c.obs = new ResizeObserver(atualizarVista); c.obs.observe(container); }
      redesenhar();
    }

    const pronto = iniciar().catch(e => { if (avisos.aoErro) avisos.aoErro(e.message || 'Não foi possível abrir o 3D.'); });

    return {
      pronto,
      desenhar(caixas, cotasNovas, guias, selecionado, frentes, vivas, eixosNovos) {
        c.caixas = caixas; c.cotas = cotasNovas; c.guias = guias || []; c.selecionado = selecionado || null; c.frentes = frentes || [];
        c.vivas = vivas || null; c.eixos = eixosNovos || [];
        redesenhar();
      },
      // fundo claro ou escuro (a cor do fundo é do CSS; aqui mudam contornos e sombra)
      fundo(claro) { c.claro = !!claro; if (c.grupo) redesenhar(); },
      vista(nome) { c.vista = nome === 'livre' ? 'livre' : 'frente'; c.zoom = 1; c.pan = SEM_PAN; c.base = null; atualizarVista(); },
      // ferramenta da barra vertical: 'selecionar' | 'mover' | 'copiar' | 'puxar' | 'orbita' | 'mao'
      ferramenta(nome) {
        c.ferr = ['mover', 'copiar', 'puxar', 'orbita', 'mao'].includes(nome) ? nome : 'selecionar';
        c.faceSobre = null;
        if (c.cursor) c.cursor.atualizar();
        redesenhar();
      },
      // vista 3D com a câmera num ângulo pronto (graus): isométrica, de cima, de lado...
      angulo(az, el) { c.vista = 'livre'; c.az = az; c.el = Math.min(80, Math.max(-20, el)); c.zoom = 1; c.pan = SEM_PAN; c.base = null; atualizarVista(); },
      // área coberta por botões e cartão (vale no próximo desenho; durante um arraste o quadro não se mexe)
      livre(l) { c.livre = l || SEM_OCUPADO; if (!c.arraste) c.base = null; },
      zoom,
      ponto,
      cancelar,
      // onde está a peça escolhida, em coordenadas da janela
      posicaoSelecionada() {
        const p = c.renderer && c.quadro ? posicaoDaSelecionada() : null;
        if (!p) return null;
        const r = c.renderer.domElement.getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y };
      },
      mmPorPx: () => c.quadro ? (c.quadro.y1 - c.quadro.y0) / tamanho().h : 0,
      // gizmo de mover: os eixos que se escolhem e onde fica (janela) o meio da seta do eixo dado; null = sem gizmo
      setaNaTela(eixo) {
        const g = c.gizmo;
        if (!g || !g.ativos.includes(eixo) || !c.camera) return null;
        const v = Gizmo.VETORES[eixo], f = (1 + Gizmo.INICIO_SETA) / 2;
        const p = new c.T.Vector3(g.centro.x + v.x * g.comprimento * f, g.centro.y + v.y * g.comprimento * f, g.centro.z + v.z * g.comprimento * f).project(c.camera);
        const r = c.renderer.domElement.getBoundingClientRect();
        return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
      },
      eixosDoGizmo: () => c.gizmo ? c.gizmo.ativos.slice() : [],
      destruir() {
        c.vivo = false;
        if (quadroPendente !== null) raiz.cancelAnimationFrame(quadroPendente);
        longo.soltar();
        if (c.obs) c.obs.disconnect();
        if (c.cursor) { c.cursor.destruir(); c.cursor = null; }
        if (c.camada) { for (const e of Object.values(c.rotulos)) e.readOnly = true; c.camada.remove(); c.camada = null; }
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

  return { CORES, ESP_FRENTE, caixasDaCena, caixaDaPeca, desvioDoArraste, cotas, cotasDaPeca, eixos, pegar, alcas, enquadrar, ocupado, ampliar, limitarZoom, fatorDaRoda, ancora, pontoNaVista, modoDeCopia, acaoNaPeca, passoDoArraste, arrastavel, malhaDaForma, arestasDaForma, LIMIAR_CANTO, noPlano, deslocarQuadro, puxavel, coordDaFace, faceDoPonto, placaDaFace, criar };
});
