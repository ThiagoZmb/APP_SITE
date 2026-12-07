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
  // nas vistas em que o esquerdo com Shift não tem outro uso, ele também desloca a câmera
  const comShift = (gesto, e) => gesto === 'acao' && e.shiftKey && !e.ctrlKey && !e.metaKey ? 'deslocar' : gesto;

  // PURO: cursor e rótulo do modo (null = o de sempre da vista). gesto: o arraste em curso ('girar', 'deslocar',
  // 'mover' ou 'copiar'). Parado: teclas apertadas e o que há sob o ponteiro (mover, copiar).
  const modo = (cursor, rotulo) => ({ cursor, rotulo });
  const MODOS = { girar: modo('grabbing', 'Girando a câmera'), deslocar: modo('move', 'Movendo a câmera'), mover: modo('move', 'Movendo a peça'), copiar: modo('copy', 'Copiando a peça') };
  function cursorDoModo({ gesto, shift, ctrl, alt, mover, copiar, armada, podeGirar = true }) {
    if (gesto) return MODOS[gesto] || null;
    if (alt) return shift ? MODOS.deslocar : podeGirar ? modo('grab', 'Girar a câmera') : null;
    if (copiar && (shift || (armada && !ctrl))) return modo('copy', 'Copiar a peça');
    if (shift) return MODOS.deslocar;
    return ctrl && mover ? modo('move', 'Mover a peça') : null;
  }

  // navegador: põe o cursor no desenho (el) e o rótulo na caixa dele. Chamar depois de ligar os ouvintes da vista,
  // para valer por cima do cursor dela. consultar(estado) devolve { cursor, rotulo } ou null.
  function ligarCursor({ el, caixa, janela, consultar }) {
    const doc = el.ownerDocument, win = janela || doc.defaultView;
    const rotulo = doc.createElement('div');
    rotulo.className = 'g3d-modo'; rotulo.hidden = true; rotulo.setAttribute('aria-hidden', 'true');
    caixa.appendChild(rotulo);
    const estado = { shift: false, ctrl: false, alt: false, dentro: false, gesto: null, x: 0, y: 0 };
    let posto = null;
    // o rótulo anda junto do ponteiro, sem sair do desenho
    function junto() {
      if (!estado.dentro || !caixa.getBoundingClientRect) return;
      const r = caixa.getBoundingClientRect();
      rotulo.style.left = Math.max(4, Math.min(estado.x - r.left + 16, r.width - rotulo.offsetWidth - 4)) + 'px';
      rotulo.style.top = Math.max(4, Math.min(estado.y - r.top + 18, r.height - rotulo.offsetHeight - 4)) + 'px';
      rotulo.style.bottom = 'auto';
    }
    function atualizar() {
      const r = estado.dentro || estado.gesto ? consultar(estado) : null;
      rotulo.hidden = !r;
      if (r) { rotulo.textContent = r.rotulo; el.style.cursor = posto = r.cursor; junto(); return; }
      // só desfaz o cursor que ele mesmo pôs: o que a vista escreveu depois fica
      if (posto !== null && el.style.cursor === posto) el.style.cursor = '';
      posto = null;
    }
    const teclas = e => { estado.shift = !!e.shiftKey; estado.ctrl = !!(e.ctrlKey || e.metaKey); estado.alt = !!e.altKey; };
    const digitando = () => { const a = doc.activeElement; return !!a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName || '') && !a.readOnly; };
    const naTecla = e => { teclas(digitando() ? {} : e); atualizar(); };
    const noPonteiro = e => {
      estado.dentro = !ehDedo(e);
      teclas(e); estado.x = e.clientX; estado.y = e.clientY;
      atualizar();
    };
    const fora = () => { estado.dentro = false; atualizar(); };
    const semFoco = () => { teclas({}); estado.dentro = false; estado.gesto = null; atualizar(); };
    const noElemento = [['pointermove', noPonteiro], ['pointerdown', noPonteiro], ['pointerup', noPonteiro], ['pointerleave', fora]];
    const naJanela = [['keydown', naTecla], ['keyup', naTecla], ['blur', semFoco]];
    noElemento.forEach(([t, f]) => el.addEventListener(t, f));
    naJanela.forEach(([t, f]) => win.addEventListener(t, f, true));
    return {
      gesto(g) { estado.gesto = g || null; atualizar(); },
      atualizar,
      destruir() {
        noElemento.forEach(([t, f]) => el.removeEventListener(t, f));
        naJanela.forEach(([t, f]) => win.removeEventListener(t, f, true));
        rotulo.remove();
      }
    };
  }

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

  return { classificar, ehCamera, ehDedo, comShift, cursorDoModo, ligarCursor, deslocarVista, semRolagemDoMeio, usouAlt, toqueLongo };
});
