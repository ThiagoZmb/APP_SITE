// ==========================================================================
// Montador de móveis: a camada em tela inteira de orcamentos.html (peças, quadro 3D, propriedades) e a lista de
// frentes no formulário. As contas são as de calculo/movel*.js; o preço continua só no formulário. O móvel em
// montagem é um rascunho neste navegador; só a biblioteca (montador_salvos.js) grava no banco, quando pedido. Textos na tela só por textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode
    ? fabrica(require('../calculo/movel.js'), require('../calculo/movel_frentes.js'), require('./montador_envio.js'), require('./montador3d.js'), require('./montador_paineis.js'), require('./montador_biblioteca.js'), require('./montador_menu.js'), require('./montador_salvos.js'), require('../calculo/movel_aberturas.js'), require('../calculo/movel_info.js'), require('./montador_simulador.js'), raiz)
    : fabrica(raiz.Movel, raiz.MovelFrentes, raiz.MontadorEnvio, raiz.Montador3D, raiz.MontadorPaineis, raiz.MontadorBiblioteca, raiz.MontadorMenu, raiz.MontadorSalvos, raiz.MovelAberturas, raiz.MovelInfo, raiz.MontadorSimulador, raiz);
  if (noNode) module.exports = lib;
  else raiz.MontadorTela = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes, Envio, Cena, Paineis, Biblioteca, Menu, Salvos, Aberturas, Info, Simulador, raiz) {
  'use strict';

  const CHAVE = 'montador_movel_rascunho', CHAVE_FUNDO = 'montador_fundo';
  // tipo do "Novo móvel" em uso (o mesmo de js/estrutura_tela.js): 'mdf' ou 'estrutura'
  const CHAVE_TIPO = 'montador_tipo_ativo';
  const FRENTES = ['Porta de giro', 'Porta basculante', 'Frente de gaveta'];
  const DURACAO = 700; // ms do movimento de abrir ou fechar
  const copia = o => JSON.parse(JSON.stringify(o));

  function ligar({ doc, armazem, deps }) {
    const no = id => doc.getElementById(id);
    const temWebgl = deps.webgl || (() => !!(raiz.Desenho3D && raiz.Desenho3D.webglDisponivel()));
    const confirmar = deps.confirmar || (t => raiz.confirm(t));
    const depois = deps.depois || (f => raiz.setTimeout(f, 0));
    let hist = null, sel = null, cena = null, verCotas = true, vista = 'frente';
    // segunda peça escolhida (Ctrl + clique): { de: a primeira, com: a segunda }; só vale enquanto `de` for a escolhida
    let par = null;
    const segunda = () => par && par.de === sel ? par.com : null;
    // "Encaixar com…" (menu da peça, o caminho do toque): a peça esperando a segunda
    let pedindoPar = null;
    let encaixeDestacado = [];
    function destacarEncaixe(ids) {
      if (!ids.length && !encaixeDestacado.length) return;
      encaixeDestacado = ids;
      desenhar();
    }
    // painel "Ferramentas – Propriedades": ferramenta escolhida ('peca' = propriedades) e se o conteúdo está recolhido
    const estreito = deps.estreito || (() => !!(raiz.matchMedia && raiz.matchMedia('(max-width: 899px)').matches));
    let ferramenta = 'peca', recolhido = estreito();
    // abertura das frentes, só para ver (não é salva nem entra no Desfazer): todas, ou cada uma de 0 a 1 em `fracoes`
    let abertas = false, fracoes = {}, animacao = 0, animando = false;
    const semMovimento = () => !!(raiz.matchMedia && raiz.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const proximoQuadro = deps.quadro || (raiz.requestAnimationFrame ? f => { if (semMovimento()) f(null); else raiz.requestAnimationFrame(f); } : null);
    let previa = null, baseArraste = null, borda = null, guias = [], erroArraste = null, avisoArraste = null;
    // Empurrar/Puxar: a face puxada por último ({ id, face }); a cota dela fica clicável para digitar a medida exata
    let puxada = null;
    // aviso do ajuste do rascunho ao contorno das peças: aparece na primeira vez que a camada abre
    let avisoAoAbrir = '';
    // armada: botão Copiar esperando o arraste ({ id, todas }); copiando/copiaEmCurso: o arraste de cópia
    let armada = null, copiando = null, copiaEmCurso = null, menuDe = null, arrastada = null;
    // fundo do desenho: preferência deste navegador
    let claro = false;
    try { claro = armazem.getItem(CHAVE_FUNDO) === 'claro'; } catch (_) { /* sem armazenamento */ }
    const BLOQUEADA = 'Peça bloqueada: para mexer nela, solte-a pela lista de peças (Desbloquear).';
    // menu do botão direito sobre a peça (toque longo; Shift+F10 ou a tecla de menu)
    const menu = deps.menu || Menu.ligar({ doc, janela: raiz });
    const ARRASTE_PARA_COPIAR = 'Arraste a peça para copiar.';
    // estado dos botões de vista
    const marcarVista = () => {
      for (const [id, ligado] of [['mv-frente', vista === 'frente'], ['mv-girar', vista === 'livre'], ['mv-abrir-frentes', algumaAberta()], ['mv-cotas', verCotas], ['mv-fundo', claro]]) no(id).setAttribute('aria-pressed', String(ligado));
      no('mv-abrir-frentes').textContent = algumaAberta() ? 'Fechar portas' : 'Abrir portas';
    };
    // barra vertical de ferramentas: o modo do esquerdo no desenho (a tecla de verdade sempre vale por cima)
    const FERRAMENTAS = { selecionar: 'mv-f-selecionar', mover: 'mv-f-mover', copiar: 'mv-f-copiar', puxar: 'mv-f-puxar', orbita: 'mv-f-orbita', mao: 'mv-f-mao' };
    const ATALHOS = { v: 'selecionar', m: 'mover', c: 'copiar', p: 'puxar', o: 'orbita', h: 'mao' };
    let ferr = 'selecionar';
    const marcarFerr = () => { for (const [nome, id] of Object.entries(FERRAMENTAS)) no(id).setAttribute('aria-pressed', String(nome === ferr)); };
    const aplicarFundo = () => {
      no('mv-palco').className = claro ? 'mv-palco mv-claro' : 'mv-palco';
      if (cena && cena.fundo) cena.fundo(claro);
      marcarVista();
    };
    // "Adicionar as restantes" (deps.lote, do orcamentos.html): a pergunta e o resumo usam as janelas de sempre
    const envio = Envio.ligar({ doc, deps: { aplicar: async (g, memoria) => { fechar(); await deps.aplicar(g, memoria); },
      lote: deps.lote, confirmar, avisar: deps.avisar || (t => raiz.alert(t)), depois } });

    const atual = () => previa || (hist && hist.atual());
    // as contas citam "peça nº N": a tela troca pelo nome dado à peça
    const aviso = t => { no('mv-msg').textContent = !t ? '' : hist ? Info.comNomes(hist.atual(), t) : t; };
    // biblioteca de móveis salvos (montador_salvos.js); sem deps.biblioteca as janelas só avisam que não há servidor
    const salvos = Salvos.ligar({ doc, armazem, deps: { api: deps.biblioteca, confirmar, avisar: aviso,
      movel: () => hist && hist.atual(), carregar: movel => carregarMovel(movel) } });
    // as marcas de "feito" são de cada móvel: guardadas ao trocar, para o Desfazer trazê-las de volta
    const feitosDe = new Map();
    function trocarFeitos(de, para) {
      if (de === para) return;
      feitosDe.set(de, envio.feitos());
      envio.restaurarFeitos(feitosDe.get(para) || []);
    }
    // móvel aberto (biblioteca ou rascunho) vem ajustado ao contorno das peças; se o ajuste falhar, abre como veio
    function ajustado(movel) {
      const a = Movel.ajustarAoContorno(movel);
      return a.ok ? { movel: a.movel, texto: Movel.textoDoAjuste(a.mudou) } : { movel, texto: '' };
    }
    // móvel vindo da biblioteca: um passo no Desfazer (sem móvel em montagem, começa um histórico); devolve o aviso do ajuste
    function carregarMovel(lido) {
      const { movel, texto } = ajustado(lido);
      menu.fechar(); desarmar(); limparArraste(); cartaoNaFrente(true); fecharFrentes();
      sel = null; ferramenta = 'peca'; recolhido = estreito(); aviso(''); avisoAoAbrir = '';
      if (hist) { trocarFeitos(hist.atual().vinculo, movel.vinculo); hist.aplicar(movel); }
      else { envio.restaurarFeitos([]); hist = Movel.historico(movel); }
      atualizar(); salvar();
      if (cena && cena.zoom) cena.zoom(0);
      return texto;
    }

    function salvar() {
      if (!hist) return;
      try { armazem.setItem(CHAVE, Movel.serializar(hist.atual(), envio.feitos())); } catch (_) { /* sem armazenamento */ }
      salvos.persistir();
    }
    // peças que se copiam arrastando e portas de giro
    function copiavel(id) {
      const m = hist && hist.atual();
      const p = Number.isInteger(id) && m && !Movel.bloqueada(m, id) &&
        (m.pecas.find(q => q.id === id) || m.frentes.find(q => q.id === id && q.tipo === 'porta'));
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
      aviso(ARRASTE_PARA_COPIAR);
      atualizar();
    }
    const haBloqueadas = () => !!(hist && (hist.atual().bloqueadas || []).length);
    // id = a peça do menu (a solta já está selecionada; a bloqueada nunca fica) ou null (o vazio do desenho)
    function abrirMenu(x, y, id = sel) {
      // a bloqueada não tem menu (o ponteiro não a alcança): quem pede por ela recebe o menu do vazio
      if (id !== null && hist && Movel.bloqueada(hist.atual(), id)) id = null;
      const item = id === null ? null : Paineis.arvore(hist.atual()).flatMap(g => g.itens).find(i => i.id === id);
      if (id === null ? !haBloqueadas() : !item) return false;
      menuDe = sel;
      menu.abrir({ titulo: item ? item.texto : 'Desenho', x, y, itens: Menu.itens({ id, pode: copiavel(id), armada, duplicar, copiar: armar, apagar,
        encaixarCom: id !== null && !ehFrente(id) ? () => pedirPar(id) : null,
        bloquear: sim => bloquear(id, sim), haBloqueadas: haBloqueadas(), desbloquearTudo: () => bloquear(null, false) }) });
      return true;
    }
    // id null = todas
    function bloquear(id, sim) {
      if (!hist) return;
      aviso('');
      commit(id === null ? Movel.desbloquearTudo(hist.atual()) : Movel.bloquear(hist.atual(), id, sim));
    }
    // Shift+F10 ou a tecla de menu: abre junto da peça escolhida
    function menuPeloTeclado() {
      const r = no('mv-quadro').getBoundingClientRect();
      const p = (cena && cena.posicaoSelecionada && cena.posicaoSelecionada()) || { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      if (sel !== null) selecionar(sel, false, false);
      abrirMenu(p.x, p.y, sel);
    }
    function commit(movel) {
      movel = Frentes.limparDobradicas(movel);
      // bloqueio de peça que deixou de existir (apagada ou desligada) não fica para trás
      if (movel.bloqueadas) {
        const ficam = movel.bloqueadas.filter(i => existe(movel, i));
        if (ficam.length !== movel.bloqueadas.length) {
          movel = { ...movel, bloqueadas: ficam };
          if (!ficam.length) delete movel.bloqueadas;
        }
      }
      if (!movel.rodape && Movel.nomeProprio(movel, 'rodape')) movel = Movel.renomear(movel, 'rodape', '').movel;
      movel = Movel.retirarEncaixesAusentes(movel);
      if (JSON.stringify(movel) !== JSON.stringify(hist.atual())) hist.aplicar(movel);
      if (sel !== null && !existe(movel, sel)) soltarSelecao();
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
      if (r.ok) { aviso(r.aviso || ''); commit(r.movel); }
      else { aviso(r.erro); depois(paineis); }
    }
    const mudar = fn => { const m = copia(hist.atual()); fn(m); return { ok: true, movel: m }; };

    // ---------- painel ----------
    const modoDoCartao = () => ferramenta;
    const ehFrente = id => !!hist && hist.atual().frentes.some(f => f.id === id);
    // mostra o que foi escolhido: Aberturas fica se o escolhido é uma frente e Encaixes se não é; senão, as propriedades
    function mostrarEscolhido(id, abrirPainel) {
      const fica = (ferramenta === 'aberturas' && ehFrente(id)) || (ferramenta === 'encaixes' && !ehFrente(id));
      if (!fica) ferramenta = 'peca';
      if (abrirPainel) recolhido = false;
    }
    function soltarSelecao() {
      sel = null; par = null; pedindoPar = null;
      if (estreito() && ferramenta === 'peca') recolhido = true;
    }
    // pedido = veio da lista ou do resumo (abre o painel também na tela larga); do desenho, o painel recolhido na tela
    // larga continua recolhido, senão o desenho mudaria de tamanho no meio do gesto
    const selecionar = (id, pedido, clicou = true) => {
      if (id !== null && hist && Movel.bloqueada(hist.atual(), id)) return aviso(BLOQUEADA);
      if (no('mv-msg').textContent === BLOQUEADA) aviso('');
      if (clicou && pedindoPar !== null) {
        // a peça tocada depois de "Encaixar com…" é a segunda; o vazio ou a própria peça desistem
        const primeira = pedindoPar;
        pedindoPar = null; aviso('');
        if (id !== null && id !== primeira && existe(hist.atual(), primeira)) { sel = primeira; par = null; return somar(id); }
      }
      par = null;
      const outra = id !== sel;
      if (id === null) soltarSelecao();
      else { sel = id; mostrarEscolhido(id, pedido || estreito()); }
      atualizar();
      if (outra) no('mv-cartao-corpo').scrollTop = 0;
    };
    // Ctrl (ou Cmd) + clique: soma a segunda peça (ou tira, se já está escolhida) e abre a guia Encaixes
    function somar(id) {
      if (!hist) return;
      pedindoPar = null;
      if (Movel.bloqueada(hist.atual(), id)) return aviso(BLOQUEADA);
      const outra = segunda();
      if (sel === null) return selecionar(id, true);
      if (id === sel) {
        if (outra === null) return selecionar(null);
        sel = outra; par = null;
        return atualizar();
      }
      if (id === outra) { par = null; return atualizar(); }
      if (ehFrente(id) || ehFrente(sel)) return aviso('Portas e gavetas não têm encaixe.');
      par = { de: sel, com: id };
      ferramenta = 'encaixes'; recolhido = false; aviso('');
      atualizar();
      no('mv-cartao-corpo').scrollTop = 0;
    }
    function pedirPar(id) {
      selecionar(id);
      pedindoPar = id;
      if (estreito()) recolhido = true; // o desenho precisa aparecer para tocar na outra
      atualizar();
      aviso(`Agora clique ou toque na outra peça para encaixar com ${Info.nomeDe(hist.atual(), id)}.`);
    }
    // na tela estreita o painel é uma folha por cima do desenho: enquanto se arrasta, ela sai da frente
    const cartaoNaFrente = sim => { no('mv-cartao').style.visibility = sim || !estreito() ? '' : 'hidden'; };
    // botão da lista de ferramentas: abre a ferramenta; tocar na que está aberta recolhe
    const mostrarPainel = qual => {
      if (ferramenta === qual && !recolhido) recolhido = true;
      else { ferramenta = qual; recolhido = false; }
      atualizar();
      no('mv-cartao-corpo').scrollTop = 0;
    };
    const recolher = () => { recolhido = !recolhido; atualizar(); };
    const cartao = Paineis.ligar({ doc, ctx: {
      movel: () => hist.atual(), sel: () => sel, selecionar: id => selecionar(id, true), commit, tentar,
      par: () => segunda(), somar: id => somar(id),
      destacarEncaixe,
      apagar: () => apagar(),
      duplicar: () => duplicar(),
      copiavel, copiar: armar,
      armada: () => armada,
      desbloquear: id => bloquear(id, false),
      abertura: id => fracaoDe(id)
    } });
    const simulador = Simulador.ligar({ doc, ctx: {
      movel: () => hist.atual(), sel: () => sel, selecionar: id => selecionar(id, true),
      abertura: id => fracaoDe(id), abrirFrente: (id, f) => abrirFrente(id, f), moverFrente: (id, f) => moverFrente(id, f),
      abrirTodas: sim => abrirTodas(sim), batidas: () => batidasDe(atual())
    } });

    function paineis() {
      if (!hist) return;
      const foco = doc.activeElement && doc.activeElement.id;
      destacarEncaixe([]);
      cartao.desenhar(modoDoCartao());
      if (!no('mv-encaixes').hidden) cartao.encaixes();
      simulador.desenhar();
      if (foco && /^mvc-/.test(foco)) { const n = doc.getElementById(foco); if (n && n.focus) n.focus(); }
    }
    function estadoDoPainel() {
      no('mv-cartao').className = recolhido ? 'mv-painel mv-recolhido' : 'mv-painel';
      no('mv-cartao-corpo').hidden = recolhido;
      const b = no('mv-cartao-fechar'), texto = recolhido ? 'Mostrar o painel' : 'Recolher o painel';
      b.setAttribute('aria-label', texto); b.setAttribute('aria-expanded', String(!recolhido)); b.title = texto;
      const outra = segunda();
      no('mv-status-sel').textContent = !hist ? '' : outra === null ? Info.status(atual(), sel)
        : `Selecionadas: ${Info.nomeDe(atual(), sel)} + ${Info.nomeDe(atual(), outra)}`;
    }

    // ---------- abertura das frentes (só visualização) ----------
    function fracaoDe(id) { return fracoes[id] !== undefined ? fracoes[id] : abertas ? 1 : 0; }
    function algumaAberta() { return abertas || (!animando && Object.values(fracoes).some(f => f > 0)); }
    function aberturasDe(m) {
      const saida = {};
      for (const q of Aberturas.movimentos(m)) if (fracaoDe(q.id) > 0) saida[q.id] = fracaoDe(q.id);
      return saida;
    }
    const batidasDe = m => Aberturas.batidas(m, aberturasDe(m));
    function movimentou() {
      desenhar();
      marcarVista();
      simulador.atualizar();
      cartao.atualizarAbertura();
    }
    // anda das aberturas atuais até `alvos`; fim() deixa o estado final
    function animar(alvos, fim) {
      const vez = ++animacao, ids = Object.keys(alvos);
      const de = Object.fromEntries(ids.map(id => [id, fracaoDe(Number(id))]));
      const terminar = () => { animando = false; fim(); movimentou(); };
      if (!proximoQuadro || !ids.length) return terminar();
      animando = true;
      fracoes = { ...fracoes, ...de };
      marcarVista();
      let comeco = null;
      const passo = agora => {
        if (vez !== animacao || !hist) return;
        if (comeco === null) comeco = agora;
        // sem relógio (movimento reduzido): vai direto ao fim
        const k = agora === null ? 1 : Math.min(1, (agora - comeco) / DURACAO);
        if (k >= 1) return terminar();
        for (const id of ids) fracoes[id] = de[id] + (alvos[id] - de[id]) * Aberturas.suave(k);
        movimentou();
        proximoQuadro(passo);
      };
      proximoQuadro(passo);
    }
    // de frente a gaveta andando não aparece: o movimento é visto no 3D
    function verOMovimento() { if (cena && vista === 'frente') verDe('livre'); }
    function abrirTodas(sim) {
      if (!hist) return;
      const alvos = Object.fromEntries(Aberturas.movimentos(hist.atual()).map(q => [q.id, sim ? 1 : 0]));
      const agora = Object.fromEntries(Object.keys(alvos).map(id => [id, fracaoDe(Number(id))]));
      abertas = sim;
      fracoes = agora;
      if (sim) verOMovimento();
      animar(alvos, () => { fracoes = {}; });
    }
    // todas fechadas de uma vez (móvel trocado)
    function fecharFrentes() { animacao++; animando = false; abertas = false; fracoes = {}; }
    function guardarAbertura(id, f) {
      if (f > 0) fracoes[id] = f;
      else if (abertas) fracoes[id] = 0;
      else delete fracoes[id];
      // sem nenhuma aberta, uma frente nova não deve nascer aberta
      if (abertas && !Aberturas.movimentos(hist.atual()).some(q => fracaoDe(q.id) > 0)) { abertas = false; fracoes = {}; }
    }
    // interrompe o que estiver andando, deixando cada frente onde está
    function parar() { animacao++; animando = false; }
    function abrirFrente(id, f) {
      if (!hist) return;
      parar();
      if (f > 0 && !(fracaoDe(id) > 0)) verOMovimento();
      guardarAbertura(id, Math.min(1, Math.max(0, f)));
      movimentou();
    }
    function moverFrente(id, alvo) {
      if (!hist) return;
      parar();
      if (alvo > 0) verOMovimento();
      fracoes[id] = fracaoDe(id);
      animar({ [id]: alvo }, () => guardarAbertura(id, alvo));
    }

    // diz à cena quanto do palco o cartão, os botões e o resumo cobrem, para o móvel não ficar escondido
    function areaLivre() {
      if (!cena.livre) return;
      const medida = id => no(id).getBoundingClientRect();
      const quadro = medida('mv-quadro'), vistaH = alturaDaVista(), resumo = no('mv-resumo').hidden ? 0 : medida('mv-resumo').height;
      // em cima: os botões de vista
      const cima = vistaH ? vistaH + 16 : 0;
      // o painel só conta quando está por cima do desenho (folha da tela estreita)
      const p = medida('mv-cartao'), sobre = p.width > 0 && p.left < quadro.right && p.right > quadro.left && p.top < quadro.bottom && p.bottom > quadro.top;
      cena.livre(Cena.ocupado(quadro, sobre ? p : null, { cima, baixo: resumo ? resumo + 10 : 0 }));
    }
    const alturaDaVista = () => no('mv-vista').hidden ? 0 : no('mv-vista').getBoundingClientRect().height || 0;
    function desenhar() {
      if (!cena || !hist) return;
      const m = atual(), frente = m.frentes.some(f => f.id === sel) && !Movel.bloqueada(m, sel) ? sel : null;
      areaLivre();
      // copiando: o móvel e a matriz ficam parados e só o fantasma anda
      const aberturas = aberturasDe(m), batendo = batidasDe(m).map(b => b.id);
      const caixas = Cena.caixasDaCena(m, { aberturas, batendo, selecionado: copiaEmCurso ? null : sel, par: copiaEmCurso ? null : segunda(),
        destaques: encaixeDestacado, fantasmas: copiaEmCurso && copiaEmCurso.fantasmas });
      cena.desenhar(caixas, verCotas ? Cena.cotas(m, Object.keys(aberturas).map(Number)) : [], guias, frente, Frentes.medir(m), cotasVivas(m), Cena.eixos(m));
    }
    // cotas da peça: ao vivo enquanto se move ou copia; na peça parada e escolhida, clicáveis (com "Cotas" ligado)
    function cotasVivas(m) {
      if (borda) return null;
      const arrastando = !!(previa || copiaEmCurso);
      // com Empurrar/Puxar ligado só a cota da face puxada: as distâncias da peça escolhida cobririam as faces
      if (ferr === 'puxar') return puxada ? cotaDaFace(m, arrastando) : null;
      if (!arrastando && (!verCotas || segunda() !== null)) return null;
      const id = arrastando ? arrastada : sel;
      if (m.frentes.some(f => f.id === id)) return null;
      if (Number.isInteger(id) && Movel.bloqueada(m, id)) return null; // a bloqueada não tem cotas clicáveis
      const bloco = copiaEmCurso ? copiaEmCurso.fantasmas[0] : Number.isInteger(id) && Movel.blocoLogico(Movel.resolver(m).blocos, id);
      const f = bloco && Movel.folgas(copiaEmCurso ? hist.atual() : m, bloco, copiaEmCurso ? copiaEmCurso.fantasmas.slice(1) : []);
      return f ? { id, editavel: !arrastando, linhas: Cena.cotasDaPeca(bloco, f) } : null;
    }

    // Empurrar/Puxar: uma cota só, a medida da peça no eixo da face puxada (ao vivo; parada, clicável para digitar)
    function cotaDaFace(m, arrastando) {
      const { id, face } = puxada;
      if (!arrastando && sel !== id) return null;
      const bloco = existe(m, id) && Movel.blocoLogico(Movel.resolver(m).blocos, id);
      if (!bloco) return null;
      const e = face[0], meio = q => (bloco[q + '0'] + bloco[q + '1']) / 2;
      const em = v => ({ x: e === 'x' ? v : meio('x'), y: e === 'y' ? v : meio('y'), z: e === 'z' ? v : bloco.z1 + 2 });
      const linha = { qual: 'depois', mm: bloco[e + '1'] - bloco[e + '0'], rotulo: 'Medida da peça no eixo da face puxada (mm)', de: em(bloco[e + '0']), ate: em(bloco[e + '1']) };
      return { id, editavel: !arrastando, linhas: [linha] };
    }

    function pendentes() {
      if (!hist) return envio.definir([]);
      const medidas = Frentes.medir(hist.atual());
      envio.definir(Frentes.agrupar(medidas), medidas.filter(f => f.erro).length);
    }

    // o título acompanha o arraste (a casca arrastada para fora cresce o móvel)
    function medidasNoTitulo() {
      const m = hist && atual();
      no('mv-titulo-medidas').textContent = m ? Movel.textoTamanho(m) : '';
    }
    function atualizar() {
      no('mv-inicio').hidden = !!hist;
      no('mv-corpo').hidden = !hist;
      no('mv-barra-acoes').hidden = !hist;
      const m = hist && hist.atual();
      if (m && sel !== null && Movel.bloqueada(m, sel)) soltarSelecao();
      if (par && (!m || par.de !== sel || !existe(m, par.com) || Movel.bloqueada(m, par.com))) par = null;
      medidasNoTitulo();
      if (armada && armada.id !== sel) desarmar();
      if (menu.aberto() && menuDe !== sel) menu.fechar();
      no('mv-desfazer').disabled = !(hist && hist.podeDesfazer());
      estadoDoPainel();
      marcarVista();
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
      if (tipo === 'rodape') { sel = 'rodape'; mostrarEscolhido(sel, estreito()); return tentar(mudar(n => { n.rodape = n.rodape || { altura: 100, recuo: 50 }; })); }
      // a frente nova ainda não está no móvel: Aberturas continua aberta para ela
      const nova = (id, frente) => { sel = id; if (!(frente && ferramenta === 'aberturas')) ferramenta = 'peca'; if (estreito()) recolhido = false; };
      if (Paineis.NOME_FRENTE[tipo]) {
        const r = Frentes.adicionar(m, tipo, p.x, p.y);
        if (r.ok) nova(r.id, true);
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
      if (r.ok) nova(r.id, false);
      tentar(r);
    }
    function duplicar() {
      if (!hist || sel === null || typeof sel === 'string') return;
      const r = Movel.duplicar(hist.atual(), sel);
      if (r.erro) return tentar({ ok: false, erro: r.erro });
      sel = r.id;
      tentar({ ok: true, movel: r.movel, aviso: r.aviso });
    }
    function apagar() {
      if (!hist || sel === null || segunda() !== null) return;
      const id = sel, lado = Paineis.ladoTamponado(id);
      const semLado = () => { const m = mudar(n => { n.tamponado[lado].ligado = false; }).movel; return Movel.redimensionar(m, m); };
      const semPeca = () => {
        const movel = Movel.apagar(hist.atual(), id);
        return { ok: !movel.erro, movel, erro: movel.erro };
      };
      const r = id === 'rodape' ? mudar(m => { m.rodape = null; })
        : lado ? semLado()
        : semPeca();
      if (r.ok) soltarSelecao();
      tentar(r);
    }
    function desfazer() {
      menu.fechar();
      desarmar();
      if (!hist || !hist.podeDesfazer()) return atualizar();
      const antes = hist.atual().vinculo;
      hist.desfazer(); soltarSelecao(); aviso('');
      trocarFeitos(antes, hist.atual().vinculo);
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
    function limparArraste() { previa = null; baseArraste = null; borda = null; guias = []; copiando = null; copiaEmCurso = null; arrastada = null; erroArraste = null; avisoArraste = null; }
    // larga o arraste sem aplicar nada
    function cancelarArraste() { limparArraste(); cartaoNaFrente(true); atualizar(); }
    const avisosDaCena = {
      aguardaPar: () => pedindoPar !== null,
      aoSelecionar(id, clicou) { selecionar(id, false, clicou); },
      aoSomar(id) { if (pedindoPar !== null) selecionar(id); else somar(id); },
      // modoTeclado: 'uma' | 'todas' | 'mover' | null (a cena fixa ao apertar); planoZ: na vista 3D, a face em que se arrasta
      aoArrastar(id, x, y, semIma, modoTeclado, planoZ) {
        if (!baseArraste) {
          baseArraste = hist.atual();
          const botao = armada && armada.id === id ? (armada.todas ? 'todas' : 'uma') : null;
          copiando = copiavel(id) && modoTeclado !== 'mover' ? modoTeclado || botao : null;
          arrastada = id;
        }
        const tolerancia = 10 * (cena.mmPorPx() || 2);
        const porta = baseArraste.frentes.some(f => f.id === id && f.tipo === 'porta');
        const r = porta ? Frentes.colocarPorta(baseArraste, id, x, y, copiando)
          : copiando ? Movel.copiarArrastando(baseArraste, id, copiando === 'todas', x, y, tolerancia, semIma)
          : Movel.mover(baseArraste, id, x, y, tolerancia, semIma);
        if (porta && copiando && r.ok) {
          const frente = r.movel.frentes.find(f => f.id === r.id);
          const [z0, z1] = Aberturas.faixaZ(r.movel, { caixa: Movel.caixaDe(r.movel) }, frente);
          const { x0, x1, y0, y1 } = r.medida;
          r.fantasmas = [{ id: r.id, tipo: 'frente', x0, x1, y0, y1, z0, z1 }];
        }
        previa = copiando ? null : r.movel;
        erroArraste = r.ok === false ? r.erro : null;
        avisoArraste = r.aviso;
        copiaEmCurso = copiando ? r : null;
        guias = planoZ === undefined ? r.guias : r.guias.map(g => ({ ...g, z: planoZ }));
        cartaoNaFrente(false);
        medidasNoTitulo();
        desenhar();
      },
      // Empurrar/Puxar: mm = onde a face deve ficar (no eixo dela); a conta decide até onde vai (para na vizinha, ímã)
      aoPuxarFace(id, face, mm, semIma) {
        if (!hist) return;
        if (!baseArraste) { baseArraste = hist.atual(); arrastada = id; }
        puxada = { id, face };
        const r = Movel.puxarFace(baseArraste, id, face, mm, { tolerancia: 10 * (cena.mmPorPx() || 2), semIma });
        previa = r.movel;
        erroArraste = r.ok === false ? r.erro : null;
        guias = r.guias || [];
        cartaoNaFrente(false);
        medidasNoTitulo();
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
        const movida = previa, b = borda, feita = copiaEmCurso, erro = erroArraste, mensagem = avisoArraste;
        limparArraste();
        cartaoNaFrente(true);
        if (erro) { aviso(erro); return atualizar(); }
        if (feita) {
          desarmar();
          if (!feita.ids.length) { aviso('A cópia ficaria em cima de outra peça.'); return atualizar(); }
          sel = feita.id === null ? feita.ids[0] : feita.id; mostrarEscolhido(sel, false);
          const nomes = { lateral: 'lateral', tampo: 'tampo', base: 'base', divisoria: 'divisória', prateleira: 'prateleira' };
          aviso(feita.virou ? `Dentro do móvel, a cópia ${feita.virou.de === 'tampo' ? 'do' : 'da'} ${nomes[feita.virou.de]} virou ${nomes[feita.virou.para]}.` : mensagem || '');
          return commit(feita.movel);
        }
        if (movida) { if (mensagem) aviso(mensagem); return commit(movida); }
        if (b) {
          const ref = alvoDaBorda(hist.atual(), b);
          if (ref === null) { aviso('Solte a alça sobre uma peça ou na borda do móvel.'); return atualizar(); }
          aviso('');
          commit(Movel.prender(hist.atual(), b.id, b.lado, ref));
        }
      },
      aoCancelar() { cancelarArraste(); },
      // gizmo de mover: só os eixos em que Movel.mover leva a peça
      eixosDoGizmo: id => hist ? Movel.eixosDoMover(hist.atual(), id) : [],
      armada: () => armada && armada.id,
      aoMenu(id, x, y) {
        if (!hist || previa || copiaEmCurso || borda) return false;
        // a bloqueada não chega aqui pelo ponteiro; se chegar, abrirMenu já a trata como vazio
        if (id === null || Movel.bloqueada(hist.atual(), id)) return abrirMenu(x, y, id);
        if (!existe(hist.atual(), id)) return false;
        selecionar(id, false, false);
        return abrirMenu(x, y);
      },
      aoDigitarCota(id, qual, texto) {
        if (!hist) return;
        if (ferr === 'puxar' && puxada && puxada.id === id) {
          // a medida digitada é a final; a face oposta fica parada
          const m = hist.atual(), limpo = String(texto).replace(/mm/i, '').trim(), info = Movel.infoFace(m, id, puxada.face);
          if (!info.ok) return tentar(info);
          if (!/^\d+$/.test(limpo)) return tentar({ ok: false, erro: 'Informe a medida em mm (número inteiro).' });
          const alvo = info.oposta + (puxada.face[1] === '1' ? 1 : -1) * Number(limpo);
          return tentar(Movel.puxarFace(m, id, puxada.face, alvo, { exato: true }));
        }
        const r = Movel.afastar(hist.atual(), id, qual, texto);
        tentar(r);
        if (r.ok && r.ajustada !== null) aviso(`Distância ajustada para ${r.ajustada} mm: é o que cabe no vão.`);
      },
      aoErro(t) { aviso(t); }
    };

    // ---------- camada ----------
    function abrir() {
      no('mv-camada').hidden = false;
      if (doc.body) doc.body.style.overflow = 'hidden';
      aviso(avisoAoAbrir); avisoAoAbrir = ''; no('mv-erro').textContent = '';
      if (!cena) {
        if (temWebgl()) {
          no('mv-quadro').replaceChildren();
          cena = (deps.criarCena || Cena.criar)(no('mv-quadro'), avisosDaCena);
          cena.vista(vista);
          if (cena.ferramenta) cena.ferramenta(ferr);
          if (cena.fundo) cena.fundo(claro);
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
      encaixeDestacado = [];
      faixa.cancelarArraste();
      no('mv-camada').hidden = true;
      if (doc.body) doc.body.style.overflow = '';
      menu.fechar();
      salvos.fechar();
      parar();
      if (cena) { cena.destruir(); cena = null; }
      desarmar();
      limparArraste();
      cartaoNaFrente(true);
    }

    // estrutura de alumínio (deps.estrutura, opcional): sem ela o MDF é o de sempre e os botões de tipo somem
    const estrutura = deps.estrutura || null;
    const usarMdf = () => { if (estrutura) { try { armazem.setItem(CHAVE_TIPO, 'mdf'); } catch (_) { /* sem armazenamento */ } } };
    no('mv-tipo-mdf').hidden = !estrutura;
    no('mv-tipo-estrutura').hidden = !estrutura;
    // o par funciona como alternância: nesta camada o MDF é o tipo em uso (Estrutura sai para a outra camada)
    const marcarTipo = () => {
      no('mv-tipo-mdf').setAttribute('aria-pressed', 'true');
      no('mv-tipo-estrutura').setAttribute('aria-pressed', 'false');
    };
    marcarTipo();
    no('mv-tipo-mdf').addEventListener('click', () => { usarMdf(); marcarTipo(); });
    no('mv-tipo-estrutura').addEventListener('click', () => { if (!estrutura) return; fechar(); estrutura.comecar(); });
    // volta da estrutura: o móvel em montagem continua (descartar só por "Novo móvel"); sem móvel, o começo
    function abrirInicio() {
      menu.fechar(); desarmar(); limparArraste();
      marcarTipo();
      abrir();
    }
    no('mv-abrir').addEventListener('click', () => {
      if (estrutura && estrutura.ativa()) { estrutura.abrir(); return; }
      abrir();
    });
    no('mv-fechar').addEventListener('click', fechar);
    no('mv-criar').addEventListener('click', () => {
      const r = Movel.novo({ altura: no('mv-altura').value, largura: no('mv-largura').value, profundidade: no('mv-profundidade').value, modelo: no('mv-modelo').value || 'caixote' });
      no('mv-erro').textContent = r.ok ? '' : r.erro;
      if (!r.ok) return;
      r.movel.vinculo = Salvos.novoVinculo();
      usarMdf();
      fecharFrentes();
      hist = Movel.historico(r.movel); sel = null; ferramenta = 'peca'; recolhido = estreito();
      envio.restaurarFeitos([]);
      atualizar(); salvar();
      if (cena && cena.zoom) cena.zoom(0);
    });
    no('mv-novo').addEventListener('click', () => {
      if (!confirmar('Começar um móvel novo? O móvel em montagem será descartado quando você criar o outro.')) return;
      fecharFrentes();
      hist = null; sel = null; ferramenta = 'peca'; aviso('');
      atualizar();
    });
    const verDe = nome => {
      vista = nome;
      menu.fechar();
      if (cena) cena.vista(vista);
      marcarVista(); desenhar();
    };
    const escolherFerr = nome => {
      ferr = nome;
      puxada = null;
      if (nome === 'orbita' && vista !== 'livre') verDe('livre'); // girar só existe no 3D
      if (cena && cena.ferramenta) cena.ferramenta(ferr);
      marcarFerr();
    };
    for (const [nome, id] of Object.entries(FERRAMENTAS)) no(id).addEventListener('click', () => escolherFerr(nome));
    no('mv-f-enquadrar').addEventListener('click', () => { if (cena && cena.zoom) cena.zoom(0); });
    // vistas prontas (azimute, elevação em graus)
    for (const [id, az, el] of [['mv-f-iso', 35, 25], ['mv-f-frontal', 0, 0], ['mv-f-lado', 90, 0], ['mv-f-topo', 0, 80]]) {
      no(id).addEventListener('click', () => {
        vista = 'livre'; menu.fechar();
        if (cena && cena.angulo) cena.angulo(az, el);
        marcarVista(); desenhar();
      });
    }
    marcarFerr();
    no('mv-frente').addEventListener('click', () => verDe('frente'));
    no('mv-girar').addEventListener('click', () => verDe('livre'));
    no('mv-abrir-frentes').addEventListener('click', () => abrirTodas(!algumaAberta()));
    no('mv-fundo').addEventListener('click', () => {
      claro = !claro;
      try { armazem.setItem(CHAVE_FUNDO, claro ? 'claro' : 'escuro'); } catch (_) { /* sem armazenamento */ }
      aplicarFundo();
    });
    no('mv-cotas').addEventListener('click', () => { verCotas = !verCotas; marcarVista(); desenhar(); });
    for (const [id, passo] of [['mv-menos', -1], ['mv-mais', 1]]) no(id).addEventListener('click', () => { if (cena && cena.zoom) cena.zoom(passo); });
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
    no('mv-salvar').addEventListener('click', () => { menu.fechar(); salvos.salvar(); });
    for (const id of ['mv-biblioteca-abrir', 'mv-biblioteca-inicio', 'mv-faixa-biblioteca']) no(id).addEventListener('click', () => { menu.fechar(); salvos.abrir(); });
    for (const [id, qual] of [['mv-ver-aberturas', 'aberturas'], ['mv-ver-pecas', 'lista'], ['mv-ver-movel', 'movel'], ['mv-ver-encaixes', 'encaixes'], ['mv-ver-propriedades', 'peca']]) no(id).addEventListener('click', () => mostrarPainel(qual));
    no('mv-cartao-fechar').addEventListener('click', recolher);
    no('mv-levar').addEventListener('click', () => { fechar(); const l = no('mv-pendentes'); if (l.scrollIntoView) l.scrollIntoView({ block: 'center' }); });
    if (doc.addEventListener) doc.addEventListener('keydown', e => {
      if (no('mv-camada').hidden) return;
      // com uma janela da biblioteca aberta as teclas não mexem no móvel
      if (salvos.aberto()) { if (e.key === 'Escape') { e.preventDefault(); salvos.fechar(); } return; }
      // com o menu aberto as teclas são dele; o Esc fecha só o menu
      if (menu.aberto()) { if (e.key === 'Escape') { e.preventDefault(); menu.fechar(true); } return; }
      const digitando = /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');
      if (e.key === 'Escape') {
        const naCena = !!(cena && cena.cancelar && cena.cancelar());
        if (naCena || baseArraste || borda) { desarmar(); cancelarArraste(); }
        else if (armada) { desarmar(); atualizar(); }
        else if (pedindoPar !== null) { pedindoPar = null; aviso(''); }
        // solta a peça; na tela estreita, depois recolhe a folha; por último sai da camada
        else if (sel !== null) { soltarSelecao(); atualizar(); }
        else if (estreito() && !recolhido) recolher();
        else if (ferr !== 'selecionar') escolherFerr('selecionar');
        else fechar();
      }
      else if (!digitando && (sel !== null || haBloqueadas()) && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) { e.preventDefault(); menuPeloTeclado(); }
      else if (!digitando && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        if (segunda() !== null) aviso('Com duas peças escolhidas nada é apagado: clique em uma só.');
        else apagar();
      }
      else if (!digitando && (e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'z') { e.preventDefault(); desfazer(); }
      else if (!digitando && !e.ctrlKey && !e.metaKey && !e.altKey && ATALHOS[String(e.key).toLowerCase()]) { e.preventDefault(); escolherFerr(ATALHOS[String(e.key).toLowerCase()]); }
    });

    // rascunho: a lista de frentes volta ao formulário mesmo antes de abrir a camada
    no('mv-camada').hidden = true;
    let guardado = null;
    try { guardado = Movel.restaurar(armazem.getItem(CHAVE)); } catch (_) { guardado = null; }
    if (guardado) {
      if (typeof guardado.movel.vinculo !== 'string') guardado.movel.vinculo = Salvos.novoVinculo(); // rascunho anterior à biblioteca
      const a = ajustado(guardado.movel);
      hist = Movel.historico(a.movel); envio.restaurarFeitos(guardado.feitos);
      // rascunho antigo (de antes das medidas elásticas) com folga vazia: já fica gravado ajustado
      if (a.texto) { avisoAoAbrir = a.texto; salvar(); }
    }
    const faixa = Biblioteca.ligar({ doc, deps: { inserir: tipo => inserir(tipo), soltar,
      encaixes: { desenhar: () => { if (hist) cartao.encaixes(); }, limpar: () => destacarEncaixe([]) } } });
    aplicarFundo();
    atualizar();

    return {
      abrirInicio,
      mostrar(frente) { no('mv-formulario').hidden = !FRENTES.includes(frente); },
      itemAdicionado(item) { envio.itemAdicionado(item); salvar(); }
    };
  }

  return { ligar, CHAVE };
});
