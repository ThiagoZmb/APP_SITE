// ==========================================================================
// Estrutura de alumínio e vidro: itens do menu do botão direito sobre a peça (também toque longo, Shift+F10 e tecla
// de menu). O desenho e o teclado do menu são os de montador_menu.js (MontadorMenu.ligar), o mesmo do montador de
// móveis; aqui ficam só os itens. Sem dinheiro.
//
// itens({ id, tipo, armada, barra, haBloqueadas, acoes }) -> [{ icone, rotulo, fn, perigo? }]
//   tipo 'barra' | 'vidro' | 'led' | 'acessorio' | null (vazio); barra = a barra da estrutura (para as ligações);
//   acoes = { girar, virar, trocarPerfil, mudarLigacao(ponta, '45'|'90'), duplicar, copiar, bloquear, apagar, desbloquearTudo }.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.EstruturaMenu = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PONTAS = [['ini', 'Ligação no início'], ['fim', 'Ligação no fim']];
  // o item mostra a OUTRA opção: a ponta em 90° oferece 45° e vice-versa
  const outra = l => String(l) === '45' ? '90' : '45';

  function itens({ id, tipo, armada, barra, haBloqueadas, acoes }) {
    const a = acoes || {};
    if (id === null || id === undefined || !tipo) {
      return haBloqueadas ? [{ icone: '🔓', rotulo: 'Desbloquear tudo', fn: a.desbloquearTudo }] : [];
    }
    const apagar = { icone: '🗑️', rotulo: 'Apagar', fn: a.apagar, perigo: true };
    if (tipo !== 'barra') return [apagar];
    const lista = [
      { icone: '⟳', rotulo: 'Girar 90°', fn: a.girar },
      { icone: '⇅', rotulo: 'Virar', fn: a.virar },
      { icone: '▭', rotulo: 'Trocar perfil…', fn: a.trocarPerfil }
    ];
    for (const [ponta, rotulo] of PONTAS) {
      const nova = outra(barra && barra[ponta] ? barra[ponta].ligacao : '90');
      lista.push({ icone: '∠', rotulo: `${rotulo}: ${nova}°`, fn: () => a.mudarLigacao(ponta, nova) });
    }
    const marcado = !!armada && armada.id === id;
    lista.push(
      { icone: '➕', rotulo: 'Duplicar', fn: a.duplicar },
      { icone: marcado ? '✔' : '⧉', rotulo: 'Copiar', fn: a.copiar },
      { icone: '🔒', rotulo: 'Bloquear', fn: a.bloquear },
      apagar
    );
    return lista;
  }

  return { itens };
});
