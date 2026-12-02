// ==========================================================================
// Frente "Produto pronto" na tela de orçamentos (orcamentos.html).
// Rotas usadas: GET /produtos_prontos/modelos?ativos=1, GET /produtos_prontos/modelos/:id, GET /produtos_prontos/produtos?busca=
// (itens acrescentados); o preço vem de POST /calcular_preco, chamado por calcularPrecoAutomatico em orcamentos.html.
// O cálculo é SÓ do servidor: aqui só se guardam as escolhas do vendedor (respostas, cores, ajustes, itens acrescentados)
// e a última resposta do servidor (componentes, frase, versão). O percentual do modelo nunca é guardado nem mostrado.
// Funções puras testadas no Node (test/pp_orcamento_tela.test.js); a parte de DOM fica em ligar() (só no navegador).
// Todo texto vindo do servidor entra por textContent/value: este arquivo não usa innerHTML.
// Regras: docs/regras/produtos-prontos.md
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ProdutoProntoTela = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FRENTE = 'Produto pronto';
  const ROTULO_PAPEL = { perfil: 'Perfil', vidro: 'Vidro', chapa: 'Chapa', ferragem: 'Ferragem', eletrico: 'Elétrico', servico: 'Serviço' };
  const ROTULO_COBRANCA = { unidade: 'Unidade', metro: 'Metro', m2: 'm²' };
  const MAX_EXTRAS = 20;

  const ehObjeto = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const tem = (o, k) => ehObjeto(o) && Object.prototype.hasOwnProperty.call(o, k);
  const copia = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  // inteiro positivo vindo de campo de texto ou número; o resto = null
  function inteiroPositivo(v) {
    if (typeof v === 'number') return Number.isInteger(v) && v > 0 ? v : null;
    if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) { const n = Number(v); return n > 0 ? n : null; }
    return null;
  }
  // quantidade/medida digitada: só dígitos vira número; vazio = ''; o resto fica como texto (o Livro de regras e o servidor recusam)
  function numeroOuTexto(v) {
    if (v === undefined || v === null) return '';
    if (typeof v === 'number') return v;
    const t = String(v).trim();
    if (t === '') return '';
    return /^\d+$/.test(t) ? Number(t) : t;
  }
  const reais = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const definicaoDe = estado => (estado && ehObjeto(estado.definicao) ? estado.definicao : {});
  const usaP = def => !!(def && def.medidas && def.medidas.P && def.medidas.P.usa);

  // ---------------- estado ----------------
  function respostaPadrao(p) {
    if (p.tipo === 'simnao') return p.padrao === true;
    if (p.tipo === 'escolha') {
      const opcoes = Array.isArray(p.opcoes) ? p.opcoes : [];
      return opcoes.some(o => o.codigo === p.padrao) ? p.padrao : (opcoes[0] ? opcoes[0].codigo : '');
    }
    return p.padrao === undefined || p.padrao === null ? '' : p.padrao;
  }
  function estadoInicial(modelo) {
    const definicao = copia(modelo && modelo.definicao) || {};
    const respostas = {};
    for (const p of definicao.perguntas || []) respostas[p.codigo] = respostaPadrao(p);
    return { modeloId: Number(modelo.id), versao: Number(modelo.versao), modeloNome: String(modelo.nome || ''), definicao,
      respostas, cores: {}, ajustes: [], extras: [], calculo: null, versaoSalva: null };
  }
  function medidasPadrao(definicao) {
    const m = (definicao && definicao.medidas) || {};
    const padrao = k => (m[k] && Number.isFinite(Number(m[k].padrao)) ? Number(m[k].padrao) : 0);
    return { L: padrao('L'), A: padrao('A'), P: usaP(definicao) ? padrao('P') : 0 };
  }
  // limite da medida no modelo (texto curto para mostrar ao lado do campo); null = o modelo não usa a medida
  function limiteDaMedida(definicao, k) {
    const m = definicao && definicao.medidas && definicao.medidas[k];
    if (!m || (k === 'P' && !m.usa)) return null;
    return { min: Number(m.min), max: Number(m.max), texto: `de ${m.min} a ${m.max} mm` };
  }
  // medida digitada fora do mínimo/máximo do modelo (vazio não conta: o cálculo nem é pedido)
  function medidaForaDoLimite(definicao, k, valor) {
    const lim = limiteDaMedida(definicao, k);
    const n = inteiroPositivo(valor);
    return !!(lim && n !== null && (n < lim.min || n > lim.max));
  }

  // ---------------- cálculo ----------------
  function payloadCalculo(estado, { clienteCodigo = '', cliente = '', qtd = 1, L, A, P } = {}) {
    if (!estado || !Number.isInteger(estado.modeloId) || estado.modeloId <= 0) return null;
    const def = definicaoDe(estado);
    const largura = inteiroPositivo(L), altura = inteiroPositivo(A);
    if (largura === null || altura === null) return null;
    let profundidade = 0;
    if (usaP(def)) { profundidade = inteiroPositivo(P); if (profundidade === null) return null; }
    return { frente: FRENTE, cliente, clienteCodigo, qtd: inteiroPositivo(qtd) || 1, largura, altura, profundidade, percentuais: '',
      pp: entradaParaGravar(estado) };
  }
  // guarda a resposta do servidor (sem soma nem percentual, que só quem gere modelos recebe)
  function aplicarCalculo(estado, resposta) {
    const r = resposta || {};
    const calculo = { componentes: Array.isArray(r.componentes) ? copia(r.componentes) : [], frase: typeof r.frase === 'string' ? r.frase : '',
      versao: Number(r.versao), modeloNome: typeof r.modeloNome === 'string' && r.modeloNome ? r.modeloNome : estado.modeloNome,
      avisos: Array.isArray(r.avisos) ? r.avisos.map(String) : [] };
    const salva = estado.versaoSalva;
    const avisoVersao = salva !== null && salva !== undefined && Number(salva) !== calculo.versao
      ? `O modelo mudou da versão ${salva} para a versão ${calculo.versao} desde que este item foi salvo: os componentes e o valor foram recalculados com a versão ${calculo.versao}. Confira antes de atualizar o item.`
      : '';
    return { estado: { ...estado, calculo }, avisoVersao };
  }
  // item salvo reaberto (antes de recalcular): o modelo já está noutra versão; o valor gravado continua até "Recalcular valor"
  // (atualizar o item sem recalcular é recusado pelo servidor com 409 'modelo_mudou')
  function avisoAoReabrir(estado) {
    if (!estado || estado.versaoSalva === null || estado.versaoSalva === undefined) return '';
    if (Number(estado.versaoSalva) === Number(estado.versao)) return '';
    return `Este item foi calculado com a versão ${estado.versaoSalva} do modelo, que hoje está na versão ${estado.versao}. ` +
      'O valor e os componentes mostrados são os gravados. Para atualizar o item, clique em "Recalcular valor" (vale a versão de hoje) e confira.';
  }

  // ---------------- escolhas do vendedor (cada uma devolve um estado novo) ----------------
  function respondida(estado, codigo, valor) {
    const p = (definicaoDe(estado).perguntas || []).find(x => x.codigo === codigo);
    let v = valor;
    if (p && p.tipo === 'simnao') v = valor === true;
    else if (p && p.tipo === 'numero') {
      const t = String(valor == null ? '' : valor).trim().replace(',', '.');
      v = /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : t;
    } else v = String(valor == null ? '' : valor);
    return { ...estado, respostas: { ...estado.respostas, [codigo]: v } };
  }
  function comCor(estado, codigo, nome) {
    return { ...estado, cores: { ...estado.cores, [codigo]: String(nome == null ? '' : nome).trim() } };
  }
  // mexe no ajuste de um componente; o ajuste que fica só com o id sai da lista
  function mudarAjuste(estado, id, mudar) {
    const lista = estado.ajustes.map(a => ({ ...a }));
    let a = lista.find(x => x.id === id);
    if (!a) { a = { id }; lista.push(a); }
    mudar(a);
    return { ...estado, ajustes: lista.filter(x => Object.keys(x).some(k => k !== 'id')) };
  }
  function ajustar(estado, id, { acabamento, quantidade } = {}) {
    return mudarAjuste(estado, id, a => {
      if (quantidade !== undefined) { const q = numeroOuTexto(quantidade); if (q === '') delete a.quantidade; else a.quantidade = q; }
      if (acabamento !== undefined) { if (acabamento === null) delete a.acabamento; else a.acabamento = String(acabamento).trim(); }
    });
  }
  const remover = (estado, id) => mudarAjuste(estado, id, a => { a.removido = true; });
  const restaurar = (estado, id) => mudarAjuste(estado, id, a => { delete a.removido; });
  const voltarRegra = (estado, id) => mudarAjuste(estado, id, a => { delete a.quantidade; delete a.acabamento; });
  // x1, x2…: sempre depois do maior em uso (um id tirado não volta enquanto a linha antiga ainda pode estar na tabela) e nunca o de um componente do modelo
  function idNovoDeExtra(estado) {
    const usados = new Set([...(definicaoDe(estado).componentes || []).map(c => c.id), ...estado.extras.map(x => x.id)]);
    let n = 1 + estado.extras.reduce((m, x) => { const r = /^x(\d+)$/.exec(x.id); return r ? Math.max(m, Number(r[1])) : m; }, 0);
    while (usados.has('x' + n)) n++;
    return 'x' + n;
  }
  function acrescentar(estado, extra = {}) {
    if (estado.extras.length >= MAX_EXTRAS) return estado;
    const x = { id: idNovoDeExtra(estado), produto: '', papel: 'ferragem', acabamento: '', cor: '', cobranca: 'unidade', quantidade: 1, comprimento: 0, largura: 0 };
    for (const k of ['produto', 'papel', 'acabamento', 'cor', 'cobranca']) if (typeof extra[k] === 'string') x[k] = extra[k].trim();
    for (const k of ['quantidade', 'comprimento', 'largura']) if (extra[k] !== undefined) x[k] = numeroOuTexto(extra[k]);
    if (!x.papel) x.papel = 'ferragem';
    return { ...estado, extras: [...estado.extras.map(e => ({ ...e })), x] };
  }
  function editarExtra(estado, id, campos = {}) {
    return { ...estado, extras: estado.extras.map(x => {
      if (x.id !== id) return { ...x };
      const n = { ...x };
      for (const k of ['produto', 'papel', 'acabamento', 'cor', 'cobranca']) if (campos[k] !== undefined) n[k] = String(campos[k] == null ? '' : campos[k]).trim();
      for (const k of ['quantidade', 'comprimento', 'largura']) if (campos[k] !== undefined) n[k] = numeroOuTexto(campos[k]);
      return n;
    }) };
  }
  const tirarExtra = (estado, id) => ({ ...estado, extras: estado.extras.filter(x => x.id !== id).map(x => ({ ...x })) });

  // ---------------- item da lista e gravação ----------------
  function itemDaTela(estado, { qtd = 1, valor = 0, obs = '', L, A, P } = {}) {
    const c = estado.calculo || {};
    return {
      frente: FRENTE, qtd: inteiroPositivo(qtd) || 1,
      altura: inteiroPositivo(A) || 0, largura: inteiroPositivo(L) || 0, profundidade: usaP(definicaoDe(estado)) ? (inteiroPositivo(P) || 0) : 0,
      soldas: 0, furos: { lista: [], lados: [], referenciaInvertida: false }, detalhes: {}, acessorios: [],
      valor: Number(valor) || 0, obs: String(obs || ''), descricao: c.frase || '',
      pp: { modeloId: estado.modeloId, versao: c.versao, modeloNome: c.modeloNome || estado.modeloNome,
        respostas: copia(estado.respostas) || {}, cores: copia(estado.cores) || {}, ajustes: copia(estado.ajustes) || [], extras: copia(estado.extras) || [],
        componentes: copia(c.componentes) || [], frase: c.frase || '' }
    };
  }
  // o que vai para POST /ped_orc/salvar e /calcular_preco (componentes e frase são do servidor, nunca da tela)
  function entradaParaGravar(pp) {
    if (!ehObjeto(pp)) return undefined;
    return { modeloId: pp.modeloId, versao: pp.versao, respostas: copia(pp.respostas) || {}, cores: copia(pp.cores) || {},
      ajustes: copia(pp.ajustes) || [], extras: copia(pp.extras) || [] };
  }
  // item salvo reaberto: as escolhas gravadas sobre o modelo de hoje (pergunta nova = padrão; pergunta que saiu some);
  // o cálculo mostrado é o gravado até alguém mexer ou clicar em "Recalcular valor"
  function estadoDoItem(item, modelo) {
    const base = estadoInicial(modelo);
    const pp = (item && item.pp) || {};
    const respostas = { ...base.respostas };
    for (const p of base.definicao.perguntas || []) if (tem(pp.respostas, p.codigo)) respostas[p.codigo] = pp.respostas[p.codigo];
    const versaoSalva = pp.versao === undefined || pp.versao === null ? null : Number(pp.versao);
    return { ...base, respostas, cores: ehObjeto(pp.cores) ? copia(pp.cores) : {},
      ajustes: Array.isArray(pp.ajustes) ? copia(pp.ajustes) : [], extras: Array.isArray(pp.extras) ? copia(pp.extras) : [],
      modeloNome: pp.modeloNome || base.modeloNome, versaoSalva,
      calculo: { componentes: Array.isArray(pp.componentes) ? copia(pp.componentes) : [], frase: pp.frase || (item && item.descricao) || '',
        versao: versaoSalva, modeloNome: pp.modeloNome || base.modeloNome, avisos: [] } };
  }

  // ---------------- tabela e lista ----------------
  function medidasTexto(c) {
    const dims = [c.comprimento, c.largura, c.espessura].map(Number).filter(v => Number.isFinite(v) && v > 0);
    return dims.length ? dims.join(' × ') + ' mm' : '—';
  }
  function produtoDoModelo(estado, c) {
    if (c.origem !== 'pergunta') return c.produto || '';
    const p = (definicaoDe(estado).perguntas || []).find(x => x.codigo === c.pergunta);
    const o = p && (p.opcoes || []).find(x => x.codigo === estado.respostas[c.pergunta]);
    return o ? o.produto || '' : '';
  }
  // linhas da tabela de componentes: a última resposta do servidor, com o que o vendedor acabou de mexer por cima
  // (removido/ajustado aparecem na hora); sem cálculo ainda, os componentes do modelo (para poder remover um que impede o cálculo)
  function linhasDaTabela(estado, { verValores = false } = {}) {
    if (!estado) return [];
    const ajuste = new Map(estado.ajustes.map(a => [a.id, a]));
    const doModelo = new Map((definicaoDe(estado).componentes || []).map(c => [c.id, c]));
    const marcar = (base, a) => ({ ...base, removido: !!(a && a.removido),
      ajustado: !!(a && (a.quantidade !== undefined || a.acabamento !== undefined)) });
    if (!estado.calculo) {
      const linhas = [...doModelo.values()].map(c => {
        const a = ajuste.get(c.id);
        return marcar({ id: c.id, nome: c.nome, produto: produtoDoModelo(estado, c), qtdTexto: '—', medidasTexto: '—', valorTexto: '',
          acabamento: a && a.acabamento !== undefined ? a.acabamento : c.acabamento || '', quantidade: a && a.quantidade !== undefined ? a.quantidade : '',
          podeAcabamento: !!(c.acabamento || (a && a.acabamento)), acrescentado: false }, a);
      });
      return linhas.concat(estado.extras.map(x => ({ id: x.id, nome: x.produto || 'Item acrescentado', produto: x.produto, qtdTexto: String(x.quantidade), medidasTexto: medidasTexto(x),
        valorTexto: '', acabamento: x.acabamento, quantidade: x.quantidade, podeAcabamento: false, removido: false, ajustado: false, acrescentado: true })));
    }
    return estado.calculo.componentes.map(c => {
      if (c.acrescentado) {
        return { id: c.id, nome: c.nome, produto: c.produto, qtdTexto: c.quantidade == null ? '—' : String(c.quantidade), medidasTexto: medidasTexto(c),
          valorTexto: verValores ? (c.valor == null ? '—' : reais(c.valor)) : '', acabamento: c.acabamento || '', quantidade: c.quantidade,
          podeAcabamento: false, removido: false, ajustado: false, acrescentado: true };
      }
      const a = ajuste.get(c.id);
      const def = doModelo.get(c.id);
      const linha = marcar({ id: c.id, nome: c.nome, produto: c.produto || '', qtdTexto: c.quantidade == null ? '—' : String(c.quantidade),
        medidasTexto: medidasTexto(c), valorTexto: '', acabamento: a && a.acabamento !== undefined ? a.acabamento : c.acabamento || '',
        quantidade: a && a.quantidade !== undefined ? a.quantidade : (c.quantidade == null ? '' : c.quantidade),
        podeAcabamento: !!((def && def.acabamento) || (a && a.acabamento) || c.acabamento), acrescentado: false }, a);
      linha.valorTexto = !verValores ? '' : linha.removido || c.valor == null ? '—' : reais(c.valor);
      return linha;
    });
  }
  function medidasDoCard(item) {
    const n = v => { const x = Number(v); return Number.isFinite(x) && x > 0 ? String(Math.round(x)) : '0'; };
    const p = Number(item && item.profundidade) > 0;
    return [item.largura, item.altura].concat(p ? [item.profundidade] : []).map(n).join(' × ') + ' mm';
  }

  // ======================= DOM (só no navegador) =======================
  // api = { obter(caminho) -> Promise<json> } (já autenticada); raiz = documento; verValores = função ou booleano; aoMudar = recalcula o preço
  function ligar({ api, raiz, verValores, aoMudar }) {
    const doc = raiz || document;
    const $ = id => doc.getElementById(id);
    const podeVerValores = () => (typeof verValores === 'function' ? !!verValores() : !!verValores);
    const mudou = () => { if (typeof aoMudar === 'function') aoMudar(); };
    let estado = null;
    let indisponivel = false;      // item reaberto cujo modelo não pôde ser lido (preencher): nada dele pode ser gravado
    let catalogos = { cores: [], acabamentos: [] };
    let modelosAtivos = null;      // [{ id, nome, versao }] ou null (ainda não carregado)
    let seqModelo = 0;
    let timerBusca = 0;

    function el(tag, props = {}, filhos = []) {
      const e = doc.createElement(tag);
      for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'texto') e.textContent = v;
        else if (k === 'classe') e.className = v;
        else if (k === 'valor') e.value = v;
        else if (k === 'aoClicar') e.addEventListener('click', v);
        else if (k === 'aoMudar') e.addEventListener('change', v);
        else if (k === 'aoDigitar') e.addEventListener('input', v);
        else if (v === true) e.setAttribute(k, '');
        else e.setAttribute(k, String(v));
      }
      for (const f of [].concat(filhos)) if (f !== null && f !== undefined) e.append(f);
      return e;
    }
    function opcoesDoSelect(sel, lista, atual, vazio) {
      sel.replaceChildren();
      if (vazio !== null) sel.append(el('option', { valor: '', texto: vazio || '— escolha —' }));
      const vistos = new Set();
      for (const [valor, texto] of lista) { if (vistos.has(valor)) continue; vistos.add(valor); sel.append(el('option', { valor, texto })); }
      // valor gravado fora da lista de hoje continua aparecendo (não some em silêncio)
      if (atual && !vistos.has(atual)) sel.append(el('option', { valor: atual, texto: atual }));
      sel.value = atual || '';
    }
    const pares = lista => lista.map(n => [n, n]);
    const medidasDigitadas = () => ({ L: $('pp-l').value.trim(), A: $('pp-a').value.trim(), P: $('pp-p').value.trim() });

    // ----- modelos -----
    // recarregar = true (ao escolher a frente): lê de novo, para um modelo ativado há pouco aparecer sem recarregar a página;
    // ao reabrir um item basta a lista que já houver
    async function carregarModelos(recarregar) {
      if (modelosAtivos && !recarregar) return modelosAtivos;
      try {
        const r = await api.obter('/produtos_prontos/modelos?ativos=1');
        modelosAtivos = Array.isArray(r && r.modelos) ? r.modelos.map(m => ({ id: Number(m.id), nome: String(m.nome || ''), ativo: m.ativo !== false })) : [];
      } catch {
        if (!modelosAtivos) avisar('Não foi possível carregar a lista de modelos. Troque de frente e volte para tentar de novo.');
        return modelosAtivos || [];
      }
      // a lista nova não pode tirar do select o modelo do item aberto (inativo continua com "(inativo)")
      const sel = $('pp-modelo');
      const aberto = estado && estado.modeloId && !modelosAtivos.some(m => m.id === estado.modeloId) && sel
        ? [...sel.options].find(o => o.value === String(estado.modeloId)) : null;
      desenharSelectModelos(estado ? estado.modeloId : '', aberto ? { id: estado.modeloId, nome: estado.modeloNome, ativo: false } : null);
      return modelosAtivos;
    }
    function desenharSelectModelos(selecionado, extra) {
      const sel = $('pp-modelo');
      const lista = (modelosAtivos || []).map(m => [String(m.id), m.nome]);
      if (extra && !lista.some(([v]) => v === String(extra.id))) lista.push([String(extra.id), extra.nome + (extra.ativo === false ? ' (inativo)' : '')]);
      opcoesDoSelect(sel, lista, '', modelosAtivos && !modelosAtivos.length && !extra ? '(nenhum modelo ativo)' : '— escolha o modelo —');
      sel.value = selecionado ? String(selecionado) : '';
    }
    async function lerModelo(id) {
      const r = await api.obter('/produtos_prontos/modelos/' + encodeURIComponent(id));
      if (!r || !ehObjeto(r.modelo) || !ehObjeto(r.modelo.definicao)) throw new Error('Modelo ilegível.');
      const { percentual, ...semPercentual } = r.modelo; // o % do modelo nunca fica na tela
      void percentual;
      return semPercentual;
    }
    async function abrirModelo(id) {
      const meu = ++seqModelo;
      estado = null;
      indisponivel = false;
      desenharTudo();
      mudou(); // sem modelo: o valor do item sai do campo na hora (nada de "Adicionar" com o preço do modelo anterior)
      if (!id) return;
      let modelo;
      try { modelo = await lerModelo(id); } catch { if (meu === seqModelo) avisar('Não foi possível abrir o modelo. Tente de novo.'); return; }
      if (meu !== seqModelo) return;
      estado = estadoInicial(modelo);
      const m = medidasPadrao(estado.definicao);
      $('pp-l').value = m.L || ''; $('pp-a').value = m.A || ''; $('pp-p').value = usaP(estado.definicao) ? (m.P || '') : '';
      desenharTudo();
      mudou();
    }
    async function preencher(item) {
      const meu = ++seqModelo;
      estado = null;
      indisponivel = false;
      desenharTudo();
      const id = item && item.pp && item.pp.modeloId;
      await carregarModelos();
      let modelo;
      try { modelo = await lerModelo(id); } catch {
        // sem o modelo o item não se reabre: a tela não deixa "Atualizar item" (indisponivel), nada é gravado deste estado
        if (meu === seqModelo) {
          indisponivel = true;
          avisar('⚠️ Modelo indisponível: não foi possível abrir o modelo deste item, então ele não pode ser alterado agora. Feche o item (nada muda nele) e abra de novo; se continuar, confira o modelo em Produtos prontos.');
        }
        return;
      }
      if (meu !== seqModelo) return;
      estado = estadoDoItem(item, modelo);
      desenharSelectModelos(modelo.id, modelo);
      $('pp-l').value = item.largura || ''; $('pp-a').value = item.altura || ''; $('pp-p').value = usaP(estado.definicao) ? (item.profundidade || '') : '';
      desenharTudo();
      desenharAvisos(avisoAoReabrir(estado));
    }
    function limpar() {
      seqModelo++;
      estado = null;
      indisponivel = false;
      clearTimeout(timerBusca);
      // só os ativos de novo (um modelo inativo só aparece ao reabrir item que já o usa)
      if (modelosAtivos) desenharSelectModelos('');
      else { const sel = $('pp-modelo'); if (sel) sel.value = ''; }
      ['pp-l', 'pp-a', 'pp-p'].forEach(i => { const e = $(i); if (e) e.value = ''; });
      desenharTudo();
    }

    // ----- desenho -----
    function avisar(texto) {
      const caixa = $('pp-aviso-versao');
      if (!caixa) return;
      caixa.replaceChildren(...(texto ? [el('p', { texto })] : []));
    }
    function desenharAvisos(avisoVersao) {
      const caixa = $('pp-aviso-versao');
      if (!caixa) return;
      const linhas = [];
      if (avisoVersao) linhas.push(el('p', { texto: '⚠️ ' + avisoVersao }));
      for (const a of (estado && estado.calculo && estado.calculo.avisos) || []) linhas.push(el('p', { texto: '⚠️ ' + a }));
      caixa.replaceChildren(...linhas);
    }
    function desenharMedidas() {
      const def = estado ? estado.definicao : null;
      for (const k of ['L', 'A', 'P']) {
        const campo = $('pp-' + k.toLowerCase()), dica = $('pp-' + k.toLowerCase() + '-lim');
        const lim = def ? limiteDaMedida(def, k) : null;
        const fora = def ? medidaForaDoLimite(def, k, campo.value) : false;
        if (dica) { dica.textContent = lim ? (fora ? 'Fora do modelo: use ' : '') + lim.texto : ''; dica.classList.toggle('pp-fora', fora); }
        campo.setAttribute('aria-invalid', fora ? 'true' : 'false');
        if (k === 'P') { const g = $('pp-p-grupo'); if (g) g.hidden = !(def && usaP(def)); }
      }
    }
    function desenharPerguntas() {
      const caixa = $('pp-perguntas');
      caixa.replaceChildren();
      if (!estado) return;
      for (const p of estado.definicao.perguntas || []) {
        const idCampo = 'pp-q-' + p.codigo;
        const atual = estado.respostas[p.codigo];
        if (p.tipo === 'simnao') {
          const chk = el('input', { type: 'checkbox', id: idCampo, aoMudar: e => { estado = respondida(estado, p.codigo, e.target.checked); mudou(); } });
          chk.checked = atual === true;
          caixa.append(el('div', { classe: 'form-group' }, [el('label', { texto: ' ' }), el('label', { classe: 'viz-check' }, [chk, ' ' + p.rotulo])]));
        } else if (p.tipo === 'escolha') {
          const sel = el('select', { id: idCampo, aoMudar: e => { estado = respondida(estado, p.codigo, e.target.value); mudou(); } });
          opcoesDoSelect(sel, (p.opcoes || []).map(o => [o.codigo, o.rotulo]), String(atual || ''), '— escolha —');
          caixa.append(el('div', { classe: 'form-group' }, [el('label', { for: idCampo, texto: p.rotulo }), sel]));
        } else {
          const inp = el('input', { type: 'text', id: idCampo, inputmode: p.inteiro ? 'numeric' : 'decimal', 'data-inteiro': !!p.inteiro, valor: atual === undefined ? '' : String(atual),
            aoDigitar: e => { estado = respondida(estado, p.codigo, e.target.value); mudou(); } });
          caixa.append(el('div', { classe: 'form-group' }, [el('label', { for: idCampo, texto: `${p.rotulo} (${p.min} a ${p.max})` }), inp]));
        }
      }
    }
    function desenharCores() {
      const caixa = $('pp-cores');
      caixa.replaceChildren();
      if (!estado) return;
      for (const c of estado.definicao.cores || []) {
        const idCampo = 'pp-cor-' + c.codigo;
        const sel = el('select', { id: idCampo, aoMudar: e => { estado = comCor(estado, c.codigo, e.target.value); mudou(); } });
        opcoesDoSelect(sel, pares(catalogos.cores), estado.cores[c.codigo] || '', '— escolha a cor —');
        caixa.append(el('div', { classe: 'form-group' }, [el('label', { for: idCampo, texto: c.rotulo }), sel]));
      }
    }
    function desenharTabela() {
      const tbody = $('pp-componentes').tBodies[0];
      tbody.replaceChildren();
      const frase = $('pp-frase');
      if (frase) frase.textContent = estado && estado.calculo && estado.calculo.frase ? 'Descrição no PDF: ' + estado.calculo.frase : '';
      if (!estado) return;
      const ver = podeVerValores();
      for (const l of linhasDaTabela(estado, { verValores: ver })) {
        const nome = el('td', {}, [l.nome, l.acrescentado ? el('span', { classe: 'pp-selo pp-selo-novo', texto: 'acrescentado' }) : null,
          l.ajustado ? el('span', { classe: 'pp-selo', texto: 'ajustado' }) : null, l.removido ? el('span', { classe: 'pp-selo', texto: 'removido' }) : null]);
        let acab = el('td', { texto: l.acabamento || '—' });
        let qtd = el('td', { texto: l.qtdTexto });
        const acoes = el('td', { classe: 'pp-acoes' });
        if (!l.acrescentado && !l.removido) {
          if (l.podeAcabamento) {
            const sel = el('select', { 'aria-label': `Acabamento de ${l.nome}`, aoMudar: e => { estado = ajustar(estado, l.id, { acabamento: e.target.value }); mudou(); } });
            opcoesDoSelect(sel, pares(catalogos.acabamentos), l.acabamento, '— sem acabamento —');
            acab = el('td', {}, [sel]);
          }
          qtd = el('td', {}, [el('input', { type: 'text', inputmode: 'numeric', 'data-inteiro': true, classe: 'pp-qtd', valor: String(l.quantidade),
            'aria-label': `Quantidade de peças de ${l.nome}`, title: 'Quantidade de peças (vazio = a regra do modelo)',
            aoMudar: e => { estado = ajustar(estado, l.id, { quantidade: e.target.value }); mudou(); } })]);
          if (l.ajustado) acoes.append(el('button', { type: 'button', classe: 'btn-mini', texto: 'Voltar à regra', title: 'Volta a quantidade e o acabamento para a regra do modelo',
            aoClicar: () => { estado = voltarRegra(estado, l.id); desenharTabela(); mudou(); } }));
          acoes.append(el('button', { type: 'button', classe: 'btn-mini', texto: 'Remover', title: 'Tira o componente do produto (fica riscado; não entra no preço nem na produção)',
            aoClicar: () => { estado = remover(estado, l.id); desenharTabela(); mudou(); } }));
        } else if (l.removido) {
          acoes.append(el('button', { type: 'button', classe: 'btn-mini', texto: 'Restaurar', aoClicar: () => { estado = restaurar(estado, l.id); desenharTabela(); mudou(); } }));
        }
        tbody.append(el('tr', { classe: l.removido ? 'pp-removido' : null }, [nome, el('td', { texto: l.produto || '—' }), acab, qtd,
          el('td', { texto: l.medidasTexto }), el('td', { 'data-perm': 'valores.ver', classe: 'pp-num', texto: l.valorTexto }), acoes]));
      }
    }
    function desenharExtras() {
      const caixa = $('pp-extras');
      caixa.replaceChildren();
      const btn = $('btn-pp-extra');
      if (btn) btn.disabled = !estado || estado.extras.length >= MAX_EXTRAS;
      if (!estado) return;
      for (const x of estado.extras) {
        const muda = campo => e => { estado = editarExtra(estado, x.id, { [campo]: e.target.value }); if (campo === 'cobranca') desenharExtras(); mudou(); };
        const produto = el('input', { type: 'text', list: 'pp-produtos-lista', classe: 'pp-x-produto', valor: x.produto, maxlength: 200, 'aria-label': 'Produto do cadastro',
          placeholder: 'Produto do cadastro', aoMudar: muda('produto'), aoDigitar: e => buscarProdutos(e.target.value) });
        const papel = el('select', { 'aria-label': 'Papel', aoMudar: muda('papel') });
        opcoesDoSelect(papel, Object.entries(ROTULO_PAPEL), x.papel, null);
        const acab = el('select', { 'aria-label': 'Acabamento', aoMudar: muda('acabamento') });
        opcoesDoSelect(acab, pares(catalogos.acabamentos), x.acabamento, '— sem acabamento —');
        const cor = el('select', { 'aria-label': 'Cor', aoMudar: muda('cor') });
        opcoesDoSelect(cor, pares(catalogos.cores), x.cor, '— sem cor —');
        const cobranca = el('select', { 'aria-label': 'Forma de cobrança', aoMudar: muda('cobranca') });
        opcoesDoSelect(cobranca, Object.entries(ROTULO_COBRANCA), x.cobranca, null);
        const numero = (campo, rotulo, classe) => el('div', { classe: 'form-group' }, [el('label', { texto: rotulo }),
          // o campo mostra exatamente o que está no estado (quantidade apagada fica vazia; medida 0 = vazio)
          el('input', { type: 'text', inputmode: 'numeric', 'data-inteiro': true, classe, valor: campo === 'quantidade' ? String(x.quantidade ?? '') : (x[campo] ? String(x[campo]) : ''),
            'aria-label': rotulo, aoMudar: muda(campo) })]);
        const grupo = (rotulo, controle) => el('div', { classe: 'form-group' }, [el('label', { texto: rotulo }), controle]);
        caixa.append(el('div', { classe: 'grid-form pp-extra' }, [
          grupo('Produto', produto), grupo('Papel', papel), grupo('Acabamento', acab), grupo('Cor', cor), grupo('Cobrança', cobranca),
          numero('quantidade', 'Qtd', 'pp-x-qtd'),
          x.cobranca === 'metro' || x.cobranca === 'm2' ? numero('comprimento', 'Comprimento (mm)', 'pp-x-comp') : null,
          x.cobranca === 'm2' ? numero('largura', 'Largura (mm)', 'pp-x-larg') : null,
          el('div', { classe: 'form-group' }, [el('label', { texto: ' ' }), el('button', { type: 'button', classe: 'btn-mini excluir', texto: 'Tirar',
            title: 'Tira este item acrescentado', aoClicar: () => { estado = tirarExtra(estado, x.id); desenharExtras(); mudou(); } })])
        ]));
      }
    }
    function buscarProdutos(texto) {
      clearTimeout(timerBusca);
      const q = String(texto || '').trim();
      if (q.length < 2) return;
      timerBusca = setTimeout(async () => {
        try {
          const r = await api.obter('/produtos_prontos/produtos?busca=' + encodeURIComponent(q));
          const lista = $('pp-produtos-lista');
          if (lista) lista.replaceChildren(...((r && r.produtos) || []).map(p => el('option', { valor: p.nome })));
        } catch { /* sem sugestões agora; o produto digitado vale e o servidor confere */ }
      }, 300);
    }
    function desenharTudo() {
      desenharMedidas(); desenharPerguntas(); desenharCores(); desenharTabela(); desenharExtras(); desenharAvisos('');
    }

    // ----- eventos fixos -----
    $('pp-modelo').addEventListener('change', e => abrirModelo(e.target.value));
    ['pp-l', 'pp-a', 'pp-p'].forEach(i => $(i).addEventListener('input', () => { desenharMedidas(); if (estado) mudou(); }));
    // o item acrescentado muda o produto: recalcula (o valor antigo sai do campo e "Adicionar" trava até o valor novo chegar)
    $('btn-pp-extra').addEventListener('click', () => { if (!estado) return; estado = acrescentar(estado, {}); desenharExtras(); mudou(); });

    return {
      carregarModelos,
      abrirModelo,
      preencher,
      limpar,
      estado: () => estado,
      indisponivel: () => indisponivel,
      definirCatalogos({ cores, acabamentos } = {}) {
        catalogos = { cores: Array.isArray(cores) ? cores.map(String) : [], acabamentos: Array.isArray(acabamentos) ? acabamentos.map(String) : [] };
        if (estado) { desenharCores(); desenharTabela(); desenharExtras(); }
      },
      payload: base => payloadCalculo(estado, { ...base, ...medidasDigitadas() }),
      aplicar(resposta) {
        if (!estado) return '';
        const r = aplicarCalculo(estado, resposta);
        estado = r.estado;
        desenharTabela();
        desenharAvisos(r.avisoVersao);
        return r.avisoVersao;
      },
      coletar(base = {}) {
        if (!estado) return { frente: FRENTE, qtd: inteiroPositivo(base.qtd) || 1, altura: 0, largura: 0, profundidade: 0, soldas: 0,
          furos: { lista: [], lados: [], referenciaInvertida: false }, detalhes: {}, acessorios: [], valor: 0, obs: String(base.obs || ''), descricao: '' };
        return itemDaTela(estado, { ...base, ...medidasDigitadas() });
      }
    };
  }

  return { FRENTE, estadoInicial, medidasPadrao, limiteDaMedida, medidaForaDoLimite, payloadCalculo, aplicarCalculo, avisoAoReabrir, respondida, comCor,
    ajustar, remover, restaurar, voltarRegra, acrescentar, editarExtra, tirarExtra, itemDaTela, entradaParaGravar, estadoDoItem,
    linhasDaTabela, medidasDoCard, ligar };
});
