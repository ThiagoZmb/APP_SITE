// ==========================================================================
// Estrutura de alumínio e vidro (PURO, navegador e Node): barras de perfil, vidros, LEDs e acessórios, em mm.
// Eixos: x = largura (para a direita), y = altura (para cima), z de trás (0) para a frente.
// Cada barra corre ao longo de um eixo; a posição dela nos dois eixos cruzados (CRUZADOS[eixo] = [u, v])
// é { de: 'inicio'|'fim', mm } contada a partir da face da caixa. As pontas guardam a quem estão presas
// ({ ref: 'caixa' | idBarra, ligacao: '90'|'45' }).
// A seção do perfil vem da biblioteca (secaoDe, último argumento de toda função) ou, se o perfil não tem
// desenho, da largura/altura digitadas (secoesDigitadas). Nunca se inventa medida. Sem dinheiro.
// ==========================================================================
(function (raiz, fabrica) {
  // EstruturaPecas usa Estrutura ao carregar. Consulte a medição só no redimensionamento.
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./movel.js'), () => require('./estrutura_pecas.js'));
  else raiz.Estrutura = fabrica(raiz.Movel, () => raiz.EstruturaPecas);
})(typeof self !== 'undefined' ? self : this, function (Movel, pecas) {
  'use strict';

  const MEDIDA_MAX = 10000;
  const SECAO_MAX = 300; // PerfilSecoes.LIMITES.dimMax
  const LIGACOES = ['90', '45'];
  const GIROS = [0, 90, 180, 270];
  const CRUZADOS = { x: ['z', 'y'], y: ['z', 'x'], z: ['x', 'y'] };
  const EIXOS = ['x', 'y', 'z'];

  const falha = erro => ({ ok: false, erro });
  // inteiro em mm, digitado ou numérico; qualquer outra coisa = NaN (mesma regra de Movel.inteiro)
  const inteiro = v => /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()) ? Number(v) : NaN;

  // Caixa inicial: 4 montantes (y), 4 travessas (x) e 4 barras de profundidade (z).
  // A abertura da seção (giro 0) fica em +v; as barras com v no 'fim' (direita/cima) são viradas
  // para a abertura ficar voltada para dentro da caixa.
  function caixaInicial(est) {
    const lig = est.ligacaoPadrao;
    const barra = (eixo, posU, posV, ini, fim) => {
      const [u, v] = CRUZADOS[eixo];
      const b = {
        id: est.proximoId++, eixo, produto: est.padrao.produto, acabamento: est.padrao.acabamento,
        giro: 0, virar: posV === 'fim',
        pos: { [u]: { de: posU, mm: 0 }, [v]: { de: posV, mm: 0 } },
        ini: { ref: ini, ligacao: lig }, fim: { ref: fim, ligacao: lig }
      };
      est.barras.push(b);
      return b;
    };
    const lados = ['inicio', 'fim'];
    // montantes: eixo y, u = z, v = x; vão de ponta a ponta na caixa
    const montante = {};
    for (const x of lados) for (const z of lados) montante[x + z] = barra('y', z, x, 'caixa', 'caixa').id;
    // travessas: eixo x, u = z, v = y; presas ao montante da esquerda e ao da direita do mesmo z
    for (const y of lados) for (const z of lados) barra('x', z, y, montante['inicio' + z], montante['fim' + z]);
    // profundidade: eixo z, u = x, v = y; presas ao montante de trás e ao da frente do mesmo x
    for (const y of lados) for (const x of lados) barra('z', x, y, montante[x + 'inicio'], montante[x + 'fim']);
  }

  function novo({ altura, largura, profundidade, inicio, ligacao, produto, acabamento, secao } = {}, secaoDe) {
    const a = inteiro(altura), l = inteiro(largura), p = inteiro(profundidade);
    for (const [nome, v] of [['altura', a], ['largura', l], ['profundidade', p]]) {
      if (!(v > 0 && v <= MEDIDA_MAX)) return falha(`Informe a ${nome} da estrutura em mm (número inteiro de 1 a ${MEDIDA_MAX}).`);
    }
    if (!['caixa', 'vazio'].includes(inicio)) return falha('Escolha o ponto de partida da estrutura.');
    if (!LIGACOES.includes(String(ligacao))) return falha('Escolha a ligação dos cantos: 45° ou 90°.');
    const prod = typeof produto === 'string' ? produto.trim() : '';
    if (!prod) return falha('Escolha o perfil da estrutura.');
    const secoesDigitadas = {};
    const daBiblioteca = typeof secaoDe === 'function' ? secaoDe(prod) : null;
    if (!daBiblioteca) {
      const s = secaoValida(prod, secao);
      if (!s.ok) return s;
      secoesDigitadas[prod] = s.secao;
    }
    const estrutura = {
      versao: 1, tipo: 'estrutura',
      altura: a, largura: l, profundidade: p,
      ligacaoPadrao: String(ligacao),
      padrao: { produto: prod, acabamento: acabamento === undefined || acabamento === null ? null : String(acabamento) },
      secoesDigitadas,
      barras: [], vidros: [], leds: [], acessorios: [],
      proximoId: 1
    };
    if (inicio === 'caixa') caixaInicial(estrutura);
    return { ok: true, estrutura };
  }

  // Seção da barra: primeiro a biblioteca; depois a medida digitada (retângulo, sem canal do vidro).
  function secaoDaBarra(est, barra, secaoDe) {
    const daBiblioteca = typeof secaoDe === 'function' ? secaoDe(barra.produto) : null;
    if (daBiblioteca) return daBiblioteca;
    const d = est && est.secoesDigitadas && est.secoesDigitadas[barra.produto];
    if (!d) return null;
    const l = d.largura, a = d.altura;
    return { largura: l, altura: a, contorno: [[0, 0], [l, 0], [l, a], [0, a]], vazados: [] };
  }

  // Seção no plano (u, v) da barra. virar: sy -> altura - sy (antes do giro).
  // Giro 0: (sx, sy); 90: (sy, L - sx); 180: (L - sx, A - sy); 270: (A - sy, sx).
  // A abertura (lado sy = altura) fica em +v, +u, -v, -u (giros 0/90/180/270), sinal trocado com virar.
  const ABERTURA = { 0: ['v', 1], 90: ['u', 1], 180: ['v', -1], 270: ['u', -1] };
  function secaoOrientada(barra, secao) {
    const L = secao.largura, A = secao.altura;
    const giro = GIROS.includes(barra.giro) ? barra.giro : 0;
    const virar = barra.virar === true;
    const ponto = ([sx, y]) => {
      const sy = virar ? A - y : y;
      if (giro === 90) return [sy, L - sx];
      if (giro === 180) return [L - sx, A - sy];
      if (giro === 270) return [A - sy, sx];
      return [sx, sy];
    };
    const deitada = giro === 90 || giro === 270;
    const [eixo, sinal] = ABERTURA[giro];
    const r = {
      du: deitada ? A : L,
      dv: deitada ? L : A,
      contorno: (secao.contorno || []).map(ponto),
      vazados: (secao.vazados || []).map(v => v.map(ponto)),
      abertura: { eixo, sinal: virar ? -sinal : sinal }
    };
    const c = secao.canalVidro;
    if (c && typeof c === 'object') {
      // faixa x0..x1 a partir de y0 até a abertura (sy = altura), como retângulo no plano (u, v)
      const p1 = ponto([c.x0, c.y0]), p2 = ponto([c.x1, A]);
      r.canalVidro = { u0: Math.min(p1[0], p2[0]), u1: Math.max(p1[0], p2[0]), v0: Math.min(p1[1], p2[1]), v1: Math.max(p1[1], p2[1]) };
    }
    return r;
  }

  // comprimento fixo da barra (mm, até 0,1) ou null = automático (pelos apoios)
  const comprimentoFixo = b => (Number.isFinite(b.comprimento) && b.comprimento > 0 ? b.comprimento : null);
  // mm com até uma casa: número ou texto com vírgula ou ponto, arredondado a 0,1; qualquer outra coisa = NaN
  function decimalMm(v) {
    const t = String(v === undefined || v === null ? '' : v).trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(t)) return NaN;
    return Math.round(Number(t) * 10) / 10;
  }

  // Resolução: posição de cada barra (caixa x0..z1), comprimento de corte e pendências.
  // Passo 1: medidas cruzadas (u, v) de todas as barras, que dependem só de pos e da seção.
  // Passo 2: pontas no eixo da barra. Ponta 'caixa' = face da caixa; ponta presa à barra B:
  // '90' = face de B mais próxima (a voltada para a outra ponta), '45' = face mais distante (quina externa).
  // Ref inexistente, sem seção ou paralela (mesmo eixo) = trata como 'caixa'. Nunca lança.
  function resolver(est, secaoDe) {
    const dim = { x: est.largura, y: est.altura, z: est.profundidade };
    const caixa = { x0: 0, x1: dim.x, y0: 0, y1: dim.y, z0: 0, z1: dim.z };
    const lig = l => LIGACOES.includes(String(l)) ? String(l) : String(est.ligacaoPadrao);
    const barras = Array.isArray(est.barras) ? est.barras : [];

    // passo 1: medidas cruzadas
    const cruz = new Map();
    for (const b of barras) {
      const secao = secaoDaBarra(est, b, secaoDe);
      if (!secao) { cruz.set(b.id, null); continue; }
      const o = secaoOrientada(b, secao);
      const [u, v] = CRUZADOS[b.eixo];
      const faixa = (eixo, med) => {
        const p = (b.pos && b.pos[eixo]) || { de: 'inicio', mm: 0 };
        const mm = Number(p.mm) || 0;
        return p.de === 'fim' ? [dim[eixo] - mm - med, dim[eixo] - mm] : [mm, mm + med];
      };
      cruz.set(b.id, { [u]: faixa(u, o.du), [v]: faixa(v, o.dv) });
    }

    const pendencias = [];
    const resolvidas = barras.map(b => {
      const r = { id: b.id, eixo: b.eixo, x0: null, x1: null, y0: null, y1: null, z0: null, z1: null, corte: null,
        ini: lig(b.ini && b.ini.ligacao), fim: lig(b.fim && b.fim.ligacao), erro: null };
      const c = cruz.get(b.id);
      if (!c) {
        r.erro = `Barra nº ${b.id} (${b.produto}): informe a largura e a altura da seção.`;
        pendencias.push(r.erro);
        return r;
      }
      const e = b.eixo;
      // faixa da barra B no eixo e, ou null se a ponta deve ser tratada como 'caixa'
      const faixaRef = ponta => {
        const ref = ponta && ponta.ref;
        if (ref === 'caixa' || ref === undefined || ref === null) return null;
        const alvo = barras.find(x => x.id === ref);
        if (!alvo || alvo.eixo === e) return null;
        const cb = cruz.get(alvo.id);
        return cb && cb[e] ? cb[e] : null;
      };
      const fIni = faixaRef(b.ini), fFim = faixaRef(b.fim);
      const centro = f => (f[0] + f[1]) / 2;
      const outroIni = fFim ? centro(fFim) : dim[e];   // referência da ponta oposta à inicial
      const outroFim = fIni ? centro(fIni) : 0;
      const face = (f, outro, ligacao) => {
        const perto = Math.abs(f[0] - outro) <= Math.abs(f[1] - outro) ? f[0] : f[1];
        const longe = perto === f[0] ? f[1] : f[0];
        return ligacao === '45' ? longe : perto;
      };
      const e0 = fIni ? face(fIni, outroIni, r.ini) : 0;
      // comprimento fixo (digitado nas Propriedades): a ponta de início fica no apoio, a do fim vai até início + comprimento
      const fixo = comprimentoFixo(b);
      const e1 = fixo !== null ? e0 + fixo : fFim ? face(fFim, outroFim, r.fim) : dim[e];
      const pos = { ...c, [e]: [e0, e1] };
      for (const eixo of EIXOS) { r[eixo + '0'] = pos[eixo][0]; r[eixo + '1'] = pos[eixo][1]; }
      r.corte = fixo !== null ? fixo : Math.round(e1 - e0);
      if (!(r.corte > 0)) {
        r.erro = `Barra nº ${b.id}: comprimento de corte ${r.corte} mm (precisa ser maior que zero).`;
      } else if (EIXOS.some(eixo => r[eixo + '0'] < 0 || r[eixo + '1'] > dim[eixo])) {
        r.erro = `Barra nº ${b.id} fora da estrutura.`;
      }
      if (r.erro) pendencias.push(r.erro);
      return r;
    });
    return { caixa, barras: resolvidas, pendencias, avisos: [] };
  }


  // ======================================================================
  // Edição (puras: nunca mudam a entrada). Mesmo estilo e formatos de retorno de calculo/movel.js.
  // ======================================================================
  const copia = o => JSON.parse(JSON.stringify(o));
  const ima = Movel && Movel.ima;
  const barraDe = (est, id) => est.barras.find(b => b.id === id);
  const dimDe = est => ({ x: est.largura, y: est.altura, z: est.profundidade });
  const limitar = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const centroDe = (rb, eixo) => (rb[eixo + '0'] + rb[eixo + '1']) / 2;
  const temMedida = rb => !!rb && rb.x0 !== null;
  // por onde a barra anda na vista de frente: travessa em y, montante em x, profundidade em x e y
  const MOVE = { x: ['y'], y: ['x'], z: ['x', 'y'] };
  const PONTAS = ['ini', 'fim'];

  // seção digitada: mesmas mensagens do novo()
  function secaoValida(prod, secao) {
    if (!secao || secao.largura === undefined || secao.altura === undefined || secao.largura === '' || secao.altura === '') {
      return falha(`O perfil ${prod} não tem desenho na biblioteca: informe a largura e a altura da seção (mm).`);
    }
    const sl = inteiro(secao.largura), sa = inteiro(secao.altura);
    if (!(sl >= 1 && sl <= SECAO_MAX && sa >= 1 && sa <= SECAO_MAX)) {
      return falha(`A seção do perfil ${prod} precisa de largura e altura em mm (números inteiros de 1 a ${SECAO_MAX}).`);
    }
    return { ok: true, secao: { largura: sl, altura: sa } };
  }

  // coloca a barra com a face de baixo/esquerda/trás em "inicio" (mm da caixa), mantendo o "de": dentro da caixa, ou
  // com livre = true, em qualquer lugar até onde a estrutura chegaria a MEDIDA_MAX (o ajuste ao contorno vem depois)
  function posicionar(est, b, eixo, inicio, med, livre = false) {
    const dim = dimDe(est)[eixo];
    const s = livre ? limitar(Math.round(inicio), dim - MEDIDA_MAX, MEDIDA_MAX - med) : limitar(Math.round(inicio), 0, dim - med);
    const de = b.pos[eixo] && b.pos[eixo].de === 'fim' ? 'fim' : 'inicio';
    b.pos[eixo] = { de, mm: de === 'fim' ? dim - s - med : s };
  }

  // a barra resolvida rb (perpendicular a "eixo") atravessa a linha de centro c ({ u, v })?
  const cruza = (rb, eixo, c) => temMedida(rb) && rb.eixo !== eixo &&
    CRUZADOS[eixo].every(a => rb[a + '0'] <= c[a] && c[a] <= rb[a + '1']);
  const linhaDe = (rb, eixo) => Object.fromEntries(CRUZADOS[eixo].map(a => [a, centroDe(rb, a)]));

  // apoio de uma ponta: a barra perpendicular que atravessa a linha, mais próxima de "ref" do lado da ponta; senão a caixa
  function apoio(r, eixo, linha, ponta, ref, ignorar) {
    let melhor = null;
    for (const rb of r.barras) {
      if (ignorar.includes(rb.id) || !cruza(rb, eixo, linha)) continue;
      const m = centroDe(rb, eixo);
      if (ponta === 'ini' ? !(m < ref) : !(m > ref)) continue;
      if (!melhor || (ponta === 'ini' ? m > melhor.m : m < melhor.m)) melhor = { id: rb.id, m };
    }
    return melhor ? melhor.id : 'caixa';
  }

  // pontas das barras dadas cujo apoio sumiu ou deixou de cruzar a linha delas: prende de novo (mantém a ligação)
  function reencaixar(est, ids, secaoDe) {
    for (const id of ids) {
      const b = barraDe(est, id);
      if (!b) continue;
      const r = resolver(est, secaoDe), rb = r.barras.find(q => q.id === id);
      if (!temMedida(rb)) continue;
      const linha = linhaDe(rb, b.eixo);
      const meio = rb.corte > 0 ? centroDe(rb, b.eixo) : dimDe(est)[b.eixo] / 2;
      for (const p of PONTAS) {
        const ref = b[p] && b[p].ref;
        if (ref === 'caixa') continue;
        const alvo = r.barras.find(q => q.id === ref);
        if (alvo && cruza(alvo, b.eixo, linha)) continue;
        b[p] = { ref: apoio(r, b.eixo, linha, p, meio, [id]), ligacao: b[p] ? b[p].ligacao : est.ligacaoPadrao };
      }
    }
  }
  const presasA = (est, id) => est.barras.filter(b => b.id !== id && PONTAS.some(p => b[p] && b[p].ref === id)).map(b => b.id);

  // (x, y) da vista de frente = centro da barra nova; as pontas nascem em 90°.
  // Leitura do brief ("na barra de eixo z, a posição em z vai para a face da frente"): as barras x e y, que não têm z
  // na vista de frente, vão para a face da frente; a barra z fica no (x, y) clicado e procura os apoios a partir do meio da profundidade.
  function inserirBarra(est, eixo, x, y, secaoDe) {
    if (!EIXOS.includes(eixo)) return falha('Escolha a direção da barra.');
    if (!Number.isFinite(x) || !Number.isFinite(y)) return falha('Posição inválida.');
    const m = copia(est), dim = dimDe(m), ponto = { x, y, z: dim.z / 2 };
    const b = {
      id: m.proximoId, eixo, produto: m.padrao.produto, acabamento: m.padrao.acabamento, giro: 0, virar: false, pos: {},
      ini: { ref: 'caixa', ligacao: '90' }, fim: { ref: 'caixa', ligacao: '90' }
    };
    const secao = secaoDaBarra(m, b, secaoDe);
    if (!secao) return falha(`O perfil ${b.produto} não tem desenho na biblioteca: informe a largura e a altura da seção (mm).`);
    const o = secaoOrientada(b, secao), [u, v] = CRUZADOS[eixo], med = { [u]: o.du, [v]: o.dv };
    for (const a of [u, v]) {
      if (a === 'z') { b.pos.z = { de: 'fim', mm: 0 }; continue; }
      b.pos[a] = { de: ponto[a] > dim[a] / 2 ? 'fim' : 'inicio', mm: 0 };
      posicionar(m, b, a, ponto[a] - med[a] / 2, med[a]);
    }
    m.proximoId++;
    m.barras.push(b);
    const r = resolver(m, secaoDe), linha = linhaDe(r.barras.find(q => q.id === b.id), eixo);
    for (const p of PONTAS) b[p].ref = apoio(r, eixo, linha, p, ponto[eixo], [b.id]);
    return ajustado({ ok: true, estrutura: m, id: b.id }, secaoDe);
  }

  const bloqueada = (est, id) => (est.bloqueadas || []).includes(id);
  function bloquear(est, id, sim = true) {
    const m = copia(est), l = (m.bloqueadas || []).filter(i => i !== id);
    if (sim) l.push(id);
    if (l.length) m.bloqueadas = l; else delete m.bloqueadas;
    return m;
  }
  function desbloquearTudo(est) { const m = copia(est); delete m.bloqueadas; return m; }

  // por onde a barra anda no eixo (cruzado a ela): até a vizinha paralela mais próxima que se sobrepõe nos outros dois eixos
  // (a regra de folgas); do lado sem vizinha, até onde a estrutura chegaria a MEDIDA_MAX; num eixo que as barras não
  // fecham, até a caixa (ela não cresceria). [lo, hi] = onde as faces da barra podem chegar
  function limitesLivres(est, r, b, eixo) {
    const atual = r.barras.find(q => q.id === b.id), outros = EIXOS.filter(a => a !== eixo);
    const sobra = contornoDasBarras(r, eixo) ? MEDIDA_MAX - dimDe(est)[eixo] : 0;
    let lo = Math.min(r.caixa[eixo + '0'] - sobra, atual[eixo + '0']), hi = Math.max(r.caixa[eixo + '1'] + sobra, atual[eixo + '1']);
    for (const q of r.barras) {
      if (q.id === b.id || q.eixo !== b.eixo || !temMedida(q)) continue;
      if (!outros.every(a => q[a + '0'] < atual[a + '1'] && atual[a + '0'] < q[a + '1'])) continue;
      if (q[eixo + '1'] <= atual[eixo + '0']) lo = Math.max(lo, q[eixo + '1']);
      else if (q[eixo + '0'] >= atual[eixo + '1']) hi = Math.min(hi, q[eixo + '0']);
    }
    return [lo, hi];
  }

  // Núcleo de mover, sem o ajuste: alvo = { x?, y?, z? } (centro desejado), só nos eixos dados.
  //  - eixo cruzado (u, v): a barra anda inteira, livre (limitesLivres, pode passar da face), com ímã na caixa e nas
  //    faces/centros das outras barras;
  //  - eixo da própria barra: o comprimento vem dos apoios, então ela vai de vão em vão: as pontas se prendem de novo
  //    aos apoios em volta do centro pedido (como inserirBarra), sem ímã; sem apoio, a face da caixa (nunca sai dela).
  // As pontas das presas a ela se prendem de novo só depois do ajuste ao contorno (assentar).
  function moverSolto(est, id, alvo, eixos, tolerancia, semIma, secaoDe) {
    const m = copia(est), b = barraDe(m, id), guias = [];
    if (!b) return { estrutura: m, guias };
    const r = resolver(m, secaoDe), atual = r.barras.find(q => q.id === id);
    if (!temMedida(atual)) return { estrutura: m, guias };
    const dim = dimDe(m), presas = presasA(m, id);
    // alvos do ímã: a caixa e as outras barras (menos as que andam junto com esta)
    const outras = r.barras.filter(q => q.id !== id && !presas.includes(q.id) && temMedida(q));
    for (const a of eixos) {
      if (a === b.eixo || !Number.isFinite(alvo[a])) continue;
      const med = atual[a + '1'] - atual[a + '0'], [lo, hi] = limitesLivres(m, r, b, a);
      let inicio = alvo[a] - med / 2;
      if (!semIma) {
        const candidatos = [0, dim[a], dim[a] / 2, ...outras.flatMap(q => [q[a + '0'], q[a + '1'], centroDe(q, a)])];
        let melhor = null;
        for (const desvio of [0, med / 2, med]) {
          const g = ima(inicio + desvio, candidatos, tolerancia);
          const d = g.preso === null ? Infinity : Math.abs(g.preso - inicio - desvio);
          if (d < Infinity && (!melhor || d < melhor.d)) melhor = { d, inicio: g.preso - desvio, mm: g.preso };
        }
        // o limite vale mais que o ímã: guia de um ponto que a barra não pode alcançar não aparece
        if (melhor) { inicio = melhor.inicio; if (inicio >= lo && inicio + med <= hi) guias.push({ eixo: a, mm: melhor.mm }); }
      }
      posicionar(m, b, a, limitar(inicio, lo, hi - med), med, true);
    }
    if (eixos.includes(b.eixo) && Number.isFinite(alvo[b.eixo])) vaoNoEixo(m, b, alvo[b.eixo], [id, ...presas], secaoDe);
    return { estrutura: m, guias };
  }

  // problemas de uma estrutura: barras com erro no resolver e barras de comprimento fixo sobrepostas a outra barra
  // (menos as que se prendem uma à outra, que se encostam ou cruzam no canto)
  function problemas(est, secaoDe, paralelas = false) {
    const r = resolver(est, secaoDe), sobre = new Set();
    const presa = (a, c) => PONTAS.some(p => (a[p] && a[p].ref === c.id) || (c[p] && c[p].ref === a.id));
    for (const f of r.barras) {
      const bf = barraDe(est, f.id);
      const fixa = comprimentoFixo(bf) !== null;
      if (!temMedida(f) || (!fixa && !paralelas)) continue;
      for (const q of r.barras) {
        if (q.id === f.id || !temMedida(q)) continue;
        const paralela = paralelas && q.eixo === f.eixo;
        if (!paralela && (!fixa || presa(bf, barraDe(est, q.id)))) continue;
        if (EIXOS.every(a => f[a + '0'] < q[a + '1'] && q[a + '0'] < f[a + '1'])) sobre.add(f.id + ':' + q.id);
      }
    }
    return { resolvido: r, comErro: new Set(r.barras.filter(q => q.erro).map(q => q.id)), sobre };
  }
  // há problema em `depois` que não existia em `antes` (= problemas(...) já calculado)?
  function problemaNovo(antes, depois, secaoDe) {
    return primeiroProblemaNovo(antes, depois, secaoDe) !== null;
  }
  // id da primeira barra (na ordem da lista) com erro novo ou sobreposição nova (a de comprimento fixo); null = nenhuma
  function primeiroProblemaNovo(antes, depois, secaoDe) {
    return idProblemaNovo(antes, problemas(depois, secaoDe), depois.barras);
  }
  function idProblemaNovo(antes, d, barras) {
    const sobre = new Set([...d.sobre].filter(k => !antes.sobre.has(k)).map(k => Number(k.split(':')[0])));
    const b = barras.find(q => (d.comErro.has(q.id) && !antes.comErro.has(q.id)) || sobre.has(q.id));
    return b ? b.id : null;
  }

  // termina um arraste: ajusta a caixa ao contorno (fixas = ficam paradas na tela mesmo encostadas), prende de novo as
  // pontas da barra e das presas a ela, e confere com a estrutura de entrada. null = a posição não vale
  function assentar(solto, id, fixas, antes, secaoDe) {
    const a = ajustar(solto.estrutura, secaoDe, fixas);
    if (!a.ok) return null;
    reencaixar(a.estrutura, [id, ...presasA(a.estrutura, id)], secaoDe);
    const b = ajustar(a.estrutura, secaoDe, fixas);
    if (!b.ok || problemaNovo(antes, b.estrutura, secaoDe)) return null;
    const origem = e => a.origem[e] + b.origem[e];
    return { estrutura: b.estrutura, origem, guias: solto.guias.map(g => ({ ...g, mm: g.mm + origem(g.eixo) })) };
  }

  // o alvo não vale: a barra para no ponto válido mais longe entre onde está e o alvo (busca na reta, de 1 em 1 mm;
  // nunca volta pulando à origem). null se nem a posição atual vale
  function ultimaValida(est, id, alvo, eixos, tentar, secaoDe) {
    const rb = resolver(est, secaoDe).barras.find(q => q.id === id);
    const usados = eixos.filter(a => Number.isFinite(alvo[a]));
    const de = Object.fromEntries(usados.map(a => [a, centroDe(rb, a)]));
    const em = t => tentar(Object.fromEntries(usados.map(a => [a, de[a] + t * (alvo[a] - de[a])])));
    const dist = Math.max(0, ...usados.map(a => Math.abs(alvo[a] - de[a])));
    let melhor = em(0), lo = 0, hi = 1;
    if (!melhor) return null;
    while ((hi - lo) * dist > 1) {
      const meio = (lo + hi) / 2, r = em(meio);
      if (r) { lo = meio; melhor = r; } else hi = meio;
    }
    return melhor;
  }

  // mover: as barras presas a ela acompanham; a caixa segue o contorno (a face que a barra passa anda junto).
  // Posição que cria pendência ou sobreposição nova (ou que o ajuste recusa) não vale: para na última válida.
  function moverNosEixos(est, id, alvo, eixos, tolerancia, semIma, secaoDe) {
    const nada = () => ({ estrutura: copia(est), guias: [] });
    const b = barraDe(est, id);
    if (!b || bloqueada(est, id) || !temMedida(resolver(est, secaoDe).barras.find(q => q.id === id))) return nada();
    const antes = problemas(est, secaoDe);
    const tentar = (a, sem) => {
      const r = assentar(moverSolto(est, id, a, eixos, tolerancia, sem, secaoDe), id, null, antes, secaoDe);
      return r && { estrutura: r.estrutura, guias: r.guias };
    };
    return tentar(alvo, semIma) || ultimaValida(est, id, alvo, eixos, a => tentar(a, true), secaoDe) || nada();
  }

  // barra no próprio eixo: prende as pontas aos apoios do vão (entre duas barras que cruzam a linha dela, ou a caixa)
  // que contém c; vão que daria comprimento inválido ou barra fora da caixa é pulado (vai para o válido mais perto).
  // Nenhum válido: as pontas ficam como estavam.
  function vaoNoEixo(m, b, c, ignorar, secaoDe) {
    const e = b.eixo, dim = dimDe(m)[e], antes = { ini: b.ini, fim: b.fim };
    const r = resolver(m, secaoDe), linha = linhaDe(r.barras.find(q => q.id === b.id), e);
    const marcos = [0, ...r.barras.filter(q => !ignorar.includes(q.id) && cruza(q, e, linha)).map(q => centroDe(q, e)), dim]
      .filter((v, i, l) => l.indexOf(v) === i).sort((p, q) => p - q);
    const vaos = [];
    for (let i = 0; i + 1 < marcos.length; i++) vaos.push((marcos[i] + marcos[i + 1]) / 2);
    const dentro = (i) => marcos[i] <= c && c <= marcos[i + 1];
    const ordem = vaos.map((meio, i) => ({ meio, d: dentro(i) ? -1 : Math.abs(meio - c) })).sort((p, q) => p.d - q.d);
    for (const { meio } of ordem) {
      for (const p of PONTAS) b[p] = { ref: apoio(r, e, linha, p, meio, ignorar), ligacao: antes[p] ? antes[p].ligacao : m.ligacaoPadrao };
      const rb = resolver(m, secaoDe).barras.find(q => q.id === b.id);
      if (temMedida(rb) && !rb.erro) return;
    }
    b.ini = antes.ini; b.fim = antes.fim;
  }

  // arrasto livre (Ctrl + arrastar): (x, y) = onde o centro da barra deve ficar, nos eixos de MOVE (o plano de sempre)
  function mover(est, id, x, y, tolerancia, semIma, secaoDe) {
    const b = barraDe(est, id);
    return moverNosEixos(est, id, { x, y }, b ? MOVE[b.eixo] : [], tolerancia, semIma, secaoDe);
  }

  // gizmo de mover: só o eixo dado ('x' | 'y' | 'z'), mm = onde o centro da barra deve ficar nesse eixo
  function moverNoEixo(est, id, eixo, mm, tolerancia, semIma, secaoDe) {
    if (!EIXOS.includes(eixo)) return { estrutura: copia(est), guias: [] };
    return moverNosEixos(est, id, { [eixo]: mm }, [eixo], tolerancia, semIma, secaoDe);
  }

  // eixos do gizmo de mover: toda barra anda nos três (altura, largura, profundidade); bloqueada ou que não existe: nenhum
  function eixosDoMover(est, id) {
    const b = barraDe(est, id);
    return !b || bloqueada(est, id) ? [] : EIXOS.slice();
  }

  const mesmaCaixa = (a, b) => a.eixo === b.eixo && ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'].every(k => a[k] === b[k]);

  // arrastar copiando: a original fica. (x, y) = centro da cópia. Cópia exatamente sobre uma barra igual não é criada.
  function copiarArrastando(est, id, x, y, tolerancia, semIma, secaoDe) {
    const b = barraDe(est, id);
    return copiarCom(est, id, { x, y }, b ? MOVE[b.eixo] : [], tolerancia, semIma, secaoDe);
  }
  // copiar pela seta do gizmo: a cópia anda só no eixo dado
  function copiarNoEixo(est, id, eixo, mm, tolerancia, semIma, secaoDe) {
    if (!EIXOS.includes(eixo)) return copiarCom(est, null, {}, [], tolerancia, semIma, secaoDe);
    return copiarCom(est, id, { [eixo]: mm }, [eixo], tolerancia, semIma, secaoDe);
  }
  function copiarCom(est, id, alvo, eixos, tolerancia, semIma, secaoDe) {
    const b = barraDe(est, id), antes = b && !bloqueada(est, id) ? problemas(est, secaoDe) : null;
    const tentar = (a, sem) => copiarEm(est, id, a, eixos, tolerancia, sem, secaoDe, antes);
    const r = tentar(alvo, semIma);
    if (r || !antes) return r || copiarEm(est, id, alvo, eixos, tolerancia, semIma, secaoDe, null);
    return ultimaValida(est, id, alvo, eixos, a => tentar(a, true), secaoDe) || copiarEm(est, id, alvo, eixos, tolerancia, semIma, secaoDe, null);
  }
  // null = a posição cria problema novo (ou o ajuste recusa); antes = problemas(est), ou null para devolver "nada"
  function copiarEm(est, id, alvo, eixos, tolerancia, semIma, secaoDe, antes) {
    const nada = (guias = [], fantasmas = []) => ({ estrutura: copia(est), guias, id: null, ids: [], fantasmas });
    if (!antes) return nada();
    const b = barraDe(est, id), base = copia(est), c = { ...copia(b), id: base.proximoId++ };
    base.barras.push(c);
    const movida = moverSolto(base, c.id, alvo, eixos, tolerancia, semIma, secaoDe), m = movida.estrutura;
    const r = resolver(m, secaoDe), f = r.barras.find(q => q.id === c.id);
    const fantasmas = temMedida(f) ? [f] : [];
    if (!temMedida(f)) return nada(movida.guias, fantasmas);
    const igual = r.barras.some(q => q.id !== c.id && mesmaCaixa(q, f) && barraDe(m, q.id).produto === c.produto);
    if (igual) return nada(movida.guias, fantasmas);
    // a original copiada fica onde está na tela: quem vai com a face é a cópia
    const a = assentar(movida, c.id, [id], antes, secaoDe);
    if (!a) return null;
    const anda = q => Object.assign({}, q, ...EIXOS.map(e => ({ [e + '0']: q[e + '0'] + a.origem(e), [e + '1']: q[e + '1'] + a.origem(e) })));
    return { estrutura: a.estrutura, guias: a.guias, id: c.id, ids: [c.id], fantasmas: fantasmas.map(anda) };
  }

  // cópia deslocada de 100 mm no eixo em que a barra anda, limitada à caixa (como Movel.duplicar, a cópia nasce solta)
  function duplicar(est, id, secaoDe) {
    const m = copia(est), b = barraDe(m, id);
    if (!b) return { estrutura: m, id: null };
    const rb = resolver(m, secaoDe).barras.find(q => q.id === id);
    const c = { ...copia(b), id: m.proximoId++ };
    m.barras.push(c);
    if (temMedida(rb)) {
      const a = MOVE[b.eixo][0];
      posicionar(m, c, a, rb[a + '0'] + 100, rb[a + '1'] - rb[a + '0']);
      reencaixar(m, [c.id], secaoDe);
    }
    return { estrutura: ajustadoOuNao(m, secaoDe), id: c.id };
  }

  // apagar: as pontas presas à apagada vão para o próximo apoio além dela (ou a caixa);
  // vidro com ela no quadro fica sem quadro; LED perde o id
  function apagar(est, id, secaoDe) {
    if (!barraDe(est, id)) return falha('Barra não encontrada.');
    if (bloqueada(est, id)) return falha('Barra bloqueada: desbloqueie antes de apagar.');
    const r = resolver(est, secaoDe), del = r.barras.find(q => q.id === id), m = copia(est);
    for (const p of m.barras) {
      if (p.id === id) continue;
      const rb = r.barras.find(q => q.id === p.id);
      for (const k of PONTAS) {
        if (!p[k] || p[k].ref !== id) continue;
        const ref = temMedida(rb) && temMedida(del)
          ? apoio(r, p.eixo, linhaDe(rb, p.eixo), k, centroDe(del, p.eixo), [id, p.id]) : 'caixa';
        p[k] = { ref, ligacao: p[k].ligacao };
      }
    }
    m.barras = m.barras.filter(p => p.id !== id);
    for (const v of m.vidros || []) if (v.quadro && Array.isArray(v.quadro.barras) && v.quadro.barras.includes(id)) v.quadro = null;
    for (const l of m.leds || []) if (Array.isArray(l.barras)) l.barras = l.barras.filter(i => i !== id);
    return { ok: true, estrutura: ajustadoOuNao(m, secaoDe) };
  }

  function mudarBarra(est, id, f) {
    const m = copia(est), b = barraDe(m, id);
    if (!b) return falha('Barra não encontrada.');
    if (bloqueada(m, id)) return falha('Barra bloqueada: desbloqueie antes de mudar.');
    f(b);
    return { ok: true, estrutura: m };
  }
  // girar e virar mudam a seção na tela, então a caixa segue o contorno; sem secaoDe (chamada antiga) não se ajusta,
  // porque sem a biblioteca as barras dela ficariam sem medida e a caixa encolheria sem motivo
  const seAjusta = (res, secaoDe, est) => typeof secaoDe === 'function' ? ajustado(res, secaoDe, est) : validarEdicaoPendente(est, res, secaoDe);
  const girar = (est, id, secaoDe) => seAjusta(mudarBarra(est, id, b => { b.giro = ((GIROS.includes(b.giro) ? b.giro : 0) + 90) % 360; }), secaoDe, est);
  const virar = (est, id, secaoDe) => seAjusta(mudarBarra(est, id, b => { b.virar = b.virar !== true; }), secaoDe, est);

  function trocarProduto(est, ids, produto, acabamento, secaoDigitada, secaoDe) {
    const prod = typeof produto === 'string' ? produto.trim() : '';
    if (!prod) return falha('Escolha o perfil.');
    const m = copia(est), lista = (Array.isArray(ids) ? ids : [ids]).map(i => barraDe(m, i)).filter(Boolean);
    if (!lista.length) return falha('Escolha as barras.');
    const presa = lista.find(b => bloqueada(m, b.id));
    if (presa) return falha(`Barra nº ${presa.id} bloqueada: desbloqueie antes de trocar o perfil.`);
    const daBiblioteca = typeof secaoDe === 'function' ? secaoDe(prod) : null;
    if (!daBiblioteca && (secaoDigitada !== undefined && secaoDigitada !== null || !m.secoesDigitadas[prod])) {
      const s = secaoValida(prod, secaoDigitada);
      if (!s.ok) return s;
      m.secoesDigitadas[prod] = s.secao;
    }
    const acab = acabamento === undefined || acabamento === null ? null : String(acabamento);
    for (const b of lista) { b.produto = prod; b.acabamento = acab; }
    return ajustado({ ok: true, estrutura: m }, secaoDe, est);
  }

  function digitarSecao(est, produto, secao, secaoDe) {
    const prod = typeof produto === 'string' ? produto.trim() : '';
    if (!prod) return falha('Escolha o perfil.');
    const s = secaoValida(prod, secao);
    if (!s.ok) return s;
    const m = copia(est);
    m.secoesDigitadas[prod] = s.secao;
    return seAjusta({ ok: true, estrutura: m }, secaoDe, est);
  }

  // muda a ligação de uma ponta e a de UMA outra barra no mesmo canto: a barra a que a ponta está presa; se a ponta está
  // na caixa, a que se prende a esta naquele canto, primeiro as da vista de frente (x, y), depois as de profundidade (z), menor id
  function mudarLigacao(est, id, ponta, tipo, secaoDe) {
    if (!PONTAS.includes(ponta)) return falha('Escolha a ponta da barra.');
    if (!LIGACOES.includes(String(tipo))) return falha('Escolha a ligação: 45° ou 90°.');
    if (!barraDe(est, id)) return falha('Barra não encontrada.');
    if (bloqueada(est, id)) return falha('Barra bloqueada: desbloqueie antes de mudar.');
    const r = resolver(est, secaoDe), rbDe = i => r.barras.find(q => q.id === i);
    const m = copia(est), b = barraDe(m, id), rb = rbDe(id), lig = String(tipo);
    const contem = (q, eixo, val) => temMedida(q) && q[eixo + '0'] <= val && val <= q[eixo + '1'];
    const fim = (q, k) => q[q.eixo + (k === 'ini' ? '0' : '1')];
    b[ponta] = { ref: b[ponta].ref, ligacao: lig };
    const ref = b[ponta].ref;
    if (ref !== 'caixa') {
      const outra = barraDe(m, ref), ro = rbDe(ref);
      const k = outra && PONTAS.find(q => outra[q].ref === id) ||
        outra && PONTAS.find(q => outra[q].ref === 'caixa' && temMedida(ro) && contem(rb, outra.eixo, fim(ro, q)));
      if (k) outra[k] = { ref: outra[k].ref, ligacao: lig };
    } else if (temMedida(rb)) {
      const ponto = fim(rb, ponta), achados = [];
      for (const c of m.barras) {
        if (c.id === id) continue;
        const k = PONTAS.find(q => c[q].ref === id && contem(rbDe(c.id), b.eixo, ponto));
        if (k) achados.push({ c, k });
      }
      achados.sort((a, d) => (a.c.eixo === 'z') - (d.c.eixo === 'z') || a.c.id - d.c.id);
      if (achados.length) { const { c, k } = achados[0]; c[k] = { ref: id, ligacao: lig }; }
    }
    return ajustado({ ok: true, estrutura: m }, secaoDe, est);
  }

  // comprimento da barra digitado nas Propriedades: fixa o comprimento externo, mantém a ponta de início e estica ou
  // encurta a do fim no próprio eixo. Vazio = volta ao automático (os apoios, que nunca são apagados).
  // Até 0,1 mm (vírgula ou ponto), maior que zero. Passar da face não é recusado: a face do fim anda (opção A).
  //  - vão = o corte automático da barra (do início dela até o apoio do fim);
  //  - apoio do fim na face (a caixa, ou uma barra encostada na face do fim, que anda junto): a face anda o que passar
  //    do vão, para a barra continuar encontrando o apoio;
  //  - senão (apoio no meio): a face só anda o que passar dela.
  // A estrutura que passaria de MEDIDA_MAX é recusada sem mudar nada.
  function definirComprimento(est, id, texto, secaoDe) {
    if (!barraDe(est, id)) return falha('Barra não encontrada.');
    if (bloqueada(est, id)) return falha('Barra bloqueada: desbloqueie antes de mudar.');
    if (texto === null || texto === undefined || String(texto).trim() === '') return ajustado(mudarBarra(est, id, b => { delete b.comprimento; }), secaoDe, est);
    const v = decimalMm(texto);
    if (!(v > 0)) return falha('Informe o comprimento da barra em mm (número maior que zero, até uma casa decimal).');
    const b = barraDe(est, id), rb = resolver(est, secaoDe).barras.find(q => q.id === id);
    if (!temMedida(rb)) return falha('A barra está sem medida: resolva a pendência antes de fixar o comprimento.');
    const e = b.eixo, dim = dimDe(est)[e], auto = copia(est);
    delete barraDe(auto, id).comprimento;
    const ra = resolver(auto, secaoDe).barras.find(q => q.id === id), vao = ra[e + '1'] - ra[e + '0'];
    // apoio que o resolver trata como a caixa (caixa, inexistente ou paralela) também é a face
    const ref = b.fim && b.fim.ref, apoioFim = ref === 'caixa' ? null : barraDe(est, ref);
    const naFace = !apoioFim || apoioFim.eixo === e ||
      (!!apoioFim.pos && !!apoioFim.pos[e] && apoioFim.pos[e].de === 'fim' && apoioFim.pos[e].mm === 0);
    // arredonda para fora: a caixa fica em mm inteiros e a barra nunca passa dela
    const d = Math.max(0, Math.ceil(Math.round((naFace ? v - vao : rb[e + '0'] + v - dim) * 10) / 10));
    if (dim + d > MEDIDA_MAX) return falha(`A estrutura passaria de ${MEDIDA_MAX} mm.`);
    const m = copia(est);
    if (d) crescerNaFace(m, e, 'fim', d);
    barraDe(m, id).comprimento = v;
    return ajustado({ ok: true, estrutura: m }, secaoDe, est);
  }

  function redimensionar(est, medidas, secaoDe) {
    const m = copia(est), dados = medidas || {};
    for (const campo of ['altura', 'largura', 'profundidade']) {
      const v = inteiro(dados[campo]);
      if (!(v > 0 && v <= MEDIDA_MAX)) return falha(`Informe a ${campo} da estrutura em mm (número inteiro de 1 a ${MEDIDA_MAX}).`);
      m[campo] = v;
    }
    const eixos = EIXOS.filter(e => m[MEDIDA_DO_EIXO[e]] !== est[MEDIDA_DO_EIXO[e]]);
    if (!eixos.length) return { ok: true, estrutura: m };
    proporcional(est, m, eixos, secaoDe);
    const antes = problemas(est, secaoDe, true), depois = problemas(m, secaoDe, true);
    const erro = m.barras.find(b => depois.comErro.has(b.id) && !antes.comErro.has(b.id));
    const novo = erro ? erro.id : idProblemaNovo(antes, depois, m.barras) ??
      barraDeVidroComProblemaNovo(est, m, antes.resolvido, depois.resolvido, secaoDe);
    if (novo !== null) return falha(`A estrutura não cabe nessa medida: a barra nº ${novo} ficaria sem comprimento.`);
    return { ok: true, estrutura: m };
  }
  function barraDeVidroComProblemaNovo(est, m, antes, depois, secaoDe) {
    if (!m.vidros?.length) return null;
    const medir = pecas().medir;
    const erros = new Set(medir(est, antes, secaoDe).vidros.map(v => v.erro));
    const novos = new Set(medir(m, depois, secaoDe).vidros.filter(v => v.erro && !erros.has(v.erro)).map(v => v.id));
    const barras = new Set(m.vidros.filter(v => novos.has(v.id)).flatMap(v => v.quadro.barras));
    return m.barras.find(b => barras.has(b.id))?.id ?? null;
  }
  // A × L × P digitados, nos eixos que mudaram; MUDA `m` (cópia de `antes` com as medidas novas). Seções e ligações não
  // mudam. A posição (eixos cruzados) vai pelo centro, na mesma fração de 0..medida (a encostada, mm 0, fica na face; a
  // bloqueada também vai na proporção). Depois, o comprimento fixo muda na proporção do vão da própria barra (o corte
  // automático, medido de novo com as posições novas), para nunca atravessar a vizinha; a bloqueada mantém o comprimento.
  // Os cortes (descontos de 45°/90°) saem do resolver, como sempre.
  function proporcional(antes, m, eixos, secaoDe) {
    const d0 = dimDe(antes), d1 = dimDe(m), r0 = resolver(antes, secaoDe);
    for (const b of m.barras) {
      const rb = r0.barras.find(q => q.id === b.id);
      for (const a of CRUZADOS[b.eixo]) {
        const p = b.pos && b.pos[a];
        if (!eixos.includes(a) || !p || !p.mm) continue;
        if (!temMedida(rb)) { p.mm = Math.round(p.mm * d1[a] / d0[a]); continue; }
        const med = rb[a + '1'] - rb[a + '0'], inicio = Math.round(centroDe(rb, a) * d1[a] / d0[a] - med / 2);
        p.mm = p.de === 'fim' ? d1[a] - inicio - med : inicio;
      }
    }
    // vão = corte automático (o corte não depende de nenhum comprimento fixo, só das posições e das seções)
    const semFixo = e => { const c = copia(e); for (const b of c.barras) delete b.comprimento; return resolver(c, secaoDe); };
    const fixas = m.barras.filter(b => eixos.includes(b.eixo) && comprimentoFixo(b) !== null && !bloqueada(antes, b.id));
    if (!fixas.length) return;
    const va = semFixo(antes), vd = semFixo(m);
    const vao = (r, id) => { const q = r.barras.find(x => x.id === id); return temMedida(q) ? q[q.eixo + '1'] - q[q.eixo + '0'] : null; };
    for (const b of fixas) {
      const de = vao(va, b.id), para = vao(vd, b.id);
      if (de > 0 && para !== null) b.comprimento = Math.round(b.comprimento * para / de * 10) / 10;
    }
  }

  // ======================================================================
  // Medidas elásticas: a caixa (A × L × P) segue o contorno das barras com medida.
  // ======================================================================
  const MEDIDA_DO_EIXO = { x: 'largura', y: 'altura', z: 'profundidade' };

  // a face `lado` ('inicio' | 'fim') do eixo anda d mm (negativo = encolhe); MUDA `m`. As barras que não correm nesse
  // eixo e estão ancoradas naquele lado com mm ≠ 0 ficam paradas na tela; as encostadas (mm 0) vão junto com a face;
  // as pontas presas à caixa ou a essas barras esticam sozinhas no resolver
  // fixas = ids que ficam parados na tela mesmo encostados (a original de uma cópia arrastada)
  function crescerNaFace(m, eixo, lado, d, fixas) {
    m[MEDIDA_DO_EIXO[eixo]] += d;
    for (const b of m.barras) {
      const p = b.eixo !== eixo && b.pos && b.pos[eixo];
      if (p && p.de === lado && (p.mm !== 0 || (fixas && fixas.includes(b.id)))) p.mm += d;
    }
  }

  // [menor, maior] das barras com medida no eixo; null quando as barras não fecham o eixo: fecha se alguma corre ao
  // longo dele, ou se há duas atravessadas que não se sobrepõem nele (uma travessa sozinha, ou duas no mesmo nível,
  // não decidem a medida; a caixa fica)
  function contornoDasBarras(r, eixo) {
    const com = r.barras.filter(temMedida);
    if (!com.length) return null;
    const lo = Math.min(...com.map(q => q[eixo + '0'])), hi = Math.max(...com.map(q => q[eixo + '1']));
    const atravessadas = com.filter(q => q.eixo !== eixo);
    const fecha = com.some(q => q.eixo === eixo) ||
      Math.max(...atravessadas.map(q => q[eixo + '0'])) >= Math.min(...atravessadas.map(q => q[eixo + '1']));
    return fecha ? [lo, hi] : null;
  }

  const comErro = (est, secaoDe) => resolver(est, secaoDe).barras.filter(q => q.erro);
  // a caixa passa a ser o contorno das barras nos três eixos. Arredonda para fora (o comprimento fixo vai a 0,1 mm),
  // para nenhuma barra sobrar fora da caixa. Recusa sem mudar nada se passar de MEDIDA_MAX ou se criar pendência nova.
  // Com alguma barra sem seção conhecida, devolve uma cópia sem mudança (mudou: []).
  function ajustarAoContorno(est, secaoDe) {
    const a = ajustar(est, secaoDe);
    return a.ok ? { ok: true, estrutura: a.estrutura, mudou: a.mudou } : a;
  }
  // o ajuste, com as barras fixas na tela e quanto a origem de cada eixo andou (crescer pelo início desloca as coordenadas)
  // Barra sem medida (seção desconhecida: perfil só da biblioteca de seções, ainda não carregada) = nada muda: o
  // contorno das outras barras encolheria a caixa por engano
  function ajustar(est, secaoDe, fixas) {
    const m = copia(est), origem = { x: 0, y: 0, z: 0 };
    if (resolver(est, secaoDe).barras.some(q => !temMedida(q))) return { ok: true, estrutura: m, mudou: [], origem };
    for (const eixo of EIXOS) {
      for (let passada = 0; passada < 3; passada++) {
        const c = contornoDasBarras(resolver(m, secaoDe), eixo);
        if (!c) break;
        const dec = v => Math.round(v * 10) / 10;
        const d0 = -Math.floor(dec(c[0])), d1 = Math.ceil(dec(c[1])) - m[MEDIDA_DO_EIXO[eixo]];
        if (!d0 && !d1) break;
        if (d1) crescerNaFace(m, eixo, 'fim', d1, fixas);
        if (d0) { crescerNaFace(m, eixo, 'inicio', d0, fixas); origem[eixo] += d0; }
      }
    }
    const campos = ['altura', 'largura', 'profundidade'];
    if (campos.some(c => m[c] > MEDIDA_MAX)) return falha(`A estrutura passaria de ${MEDIDA_MAX} mm.`);
    if (campos.some(c => !(m[c] >= 1))) return falha('A estrutura ficaria pequena demais para as barras.');
    const antes = new Set(comErro(est, secaoDe).map(q => q.id));
    const nova = comErro(m, secaoDe).find(q => !antes.has(q.id));
    if (nova) {
      const texto = nova.x0 === null ? 'ficaria sem medida' : !(nova.corte > 0) ? 'ficaria sem comprimento' : 'ficaria fora da estrutura';
      return falha(`A estrutura não se ajusta ao contorno: a barra nº ${nova.id} ${texto}.`);
    }
    const mudou = campos.filter(c => m[c] !== est[c]).map(c => ({ campo: c, de: est[c], para: m[c] }));
    return { ok: true, estrutura: m, mudou, origem };
  }
  // fim das edições: { ok, estrutura } com a caixa no contorno; se o ajuste recusar, a edição é recusada com o motivo dele
  function ajustado(res, secaoDe, est) {
    if (!res.ok) return res;
    const a = ajustarAoContorno(res.estrutura, secaoDe);
    if (!a.ok) return a;
    const editado = { ...res, estrutura: a.estrutura };
    return est ? validarEdicaoPendente(est, editado, secaoDe) : editado;
  }
  // Com seção desconhecida, o ajuste pula a validação do contorno.
  function validarEdicaoPendente(est, res, secaoDe) {
    if (!res.ok || !resolver(res.estrutura, secaoDe).barras.some(q => !temMedida(q))) return res;
    const antes = problemas(est, secaoDe), depois = problemas(res.estrutura, secaoDe);
    const erro = depois.resolvido.barras.find(q => q.erro && !antes.comErro.has(q.id));
    if (erro) return falha(erro.erro);
    const sobre = [...depois.sobre].find(k => !antes.sobre.has(k));
    if (!sobre) return res;
    const [f, q] = sobre.split(':');
    return falha(`A barra nº ${f} ficaria sobre a barra nº ${q}.`);
  }
  // duplicar e apagar: se o ajuste falhar (impossível na prática), fica sem ajuste
  const ajustadoOuNao = (m, secaoDe) => { const a = ajustarAoContorno(m, secaoDe); return a.ok ? a.estrutura : m; };

  // cotas: da barra até a vizinha paralela de cada lado, no eixo em que ela anda (profundidade: x)
  function folgas(est, id, secaoDe) {
    const b = barraDe(est, id);
    if (!b) return null;
    const r = resolver(est, secaoDe), rb = r.barras.find(q => q.id === id);
    if (!temMedida(rb)) return null;
    const eixo = MOVE[b.eixo][0], outros = EIXOS.filter(a => a !== eixo);
    let limite0 = r.caixa[eixo + '0'], limite1 = r.caixa[eixo + '1'];
    for (const q of r.barras) {
      if (q.id === id || q.eixo !== b.eixo || !temMedida(q)) continue;
      if (!outros.every(a => q[a + '0'] < rb[a + '1'] && rb[a + '0'] < q[a + '1'])) continue;
      if (q[eixo + '1'] <= rb[eixo + '0']) limite0 = Math.max(limite0, q[eixo + '1']);
      else if (q[eixo + '0'] >= rb[eixo + '1']) limite1 = Math.min(limite1, q[eixo + '0']);
    }
    return { eixo, limite0, limite1, antes: Math.max(0, rb[eixo + '0'] - limite0), depois: Math.max(0, limite1 - rb[eixo + '1']) };
  }
  // distância digitada numa cota: 'antes' (abaixo ou à esquerda) ou 'depois', limitada ao vão
  function afastar(est, id, qual, texto, secaoDe) {
    const m = copia(est), b = barraDe(m, id);
    const f = b && !bloqueada(m, id) && folgas(m, id, secaoDe);
    if (!f) return falha('Esta barra não pode ser movida pela cota.');
    const v = inteiro(texto);
    if (!(v >= 0)) return falha('Informe a distância em mm (número inteiro).');
    const rb = resolver(m, secaoDe).barras.find(q => q.id === id), med = rb[f.eixo + '1'] - rb[f.eixo + '0'];
    const d = Math.min(v, f.antes + f.depois);
    posicionar(m, b, f.eixo, qual === 'depois' ? f.limite1 - d - med : f.limite0 + d, med);
    reencaixar(m, [id, ...presasA(m, id)], secaoDe);
    return ajustado({ ok: true, estrutura: m, ajustada: d === v ? null : d }, secaoDe, est);
  }

  // rascunho: { versao: 1, estrutura }
  const serializar = est => JSON.stringify({ versao: 1, estrutura: est });
  const objeto = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const numeroOk = v => Number.isFinite(v);
  const idOk = v => Number.isInteger(v) && v > 0;
  const textoOk = v => typeof v === 'string' && v.trim() !== '';
  const talvez = (v, ok) => v === null || ok(v);
  const secaoOk = s => objeto(s) && [s.largura, s.altura].every(v => Number.isInteger(v) && v >= 1 && v <= SECAO_MAX);
  function estruturaValida(e) {
    if (!objeto(e) || e.versao !== 1 || e.tipo !== 'estrutura') return false;
    if (![e.altura, e.largura, e.profundidade].every(v => Number.isInteger(v) && v > 0 && v <= MEDIDA_MAX)) return false;
    if (!LIGACOES.includes(e.ligacaoPadrao) || !objeto(e.padrao) || !textoOk(e.padrao.produto) || !talvez(e.padrao.acabamento, v => typeof v === 'string')) return false;
    if (!objeto(e.secoesDigitadas) || !Object.values(e.secoesDigitadas).every(secaoOk)) return false;
    if (![e.barras, e.vidros, e.leds, e.acessorios].every(Array.isArray) || !Number.isInteger(e.proximoId)) return false;
    const listas = [e.barras, e.vidros, e.leds, e.acessorios];
    if (!listas.every(l => l.every(o => objeto(o) && idOk(o.id) && o.id < e.proximoId))) return false;
    const todos = listas.flatMap(l => l.map(o => o.id));
    if (new Set(todos).size !== todos.length) return false;
    const barras = new Set(e.barras.map(b => b.id));
    const pontaOk = (p, id) => objeto(p) && LIGACOES.includes(p.ligacao) && (p.ref === 'caixa' || (Number.isInteger(p.ref) && p.ref !== id && barras.has(p.ref)));
    const barraOk = b => EIXOS.includes(b.eixo) && textoOk(b.produto) && talvez(b.acabamento, v => typeof v === 'string') &&
      GIROS.includes(b.giro) && typeof b.virar === 'boolean' && objeto(b.pos) &&
      CRUZADOS[b.eixo].every(a => objeto(b.pos[a]) && ['inicio', 'fim'].includes(b.pos[a].de) && numeroOk(b.pos[a].mm) && b.pos[a].mm >= 0) &&
      PONTAS.every(p => pontaOk(b[p], b.id)) &&
      (b.comprimento === undefined || (numeroOk(b.comprimento) && b.comprimento > 0 && b.comprimento <= MEDIDA_MAX));
    const vidroOk = v => textoOk(v.produto) && numeroOk(v.espessura) && v.espessura > 0 && ['encaixado', 'sobreposto'].includes(v.montagem) &&
      numeroOk(v.folga) && numeroOk(v.recuo) && talvez(v.canal, numeroOk) &&
      talvez(v.quadro, q => objeto(q) && ['xy', 'yz', 'xz'].includes(q.plano) && Array.isArray(q.barras) && q.barras.length === 4 && q.barras.every(i => barras.has(i)));
    const ledOk = l => textoOk(l.produto) && talvez(l.acabamento, v => typeof v === 'string') &&
      Array.isArray(l.barras) && l.barras.every(i => barras.has(i)) && talvez(l.comprimento, v => numeroOk(v) && v > 0);
    const acessorioOk = a => textoOk(a.produto) && Number.isInteger(a.quantidade) && a.quantidade > 0 && a.ligadoA === null;
    return e.barras.every(barraOk) && e.vidros.every(vidroOk) && e.leds.every(ledOk) && e.acessorios.every(acessorioOk) &&
      (e.bloqueadas === undefined || (Array.isArray(e.bloqueadas) && e.bloqueadas.every(idOk)));
  }
  function restaurar(texto) {
    try {
      const d = JSON.parse(texto);
      if (!objeto(d) || d.versao !== 1 || !estruturaValida(d.estrutura)) return null;
      resolver(d.estrutura);
      return { estrutura: d.estrutura };
    } catch { return null; }
  }

  return {
    MEDIDA_MAX, LIGACOES, GIROS, CRUZADOS, EIXOS,
    inteiro, decimalMm, comprimentoFixo, novo, secaoDaBarra, secaoOrientada, resolver,
    inserirBarra, mover, moverNoEixo, eixosDoMover, copiarArrastando, copiarNoEixo, duplicar, apagar, girar, virar, trocarProduto, digitarSecao, mudarLigacao, definirComprimento,
    redimensionar, ajustarAoContorno, bloquear, bloqueada, desbloquearTudo, folgas, afastar, serializar, restaurar,
    // reaproveitados do montador de móveis
    historico: Movel && Movel.historico, ima
  };
});
