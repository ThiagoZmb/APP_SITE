// ==========================================================================
// Apresentação 3D no ambiente: camada em tela inteira (aba 3D de orcamentos.html). Só desenha o que
// ApresentacaoCena calcula, a partir de uma fotografia do formulário. Não grava nada do item; a única
// coisa lembrada no navegador é a cor de parede e de móvel. Textos sempre por textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(raiz, noNode ? require('./apresentacao_cena.js') : raiz.ApresentacaoCena,
    noNode ? require('./desenho3d.js') : raiz.Desenho3D,
    noNode ? require('./apresentacao_ambientes.js') : raiz.ApresentacaoAmbientes,
    noNode ? require('./apresentacao_cotas.js') : raiz.ApresentacaoCotas,
    noNode ? require('./apresentacao_importados.js') : raiz.ApresentacaoImportados,
    noNode ? require('../calculo/ambiente_passeio.js') : raiz.AmbientePasseio,
    noNode ? require('./apresentacao_realismo.js') : raiz.ApresentacaoRealismo,
    noNode ? require('../calculo/ambiente_motor.js') : raiz.AmbienteMotor,
    noNode ? require('./apresentacao_painel.js') : raiz.ApresentacaoPainel,
    noNode ? require('./apresentacao_pessoa.js') : raiz.ApresentacaoPessoa,
    noNode ? require('./apresentacao_armario.js') : raiz.ApresentacaoArmario,
    noNode ? require('./apresentacao_decoracao.js') : raiz.ApresentacaoDecoracao,
    noNode ? require('./gestos3d.js') : raiz.Gestos3D);
  if (noNode) module.exports = lib;
  else raiz.Apresentacao3D = lib;
})(typeof self !== 'undefined' ? self : this, function (raiz, Cena, D3, Ambientes, Cotas, Importados, Passeio, Realismo, Motor, Painel, Pessoa, Armario, Decoracao, Gestos) {
  'use strict';

  let baixarPessoa = null; // um carregador só por página: o arquivo da pessoa não é pedido duas vezes

  // pessoa no desenho (boneco e realista) em stand by (decisão do dono, 2026-12-04): nada foi apagado; para religar, true
  const PESSOA_ATIVA = false;

  const CHAVE_CORES = 'apresentacao3d_cores';
  const PAREDES = ['#e8e4dc', '#c9d4d6', '#d9c7b4', '#5b626b'];
  const MOVEIS = ['#f1eee8', '#b98a5e', '#6b4a35', '#3a3f45'];
  const CORES_FIXAS = { piso: '#a8957c', objeto: '#8d97a5', pessoa: '#5f6d80', trilho: '#5f6670' };
  // acabamentos do portal: [nome, cor, textura de madeira]
  const PORTAIS = [['Amadeirado claro', '#c49a6c', true], ['Amadeirado escuro', '#6b4630', true], ['Preto', '#232528', false], ['Branco', '#f1eee8', false]];
  // materiais dos ambientes: [cor, rugosidade, metal, opacidade, textura]
  const MATERIAIS = {
    gesso: ['#f4f2ee', 0.95], parede: [null, 0.9], 'piso-madeira': ['#b58a5e', 0.7, 0, 1, 'tabuas'], 'piso-porcelanato': ['#a7a299', 0.35, 0, 1, 'placas'],
    'piso-deck': ['#a89a84', 0.8, 0, 1, 'placas'], madeira: ['#9a6f49', 0.7, 0, 1, 'veios'], branco: ['#f3f1ec', 0.6], cinza: ['#6f747a', 0.7],
    pedra: ['#3d4044', 0.35], preto: ['#202226', 0.4, 0.2], inox: ['#c3c7cb', 0.35, 0.4], tecido: ['#c8c0b3', 0.98], almofada: ['#8f7f6c', 0.98],
    'madeira-clara': ['#d2ab7c', 0.7, 0, 1, 'veios'], 'madeira-escura': ['#7a4a2c', 0.65, 0, 1, 'veios'], luz: ['#fff6e2', 1],
    tapete: ['#a99f90', 1], planta: ['#55764a', 0.95], 'vidro-guarda': ['#a9cdd6', 0.1, 0, 0.3], ceu: ['#bcd8ef', 1], rasgo: ['#2b2d31', 0.8], trilho: ['#5f6670', 0.5, 0.35]
  };
  const ROTULO_CENARIO = { armario: 'Armário', divisoria: 'Divisória de ambientes', vao: 'Vão na parede' };
  const COR_SELECAO = '#ff7a1a', BORDA_SELECAO = 22; // mm de contorno em volta do móvel selecionado
  const DICA = 'Segure uma porta e arraste. Girar a vista: botão do meio ou Alt + arrastar (no toque, um dedo); com Shift desloca.';
  const DICA_ARMARIO = 'Segure uma porta e arraste. Ctrl + clique no armário (ou "Mover armário") para mudar o lugar dele. Girar a vista: botão do meio ou Alt + arrastar (no toque, um dedo); com Shift desloca.';
  const DICA_MOVENDO = 'Arraste o armário: passando do canto ele vai para a parede do lado; para cima, fica suspenso. Toque numa porta abre; Esc solta o armário. Girar a vista: botão do meio ou Alt + arrastar (no toque, um dedo).';
  const DURACAO_MS = 1200, DURACAO_ARRASTE_MS = 3000, FOV = 35; // mão amiga mais lenta: dá para ver uma porta puxar a outra

  const limitar = (v, a, b) => Math.min(Math.max(v, a), b);

  function lerCores() {
    try {
      const c = JSON.parse(raiz.localStorage.getItem(CHAVE_CORES));
      return { parede: limitar(c.parede | 0, 0, PAREDES.length - 1), movel: limitar(c.movel | 0, 0, MOVEIS.length - 1), portal: limitar(c.portal | 0, 0, PORTAIS.length - 1),
        medidas: c.medidas && typeof c.medidas === 'object' ? c.medidas : {}, lado: String(c.lado || ''), pessoa: Pessoa.escolhida(c.pessoa), ...Decoracao.preferencias(c) };
    } catch (_) { return { parede: 0, movel: 0, portal: 0, medidas: {}, lado: '', pessoa: Pessoa.escolhida(), ...Decoracao.preferencias() }; }
  }
  function guardarCores(c) {
    try { raiz.localStorage.setItem(CHAVE_CORES, JSON.stringify(c)); } catch (_) { /* navegador sem armazenamento */ }
  }

  function el(tag, props, filhos) {
    const e = document.createElement(tag);
    const p = props || {};
    if (p.classe) e.className = p.classe;
    if (p.texto != null) e.textContent = p.texto;
    Object.keys(p.attrs || {}).forEach(k => e.setAttribute(k, p.attrs[k]));
    if (p.ao) Object.keys(p.ao).forEach(k => e.addEventListener(k, p.ao[k]));
    (filhos || []).forEach(f => e.appendChild(f));
    return e;
  }
  const botao = (texto, ao, classe) => el('button', { texto, classe: classe || 'btn-mini', attrs: { type: 'button' }, ao: { click: ao } });
  const marcar = (b, ligado) => { b.classList.toggle('ativo', ligado); b.setAttribute('aria-pressed', String(ligado)); };

  let atual = null; // a apresentação aberta (no máximo uma)

  function abrir(dados, opcoes) {
    if (atual) return atual.pronto;
    const op = opcoes || {};
    const s = { fechado: false, limpar: [], dados, op };
    atual = s;
    const antes = document.activeElement;
    const fecharBtn = botao('✕', () => fechar(), 'btn-mini ap3d-fechar');
    fecharBtn.setAttribute('aria-label', 'Fechar a apresentação');
    const corpo = el('div', { classe: 'ap3d-corpo' });
    const raizEl = el('div', { classe: 'ap3d', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Apresentação 3D' } }, [
      el('div', { classe: 'ap3d-topo' }, [el('strong', { texto: op.titulo || 'Apresentação 3D' }), fecharBtn]),
      corpo
    ]);
    // o resto da página fica inerte enquanto a apresentação está aberta
    const outros = Array.from(document.body.children).map(f => [f, f.inert]);
    outros.forEach(([f]) => { f.inert = true; });
    document.body.appendChild(raizEl);
    // a página atrás não rola: senão aparecem duas barras, a dela e a do painel
    [document.documentElement, document.body].filter(e => e && e.style).forEach(e => {
      const rolagem = e.style.overflow || '';
      e.style.overflow = 'hidden';
      s.limpar.push(() => { e.style.overflow = rolagem; });
    });
    const tecla = e => {
      if (e.key !== 'Escape' || (e.target && e.target.className === 'ap3d-cota-campo')) return; // no campo da cota, o Esc só cancela a digitação
      e.stopPropagation();
      if (s.aoEsc && s.aoEsc()) return; // com móvel selecionado, o primeiro Esc só limpa a seleção
      fechar();
    };
    document.addEventListener('keydown', tecla, true);
    s.limpar.push(() => {
      document.removeEventListener('keydown', tecla, true);
      outros.forEach(([f, v]) => { f.inert = v; });
      raizEl.remove();
      if (antes && antes.focus) antes.focus();
    });
    fecharBtn.focus();

    if (dados && dados.falta) {
      corpo.appendChild(el('p', { classe: 'ap3d-falta', texto: dados.falta }));
      s.pronto = Promise.resolve(true);
      return s.pronto;
    }
    const falhar = msg => { if (!s.fechado) { fechar(); if (op.aoErro) op.aoErro(msg); } return false; };
    s.pronto = (async () => {
      if (!D3.webglDisponivel()) return falhar('Este navegador não tem WebGL: o 3D não está disponível (o 2D continua normal).');
      let T;
      try { T = await D3.carregarThree(); } catch (err) { return falhar(err.message || 'Falha ao carregar o 3D.'); }
      if (s.fechado) return false;
      try { montarTela(s, T, raizEl, corpo); } catch (err) { console.error('Apresentação 3D:', err); return falhar('Não foi possível iniciar o 3D neste navegador (WebGL).'); }
      return true;
    })();
    return s.pronto;
  }

  function fechar() {
    const s = atual;
    if (!s) return;
    atual = null;
    s.fechado = true;
    s.limpar.reverse().forEach(f => { try { f(); } catch (_) { /* já liberado */ } });
  }

  function montarTela(s, T, raizEl, corpo) {
    const escolhas = { cenario: null, abertura: null, folha: 0, invertido: false, paredeAParede: true, medidas: {}, lado: '', funcionamento: '' };
    const cores = lerCores();
    escolhas.lado = cores.lado;
    // cenário Armário com cômodo decorado; os objetos de dentro ligam e desligam em Aparência
    escolhas.realista = true;
    escolhas.objetos = cores.objetos;
    // largura vazia = automática (parede a parede ou com sobra); as demais medidas são lembradas no navegador
    escolhas.medidas = { peDireito: cores.medidas.peDireito, compFrente: cores.medidas.compFrente, compFundo: cores.medidas.compFundo };
    const v = { cena: null, cotas: true, pan: [0, 0, 0], conjunto: false, estado: [], pessoa: PESSOA_ATIVA, az: 28, el: 12, dist: 4000, distBase: 4000, raf: 0, anim: null, grupo: null, folhas: [], guardas: [], porId: new Map(), passeio: null, tempo: null, pedido: 0, falha: '', sel: [], contornos: [],
      armarioSel: false, armarioG: null, pessoaG: null, sombraArmario: null, foco: null };
    const leitor = Importados.leitor(s.op.lerAmbiente), teclas = new Set(), historico = Importados.historico();

    // ----- área do desenho e controles -----
    const palco = el('div', { classe: 'ap3d-palco' });
    const avisos = el('div', { classe: 'ap3d-avisos', attrs: { 'aria-live': 'polite' } });
    // todos os ambientes numa combobox só (as divisórias num grupo), para o painel ocupar menos
    const selCenario = el('select', { attrs: { 'aria-label': 'Cenário' } });
    const grupoCenario = el('div', { classe: 'ap3d-campo' }, [selCenario]);
    const selAbertura = el('select', { attrs: { 'aria-label': 'Abertura' } });
    const grupoAbertura = el('label', { classe: 'ap3d-campo', texto: '' }, [el('span', { texto: 'Abertura' }), selAbertura]);
    const selInst = el('select', { attrs: { 'aria-label': 'Instalação' } });
    const grupoInst = el('label', { classe: 'ap3d-campo' }, [el('span', { texto: 'Instalação' }), selInst]);
    let ultimaInstalacao = Ambientes.INSTALACOES[0].id;
    const selFolha = el('select', { attrs: { 'aria-label': 'Folha representada' } });
    const grupoFolha = el('label', { classe: 'ap3d-campo' }, [el('span', { texto: 'Folha' }), selFolha]);
    const bAbrir = botao('Abrir', () => { if (ehCorrer() && v.cena.funcionamento === 'mao-amiga') puxarAte(estaAberta() ? 0 : 1); else animar(estaAberta() ? fechado() : aberto()); }, 'btn-mini ap3d-abrir');
    const guia = el('input', { classe: 'ap3d-guia', attrs: { type: 'range', min: '0', max: '100', value: '0', 'aria-label': 'Mover todas as portas, de fechadas a abertas' } });
    const bParede = botao('Parede a parede', () => {
      escolhas.paredeAParede = !escolhas.paredeAParede;
      escolhas.medidas = { ...escolhas.medidas, largura: undefined };
      reconstruir();
      if (v.cena.ok) v.az = v.cena.vista.az;
      pedirQuadro();
    });
    const campos = {}, nomesCampos = {};
    const definirMedida = (chave, texto) => {
      const n = Math.round(Number(texto));
      escolhas.medidas = { ...escolhas.medidas, [chave]: n > 0 ? n : undefined };
      if (chave === 'largura') escolhas.paredeAParede = !(n > 0);
      else { cores.medidas = { ...cores.medidas, [chave]: escolhas.medidas[chave] }; guardarCores(cores); }
      reconstruir();
    };
    const campoMedida = (chave, rotulo) => {
      const i = el('input', { attrs: { type: 'number', step: '50', min: '0', inputmode: 'numeric', 'aria-label': `${rotulo} (mm)` } });
      i.addEventListener('change', () => definirMedida(chave, i['value']));
      campos[chave] = i;
      nomesCampos[chave] = el('span', { texto: rotulo });
      return el('label', { classe: 'ap3d-campo ap3d-medida' }, [nomesCampos[chave], i]);
    };
    const linhaMedidas = el('div', { classe: 'ap3d-medidas' }, [
      campoMedida('peDireito', 'Altura do teto'), campoMedida('largura', 'Largura'),
      campoMedida('compFrente', 'Comprimento'), campoMedida('compFundo', 'Comprimento')
    ]);
    const selLado = el('select', { attrs: { 'aria-label': 'Lado direito' } });
    const grupoLado = el('label', { classe: 'ap3d-campo' }, [el('span', { texto: 'Lado direito' }), selLado]);
    selLado.addEventListener('change', () => { escolhas.lado = cores.lado = selLado['value']; guardarCores(cores); reconstruir(); });
    const selFunc = el('select', { attrs: { 'aria-label': 'Funcionamento' } });
    const grupoFunc = el('label', { classe: 'ap3d-campo' }, [el('span', { texto: 'Funcionamento' }), selFunc]);
    selFunc.addEventListener('change', () => { escolhas.funcionamento = selFunc['value']; escolhas.abertura = null; v.estado = []; reconstruir(); });
    // Perfect Slim alinhado: com este botão ligado, a mão leva o conjunto inteiro de um lado para o outro
    const bConj = botao('Mover conjunto', () => { v.conjunto = !v.conjunto; atualizarControles(); });
    const dica = el('span', { classe: 'ap3d-dica', texto: DICA, attrs: { 'aria-live': 'polite' } });
    const bInverter = botao('Inverter lado', () => {
      escolhas.invertido = !escolhas.invertido; escolhas.abertura = null;
      if (s.dados.frente === 'Porta de Correr') v.estado = []; // outro lado: começa fechada
      reconstruir();
    });
    const bOutro = botao('Outro lado', () => { v.az += 180; pedirQuadro(); });
    const bPessoa = botao('Pessoa', () => { v.pessoa = !v.pessoa; marcar(bPessoa, v.pessoa); reconstruir(); });
    marcar(bPessoa, PESSOA_ATIVA);
    const selPessoa = el('select', { attrs: { 'aria-label': 'Pessoa' } }, Pessoa.PESSOAS.map(p => el('option', { texto: p.rotulo, attrs: { value: p.id } })));
    const grupoPessoa = el('label', { classe: 'ap3d-campo' }, [el('span', { texto: 'Pessoa' }), selPessoa]);
    bPessoa.hidden = grupoPessoa.hidden = !PESSOA_ATIVA;
    selPessoa['value'] = cores.pessoa;
    selPessoa.addEventListener('change', () => { cores.pessoa = selPessoa['value']; guardarCores(cores); reconstruir(); });

    const bolinhas = (rotulo, lista, chave) => {
      const botoes = lista.map((cor, i) => {
        const b = botao('', () => { cores[chave] = i; guardarCores(cores); pintar(); reconstruir(); }, 'ap3d-cor');
        b.style.background = cor;
        b.setAttribute('aria-label', `${rotulo} ${i + 1}`);
        return b;
      });
      const pintar = () => botoes.forEach((b, i) => marcar(b, cores[chave] === i));
      pintar();
      return el('div', { classe: 'ap3d-cores' }, [el('span', { texto: rotulo })].concat(botoes));
    };

    // cenário Armário: piso e objetos dentro do móvel
    const selPiso = el('select', { attrs: { 'aria-label': 'Piso' } },
      [['madeira', 'Madeira'], ['porcelanato', 'Porcelanato'], ['liso', 'Liso']].map(([id, texto]) => el('option', { texto, attrs: { value: id } })));
    const grupoPisoArmario = el('label', { classe: 'ap3d-campo' }, [el('span', { texto: 'Piso' }), selPiso]);
    selPiso['value'] = cores.pisoArmario;
    selPiso.addEventListener('change', () => { cores.pisoArmario = selPiso['value']; guardarCores(cores); reconstruir(); });
    const bObjetos = botao('Objetos no armário', () => { cores.objetos = escolhas.objetos = !cores.objetos; marcar(bObjetos, cores.objetos); guardarCores(cores); reconstruir(); });
    marcar(bObjetos, cores.objetos);
    grupoPisoArmario.hidden = bObjetos.hidden = true;

    const coresPortal = bolinhas('Portal', PORTAIS.map(p => p[1]), 'portal');
    // ----- ambiente importado: controles próprios -----
    const mudarImportado = muda => { if (escolhas.importado) { escolhas.importado = { ...escolhas.importado, ...muda(escolhas.importado) }; reconstruir(); } };
    const imp = Importados.controles({
      el, botao, teclas, aoAndar: () => pedirQuadro(),
      aoMedida: (chave, n) => mudarImportado(i => ({ medidas: { ...i.medidas, [chave]: n > 0 ? n : undefined } })),
      aoPiso: id => mudarImportado(() => ({ piso: id }))
    });
    // árvore dos objetos: o nome seleciona, o olho mostra ou esconde (um passo no histórico, mesmo no grupo)
    const objetos = Painel.arvore({
      el, botao,
      aoSelecionar: proxima => selecionar(Importados.selecaoValida(proxima(v.sel), v.cena.importado && v.cena.importado.moveis)),
      aoVisivel: (ids, ligar) => editar(e => (ligar ? { ...e, ocultos: e.ocultos.filter(x => !ids.includes(x)) } : Importados.apagar(e, ids)))
    });
    // mover e apagar valem só enquanto a apresentação está aberta; cada mudança entra no histórico
    const estadoDosMoveis = () => ({ deslocados: escolhas.importado.deslocados || {}, ocultos: escolhas.importado.ocultos });
    function editar(muda) {
      if (!escolhas.importado) return;
      const antes = estadoDosMoveis();
      historico.guardar(antes);
      mudarImportado(() => muda(antes));
    }
    const apagarSelecao = () => { if (v.sel.length) editar(e => Importados.apagar(e, v.sel)); };
    const desfazer = () => { const e = historico.desfazer(); if (e) mudarImportado(() => e); };
    const bApagar = botao('Apagar', apagarSelecao);
    const bLimpar = botao('Limpar seleção', () => selecionar([]));
    const bDesfazer = botao('Desfazer', desfazer);
    const bOriginal = botao('Voltar ao original', () => editar(() => ({ deslocados: {}, ocultos: [] })));
    const dicaSelecao = el('span', { classe: 'ap3d-dica', texto: 'Clique no nome para selecionar (Ctrl soma). No desenho, use Ctrl + clique. Arraste o selecionado para mover; Delete apaga. As mudanças valem até fechar o 3D.' });
    const contagem = el('span', { classe: 'ap3d-contagem', attrs: { 'aria-live': 'polite' } });
    const abaObjetos = el('div', { classe: 'ap3d-aba-painel ap3d-aba-objetos' }, [dicaSelecao, objetos.raiz,
      el('div', { classe: 'ap3d-rodape' }, [contagem, el('div', { classe: 'ap3d-linha' }, [bApagar, bLimpar, bDesfazer, bOriginal])])]);
    const bPassear = botao('Passear', () => { if (v.passeio) sairDoPasseio(); else passear(); });
    const bCotas = botao('Cotas', () => { v.cotas = !v.cotas; marcar(bCotas, v.cotas); pedirQuadro(); });
    marcar(bCotas, v.cotas);
    // cenário Armário: mudar o móvel de parede (o botão vale como o Ctrl + clique, para o toque)
    const bMover = botao('Mover armário', () => selecionarArmario(!v.armarioSel));
    const bVoltar = botao('Voltar ao lugar', () => { escolhas.armario = null; v.foco = null; reconstruir(); olharDeFrente(); });
    bMover.hidden = bVoltar.hidden = true;
    // botões de vista: sempre à mão, junto do desenho
    const barra = el('div', { classe: 'ap3d-barra', attrs: { role: 'toolbar', 'aria-label': 'Vista' } }, [
      botao('Frente', () => vista(naParede(0), 4)), botao('Perspectiva', () => { if (v.cena.ok) vista(naParede(v.cena.vista.az), v.cena.vista.el); }), bOutro, bPassear, bMover, bVoltar, bPessoa, bCotas,
      botao('Tela cheia', () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (raizEl.requestFullscreen) raizEl.requestFullscreen().catch(() => { /* navegador recusou */ });
      })
    ]);

    // barra de baixo: só o que se usa o tempo todo; as configurações ficam no painel lateral
    const controles = el('div', { classe: 'ap3d-controles' }, [
      el('div', { classe: 'ap3d-linha' }, [bAbrir, el('span', { texto: 'Fechadas' }), guia, el('span', { texto: 'Abertas' }), dica])
    ]);
    const secao = (titulo, filhos, aberta) => Painel.secao({ el, botao }, titulo, filhos, aberta);
    const sCenario = secao('Cenário', [grupoCenario, grupoInst, grupoLado, bParede, coresPortal], true);
    const sPortas = secao('Portas', [grupoFunc, grupoAbertura, grupoFolha, bInverter]);
    const sMedidas = secao('Medidas (mm)', [linhaMedidas, imp.medidas]);
    const sAparencia = secao('Aparência', [bolinhas('Parede', PAREDES, 'parede'), bolinhas('Móvel', MOVEIS, 'movel'), grupoPisoArmario, bObjetos, imp.piso, grupoPessoa]);
    const abasPainel = Painel.abas({ el, botao }, [
      { id: 'ambiente', rotulo: 'Ambiente', painel: el('div', { classe: 'ap3d-aba-painel' }, [sCenario.raiz, sPortas.raiz, sMedidas.raiz, sAparencia.raiz]) },
      { id: 'objetos', rotulo: 'Objetos', painel: abaObjetos }
    ]);
    const painel = el('aside', { classe: 'ap3d-painel', attrs: { 'aria-label': 'Configurações da apresentação' } }, [abasPainel.raiz]);
    const bPainel = botao('Painel', () => { painel.hidden = !painel.hidden; marcar(bPainel, !painel.hidden); }, 'btn-mini ap3d-bpainel');
    marcar(bPainel, true);
    controles.children[0].append(bConj, bPainel);
    corpo.append(el('div', { classe: 'ap3d-principal' }, [barra, avisos, palco, controles]), painel);

    // ----- Three.js -----
    const renderer = new T.WebGLRenderer({ antialias: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const mundo = new T.Scene();
    const FUNDO = '#2a303a';
    mundo.background = new T.Color(FUNDO);
    const camera = new T.PerspectiveCamera(FOV, 1, 20, 200000);
    mundo.add(new T.HemisphereLight(0xffffff, 0x55504a, 0.75));
    const sol = new T.DirectionalLight(0xffffff, 0.6);
    const SOL = [2200, 5000, 4200];
    sol.position.set(...SOL);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -6000, right: 6000, top: 6000, bottom: -6000, near: 500, far: 16000 });
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 4;
    mundo.add(sol);
    const lado = new T.DirectionalLight(0xffffff, 0.22);
    lado.position.set(-3500, 1800, -2500);
    mundo.add(lado);
    const tela = renderer.domElement;
    palco.appendChild(tela);
    const leve = !!(raiz.matchMedia && raiz.matchMedia('(pointer: coarse)').matches); // celular e tablet: sombra menor
    const realismo = Realismo.criar(T, { renderer, mundo, sol, lado, leve });
    if (realismo) s.limpar.push(() => realismo.liberar());
    const forcaDoSol = sol.intensity;

    // ----- cotas: linhas e textos por cima do desenho, projetados a cada quadro -----
    const SVG = 'http://www.w3.org/2000/svg';
    const camadaCotas = el('div', { classe: 'ap3d-cotas' });
    const riscos = document.createElementNS(SVG, 'svg');
    camadaCotas.appendChild(riscos);
    palco.appendChild(camadaCotas);
    palco.appendChild(imp.cruzeta);
    // passeio com o mouse preso: mira no centro e uma linha de ajuda
    const alvoCentral = el('div', { classe: 'ap3d-mira', attrs: { 'aria-hidden': 'true' } });
    const ajudaPasseio = el('div', { classe: 'ap3d-ajuda-passeio', attrs: { 'aria-live': 'polite' } });
    alvoCentral.hidden = ajudaPasseio.hidden = true;
    palco.append(alvoCentral, ajudaPasseio);
    const travada = () => document.pointerLockElement === tela;
    let semTrava = false; // o navegador recusou: arrastar continua olhando
    function prenderMouse() {
      if (leve || !tela.requestPointerLock) { semTrava = true; return; }
      try { const r = tela.requestPointerLock(); if (r && r.catch) r.catch(() => { /* avisado por pointerlockerror */ }); }
      catch (_) { semTrava = true; }
    }
    const soltarMouse = () => { if (travada() && document.exitPointerLock) document.exitPointerLock(); };
    function atualizarPasseio() {
      alvoCentral.hidden = !(v.passeio && travada());
      imp.cruzeta.hidden = !v.passeio || travada();
      ajudaPasseio.hidden = !v.passeio;
      ajudaPasseio.textContent = travada() ? 'Mouse olha · WASD ou setas andam · clique abre a porta · Esc solta o mouse'
        : leve || semTrava ? 'Arraste para olhar · WASD, setas ou os botões andam'
          : 'Clique no desenho para olhar com o mouse · Esc sai do passeio';
    }
    const mudouATrava = () => { if (travada()) semTrava = false; else teclas.clear(); atualizarPasseio(); };
    const falhouATrava = () => { semTrava = true; atualizarPasseio(); };
    const olharMouse = e => {
      if (!v.passeio || !travada()) return;
      v.passeio = Importados.olharComMouse(v.passeio, e.movementX, e.movementY);
      pedirQuadro();
    };
    const doMouse = [['pointerlockchange', mudouATrava], ['pointerlockerror', falhouATrava], ['mousemove', olharMouse]];
    doMouse.forEach(([t, f]) => document.addEventListener(t, f));
    s.limpar.push(() => { soltarMouse(); doMouse.forEach(([t, f]) => document.removeEventListener(t, f)); });
    const marcas = new Map(); // id -> { linha, rotulo, editando }

    function criarMarca() {
      const linha = document.createElementNS(SVG, 'path');
      riscos.appendChild(linha);
      const marca = { linha, rotulo: el('button', { classe: 'ap3d-cota', attrs: { type: 'button' } }), editando: false, cota: null };
      marca.rotulo.addEventListener('click', () => digitar(marca));
      camadaCotas.appendChild(marca.rotulo);
      return marca;
    }
    function digitar(marca) { // clicar numa cota do ambiente troca o texto por um campo
      const c = marca.cota;
      if (!c || !c.chave || marca.editando) return;
      marca.editando = true;
      const campo = el('input', { classe: 'ap3d-cota-campo', attrs: { type: 'number', step: '50', min: '0', inputmode: 'numeric', 'aria-label': 'Nova medida (mm)' } });
      campo['value'] = String(c.medida);
      campo.style.left = marca.rotulo.style.left; campo.style.top = marca.rotulo.style.top;
      camadaCotas.appendChild(campo);
      let fim = false;
      const sair = gravar => {
        if (fim) return;
        fim = true; marca.editando = false;
        const texto = campo['value'];
        campo.remove();
        if (gravar && Number(texto) !== c.medida) definirMedida(c.chave, texto);
        pedirQuadro();
      };
      campo.addEventListener('keydown', e => { if (e.key === 'Enter') sair(true); if (e.key === 'Escape') sair(false); });
      campo.addEventListener('blur', () => sair(true));
      campo.focus(); campo.select();
    }
    function desenharCotas() {
      const lista = v.cotas && !v.passeio && v.cena && v.cena.ok ? Cotas.cotas(v.cena, v.cena.plano ? v.estado : null) : [];
      const t = palco.getBoundingClientRect();
      const naTelaCota = p => {
        const q = new T.Vector3(p[0], p[1], p[2]).applyMatrix4(camera.matrixWorldInverse);
        if (q.z > -camera.near) return null; // atrás da câmera
        q.applyMatrix4(camera.projectionMatrix);
        return [(q.x + 1) / 2 * t.width, (1 - q.y) / 2 * t.height];
      };
      const vivos = new Set();
      lista.forEach(c => {
        const a = naTelaCota(c.de), b = naTelaCota(c.ate);
        if (!a || !b) return;
        vivos.add(c.id);
        let m = marcas.get(c.id);
        if (!m) { m = criarMarca(); marcas.set(c.id, m); }
        m.cota = c;
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len * 6, ny = dx / len * 6; // tracinhos nas pontas
        m.linha.setAttribute('d', `M${a[0]} ${a[1]}L${b[0]} ${b[1]}M${a[0] - nx} ${a[1] - ny}L${a[0] + nx} ${a[1] + ny}M${b[0] - nx} ${b[1] - ny}L${b[0] + nx} ${b[1] + ny}`);
        m.linha.setAttribute('class', c.id.startsWith('amb-') ? 'ambiente' : 'porta');
        m.rotulo.textContent = c.texto;
        m.rotulo.className = `ap3d-cota ${c.id.startsWith('amb-') ? 'ambiente' : 'porta'}${c.chave ? ' editavel' : ''}`;
        m.rotulo.disabled = !c.chave;
        m.rotulo.title = c.chave ? 'Clique para digitar outra medida' : '';
        m.rotulo.style.left = `${limitar((a[0] + b[0]) / 2, 66, t.width - 66)}px`;
        m.rotulo.style.top = `${limitar((a[1] + b[1]) / 2, 14, t.height - 14)}px`;
      });
      marcas.forEach((m, id) => { if (!vivos.has(id) && !m.editando) { m.linha.remove(); m.rotulo.remove(); marcas.delete(id); } });
    }

    function soltarGrupo() {
      if (!v.grupo) return;
      v.grupo.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        // as texturas da pessoa valem a apresentação inteira (userData.manter) e saem no fechamento
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map && !(m.map.userData && m.map.userData.manter)) m.map.dispose(); m.dispose(); });
      });
      mundo.remove(v.grupo);
      v.grupo = null;
      v.folhas = [];
      v.guardas = [];
      v.porId = new Map();
      v.contornos = [];
      v.armarioG = v.pessoaG = v.sombraArmario = null;
    }
    s.limpar.push(() => {
      if (v.raf) cancelAnimationFrame(v.raf);
      v.raf = 0; v.anim = null;
      if (v.obs) v.obs.disconnect();
      if (document.fullscreenElement === raizEl) document.exitFullscreen();
      soltarGrupo();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch (_) { /* já perdido */ }
      if (tela.remove) tela.remove();
    });

    function parteDaPessoa(c) {
      const geom = c.forma === 'cone' ? new T.CylinderGeometry(c.w / 2, c.w / 2 * c.base, c.h, 24) : new T.SphereGeometry(c.w / 2, 24, 18);
      if (c.forma === 'cone') geom.scale(1, 1, c.d / c.w); else geom.scale(1, c.h / c.w, c.d / c.w);
      const m = new T.Mesh(geom, new T.MeshStandardMaterial({ color: new T.Color(c.cor), roughness: 0.85, metalness: 0 }));
      m.position.set(c.x, c.y, c.z);
      if (c.inclinado) m.rotation.z = c.inclinado * Math.PI / 180;
      m.castShadow = true; m.receiveShadow = true;
      return m;
    }
    // objetos e peças do cômodo (cenário Armário): sem contorno; a malha vai direto, para o "oculta" valer no toque
    function pecaDeDecoracao(c) {
      if (c.forma !== 'caixa') return parteDaPessoa(c);
      const m = new T.Mesh(new T.BoxGeometry(c.w, c.h, c.d), new T.MeshStandardMaterial({ color: new T.Color(c.cor), roughness: 0.85, metalness: 0 }));
      m.position.set(c.x, c.y, c.z);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    }
    function caixaDoAmbiente(c) {
      if (c.papel === 'pessoa') return parteDaPessoa(c);
      if (c.papel === 'deco') return pecaDeDecoracao(c);
      if (c.secao) { // trilho com a seção desenhada no cadastro: a mesma malha extrudada dos perfis
        const malhas = D3.criarMalhas(T, [c]);
        // não recebe sombra: o mapa tem uns 3 mm por ponto, maior que as paredes do trilho, e viraria um borrão listrado
        malhas.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
        return malhas;
      }
      const cor = c.biblioteca && c.cor ? c.cor : c.papel === 'parede' ? PAREDES[cores.parede] : c.papel === 'movel' ? MOVEIS[cores.movel] : CORES_FIXAS[c.papel];
      const geom = new T.BoxGeometry(c.w, c.h, c.d);
      const m = new T.Mesh(geom, new T.MeshStandardMaterial({ color: new T.Color(cor),
        roughness: c.biblioteca ? c.rugosidade : 0.9, metalness: c.biblioteca ? c.metal : c.papel === 'trilho' ? 0.35 : 0 }));
      m.position.set(c.x, c.y, c.z);
      m.receiveShadow = true;
      m.castShadow = c.papel !== 'parede' && c.papel !== 'piso';
      const g = new T.Group();
      g.add(m);
      // no Armário realista o móvel se distingue pela luz; sem o realismo o contorno continua
      if (c.papel === 'objeto' || (c.papel === 'movel' && !(realismo && v.cena.armario))) {
        const l = new T.LineSegments(new T.EdgesGeometry(geom), new T.LineBasicMaterial({ color: 0x3a3f45, transparent: true, opacity: 0.45 }));
        l.position.copy(m.position);
        g.add(l);
      }
      return g;
    }

    // texturas desenhadas na hora (sem imagem externa); medidas em mm viram repetições
    function textura(tipo, cor, largura, altura) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const g = cv.getContext('2d');
      g.fillStyle = cor; g.fillRect(0, 0, 256, 256);
      const risco = (x, y, w, h, alfa) => { g.fillStyle = `rgba(40,25,10,${alfa})`; g.fillRect(x, y, w, h); };
      let lado = 1200; // mm cobertos por um desenho
      if (tipo === 'placas') { risco(0, 0, 256, 2, 0.22); risco(0, 0, 2, 256, 0.22); }
      else if (tipo === 'tabuas') {
        for (let i = 0; i < 8; i++) { risco(0, i * 32, 256, 1, 0.35); risco((i * 97) % 256, i * 32, 2, 32, 0.35); risco(0, i * 32 + 1, 256, 31, (i * 37 % 5) * 0.025); }
      } else { lado = 700; for (let i = 0; i < 46; i++) risco((i * 53) % 256, 0, 1 + (i % 3), 256, 0.03 + (i % 4) * 0.025); }
      const t = new T.CanvasTexture(cv);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(Math.max(0.2, largura / lado), Math.max(0.2, altura / lado));
      t.anisotropy = 4;
      return t;
    }
    // vista da varanda para o mar, desenhada na hora no lugar do céu liso; horizonte à altura dos olhos (1500 mm do piso)
    function vistaDoMar(largura, altura) {
      const cv = document.createElement('canvas');
      cv.width = 2048;
      cv.height = Math.round(limitar(2048 * altura / largura, 384, 2048));
      const g = cv.getContext('2d'), W = cv.width, H = cv.height;
      const px = W / largura, py = H / altura; // pixels por mm
      const h = H * limitar(1 - 1500 / altura, 0.15, 0.7);
      let semente = 7;
      const sorte = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; }; // sempre o mesmo desenho
      const faixa = (y0, y1, paradas) => {
        const grad = g.createLinearGradient(0, y0, 0, y1);
        paradas.forEach(([p, cor]) => grad.addColorStop(p, cor));
        g.fillStyle = grad; g.fillRect(0, y0, W, y1 - y0);
      };
      const elipse = (x, y, rx, ry, cor) => { g.fillStyle = cor; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
      faixa(0, h, [[0, '#4f93d6'], [0.65, '#9cc9ee'], [1, '#e6f2f9']]);                       // céu
      elipse(W * 0.78, h * 0.28, 150 * px, 150 * py, 'rgba(255,246,214,.35)');
      elipse(W * 0.78, h * 0.28, 80 * px, 80 * py, '#fff7da');                                 // sol
      for (let n = 0; n < Math.round(largura / 900); n++) {                                    // nuvens
        const x = sorte() * W, y = h * (0.12 + sorte() * 0.55), r = (180 + sorte() * 260) * px;
        for (let k = 0; k < 6; k++) elipse(x + (k - 2.5) * r * 0.45, y + (sorte() - 0.5) * r * 0.2, r * (0.35 + sorte() * 0.3), r * (0.1 + sorte() * 0.08), 'rgba(255,255,255,.55)');
      }
      faixa(h, H, [[0, '#2f6f93'], [0.35, '#1f86a3'], [0.75, '#37adb4'], [1, '#7ed0c6']]);     // mar
      g.fillStyle = '#4d6f77';                                                                 // ilha e morro ao longe
      [[0.14, 700, 230], [0.2, 420, 130], [0.93, 1100, 330]].forEach(([fx, lw, lh]) => {
        const x = W * fx, w = lw * px, a = lh * py;
        g.beginPath(); g.moveTo(x - w, h); g.quadraticCurveTo(x - w * 0.35, h - a * 1.5, x, h - a * 0.8); g.quadraticCurveTo(x + w * 0.4, h - a, x + w, h); g.fill();
      });
      for (let n = 0; n < 900; n++) {                                                          // ondas: miúdas ao longe, largas perto
        const d = sorte(), y = h + (H - h) * d * d, comp = (20 + d * 220) * px * (0.4 + sorte());
        g.fillStyle = `rgba(255,255,255,${0.12 + sorte() * 0.3})`;
        g.fillRect(sorte() * W, y, comp, Math.max(1, (3 + d * 12) * py));
      }
      for (let n = 0; n < 220; n++) {                                                          // brilho do sol na água
        const d = sorte(), y = h + (H - h) * d;
        g.fillStyle = 'rgba(255,248,220,.5)';
        g.fillRect(W * 0.78 + (sorte() - 0.5) * (120 + d * 900) * px, y, (15 + sorte() * 60) * px, Math.max(1, 6 * py));
      }
      const bx = W * 0.4, by = h + (H - h) * 0.14, b = 170 * px;                               // veleiro
      g.fillStyle = '#f7f4ee';
      g.beginPath(); g.moveTo(bx, by - 380 * py); g.lineTo(bx + b * 0.8, by - 40 * py); g.lineTo(bx, by - 40 * py); g.fill();
      g.beginPath(); g.moveTo(bx - b * 0.12, by - 300 * py); g.lineTo(bx - b * 0.65, by - 40 * py); g.lineTo(bx - b * 0.12, by - 40 * py); g.fill();
      g.fillStyle = '#33424d';
      g.beginPath(); g.moveTo(bx - b, by - 30 * py); g.lineTo(bx + b, by - 30 * py); g.lineTo(bx + b * 0.65, by + 40 * py); g.lineTo(bx - b * 0.7, by + 40 * py); g.fill();
      const tex = new T.CanvasTexture(cv);
      tex.anisotropy = 4;
      return tex;
    }
    function pecaDoAmbiente(c) {
      const portal = c.material === 'portal';
      const base = portal ? [PORTAIS[cores.portal][1], 0.6, 0, 1, PORTAIS[cores.portal][2] ? 'veios' : null] : MATERIAIS[c.material] || MATERIAIS.cinza;
      const [cor, rugosidade, metal, opacidade, desenho] = [base[0] || PAREDES[cores.parede], base[1], base[2] || 0, base[3] === undefined ? 1 : base[3], base[4]];
      const mat = c.material === 'ceu' || c.material === 'luz'
        ? new T.MeshBasicMaterial({ color: new T.Color(cor) })
        : new T.MeshStandardMaterial({ color: new T.Color(desenho ? '#ffffff' : cor), roughness: rugosidade, metalness: metal, transparent: opacidade < 1, opacity: opacidade, depthWrite: opacidade >= 1 });
      if (c.material === 'ceu') {
        mat.map = vistaDoMar(c.w, c.h);
        mat.color.set('#ffffff');
      }
      if (desenho) {
        const piso = c.h === 0;
        mat.map = textura(desenho, cor, piso ? c.w : Math.max(c.w, c.d), piso ? c.d : c.h);
      }
      // o forro e as paredes do cômodo têm uma face só: vistos por fora, somem e não tapam a vista
      if (c.material === 'gesso') { mat.emissive = new T.Color('#6e6b65'); }
      let geom;
      if (c.forma === 'plano') {
        const eixo = c.normal[1], sinal = c.normal[0] === '+' ? 1 : -1;
        geom = new T.PlaneGeometry(eixo === 'x' ? c.d : c.w, eixo === 'y' ? c.d : c.h);
        if (eixo === 'x') geom.rotateY(sinal * Math.PI / 2);
        else if (eixo === 'y') geom.rotateX(-sinal * Math.PI / 2);
        else if (sinal < 0) geom.rotateY(Math.PI);
      } else if (c.forma === 'cilindro') {
        const noZ = c.eixo === 'z';
        const noX = c.eixo === 'x', diametro = noX ? c.d : c.w;
        geom = new T.CylinderGeometry(diametro / 2, diametro / 2, noZ ? c.d : noX ? c.w : c.h, 28);
        if (noZ) geom.rotateX(Math.PI / 2);
        else if (noX) geom.rotateZ(Math.PI / 2);
        else if (v.cena.importado && c.movelId) geom.scale(1, 1, c.d / c.w); // móvel redondo achatado
      } else if (c.forma === 'esfera') {
        geom = new T.SphereGeometry(c.w / 2, 24, 16);
        geom.scale(1, c.h / c.w, c.d / c.w);
      } else geom = new T.BoxGeometry(c.w, c.h, c.d);
      const m = new T.Mesh(geom, mat);
      m.position.set(c.x, c.y, c.z);
      m.receiveShadow = c.material !== 'ceu';
      m.castShadow = c.forma !== 'plano' && c.papel !== 'parede' && c.material !== 'luz' && opacidade >= 1;
      if (c.material === 'luz') m.receiveShadow = false;
      return m;
    }

    function estrias(largura) {
      const cv = document.createElement('canvas');
      cv.width = 64; cv.height = 4;
      const g = cv.getContext('2d');
      for (let x = 0; x < 64; x++) {
        const luz = Math.round(150 + 105 * Math.abs(Math.sin(x / 64 * Math.PI * 4)));
        g.fillStyle = `rgb(${luz},${luz},${luz})`; g.fillRect(x, 0, 1, 4);
      }
      const t = new T.CanvasTexture(cv);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(Math.max(1, largura / 120), 1); // quatro estrias a cada 120 mm
      return t;
    }

    // palha indiana (sextavada): uma célula de 14 mm em tons de cinza, tingida pela cor da folha.
    // Pares de fios na vertical e na horizontal e um fio em cada diagonal, que cortam os cantos do furo (octógono).
    function tramaPalha(w, h) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 128;
      const g = cv.getContext('2d');
      g.fillStyle = 'rgb(105,105,105)'; g.fillRect(0, 0, 128, 128); // o fundo dos furos
      g.strokeStyle = 'rgb(205,205,205)'; g.lineWidth = 17;
      g.beginPath();
      for (const d of [-192, -64, 64, 192]) { g.moveTo(d, 0); g.lineTo(d + 128, 128); g.moveTo(d + 128, 0); g.lineTo(d, 128); }
      g.stroke();
      // dois fios por direção, com um vão fino entre eles (o par se completa na célula vizinha), trançados
      g.fillStyle = 'rgb(235,235,235)'; for (const x of [5, 109]) g.fillRect(x, 0, 14, 128);
      g.fillStyle = 'rgb(220,220,220)'; for (const y of [5, 109]) g.fillRect(0, y, 128, 14);
      g.fillStyle = 'rgb(250,250,250)'; g.fillRect(5, 5, 14, 14); g.fillRect(109, 109, 14, 14); // onde o fio vertical passa por cima
      const t = new T.CanvasTexture(cv);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(Math.max(1, w / 14), Math.max(1, h / 14));
      t.anisotropy = 16;
      return t;
    }

    // pessoa realista: enquanto o arquivo não chega (ou se falhar) fica o boneco
    const prontas = new Map(), pedidas = new Set(), desenhosDaPessoa = new Map();
    const limparPessoa = () => desenhosDaPessoa.forEach(c => c.forEach(t => t.dispose()));
    s.limpar.push(limparPessoa);
    function pedirPessoa(id) {
      if (pedidas.has(id)) return;
      pedidas.add(id);
      if (!baixarPessoa) baixarPessoa = Pessoa.carregador(document);
      baixarPessoa(id).then(dados => {
        pedidas.delete(id);
        if (!dados || s.fechado) return;
        prontas.set(id, dados);
        if (v.pessoa && cores.pessoa === id && v.grupo) { construir(); pedirQuadro(); }
      });
    }
    function porPessoa(id, dados, onde) {
      if (!desenhosDaPessoa.has(id)) desenhosDaPessoa.set(id, new Map());
      const g = Pessoa.montar(T, dados, { cache: desenhosDaPessoa.get(id), aoCarregar: () => pedirQuadro(), srgb: !!realismo });
      g.position.set(onde.x, onde.y, onde.z);
      v.grupo.add(g);
      v.pessoaG = g;
    }

    function construir() {
      soltarGrupo();
      v.grupo = new T.Group();
      // sem o realismo não há o que refletir: metal alto ficaria preto
      const contido = c => (!realismo && (c.biblioteca || c.reflexo !== undefined) ? { ...c, metal: Math.min(c.metal, 0.3) } : c);
      const onde = Pessoa.posicao(v.cena.ambiente), modelo = v.pessoa && onde ? prontas.get(cores.pessoa) : null;
      if (v.cena.armario) { v.armarioG = new T.Group(); v.grupo.add(v.armarioG); } // móvel, trilhos e folhas num grupo só
      if (v.pessoa && onde && !modelo) pedirPessoa(cores.pessoa);
      v.cena.ambiente.filter(c => c.papel !== 'pessoa' || (v.pessoa && !modelo)).forEach(c => {
        const m = c.material ? pecaDoAmbiente(c) : caixaDoAmbiente(contido(c));
        if (c.papel === 'guarda' || c.noFundo) v.guardas.push({ m, z: c.z });
        if (c.movelId || c.papel === 'pessoa') m.traverse(o => { if (c.movelId) o.userData.movel = c.movelId; else o.userData.pessoa = true; });
        if (c.doArmario) m.traverse(o => { o.userData.armario = true; if (o.isMesh && c.id.startsWith('movel-')) o.userData.contornavel = true; });
        if (c.oculta) m.visible = false;
        v.porId.set(c.id, m);
        (c.doArmario ? v.armarioG : v.grupo).add(m);
      });
      v.cena.folhas.forEach((f, i) => {
        const pivo = new T.Group();
        const dentro = D3.criarMalhas(T, f.caixas.map(c => (c.papel === 'movel' ? { ...c, cor: MOVEIS[cores.movel] } : contido(c))));
        dentro.traverse(o => { o.userData.folha = i; if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; if (o.userData.listras) o.material.map = estrias(o.userData.listras); if (o.userData.trama) o.material.map = tramaPalha(o.userData.trama.w, o.userData.trama.h); } });
        if (v.armarioG) dentro.traverse(o => { o.userData.armario = true; });
        pivo.add(dentro);
        (v.armarioG || v.grupo).add(pivo);
        v.folhas.push({ pivo, dentro });
      });
      if (modelo) porPessoa(cores.pessoa, modelo, onde);
      if (realismo) realismo.construido({ grupo: v.grupo, pecas: v.cena.ambiente, porId: v.porId, folhas: v.folhas });
      if (realismo && v.cena.armario) {
        realismo.armario({ porId: v.porId, pecas: v.cena.ambiente, piso: cores.pisoArmario, corMovel: cores.movel });
        v.sombraArmario = realismo.apoio(v.grupo);
        luzDeDentro();
      }
      // no Armário o que sobra por fora das paredes fica no tom delas, sem vazio escuro
      mundo.background.set(v.cena.armario ? new T.Color(PAREDES[cores.parede]).multiplyScalar(0.86) : FUNDO);
      sol.position.set(...SOL); // no Armário, porArmario troca pela luz de janela
      sol.intensity = forcaDoSol * (v.cena.armario ? 1.2 : 1);
      porArmario();
      mundo.add(v.grupo);
      aplicarPoses();
      contornar();
    }

    function luzDeDentro() { // luz suave no alto do armário, que anda junto com ele
      const sala = v.cena.armario.sala;
      const luz = new T.PointLight(new T.Color('#ffd9a8').convertSRGBToLinear(), 0.45, Math.max(1200, (sala.yMax - sala.yMin) * 1.1), 1);
      luz.position.set(0, sala.yMax - 90, -sala.P * 0.4);
      v.armarioG.add(luz);
    }

    // ----- armário fora do lugar -----
    function porArmario() {
      const a = v.cena.armario;
      if (!a || !v.armarioG) return;
      v.armarioG.position.set(a.t.x, a.t.y, a.t.z);
      v.armarioG.rotation.y = a.t.angulo * Math.PI / 180;
      sol.position.set(...Decoracao.solDoArmario(a.t.angulo));
      if (v.sombraArmario) v.sombraArmario(Armario.apoio(a.sala, a.estado));
    }
    function reposicionar() { // durante o arraste: refaz as contas e só muda de lugar o que já está montado
      v.cena = Cena.montar(s.dados, escolhas);
      porArmario();
      v.cena.ambiente.filter(c => c.papel === 'deco').forEach(c => { const m = v.porId.get(c.id); if (m) m.visible = !c.oculta; });
      v.cena.ambiente.filter(c => c.papel === 'pessoa').forEach(c => { const m = v.porId.get(c.id); if (m) m.position.set(c.x, c.y, c.z); });
      const onde = Pessoa.posicao(v.cena.ambiente);
      if (v.pessoaG && onde) v.pessoaG.position.set(onde.x, onde.y, onde.z);
      aplicarPoses();
    }
    const noMundo = p => (v.cena.armario ? Armario.paraMundo(v.cena.armario.t, p) : p);
    const noArmario = p => (v.cena.armario ? Armario.paraLocal(v.cena.armario.t, p) : p);
    // az pensado para a parede do fundo, levado para a parede em que o armário está
    const naParede = az => (v.cena.armario ? Armario.azimute(v.cena.armario.estado.parede, az) : az);
    function olharDeFrente() { // só se a vista de agora mostraria as costas ou o lado do armário
      const a = v.cena.armario;
      if (!a || Armario.veDeFrente(a.estado.parede, v.az)) return;
      vista(naParede(v.cena.vista.az), v.cena.vista.el);
    }
    function mostrarArmario() {
      const a = v.cena && v.cena.ok ? v.cena.armario : null;
      if (!a) v.armarioSel = false;
      bMover.hidden = !a;
      bVoltar.hidden = !a || Armario.noLugar(a.estado);
      marcar(bMover, v.armarioSel);
      dica.textContent = !a ? DICA : v.armarioSel ? DICA_MOVENDO : DICA_ARMARIO;
    }
    function selecionarArmario(sim) {
      v.armarioSel = !!(sim && v.cena.ok && v.cena.armario);
      mostrarArmario();
      contornar();
      pedirQuadro();
    }

    // contorno laranja: uma casca um pouco maior, vista só pelo avesso, em cada peça do móvel selecionado
    function contornar() {
      v.contornos.forEach(({ malha, casca, linhas, brilho }) => {
        malha.remove(casca, linhas);
        casca.material.dispose(); linhas.geometry.dispose(); linhas.material.dispose();
        if (brilho) malha.material.emissive.copy(brilho);
      });
      v.contornos = [];
      if (!v.grupo || !(v.sel.length || v.armarioSel)) return;
      const malhas = Array.from(v.porId.values()).filter(o => o.isMesh && v.sel.includes(o.userData.movel));
      if (v.armarioSel && v.armarioG) v.armarioG.traverse(o => { if (o.userData.contornavel) malhas.push(o); });
      malhas.forEach(malha => {
        malha.geometry.computeBoundingBox();
        const t = malha.geometry.boundingBox.getSize(new T.Vector3());
        const casca = new T.Mesh(malha.geometry, new T.MeshBasicMaterial({ color: new T.Color(COR_SELECAO), side: T.BackSide, toneMapped: false }));
        casca.scale.set(...[t.x, t.y, t.z].map(m => (Math.max(m, 1) + 2 * BORDA_SELECAO) / Math.max(m, 1)));
        const linhas = new T.LineSegments(new T.EdgesGeometry(malha.geometry, 30), new T.LineBasicMaterial({ color: new T.Color(COR_SELECAO), toneMapped: false }));
        [casca, linhas].forEach(o => { o.userData.contorno = true; o.raycast = () => {}; });
        malha.add(casca, linhas);
        if (realismo) { realismo.converter(casca); realismo.converter(linhas); }
        const emissivo = malha.material.emissive, brilho = emissivo ? emissivo.clone() : null;
        if (emissivo) { emissivo.set(COR_SELECAO); if (realismo) emissivo.convertSRGBToLinear(); emissivo.multiplyScalar(0.22); }
        v.contornos.push({ malha, casca, linhas, brilho });
      });
    }
    function mostrarSelecao() {
      objetos.destacar(v.sel, () => abasPainel.escolher('objetos'));
      contagem.textContent = v.sel.length ? `${v.sel.length} ${v.sel.length === 1 ? 'selecionado' : 'selecionados'}` : 'Nada selecionado';
      bApagar.hidden = bLimpar.hidden = !v.sel.length;
      const noImportado = !!(v.cena && v.cena.importado && escolhas.importado);
      bDesfazer.hidden = !noImportado || historico.vazio();
      bOriginal.hidden = !noImportado || !Importados.mudou(estadoDosMoveis());
    }
    function selecionar(sel) {
      v.sel = sel;
      contornar();
      mostrarSelecao();
      pedirQuadro();
    }
    s.aoEsc = () => { if (v.passeio) { sairDoPasseio(); return true; } if (v.armarioSel) { selecionarArmario(false); return true; } if (!v.sel.length) return false; selecionar([]); return true; };

    const ehCorrer = () => !!(v.cena && v.cena.plano);
    const fechado = () => (ehCorrer() ? Cena.posicoesFechadas(v.cena) : v.cena.folhas.map(() => 0));
    const aberto = () => (ehCorrer() ? Cena.posicoesAbertas(v.cena) : v.cena.folhas.map(() => 1));
    const posesAtuais = estado => (ehCorrer() ? Cena.poses(v.cena, null, estado) : Cena.poses(v.cena, estado));
    const igual = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 0.5 / (ehCorrer() ? 1 : 1000));
    const ligadas = () => ehCorrer() && v.cena.funcionamento !== 'independente'; // sincronizado ou mão amiga
    const alinhado = () => (ehCorrer() ? Cena.conjunto(v.cena, v.estado) : null); // deslocamento do conjunto (Perfect Slim) ou null
    const emBloco = () => { const d = alinhado(); return d !== null && (v.conjunto || Math.abs(d) > 0.5); };
    const estaAberta = () => (v.anim && v.anim.t1 !== undefined ? v.anim.t1 === 1
      : v.anim ? igual(v.anim.para, aberto()) : alinhado() !== null || igual(v.estado, aberto()));

    function aplicarPoses() {
      if (!v.cena || !v.cena.ok) return;
      posesAtuais(v.estado).forEach((p, i) => {
        const { pivo, dentro } = v.folhas[i], o = v.cena.folhas[i].origem;
        pivo.rotation.set(0, 0, 0);
        if (p.tipo === 'girar') {
          pivo.position.set(p.pivo[0], p.pivo[1], p.pivo[2]);
          dentro.position.set(o[0] - p.pivo[0], o[1] - p.pivo[1], o[2] - p.pivo[2]);
          pivo.rotation[p.eixo] = p.angulo * Math.PI / 180;
        } else {
          pivo.position.set(p.dx, p.dy, p.dz);
          dentro.position.set(o[0], o[1], o[2]);
        }
      });
    }

    function opcoesDe(select, itens, escolhido) {
      select.replaceChildren(...itens.map(([idOpcao, texto]) => el('option', { texto, attrs: { value: idOpcao } })));
      select['value'] = escolhido;
    }

    // no correr as divisórias viram o grupo "Divisória de ambientes", um par por linha; a instalação fica à parte
    function opcoesDeCenario(c) {
      const opcao = (id, texto) => el('option', { texto, attrs: { value: id } });
      const itens = c.cenarios.filter(id => !Ambientes.ler(id)).map(id => opcao(id, ROTULO_CENARIO[id]));
      if (c.cenarios.some(id => Ambientes.ler(id))) {
        itens.splice(1, 0, el('optgroup', { attrs: { label: ROTULO_CENARIO.divisoria } },
          Ambientes.PARES.map(p => opcao(Ambientes.idCenario(p.id, ultimaInstalacao), p.rotulo))));
      }
      const importados = Importados.compativeis(s.op.ambientes, c.cenarios);
      if (importados.length) itens.push(el('optgroup', { attrs: { label: 'Ambientes importados' } }, importados.map(o => opcao(o.cenario, o.rotulo))));
      selCenario.replaceChildren(...itens);
      selCenario['value'] = c.cenario;
    }

    // o que cada seção mostra fechada
    function resumirSecoes(c) {
      const par = c.divisoria && Ambientes.PARES.find(p => p.id === c.divisoria.par);
      sCenario.resumo(c.importado ? c.importado.nome : par ? par.rotulo : ROTULO_CENARIO[c.cenario]);
      const modo = c.plano && c.folhas.length > 1 ? Cena.FUNCIONAMENTOS.find(f => f.id === c.funcionamento) : c.aberturas.find(a => a.id === c.abertura);
      sPortas.resumo(modo ? modo.rotulo : `${c.folhas.length} ${c.folhas.length === 1 ? 'folha' : 'folhas'}`);
      sMedidas.raiz.hidden = !(c.divisoria || c.importado);
      sMedidas.resumo(Painel.resumoMedidas(c));
      sAparencia.resumo(c.importado ? `Piso: ${imp.rotuloPiso().toLowerCase()}` : '');
    }

    function reconstruir() {
      v.cena = Cena.montar(s.dados, escolhas);
      avisos.textContent = [v.falha, v.cena.ok ? v.cena.avisos.join(' ') : v.cena.motivo].filter(Boolean).join(' ');
      if (!v.cena.ok) { soltarGrupo(); pedirQuadro(); return; }
      const c = v.cena, n = c.folhas.length;
      // mesma quantidade de folhas: mantém o que já estava aberto
      v.anim = null;
      if (v.estado.length !== n) v.estado = fechado();
      escolhas.cenario = c.cenario;
      if (c.divisoria) ultimaInstalacao = c.divisoria.instalacao;
      opcoesDeCenario(c);
      grupoInst.hidden = !c.divisoria;
      bParede.hidden = linhaMedidas.hidden = !c.divisoria;
      grupoLado.hidden = !c.divisoria || !c.divisoria.cozinha;
      if (c.divisoria) {
        if (c.divisoria.cozinha) opcoesDe(selLado, Ambientes.LADOS.map(l => [l.id, l.rotulo]), c.divisoria.lado);
        Object.keys(campos).forEach(k => { campos[k]['value'] = String(c.divisoria.medidas[k]); });
        ['frente', 'fundo'].forEach(lado => {
          const chave = lado === 'frente' ? 'compFrente' : 'compFundo', rotulo = `Comprimento ${c.divisoria.nomes[lado]}`;
          nomesCampos[chave].textContent = rotulo;
          campos[chave].setAttribute('aria-label', `${rotulo} (mm)`);
        });
        campos.peDireito.disabled = c.divisoria.instalacao === 'gesso'; // no gesso o teto é a altura da porta
      }
      if (c.divisoria) {
        bParede.disabled = !c.divisoria.podeParedeAParede;
        marcar(bParede, c.divisoria.paredeAParede);
      }
      coresPortal.hidden = !c.divisoria || c.divisoria.instalacao !== 'portal';
      grupoPisoArmario.hidden = bObjetos.hidden = !c.armario;
      if (c.divisoria) {
        opcoesDe(selInst, Ambientes.INSTALACOES.map(i => [i.id, i.rotulo]), c.divisoria.instalacao);
      }
      grupoFunc.hidden = !c.plano || n < 2;
      if (c.plano) opcoesDe(selFunc, Cena.FUNCIONAMENTOS.map(f => [f.id, f.rotulo]), c.funcionamento);
      grupoAbertura.hidden = !c.aberturas.length;
      opcoesDe(selAbertura, c.aberturas.map(a => [a.id, a.rotulo]), c.abertura || '');
      grupoFolha.hidden = c.folhasEscolhiveis < 2;
      opcoesDe(selFolha, Array.from({ length: c.folhasEscolhiveis }, (_, i) => [String(i), `Folha ${i + 1}`]), String(escolhas.folha));
      const giroSimples = s.dados.frente === 'Porta de giro' && n === 1;
      const correrSimples = s.dados.frente === 'Porta de Correr' && n === 1;
      bInverter.hidden = !(giroSimples || correrSimples);
      bOutro.hidden = !(c.cenario === 'divisoria' || c.divisoria || (c.importado && c.importado.tipo !== 'armario'));
      imp.mostrar(c.importado, escolhas.importado || {});
      const moveis = (c.importado && c.importado.moveis) || [];
      objetos.mostrar(moveis, Importados.rotulos(moveis));
      abasPainel.ligar('objetos', !!moveis.length);
      resumirSecoes(c);
      v.sel = Importados.selecaoValida(v.sel, c.importado && c.importado.moveis);
      mostrarSelecao();
      mostrarArmario();
      bPassear.hidden = !c.importado;
      if (v.passeio && !c.importado) sairDoPasseio();
      const semMovimento = s.dados.frente === 'Porta de Correr' && !c.aberturas.length;
      bAbrir.disabled = guia.disabled = semMovimento;
      construir();
      atualizarControles();
      if (v.passeio) v.passeio = { ...v.passeio, ...Passeio.partida(v.passeio, obstaculos()) }; // um móvel novo não prende a pessoa
      pedirQuadro();
    }

    function trocarCenario(id) {
      sairDoPasseio();
      v.sel = [];
      v.armarioSel = false; v.foco = null;
      escolhas.cenario = id;
      v.pan = [0, 0, 0];
      reconstruir();
      if (v.cena.ok) { v.az = naParede(v.cena.vista.az); v.el = v.cena.vista.el; }
      enquadrar();
    }
    // ambiente importado: lê antes de trocar; se falhar, a cena que está na tela continua
    async function escolherCenario(id) {
      const pedido = ++v.pedido, importado = Importados.compativeis(s.op.ambientes, v.cena.cenarios || []).find(o => o.cenario === id);
      if (!importado) { trocarCenario(id); return; }
      const r = await leitor.carregar(importado.id);
      if (s.fechado || pedido !== v.pedido) return;
      if (!r.ok) {
        v.falha = 'Não foi possível carregar o ambiente.';
        selCenario['value'] = v.cena.cenario;
        reconstruir();
        v.falha = ''; // o aviso sai na próxima mudança
        return;
      }
      historico.limpar();
      escolhas.importado = { id: importado.id, ambiente: r.ambiente, medidas: {}, piso: '', ocultos: [], deslocados: {} };
      trocarCenario(id);
    }
    selCenario.addEventListener('change', () => escolherCenario(selCenario['value']));

    // ----- passeio em primeira pessoa -----
    const obstaculos = () => Passeio.obstaculos(v.cena.ambiente, Passeio.folhasPosadas(v.cena, posesAtuais(v.estado)));
    function passear() {
      if (!v.cena.ok || !v.cena.importado) return;
      v.passeio = Importados.iniciarPasseio(v.cena.importado.passeio, obstaculos());
      v.tempo = null;
      marcar(bPassear, true);
      const foco = document.activeElement; // senão Espaço e Enter acionariam o botão e sairiam do passeio
      if (foco && foco.blur) foco.blur();
      prenderMouse();
      atualizarPasseio();
      pedirQuadro();
    }
    function sairDoPasseio() {
      teclas.clear();
      v.passeio = null;
      marcar(bPassear, false);
      soltarMouse();
      atualizarPasseio();
      pedirQuadro();
    }
    const teclaDoPasseio = e => {
      const direcao = v.passeio ? Importados.tecla(e.code) : null;
      if (!direcao) return;
      if (e.type === 'keyup') { teclas.delete(direcao); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) return;
      e.preventDefault();
      teclas.add(direcao);
      pedirQuadro();
    };
    const soltarTeclas = () => teclas.clear();
    document.addEventListener('keydown', teclaDoPasseio, true);
    document.addEventListener('keyup', teclaDoPasseio, true);
    if (raiz.addEventListener) raiz.addEventListener('blur', soltarTeclas);
    s.limpar.push(() => {
      document.removeEventListener('keydown', teclaDoPasseio, true);
      document.removeEventListener('keyup', teclaDoPasseio, true);
      if (raiz.removeEventListener) raiz.removeEventListener('blur', soltarTeclas);
    });
    selInst.addEventListener('change', () => trocarCenario(Ambientes.idCenario(v.cena.divisoria.par, selInst['value'])));

    // quanto as portas estão abertas, em média (0 fechadas .. 1 abertas), para a guia acompanhar a mão e o botão
    function abertura() {
      if (ligadas()) return Cena.fracaoAberta(v.cena, v.estado);
      const f = fechado(), a = aberto();
      const partes = v.estado.map((x, i) => (Math.abs(a[i] - f[i]) > 1e-6 ? limitar((x - f[i]) / (a[i] - f[i]), 0, 1) : null)).filter(x => x !== null);
      return partes.length ? partes.reduce((s, x) => s + x, 0) / partes.length : 0;
    }
    function atualizarControles() {
      const pronta = v.cena && v.cena.ok;
      bConj.hidden = !(pronta && ehCorrer() && v.cena.funcionamento === 'sincronizado' && v.cena.abertura !== 'centro');
      if (!bConj.hidden) {
        bConj.disabled = !v.anim && alinhado() === null;
        if (!v.anim && alinhado() === null) v.conjunto = false;
        marcar(bConj, emBloco());
      }
      bAbrir.textContent = pronta && estaAberta() ? 'Fechar' : 'Abrir';
      if (pronta) guia['value'] = String(Math.round(abertura() * 100));
    }
    guia.addEventListener('input', () => { // todas as portas juntas, pela abertura escolhida
      const t = Number(guia['value']) / 100, f = fechado(), a = aberto();
      v.anim = null;
      v.estado = ligadas() ? Cena.puxar(v.cena, v.estado, t) : f.map((x, i) => x + (a[i] - x) * t);
      aplicarPoses();
      bAbrir.textContent = t === 1 ? 'Fechar' : 'Abrir';
      pedirQuadro();
    });

    function puxarAte(t1) { // conjunto ligado: anima a mão puxando, quadro a quadro
      v.anim = { t0: Cena.fracaoAberta(v.cena, v.estado), t1, inicio: null };
      atualizarControles();
      pedirQuadro();
    }
    function animar(para) {
      v.anim = { de: v.estado.slice(), para, inicio: null };
      atualizarControles();
      pedirQuadro();
    }

    selAbertura.addEventListener('change', () => {
      escolhas.abertura = selAbertura['value']; escolhas.invertido = false;
      v.estado = []; // abertura nova começa fechada
      reconstruir();
    });
    selFolha.addEventListener('change', () => { escolhas.folha = Number(selFolha['value']); reconstruir(); });

    // ----- câmera -----
    function tamanho() {
      const r = palco.getBoundingClientRect();
      return { w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) };
    }
    function enquadrar() {
      if (!v.cena || !v.cena.ok) return;
      sairDoPasseio();
      const t = tamanho();
      const vi = v.cena.vista;
      v.distBase = vi.enquadra ? Decoracao.distancia(vi.enquadra, vi.fov, t.w / t.h)
        : vi.dist || D3.distanciaEnquadrar(v.cena.limites, vi.fov, t.w / t.h) * 1.08;
      v.dist = v.distBase;
      pedirQuadro();
    }
    function vista(az, elevacao) { sairDoPasseio(); v.az = az; v.el = elevacao; v.dist = v.distBase; v.pan = [0, 0, 0]; v.foco = null; pedirQuadro(); }
    // ponto olhado; no cenário Armário fica parado até pedirem outra vista (senão a câmera fugiria do arraste)
    function olhado() {
      const a = v.cena.armario, olho = v.cena.vista.alvo;
      if (a) { v.foco = v.foco || Armario.foco(a.sala, a.estado, v.cena.limites.centro); return { x: v.foco[0], y: v.foco[1], z: v.foco[2] }; }
      return olho ? { x: olho[0], y: olho[1], z: olho[2] } : v.cena.limites.centro;
    }
    function ajustar() {
      const t = tamanho();
      renderer.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, 2));
      renderer.setSize(t.w, t.h, false);
      tela.style.width = '100%'; tela.style.height = '100%';
      camera.aspect = t.w / t.h;
      camera.updateProjectionMatrix();
    }

    function desenhar(agora) {
      v.raf = 0;
      if (s.fechado) return;
      if (v.anim) {
        if (v.anim.inicio === null) v.anim.inicio = agora;
        const dura = v.anim.t1 !== undefined && v.cena.funcionamento === 'mao-amiga' ? DURACAO_ARRASTE_MS : DURACAO_MS;
        const k = limitar((agora - v.anim.inicio) / dura, 0, 1), suave = k * k * (3 - 2 * k);
        v.estado = v.anim.t1 !== undefined ? Cena.puxar(v.cena, v.estado, v.anim.t0 + (v.anim.t1 - v.anim.t0) * suave)
          : v.anim.de.map((de, i) => de + (v.anim.para[i] - de) * suave);
        if (k >= 1) v.anim = null;
        aplicarPoses();
        atualizarControles();
      }
      if (v.cena && v.cena.ok && v.passeio) {
        if (teclas.size) {
          const passou = v.tempo === null ? 1 / 60 : Math.min(0.05, (agora - v.tempo) / 1000);
          v.passeio = Importados.andarPasseio(v.passeio, teclas, passou, obstaculos());
        }
        v.tempo = teclas.size ? agora : null;
        const m = Importados.mira(v.passeio);
        camera.position.set(m.posicao.x, m.posicao.y, m.posicao.z);
        camera.lookAt(m.alvo.x, m.alvo.y, m.alvo.z);
        v.porId.forEach(o => { o.visible = true; });
        if (camera.fov !== Importados.FOV) { camera.fov = Importados.FOV; camera.updateProjectionMatrix(); }
      } else if (v.cena && v.cena.ok) {
        // armário e vão são vistos de um lado só da parede; a divisória e o ambiente importado, de qualquer lado
        const maximo = v.cena.armario ? 95 : 78; // nas paredes laterais o armário é visto de frente a 90 graus
        if (v.cena.cenario !== 'divisoria' && !v.cena.divisoria && !v.cena.importado) v.az = limitar(v.az, -maximo, maximo);
        const c = olhado();
        const alvo = { x: c.x + v.pan[0], y: c.y + v.pan[1], z: c.z + v.pan[2] }, p = D3.posicaoCamera(alvo, v.az, v.el, v.dist);
        camera.position.set(p.x, Math.max(p.y, 150), p.z);
        camera.lookAt(alvo.x, alvo.y, alvo.z);
        if (v.cena.armario) { // vista de fora, a parede lateral não esconde o armário
          const fora = Armario.paredesEscondidas(v.cena.armario.sala, camera.position.x);
          [['parede-lado-esq', fora.esquerda], ['deco-rodape-esq', fora.esquerda], ['parede-lado-dir', fora.direita], ['deco-rodape-dir', fora.direita]].forEach(([id, some]) => { const o = v.porId.get(id); if (o) o.traverse(m => { m.visible = !some; }); });
        }
        // vistos de fora do cômodo, o guarda-corpo e o que está pendurado na parede do fundo somem
        v.guardas.forEach(g => { g.m.visible = g.z > 0 ? camera.position.z < g.z : camera.position.z > g.z; });
        if (v.cena.importado) { // na vista de fora, some a parede que estiver entre quem olha e o vão
          const tapam = Passeio.tapando(v.cena.ambiente, [camera.position.x, camera.position.y, camera.position.z], [alvo.x, alvo.y, alvo.z]);
          v.porId.forEach((o, id) => { o.visible = !tapam.has(id); });
        }
        if (camera.fov !== v.cena.vista.fov) { camera.fov = v.cena.vista.fov; camera.updateProjectionMatrix(); }
      }
      renderer.render(mundo, camera);
      desenharCotas();
      if (v.anim || (v.passeio && teclas.size)) pedirQuadro();
    }
    function pedirQuadro() { if (!v.raf && !s.fechado) v.raf = requestAnimationFrame(desenhar); }

    // ----- ponteiro: segurar uma folha e arrastar move a folha (como com a mão); botão do meio ou Alt + arrastar gira
    // (com Shift desloca); no toque, um dedo fora das folhas gira; pinça/roda aproxima -----
    const dedos = new Map();
    let toque = null, mao = null, movendo = null, daCamera = null, dedoQueOlha = null; // daCamera: 'girar' | 'deslocar'
    tela.style.touchAction = 'none';

    function acertos(e) {
      const r = tela.getBoundingClientRect();
      const raio = new T.Raycaster();
      // com o mouse preso não há ponteiro: vale a mira, no centro
      const x = travada() ? r.left + r.width / 2 : e.clientX, y = travada() ? r.top + r.height / 2 : e.clientY;
      raio.setFromCamera(new T.Vector2((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
      return raio.intersectObject(v.grupo, true);
    }
    function sobPonteiro(e) {
      if (!v.grupo || !v.cena || !v.cena.ok) return null;
      const acerto = acertos(e).find(h => h.object.isMesh && h.object.visible !== false);
      const i = acerto ? acerto.object.userData.folha : undefined;
      return i === undefined ? null : { i, ponto: noArmario([acerto.point.x, acerto.point.y, acerto.point.z]) };
    }
    // ----- arrastar o armário selecionado pelas paredes -----
    function raioDe(e) {
      const r = tela.getBoundingClientRect(), raio = new T.Raycaster();
      raio.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      return [raio.ray.origin.toArray(), raio.ray.direction.toArray()];
    }
    function pegarArmario(e) {
      const a = v.cena.ok && v.cena.armario;
      if (!v.armarioSel || !a || !v.grupo || e.button !== 0) return null;
      const lista = acertos(e).filter(h => h.object.isMesh && h.object.visible !== false);
      if (!Armario.noAcerto(lista)) return null;
      const ponto = lista.find(h => h.object.userData.armario).point.toArray();
      return { armario: Armario.pegar(a.sala, a.estado, ...raioDe(e), ponto), antes: a.estado, pedido: escolhas.armario, mudou: false };
    }
    function arrastarArmario(e) {
      const novo = Armario.arrastar(v.cena.armario.sala, movendo.armario, ...raioDe(e));
      const agora = v.cena.armario.estado;
      if (!novo || (novo.parede === agora.parede && novo.pos === agora.pos && novo.h === agora.h)) return;
      escolhas.armario = novo;
      movendo.mudou = true;
      reposicionar();
    }

    // ----- arrastar móvel selecionado pelo piso -----
    function pontoNoPlano(e, altura) {
      const r = tela.getBoundingClientRect(), raio = new T.Raycaster();
      raio.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      if (Math.abs(raio.ray.direction.y) < 0.05) return null; // olhando quase na horizontal, o ponto foge
      return raio.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -altura), new T.Vector3());
    }
    function pegarMovel(e) {
      if (!v.sel.length || v.passeio || !v.grupo || !v.cena.ok || !v.cena.importado) return null;
      const lista = acertos(e), id = Importados.movelDoAcerto(lista);
      if (!v.sel.includes(id)) return null;
      const ponto = lista.find(h => h.object.userData.movel === id).point;
      const inicio = pontoNoPlano(e, ponto.y);
      return inicio ? { ids: v.sel.slice(), altura: ponto.y, inicio, dx: 0, dz: 0 } : null;
    }
    function empurrar(ids, dx, dz) { // durante o arraste só as malhas andam; a cena é refeita ao soltar
      v.porId.forEach(o => { if (ids.includes(o.userData.movel)) { o.position.x += dx; o.position.z += dz; } });
      v.grupo.children.forEach(o => { if (ids.includes(o.userData.sombraDe)) { o.position.x += dx; o.position.z += dz; } });
    }
    function arrastarMovel(e) {
      if (movendo.armario) { arrastarArmario(e); return; }
      const p = pontoNoPlano(e, movendo.altura);
      if (!p) return;
      const r = Motor.arrastar(v.cena.importado, movendo.ids, p.x - movendo.inicio.x, p.z - movendo.inicio.z);
      empurrar(movendo.ids, r.dx - movendo.dx, r.dz - movendo.dz);
      movendo.dx = r.dx; movendo.dz = r.dz;
    }
    function largarMovel(vale) {
      const m = movendo;
      movendo = null;
      if (m && m.armario) {
        if (!m.mudou) return;
        if (!vale) escolhas.armario = m.pedido; // arraste cancelado: volta para onde estava
        reconstruir();
        if (vale && v.cena.armario.estado.parede !== m.antes.parede) olharDeFrente();
        return;
      }
      if (!m || (!m.dx && !m.dz)) return;
      if (vale) editar(e => Importados.deslocar(e, m.ids, m.dx, m.dz, v.cena.importado.moveis));
      else reconstruir();
    }
    const teclaDosMoveis = e => {
      const alvo = e.target || {};
      if (/^(SELECT|TEXTAREA)$/.test(alvo.tagName || '') || (alvo.tagName === 'INPUT' && alvo.type !== 'checkbox') || movendo) return;
      if (v.sel.length && (e.code === 'Delete' || e.code === 'Backspace')) { e.preventDefault(); e.stopPropagation(); apagarSelecao(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !historico.vazio()) { e.preventDefault(); e.stopPropagation(); desfazer(); }
    };
    document.addEventListener('keydown', teclaDosMoveis, true);
    s.limpar.push(() => document.removeEventListener('keydown', teclaDosMoveis, true));
    function naTela(p) {
      const q = new T.Vector3(p[0], p[1], p[2]).project(camera), r = tela.getBoundingClientRect();
      return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height];
    }
    function segurar(e) {
      if (bAbrir.disabled) return null;
      const h = sobPonteiro(e);
      if (!h) return null;
      v.anim = null;
      const base = { i: h.i, x: e.clientX, y: e.clientY, de: v.estado[h.i], bloco: emBloco() ? alinhado() : null };
      // h.ponto está no referencial do armário; na tela vai sempre pelo mundo
      if (ehCorrer()) { // quantos pixels valem 100 mm de trilho, no ponto segurado
        const a = naTela(noMundo(h.ponto)), b = naTela(noMundo([h.ponto[0] + 100, h.ponto[1], h.ponto[2]]));
        return { ...base, eixo: [b[0] - a[0], b[1] - a[1]] };
      }
      const pose = posesAtuais(v.estado)[h.i];
      const desfeita = pose.tipo === 'girar' ? { ...pose, angulo: -pose.angulo } : { ...pose, dx: -pose.dx, dy: -pose.dy, dz: -pose.dz };
      const fechadoNoPonto = Cena.aplicarPose(h.ponto, desfeita);
      const caminho = Array.from({ length: 41 }, (_, k) => naTela(noMundo(Cena.aplicarPose(fechadoNoPonto, posesAtuais(v.estado.map(() => k / 40))[h.i]))));
      return { ...base, caminho };
    }
    function arrastarFolha(e) {
      const d = [e.clientX - mao.x, e.clientY - mao.y];
      if (ehCorrer()) {
        const q = mao.eixo[0] * mao.eixo[0] + mao.eixo[1] * mao.eixo[1];
        const andou = q > 0 ? (d[0] * mao.eixo[0] + d[1] * mao.eixo[1]) / q * 100 : 0;
        if (mao.bloco !== null) v.estado = Cena.moverConjunto(v.cena, v.estado, mao.bloco + andou);
        else if (q > 0) v.estado = Cena.arrastarCorrer(v.cena, v.estado, mao.i, mao.de + andou);
      } else {
        v.estado = v.estado.slice();
        v.estado[mao.i] = Cena.arrastarArco(mao.caminho, d, mao.de);
      }
      aplicarPoses();
      atualizarControles();
    }
    function tocarFolha(i) { // toque curto: abre ou fecha só aquela folha (conjunto ligado: abre ou fecha tudo)
      if (emBloco()) { // toque no modo conjunto: leva todas à outra ponta
        animar(Cena.moverConjunto(v.cena, v.estado, Math.abs(alinhado()) > 0.5 ? 0 : (v.cena.plano[0].sentido > 0 ? 1 : -1) * v.cena.vao.largura));
        return;
      }
      const primeira = ligadas() && v.cena.funcionamento === 'mao-amiga' && v.cena.plano[i].ordem === 0; // a A abre sozinha
      if (primeira) {
        const f = v.cena.plano[i], casa = Math.abs(v.estado[i] - f.xFechada) < 1;
        animar(Cena.arrastarCorrer(v.cena, v.estado, i, casa ? f.xFechada + f.sentido * f.largura : f.xFechada));
        return;
      }
      if (ligadas()) { const t = Cena.fracaoAberta(v.cena, v.estado) > 0.5 ? 0 : 1; if (v.cena.funcionamento === 'mao-amiga') puxarAte(t); else animar(t ? aberto() : fechado()); return; }
      const para = v.estado.slice(), f = fechado()[i];
      const destino = Math.abs(v.estado[i] - f) < (ehCorrer() ? 1 : 0.01) ? aberto()[i] : f;
      para[i] = ehCorrer() ? Cena.arrastarCorrer(v.cena, v.estado, i, destino)[i] : destino;
      animar(para);
    }

    tela.addEventListener('pointerdown', e => {
      // no passeio o clique no desenho prende o mouse de novo (e só isso)
      if (v.passeio && e.pointerType === 'mouse' && e.button === 0 && !travada()) { prenderMouse(); if (!semTrava) return; }
      const gesto = Gestos.comShift(Gestos.classificar(e), e); // decidido aqui, no começo do gesto
      if (gesto === 'nada' && !v.passeio) return;
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // gesto de câmera nunca pega uma porta; no passeio vale o de sempre (só o botão do meio fica de fora)
      const soCamera = v.passeio ? e.button === 1 : Gestos.ehCamera(gesto);
      if (soCamera) e.preventDefault();
      if (e.altKey) Gestos.usouAlt(document);
      // Ctrl + clique escolhe móvel: não pega porta nem abre nada
      const escolher = !soCamera && e.button === 0 && (e.ctrlKey || e.metaKey) && !!(v.grupo && v.cena.ok && (v.cena.importado || v.cena.armario));
      mao = dedos.size !== 1 || escolher || soCamera ? null : segurar(e);
      if (dedos.size !== 1) largarMovel(false);
      movendo = dedos.size !== 1 || escolher || soCamera ? null : pegarMovel(e) || pegarArmario(e);
      if (v.passeio && dedos.size === 1) dedoQueOlha = e.pointerId;
      toque = dedos.size === 1 && !soCamera ? { x: e.clientX, y: e.clientY, andou: 0, escolher } : null;
      daCamera = v.passeio ? null : Gestos.ehCamera(gesto) ? gesto : null;
      if (mao || movendo) tela.style.cursor = 'grabbing';
      else if (daCamera) modoDoCursor.gesto(daCamera);
      try { tela.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ }
    });
    tela.addEventListener('pointermove', e => {
      const ant = dedos.get(e.pointerId);
      if (!ant) { tela.style.cursor = !bAbrir.disabled && sobPonteiro(e) ? 'grab' : 'default'; return; }
      if (e.altKey) Gestos.usouAlt(document);
      if (toque) toque.andou = Math.max(toque.andou, Math.hypot(e.clientX - toque.x, e.clientY - toque.y));
      const distancia = () => { const [a, b] = Array.from(dedos.values()); return Math.hypot(a.x - b.x, a.y - b.y); };
      if (v.passeio) { // arrastar olha em volta; o toque curto na porta continua valendo
        dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (e.pointerId === dedoQueOlha) v.passeio = Importados.olharPasseio(v.passeio, e.clientX - ant.x, e.clientY - ant.y);
      } else if (dedos.size === 2) {
        const antes = distancia();
        dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const depois = distancia();
        if (antes > 0 && depois > 0) v.dist = limitar(v.dist * antes / depois, v.distBase * 0.3, v.distBase * 2.5);
      } else {
        dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (movendo) { if (toque && toque.andou >= 6) arrastarMovel(e); }
        else if (mao) { if (toque && toque.andou >= 6) arrastarFolha(e); }
        else if (daCamera === 'deslocar') { // como no 3ds Max e no SketchUp: desloca a vista sem girar
          const d = Cena.deslocarVista(v.az, v.el, v.dist, camera.fov, tamanho().h, e.clientX - ant.x, e.clientY - ant.y);
          v.pan = v.pan.map((x, i) => limitar(x + d[i], -8000, 8000));
        } else if (daCamera === 'girar' || Gestos.ehDedo(e)) { // o esquerdo sozinho não gira
          v.az -= (e.clientX - ant.x) * 0.4;
          v.el = limitar(v.el + (e.clientY - ant.y) * 0.3, -5, 75);
        }
      }
      pedirQuadro();
    });
    const soltar = e => {
      dedos.delete(e.pointerId);
      if (e.type === 'pointerup' && mao && toque && toque.andou < 6) tocarFolha(mao.i);
      if (e.type === 'pointerup' && toque && toque.escolher && toque.andou < 6 && v.cena.armario) {
        if (Armario.noAcerto(acertos(e).filter(h => h.object.visible !== false))) selecionarArmario(!v.armarioSel);
      } else if (e.type === 'pointerup' && toque && toque.escolher && toque.andou < 6) {
        const id = Importados.movelDoAcerto(acertos(e));
        if (id) selecionar(Importados.alternarSelecao(v.sel, id));
      }
      mao = null; toque = null; daCamera = null;
      modoDoCursor.gesto(null);
      largarMovel(e.type === 'pointerup');
      tela.style.cursor = 'default';
    };
    tela.addEventListener('pointerup', soltar);
    tela.addEventListener('pointercancel', soltar);
    Gestos.semRolagemDoMeio(tela);
    tela.addEventListener('wheel', e => {
      e.preventDefault();
      if (v.passeio) return;
      v.dist = limitar(v.dist * (e.deltaY > 0 ? 1.1 : 0.9), v.distBase * 0.3, v.distBase * 2.5);
      pedirQuadro();
    }, { passive: false });
    // modo da câmera (Shift, Alt, arrastando): cursor e rótulo; ligado depois dos ouvintes acima, que ele sobrepõe
    const modoDoCursor = Gestos.ligarCursor({ el: tela, caixa: palco, janela: window,
      consultar: s => v.passeio ? null : Gestos.cursorDoModo(s.gesto ? { gesto: s.gesto } : { shift: s.shift && !s.ctrl, alt: s.alt }) });
    s.limpar.push(() => modoDoCursor.destruir());

    reconstruir();
    if (v.cena.ok) { v.az = naParede(v.cena.vista.az); v.el = v.cena.vista.el; }
    ajustar();
    enquadrar();
    if (s.op.cenarioInicial && v.cena.ok) escolherCenario(s.op.cenarioInicial);
    if (typeof ResizeObserver === 'function') {
      v.obs = new ResizeObserver(() => { ajustar(); pedirQuadro(); });
      v.obs.observe(palco);
    }
  }

  return { abrir, fechar };
});
