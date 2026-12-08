// Detecta encontros nos blocos resolvidos do montador de MDF.
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MovelEncaixes = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EIXOS = ['x', 'y', 'z'];
  const EIXOS_DA_FACE = { x: ['y', 'z'], y: ['x', 'z'], z: ['x', 'y'] };
  const EIXOS_DA_CHAPA = new Map([
    ['lateral', 'x'], ['divisoria', 'x'],
    ['tampo', 'y'], ['base', 'y'], ['prateleira', 'y'], ['rodape', 'y'],
    ['fundo', 'z']
  ]);

  function eixoDaChapa(bloco) {
    if (bloco.tipo === 'tamponamento') {
      return ['tamp-esquerdo', 'tamp-direito'].includes(bloco.id) ? 'x' : 'y';
    }
    return EIXOS_DA_CHAPA.get(bloco.tipo);
  }

  function chaveDe(idA, idB, eixo) {
    const ids = [String(idA), String(idB)].sort();
    return `${ids[0]}|${ids[1]}|${eixo}`;
  }

  function cruzaNaFace(a, b, eixo) {
    return Math.min(a[eixo + '1'], b[eixo + '1']) > Math.max(a[eixo + '0'], b[eixo + '0']);
  }

  function bordasQuePassam(a, b) {
    let total = 0;
    for (const eixo of EIXOS) {
      if (a[eixo + '0'] < b[eixo + '0']) total++;
      if (a[eixo + '1'] > b[eixo + '1']) total++;
    }
    return total;
  }

  function terminaNoCanto(apoio, ponta, eixo) {
    const inicio = eixo + '0', fim = eixo + '1';
    return (apoio[inicio] === ponta[inicio] && apoio[fim] >= ponta[fim])
      || (apoio[fim] === ponta[fim] && apoio[inicio] <= ponta[inicio]);
  }

  function classificar(a, b, eixo) {
    const chapaA = eixoDaChapa(a), chapaB = eixoDaChapa(b);
    const temFundo = a.tipo === 'fundo' || b.tipo === 'fundo';
    let forma = 'face', padrao;
    if (temFundo && eixo === 'z') {
      padrao = 'sobreposto';
    } else if (chapaA !== chapaB && (chapaA === eixo || chapaB === eixo)) {
      // A normal aponta pela espessura da chapa de apoio e pelo comprimento da ponta.
      const apoioEmA = chapaA === eixo;
      const apoio = apoioEmA ? a : b;
      const ponta = apoioEmA ? b : a;
      forma = terminaNoCanto(apoio, ponta, apoioEmA ? chapaB : chapaA) ? 'canto' : 'T';
      padrao = apoioEmA ? 'a' : 'b';
    } else {
      // Em faces paralelas, ganha a peça que ultrapassa mais bordas nos três eixos.
      padrao = bordasQuePassam(b, a) > bordasQuePassam(a, b) ? 'b' : 'a';
    }
    const tiposPossiveis = ['a', 'b'];
    if (forma === 'canto') tiposPossiveis.push('45');
    if (temFundo) tiposPossiveis.push('canal', 'sobreposto');
    return { forma, padrao, tiposPossiveis };
  }

  function encontros(movel, blocos) {
    const folgas = new Map((movel.encaixes || []).map(e => [e.chave, e.folga]));
    const pecas = blocos.filter(b => eixoDaChapa(b) && EIXOS.every(e => b[e + '1'] > b[e + '0']));
    pecas.sort((a, b) => {
      const idA = String(a.id), idB = String(b.id);
      if (idA < idB) return -1;
      if (idA > idB) return 1;
      return 0;
    });

    const lista = [];
    for (let i = 0; i < pecas.length; i++) {
      const a = pecas[i];
      for (let j = i + 1; j < pecas.length; j++) {
        const b = pecas[j];
        for (const eixo of EIXOS) {
          const distancia = Math.max(a[eixo + '0'] - b[eixo + '1'], b[eixo + '0'] - a[eixo + '1']);
          if (distancia < 0) continue;
          const eixosDaFace = EIXOS_DA_FACE[eixo];
          if (!eixosDaFace.every(e => cruzaNaFace(a, b, e))) continue;
          const chave = chaveDe(a.id, b.id, eixo);
          if (distancia !== 0 && distancia !== folgas.get(chave)) continue;
          lista.push({ chave, a: a.id, b: b.id, eixo, ...classificar(a, b, eixo) });
        }
      }
    }
    return lista;
  }

  return { encontros, chaveDe };
});
