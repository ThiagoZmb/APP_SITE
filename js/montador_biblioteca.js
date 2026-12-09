// ==========================================================================
// Montador de móveis: a biblioteca de peças (faixa em cima do 3D), em abas, com busca e um desenho de cada peça.
// Clicar insere; arrastar até o desenho solta no lugar, com um fantasma da peça seguindo o ponteiro. Textos na tela só por textContent; desenhos em SVG.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MontadorBiblioteca = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GRUPOS = [['Caixa', ['lateral', 'tampo', 'base', 'fundo', 'rodape']], ['MDF', ['prateleira', 'divisoria', 'divisaoH', 'divisaoV']], ['Portas', ['porta', 'gaveta', 'basculante']]];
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

  const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  // catálogo padrão = peças do móvel de MDF; a estrutura de alumínio passa o seu (GRUPOS, NOMES e, se tiver, ICONES)
  const PADRAO = { GRUPOS, NOMES, ICONES };

  // PURO: tipos cujo nome (ou o da aba) contém o texto, sem ligar para acento nem caixa; texto vazio = null (sem filtro)
  function filtrar(texto, catalogo = PADRAO) {
    const t = semAcento(texto);
    if (!t) return null;
    return catalogo.GRUPOS.flatMap(([grupo, tipos]) => tipos.filter(tipo => semAcento(catalogo.NOMES[tipo]).includes(t) || semAcento(grupo).includes(t)));
  }

  // prefixo dos ids da tela (`${prefixo}-grupos`, `-pecas`, `-pesquisa`, `-pesquisa-vazio`); sem parâmetros = MDF de sempre
  function ligar({ doc, deps, prefixo = 'mv', catalogo = PADRAO }) {
    const icones = catalogo.ICONES || {};
    const no = id => doc.getElementById(id);
    function elem(tag, classe, texto) {
      const n = doc.createElement(tag);
      if (classe) n.className = classe;
      if (texto !== undefined) n.textContent = texto;
      return n;
    }
    function desenho(tipo) {
      if (!doc.createElementNS || !icones[tipo]) return null;
      const NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 48 48');
      svg.setAttribute('aria-hidden', 'true');
      for (const [tag, atributos] of icones[tipo]) {
        const forma = doc.createElementNS(NS, tag);
        for (const [k, v] of Object.entries(atributos)) forma.setAttribute(k, String(v));
        svg.appendChild(forma);
      }
      return svg;
    }
    // desiste do arraste em curso (a camada fechou); null = nada sendo arrastado
    let desistir = null;
    function peca(alvo, tipo) {
      let inicio = null, arrastou = false, fantasma = null;
      const b = alvo.appendChild(elem('button', 'mv-peca', catalogo.NOMES[tipo]));
      b.type = 'button';
      const svg = desenho(tipo);
      if (svg) b.appendChild(svg);
      b.addEventListener('click', () => { if (!arrastou) deps.inserir(tipo); arrastou = false; });
      const andou = e => Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) >= 8;
      function tirarFantasma() {
        if (!fantasma) return;
        fantasma.remove(); fantasma = null; desistir = null;
        if (doc.removeEventListener) doc.removeEventListener('keydown', noEsc, true);
      }
      // sem soltar nada: o clique que o navegador ainda dispara ao largar o botão não insere
      function largar() { inicio = null; arrastou = true; tirarFantasma(); }
      // na captura, antes do Esc da tela: cancela só o arraste, sem fechar a camada
      function noEsc(e) { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); largar(); }
      // o desenho da própria miniatura (sem desenho, só o nome); não recebe o ponteiro (CSS)
      function criarFantasma(toque) {
        if (!doc.body || !doc.body.appendChild) return;
        fantasma = doc.body.appendChild(elem('div', toque ? 'mv-fantasma mv-fantasma-toque' : 'mv-fantasma'));
        fantasma.setAttribute('aria-hidden', 'true');
        const copia = desenho(tipo);
        if (copia) fantasma.appendChild(copia);
        fantasma.appendChild(elem('span', '', catalogo.NOMES[tipo]));
        desistir = largar;
        if (doc.addEventListener) doc.addEventListener('keydown', noEsc, true);
      }
      b.addEventListener('pointerdown', e => {
        if (e.button > 0) return;
        tirarFantasma();
        inicio = { x: e.clientX, y: e.clientY }; arrastou = false;
        try { b.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ }
      });
      b.addEventListener('pointermove', e => {
        if (!inicio || (!fantasma && !andou(e))) return;
        if (!fantasma) criarFantasma(e.pointerType === 'touch');
        if (fantasma) { fantasma.style.left = e.clientX + 'px'; fantasma.style.top = e.clientY + 'px'; }
      });
      b.addEventListener('pointerup', e => {
        tirarFantasma();
        if (!inicio || !andou(e)) { inicio = null; return; }
        inicio = null; arrastou = true;
        deps.soltar(tipo, e.clientX, e.clientY);
      });
      // no toque a faixa rola de lado: o navegador cancela o ponteiro e nada é inserido
      const interrompido = () => { inicio = null; tirarFantasma(); };
      b.addEventListener('pointercancel', interrompido);
      b.addEventListener('lostpointercapture', interrompido);
      return b;
    }

    const abas = no(`${prefixo}-grupos`), pecas = no(`${prefixo}-pecas`), busca = no(`${prefixo}-pesquisa`);
    abas.replaceChildren(); pecas.replaceChildren();
    const blocos = [];
    const encaixes = deps.encaixes && no('mv-encaixes');
    let ativa = catalogo.GRUPOS[0][0];
    // buscando, valem as peças de todas as abas; sem busca, só as da aba escolhida
    function mostrar() {
      const achados = filtrar(busca.value, catalogo);
      for (const g of blocos) {
        for (const p of g.pecas) p.botao.hidden = !!achados && !achados.includes(p.tipo);
        g.bloco.hidden = achados ? !g.pecas.some(p => achados.includes(p.tipo)) : g.nome !== ativa;
        g.aba.setAttribute('aria-pressed', String(!achados && g.nome === ativa));
      }
      no(`${prefixo}-pesquisa-vazio`).hidden = !achados || achados.length > 0;
      if (encaixes) {
        encaixes.hidden = !!achados || ativa !== 'Encaixes';
        pecas.hidden = !encaixes.hidden;
        abaEncaixes.setAttribute('aria-pressed', String(!encaixes.hidden));
        if (encaixes.hidden) deps.encaixes.limpar();
        else deps.encaixes.desenhar();
      }
    }
    const abaEncaixes = encaixes && abas.appendChild(elem('button', 'mv-aba', 'Encaixes'));
    if (abaEncaixes) {
      abaEncaixes.type = 'button';
      abaEncaixes.setAttribute('aria-controls', encaixes.id);
      abaEncaixes.addEventListener('click', () => { ativa = 'Encaixes'; busca.value = ''; mostrar(); });
    }
    for (const [nome, tipos] of catalogo.GRUPOS) {
      const aba = abas.appendChild(elem('button', 'mv-aba', nome));
      aba.type = 'button';
      aba.addEventListener('click', () => { ativa = nome; busca.value = ''; mostrar(); });
      const bloco = pecas.appendChild(elem('div', 'mv-grupo'));
      blocos.push({ nome, aba, bloco, pecas: tipos.map(tipo => ({ tipo, botao: peca(bloco, tipo) })) });
    }
    busca.addEventListener('input', mostrar);
    busca.addEventListener('keydown', e => { if (e.key === 'Escape' && busca.value) { e.preventDefault(); e.stopPropagation(); busca.value = ''; mostrar(); } });
    mostrar();
    return { cancelarArraste() { if (desistir) desistir(); } };
  }

  return { GRUPOS, NOMES, ICONES, filtrar, ligar };
});
