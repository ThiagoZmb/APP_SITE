// ==========================================================================
// Estrutura de alumínio e vidro (PURO, navegador e Node): vidros, LEDs e acessórios, em mm. Sem dinheiro.
// Usa Estrutura (calculo/estrutura.js). Funções nunca mudam a entrada; secaoDe é sempre o último argumento.
//
// Plano do vidro: eixos no plano (A = "deitado", B = "em pé") e eixo normal N.
//   xy (frente):     A = x, B = y, N = z; a face é a da frente (barras com z mais perto da profundidade).
//   yz (lateral):    A = z, B = y, N = x; lado esquerdo se x < largura/2, senão direito; ponto no meio da profundidade.
//   xz (horizontal): A = x, B = z, N = y; a altura das barras mais próxima de y; ponto no meio da profundidade.
// Quadro = [B-baixo, B-cima, A-esquerda, A-direita]: as duas barras do eixo A mais próximas abaixo/acima do ponto
// em B e as duas do eixo B mais próximas à esquerda/direita em A (formato v1: [baixo/frente-1, cima/frente-2, esq, dir]).
// Medidas: dim1 corre em B, dim2 em A (Altura antes da largura).
// ==========================================================================
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./estrutura.js'));
  else raiz.EstruturaPecas = fabrica(raiz.Estrutura);
})(typeof self !== 'undefined' ? self : this, function (Estrutura) {
  'use strict';

  const ESPESSURA_PADRAO = 4;
  const FOLGA_PADRAO = 2;
  const RECUO_PADRAO = 0;
  const PLANOS = ['xy', 'yz', 'xz'];
  const MONTAGENS = ['encaixado', 'sobreposto'];
  const LED_MAX = 100000;
  const QTD_MAX = 999;
  const EIXOS_PLANO = { xy: { A: 'x', B: 'y', N: 'z' }, yz: { A: 'z', B: 'y', N: 'x' }, xz: { A: 'x', B: 'z', N: 'y' } };
  const NOMES = { xy: ['Altura', 'Largura'], yz: ['Altura', 'Profundidade'], xz: ['Profundidade', 'Largura'] };

  const falha = erro => ({ ok: false, erro });
  const copia = o => JSON.parse(JSON.stringify(o));
  const inteiro = Estrutura.inteiro;
  const texto = v => typeof v === 'string' ? v.trim() : '';
  const vazio = v => v === null || v === undefined || String(v).trim() === '';
  const dimDe = est => ({ x: est.largura, y: est.altura, z: est.profundidade });
  const temMedida = rb => !!rb && rb.x0 !== null && rb.corte > 0;
  const centro = (rb, a) => (rb[a + '0'] + rb[a + '1']) / 2;
  const dentro = (rb, a, val) => rb[a + '0'] <= val && val <= rb[a + '1'];

  // ---------------------------------------------------------------- quadro
  function acharQuadro(est, plano, x, y, secaoDe) {
    if (!PLANOS.includes(plano) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const { A, B, N } = EIXOS_PLANO[plano], dim = dimDe(est);
    const r = Estrutura.resolver(est, secaoDe);
    const candidatas = r.barras.filter(rb => temMedida(rb) && (rb.eixo === A || rb.eixo === B));
    if (!candidatas.length) return null;
    // nível da face no eixo normal
    const alvo = plano === 'xy' ? dim.z : plano === 'yz' ? (x < dim.x / 2 ? 0 : dim.x) : y;
    let nivel = null;
    for (const rb of candidatas) {
      const c = centro(rb, N);
      if (nivel === null || Math.abs(c - alvo) < Math.abs(nivel - alvo)) nivel = c;
    }
    const face = candidatas.filter(rb => dentro(rb, N, nivel));
    const ponto = { x, y, z: dim.z / 2 };
    const pa = ponto[A], pb = ponto[B];
    const maisPerto = (lista, eixo, ref, lado) => {
      let melhor = null;
      for (const rb of lista) {
        const c = centro(rb, eixo);
        if (lado < 0 ? !(c < ref) : !(c > ref)) continue;
        if (!melhor || (lado < 0 ? c > melhor.c : c < melhor.c)) melhor = { id: rb.id, c };
      }
      return melhor ? melhor.id : null;
    };
    const deitadas = face.filter(rb => rb.eixo === A && dentro(rb, A, pa));
    const empe = face.filter(rb => rb.eixo === B && dentro(rb, B, pb));
    const barras = [maisPerto(deitadas, B, pb, -1), maisPerto(deitadas, B, pb, 1), maisPerto(empe, A, pa, -1), maisPerto(empe, A, pa, 1)];
    return barras.includes(null) ? null : { plano, barras };
  }

  // ---------------------------------------------------------------- vidros
  function inserirVidro(est, plano, x, y, produto, secaoDe) {
    if (!PLANOS.includes(plano)) return falha('Escolha o plano do vidro.');
    const prod = texto(produto);
    if (!prod) return falha('Escolha o vidro.');
    const quadro = acharQuadro(est, plano, x, y, secaoDe);
    if (!quadro) return falha('Não há quadro fechado de barras nesse ponto.');
    const m = copia(est), id = m.proximoId++;
    m.vidros.push({ id, produto: prod, espessura: ESPESSURA_PADRAO, montagem: 'encaixado', folga: FOLGA_PADRAO, recuo: RECUO_PADRAO, canal: null, quadro });
    return { ok: true, estrutura: m, id };
  }

  const LIMITES_VIDRO = {
    espessura: [1, 50, 'Informe a espessura do vidro em mm (número inteiro de 1 a 50).'],
    folga: [0, 100, 'Informe a folga do vidro em mm (número inteiro de 0 a 100).'],
    recuo: [0, 100, 'Informe o recuo do vidro em mm (número inteiro de 0 a 100).'],
    canal: [0, 100, 'Informe a profundidade do canal em mm (número inteiro de 0 a 100).']
  };
  function editarVidro(est, id, campo, valor) {
    const m = copia(est), v = (m.vidros || []).find(q => q.id === id);
    if (!v) return falha('Vidro não encontrado.');
    if (campo === 'produto') {
      const p = texto(valor);
      if (!p) return falha('Escolha o vidro.');
      v.produto = p;
    } else if (campo === 'montagem') {
      if (!MONTAGENS.includes(valor)) return falha('Escolha a montagem do vidro: encaixado ou sobreposto.');
      v.montagem = valor;
    } else if (LIMITES_VIDRO[campo]) {
      if (campo === 'canal' && vazio(valor)) { v.canal = null; return { ok: true, estrutura: m }; }
      const [lo, hi, msg] = LIMITES_VIDRO[campo], n = inteiro(valor);
      if (!(n >= lo && n <= hi)) return falha(msg);
      v[campo] = n;
    } else return falha('Campo do vidro inválido.');
    return { ok: true, estrutura: m };
  }

  // canal de um lado: pela seção (abertura voltada para o centro do quadro) ou o digitado; largura do canal só pela seção
  function canalDoLado(est, barra, eixo, sinal, vidro, secaoDe) {
    const secao = Estrutura.secaoDaBarra(est, barra, secaoDe);
    const c = secao && secao.canalVidro;
    if (c && typeof c === 'object') {
      const o = Estrutura.secaoOrientada(barra, secao);
      const [u, v] = Estrutura.CRUZADOS[barra.eixo];
      const real = o.abertura.eixo === 'u' ? u : v;
      if (real === eixo && o.abertura.sinal === sinal) return { canal: secao.altura - c.y0, largura: c.x1 - c.x0 };
    }
    return Number.isFinite(vidro.canal) ? { canal: vidro.canal, largura: null } : null;
  }

  function medirVidro(est, rbs, v, secaoDe) {
    const vazioV = { id: v.id, plano: null, dim1: null, dim2: null, nomes: null, x0: null, x1: null, y0: null, y1: null, z0: null, z1: null, erro: null, aviso: null };
    const q = v.quadro;
    const semQuadro = () => ({ ...vazioV, erro: `Vidro nº ${v.id}: sem quadro fechado.` });
    if (!q || !PLANOS.includes(q.plano) || !Array.isArray(q.barras) || q.barras.length !== 4) return semQuadro();
    const { A, B, N } = EIXOS_PLANO[q.plano], dim = dimDe(est);
    const bs = q.barras.map(i => est.barras.find(b => b.id === i));
    const rs = q.barras.map(i => rbs.find(r => r.id === i));
    if (bs.some(b => !b) || rs.some(r => !temMedida(r))) return semQuadro();
    const [baixo, cima, esq, dir] = rs;
    if (baixo.eixo !== A || cima.eixo !== A || esq.eixo !== B || dir.eixo !== B) return semQuadro();
    const internoB = cima[B + '0'] - baixo[B + '1'], internoA = dir[A + '0'] - esq[A + '1'];
    if (!(internoB > 0 && internoA > 0)) return semQuadro();
    const base = { ...vazioV, plano: q.plano, nomes: NOMES[q.plano].slice() };
    const pos = {};
    const nMin = Math.min(...rs.map(r => r[N + '0'])), nMax = Math.max(...rs.map(r => r[N + '1']));

    if (v.montagem === 'sobreposto') {
      const rec = v.recuo;
      pos[B] = [baixo[B + '0'] + rec, cima[B + '1'] - rec];
      pos[A] = [esq[A + '0'] + rec, dir[A + '1'] - rec];
      // em cima, no horizontal; virado para a borda da caixa mais próxima, no vertical
      const fora = q.plano === 'xz' || (nMin + nMax) / 2 >= dim[N] / 2;
      pos[N] = fora ? [nMax, nMax + v.espessura] : [nMin - v.espessura, nMin];
    } else {
      const lados = [[bs[0], B, 1], [bs[1], B, -1], [bs[2], A, 1], [bs[3], A, -1]].map(([b, eixo, sinal]) => canalDoLado(est, b, eixo, sinal, v, secaoDe));
      if (lados.includes(null)) return { ...base, plano: q.plano, erro: `Vidro nº ${v.id}: informe a profundidade do canal.` };
      const meia = v.folga / 2;
      pos[B] = [baixo[B + '1'] - lados[0].canal + meia, cima[B + '0'] + lados[1].canal - meia];
      pos[A] = [esq[A + '1'] - lados[2].canal + meia, dir[A + '0'] + lados[3].canal - meia];
      const meio = rs.reduce((s, r) => s + centro(r, N), 0) / 4;
      pos[N] = [meio - v.espessura / 2, meio + v.espessura / 2];
      const larguras = lados.map(l => l.largura).filter(w => w !== null && v.espessura > w);
      if (larguras.length) base.aviso = `Vidro nº ${v.id}: espessura ${v.espessura} mm maior que o canal (${Math.min(...larguras)} mm).`;
    }
    // nunca zero nem negativo: folga ou recuo maior que o quadro vira pendência, sem medida
    if (!(pos[B][1] - pos[B][0] > 0 && pos[A][1] - pos[A][0] > 0)) {
      return { ...vazioV, plano: q.plano, nomes: NOMES[q.plano].slice(), erro: `Vidro nº ${v.id}: folga ou recuo maior que o quadro.` };
    }
    for (const a of ['x', 'y', 'z']) { base[a + '0'] = pos[a][0]; base[a + '1'] = pos[a][1]; }
    base.dim1 = pos[B][1] - pos[B][0];
    base.dim2 = pos[A][1] - pos[A][0];
    return base;
  }

  // ---------------------------------------------------------------- LEDs
  const barrasOk = (est, ids) => Array.isArray(ids) && ids.length > 0 && ids.every(i => est.barras.some(b => b.id === i)) && new Set(ids).size === ids.length;
  const acabamentoDe = v => vazio(v) ? null : String(v).trim();

  function inserirLed(est, barras, produto, acabamento) {
    const prod = texto(produto);
    if (!prod) return falha('Escolha o LED.');
    if (!barrasOk(est, barras)) return falha('Escolha as barras do LED.');
    const m = copia(est), id = m.proximoId++;
    m.leds.push({ id, produto: prod, acabamento: acabamentoDe(acabamento), barras: barras.slice(), comprimento: null });
    return { ok: true, estrutura: m, id };
  }
  function editarLed(est, id, campo, valor) {
    const m = copia(est), l = (m.leds || []).find(q => q.id === id);
    if (!l) return falha('LED não encontrado.');
    if (campo === 'produto') {
      const p = texto(valor);
      if (!p) return falha('Escolha o LED.');
      l.produto = p;
    } else if (campo === 'acabamento') {
      l.acabamento = acabamentoDe(valor);
    } else if (campo === 'barras') {
      if (!barrasOk(m, valor)) return falha('Escolha as barras do LED.');
      l.barras = valor.slice();
    } else if (campo === 'comprimento') {
      if (vazio(valor)) l.comprimento = null;
      else {
        const n = inteiro(valor);
        if (!(n >= 1 && n <= LED_MAX)) return falha(`Informe o comprimento do LED em mm (número inteiro de 1 a ${LED_MAX}).`);
        l.comprimento = n;
      }
    } else return falha('Campo do LED inválido.');
    return { ok: true, estrutura: m };
  }
  function medirLed(rbs, l) {
    const ids = Array.isArray(l.barras) ? l.barras : [];
    if (!ids.length) return { id: l.id, metros: null, erro: `LED nº ${l.id}: sem barra.` };
    if (Number.isFinite(l.comprimento)) return { id: l.id, metros: l.comprimento / 1000, erro: null };
    let soma = 0;
    for (const i of ids) {
      const rb = rbs.find(r => r.id === i);
      if (!temMedida(rb)) return { id: l.id, metros: null, erro: `LED nº ${l.id}: comprimento da barra nº ${i} desconhecido.` };
      soma += rb.corte;
    }
    return { id: l.id, metros: soma / 1000, erro: null };
  }

  // ---------------------------------------------------------------- acessórios
  const MSG_QTD = `Informe a quantidade (número inteiro de 1 a ${QTD_MAX}).`;
  function inserirAcessorio(est, produto, quantidade) {
    const prod = texto(produto);
    if (!prod) return falha('Escolha o acessório.');
    const n = inteiro(quantidade);
    if (!(n >= 1 && n <= QTD_MAX)) return falha(MSG_QTD);
    const m = copia(est), id = m.proximoId++;
    m.acessorios.push({ id, produto: prod, quantidade: n, ligadoA: null });
    return { ok: true, estrutura: m, id };
  }
  function editarAcessorio(est, id, campo, valor) {
    const m = copia(est), a = (m.acessorios || []).find(q => q.id === id);
    if (!a) return falha('Acessório não encontrado.');
    if (campo === 'produto') {
      const p = texto(valor);
      if (!p) return falha('Escolha o acessório.');
      a.produto = p;
    } else if (campo === 'quantidade') {
      const n = inteiro(valor);
      if (!(n >= 1 && n <= QTD_MAX)) return falha(MSG_QTD);
      a.quantidade = n;
    } else return falha('Campo do acessório inválido.');
    return { ok: true, estrutura: m };
  }

  // ---------------------------------------------------------------- medir
  function medir(est, resolvido, secaoDe) {
    const r = resolvido && Array.isArray(resolvido.barras) ? resolvido : Estrutura.resolver(est, secaoDe);
    const vidros = (est.vidros || []).map(v => medirVidro(est, r.barras, v, secaoDe));
    const leds = (est.leds || []).map(l => medirLed(r.barras, l));
    const pendencias = [...vidros, ...leds].map(p => p.erro).filter(Boolean);
    const avisos = vidros.map(v => v.aviso).filter(Boolean);
    return { vidros, leds, pendencias, avisos };
  }

  return {
    ESPESSURA_PADRAO, FOLGA_PADRAO, RECUO_PADRAO, PLANOS,
    acharQuadro, inserirVidro, editarVidro, inserirLed, editarLed, inserirAcessorio, editarAcessorio, medir
  };
});
