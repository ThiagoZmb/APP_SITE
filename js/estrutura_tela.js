// ==========================================================================
// Estrutura de alumínio e vidro: a camada em tela inteira (#es-camada) de orcamentos.html. Mesmo molde do montador de
// móveis (js/montador_tela.js): começo, faixa de peças, quadro 3D (Montador3D), menu da peça, painel lateral, Desfazer,
// rascunho neste navegador e biblioteca (montador_salvos.js, tipo 'estrutura'). As contas são as de calculo/estrutura*.js.
// Sem dinheiro nesta etapa: a camada não manda nada ao formulário do orçamento. Textos na tela só por textContent.
// Medidas sempre Altura × Largura × Profundidade.
//
// ligar({ doc, armazem, deps }) -> { abrir(), comecar(), fechar(), ativa() }
//   deps = { catalogo (EstruturaCatalogo.criar), biblioteca ({ enviar }), secaoDe(produto), voltarAoMdf(),
//            carregarSecoes? (biblioteca de seções dos perfis; falhar não trava a camada), criarCena?, webgl?, menu?, confirmar?, estreito? }
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode
    ? fabrica(require('../calculo/estrutura.js'), require('../calculo/estrutura_pecas.js'), require('../calculo/estrutura_materiais.js'),
      require('../calculo/estrutura_salva.js'), require('./estrutura3d.js'), require('./montador3d.js'), require('./estrutura_menu.js'),
      require('./estrutura_paineis.js'), require('./montador_biblioteca.js'), require('./montador_salvos.js'), require('./montador_menu.js'),
      require('../calculo/movel.js'), raiz)
    : fabrica(raiz.Estrutura, raiz.EstruturaPecas, raiz.EstruturaMateriais, raiz.EstruturaSalva, raiz.Estrutura3D, raiz.Montador3D,
      raiz.EstruturaMenu, raiz.EstruturaPaineis, raiz.MontadorBiblioteca, raiz.MontadorSalvos, raiz.MontadorMenu, raiz.Movel, raiz);
  if (noNode) module.exports = lib;
  else raiz.EstruturaTela = lib;
})(typeof self !== 'undefined' ? self : this, function (Estrutura, Pecas, Materiais, Salva, Cena3D, Cena, Menu, Paineis, Biblioteca, Salvos, MenuTela, Movel, raiz) {
  'use strict';

  const CHAVE = 'montador_estrutura_rascunho', CHAVE_TIPO = 'montador_tipo_ativo';
  // faixa de peças (MontadorBiblioteca com prefixo 'es')
  const CATALOGO_PECAS = {
    GRUPOS: [['Barras', ['barraX', 'barraY', 'barraZ']], ['Vidros', ['vidroXY', 'vidroYZ', 'vidroXZ']], ['Iluminação e acessórios', ['led', 'acessorio']]],
    NOMES: { barraX: 'Barra deitada (largura)', barraY: 'Barra em pé (altura)', barraZ: 'Barra de profundidade', vidroXY: 'Vidro de frente',
      vidroYZ: 'Vidro lateral', vidroXZ: 'Vidro deitado (tampo ou prateleira)', led: 'Fita de LED', acessorio: 'Acessório' }
  };
  const EIXO_DA_PECA = { barraX: 'x', barraY: 'y', barraZ: 'z' };
  const PLANO_DA_PECA = { vidroXY: 'xy', vidroYZ: 'yz', vidroXZ: 'xz' };
  // ids da camada (a Tarefa 16 cria todos em orcamentos.html)
  const IDS = ['es-camada', 'es-fechar', 'es-inicio', 'es-altura', 'es-largura', 'es-profundidade', 'es-partida-caixa', 'es-partida-vazio',
    'es-perfil', 'es-acabamento', 'es-secao', 'es-secao-altura', 'es-secao-largura', 'es-criar',
    'es-biblioteca-inicio', 'es-mdf', 'es-erro', 'es-corpo', 'es-barra-acoes', 'es-titulo-medidas', 'es-desfazer', 'es-novo', 'es-ir-mdf', 'es-salvar',
    'es-biblioteca-abrir', 'es-grupos', 'es-pecas', 'es-pesquisa', 'es-pesquisa-vazio', 'es-quadro', 'es-vista', 'es-frente', 'es-girar',
    'es-cotas', 'es-menos', 'es-mais', 'es-f-selecionar', 'es-f-mover', 'es-f-copiar', 'es-f-orbita', 'es-f-mao', 'es-f-enquadrar',
    'es-msg', 'es-pendencias', 'es-cartao', 'es-ver-peca', 'es-ver-lista', 'es-ver-estrutura', 'es-ver-materiais',
    'es-painel-titulo', 'es-painel', 'es-salvos'];
  // a caixa de barras nasce sempre com as pontas em 90°
  const LIGACAO_INICIAL = '90';
  const MSG_CATALOGO = 'Não foi possível carregar os produtos do cadastro.';
  const SEM_WEBGL = 'Este navegador não tem WebGL: o desenho 3D não está disponível. As peças, as propriedades e a lista continuam funcionando.';
  const ARRASTE_PARA_COPIAR = 'Arraste a barra para copiar.';
  const SEM_BARRA_LED = 'Escolha uma barra para a fita de LED.';
  // por onde a barra anda na vista de frente (o mesmo de calculo/estrutura.js): repetir o clique desloca por aí
  const ANDA = { x: 'y', y: 'x', z: 'x' };
  const NOME_TIPO = { barra: 'Barra', vidro: 'Vidro', led: 'LED', acessorio: 'Acessório' };
  const copia = o => JSON.parse(JSON.stringify(o));
  // biblioteca: o módulo da estrutura no formato que MontadorSalvos espera
  const MODULO_SALVOS = { ...Salva, validar: Salva.validarEstrutura, chave: 'estrutura',
    restaurar: d => { const l = Estrutura.restaurar(Estrutura.serializar(d)); return l ? l.estrutura : null; } };

  // PURO: avisos das pontas em 45° sem barra encontrando (Estrutura3D.caixasDaCena não os devolve)
  function avisos45(est, secaoDe) {
    const r = Estrutura.resolver(est, secaoDe), saida = [];
    for (const rb of r.barras) {
      if (rb.ini !== '45' && rb.fim !== '45') continue;
      for (const a of Cena3D.pontasDaBarra(est, r, rb.id, secaoDe).avisos) if (!saida.includes(a)) saida.push(a);
    }
    return saida;
  }
  // PURO: perfis com medida digitada que a biblioteca de seções desenha com outra Altura × Largura
  // (secaoDaBarra prefere a biblioteca: cortes e vidros mudam sem que ninguém mexa na estrutura)
  const mm = v => String(v).replace('.', ',');
  function secoesTrocadas(est, secaoDe) {
    const saida = [], vistos = new Set(), digitadas = (est && est.secoesDigitadas) || {};
    for (const b of (est && est.barras) || []) {
      if (vistos.has(b.produto)) continue;
      vistos.add(b.produto);
      const d = digitadas[b.produto], s = d ? secaoDe(b.produto) : null;
      if (!s || (Number(s.altura) === Number(d.altura) && Number(s.largura) === Number(d.largura))) continue;
      saida.push(`Perfil ${b.produto}: a medida digitada (${mm(d.altura)} × ${mm(d.largura)} mm) foi trocada pelo desenho da biblioteca (${mm(s.altura)} × ${mm(s.largura)} mm).`);
    }
    return saida;
  }
  // PURO: pendências e avisos que a camada mostra sempre (materiais + 45° + seção digitada trocada pela biblioteca)
  function pendencias(est, secaoDe) {
    const l = Materiais.listar(est, secaoDe);
    return [...l.pendencias, ...l.avisos, ...avisos45(est, secaoDe), ...secoesTrocadas(est, secaoDe)];
  }
  // PURO: apaga vidro, LED ou acessório (a barra é Estrutura.apagar)
  function apagarPeca(est, id) {
    if (Estrutura.bloqueada(est, id)) return { ok: false, erro: 'Peça bloqueada: desbloqueie antes de apagar.' };
    const m = copia(est);
    for (const k of ['vidros', 'leds', 'acessorios']) m[k] = (m[k] || []).filter(p => p.id !== id);
    return { ok: true, estrutura: m };
  }

  function ligar({ doc, armazem, deps }) {
    const no = id => doc.getElementById(id);
    const secaoDe = typeof deps.secaoDe === 'function' ? deps.secaoDe : () => null;
    const temWebgl = deps.webgl || (() => !!(raiz.Desenho3D && raiz.Desenho3D.webglDisponivel()));
    const confirmar = deps.confirmar || (t => raiz.confirm(t));
    const estreito = deps.estreito || (() => !!(raiz.matchMedia && raiz.matchMedia('(max-width: 899px)').matches));
    const menu = deps.menu || MenuTela.ligar({ doc, janela: raiz });
    let hist = null, sel = null, cena = null, noInicio = true, verCotas = true, vista = 'frente', modo = 'lista';
    let previa = null, baseArraste = null, guias = [], copiando = false, copiaEmCurso = null, arrastada = null, armada = null, menuDe = null;
    let cat = null, carregando = null;
    // começo: ponto de partida escolhido nos botões; o canto (45°/90°) é escolhido por ponta na montagem (menu da barra)
    let partida = 'caixa';
    // aviso do ajuste do rascunho ao contorno das barras: aparece na primeira vez que a camada abre
    let avisoAoAbrir = '';
    // estrutura (rascunho ou biblioteca) aberta antes de a biblioteca de seções carregar: o ajuste espera por ela
    let ajustePendente = false;

    const atual = () => previa || (hist && hist.atual());
    const aviso = t => { no('es-msg').textContent = t || ''; };
    const guardar = (k, v) => { try { armazem.setItem(k, v); } catch (_) { /* sem armazenamento */ } };
    const ler = k => { try { return armazem.getItem(k); } catch (_) { return null; } };
    const tipoDe = (est, id) => { const a = Paineis.acharPeca(est, id); return a ? a.tipo : null; };
    const haBloqueadas = () => !!(hist && (hist.atual().bloqueadas || []).length);

    // biblioteca de estruturas salvas (janela #es-salvos)
    const salvos = Salvos.ligar({ doc, armazem, prefixo: 'es', tipo: 'estrutura', modulo: MODULO_SALVOS,
      deps: { api: deps.biblioteca, confirmar, avisar: aviso, movel: () => hist && hist.atual(), carregar: est => carregarEstrutura(est) } });

    function salvar() {
      if (!hist) return;
      guardar(CHAVE, Estrutura.serializar(hist.atual()));
      salvos.persistir();
    }
    // estrutura aberta (biblioteca ou rascunho) vem ajustada ao contorno das barras; se o ajuste falhar, abre como veio
    function ajustado(est) {
      const a = Estrutura.ajustarAoContorno(est, secaoDe);
      const texto = a.ok && Movel && typeof Movel.textoDoAjuste === 'function' ? Movel.textoDoAjuste(a.mudou) : '';
      return a.ok ? { est: a.estrutura, texto } : { est, texto: '' };
    }
    // sem a biblioteca de seções lida, o perfil que só tem desenho nela fica sem medida: nada se ajusta (nem se grava)
    const secoesProntas = () => secoesLidas || typeof deps.carregarSecoes !== 'function';
    const comoVeio = est => ({ est, texto: '' });
    // a biblioteca de seções chegou: ajusta a estrutura que abriu antes dela (um passo no Desfazer se já houve edição)
    function ajustarPendente() {
      if (!ajustePendente || !hist) return;
      ajustePendente = false;
      const { est, texto } = ajustado(hist.atual());
      if (!texto) return;
      if (hist.podeDesfazer()) hist.aplicar(est); else hist = Estrutura.historico(est);
      salvar();
      if (no('es-camada').hidden) avisoAoAbrir = texto; else aviso(texto);
    }
    // estrutura vinda da biblioteca: um passo no Desfazer (sem estrutura em montagem, começa um histórico); devolve o aviso do ajuste
    function carregarEstrutura(lida) {
      const pronta = secoesProntas();
      const { est, texto } = pronta ? ajustado(lida) : comoVeio(lida);
      ajustePendente = !pronta;
      menu.fechar(); desarmar(); limparArraste();
      sel = null; modo = 'lista'; aviso(''); avisoAoAbrir = '';
      if (hist) hist.aplicar(est); else hist = Estrutura.historico(est);
      noInicio = false;
      atualizar(); salvar();
      if (cena && cena.zoom) cena.zoom(0);
      return texto;
    }
    function commit(est) {
      // bloqueio de peça que deixou de existir não fica para trás
      if (est.bloqueadas) {
        const ficam = est.bloqueadas.filter(i => tipoDe(est, i));
        if (ficam.length !== est.bloqueadas.length) {
          est = { ...est, bloqueadas: ficam };
          if (!ficam.length) delete est.bloqueadas;
        }
      }
      if (JSON.stringify(est) !== JSON.stringify(hist.atual())) hist.aplicar(est);
      if (sel !== null && !tipoDe(est, sel)) soltarSelecao();
      atualizar();
      salvar();
    }
    // resultado de uma edição ({ ok, estrutura } ou { ok: false, erro }): aplica ou mostra o motivo
    function tentar(r) {
      if (!hist) return;
      if (r && r.ok) { aviso(''); commit(r.estrutura); } else { aviso(r && r.erro); paineis(); }
    }

    // ---------- catálogo ----------
    function opcoes(s, lista, vazio) {
      s.replaceChildren();
      for (const [v, t] of (vazio ? [['', vazio]] : []).concat(lista.map(n => [n, n]))) {
        const o = doc.createElement('option');
        o.value = v; o.textContent = t;
        s.appendChild(o);
      }
    }
    let pedidoAcab = 0;
    function mudouPerfil() {
      const produto = no('es-perfil').value;
      no('es-secao').hidden = !produto || !!secaoDe(produto);
      const s = no('es-acabamento'), antes = s.value, vez = ++pedidoAcab;
      opcoes(s, antes ? [antes] : [], 'Sem acabamento');
      s.value = antes || '';
      if (!produto || !deps.catalogo || typeof deps.catalogo.acabamentos !== 'function') return;
      Promise.resolve().then(() => deps.catalogo.acabamentos(produto)).then(nomes => {
        if (vez !== pedidoAcab) return;
        const lista = Array.isArray(nomes) ? nomes : [], agora = s.value;
        opcoes(s, lista, 'Sem acabamento');
        s.value = lista.includes(agora) ? agora : '';
      }).catch(() => { /* fica só "Sem acabamento" */ });
    }
    function preencherInicio() {
      const s = no('es-perfil'), antes = s.value;
      const barras = ((cat && cat.barras) || []).map(b => b.produto);
      opcoes(s, barras);
      s.value = barras.includes(antes) ? antes : barras[0] || '';
      mudouPerfil();
    }
    // biblioteca de seções dos perfis (deps.carregarSecoes, a mesma da aba 3D): sem ela, ou se falhar, valem as seções digitadas.
    // Lida uma vez; se falhar, a próxima abertura tenta de novo.
    let secoesLidas = false, lendoSecoes = null;
    function carregarSecoes() {
      if (secoesLidas || typeof deps.carregarSecoes !== 'function') return Promise.resolve(false);
      if (!lendoSecoes) {
        lendoSecoes = Promise.resolve().then(() => deps.carregarSecoes()).then(ok => {
          lendoSecoes = null;
          secoesLidas = ok !== false;
          if (secoesLidas) ajustarPendente();
          return secoesLidas;
        }, () => { lendoSecoes = null; return false; });
      }
      return lendoSecoes;
    }
    const depoisDasSecoes = () => carregarSecoes().then(ok => { if (ok) { preencherInicio(); atualizar(); } });
    // catálogo: uma leitura por sessão, junto com as seções; se falhar, a próxima abertura tenta de novo
    function carregarCatalogo() {
      if (carregando) return;
      if (cat) { if (!secoesLidas) depoisDasSecoes(); return; }
      if (!deps.catalogo || typeof deps.catalogo.carregar !== 'function') { cat = {}; depoisDasSecoes(); return; }
      carregando = Promise.all([Promise.resolve().then(() => deps.catalogo.carregar()), carregarSecoes()]).then(([c]) => {
        cat = c && typeof c === 'object' ? c : {};
        carregando = null;
        preencherInicio();
        atualizar();
      }, () => {
        carregando = null;
        no('es-erro').textContent = MSG_CATALOGO;
      });
    }

    // ---------- seleção, menu e cópia ----------
    function soltarSelecao() { sel = null; if (modo === 'peca') modo = 'lista'; }
    function selecionar(id) {
      if (id === null || id === undefined) soltarSelecao();
      else { sel = id; modo = 'peca'; }
      atualizar();
    }
    const ehBarra = (est, id) => tipoDe(est, id) === 'barra';
    const copiavel = id => !!cena && !!hist && ehBarra(hist.atual(), id) && !Estrutura.bloqueada(hist.atual(), id);
    function desarmar() {
      if (!armada) return;
      armada = null;
      if (no('es-msg').textContent === ARRASTE_PARA_COPIAR) aviso('');
    }
    function armar() {
      if (!copiavel(sel)) return;
      if (armada && armada.id === sel) { desarmar(); return atualizar(); }
      armada = { id: sel };
      aviso(ARRASTE_PARA_COPIAR);
      atualizar();
    }
    function abrirMenu(x, y, id = sel) {
      const est = hist.atual();
      // a bloqueada não tem menu: quem pede por ela recebe o menu do vazio
      if (id !== null && Estrutura.bloqueada(est, id)) id = null;
      const achada = id === null ? null : Paineis.acharPeca(est, id);
      const alvo = achada ? id : null;
      const acoes = {
        girar: () => tentar(Estrutura.girar(hist.atual(), alvo, secaoDe)),
        virar: () => tentar(Estrutura.virar(hist.atual(), alvo, secaoDe)),
        trocarPerfil: () => { sel = alvo; modo = 'peca'; atualizar(); },
        mudarLigacao: (ponta, tipo) => tentar(Estrutura.mudarLigacao(hist.atual(), alvo, ponta, tipo, secaoDe)),
        duplicar, copiar: armar,
        bloquear: () => { aviso(''); commit(Estrutura.bloquear(hist.atual(), alvo, true)); },
        apagar,
        desbloquearTudo: () => { aviso(''); commit(Estrutura.desbloquearTudo(hist.atual())); }
      };
      const itens = Menu.itens({ id: alvo, tipo: achada && achada.tipo, armada, barra: achada && achada.tipo === 'barra' ? achada.peca : null,
        haBloqueadas: haBloqueadas(), acoes });
      if (!itens.length) return false;
      menuDe = sel;
      menu.abrir({ titulo: achada ? `${NOME_TIPO[achada.tipo]} nº ${alvo}` : 'Desenho', x, y, itens });
      return true;
    }
    function menuPeloTeclado() {
      const r = no('es-quadro').getBoundingClientRect();
      const p = (cena && cena.posicaoSelecionada && cena.posicaoSelecionada()) || { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      abrirMenu(p.x, p.y, sel);
    }

    // ---------- edição ----------
    function duplicar() {
      if (!hist || !ehBarra(hist.atual(), sel)) return;
      const r = Estrutura.duplicar(hist.atual(), sel, secaoDe);
      if (r.id !== null) sel = r.id;
      commit(r.estrutura);
    }
    function apagar() {
      if (!hist || sel === null) return;
      const est = hist.atual();
      const r = ehBarra(est, sel) ? Estrutura.apagar(est, sel, secaoDe) : apagarPeca(est, sel);
      if (r.ok) soltarSelecao();
      tentar(r);
    }
    function desfazer() {
      menu.fechar();
      desarmar();
      if (!hist || !hist.podeDesfazer()) return atualizar();
      hist.desfazer(); soltarSelecao(); aviso('');
      atualizar(); salvar();
    }
    // barra nova no ponto; um clique repetido não esconde a barra nova atrás da anterior
    function inserirBarra(est, eixo, p, repetir) {
      const mesma = r => {
        const rs = Estrutura.resolver(r.estrutura, secaoDe).barras, nova = rs.find(q => q.id === r.id);
        return !!nova && nova.x0 !== null && rs.some(q => q.id !== r.id && q.eixo === nova.eixo && ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'].every(k => q[k] === nova[k]));
      };
      let r = Estrutura.inserirBarra(est, eixo, p.x, p.y, secaoDe);
      for (let i = 1; repetir && r.ok && mesma(r) && i <= 8; i++) {
        const anda = ANDA[eixo];
        r = Estrutura.inserirBarra(est, eixo, p.x + (anda === 'x' ? i * 100 : 0), p.y + (anda === 'y' ? i * 100 : 0), secaoDe);
      }
      return r;
    }
    function inserir(tipo, ponto) {
      if (!hist || noInicio) return;
      const est = hist.atual(), c = (cat || {});
      const p = ponto || { x: est.largura / 2, y: est.altura / 2 };
      let r;
      if (EIXO_DA_PECA[tipo]) r = inserirBarra(est, EIXO_DA_PECA[tipo], p, !ponto);
      else if (PLANO_DA_PECA[tipo]) r = Pecas.inserirVidro(est, PLANO_DA_PECA[tipo], p.x, p.y, (c.vidros || [])[0], secaoDe);
      else if (tipo === 'led') {
        if (!ehBarra(est, sel)) return aviso(SEM_BARRA_LED);
        r = Pecas.inserirLed(est, [sel], (c.leds || [])[0], null);
      } else if (tipo === 'acessorio') r = Pecas.inserirAcessorio(est, (c.acessorios || [])[0], 1);
      else return;
      if (r.ok) { sel = r.id; modo = 'peca'; }
      tentar(r);
    }
    function soltar(tipo, clientX, clientY) {
      const r = no('es-quadro').getBoundingClientRect();
      const dentro = q => clientX >= q.left && clientX <= q.right && clientY >= q.top && clientY <= q.bottom;
      if (!dentro(r)) return;
      if (['es-cartao', 'es-vista'].some(id => !no(id).hidden && no(id).getBoundingClientRect().width > 0 && dentro(no(id).getBoundingClientRect()))) return aviso('Solte a peça numa área livre do desenho.');
      const p = cena && cena.ponto(clientX, clientY);
      if (p) inserir(tipo, p); else aviso('Para soltar no desenho, volte à vista de frente.');
    }

    // ---------- painel ----------
    const cartao = Paineis.ligar({ doc, ctx: {
      estrutura: () => hist.atual(), selecionado: () => sel, catalogo: () => cat || {}, secaoDe,
      aplicar: r => tentar(r), selecionar: id => selecionar(id),
      acabamentos: produto => deps.catalogo && typeof deps.catalogo.acabamentos === 'function' ? deps.catalogo.acabamentos(produto) : []
    } });
    function paineis() {
      if (!hist || noInicio) return;
      const foco = doc.activeElement && doc.activeElement.id;
      cartao.mostrar(modo);
      if (foco && /^esc-/.test(foco)) { const n = doc.getElementById(foco); if (n && n.focus) n.focus(); }
    }
    const mostrarPainel = qual => { modo = qual; atualizar(); };

    // ---------- desenho ----------
    function areaLivre() {
      if (!cena.livre) return;
      const medida = id => no(id).getBoundingClientRect();
      const quadro = medida('es-quadro'), vistaH = no('es-vista').hidden ? 0 : medida('es-vista').height || 0;
      const p = medida('es-cartao'), sobre = p.width > 0 && p.left < quadro.right && p.right > quadro.left && p.top < quadro.bottom && p.bottom > quadro.top;
      cena.livre(Cena.ocupado(quadro, sobre ? p : null, { cima: vistaH ? vistaH + 16 : 0, baixo: 0 }));
    }
    // cotas da barra: ao vivo enquanto se move ou copia; na barra parada e escolhida, clicáveis (com "Cotas" ligado)
    function cotasVivas(est) {
      const arrastando = !!(previa || copiaEmCurso);
      if (!arrastando && !verCotas) return null;
      const id = arrastando ? arrastada : sel;
      if (!ehBarra(est, id) || Estrutura.bloqueada(est, id)) return null;
      let base = est, alvo = id;
      if (copiaEmCurso) { if (copiaEmCurso.id === null) return null; base = copiaEmCurso.estrutura; alvo = copiaEmCurso.id; }
      const rb = Estrutura.resolver(base, secaoDe).barras.find(q => q.id === alvo);
      if (!rb || rb.x0 === null || rb.erro) return null;
      const f = Estrutura.folgas(base, alvo, secaoDe);
      return f ? { id, editavel: !arrastando, linhas: Cena.cotasDaPeca(rb, f) } : null;
    }
    function desenhar() {
      if (!cena || !hist || noInicio) return;
      const est = atual();
      areaLivre();
      const caixas = Cena3D.caixasDaCena(est, secaoDe, { selecionado: copiaEmCurso ? null : sel, fantasmas: copiaEmCurso ? copiaEmCurso.fantasmas : null });
      cena.desenhar(caixas, verCotas ? Cena3D.cotas(est) : [], guias, null, [], cotasVivas(est), Cena3D.eixos(est));
    }
    function mostrarPendencias() {
      const lista = no('es-pendencias');
      const textos = hist && !noInicio ? pendencias(hist.atual(), secaoDe) : [];
      lista.replaceChildren();
      for (const t of textos) {
        const p = doc.createElement('p');
        p.className = 'mv-aviso';
        p.textContent = t;
        lista.appendChild(p);
      }
      lista.hidden = !textos.length;
    }
    function marcarVista() {
      for (const [id, ligado] of [['es-frente', vista === 'frente'], ['es-girar', vista === 'livre'], ['es-cotas', verCotas]]) no(id).setAttribute('aria-pressed', String(ligado));
    }
    // o título acompanha o arraste (a barra arrastada para fora cresce a estrutura)
    function medidasNoTitulo() {
      const est = hist && !noInicio && atual();
      no('es-titulo-medidas').textContent = est ? `A ${est.altura} × L ${est.largura} × P ${est.profundidade}` : '';
    }
    function atualizar() {
      const inicio = !hist || noInicio;
      no('es-inicio').hidden = !inicio;
      no('es-corpo').hidden = inicio;
      no('es-barra-acoes').hidden = inicio;
      medidasNoTitulo();
      if (armada && armada.id !== sel) desarmar();
      if (menu.aberto() && menuDe !== sel) menu.fechar();
      no('es-desfazer').disabled = !(hist && hist.podeDesfazer());
      for (const [id, qual] of [['es-ver-peca', 'peca'], ['es-ver-lista', 'lista'], ['es-ver-estrutura', 'estrutura'], ['es-ver-materiais', 'materiais']]) no(id).setAttribute('aria-pressed', String(modo === qual));
      marcarVista();
      mostrarPendencias();
      if (no('es-camada').hidden || inicio) return;
      paineis();
      desenhar();
    }

    // ---------- arraste no desenho ----------
    function limparArraste() { previa = null; baseArraste = null; guias = []; copiando = false; copiaEmCurso = null; arrastada = null; }
    function cancelarArraste() { limparArraste(); atualizar(); }
    const avisosDaCena = {
      aoSelecionar(id) { selecionar(id); },
      // modoTeclado: 'uma' | 'todas' | 'mover' | null; planoZ: na vista 3D, a face em que se arrasta
      // noEixo: { eixo, mm } quando vem da seta do gizmo (anda só nesse eixo, inclusive na profundidade e no próprio eixo da barra)
      aoArrastar(id, x, y, semIma, modoTeclado, planoZ, noEixo) {
        if (!hist || noInicio) return;
        if (!baseArraste) {
          if (!ehBarra(hist.atual(), id)) return;
          baseArraste = hist.atual();
          copiando = copiavel(id) && modoTeclado !== 'mover' && (modoTeclado === 'uma' || modoTeclado === 'todas' || (!!armada && armada.id === id));
          arrastada = id;
        }
        const tolerancia = 10 * ((cena && cena.mmPorPx && cena.mmPorPx()) || 2);
        const r = noEixo
          ? (copiando ? Estrutura.copiarNoEixo : Estrutura.moverNoEixo)(baseArraste, id, noEixo.eixo, noEixo.mm, tolerancia, semIma, secaoDe)
          : copiando ? Estrutura.copiarArrastando(baseArraste, id, x, y, tolerancia, semIma, secaoDe)
            : Estrutura.mover(baseArraste, id, x, y, tolerancia, semIma, secaoDe);
        previa = copiando ? null : r.estrutura;
        copiaEmCurso = copiando ? r : null;
        guias = planoZ === undefined ? r.guias : r.guias.map(g => ({ ...g, z: planoZ }));
        medidasNoTitulo();
        desenhar();
      },
      // a estrutura não tem alças de borda
      aoArrastarBorda() {},
      aoSoltar() {
        const movida = previa, feita = copiaEmCurso;
        limparArraste();
        if (feita) {
          desarmar();
          if (!feita.ids.length) { aviso('A cópia ficaria em cima de outra barra.'); return atualizar(); }
          sel = feita.id; modo = 'peca'; aviso('');
          return commit(feita.estrutura);
        }
        if (movida) return commit(movida);
        atualizar();
      },
      aoCancelar() { cancelarArraste(); },
      // gizmo de mover: só os eixos em que Estrutura.mover leva a barra
      eixosDoGizmo: id => hist && !noInicio ? Estrutura.eixosDoMover(hist.atual(), id) : [],
      armada: () => armada && armada.id,
      aoMenu(id, x, y) {
        if (!hist || noInicio || previa || copiaEmCurso) return false;
        if (id === null || Estrutura.bloqueada(hist.atual(), id)) return abrirMenu(x, y, id);
        if (!tipoDe(hist.atual(), id)) return false;
        selecionar(id);
        return abrirMenu(x, y);
      },
      aoDigitarCota(id, qual, texto) {
        if (!hist) return;
        const r = Estrutura.afastar(hist.atual(), id, qual, texto, secaoDe);
        tentar(r);
        if (r.ok && r.ajustada !== null) aviso(`Distância ajustada para ${r.ajustada} mm: é o que cabe no vão.`);
      },
      aoErro(t) { aviso(t); }
    };

    // ---------- camada ----------
    function mostrarCamada() {
      no('es-camada').hidden = false;
      if (doc.body) doc.body.style.overflow = 'hidden';
      aviso(avisoAoAbrir); avisoAoAbrir = ''; no('es-erro').textContent = '';
      if (!cena) {
        if (temWebgl()) {
          no('es-vista').hidden = false;
          no('es-quadro').replaceChildren();
          cena = (deps.criarCena || Cena.criar)(no('es-quadro'), avisosDaCena);
          cena.vista(vista);
          if (cena.ferramenta) cena.ferramenta(ferr);
        } else {
          no('es-vista').hidden = true;
          const p = doc.createElement('p');
          p.className = 'mv-aviso';
          p.textContent = SEM_WEBGL;
          no('es-quadro').replaceChildren(p);
        }
      }
      carregarCatalogo();
    }
    function abrir() {
      mostrarCamada();
      noInicio = !hist;
      atualizar();
    }
    // botão "Estrutura de alumínio" do MDF: a estrutura em montagem continua (descartar só por "Nova estrutura")
    function comecar() {
      guardar(CHAVE_TIPO, 'estrutura');
      mostrarCamada();
      noInicio = !hist;
      menu.fechar(); desarmar(); limparArraste();
      atualizar();
    }
    function fechar() {
      faixa.cancelarArraste();
      no('es-camada').hidden = true;
      if (doc.body) doc.body.style.overflow = '';
      menu.fechar();
      salvos.fechar();
      if (cena) { cena.destruir(); cena = null; }
      desarmar();
      limparArraste();
    }

    // ---------- começo ----------
    function marcarInicio() {
      for (const nome of ['caixa', 'vazio']) no('es-partida-' + nome).setAttribute('aria-pressed', String(partida === nome));
    }
    for (const nome of ['caixa', 'vazio']) no('es-partida-' + nome).addEventListener('click', () => { partida = nome; marcarInicio(); });
    no('es-perfil').addEventListener('change', mudouPerfil);
    no('es-criar').addEventListener('click', () => {
      const r = Estrutura.novo({ altura: no('es-altura').value, largura: no('es-largura').value, profundidade: no('es-profundidade').value,
        inicio: partida, ligacao: LIGACAO_INICIAL, produto: no('es-perfil').value, acabamento: no('es-acabamento').value || null,
        secao: { largura: no('es-secao-largura').value, altura: no('es-secao-altura').value } }, secaoDe);
      no('es-erro').textContent = r.ok ? '' : r.erro;
      if (!r.ok) return;
      r.estrutura.vinculo = Salvos.novoVinculo();
      menu.fechar(); desarmar(); limparArraste();
      hist = Estrutura.historico(r.estrutura); sel = null; modo = 'lista'; noInicio = false; aviso(''); ajustePendente = false;
      guardar(CHAVE_TIPO, 'estrutura');
      atualizar(); salvar();
      if (cena && cena.zoom) cena.zoom(0);
    });
    // ir ao MDF (no começo ou na barra do topo): a estrutura em montagem fica guardada
    const irAoMdf = () => {
      guardar(CHAVE_TIPO, 'mdf');
      fechar();
      if (typeof deps.voltarAoMdf === 'function') deps.voltarAoMdf();
    };
    for (const id of ['es-mdf', 'es-ir-mdf']) no(id).addEventListener('click', irAoMdf);
    no('es-fechar').addEventListener('click', fechar);
    no('es-novo').addEventListener('click', () => {
      if (!confirmar('Começar uma estrutura nova? A estrutura em montagem será descartada quando você criar a outra.')) return;
      menu.fechar(); desarmar(); limparArraste();
      sel = null; noInicio = true; aviso('');
      atualizar();
    });
    no('es-desfazer').addEventListener('click', desfazer);
    no('es-salvar').addEventListener('click', () => { menu.fechar(); salvos.salvar(); });
    for (const id of ['es-biblioteca-abrir', 'es-biblioteca-inicio']) no(id).addEventListener('click', () => { menu.fechar(); salvos.abrir(); });
    for (const [id, qual] of [['es-ver-peca', 'peca'], ['es-ver-lista', 'lista'], ['es-ver-estrutura', 'estrutura'], ['es-ver-materiais', 'materiais']]) no(id).addEventListener('click', () => mostrarPainel(qual));

    // ---------- vista e ferramentas ----------
    const FERRAMENTAS = { selecionar: 'es-f-selecionar', mover: 'es-f-mover', copiar: 'es-f-copiar', orbita: 'es-f-orbita', mao: 'es-f-mao' };
    const ATALHOS = { v: 'selecionar', m: 'mover', c: 'copiar', o: 'orbita', h: 'mao' };
    let ferr = 'selecionar';
    const marcarFerr = () => { for (const [nome, id] of Object.entries(FERRAMENTAS)) no(id).setAttribute('aria-pressed', String(nome === ferr)); };
    const verDe = nome => {
      vista = nome;
      menu.fechar();
      if (cena) cena.vista(vista);
      marcarVista(); desenhar();
    };
    const escolherFerr = nome => {
      ferr = nome;
      if (nome === 'orbita' && vista !== 'livre') verDe('livre'); // girar só existe no 3D
      if (cena && cena.ferramenta) cena.ferramenta(ferr);
      marcarFerr();
    };
    for (const [nome, id] of Object.entries(FERRAMENTAS)) no(id).addEventListener('click', () => escolherFerr(nome));
    no('es-f-enquadrar').addEventListener('click', () => { if (cena && cena.zoom) cena.zoom(0); });
    no('es-frente').addEventListener('click', () => verDe('frente'));
    no('es-girar').addEventListener('click', () => verDe('livre'));
    no('es-cotas').addEventListener('click', () => { verCotas = !verCotas; marcarVista(); desenhar(); });
    for (const [id, passo] of [['es-menos', -1], ['es-mais', 1]]) no(id).addEventListener('click', () => { if (cena && cena.zoom) cena.zoom(passo); });
    if (raiz.addEventListener) raiz.addEventListener('resize', () => { if (!no('es-camada').hidden) desenhar(); });

    // ---------- teclado ----------
    if (doc.addEventListener) doc.addEventListener('keydown', e => {
      if (no('es-camada').hidden) return;
      // com uma janela da biblioteca aberta as teclas não mexem na estrutura
      if (salvos.aberto()) { if (e.key === 'Escape') { e.preventDefault(); salvos.fechar(); } return; }
      // com o menu aberto as teclas são dele; o Esc fecha só o menu
      if (menu.aberto()) { if (e.key === 'Escape') { e.preventDefault(); menu.fechar(true); } return; }
      if (!hist || noInicio) { if (e.key === 'Escape') { e.preventDefault(); fechar(); } return; }
      const digitando = /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');
      const tecla = String(e.key).toLowerCase();
      if (e.key === 'Escape') {
        e.preventDefault();
        const naCena = !!(cena && cena.cancelar && cena.cancelar());
        if (naCena || baseArraste) { desarmar(); cancelarArraste(); }
        else if (armada) { desarmar(); atualizar(); }
        else if (sel !== null) { soltarSelecao(); atualizar(); }
        else if (ferr !== 'selecionar') escolherFerr('selecionar');
        else fechar();
      }
      else if (!digitando && (sel !== null || haBloqueadas()) && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) { e.preventDefault(); menuPeloTeclado(); }
      else if (!digitando && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); apagar(); }
      else if (!digitando && (e.ctrlKey || e.metaKey) && tecla === 'z') { e.preventDefault(); desfazer(); }
      else if (!digitando && !e.ctrlKey && !e.metaKey && !e.altKey && ATALHOS[tecla]) { e.preventDefault(); escolherFerr(ATALHOS[tecla]); }
    });

    // ---------- partida ----------
    no('es-camada').hidden = true;
    let guardado = null;
    try { guardado = Estrutura.restaurar(ler(CHAVE)); } catch (_) { guardado = null; }
    if (guardado) {
      if (typeof guardado.estrutura.vinculo !== 'string') guardado.estrutura.vinculo = Salvos.novoVinculo();
      // o ajuste espera a biblioteca de seções (se houver): antes dela, abre como veio e nada é gravado
      const pronta = secoesProntas();
      const a = pronta ? ajustado(guardado.estrutura) : comoVeio(guardado.estrutura);
      ajustePendente = !pronta;
      hist = Estrutura.historico(a.est);
      // rascunho antigo (de antes das medidas elásticas) com folga vazia: já fica gravado ajustado
      if (a.texto) { avisoAoAbrir = a.texto; salvar(); }
    }
    const faixa = Biblioteca.ligar({ doc, deps: { inserir: tipo => inserir(tipo), soltar }, prefixo: 'es', catalogo: CATALOGO_PECAS });
    marcarInicio();
    marcarFerr();
    atualizar();

    return {
      abrir, comecar, fechar,
      ativa: () => ler(CHAVE_TIPO) === 'estrutura'
    };
  }

  return { ligar, CHAVE, CHAVE_TIPO, CATALOGO_PECAS, IDS, avisos45, secoesTrocadas, pendencias, apagarPeca };
});
