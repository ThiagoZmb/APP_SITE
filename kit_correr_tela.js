// ==========================================================================
// Kits de porta de correr na tela de orçamentos (quadro "Kit" da frente Portas de correr).
// Rotas: GET /kits_correr(?todos=1), GET /kits_correr/:id, POST /kits_correr, PUT /kits_correr/:id,
// POST /kits_correr/:id/renomear e /ativo. Quem preenche o formulário é orcamentos.html (deps.aplicar).
// Funções puras testadas no Node (test/kit_correr_tela.test.js); a parte de DOM fica em ligar().
// Todo texto entra por textContent/value: este arquivo não usa innerHTML.
// Regras: docs/regras/kits-correr.md
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.KitCorrerTela = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FRENTE = 'Porta de Correr';
  const ORIGEM_SIS = 'SISTEMA DE CORRER';
  const DETALHES = ['perfil', 'acabamento', 'cor', 'puxador', 'tipoPuxador', 'tipoPuxadorNativo', 'posicoesFolhas', 'acabPux', 'corPux',
    'tamanhoPux', 'revestimento', 'corRevest', 'divisor', 'divH', 'divV', 'pares', 'todaExt', 'sistema', 'transpasse', 'desempenador'];
  const ROTULOS = { 'f-perfil': 'Perfil', 'f-acab': 'Acabamento do perfil', 'f-cor': 'Cor do perfil', 'f-puxador': 'Puxador',
    'f-acab-pux': 'Acabamento do puxador', 'f-cor-pux': 'Cor do puxador', 'f-revest': 'Revestimento', 'f-cor-revest': 'Cor do revestimento',
    'f-divisor': 'Divisor', 'f-sistema': 'Sistema', acessorio: 'Acessório' };

  const texto = v => (v === undefined || v === null ? '' : String(v).trim());
  const numero = v => { const n = parseInt(v, 10); return Number.isInteger(n) && n > 0 ? n : 0; };

  // do item coletado na tela para o que o kit guarda (sem vão, larguras, furos nem dinheiro)
  function conteudoDoItem(item, { editadas = [] } = {}) {
    const d = (item && item.detalhes) || {};
    const detalhes = {};
    for (const k of DETALHES) {
      if (k === 'posicoesFolhas') detalhes[k] = Array.isArray(d[k]) ? d[k].map(texto) : [''];
      else if (k === 'divH' || k === 'divV') detalhes[k] = numero(d[k]);
      else if (k === 'pares' || k === 'todaExt' || k === 'desempenador') detalhes[k] = d[k] === true;
      else detalhes[k] = texto(d[k]);
    }
    if (detalhes.todaExt) detalhes.tamanhoPux = '';
    // linha do sistema só entra quando o vendedor mudou a quantidade; o tamanho dela depende do vão
    const acessorios = ((item && item.acessorios) || [])
      .filter(a => a.origem !== ORIGEM_SIS || editadas.includes(a.nome))
      .map(a => ({ nome: texto(a.nome), qtd: numero(a.qtd) || 1, tamanho: a.origem === ORIGEM_SIS ? 0 : numero(a.tamanho),
        origem: a.origem === ORIGEM_SIS ? ORIGEM_SIS : 'MANUAL' }));
    return { esquema: 1, qtd: numero(item && item.qtd) || 1, obs: texto(item && item.obs), detalhes, acessorios };
  }

  // item de edição entregue ao preencherForm da tela; o valor fica vazio para o motor calcular
  function itemDoKit(conteudo, { altura, largura } = {}) {
    const c = JSON.parse(JSON.stringify(conteudo || {}));
    const d = c.detalhes || {};
    const posicoes = Array.isArray(d.posicoesFolhas) && d.posicoesFolhas.length ? d.posicoesFolhas : [''];
    return { frente: FRENTE, qtd: c.qtd || 1, altura: numero(altura) || '', largura: numero(largura) || '', valor: '', obs: c.obs || '',
      furos: { lista: [], lados: [] }, complementos: [], acessorios: c.acessorios || [],
      detalhes: { ...d, posicoesFolhas: posicoes, posicao: posicoes[0] || '', largurasFolhas: [] } };
  }

  function formTemMontagem(item) {
    const d = (item && item.detalhes) || {};
    return ['perfil', 'puxador', 'revestimento', 'divisor', 'transpasse'].some(k => !!texto(d[k]))
      || (!!texto(d.sistema) && d.sistema !== 'Sem sistema') || !!texto(item && item.obs) || numero(item && item.qtd) > 1
      || ((item && item.acessorios) || []).some(a => a.origem !== ORIGEM_SIS);
  }

  function separarAcessorios(acessorios, permitidos) {
    const ok = new Set(permitidos || []);
    const validos = [], faltas = [];
    for (const a of acessorios || []) {
      if (a.origem === ORIGEM_SIS || ok.has(a.nome)) validos.push(a); else faltas.push(a.nome);
    }
    return { validos, faltas };
  }

  function textoFaltas(faltas) {
    if (!faltas || !faltas.length) return '';
    return ['Ficou de fora do kit:', ...faltas.map(f => `• ${ROTULOS[f.campo] || f.campo}: ${f.texto}`)].join('\n');
  }

  // ---------------- tela ----------------
  // api.obter(caminho) -> json; api.enviar(metodo, caminho, corpo) -> { status, json }
  // deps.coletar() -> { item, editadas }; deps.aplicar(item) -> Promise<faltas>; deps.contexto() -> texto que muda ao trocar de frente,
  // cliente ou item aberto; deps.reservar() -> false se o formulário está sendo preenchido ou conferido; senão trava até deps.liberar()
  function ligar({ api, deps, raiz }) {
    const doc = raiz || document;
    const $ = id => doc.getElementById(id);
    const select = $('kit-select'), btSalvar = $('kit-salvar'), btGerenciar = $('kit-gerenciar'), aviso = $('kit-aviso');
    if (!select) return null;
    let ocupado = false, carregado = false;

    const el = (tag, classe, t) => { const e = doc.createElement(tag); if (classe) e.className = classe; if (t !== undefined) e.textContent = t; return e; };
    const botao = (t, classe) => { const b = el('button', classe, t); b.type = 'button'; return b; };
    const avisar = t => { if (!aviso) return; aviso.textContent = t || ''; aviso.hidden = !t; };
    const erroDe = (r, padrao) => (r && r.json && r.json.error) || padrao;

    function janela(titulo) {
      const fundo = el('div', 'dp-fundo'), caixa = el('div', 'dp-caixa kit-caixa');
      caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true'); caixa.setAttribute('aria-label', titulo);
      caixa.appendChild(el('div', 'dp-titulo', titulo));
      fundo.appendChild(caixa); doc.body.appendChild(fundo);
      const anterior = doc.activeElement;
      const fechar = () => { fundo.remove(); if (anterior && anterior.focus) anterior.focus(); };
      return { fundo, caixa, fechar };
    }
    function pedirNome(titulo, inicial) {
      return new Promise(ok => {
        const j = janela(titulo);
        const campo = el('input', 'dp-data'); campo.type = 'text'; campo.maxLength = 80; campo.value = inicial || '';
        campo.setAttribute('aria-label', 'Nome do kit');
        const acoes = el('div', 'dp-acoes'), nao = botao('Cancelar', 'dp-btn'), sim = botao('Salvar', 'dp-btn dp-btn-ok');
        const fim = v => { j.fechar(); ok(v); };
        nao.addEventListener('click', () => fim(null));
        sim.addEventListener('click', () => { if (campo.value.trim()) fim(campo.value.trim()); else campo.focus(); });
        j.caixa.addEventListener('keydown', e => { if (e.key === 'Escape') fim(null); if (e.key === 'Enter' && e.target === campo) { e.preventDefault(); sim.click(); } });
        acoes.append(nao, sim); j.caixa.append(campo, acoes); campo.focus(); campo.select();
      });
    }

    async function carregar(escolhido) {
      try {
        const { kits } = await api.obter('/kits_correr');
        select.replaceChildren();
        const op = (v, t) => { const o = el('option', '', t); o.value = v; return o; };
        select.appendChild(op('', kits.length ? 'Escolha um kit…' : '(nenhum kit salvo)'));
        for (const k of kits) select.appendChild(op(String(k.id), k.nome));
        select.value = escolhido && kits.some(k => k.id === escolhido) ? String(escolhido) : '';
        carregado = true;
      } catch { select.replaceChildren(); const o = el('option', '', 'Kits indisponíveis'); o.value = ''; select.appendChild(o); carregado = false; }
    }

    async function comTrava(fn) {
      if (ocupado) return;
      ocupado = true; [select, btSalvar, btGerenciar].forEach(b => { if (b) b.disabled = true; });
      try { await fn(); }
      catch { alert('Não foi possível concluir agora. Confira a conexão e tente de novo.'); }
      finally { ocupado = false; [select, btSalvar, btGerenciar].forEach(b => { if (b) b.disabled = false; }); }
    }

    const aplicar = () => comTrava(async () => {
      const id = Number(select.value);
      if (!id) return;
      // não aplicou: a lista volta ao início, para o mesmo kit poder ser escolhido de novo
      let aplicado = false;
      const desfazer = () => { if (!aplicado) select.value = ''; };
      if (!deps.reservar()) { desfazer(); alert('Aguarde a tela terminar de carregar o item e escolha o kit de novo.'); return; }
      try {
        const antes = deps.contexto();
        const { kit } = await api.obter('/kits_correr/' + id);
        if (deps.contexto() !== antes) return; // trocou de frente, cliente ou item enquanto o kit vinha
        const { item } = deps.coletar();
        if (formTemMontagem(item) && !confirm(`Aplicar o kit "${kit.nome}" substitui o que está preenchido nesta porta (o vão é mantido). Continuar?`)) return;
        avisar('');
        const faltas = await deps.aplicar(itemDoKit(kit.conteudo, { altura: item.altura, largura: item.largura }));
        aplicado = true;
        avisar(textoFaltas(faltas));
      } finally { desfazer(); deps.liberar(); }
      if (aplicado && deps.focarMedida) deps.focarMedida(); // o vendedor segue digitando o vão
    });

    const salvar = () => comTrava(async () => {
      const { item, editadas } = deps.coletar();
      const conteudo = conteudoDoItem(item, { editadas });
      if (!conteudo.detalhes.perfil) { alert('Escolha o perfil antes de salvar o kit.'); return; }
      const atual = select.value ? select.options[select.selectedIndex].textContent : '';
      const nome = await pedirNome('Salvar como kit', atual);
      if (!nome) return;
      let r = await api.enviar('POST', '/kits_correr', { nome, conteudo });
      if (r.status === 409 && r.json.erro === 'nome_repetido' && r.json.id) {
        if (!confirm(`Já existe um kit chamado "${nome}". Substituir o conteúdo dele pelo que está na tela?`)) return;
        r = await api.enviar('PUT', '/kits_correr/' + r.json.id, { versao: r.json.versao, conteudo });
      }
      if (r.status !== 200 && r.status !== 201) { alert(erroDe(r, 'Não foi possível salvar o kit.')); return; }
      await carregar(r.json.id);
      avisar(select.value ? `Kit "${nome}" salvo.` : `Kit "${nome}" salvo, mas está desativado: ative em Gerenciar.`);
    });

    const gerenciar = () => comTrava(async () => {
      const j = janela('Gerenciar kits');
      const lista = el('div', 'kit-lista'), acoes = el('div', 'dp-acoes'), sair = botao('Fechar', 'dp-btn');
      const fechar = () => { j.fechar(); carregar(Number(select.value)); };
      sair.addEventListener('click', fechar);
      j.caixa.addEventListener('keydown', e => { if (e.key === 'Escape') fechar(); });
      acoes.appendChild(sair); j.caixa.append(lista, acoes);
      async function desenhar() {
        const { kits } = await api.obter('/kits_correr?todos=1');
        lista.replaceChildren();
        if (!kits.length) lista.appendChild(el('div', 'dp-sub', 'Nenhum kit salvo ainda.'));
        for (const k of kits) {
          const linha = el('div', 'kit-linha' + (k.ativo ? '' : ' kit-inativo'));
          const renomear = botao('Renomear', 'dp-btn'), ativo = botao(k.ativo ? 'Desativar' : 'Ativar', 'dp-btn');
          const enviar = async (caminho, corpo) => {
            const r = await api.enviar('POST', `/kits_correr/${k.id}/${caminho}`, corpo);
            if (r.status !== 200) alert(erroDe(r, 'Não foi possível alterar o kit.'));
            await desenhar();
          };
          renomear.addEventListener('click', async () => { const n = await pedirNome('Renomear kit', k.nome); if (n && n !== k.nome) await enviar('renomear', { nome: n }); });
          ativo.addEventListener('click', () => enviar('ativo', { ativo: !k.ativo }));
          linha.append(el('span', 'kit-nome', k.nome + (k.ativo ? '' : ' (desativado)')), renomear, ativo);
          lista.appendChild(linha);
        }
      }
      sair.focus();
      await desenhar();
    });

    select.addEventListener('change', aplicar); // escolher o kit já preenche o formulário
    if (btSalvar) btSalvar.addEventListener('click', salvar);
    if (btGerenciar) btGerenciar.addEventListener('click', gerenciar);
    // a lista é lida na primeira vez que a frente Portas de correr é aberta
    return { mostrar() { if (!carregado) carregar(); }, limparAviso() { avisar(''); } };
  }

  return { conteudoDoItem, itemDoKit, formTemMontagem, separarAcessorios, textoFaltas, ligar };
});
