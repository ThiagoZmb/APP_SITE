// ==========================================================================
// Montador de móveis (PURO, navegador e Node): o móvel em peças de MDF e a posição de cada uma, em mm.
// Eixos: x para a direita a partir da face externa esquerda; y para cima a partir do fundo do móvel (o rodapé
// fica em y < 0 e não entra em medida nenhuma); z de trás (0) para a frente.
// Cada borda de uma peça esticada guarda a quem está presa: { ref: 'caixa' } | { ref: idDaPeça } | { mm }
// (em `ini` o mm é a coordenada a partir da caixa; em `fim` é o comprimento a partir do início).
// ==========================================================================
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./movel_encaixes'));
  else raiz.Movel = fabrica(raiz.MovelEncaixes);
})(typeof self !== 'undefined' ? self : this, function (Encaixes) {
  'use strict';

  const ESPESSURAS = [9, 12, 15, 18];
  const MEDIDA_MAX = 10000;
  // t = quanto a frente cobre o MDF
  const FERRAGENS = {
    reta: { rotulo: 'Reta (baixa)', min: 5, max: 15, padrao: 13 },
    curva: { rotulo: 'Curva (alta)', min: 0, max: 5, padrao: 3 },
    superCurva: { rotulo: 'Super-curva (embutida)', embutida: true },
    sobreposta: { rotulo: 'Sobreposta', min: 0, max: 15, padrao: 13 },
    embutida: { rotulo: 'Embutida', embutida: true }
  };
  const VERTICAIS = ['lateral', 'divisoria', 'divisaoV'];
  const HORIZONTAIS = ['tampo', 'base', 'prateleira', 'divisaoH'];
  const INTERNAS = ['divisoria', 'prateleira', 'divisaoV', 'divisaoH'];
  const LADOS_TAMPONADO = ['esquerdo', 'direito', 'cima', 'baixo'];

  const eixoDe = tipo => VERTICAIS.includes(tipo) ? 'x' : HORIZONTAIS.includes(tipo) ? 'y' : 'z';
  const copia = o => JSON.parse(JSON.stringify(o));
  const falha = erro => ({ ok: false, erro });
  // inteiro em mm, digitado ou numérico; qualquer outra coisa = NaN
  const inteiro = v => /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()) ? Number(v) : NaN;

  const CAIXA = () => ({ ref: 'caixa' });
  function peca(movel, tipo, dados) {
    const p = {
      id: movel.proximoId++, tipo,
      espessura: tipo === 'divisaoV' || tipo === 'divisaoH' ? 0 : tipo === 'fundo' ? 9 : 18,
      pos: { de: 'inicio', mm: 0 }, ini: CAIXA(), fim: CAIXA(),
      recuoFrente: tipo === 'prateleira' ? 20 : 0,
      divideFrente: !(tipo === 'prateleira' || tipo === 'fundo'),
      ...dados
    };
    if (tipo === 'fundo') { p.ini2 = p.ini2 || CAIXA(); p.fim2 = p.fim2 || CAIXA(); }
    movel.pecas.push(p);
    return p;
  }

  function novo({ altura, largura, profundidade, modelo }) {
    const a = inteiro(altura), l = inteiro(largura), p = inteiro(profundidade);
    for (const [nome, v] of [['altura', a], ['largura', l], ['profundidade', p]]) {
      if (!(v > 0 && v <= MEDIDA_MAX)) return falha(`Informe a ${nome} do móvel em mm (número inteiro de 1 a ${MEDIDA_MAX}).`);
    }
    if (!['caixote', 'tamponado', 'vazio'].includes(modelo)) return falha('Escolha o ponto de partida do móvel.');
    const tamponar = modelo === 'tamponado';
    const lado = () => ({ ligado: tamponar, espessura: 18 });
    const movel = {
      versao: 1, altura: a, largura: l, profundidade: p,
      tamponado: { esquerdo: lado(), direito: lado(), cima: lado(), baixo: lado(), recuo: 20 },
      ferragem: { tipo: 'reta', t: 13 }, ferragemGaveta: { tipo: 'sobreposta', t: 13 },
      folgaEmbutida: 2, folgaEntre: 2, rodape: null, pecas: [], frentes: [], proximoId: 1
    };
    if (modelo !== 'vazio') {
      const esq = peca(movel, 'lateral', {});
      const dir = peca(movel, 'lateral', { pos: { de: 'fim', mm: 0 } });
      const entre = () => ({ ini: { ref: esq.id }, fim: { ref: dir.id } });
      const tampo = peca(movel, 'tampo', { pos: { de: 'fim', mm: 0 }, ...entre() });
      const base = peca(movel, 'base', entre());
      peca(movel, 'fundo', { ...entre(), ini2: { ref: base.id }, fim2: { ref: tampo.id } });
    }
    return { ok: true, movel };
  }

  function caixaDe(m) {
    const t = m.tamponado, e = lado => t[lado].ligado ? t[lado].espessura : 0;
    const algum = LADOS_TAMPONADO.some(l => t[l].ligado);
    return { x0: e('esquerdo'), x1: m.largura - e('direito'), y0: e('baixo'), y1: m.altura - e('cima'), z0: 0, z1: m.profundidade - (algum ? t.recuo : 0) };
  }

  // faixa ocupada pela espessura da peça: só depende da posição dela (por isso não há ciclo de referências)
  function faixaDe(caixa, p) {
    const eixo = eixoDe(p.tipo), lo = caixa[eixo + '0'], hi = caixa[eixo + '1'];
    const ini = p.pos.de === 'fim' ? hi - p.pos.mm - p.espessura : lo + p.pos.mm;
    return [ini, ini + p.espessura];
  }

  // faixa ao longo do comprimento, no eixo dado
  function trecho(movel, caixa, eixo, ini, fim) {
    const presa = (limite, lado) => {
      const alvo = movel.pecas.find(q => q.id === limite.ref && eixoDe(q.tipo) === eixo);
      if (!alvo) return caixa[eixo + (lado === 'ini' ? '0' : '1')];
      return faixaDe(caixa, alvo)[lado === 'ini' ? 1 : 0];
    };
    const a = ini && ini.mm !== undefined ? caixa[eixo + '0'] + ini.mm : presa(ini || {}, 'ini');
    const b = fim && fim.mm !== undefined ? a + fim.mm : presa(fim || {}, 'fim');
    return [a, b];
  }

  // bloco da peça (sem conferir se cabe no móvel) e se ela tem medida nos eixos do comprimento
  function blocoDe(movel, caixa, p, fundo) {
    const eixo = eixoDe(p.tipo), [e0, e1] = faixaDe(caixa, p);
    const b = { id: p.id, tipo: p.tipo, z0: caixa.z0, z1: caixa.z1 - p.recuoFrente };
    if (eixo === 'x') {
      [b.x0, b.x1] = [e0, e1];
      [b.y0, b.y1] = trecho(movel, caixa, 'y', p.ini, p.fim);
    } else if (eixo === 'y') {
      [b.y0, b.y1] = [e0, e1];
      [b.x0, b.x1] = trecho(movel, caixa, 'x', p.ini, p.fim);
    } else {
      [b.z0, b.z1] = [e0, e1];
      [b.x0, b.x1] = trecho(movel, caixa, 'x', p.ini, p.fim);
      [b.y0, b.y1] = trecho(movel, caixa, 'y', p.ini2, p.fim2);
    }
    if (fundo && INTERNAS.includes(p.tipo)) b.z0 = faixaDe(caixa, fundo)[1];
    if (eixo !== 'z') b.z0 += p.recuoTras || 0;
    const comprimentos = [eixo !== 'x' && b.x1 - b.x0, eixo !== 'y' && b.y1 - b.y0, eixo !== 'z' && b.z1 - b.z0];
    return { b, comMedida: comprimentos.every(c => c === false || c > 0) };
  }

  function resolverBase(movel) {
    const caixa = caixaDe(movel), blocos = [], erros = [];
    const fundo = movel.pecas.find(p => p.tipo === 'fundo');
    for (const p of movel.pecas) {
      const { b, comMedida } = blocoDe(movel, caixa, p, fundo);
      const fora = ['x', 'y', 'z'].some(a => b[a + '0'] < caixa[a + '0'] || b[a + '1'] > caixa[a + '1']);
      if (!comMedida) erros.push({ id: p.id, erro: 'A peça ficou sem medida nesta posição.' });
      else if (fora) erros.push({ id: p.id, erro: 'A peça ficou fora do móvel.' });
      else blocos.push(b);
    }
    const t = movel.tamponado, A = movel.altura, L = movel.largura, P = movel.profundidade;
    const x0 = t.esquerdo.ligado ? t.esquerdo.espessura : 0, x1 = L - (t.direito.ligado ? t.direito.espessura : 0);
    const faces = {
      esquerdo: () => ({ x0: 0, x1: x0, y0: 0, y1: A }),
      direito: () => ({ x0: x1, x1: L, y0: 0, y1: A }),
      cima: () => ({ x0, x1, y0: A - t.cima.espessura, y1: A }),
      baixo: () => ({ x0, x1, y0: 0, y1: t.baixo.espessura })
    };
    for (const lado of LADOS_TAMPONADO) {
      if (t[lado].ligado) blocos.push({ id: 'tamp-' + lado, tipo: 'tamponamento', ...faces[lado](), z0: 0, z1: P });
    }
    if (movel.rodape) blocos.push({ id: 'rodape', tipo: 'rodape', x0: 0, x1: L, y0: -movel.rodape.altura, y1: 0, z0: 0, z1: Math.max(0, P - movel.rodape.recuo) });
    return { caixa, blocos, erros };
  }

  function resolver(movel) {
    const { caixa, blocos, erros } = resolverComEncaixes(movel);
    return { caixa, blocos, erros };
  }

  function resolverComEncaixes(movel) {
    const base = resolverBase(movel);
    if (!movel.encaixes?.length) return base;
    const { blocos, volumesPermitidos } = Encaixes.resolverEncontros(movel, base.blocos);
    return { ...base, blocos, volumesPermitidos };
  }

  function encontros(movel) {
    const gravados = new Map((movel.encaixes || []).map(e => [e.chave, e]));
    return Encaixes.resolverEncontros(movel, resolverBase(movel).blocos).lista.map(encontro => {
      const { tipo = encontro.padrao, folga = 0, canal = 8 } = gravados.get(encontro.chave) || {};
      return { ...encontro, atual: { tipo, folga, canal } };
    });
  }

  function retirarEncaixesAusentes(movel) {
    if (!movel.encaixes?.length) return movel;
    const chaves = new Set(encontros(movel).map(e => e.chave));
    const encaixes = movel.encaixes.filter(e => chaves.has(e.chave));
    return encaixes.length === movel.encaixes.length ? movel : { ...movel, encaixes };
  }

  function erroDosEncaixes(movel) {
    if (movel.encaixes?.length) return Encaixes.validar(movel, resolverBase(movel).blocos).erro;
  }

  function encaixar(movel, chave, { tipo, folga: folgaInformada, canal = 8 } = {}) {
    const encontro = encontros(movel).find(e => e.chave === chave);
    if (!encontro) return falha('Este encaixe não existe mais.');
    return encaixarNoEncontro(movel, encontro, tipo, folgaInformada, canal);
  }

  function encaixarNoEncontro(movel, encontro, tipo, folgaInformada, canal) {
    const { chave } = encontro;
    const folga = folgaInformada === undefined ? (tipo === '45' ? encontro.atual.folga : 0) : folgaInformada;
    if (tipo !== '45' && (!Number.isInteger(folga) || folga < 0 || folga > 50)) return falha('Informe a folga em mm (número inteiro de 0 a 50).');
    const padraoSemFolga = tipo === encontro.padrao && folga === 0;
    if (tipo !== '45' && !encontro.tiposPossiveis.includes(tipo) && !padraoSemFolga) return falha('Tipo de encaixe indisponível.');

    const m = copia(movel);
    m.encaixes = (m.encaixes || []).filter(e => e.chave !== chave);
    if (!padraoSemFolga) m.encaixes.push({ chave, tipo, folga, canal: tipo === 'canal' ? canal : 8 });
    const erro = erroDosEncaixes(m);
    if (erro) return falha(erro);
    const final = retirarEncaixesAusentes(m);
    const antes = resolverComEncaixes(movel);
    const depois = resolverComEncaixes(final);
    const nova = sobreposicaoNova(antes.blocos, depois.blocos, antes.volumesPermitidos, depois.volumesPermitidos);
    return nova ? falha(textoSobreposicaoEncaixe(nova)) : { ok: true, movel: final };
  }

  // tampo/base entre as laterais ou por cima (por baixo) delas
  function junta(movel, qual, modo) {
    const m = copia(movel), p = m.pecas.find(q => q.tipo === qual);
    if (!p) return m;
    juntaSemAjuste(m, p, qual, modo);
    const ajuste = ajustarEdicao(movel, m);
    return ajuste.ok ? ajuste.movel : { ...copia(movel), erro: ajuste.erro };
  }
  function juntaSemAjuste(m, p, qual, modo) {
    const laterais = m.pecas.filter(q => q.tipo === 'lateral');
    const naPonta = de => laterais.find(q => q.pos.de === de && q.pos.mm === 0);
    const borda = qual === 'tampo' ? 'fim' : 'ini';
    if (modo === 'porCima') {
      p.ini = CAIXA(); p.fim = CAIXA();
      laterais.forEach(q => { q[borda] = { ref: p.id }; });
    } else {
      const esq = naPonta('inicio'), dir = naPonta('fim');
      p.ini = esq ? { ref: esq.id } : CAIXA();
      p.fim = dir ? { ref: dir.id } : CAIXA();
      laterais.forEach(q => { if (q[borda].ref === p.id) q[borda] = CAIXA(); });
    }
  }

  const LADOS = ['esq', 'dir', 'baixo', 'cima'];
  const eixoDoLado = lado => lado === 'esq' || lado === 'dir' ? 'x' : 'y';
  const ladoBaixo = lado => lado === 'esq' || lado === 'baixo';
  const eixoPilha = tipo => tipo === 'porta' ? 'x' : 'y';
  const chaveVao = v => LADOS.map(l => v[l]).join(':');
  const centro = (b, eixo) => (b[eixo + '0'] + b[eixo + '1']) / 2;
  const pecaDe = (movel, id) => movel.pecas.find(p => p.id === id);
  function limitesDosBlocos(blocos) {
    const [primeiro] = blocos;
    if (blocos.length <= 1) return primeiro;
    return {
      id: primeiro.id, tipo: primeiro.tipo,
      x0: Math.min(...blocos.map(b => b.x0)), x1: Math.max(...blocos.map(b => b.x1)),
      y0: Math.min(...blocos.map(b => b.y0)), y1: Math.max(...blocos.map(b => b.y1)),
      z0: Math.min(...blocos.map(b => b.z0)), z1: Math.max(...blocos.map(b => b.z1))
    };
  }
  const blocoLogico = (blocos, id) => limitesDosBlocos(blocos.filter(b => b.id === id));
  const foraDaPeca = (blocos, id, eixo, ponto) => {
    const partes = blocos.filter(b => b.id === id);
    return partes.every(b => ponto < b[eixo + '0']) || partes.every(b => ponto > b[eixo + '1']);
  };

  // peças que dividem a frente em volta do ponto (ignorar = peça que está sendo movida)
  function vaoEm(movel, x, y, ignorar, chapa, blocos = resolver(movel).blocos) {
    const ponto = { x, y };
    const procura = (eixo, outro) => {
      let antes = null, depois = null;
      for (const b of blocos) {
        const p = pecaDe(movel, b.id);
        if (!p || p.id === ignorar || eixoDe(p.tipo) !== eixo) continue;
        if (chapa) {
          if (!cruza(chapa, b, outro) || !cruza(chapa, b, 'z')) continue;
        } else {
          if (!p.divideFrente || ponto[outro] < b[outro + '0'] || ponto[outro] > b[outro + '1']) continue;
        }
        if (centro(b, eixo) < ponto[eixo]) { if (!antes || b[eixo + '1'] > antes[eixo + '1']) antes = b; }
        else if (!depois || b[eixo + '0'] < depois[eixo + '0']) depois = b;
      }
      return [antes ? antes.id : 'caixa', depois ? depois.id : 'caixa'];
    };
    const [esq, dir] = procura('x', 'y'), [baixo, cima] = procura('y', 'x');
    return { esq, dir, baixo, cima };
  }

  // ---- edição (nenhuma função altera o objeto recebido) ----
  function ima(valor, candidatos, tolerancia) {
    let preso = null;
    for (const c of candidatos) {
      if (Math.abs(c - valor) <= tolerancia && (preso === null || Math.abs(c - valor) < Math.abs(preso - valor))) preso = c;
    }
    return preso === null ? { valor, preso } : { valor: preso, preso };
  }

  const limitar = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  function porPosicao(movel, p, inicio, faixa) {
    const caixa = caixaDe(movel), eixo = eixoDe(p.tipo), lo = caixa[eixo + '0'], hi = caixa[eixo + '1'];
    const [de, ate] = faixa || [lo, hi];
    const s = limitar(Math.round(inicio), de, ate - p.espessura);
    p.pos.mm = p.pos.de === 'fim' ? hi - s - p.espessura : s - lo;
  }
  const refDe = ref => ({ ref });
  function esticar(p, vao) {
    if (eixoDe(p.tipo) === 'x') { p.ini = refDe(vao.baixo); p.fim = refDe(vao.cima); }
    else { p.ini = refDe(vao.esq); p.fim = refDe(vao.dir); }
  }

  const TIPOS = [...VERTICAIS, ...HORIZONTAIS, 'fundo'];
  function inserir(movel, tipo, x, y) {
    if (!TIPOS.includes(tipo)) return falha('Peça desconhecida.');
    const m = copia(movel), caixa = caixaDe(m);
    const p = peca(m, tipo, {});
    const interna = INTERNAS.includes(tipo);
    if (tipo === 'lateral') p.pos.de = x < (caixa.x0 + caixa.x1) / 2 ? 'inicio' : 'fim';
    else if (tipo === 'tampo' || tipo === 'base') {
      p.pos.de = tipo === 'tampo' ? 'fim' : 'inicio';
      const naPonta = de => m.pecas.find(q => q.tipo === 'lateral' && q.pos.de === de && q.pos.mm === 0);
      const esq = naPonta('inicio'), dir = naPonta('fim');
      p.ini = refDe(esq ? esq.id : 'caixa'); p.fim = refDe(dir ? dir.id : 'caixa');
    } else if (tipo === 'fundo') {
      const vao = vaoEm(movel, x, y);
      p.ini = refDe(vao.esq); p.fim = refDe(vao.dir); p.ini2 = refDe(vao.baixo); p.fim2 = refDe(vao.cima);
    }

    const semEspaco = falha('Não há espaço livre entre as peças para inserir esta chapa.');
    const eixo = eixoDe(tipo), inicioEixo = eixo + '0', fimEixo = eixo + '1';
    const travas = resolver(movel).blocos;
    const faixa = limites(caixa, travas, eixo, interna);
    const minimo = faixa[0], maximo = faixa[1] - p.espessura;
    if (maximo < minimo) return semEspaco;
    const desejado = interna ? (eixo === 'x' ? x : y) - p.espessura / 2 : faixaDe(caixa, p)[0];
    const candidatos = [...new Set([minimo, maximo, desejado,
      ...travas.flatMap(b => {
        const inicio = b[inicioEixo], fim = b[fimEixo];
        // Para um plano, testa também as posições logo fora de cada face.
        const faces = [inicio - p.espessura, fim];
        return interna ? [...faces, ...faces.map(v => v - 1), ...faces.map(v => v + 1)] : faces;
      })
    ].map(v => limitar(Math.round(v), minimo, maximo)))].sort((a, b) => Math.abs(a - desejado) - Math.abs(b - desejado));
    const fundo = m.pecas.find(q => q.tipo === 'fundo');
    const antes = estadoParaValidar(movel);
    let erroEncaixe;
    for (const inicio of candidatos) {
      porPosicao(m, p, inicio, faixa);
      if (interna) {
        const chapa = blocoDe(m, caixa, p, fundo).b;
        esticar(p, vaoEm(movel, x, y, null, chapa, travas));
      }
      const { b, comMedida } = blocoDe(m, caixa, p, fundo);
      if (!comMedida || (tipo !== 'fundo' && travas.some(q => interfereComDivisao(b, q)))) continue;
      const a = ajustarContorno(m, antes, undefined, erro => { erroEncaixe ??= erro; });
      if (a.ok && resolver(a.movel).blocos.some(q => q.id === p.id)) {
        return { ok: true, movel: a.movel, id: p.id };
      }
    }
    return erroEncaixe ? falha(erroEncaixe) : semEspaco;
  }

  // peça bloqueada (como o "freeze"): a lista de ids fica no móvel; as cópias nascem soltas
  const bloqueada = (movel, id) => (movel.bloqueadas || []).includes(id);
  function bloquear(movel, id, sim = true) {
    const m = copia(movel), l = (m.bloqueadas || []).filter(i => i !== id);
    if (sim) l.push(id);
    if (l.length) m.bloqueadas = l; else delete m.bloqueadas;
    return m;
  }
  function desbloquearTudo(movel) { const m = copia(movel); delete m.bloqueadas; return m; }

  // por onde a peça anda num eixo: dentro do móvel; as peças internas, também por dentro das laterais, do tampo e da base
  function limites(caixa, blocos, eixo, interna) {
    let lo = caixa[eixo + '0'], hi = caixa[eixo + '1'];
    for (const b of interna ? blocos : []) {
      if (!['lateral', 'tampo', 'base'].includes(b.tipo) || eixoDe(b.tipo) !== eixo) continue;
      if (b[eixo + '0'] <= caixa[eixo + '0']) lo = Math.max(lo, b[eixo + '1']);
      if (b[eixo + '1'] >= caixa[eixo + '1']) hi = Math.min(hi, b[eixo + '0']);
    }
    return hi > lo ? [lo, hi] : [caixa[eixo + '0'], caixa[eixo + '1']];
  }
  // ponteiro de uma peça interna trazido para dentro do móvel na outra direção: senão ela ficaria sem medida
  function pontoDentro(r, p, x, y) {
    const ponto = { x, y };
    if (!INTERNAS.includes(p.tipo)) return ponto;
    const outro = eixoDe(p.tipo) === 'x' ? 'y' : 'x', [lo, hi] = limites(r.caixa, r.blocos, outro, true);
    ponto[outro] = limitar(ponto[outro], lo + 1, hi - 1);
    return ponto;
  }

  // bloco da peça mesmo fora do móvel (as que têm erro não estão em resolver().blocos)
  const blocoDaPeca = (m, caixa, p) => blocoDe(m, caixa, p, m.pecas.find(q => q.tipo === 'fundo')).b;
  // blocos de todas as peças com medida, inclusive as que passaram da caixa (antes do ajuste ao contorno)
  function blocosComMedida(m) {
    const caixa = caixaDe(m), fundo = m.pecas.find(q => q.tipo === 'fundo');
    return m.pecas.map(p => blocoDe(m, caixa, p, fundo)).filter(x => x.comMedida).map(x => x.b);
  }
  const cruza = (a, b, e) => a[e + '0'] < b[e + '1'] && b[e + '0'] < a[e + '1'];

  // por onde a casca anda num eixo: até a vizinha mais próxima do mesmo eixo que a cruza no outro (a regra de folgas);
  // do lado sem vizinha, até onde o móvel chegaria a MEDIDA_MAX; num eixo que a casca não fecha, até a caixa (ela não cresceria)
  function limitesLivres(movel, r, p, eixo) {
    const outro = eixo === 'x' ? 'y' : 'x', atual = blocoDaPeca(movel, r.caixa, p);
    const sobra = contornoDaCasca(movel, eixo) ? MEDIDA_MAX - movel[MEDIDA_DO_EIXO[eixo]] : 0;
    let lo = r.caixa[eixo + '0'] - sobra, hi = r.caixa[eixo + '1'] + sobra;
    for (const b of r.blocos) {
      if (b.id === p.id || !pecaDe(movel, b.id) || eixoDe(b.tipo) !== eixo || !cruza(b, atual, outro)) continue;
      if (b[eixo + '1'] <= atual[eixo + '0']) lo = Math.max(lo, b[eixo + '1']);
      else if (b[eixo + '0'] >= atual[eixo + '1']) hi = Math.min(hi, b[eixo + '0']);
    }
    return [lo, hi];
  }

  // vão à frente da peça no eixo do comprimento: do início dela até a peça perpendicular que cruza a linha dela, ou até a face.
  // naFace = o fim do vão é a face, ou uma peça da casca encostada na face do fim (que anda junto com ela)
  function vaoAdiante(movel, r, p, eixoComp) {
    const atual = blocoDaPeca(movel, r.caixa, p), linha = eixoDe(p.tipo), a0 = atual[eixoComp + '0'];
    let alvo = null;
    for (const b of r.blocos) {
      const q = pecaDe(movel, b.id);
      if (!q || q.id === p.id || eixoDe(q.tipo) !== eixoComp || !cruza(b, atual, linha) || b[eixoComp + '0'] < a0) continue;
      if (!alvo || b[eixoComp + '0'] < alvo[eixoComp + '0']) alvo = b;
    }
    if (!alvo) return { a0, a1: r.caixa[eixoComp + '1'], naFace: true, alvo: null };
    const q = pecaDe(movel, alvo.id);
    return { a0, a1: alvo[eixoComp + '0'], naFace: CASCA.includes(q.tipo) && q.pos.de === 'fim' && q.pos.mm === 0, alvo: q.id };
  }

  // quanto a origem de cada eixo andou no ajuste (crescer ou encolher pelo início desloca as coordenadas)
  function deslocamento(antes, depois) {
    const d = {}, caixa = caixaDe(depois);
    for (const e of ['x', 'y']) { const c = contornoDaCasca(antes, e); d[e] = c ? caixa[e + '0'] - c[0] : 0; }
    return d;
  }

  // (x, y) = onde o centro da peça deve ficar. Termina ajustando a caixa ao contorno; se o ajuste falhar, nada muda
  function mover(movel, id, x, y, tolerancia, semIma) {
    const p = pecaDe(movel, id);
    if (!p || p.tipo === 'fundo' || bloqueada(movel, id)) return { movel: copia(movel), guias: [] };
    // a trava compara com o móvel de entrada: posição que cria erro ou sobreposição (ou que o ajuste recusa) não vale
    const antes = estadoParaValidar(movel);
    let erroEncaixe;
    const tentar = (px, py, sem) => {
      const solto = moverSemAjuste(movel, id, px, py, tolerancia, sem);
      const a = ajustarContorno(solto.movel, antes, undefined, erro => { erroEncaixe = erro; });
      if (!a.ok) return null;
      const d = deslocamento(solto.movel, a.movel);
      return { movel: a.movel, guias: solto.guias.map(g => ({ ...g, mm: g.mm + d[g.eixo] })) };
    };
    const alvo = tentar(x, y, semIma);
    if (alvo) return alvo;
    const recuo = ultimaValida(movel, p, x, y, (px, py) => tentar(px, py, true));
    return recuo || { ...(erroEncaixe && falha(erroEncaixe)), movel: copia(movel), guias: [] };
  }

  // Procura em mm inteiros no eixo da peça. Se o outro eixo já impede a partida,
  // recua nos dois eixos pelo caminho do arraste.
  function ultimaValida(movel, p, x, y, tentar) {
    const eixo = eixoDe(p.tipo), alvo = { x, y };
    const bloco = blocoDaPeca(movel, caixaDe(movel), p);
    const origem = { x: centro(bloco, 'x'), y: centro(bloco, 'y') };
    let em = v => tentar(eixo === 'x' ? v : x, eixo === 'y' ? v : y);
    let lo = Math.round(origem[eixo]), hi = Math.round(alvo[eixo]);
    let melhor = em(lo);
    if (!melhor) {
      const dx = x - origem.x, dy = y - origem.y;
      lo = 0;
      hi = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
      if (!hi) return null;
      const passos = hi;
      em = v => tentar(origem.x + dx * v / passos, origem.y + dy * v / passos);
      melhor = em(lo);
    }
    if (!melhor) return null;
    while (Math.abs(hi - lo) > 1) {
      const meio = Math.round((lo + hi) / 2), r = em(meio);
      if (r) { lo = meio; melhor = r; } else hi = meio;
    }
    return melhor;
  }

  function moverSemAjuste(movel, id, x, y, tolerancia, semIma) {
    const m = copia(movel), p = pecaDe(m, id), guias = [];
    if (!p || p.tipo === 'fundo' || bloqueada(m, id)) return { movel: m, guias };
    const eixo = eixoDe(p.tipo), outro = eixo === 'x' ? 'y' : 'x';
    const r = resolver(m), ponto = pontoDentro(r, p, x, y);
    const faixa = CASCA.includes(p.tipo) ? limitesLivres(m, r, p, eixo) : limites(r.caixa, r.blocos, eixo, INTERNAS.includes(p.tipo));
    let inicio = ponto[eixo] - p.espessura / 2;
    if (!semIma) {
      const candidatos = [r.caixa, ...r.blocos.filter(b => b.id !== id && b.tipo !== 'rodape')]
        .flatMap(b => [b[eixo + '0'], b[eixo + '1'], centro(b, eixo)]);
      let melhor = null;
      for (const desvio of [0, p.espessura / 2, p.espessura]) {
        const g = ima(inicio + desvio, candidatos, tolerancia);
        const d = g.preso === null ? Infinity : Math.abs(g.preso - inicio - desvio);
        if (d < Infinity && (!melhor || d < melhor.d)) melhor = { d, inicio: g.preso - desvio, mm: g.preso };
      }
      // o limite vale mais que o ímã: guia de um ponto que a peça não pode alcançar não aparece
      if (melhor) { inicio = melhor.inicio; if (inicio >= faixa[0] && inicio + p.espessura <= faixa[1]) guias.push({ eixo, mm: melhor.mm }); }
    }
    porPosicao(m, p, inicio, faixa);
    const solta = foraDaPeca(r.blocos, id, outro, ponto[outro]);
    if (solta && !['lateral', 'tampo', 'base'].includes(p.tipo)) esticar(p, vaoEm(m, ponto.x, ponto.y, id));
    return { movel: m, guias };
  }

  // eixos em que mover() leva a peça (gizmo de mover): o dela; a interna também vai de vão em vão pelo outro.
  // Fundo, bloqueada ou peça que não existe: nenhum.
  function eixosDoMover(movel, id) {
    const p = pecaDe(movel, id);
    if (!p || p.tipo === 'fundo' || bloqueada(movel, id)) return [];
    const eixo = eixoDe(p.tipo);
    if (eixo === 'z') return [];
    return ['lateral', 'tampo', 'base'].includes(p.tipo) ? [eixo] : [eixo, eixo === 'x' ? 'y' : 'x'];
  }

  // prateleiras entre as mesmas divisões (à esquerda e à direita) da prateleira dada
  function prateleirasDoLado(movel, id) {
    // As divisórias podem atravessar a prateleira depois do encaixe, sem mudar o vão de origem.
    const { blocos } = resolverBase(movel);
    const lado = p => {
      const b = blocos.find(q => q.id === p.id);
      if (!b) return null;
      const v = vaoEm(movel, centro(b, 'x'), centro(b, 'y'), p.id, undefined, blocos);
      return v.esq + ':' + v.dir;
    };
    const p = pecaDe(movel, id), alvo = p && p.tipo === 'prateleira' ? lado(p) : null;
    return alvo === null ? [] : movel.pecas.filter(q => q.tipo === 'prateleira' && lado(q) === alvo).map(q => q.id);
  }

  const mesmoBloco = (a, b) => a.tipo === b.tipo && ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'].every(k => a[k] === b[k]);

  // arrastar copiando: as originais ficam (e servem de alvo ao ímã). (x, y) = centro da cópia da peça pega.
  // todas = leva junto as prateleiras do mesmo lado. id = cópia da peça pega (null se não foi criada).
  // fantasmas = onde cada cópia pretendida está (inclusive a que não será criada), para desenhar durante o arraste.
  function copiarArrastando(movel, id, todas, x, y, tolerancia, semIma) {
    const p = pecaDe(movel, id), antes = estadoParaValidar(movel);
    const tentar = (px, py, sem) => copiarEm(movel, id, todas, px, py, tolerancia, sem, antes);
    const nada = () => copiarEm(movel, id, todas, x, y, tolerancia, semIma, null);
    const r = tentar(x, y, semIma);
    if (r || !p) return r || nada();
    return ultimaValida(movel, p, x, y, (px, py) => tentar(px, py, true)) || nada();
  }
  // null = a posição cria erro novo (ou o ajuste recusa); estadoAntes = estadoParaValidar(movel), ou null para devolver "nada"
  function copiarEm(movel, id, todas, x, y, tolerancia, semIma, estadoAntes) {
    const nada = (guias = [], fantasmas = []) => ({ movel: copia(movel), guias, id: null, ids: [], fantasmas });
    if (!estadoAntes) return nada();
    const p = pecaDe(movel, id);
    if (!p || p.tipo === 'fundo' || bloqueada(movel, id)) return nada();
    const grupo = todas && p.tipo === 'prateleira' ? [id, ...prateleirasDoLado(movel, id).filter(i => i !== id && !bloqueada(movel, i))] : [id];
    const caixa = caixaDe(movel), eixo = eixoDe(p.tipo);
    const comeco = q => faixaDe(caixa, q)[0];
    const clonar = (m, origem) => { const c = { ...copia(pecaDe(movel, origem)), id: m.proximoId++ }; m.pecas.push(c); return c; };

    const base = copia(movel), arrastada = clonar(base, id).id;
    const movida = moverSemAjuste(base, arrastada, x, y, tolerancia, semIma), m = movida.movel, c = pecaDe(m, arrastada);
    // o grupo anda junto: para quando a primeira delas encosta no limite, sem mudar as distâncias entre elas
    const pecas = grupo.map(i => pecaDe(movel, i)), original = resolver(movel);
    const faixa = limites(original.caixa, original.blocos, eixo, INTERNAS.includes(p.tipo));
    const menor = faixa[0] - Math.min(...pecas.map(comeco));
    const maior = faixa[1] - Math.max(...pecas.map(q => comeco(q) + q.espessura));
    const outro = eixo === 'x' ? 'y' : 'x', ponto = pontoDentro(original, p, x, y);
    const solta = foraDaPeca(original.blocos, id, outro, ponto[outro]);
    // quase na mesma altura (ou prumo) da original, a matriz: vale a posição exata dela, antes de qualquer outro ímã
    // (no mesmo vão o alcance fica menor que a chapa, para ainda dar para encostar a cópia nela)
    const alcance = solta || !p.espessura ? tolerancia : Math.min(tolerancia, p.espessura * 0.75);
    const mantem = !semIma && Math.abs(ponto[eixo] - p.espessura / 2 - comeco(p)) <= alcance;
    if (mantem) porPosicao(m, c, comeco(p), faixa);
    const livre = comeco(c) - comeco(p), passo = grupo.length > 1 ? limitar(livre, menor, maior) : livre;
    if (passo !== livre) porPosicao(m, c, comeco(p) + passo);
    const novos = [arrastada];
    for (const origem of grupo.slice(1)) {
      const q = clonar(m, origem);
      porPosicao(m, q, comeco(pecaDe(movel, origem)) + passo);
      if (solta) esticar(q, vaoEm(m, ponto.x, comeco(q) + q.espessura / 2, q.id));
      novos.push(q.id);
    }
    // cópia de lateral, tampo ou base solta dentro do móvel vira peça interna (divisória ou prateleira, mesma espessura
    // e recuo) e vai para o vão em que caiu: assim não atravessa a casca nem o fundo
    let virou = null;
    if (CASCA.includes(c.tipo)) {
      const cx = caixaDe(m), b = blocoDaPeca(m, cx, c);
      if (b && b[eixo + '0'] > cx[eixo + '0'] && b[eixo + '1'] < cx[eixo + '1']) {
        virou = { de: c.tipo, para: eixo === 'x' ? 'divisoria' : 'prateleira' };
        c.tipo = virou.para;
        esticar(c, vaoEm(m, centro(b, 'x'), centro(b, 'y'), c.id, b));
      }
    }
    // cópia exatamente em cima de uma peça igual (ou sem medida no destino) não é criada; a casca pode estar além da caixa
    const blocos = blocosComMedida(m), ficam = blocos.filter(b => !novos.includes(b.id) && pecaDe(m, b.id)), ids = [];
    const fantasmas = novos.map(i => blocos.find(q => q.id === i)).filter(Boolean);
    for (const novoId of novos) {
      const b = blocos.find(q => q.id === novoId);
      if (b && !ficam.some(q => mesmoBloco(q, b))) { ficam.push(b); ids.push(novoId); }
    }
    const guias = passo !== livre ? [] : mantem ? [{ eixo, mm: comeco(p) }] : movida.guias;
    if (!ids.length) return nada(guias, fantasmas);
    m.pecas = m.pecas.filter(q => !novos.includes(q.id) || ids.includes(q.id));
    // a original copiada fica onde está: quem vai com a face é a cópia
    const a = ajustarContorno(m, estadoAntes, grupo);
    if (!a.ok) return null;
    const d = deslocamento(m, a.movel);
    const anda = b => ({ ...b, x0: b.x0 + d.x, x1: b.x1 + d.x, y0: b.y0 + d.y, y1: b.y1 + d.y });
    return { movel: a.movel, guias: guias.map(g => ({ ...g, mm: g.mm + d[g.eixo] })), id: ids.includes(arrastada) ? arrastada : null, ids, fantasmas: fantasmas.map(anda), virou: ids.includes(arrastada) ? virou : null };
  }

  // cotas: do bloco (peça ou fantasma de cópia) até o vizinho de cada lado, no eixo em que ele anda
  function folgas(movel, bloco, extras) {
    const eixo = eixoDe(bloco.tipo);
    if (eixo === 'z') return null;
    const outro = eixo === 'x' ? 'y' : 'x', { caixa, blocos } = resolver(movel);
    const resolvidas = blocos.filter(b => b.id === bloco.id);
    const partes = resolvidas.length > 1 ? resolvidas : [bloco];
    const limites = limitesDosBlocos(partes);
    let limite0 = caixa[eixo + '0'], limite1 = caixa[eixo + '1'];
    for (const b of [...blocos, ...(extras || [])]) {
      if (b.id === bloco.id || eixoDe(b.tipo) !== eixo ||
        !partes.some(p => b[outro + '0'] < p[outro + '1'] && p[outro + '0'] < b[outro + '1'])) continue;
      if (b[eixo + '1'] <= limites[eixo + '0']) limite0 = Math.max(limite0, b[eixo + '1']);
      else if (b[eixo + '0'] >= limites[eixo + '1']) limite1 = Math.min(limite1, b[eixo + '0']);
    }
    return { eixo, limite0, limite1, antes: Math.max(0, limites[eixo + '0'] - limite0), depois: Math.max(0, limite1 - limites[eixo + '1']) };
  }
  // distância digitada numa cota: 'antes' (abaixo ou à esquerda) ou 'depois', limitada ao vão
  function afastar(movel, id, qual, texto) {
    const m = copia(movel), p = pecaDe(m, id), b = p && blocoLogico(resolver(m).blocos, id), v = inteiro(texto);
    const f = b && !bloqueada(m, id) && folgas(m, b);
    if (!f) return falha('Esta peça não pode ser movida pela cota.');
    if (!(v >= 0)) return falha('Informe a distância em mm (número inteiro).');
    const d = Math.min(v, f.antes + f.depois);
    porPosicao(m, p, qual === 'depois' ? f.limite1 - d - p.espessura : f.limite0 + d);
    const a = ajustarEdicao(movel, m, id);
    return a.ok ? { ok: true, movel: a.movel, ajustada: d === v ? null : d } : a;
  }

  const CAMPOS = { altura: 'a altura', largura: 'a largura', profundidade: 'a profundidade', espessura: 'a espessura', posicao: 'a posição', recuoFrente: 'o recuo na frente', recuoTras: 'o recuo atrás' };
  function editar(movel, id, campo, texto) {
    const m = copia(movel), p = pecaDe(m, id), v = inteiro(texto);
    if (!p || !CAMPOS[campo]) return falha('Peça ou campo desconhecido.');
    if (!(v >= 0)) return falha(`Informe ${CAMPOS[campo]} em mm (número inteiro).`);
    const caixa = caixaDe(m), eixo = eixoDe(p.tipo), r = resolver(m);
    const b = limitesDosBlocos(r.blocos.filter(q => q.id === id)), casca = CASCA.includes(p.tipo);
    const eixoMedida = { altura: 'y', largura: 'x', profundidade: 'z' }[campo];
    const comprimento = bloco => bloco[eixoMedida + '1'] - bloco[eixoMedida + '0'];
    const base = eixoMedida && b && m.encaixes?.length ? resolverBase(m) : r;
    const original = base.blocos.find(q => q.id === id);
    // A medida digitada vai de uma ponta da peça à outra, incluindo os cortes intermediários.
    const deltaEncaixe = eixoMedida && b && original ? comprimento(b) - comprimento(original) : 0;
    const medidaBase = v - deltaEncaixe;
    const passaria = falha(`O móvel passaria de ${MEDIDA_MAX} mm.`);
    if (casca && campo === 'posicao') {
      // até a vizinha do lado de dentro, ou a face do outro lado
      const [lo, hi] = limitesLivres(m, r, p, eixo);
      const max = p.pos.de === 'fim' ? caixa[eixo + '1'] - Math.max(lo, caixa[eixo + '0']) - p.espessura
        : Math.min(hi, caixa[eixo + '1']) - caixa[eixo + '0'] - p.espessura;
      if (v > max) return falha(`A posição vai de 0 a ${max} mm.`);
      p.pos.mm = v;
    } else if (casca && campo === 'profundidade' && medidaBase > caixa.z1 - blocoDaPeca(m, caixa, p).z0) {
      // passa da frente: a frente anda; esta fica sem recuo e as outras ficam no lugar (recuo + d)
      const d = medidaBase - (caixa.z1 - blocoDaPeca(m, caixa, p).z0);
      if (m.profundidade + d > MEDIDA_MAX) return passaria;
      const encostadas = m.pecas.filter(q => q !== p && eixoDe(q.tipo) !== 'z' && q.recuoFrente === 0);
      crescerNaFace(m, 'z', 'fim', d);
      encostadas.forEach(q => { q.recuoFrente = d; });
      p.recuoFrente = 0;
    } else if (casca && (campo === 'largura' || campo === 'altura')) {
      const doEixo = campo === 'largura' ? 'x' : 'y';
      if (eixo === doEixo) return falha(`Esta peça não tem ${campo} para editar: mude a espessura.`);
      if (!(v >= 1 && medidaBase >= 1)) return falha(`A ${campo} vai de ${Math.max(1, deltaEncaixe + 1)} a ${MEDIDA_MAX} mm.`);
      const { a0, a1, naFace } = vaoAdiante(m, base, p, doEixo);
      const d = naFace ? Math.max(0, medidaBase - (a1 - a0)) : Math.max(0, a0 + medidaBase - caixa[doEixo + '1']);
      if (m[campo] + d > MEDIDA_MAX) return passaria;
      if (d) crescerNaFace(m, doEixo, 'fim', d);
      p.fim = { mm: medidaBase };
    } else if (campo === 'espessura') {
      if (p.espessura === 0) return falha('A divisão de frentes não tem chapa.');
      if (!ESPESSURAS.includes(v)) return falha(`Espessura de MDF: ${ESPESSURAS.join(', ')} mm.`);
      // fica parada a face do lado da borda do móvel mais próxima; a peça cresce ou diminui para dentro
      const [a0, a1] = faixaDe(caixa, p), lo = caixa[eixo + '0'], hi = caixa[eixo + '1'];
      const inicio = a0 - lo <= hi - a1 ? a0 : a1 - v;
      p.espessura = v;
      porPosicao(m, p, inicio);
    } else if (campo === 'posicao') {
      const max = caixa[eixo + '1'] - caixa[eixo + '0'] - p.espessura;
      if (v > max) return falha(`A posição vai de 0 a ${max} mm.`);
      p.pos.mm = v;
    } else if (campo === 'recuoTras') {
      if (eixo === 'z') return falha('O fundo não tem profundidade para editar: mude a espessura.');
      const bloco = blocoDaPeca(m, caixa, p);
      const max = bloco.z1 - (bloco.z0 - (p.recuoTras || 0)) - 1;
      if (v > max) return falha(`O recuo vai de 0 a ${max} mm.`);
      definirRecuoTras(p, v);
    } else if (campo === 'profundidade' || campo === 'recuoFrente') {
      if (eixo === 'z') return falha('O fundo não tem profundidade para editar: mude a espessura.');
      const referencia = campo === 'recuoFrente' ? b : original;
      const disponivel = caixa.z1 - (referencia ? referencia.z0 : caixa.z0);
      const recuo = campo === 'recuoFrente' ? v : disponivel - medidaBase;
      if (!(recuo >= 0 && recuo < disponivel)) return falha(`${campo === 'recuoFrente' ? 'O recuo vai de 0 a ' + (disponivel - 1) : 'A profundidade vai de 1 a ' + disponivel} mm.`);
      p.recuoFrente = recuo;
    } else {
      const doEixo = campo === 'largura' ? 'x' : 'y';
      if (eixo === doEixo) return falha(`Esta peça não tem ${campo} para editar: mude a espessura.`);
      const segundo = p.tipo === 'fundo' && doEixo === 'y';
      const comeco = original ? original[doEixo + '0'] : caixa[doEixo + '0'], max = caixa[doEixo + '1'] - comeco;
      if (!(v >= 1 && medidaBase >= 1 && medidaBase <= max)) return falha(`A ${campo} vai de ${Math.max(1, deltaEncaixe + 1)} a ${max + deltaEncaixe} mm.`);
      p[segundo ? 'fim2' : 'fim'] = { mm: medidaBase };
    }
    const a = ajustarEdicao(movel, m, id);
    if (!a.ok) return a;
    if (eixoMedida && m.encaixes?.length) {
      const final = limitesDosBlocos(resolver(a.movel).blocos.filter(q => q.id === id));
      if (final && comprimento(final) !== v) return falha('Os encaixes impedem a medida informada.');
    }
    return { ok: true, movel: a.movel };
  }

  function definirRecuoTras(p, mm) {
    if (mm) p.recuoTras = mm;
    else delete p.recuoTras;
  }

  function dadosDaFace(movel, id, face) {
    if (bloqueada(movel, id)) return falha(`A peça nº ${id} está bloqueada.`);
    const p = pecaDe(movel, id);
    if (!p || !['x0', 'x1', 'y0', 'y1', 'z0', 'z1'].includes(face)) return falha('Peça ou face desconhecida.');
    const [eixo, lado] = face, fim = lado === '1';
    const faceOposta = eixo + (fim ? '0' : '1');
    const { caixa, blocos } = resolver(movel);
    const b = blocoLogico(blocos, id);
    if (!b) return falha('A peça ficou sem medida nesta posição.');
    const espessura = eixo === eixoDe(p.tipo);
    if (espessura && !p.espessura) return falha('A divisão de frentes não tem chapa.');
    const tipo = espessura ? 'espessura' : eixo !== 'z' ? 'comprimento' : fim ? 'frente' : 'tras';
    const base = blocoDaPeca(movel, caixa, p);
    const mm = b[face], oposta = b[faceOposta], sentido = fim ? 1 : -1;
    const vetor = coord => sentido * (coord - mm);
    const z0base = base.z0 - (p.recuoTras || 0);
    const borda = tipo === 'tras' ? z0base : caixa[face];
    const podeCrescer = CASCA.includes(p.tipo) && tipo !== 'tras' && contornoDaCasca(movel, eixo);
    const sobra = podeCrescer ? MEDIDA_MAX - movel[MEDIDA_DO_EIXO[eixo]] : 0;
    const distMin = espessura ? ESPESSURAS[0] : 1;
    const dentro = Math.min(vetor(oposta + sentido * distMin), 0);
    let fora = Math.max(0, vetor(borda) + sobra);
    if (espessura) fora = Math.max(0, Math.min(fora, ESPESSURAS.at(-1) - p.espessura));
    const transversais = ['x', 'y', 'z'].filter(e => e !== eixo);
    const partes = blocos.filter(q => q.id === id);
    const imas = new Set([borda]);
    for (const vizinha of blocos) {
      if (vizinha.id === id || vizinha.tipo === 'rodape' ||
        !partes.some(parte => transversais.every(e => cruza(parte, vizinha, e)))) continue;
      imas.add(vizinha[face]);
      imas.add(vizinha[faceOposta]);
      const distancia = vetor(vizinha[faceOposta]);
      if (distancia >= 0) fora = Math.min(fora, distancia);
    }
    const extremos = [mm + sentido * dentro, mm + sentido * fora];
    const min = Math.ceil(Math.min(...extremos)), max = Math.floor(Math.max(...extremos));
    const info = { ok: true, eixo, tipo, mm, oposta, min, max, imas: [...imas].filter(v => v >= min && v <= max) };
    return { ...info, caixa, base, faceOposta, z0base };
  }

  function infoFace(movel, id, face) {
    const { caixa, base, faceOposta, z0base, ...info } = dadosDaFace(movel, id, face);
    return info;
  }

  // Fixa somente os limites que mudariam com a ampliação da caixa.
  function manterNaTela(antes, m, id, eixo, deslocamento) {
    const caixa = caixaDe(m), antiga = caixaDe(antes);
    for (const p of m.pecas) {
      if (p.id === id) continue;
      const original = blocoDaPeca(antes, antiga, pecaDe(antes, p.id));
      const inicio = original[eixo + '0'] + deslocamento;
      if (eixoDe(p.tipo) === eixo) porPosicao(m, p, inicio);
    }
    for (const p of m.pecas) {
      if (p.id === id || eixoDe(p.tipo) === eixo) continue;
      const original = blocoDaPeca(antes, antiga, pecaDe(antes, p.id));
      if (eixo === 'z') {
        p.recuoFrente = caixa.z1 - original.z1;
        if (INTERNAS.includes(p.tipo)) {
          const atual = blocoDaPeca(m, caixa, p);
          definirRecuoTras(p, (p.recuoTras || 0) + original.z0 - atual.z0);
        }
      } else {
        const segundo = p.tipo === 'fundo' && eixo === 'y';
        const ini = segundo ? 'ini2' : 'ini', fim = segundo ? 'fim2' : 'fim';
        const atual = blocoDaPeca(m, caixa, p);
        const inicio = original[eixo + '0'] + deslocamento, final = original[eixo + '1'] + deslocamento;
        if (atual[eixo + '0'] !== inicio) p[ini] = { mm: inicio - caixa[eixo + '0'] };
        if (blocoDaPeca(m, caixa, p)[eixo + '1'] !== final) p[fim] = { mm: final - inicio };
      }
    }
  }

  function aplicarNaFace(movel, id, face, alvo, dados) {
    const { eixo, tipo, base, mm, oposta, faceOposta, z0base } = dados;
    const m = copia(movel), p = pecaDe(m, id), fim = face[1] === '1';
    const alvoBase = base[face] + alvo - mm;
    const crescimento = Math.max(0, (fim ? 1 : -1) * (alvoBase - dados.caixa[face]));
    const deslocamento = fim ? 0 : crescimento;
    if (crescimento) {
      crescerNaFace(m, eixo, fim ? 'fim' : 'inicio', crescimento);
      manterNaTela(movel, m, id, eixo, deslocamento);
    }
    const caixa = caixaDe(m);
    if (tipo === 'espessura') {
      p.espessura = Math.abs(alvoBase - base[faceOposta]);
      porPosicao(m, p, Math.min(alvoBase, base[faceOposta]) + deslocamento);
    } else if (tipo === 'frente') {
      p.recuoFrente = caixa.z1 - alvoBase;
    } else if (tipo === 'tras') {
      if (alvoBase < z0base) return falha('A face traseira passaria do limite.');
      definirRecuoTras(p, alvoBase - z0base);
    } else {
      const segundo = p.tipo === 'fundo' && eixo === 'y';
      const inicio = fim ? base[eixo + '0'] : alvoBase;
      if (!fim) p[segundo ? 'ini2' : 'ini'] = { mm: inicio + deslocamento - caixa[eixo + '0'] };
      p[segundo ? 'fim2' : 'fim'] = { mm: (fim ? alvoBase : base[eixo + '1']) - inicio };
    }
    const r = ajustarEdicao(movel, m, id);
    if (!r.ok) return r;
    const b = blocoLogico(resolver(r.movel).blocos, id);
    const exata = b && b[face] - b[faceOposta] === alvo - oposta;
    return exata ? { ok: true, movel: r.movel, mm: alvo } : falha('O contorno ou os encaixes impedem a medida informada.');
  }

  function puxarFace(movel, id, face, mm, { tolerancia = 0, semIma = false, exato = false } = {}) {
    const dados = dadosDaFace(movel, id, face);
    const recusar = erro => ({ ...falha(erro), movel: copia(movel) });
    if (!dados.ok) return recusar(dados.erro);
    if (!Number.isFinite(mm) || (exato && !Number.isInteger(mm))) return recusar('Informe a medida em mm (número inteiro).');
    const { min, max, eixo, tipo, oposta, imas } = dados;
    if (exato && (mm < min || mm > max)) return recusar(`A face pode ir de ${min} a ${max} mm.`);
    const pedido = limitar(Math.round(mm), min, max);
    const { valor, preso } = semIma || exato ? { valor: pedido, preso: null } : ima(pedido, imas, tolerancia);
    const chapa = tipo === 'espessura';
    const espessuras = ESPESSURAS.map(v => oposta + (face[1] === '1' ? v : -v));
    if (exato && chapa && !espessuras.includes(valor)) return recusar(`Espessura de MDF: ${ESPESSURAS.join(', ')} mm.`);
    const alvo = chapa && !exato
      ? ima(valor, espessuras.filter(v => v >= min && v <= max), Infinity).valor
      : valor;
    const passo = alvo < dados.mm ? 1 : -1;
    for (let pos = alvo; (dados.mm - pos) * passo > 0; pos += passo) {
      if (chapa && !espessuras.includes(pos)) continue;
      const r = aplicarNaFace(movel, id, face, pos, dados);
      if (r.ok) return { ...r, guias: r.mm === preso ? [{ eixo, mm: preso }] : [] };
      if (exato) return recusar(r.erro);
    }
    return { ok: true, movel: copia(movel), mm: dados.mm, guias: dados.mm === preso ? [{ eixo, mm: preso }] : [] };
  }

  function ajustarEdicao(antes, m, id) {
    return ajustarContorno(m, estadoParaValidar(antes), undefined, undefined, id);
  }

  // A × L × P digitados: as peças se reajustam na proporção. A posição vai pelo centro, na fração da caixa interna (a
  // encostada, mm 0, fica encostada); ini/ini2 em mm vão na fração; o comprimento fixo (fim/fim2 em mm) muda na proporção
  // do vão da própria peça, para nunca atravessar a vizinha (a bloqueada mantém o comprimento). Espessuras e recuos não mudam.
  // Com as mesmas medidas = validação + ajuste ao contorno (mudança no tamponamento)
  function redimensionar(movel, medidas) {
    const m = copia(movel);
    for (const campo of ['altura', 'largura', 'profundidade']) {
      const v = inteiro(medidas[campo]);
      if (!(v > 0 && v <= MEDIDA_MAX)) return falha(`Informe a ${campo} do móvel em mm (número inteiro de 1 a ${MEDIDA_MAX}).`);
      m[campo] = v;
    }
    const c = caixaDe(m);
    if (!(c.x1 > c.x0 && c.y1 > c.y0 && c.z1 > c.z0)) return falha('O móvel fica pequeno demais para o tamponamento.');
    const eixos = ['x', 'y', 'z'].filter(e => m[MEDIDA_DO_EIXO[e]] !== movel[MEDIDA_DO_EIXO[e]]);
    if (eixos.length) proporcional(movel, m, eixos);
    if (!eixos.length) return ajustarAoContorno(m);
    const erro = erroDosEncaixes(m);
    if (erro) return falha(erro);
    const final = retirarEncaixesAusentes(m);
    const novo = problemaNovo(estadoParaValidar(movel), final);
    if (novo) return falha(`O móvel não cabe nessa medida: a peça nº ${novo.id} ${novo.texto}.`);
    return { ok: true, movel: final };
  }
  // MUDA `m` (cópia de `antes` com as medidas novas) nos eixos que mudaram
  function proporcional(antes, m, eixos) {
    const c0 = caixaDe(antes), c1 = caixaDe(m), r0 = resolverBase(antes);
    const vao = e => c0[e + '1'] - c0[e + '0'], fator = e => (c1[e + '1'] - c1[e + '0']) / vao(e);
    const comprimentos = [];
    for (const p of m.pecas) {
      const p0 = pecaDe(antes, p.id), e = eixoDe(p.tipo);
      if (eixos.includes(e) && p.pos.mm !== 0) {
        const [a0, a1] = faixaDe(c0, p0), meio = c1[e + '0'] + ((a0 + a1) / 2 - c0[e + '0']) * fator(e);
        const inicio = Math.round(meio - p.espessura / 2);
        p.pos.mm = p.pos.de === 'fim' ? c1[e + '1'] - inicio - p.espessura : inicio - c1[e + '0'];
      }
      for (const [chave, fim] of [['ini', 'fim'], ['ini2', 'fim2']]) {
        const ec = eixoDoLimite(p, chave);
        if (!p[chave] || !eixos.includes(ec)) continue;
        if (p[chave].mm !== undefined && p[chave].mm !== 0) p[chave].mm = Math.round(p[chave].mm * fator(ec));
        if (p[fim] && p[fim].mm !== undefined && !bloqueada(antes, p.id)) {
          const { a0, a1, alvo } = vaoAdiante(antes, r0, p0, ec);
          comprimentos.push({ p, fim, ec, alvo, antes: a1 - a0 });
        }
      }
    }
    // o vão novo vai até a mesma vizinha (a posição dela já é a nova); o começo da peça não depende do comprimento
    for (const { p, fim, ec, alvo, antes: va } of comprimentos) {
      const a0 = blocoDaPeca(m, c1, p)[ec + '0'], a1 = alvo === null ? c1[ec + '1'] : faixaDe(c1, pecaDe(m, alvo))[0];
      if (va > 0) p[fim].mm = Math.round(p[fim].mm * (a1 - a0) / va);
    }
  }

  // ---- medidas elásticas: a caixa (A × L × P) é o contorno da casca ----
  const CASCA = ['lateral', 'tampo', 'base'];
  const MEDIDA_DO_EIXO = { x: 'largura', y: 'altura', z: 'profundidade' };
  // eixo em que corre cada borda do comprimento (ini/fim, e ini2/fim2 do fundo)
  const eixoDoLimite = (p, chave) => p.tipo === 'fundo' ? (chave === 'ini' ? 'x' : 'y') : (eixoDe(p.tipo) === 'x' ? 'y' : 'x');

  // a face `lado` ('inicio' | 'fim') do eixo anda d mm (negativo = encolhe); MUDA `m`. As peças presas a essa face com mm ≠ 0
  // ficam paradas na tela; as encostadas (mm 0) vão junto; as pontas presas esticam sozinhas no resolver
  // fixas = ids que ficam parados na tela mesmo encostados (as originais de uma cópia arrastada)
  function crescerNaFace(m, eixo, lado, d, fixas) {
    m[MEDIDA_DO_EIXO[eixo]] += d;
    for (const p of m.pecas) {
      if (eixoDe(p.tipo) === eixo && p.pos.de === lado && (p.pos.mm !== 0 || (fixas && fixas.includes(p.id)))) p.pos.mm += d;
      if (eixo === 'z' && lado === 'fim' && eixoDe(p.tipo) !== 'z' && p.recuoFrente !== 0) p.recuoFrente += d;
      if (lado !== 'inicio') continue;
      for (const chave of ['ini', 'ini2']) {
        const l = p[chave];
        if (l && l.mm !== undefined && l.mm !== 0 && eixoDoLimite(p, chave) === eixo) l.mm += d;
      }
    }
  }

  // [menor, maior] dos blocos da casca no eixo (só as peças com medida); null sem casca que feche o eixo
  function contornoDaCasca(m, eixo) {
    const caixa = caixaDe(m), fundo = m.pecas.find(p => p.tipo === 'fundo');
    let lo = Infinity, hi = -Infinity, aoLongo = false, deTopo = 0;
    for (const p of m.pecas) {
      if (!CASCA.includes(p.tipo)) continue;
      const { b, comMedida } = blocoDe(m, caixa, p, fundo);
      if (!comMedida) continue;
      lo = Math.min(lo, b[eixo + '0']); hi = Math.max(hi, b[eixo + '1']);
      if (eixoDe(p.tipo) === eixo) deTopo++; else aoLongo = true;
    }
    // uma chapa sozinha de topo no eixo (a primeira lateral de um móvel vazio) não fecha o eixo: a caixa fica
    return lo <= hi && (aoLongo || deTopo > 1) ? [lo, hi] : null;
  }

  // Divisões sem MDF ainda delimitam a inserção, inclusive quando são coplanares.
  function interfereComDivisao(a, b) {
    if (![a, b].some(p => p.tipo === 'divisaoH' || p.tipo === 'divisaoV')) return false;
    return ['x', 'y', 'z'].every(e => {
      const [a0, a1] = [a[e + '0'], a[e + '1']], [b0, b1] = [b[e + '0'], b[e + '1']];
      return (a0 < b1 && b0 < a1) || (a0 === a1 && a0 === b0 && b0 === b1);
    });
  }

  const { sobreposicaoNova, textoSobreposicaoEncaixe } = Encaixes;

  function estadoParaValidar(movel) {
    const { blocos, erros, volumesPermitidos } = resolverComEncaixes(movel);
    return { blocos, volumesPermitidos, comErro: new Map(erros.map(e => [e.id, e.erro])) };
  }

  function problemaNovo(antes, depois, editada) {
    const { blocos, erros, volumesPermitidos } = resolverComEncaixes(depois);
    const e = erros.find(x => antes.comErro.get(x.id) !== x.erro);
    if (e) return { id: e.id, texto: /sem medida/.test(e.erro) ? 'ficaria sem medida' : 'ficaria fora do móvel' };
    const nova = sobreposicaoNova(antes.blocos, blocos, antes.volumesPermitidos, volumesPermitidos);
    if (!nova) return null;
    const { a, b } = nova;
    // Mantém a peça de medida fixa ou a editada em primeiro lugar na mensagem.
    const fixa = id => {
      const p = pecaDe(depois, id);
      return p?.fim?.mm !== undefined || p?.fim2?.mm !== undefined;
    };
    const inverter = fixa(a) !== fixa(b) ? fixa(b) : b === editada;
    return { id: inverter ? b : a, texto: `ficaria sobre a peça nº ${inverter ? a : b}`, sobreposicao: true };
  }

  function ajustarAoContorno(movel, fixas, aoFalharEncaixe) {
    return ajustarContorno(movel, estadoParaValidar(movel), fixas, aoFalharEncaixe);
  }

  // A caixa se ajusta à casca. Valida o resultado em relação à entrada da operação.
  function ajustarContorno(movel, antes, fixas, aoFalharEncaixe, editada) {
    const m = copia(movel);
    for (const eixo of ['x', 'y']) {
      for (let passada = 0; passada < 3; passada++) {
        const c = contornoDaCasca(m, eixo);
        if (!c) break;
        const caixa = caixaDe(m);
        const d0 = Math.round(caixa[eixo + '0'] - c[0]), d1 = Math.round(c[1] - caixa[eixo + '1']);
        if (!d0 && !d1) break;
        if (d1) crescerNaFace(m, eixo, 'fim', d1, fixas);
        if (d0) crescerNaFace(m, eixo, 'inicio', d0, fixas);
      }
    }
    const casca = m.pecas.filter(p => CASCA.includes(p.tipo));
    if (casca.length && !LADOS_TAMPONADO.some(l => m.tamponado[l].ligado)) {
      const fundos = m.pecas.filter(p => p.tipo === 'fundo'), fundo = fundos[0];
      const folgaDoFundo = Math.min(...fundos.map(p => m.profundidade - p.pos.mm - p.espessura));
      // Se o fundo acompanha a frente, as chapas internas se deslocam inteiras e mantêm o recuo e a profundidade.
      const paradas = m.pecas.filter(p => p.tipo !== 'fundo' && !(fundo && fundo.pos.de === 'fim' && INTERNAS.includes(p.tipo)));
      const r = Math.min(folgaDoFundo, ...paradas.map(p => p.recuoFrente));
      if (r > 0) {
        m.profundidade -= r;
        for (const p of paradas) p.recuoFrente -= r;
      }
    }
    const campos = ['altura', 'largura', 'profundidade'];
    if (campos.some(c => m[c] > MEDIDA_MAX)) return falha(`O móvel passaria de ${MEDIDA_MAX} mm.`);
    const cx = caixaDe(m);
    if (campos.some(c => !(m[c] >= 1)) || !(cx.x1 > cx.x0 && cx.y1 > cx.y0 && cx.z1 > cx.z0)) return falha('O móvel ficaria pequeno demais para as peças.');
    const erro = erroDosEncaixes(m);
    if (erro) {
      aoFalharEncaixe?.(erro);
      return falha(erro);
    }
    const final = retirarEncaixesAusentes(m);
    const novo = problemaNovo(antes, final, editada);
    if (novo) {
      const prefixo = novo.sobreposicao && editada !== undefined ? 'A peça' : 'O móvel não se ajusta ao contorno: a peça';
      return falha(`${prefixo} nº ${novo.id} ${novo.texto}.`);
    }
    const mudou = campos.filter(c => m[c] !== movel[c]).map(c => ({ campo: c, de: movel[c], para: m[c] }));
    return { ok: true, movel: final, mudou };
  }

  function textoDoAjuste(mudou) {
    if (!mudou || !mudou.length) return '';
    return 'Medidas ajustadas ao contorno das peças: ' + mudou.map(x => `${x.de} → ${x.para} de ${x.campo}`).join(', ');
  }

  // prende um lado do vão de uma frente a outra peça; vale para a pilha toda quando o lado é externo a ela
  function prender(movel, frenteId, lado, ref) {
    const m = copia(movel), f = m.frentes.find(q => q.id === frenteId);
    if (!f || !LADOS.includes(lado)) return m;
    if (ref !== 'caixa') { const p = pecaDe(m, ref); if (!p || eixoDe(p.tipo) !== eixoDoLado(lado)) return m; }
    const pilha = m.frentes.filter(q => chaveVao(q.vao) === chaveVao(f.vao)).sort((a, b) => a.ordem - b.ordem);
    if (eixoPilha(f.tipo) === eixoDoLado(lado) && pilha[ladoBaixo(lado) ? 0 : pilha.length - 1] !== f) return m;
    pilha.forEach(q => { q.vao[lado] = ref; });
    return m;
  }

  // o limite seguinte ao da peça apagada, olhando para o mesmo lado, na altura (ou largura) do ponto dado
  function proximoLimite(movel, blocos, apagada, lado, ponto, soDivisoras) {
    const eixo = eixoDoLado(lado), outro = eixo === 'x' ? 'y' : 'x', baixo = ladoBaixo(lado);
    const alvo = blocoLogico(blocos, apagada);
    if (!alvo) return 'caixa';
    let melhor = null;
    for (const b of blocos) {
      const p = pecaDe(movel, b.id);
      if (!p || p.id === apagada || eixoDe(p.tipo) !== eixo || (soDivisoras && !p.divideFrente)) continue;
      if (ponto < b[outro + '0'] || ponto > b[outro + '1']) continue;
      if (baixo ? b[eixo + '1'] > alvo[eixo + '0'] : b[eixo + '0'] < alvo[eixo + '1']) continue;
      if (!melhor || (baixo ? b[eixo + '1'] > melhor[eixo + '1'] : b[eixo + '0'] < melhor[eixo + '0'])) melhor = b;
    }
    return melhor ? melhor.id : 'caixa';
  }

  function apagar(movel, id) {
    const m = copia(movel);
    if (m.frentes.some(f => f.id === id)) { m.frentes = m.frentes.filter(f => f.id !== id); return m; }
    const apagada = pecaDe(movel, id);
    if (!apagada) return m;
    const { blocos, caixa } = resolver(movel), eixo = eixoDe(apagada.tipo);
    const face = (vao, lado) => {
      const e = eixoDoLado(lado), b = blocoLogico(blocos, vao[lado]);
      return b ? b[e + (ladoBaixo(lado) ? '1' : '0')] : caixa[e + (ladoBaixo(lado) ? '0' : '1')];
    };
    const centros = new Map(m.frentes.map(f => [f.id, { x: (face(f.vao, 'esq') + face(f.vao, 'dir')) / 2, y: (face(f.vao, 'baixo') + face(f.vao, 'cima')) / 2 }]));
    for (const f of m.frentes) {
      const c = centros.get(f.id);
      for (const lado of LADOS) if (f.vao[lado] === id) f.vao[lado] = proximoLimite(movel, blocos, id, lado, eixoDoLado(lado) === 'x' ? c.y : c.x, true);
    }
    for (const p of m.pecas) {
      const proprio = blocoLogico(blocos, p.id);
      for (const [chave, baixo] of [['ini', true], ['fim', false], ['ini2', true], ['fim2', false]]) {
        if (!p[chave] || p[chave].ref !== id) continue;
        const lado = eixo === 'x' ? (baixo ? 'esq' : 'dir') : (baixo ? 'baixo' : 'cima');
        const ponto = proprio ? centro(proprio, eixo === 'x' ? 'y' : 'x') : 0;
        p[chave] = refDe(proximoLimite(movel, blocos, id, lado, ponto, false));
      }
    }
    // pilhas que se juntaram mantêm a ordem em que estavam na tela
    m.frentes.slice().sort((a, b) => {
      const e = eixoPilha(a.tipo);
      return centros.get(a.id)[e] - centros.get(b.id)[e] || a.ordem - b.ordem;
    }).forEach((f, i) => { f.ordem = i + 1; });
    m.pecas = m.pecas.filter(p => p.id !== id);
    const ajuste = ajustarEdicao(movel, m);
    return ajuste.ok ? ajuste.movel : { ...copia(movel), erro: ajuste.erro };
  }

  // Decide apenas para a porta que acaba de chegar ao vão.
  function ajustarDobradica(movel, frente, resolvido, alcancaDireita = true) {
    if (frente.tipo !== 'porta') return undefined;
    resolvido = resolvido || resolver(movel);
    const pilha = movel.frentes.filter(f => chaveVao(f.vao) === chaveVao(frente.vao)).sort((a, b) => a.ordem - b.ordem);
    const apoio = lado => {
      const p = pecaDe(movel, frente.vao[lado]);
      if (!p || !p.espessura || !['lateral', 'divisoria'].includes(p.tipo)) return false;
      const baixo = blocoLogico(resolvido.blocos, frente.vao.baixo);
      const cima = blocoLogico(resolvido.blocos, frente.vao.cima);
      const y0 = baixo ? baixo.y1 : resolvido.caixa.y0, y1 = cima ? cima.y0 : resolvido.caixa.y1;
      return resolvido.blocos.some(b => b.id === p.id && b.y0 < y1 && y0 < b.y1);
    };
    const esq = apoio('esq'), dir = apoio('dir');
    const atual = frente.dobradica === 'direita' ? 'direita' : 'esquerda';
    const esquerda = esq && pilha[0] === frente;
    const direita = dir && alcancaDireita && pilha[pilha.length - 1] === frente;
    const lado = esquerda === direita ? atual : esquerda ? 'esquerda' : 'direita';
    if (lado === atual) return undefined;
    frente.dobradica = lado;
    if (frente.bordas) {
      [frente.bordas.esq, frente.bordas.dir] = [frente.bordas.dir, frente.bordas.esq];
    }
    return `Dobradiça movida para a ${lado}, onde há apoio.`;
  }

  function duplicar(movel, id) {
    const m = copia(movel), f = m.frentes.find(q => q.id === id), p = pecaDe(m, id);
    if (!f && !p) return { movel: m, id: null };
    const novoId = m.proximoId++;
    if (f) m.frentes.push({ ...copia(f), id: novoId, ordem: novoId, fixo: null });
    else {
      const c = { ...copia(p), id: novoId };
      m.pecas.push(c);
      if (c.tipo !== 'fundo') { const [s] = faixaDe(caixaDe(m), p); porPosicao(m, c, s + 100); }
    }
    const ajuste = ajustarEdicao(movel, m, novoId);
    if (!ajuste.ok) return { movel, erro: ajuste.erro };
    const aviso = f && ajustarDobradica(ajuste.movel, ajuste.movel.frentes.find(q => q.id === novoId));
    return { movel: ajuste.movel, id: novoId, ...(aviso && { aviso }) };
  }

  function historico(inicial) {
    const passados = [];
    let atual = inicial;
    return {
      atual: () => atual,
      aplicar(movel) { passados.push(atual); if (passados.length > 50) passados.shift(); atual = movel; return atual; },
      desfazer() { if (passados.length) atual = passados.pop(); return atual; },
      podeDesfazer: () => passados.length > 0
    };
  }

  // nomes dados pela pessoa: movel.nomes = { id: nome } (peça, frente, 'rodape' ou 'tamp-<lado>'). Sem nome próprio vale
  // o automático; o campo só existe quando há algum. A cópia de uma peça nasce com o automático (o id é outro).
  // Nenhum nome se repete no móvel (sem ligar para maiúsculas e espaços sobrando): o que chega depois ganha um número.
  const NOME_MAX = 40;
  const NOME_PECA = { lateral: 'Lateral', tampo: 'Tampo', base: 'Base', prateleira: 'Prateleira', divisoria: 'Divisória', fundo: 'Fundo', rodape: 'Rodapé',
    divisaoH: 'Divisão de frentes (deitada)', divisaoV: 'Divisão de frentes (em pé)', porta: 'Porta', gaveta: 'Gaveta', basculante: 'Basculante' };
  const NOME_FRENTE = { porta: 'Porta de giro', gaveta: 'Frente de gaveta', basculante: 'Porta basculante' };
  const NOME_LADO = { cima: 'Em cima', baixo: 'Embaixo', esquerdo: 'À esquerda', direito: 'À direita' };
  const nomeDoLado = lado => `Tamponamento ${NOME_LADO[lado].toLowerCase()}`;
  // como o tamponamento aparece onde falta espaço (guia Encaixes)
  const NOME_CURTO = { 'tamp-esquerdo': 'Tamponamento esq.', 'tamp-direito': 'Tamponamento dir.',
    'tamp-cima': 'Tamponamento cima', 'tamp-baixo': 'Tamponamento baixo' };
  const textoDoNome = v => typeof v === 'string'
    ? Array.from(v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, NOME_MAX).join('').trim() : '';
  const nomeProprio = (movel, id) => movel.nomes && Object.prototype.hasOwnProperty.call(movel.nomes, id) ? textoDoNome(movel.nomes[id]) : '';
  const chaveDoNome = nome => nome.normalize('NFC').toLocaleLowerCase('pt-BR');
  // primeiro "base N" livre; "Porta 1" repetido continua a sequência de "Porta" (o número de "nº 7" faz parte do nome)
  function comNumero(nome, ocupados) {
    const final = /^(.*\S) \d+$/.exec(nome);
    const base = Array.from(final && !/nº$/i.test(final[1]) ? final[1] : nome);
    for (let n = 1; ; n++) {
      const numero = ' ' + n;
      const tentativa = base.slice(0, NOME_MAX - numero.length).join('').trim() + numero;
      if (!ocupados.has(chaveDoNome(tentativa))) return tentativa;
    }
  }
  function textoAutomatico(movel, id) {
    if (id === 'rodape') return 'Rodapé';
    if (typeof id === 'string') return nomeDoLado(id.slice(5));
    const p = movel.pecas.find(q => q.id === id);
    if (p) return `${NOME_PECA[p.tipo]} nº ${id}`;
    const f = movel.frentes.find(q => q.id === id);
    return f ? `${NOME_FRENTE[f.tipo]} nº ${id}` : '';
  }
  // o automático nunca repete um nome dado a outra peça: aí ele é que ganha o número
  function semRepetir(movel, id, automatico) {
    const dados = new Set(Object.entries(limparNomes(movel)).filter(([k]) => k !== String(id)).map(([, v]) => chaveDoNome(v)));
    return dados.has(chaveDoNome(automatico)) ? comNumero(automatico, dados) : automatico;
  }
  const nomeAutomatico = (movel, id) => semRepetir(movel, id, textoAutomatico(movel, id));
  const nomeCurto = (movel, id) => nomeProprio(movel, id) || (NOME_CURTO[id] ? semRepetir(movel, id, NOME_CURTO[id]) : nomeAutomatico(movel, id));
  // tudo o que as outras peças mostram como nome, dado ou automático
  function nomesDasOutras(movel, id, dados) {
    const ids = [...movel.pecas, ...movel.frentes].map(p => p.id);
    if (movel.rodape) ids.push('rodape');
    for (const lado of Object.keys(NOME_LADO)) if (movel.tamponado[lado] && movel.tamponado[lado].ligado) ids.push('tamp-' + lado);
    const nomes = Object.entries(dados).filter(([k]) => k !== String(id)).map(([, v]) => v);
    for (const outro of ids) {
      if (String(outro) === String(id) || dados[outro]) continue;
      nomes.push(textoAutomatico(movel, outro));
      if (NOME_CURTO[outro]) nomes.push(NOME_CURTO[outro]);
    }
    return new Set(nomes.map(chaveDoNome));
  }
  function renomear(movel, id, texto) {
    const m = copia(movel), nomes = limparNomes(m);
    let nome = textoDoNome(texto), aviso = '';
    delete nomes[id];
    if (nome) {
      const ocupados = nomesDasOutras(m, id, nomes);
      if (ocupados.has(chaveDoNome(nome))) {
        nome = comNumero(nome, ocupados);
        aviso = `Já havia uma peça com esse nome: ficou “${nome}”.`;
      }
      nomes[id] = nome;
    }
    if (Object.keys(nomes).length) m.nomes = nomes;
    else delete m.nomes;
    return { ok: true, movel: m, ...(aviso && { aviso }) };
  }
  // só os nomes de quem existe no móvel, já limpos e sem repetição (móvel antigo: o de menor número mantém o nome)
  function limparNomes(movel) {
    if (!objeto(movel.nomes) || Array.isArray(movel.nomes)) return {};
    const existentes = new Set([...movel.pecas, ...movel.frentes].map(p => String(p.id)));
    const limpos = Object.entries(movel.nomes)
      .filter(([id]) => existentes.has(id) || (id === 'rodape' && movel.rodape) || /^tamp-(esquerdo|direito|cima|baixo)$/.test(id))
      .map(([id, v]) => [id, textoDoNome(v)]).filter(([, v]) => v);
    const ordem = [...limpos].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
    const usados = new Set(), repetidos = [], finais = new Map();
    // primeiro quem já é único, para o número novo não tomar o nome de ninguém
    for (const [id, v] of ordem) {
      if (usados.has(chaveDoNome(v))) repetidos.push([id, v]);
      else { usados.add(chaveDoNome(v)); finais.set(id, v); }
    }
    for (const [id, v] of repetidos) {
      const nome = comNumero(v, usados);
      usados.add(chaveDoNome(nome));
      finais.set(id, nome);
    }
    return Object.fromEntries(limpos.map(([id]) => [id, finais.get(id)]));
  }
  function comNomesLimpos(movel) {
    if (!objeto(movel) || movel.nomes === undefined) return movel;
    const { nomes: antigos, ...resto } = movel, nomes = limparNomes(movel);
    return Object.keys(nomes).length ? { ...resto, nomes } : resto;
  }

  const DOBRADICAS_MAX = 10;
  const qtdDobradicasValida = v => Number.isInteger(v) && v >= 2 && v <= DOBRADICAS_MAX;
  const ferragemPadrao = (m, tipo) => tipo === 'gaveta' ? m.ferragemGaveta : (tipo === 'basculante' && m.ferragemBasculante) || m.ferragem;
  const textoTamanho = ({ altura, largura, profundidade }) =>
    `H= ${altura} x L= ${largura}${profundidade == null ? '' : ` x P= ${profundidade}`} mm`;

  const serializar = (movel, feitos) => JSON.stringify({ versao: 1, movel: comNomesLimpos(comEncaixesLimpos(movel)), feitos: feitos || [] });
  const objeto = o => !!o && typeof o === 'object';
  const numeroOk = v => Number.isFinite(v);
  const refOk = v => v === 'caixa' || Number.isInteger(v);
  const limiteOk = l => objeto(l) && (l.mm === undefined ? refOk(l.ref) : numeroOk(l.mm));
  const ferragemOk = f => objeto(f) && Object.prototype.hasOwnProperty.call(FERRAGENS, f.tipo) && (f.t === undefined || numeroOk(f.t));
  const talvez = (v, ok) => v === null || v === undefined || ok(v);
  const pecaOk = p => objeto(p) && TIPOS.includes(p.tipo) && Number.isInteger(p.id) && numeroOk(p.espessura) && numeroOk(p.recuoFrente) &&
    (p.recuoTras === undefined || (Number.isInteger(p.recuoTras) && p.recuoTras >= 0)) &&
    objeto(p.pos) && numeroOk(p.pos.mm) && limiteOk(p.ini) && limiteOk(p.fim) && (p.tipo !== 'fundo' || (limiteOk(p.ini2) && limiteOk(p.fim2)));
  const frenteOk = f => objeto(f) && ['porta', 'gaveta', 'basculante'].includes(f.tipo) && Number.isInteger(f.id) && numeroOk(f.ordem) &&
    talvez(f.fixo, v => Number.isInteger(v) && v > 0 && v <= MEDIDA_MAX) && talvez(f.ferragem, ferragemOk) &&
    (f.qtdDobradicas === undefined || (f.tipo !== 'gaveta' && qtdDobradicasValida(f.qtdDobradicas))) &&
    objeto(f.vao) && LADOS.every(l => refOk(f.vao[l])) && objeto(f.bordas) && LADOS.every(l => talvez(f.bordas[l], ferragemOk));
  const bloqueioOk = i => (Number.isInteger(i) && i > 0) || (typeof i === 'string' && /^(rodape|tamp-(esquerdo|direito|cima|baixo))$/.test(i));
  const idEncaixeOk = id => /^[1-9]\d*$/.test(id) ? Number.isSafeInteger(Number(id)) : bloqueioOk(id);
  function limparEncaixes(movel) {
    if (!Array.isArray(movel.encaixes) || !movel.encaixes.length) return [];
    const base = resolverBase(movel).blocos;
    const ids = new Set(base.map(b => String(b.id)));
    const porChave = new Map();
    const limiteRegistros = 400;
    const limitePorChave = 3;
    for (const registro of movel.encaixes.slice(-limiteRegistros)) {
      if (!objeto(registro)) continue;
      const { chave, tipo, folga, canal } = registro;
      if (typeof chave !== 'string' || !['a', 'b', '45', 'canal', 'sobreposto'].includes(tipo) ||
          !Number.isInteger(folga) || folga < 0 || folga > 50 || (tipo === '45' && folga !== 0) ||
          !Number.isSafeInteger(canal) || canal < 1) continue;
      const [a, b, eixo, extra] = chave.split('|');
      if (extra !== undefined || !['x', 'y', 'z'].includes(eixo) || a >= b ||
          !idEncaixeOk(a) || !idEncaixeOk(b) || !ids.has(a) || !ids.has(b)) continue;
      if (!porChave.has(chave)) porChave.set(chave, []);
      const candidatos = porChave.get(chave);
      candidatos.push({ chave, tipo, folga, canal });
      if (candidatos.length > limitePorChave) candidatos.shift();
    }

    const aceitos = [];
    const chavesAceitas = new Set();
    // Cada passagem que progride aceita pelo menos uma chave pendente.
    while (chavesAceitas.size < porChave.size) {
      const antes = aceitos.length;
      for (const [chave, candidatos] of porChave) {
        if (chavesAceitas.has(chave)) continue;
        for (let i = candidatos.length - 1; i >= 0; i--) {
          const candidato = candidatos[i];
          const tentativa = [...aceitos, candidato];
          const resultado = Encaixes.resolverEncontros({ ...movel, encaixes: tentativa }, base);
          if (resultado.erro) continue;
          const aplicados = new Map([...resultado.contatos, ...resultado.cantos]
            .map(({ encontro }) => [encontro.chave, encontro]));
          if (!tentativa.every(({ chave, tipo, folga }) => {
            const encontro = aplicados.get(chave);
            return encontro?.tiposPossiveis.includes(tipo) && (tipo !== encontro.padrao || folga !== 0);
          })) continue;
          aceitos.push(candidato);
          chavesAceitas.add(chave);
          break;
        }
      }
      if (aceitos.length === antes) break;
    }
    const vencedores = new Map(aceitos.map(registro => [registro.chave, registro]));
    return [...porChave.keys()].filter(chave => vencedores.has(chave)).map(chave => vencedores.get(chave));
  }

  function comEncaixesLimpos(movel) {
    if (!objeto(movel) || movel.encaixes === undefined) return movel;
    if (Array.isArray(movel.encaixes)) return { ...movel, encaixes: limparEncaixes(movel) };
    const { encaixes: descartados, ...limpo } = movel;
    return limpo;
  }

  function movelValido(m) {
    return objeto(m) && m.versao === 1 && [m.altura, m.largura, m.profundidade].every(v => Number.isInteger(v) && v > 0 && v <= MEDIDA_MAX) &&
      objeto(m.tamponado) && numeroOk(m.tamponado.recuo) && LADOS_TAMPONADO.every(l => objeto(m.tamponado[l]) && numeroOk(m.tamponado[l].espessura)) &&
      ferragemOk(m.ferragem) && ferragemOk(m.ferragemGaveta) && talvez(m.ferragemBasculante, ferragemOk) && numeroOk(m.folgaEntre) && numeroOk(m.folgaEmbutida) &&
      talvez(m.rodape, r => objeto(r) && numeroOk(r.altura) && numeroOk(r.recuo)) &&
      talvez(m.bloqueadas, l => Array.isArray(l) && l.every(bloqueioOk)) &&
      Number.isInteger(m.proximoId) && Array.isArray(m.pecas) && Array.isArray(m.frentes) && m.pecas.every(pecaOk) && m.frentes.every(frenteOk);
  }
  function restaurar(texto) {
    try {
      const d = JSON.parse(texto);
      if (!objeto(d) || d.versao !== 1 || !movelValido(d.movel)) return null;
      const movel = comNomesLimpos(comEncaixesLimpos(d.movel));
      resolver(movel);
      return { movel, feitos: Array.isArray(d.feitos) ? d.feitos : [] };
    } catch { return null; }
  }

  return {
    DOBRADICAS_MAX, ferragemPadrao, textoTamanho, ESPESSURAS, FERRAGENS, MEDIDA_MAX, VERTICAIS, HORIZONTAIS, LADOS, eixoDe, eixoPilha, chaveVao, inteiro, caixaDe, faixaDe, peca, novo, resolver, junta, encaixar, encontros, retirarEncaixesAusentes,
    vaoEm, ima, inserir, mover, eixosDoMover, prateleirasDoLado, copiarArrastando, bloqueada, bloquear, desbloquearTudo, folgas, afastar, editar, infoFace, puxarFace, limitesDosBlocos, blocoLogico, redimensionar, ajustarAoContorno, textoDoAjuste, prender, apagar, duplicar, ajustarDobradica, historico, limparEncaixes, NOME_MAX, NOME_PECA, NOME_FRENTE, NOME_LADO, nomeDoLado, nomeProprio, nomeAutomatico, nomeCurto, renomear, limparNomes, serializar, restaurar
  };
});
