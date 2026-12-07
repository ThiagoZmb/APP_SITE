// ==========================================================================
// Estrutura de alumínio e vidro (PURO, navegador e Node): lista de materiais ao vivo, SEM PREÇO.
// Usa Estrutura (calculo/estrutura.js) e EstruturaPecas (calculo/estrutura_pecas.js). Nunca muda a entrada.
//
// listar(est, secaoDe) -> { perfis, vidros, leds, acessorios, pendencias, avisos, valida }
//   perfis:  [{ produto, acabamento, barras, metros, cortes: [{ comprimento, ini, fim, quantidade }] }]
//            por produto + acabamento; cortes iguais (comprimento + pontas, sem importar a ordem) somam,
//            em ordem decrescente de comprimento; metros arredondado a 0,001.
//   vidros:  [{ produto, espessura, montagem, pecas: [{ dim1, dim2, nomes, quantidade }], m2 }]
//            por produto + espessura + montagem; m2 arredondado a 0,0001.
//   leds:    [{ produto, acabamento, metros }]; acessorios: [{ produto, unidades }].
// Peça com erro fica fora das somas; o erro vai para pendencias, nesta ordem: barras (resolver), barras presas
// a barra com pendência, vidros e LEDs (medir), acessórios sem produto ou com quantidade inválida. valida = sem pendência.
// Nenhum campo de dinheiro: a etapa de preço consome estes grupos.
// ==========================================================================
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./estrutura.js'), require('./estrutura_pecas.js'));
  else raiz.EstruturaMateriais = fabrica(raiz.Estrutura, raiz.EstruturaPecas);
})(typeof self !== 'undefined' ? self : this, function (Estrutura, EstruturaPecas) {
  'use strict';

  const QTD_MAX = 999;   // mesmo limite de EstruturaPecas.inserirAcessorio
  const arred =(n, casas) => { const f = Math.pow(10, casas); return Math.round(n * f) / f; };
  const nomeOuNulo = s => (s === undefined || s === null || String(s).trim() === '') ? null : String(s);

  // Agrupa por chave mantendo a ordem da primeira aparição.
  function agrupador(criar) {
    const mapa = new Map();
    return {
      pegar(chave, ...args) {
        if (!mapa.has(chave)) mapa.set(chave, criar(...args));
        return mapa.get(chave);
      },
      lista: () => [...mapa.values()]
    };
  }

  function listar(est, secaoDe) {
    const resolvido = Estrutura.resolver(est, secaoDe);
    const medido = EstruturaPecas.medir(est, resolvido, secaoDe);
    const porId = new Map((est.barras || []).map(b => [b.id, b]));

    // perfis. Barra presa (ini ou fim) a uma barra com pendência: o resolver a estende até a face da caixa
    // (o 3D ainda a desenha), mas esse comprimento não é real, então fica fora das somas e vira pendência.
    const comErro = new Set(resolvido.barras.filter(r => r.erro).map(r => r.id));
    const dependencias = [];
    const gPerfis = agrupador((produto, acabamento) => ({ produto, acabamento, barras: 0, mm: 0, cortes: new Map() }));
    for (const r of resolvido.barras) {
      if (r.erro || !(r.corte > 0)) continue;
      const b = porId.get(r.id) || {};
      const refQuebrada = ['ini', 'fim'].map(p => b[p] && b[p].ref).find(ref => ref !== 'caixa' && comErro.has(ref));
      if (refQuebrada !== undefined) {
        dependencias.push(`Barra nº ${r.id}: presa à barra nº ${refQuebrada}, que está com pendência.`);
        continue;
      }
      const produto = nomeOuNulo(b.produto), acabamento = nomeOuNulo(b.acabamento);
      const g = gPerfis.pegar(JSON.stringify([produto, acabamento]), produto, acabamento);
      g.barras += 1;
      g.mm += r.corte;
      const [ini, fim] = [String(r.ini), String(r.fim)].sort();
      const k = `${r.corte}|${ini}|${fim}`;
      const c = g.cortes.get(k) || { comprimento: r.corte, ini, fim, quantidade: 0 };
      c.quantidade += 1;
      g.cortes.set(k, c);
    }
    const perfis = gPerfis.lista().map(g => ({
      produto: g.produto, acabamento: g.acabamento, barras: g.barras, metros: arred(g.mm / 1000, 3),
      cortes: [...g.cortes.values()].sort((a, b) => b.comprimento - a.comprimento || a.ini.localeCompare(b.ini) || a.fim.localeCompare(b.fim))
    }));

    // vidros
    const vidrosEst = new Map((est.vidros || []).map(v => [v.id, v]));
    const gVidros = agrupador((produto, espessura, montagem) => ({ produto, espessura, montagem, mm2: 0, pecas: new Map() }));
    for (const m of medido.vidros) {
      if (m.erro || !(m.dim1 > 0 && m.dim2 > 0)) continue;
      const v = vidrosEst.get(m.id) || {};
      const produto = nomeOuNulo(v.produto), espessura = Number.isFinite(v.espessura) ? v.espessura : null, montagem = nomeOuNulo(v.montagem);
      const g = gVidros.pegar(JSON.stringify([produto, espessura, montagem]), produto, espessura, montagem);
      g.mm2 += m.dim1 * m.dim2;
      const nomes = Array.isArray(m.nomes) ? m.nomes.slice() : null;
      const k = JSON.stringify([m.dim1, m.dim2, nomes]);
      const p = g.pecas.get(k) || { dim1: m.dim1, dim2: m.dim2, nomes, quantidade: 0 };
      p.quantidade += 1;
      g.pecas.set(k, p);
    }
    const vidros = gVidros.lista().map(g => ({
      produto: g.produto, espessura: g.espessura, montagem: g.montagem,
      pecas: [...g.pecas.values()].sort((a, b) => b.dim1 - a.dim1 || b.dim2 - a.dim2),
      m2: arred(g.mm2 / 1e6, 4)
    }));

    // LEDs
    const ledsEst = new Map((est.leds || []).map(l => [l.id, l]));
    const gLeds = agrupador((produto, acabamento) => ({ produto, acabamento, metros: 0 }));
    for (const m of medido.leds) {
      if (m.erro || !(m.metros > 0)) continue;
      const l = ledsEst.get(m.id) || {};
      const produto = nomeOuNulo(l.produto), acabamento = nomeOuNulo(l.acabamento);
      gLeds.pegar(JSON.stringify([produto, acabamento]), produto, acabamento).metros += m.metros;
    }
    const leds = gLeds.lista().map(g => ({ produto: g.produto, acabamento: g.acabamento, metros: arred(g.metros, 3) }));

    // acessórios
    // Rascunho salvo ou JSON feito à mão pode trazer acessório sem produto ou com quantidade fora de 1 a 999:
    // fica fora das somas e vira pendência (uma por acessório; o produto é conferido primeiro).
    const gAcess = agrupador(produto => ({ produto, unidades: 0 }));
    const pendAcess = [];
    for (const a of est.acessorios || []) {
      const produto = nomeOuNulo(a.produto);
      if (produto === null) { pendAcess.push(`Acessório nº ${a.id}: escolha o produto.`); continue; }
      const n = typeof a.quantidade === 'number' ? a.quantidade : NaN;
      if (!(Number.isInteger(n) && n >= 1 && n <= QTD_MAX)) { pendAcess.push(`Acessório nº ${a.id}: quantidade inválida.`); continue; }
      gAcess.pegar(JSON.stringify(produto), produto).unidades += n;
    }
    const acessorios = gAcess.lista();

    const pendencias = [...resolvido.pendencias, ...dependencias, ...medido.pendencias, ...pendAcess];
    const avisos = [...(resolvido.avisos || []), ...(medido.avisos || [])];
    return { perfis, vidros, leds, acessorios, pendencias, avisos, valida: pendencias.length === 0 };
  }

  // 'Corte 1160 mm (90°/90°) × 4'
  const textoCorte = c => `Corte ${c.comprimento} mm (${c.ini}°/${c.fim}°) × ${c.quantidade}`;
  // 'Altura 774 × Largura 1174 mm × 1' (Altura antes da largura: dim1 é sempre a primeira)
  const textoVidro = p => {
    const n = Array.isArray(p.nomes) && p.nomes.length === 2 ? p.nomes : ['Altura', 'Largura'];
    return `${n[0]} ${p.dim1} × ${n[1]} ${p.dim2} mm × ${p.quantidade}`;
  };

  return { listar, textoCorte, textoVidro };
});
