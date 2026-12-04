// ==========================================================================
// Apresentação 3D: MONTAGEM PURA da cena (sem DOM): folhas (Desenho3D.montarCaixas, uma por vez), movimento
// de cada uma e caixas do ambiente. Unidade mm; x = direita, y = para cima (piso em 0), z = para o observador.
// Trilhos do correr com seção desenhada (classe Trilhos, pelo nome do acessório = modelo) são extrudados; a seção nunca entra
// na altura das folhas: o que não couber na folga do vão avança para a estrutura (verga, topo e base do móvel).
// O vão fica centralizado em x = 0. "Esquerda" = olhando a porta de frente.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./apresentacao_regras.js') : raiz.ApresentacaoRegras,
    noNode ? require('./desenho3d.js') : raiz.Desenho3D,
    noNode ? require('./apresentacao_ambientes.js') : raiz.ApresentacaoAmbientes,
    noNode ? require('./calculo/ambiente_motor.js') : raiz.AmbienteMotor,
    noNode ? require('./calculo/aparencia.js') : raiz.Aparencia,
    noNode ? require('./apresentacao_armario.js') : raiz.ApresentacaoArmario,
    noNode ? require('./apresentacao_decoracao.js') : raiz.ApresentacaoDecoracao);
  if (noNode) module.exports = lib;
  else raiz.ApresentacaoCena = lib;
})(typeof self !== 'undefined' ? self : this, function (Regras, D3, Ambientes, Motor, Aparencia, Armario, Decoracao) {
  'use strict';

  const PAINEL = 18;            // chapa do móvel
  const PROF_ARMARIO = 600, PROF_AEREO = 350, PROF_PAREDE = 120;
  const LARGURA_REALISTA = 4500; // cômodo largo o bastante para a câmera próxima ficar dentro dele
  const BASE_ARMARIO = 60, BASE_AEREO = 1450, BASE_GAVETA = 400;
  const PASSO_RAIA = 44, FOLGA_PAR = 3, CURSO_GAVETA = 400, PROF_GAVETA = 450, SALIENCIA_CORRER = 6;
  const ANG_GIRO = 100, ANG_BASC = 90;

  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const falha = motivo => ({ ok: false, armario: null, motivo, cenario: null, cenarios: [], aberturas: [], abertura: null, folhasEscolhiveis: 0, folhas: [], ambiente: [], avisos: [], limites: null });
  const espelhar = p => String(p).toUpperCase().replace(/DIREITA/g, '#').replace(/ESQUERDA/g, 'DIREITA').replace(/#/g, 'ESQUERDA');
  const outroLado = l => ({ Esquerda: 'Direita', Direita: 'Esquerda' }[l] || l);

  function ladoDe(dados, i) {
    const l = dados.lados && dados.lados[i];
    if (dados.frente === 'Porta basculante') return l === 'Base' ? 'Base' : 'Topo';
    return l === 'Direita' ? 'Direita' : 'Esquerda';
  }
  const folhaDe = (dados, i) => {
    const f = dados.geo.folhas[i] || dados.geo.folhas[0] || {};
    return { largura: num(f.largura) > 0 ? num(f.largura) : num(dados.geo.largura), posicoes: (f.posicoes || []).slice(), distancias: (f.distancias || []).slice(), puxadorTotal: !!f.puxadorTotal, temFuro: !!f.ladoFuro, lado: ladoDe(dados, i) };
  };
  // espelhar a folha: no topo e na base a distância (contada da esquerda) passa a valer do outro lado
  function virar(f, tamanhoPux) {
    const distancias = f.distancias.map((d, k) => (typeof d === 'number' && /^(TOPO|BASE)/i.test(f.posicoes[k] || '')
      ? Math.max(0, f.largura - Math.min(num(tamanhoPux), f.largura) - d) : d));
    return { ...f, lado: outroLado(f.lado), posicoes: f.posicoes.map(espelhar), distancias };
  }

  // ----- biblioteca de acabamentos: sem receita, material null e a peça fica como sempre -----
  function materiais(dados) {
    const b = Aparencia.criarBiblioteca(dados.aparencias);
    return {
      perfil: b.material('acabamento', dados.geo.acabamento, dados.corPerfil),
      // puxador sem acabamento próprio na tela segue o perfil, com a cor dele
      puxador: dados.acabPux ? b.material('acabamento', dados.acabPux, dados.corPux) : b.material('acabamento', dados.geo.acabamento, dados.corPux || dados.corPerfil),
      vidro: b.material('revestimento', dados.revestimento, dados.corRevestimento)
    };
  }
  function vestir(c, m) {
    if (!m) return c;
    return { ...c, ...(m.cor ? { cor: m.cor } : {}), metal: m.metal, rugosidade: m.rugosidade,
      ...(c.tipo === 'vidro' && !c.trama ? { opacidade: m.opacidade } : {}), ...(m.madeira && !c.trama ? { madeira: true } : {}), biblioteca: true };
  }
  // folha fina: passa por trás da aba da capa e à frente da face do perfil (Aria), sem atravessar nenhum dos dois
  const ESPESSURA_TRAMA = 1.2;
  const QUEM_VESTE = { perfil: 'perfil', divisor: 'perfil', puxador: 'puxador', vidro: 'vidro' };

  // caixas de uma folha, centrada em x = 0, base em y = 0, z = 0 no meio da espessura
  function montarFolha(dados, f, altura, visual, mats, comFuros) {
    // porta de armário (giro, basculante, gaveta): vidro por fora e a face larga por dentro, onde vai o caneco da dobradiça
    const r = D3.montarCaixas({ ...dados.geo, correr: false, vidroNaFrente: dados.frente !== 'Porta de Correr', altura, largura: f.largura,
      // folhas de correr lado a lado: o puxador desenhado sai no máximo isto da face (o vão entre as raias é de 8 mm ou mais)
      salienciaMax: dados.frente === 'Porta de Correr' && dados.geo.folhas.length > 1 ? SALIENCIA_CORRER : null,
      folhas: [{ largura: f.largura, posicoes: f.posicoes, distancias: f.distancias, puxadorTotal: f.puxadorTotal, ladoFuro: comFuros && f.temFuro ? f.lado : '' }],
      gap: 0, sobraVao: 0, furos: comFuros ? dados.geo.furos : { lista: [] }, trilhoSup: null, trilhoInf: null }); // furos: só no 3D do quadro
    const caixas = r.caixas.map(c => (c.tipo === 'vidro' ? { ...c, cor: visual.cor, opacidade: visual.opacidade, metal: visual.metal, rugosidade: visual.rugosidade, listras: !!visual.listras, ...(visual.reflexo !== undefined ? { reflexo: visual.reflexo } : {}), ...(visual.trama ? { trama: true, d: ESPESSURA_TRAMA } : {}) } : c))
      .map(c => vestir(c, mats[QUEM_VESTE[c.tipo]]));
    return { caixas, largura: f.largura, altura, espessura: r.espessuraPorta, origem: [0, 0, 0], mov: null };
  }

  function caixaGaveta(L, H, esp) {
    const z = -esp / 2 - PROF_GAVETA / 2, hl = Math.max(60, H - 40), larg = Math.max(60, L - 80);
    const c = (id, x, y, zc, w, h, d) => ({ id: `gaveta-${id}`, tipo: 'gaveta', papel: 'movel', x, y, z: zc, w, h, d, cor: '#c9b79c' });
    return [
      c('lado-esq', -larg / 2, H / 2, z, 15, hl, PROF_GAVETA),
      c('lado-dir', larg / 2, H / 2, z, 15, hl, PROF_GAVETA),
      c('fundo', 0, (H - hl) / 2 + 6, z, larg, 12, PROF_GAVETA),
      c('traseira', 0, H / 2, -esp / 2 - PROF_GAVETA + 8, larg, hl, 15)
    ];
  }

  function montar(dados, escolhas) {
    const e = escolhas || {};
    if (!dados || !dados.geo || !(num(dados.geo.altura) > 0) || !(num(dados.geo.largura) > 0) || !(dados.geo.folhas || []).length) {
      return falha('Informe a altura e a largura para ver o 3D.');
    }
    const frente = dados.frente, correr = frente === 'Porta de Correr', giro = frente === 'Porta de giro';
    const basc = frente === 'Porta basculante', gaveta = frente === 'Frente de gaveta';
    const par = giro && !!dados.pares;
    const cenarios = Regras.cenarios(frente, par);
    // ambiente importado: só vale se for o enviado e tiver um encaixe que sirva para esta frente
    const pedido = e.importado ? Regras.cenarioImportado(e.cenario) : null;
    const imp = pedido && pedido.id === e.importado.id && Regras.aceitaEncaixe(frente, par, pedido.tipo)
      && Motor.tiposDe(e.importado.ambiente).includes(pedido.tipo) ? pedido : null;
    const encaixe = imp ? e.importado.ambiente.encaixes.find(x => x.tipo === imp.tipo) : null;
    const cenario = imp || cenarios.includes(e.cenario) ? e.cenario : cenarios[0];
    const armario = (imp ? imp.tipo : cenario) === 'armario';
    const divisoria = Ambientes.ler(cenario); // ambientes das divisórias de correr
    const visual = Regras.aparencia(dados.revestimento, dados.corRevestimento);
    const mats = materiais(dados);
    const H = num(dados.geo.altura);
    const base = !armario ? 0 : basc ? BASE_AEREO : gaveta ? BASE_GAVETA : BASE_ARMARIO;
    const avisos = [];
    let folhas = [], V, A, aberturas = [], abertura = null, plano = null, nRaias = 0, folhasEscolhiveis = 1, passo = PASSO_RAIA, porFora = false, funcionamento = null;

    if (correr) {
      const n = dados.geo.folhas.length;
      const lista = Array.from({ length: n }, (_, i) => folhaDe(dados, i));
      const larguras = lista.map(f => f.largura);
      const soma = larguras.reduce((a, w) => a + w, 0);
      V = num(dados.vao && dados.vao.largura) > 0 ? num(dados.vao.largura) : soma;
      A = Math.max(H, num(dados.vao && dados.vao.altura));
      const doItem = Regras.funcionamentoDe(dados.correr && dados.correr.sistema, dados.correr && dados.correr.acessorios);
      funcionamento = n < 2 ? 'independente' : Regras.FUNCIONAMENTOS.some(f => f.id === e.funcionamento) ? e.funcionamento : doItem;
      // mão amiga e sincronizado: cada porta no seu trilho
      const trilhos = Regras.raias(!!(dados.correr && dados.correr.comSistema), dados.correr && dados.correr.trilhos);
      // o transpasse digitado só existe com as folhas em raias diferentes, mesmo que o orçamento conte um trilho
      const comTranspasse = n > 1 && soma - V > 0.5;
      const r = funcionamento === 'independente' ? (comTranspasse ? Math.max(trilhos, 2) : trilhos) : Math.max(trilhos, n);
      aberturas = Regras.aberturas(n, r, funcionamento);
      let escolhida = aberturas.find(a => a.id === e.abertura) || aberturas[0] || null;
      if (e.invertido && n === 1) escolhida = aberturas.find(a => a.id !== escolhida.id);
      abertura = escolhida ? escolhida.id : null;
      if (!aberturas.length) avisos.push('Com estas portas num único trilho não há movimento possível.');
      plano = Regras.planoCorrer(larguras, V, r, abertura, funcionamento);
      nRaias = Math.min(r, n);
      // porta única menor que o vão fica dentro do trilho
      porFora = abertura === 'afastar' || (String(abertura).startsWith('fora') && !(n === 1 && V - larguras[0] > 1));
      const montadas = lista.map(f => montarFolha(dados, f, H, visual, mats, !!e.comFuros));
      // no correr o puxador não passa da espessura da folha (senão atravessaria a folha da raia vizinha)
      // nem passa da lateral da folha (entraria no batente)
      montadas.forEach(m => { m.caixas = m.caixas.map(c => (c.tipo === 'puxador' && !c.secao ? { ...c, d: Math.min(c.d, m.espessura + 2), x: Math.max(-(m.largura - c.w) / 2, Math.min((m.largura - c.w) / 2, c.x)) } : c)); });
      passo = Math.max(PASSO_RAIA, Math.max(...montadas.map(m => m.espessura)) + 8);
      folhas = lista.map((f, i) => {
        const m = montadas[i];
        const raia = plano[i].raia;
        const z = porFora ? (armario ? 0 : divisoria ? Ambientes.face(divisoria.instalacao) : encaixe ? encaixe.parede / 2 : PROF_PAREDE / 2) + passo / 2 + raia * passo
          : armario ? (raia - (nRaias - 1)) * passo - passo / 2 : (raia - (nRaias - 1) / 2) * passo;
        m.origem = [-V / 2 + plano[i].xFechada + f.largura / 2, base + (A - H) / 2, z];
        m.mov = { tipo: 'correr' };
        return m;
      });
    } else {
      let lista;
      if (par) {
        let a = folhaDe(dados, 0), b = folhaDe(dados, dados.geo.folhas.length > 1 ? 1 : 0);
        if (a.lado === 'Direita' && b.lado === 'Esquerda') [a, b] = [b, a];
        if (a.lado !== 'Esquerda') a = virar(a, dados.geo.puxador && dados.geo.puxador.tamanho);
        if (b.lado !== 'Direita') b = virar(b, dados.geo.puxador && dados.geo.puxador.tamanho);
        lista = [a, b];
      } else {
        let i = 0;
        if (giro) {
          const todas = dados.geo.folhas.map((_, k) => folhaDe(dados, k));
          const diferentes = new Set(todas.map(f => `${f.lado}|${f.largura}|${f.posicoes.join(',')}`)).size > 1;
          folhasEscolhiveis = diferentes ? todas.length : 1;
          if (diferentes) i = Math.min(todas.length - 1, Math.max(0, Math.floor(num(e.folha))));
        }
        let f = folhaDe(dados, i);
        if (giro && e.invertido) f = virar(f, dados.geo.puxador && dados.geo.puxador.tamanho);
        lista = [f];
      }
      V = lista.reduce((a, f) => a + f.largura, 0) + FOLGA_PAR * (lista.length - 1);
      A = H;
      let x = -V / 2;
      folhas = lista.map(f => {
        const m = montarFolha(dados, f, H, visual, mats, !!e.comFuros);
        m.origem = [x + f.largura / 2, base, m.espessura / 2];
        x += f.largura + FOLGA_PAR;
        if (gaveta) { m.caixas = m.caixas.concat(caixaGaveta(f.largura, H, m.espessura)); m.mov = { tipo: 'gaveta' }; }
        else m.mov = { tipo: basc ? 'basculante' : 'giro', lado: f.lado };
        return m;
      });
    }

    const zs = folhas.map(f => f.origem[2]);
    const realista = !!e.realista && !imp && cenario === 'armario'; // só o cenário Armário do sistema é decorado
    let ambiente = montarAmbiente({ cenario: imp ? (armario ? 'armario' : 'vao') : divisoria ? 'vao' : cenario, frente, V, A, base, raias: nRaias, passo, dados, zs, larguraMin: realista ? LARGURA_REALISTA : 0 });
    if (realista && e.objetos !== false) ambiente = ambiente.concat(Decoracao.interior({ pecas: ambiente, V }));
    let dentro = null;
    if (divisoria) { // do 'vao' aproveita só a pessoa e o trilho inferior
      const medidas = e.medidas || {};
      dentro = Ambientes.montar({ id: cenario, vao: { altura: A, largura: V }, raias: Math.max(1, nRaias), passo, zs, porFora,
        paredeAParede: e.paredeAParede !== false, medidas, lado: e.lado });
      if (porFora) avisos.push('Esta abertura sai do vão: o ambiente aparece com parede dos lados.');
      avisos.push(...dentro.avisos);
      // por fora do vão o trilho superior aparece sob o pórtico: com seção desenhada, no lugar do bloco
      const t = trilhosDoItem(frente, dados).sup, secao = t ? D3.secaoDoTrilho(t.nome) : null;
      if (secao) dentro.pecas = dentro.pecas.flatMap(p => (p.id === 'trilho-fora' ? trilhoComSecao(secao, t, { id: p.id, comprimento: p.w, y: base + A, z: p.z, faixa: p.d, acabamento: dados.geo.acabamento }) : [p]));
      let outros = ambiente.filter(p => p.papel === 'pessoa' || p.id.startsWith('trilho-inf'));
      // em cômodo justo a pessoa fica no segundo ambiente, vista através da porta sem tapá-la
      if (dentro.medidas.largura / 2 < V / 2 + 1500) {
        const z = -Math.min(450, dentro.medidas.compFundo / 2);
        outros = outros.filter(p => p.papel !== 'pessoa').concat(pessoa(-V / 2 + 262, z));
      }
      ambiente = dentro.pecas.concat(outros);
    }
    let importado = null;
    if (imp) { // o ambiente vem do arquivo; do sistema ficam a pessoa, os trilhos e, no armário, o móvel
      const x = e.importado;
      const m = Motor.montar(x.ambiente, { tipo: imp.tipo, vao: { altura: A, largura: V }, base, medidas: x.medidas, piso: x.piso, ocultos: x.ocultos, deslocados: x.deslocados });
      const nossas = ambiente.filter(p => p.papel === 'pessoa' || p.papel === 'trilho' || (armario && (p.id.startsWith('movel-') || p.id === 'cabideiro')));
      ambiente = m.pecas.concat(nossas);
      avisos.push(...m.avisos);
      importado = { id: imp.id, tipo: imp.tipo, nome: x.ambiente.nome, medidas: m.medidas, moveis: m.moveis, limites: m.limites, passeio: m.passeio, camera: m.camera };
    }
    ambiente = ambiente.map(p => (p.papel === 'trilho' ? vestir(p, mats.perfil) : p)); // trilhos: mesmo acabamento do perfil
    const topo = base + A;
    const prof = armario ? profundidade(basc, nRaias, passo) : PROF_PAREDE;
    let movel = null; // só o cenário Armário do sistema: o móvel pode mudar de parede
    if (!imp && cenario === 'armario') {
      const m = comodoDoArmario({ ambiente, folhas, plano, V, prof, pedido: e.armario });
      ambiente = m.ambiente; movel = m.armario;
      if (realista) ambiente = ambiente.concat(Decoracao.comodo(movel));
    }
    const folga = 800; // nos ambientes, o quadro pega os móveis ao lado
    const min = { x: -V / 2 - folga, y: 0, z: -prof }, max = { x: V / 2 + folga, y: Math.max(topo + 200, 2000), z: 500 };
    const limites = { min, max, centro: { x: 0, y: max.y / 2, z: (min.z + max.z) / 2 }, tamanho: { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z } };
    let vista = { az: 28, el: basc ? -4 : 12, fov: 35 }; // o aéreo abre acima dos olhos: visto de baixo
    if (dentro) {
      // câmera de quem está na obra, à altura dos olhos (1500), SEMPRE à mesma distância da porta:
      // se ela acompanhasse o tamanho do cômodo, 3000 e 5000 pareceriam iguais
      const dist = 3500, mira = 1200;
      vista = { az: dentro.paredeAParede ? 0 : 18, el: Math.asin((1500 - mira) / dist) * 180 / Math.PI, fov: 55, alvo: [0, mira, 0], dist };
    }
    if (importado) {
      const c = importado.camera;
      vista = { az: c.az, el: c.el, fov: 55, alvo: [0, c.mira, 0], dist: c.distancia };
    }
    if (realista) { // a câmera abre no móvel, não no cômodo
      const s = movel.sala;
      vista = { ...vista, enquadra: { w: s.ext.esq + s.ext.dir, h: s.yMax - s.yMin, p: s.P } };
      limites.centro = { x: 0, y: (s.yMin + s.yMax) / 2, z: -s.P / 2 };
    }
    return { ok: true, armario: movel, importado, motivo: '', funcionamento, vista, divisoria: dentro ? { ...divisoria, forro: dentro.forro, paredeAParede: dentro.paredeAParede, podeParedeAParede: !porFora, medidas: dentro.medidas, nomes: dentro.nomes, lado: dentro.lado, cozinha: divisoria.par.startsWith('cozinha') } : null, cenario, cenarios, aberturas, abertura, folhasEscolhiveis, folhas, ambiente, avisos, limites, plano, vao: { altura: A, largura: V, base } };
  }

  // figura humana de 1700 mm feita de elipsoides e troncos de cone; (px, pz) = centro. w/h/d = caixa de cada parte;
  // cone: base = largura embaixo em relação à de cima
  function pessoa(px, pz) {
    const pele = '#d9a888', cabelo = '#3a2a20', camisa = '#e9e6e0', calca = '#39465a', sapato = '#2a2422';
    const parte = (nome, forma, cor, dx, y, dz, w, h, d, extra) => ({ id: `pessoa-${nome}`, papel: 'pessoa', forma, cor, x: px + dx, y, z: pz + dz, w, h, d, ...extra });
    const lados = [['esq', -1], ['dir', 1]];
    return [
      parte('cabeca', 'esfera', pele, 0, 1578, 0, 180, 225, 200),
      parte('cabelo', 'esfera', cabelo, 0, 1632, -22, 202, 136, 210),
      parte('pescoco', 'cone', pele, 0, 1455, 0, 90, 90, 90, { base: 1.15 }),
      parte('ombros', 'esfera', camisa, 0, 1380, 0, 410, 130, 215),
      parte('tronco', 'cone', camisa, 0, 1180, 0, 380, 420, 210, { base: 0.76 }),
      parte('quadril', 'esfera', calca, 0, 930, 0, 310, 220, 205),
      ...lados.flatMap(([n, l]) => [
        parte(`braco-${n}`, 'cone', camisa, l * 214, 1190, 0, 92, 440, 100, { base: 0.78, inclinado: l * 4 }),
        parte(`antebraco-${n}`, 'cone', pele, l * 225, 855, 12, 70, 260, 72, { base: 0.72, inclinado: l * 2 }),
        parte(`mao-${n}`, 'esfera', pele, l * 228, 685, 18, 58, 120, 80),
        parte(`perna-${n}`, 'cone', calca, l * 86, 690, 0, 158, 480, 165, { base: 0.74 }),
        parte(`canela-${n}`, 'cone', calca, l * 90, 260, 0, 118, 400, 124, { base: 0.78 }),
        parte(`sapato-${n}`, 'esfera', sapato, l * 92, 38, 35, 112, 76, 250)
      ])
    ];
  }

  // trilhos do acessório: superior (classe/nome com "sup"; na falta, o primeiro que não seja "inf") e inferior
  const textoTrilho = t => Regras.semAcento(`${t.classe || ''} ${t.nome || ''}`);
  function trilhosDoItem(frente, dados) {
    const lista = (frente === 'Porta de Correr' && dados.correr && dados.correr.comSistema && dados.correr.trilhos) || [];
    return { lista, sup: lista.find(t => /sup/.test(textoTrilho(t))) || lista.find(t => !/inf/.test(textoTrilho(t))) || null, inf: lista.find(t => /inf/.test(textoTrilho(t))) || null };
  }
  // peças do trilho com seção desenhada; y = face de baixo; largura = faixa das raias, dividida pela quantidade
  function trilhoComSecao(secao, t, o) {
    const q = Math.max(1, Math.floor(num(t.qtd)) || 1);
    return D3.caixasTrilho(secao, { id: o.id, comprimento: o.comprimento, x: 0, y: o.y, z: o.z, qtd: q, passo: o.faixa / q, nome: t.nome, acabamento: o.acabamento })
      .map(c => ({ ...c, papel: 'trilho' }));
  }

  const profundidade = (basc, raias, passo) => (basc ? PROF_AEREO : Math.max(PROF_ARMARIO, raias * passo + 150)); // muitos trilhos: móvel mais fundo

  // o armário muda de lugar: paredes laterais saindo das pontas da do fundo, o que é do móvel marcado (continua
  // no referencial dele), a pessoa fora do caminho e a porta de giro sem entrar na parede do canto
  function comodoDoArmario({ ambiente, folhas, plano, V, prof, pedido }) {
    const doMovel = p => p.papel === 'movel' || p.papel === 'trilho' || p.id === 'cabideiro';
    const pecas = ambiente.filter(p => p.papel !== 'pessoa').map(p => (doMovel(p) ? { ...p, doArmario: true } : p));
    const fundo = pecas.find(p => p.id === 'parede-fundo');
    // quanto o armário ocupa para cada lado; no correr que sai do vão, o curso da folha conta
    const ext = { esq: V / 2 + PAINEL, dir: V / 2 + PAINEL };
    (plano || []).forEach(f => {
      ext.esq = Math.max(ext.esq, V / 2 - Math.min(f.xFechada, f.xAberta));
      ext.dir = Math.max(ext.dir, Math.max(f.xFechada, f.xAberta) + f.largura - V / 2);
    });
    const alturas = pecas.filter(p => p.doArmario && Number.isFinite(p.h)).flatMap(p => [p.y - p.h / 2, p.y + p.h / 2])
      .concat(folhas.flatMap(f => [f.origem[1], f.origem[1] + f.altura]));
    const frente = Math.max(3000, ext.esq + ext.dir + 600 - prof);
    const sala = { V, P: prof, painel: PAINEL, largura: fundo.w, frente, altura: fundo.h, ext, yMin: Math.min(...alturas), yMax: Math.max(...alturas) };
    const estado = Armario.ajustar(sala, pedido || Armario.ORIGEM), t = Armario.transformacao(sala, estado);
    folhas.forEach(f => {
      if (f.mov.tipo !== 'giro') return;
      const x = f.origem[0] + (f.mov.lado === 'Esquerda' ? -1 : 1) * f.largura / 2;
      const saliencia = Math.max(0, ...f.caixas.map(c => c.z + c.d / 2 - f.espessura / 2).filter(Number.isFinite));
      f.mov.maximo = Armario.anguloGiro(Armario.folgaDaDobradica(sala, estado, f.mov.lado, x), f.largura, saliencia);
    });
    const comprimento = frente + prof + PROF_PAREDE;
    const lateral = (id, lado) => ({ id, papel: 'parede', x: lado * (sala.largura + PROF_PAREDE) / 2, y: sala.altura / 2, z: frente - comprimento / 2, w: PROF_PAREDE, h: sala.altura, d: comprimento });
    const chao = pecas.map(p => (p.id === 'piso' ? { ...p, z: (frente - prof) / 2, d: frente + prof } : p));
    const onde = Armario.posicaoPessoa(sala, estado);
    return { ambiente: chao.concat(lateral('parede-lado-esq', -1), lateral('parede-lado-dir', 1), pessoa(onde.x, onde.z)), armario: { sala, estado, t } };
  }

  function montarAmbiente({ cenario, frente, V, A, base, raias, passo, dados, zs, larguraMin }) {
    const lista = [];
    const add = (id, papel, x, y, z, w, h, d) => lista.push({ id, papel, x, y, z, w, h, d });
    const basc = frente === 'Porta basculante', gaveta = frente === 'Frente de gaveta', correr = frente === 'Porta de Correr';
    const armario = cenario === 'armario';
    const topo = base + A;
    // trilhos com seção: calculados antes, porque a estrutura abre espaço para o que passa da folga do vão
    const tr = trilhosDoItem(frente, dados), H = num(dados.geo.altura);
    const secSup = tr.sup ? D3.secaoDoTrilho(tr.sup.nome) : null, secInf = tr.inf ? D3.secaoDoTrilho(tr.inf.nome) : null;
    const ySup = secSup ? Math.max(topo - secSup.altura, base + (A + H) / 2) : 0;
    const yInf = secInf ? Math.min(base + secInf.altura, base + (A - H) / 2) - secInf.altura : 0;
    const excSup = secSup ? Math.max(0, ySup + secSup.altura - topo) : 0, excInf = secInf ? Math.max(0, base - yInf) : 0;
    const altoMovel = gaveta ? Math.max(900, topo + 200) : topo + excSup + PAINEL;
    const alturaParede = Math.max(2700, Math.max(topo, altoMovel) + 300);
    const larguraParede = Math.max(V + 2 * Math.max(1200, V), larguraMin || 0);

    if (armario) {
      const P = profundidade(basc, raias, passo);
      add('piso', 'piso', 0, -10, -P / 2 + 1500, larguraParede, 20, P + 3000);
      add('parede-fundo', 'parede', 0, alturaParede / 2, -P - PROF_PAREDE / 2, larguraParede, alturaParede, PROF_PAREDE);
      const baixo = gaveta ? BASE_ARMARIO : base - excInf;
      const alt = altoMovel - (baixo - PAINEL);
      add('movel-lado-esq', 'movel', -V / 2 - PAINEL / 2, baixo - PAINEL + alt / 2, -P / 2, PAINEL, alt, P);
      add('movel-lado-dir', 'movel', V / 2 + PAINEL / 2, baixo - PAINEL + alt / 2, -P / 2, PAINEL, alt, P);
      add('movel-topo', 'movel', 0, altoMovel - PAINEL / 2, -P / 2, V, PAINEL, P);
      add('movel-base', 'movel', 0, baixo - PAINEL / 2, -P / 2, V, PAINEL, P);
      add('movel-fundo', 'movel', 0, baixo - PAINEL + alt / 2, -P + PAINEL / 2, V, alt, PAINEL);
      const rodape = BASE_ARMARIO - PAINEL - excInf;
      if (!basc && rodape > 1) add('movel-rodape', 'movel', 0, rodape / 2, -P / 2 - 20, V + 2 * PAINEL, rodape, P - 40);
      const frenteInt = correr ? -raias * passo - 8 : -20, fundoInt = -P + PAINEL;
      const dInt = Math.max(100, frenteInt - fundoInt), zInt = fundoInt + dInt / 2;
      if (gaveta) {
        // frentes fixas abaixo e acima da gaveta que abre
        const fixa = (id, y0, y1) => { if (y1 - y0 > 20) add(id, 'movel', 0, (y0 + y1) / 2, PAINEL / 2, V, y1 - y0, PAINEL); };
        fixa('movel-frente-baixo', BASE_ARMARIO, base - 3);
        fixa('movel-frente-cima', topo + 3, altoMovel - PAINEL);
      } else if (basc) {
        add('movel-prateleira', 'movel', 0, base + A / 2, zInt, V, PAINEL, dInt);
      } else {
        add('movel-prateleira-alta', 'movel', 0, base + A * 0.75, zInt, V, PAINEL, dInt);
        add('movel-prateleira-baixa', 'movel', 0, base + A * 0.3, zInt, V, PAINEL, dInt);
        if (A >= 1600) add('cabideiro', 'objeto', 0, base + A * 0.75 - 70, zInt, V, 25, 25);
      }
    } else {
      add('piso', 'piso', 0, -10, 0, larguraParede, 20, 6000);
      const lado = (larguraParede - V) / 2;
      add('parede-esq', 'parede', -V / 2 - lado / 2, alturaParede / 2, 0, lado, alturaParede, PROF_PAREDE);
      add('parede-dir', 'parede', V / 2 + lado / 2, alturaParede / 2, 0, lado, alturaParede, PROF_PAREDE);
      add('parede-verga', 'parede', 0, (topo + excSup + alturaParede) / 2, 0, V, alturaParede - topo - excSup, PROF_PAREDE);
      if (cenario === 'divisoria') {
        const xe = -V / 2 - 700, xd = V / 2 + 800;
        add('sofa-assento', 'objeto', xe, 220, 1750, 700, 440, 1600);
        add('sofa-encosto', 'objeto', xe - 270, 620, 1750, 160, 400, 1600);
        add('mesa-tampo', 'objeto', xd, 450, 1600, 900, 40, 600);
        add('mesa-pe', 'objeto', xd, 215, 1600, 120, 430, 120);
        add('cama', 'objeto', V / 2 + 400, 230, -1600, 1500, 460, 1900);
        add('cama-travesseiro', 'objeto', V / 2 + 400, 520, -2350, 1100, 120, 350);
      }
    }

    // trilhos do correr com sistema: sempre do tamanho do vão
    if (tr.lista.length) {
      const z = (Math.min(...zs) + Math.max(...zs)) / 2, d = raias * passo + 20; // sobre as raias em uso
      const o = { comprimento: V, z, faixa: raias * passo, acabamento: dados.geo.acabamento };
      if (secSup) lista.push(...trilhoComSecao(secSup, tr.sup, { ...o, id: 'trilho-sup', y: ySup }));
      else add('trilho-sup', 'trilho', 0, topo - 8, z, V, 16, d);
      if (secInf) lista.push(...trilhoComSecao(secInf, tr.inf, { ...o, id: 'trilho-inf', y: yInf }));
      else if (tr.inf) add('trilho-inf', 'trilho', 0, base + 5, z, V, 10, d);
    }

    // pessoa de 1700 mm, à frente e à esquerda (noção de tamanho)
    lista.push(...pessoa(-V / 2 - 650, armario ? 350 : 650));
    return lista;
  }

  const posicoesFechadas = cena => cena.plano.map(f => f.xFechada);
  const posicoesAbertas = cena => Regras.posicoesCorrer(cena.plano, cena.plano.map(() => 1));
  const entre = (v, a, b) => Math.min(Math.max(v, a), b);

  // mão no correr: leva a folha i até x, como no trilho de verdade (dentro do vão, ou do fechado ao aberto quando corre por fora),
  // sem atravessar a vizinha do mesmo trilho
  function arrastarCorrer(cena, xs, i, x) {
    if (cena.funcionamento !== 'independente') return Regras.moverFolha(cena.plano, xs, i, x, cena.funcionamento);
    const f = cena.plano[i], V = cena.vao.largura;
    const porFora = f.xAberta < -0.5 || f.xAberta + f.largura > V + 0.5;
    let min = porFora ? Math.min(f.xFechada, f.xAberta) : Math.min(0, f.xFechada);
    let max = porFora ? Math.max(f.xFechada, f.xAberta) : Math.max(V - f.largura, f.xFechada);
    cena.plano.forEach((o, k) => {
      if (k === i || o.raia !== f.raia) return;
      if (o.xFechada < f.xFechada) min = Math.max(min, xs[k] + o.largura);
      else max = Math.min(max, xs[k] - f.largura);
    });
    const novo = xs.slice();
    novo[i] = min > max ? xs[i] : entre(x, min, max);
    return novo;
  }

  const puxar = (cena, xs, t) => Regras.puxar(cena.plano, xs, t, cena.funcionamento);
  const fracaoAberta = (cena, xs) => Regras.fracaoAberta(cena.plano, xs, cena.funcionamento);
  const conjunto = (cena, xs) => Regras.conjunto(cena.plano, xs, cena.funcionamento);
  const moverConjunto = (cena, xs, d) => Regras.moverConjunto(cena.plano, xs, d, cena.vao.largura);

  // quanto o ponto olhado deve andar (mm) para a imagem acompanhar o ponteiro que andou (dx, dy) px; az/el em graus
  function deslocarVista(az, el, dist, fov, alturaTela, dx, dy) {
    const k = 2 * dist * Math.tan(fov * Math.PI / 360) / Math.max(1, alturaTela);
    const a = az * Math.PI / 180, e = el * Math.PI / 180;
    const direita = [Math.cos(a), 0, -Math.sin(a)], cima = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
    return direita.map((d, i) => (-d * dx + cima[i] * dy) * k);
  }

  // mão no giro/basculante/gaveta: caminho = posições na tela do ponto segurado, de fechada (início) a aberta (fim);
  // d = quanto o ponteiro andou desde que segurou; t0 = abertura naquele momento
  function arrastarArco(caminho, d, t0) {
    const n = caminho.length - 1;
    const k = Math.min(n - 1, Math.floor(t0 * n)), r = t0 * n - k;
    const de = [0, 1].map(e => caminho[k][e] + (caminho[k + 1][e] - caminho[k][e]) * r);
    let comprimento = 0;
    for (let j = 0; j < n; j++) comprimento += Math.hypot(caminho[j + 1][0] - caminho[j][0], caminho[j + 1][1] - caminho[j][1]);
    if (comprimento < 60) { // quase não anda na tela (vista de frente, ou segurou junto à dobradiça): 200 px abrem tudo
      const v = [caminho[n][0] - caminho[0][0], caminho[n][1] - caminho[0][1]], m = Math.hypot(v[0], v[1]);
      const u = m > 1 ? [v[0] / m, v[1] / m] : [0, 1];
      return entre(t0 + (d[0] * u[0] + d[1] * u[1]) / 200, 0, 1);
    }
    const alvo = [de[0] + d[0], de[1] + d[1]];
    let melhor = t0, menor = Infinity;
    for (let j = 0; j < n; j++) {
      const a = caminho[j], v = [caminho[j + 1][0] - a[0], caminho[j + 1][1] - a[1]], q = v[0] * v[0] + v[1] * v[1];
      const s = q > 0 ? entre(((alvo[0] - a[0]) * v[0] + (alvo[1] - a[1]) * v[1]) / q, 0, 1) : 0;
      const dist = Math.hypot(a[0] + v[0] * s - alvo[0], a[1] + v[1] * s - alvo[1]);
      if (dist < menor) { menor = dist; melhor = (j + s) / n; }
    }
    return melhor;
  }

  // movimento de cada folha: progresso (0 fechada .. 1 aberta) por folha; no correr, xs (posição de cada folha) tem prioridade
  function poses(cena, progressos, xsLivres) {
    const t = i => Math.min(1, Math.max(0, num(progressos && progressos[i])));
    const xs = cena.plano ? xsLivres || Regras.posicoesCorrer(cena.plano, cena.folhas.map((_, i) => t(i))) : null;
    return cena.folhas.map((f, i) => {
      const [x, y, z] = f.origem, m = f.mov, frente = z + f.espessura / 2;
      if (m.tipo === 'correr') return { tipo: 'deslizar', dx: xs[i] - cena.plano[i].xFechada, dy: 0, dz: 0 };
      if (m.tipo === 'gaveta') return { tipo: 'deslizar', dx: 0, dy: 0, dz: CURSO_GAVETA * t(i) };
      if (m.tipo === 'giro') {
        const esq = m.lado === 'Esquerda';
        return { tipo: 'girar', eixo: 'y', pivo: [x + (esq ? -1 : 1) * f.largura / 2, y, frente], angulo: (esq ? -1 : 1) * (m.maximo || ANG_GIRO) * t(i) };
      }
      const cima = m.lado === 'Topo';
      return { tipo: 'girar', eixo: 'x', pivo: [x, cima ? y + f.altura : y, frente], angulo: (cima ? -1 : 1) * ANG_BASC * t(i) };
    });
  }

  function aplicarPose(p, pose) {
    if (pose.tipo === 'deslizar') return [p[0] + pose.dx, p[1] + pose.dy, p[2] + pose.dz];
    const a = pose.angulo * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const x = p[0] - pose.pivo[0], y = p[1] - pose.pivo[1], z = p[2] - pose.pivo[2];
    const r = pose.eixo === 'y' ? [x * c + z * s, y, -x * s + z * c] : [x, y * c - z * s, y * s + z * c];
    return [r[0] + pose.pivo[0], r[1] + pose.pivo[1], r[2] + pose.pivo[2]];
  }

  return { FUNCIONAMENTOS: Regras.FUNCIONAMENTOS, deslocarVista, montar, poses, aplicarPose, puxar, fracaoAberta, conjunto, moverConjunto, posicoesFechadas, posicoesAbertas, arrastarCorrer, arrastarArco };
});
