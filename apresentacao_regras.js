// ==========================================================================
// Apresentação 3D: REGRAS PURAS (sem DOM). Cenários por frente, raias (trilhos), aberturas possíveis,
// movimento das folhas de correr e aparência do revestimento. x = borda esquerda da folha em mm (0 = lado
// esquerdo do vão, olhando de frente). Raia 0 = a de trás.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ApresentacaoRegras = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const semAcento = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // ids dos ambientes de apresentacao_ambientes.js
  const DIVISORIAS_CORRER = ['varanda-sala', 'cozinha-servico', 'cozinha-sala'].flatMap(p => [`${p}:gesso`, `${p}:portal`]);
  function cenarios(frente, pares) {
    if (frente === 'Porta de Correr') return ['armario', ...DIVISORIAS_CORRER, 'vao'];
    if (frente === 'Porta de giro' && !pares) return ['armario', 'divisoria', 'vao'];
    return ['armario'];
  }

  // trilho superior (classe/nome com "sup"; na falta, o primeiro que não seja "inf"); "Duplo" vale duas raias
  function raias(comSistema, trilhos) {
    const lista = comSistema && Array.isArray(trilhos) ? trilhos : [];
    const diz = (t, re) => re.test(semAcento(`${t.classe || ''} ${t.nome || ''}`));
    const sup = lista.find(t => diz(t, /sup(erior)?\b/)) || lista.find(t => !diz(t, /inf/));
    if (!sup) return 2;
    return Math.max(1, (Math.floor(Number(sup.qtd)) || 1) * (/duplo/.test(semAcento(sup.nome)) ? 2 : 1));
  }

  const ab = (id, rotulo) => ({ id, rotulo });
  function aberturas(n, r) {
    if (n <= 1) return [ab('fora-esq', 'Correr para a esquerda'), ab('fora-dir', 'Correr para a direita')];
    if (r < 2) return n === 2 ? [ab('afastar', 'Afastar para fora do vão')] : [];
    const lista = [ab('recolher-esq', 'Recolher à esquerda'), ab('recolher-dir', 'Recolher à direita')];
    if (n >= 4 && n % 2 === 0) lista.push(ab('centro', 'Do centro para os lados'));
    return lista;
  }

  // posições fechada e aberta de cada folha
  function planoCorrer(larguras, vao, r, abertura) {
    const n = larguras.length, qr = Math.max(1, r);
    const soma = larguras.reduce((a, w) => a + w, 0);
    const lado = qr === 1 && n > 1; // um trilho só: as folhas não se sobrepõem
    const ov = n > 1 && !lado ? Math.max(0, (soma - vao) / (n - 1)) : 0;
    let x = lado ? (vao - soma) / 2 : 0;
    const plano = larguras.map((w, i) => {
      const f = { largura: w, raia: i % qr, xFechada: x, xAberta: x };
      x += w - ov;
      return f;
    });
    // junta as folhas no lado: em cada raia a primeira encosta na borda do vão e a seguinte para na anterior
    const recolher = (indices, paraEsquerda) => {
      const parada = {};
      (paraEsquerda ? indices : indices.slice().reverse()).forEach(i => {
        const f = plano[i];
        const ant = parada[f.raia];
        const alvo = paraEsquerda ? (ant === undefined ? 0 : ant) : (ant === undefined ? vao : ant) - f.largura;
        f.xAberta = paraEsquerda ? Math.min(f.xFechada, alvo) : Math.max(f.xFechada, alvo);
        parada[f.raia] = paraEsquerda ? f.xAberta + f.largura : f.xAberta;
      });
    };
    // porta única menor que o vão: corre dentro do trilho, partindo do lado oposto ao escolhido
    const sobra = n === 1 ? vao - larguras[0] : 0;
    if (sobra > 1 && (abertura === 'fora-esq' || abertura === 'fora-dir')) {
      plano[0].xFechada = abertura === 'fora-dir' ? 0 : sobra;
      plano[0].xAberta = abertura === 'fora-dir' ? sobra : 0;
      return plano;
    }
    const todos = plano.map((_, i) => i);
    if (abertura === 'recolher-esq') recolher(todos, true);
    else if (abertura === 'recolher-dir') recolher(todos, false);
    else if (abertura === 'centro') { recolher(todos.slice(0, n / 2), true); recolher(todos.slice(n / 2), false); }
    else if (abertura === 'afastar') { plano[0].xAberta = -plano[0].largura; if (plano[1]) plano[1].xAberta = vao; }
    else if (abertura === 'fora-esq') plano[0].xAberta = -plano[0].largura;
    else if (abertura === 'fora-dir') plano[0].xAberta = vao;
    return plano;
  }

  // posição de cada folha para um progresso (0..1) por folha; na mesma raia nenhuma passa por dentro da vizinha
  function posicoesCorrer(plano, progressos) {
    const xs = plano.map((f, i) => {
      const t = Math.min(1, Math.max(0, Number(progressos && progressos[i]) || 0));
      return f.xFechada + (f.xAberta - f.xFechada) * t;
    });
    const ordem = plano.map((_, i) => i).sort((a, b) => plano[a].xFechada - plano[b].xFechada);
    const vizinha = (k, passo) => {
      for (let m = k + passo; m >= 0 && m < ordem.length; m += passo) if (plano[ordem[m]].raia === plano[ordem[k]].raia) return ordem[m];
      return -1;
    };
    for (let k = 0; k < ordem.length; k++) { // quem anda para a esquerda, em ordem crescente
      const i = ordem[k], v = vizinha(k, -1);
      if (plano[i].xAberta < plano[i].xFechada && v >= 0) xs[i] = Math.max(xs[i], Math.min(plano[i].xFechada, xs[v] + plano[v].largura));
    }
    for (let k = ordem.length - 1; k >= 0; k--) { // quem anda para a direita, em ordem decrescente
      const i = ordem[k], v = vizinha(k, 1);
      if (plano[i].xAberta > plano[i].xFechada && v >= 0) xs[i] = Math.min(xs[i], Math.max(plano[i].xFechada, xs[v] - plano[i].largura));
    }
    return xs;
  }

  // ----- aparência do revestimento (pelo nome; o tom vem da cor escolhida) -----
  const TONS = [
    ['off white', '#ece8dd'], ['branco', '#f2f2ef'], ['preto', '#1d1f21'], ['grafite', '#46494d'], ['cinza', '#8c9196'],
    ['bege', '#d9c9a8'], ['nude', '#d6b6a0'], ['champagne', '#cbb894'], ['marrom', '#6b4a35'], ['vermelho', '#a8322d'],
    ['rosa', '#d99aa5'], ['azul', '#2f5d8a'], ['verde', '#3f6e55'], ['amarelo', '#e0b83a']
  ];
  const tom = texto => { const t = TONS.find(([nome]) => semAcento(texto).includes(nome)); return t ? t[1] : ''; };
  const ap = (tipo, cor, opacidade, metal = 0, rugosidade = 0.4) => ({ tipo, cor, opacidade, metal, rugosidade });

  function aparencia(revestimento, cor) {
    const n = semAcento(revestimento);
    if (n.includes('espelho')) return ap('espelho', n.includes('bronze') ? '#b79c80' : n.includes('fume') ? '#8b9096' : '#c9d1d8', 1, 0.3, 0.15); // sem mapa de ambiente, metal alto fica preto
    if (n.includes('canelado')) return { ...ap('canelado', n.includes('fume') ? '#4a5055' : n.includes('bronze') ? '#8a6a48' : '#d3e2e6', 0.62, 0, 0.3), listras: true };
    if (n.includes('fume')) return ap('fume', '#3b3f44', 0.65, 0, 0.1);
    if (n.includes('bronze')) return ap('bronze', '#7a5634', 0.6, 0, 0.1);
    if (n.includes('mdf')) return ap('mdf', tom(cor) || tom(revestimento) || '#d8dbde', 1, 0, 0.8);
    const leitoso = n.includes('leitoso');
    if (leitoso || n.includes('branco') || n.includes('pintado')) return ap('pintado', tom(cor) || tom(revestimento) || (leitoso ? '#f2f2ef' : '#d8dbde'), 0.95, 0, 0.2);
    return ap('incolor', '#5fc9e8', 0.5, 0, 0.1);
  }

  return { cenarios, raias, aberturas, planoCorrer, posicoesCorrer, aparencia, semAcento };
});
