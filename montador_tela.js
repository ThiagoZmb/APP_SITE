// ==========================================================================
// Montador de móveis: a camada em tela inteira de orcamentos.html (peças, quadro 3D, propriedades) e a lista de
// frentes no formulário. As contas são as de calculo/movel*.js; o preço continua só no formulário. Nada vai ao
// banco: o móvel em montagem é um rascunho neste navegador. Textos na tela só por textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode
    ? fabrica(require('./calculo/movel.js'), require('./calculo/movel_frentes.js'), require('./montador_envio.js'), require('./montador3d.js'), raiz)
    : fabrica(raiz.Movel, raiz.MovelFrentes, raiz.MontadorEnvio, raiz.Montador3D, raiz);
  if (noNode) module.exports = lib;
  else raiz.MontadorTela = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes, Envio, Cena, raiz) {
  'use strict';

  const CHAVE = 'montador_movel_rascunho';
  const FRENTES = ['Porta de giro', 'Porta basculante', 'Frente de gaveta'];
  const PECAS = [['lateral', 'Lateral'], ['tampo', 'Tampo'], ['base', 'Base'], ['prateleira', 'Prateleira'], ['divisoria', 'Divisória'], ['fundo', 'Fundo'], ['rodape', 'Rodapé'],
    ['divisaoH', 'Divisão de frentes (deitada)'], ['divisaoV', 'Divisão de frentes (em pé)'], ['porta', 'Porta'], ['gaveta', 'Gaveta'], ['basculante', 'Basculante']];
  const NOME_PECA = Object.fromEntries(PECAS);
  const NOME_FRENTE = { porta: 'Porta de giro', gaveta: 'Frente de gaveta', basculante: 'Porta basculante' };
  const DE_PORTA = ['reta', 'curva', 'superCurva'], DE_GAVETA = ['sobreposta', 'embutida'];
  const BORDAS = [['cima', 'Borda de cima'], ['baixo', 'Borda de baixo'], ['esq', 'Borda esquerda'], ['dir', 'Borda direita']];
  const LADOS_TAMPONADO = [['cima', 'Em cima'], ['baixo', 'Embaixo'], ['esquerdo', 'À esquerda'], ['direito', 'À direita']];
  const copia = o => JSON.parse(JSON.stringify(o));

  function ligar({ doc, armazem, deps }) {
    const no = id => doc.getElementById(id);
    const temWebgl = deps.webgl || (() => !!(raiz.Desenho3D && raiz.Desenho3D.webglDisponivel()));
    const confirmar = deps.confirmar || (t => raiz.confirm(t));
    const depois = deps.depois || (f => raiz.setTimeout(f, 0));
    let hist = null, sel = null, cena = null, abertas = false, verCotas = true, vista = 'frente';
    let previa = null, baseArraste = null, borda = null, guias = [];
    const envio = Envio.ligar({ doc, deps: { aplicar: async (g, memoria) => { fechar(); await deps.aplicar(g, memoria); } } });

    const atual = () => previa || (hist && hist.atual());
    const aviso = t => { no('mv-msg').textContent = t || ''; };

    function salvar() {
      if (!hist) return;
      try { armazem.setItem(CHAVE, Movel.serializar(hist.atual(), envio.feitos())); } catch (_) { /* sem armazenamento */ }
    }
    function commit(movel) {
      if (JSON.stringify(movel) !== JSON.stringify(hist.atual())) hist.aplicar(movel);
      if (typeof sel === 'number' && !movel.pecas.some(p => p.id === sel) && !movel.frentes.some(f => f.id === sel)) sel = null;
      atualizar();
      salvar();
    }
    // resultado de uma edição: aplica ou mostra o motivo e repõe o valor anterior
    function tentar(r) {
      if (r.ok) { aviso(''); commit(r.movel); }
      else { aviso(r.erro); depois(paineis); }
    }
    const mudar = fn => { const m = copia(hist.atual()); fn(m); return { ok: true, movel: m }; };
    function comNumero(texto, min, max, nome, fn) {
      const v = Movel.inteiro(texto);
      return v >= min && v <= max ? mudar(m => fn(m, v)) : { ok: false, erro: `Informe ${nome}: número inteiro de ${min} a ${max}.` };
    }

    // ---------- montagem dos controles ----------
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
    function campo(alvo, rotulo, controle) {
      const l = alvo.appendChild(elem('label', 'mv-campo'));
      l.appendChild(elem('span', '', rotulo));
      l.appendChild(controle);
      controle.id = controle.id || 'mvc-' + (alvo.id || '') + '-' + rotulo.replace(/\W+/g, '-');
      return controle;
    }
    function entrada(alvo, rotulo, valor, aoMudar) {
      const i = elem('input'); i.type = 'text'; i.setAttribute('inputmode', 'numeric'); i.value = String(valor);
      i.addEventListener('change', () => tentar(aoMudar(i.value)));
      return campo(alvo, rotulo, i);
    }
    function escolha(alvo, rotulo, opcoes, valor, aoMudar) {
      const s = elem('select');
      for (const [v, t] of opcoes) { const o = elem('option', '', t); o.value = String(v); s.appendChild(o); }
      s.value = String(valor);
      s.addEventListener('change', () => tentar(aoMudar(s.value)));
      return campo(alvo, rotulo, s);
    }
    function marca(alvo, rotulo, ligado, aoMudar) {
      const i = elem('input'); i.type = 'checkbox'; i.checked = !!ligado;
      i.addEventListener('change', () => tentar(aoMudar(i.checked)));
      return campo(alvo, rotulo, i);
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

    const nomeDaPeca = (m, id) => {
      const p = m.pecas.find(q => q.id === id);
      return p ? `${NOME_PECA[p.tipo]} nº ${id}` : 'Borda do móvel';
    };

    function propriedadesDaPeca(alvo, m, p) {
      const r = Movel.resolver(m), b = r.blocos.find(q => q.id === p.id), erro = r.erros.find(e => e.id === p.id);
      const eixo = Movel.eixoDe(p.tipo);
      alvo.appendChild(elem('h4', '', NOME_PECA[p.tipo]));
      if (erro) alvo.appendChild(elem('p', 'mv-aviso', erro.erro));
      const editar = nome => texto => Movel.editar(hist.atual(), p.id, nome, texto);
      if (eixo !== 'y') entrada(alvo, 'Altura (mm)', b ? b.y1 - b.y0 : '', editar('altura'));
      if (eixo !== 'x') entrada(alvo, 'Largura (mm)', b ? b.x1 - b.x0 : '', editar('largura'));
      if (eixo !== 'z') entrada(alvo, 'Profundidade (mm)', b ? b.z1 - b.z0 : '', editar('profundidade'));
      if (p.espessura) escolha(alvo, 'Espessura (mm)', Movel.ESPESSURAS.map(e => [e, String(e)]), p.espessura, editar('espessura'));
      const de = eixo === 'x' ? (p.pos.de === 'fim' ? 'Da direita' : 'Da esquerda') : eixo === 'y' ? (p.pos.de === 'fim' ? 'Do topo' : 'Do piso do móvel') : 'Do fundo';
      entrada(alvo, `${de} (mm)`, p.pos.mm, editar('posicao'));
      if (eixo !== 'z') entrada(alvo, 'Recuo na frente (mm)', p.recuoFrente, editar('recuoFrente'));
      if (p.tipo === 'tampo' || p.tipo === 'base') {
        escolha(alvo, 'Montagem', [['entre', 'Entre as laterais'], ['porCima', p.tipo === 'tampo' ? 'Por cima das laterais' : 'Por baixo das laterais']],
          p.ini.ref === 'caixa' && p.fim.ref === 'caixa' ? 'porCima' : 'entre', v => ({ ok: true, movel: Movel.junta(hist.atual(), p.tipo, v) }));
      }
      if (p.tipo === 'prateleira') marca(alvo, 'Divide a frente', p.divideFrente, v => mudar(n => { n.pecas.find(q => q.id === p.id).divideFrente = v; }));
    }

    function propriedadesDaFrente(alvo, m, f) {
      const medida = Frentes.medir(m).find(q => q.id === f.id);
      const tipos = f.tipo === 'gaveta' ? DE_GAVETA : DE_PORTA;
      const na = n => n.frentes.find(q => q.id === f.id);
      alvo.appendChild(elem('h4', '', NOME_FRENTE[f.tipo]));
      alvo.appendChild(elem('p', 'mv-medida', medida.erro ? medida.erro : `Altura ${medida.altura} × Largura ${medida.largura} mm`));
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
        escolha(alvo, `${rotulo}: presa em`, alvos, f.vao[lado], v => ({ ok: true, movel: Movel.prender(hist.atual(), f.id, lado, v === 'caixa' ? v : Number(v)) }));
      }
    }

    function propriedades(m) {
      const alvo = no('mv-propriedades');
      alvo.replaceChildren();
      const p = m.pecas.find(q => q.id === sel), f = m.frentes.find(q => q.id === sel);
      if (p || f) {
        if (p) propriedadesDaPeca(alvo, m, p); else propriedadesDaFrente(alvo, m, f);
        const acoes = alvo.appendChild(elem('div', 'mv-acoes'));
        botao(acoes, 'Duplicar', () => { const r = Movel.duplicar(hist.atual(), sel); sel = r.id; commit(r.movel); });
        botao(acoes, 'Apagar', apagar);
        botao(acoes, 'Ver a lista', () => { sel = null; atualizar(); });
        return;
      }
      alvo.appendChild(elem('h4', '', 'Peças do móvel'));
      alvo.appendChild(elem('p', 'mv-dica', 'Clique numa peça aqui ou no desenho para editar.'));
      const medidas = Frentes.medir(m);
      for (const q of m.frentes) {
        const d = medidas.find(x => x.id === q.id);
        botao(alvo, `${NOME_FRENTE[q.tipo]} nº ${q.id}: ${d.erro ? 'com erro' : `${d.altura} × ${d.largura}`}`, () => { sel = q.id; atualizar(); }, 'mv-item');
      }
      for (const q of m.pecas) botao(alvo, nomeDaPeca(m, q.id), () => { sel = q.id; atualizar(); }, 'mv-item');
    }

    function painelDoMovel(m) {
      const alvo = no('mv-movel');
      alvo.replaceChildren();
      const grupos = Frentes.agrupar(Frentes.medir(m));
      alvo.appendChild(elem('h4', '', 'Frentes'));
      if (!grupos.length) alvo.appendChild(elem('p', 'mv-dica', 'Solte uma porta, gaveta ou basculante num vão.'));
      grupos.forEach(g => {
        alvo.appendChild(elem('p', 'mv-medida', `${g.qtd} × ${g.frente}: ${g.altura} × ${g.largura}`));
        g.avisos.forEach(a => alvo.appendChild(elem('p', 'mv-aviso', a)));
      });
      botao(alvo, 'Levar ao orçamento', () => { fechar(); const l = no('mv-pendentes'); if (l.scrollIntoView) l.scrollIntoView({ block: 'center' }); }, 'btn-mini mv-levar').disabled = !grupos.length;

      alvo.appendChild(elem('h4', '', 'Móvel'));
      for (const [chave, rotulo] of [['altura', 'Altura (mm)'], ['largura', 'Largura (mm)'], ['profundidade', 'Profundidade (mm)']]) {
        entrada(alvo, rotulo, m[chave], texto => {
          const h = hist.atual();
          return Movel.redimensionar(h, { altura: h.altura, largura: h.largura, profundidade: h.profundidade, [chave]: texto });
        });
      }
      ferragem(alvo, 'Dobradiça das portas', 'Tampagem das portas (mm)', DE_PORTA, m.ferragem, null, (n, v) => { n.ferragem = v; });
      ferragem(alvo, 'Montagem das gavetas', 'Tampagem das gavetas (mm)', DE_GAVETA, m.ferragemGaveta, null, (n, v) => { n.ferragemGaveta = v; });
      entrada(alvo, 'Folga entre frentes (mm)', m.folgaEntre, t => comNumero(t, 0, 20, 'a folga entre frentes em mm', (n, v) => { n.folgaEntre = v; }));
      entrada(alvo, 'Folga da embutida em cada borda (mm)', m.folgaEmbutida, t => comNumero(t, 0, 20, 'a folga da embutida em mm', (n, v) => { n.folgaEmbutida = v; }));

      alvo.appendChild(elem('h4', '', 'Tamponamento'));
      const caber = r => r.ok ? Movel.redimensionar(r.movel, r.movel) : r;
      for (const [lado, rotulo] of LADOS_TAMPONADO) {
        const t = m.tamponado[lado];
        marca(alvo, rotulo, t.ligado, v => caber(mudar(n => { n.tamponado[lado].ligado = v; })));
        if (t.ligado) escolha(alvo, `${rotulo}: espessura (mm)`, Movel.ESPESSURAS.map(e => [e, String(e)]), t.espessura, v => caber(mudar(n => { n.tamponado[lado].espessura = Number(v); })));
      }
      entrada(alvo, 'Recuo da caixa interna (mm)', m.tamponado.recuo, t => caber(comNumero(t, 0, 100, 'o recuo em mm', (n, v) => { n.tamponado.recuo = v; })));

      alvo.appendChild(elem('h4', '', 'Rodapé'));
      marca(alvo, 'Com rodapé', !!m.rodape, v => mudar(n => { n.rodape = v ? { altura: 100, recuo: 50 } : null; }));
      if (m.rodape) {
        entrada(alvo, 'Altura do rodapé (mm)', m.rodape.altura, t => comNumero(t, 1, 1000, 'a altura do rodapé em mm', (n, v) => { n.rodape.altura = v; }));
        entrada(alvo, 'Recuo do rodapé (mm)', m.rodape.recuo, t => comNumero(t, 0, 500, 'o recuo do rodapé em mm', (n, v) => { n.rodape.recuo = v; }));
        alvo.appendChild(elem('p', 'mv-dica', `Altura total com rodapé: ${m.altura + m.rodape.altura} mm (não entra nas contas).`));
      }

      alvo.appendChild(elem('h4', '', 'Cores (só no desenho)'));
      for (const [chave, rotulo] of [['interior', 'Cor do MDF'], ['revestimento', 'Cor do revestimento e rodapé']]) {
        const i = elem('input'); i.type = 'color'; i.value = (m.cores && m.cores[chave]) || Cena.CORES[chave];
        i.addEventListener('change', () => tentar(mudar(n => { n.cores = { ...n.cores, [chave]: i.value }; })));
        campo(alvo, rotulo, i);
      }
    }

    function paineis() {
      if (!hist) return;
      const foco = doc.activeElement && doc.activeElement.id;
      propriedades(hist.atual());
      painelDoMovel(hist.atual());
      if (foco && /^mvc-/.test(foco)) { const n = doc.getElementById(foco); if (n && n.focus) n.focus(); }
    }

    function desenhar() {
      if (!cena || !hist) return;
      const m = atual(), frente = m.frentes.some(f => f.id === sel) ? sel : null;
      cena.desenhar(Cena.caixasDaCena(m, { abertas, selecionado: sel }), verCotas ? Cena.cotas(m) : [], guias, frente, Frentes.medir(m));
    }

    function pendentes() {
      if (!hist) return envio.definir([]);
      const medidas = Frentes.medir(hist.atual());
      envio.definir(Frentes.agrupar(medidas), medidas.filter(f => f.erro).length);
    }

    function atualizar() {
      no('mv-inicio').hidden = !!hist;
      no('mv-corpo').hidden = !hist;
      no('mv-desfazer').disabled = !(hist && hist.podeDesfazer());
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
      if (tipo === 'rodape') { sel = null; return tentar(mudar(n => { n.rodape = n.rodape || { altura: 100, recuo: 50 }; })); }
      if (NOME_FRENTE[tipo]) {
        const r = Frentes.adicionar(m, tipo, p.x, p.y);
        if (r.ok) sel = r.id;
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
      if (r.ok) sel = r.id;
      tentar(r);
    }
    function apagar() {
      if (!hist || sel === null) return;
      const m = Movel.apagar(hist.atual(), sel);
      sel = null;
      commit(m);
    }
    function desfazer() {
      if (!hist || !hist.podeDesfazer()) return;
      hist.desfazer(); sel = null; aviso('');
      atualizar(); salvar();
    }

    function paleta() {
      const alvo = no('mv-pecas');
      alvo.replaceChildren();
      alvo.appendChild(elem('p', 'mv-dica', 'Clique para inserir ou arraste até o desenho.'));
      for (const [tipo, rotulo] of PECAS) {
        let inicio = null, arrastou = false;
        const b = botao(alvo, rotulo, () => { if (!arrastou) inserir(tipo); arrastou = false; }, 'btn-mini mv-peca');
        b.addEventListener('pointerdown', e => { inicio = { x: e.clientX, y: e.clientY }; arrastou = false; try { b.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ } });
        b.addEventListener('pointerup', e => {
          if (!inicio || Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 8) { inicio = null; return; }
          inicio = null; arrastou = true;
          const r = no('mv-quadro').getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
          const p = cena && cena.ponto(e.clientX, e.clientY);
          if (p) inserir(tipo, p); else aviso('Para soltar no desenho, volte à vista de frente.');
        });
      }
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
    const avisosDaCena = {
      aoSelecionar(id) { sel = id; atualizar(); },
      aoArrastar(id, x, y, semIma) {
        baseArraste = baseArraste || hist.atual();
        const r = Movel.mover(baseArraste, id, x, y, 10 * (cena.mmPorPx() || 2), semIma);
        previa = r.movel; guias = r.guias;
        desenhar();
      },
      aoArrastarBorda(id, lado, x, y) {
        borda = { id, lado, x, y };
        const eixo = lado === 'esq' || lado === 'dir' ? 'x' : 'y';
        guias = [{ eixo, mm: borda[eixo] }];
        desenhar();
      },
      aoSoltar() {
        const movida = previa, b = borda;
        previa = null; baseArraste = null; borda = null; guias = [];
        if (movida) return commit(movida);
        if (b) {
          const ref = alvoDaBorda(hist.atual(), b);
          if (ref === null) { aviso('Solte a alça sobre uma peça ou na borda do móvel.'); return atualizar(); }
          aviso('');
          commit(Movel.prender(hist.atual(), b.id, b.lado, ref));
        }
      },
      aoErro(t) { aviso(t); }
    };

    // ---------- camada ----------
    function abrir() {
      no('mv-camada').hidden = false;
      if (doc.body) doc.body.style.overflow = 'hidden';
      aviso(''); no('mv-erro').textContent = '';
      if (!cena) {
        if (temWebgl()) {
          no('mv-quadro').replaceChildren();
          cena = (deps.criarCena || Cena.criar)(no('mv-quadro'), avisosDaCena);
          cena.vista(vista);
        } else {
          no('mv-quadro').replaceChildren(elem('p', 'mv-aviso', 'Este navegador não tem WebGL: o desenho 3D não está disponível. As peças, as propriedades e a lista continuam funcionando.'));
        }
      }
      atualizar();
    }
    function fechar() {
      no('mv-camada').hidden = true;
      if (doc.body) doc.body.style.overflow = '';
      if (cena) { cena.destruir(); cena = null; }
      previa = null; baseArraste = null; borda = null; guias = [];
    }

    no('mv-abrir').addEventListener('click', abrir);
    no('mv-fechar').addEventListener('click', fechar);
    no('mv-criar').addEventListener('click', () => {
      const r = Movel.novo({ altura: no('mv-altura').value, largura: no('mv-largura').value, profundidade: no('mv-profundidade').value, modelo: no('mv-modelo').value || 'caixote' });
      no('mv-erro').textContent = r.ok ? '' : r.erro;
      if (!r.ok) return;
      hist = Movel.historico(r.movel); sel = null;
      envio.restaurarFeitos([]);
      atualizar(); salvar();
    });
    no('mv-novo').addEventListener('click', () => {
      if (!confirmar('Começar um móvel novo? O móvel em montagem será descartado quando você criar o outro.')) return;
      hist = null; sel = null; aviso('');
      atualizar();
    });
    no('mv-frente').addEventListener('click', () => { vista = 'frente'; if (cena) cena.vista(vista); desenhar(); });
    no('mv-girar').addEventListener('click', () => { vista = 'livre'; if (cena) cena.vista(vista); desenhar(); });
    no('mv-abrir-frentes').addEventListener('click', () => { abertas = !abertas; no('mv-abrir-frentes').textContent = abertas ? 'Fechar frentes' : 'Abrir frentes'; desenhar(); });
    no('mv-cotas').addEventListener('click', () => { verCotas = !verCotas; desenhar(); });
    no('mv-desfazer').addEventListener('click', desfazer);
    if (doc.addEventListener) doc.addEventListener('keydown', e => {
      if (no('mv-camada').hidden) return;
      const digitando = /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');
      if (e.key === 'Escape') fechar();
      else if (!digitando && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); apagar(); }
      else if (!digitando && (e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'z') { e.preventDefault(); desfazer(); }
    });

    // rascunho: a lista de frentes volta ao formulário mesmo antes de abrir a camada
    no('mv-camada').hidden = true;
    let guardado = null;
    try { guardado = Movel.restaurar(armazem.getItem(CHAVE)); } catch (_) { guardado = null; }
    if (guardado) { hist = Movel.historico(guardado.movel); envio.restaurarFeitos(guardado.feitos); }
    paleta();
    atualizar();

    return {
      mostrar(frente) { no('mv-formulario').hidden = !FRENTES.includes(frente); },
      itemAdicionado(item) { envio.itemAdicionado(item); salvar(); }
    };
  }

  return { ligar, CHAVE };
});
