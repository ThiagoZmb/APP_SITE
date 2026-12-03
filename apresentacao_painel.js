// ==========================================================================
// Painel da apresentação 3D: regras (grupos dos objetos, busca, seleção, resumos) e peças de tela (seções que
// abrem, abas e árvore de objetos). Nada é gravado; textos de fora entram só por textContent.
// Spec: docs/superpowers/specs/2026-12-03-painel-3d-design.md
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ApresentacaoPainel = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GRUPOS = [
    ['cozinha', 'Cozinha', ['bancada', 'geladeira', 'torre']],
    ['mesa', 'Mesa e cadeiras', ['mesa', 'cadeira']],
    ['sala', 'Sala', ['sofa', 'poltrona', 'tv', 'tapete', 'estante']],
    ['quarto', 'Quarto', ['cama', 'criado', 'guarda-roupa']],
    ['banheiro', 'Banheiro', ['vaso-sanitario', 'pia', 'box']],
    ['servico', 'Área de serviço', ['maquina-lavar', 'tanque']],
    ['decoracao', 'Decoração', ['planta', 'luminaria']],
    ['outros', 'Outros', []]
  ].map(([id, rotulo, tipos]) => ({ id, rotulo, tipos }));

  const grupoDoTipo = tipo => (GRUPOS.find(g => g.tipos.includes(tipo)) || GRUPOS[GRUPOS.length - 1]).id;
  function agrupar(moveis, nomes) {
    const itens = (moveis || []).map((m, i) => ({ grupo: grupoDoTipo(m.tipo), item: { id: m.id, nome: nomes[i], visivel: !!m.visivel, coube: m.coube !== false } }));
    return GRUPOS.map(g => ({ id: g.id, rotulo: g.rotulo, itens: itens.filter(x => x.grupo === g.id).map(x => x.item) })).filter(g => g.itens.length);
  }

  const chave = v => String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  function filtrar(grupos, busca) {
    const t = chave(busca);
    if (!t) return grupos;
    return grupos.map(g => (chave(g.rotulo).includes(t) ? g : { ...g, itens: g.itens.filter(i => chave(i.nome).includes(t)) })).filter(g => g.itens.length);
  }

  const selecionarNome = (sel, id, somar) => (somar ? (sel.includes(id) ? sel.filter(x => x !== id) : sel.concat(id))
    : sel.length === 1 && sel[0] === id ? [] : [id]);
  const queCabem = g => g.itens.filter(i => i.coube);
  function selecionarGrupo(sel, grupo, somar) {
    const ids = queCabem(grupo).filter(i => i.visivel).map(i => i.id);
    return somar ? sel.concat(ids.filter(id => !sel.includes(id))) : ids;
  }
  const visibilidadeDoGrupo = grupo => ({ ids: queCabem(grupo).map(i => i.id), ligar: !queCabem(grupo).some(i => i.visivel) });

  const mm = n => Math.round(Number(n));
  function resumoMedidas(cena) {
    const c = cena || {};
    if (c.importado) return `Teto ${mm(c.importado.medidas.teto)} × L ${mm(c.importado.medidas.largura)}`;
    if (c.divisoria) return `Teto ${mm(c.divisoria.medidas.peDireito)} × L ${mm(c.divisoria.medidas.largura)}`;
    return c.vao ? `Vão A ${mm(c.vao.altura)} × L ${mm(c.vao.largura)}` : '';
  }

  // ----- peças de tela (el e botao vêm da apresentação) -----
  const ligado = (b, atributo, v) => { b.classList.toggle('ativo', v); b.setAttribute(atributo, String(v)); };

  function secao({ el, botao }, titulo, filhos, abertaNoInicio) {
    const seta = el('span', { classe: 'ap3d-seta', attrs: { 'aria-hidden': 'true' } });
    const resumo = el('span', { classe: 'ap3d-resumo' });
    const corpo = el('div', { classe: 'ap3d-secao-corpo' }, filhos);
    const topo = botao('', () => mudar(corpo.hidden), 'ap3d-secao-topo');
    topo.append(seta, el('span', { classe: 'ap3d-titulo', texto: titulo }), resumo);
    function mudar(abrir) { corpo.hidden = !abrir; topo.setAttribute('aria-expanded', String(abrir)); seta.textContent = abrir ? '▾' : '▸'; }
    mudar(!!abertaNoInicio);
    return { raiz: el('section', { classe: 'ap3d-secao' }, [topo, corpo]), resumo: t => { resumo.textContent = t || ''; }, aberta: () => !corpo.hidden };
  }

  function abas({ el, botao }, itens) {
    let atual = itens[0].id;
    const botoes = itens.map(i => { const b = botao(i.rotulo, () => escolher(i.id), 'ap3d-aba'); b.setAttribute('role', 'tab'); return b; });
    itens.forEach(i => i.painel.setAttribute('role', 'tabpanel'));
    function escolher(id) {
      const n = itens.findIndex(i => i.id === id);
      if (n < 0 || botoes[n].disabled) return;
      atual = id;
      itens.forEach((i, k) => { i.painel.hidden = k !== n; ligado(botoes[k], 'aria-selected', k === n); });
    }
    function ligar(id, ligada) {
      botoes[itens.findIndex(i => i.id === id)].disabled = !ligada;
      if (!ligada && atual === id) escolher(itens[0].id);
    }
    escolher(atual);
    const lista = el('div', { classe: 'ap3d-abas', attrs: { role: 'tablist' } }, botoes);
    return { raiz: el('div', { classe: 'ap3d-abas-bloco' }, [lista].concat(itens.map(i => i.painel))), escolher, ligar, atual: () => atual };
  }

  function arvore({ el, botao, aoSelecionar, aoVisivel }) {
    const busca = el('input', { classe: 'ap3d-busca', attrs: { type: 'search', placeholder: 'Buscar objeto…', 'aria-label': 'Buscar objeto' } });
    const lista = el('div', { classe: 'ap3d-moveis' });
    const vazio = el('p', { classe: 'ap3d-vazio', texto: 'Nenhum objeto com esse nome.' });
    vazio.hidden = true;
    const fechados = new Set(); // grupos que a pessoa fechou
    let grupos = [], montados = new Map(), linhas = new Map(), chaveAtual = '', marcados = [];

    const grupoDe = id => grupos.find(g => g.id === id);
    const somar = e => !!(e && (e.ctrlKey || e.metaKey));
    function olho(aoClicar) { return botao('', aoClicar, 'ap3d-olho'); }
    function pintarOlho(b, nome, aceso, podeMudar) {
      ligado(b, 'aria-pressed', aceso);
      b.setAttribute('aria-label', `${aceso ? 'Esconder' : 'Mostrar'} ${nome}`);
      b.disabled = !podeMudar;
    }
    function abrirGrupo(id, aberto) {
      const g = montados.get(id);
      if (!g) return;
      if (aberto) fechados.delete(id); else fechados.add(id);
      g.corpo.hidden = !aberto;
      g.seta.textContent = aberto ? '▾' : '▸';
      g.seta.setAttribute('aria-expanded', String(aberto));
    }
    function desenhar() {
      montados = new Map(); linhas = new Map();
      const visiveis = filtrar(grupos, busca.value);
      lista.replaceChildren(...visiveis.map(g => {
        const seta = botao('', () => abrirGrupo(g.id, corpo.hidden), 'ap3d-seta');
        seta.setAttribute('aria-label', `Abrir ou fechar ${g.rotulo}`);
        const nome = botao(g.rotulo, e => aoSelecionar(sel => selecionarGrupo(sel, grupoDe(g.id), somar(e))), 'ap3d-grupo-nome');
        const olhoGrupo = olho(() => { const v = visibilidadeDoGrupo(grupoDe(g.id)); if (v.ids.length) aoVisivel(v.ids, v.ligar); });
        const corpo = el('div', { classe: 'ap3d-itens' }, g.itens.map(i => {
          const texto = botao(i.nome, e => aoSelecionar(sel => selecionarNome(sel, i.id, somar(e))), 'ap3d-nome');
          const aceso = olho(() => { const atual = grupoDe(g.id).itens.find(x => x.id === i.id); aoVisivel([i.id], !atual.visivel); });
          const linha = el('div', { classe: 'ap3d-obj' }, [texto, aceso]);
          linhas.set(i.id, { linha, texto, olho: aceso, grupo: g.id });
          return linha;
        }));
        montados.set(g.id, { corpo, seta, olho: olhoGrupo });
        const bloco = el('div', { classe: 'ap3d-grupo' }, [el('div', { classe: 'ap3d-cabeca' }, [seta, nome, olhoGrupo]), corpo]);
        abrirGrupo(g.id, !!chave(busca.value) || !fechados.has(g.id));
        return bloco;
      }));
      vazio.hidden = !!visiveis.length || !grupos.length;
      atualizar();
      marcar();
    }
    function atualizar() {
      grupos.forEach(g => {
        const m = montados.get(g.id);
        if (m) { const v = visibilidadeDoGrupo(g); pintarOlho(m.olho, g.rotulo, !v.ligar, !!v.ids.length); }
        g.itens.forEach(i => {
          const l = linhas.get(i.id);
          if (!l) return;
          l.texto.textContent = i.coube ? i.nome : `${i.nome} (não coube)`;
          l.linha.classList.toggle('escondido', !i.visivel);
          pintarOlho(l.olho, i.nome, i.visivel, i.coube);
        });
      });
    }
    function marcar() {
      linhas.forEach(({ linha }, id) => {
        const sim = marcados.includes(id);
        linha.classList.toggle('selecionado', sim);
        if (sim) linha.setAttribute('aria-current', 'true'); else linha.removeAttribute('aria-current');
      });
    }
    function mostrar(moveis, nomes) {
      grupos = agrupar(moveis, nomes);
      const nova = JSON.stringify(grupos.map(g => [g.id, g.itens.map(i => [i.id, i.nome])]));
      if (nova === chaveAtual) { atualizar(); return; }
      chaveAtual = nova;
      desenhar();
    }
    // quando entra um selecionado novo: aoMostrar abre a aba (antes de rolar: escondida não rola) e devolve true
    function destacar(sel, aoMostrar) {
      const novos = sel.filter(id => !marcados.includes(id));
      marcados = sel.slice();
      if (novos.length) {
        if (aoMostrar) aoMostrar();
        if (novos.some(id => !linhas.has(id))) { busca.value = ''; desenhar(); } // a busca escondia a linha
      }
      marcar();
      novos.forEach(id => {
        const l = linhas.get(id);
        if (!l) return;
        abrirGrupo(l.grupo, true);
        if (l.linha.scrollIntoView) l.linha.scrollIntoView({ block: 'nearest' });
      });
      return novos.length > 0;
    }
    busca.addEventListener('input', desenhar);
    return { raiz: el('div', { classe: 'ap3d-arvore' }, [busca, lista, vazio]), lista, mostrar, destacar };
  }

  return { GRUPOS, agrupar, filtrar, selecionarNome, selecionarGrupo, visibilidadeDoGrupo, resumoMedidas, secao, abas, arvore };
});
