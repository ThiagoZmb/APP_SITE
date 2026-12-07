// ==========================================================================
// Apresentação 3D: COTAS (puro, sem DOM). Dado a cena montada e a posição atual das folhas, devolve as linhas
// de medida das portas e do ambiente (nunca dos móveis): { id, texto, de:[x,y,z], ate:[x,y,z], chave, medida }.
// chave != null = medida do ambiente que pode ser digitada na própria cota.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./apresentacao_armario.js') : raiz.ApresentacaoArmario);
  if (noNode) module.exports = lib;
  else raiz.ApresentacaoCotas = lib;
})(typeof self !== 'undefined' ? self : this, function (Armario) {
  'use strict';
  const n = x => Math.round(x);

  function cotas(cena, xs) {
    if (!cena || !cena.ok || !cena.folhas.length) return [];
    const lista = [];
    const add = (id, texto, de, ate, chave = null, medida = null) => lista.push({ id, texto, de, ate, chave, medida });
    const V = cena.vao.largura, A = cena.vao.altura, base = cena.vao.base;
    const frente = Math.max(...cena.folhas.map(f => f.origem[2] + f.espessura / 2)) + 30;
    // posição atual de cada folha (borda esquerda, no mundo)
    const esquerda = cena.folhas.map((f, i) => (cena.plano && xs ? -V / 2 + xs[i] : f.origem[0] - f.largura / 2));
    const primeira = cena.folhas[0], pe = primeira.origem[1];
    add('folha-altura', `A ${n(primeira.altura)}`, [-V / 2 - 110, pe, frente], [-V / 2 - 110, pe + primeira.altura, frente]);
    cena.folhas.forEach((f, i) => {
      const y = f.origem[1] + 260 + (i % 2) * 150;
      add(`folha${i}-largura`, `L ${n(f.largura)}`, [esquerda[i], y, frente], [esquerda[i] + f.largura, y, frente]);
    });
    add('vao', `vão A ${n(A)} × L ${n(V)}`, [-V / 2, base + A + 90, frente], [V / 2, base + A + 90, frente]);

    if (cena.plano) {
      const fechadas = !xs || cena.plano.every((f, i) => Math.abs(xs[i] - f.xFechada) < 0.5);
      if (fechadas) { // sobreposição entre folhas vizinhas
        const ordem = cena.folhas.map((_, i) => i).sort((a, b) => esquerda[a] - esquerda[b]);
        for (let k = 1; k < ordem.length; k++) {
          const a = ordem[k - 1], b = ordem[k], fim = esquerda[a] + cena.folhas[a].largura, sobra = fim - esquerda[b];
          const y = pe + primeira.altura * 0.5 + (k % 2) * 150;
          if (sobra > 0.5) add(`transpasse${k - 1}`, `transpasse ${n(sobra)}`, [esquerda[b], y, frente], [fim, y, frente]);
        }
      }
      // maior trecho do vão sem nenhuma folha na frente
      let cursor = -V / 2, maior = [0, 0];
      cena.folhas.map((f, i) => [esquerda[i], esquerda[i] + f.largura]).sort((a, b) => a[0] - b[0]).concat([[V / 2, V / 2]]).forEach(([ini, fim]) => {
        if (Math.min(ini, V / 2) - cursor > maior[1] - maior[0]) maior = [cursor, Math.min(ini, V / 2)];
        cursor = Math.max(cursor, fim);
      });
      if (maior[1] - maior[0] > 5) {
        const y = pe + primeira.altura * 0.68;
        add('passagem', `passagem ${n(maior[1] - maior[0])}`, [maior[0], y, frente], [maior[1], y, frente]);
      }
    }

    const d = cena.divisoria;
    if (d) {
      const m = d.medidas, meia = m.largura / 2, z = Math.min(900, m.compFrente * 0.5);
      add('amb-teto', `teto ${n(d.forro)}`, [meia - 60, 0, z], [meia - 60, d.forro, z], d.instalacao === 'portal' ? 'peDireito' : null, n(d.forro));
      add('amb-largura', `largura ${n(m.largura)}`, [-meia, 20, z + 300], [meia, 20, z + 300], 'largura', n(m.largura));
      add('amb-compFrente', `comp. ${d.nomes.frente} ${n(m.compFrente)}`, [-meia + 90, 20, 0], [-meia + 90, 20, m.compFrente], 'compFrente', n(m.compFrente));
      add('amb-compFundo', `comp. ${d.nomes.fundo} ${n(m.compFundo)}`, [meia - 90, 20, -m.compFundo], [meia - 90, 20, 0], 'compFundo', n(m.compFundo));
    }
    // armário fora do lugar: as cotas vão com ele
    const t = cena.armario && cena.armario.t;
    return t ? lista.map(c => ({ ...c, de: Armario.paraMundo(t, c.de), ate: Armario.paraMundo(t, c.ate) })) : lista;
  }

  return { cotas };
});
