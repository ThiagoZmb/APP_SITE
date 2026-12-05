// ==========================================================================
// Montador de móveis: a camada em tela inteira de orcamentos.html (peças, quadro 3D, propriedades) e a lista de
// frentes no formulário. As contas são as de calculo/movel*.js; o preço continua só no formulário. Nada vai ao
// banco: o móvel em montagem é um rascunho neste navegador. Textos na tela só por textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode
    ? fabrica(require('./calculo/movel.js'), require('./calculo/movel_frentes.js'), require('./montador_envio.js'), require('./montador3d.js'), require('./montador_paineis.js'), require('./montador_biblioteca.js'), raiz)
    : fabrica(raiz.Movel, raiz.MovelFrentes, raiz.MontadorEnvio, raiz.Montador3D, raiz.MontadorPaineis, raiz.MontadorBiblioteca, raiz);
  if (noNode) module.exports = lib;
  else raiz.MontadorTela = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes, Envio, Cena, Paineis, Biblioteca, raiz) {
  'use strict';

  const CHAVE = 'montador_movel_rascunho';
  const FRENTES = ['Porta de giro', 'Porta basculante', 'Frente de gaveta'];
  const copia = o => JSON.parse(JSON.stringify(o));

  function ligar({ doc, armazem, deps }) {
    const no = id => doc.getElementById(id);
    const temWebgl = deps.webgl || (() => !!(raiz.Desenho3D && raiz.Desenho3D.webglDisponivel()));
    const confirmar = deps.confirmar || (t => raiz.confirm(t));
    const depois = deps.depois || (f => raiz.setTimeout(f, 0));
    let hist = null, sel = null, painel = null, cena = null, abertas = false, verCotas = true, vista = 'frente';
    let previa = null, baseArraste = null, borda = null, guias = [];
    // armada: botão Copiar esperando o arraste ({ id, todas }); copiando/destaque: o arraste de cópia em curso
    let armada = null, copiando = null, copias = null, destaque = null;
    const ARRASTE_PARA_COPIAR = 'Arraste a peça para copiar.';
    // estado dos botões de vista
    const marcarVista = () => {
      for (const [id, ligado] of [['mv-frente', vista === 'frente'], ['mv-girar', vista === 'livre'], ['mv-abrir-frentes', abertas], ['mv-cotas', verCotas]]) no(id).setAttribute('aria-pressed', String(ligado));
    };
    // "Adicionar as restantes" (deps.lote, do orcamentos.html): a pergunta e o resumo usam as janelas de sempre
    const envio = Envio.ligar({ doc, deps: { aplicar: async (g, memoria) => { fechar(); await deps.aplicar(g, memoria); },
      lote: deps.lote, confirmar, avisar: deps.avisar || (t => raiz.alert(t)), depois } });

    const atual = () => previa || (hist && hist.atual());
    const aviso = t => { no('mv-msg').textContent = t || ''; };

    function salvar() {
      if (!hist) return;
      try { armazem.setItem(CHAVE, Movel.serializar(hist.atual(), envio.feitos())); } catch (_) { /* sem armazenamento */ }
    }
    // peça que se copia arrastando: as do móvel, menos o fundo (que não se arrasta)
    function copiavel(id) {
      const p = Number.isInteger(id) && hist && hist.atual().pecas.find(q => q.id === id);
      return !!cena && !!p && p.tipo !== 'fundo' ? { todas: p.tipo === 'prateleira' } : null;
    }
    function desarmar() {
      if (!armada) return;
      armada = null;
      if (no('mv-msg').textContent === ARRASTE_PARA_COPIAR) aviso('');
    }
    function armar(todas) {
      const pode = copiavel(sel);
      if (!pode || (todas && !pode.todas)) return;
      if (armada && armada.id === sel && armada.todas === todas) { desarmar(); return atualizar(); }
      armada = { id: sel, todas };
      if (vista !== 'frente') verDe('frente');
      aviso(ARRASTE_PARA_COPIAR);
      atualizar();
    }
    // barrinha com Duplicar/Copiar/Apagar junto da peça escolhida (a posição vem da cena a cada desenho)
    function barrinha(ancora) {
      const b = no('mv-acoes-peca');
      b.hidden = !ancora || sel === null || !!previa || !!borda;
      if (b.hidden) return;
      no('mv-duplicar').hidden = typeof sel === 'string';
      const pode = copiavel(sel);
      no('mv-copiar').hidden = !pode;
      no('mv-copiar-todas').hidden = !(pode && pode.todas);
      no('mv-copiar').setAttribute('aria-pressed', String(!!armada && !armada.todas));
      no('mv-copiar-todas').setAttribute('aria-pressed', String(!!armada && armada.todas));
      // não deixa metade da barrinha para fora do desenho
      const largura = no('mv-quadro').getBoundingClientRect().width, meia = (b.offsetWidth || 200) / 2 + 4;
      b.style.left = Math.round(largura > 2 * meia ? Math.min(largura - meia, Math.max(meia, ancora.x)) : ancora.x) + 'px';
      // fica acima da cota da peça, sem entrar embaixo dos botões de vista
      b.style.top = Math.round(Math.max(ancora.y, alturaDaVista() + 98)) + 'px';
    }
    function commit(movel) {
      if (JSON.stringify(movel) !== JSON.stringify(hist.atual())) hist.aplicar(movel);
      if (sel !== null && !existe(movel, sel)) sel = null;
      atualizar();
      salvar();
    }
    // peça ou frente (número), rodapé ou lado do tamponamento ('tamp-<lado>')
    function existe(movel, id) {
      if (id === 'rodape') return !!movel.rodape;
      const lado = Paineis.ladoTamponado(id);
      if (lado) return !!(movel.tamponado[lado] && movel.tamponado[lado].ligado);
      return movel.pecas.some(p => p.id === id) || movel.frentes.some(f => f.id === id);
    }
    // resultado de uma edição: aplica ou mostra o motivo e repõe o valor anterior
    function tentar(r) {
      if (r.ok) { aviso(''); commit(r.movel); }
      else { aviso(r.erro); depois(paineis); }
    }
    const mudar = fn => { const m = copia(hist.atual()); fn(m); return { ok: true, movel: m }; };

    // ---------- cartão ----------
    const modoDoCartao = () => sel !== null ? 'peca' : painel;
    const selecionar = id => {
      const outra = id !== sel;
      sel = id; painel = null; atualizar();
      if (outra) no('mv-cartao-corpo').scrollTop = 0;
    };
    // enquanto se arrasta no desenho o cartão sai da frente (o enquadramento está parado)
    const cartaoNaFrente = sim => { no('mv-cartao').style.visibility = sim ? '' : 'hidden'; };
    const mostrarPainel = qual => { painel = modoDoCartao() === qual ? null : qual; sel = null; atualizar(); };
    const fecharCartao = () => { sel = null; painel = null; atualizar(); };
    const cartao = Paineis.ligar({ doc, ctx: {
      movel: () => hist.atual(), sel: () => sel, selecionar, commit, tentar,
      apagar: () => apagar(),
      duplicar: () => duplicar(),
      copiavel, copiar: armar,
      armada: () => armada
    } });

    function paineis() {
      if (!hist) return;
      const foco = doc.activeElement && doc.activeElement.id;
      cartao.desenhar(modoDoCartao());
      if (foco && /^mvc-/.test(foco)) { const n = doc.getElementById(foco); if (n && n.focus) n.focus(); }
    }

    // diz à cena quanto do palco o cartão, os botões e o resumo cobrem, para o móvel não ficar escondido
    function areaLivre() {
      if (!cena.livre) return;
      const medida = id => no(id).getBoundingClientRect();
      const quadro = medida('mv-quadro'), vistaH = alturaDaVista(), resumo = no('mv-resumo').hidden ? 0 : medida('mv-resumo').height;
      // em cima: os botões de vista e, no computador, lugar para a barrinha da peça
      const cima = vistaH ? vistaH + (quadro.width < 700 ? 16 : 62) : 0;
      cena.livre(Cena.ocupado(quadro, no('mv-cartao').hidden ? null : medida('mv-cartao'), { cima, baixo: resumo ? resumo + 10 : 0 }));
    }
    const alturaDaVista = () => no('mv-vista').hidden ? 0 : no('mv-vista').getBoundingClientRect().height || 0;
    function desenhar() {
      if (!cena || !hist) return;
      const m = atual(), frente = m.frentes.some(f => f.id === sel) ? sel : null;
      areaLivre();
      cena.desenhar(Cena.caixasDaCena(m, { abertas, selecionado: destaque === null ? sel : destaque }), verCotas ? Cena.cotas(m) : [], guias, frente, Frentes.medir(m));
    }

    function pendentes() {
      if (!hist) return envio.definir([]);
      const medidas = Frentes.medir(hist.atual());
      envio.definir(Frentes.agrupar(medidas), medidas.filter(f => f.erro).length);
    }

    function atualizar() {
      no('mv-inicio').hidden = !!hist;
      no('mv-corpo').hidden = !hist;
      no('mv-barra-acoes').hidden = !hist;
      const m = hist && hist.atual();
      no('mv-titulo-medidas').textContent = m ? `A ${m.altura} × L ${m.largura} × P ${m.profundidade}` : '';
      if (armada && armada.id !== sel) desarmar();
      if (sel === null) no('mv-acoes-peca').hidden = true;
      no('mv-desfazer').disabled = !(hist && hist.podeDesfazer());
      // sem móvel (primeira vez ou "Novo móvel") a lista não é mexida: as marcas de "feito" são do móvel
      if (hist) pendentes();
      if (no('mv-camada').hidden || !hist) return;
      paineis();
      desenhar();
    }

    // ---------- peças ----------
    function inserir(tipo, ponto) {
      if (!hist) return;
      const m = hist.atual(), c = Movel.caixaDe(m);
      const p = ponto || { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 };
      if (tipo === 'rodape') { sel = 'rodape'; painel = null; return tentar(mudar(n => { n.rodape = n.rodape || { altura: 100, recuo: 50 }; })); }
      if (Paineis.NOME_FRENTE[tipo]) {
        const r = Frentes.adicionar(m, tipo, p.x, p.y);
        if (r.ok) { sel = r.id; painel = null; }
        return tentar(r);
      }
      let r = Movel.inserir(m, tipo, p.x, p.y);
      // um clique repetido não pode esconder a peça nova atrás da anterior
      const repetida = n => {
        const nova = n.movel.pecas.find(q => q.id === n.id);
        return n.movel.pecas.some(q => q.id !== n.id && q.tipo === nova.tipo && q.pos.de === nova.pos.de && q.pos.mm === nova.pos.mm);
      };
      const internas = ['prateleira', 'divisoria', 'divisaoH', 'divisaoV'];
      for (let i = 1; !ponto && internas.includes(tipo) && i <= 8 && r.ok && repetida(r); i++) {
        const emPe = Movel.eixoDe(tipo) === 'x';
        r = Movel.inserir(m, tipo, p.x + (emPe ? i * 100 : 0), p.y + (emPe ? 0 : i * 100));
      }
      if (r.ok) { sel = r.id; painel = null; }
      tentar(r);
    }
    function duplicar() {
      if (!hist || sel === null || typeof sel === 'string') return;
      const r = Movel.duplicar(hist.atual(), sel);
      sel = r.id;
      commit(r.movel);
    }
    function apagar() {
      if (!hist || sel === null) return;
      const id = sel, lado = Paineis.ladoTamponado(id);
      const semLado = () => { const m = mudar(n => { n.tamponado[lado].ligado = false; }).movel; return Movel.redimensionar(m, m); };
      const r = id === 'rodape' ? mudar(m => { m.rodape = null; })
        : lado ? semLado()
        : { ok: true, movel: Movel.apagar(hist.atual(), id) };
      if (r.ok) sel = null;
      tentar(r);
    }
    function desfazer() {
      desarmar();
      if (!hist || !hist.podeDesfazer()) return atualizar();
      hist.desfazer(); sel = null; aviso('');
      atualizar(); salvar();
    }

    function soltar(tipo, clientX, clientY) {
      const r = no('mv-quadro').getBoundingClientRect();
      const dentro = q => clientX >= q.left && clientX <= q.right && clientY >= q.top && clientY <= q.bottom;
      if (!dentro(r)) return;
      if (['mv-cartao', 'mv-resumo', 'mv-vista'].some(id => !no(id).hidden && no(id).getBoundingClientRect().width > 0 && dentro(no(id).getBoundingClientRect()))) return aviso('Solte a peça numa área livre do desenho.');
      const p = cena && cena.ponto(clientX, clientY);
      if (p) inserir(tipo, p); else aviso('Para soltar no desenho, volte à vista de frente.');
    }

    // ---------- arraste no desenho ----------
    function alvoDaBorda(m, b) {
      const eixo = b.lado === 'esq' || b.lado === 'dir' ? 'x' : 'y', outro = eixo === 'x' ? 'y' : 'x';
      const r = Movel.resolver(m);
      let melhor = null;
      for (const q of r.blocos) {
        const p = m.pecas.find(x => x.id === q.id);
        if (!p || Movel.eixoDe(p.tipo) !== eixo || b[outro] < q[outro + '0'] - 60 || b[outro] > q[outro + '1'] + 60) continue;
        const d = Math.max(q[eixo + '0'] - b[eixo], b[eixo] - q[eixo + '1'], 0);
        if (d <= 60 && (!melhor || d < melhor.d)) melhor = { d, id: p.id };
      }
      if (melhor) return melhor.id;
      const baixo = b.lado === 'esq' || b.lado === 'baixo';
      return (baixo ? b[eixo] <= r.caixa[eixo + '0'] + 60 : b[eixo] >= r.caixa[eixo + '1'] - 60) ? 'caixa' : null;
    }
    function limparArraste() { previa = null; baseArraste = null; borda = null; guias = []; copiando = null; copias = null; destaque = null; }
    const avisosDaCena = {
      aoSelecionar(id) { selecionar(id); },
      // modoTeclado: 'uma' | 'todas' | null (a cena fixa no começo do arraste)
      aoArrastar(id, x, y, semIma, modoTeclado) {
        if (!baseArraste) {
          baseArraste = hist.atual();
          const botao = armada && armada.id === id ? (armada.todas ? 'todas' : 'uma') : null;
          copiando = copiavel(id) ? modoTeclado || botao : null;
        }
        const tolerancia = 10 * (cena.mmPorPx() || 2);
        const r = copiando ? Movel.copiarArrastando(baseArraste, id, copiando === 'todas', x, y, tolerancia, semIma)
          : Movel.mover(baseArraste, id, x, y, tolerancia, semIma);
        previa = r.movel; guias = r.guias;
        // copiando: o laranja acompanha a cópia (null = nada criado aqui, fica na original)
        copias = copiando ? r.ids : null;
        destaque = copiando && r.ids.length ? (r.id === null ? r.ids[0] : r.id) : null;
        cartaoNaFrente(false);
        desenhar();
      },
      aoArrastarBorda(id, lado, x, y) {
        borda = { id, lado, x, y };
        const eixo = lado === 'esq' || lado === 'dir' ? 'x' : 'y';
        guias = [{ eixo, mm: borda[eixo] }];
        cartaoNaFrente(false);
        desenhar();
      },
      aoSoltar() {
        const movida = previa, b = borda, feitas = copias, nova = destaque;
        limparArraste();
        cartaoNaFrente(true);
        if (feitas) {
          desarmar();
          if (!feitas.length) { aviso('A cópia ficaria em cima de outra peça.'); return atualizar(); }
          sel = nova; painel = null; aviso('');
        }
        if (movida) return commit(movida);
        if (b) {
          const ref = alvoDaBorda(hist.atual(), b);
          if (ref === null) { aviso('Solte a alça sobre uma peça ou na borda do móvel.'); return atualizar(); }
          aviso('');
          commit(Movel.prender(hist.atual(), b.id, b.lado, ref));
        }
      },
      aoRender(ancora) { barrinha(ancora); },
      aoErro(t) { aviso(t); }
    };

    // ---------- camada ----------
    function abrir() {
      no('mv-camada').hidden = false;
      if (doc.body) doc.body.style.overflow = 'hidden';
      aviso(''); no('mv-erro').textContent = '';
      if (!cena) {
        if (temWebgl()) {
          no('mv-quadro').replaceChildren();
          cena = (deps.criarCena || Cena.criar)(no('mv-quadro'), avisosDaCena);
          cena.vista(vista);
        } else {
          no('mv-vista').hidden = true;
          const p = doc.createElement('p');
          p.className = 'mv-aviso';
          p.textContent = 'Este navegador não tem WebGL: o desenho 3D não está disponível. As peças, as propriedades e a lista continuam funcionando.';
          no('mv-quadro').replaceChildren(p);
        }
      }
      atualizar();
    }
    function fechar() {
      no('mv-camada').hidden = true;
      if (doc.body) doc.body.style.overflow = '';
      if (cena) { cena.destruir(); cena = null; }
      desarmar();
      limparArraste();
      cartaoNaFrente(true);
    }

    no('mv-abrir').addEventListener('click', abrir);
    no('mv-fechar').addEventListener('click', fechar);
    no('mv-criar').addEventListener('click', () => {
      const r = Movel.novo({ altura: no('mv-altura').value, largura: no('mv-largura').value, profundidade: no('mv-profundidade').value, modelo: no('mv-modelo').value || 'caixote' });
      no('mv-erro').textContent = r.ok ? '' : r.erro;
      if (!r.ok) return;
      hist = Movel.historico(r.movel); sel = null; painel = null;
      envio.restaurarFeitos([]);
      atualizar(); salvar();
      if (cena && cena.zoom) cena.zoom(0);
    });
    no('mv-novo').addEventListener('click', () => {
      if (!confirmar('Começar um móvel novo? O móvel em montagem será descartado quando você criar o outro.')) return;
      hist = null; sel = null; painel = null; aviso('');
      atualizar();
    });
    const verDe = nome => {
      vista = nome;
      // na vista girada não se arrasta peça
      if (vista !== 'frente' && armada) { desarmar(); paineis(); }
      if (cena) cena.vista(vista);
      marcarVista(); desenhar();
    };
    no('mv-frente').addEventListener('click', () => verDe('frente'));
    no('mv-girar').addEventListener('click', () => verDe('livre'));
    no('mv-abrir-frentes').addEventListener('click', () => { abertas = !abertas; no('mv-abrir-frentes').textContent = abertas ? 'Fechar frentes' : 'Abrir frentes'; marcarVista(); desenhar(); });
    no('mv-cotas').addEventListener('click', () => { verCotas = !verCotas; marcarVista(); desenhar(); });
    for (const [id, passo] of [['mv-menos', -1], ['mv-ajustar', 0], ['mv-mais', 1]]) no(id).addEventListener('click', () => { if (cena && cena.zoom) cena.zoom(passo); });
    no('mv-duplicar').addEventListener('click', duplicar);
    no('mv-copiar').addEventListener('click', () => armar(false));
    no('mv-copiar-todas').addEventListener('click', () => armar(true));
    no('mv-apagar').addEventListener('click', apagar);
    const MODELOS = ['caixote', 'tamponado', 'vazio'];
    for (const nome of MODELOS) {
      no('mv-modelo-' + nome).addEventListener('click', () => {
        no('mv-modelo').value = nome;
        MODELOS.forEach(n => no('mv-modelo-' + n).setAttribute('aria-pressed', String(n === nome)));
      });
    }
    // a janela mudou de tamanho: o cartão cobre outra fração do palco
    if (raiz.addEventListener) raiz.addEventListener('resize', () => { if (!no('mv-camada').hidden) desenhar(); });
    no('mv-desfazer').addEventListener('click', desfazer);
    no('mv-ver-movel').addEventListener('click', () => mostrarPainel('movel'));
    no('mv-ver-pecas').addEventListener('click', () => mostrarPainel('lista'));
    no('mv-cartao-fechar').addEventListener('click', fecharCartao);
    no('mv-levar').addEventListener('click', () => { fechar(); const l = no('mv-pendentes'); if (l.scrollIntoView) l.scrollIntoView({ block: 'center' }); });
    if (doc.addEventListener) doc.addEventListener('keydown', e => {
      if (no('mv-camada').hidden) return;
      const digitando = /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');
      if (e.key === 'Escape') { if (armada) { desarmar(); atualizar(); } else if (modoDoCartao()) fecharCartao(); else fechar(); }
      else if (!digitando && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); apagar(); }
      else if (!digitando && (e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'z') { e.preventDefault(); desfazer(); }
    });

    // rascunho: a lista de frentes volta ao formulário mesmo antes de abrir a camada
    no('mv-camada').hidden = true;
    let guardado = null;
    try { guardado = Movel.restaurar(armazem.getItem(CHAVE)); } catch (_) { guardado = null; }
    if (guardado) { hist = Movel.historico(guardado.movel); envio.restaurarFeitos(guardado.feitos); }
    Biblioteca.ligar({ doc, deps: { inserir: tipo => inserir(tipo), soltar } });
    atualizar();

    return {
      mostrar(frente) { no('mv-formulario').hidden = !FRENTES.includes(frente); },
      itemAdicionado(item) { envio.itemAdicionado(item); salvar(); }
    };
  }

  return { ligar, CHAVE };
});
