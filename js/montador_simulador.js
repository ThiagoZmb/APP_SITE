// ==========================================================================
// Montador de móveis: a ferramenta "Aberturas" do painel. Lista as frentes, abre ou fecha todas e, na escolhida, um
// diagrama (porta vista de cima; basculante e gaveta de lado) que se arrasta com o mouse ou o dedo, um controle
// deslizante e um campo. A abertura é só para ver: não é salva, não entra no Desfazer nem no orçamento.
// As contas são as de calculo/movel_aberturas.js. Textos na tela só por textContent; desenho em SVG.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode ? fabrica(require('../calculo/movel_aberturas.js'), require('../calculo/movel_info.js'))
    : fabrica(raiz.MovelAberturas, raiz.MovelInfo);
  if (noNode) module.exports = lib;
  else raiz.MontadorSimulador = lib;
})(typeof self !== 'undefined' ? self : this, function (Aberturas, Info) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  // ponto da tela no sistema do viewBox (desenho centrado e proporcional, como o SVG faz)
  function noDesenho(rect, caixa, clientX, clientY) {
    const [x, y, w, h] = caixa.split(' ').map(Number), k = Math.min(rect.width / w, rect.height / h) || 1;
    return { x: x + (clientX - rect.left - (rect.width - w * k) / 2) / k, y: y + (clientY - rect.top - (rect.height - h * k) / 2) / k };
  }

  // ctx: movel(), sel(), selecionar(id), abertura(id), abrirFrente(id, fração), moverFrente(id, fração) animado,
  // abrirTodas(sim), batidas()
  function ligar({ doc, ctx }) {
    const no = id => doc.getElementById(id);
    let vivos = null; // nós que mudam enquanto a porta anda: redesenhar tudo derrubaria o arraste

    function elem(tag, classe, texto) {
      const n = doc.createElement(tag);
      if (classe) n.className = classe;
      if (texto !== undefined) n.textContent = texto;
      return n;
    }
    function botao(alvo, texto, aoClicar, classe) {
      const b = alvo.appendChild(elem('button', classe || 'btn-mini', texto));
      b.type = 'button';
      b.addEventListener('click', aoClicar);
      return b;
    }
    function forma(pai, tag, atributos) {
      const n = pai.appendChild(doc.createElementNS(NS, tag));
      for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, String(v));
      return n;
    }
    const linha = (pai, r, classe) => forma(pai, 'line', { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, class: classe });
    const caixa = (pai, r, classe) => forma(pai, 'rect', { x: r.x1, y: r.y1, width: Math.max(0, r.x2 - r.x1), height: r.y2 - r.y1, class: classe });
    const por = (n, r) => { for (const k of ['x1', 'y1', 'x2', 'y2']) n.setAttribute(k, String(r[k])); };

    function desenho(alvo, mov) {
      if (!doc.createElementNS) return null;
      const d = Aberturas.diagrama(mov, ctx.abertura(mov.id));
      const svg = doc.createElementNS(NS, 'svg');
      for (const [k, v] of [['viewBox', d.caixa], ['class', 'mv-diagrama'], ['role', 'img'], ['aria-label', `${d.vista}: arraste a frente para abrir`]]) svg.setAttribute(k, v);
      caixa(svg, d.movel, 'mvd-movel');
      forma(svg, 'path', { d: d.arco, class: 'mvd-arco' });
      const gaveta = d.gaveta ? caixa(svg, d.gaveta, 'mvd-gaveta') : null;
      linha(svg, d.fechada, 'mvd-fechada');
      const folha = linha(svg, d.folha, 'mvd-folha');
      if (d.pivo) forma(svg, 'circle', { cx: d.pivo.x, cy: d.pivo.y, r: 3.5, class: 'mvd-pivo' });
      const escrito = forma(svg, 'text', { x: d.texto.x, y: d.texto.y, class: 'mvd-valor' });
      escrito.textContent = d.rotulo;
      let preso = null;
      const levar = e => {
        const atual = Aberturas.movimento(ctx.movel(), mov.id);
        if (!atual) return;
        const p = noDesenho(svg.getBoundingClientRect(), d.caixa, e.clientX, e.clientY);
        ctx.abrirFrente(mov.id, Aberturas.fracaoDoPonto(atual, p.x, p.y));
      };
      svg.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); preso = e.pointerId; try { svg.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ } levar(e); });
      svg.addEventListener('pointermove', e => { if (preso === e.pointerId) levar(e); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) svg.addEventListener(t, () => { preso = null; });
      alvo.appendChild(svg);
      return { svg, folha, gaveta, escrito };
    }

    function escolhida(alvo, mov) {
      const m = ctx.movel(), gaveta = mov.movimento === 'gaveta';
      alvo.appendChild(elem('h4', '', Info.nomeDe(m, mov.id)));
      alvo.appendChild(elem('p', 'mv-medida', Info.textoTamanho(mov.medida)));
      alvo.appendChild(elem('p', 'mv-dica', `${Aberturas.diagrama(mov, 0).vista}. ${gaveta ? `Curso da corrediça (extensão total, estimado): ${mov.max} mm.` : `Abre até ${mov.max}°.`}`));
      if (mov.limitado) alvo.appendChild(elem('p', 'mv-aviso', `Limitada a ${mov.max}°: além disso bateria no próprio móvel.`));
      const svg = desenho(alvo, mov);
      const valor = alvo.appendChild(elem('p', 'mv-medida mv-valor', Aberturas.texto(mov, ctx.abertura(mov.id))));
      const campo = (rotulo, tipo, id) => {
        const l = alvo.appendChild(elem('label', 'mv-campo'));
        l.appendChild(elem('span', '', rotulo));
        const i = l.appendChild(elem('input'));
        i.type = tipo; i.id = id;
        return i;
      };
      const barra = campo('Deslize para abrir', 'range', 'mvc-abertura-barra');
      barra.min = '0'; barra.max = String(mov.max); barra.step = '1';
      barra.addEventListener('input', () => { const f = Aberturas.fracao(mov, barra.value); if (f !== null) ctx.abrirFrente(mov.id, f); });
      const numero = campo(gaveta ? 'Curso aberto (mm)' : 'Abertura (graus)', 'text', 'mvc-abertura-valor');
      numero.setAttribute('inputmode', 'numeric');
      numero.addEventListener('change', () => {
        const f = Aberturas.fracao(mov, numero.value);
        if (f === null) numero.value = String(Aberturas.valor(mov, ctx.abertura(mov.id)));
        else ctx.abrirFrente(mov.id, f);
      });
      const aviso = alvo.appendChild(elem('p', 'mv-aviso'));
      aviso.setAttribute('role', 'status');
      const acoes = alvo.appendChild(elem('div', 'mv-acoes'));
      botao(acoes, 'Abrir esta', () => ctx.moverFrente(mov.id, 1));
      botao(acoes, 'Fechar esta', () => ctx.moverFrente(mov.id, 0));
      return { id: mov.id, svg, valor, barra, numero, aviso };
    }

    function desenhar() {
      const alvo = no('mv-aberturas');
      alvo.replaceChildren();
      vivos = null;
      const m = ctx.movel(), movs = Aberturas.movimentos(m), sel = ctx.sel();
      const todas = alvo.appendChild(elem('div', 'mv-acoes mv-todas'));
      botao(todas, 'Abrir todas', () => ctx.abrirTodas(true)).disabled = !movs.length;
      botao(todas, 'Fechar todas', () => ctx.abrirTodas(false)).disabled = !movs.length;
      if (!movs.length) {
        alvo.appendChild(elem('p', 'mv-dica', 'Nenhuma porta, basculante ou gaveta que se mova neste móvel (frentes com erro ficam paradas).'));
        return;
      }
      const mov = movs.find(q => q.id === sel);
      const detalhe = mov ? escolhida(alvo, mov) : null;
      alvo.appendChild(elem('h4', '', mov ? 'Outras frentes' : 'Escolha uma frente'));
      const itens = [];
      for (const q of movs) {
        const b = botao(alvo, '', () => ctx.selecionar(q.id), 'mv-item');
        b.setAttribute('aria-pressed', String(q.id === sel));
        itens.push({ id: q.id, b });
      }
      alvo.appendChild(elem('p', 'mv-dica', 'A abertura é só para ver: não é salva nem entra no Desfazer.'));
      vivos = { detalhe, itens };
      atualizar();
    }

    // a porta andou: muda só números, folha e avisos
    function atualizar() {
      if (!vivos) return;
      const m = ctx.movel(), batidas = ctx.batidas();
      for (const { id, b } of vivos.itens) {
        const mov = Aberturas.movimento(m, id);
        if (mov) b.textContent = `${Info.nomeDe(m, id)} · ${Info.textoTamanho(mov.medida)} — ${Aberturas.texto(mov, ctx.abertura(id))}${batidas.some(x => x.id === id) ? ' ⚠' : ''}`;
      }
      const d = vivos.detalhe, mov = d && Aberturas.movimento(m, d.id);
      if (!mov) return;
      const f = ctx.abertura(d.id), batida = batidas.find(x => x.id === d.id) || null;
      d.valor.textContent = Aberturas.texto(mov, f);
      d.barra.value = String(Aberturas.valor(mov, f));
      if (doc.activeElement !== d.numero) d.numero.value = String(Aberturas.valor(mov, f));
      d.aviso.textContent = batida ? `Bate em ${Info.nomeDe(m, batida.com)} aberta a partir de ${batida.em}${mov.unidade === '°' ? '°' : ' mm'} (só um aviso).` : '';
      d.aviso.hidden = !batida;
      if (d.svg) {
        const g = Aberturas.diagrama(mov, f);
        por(d.svg.folha, g.folha);
        d.svg.escrito.textContent = g.rotulo;
        if (d.svg.gaveta) d.svg.gaveta.setAttribute('x', String(g.gaveta.x1));
        d.svg.svg.setAttribute('class', batida ? 'mv-diagrama mvd-bate' : 'mv-diagrama');
      }
    }

    return { desenhar, atualizar };
  }

  return { noDesenho, ligar };
});
