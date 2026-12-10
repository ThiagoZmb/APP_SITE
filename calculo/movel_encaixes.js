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
  const FACES = ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'];
  const ERRO_MEIA_ESQUADRIA = 'Meia-esquadria só em canto, com as duas chapas da mesma espessura.';
  const TIPOS_DA_CASCA = new Set(['lateral', 'tampo', 'base', 'tamponamento']);
  const TIPOS_INTERNOS = new Set(['prateleira', 'divisoria']);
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
    if (chapaA !== chapaB && (chapaA === eixo || chapaB === eixo)) {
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
    if (temFundo && eixo === 'z') padrao = 'sobreposto';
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

  function limitesDoEncaixe(encontro, a, b, { tipo, folga }, medir) {
    const passa = tipo === 'a' ? a : b;
    const coberta = tipo === 'a' ? b : a;
    const { eixo, padrao } = encontro;
    const inicio = eixo + '0', fim = eixo + '1';
    const passaAntes = passa[fim] <= coberta[inicio];
    const pontaDaCoberta = passaAntes ? inicio : fim;
    const faceDeContato = passaAntes ? fim : inicio;
    const sinal = passaAntes ? 1 : -1;

    if (tipo === padrao) {
      return [[coberta, pontaDaCoberta, medir(passa, faceDeContato) + sinal * folga]];
    }

    const eixoDaPassante = eixoDaChapa(passa);
    if (eixoDaPassante === eixo) {
      // Em faces paralelas, trocar a ordem preserva a espessura de cada chapa.
      const espessuraPassa = passa[fim] - passa[inicio];
      const espessuraCoberta = coberta[fim] - coberta[inicio];
      const pontaExterna = medir(coberta, faceDeContato);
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
      [passa, faceDeContato, medir(coberta, faceDeContato)],
      [coberta, cobertaAntes ? fimPassa : inicioPassa,
        cobertaAntes ? medir(passa, inicioPassa) - folga : medir(passa, fimPassa) + folga]
    ];
  }

  function intersecao(a, b) {
    if (!a || !b) return null;
    const volume = {};
    for (const eixo of EIXOS) {
      const inicio = eixo + '0', fim = eixo + '1';
      volume[inicio] = Math.max(a[inicio], b[inicio]);
      volume[fim] = Math.min(a[fim], b[fim]);
      if (volume[inicio] >= volume[fim]) return null;
    }
    return volume;
  }

  function ajustarMeiaEsquadria(encontro, a, b, { folga = 0 }, medir) {
    if (folga !== 0) return { erro: 'Meia-esquadria não leva folga.' };
    if (encontro.forma !== 'canto') return { erro: ERRO_MEIA_ESQUADRIA };
    const { eixo } = encontro;
    const [apoio, ponta] = eixoDaChapa(a) === eixo ? [a, b] : [b, a];
    const eixoPonta = eixoDaChapa(ponta);
    const espessura = (bloco, normal) => medir(bloco, normal + '1') - medir(bloco, normal + '0');
    if (espessura(apoio, eixo) !== espessura(ponta, eixoPonta)) return { erro: ERRO_MEIA_ESQUADRIA };

    const apoioAntes = apoio[eixo + '1'] <= ponta[eixo + '0'];
    const facePonta = eixo + (apoioAntes ? '0' : '1');
    const faceApoio = eixoPonta + (apoio[eixoPonta + '0'] === ponta[eixoPonta + '0'] ? '0' : '1');
    const limitePonta = medir(apoio, facePonta);
    const limiteApoio = medir(ponta, faceApoio);
    const caixaMedida = bloco => Object.fromEntries(FACES.map(face => [face, medir(bloco, face)]));
    const volume = intersecao(
      { ...caixaMedida(apoio), [faceApoio]: limiteApoio },
      { ...caixaMedida(ponta), [facePonta]: limitePonta }
    );
    return {
      limites: [[apoio, faceApoio, limiteApoio], [ponta, facePonta, limitePonta]],
      canto: { encontro, apoio: apoio.id, ponta: ponta.id, faceApoio, facePonta, limiteApoio, limitePonta, volume }
    };
  }

  function ajustarFundo(encontro, a, b, { tipo, folga, canal = 8 }, medir) {
    const { eixo } = encontro;
    const fundosEmpilhados = tipo === 'sobreposto' && eixo === 'z' && a.tipo === 'fundo' && b.tipo === 'fundo';
    const [fundo, apoio] = a.tipo === 'fundo' && (!fundosEmpilhados || a.z1 <= b.z0)
      ? [a, b] : [b, a];
    const inicio = eixo + '0', fim = eixo + '1';
    const fundoAntes = fundo[fim] <= apoio[inicio];
    const ponta = fundoAntes ? fim : inicio;
    const faceApoio = fundoAntes ? inicio : fim;
    const sinal = fundoAntes ? 1 : -1;
    if (tipo === 'canal') {
      const eixoEspessura = eixoDaChapa(apoio);
      const espessura = apoio[eixoEspessura + '1'] - apoio[eixoEspessura + '0'];
      const dimensaoNoEixo = medir(apoio, fim) - medir(apoio, inicio);
      const canalMaximo = Math.min(espessura, dimensaoNoEixo) - 1;
      if (!Number.isInteger(canal) || canal < 1 || canal > canalMaximo) {
        return { erro: 'Canal mais fundo que a chapa.' };
      }
      if (folga >= canal) {
        return { erro: 'A folga não pode ser maior que o canal.' };
      }
      const faceDoRasgo = medir(apoio, faceApoio);
      const limite = faceDoRasgo + sinal * (canal - folga);
      return {
        limites: [[fundo, ponta, limite]],
        rasgo: { encontro, fundo: fundo.id, apoio: apoio.id,
          [inicio]: fundoAntes ? faceDoRasgo : limite,
          [fim]: fundoAntes ? limite : faceDoRasgo },
        contato: { encontro, eixo, folga: folga - canal, passa: fundo.id, facesExternas: [], lados: [!fundoAntes] }
      };
    }

    const limites = [];
    const facesExternas = [];
    let frenteDoFundo = medir(fundo, 'z1');
    if (TIPOS_DA_CASCA.has(apoio.tipo)) {
      frenteDoFundo = fundo.z1 - fundo.z0;
      limites.push([fundo, 'z0', 0], [fundo, 'z1', frenteDoFundo]);
      if (eixo !== 'z') {
        limites.push([fundo, ponta, medir(apoio, ponta)]);
        facesExternas.push(ponta);
      }
    }
    const costasDoApoio = frenteDoFundo + folga;
    limites.push([apoio, 'z0', costasDoApoio]);
    if (eixoDaChapa(apoio) === 'z') {
      limites.push([apoio, 'z1', costasDoApoio + apoio.z1 - apoio.z0]);
    }
    return {
      limites,
      contato: { encontro, eixo: 'z', folga, passa: fundo.id, facesExternas, lados: [false] }
    };
  }

  function aplicarPasso(blocos, pendentes, anteriores) {
    const alterados = new Map();
    const cortes = new Map();
    const contatos = [];
    const rasgos = [];
    const cantos = [];
    const medidas = new Map();
    let conflito = false;
    let erroDoAjuste;
    for (const { encontro, a, b, escolha } of pendentes) {
      // As faces de referência de um encaixe vêm dos demais encaixes, sem realimentar seu próprio corte.
      const medir = (bloco, face) => anteriores.get(bloco)?.[face]?.find(m => m.chave !== encontro.chave)?.limite ?? bloco[face];
      const eFundo = escolha.tipo === 'canal' || escolha.tipo === 'sobreposto';
      let limites, divide = false, coberta;
      if (escolha.tipo === '45') {
        const ajuste = ajustarMeiaEsquadria(encontro, a, b, escolha, medir);
        if (ajuste.erro) {
          erroDoAjuste ||= ajuste.erro;
          continue;
        }
        limites = ajuste.limites;
        cantos.push(ajuste.canto);
      } else if (eFundo) {
        const ajuste = ajustarFundo(encontro, a, b, escolha, medir);
        if (ajuste.erro) {
          erroDoAjuste ||= ajuste.erro;
          continue;
        }
        limites = ajuste.limites;
        contatos.push(ajuste.contato);
        if (ajuste.rasgo) rasgos.push(ajuste.rasgo);
      } else {
        const [passa, cobertaDoEncaixe] = escolha.tipo === 'a' ? [a, b] : [b, a];
        coberta = cobertaDoEncaixe;
        const eixo = escolha.tipo === encontro.padrao ? encontro.eixo : eixoDaChapa(passa);
        if (escolha.folga > 0 && eixo === eixoDaChapa(coberta)) {
          return { erro: `A folga entre as peças nº ${encontro.a} e nº ${encontro.b} não cabe no comprimento da peça coberta sem afetar a espessura.` };
        }
        const invertido = escolha.tipo !== encontro.padrao;
        const inicio = eixo + '0', fim = eixo + '1';
        divide = invertido && encontro.forma === 'T' &&
          coberta[inicio] < passa[inicio] && coberta[fim] > passa[fim];
        limites = limitesDoEncaixe(encontro, a, b, escolha, medir);
        if (divide) {
          if (!cortes.has(coberta)) cortes.set(coberta, []);
          cortes.get(coberta).push({ eixo, de: medir(passa, inicio) - escolha.folga, ate: medir(passa, fim) + escolha.folga });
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
      }
      for (const [bloco, face, limite] of limites) {
        if (divide && bloco === coberta) continue;
        if (!medidas.has(bloco)) medidas.set(bloco, {});
        const faceMedida = (medidas.get(bloco)[face] ||= []);
        faceMedida.push({ chave: encontro.chave, limite });
        if (!alterados.has(bloco)) alterados.set(bloco, {});
        const faces = alterados.get(bloco);
        if (face in faces && faces[face] !== limite) {
          conflito = true;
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
    const erro = erroDoAjuste || (conflito ? 'Os encaixes exigem medidas diferentes para a mesma face.' : undefined);
    return { blocos: ajustados, contatos, rasgos, cantos, medidas, erro };
  }

  function estabilizar(blocos, pendentes) {
    let anteriores = new Map();
    for (let passo = 0; passo < MAX_PASSOS_ENCAIXES; passo++) {
      const ajuste = aplicarPasso(blocos, pendentes, anteriores);
      const { medidas } = ajuste;
      if (!medidas) return ajuste;
      if (medidas.size === anteriores.size && [...medidas].every(([bloco, faces]) => {
        const anterior = anteriores.get(bloco) || {};
        return Object.keys(faces).length === Object.keys(anterior).length && Object.entries(faces).every(([face, valores]) =>
          valores.length === anterior[face]?.length && valores.every(({ chave, limite }, i) =>
            chave === anterior[face][i].chave && limite === anterior[face][i].limite));
      })) return ajuste;
      anteriores = medidas;
    }
    return { erro: 'Os encaixes excederam o limite de ajustes.' };
  }

  function volumesDosRasgos(blocos, rasgos) {
    if (!rasgos.length) return [];
    const porId = agruparBlocos(blocos);
    return rasgos.flatMap(({ encontro: { chave, eixo }, fundo, apoio, ...faixa }) => {
      const inicio = eixo + '0', fim = eixo + '1';
      return (porId.get(fundo) || []).flatMap(p => {
        const trecho = { ...p, [inicio]: Math.max(p[inicio], faixa[inicio]), [fim]: Math.min(p[fim], faixa[fim]) };
        return (porId.get(apoio) || []).flatMap(q => {
          const volume = intersecao(trecho, q);
          return volume ? [{ chave, volume }] : [];
        });
      });
    });
  }

  function calcular(movel, originais, listaInicial, chaveExcluida) {
    const gravados = new Map((movel.encaixes || []).map(e => [e.chave, e]));
    const aplicados = new Set();
    const contatos = [];
    const rasgos = [];
    const cantos = [];
    const parDe = e => chaveDe(e.a, e.b, '');
    let blocos = originais;
    let lista = listaInicial;
    for (let passo = 0; passo <= MAX_PASSOS_ENCAIXES; passo++) {
      // Um par ajustado conserva sua chave mesmo quando a normal do contato muda.
      lista = lista.filter(c => !aplicados.has(parDe(c.encontro)));
      const pendentes = lista.filter(({ encontro }) => {
        const tipo = gravados.get(encontro.chave)?.tipo;
        return encontro.chave !== chaveExcluida && (tipo === '45' || encontro.tiposPossiveis.includes(tipo));
      })
        .map(c => ({ ...c, escolha: gravados.get(c.encontro.chave) }));
      if (!pendentes.length) {
        const volumesPermitidos = volumesDosRasgos(blocos, rasgos);
        for (const { encontro: { chave }, volume } of cantos) {
          if (volume) volumesPermitidos.push({ chave, volume });
        }
        return { blocos, lista: semDuplicatas([...contatos, ...cantos, ...lista].map(c => c.encontro)),
          contatos, cantos, volumesPermitidos };
      }
      if (passo === MAX_PASSOS_ENCAIXES) break;

      const fundosDaCasca = new Set(pendentes.filter(({ escolha, a, b }) => escolha.tipo === 'sobreposto' &&
        (TIPOS_DA_CASCA.has(a.tipo) || TIPOS_DA_CASCA.has(b.tipo)))
        .map(({ a, b }) => a.tipo === 'fundo' ? a.id : b.id));
      // Internas cuja profundidade começa no fundo seguem o fundo mesmo com a folga padrão.
      for (const c of lista) {
        const { encontro, a, b } = c;
        if (encontro.eixo !== 'z' || gravados.has(encontro.chave)) continue;
        if ((fundosDaCasca.has(a.id) && a.z0 !== 0 && TIPOS_INTERNOS.has(b.tipo) && a.z1 === b.z0) ||
            (fundosDaCasca.has(b.id) && b.z0 !== 0 && TIPOS_INTERNOS.has(a.tipo) && b.z1 === a.z0)) {
          pendentes.push({ ...c, escolha: { tipo: 'sobreposto', folga: 0 } });
        }
      }
      const ajuste = estabilizar(blocos, pendentes);
      if (ajuste.erro) return ajuste;
      for (const contato of [...ajuste.contatos, ...ajuste.cantos]) aplicados.add(parDe(contato.encontro));
      contatos.push(...ajuste.contatos);
      rasgos.push(...ajuste.rasgos);
      cantos.push(...ajuste.cantos);
      blocos = ajuste.blocos;
      lista = detectar(movel, blocos);
    }
    return { erro: 'Os encaixes excederam o limite de ajustes.' };
  }

  function contorno(blocos, pes = new Map()) {
    return EIXOS.flatMap(eixo => {
      const medidos = eixo === 'y' ? blocos.filter(b => b.tipo !== 'rodape') : blocos;
      return [Math.min(...medidos.map(b => eixo === 'y' && pes.has(b.id) ? Math.max(b.y0, pes.get(b.id)) : b[eixo + '0'])), Math.max(...medidos.map(b => b[eixo + '1']))];
    });
  }

  function sobreposicaoNova(antes, depois, volumesAntes = [], volumesDepois = []) {
    const permissoes = volumes => {
      const porChave = new Map();
      for (const { chave, volume } of volumes) {
        if (!porChave.has(chave)) porChave.set(chave, []);
        porChave.get(chave).push(volume);
      }
      return porChave;
    };
    const antesPermitidos = permissoes(volumesAntes);
    const depoisPermitidos = permissoes(volumesDepois);
    const isento = (permitidos, a, b, cruzamento) => permitidos.size > 0 && EIXOS.some(eixo => {
      const volumes = permitidos.get(chaveDe(a.id, b.id, eixo));
      return volumes?.some(volume => EIXOS.every(e =>
        cruzamento[e + '0'] >= volume[e + '0'] && cruzamento[e + '1'] <= volume[e + '1']));
    });
    const partes = blocos => {
      const porId = new Map();
      return blocos.map(b => {
        const indice = porId.get(b.id) || 0;
        porId.set(b.id, indice + 1);
        return { bloco: b, indice };
      });
    };
    const anteriores = new Map();
    for (const { bloco, indice } of partes(antes)) {
      if (indice === 0) anteriores.set(bloco.id, []);
      anteriores.get(bloco.id).push(bloco);
    }
    const atuais = partes(depois);
    for (let i = 0; i < atuais.length; i++) {
      const { bloco: a, indice } = atuais[i];
      for (let j = i + 1; j < atuais.length; j++) {
        const { bloco: b, indice: indiceB } = atuais[j];
        if (a.id === b.id) continue;
        const cruzamento = intersecao(a, b);
        if (!cruzamento || isento(depoisPermitidos, a, b, cruzamento)) continue;
        const anteriorA = anteriores.get(a.id)?.[indice], anteriorB = anteriores.get(b.id)?.[indiceB];
        const anterior = intersecao(anteriorA, anteriorB);
        if (!anterior || isento(antesPermitidos, a, b, anterior)) return { a: a.id, b: b.id };
      }
    }
    return null;
  }

  const textoSobreposicaoEncaixe = ({ a, b }) => `O encaixe faria a peça nº ${a} ficar sobre a peça nº ${b}.`;
  function erroDaGeometria(originais, resultado, validarSobreposicao) {
    const { blocos } = resultado;
    const basePorId = new Map(originais.map(b => [b.id, b]));
    for (let i = 0; i < blocos.length; i++) {
      const a = blocos[i];
      if (a !== basePorId.get(a.id) && EIXOS.some(e => a[e + '0'] >= a[e + '1'])) {
        return `O encaixe deixaria a peça nº ${a.id} sem medida.`;
      }
    }
    const nova = sobreposicaoNova(originais, blocos, [], resultado.volumesPermitidos);
    if (nova) return textoSobreposicaoEncaixe(nova);
    const sobreposicao = validarSobreposicao?.(originais, blocos);
    if (sobreposicao) return sobreposicao;
    const anterior = contorno(originais);
    // A parte da lateral que substitui o rodapé fica abaixo da altura nominal.
    const pes = new Map();
    for (const { encontro, passa } of resultado.contatos) {
      const lateral = basePorId.get(passa);
      if (encontro.b === 'rodape' && lateral.tipo === 'lateral') pes.set(passa, lateral.y0);
    }
    if (contorno(blocos, pes).some((v, i) => v !== anterior[i])) {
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

  function marcarCortes45(porId, cantos) {
    for (const { apoio, ponta, faceApoio, facePonta, limiteApoio, limitePonta, volume } of cantos) {
      for (const [id, outroId, face, limite] of [
        [apoio, ponta, faceApoio, limiteApoio], [ponta, apoio, facePonta, limitePonta]
      ]) {
        const partes = porId.get(id);
        const outrasPartes = porId.get(outroId);
        porId.set(id, partes.map(b => {
          const trecho = b[face] === limite && intersecao(b, volume);
          if (!trecho || !outrasPartes.some(outra => intersecao(trecho, outra))) return b;
          return { ...b, cortes: { ...b.cortes, [face]: '45' } };
        }));
      }
    }
  }

  function resolverEncontros(movel, originais, validarSobreposicao) {
    let atual = movel;
    let listaInicial, resultado;
    for (;;) {
      listaInicial = detectar(atual, originais);
      resultado = calcular(atual, originais, listaInicial);
      if (resultado.erro || !atual.encaixes?.length) break;
      const aplicados = new Set([...resultado.contatos, ...resultado.cantos].map(c => c.encontro.chave));
      const encaixes = atual.encaixes.filter(({ chave, tipo }) => {
        if (!aplicados.has(chave) || tipo === 'canal' || tipo === 'sobreposto') return true;
        // Recalcula os outros encaixes, inclusive as divisões, sem a extensão deste par.
        const semExtensao = calcular(atual, originais, listaInicial, chave);
        return Boolean(semExtensao.erro) || semExtensao.lista.some(e => e.chave === chave);
      });
      if (encaixes.length === atual.encaixes.length) break;
      atual = { ...atual, encaixes };
    }
    const erro = resultado.erro || (resultado.blocos !== originais && erroDaGeometria(originais, resultado, validarSobreposicao));
    if (erro) return { blocos: originais, lista: semDuplicatas(listaInicial.map(c => c.encontro)), erro };
    if (resultado.blocos !== originais) {
      const porId = agruparBlocos(resultado.blocos);
      marcarCortes45(porId, resultado.cantos);
      resultado.blocos = [...porId.values()].flatMap(partes =>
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

  return { encontros, chaveDe, eixoDaChapa, aplicar, validar, resolverEncontros, sobreposicaoNova, textoSobreposicaoEncaixe };
});
