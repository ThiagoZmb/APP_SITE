// Observações do cadastro do cliente numa janela no meio da tela, quando o usuário ESCOLHE o cliente em orcamentos.html.
// Abrir um documento salvo (mudança feita pelo código, isTrusted falso) não abre a janela.
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ObsCliente = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // `buscar(codigo)` -> { observacao }
  function iniciar(win, buscar) {
    const $ = id => win.document.getElementById(id);
    const sel = $('sel-cliente'), janela = $('obs-cliente');
    let espera = null, pedido = 0;

    function abrir(nome, texto) {
      $('obs-cliente-nome').textContent = nome;
      $('obs-cliente-texto').textContent = texto;
      if (!janela.open) janela.showModal();
    }

    sel.addEventListener('change', ev => {
      win.clearTimeout(espera);
      const este = ++pedido, codigo = sel.value;
      if (!ev.isTrusted || !codigo) return;
      // espera curta: digitar o nome no seletor fechado dispara um change por letra
      espera = win.setTimeout(async () => {
        const nome = sel.selectedOptions[0]?.text || '';
        let texto;
        try { texto = (await buscar(codigo)).observacao; }
        catch { texto = 'Não foi possível carregar as observações deste cliente. Confira o cadastro.'; }
        if (este === pedido && texto) abrir(nome, texto);
      }, 600);
    });
    $('obs-cliente-ok').addEventListener('click', () => janela.close());
  }

  return { iniciar };
});
