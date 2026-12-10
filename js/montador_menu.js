// ==========================================================================
// Montador de móveis: menu do botão direito sobre a peça (também por toque longo, Shift+F10 e tecla de menu).
// O desenho e o teclado do menu são os de menu_contexto.js, o mesmo dos pedidos. Fecha com Esc (montador_tela.js),
// clique fora, roda do mouse, mudança de tamanho, saída da janela e junto com a camada.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MontadorMenu = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  // o que vale para a peça: duplicar peça e frente (id numérico); copiar arrastando só onde `pode`; apagar sempre.
  // A peça bloqueada não tem menu (nenhum ponteiro a alcança; ela se solta pela lista de peças). No vazio (id null) só "Desbloquear tudo".
  function itens({ id, pode, armada, duplicar, copiar, apagar, bloquear, haBloqueadas, desbloquearTudo, encaixarCom }) {
    const lista = [];
    const todas = () => { if (haBloqueadas) lista.push({ icone: '🔓', rotulo: 'Desbloquear tudo', fn: desbloquearTudo }); };
    if (id === null) { todas(); return lista; }
    const marcado = todas => !!armada && armada.id === id && armada.todas === todas;
    const copia = (rotulo, todas) => lista.push({ icone: marcado(todas) ? '✔' : '⧉', rotulo, fn: () => copiar(todas) });
    if (typeof id !== 'string') lista.push({ icone: '➕', rotulo: 'Duplicar', fn: duplicar });
    if (pode) copia('Copiar', false);
    if (pode && pode.todas) copia('Copiar todas', true);
    // o caminho sem Ctrl para escolher duas peças (no toque, é o único)
    if (encaixarCom) lista.push({ icone: '🔗', rotulo: 'Encaixar com…', fn: encaixarCom });
    if (bloquear) lista.push({ icone: '🔒', rotulo: 'Bloquear peça', fn: () => bloquear(true) });
    todas();
    lista.push({ icone: '🗑️', rotulo: 'Apagar', fn: apagar, perigo: true });
    return lista;
  }

  function ligar({ doc, janela }) {
    let menu = null, antes = null;
    function fechar(devolverFoco) {
      if (!menu) return;
      menu.remove();
      menu = null;
      if (devolverFoco && antes && antes.focus) antes.focus({ preventScroll: true });
      antes = null;
    }
    const fora = e => { if (menu && !menu.contains(e.target)) fechar(); };
    doc.addEventListener('pointerdown', fora, true);
    doc.addEventListener('wheel', fora, true);
    if (janela.addEventListener) {
      janela.addEventListener('resize', () => fechar());
      janela.addEventListener('blur', () => fechar());
    }
    function abrir({ titulo, itens: lista, x, y }) {
      fechar();
      antes = doc.activeElement;
      const m = doc.createElement('div');
      m.id = 'mv-menu';
      m.setAttribute('role', 'menu');
      m.setAttribute('aria-label', `Ações: ${titulo}`);
      const montado = janela.MenuContexto.montar(lista, esc);
      m.innerHTML = `<div class="mc-cab">${esc(titulo)}</div>${montado.html}`;
      janela.MenuContexto.ligar(m, { folhas: montado.folhas, fechar, aoEscolher: it => { if (it.fn) it.fn(); } });
      m.addEventListener('contextmenu', e => e.preventDefault());
      doc.body.appendChild(m);
      m.style.left = Math.max(8, Math.min(x + 2, janela.innerWidth - m.offsetWidth - 8)) + 'px';
      m.style.top = Math.max(8, Math.min(y + 2, janela.innerHeight - m.offsetHeight - 8)) + 'px';
      menu = m;
      const primeiro = m.querySelector('button:not([disabled])');
      if (primeiro) primeiro.focus({ preventScroll: true });
    }
    return { abrir, fechar, aberto: () => !!menu };
  }

  return { itens, ligar };
});
