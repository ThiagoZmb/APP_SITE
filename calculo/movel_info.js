// ==========================================================================
// Montador de móveis (PURO, navegador e Node): o que o painel informa sobre a peça escolhida e sobre o móvel.
// Medidas em mm, áreas em m², fita em m. Áreas, volume e fita são ESTIMATIVAS pelo desenho (sem perda de corte,
// sem caixa de gaveta). Nada de dinheiro nem de massa.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./movel.js') : raiz.Movel, noNode ? require('./movel_frentes.js') : raiz.MovelFrentes);
  if (noNode) module.exports = lib;
  else raiz.MovelInfo = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes) {
  'use strict';

  const NOME_PECA = { lateral: 'Lateral', tampo: 'Tampo', base: 'Base', prateleira: 'Prateleira', divisoria: 'Divisória', fundo: 'Fundo', rodape: 'Rodapé',
    divisaoH: 'Divisão de frentes (deitada)', divisaoV: 'Divisão de frentes (em pé)', porta: 'Porta', gaveta: 'Gaveta', basculante: 'Basculante' };
  const NOME_LADO = { cima: 'Em cima', baixo: 'Embaixo', esquerdo: 'À esquerda', direito: 'À direita' };
  const NOME_PONTA = { x0: 'à esquerda', x1: 'à direita', y0: 'embaixo', y1: 'em cima', z0: 'no fundo', z1: 'na frente' };
  const BORDAS = [['cima', 'Cima'], ['baixo', 'Baixo'], ['esq', 'Esquerda'], ['dir', 'Direita']];
  const nomeDoLado = lado => `Tamponamento ${NOME_LADO[lado].toLowerCase()}`;

  const br = (v, casas) => v.toFixed(casas).replace('.', ',');
  const m2 = v => `${br(v, 3)} m²`;
  const m3 = v => `${br(v, 4)} m³`;
  const metros = v => `${br(v, 2)} m`;

  // eixo em que está a espessura da chapa: dele saem a face maior e a borda que aparece na frente
  const eixoDoBloco = b => b.tipo === 'tamponamento' ? (b.id === 'tamp-cima' || b.id === 'tamp-baixo' ? 'y' : 'x') : Movel.eixoDe(b.tipo);

  function chapa(b, espessura) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
    if (!espessura) return { areaChapa: null, volume: null, perimetro: null, fita: null };
    const eixo = eixoDoBloco(b), [a, c] = eixo === 'x' ? [h, d] : eixo === 'y' ? [w, d] : [h, w];
    return { areaChapa: a * c / 1e6, volume: w * h * d / 1e9, perimetro: 2 * (a + c) / 1000, fita: eixo === 'z' ? null : (eixo === 'x' ? h : w) / 1000 };
  }

  function espessuraDe(movel, id) {
    if (typeof id === 'string') return id.startsWith('tamp-') ? movel.tamponado[id.slice(5)].espessura : null;
    const p = movel.pecas.find(q => q.id === id);
    return p && p.espessura ? p.espessura : null;
  }

  // o nome que a pessoa deu ou, sem ele, o automático
  const nomeDe = (movel, id) => Movel.nomeProprio(movel, id) || nomeAutomatico(movel, id);

  function nomeAutomatico(movel, id) {
    if (id === 'rodape') return 'Rodapé';
    if (typeof id === 'string') return nomeDoLado(id.slice(5));
    const p = movel.pecas.find(q => q.id === id);
    if (p) return `${NOME_PECA[p.tipo]} nº ${id}`;
    const f = movel.frentes.find(q => q.id === id);
    return f ? `${Frentes.NOMES[f.tipo]} nº ${id}` : '';
  }

  function coberturaDaBorda(movel, medida, vf, lado, juntoDeOutra) {
    if (juntoDeOutra) return `junto de outra frente (folga ${movel.folgaEntre} mm)`;
    const passa = lado === 'esq' ? vf.esq.mm - medida.x0 : lado === 'dir' ? medida.x1 - vf.dir.mm : lado === 'baixo' ? vf.baixo.mm - medida.y0 : medida.y1 - vf.cima.mm;
    const mm = Math.round(passa);
    return mm >= 0 ? `cobre ${mm} mm` : `folga de ${-mm} mm até o vão`;
  }

  function frente(movel, f) {
    const medida = Frentes.medir(movel).find(q => q.id === f.id);
    const fe = f.ferragem || (f.tipo === 'gaveta' ? movel.ferragemGaveta : movel.ferragem);
    const base = { tipo: 'frente', frente: f.tipo, id: f.id, nome: nomeDe(movel, f.id), grupo: 'Portas', espessura: null, dobradica: f.tipo === 'porta' ? f.dobradica : null,
      ferragem: (Movel.FERRAGENS[fe.tipo] || Movel.FERRAGENS.reta).rotulo, folgaEntre: movel.folgaEntre, erro: medida.erro || null };
    if (medida.erro) return { ...base, altura: null, largura: null, areaFrente: null, perimetro: null, limites: null, bordas: [] };
    const vf = Frentes.faces(movel, Movel.resolver(movel), f.vao);
    const pilha = Frentes.pilhas(movel).find(p => p.some(q => q.id === f.id)), i = pilha.findIndex(q => q.id === f.id);
    const eixo = Movel.eixoPilha(f.tipo);
    const junto = lado => {
      if ((lado === 'esq' || lado === 'dir' ? 'x' : 'y') !== eixo) return false;
      return lado === 'esq' || lado === 'baixo' ? i > 0 : i < pilha.length - 1;
    };
    return { ...base, altura: medida.altura, largura: medida.largura, areaFrente: medida.altura * medida.largura / 1e6, perimetro: 2 * (medida.altura + medida.largura) / 1000,
      limites: { esquerda: medida.x0, direita: movel.largura - medida.x1, piso: medida.y0, topo: movel.altura - medida.y1 },
      bordas: BORDAS.map(([lado, rotulo]) => ({ lado: rotulo, texto: coberturaDaBorda(movel, medida, vf, lado, junto(lado)) })) };
  }

  // tudo sobre o que está escolhido (peça, tamponamento 'tamp-<lado>', 'rodape' ou frente); null = não existe
  function peca(movel, id) {
    const f = movel.frentes.find(q => q.id === id);
    if (f) return frente(movel, f);
    const r = Movel.resolver(movel), blocos = r.blocos.filter(q => q.id === id), b = Movel.limitesDosBlocos(blocos);
    const p = movel.pecas.find(q => q.id === id), erro = r.erros.find(e => e.id === id);
    if (!b) return p ? { tipo: 'peca', id, nome: nomeDe(movel, id), erro: erro ? erro.erro : null, altura: null, largura: null, profundidade: null, espessura: espessuraDe(movel, id), limites: null, areaFrente: null, areaChapa: null, volume: null, perimetro: null, fita: null } : null;
    const espessura = espessuraDe(movel, id), w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
    const materiais = chapa(blocos[0], espessura);
    let areaFrente = espessura ? (blocos[0].x1 - blocos[0].x0) * (blocos[0].y1 - blocos[0].y0) / 1e6 : null;
    if (espessura) {
      for (const parte of blocos.slice(1)) {
        const medidas = chapa(parte, espessura);
        for (const campo of Object.keys(materiais)) {
          if (medidas[campo] !== null) materiais[campo] += medidas[campo];
        }
        areaFrente += (parte.x1 - parte.x0) * (parte.y1 - parte.y0) / 1e6;
      }
    }
    const cortes = blocos.flatMap(q => Object.entries(q.cortes || {}).map(([ponta, angulo]) => `Corte ${angulo}° ${NOME_PONTA[ponta]}`));
    return { tipo: p ? 'peca' : blocos[0].tipo, id, nome: nomeDe(movel, id), erro: null, altura: h, largura: w, profundidade: d, espessura,
      ...(cortes.length > 0 && { cortes }),
      ...(blocos.length > 1 && { partes: blocos.map(q => ({
        altura: q.y1 - q.y0, largura: q.x1 - q.x0, profundidade: q.z1 - q.z0
      })) }),
      limites: { esquerda: b.x0, direita: movel.largura - b.x1, piso: b.y0, topo: movel.altura - b.y1, frente: movel.profundidade - b.z1, fundo: b.z0 },
      areaFrente, ...materiais };
  }

  function resumo(movel) {
    const contagem = new Map(), mdf = new Map();
    let fita = 0;
    const contar = nome => contagem.set(nome, (contagem.get(nome) || 0) + 1);
    for (const b of Movel.resolver(movel).blocos) {
      if (b.tipo === 'tamponamento') contar('Tamponamento');
      else if (b.tipo === 'rodape') { contar('Rodapé'); continue; }
      else contar(NOME_PECA[b.tipo]);
      const e = espessuraDe(movel, b.id);
      if (!e) continue;
      const c = chapa(b, e);
      mdf.set(e, (mdf.get(e) || 0) + c.areaChapa);
      fita += c.fita || 0;
    }
    const medidas = Frentes.medir(movel), frentes = new Map();
    for (const m of medidas) frentes.set(Frentes.NOMES[m.tipo], (frentes.get(Frentes.NOMES[m.tipo]) || 0) + 1);
    return { altura: movel.altura, largura: movel.largura, profundidade: movel.profundidade, rodape: movel.rodape ? movel.rodape.altura : null,
      pecas: [...contagem], mdf: [...mdf].sort((a, b) => a[0] - b[0]).map(([espessura, area]) => ({ espessura, area })), fita,
      frentes: [...frentes], portas: medidas.filter(m => m.tipo !== 'gaveta').length, comErro: medidas.filter(m => m.erro).length };
  }

  // mensagens das contas citam "peça nº N": troca pelo nome dado à peça, quando há um
  function comNomes(movel, texto) {
    const citar = (id, senao) => { const nome = Movel.nomeProprio(movel, id); return nome ? `“${nome}”` : senao; };
    return String(texto)
      .replace(/(peças) nº (\d+) e nº (\d+)/gi, (t, p, a, b) => `${p} ${citar(a, 'nº ' + a)} e ${citar(b, 'nº ' + b)}`)
      .replace(/(peça) nº (\d+)/gi, (t, p, id) => `${p} ${citar(id, 'nº ' + id)}`);
  }

  // linha do rodapé da tela (altura antes da largura)
  function status(movel, id) {
    const i = id === null || id === undefined ? null : peca(movel, id);
    if (!i) return `Nada selecionado · móvel A ${movel.altura} × L ${movel.largura} × P ${movel.profundidade}`;
    const medidas = i.altura === null ? 'sem medida' : i.tipo === 'frente' ? `${i.altura} × ${i.largura}` : `${i.altura} × ${i.largura} × ${i.profundidade}`;
    return `Selecionado: ${i.nome} (${medidas})`;
  }

  return { NOME_PECA, NOME_LADO, nomeDoLado, nomeDe, nomeAutomatico, comNomes, peca, resumo, status, m2, m3, metros };
});
