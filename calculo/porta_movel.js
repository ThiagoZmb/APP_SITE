// ==========================================================================
// Portas pelo tamanho do móvel (PURO, navegador e Node): dado o móvel (medidas externas, em mm), a quantidade
// de portas lado a lado e a montagem, devolve a medida de cada porta. Primeira versão (2026-12-02): as folgas
// padrão são um ponto de partida, editável na tela, e ainda serão corrigidas pelo dono.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.PortaMovel = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // recuo = quanto a frente das portas entra em cada borda do móvel, em função da chapa
  const MONTAGENS = [
    { id: 'sobreposta', rotulo: 'Sobreposta (cobre a chapa)', recuo: () => 0 },
    { id: 'meia', rotulo: 'Meia sobreposição (divide a chapa)', recuo: chapa => chapa / 2 },
    { id: 'embutida', rotulo: 'Embutida (dentro do móvel)', recuo: chapa => chapa }
  ];
  const PADRAO = { montagem: 'sobreposta', chapa: 18, folgaBorda: 2, folgaEntre: 3 };
  const MAX_PORTAS = 20;

  const numero = v => {
    if (typeof v === 'number') return v;
    const t = String(v === undefined || v === null ? '' : v).trim().replace(',', '.');
    return t === '' ? NaN : Number(t);
  };
  const falha = erro => ({ ok: false, erro });
  const mm = n => String(Math.round(n * 100) / 100).replace('.', ',');

  function calcular(e) {
    const altura = numero(e.altura), largura = numero(e.largura), portas = numero(e.portas);
    const chapa = numero(e.chapa), borda = numero(e.folgaBorda), entre = numero(e.folgaEntre);
    const montagem = MONTAGENS.find(m => m.id === e.montagem);
    if (!(altura > 0) || !(largura > 0)) return falha('Informe a altura e a largura do móvel.');
    if (!Number.isInteger(portas) || portas < 1 || portas > MAX_PORTAS) return falha(`Quantidade de portas: um número inteiro de 1 a ${MAX_PORTAS}.`);
    if (!montagem) return falha('Escolha a montagem das portas.');
    if (!(chapa >= 0)) return falha('Informe a espessura da chapa do móvel.');
    if (!(borda >= 0) || !(entre >= 0)) return falha('Informe a folga nas bordas e a folga entre portas (pode ser 0).');
    const recuo = montagem.recuo(chapa);
    const frenteA = altura - 2 * recuo, frenteL = largura - 2 * recuo;
    // sempre para baixo: a porta nunca sai maior do que o que cabe
    const a = Math.floor(frenteA - 2 * borda + 1e-9);
    const l = Math.floor((frenteL - 2 * borda - (portas - 1) * entre) / portas + 1e-9);
    if (!(a > 0) || !(l > 0)) return falha('O móvel é pequeno demais para essas portas e folgas.');
    const conta = `Altura: ${mm(frenteA)} − 2 × ${mm(borda)} = ${a}. ` +
      `Largura: (${mm(frenteL)} − 2 × ${mm(borda)}${portas > 1 ? ` − ${portas - 1} × ${mm(entre)}` : ''}) ÷ ${portas} = ${l}.`;
    return { ok: true, altura: a, largura: l, portas, conta };
  }

  return { MONTAGENS, PADRAO, calcular };
});
