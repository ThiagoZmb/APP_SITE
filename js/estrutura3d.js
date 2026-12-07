// ==========================================================================
// Estrutura de alumínio e vidro: cena 3D.
//  PURA (testada no Node, sem DOM nem THREE): caixas da cena no formato de Montador3D.caixasDaCena
//  (centro e dimensões em mm), com a seção real da barra em `forma` e as pontas de 45°, cotas e eixos.
// Barra: tipo 'barra' + forma { eixo, comprimento, du, dv, u0, v0, contorno, vazados, pontas }.
//   contorno/vazados/base das pontas ficam no plano (u, v) da barra (Estrutura.CRUZADOS[eixo] = [u, v]),
//   relativos ao canto mínimo da caixa da barra (0..du, 0..dv); u0/v0 = onde esse canto está na cena (mm).
//   Ponta de 45°: recuo(q) = sinal × (q[eixo] − base), medido a partir da ponta (Tarefa 10 extruda).
// Sem dinheiro.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(
    noNode ? require('../calculo/estrutura.js') : raiz.Estrutura,
    noNode ? require('../calculo/estrutura_pecas.js') : raiz.EstruturaPecas,
    noNode ? require('./montador3d.js') : raiz.Montador3D,
    noNode ? require('../calculo/perfil_secoes.js') : raiz.PerfilSecoes);
  if (noNode) module.exports = lib;
  else raiz.Estrutura3D = lib;
})(typeof self !== 'undefined' ? self : this, function (Estrutura, EstruturaPecas, Montador3D, PerfilSecoes) {
  'use strict';

  const CORES = Montador3D.CORES;
  const COR_LED = '#ffe08a';
  // barra sem cor na biblioteca de seções: cinza-alumínio; arestas grafite, iguais com ou sem seleção (DESIGN.md)
  const COR_ALUMINIO = '#b9bec6';
  const COR_ARESTA = '#1d2129';
  const FINO = 4;                      // caixa de erro: 4 mm na linha da barra
  const LED_LARGURA = 8, LED_ESPESSURA = 3;
  const AFASTO_COTA = 70;              // o mesmo afastamento das cotas do montador
  const CRUZADOS = Estrutura.CRUZADOS;
  const EIXOS = ['x', 'y', 'z'];

  const caixa = (b, extra) => ({
    id: b.id, tipo: b.tipo, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2,
    w: b.x1 - b.x0, h: b.y1 - b.y0, d: b.z1 - b.z0, ...extra
  });
  const temMedida = rb => !!rb && rb.x0 !== null;
  const centro = (rb, a) => (rb[a + '0'] + rb[a + '1']) / 2;
  const dimDe = est => ({ x: est.largura, y: est.altura, z: est.profundidade });

  // parceira do canto na ponta "ponta" da barra b: a referenciada; se a ponta está na caixa, a que se prende a esta
  // nesse ponto (primeiro as da vista de frente, x e y; depois as de profundidade, z; menor id)
  function parceira(est, r, b, rb, ponta) {
    const rbDe = i => r.barras.find(q => q.id === i);
    const ref = b[ponta] && b[ponta].ref;
    if (ref !== 'caixa' && ref !== undefined && ref !== null) {
      const alvo = est.barras.find(q => q.id === ref), ra = rbDe(ref);
      return alvo && alvo.eixo !== b.eixo && temMedida(ra) ? ra : null;
    }
    const e = b.eixo, ponto = rb[e + (ponta === 'ini' ? '0' : '1')];
    const achadas = est.barras
      .filter(c => c.id !== b.id && c.eixo !== e && ['ini', 'fim'].some(k => c[k] && c[k].ref === b.id))
      .map(c => rbDe(c.id))
      .filter(rc => temMedida(rc) && rc[e + '0'] <= ponto && ponto <= rc[e + '1']);
    achadas.sort((a, d) => (a.eixo === 'z') - (d.eixo === 'z') || a.id - d.id);
    return achadas[0] || null;
  }

  // { ini, fim, avisos }: ponta em 45° = { eixo: 'u'|'v', base, sinal }; em 90° (ou sem parceira) = null
  function pontasDaBarra(est, resolvido, id, secaoDe) {
    const r = resolvido && Array.isArray(resolvido.barras) ? resolvido : Estrutura.resolver(est, secaoDe);
    const b = est.barras.find(q => q.id === id), rb = r.barras.find(q => q.id === id);
    const saida = { ini: null, fim: null, avisos: [] };
    if (!b || !temMedida(rb)) return saida;
    const [u, v] = CRUZADOS[b.eixo];
    for (const ponta of ['ini', 'fim']) {
      if (rb[ponta] !== '45') continue;
      const p = parceira(est, r, b, rb, ponta);
      if (!p) {
        const aviso = `Ligação 45° da barra nº ${id} sem barra encontrando.`;
        if (!saida.avisos.includes(aviso)) saida.avisos.push(aviso);
        continue;
      }
      const real = p.eixo, eixo = real === u ? 'u' : 'v';
      const med = rb[real + '1'] - rb[real + '0'];
      // a parceira continua para o lado do centro dela; a base é a face oposta (a de fora do canto)
      const sinal = centro(p, real) >= centro(rb, real) ? 1 : -1;
      saida[ponta] = { eixo, base: sinal > 0 ? 0 : med, sinal };
    }
    return saida;
  }

  // caixa fina de erro na linha da barra: com medida, centrada nela; sem seção, a partir da posição digitada
  function caixaDeErro(est, b, rb) {
    const dim = dimDe(est), lim = {};
    const e = b.eixo;
    if (temMedida(rb)) {
      const a0 = Math.min(rb[e + '0'], rb[e + '1']), a1 = Math.max(rb[e + '0'], rb[e + '1']);
      lim[e] = [a0, Math.max(a1, a0 + FINO)];
      for (const a of CRUZADOS[e]) { const c = centro(rb, a); lim[a] = [c - FINO / 2, c + FINO / 2]; }
    } else {
      lim[e] = [0, dim[e]];
      for (const a of CRUZADOS[e]) {
        const p = (b.pos && b.pos[a]) || { de: 'inicio', mm: 0 }, mm = Number(p.mm) || 0;
        lim[a] = p.de === 'fim' ? [dim[a] - mm - FINO, dim[a] - mm] : [mm, mm + FINO];
      }
    }
    const k = { id: b.id, tipo: 'erro' };
    for (const a of EIXOS) { k[a + '0'] = lim[a][0]; k[a + '1'] = lim[a][1]; }
    return caixa(k, { cor: CORES.erro, opacidade: 0.35 });
  }

  function corDaBarra(secao, b, cores) {
    const daBiblioteca = PerfilSecoes && typeof PerfilSecoes.corDoPerfil === 'function' ? PerfilSecoes.corDoPerfil(secao, b.acabamento) : null;
    return daBiblioteca || cores.aluminio;
  }

  // LED: 8 × 3 mm ao longo da primeira barra, encostado do lado de fora da face de abertura da seção
  function caixaDoLed(est, r, l, secaoDe) {
    const id0 = Array.isArray(l.barras) ? l.barras[0] : undefined;
    const b = est.barras.find(q => q.id === id0), rb = r.barras.find(q => q.id === id0);
    if (!b || !temMedida(rb) || rb.erro) return null;
    const secao = Estrutura.secaoDaBarra(est, b, secaoDe);
    if (!secao) return null;
    const o = Estrutura.secaoOrientada(b, secao), [u, v] = CRUZADOS[b.eixo];
    const real = o.abertura.eixo === 'u' ? u : v, outro = real === u ? v : u;
    const k = { id: l.id, tipo: 'led' };
    k[b.eixo + '0'] = rb[b.eixo + '0']; k[b.eixo + '1'] = rb[b.eixo + '1'];
    const face = o.abertura.sinal > 0 ? rb[real + '1'] : rb[real + '0'];
    [k[real + '0'], k[real + '1']] = o.abertura.sinal > 0 ? [face, face + LED_ESPESSURA] : [face - LED_ESPESSURA, face];
    const c = centro(rb, outro);
    k[outro + '0'] = c - LED_LARGURA / 2; k[outro + '1'] = c + LED_LARGURA / 2;
    return k;
  }

  // fantasmas = barras resolvidas (as de Estrutura.copiarArrastando): semitransparentes, por cima da estrutura
  function caixasDaCena(est, secaoDe, { selecionado, fantasmas, cores } = {}) {
    const paleta = { ...CORES, aluminio: COR_ALUMINIO, ...(cores || {}) };
    const r = Estrutura.resolver(est, secaoDe), saida = [];
    const marca = id => id === selecionado ? { selecionada: true } : {};
    for (const b of est.barras || []) {
      const rb = r.barras.find(q => q.id === b.id);
      const secao = Estrutura.secaoDaBarra(est, b, secaoDe);
      if (!secao || !temMedida(rb) || rb.erro) { saida.push(caixaDeErro(est, b, rb)); continue; }
      const o = Estrutura.secaoOrientada(b, secao), [u, v] = CRUZADOS[b.eixo];
      const pontas = pontasDaBarra(est, r, b.id, secaoDe);
      const forma = {
        eixo: b.eixo, comprimento: rb[b.eixo + '1'] - rb[b.eixo + '0'], du: o.du, dv: o.dv,
        u0: rb[u + '0'], v0: rb[v + '0'], contorno: o.contorno, vazados: o.vazados,
        pontas: { ini: pontas.ini, fim: pontas.fim }
      };
      saida.push(caixa({ ...rb, tipo: 'barra' }, { cor: corDaBarra(secao, b, paleta), corAresta: COR_ARESTA, forma, ...marca(b.id) }));
    }
    const pecas = EstruturaPecas.medir(est, r, secaoDe);
    for (const m of pecas.vidros) {
      if (m.erro || m.x0 === null) continue;
      saida.push(caixa({ ...m, tipo: 'vidro' }, { cor: paleta.vidro, opacidade: 0.4, ...marca(m.id) }));
    }
    for (const l of est.leds || []) {
      const k = caixaDoLed(est, r, l, secaoDe);
      if (k) saida.push(caixa(k, { cor: COR_LED, ...marca(l.id) }));
    }
    for (const k of saida) if (Estrutura.bloqueada(est, k.id)) k.bloqueada = true;
    for (const f of fantasmas || []) {
      if (!temMedida(f)) continue;
      saida.push(caixa({ ...f, tipo: 'barra' }, { cor: CORES.selecao, opacidade: 0.45, fantasma: true }));
    }
    return saida;
  }

  // Altura antes da largura, como Montador3D.cotas, na face da frente
  function cotas(est) {
    const z = est.profundidade + 5, A = est.altura, L = est.largura;
    const linha = (texto, x0, y0, x1, y1) => ({ texto, de: { x: x0, y: y0, z }, ate: { x: x1, y: y1, z } });
    return [linha(`A ${A}`, -AFASTO_COTA, 0, -AFASTO_COTA, A), linha(`L ${L}`, 0, A + AFASTO_COTA, L, A + AFASTO_COTA)];
  }

  const eixos = () => Montador3D.eixos({ rodape: null });

  return { COR_LED, COR_ALUMINIO, COR_ARESTA, caixasDaCena, pontasDaBarra, cotas, eixos };
});
