// ==========================================================================
// Montador de móveis (PURO, navegador e Node): o movimento das frentes, só para ver. Abertura = fração de 0 a 1.
//  - porta de giro: até 110°, na dobradiça, menos se bater no próprio móvel; pivô na quina da face da frente;
//  - basculante: até 90°, no topo;
//  - gaveta: corrediça de extensão total, em passos de 50 mm pela profundidade interna.
// Também: batida entre frentes abertas (caixas giradas) e o desenho do simulador (vista de cima ou de lado).
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./movel.js') : raiz.Movel, noNode ? require('./movel_frentes.js') : raiz.MovelFrentes);
  if (noNode) module.exports = lib;
  else raiz.MovelAberturas = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes) {
  'use strict';

  const ESP_FRENTE = 20, ANGULO_GIRO = 110, ANGULO_BASCULANTE = 90, PASSO_CORREDICA = 50;
  const FOLGA = 0.5; // encostar não é bater

  function embutida(movel, f) {
    const fe = f.ferragem || (f.tipo === 'gaveta' ? movel.ferragemGaveta : movel.ferragem);
    return !!(Movel.FERRAGENS[fe.tipo] || {}).embutida;
  }
  // onde a frente fica na profundidade (z de trás para a frente)
  function faixaZ(movel, r, f) {
    const tamponado = r.caixa.z1 < movel.profundidade;
    if (embutida(movel, f)) return [r.caixa.z1 - ESP_FRENTE, r.caixa.z1];
    return tamponado ? [movel.profundidade - ESP_FRENTE, movel.profundidade] : [r.caixa.z1, r.caixa.z1 + ESP_FRENTE];
  }

  function curso(movel, r) {
    const fundo = movel.pecas.find(p => p.tipo === 'fundo');
    const livre = Math.max(0, r.caixa.z1 - r.caixa.z0 - (fundo ? fundo.espessura : 0));
    return Math.floor(livre / PASSO_CORREDICA) * PASSO_CORREDICA || Math.floor(livre);
  }

  // PURO: o que a abertura `f` faz com a frente (nada quando fechada)
  function transformacao(mov, f) {
    if (!(f > 0)) return {};
    const k = Math.min(1, f);
    if (mov.movimento === 'gaveta') return { avanco: Math.round(mov.max * k) };
    const graus = Math.round(mov.max * k * 100) / 100, m = mov.medida;
    if (mov.movimento === 'basculante') return { rotacao: { eixo: 'x', pivo: { x: 0, y: m.y1, z: mov.z1 }, graus: -graus } };
    const direita = mov.dobradica === 'direita';
    return { rotacao: { eixo: 'y', pivo: { x: direita ? m.x1 : m.x0, y: 0, z: mov.z1 }, graus: direita ? graus : -graus } };
  }

  // ---------- caixas giradas e batida ----------
  const doBloco = b => ({ c: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2], u: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], e: [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0].map(v => Math.max(0, v / 2 - FOLGA)) });
  function solido(mov, f) {
    const m = mov.medida, s = doBloco({ x0: m.x0, x1: m.x1, y0: m.y0, y1: m.y1, z0: mov.z0, z1: mov.z1 }), t = transformacao(mov, f);
    if (t.avanco) s.c[2] += t.avanco;
    if (!t.rotacao) return s;
    const { eixo, pivo, graus } = t.rotacao, a = graus * Math.PI / 180, cos = Math.cos(a), sen = Math.sin(a);
    const girar = eixo === 'y' ? v => [v[0] * cos + v[2] * sen, v[1], -v[0] * sen + v[2] * cos] : v => [v[0], v[1] * cos - v[2] * sen, v[1] * sen + v[2] * cos];
    const p = [eixo === 'y' ? pivo.x : 0, eixo === 'x' ? pivo.y : 0, pivo.z];
    s.c = girar(s.c.map((v, i) => v - p[i])).map((v, i) => v + p[i]);
    s.u = s.u.map(girar);
    return s;
  }
  const ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vetorial = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // teorema do eixo separador para duas caixas giradas
  function tocam(a, b) {
    const d = a.c.map((v, i) => b.c[i] - v);
    const eixos = [...a.u, ...b.u];
    for (const p of a.u) for (const q of b.u) eixos.push(vetorial(p, q));
    return eixos.every(n => {
      if (ponto(n, n) < 1e-8) return true;
      const raio = s => s.u.reduce((soma, u, i) => soma + s.e[i] * Math.abs(ponto(u, n)), 0);
      return Math.abs(ponto(d, n)) < raio(a) + raio(b);
    });
  }

  // até onde a porta de giro abre sem atravessar o próprio móvel (o que já encosta nela fechada não conta)
  function anguloLivre(mov, blocos) {
    const fechada = solido(mov, 0);
    const obstaculos = blocos.map(doBloco).filter(b => !tocam(fechada, b));
    for (let graus = 1; graus <= ANGULO_GIRO; graus++) {
      const s = solido({ ...mov, max: ANGULO_GIRO }, graus / ANGULO_GIRO);
      if (obstaculos.some(o => tocam(s, o))) return graus - 1;
    }
    return ANGULO_GIRO;
  }

  const guardados = new WeakMap(); // o móvel nunca é alterado: cada edição cria outro
  // as frentes que se movem (as com erro ficam de fora)
  function movimentos(movel) {
    const g = guardados.get(movel), chave = JSON.stringify(movel);
    if (g && g.chave === chave) return g.lista;
    const r = Movel.resolver(movel), lista = [];
    for (const medida of Frentes.medir(movel)) {
      if (medida.erro) continue;
      const f = movel.frentes.find(q => q.id === medida.id), [z0, z1] = faixaZ(movel, r, f);
      const mov = { id: f.id, tipo: f.tipo, dobradica: f.tipo === 'porta' ? f.dobradica : null, medida, z0, z1,
        movimento: f.tipo === 'porta' ? 'giro' : f.tipo === 'gaveta' ? 'gaveta' : 'basculante', unidade: f.tipo === 'gaveta' ? 'mm' : '°', limitado: false };
      if (mov.movimento === 'gaveta') mov.max = curso(movel, r);
      else if (mov.movimento === 'basculante') mov.max = ANGULO_BASCULANTE;
      else { mov.max = anguloLivre(mov, r.blocos); mov.limitado = mov.max < ANGULO_GIRO; }
      lista.push(mov);
    }
    guardados.set(movel, { chave, lista });
    return lista;
  }
  const movimento = (movel, id) => movimentos(movel).find(m => m.id === id) || null;

  // para cada frente aberta: a primeira outra frente aberta em que ela bate no caminho, e a partir de quanto
  function batidas(movel, fracoes) {
    const abertas = movimentos(movel).filter(m => fracoes[m.id] > 0), saida = [];
    for (const a of abertas) {
      const passo = a.movimento === 'gaveta' ? 10 : 1, ate = a.max * Math.min(1, fracoes[a.id]);
      const outras = abertas.filter(b => b !== a).map(b => ({ id: b.id, s: solido(b, fracoes[b.id]) }));
      if (!outras.length || !a.max) continue;
      for (let v = passo; ; v += passo) {
        const aqui = Math.min(v, ate), s = solido(a, aqui / a.max), achada = outras.find(o => tocam(s, o.s));
        if (achada) { saida.push({ id: a.id, com: achada.id, em: Math.round(aqui) }); break; }
        if (v >= ate) break;
      }
    }
    return saida;
  }

  // ---------- valores digitados e textos ----------
  const valor = (mov, f) => Math.round(mov.max * Math.min(1, Math.max(0, f || 0)));
  const texto = (mov, f) => mov.unidade === '°' ? `${valor(mov, f)}°` : `${valor(mov, f)} mm · ${Math.round(Math.min(1, Math.max(0, f || 0)) * 100)}%`;
  function fracao(mov, digitado) {
    const t = String(digitado).trim().replace(',', '.'), v = Number(t);
    if (t === '' || !Number.isFinite(v) || !mov.max) return null;
    return Math.min(mov.max, Math.max(0, v)) / mov.max;
  }

  // ---------- diagrama do simulador (unidades do SVG; a folha mede 100) ----------
  const FOLHA = 100, GAVETA = { atras: 14, face: 84, curso: 70 };
  const arredondar = v => Math.round(v * 100) / 100;
  const reta = (x1, y1, x2, y2) => ({ x1: arredondar(x1), y1: arredondar(y1), x2: arredondar(x2), y2: arredondar(y2) });
  function diagrama(mov, f) {
    const k = Math.min(1, Math.max(0, f || 0)), rotulo = texto(mov, k);
    if (mov.movimento === 'gaveta') {
      const x = GAVETA.face + GAVETA.curso * k;
      return { vista: 'Vista de lado', caixa: '0 0 180 100', rotulo, pivo: null, arco: `M ${GAVETA.face} 82 H ${GAVETA.face + GAVETA.curso}`,
        movel: reta(GAVETA.atras, 22, GAVETA.face, 78), fechada: reta(GAVETA.face, 20, GAVETA.face, 80), folha: reta(x, 20, x, 80),
        gaveta: reta(GAVETA.atras + GAVETA.curso * k + 4, 34, x, 70), texto: { x: 90, y: 96 } };
    }
    const a = k * mov.max * Math.PI / 180, fim = mov.max * Math.PI / 180;
    if (mov.movimento === 'basculante') {
      const p = { x: 40, y: 18 }, em = g => [p.x + FOLHA * Math.sin(g), p.y + FOLHA * Math.cos(g)];
      const [x0, y0] = em(0), [x1, y1] = em(fim), [x, y] = em(a);
      return { vista: 'Vista de lado', caixa: '0 0 170 140', rotulo, pivo: p, arco: `M ${arredondar(x0)} ${arredondar(y0)} A ${FOLHA} ${FOLHA} 0 0 0 ${arredondar(x1)} ${arredondar(y1)}`,
        movel: reta(6, p.y, p.x, p.y + FOLHA), fechada: reta(p.x, p.y, x0, y0), folha: reta(p.x, p.y, x, y), texto: { x: 108, y: 128 } };
    }
    const s = mov.dobradica === 'direita' ? -1 : 1, p = { x: s > 0 ? 48 : 122, y: 26 };
    const em = g => [p.x + s * FOLHA * Math.cos(g), p.y + FOLHA * Math.sin(g)];
    const [x0, y0] = em(0), [x1, y1] = em(fim), [x, y] = em(a);
    return { vista: 'Vista de cima', caixa: '0 0 170 150', rotulo, pivo: p, arco: `M ${arredondar(x0)} ${arredondar(y0)} A ${FOLHA} ${FOLHA} 0 0 ${s > 0 ? 1 : 0} ${arredondar(x1)} ${arredondar(y1)}`,
      movel: reta(Math.min(p.x, x0), 6, Math.max(p.x, x0), p.y - 3), fechada: reta(p.x, p.y, x0, y0), folha: reta(p.x, p.y, x, y), texto: { x: s > 0 ? 138 : 32, y: 142 } };
  }
  // o ponteiro no diagrama vira abertura
  function fracaoDoPonto(mov, x, y) {
    if (mov.movimento === 'gaveta') return Math.min(1, Math.max(0, (x - GAVETA.face) / GAVETA.curso));
    const d = diagrama(mov, 0), dx = x - d.pivo.x, dy = y - d.pivo.y;
    const adiante = mov.movimento === 'basculante' ? dy : dx * (mov.dobradica === 'direita' ? -1 : 1); // ao longo da folha fechada
    const fora = mov.movimento === 'basculante' ? dx : dy;                                                // no sentido de abrir
    let graus = Math.atan2(fora, adiante) * 180 / Math.PI;
    if (fora < 0) graus = adiante > 0 ? 0 : mov.max;
    return mov.max ? Math.min(mov.max, Math.max(0, graus)) / mov.max : 0;
  }

  // começa e termina devagar
  const suave = t => { const k = Math.min(1, Math.max(0, t)); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };

  return { ESP_FRENTE, ANGULO_GIRO, ANGULO_BASCULANTE, embutida, faixaZ, movimentos, movimento, transformacao, solido, tocam, batidas, valor, texto, fracao, diagrama, fracaoDoPonto, suave };
});
