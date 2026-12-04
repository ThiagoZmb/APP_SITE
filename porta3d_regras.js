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
    return (ate('fantasma', 60) || ate('furo', 1) || acertos[0]).peca;
  }

  return { TOQUE_PX, medidaDoFuro, moverFuro, foiToque, unirLimites, ladoMinimoFantasma, pecaSobPonteiro };
});
