// ==========================================================================
// produtos_prontos.html — cadastro de modelos de produtos prontos (produtos_prontos.gerir).
// Rotas: GET/POST /produtos_prontos/modelos, GET/PUT /produtos_prontos/modelos/:id (com `versao`),
// POST .../:id/ativo e .../:id/duplicar, POST /produtos_prontos/testar (gerir + valores.ver), GET /produtos_prontos/produtos.
// A validação é a mesma do servidor (calculo/pp_definicao.js, carregado antes deste arquivo); o servidor confere de novo.
// Funções puras testadas no Node (test/produtos_prontos_tela.test.js); a tela fica no fim (só no navegador).
// Todo texto vindo do servidor entra por textContent/value: este arquivo não usa innerHTML.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const PPD = raiz.PPDefinicao || (noNode ? require('../calculo/pp_definicao') : null);
  const PPF = raiz.PPFormula || (noNode ? require('../calculo/pp_formula') : null);
  const lib = fabrica(raiz, PPD, PPF);
  if (noNode) module.exports = lib;
  else raiz.ProdutosProntos = lib;
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => lib.iniciar(raiz));
})(typeof self !== 'undefined' ? self : this, function (raiz, PPDefinicao, PPFormula) {
  'use strict';
  const MAX_ID = 30;
  const RESERVADAS = new Set([...(PPFormula ? PPFormula.PALAVRAS_RESERVADAS : []).map(p => p.toLowerCase()),
    ...Object.getOwnPropertyNames(Object.prototype).map(p => p.toLowerCase()), 'prototype']);
  const ROTULO_PAPEL = { perfil: 'Perfil', vidro: 'Vidro', chapa: 'Chapa', ferragem: 'Ferragem', eletrico: 'Elétrico', servico: 'Serviço' };
  const ROTULO_COBRANCA = { unidade: 'Unidade', metro: 'Metro', m2: 'm²' };
  const ROTULO_TIPO = { numero: 'Número', escolha: 'Escolha', simnao: 'Sim/Não' };
  const ATALHOS = [['unidade', 'Unidade'], ['altura', 'Altura'], ['largura', 'Largura'], ['perimetro', 'Perímetro'], ['area', 'Área']];

  // ---------------- funções puras ----------------
  // id de componente a partir do nome: minúsculas sem acento, "_" no lugar de espaço, começa com letra, até 30, "_2", "_3"… se repetir
  function idDoNome(nome, existentes) {
    const usados = new Set(Array.isArray(existentes) ? existentes : []);
    let base = String(nome == null ? '' : nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!base) base = 'c';
    else if (!/^[a-z]/.test(base) || RESERVADAS.has(base)) base = 'c_' + base;
    const cortar = (t, n) => t.slice(0, n).replace(/_+$/, '') || 'c';
    base = cortar(base, MAX_ID);
    if (!usados.has(base)) return base;
    for (let n = 2; ; n++) {
      const sufixo = '_' + n;
      const id = cortar(base, MAX_ID - sufixo.length) + sufixo;
      if (!usados.has(id)) return id;
    }
  }

  // a folga (mm) vai em cada medida preenchida pelo atalho; a quantidade digitada não se perde
  function aplicarAtalho(componente, atalho, folga) {
    const f = PPDefinicao.formulasDoAtalho(atalho, folga);
    const atuais = componente.formulas || {};
    return { ...componente, cobranca: f.cobranca,
      formulas: { ...atuais, quantidade: atuais.quantidade ? atuais.quantidade : f.quantidade, comprimento: f.comprimento, largura: f.largura } };
  }

  function componenteNovo(nome, existentes) {
    const base = { id: idDoNome(nome, existentes), nome: String(nome == null ? '' : nome), papel: 'ferragem', tipo: 'produto', origem: 'cadastro',
      produto: '', pergunta: '', acabamento: '', cor: '', cobranca: 'unidade',
      formulas: { quantidade: '1', comprimento: '', largura: '', espessura: '', condicao: '' } };
    return aplicarAtalho(base, 'unidade', 0);
  }

  function definicaoNova() {
    return { esquema: 1, medidas: { L: { min: 100, max: 3000, padrao: 1000 }, A: { min: 100, max: 3000, padrao: 1000 }, P: { usa: false } },
      perguntas: [], cores: [], calculos: [], componentes: [], frase: '' };
  }

  // texto de campo numérico: vazio = null; ponto ou vírgula decimal; o resto = NaN (a validação aponta)
  function lerNumero(t) {
    const s = String(t == null ? '' : t).trim();
    if (!s) return null;
    return /^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
  }

  const medidaTexto = c => {
    const m = [c.comprimento, c.largura, c.espessura].filter(v => v !== null && v !== undefined && v !== '');
    return m.length ? `${m.join(' × ')} mm` : '';
  };
  function linhasDoTeste(resposta) {
    const lista = resposta && Array.isArray(resposta.componentes) ? resposta.componentes : [];
    return lista.map(c => ({ nome: String(c.nome ?? ''), produto: String(c.produto ?? ''),
      quantidade: c.quantidade === undefined ? null : c.quantidade, medidas: medidaTexto(c),
      valor: c.valor === undefined ? null : c.valor, removido: c.removido === true }));
  }

  // os mesmos erros que o servidor daria, antes de enviar
  function errosDoModelo({ nome, percentual, definicao }) {
    const cab = PPDefinicao.validarCabecalho({ nome, percentual });
    const def = PPDefinicao.validarDefinicao(definicao);
    return [...(cab.ok ? [] : [cab.erro]), ...(def.ok ? [] : def.erros)];
  }

  // Onde mora um erro: lê o começo da mensagem (os mesmos textos que o servidor e o validador dão) e devolve a seção, o nome ou o
  // número do item e, nos componentes, o campo. A tela usa isto para pintar de vermelho o que a mensagem aponta.
  const MEDIDA_DO_ERRO = { 'Largura (L)': 'L', 'Altura (A)': 'A', 'Profundidade (P)': 'P' };
  const CAMPOS_DO_COMPONENTE = [['quantidade', 'quantidade'], ['comprimento', 'comprimento'], ['largura', 'largura'], ['espessura', 'espessura'],
    ['vidro é sempre', 'espessura'], ['condição', 'condicao'], ['condicao', 'condicao'], ['cobrança', 'cobranca'], ['papel', 'papel'],
    ['cores do modelo', 'cor'], ['produto', 'produto'], ['pergunta', 'produto'], ['tipo de componente', 'papel']];
  const CAMPOS_DA_PERGUNTA = [['código', 'codigo'], ['padrão', 'padrao'], ['opç', 'opcoes'], ['mínimo', 'minmax'], ['tipo', 'tipo']];
  function alvoDoErro(texto) {
    const t = String(texto || '');
    if (/^Frase:/.test(t)) return { secao: 'frase' };
    if (/^Percentual do modelo/.test(t)) return { secao: 'percentual' };
    if (/^(Informe o nome do modelo|Nome do modelo)/.test(t)) return { secao: 'nome' };
    for (const rotulo of Object.keys(MEDIDA_DO_ERRO)) if (t.startsWith(rotulo)) return { secao: 'medida', chave: MEDIDA_DO_ERRO[rotulo], rotulo };
    if (/^O modelo precisa de pelo menos um componente/.test(t)) return { secao: 'componentes' };
    const m = /^(Pergunta|Cor|Cálculo|Componente) (?:"([^"]+)"|(\d+))(?::|\s|$)/.exec(t);
    if (!m) return null;
    const secao = { Pergunta: 'pergunta', Cor: 'cor', 'Cálculo': 'calculo', Componente: 'componente' }[m[1]];
    const alvo = { secao };
    if (m[2]) alvo.nome = m[2]; else alvo.indice = Number(m[3]) - 1;
    const resto = t.slice(m[0].length).toLowerCase();
    const tabela = secao === 'componente' ? CAMPOS_DO_COMPONENTE : secao === 'pergunta' ? CAMPOS_DA_PERGUNTA : [];
    let melhor = -1;
    for (const [chave, campo] of tabela) {
      const pos = resto.indexOf(chave);
      if (pos >= 0 && (melhor < 0 || pos < melhor)) { melhor = pos; alvo.campo = campo; }
    }
    if (secao === 'calculo' && /fórmula|usa a variável|compar/.test(resto)) alvo.campo = 'formula';
    return alvo;
  }

  // o que pode entrar na frase do PDF, para a ajuda ao lado do campo
  function camposDaFrase(def) {
    const d = def || {};
    const usaP = !!(d.medidas && d.medidas.P && d.medidas.P.usa);
    const perguntas = (d.perguntas || []).map(p => p && p.codigo).filter(Boolean);
    const ids = (d.componentes || []).map(c => c && c.id).filter(Boolean);
    return ['{A}', '{L}', ...(usaP ? ['{P}'] : []), ...perguntas.map(c => `{${c}}`), ...perguntas.map(c => `[${c}: texto]`), ...ids.map(i => `[#${i}: texto]`)];
  }

  const medidaParaEnviar = t => {
    const n = lerNumero(t);
    return Number.isInteger(n) ? n : String(t == null ? '' : t).trim();
  };
  // corpo de POST /produtos_prontos/testar (nada é gravado): um item, sem cliente
  function corpoDoTeste({ percentual, definicao }, entradas) {
    const e = entradas || {};
    const usaP = !!(definicao && definicao.medidas && definicao.medidas.P && definicao.medidas.P.usa);
    const respostas = {};
    for (const p of (definicao && definicao.perguntas) || []) {
      if (!p || !p.codigo || !e.respostas || !Object.prototype.hasOwnProperty.call(e.respostas, p.codigo)) continue;
      const r = e.respostas[p.codigo];
      if (p.tipo === 'numero') { const n = lerNumero(r); respostas[p.codigo] = Number.isFinite(n) ? n : String(r == null ? '' : r).trim(); }
      else if (p.tipo === 'simnao') respostas[p.codigo] = r === true;
      else respostas[p.codigo] = String(r == null ? '' : r);
    }
    const cores = {};
    for (const [k, v] of Object.entries(e.cores || {})) cores[k] = String(v == null ? '' : v).trim();
    const item = { largura: medidaParaEnviar(e.L), altura: medidaParaEnviar(e.A), qtd: 1, pp: { respostas, cores } };
    if (usaP) item.profundidade = medidaParaEnviar(e.P);
    return { percentual: String(percentual == null ? '' : percentual).trim(), definicao, item };
  }

  // Num modelo já gravado, perguntas (código e tipo), opções e cores ficam travadas: orçamentos guardam esses códigos.
  // O servidor confere de novo (PUT); aqui é só para a tela deixar os campos em leitura.
  const AVISO_TRAVADO = 'Já usado em orçamentos: para mudar, duplique o modelo e inative este.';
  function travadosDe(def) {
    const t = new Set();
    for (const p of (def && def.perguntas) || []) {
      if (!p) continue;
      t.add(p);
      for (const o of Array.isArray(p.opcoes) ? p.opcoes : []) if (o) t.add(o);
    }
    for (const c of (def && def.cores) || []) if (c) t.add(c);
    return t;
  }

  const SEM_CONEXAO = 'Sem conexão. Tente de novo.';
  // erro da API -> o que a tela mostra; o formulário nunca é limpo por causa de um erro
  function mensagemDeErro(err) {
    const dados = (err && err.dados) || {};
    const status = err && err.status;
    if (status === 413) return { texto: 'O modelo ficou grande demais para enviar. Nada foi perdido na tela: reduza o que for mais longo (fórmulas, textos das opções, a frase, a quantidade de componentes ou de perguntas) e tente de novo.', lista: [], recarregar: false };
    if (status === 409 && dados.erro === 'alterado') return { texto: 'O modelo foi alterado por outra pessoa depois que você o abriu. Recarregue para ver a versão atual (o que você mudou aqui não é gravado).', lista: [], recarregar: true };
    if (status === 403) return { texto: 'Você não tem permissão para isso.', lista: [], recarregar: false };
    if (status === 503) return { texto: 'O banco de dados não respondeu. Tente de novo em instantes.', lista: [], recarregar: false };
    const lista = Array.isArray(dados.erros) ? dados.erros.map(String) : [];
    if (lista.length) return { texto: 'O servidor recusou o modelo:', lista, recarregar: false };
    if (err && err.message === SEM_CONEXAO) return { texto: SEM_CONEXAO, lista: [], recarregar: false };
    return { texto: (err && err.message) || 'Não foi possível concluir.', lista: [], recarregar: false };
  }

  const dinheiro = v => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—');
  const percentualTexto = v => (typeof v === 'number' && Number.isFinite(v) ? `${String(v).replace('.', ',')}%` : '—');

  // ============ TELA (só no navegador) ============
  function iniciar(win) {
    const doc = win.document;
    const $ = id => doc.getElementById(id);
    const C = win.EntregasComum;
    const { chamar } = C.criarApi(win);
    const toast = C.criarToast(doc, win);

    // elemento com texto por textContent; atributos por setAttribute; filhos em lista
    function el(tag, attrs, filhos) {
      const e = doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'texto') e.textContent = String(v);
        else if (k === 'valor') e.value = String(v);
        else if (k === 'classe') e.className = v;
        else if (k === 'marcado') e.checked = !!v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : String(v));
      }
      for (const f of [].concat(filhos || [])) if (f) e.appendChild(typeof f === 'string' ? doc.createTextNode(f) : f);
      return e;
    }
    const opcoes = (pares, atual) => pares.map(([v, t]) => el('option', { valor: v, texto: t, selected: v === atual }));
    const campo = (rotulo, controle, extra) => el('label', { classe: 'pp-campo' + (extra ? ' ' + extra : '') }, [el('span', { texto: rotulo }), controle]);
    const botaoMini = (texto, onclick, extra) => el('button', { type: 'button', classe: 'btn-mini' + (extra ? ' ' + extra : ''), texto, onclick });

    let modelos = [];
    let atual = null;        // { id, versao, ativo, nome, percentual, def, salvos: Set(ids de componentes já gravados) }
    let sujo = false;
    let salvando = false;
    const testeEntradas = { L: '', A: '', P: '', respostas: {}, cores: {} };
    const marcarSujo = () => { sujo = true; $('pp-status').textContent = 'Alterações não salvas.'; };

    // ---------- lista ----------
    async function carregarLista() {
      try {
        const r = await chamar('/produtos_prontos/modelos');
        modelos = Array.isArray(r.modelos) ? r.modelos : [];
        desenharLista();
      } catch (err) {
        const corpo = $('pp-lista');
        corpo.replaceChildren(el('p', { classe: 'vazio erro-msg', role: 'alert', texto: mensagemDeErro(err).texto }));
      }
    }
    function desenharLista() {
      const corpo = $('pp-lista');
      if (!modelos.length) { corpo.replaceChildren(el('p', { classe: 'vazio', texto: 'Nenhum modelo cadastrado. Use "Novo modelo".' })); return; }
      const linhas = modelos.map(m => el('tr', { classe: atual && atual.id === m.id ? 'pp-linha-aberta' : '' }, [
        el('td', {}, [el('button', { type: 'button', classe: 'pp-link', texto: m.nome, onclick: () => abrir(m.id) })]),
        el('td', {}, [el('span', { classe: 'selo ' + (m.ativo ? 'ok' : 'neutro'), texto: m.ativo ? 'Ativo' : 'Inativo' })]),
        el('td', { classe: 'num', texto: String(m.versao) }),
        el('td', { classe: 'num', texto: percentualTexto(m.percentual) }),
        el('td', { classe: 'pp-acoes' }, [
          botaoMini('Abrir', () => abrir(m.id)),
          botaoMini('Duplicar', () => pedirDuplicar(m)),
          botaoMini(m.ativo ? 'Inativar' : 'Ativar', () => alternarAtivo(m))
        ])
      ]));
      corpo.replaceChildren(el('table', {}, [
        el('thead', {}, [el('tr', {}, ['Modelo', 'Situação', 'Versão', 'Percentual', 'Ações'].map((t, i) => el('th', { classe: i === 2 || i === 3 ? 'num' : '', texto: t })))]),
        el('tbody', {}, linhas)
      ]));
    }
    const podeTrocar = () => !sujo || win.confirm('Há alterações não salvas neste modelo. Descartar?');

    // forcar: Recarregar depois de um 409 (descarta o que está na tela; o "sujo" só some se a leitura der certo)
    async function abrir(id, { forcar = false } = {}) {
      if (!forcar && !podeTrocar()) return;
      try {
        const r = await chamar(`/produtos_prontos/modelos/${encodeURIComponent(id)}`);
        const m = r.modelo;
        const def = { ...definicaoNova(), ...(m.definicao || {}) };
        atual = { id: m.id, versao: m.versao, ativo: m.ativo, nome: m.nome, percentual: m.percentual == null ? '' : String(m.percentual), def,
          salvos: new Set((def.componentes || []).map(c => c.id)), travados: m.travado === true ? travadosDe(def) : new Set() };
        mostrarEditor();
      } catch (err) { toast(mensagemDeErro(err).texto, 'erro'); }
    }
    function novo() {
      if (!podeTrocar()) return;
      atual = { id: null, versao: null, ativo: true, nome: '', percentual: '0', def: definicaoNova(), salvos: new Set(), travados: new Set() };
      mostrarEditor();
      $('pp-nome').focus();
    }
    async function alternarAtivo(m) {
      try {
        await chamar(`/produtos_prontos/modelos/${encodeURIComponent(m.id)}/ativo`, { metodo: 'POST', corpo: { ativo: !m.ativo } });
        toast(m.ativo ? 'Modelo inativado: não aparece mais para orçar.' : 'Modelo ativado.', 'ok');
        if (atual && atual.id === m.id) { atual.ativo = !m.ativo; $('pp-status').textContent = textoStatus(); }
        await carregarLista();
      } catch (err) { toast(mensagemDeErro(err).texto, 'erro'); }
    }

    // ---------- duplicar ----------
    let duplicando = null;
    function pedirDuplicar(m) {
      duplicando = m;
      $('pp-dup-nome').value = `${m.nome} (cópia)`.slice(0, PPDefinicao.LIMITES.nome);
      $('pp-dup-msg').textContent = '';
      $('pp-dlg-duplicar').showModal();
      $('pp-dup-nome').select();
    }
    async function confirmarDuplicar() {
      if (!duplicando) return;
      const nome = $('pp-dup-nome').value.trim();
      const cab = PPDefinicao.validarCabecalho({ nome, percentual: 0 });
      if (!cab.ok) { $('pp-dup-msg').textContent = cab.erro; return; }
      try {
        const r = await chamar(`/produtos_prontos/modelos/${encodeURIComponent(duplicando.id)}/duplicar`, { metodo: 'POST', corpo: { nome } });
        $('pp-dlg-duplicar').close();
        toast('Cópia criada (inativa até ser conferida).', 'ok');
        await carregarLista();
        if (r && r.id) abrir(r.id);
      } catch (err) { $('pp-dup-msg').textContent = mensagemDeErro(err).texto; }
    }

    // ---------- editor ----------
    function mostrarEditor() {
      sujo = false;
      Object.assign(testeEntradas, { L: '', A: '', P: '', respostas: {}, cores: {} });
      $('pp-editor').hidden = false;
      $('pp-testar').hidden = false;
      $('pp-titulo-editor').textContent = atual.id ? `Modelo: ${atual.nome}` : 'Novo modelo';
      $('pp-status').textContent = textoStatus();
      $('pp-nome').value = atual.nome;
      $('pp-percentual').value = atual.percentual;
      $('pp-frase').value = atual.def.frase || '';
      limparErros();
      limparResultadoTeste();
      desenharTudo();
      desenharLista();
      $('pp-editor').scrollIntoView({ block: 'start' });
    }
    const textoStatus = () => (atual.id ? `Versão ${atual.versao}${atual.ativo ? '' : ' · inativo'}${sujo ? ' · alterações não salvas' : ''}` : 'Ainda não salvo.');
    function desenharTudo() {
      desenharMedidas();
      desenharPerguntas();
      desenharCores();
      desenharCalculos();
      desenharComponentes();
      desenharCamposFrase();
      desenharEntradasTeste();
    }
    const def = () => atual.def;
    const todosOsCodigos = exceto => [
      ...def().perguntas.map(p => p.codigo), ...def().cores.map(c => c.codigo), ...def().calculos.map(c => c.codigo), ...def().componentes.map(c => c.id)
    ].filter(c => c && c !== exceto);

    // campo de texto ligado a obj[chave]; numero = guarda lerNumero
    function entrada(obj, chave, { numero = false, classe = '', aoMudar, rotulo, max, placeholder, somenteLeitura, titulo } = {}) {
      const v = obj[chave];
      return el('input', { type: 'text', classe: 'pp-in ' + classe, valor: v === undefined || v === null || Number.isNaN(v) ? '' : v, 'aria-label': rotulo,
        maxlength: max, placeholder, title: titulo, readonly: somenteLeitura, inputmode: numero ? 'decimal' : undefined, spellcheck: 'false',
        oninput: ev => { obj[chave] = numero ? lerNumero(ev.target.value) : ev.target.value; marcarSujo(); if (aoMudar) aoMudar(ev); } });
    }
    const travado = obj => !!atual && atual.travados.has(obj);
    const avisarTravado = () => toast(AVISO_TRAVADO, 'info');
    const remover = (lista, item, desenhar) => botaoMini('Remover', () => {
      if (travado(item)) { avisarTravado(); return; }
      const i = lista.indexOf(item);
      if (i >= 0) { lista.splice(i, 1); marcarSujo(); desenhar(); desenharCamposFrase(); desenharEntradasTeste(); }
    }, 'pp-remover');
    // sobe ou desce na lista (a ordem dos cálculos importa: cada um só enxerga os de cima)
    const mover = (lista, item, desenhar) => [
      botaoMini('↑', () => { const i = lista.indexOf(item); if (i > 0) { lista.splice(i - 1, 0, lista.splice(i, 1)[0]); marcarSujo(); desenhar(); } }, 'pp-seta'),
      botaoMini('↓', () => { const i = lista.indexOf(item); if (i >= 0 && i < lista.length - 1) { lista.splice(i + 1, 0, lista.splice(i, 1)[0]); marcarSujo(); desenhar(); } }, 'pp-seta')
    ];
    const atualizarDependentes = () => { desenharCamposFrase(); desenharEntradasTeste(); };

    function desenharMedidas() {
      const m = def().medidas;
      if (!m.P || typeof m.P !== 'object') m.P = { usa: false };
      const linha = (k, rotulo) => {
        const d = m[k];
        const ativo = k !== 'P' || d.usa;
        return el('tr', {}, [
          el('td', {}, k === 'P'
            ? [el('label', { classe: 'pp-check' }, [el('input', { type: 'checkbox', marcado: d.usa, onchange: ev => {
              m.P = ev.target.checked ? { usa: true, min: m.P.min ?? 1, max: m.P.max ?? 1000, padrao: m.P.padrao ?? 500 } : { usa: false };
              marcarSujo(); desenharMedidas(); atualizarDependentes(); } }), ` ${rotulo} (usa)`])]
            : [el('span', { texto: rotulo })]),
          ...['min', 'max', 'padrao'].map(c => el('td', {}, ativo
            ? [entrada(d, c, { numero: true, classe: 'pp-num', rotulo: `${rotulo}: ${c === 'padrao' ? 'padrão' : c === 'min' ? 'mínimo' : 'máximo'} (mm)` })]
            : [el('span', { classe: 'cinza', texto: '—' })]))
        ]);
      };
      $('pp-medidas').replaceChildren(el('div', { classe: 'tabela-wrap pp-wrap-curto' }, [el('table', { classe: 'pp-tabela-curta' }, [
        el('thead', {}, [el('tr', {}, ['Medida', 'Mínimo (mm)', 'Máximo (mm)', 'Padrão (mm)'].map(t => el('th', { texto: t })))]),
        el('tbody', {}, [linha('A', 'Altura (A)'), linha('L', 'Largura (L)'), linha('P', 'Profundidade (P)')])
      ])]));
    }

    function desenharPerguntas() {
      const lista = def().perguntas;
      const caixa = $('pp-perguntas');
      if (!lista.length) { caixa.replaceChildren(el('p', { classe: 'cinza', texto: 'Nenhuma pergunta. O vendedor responde as perguntas ao orçar (ex.: quantidade de gavetas, cor da luz).' })); return; }
      caixa.replaceChildren(...lista.map((p, i) => {
        const especifico = [];
        if (p.tipo === 'numero') {
          especifico.push(campo('Mínimo', entrada(p, 'min', { numero: true, classe: 'pp-num' })), campo('Máximo', entrada(p, 'max', { numero: true, classe: 'pp-num' })),
            campo('Padrão', entrada(p, 'padrao', { numero: true, classe: 'pp-num' })),
            el('label', { classe: 'pp-check' }, [el('input', { type: 'checkbox', marcado: p.inteiro === true, onchange: ev => { p.inteiro = ev.target.checked; marcarSujo(); } }), ' Só inteiro']));
        } else if (p.tipo === 'simnao') {
          especifico.push(el('label', { classe: 'pp-check' }, [el('input', { type: 'checkbox', marcado: p.padrao === true, onchange: ev => { p.padrao = ev.target.checked; marcarSujo(); } }), ' Padrão: sim']));
        } else if (p.tipo === 'escolha') {
          if (!Array.isArray(p.opcoes)) p.opcoes = [];
          const selPadrao = selectPadrao(p);
          especifico.push(campo('Padrão', selPadrao));
        }
        const cab = el('div', { classe: 'pp-pergunta-cab' }, [
          campo('Rótulo', entrada(p, 'rotulo', { max: PPDefinicao.LIMITES.rotulo, rotulo: 'Rótulo da pergunta' })),
          campo('Código', entrada(p, 'codigo', { classe: 'pp-cod', max: MAX_ID, aoMudar: atualizarDependentes, rotulo: 'Código da pergunta (usado nas fórmulas)', somenteLeitura: travado(p), titulo: travado(p) ? AVISO_TRAVADO : undefined })),
          campo('Tipo', el('select', { classe: 'pp-in', disabled: travado(p), title: travado(p) ? AVISO_TRAVADO : undefined, onchange: ev => {
            p.tipo = ev.target.value;
            if (p.tipo === 'numero') Object.assign(p, { min: p.min ?? 0, max: p.max ?? 10, padrao: typeof p.padrao === 'number' ? p.padrao : 0, inteiro: p.inteiro ?? true });
            else if (p.tipo === 'simnao') p.padrao = p.padrao === true;
            else { p.opcoes = Array.isArray(p.opcoes) ? p.opcoes : []; p.padrao = typeof p.padrao === 'string' ? p.padrao : ''; }
            marcarSujo(); desenharPerguntas(); desenharComponentes(); desenharEntradasTeste();
          } }, opcoes(PPDefinicao.TIPOS_PERGUNTA.map(t => [t, ROTULO_TIPO[t] || t]), p.tipo))),
          ...especifico,
          el('div', { classe: 'pp-fim' }, [...mover(lista, p, desenharPerguntas), remover(lista, p, () => { desenharPerguntas(); desenharComponentes(); })])
        ]);
        const bloco = el('div', { classe: 'pp-pergunta', 'aria-label': `Pergunta ${i + 1}` }, [cab]);
        if (p.tipo === 'escolha') bloco.appendChild(desenharOpcoes(p));
        return bloco;
      }));
    }
    // select "Padrão" da pergunta de escolha; refeito quando uma opção muda de código ou rótulo
    const selectsPadrao = new WeakMap();
    function selectPadrao(p) {
      const sel = el('select', { classe: 'pp-in', 'aria-label': 'Opção padrão', onchange: ev => { p.padrao = ev.target.value; marcarSujo(); } },
        [el('option', { valor: '', texto: '(escolha)' }), ...p.opcoes.filter(o => o.codigo).map(o => el('option', { valor: o.codigo, texto: o.rotulo || o.codigo, selected: o.codigo === p.padrao }))]);
      selectsPadrao.set(p, sel);
      return sel;
    }
    function atualizarPadrao(p) {
      const antigo = selectsPadrao.get(p);
      if (antigo && antigo.isConnected) antigo.replaceWith(selectPadrao(p));
    }
    function desenharOpcoes(p) {
      const redesenhar = () => { desenharPerguntas(); desenharEntradasTeste(); };
      const linhas = p.opcoes.map(o => el('tr', {}, [
        el('td', {}, [entrada(o, 'rotulo', { max: PPDefinicao.LIMITES.rotulo, rotulo: 'Rótulo da opção', aoMudar: () => atualizarPadrao(p) })]),
        el('td', {}, [entrada(o, 'codigo', { classe: 'pp-cod', max: MAX_ID, rotulo: 'Código da opção', somenteLeitura: travado(o), titulo: travado(o) ? AVISO_TRAVADO : undefined,
          aoMudar: () => { desenharEntradasTeste(); atualizarPadrao(p); } })]),
        el('td', {}, [entradaProduto(o, 'Produto da opção (opcional; obrigatório se um componente usa esta pergunta)')]),
        el('td', { classe: 'pp-acoes' }, [botaoMini('Remover', () => { if (travado(o)) { avisarTravado(); return; } p.opcoes.splice(p.opcoes.indexOf(o), 1); marcarSujo(); redesenhar(); }, 'pp-remover')])
      ]));
      return el('div', { classe: 'pp-opcoes' }, [
        el('div', { classe: 'tabela-wrap pp-wrap-curto' }, [el('table', {}, [
          el('thead', {}, [el('tr', {}, ['Opção', 'Código', 'Produto', ''].map(t => el('th', { texto: t })))]),
          el('tbody', {}, linhas.length ? linhas : [el('tr', {}, [el('td', { colspan: '4', classe: 'cinza', texto: 'Sem opções ainda.' })])])
        ])]),
        botaoMini('+ Opção', () => {
          const codigo = idDoNome(`opcao ${p.opcoes.length + 1}`, p.opcoes.map(x => x.codigo)).replace(/^c_/, '');
          p.opcoes.push({ codigo, rotulo: '', produto: '' }); marcarSujo(); redesenhar();
        })
      ]);
    }

    function desenharCores() {
      const lista = def().cores;
      const caixa = $('pp-cores');
      if (!lista.length) { caixa.replaceChildren(el('p', { classe: 'cinza', texto: 'Nenhuma cor. Cada cor aqui vira uma escolha do vendedor e pode ser ligada a componentes.' })); return; }
      caixa.replaceChildren(el('div', { classe: 'tabela-wrap pp-wrap-curto' }, [el('table', { classe: 'pp-tabela-curta' }, [
        el('thead', {}, [el('tr', {}, ['Rótulo', 'Código', ''].map(t => el('th', { texto: t })))]),
        el('tbody', {}, lista.map(c => el('tr', {}, [
          el('td', {}, [entrada(c, 'rotulo', { max: PPDefinicao.LIMITES.rotulo, rotulo: 'Rótulo da cor' })]),
          el('td', {}, [entrada(c, 'codigo', { classe: 'pp-cod', max: MAX_ID, rotulo: 'Código da cor', somenteLeitura: travado(c), titulo: travado(c) ? AVISO_TRAVADO : undefined, aoMudar: () => { desenharEntradasTeste(); atualizarSelectsDeCor(); } })]),
          el('td', { classe: 'pp-acoes' }, [remover(lista, c, () => { desenharCores(); desenharComponentes(); })])
        ])))
      ])]));
    }

    function desenharCalculos() {
      const lista = def().calculos;
      const caixa = $('pp-calculos');
      if (!lista.length) { caixa.replaceChildren(el('p', { classe: 'cinza', texto: 'Nenhum cálculo. Um cálculo guarda uma conta para usar em várias fórmulas (cada um só enxerga os de cima).' })); return; }
      caixa.replaceChildren(el('div', { classe: 'tabela-wrap pp-wrap-curto' }, [el('table', { classe: 'pp-tabela-curta' }, [
        el('thead', {}, [el('tr', {}, ['Código', 'Fórmula', ''].map(t => el('th', { texto: t })))]),
        el('tbody', {}, lista.map(c => el('tr', {}, [
          el('td', {}, [entrada(c, 'codigo', { classe: 'pp-cod', max: MAX_ID, rotulo: 'Código do cálculo' })]),
          el('td', {}, [entrada(c, 'formula', { classe: 'pp-formula', max: PPFormula.MAX_TAMANHO, rotulo: 'Fórmula do cálculo' })]),
          el('td', { classe: 'pp-acoes' }, [...mover(lista, c, desenharCalculos), remover(lista, c, desenharCalculos)])
        ])))
      ])]));
    }

    // ---------- componentes ----------
    function entradaProduto(obj, rotulo) {
      return el('input', { type: 'text', classe: 'pp-in pp-produto', valor: obj.produto || '', list: 'pp-produtos-lista', 'aria-label': rotulo,
        maxlength: 200, spellcheck: 'false', placeholder: 'buscar no cadastro',
        oninput: ev => { obj.produto = ev.target.value; marcarSujo(); buscarProdutos(ev.target.value); } });
    }
    let buscaTimer = null, ultimaBusca = null;
    function buscarProdutos(texto) {
      const t = String(texto || '').trim();
      if (t.length < 2 || t === ultimaBusca) return;
      win.clearTimeout(buscaTimer);
      buscaTimer = win.setTimeout(async () => {
        ultimaBusca = t;
        try {
          const r = await chamar(`/produtos_prontos/produtos?busca=${encodeURIComponent(t)}`);
          $('pp-produtos-lista').replaceChildren(...(r.produtos || []).map(p => el('option', { valor: p.nome, label: p.classe ? `${p.nome} (${p.classe})` : p.nome })));
        } catch { /* a lista de sugestões é só ajuda; o nome digitado continua valendo */ }
      }, 300);
    }
    const coresDoModelo = () => def().cores.filter(c => c.codigo).map(c => [c.codigo, c.rotulo || c.codigo]);
    function selectDeCor(c) {
      return el('select', { classe: 'pp-in pp-cor', 'aria-label': 'Cor do componente', onchange: ev => { c.cor = ev.target.value; marcarSujo(); } },
        [el('option', { valor: '', texto: '(sem cor)' }), ...opcoes(coresDoModelo(), c.cor)]);
    }
    function atualizarSelectsDeCor() {
      // os selects de cor se refazem sem redesenhar a tabela (o foco no campo de código da cor não se perde)
      const selects = $('pp-componentes').querySelectorAll('select.pp-cor');
      def().componentes.forEach((c, i) => { if (selects[i]) selects[i].replaceWith(selectDeCor(c)); });
    }
    function celulaOrigem(c) {
      const escolhas = def().perguntas.filter(p => p.tipo === 'escolha' && p.codigo).map(p => [p.codigo, p.rotulo || p.codigo]);
      const alvo = el('div', { classe: 'pp-origem-alvo' });
      const desenharAlvo = () => alvo.replaceChildren(c.origem === 'pergunta'
        ? el('select', { classe: 'pp-in', 'aria-label': 'Pergunta que escolhe o produto', onchange: ev => { c.pergunta = ev.target.value; marcarSujo(); } },
          [el('option', { valor: '', texto: '(pergunta)' }), ...opcoes(escolhas, c.pergunta)])
        : entradaProduto(c, 'Produto do componente'));
      desenharAlvo();
      return el('td', { classe: 'pp-origem' }, [
        el('select', { classe: 'pp-in', 'aria-label': 'De onde vem o produto', onchange: ev => { c.origem = ev.target.value; marcarSujo(); desenharAlvo(); } },
          opcoes([['cadastro', 'Cadastro'], ['pergunta', 'Pergunta']], c.origem)),
        alvo
      ]);
    }
    function celulaAtalho(c, linha) {
      const sel = el('select', { classe: 'pp-in', 'aria-label': 'Atalho de fórmula' }, opcoes(ATALHOS, ''));
      sel.insertBefore(el('option', { valor: '', texto: '(atalho)', selected: true }), sel.firstChild);
      const folga = el('input', { type: 'text', classe: 'pp-in pp-num', placeholder: 'folga mm', 'aria-label': 'Folga em mm (pode ser negativa)', inputmode: 'numeric' });
      return el('td', { classe: 'pp-atalho' }, [el('div', { classe: 'pp-atalho-caixa' }, [sel, folga, botaoMini('Aplicar', () => {
        if (!sel.value) { toast('Escolha um atalho.', 'info'); return; }
        try {
          const novoC = aplicarAtalho(c, sel.value, folga.value);
          c.cobranca = novoC.cobranca;
          c.formulas = novoC.formulas;
          marcarSujo();
          linha.replaceWith(linhaComponente(c));
        } catch (err) { toast(err.message, 'erro'); }
      })])]);
    }
    function linhaComponente(c) {
      if (!c.formulas || typeof c.formulas !== 'object') c.formulas = { quantidade: '1', comprimento: '', largura: '', espessura: '', condicao: '' };
      const salvo = atual.salvos.has(c.id);
      const celId = el('td', {}, [el('code', { classe: 'pp-id', texto: c.id || '—', title: salvo ? 'Id gravado: não muda mais (orçamentos usam este id).' : 'Gerado do nome até o modelo ser salvo.' })]);
      const nome = entrada(c, 'nome', { classe: 'pp-nome-comp', max: PPDefinicao.LIMITES.nome, rotulo: 'Nome do componente', aoMudar: () => {
        if (salvo) return;
        c.id = idDoNome(c.nome, todosOsCodigos(c.id));
        celId.firstChild.textContent = c.id;
        desenharCamposFrase();
      } });
      const vidro = c.papel === 'vidro';
      if (vidro) c.formulas.espessura = String(PPDefinicao.ESPESSURA_VIDRO_MM);
      const formula = (chave, rotulo) => el('td', {}, [entrada(c.formulas, chave, { classe: 'pp-formula', max: PPFormula.MAX_TAMANHO, rotulo })]);
      const linha = el('tr', {}, [
        el('td', {}, [nome]),
        celId,
        el('td', {}, [el('select', { classe: 'pp-in pp-papel', 'aria-label': 'Papel', onchange: ev => { c.papel = ev.target.value; marcarSujo(); linha.replaceWith(linhaComponente(c)); } },
          opcoes(PPDefinicao.PAPEIS.map(p => [p, ROTULO_PAPEL[p] || p]), c.papel))]),
        celulaOrigem(c),
        el('td', {}, [entrada(c, 'acabamento', { classe: 'pp-acab', max: 60, rotulo: 'Acabamento (opcional)' })]),
        el('td', {}, [selectDeCor(c)]),
        // (a célula do atalho entra aqui depois: ela precisa da própria linha para se redesenhar)
        el('td', {}, [el('select', { classe: 'pp-in pp-cobranca', 'aria-label': 'Cobrança', onchange: ev => { c.cobranca = ev.target.value; marcarSujo(); } },
          opcoes(PPDefinicao.COBRANCAS.map(k => [k, ROTULO_COBRANCA[k] || k]), c.cobranca))]),
        formula('quantidade', 'Fórmula da quantidade'),
        formula('comprimento', 'Fórmula do comprimento (mm)'),
        formula('largura', 'Fórmula da largura (mm)'),
        vidro ? el('td', {}, [el('input', { type: 'text', classe: 'pp-in pp-num', valor: String(PPDefinicao.ESPESSURA_VIDRO_MM), readonly: true, 'aria-label': 'Espessura: vidro é sempre 4 mm', title: 'Vidro é sempre 4 mm' })])
          : formula('espessura', 'Fórmula da espessura (mm, opcional)'),
        formula('condicao', 'Condição (vazia = sempre entra)'),
        el('td', { classe: 'pp-acoes' }, [...mover(def().componentes, c, desenharComponentes), remover(def().componentes, c, desenharComponentes)])
      ]);
      linha.insertBefore(celulaAtalho(c, linha), linha.children[6]);
      return linha;
    }
    function desenharComponentes() {
      const lista = def().componentes;
      const corpo = $('pp-componentes-corpo');
      corpo.replaceChildren(...(lista.length ? lista.map(linhaComponente)
        : [el('tr', {}, [el('td', { colspan: '14', classe: 'cinza', texto: 'Nenhum componente. Todo modelo precisa de pelo menos um.' })])]));
    }

    // ---------- frase ----------
    function desenharCamposFrase() {
      const campos = camposDaFrase(def());
      $('pp-frase-campos').replaceChildren(...campos.map(t => el('button', { type: 'button', classe: 'btn-mini pp-campo-frase', texto: t, title: 'Inserir na frase',
        onclick: () => inserirNaFrase(t) })));
    }
    function inserirNaFrase(t) {
      const area = $('pp-frase');
      const ini = area.selectionStart ?? area.value.length, fim = area.selectionEnd ?? area.value.length;
      area.value = area.value.slice(0, ini) + t + area.value.slice(fim);
      area.focus();
      area.selectionStart = area.selectionEnd = ini + t.length;
      def().frase = area.value;
      marcarSujo();
    }

    // ---------- erros ----------
    // Pinta de vermelho (o mesmo tom da caixa de erros) o item e o campo que cada mensagem aponta; clicar na mensagem leva até lá.
    let validacaoViva = null;   // título da última validação local: enquanto houver, a caixa e as marcas se atualizam sozinhas ao digitar
    let timerViva = null;
    const texto1 = v => String(v === undefined || v === null ? '' : v).trim();
    const doItem = (linha) => [...Array.from(linha.querySelectorAll('input')).filter(i => !i.closest('.pp-opcoes')).map(i => texto1(i.value)),
      ...Array.from(linha.querySelectorAll('.pp-id')).map(i => texto1(i.textContent))];
    function acharItem(itens, a) {
      if (a.nome) { const f = itens.find(x => doItem(x).some(v => v.slice(0, PPDefinicao.LIMITES.nome) === a.nome)); if (f) return f; }
      return a.indice !== undefined ? itens[a.indice] || null : null;
    }
    const porRotulo = (raiz, inicio) => Array.from(raiz.querySelectorAll('[aria-label]')).filter(x => x.getAttribute('aria-label').startsWith(inicio));
    const ROTULO_CAMPO_COMPONENTE = { quantidade: 'Fórmula da quantidade', comprimento: 'Fórmula do comprimento', largura: 'Fórmula da largura',
      espessura: 'Espessura', condicao: 'Condição', cor: 'Cor do componente', cobranca: 'Cobrança', papel: 'Papel' };
    function alvosDoErro(texto) {
      const a = alvoDoErro(texto);
      if (!a) return [];
      const item = x => (x ? [{ el: x, campo: false }] : []);
      const campo = xs => xs.filter(Boolean).map(x => ({ el: x, campo: true }));
      if (a.secao === 'frase') return campo([$('pp-frase')]);
      if (a.secao === 'nome') return campo([$('pp-nome')]);
      if (a.secao === 'percentual') return campo([$('pp-percentual')]);
      if (a.secao === 'componentes') return item($('pp-componentes'));
      if (a.secao === 'medida') return campo(porRotulo($('pp-medidas'), a.rotulo));
      const lista = { pergunta: '#pp-perguntas .pp-pergunta', cor: '#pp-cores tbody tr', calculo: '#pp-calculos tbody tr', componente: '#pp-componentes-corpo tr' }[a.secao];
      const linha = acharItem(Array.from(doc.querySelectorAll(lista)), a);
      if (!linha) return [];
      let dentro = [];
      if (a.secao === 'componente') {
        if (a.campo === 'produto') dentro = Array.from(linha.querySelectorAll('.pp-origem select, .pp-origem input'));
        else if (ROTULO_CAMPO_COMPONENTE[a.campo]) dentro = porRotulo(linha, ROTULO_CAMPO_COMPONENTE[a.campo]);
      } else if (a.secao === 'pergunta') {
        if (a.campo === 'codigo') dentro = Array.from(linha.querySelectorAll('input.pp-cod')).slice(0, 1);
        else if (a.campo === 'opcoes') dentro = Array.from(linha.querySelectorAll('.pp-opcoes input, .pp-opcoes select'));
      } else if (a.secao === 'calculo' && a.campo === 'formula') dentro = Array.from(linha.querySelectorAll('input.pp-formula'));
      return [...item(linha), ...campo(dentro)];
    }
    function desmarcarErros() {
      for (const x of $('pp-editor').querySelectorAll('.pp-erro-item, .pp-erro-campo')) x.classList.remove('pp-erro-item', 'pp-erro-campo');
    }
    function irPara(alvos) {
      const alvo = alvos.find(x => x.campo) || alvos[0];
      if (!alvo) return;
      alvo.el.scrollIntoView({ block: 'center' });
      const foco = /^(INPUT|SELECT|TEXTAREA)$/.test(alvo.el.tagName) ? alvo.el : alvo.el.querySelector('input, select, textarea');
      if (foco) foco.focus({ preventScroll: true });
    }
    function limparErros() {
      validacaoViva = null;
      clearTimeout(timerViva);
      desmarcarErros();
      $('pp-erros').hidden = true;
      $('pp-erros').replaceChildren();
    }
    function mostrarErros(texto, lista, recarregar, { rolar = true } = {}) {
      const caixa = $('pp-erros');
      desmarcarErros();
      const filhos = [el('p', { classe: 'pp-erros-titulo', texto })];
      if (lista && lista.length) {
        filhos.push(el('ul', {}, lista.map(e => {
          const alvos = alvosDoErro(e);
          for (const x of alvos) x.el.classList.add(x.campo ? 'pp-erro-campo' : 'pp-erro-item');
          return alvos.length
            ? el('li', {}, [el('button', { type: 'button', classe: 'pp-link pp-erro-ir', texto: e, title: 'Mostrar o que a mensagem aponta', onclick: () => irPara(alvos) })])
            : el('li', { texto: e });
        })));
      }
      if (recarregar) filhos.push(el('button', { type: 'button', classe: 'btn btn-secondary', texto: 'Recarregar', onclick: () => abrir(atual.id, { forcar: true }) }));
      caixa.replaceChildren(...filhos);
      caixa.hidden = false;
      if (rolar) caixa.scrollIntoView({ block: 'nearest' });
    }
    // erro da conferência local: fica vivo, e a caixa e as marcas se refazem enquanto a pessoa corrige
    function mostrarErrosLocais(titulo, erros) {
      mostrarErros(titulo, erros);
      validacaoViva = titulo;
    }
    function revalidarAoVivo() {
      if (!validacaoViva || !atual) return;
      clearTimeout(timerViva);
      timerViva = setTimeout(() => {
        if (!validacaoViva || !atual) return;
        const titulo = validacaoViva;
        lerCabecalho();
        const erros = errosDoModelo({ nome: atual.nome || 'Teste', percentual: atual.percentual, definicao: def() });
        if (!erros.length) { limparErros(); return; }
        mostrarErros(titulo, erros, false, { rolar: false });
        validacaoViva = titulo;
      }, 350);
    }

    // ---------- salvar ----------
    function lerCabecalho() {
      atual.nome = $('pp-nome').value;
      atual.percentual = $('pp-percentual').value;
      def().frase = $('pp-frase').value;
    }
    async function salvar() {
      if (!atual || salvando) return;
      lerCabecalho();
      const erros = errosDoModelo({ nome: atual.nome, percentual: atual.percentual, definicao: def() });
      if (erros.length) { mostrarErrosLocais('Corrija antes de salvar:', erros); return; }
      limparErros();
      salvando = true;
      $('btn-pp-salvar').disabled = true;
      const corpo = { nome: atual.nome.trim(), percentual: String(atual.percentual).trim(), definicao: def() };
      try {
        const r = atual.id
          ? await chamar(`/produtos_prontos/modelos/${encodeURIComponent(atual.id)}`, { metodo: 'PUT', corpo: { ...corpo, versao: atual.versao } })
          : await chamar('/produtos_prontos/modelos', { metodo: 'POST', corpo });
        atual.id = r.id;
        atual.versao = r.versao;
        atual.salvos = new Set(def().componentes.map(c => c.id));
        atual.travados = travadosDe(def());
        desenharPerguntas();
        desenharCores();
        sujo = false;
        $('pp-titulo-editor').textContent = `Modelo: ${atual.nome.trim()}`;
        $('pp-status').textContent = `Salvo. Versão ${atual.versao}${atual.ativo ? '' : ' · inativo'}`;
        toast('Modelo salvo.', 'ok');
        desenharComponentes();
        await carregarLista();
      } catch (err) {
        const m = mensagemDeErro(err);
        mostrarErros(m.texto, m.lista, m.recarregar);
      } finally {
        salvando = false;
        $('btn-pp-salvar').disabled = false;
      }
    }
    function fechar() {
      if (!podeTrocar()) return;
      atual = null; sujo = false;
      $('pp-editor').hidden = true;
      $('pp-testar').hidden = true;
      desenharLista();
    }

    // ---------- testar ----------
    function desenharEntradasTeste() {
      const d = def();
      const usaP = !!(d.medidas.P && d.medidas.P.usa);
      const medida = (k, rotulo) => {
        if (!testeEntradas[k] && d.medidas[k] && Number.isInteger(d.medidas[k].padrao)) testeEntradas[k] = String(d.medidas[k].padrao);
        return campo(rotulo, el('input', { type: 'text', classe: 'pp-in pp-num', inputmode: 'numeric', valor: testeEntradas[k],
          oninput: ev => { testeEntradas[k] = ev.target.value; } }));
      };
      const filhos = [medida('A', 'Altura (mm)'), medida('L', 'Largura (mm)')];
      if (usaP) filhos.push(medida('P', 'Profundidade (mm)'));
      for (const p of d.perguntas) {
        if (!p.codigo) continue;
        const r = testeEntradas.respostas;
        const rotulo = p.rotulo || p.codigo;
        if (p.tipo === 'simnao') {
          if (typeof r[p.codigo] !== 'boolean') r[p.codigo] = p.padrao === true;
          filhos.push(el('label', { classe: 'pp-check' }, [el('input', { type: 'checkbox', marcado: r[p.codigo], onchange: ev => { r[p.codigo] = ev.target.checked; } }), ` ${rotulo}`]));
        } else if (p.tipo === 'escolha') {
          const ops = (p.opcoes || []).filter(o => o.codigo);
          if (!ops.some(o => o.codigo === r[p.codigo])) r[p.codigo] = ops.some(o => o.codigo === p.padrao) ? p.padrao : '';
          filhos.push(campo(rotulo, el('select', { classe: 'pp-in', onchange: ev => { r[p.codigo] = ev.target.value; } },
            [el('option', { valor: '', texto: '(escolha)' }), ...opcoes(ops.map(o => [o.codigo, o.rotulo || o.codigo]), r[p.codigo])])));
        } else {
          if (r[p.codigo] === undefined || typeof r[p.codigo] === 'boolean') r[p.codigo] = Number.isFinite(p.padrao) ? String(p.padrao) : '';
          filhos.push(campo(rotulo, el('input', { type: 'text', classe: 'pp-in pp-num', inputmode: 'decimal', valor: r[p.codigo], oninput: ev => { r[p.codigo] = ev.target.value; } })));
        }
      }
      for (const c of d.cores) {
        if (!c.codigo) continue;
        filhos.push(campo(`Cor: ${c.rotulo || c.codigo}`, el('input', { type: 'text', classe: 'pp-in', maxlength: 80, placeholder: 'ex.: Preto', valor: testeEntradas.cores[c.codigo] || '',
          oninput: ev => { testeEntradas.cores[c.codigo] = ev.target.value; } })));
      }
      $('pp-teste-entradas').replaceChildren(...filhos);
    }
    function limparResultadoTeste() { $('pp-teste-resultado').replaceChildren(); }
    async function testar() {
      if (!atual) return;
      lerCabecalho();
      const erros = errosDoModelo({ nome: atual.nome || 'Teste', percentual: atual.percentual, definicao: def() });
      if (erros.length) { mostrarErrosLocais('Corrija o modelo antes de testar:', erros); return; }
      limparErros();
      const coresDoTeste = {};
      for (const c of def().cores) if (c.codigo) coresDoTeste[c.codigo] = testeEntradas.cores[c.codigo] || '';
      const corpo = corpoDoTeste({ percentual: atual.percentual, definicao: def() }, { ...testeEntradas, cores: coresDoTeste });
      const alvo = $('pp-teste-resultado');
      alvo.replaceChildren(el('p', { classe: 'cinza', texto: 'Calculando…' }));
      $('btn-pp-testar').disabled = true;
      try {
        desenharResultado(await chamar('/produtos_prontos/testar', { metodo: 'POST', corpo }));
      } catch (err) {
        const m = mensagemDeErro(err);
        alvo.replaceChildren(el('div', { classe: 'pp-teste-erro', role: 'alert' }, [el('p', { texto: m.texto }),
          ...(m.lista.length ? [el('ul', {}, m.lista.map(e => el('li', { texto: e })))] : [])]));
      } finally { $('btn-pp-testar').disabled = false; }
    }
    function desenharResultado(r) {
      const linhas = linhasDoTeste(r);
      const tabela = el('div', { classe: 'tabela-wrap pp-wrap-curto' }, [el('table', {}, [
        el('thead', {}, [el('tr', {}, ['Componente', 'Produto', 'Qtd', 'Medidas', 'Valor'].map((t, i) => el('th', { classe: i === 2 || i === 4 ? 'num' : '', texto: t })))]),
        el('tbody', {}, linhas.map(l => el('tr', { classe: l.removido ? 'pp-removido' : '' }, [
          el('td', { texto: l.nome }), el('td', { texto: l.produto }), el('td', { classe: 'num', texto: l.quantidade == null ? '—' : String(l.quantidade) }),
          el('td', { texto: l.medidas || '—' }), el('td', { classe: 'num', texto: dinheiro(l.valor) })
        ])))
      ])]);
      const linhaTotal = (rotulo, valor, destaque) => el('div', { classe: 'pp-total' + (destaque ? ' pp-total-preco' : '') }, [el('span', { texto: rotulo }), el('strong', { texto: valor })]);
      const filhos = [
        tabela,
        el('div', { classe: 'pp-frase-resultado' }, [el('span', { classe: 'pp-rotulo', texto: 'Frase no PDF' }), el('p', { texto: r.frase || '(vazia)' })]),
        el('div', { classe: 'pp-totais' }, [
          linhaTotal('Soma dos componentes (já com o percentual)', dinheiro(r.soma)),
          linhaTotal('Percentual do modelo', percentualTexto(r.percentual)),
          linhaTotal('Preço unitário (sem desconto de cliente)', dinheiro(r.unitario), true)
        ])
      ];
      if (Array.isArray(r.avisos) && r.avisos.length) filhos.push(el('ul', { classe: 'pp-avisos' }, r.avisos.map(a => el('li', { texto: String(a) }))));
      $('pp-teste-resultado').replaceChildren(...filhos);
    }

    // ---------- ligações fixas ----------
    $('btn-pp-novo').addEventListener('click', novo);
    $('btn-pp-atualizar').addEventListener('click', () => carregarLista());
    $('btn-pp-salvar').addEventListener('click', salvar);
    $('btn-pp-fechar').addEventListener('click', fechar);
    $('btn-pp-testar').addEventListener('click', testar);
    $('pp-nome').addEventListener('input', marcarSujo);
    $('pp-percentual').addEventListener('input', marcarSujo);
    $('pp-frase').addEventListener('input', ev => { if (atual) { def().frase = ev.target.value; marcarSujo(); } });
    $('btn-pp-add-pergunta').addEventListener('click', () => {
      const codigo = idDoNome(`pergunta ${def().perguntas.length + 1}`, todosOsCodigos());
      def().perguntas.push({ codigo, rotulo: '', tipo: 'numero', min: 0, max: 10, padrao: 0, inteiro: true });
      marcarSujo(); desenharPerguntas(); atualizarDependentes();
    });
    $('btn-pp-add-cor').addEventListener('click', () => {
      def().cores.push({ codigo: idDoNome(`cor ${def().cores.length + 1}`, todosOsCodigos()), rotulo: '' });
      marcarSujo(); desenharCores(); desenharEntradasTeste(); atualizarSelectsDeCor();
    });
    $('btn-pp-add-calculo').addEventListener('click', () => {
      def().calculos.push({ codigo: idDoNome(`calculo ${def().calculos.length + 1}`, todosOsCodigos()), formula: '' });
      marcarSujo(); desenharCalculos();
    });
    $('btn-pp-add-componente').addEventListener('click', () => {
      def().componentes.push(componenteNovo(`Componente ${def().componentes.length + 1}`, todosOsCodigos()));
      marcarSujo(); desenharComponentes(); desenharCamposFrase();
      const campos = $('pp-componentes-corpo').querySelectorAll('tr:last-child input');
      if (campos[0]) { campos[0].focus(); campos[0].select(); }
    });
    $('pp-dup-cancelar').addEventListener('click', () => $('pp-dlg-duplicar').close());
    $('pp-dup-confirmar').addEventListener('click', confirmarDuplicar);
    $('pp-dup-nome').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); confirmarDuplicar(); } });
    win.addEventListener('beforeunload', ev => { if (sujo) { ev.preventDefault(); ev.returnValue = ''; } });

    $('pp-editor').addEventListener('input', revalidarAoVivo);
    $('pp-editor').addEventListener('change', revalidarAoVivo);

    carregarLista();
  }

  return { idDoNome, componenteNovo, aplicarAtalho, linhasDoTeste, definicaoNova, lerNumero, errosDoModelo, alvoDoErro, camposDaFrase, corpoDoTeste, mensagemDeErro,
    travadosDe, AVISO_TRAVADO, iniciar };
});
