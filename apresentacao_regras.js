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

  // ambiente importado: cenário "amb:<id>:<tipo de encaixe>"
  function cenarioImportado(id) {
    const m = /^amb:([1-9]\d*):(divisoria|armario|vao)$/.exec(String(id));
    return m ? { id: Number(m[1]), tipo: m[2] } : null;
  }
  // o tipo de encaixe serve para esta frente? ('divisoria' vale também para as divisórias do correr)
  function aceitaEncaixe(frente, pares, tipo) {
    const lista = cenarios(frente, pares);
    return tipo === 'divisoria' ? lista.some(c => c === 'divisoria' || c.includes(':')) : lista.includes(tipo);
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

  // ----- funcionamento: portas soltas, sincronizadas (Perfect Slim) ou mão amiga (arrasto em sequência) -----
  const DEGRAU = 57; // Sottile (mão amiga): quanto uma porta fica à frente da outra quando abertas; no Perfect Slim alinham (0)
  const FUNCIONAMENTOS = [{ id: 'independente', rotulo: 'Independentes' }, { id: 'sincronizado', rotulo: 'Sincronizado (Perfect Slim)' }, { id: 'mao-amiga', rotulo: 'Mão amiga' }];
  function funcionamentoDe(sistema, acessorios) {
    const nomes = [sistema].concat(acessorios || []).map(semAcento);
    if (nomes.some(n => n.includes('mao amiga'))) return 'mao-amiga';
    return nomes.some(n => n.includes('perfect')) ? 'sincronizado' : 'independente';
  }
  function aberturas(n, r, funcionamento) {
    if (n > 1 && funcionamento && funcionamento !== 'independente') {
      const l = [ab('recolher-esq', 'Sequência lado esquerdo'), ab('recolher-dir', 'Sequência lado direito')];
      if (n >= 4 && n % 2 === 0) l.push(ab('centro', 'Do centro para os lados'));
      return l;
    }
    if (n <= 1) return [ab('fora-esq', 'Correr para a esquerda'), ab('fora-dir', 'Correr para a direita')];
    if (r < 2) return n === 2 ? [ab('afastar', 'Afastar para fora do vão')] : [];
    const lista = [ab('recolher-esq', 'Recolher à esquerda'), ab('recolher-dir', 'Recolher à direita')];
    if (n >= 4 && n % 2 === 0) lista.push(ab('centro', 'Do centro para os lados'));
    return lista;
  }

  // posições fechada e aberta de cada folha
  function planoCorrer(larguras, vao, r, abertura, funcionamento) {
    const n = larguras.length, ligado = n > 1 && !!funcionamento && funcionamento !== 'independente';
    const qr = ligado ? n : Math.max(1, r);
    // a porta A (guia fixo) fica no trilho do fundo, do lado da sequência
    const raiaDe = i => {
      if (ligado && abertura === 'centro') return i < n / 2 ? i : n - 1 - i;
      return (abertura === 'recolher-dir' ? n - 1 - i : i) % qr;
    };
    const soma = larguras.reduce((a, w) => a + w, 0);
    const lado = qr === 1 && n > 1; // um trilho só: as folhas não se sobrepõem
    const ov = n > 1 && !lado ? Math.max(0, (soma - vao) / (n - 1)) : 0;
    let x = lado ? (vao - soma) / 2 : 0;
    const plano = larguras.map((w, i) => {
      const f = { largura: w, raia: raiaDe(i), xFechada: x, xAberta: x, cadeia: 0, ordem: i };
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
    if (ligado && ['recolher-esq', 'recolher-dir', 'centro'].includes(abertura)) {
      // cadeias: da porta A (parada, na borda) até a que a mão puxa; abertas ficam empilhadas com degrau
      const cadeias = abertura === 'centro' ? [[todos.slice(0, n / 2), 1], [todos.slice(n / 2).reverse(), -1]]
        : abertura === 'recolher-esq' ? [[todos, 1]] : [[todos.slice().reverse(), -1]];
      const degrau = funcionamento === 'mao-amiga' ? DEGRAU : 0;
      cadeias.forEach(([indices, sentido], c) => indices.forEach((i, k) => {
        const f = plano[i], a = plano[indices[0]];
        f.cadeia = c; f.ordem = k; f.sentido = sentido;
        f.xAberta = k === 0 ? f.xFechada : sentido > 0 ? a.xFechada + k * degrau : a.xFechada + a.largura - f.largura - k * degrau;
      }));
      return plano;
    }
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

  const entre = (v, a, b) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
  const fracaoDe = (f, x) => (Math.abs(f.xAberta - f.xFechada) > 1e-6 ? entre((x - f.xFechada) / (f.xAberta - f.xFechada), 0, 1) : null);
  const todasEm = (plano, t) => plano.map(f => f.xFechada + (f.xAberta - f.xFechada) * t);

  // puxar a folha i até x, em sistema sincronizado ou mão amiga
  function moverFolha(plano, xs, i, x, funcionamento) {
    const eu = plano[i];
    if (funcionamento === 'sincronizado') {
      const t = fracaoDe(eu, x);
      return t === null ? xs.slice() : todasEm(plano, t);
    }
    if (eu.ordem === 0) { // porta A (primeira da sequência): abre e fecha sozinha, só até a própria largura
      const sozinha = xs.slice();
      sozinha[i] = entre(x, eu.xFechada, eu.xFechada + (eu.sentido || 1) * eu.largura);
      return sozinha;
    }
    const cadeia = plano.map((f, k) => k).filter(k => plano[k].cadeia === eu.cadeia).sort((a, b) => plano[a].ordem - plano[b].ordem);
    const s = eu.sentido || 1, u = v => v * s, novo = xs.slice(), p = cadeia.indexOf(i);
    novo[i] = entre(x, eu.xAberta, eu.xFechada);
    // entre duas vizinhas a distância vai do degrau (empilhadas) ao passo fechado (engate esticado)
    const ajustar = (k, vizinha, lado) => {
      const a = plano[cadeia[Math.min(k, vizinha)]], b = plano[cadeia[Math.max(k, vizinha)]], f = plano[cadeia[k]];
      const passo = u(b.xFechada) - u(a.xFechada), degrau = u(b.xAberta) - u(a.xAberta);
      const outra = plano[cadeia[vizinha]], ref = u(outra.ordem === 0 ? outra.xFechada : novo[cadeia[vizinha]]); // a A conta pelo lugar dela
      const v = entre(u(novo[cadeia[k]]), ref + lado * degrau, ref + lado * passo);
      novo[cadeia[k]] = entre(v * s, f.xAberta, f.xFechada);
    };
    for (let k = p - 1; k >= 1; k--) ajustar(k, k + 1, -1); // a A (índice 0) só se mexe com a mão nela
    for (let k = p + 1; k < cadeia.length; k++) ajustar(k, k - 1, 1);
    return novo;
  }

  // botão e guia: leva o conjunto à abertura t (0..1); na mão amiga quem é puxada é a porta da frente de cada cadeia
  const lideres = plano => [...new Set(plano.map(f => f.cadeia))].map(c => plano.map((f, i) => i).filter(i => plano[i].cadeia === c).sort((a, b) => plano[b].ordem - plano[a].ordem)[0]);
  function puxar(plano, xs, t, funcionamento) {
    if (funcionamento !== 'mao-amiga') return todasEm(plano, t);
    const casa = xs.map((x, i) => (plano[i].ordem === 0 ? plano[i].xFechada : x)); // botão e guia devolvem a A ao lugar
    return lideres(plano).reduce((atual, i) => moverFolha(plano, atual, i, plano[i].xFechada + (plano[i].xAberta - plano[i].xFechada) * t, funcionamento), casa);
  }
  // Perfect Slim: quanto o conjunto alinhado está deslocado do lado da sequência (null = não está alinhado, ou há duas pilhas)
  function conjunto(plano, xs, funcionamento) {
    if (funcionamento !== 'sincronizado' || plano.some(f => f.cadeia !== 0 || !f.sentido)) return null;
    const d = xs[0] - plano[0].xAberta;
    return plano.every((f, i) => Math.abs(xs[i] - f.xAberta - d) < 0.5) ? d : null;
  }
  // corre o conjunto alinhado: do lado da sequência até a outra borda do vão
  function moverConjunto(plano, xs, deslocamento, vao) {
    const ini = Math.min(...plano.map(f => f.xAberta)), fim = Math.max(...plano.map(f => f.xAberta + f.largura));
    const limite = plano[0].sentido > 0 ? Math.max(0, vao - fim) : Math.min(0, -ini);
    const d = entre(deslocamento, 0, limite);
    return plano.map(f => f.xAberta + d);
  }
  function fracaoAberta(plano, xs, funcionamento) {
    if (conjunto(plano, xs, funcionamento) !== null) return 1;
    const quais = funcionamento === 'mao-amiga' ? lideres(plano) : plano.map((_, i) => i);
    const partes = quais.map(i => fracaoDe(plano[i], xs[i])).filter(v => v !== null);
    return partes.length ? partes.reduce((a, v) => a + v, 0) / partes.length : 0;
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
    // palha (tela de palha indiana): trama opaca desenhada no 3D no lugar do vidro
    if (n.includes('palha')) return { ...ap('palha', tom(cor) || (n.includes('algodao') ? '#e6dcc6' : '#c8a672'), 1, 0, 0.85), trama: true };
    // reflexo = força do ambiente refletido; sem o realismo a tela contém o metal para não ficar preto
    const tomEspelhado = n.includes('bronze') ? '#b79c80' : n.includes('fume') ? '#8b9096' : '#c9d1d8';
    if (n.includes('espelho')) return { ...ap('espelho', tomEspelhado, 1, 1, 0.02), reflexo: 1.4 };
    const reflecta = n.includes('reflecta');
    // Reflecta bronze/champagne: castanho quente, tirado da foto de referência do dono
    const tomReflecta = n.includes('bronze') || n.includes('champagne') ? '#684422' : tomEspelhado;
    // vidro pintado (chapa e tela não são vidro): opaco, com pouco reflexo; no Reflecta fica o tom do vidro
    if (n.includes('pintado') && !n.includes('chapa') && !n.includes('tela')) {
      const cor_ = reflecta ? tomReflecta : tom(cor) || tom(revestimento) || '#d8dbde';
      return { ...ap('pintado', cor_, 1, 0, 0.15), reflexo: 0.4, ...(n.includes('canelado') ? { listras: true } : {}) };
    }
    if (reflecta) return { ...ap('reflecta', tomReflecta, 0.5, 0.5, 0.04), reflexo: 0.6 };
    if (n.includes('canelado')) return { ...ap('canelado', n.includes('fume') ? '#4a5055' : n.includes('bronze') ? '#8a6a48' : '#d3e2e6', 0.62, 0, 0.3), listras: true };
    if (n.includes('fume')) return ap('fume', '#3b3f44', 0.65, 0, 0.1);
    if (n.includes('bronze')) return ap('bronze', '#7a5634', 0.6, 0, 0.1);
    if (n.includes('mdf')) return ap('mdf', tom(cor) || tom(revestimento) || '#d8dbde', 1, 0, 0.8);
    const leitoso = n.includes('leitoso');
    if (leitoso || n.includes('branco') || n.includes('pintado')) return ap('pintado', tom(cor) || tom(revestimento) || (leitoso ? '#f2f2ef' : '#d8dbde'), 0.95, 0, 0.2);
    return ap('incolor', '#5fc9e8', 0.5, 0, 0.1);
  }

  return { cenarioImportado, aceitaEncaixe, FUNCIONAMENTOS, funcionamentoDe, cenarios, raias, aberturas, planoCorrer, posicoesCorrer, moverFolha, conjunto, moverConjunto, puxar, fracaoAberta, aparencia, semAcento };
});
