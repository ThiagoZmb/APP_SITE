// ==========================================================================
// Controles comuns das vistas 3D (montador, quadro do orçamento, apresentação e prévia do perfil). PURO onde dá:
//  - classificar(evento): 'girar' | 'deslocar' | 'acao' | 'toque' | 'nada' (decide-se no começo do gesto);
//  - girar a câmera: botão do meio, ou Alt + esquerdo; deslocar: o mesmo com Shift; o esquerdo sozinho nunca gira;
//  - toque e caneta ('toque'): como sempre (um dedo gira onde não há o que pegar);
//  - ajudas de navegador: rolagem automática do botão do meio, menu ao soltar o Alt e toque longo.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.Gestos3D = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ehDedo = e => e.pointerType === 'touch' || e.pointerType === 'pen';

  function classificar(e) {
    if (ehDedo(e)) return 'toque';
    if (e.button === 1 || (e.button === 0 && e.altKey)) return e.shiftKey ? 'deslocar' : 'girar';
    return e.button === 0 ? 'acao' : 'nada';
  }
  const ehCamera = gesto => gesto === 'girar' || gesto === 'deslocar';

  // quanto o ponto olhado anda quando se arrasta (dx, dy) px sem girar: a cena acompanha o ponteiro
  function deslocarVista(az, el, dist, fov, alturaTela, dx, dy) {
    const k = 2 * dist * Math.tan(fov * Math.PI / 360) / Math.max(1, alturaTela);
    const a = az * Math.PI / 180, e = el * Math.PI / 180;
    const direita = [Math.cos(a), 0, -Math.sin(a)], cima = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
    return direita.map((d, i) => (-d * dx + cima[i] * dy) * k);
  }

  function semRolagemDoMeio(el) {
    el.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
  }

  // no Windows, soltar o Alt leva o foco ao menu do navegador: barrado quando o Alt serviu a um gesto
  const documentos = new WeakMap(); // documento -> há um Alt usado esperando ser solto
  function usouAlt(doc) {
    if (!doc || !doc.addEventListener) return;
    if (!documentos.has(doc)) {
      doc.addEventListener('keyup', e => { if (e.key === 'Alt' && documentos.get(doc)) { documentos.set(doc, false); e.preventDefault(); } }, true);
    }
    documentos.set(doc, true);
  }

  // dedo parado na tela por `ms`: disparar({ clientX, clientY }). Andar mais que `folga`, soltar ou outro dedo cancelam.
  function toqueLongo({ disparar, ms = 500, folga = 10, agendar, desagendar }) {
    const marcar = agendar || ((f, t) => setTimeout(f, t)), desmarcar = desagendar || (i => clearTimeout(i));
    let espera = null;
    function soltar() {
      if (espera) desmarcar(espera.relogio);
      espera = null;
    }
    return {
      soltar,
      apertar(e) {
        const outro = espera && espera.pointerId !== e.pointerId;
        soltar();
        if (outro || !ehDedo(e)) return;
        const onde = { clientX: e.clientX, clientY: e.clientY };
        espera = { pointerId: e.pointerId, ...onde };
        espera.relogio = marcar(() => { espera = null; disparar(onde); }, ms);
      },
      mover(e) {
        if (espera && e.pointerId === espera.pointerId && Math.hypot(e.clientX - espera.clientX, e.clientY - espera.clientY) >= folga) soltar();
      }
    };
  }

  return { classificar, ehCamera, ehDedo, deslocarVista, semRolagemDoMeio, usouAlt, toqueLongo };
});
