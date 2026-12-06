// ==========================================================================
// Montador de móveis: o cartão flutuante (peça escolhida, configurações do móvel ou lista de peças) e o resumo das
// frentes. Só mostra e pede as mudanças a montador_tela.js (ctx). Textos na tela só por textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode
    ? fabrica(require('./calculo/movel.js'), require('./calculo/movel_frentes.js'), require('./montador3d.js'))
    : fabrica(raiz.Movel, raiz.MovelFrentes, raiz.Montador3D);
  if (noNode) module.exports = lib;
  else raiz.MontadorPaineis = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes, Cena) {
  'use strict';

  const NOME_PECA = { lateral: 'Lateral', tampo: 'Tampo', base: 'Base', prateleira: 'Prateleira', divisoria: 'Divisória', fundo: 'Fundo', rodape: 'Rodapé',
    divisaoH: 'Divisão de frentes (deitada)', divisaoV: 'Divisão de frentes (em pé)', porta: 'Porta', gaveta: 'Gaveta', basculante: 'Basculante' };
  const NOME_FRENTE = { porta: 'Porta de giro', gaveta: 'Frente de gaveta', basculante: 'Porta basculante' };
  const DE_PORTA = ['reta', 'curva', 'superCurva'], DE_GAVETA = ['sobreposta', 'embutida'];
  const BORDAS = [['cima', 'Borda de cima'], ['baixo', 'Borda de baixo'], ['esq', 'Borda esquerda'], ['dir', 'Borda direita']];
  const LADOS_TAMPONADO = [['cima', 'Em cima'], ['baixo', 'Embaixo'], ['esquerdo', 'À esquerda'], ['direito', 'À direita']];
  const DA_CAIXA = ['lateral', 'tampo', 'base', 'fundo'];
  const TITULOS = { peca: 'Peça', movel: 'Móvel', lista: 'Peças do móvel' };
  const copia = o => JSON.parse(JSON.stringify(o));
  // 'tamp-<lado>' -> lado; outros ids -> null
  const ladoTamponado = id => String(id).startsWith('tamp-') ? String(id).slice(5) : null;
  const nomeDoLado = lado => `Tamponamento ${Object.fromEntries(LADOS_TAMPONADO)[lado].toLowerCase()}`;
  const textoDaFrente = f => `${NOME_FRENTE[f.tipo]} nº ${f.id}: ${f.erro ? 'com erro' : `${f.altura} × ${f.largura}`}`;

  // tudo o que dá para escolher no móvel, por grupo
  function arvore(movel) {
    const peca = p => ({ id: p.id, texto: `${NOME_PECA[p.tipo]} nº ${p.id}` });
    const caixa = movel.pecas.filter(p => DA_CAIXA.includes(p.tipo)).map(peca);
    for (const [lado] of LADOS_TAMPONADO) if (movel.tamponado[lado].ligado) caixa.push({ id: 'tamp-' + lado, texto: nomeDoLado(lado) });
    if (movel.rodape) caixa.push({ id: 'rodape', texto: 'Rodapé' });
    return [
      { grupo: 'Caixa', itens: caixa },
      { grupo: 'Interior', itens: movel.pecas.filter(p => !DA_CAIXA.includes(p.tipo)).map(peca) },
      { grupo: 'Frentes', itens: Frentes.medir(movel).map(f => ({ id: f.id, texto: textoDaFrente(f) })) }
    ];
  }

  function ligar({ doc, ctx }) {
    const no = id => doc.getElementById(id);
    const abertas = new Set(['Medidas']);

    const mudar = fn => { const m = copia(ctx.movel()); fn(m); return { ok: true, movel: m }; };
    // mudança no tamponamento só vale se o móvel continuar cabendo
    const caber = r => r.ok ? Movel.redimensionar(r.movel, r.movel) : r;
    function comNumero(texto, min, max, nome, fn) {
      const v = Movel.inteiro(texto);
      return v >= min && v <= max ? mudar(m => fn(m, v)) : { ok: false, erro: `Informe ${nome}: número inteiro de ${min} a ${max}.` };
    }

    // ---------- controles ----------
    function elem(tag, classe, texto) {
      const n = doc.createElement(tag);
      if (classe) n.className = classe;
      if (texto !== undefined) n.textContent = texto;
      return n;
    }
    function botao(alvo, texto, aoClicar, classe) {
      const b = alvo.appendChild(elem('button', classe || 'btn-mini', texto));
      b.type = 'button';
      b.addEventListener('click', aoClicar);
      return b;
    }
    const idDe = (alvo, rotulo) => 'mvc-' + (alvo.id || '') + '-' + rotulo.replace(/\W+/g, '-');
    function campo(alvo, rotulo, controle) {
      const l = alvo.appendChild(elem('label', 'mv-campo'));
      l.appendChild(elem('span', '', rotulo));
      l.appendChild(controle);
      controle.id = controle.id || idDe(alvo, rotulo);
      return controle;
    }
    function entrada(alvo, rotulo, valor, aoMudar) {
      const i = elem('input'); i.type = 'text'; i.setAttribute('inputmode', 'numeric'); i.value = String(valor);
      i.addEventListener('change', () => ctx.tentar(aoMudar(i.value)));
      return campo(alvo, rotulo, i);
    }
    function escolha(alvo, rotulo, opcoes, valor, aoMudar) {
      const s = elem('select');
      for (const [v, t] of opcoes) { const o = elem('option', '', t); o.value = String(v); s.appendChild(o); }
      s.value = String(valor);
      s.addEventListener('change', () => ctx.tentar(aoMudar(s.value)));
      return campo(alvo, rotulo, s);
    }
    function marca(alvo, rotulo, ligado, aoMudar) {
      const i = elem('input'); i.type = 'checkbox'; i.checked = !!ligado;
      i.addEventListener('change', () => ctx.tentar(aoMudar(i.checked)));
      return campo(alvo, rotulo, i);
    }
    // espessura de MDF em combobox; aoEscolher recebe o número
    function espessuras(alvo, atual, aoEscolher) {
      escolha(alvo, 'Espessura (mm)', Movel.ESPESSURAS.map(e => [e, String(e)]), atual, v => aoEscolher(Number(v)));
    }
    function campoCor(alvo, m, chave, rotulo) {
      const i = elem('input'); i.type = 'color'; i.value = (m.cores && m.cores[chave]) || Cena.CORES[chave];
      i.addEventListener('change', () => ctx.tentar(mudar(n => { n.cores = { ...n.cores, [chave]: i.value }; })));
      campo(alvo, rotulo, i);
    }
    // dobradiça/tampagem: `herdar` = texto da opção "igual à de cima" (null = não pode herdar)
    function ferragem(alvo, rotulo, rotuloT, tipos, valorAtual, herdar, gravar) {
      const opcoes = (herdar ? [['', herdar]] : []).concat(tipos.map(t => [t, Movel.FERRAGENS[t].rotulo]));
      const nova = tipo => !tipo ? null : Movel.FERRAGENS[tipo].embutida ? { tipo } : { tipo, t: Movel.FERRAGENS[tipo].padrao };
      escolha(alvo, rotulo, opcoes, valorAtual ? valorAtual.tipo : '', v => mudar(m => gravar(m, nova(v))));
      const def = valorAtual && Movel.FERRAGENS[valorAtual.tipo];
      if (def && !def.embutida) {
        entrada(alvo, rotuloT, valorAtual.t === undefined ? def.padrao : valorAtual.t,
          texto => comNumero(texto, def.min, def.max, 'a tampagem em mm', (m, v) => gravar(m, { tipo: valorAtual.tipo, t: v })));
      }
    }
    const recuoDaCaixa = (alvo, m) => entrada(alvo, 'Recuo da caixa interna (mm)', m.tamponado.recuo,
      t => caber(comNumero(t, 0, 100, 'o recuo em mm', (n, v) => { n.tamponado.recuo = v; })));
    function medidasDoRodape(alvo, m) {
      entrada(alvo, 'Altura do rodapé (mm)', m.rodape.altura, t => comNumero(t, 1, 1000, 'a altura do rodapé em mm', (n, v) => { n.rodape.altura = v; }));
      entrada(alvo, 'Recuo do rodapé (mm)', m.rodape.recuo, t => comNumero(t, 0, 500, 'o recuo do rodapé em mm', (n, v) => { n.rodape.recuo = v; }));
      alvo.appendChild(elem('p', 'mv-dica', `Altura total com rodapé: ${m.altura + m.rodape.altura} mm (não entra nas contas).`));
    }

    // ---------- cartão: a peça escolhida ----------
    const nomeDaPeca = (m, id) => {
      const p = m.pecas.find(q => q.id === id);
      return p ? `${NOME_PECA[p.tipo]} nº ${id}` : 'Borda do móvel';
    };
    function propriedadesDaPeca(alvo, m, p) {
      const r = Movel.resolver(m), b = r.blocos.find(q => q.id === p.id), erro = r.erros.find(e => e.id === p.id);
      const eixo = Movel.eixoDe(p.tipo);
      alvo.appendChild(elem('h4', '', NOME_PECA[p.tipo]));
      if (erro) alvo.appendChild(elem('p', 'mv-aviso', erro.erro));
      const editar = nome => texto => Movel.editar(ctx.movel(), p.id, nome, texto);
      if (p.espessura) espessuras(alvo, p.espessura, e => Movel.editar(ctx.movel(), p.id, 'espessura', String(e)));
      if (eixo !== 'y') entrada(alvo, 'Altura (mm)', b ? b.y1 - b.y0 : '', editar('altura'));
      if (eixo !== 'x') entrada(alvo, 'Largura (mm)', b ? b.x1 - b.x0 : '', editar('largura'));
      if (eixo !== 'z') entrada(alvo, 'Profundidade (mm)', b ? b.z1 - b.z0 : '', editar('profundidade'));
      const de = eixo === 'x' ? (p.pos.de === 'fim' ? 'Da direita' : 'Da esquerda') : eixo === 'y' ? (p.pos.de === 'fim' ? 'Do topo' : 'Do piso do móvel') : 'Do fundo';
      entrada(alvo, `${de} (mm)`, p.pos.mm, editar('posicao'));
      if (eixo !== 'z') entrada(alvo, 'Recuo na frente (mm)', p.recuoFrente, editar('recuoFrente'));
      if (p.tipo === 'tampo' || p.tipo === 'base') {
        escolha(alvo, 'Montagem', [['entre', 'Entre as laterais'], ['porCima', p.tipo === 'tampo' ? 'Por cima das laterais' : 'Por baixo das laterais']],
          p.ini.ref === 'caixa' && p.fim.ref === 'caixa' ? 'porCima' : 'entre', v => ({ ok: true, movel: Movel.junta(ctx.movel(), p.tipo, v) }));
      }
      if (p.tipo === 'prateleira') marca(alvo, 'Divide a frente', p.divideFrente, v => mudar(n => { n.pecas.find(q => q.id === p.id).divideFrente = v; }));
    }
    function propriedadesDaFrente(alvo, m, f) {
      const medida = Frentes.medir(m).find(q => q.id === f.id);
      const tipos = f.tipo === 'gaveta' ? DE_GAVETA : DE_PORTA;
      const na = n => n.frentes.find(q => q.id === f.id);
      alvo.appendChild(elem('h4', '', NOME_FRENTE[f.tipo]));
      alvo.appendChild(elem('p', 'mv-medida mv-destaque', medida.erro ? medida.erro : `Altura ${medida.altura} × Largura ${medida.largura} mm`));
      medida.avisos.forEach(a => alvo.appendChild(elem('p', 'mv-aviso', a)));
      if (f.tipo === 'porta') escolha(alvo, 'Lado da dobradiça', [['esquerda', 'Esquerda'], ['direita', 'Direita']], f.dobradica, v => mudar(n => { na(n).dobradica = v; }));
      ferragem(alvo, f.tipo === 'gaveta' ? 'Montagem da gaveta' : 'Dobradiça', 'Tampagem (mm)', tipos, f.ferragem, 'Como o móvel', (n, v) => { na(n).ferragem = v; });
      const rotuloFixo = f.tipo === 'porta' ? 'Largura fixa (mm)' : 'Altura fixa (mm)';
      entrada(alvo, rotuloFixo, f.fixo || '', texto => String(texto).trim() === ''
        ? mudar(n => { na(n).fixo = null; })
        : comNumero(texto, 1, Movel.MEDIDA_MAX, 'a medida fixa em mm (vazio = dividir)', (n, v) => { na(n).fixo = v; }));
      for (const [lado, rotulo] of BORDAS) {
        ferragem(alvo, rotulo, `Tampagem: ${rotulo.toLowerCase()} (mm)`, tipos, f.bordas[lado], 'Como a frente', (n, v) => { na(n).bordas[lado] = v; });
        const eixo = lado === 'esq' || lado === 'dir' ? 'x' : 'y';
        const alvos = [['caixa', 'Borda do móvel']].concat(m.pecas.filter(p => Movel.eixoDe(p.tipo) === eixo).map(p => [p.id, nomeDaPeca(m, p.id)]));
        escolha(alvo, `${rotulo}: presa em`, alvos, f.vao[lado], v => ({ ok: true, movel: Movel.prender(ctx.movel(), f.id, lado, v === 'caixa' ? v : Number(v)) }));
      }
    }
    function propriedadesDoRevestimento(alvo, m, id) {
      const lado = ladoTamponado(id);
      if (lado) {
        alvo.appendChild(elem('h4', '', nomeDoLado(lado)));
        espessuras(alvo, m.tamponado[lado].espessura, e => caber(mudar(n => { n.tamponado[lado].espessura = e; })));
        recuoDaCaixa(alvo, m);
        alvo.appendChild(elem('p', 'mv-dica', 'O recuo vale para o móvel inteiro. Altura e largura acompanham o móvel.'));
      } else {
        alvo.appendChild(elem('h4', '', 'Rodapé'));
        medidasDoRodape(alvo, m);
      }
      campoCor(alvo, m, 'revestimento', 'Cor do revestimento e rodapé');
    }
    function propriedades(m, id) {
      const alvo = no('mv-propriedades');
      alvo.replaceChildren();
      if (id === null) return;
      const p = m.pecas.find(q => q.id === id), f = m.frentes.find(q => q.id === id);
      if (p) propriedadesDaPeca(alvo, m, p);
      else if (f) propriedadesDaFrente(alvo, m, f);
      else if (typeof id === 'string') propriedadesDoRevestimento(alvo, m, id);
      else return;
      const acoes = alvo.appendChild(elem('div', 'mv-acoes'));
      if (p || f) botao(acoes, 'Duplicar', () => ctx.duplicar());
      const pode = ctx.copiavel(id), armada = ctx.armada();
      const copiar = (texto, todas, dica) => {
        const b = botao(acoes, texto, () => ctx.copiar(todas));
        b.title = dica;
        b.setAttribute('aria-pressed', String(!!armada && armada.todas === todas));
      };
      if (pode) copiar('Copiar', false, 'Copiar arrastando. No teclado: Shift + arrastar.');
      if (pode && pode.todas) copiar('Copiar todas', true, 'Copiar as prateleiras deste lado. No teclado: Ctrl + Shift + arrastar.');
      botao(acoes, 'Apagar', () => ctx.apagar(), 'btn-mini mv-perigo');
    }

    // ---------- cartão: o móvel ----------
    function secao(alvo, titulo) {
      const d = alvo.appendChild(elem('details', 'mv-secao'));
      d.appendChild(elem('summary', '', titulo));
      d.open = abertas.has(titulo);
      d.addEventListener('toggle', () => { if (d.open) abertas.add(titulo); else abertas.delete(titulo); });
      const corpo = d.appendChild(elem('div', 'mv-secao-corpo'));
      corpo.id = 'mvs-' + titulo.replace(/\W+/g, '-');
      return corpo;
    }
    function configuracoes(m) {
      const alvo = no('mv-movel');
      alvo.replaceChildren();
      const medidas = secao(alvo, 'Medidas');
      for (const [chave, rotulo] of [['altura', 'Altura (mm)'], ['largura', 'Largura (mm)'], ['profundidade', 'Profundidade (mm)']]) {
        entrada(medidas, rotulo, m[chave], texto => {
          const h = ctx.movel();
          return Movel.redimensionar(h, { altura: h.altura, largura: h.largura, profundidade: h.profundidade, [chave]: texto });
        });
      }
      const dobradicas = secao(alvo, 'Dobradiças e folgas');
      ferragem(dobradicas, 'Dobradiça das portas', 'Tampagem das portas (mm)', DE_PORTA, m.ferragem, null, (n, v) => { n.ferragem = v; });
      ferragem(dobradicas, 'Montagem das gavetas', 'Tampagem das gavetas (mm)', DE_GAVETA, m.ferragemGaveta, null, (n, v) => { n.ferragemGaveta = v; });
      entrada(dobradicas, 'Folga entre frentes (mm)', m.folgaEntre, t => comNumero(t, 0, 20, 'a folga entre frentes em mm', (n, v) => { n.folgaEntre = v; }));
      entrada(dobradicas, 'Folga da embutida em cada borda (mm)', m.folgaEmbutida, t => comNumero(t, 0, 20, 'a folga da embutida em mm', (n, v) => { n.folgaEmbutida = v; }));

      const tamponamento = secao(alvo, 'Tamponamento');
      for (const [lado, rotulo] of LADOS_TAMPONADO) {
        const t = m.tamponado[lado];
        marca(tamponamento, rotulo, t.ligado, v => caber(mudar(n => { n.tamponado[lado].ligado = v; })));
        if (t.ligado) escolha(tamponamento, `${rotulo}: espessura (mm)`, Movel.ESPESSURAS.map(e => [e, String(e)]), t.espessura, v => caber(mudar(n => { n.tamponado[lado].espessura = Number(v); })));
      }
      recuoDaCaixa(tamponamento, m);

      const rodape = secao(alvo, 'Rodapé');
      marca(rodape, 'Com rodapé', !!m.rodape, v => mudar(n => { n.rodape = v ? { altura: 100, recuo: 50 } : null; }));
      if (m.rodape) medidasDoRodape(rodape, m);

      const cores = secao(alvo, 'Cores (só no desenho)');
      campoCor(cores, m, 'interior', 'Cor do MDF');
      campoCor(cores, m, 'revestimento', 'Cor do revestimento e rodapé');
    }

    // ---------- cartão: lista de peças ----------
    function lista(m) {
      const alvo = no('mv-lista');
      alvo.replaceChildren();
      for (const g of arvore(m)) {
        if (!g.itens.length) continue;
        alvo.appendChild(elem('h4', '', g.grupo));
        for (const i of g.itens) botao(alvo, i.texto, () => ctx.selecionar(i.id), 'mv-item');
      }
    }

    // ---------- resumo das frentes (no canto do 3D) e botão de levar ----------
    function resumo(m) {
      const alvo = no('mv-resumo');
      alvo.replaceChildren();
      const medidas = Frentes.medir(m), grupos = Frentes.agrupar(medidas);
      const igual = (a, b) => a.frente === b.frente && a.altura === b.altura && a.largura === b.largura;
      for (const g of grupos) {
        const primeira = medidas.find(f => !f.erro && NOME_FRENTE[f.tipo] === g.frente && f.altura === g.altura && f.largura === g.largura &&
          !!f.par === !!g.par && (g.par || (f.dobradica || null) === (g.dobradica || null)));
        // mesma frente e medida em dois grupos: o nome diz qual é qual
        const qual = grupos.filter(o => igual(o, g)).length > 1 ? (g.par ? ' · par' : g.dobradica ? ` · dobradiça ${g.dobradica}` : '') : '';
        botao(alvo, `${g.qtd} × ${g.frente}: ${g.altura} × ${g.largura}${qual}`, () => ctx.selecionar(primeira.id), 'mv-chip');
        g.avisos.forEach(a => alvo.appendChild(elem('p', 'mv-aviso', a)));
      }
      for (const f of medidas.filter(q => q.erro)) botao(alvo, textoDaFrente(f), () => ctx.selecionar(f.id), 'mv-chip mv-chip-erro');
      alvo.hidden = !medidas.length;
      const total = grupos.reduce((s, g) => s + g.qtd, 0), levar = no('mv-levar');
      levar.textContent = total ? `Levar ao orçamento (${total})` : 'Levar ao orçamento';
      levar.disabled = !total;
    }

    return {
      // modo: 'peca' | 'movel' | 'lista' | null (cartão fechado)
      desenhar(modo) {
        const m = ctx.movel();
        no('mv-cartao').hidden = !modo;
        no('mv-cartao-titulo').textContent = TITULOS[modo] || '';
        no('mv-propriedades').hidden = modo !== 'peca';
        no('mv-movel').hidden = modo !== 'movel';
        no('mv-lista').hidden = modo !== 'lista';
        no('mv-ver-movel').setAttribute('aria-pressed', String(modo === 'movel'));
        no('mv-ver-pecas').setAttribute('aria-pressed', String(modo === 'lista'));
        propriedades(m, modo === 'peca' ? ctx.sel() : null);
        configuracoes(m);
        lista(m);
        resumo(m);
      }
    };
  }

  return { ligar, arvore, ladoTamponado, NOME_FRENTE };
});
