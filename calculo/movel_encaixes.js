// Detecta encontros nos blocos resolvidos do montador de MDF.
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MovelEncaixes = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_PASSOS_ENCAIXES = 64;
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

  function detectar(movel, blocos) {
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
        if (a.id === b.id) continue;
        for (const eixo of EIXOS) {
          const distancia = Math.max(a[eixo + '0'] - b[eixo + '1'], b[eixo + '0'] - a[eixo + '1']);
          if (distancia < 0) continue;
          const eixosDaFace = EIXOS_DA_FACE[eixo];
          if (!eixosDaFace.every(e => cruzaNaFace(a, b, e))) continue;
          const chave = chaveDe(a.id, b.id, eixo);
          if (distancia !== 0 && distancia !== folgas.get(chave)) continue;
          lista.push({ a, b, encontro: { chave, a: a.id, b: b.id, eixo, ...classificar(a, b, eixo) } });
        }
      }
    }
    return lista;
  }

  const semDuplicatas = lista => [...new Map(lista.map(e => [e.chave, e])).values()];
  const encontros = (movel, blocos) => semDuplicatas(detectar(movel, blocos).map(c => c.encontro));

  function limitesDoEncaixe(encontro, a, b, { tipo, folga }) {
    const passa = tipo === 'a' ? a : b;
    const coberta = tipo === 'a' ? b : a;
    const { eixo, padrao } = encontro;
    const inicio = eixo + '0', fim = eixo + '1';
    const passaAntes = passa[fim] <= coberta[inicio];
    const pontaDaCoberta = passaAntes ? inicio : fim;
    const faceDeContato = passaAntes ? fim : inicio;
    const sinal = passaAntes ? 1 : -1;

    if (tipo === padrao) {
      return [[coberta, pontaDaCoberta, passa[faceDeContato] + sinal * folga]];
    }

    const eixoDaPassante = eixoDaChapa(passa);
    if (eixoDaPassante === eixo) {
      // Em faces paralelas, trocar a ordem preserva a espessura de cada chapa.
      const espessuraPassa = passa[fim] - passa[inicio];
      const espessuraCoberta = coberta[fim] - coberta[inicio];
      const pontaExterna = coberta[faceDeContato];
      const faceInterna = pontaExterna - sinal * espessuraPassa;
      const ladoCoberto = faceInterna - sinal * folga;
      return [
        [passa, faceDeContato, pontaExterna], [passa, pontaDaCoberta, faceInterna],
        [coberta, faceDeContato, ladoCoberto], [coberta, pontaDaCoberta, ladoCoberto - sinal * espessuraCoberta]
      ];
    }

    const inicioPassa = eixoDaPassante + '0', fimPassa = eixoDaPassante + '1';
    const cobertaAntes = coberta[inicioPassa] < passa[inicioPassa];
    return [
      [passa, faceDeContato, coberta[faceDeContato]],
      [coberta, cobertaAntes ? fimPassa : inicioPassa,
        cobertaAntes ? passa[inicioPassa] - folga : passa[fimPassa] + folga]
    ];
  }

  function aplicarPasso(blocos, pendentes, gravados) {
    const alterados = new Map();
    const cortes = new Map();
    const contatos = [];
    for (const { encontro, a, b } of pendentes) {
      const escolha = gravados.get(encontro.chave);
      const [passa, coberta] = escolha.tipo === 'a' ? [a, b] : [b, a];
      const eixo = escolha.tipo === encontro.padrao ? encontro.eixo : eixoDaChapa(passa);
      if (escolha.folga > 0 && eixo === eixoDaChapa(coberta)) {
        return { erro: `A folga entre as peças nº ${encontro.a} e nº ${encontro.b} não cabe no comprimento da peça coberta sem afetar a espessura.` };
      }
      const invertido = escolha.tipo !== encontro.padrao;
      const inicio = eixo + '0', fim = eixo + '1';
      const divide = invertido && encontro.forma === 'T' &&
        coberta[inicio] < passa[inicio] && coberta[fim] > passa[fim];
      const limites = limitesDoEncaixe(encontro, a, b, escolha);
      if (divide) {
        if (!cortes.has(coberta)) cortes.set(coberta, []);
        cortes.get(coberta).push({ eixo, de: passa[inicio] - escolha.folga, ate: passa[fim] + escolha.folga });
      }
      const eixoCoberta = eixoDaChapa(coberta);
      const facesExternas = invertido
        ? [encontro.eixo + (passa[encontro.eixo + '1'] <= coberta[encontro.eixo + '0'] ? '1' : '0')]
        : eixoCoberta === eixo ? [] : [eixoCoberta + '0', eixoCoberta + '1'].filter(face =>
          face.endsWith('0') ? passa[face] <= coberta[face] : passa[face] >= coberta[face]);
      const lados = divide ? [true, false] : [invertido
        ? (eixo === encontro.eixo ? passa[fim] <= coberta[inicio] : coberta[inicio] < passa[inicio])
        : coberta[fim] <= passa[inicio]];
      contatos.push({ encontro, eixo, folga: escolha.folga, passa: passa.id, facesExternas, lados });
      for (const [bloco, face, limite] of limites) {
        if (divide && bloco === coberta) continue;
        if (!alterados.has(bloco)) alterados.set(bloco, {});
        const faces = alterados.get(bloco);
        if (face in faces && faces[face] !== limite) {
          return { erro: 'Os encaixes exigem medidas diferentes para a mesma face.' };
        }
        faces[face] = limite;
      }
    }
    const ajustados = blocos.flatMap(b => {
      let partes = [alterados.has(b) ? { ...b, ...alterados.get(b) } : b];
      for (const { eixo, de, ate } of cortes.get(b) || []) {
        const inicio = eixo + '0', fim = eixo + '1';
        partes = partes.flatMap(p => [
          { ...p, [fim]: Math.min(p[fim], de) },
          { ...p, [inicio]: Math.max(p[inicio], ate) }
        ].filter(q => q[inicio] < q[fim]));
      }
      return partes;
    });
    return { blocos: ajustados, contatos };
  }

  function calcular(movel, originais, listaInicial) {
    const gravados = new Map((movel.encaixes || []).filter(e => ['a', 'b'].includes(e.tipo)).map(e => [e.chave, e]));
    const aplicados = new Set();
    const contatos = [];
    const parDe = e => chaveDe(e.a, e.b, '');
    let blocos = originais;
    let lista = listaInicial;
    for (let passo = 0; passo <= MAX_PASSOS_ENCAIXES; passo++) {
      // Um par ajustado conserva sua chave mesmo quando a normal do contato muda.
      lista = lista.filter(c => !aplicados.has(parDe(c.encontro)));
      const pendentes = lista.filter(c => gravados.has(c.encontro.chave));
      if (!pendentes.length) {
        return { blocos, lista: semDuplicatas([...contatos, ...lista].map(c => c.encontro)), contatos };
      }
      if (passo === MAX_PASSOS_ENCAIXES) break;

      const ajuste = aplicarPasso(blocos, pendentes, gravados);
      if (ajuste.erro) return ajuste;
      for (const contato of ajuste.contatos) aplicados.add(parDe(contato.encontro));
      contatos.push(...ajuste.contatos);
      blocos = ajuste.blocos;
      lista = detectar(movel, blocos);
    }
    return { erro: 'Os encaixes excederam o limite de ajustes.' };
  }

  function contorno(blocos) {
    return EIXOS.flatMap(eixo => {
      const medidos = eixo === 'y' ? blocos.filter(b => b.tipo !== 'rodape') : blocos;
      return [Math.min(...medidos.map(b => b[eixo + '0'])), Math.max(...medidos.map(b => b[eixo + '1']))];
    });
  }

  function erroDaGeometria(originais, resultado, validarSobreposicao) {
    const { blocos } = resultado;
    const basePorId = new Map(originais.map(b => [b.id, b]));
    for (let i = 0; i < blocos.length; i++) {
      const a = blocos[i];
      if (a !== basePorId.get(a.id) && EIXOS.some(e => a[e + '0'] >= a[e + '1'])) {
        return `O encaixe deixaria a peça nº ${a.id} sem medida.`;
      }
    }
    const sobreposicao = validarSobreposicao?.(originais, blocos);
    if (sobreposicao) return sobreposicao;
    const anterior = contorno(originais);
    if (contorno(blocos).some((v, i) => v !== anterior[i])) {
      return 'O encaixe mudaria o contorno do móvel.';
    }
    const porId = agruparBlocos(blocos);
    for (const { encontro: { a, b }, eixo, folga, passa, facesExternas, lados } of resultado.contatos) {
      const passantes = porId.get(passa) || [], cobertas = porId.get(passa === a ? b : a) || [];
      for (const cobertaAntes of lados) {
        const pares = passantes.flatMap(p => cobertas.filter(q => {
          const distancia = cobertaAntes ? p[eixo + '0'] - q[eixo + '1'] : q[eixo + '0'] - p[eixo + '1'];
          return distancia === folga && EIXOS_DA_FACE[eixo].every(e => cruzaNaFace(p, q, e));
        }).map(q => [p, q]));
        if (!pares.length) return `O encaixe entre as peças nº ${a} e nº ${b} perderia o contato entre as faces.`;
        if (pares.some(([p, q]) => facesExternas.some(face => face.endsWith('1')
          ? p[face] < q[face] : p[face] > q[face]))) {
          return `O encaixe entre as peças nº ${a} e nº ${b} deixaria a peça passante sem alcançar a face externa da peça coberta.`;
        }
      }
    }
  }

  function agruparBlocos(blocos) {
    const porId = new Map();
    for (const b of blocos) {
      if (!porId.has(b.id)) porId.set(b.id, []);
      porId.get(b.id).push(b);
    }
    return porId;
  }

  function resolverEncontros(movel, originais, validarSobreposicao) {
    const listaInicial = detectar(movel, originais);
    const resultado = calcular(movel, originais, listaInicial);
    const erro = resultado.erro || (resultado.blocos !== originais && erroDaGeometria(originais, resultado, validarSobreposicao));
    if (erro) return { blocos: originais, lista: semDuplicatas(listaInicial.map(c => c.encontro)), erro };
    if (resultado.blocos !== originais) {
      resultado.blocos = [...agruparBlocos(resultado.blocos).values()].flatMap(partes =>
        partes.length === 1 ? partes : partes.map((b, i) => ({ ...b, parte: i + 1 })));
    }
    return resultado;
  }

  function validar(movel, blocos, validarSobreposicao) {
    const resultado = resolverEncontros(movel, blocos, validarSobreposicao);
    return resultado.erro ? { blocos, erro: resultado.erro } : { blocos: resultado.blocos };
  }

  function aplicar(movel, blocos, validarSobreposicao) {
    return validar(movel, blocos, validarSobreposicao).blocos;
  }

  return { encontros, chaveDe, aplicar, validar, resolverEncontros };
});
