// 3D no quadro do orçamento: CONTAS PURAS do arraste (sem DOM). Medidas em mm, na folha: origem no canto inferior esquerdo,
// x para a direita, y para cima. A referência dos furos é a mesma de desenho3d.js (invertida = medida a partir da base).
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.Porta3DRegras = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TOQUE_PX = 6;
  const entre = (v, a, b) => Math.min(Math.max(v, a), b);

  function medidaDoFuro({ x, y, lado, altura, largura, referenciaInvertida }) {
    const deitado = lado === 'Topo' || lado === 'Base'; // basculante: os furos correm na largura
    const total = deitado ? largura : altura;
    const m = deitado ? x : referenciaInvertida ? y : altura - y;
    return entre(Math.round(m), 1, Math.max(1, Math.round(total) - 1));
  }

  // nova lista com o furo `indice` na `medida`; null se o índice não existe ou a medida já é de outro furo
  function moverFuro(lista, indice, medida) {
    if (!(indice >= 0 && indice < lista.length) || lista.some((m, i) => i !== indice && m === medida)) return null;
    return lista.map((m, i) => (i === indice ? medida : m));
  }

  const foiToque = (dx, dy) => Math.hypot(dx, dy) < TOQUE_PX;

  // caixa que contém as duas (formato de desenho3d.calcularLimites)
  function unirLimites(a, b) {
    const min = {}, max = {}, centro = {}, tamanho = {};
    for (const e of ['x', 'y', 'z']) {
      min[e] = Math.min(a.min[e], b.min[e]); max[e] = Math.max(a.max[e], b.max[e]);
      centro[e] = (min[e] + max[e]) / 2; tamanho[e] = max[e] - min[e];
    }
    return { min, max, centro, tamanho };
  }

  // espessura mínima (mm) da posição laranja do puxador, proporcional ao tamanho da montagem
  const ladoMinimoFantasma = (larguraTotal, altura) => Math.max(14, Math.round(Math.max(larguraTotal, altura) * 0.018));

  // o que o ponteiro pega, dos acertos do mais perto ao mais longe ({ distance, peca }): a posição laranja do puxador
  // ganha do que está um pouco à frente; o furo, só do que está na mesma face (de frente, ele está escondido atrás)
  function pecaSobPonteiro(acertos) {
    if (!acertos.length) return null;
    const ate = (tipo, folga) => acertos.find(h => h.peca.tipo === tipo && h.distance <= acertos[0].distance + folga);
    return (ate('fantasma', 60) || ate('furo', 1) || ate('puxador', 3) || acertos[0]).peca;
  }

  // ----- puxador em posição livre -----
  // distância = do limite da porta até o começo do puxador: nas laterais, do topo; no topo e na base, da esquerda
  const ENCAIXE_MM = 15, TROCA_LADO_MM = 40;
  const NOMES = { false: ['Superior', 'Centro', 'Inferior'], true: ['Esquerda', 'Centro', 'Direita'] };
  const ladoDoNome = nome => {
    const u = String(nome || '').toUpperCase();
    if (u.startsWith('LATERAL')) return u.includes('ESQUERD') ? 'Lateral Esquerda' : 'Lateral Direita';
    return u.startsWith('TOPO') ? 'Topo' : 'Base';
  };
  const deitadoNoNome = nome => /^(TOPO|BASE)/i.test(String(nome || ''));
  const prender = (d, lado, comp) => entre(Math.round(d), 0, Math.max(0, Math.round(lado - comp)));

  function distanciaPadrao(nome, lado, comp) {
    const u = String(nome || '').toUpperCase(), livre = Math.max(0, lado - comp);
    if (deitadoNoNome(nome)) return u.endsWith('ESQUERDA') ? 0 : u.endsWith('DIREITA') ? Math.round(livre) : Math.round(livre / 2);
    return u.includes('SUPERIOR') ? 0 : u.includes('INFERIOR') ? Math.round(livre) : Math.round(livre / 2);
  }

  // distância -> nome gravado (um dos três do lado) e distância; a até 15 mm de uma posição padrão vale o padrão (null).
  // `ocupados`: nomes dos outros puxadores da folha, que não podem se repetir.
  // `encaixe` 0 = valor digitado: fica exato.
  function posicaoDaDistancia(nome, distancia, lado, comp, ocupados, encaixeMm = ENCAIXE_MM) {
    const prefixo = ladoDoNome(nome), d = prender(distancia, lado, comp), livre = Math.max(0, lado - comp);
    const usados = (ocupados || []).map(o => String(o).toUpperCase());
    const nomes = NOMES[deitadoNoNome(nome)].map(f => `${prefixo} ${f}`);
    const vagos = nomes.filter(n => !usados.includes(n.toUpperCase()));
    const encaixe = vagos.find(n => Math.abs(d - distanciaPadrao(n, lado, comp)) <= encaixeMm);
    if (encaixe) return { nome: encaixe, distancia: null };
    const terco = livre > 0 ? Math.min(2, Math.floor(d / livre * 3)) : 0;
    const perto = vagos.slice().sort((a, b) => Math.abs(nomes.indexOf(a) - terco) - Math.abs(nomes.indexOf(b) - terco))[0] || nomes[terco];
    return { nome: perto, distancia: d };
  }

  function caberDistancia(distancia, lado, comp) {
    const d = prender(distancia, lado, comp);
    return { distancia: d, ajustada: d !== Math.round(distancia) };
  }

  // cotas do puxador escolhido: do limite da porta até ele, antes (topo ou esquerda) e depois (base ou direita)
  function cotasDoPuxador({ nome, distancia, lado, comp }) {
    const inicio = Number.isFinite(distancia) ? prender(distancia, lado, comp) : distanciaPadrao(nome, lado, comp);
    return { deitado: deitadoNoNome(nome), inicio, antes: inicio, depois: Math.max(0, Math.round(lado - comp) - inicio) };
  }

  const inicioDaCota = (qual, valor, lado, comp) => prender(qual === 'depois' ? lado - comp - valor : valor, lado, comp);

  // lado para onde o ponteiro leva o puxador (x, y na folha): só um lado permitido, e só troca se estiver bem mais perto
  function ladoMaisProximo({ x, y, largura, altura, permitidas, atual }) {
    const dist = { 'Lateral Esquerda': x, 'Lateral Direita': largura - x, Topo: altura - y, Base: y };
    const lados = [...new Set((permitidas || []).map(ladoDoNome))];
    const meu = ladoDoNome(atual);
    const melhor = lados.slice().sort((a, b) => dist[a] - dist[b])[0] || meu;
    return lados.includes(meu) && dist[melhor] + TROCA_LADO_MM >= dist[meu] ? meu : melhor;
  }

  // arraste: (x, y) do ponteiro na folha; `agarrado` = distância do começo do puxador até onde ele foi pego
  function alvoDoArraste({ x, y, largura, altura, comp, nome, agarrado, permitidas, ocupados }) {
    const cabem = (permitidas || []).filter(p => comp < (deitadoNoNome(p) ? largura : altura));
    const prefixo = ladoMaisProximo({ x, y, largura, altura, permitidas: cabem, atual: nome });
    const mudou = prefixo !== ladoDoNome(nome), deitado = deitadoNoNome(prefixo), lado = deitado ? largura : altura;
    const pego = mudou ? comp / 2 : agarrado; // no lado novo o puxador fica centrado no ponteiro
    const r = posicaoDaDistancia(`${prefixo} Centro`, (deitado ? x : altura - y) - pego, lado, comp, ocupados);
    return { nome: r.nome, distancia: r.distancia, agarrado: pego };
  }

  // cotas na folha (x a partir do meio, y a partir de baixo): linhas por dentro da porta, do lado do puxador
  const COTA_RECUO_MM = 110, COTA_TIQUE_MM = 18;
  function linhasDeCota({ nome, largura, altura, inicio, comp }) {
    const lado = ladoDoNome(nome), deitado = deitadoNoNome(nome);
    const total = deitado ? largura : altura, atravessa = deitado ? altura : largura;
    const recuo = Math.min(COTA_RECUO_MM, atravessa * 0.45);
    const noInicio = lado === 'Lateral Esquerda' || lado === 'Base';
    const borda = deitado ? (noInicio ? 0 : altura) : (noInicio ? -largura / 2 : largura / 2);
    const linha = borda + (noInicio ? recuo : -recuo);
    const ao = a => (deitado ? -largura / 2 + a : altura - a); // posição ao longo do lado, contada do topo/esquerda
    const seg = (a1, t1, a2, t2) => (deitado ? [a1, t1, a2, t2] : [t1, a1, t2, a2]);
    const fim = inicio + comp;
    const segmentos = [
      seg(ao(0), linha, ao(inicio), linha), seg(ao(fim), linha, ao(total), linha),
      ...[0, inicio, fim, total].map(a => seg(ao(a), linha - COTA_TIQUE_MM, ao(a), linha + COTA_TIQUE_MM)),
      ...[inicio, fim].map(a => seg(ao(a), borda, ao(a), linha))
    ];
    const rotulo = (qual, de, ate) => {
      const meio = ao((de + ate) / 2);
      return { qual, mm: Math.round(ate - de), x: deitado ? meio : linha, y: deitado ? linha : meio };
    };
    return { segmentos, rotulos: [rotulo('antes', 0, inicio), rotulo('depois', fim, total)] };
  }

  // ----- distâncias no formulário: um mapa por folha, { 'NOME DA POSIÇÃO': mm } -----
  const listaDe = p => String(p || '').split(',').map(s => s.trim()).filter(Boolean);
  const distanciasAlinhadas = (posicoes, mapas) => posicoes.map((p, f) => listaDe(p).map(n => {
    const d = ((mapas || [])[f] || {})[n.toUpperCase()];
    return Number.isFinite(d) ? d : null;
  }));
  const temDistancia = alinhadas => alinhadas.some(l => l.some(d => d !== null));
  const mapasDeAlinhadas = (posicoes, alinhadas) => posicoes.map((p, f) => Object.fromEntries(
    listaDe(p).map((n, k) => [n.toUpperCase(), ((alinhadas || [])[f] || [])[k]]).filter(([, d]) => Number.isFinite(d))));

  // põe o puxador `k` da folha em (nome, distância); no par, as outras folhas recebem a mesma ou a espelhada
  function moverPuxador({ posicoes, mapas, folha, k, nome, distancia, pares, espelhar }) {
    const novas = posicoes.slice(), novos = posicoes.map((_, f) => ({ ...((mapas || [])[f] || {}) }));
    posicoes.forEach((p, f) => {
      if (f !== folha && !pares) return;
      const alvo = f % 2 === folha % 2 || !espelhar ? { nome, distancia } : espelhar(nome, distancia);
      const lista = listaDe(p), i = Math.min(k, lista.length);
      if (lista[i]) delete novos[f][lista[i].toUpperCase()];
      lista[i] = alvo.nome;
      novas[f] = lista.join(', ');
      if (Number.isFinite(alvo.distancia)) novos[f][alvo.nome.toUpperCase()] = alvo.distancia;
      else delete novos[f][alvo.nome.toUpperCase()];
    });
    return { posicoes: novas, mapas: novos };
  }

  // porta ou puxador mudou de tamanho: `medidas(folha, nome)` = { lado, comp }, null (não se move: sai a distância)
  // ou undefined (ainda sem medidas: fica como está)
  function ajustarMapas(posicoes, mapas, medidas) {
    let ajustada = null;
    const novos = posicoes.map((p, f) => {
      const saida = {};
      listaDe(p).forEach(n => {
        const chave = n.toUpperCase(), d = ((mapas || [])[f] || {})[chave];
        if (!Number.isFinite(d)) return;
        const m = medidas(f, n);
        if (m === undefined) saida[chave] = d;
        else if (m) {
          const r = caberDistancia(d, m.lado, m.comp);
          if (r.ajustada) ajustada = r.distancia;
          saida[chave] = r.distancia;
        }
      });
      return saida;
    });
    return { mapas: novos, ajustada };
  }

  // posições oferecidas ao clicar num puxador: as livres dos outros lados; se ele não corre pelo lado, as do mesmo também
  function posicoesDeTroca({ nome, movel, permitidas, usados }) {
    const ocupadas = (usados || []).map(u => String(u).toUpperCase());
    return (permitidas || []).filter(p => !ocupadas.includes(p.toUpperCase()) && (!movel || ladoDoNome(p) !== ladoDoNome(nome)));
  }

  return { TOQUE_PX, ENCAIXE_MM, posicoesDeTroca, alvoDoArraste, linhasDeCota, distanciasAlinhadas, temDistancia, mapasDeAlinhadas, moverPuxador, ajustarMapas, medidaDoFuro, moverFuro, foiToque, unirLimites, ladoMinimoFantasma, pecaSobPonteiro,
    ladoDoNome, distanciaPadrao, posicaoDaDistancia, caberDistancia, cotasDoPuxador, inicioDaCota, ladoMaisProximo };
});
