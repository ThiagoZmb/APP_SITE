// ==========================================================================
// Estrutura de alumínio e vidro: o conteúdo do painel lateral (propriedades da peça escolhida, configurações da
// estrutura, lista de peças e lista de materiais). Só mostra e pede as mudanças pela ctx; textos só por textContent.
// Mesmo estilo de montador_paineis.js (elem, campo, escolha). Sem dinheiro: a etapa de preço vem depois.
//
// ligar({ doc, ctx }) -> { mostrar(qual: 'lista'|'estrutura'|'peca'|'materiais') }
//   ctx = { estrutura(), selecionado(), catalogo(), secaoDe, aplicar(resultado), selecionar(id), acabamentos(produto) }
//   aplicar recebe sempre { ok, estrutura } ou { ok: false, erro } (a tela grava, mostra o erro e redesenha).
// Medidas sempre Altura × Largura × Profundidade.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode
    ? fabrica(require('../calculo/estrutura.js'), require('../calculo/estrutura_pecas.js'), require('../calculo/estrutura_materiais.js'))
    : fabrica(raiz.Estrutura, raiz.EstruturaPecas, raiz.EstruturaMateriais);
  if (noNode) module.exports = lib;
  else raiz.EstruturaPaineis = lib;
})(typeof self !== 'undefined' ? self : this, function (Estrutura, Pecas, Materiais) {
  'use strict';

  const IDS = { titulo: 'es-painel-titulo', corpo: 'es-painel' };
  const TITULOS = { peca: 'Propriedades', estrutura: 'Estrutura', lista: 'Peças da estrutura', materiais: 'Materiais' };
  const RODAPE = 'Preço e item no orçamento: próxima etapa.';
  const LIGACOES = [['90', '90°'], ['45', '45°']];
  const MONTAGENS = [['encaixado', 'Encaixado'], ['sobreposto', 'Sobreposto']];
  const NOME_EIXO = { x: 'Travessa (largura)', y: 'Montante (altura)', z: 'Profundidade' };
  const decimal = n => String(n).replace('.', ',');
  // mm na tela: no máximo uma casa, vírgula decimal, sem zeros inúteis (18.899999999999977 -> "18,9"; 20 -> "20")
  const mm = n => decimal(Math.round(Number(n) * 10) / 10 || 0);
  const nomeBarra = b => `Barra nº ${b.id} · ${b.acabamento ? `${b.produto} ${b.acabamento}` : b.produto}`;
  const semDesenhoMsg = p => `O perfil ${p} não tem desenho na biblioteca: informe a altura e a largura da seção (mm).`;

  // a peça de id dado: { tipo, peca } ou null
  function acharPeca(est, id) {
    if (id === null || id === undefined) return null;
    for (const [tipo, lista] of [['barra', est.barras], ['vidro', est.vidros], ['led', est.leds], ['acessorio', est.acessorios]]) {
      const peca = (lista || []).find(p => p.id === id);
      if (peca) return { tipo, peca };
    }
    return null;
  }

  function ligar({ doc, ctx }) {
    const no = id => doc.getElementById(id);
    const marcadas = new Set();   // barras marcadas na lista
    const trocaLote = { produto: '', acabamento: '', altura: '', largura: '' };
    let pendente = null;          // { id, produto, altura, largura }: perfil sem desenho esperando a seção
    let erroComprimento = null;   // { id, texto, erro }: comprimento digitado recusado (mostrado junto do campo)

    const est = () => ctx.estrutura();
    const cat = () => ctx.catalogo() || {};
    const aplicar = r => ctx.aplicar(r);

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
    const idDe = rotulo => 'esc-' + rotulo.replace(/\W+/g, '-');
    function campo(alvo, rotulo, controle) {
      const l = alvo.appendChild(elem('label', 'mv-campo'));
      l.appendChild(elem('span', '', rotulo));
      l.appendChild(controle);
      controle.id = controle.id || idDe(rotulo);
      return controle;
    }
    function entrada(alvo, rotulo, valor, aoMudar) {
      const i = elem('input'); i.type = 'text'; i.setAttribute('inputmode', 'numeric');
      i.value = valor === null || valor === undefined ? '' : String(valor);
      i.addEventListener('change', () => aoMudar(i.value));
      return campo(alvo, rotulo, i);
    }
    function opcao(s, v, t) { const o = elem('option', '', t); o.value = String(v); s.appendChild(o); }
    function escolha(alvo, rotulo, opcoes, valor, aoMudar) {
      const s = elem('select');
      for (const [v, t] of opcoes) opcao(s, v, t);
      s.value = valor === null || valor === undefined ? '' : String(valor);
      s.addEventListener('change', () => aoMudar(s.value));
      return campo(alvo, rotulo, s);
    }
    function marca(alvo, rotulo, ligado, aoMudar) {
      const i = elem('input'); i.type = 'checkbox'; i.checked = !!ligado;
      i.addEventListener('change', () => aoMudar(i.checked));
      return campo(alvo, rotulo, i);
    }
    function dado(alvo, rotulo, valor) {
      const d = alvo.appendChild(elem('div', 'mv-info'));
      d.appendChild(elem('span', '', rotulo));
      return d.appendChild(elem('strong', '', String(valor)));
    }
    const dica = (alvo, texto) => alvo.appendChild(elem('p', 'mv-dica', texto));
    const aviso = (alvo, texto) => alvo.appendChild(elem('p', 'mv-aviso', texto));
    // lista de nomes com o valor atual incluído (o cadastro pode não ter mais o nome gravado)
    const comAtual = (nomes, atual) => (atual && !nomes.includes(atual) ? [atual, ...nomes] : nomes).map(n => [n, n]);
    // acabamentos chegam depois: '' = sem acabamento, o atual já vem, os demais entram quando a leitura termina
    function escolhaAcabamento(alvo, rotulo, produto, atual, aoMudar) {
      const s = escolha(alvo, rotulo, [['', 'Sem acabamento']].concat(atual ? [[atual, atual]] : []), atual || '', aoMudar);
      if (produto && typeof ctx.acabamentos === 'function') {
        // no navegador s.options/s.children é HTMLCollection (sem .map): Array.from; erro aqui nunca vira rejeição solta
        Promise.resolve(ctx.acabamentos(produto)).then(nomes => {
          const tem = new Set(Array.from(s.options || s.children || [], o => o.value));
          for (const n of nomes || []) if (!tem.has(n)) { opcao(s, n, n); tem.add(n); }
          s.value = atual || '';
        }).catch(() => {});
      }
      return s;
    }
    const temDesenho = produto => !!(typeof ctx.secaoDe === 'function' && ctx.secaoDe(produto));
    const temSecao = (e, produto) => temDesenho(produto) || !!(e.secoesDigitadas && e.secoesDigitadas[produto]);

    // ---------- peça: barra ----------
    function propriedadesDaBarra(alvo, e, b) {
      const r = Estrutura.resolver(e, ctx.secaoDe).barras.find(q => q.id === b.id);
      alvo.appendChild(elem('h4', '', `Barra nº ${b.id}`));
      dica(alvo, NOME_EIXO[b.eixo] || '');
      if (Estrutura.bloqueada(e, b.id)) {
        dica(alvo, 'Barra bloqueada: desbloqueie antes de mudar.');
        botao(alvo, `Desbloquear nº ${b.id}`, () => aplicar({ ok: true, estrutura: Estrutura.bloquear(est(), b.id, false) }));
      }
      if (r && r.erro) aviso(alvo, r.erro);
      // perfil e acabamento
      const espera = pendente && pendente.id === b.id ? pendente : null;
      const produto = espera ? espera.produto : b.produto;
      const barras = (cat().barras || []).map(x => x.produto);
      escolha(alvo, 'Perfil', comAtual(barras, produto), produto, v => {
        if (temSecao(est(), v)) { pendente = null; aplicar(Estrutura.trocarProduto(est(), [b.id], v, b.acabamento, undefined, ctx.secaoDe)); return; }
        pendente = { id: b.id, produto: v, altura: '', largura: '' };
        mostrar('peca');
      });
      escolhaAcabamento(alvo, 'Acabamento', b.produto, b.acabamento, v =>
        aplicar(Estrutura.trocarProduto(est(), [b.id], b.produto, v === '' ? null : v, undefined, ctx.secaoDe)));
      // medidas da seção: só quando o perfil não tem desenho na biblioteca
      if (!temDesenho(produto)) {
        alvo.appendChild(elem('h4', '', 'Medidas da seção (mm)'));
        if (espera) {
          aviso(alvo, semDesenhoMsg(produto));
          const tentar = () => {
            if (espera.altura === '' || espera.largura === '') return;
            const res = Estrutura.trocarProduto(est(), [b.id], produto, b.acabamento, { largura: espera.largura, altura: espera.altura }, ctx.secaoDe);
            if (res.ok) pendente = null;
            aplicar(res);
          };
          entrada(alvo, 'Altura', espera.altura, v => { espera.altura = v; tentar(); });
          entrada(alvo, 'Largura', espera.largura, v => { espera.largura = v; tentar(); });
        } else {
          const s = (e.secoesDigitadas && e.secoesDigitadas[produto]) || {};
          const valores = { altura: s.altura, largura: s.largura };
          const digitar = () => aplicar(Estrutura.digitarSecao(est(), produto, { largura: valores.largura, altura: valores.altura }, ctx.secaoDe));
          entrada(alvo, 'Altura', s.altura, v => { valores.altura = v; digitar(); });
          entrada(alvo, 'Largura', s.largura, v => { valores.largura = v; digitar(); });
        }
      }
      // comprimento externo no eixo da barra: digitado = fixo (o início fica, o fim estica/encurta); vazio ou Automático = pelos apoios
      const travada = Estrutura.bloqueada(e, b.id);
      const fixo = Estrutura.comprimentoFixo(b);
      const errado = erroComprimento && erroComprimento.id === b.id ? erroComprimento : null;
      erroComprimento = null;   // o aviso aparece uma vez (no redesenho logo depois da recusa)
      const atual = r && r.x0 !== null ? mm(r[b.eixo + '1'] - r[b.eixo + '0']) : '';
      const ent = entrada(alvo, 'Comprimento (mm)', errado ? errado.texto : atual, v => {
        const res = Estrutura.definirComprimento(est(), b.id, v, ctx.secaoDe);
        erroComprimento = res.ok ? null : { id: b.id, texto: v, erro: res.erro };
        aplicar(res);
      });
      ent.setAttribute('inputmode', 'decimal');
      if (travada) ent.disabled = true;
      if (errado) aviso(alvo, errado.erro);
      if (fixo !== null) {
        dica(alvo, 'Comprimento fixo: o início fica no apoio e o fim vai até a medida digitada.');
        const auto = botao(alvo, 'Automático', () => { erroComprimento = null; aplicar(Estrutura.definirComprimento(est(), b.id, '', ctx.secaoDe)); });
        auto.title = 'Voltar ao comprimento pelos apoios';
        if (travada) auto.disabled = true;
      } else dica(alvo, 'Automático: pelos apoios. Digite para fixar o comprimento.');
      // giro, virar e ligações
      alvo.appendChild(elem('h4', '', 'Posição'));
      dado(alvo, 'Giro', `${b.giro || 0}°`);
      botao(alvo, 'Girar 90°', () => aplicar(Estrutura.girar(est(), b.id, ctx.secaoDe)));
      marca(alvo, 'Espelhar', b.virar === true, () => aplicar(Estrutura.virar(est(), b.id, ctx.secaoDe)));
      escolha(alvo, 'Ligação no início', LIGACOES, b.ini && b.ini.ligacao, v => aplicar(Estrutura.mudarLigacao(est(), b.id, 'ini', v, ctx.secaoDe)));
      escolha(alvo, 'Ligação no fim', LIGACOES, b.fim && b.fim.ligacao, v => aplicar(Estrutura.mudarLigacao(est(), b.id, 'fim', v, ctx.secaoDe)));
      // dados
      alvo.appendChild(elem('h4', '', 'Dados'));
      if (r && r.x0 !== null && r.corte > 0) {
        dado(alvo, 'Corte', `${mm(r.corte)} mm`);
        dado(alvo, 'Ligações', `${r.ini}°/${r.fim}°`);
        dado(alvo, 'Medidas', `Altura ${mm(r.y1 - r.y0)} × Largura ${mm(r.x1 - r.x0)} × Profundidade ${mm(r.z1 - r.z0)} mm`);
      } else dica(alvo, 'Sem medida enquanto houver pendência.');
    }

    // ---------- peça: vidro, LED, acessório ----------
    function propriedadesDoVidro(alvo, e, v) {
      const medida = Pecas.medir(e, null, ctx.secaoDe).vidros.find(q => q.id === v.id);
      alvo.appendChild(elem('h4', '', `Vidro nº ${v.id}`));
      if (medida && medida.erro) aviso(alvo, medida.erro);
      if (medida && medida.aviso) aviso(alvo, medida.aviso);
      if (medida && !medida.erro && medida.dim1 > 0) {
        alvo.appendChild(elem('p', 'mv-medida mv-destaque', `${medida.nomes[0]} ${medida.dim1} × ${medida.nomes[1]} ${medida.dim2} mm`));
      }
      const editar = campoV => valor => aplicar(Pecas.editarVidro(est(), v.id, campoV, valor));
      escolha(alvo, 'Vidro', comAtual(cat().vidros || [], v.produto), v.produto, editar('produto'));
      entrada(alvo, 'Espessura (mm)', v.espessura, editar('espessura'));
      escolha(alvo, 'Montagem', MONTAGENS, v.montagem, editar('montagem'));
      entrada(alvo, 'Folga (mm)', v.folga, editar('folga'));
      entrada(alvo, 'Recuo (mm)', v.recuo, editar('recuo'));
      entrada(alvo, 'Canal (mm)', v.canal, editar('canal'));
      dica(alvo, 'Canal vazio = pela seção do perfil.');
    }
    function propriedadesDoLed(alvo, e, l) {
      const medida = Pecas.medir(e, null, ctx.secaoDe).leds.find(q => q.id === l.id);
      alvo.appendChild(elem('h4', '', `LED nº ${l.id}`));
      if (medida && medida.erro) aviso(alvo, medida.erro);
      const editar = campoL => valor => aplicar(Pecas.editarLed(est(), l.id, campoL, valor));
      escolha(alvo, 'LED', comAtual(cat().leds || [], l.produto), l.produto, editar('produto'));
      escolhaAcabamento(alvo, 'Acabamento', l.produto, l.acabamento, editar('acabamento'));
      entrada(alvo, 'Comprimento (mm)', l.comprimento, editar('comprimento'));
      dica(alvo, 'Comprimento vazio = soma das barras.');
      dado(alvo, 'Barras', (l.barras || []).map(i => `nº ${i}`).join(', ') || '—');
      if (medida && !medida.erro) dado(alvo, 'Total', `${decimal(medida.metros)} m`);
    }
    function propriedadesDoAcessorio(alvo, a) {
      alvo.appendChild(elem('h4', '', `Acessório nº ${a.id}`));
      const editar = campoA => valor => aplicar(Pecas.editarAcessorio(est(), a.id, campoA, valor));
      escolha(alvo, 'Acessório', comAtual(cat().acessorios || [], a.produto), a.produto, editar('produto'));
      entrada(alvo, 'Quantidade', a.quantidade, editar('quantidade'));
    }
    function propriedades(alvo) {
      const e = est(), achada = acharPeca(e, ctx.selecionado());
      if (!achada) { dica(alvo, 'Escolha uma peça no desenho ou na lista para ver os dados dela.'); return; }
      if (achada.tipo === 'barra') propriedadesDaBarra(alvo, e, achada.peca);
      else if (achada.tipo === 'vidro') propriedadesDoVidro(alvo, e, achada.peca);
      else if (achada.tipo === 'led') propriedadesDoLed(alvo, e, achada.peca);
      else propriedadesDoAcessorio(alvo, achada.peca);
    }

    // ---------- estrutura ----------
    function configuracoes(alvo) {
      const e = est();
      alvo.appendChild(elem('h4', '', 'Medidas'));
      for (const [chave, rotulo] of [['altura', 'Altura (mm)'], ['largura', 'Largura (mm)'], ['profundidade', 'Profundidade (mm)']]) {
        entrada(alvo, rotulo, e[chave], texto => {
          const h = est();
          aplicar(Estrutura.redimensionar(h, { altura: h.altura, largura: h.largura, profundidade: h.profundidade, [chave]: texto }, ctx.secaoDe));
        });
      }
      dica(alvo, 'Ao mudar a medida total, as peças se ajustam na proporção.');
      alvo.appendChild(elem('h4', '', 'Padrão das barras novas'));
      dado(alvo, 'Perfil', e.padrao && e.padrao.acabamento ? `${e.padrao.produto} ${e.padrao.acabamento}` : (e.padrao && e.padrao.produto) || '—');
      dado(alvo, 'Ligação dos cantos', `${e.ligacaoPadrao}°`);
    }

    // ---------- lista de peças ----------
    function trocaDasMarcadas(alvo, e) {
      alvo.appendChild(elem('h4', '', 'Trocar perfil e acabamento'));
      const barras = (cat().barras || []).map(x => x.produto);
      escolha(alvo, 'Novo perfil', [['', 'Escolha']].concat(barras.map(n => [n, n])), trocaLote.produto, v => {
        trocaLote.produto = v; trocaLote.acabamento = ''; trocaLote.altura = ''; trocaLote.largura = '';
        mostrar('lista');
      });
      escolhaAcabamento(alvo, 'Novo acabamento', trocaLote.produto, trocaLote.acabamento, v => { trocaLote.acabamento = v; });
      const semSecao = trocaLote.produto && !temSecao(e, trocaLote.produto);
      if (semSecao) {
        aviso(alvo, semDesenhoMsg(trocaLote.produto));
        entrada(alvo, 'Altura da seção (mm)', trocaLote.altura, v => { trocaLote.altura = v; });
        entrada(alvo, 'Largura da seção (mm)', trocaLote.largura, v => { trocaLote.largura = v; });
      }
      const b = botao(alvo, 'Trocar perfil e acabamento das marcadas', () => {
        const ids = [...marcadas].filter(i => est().barras.some(x => x.id === i)).sort((x, y) => x - y);
        const secao = semSecao ? { largura: trocaLote.largura, altura: trocaLote.altura } : undefined;
        const res = Estrutura.trocarProduto(est(), ids, trocaLote.produto, trocaLote.acabamento === '' ? null : trocaLote.acabamento, secao, ctx.secaoDe);
        if (res.ok) { marcadas.clear(); trocaLote.produto = ''; trocaLote.acabamento = ''; trocaLote.altura = ''; trocaLote.largura = ''; }
        aplicar(res);
      });
      const atualizar = () => { b.disabled = !marcadas.size || !trocaLote.produto; };
      atualizar();
      return atualizar;
    }
    function lista(alvo) {
      const e = est();
      for (const i of [...marcadas]) if (!e.barras.some(x => x.id === i)) marcadas.delete(i);
      if ((e.bloqueadas || []).length) botao(alvo, 'Desbloquear tudo', () => aplicar({ ok: true, estrutura: Estrutura.desbloquearTudo(est()) }), 'btn-mini mv-solta');
      let atualizarTroca = () => {};
      const grupos = [
        ['Barras', e.barras, nomeBarra],
        ['Vidros', e.vidros, v => `Vidro nº ${v.id} · ${v.produto}`],
        ['LED', e.leds, l => `LED nº ${l.id} · ${l.produto}`],
        ['Acessórios', e.acessorios, a => `Acessório nº ${a.id} · ${a.produto}`]
      ];
      for (const [titulo, pecas, nome] of grupos) {
        if (!(pecas || []).length) continue;
        alvo.appendChild(elem('h4', '', titulo));
        for (const p of pecas) {
          const linha = alvo.appendChild(elem('div', 'mv-linha'));
          const bloqueada = Estrutura.bloqueada(e, p.id);
          if (titulo === 'Barras') {
            marca(linha, `Marcar barra nº ${p.id}`, marcadas.has(p.id), v => {
              if (v) marcadas.add(p.id); else marcadas.delete(p.id);
              atualizarTroca();
            });
          }
          botao(linha, bloqueada ? `🔒 ${nome(p)}` : nome(p), () => ctx.selecionar(p.id), 'mv-item');
          if (bloqueada) botao(linha, `Desbloquear nº ${p.id}`, () => aplicar({ ok: true, estrutura: Estrutura.bloquear(est(), p.id, false) }), 'btn-mini mv-solta');
        }
      }
      if (!e.barras.length && !e.vidros.length && !e.leds.length && !e.acessorios.length) dica(alvo, 'Nenhuma peça ainda.');
      if (e.barras.length) atualizarTroca = trocaDasMarcadas(alvo, e);
    }

    // ---------- lista de materiais ----------
    function materiais(alvo) {
      const l = Materiais.listar(est(), ctx.secaoDe);
      if (l.perfis.length) {
        alvo.appendChild(elem('h4', '', 'Perfis'));
        for (const g of l.perfis) {
          alvo.appendChild(elem('strong', '', [g.produto, g.acabamento].filter(Boolean).join(' ')));
          alvo.appendChild(elem('p', 'mv-dica', `${g.barras} ${g.barras === 1 ? 'barra' : 'barras'} · ${decimal(g.metros)} m`));
          g.cortes.forEach(c => alvo.appendChild(elem('p', '', Materiais.textoCorte(c))));
        }
      }
      if (l.vidros.length) {
        alvo.appendChild(elem('h4', '', 'Vidros'));
        for (const g of l.vidros) {
          alvo.appendChild(elem('strong', '', [g.produto, g.espessura !== null ? `${g.espessura} mm` : null, g.montagem].filter(Boolean).join(' · ')));
          alvo.appendChild(elem('p', 'mv-dica', `${decimal(g.m2)} m²`));
          g.pecas.forEach(p => alvo.appendChild(elem('p', '', Materiais.textoVidro(p))));
        }
      }
      if (l.leds.length) {
        alvo.appendChild(elem('h4', '', 'LED'));
        l.leds.forEach(g => alvo.appendChild(elem('p', '', `${[g.produto, g.acabamento].filter(Boolean).join(' ')}: ${decimal(g.metros)} m`)));
      }
      if (l.acessorios.length) {
        alvo.appendChild(elem('h4', '', 'Acessórios'));
        l.acessorios.forEach(g => alvo.appendChild(elem('p', '', `${g.produto}: ${g.unidades} un.`)));
      }
      if (!l.perfis.length && !l.vidros.length && !l.leds.length && !l.acessorios.length) dica(alvo, 'Nenhuma peça na lista ainda.');
      if (l.pendencias.length || l.avisos.length) {
        alvo.appendChild(elem('h4', '', 'Pendências'));
        l.pendencias.forEach(p => aviso(alvo, p));
        l.avisos.forEach(a => aviso(alvo, a));
      }
      dica(alvo, RODAPE);
    }

    function mostrar(qual) {
      const corpo = no(IDS.corpo);
      corpo.replaceChildren();
      no(IDS.titulo).textContent = TITULOS[qual] || '';
      if (qual === 'peca') propriedades(corpo);
      else if (qual === 'estrutura') configuracoes(corpo);
      else if (qual === 'lista') lista(corpo);
      else if (qual === 'materiais') materiais(corpo);
    }

    return { mostrar };
  }

  return { ligar, acharPeca, mm, IDS, RODAPE };
});
