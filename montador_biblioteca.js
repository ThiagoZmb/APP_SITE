// ==========================================================================
// Montador de móveis: a biblioteca de peças (faixa embaixo do 3D), em grupos e com um desenho de cada peça.
// Clicar insere; arrastar até o desenho solta no lugar. Textos na tela só por textContent; desenhos em SVG.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MontadorBiblioteca = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GRUPOS = [['Caixa', ['lateral', 'tampo', 'base', 'fundo', 'rodape']], ['Interior', ['prateleira', 'divisoria', 'divisaoH', 'divisaoV']], ['Frentes', ['porta', 'gaveta', 'basculante']]];
  const NOMES = { lateral: 'Lateral', tampo: 'Tampo', base: 'Base', fundo: 'Fundo', rodape: 'Rodapé', prateleira: 'Prateleira', divisoria: 'Divisória',
    divisaoH: 'Divisão de frentes (deitada)', divisaoV: 'Divisão de frentes (em pé)', porta: 'Porta', gaveta: 'Gaveta', basculante: 'Basculante' };

  // desenhos em viewBox 0 0 48 48: o caixote em linhas e a peça preenchida
  const linha = (d, extra) => ['path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...extra }];
  const cheio = (x, y, width, height, extra) => ['rect', { x, y, width, height, rx: '0.8', fill: 'currentColor', ...extra }];
  const caixote = linha('M10 9H38V39H10Z', { opacity: '0.45' });
  const suave = { 'fill-opacity': '0.28' };
  const ICONES = {
    lateral: [caixote, cheio(9, 8, 5, 32)],
    tampo: [caixote, cheio(9, 8, 30, 5)],
    base: [caixote, cheio(9, 35, 30, 5)],
    fundo: [caixote, cheio(14, 13, 20, 22, suave), linha('M14 13H34V35H14Z')],
    rodape: [linha('M10 7H38V35H10Z', { opacity: '0.45' }), cheio(13, 36, 22, 6)],
    prateleira: [caixote, cheio(10, 22, 28, 4)],
    divisoria: [caixote, cheio(22, 9, 4, 30)],
    divisaoH: [caixote, linha('M7 24H41', { 'stroke-width': '2.4', 'stroke-dasharray': '4 3' })],
    divisaoV: [caixote, linha('M24 6V42', { 'stroke-width': '2.4', 'stroke-dasharray': '4 3' })],
    porta: [cheio(12, 7, 24, 34, suave), linha('M12 7H36V41H12Z'), linha('M32 20V28', { 'stroke-width': '2.4' })],
    gaveta: [cheio(9, 17, 30, 14, suave), linha('M9 17H39V31H9Z'), linha('M20 24H28', { 'stroke-width': '2.4' })],
    basculante: [cheio(9, 12, 30, 18, suave), linha('M9 12H39V30H9Z'), linha('M20 26H28', { 'stroke-width': '2.4' }), linha('M16 35L24 42L32 35', { opacity: '0.7' })]
  };

  function ligar({ doc, deps }) {
    const no = id => doc.getElementById(id);
    function elem(tag, classe, texto) {
      const n = doc.createElement(tag);
      if (classe) n.className = classe;
      if (texto !== undefined) n.textContent = texto;
      return n;
    }
    function desenho(tipo) {
      if (!doc.createElementNS) return null;
      const NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 48 48');
      svg.setAttribute('aria-hidden', 'true');
      for (const [tag, atributos] of ICONES[tipo]) {
        const forma = doc.createElementNS(NS, tag);
        for (const [k, v] of Object.entries(atributos)) forma.setAttribute(k, String(v));
        svg.appendChild(forma);
      }
      return svg;
    }
    function peca(alvo, tipo) {
      let inicio = null, arrastou = false;
      const b = alvo.appendChild(elem('button', 'mv-peca', NOMES[tipo]));
      b.type = 'button';
      const svg = desenho(tipo);
      if (svg) b.appendChild(svg);
      b.addEventListener('click', () => { if (!arrastou) deps.inserir(tipo); arrastou = false; });
      b.addEventListener('pointerdown', e => { inicio = { x: e.clientX, y: e.clientY }; arrastou = false; try { b.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ } });
      b.addEventListener('pointerup', e => {
        if (!inicio || Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 8) { inicio = null; return; }
        inicio = null; arrastou = true;
        deps.soltar(tipo, e.clientX, e.clientY);
      });
      // no toque a faixa rola de lado: o navegador cancela o ponteiro e nada é inserido
      b.addEventListener('pointercancel', () => { inicio = null; });
    }

    const abas = no('mv-grupos'), pecas = no('mv-pecas');
    abas.replaceChildren(); pecas.replaceChildren();
    const blocos = [];
    function ativar(nome) {
      for (const g of blocos) {
        g.bloco.hidden = g.nome !== nome;
        g.aba.setAttribute('aria-pressed', String(g.nome === nome));
      }
    }
    for (const [nome, tipos] of GRUPOS) {
      const aba = abas.appendChild(elem('button', 'mv-aba', nome));
      aba.type = 'button';
      aba.addEventListener('click', () => ativar(nome));
      const bloco = pecas.appendChild(elem('div', 'mv-grupo'));
      tipos.forEach(t => peca(bloco, t));
      blocos.push({ nome, aba, bloco });
    }
    ativar(GRUPOS[0][0]);
  }

  return { GRUPOS, NOMES, ICONES, ligar };
});
