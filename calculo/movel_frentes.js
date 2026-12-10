// ==========================================================================
// Montador de móveis (PURO, navegador e Node): vãos, medidas das frentes (porta, gaveta, basculante) e grupos
// para o orçamento. Cobertura de uma borda: positiva = a frente passa da face do MDF para fora do vão.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica(typeof module === 'object' && module.exports ? require('./movel.js') : raiz.Movel);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MovelFrentes = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel) {
  'use strict';

  const { LADOS, eixoPilha, chaveVao, vaoEm } = Movel;
  const OPOSTO = { esq: 'dir', dir: 'esq', baixo: 'cima', cima: 'baixo' };
  const NOMES = { porta: 'Porta de giro', gaveta: 'Frente de gaveta', basculante: 'Porta basculante' };
  const OUTRA_DIRECAO = 'Neste vão já há frentes em outra direção: use uma Divisão de frentes.';
  const SOBREPOSTA = 'Esta frente passaria por cima de outra: apague uma delas ou ajuste o vão.';
  const qtdAutomatica = mm => mm <= 900 ? 2 : mm <= 1600 ? 3 : mm <= 2000 ? 4 : 5;
  const eixoDobradicas = f => f.tipo === 'basculante' ? f.largura : f.altura;
  const cruzam = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;

  // faces internas do vão (as das peças que o limitam)
  function faces(movel, r, vao) {
    const f = {};
    for (const lado of LADOS) {
      const eixo = lado === 'esq' || lado === 'dir' ? 'x' : 'y', ini = lado === 'esq' || lado === 'baixo';
      const b = Movel.blocoLogico(r.blocos, vao[lado]);
      f[lado] = b ? { ref: b.id, mm: b[eixo + (ini ? '1' : '0')] } : { ref: 'caixa', mm: r.caixa[eixo + (ini ? '0' : '1')] };
    }
    return f;
  }

  function ferragemDa(movel, frente, lado) {
    const f = frente.bordas[lado] || frente.ferragem || Movel.ferragemPadrao(movel, frente.tipo);
    const def = Movel.FERRAGENS[f.tipo] || Movel.FERRAGENS.reta;
    return def.embutida ? { embutida: true } : { t: f.t === undefined || f.t === null ? def.padrao : f.t };
  }

  function pilhas(movel) {
    const mapa = new Map();
    for (const f of movel.frentes) {
      const k = chaveVao(f.vao);
      if (!mapa.has(k)) mapa.set(k, []);
      mapa.get(k).push(f);
    }
    return [...mapa.values()].map(l => l.slice().sort((a, b) => a.ordem - b.ordem));
  }

  // a frente encosta nesta borda do vão? (numa pilha, só as das pontas encostam nas bordas do eixo)
  function encosta(pilha, i, lado) {
    const eixo = lado === 'esq' || lado === 'dir' ? 'x' : 'y';
    if (eixoPilha(pilha[0].tipo) !== eixo) return true;
    return lado === 'esq' || lado === 'baixo' ? i === 0 : i === pilha.length - 1;
  }

  // quanto a frente passa da face numa borda, sem contar a disputa pela chapa
  function coberturaPedida(movel, frente, lado, ref) {
    const fe = ferragemDa(movel, frente, lado);
    if (fe.embutida || ref === 'caixa') return -movel.folgaEmbutida;
    const E = movel.pecas.find(p => p.id === ref).espessura;
    return E ? Math.min(fe.t, E) : -movel.folgaEntre / 2;
  }
  // onde a frente do vão chega, de uma borda à outra, com o que cobre das chapas
  function alcance(movel, frente, vf, a, b) {
    return [vf[a].mm - coberturaPedida(movel, frente, a, vf[a].ref), vf[b].mm + coberturaPedida(movel, frente, b, vf[b].ref)];
  }

  function cobertura(movel, r, todas, pilha, i, lado) {
    const frente = pilha[i], vf = faces(movel, r, frente.vao), ref = vf[lado].ref;
    const fe = ferragemDa(movel, frente, lado);
    if (fe.embutida || ref === 'caixa') return { mm: -movel.folgaEmbutida };
    const E = movel.pecas.find(p => p.id === ref).espessura;
    if (!E) return { mm: -movel.folgaEntre / 2 };
    const t = Math.min(fe.t, E);
    const [a, b] = lado === 'esq' || lado === 'dir' ? ['baixo', 'cima'] : ['esq', 'dir'];
    let outra = null;
    for (const p of todas) {
      p.forEach((g, j) => {
        const o = OPOSTO[lado];
        if (g.vao[o] !== ref || !encosta(p, j, o)) return;
        const vg = faces(movel, r, g.vao);
        // conta o que cada uma cobre na outra direção: em tabuleiro as duas se encontrariam no canto
        if (!cruzam(...alcance(movel, frente, vf, a, b), ...alcance(movel, g, vg, a, b))) return;
        const fg = ferragemDa(movel, g, o);
        if (!fg.embutida) outra = Math.max(outra || 0, Math.min(fg.t, E));
      });
    }
    if (outra === null || t + outra + movel.folgaEntre <= E) return { mm: t };
    const limite = Math.max(0, Math.floor((E - movel.folgaEntre) / 2));
    const mm = Math.min(t, limite);
    return { mm, aviso: `Cobertura limitada a ${limite} mm nesta chapa; use dobradiça curva.` };
  }

  function temDivisorDentro(movel, r, vf) {
    return r.blocos.some(b => {
      const p = movel.pecas.find(q => q.id === b.id);
      if (!p || !p.divideFrente) return false;
      const eixo = Movel.eixoDe(p.tipo);
      if (eixo === 'z') return false;
      const [de, ate, o, oa] = eixo === 'x' ? [vf.esq, vf.dir, vf.baixo, vf.cima] : [vf.baixo, vf.cima, vf.esq, vf.dir];
      const outro = eixo === 'x' ? 'y' : 'x';
      return b[eixo + '0'] > de.mm && b[eixo + '1'] < ate.mm && cruzam(o.mm, oa.mm, b[outro + '0'], b[outro + '1']);
    });
  }

  // rede de segurança: nenhuma frente que passe por cima de outra tem medida (nem vai ao orçamento)
  function recusarSobrepostas(movel, r, saida) {
    const boas = [...saida.values()].filter(s => !s.erro), ruins = new Set();
    boas.forEach((a, i) => boas.slice(i + 1).forEach(b => {
      if (cruzam(a.x0, a.x1, b.x0, b.x1) && cruzam(a.y0, a.y1, b.y0, b.y1)) { ruins.add(a); ruins.add(b); }
    }));
    for (const s of ruins) {
      const vf = faces(movel, r, movel.frentes.find(f => f.id === s.id).vao);
      Object.assign(s, { erro: SOBREPOSTA, x0: vf.esq.mm, x1: vf.dir.mm, y0: vf.baixo.mm, y1: vf.cima.mm, altura: null, largura: null });
    }
  }

  function medir(movel) {
    const r = Movel.resolver(movel), todas = pilhas(movel), saida = new Map();
    for (const pilha of todas) {
      const vf = faces(movel, r, pilha[0].vao), eixo = eixoPilha(pilha[0].tipo);
      const [lo, hi, plo, phi] = eixo === 'x' ? ['esq', 'dir', 'baixo', 'cima'] : ['baixo', 'cima', 'esq', 'dir'];
      const avisos = pilha.map(() => []);
      const borda = (i, lado) => {
        const c = cobertura(movel, r, todas, pilha, i, lado);
        if (c.aviso && !avisos[i].includes(c.aviso)) avisos[i].push(c.aviso);
        return c.mm;
      };
      const n = pilha.length;
      const inicio = vf[lo].mm - borda(0, lo), fim = vf[hi].mm + borda(n - 1, hi);
      const livres = pilha.filter(f => !f.fixo).length;
      const resto = fim - inicio - (n - 1) * movel.folgaEntre - pilha.reduce((s, f) => s + (f.fixo || 0), 0);
      const cada = livres ? Math.floor(resto / livres + 1e-9) : 0;
      let erro = null;
      if (pilha.some(f => eixoPilha(f.tipo) !== eixo)) erro = OUTRA_DIRECAO;
      else if (LADOS.some(l => pilha[0].vao[l] !== vf[l].ref)) erro = 'Uma peça deste vão ficou sem posição.';
      else if (!(vf.dir.mm > vf.esq.mm) || !(vf.cima.mm > vf.baixo.mm)) erro = 'Este vão ficou sem espaço.';
      else if (livres ? cada < 1 : resto < -1e-9) erro = 'As medidas fixadas não cabem neste vão.';
      if (temDivisorDentro(movel, r, vf)) avisos.forEach(a => a.push('Há uma peça que divide a frente dentro deste vão.'));
      let cursor = inicio;
      pilha.forEach((f, i) => {
        const p0 = vf[plo].mm - borda(i, plo), p1 = vf[phi].mm + borda(i, phi);
        const ao = f.fixo || cada, perp = Math.floor(p1 - p0 + 1e-9);
        const falhou = erro || (perp < 1 || ao < 1 ? 'Este vão ficou sem espaço.' : null);
        const s = { id: f.id, tipo: f.tipo, dobradica: f.tipo === 'porta' ? f.dobradica : null, par: false, erro: falhou, avisos: avisos[i] };
        if (falhou) Object.assign(s, { x0: vf.esq.mm, x1: vf.dir.mm, y0: vf.baixo.mm, y1: vf.cima.mm, altura: null, largura: null });
        else {
          const x = eixo === 'x' ? [cursor, ao] : [p0, perp], y = eixo === 'x' ? [p0, perp] : [cursor, ao];
          Object.assign(s, { x0: x[0], x1: x[0] + x[1], y0: y[0], y1: y[0] + y[1], altura: y[1], largura: x[1] });
          if (f.tipo !== 'gaveta') s.qtdDobradicas = f.qtdDobradicas ?? qtdAutomatica(eixoDobradicas(s));
          cursor += ao + movel.folgaEntre;
        }
        saida.set(f.id, s);
      });
    }
    recusarSobrepostas(movel, r, saida);
    for (const pilha of todas) {
      const [a, b] = pilha.map(f => saida.get(f.id));
      if (pilha.length === 2 && a.tipo === 'porta' && !a.erro && !b.erro && a.altura === b.altura && a.largura === b.largura &&
        a.qtdDobradicas === b.qtdDobradicas && a.dobradica === 'esquerda' && b.dobradica === 'direita') a.par = b.par = true;
    }
    return movel.frentes.map(f => saida.get(f.id));
  }

  function adicionar(movel, tipo, x, y) {
    if (!NOMES[tipo]) return { ok: false, erro: 'Tipo de frente desconhecido.' };
    const vao = vaoEm(movel, x, y), r = Movel.resolver(movel), vf = faces(movel, r, vao);
    if (!(vf.dir.mm > vf.esq.mm) || !(vf.cima.mm > vf.baixo.mm)) return { ok: false, erro: 'Não há vão livre neste ponto.' };
    const pilha = movel.frentes.filter(f => chaveVao(f.vao) === chaveVao(vao));
    if (pilha.some(f => eixoPilha(f.tipo) !== eixoPilha(tipo))) return { ok: false, erro: OUTRA_DIRECAO };
    const m = JSON.parse(JSON.stringify(movel)), id = m.proximoId++;
    const dobradica = pilha.length % 2 ? 'direita' : 'esquerda';
    m.frentes.push({ id, tipo, vao, ordem: id, fixo: null, dobradica, ferragem: null, bordas: { esq: null, dir: null, baixo: null, cima: null } });
    const aviso = Movel.ajustarDobradica(m, m.frentes[m.frentes.length - 1], r);
    return { ok: true, movel: m, id, aviso };
  }

  function colocarPorta(movel, id, x, y, copiar) {
    const origem = movel.frentes.find(f => f.id === id && f.tipo === 'porta');
    const r = Movel.resolver(movel), vao = vaoEm(movel, x, y, undefined, undefined, r.blocos);
    const falha = erro => ({ ok: false, erro, movel, guias: [], fantasmas: [] });
    if (!origem || Movel.bloqueada(movel, id)) return falha('Esta porta não pode ser arrastada.');
    if (x < r.caixa.x0 || x > r.caixa.x1 || y < r.caixa.y0 || y > r.caixa.y1) return falha('Solte a porta dentro do móvel.');
    if (!copiar && chaveVao(origem.vao) === chaveVao(vao)) return { ok: true, movel, guias: [] };
    const m = JSON.parse(JSON.stringify(movel));
    if (m.frentes.some(f => chaveVao(f.vao) === chaveVao(vao) && f.tipo !== 'porta')) return falha(OUTRA_DIRECAO);
    const porta = m.frentes.find(f => f.id === id);
    const destino = copiar ? { ...porta, bordas: { ...porta.bordas }, id: m.proximoId++, fixo: null } : porta;
    destino.vao = vao;
    destino.ordem = Math.max(destino.id, ...m.frentes.map(f => f.ordem + 1));
    if (copiar) m.frentes.push(destino);
    let alcancaDireita = true;
    if (destino.fixo) {
      const todas = pilhas(m), pilha = todas.find(p => p.includes(destino)), indice = pilha.length - 1;
      if (pilha[indice] === destino && pilha.every(f => f.fixo)) {
        const vf = faces(m, r, vao);
        const inicio = vf.esq.mm - cobertura(m, r, todas, pilha, 0, 'esq').mm;
        const fim = vf.dir.mm + cobertura(m, r, todas, pilha, indice, 'dir').mm;
        const ocupada = pilha.reduce((total, f) => total + f.fixo, indice * m.folgaEntre);
        alcancaDireita = fim - inicio - ocupada < 1;
      }
    }
    const aviso = Movel.ajustarDobradica(m, destino, r, alcancaDireita);
    const medida = medir(m).find(f => f.id === destino.id);
    if (medida.erro) return falha(medida.erro);
    return { ok: true, movel: m, id: destino.id, ids: [destino.id], guias: [], aviso, medida };
  }

  function agrupar(medidas) {
    const grupos = new Map();
    for (const f of medidas) {
      if (f.erro) continue;
      const frente = NOMES[f.tipo], dobradica = f.par ? null : f.dobradica;
      const partes = [frente, f.altura, f.largura, f.par, dobradica || ''];
      if (f.qtdDobradicas !== undefined && f.qtdDobradicas !== qtdAutomatica(eixoDobradicas(f))) partes.push(f.qtdDobradicas);
      const chave = partes.join('|');
      if (!grupos.has(chave)) grupos.set(chave, { chave, frente, altura: f.altura, largura: f.largura, qtd: 0, par: f.par, dobradica, ...(f.qtdDobradicas === undefined ? {} : { qtdDobradicas: f.qtdDobradicas }), avisos: [] });
      const g = grupos.get(chave);
      g.qtd++;
      f.avisos.forEach(a => { if (!g.avisos.includes(a)) g.avisos.push(a); });
    }
    return [...grupos.values()];
  }

  function limparDobradicas(movel) {
    if (!movel.frentes.some(f => f.qtdDobradicas !== undefined)) return movel;
    const medidas = medir(movel);
    const frentes = movel.frentes.map((f, i) => {
      if (f.qtdDobradicas === undefined || medidas[i].erro || f.qtdDobradicas !== qtdAutomatica(eixoDobradicas(medidas[i]))) return f;
      const { qtdDobradicas, ...automatica } = f;
      return automatica;
    });
    return { ...movel, frentes };
  }

  return { LADOS, qtdAutomatica, eixoDobradicas, ferragemDa, limparDobradicas, NOMES, vaoEm, faces, pilhas, medir, adicionar, colocarPorta, agrupar };
});
