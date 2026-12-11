// Menu do botão direito nos pedidos das listas da página Início ("Entregas da semana" e "Últimos pedidos"):
// PDFs, imprimir (submenu), editar pedido, cortes, mudar situação (submenu) e ver entrega. Os submenus vêm de menu_contexto.js. Mesmas ações e permissões do menu da lista de
// Pedidos e Orçamentos (painel_inicial.html), sem as destrutivas (cancelar/excluir ficam só lá).
// iniciar({ apiBase, loginUrl, token, pode, docDe, recarregar, esc, voltar? })  (voltar = página para onde "Editar pedido" volta; padrão inicio.html)
(function () {
  'use strict';
  const SITUACOES = ['Em Produção', 'Pronto', 'Entregue', 'Retirado'];
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const ROT_ENTREGA = { a_programar: 'A programar', agendada: 'Agendada', em_rota: 'Em rota', ocorrencia: 'Ocorrência', entregue: 'Entregue', retirado: 'Retirado', enviada: 'Enviada', cancelada: 'Cancelada' };
  // várias entregas por pedido: "1 de 2 entregues" só quando o pedido tem mais de uma entrega não cancelada
  const andamentoEntregas = x => (Number(x && x.qtdEntregas) > 1 ? `${Number(x.qtdEntregasConcluidas) || 0} de ${Number(x.qtdEntregas)} entregues` : '');
  // Confirmação centralizada para as ações do menu; evita a caixa nativa do navegador, que aparece no topo.
  function confirmarNoCentro(texto) {
    return new Promise(resolver => {
      const focoAnterior = document.activeElement;
      const fundo = document.createElement('div'); fundo.className = 'dp-fundo';
      const caixa = document.createElement('div'); caixa.className = 'dp-caixa pg-caixa';
      caixa.setAttribute('role', 'alertdialog'); caixa.setAttribute('aria-modal', 'true'); caixa.setAttribute('aria-label', 'Confirmar ação');
      const pergunta = document.createElement('div'); pergunta.className = 'dp-sub'; pergunta.textContent = texto;
      const acoes = document.createElement('div'); acoes.className = 'dp-acoes';
      const cancelar = document.createElement('button'); cancelar.type = 'button'; cancelar.className = 'dp-btn'; cancelar.textContent = 'Cancelar';
      const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'dp-btn dp-btn-ok'; ok.textContent = 'OK';
      let resolvida = false;
      const fechar = valor => {
        if (resolvida) return;
        resolvida = true; document.removeEventListener('keydown', teclas, true); fundo.remove();
        if (focoAnterior && focoAnterior.isConnected) focoAnterior.focus({ preventScroll: true });
        resolver(valor);
      };
      const teclas = ev => {
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(false); }
        else if (ev.key === 'Tab') { ev.preventDefault(); (document.activeElement === ok ? cancelar : ok).focus(); }
      };
      cancelar.addEventListener('click', () => fechar(false)); ok.addEventListener('click', () => fechar(true));
      acoes.append(cancelar, ok); caixa.append(pergunta, acoes); fundo.append(caixa); document.body.append(fundo);
      document.addEventListener('keydown', teclas, true); ok.focus();
    });
  }
  // pergunta do menu "Entregue/Retirado" com entrega aberta: diz o que acontece com cada uma (encerrar = A programar/Agendada/Ocorrência,
  // encerradas junto como o pedido; emCurso = Em rota/Enviada, que continuam abertas). Sem as contagens (servidor antigo) = texto curto.
  const avisoEntregasAbertas = (n, nome, encerrar, emCurso) => {
    const e = Number(encerrar) || 0, c = Number(emCurso) || 0;
    return `Este pedido tem ${Number(n) || 0} entrega(s) em aberto.`
      + (e ? ` ${e} (a programar, agendada ou com ocorrência) ${e === 1 ? 'será encerrada' : 'serão encerradas'} junto como ${nome}.` : '')
      + (c ? ` ${c} em rota/enviada ${c === 1 ? 'continua aberta' : 'continuam abertas'}: conclua ou cancele na tela de Entregas.` : '')
      + ` Marcar como ${nome} mesmo assim?`;
  };

  function iniciar(cfg) {
    const enc = encodeURIComponent;
    let menu = null, linhaAberta = null;

    const urlPdf = (n, producao) => `${cfg.apiBase}/dados_pdf?numero=${enc(n)}&tipo=Pedido${producao ? '&producao=1' : ''}`;
    const urlVidros = n => `${cfg.apiBase}/dados_pdf_vidros?numero=${enc(n)}`;

    // impressão direta (impressao_pdf.js): serviço do PC sem diálogo, ou iframe oculto + print() do navegador; nunca abre outra aba
    const imprimirPdf = url => window.ImpressaoPdf.imprimirComAviso(url, cfg);

    async function mudarSituacao(x, nome) {
      let manterData = false, usarDataPronto = false, dataEscolhida = '';
      if (nome === 'Entregue' || nome === 'Retirado') {
        // escolha do usuário: atualizar a data de entrega para hoje ou manter a que já está gravada
        const escolha = await window.EscolhaDataEntrega.perguntar({ numero: x.numero, cliente: x.cliente, nome, dataAtual: x.dataEntrega, dataPronto: x.prontoEm });
        if (!escolha) return;
        manterData = escolha === 'manter'; usarDataPronto = escolha === 'pronto';
        dataEscolhida = (/^data:(\d{4}-\d{2}-\d{2})$/.exec(escolha) || [])[1] || '';
      } else if (!await confirmarNoCentro(`Mudar a situação do pedido nº ${x.numero}${x.cliente ? ' (' + x.cliente + ')' : ''} para "${nome}"?`)) return;
      try {
        // com entrega ainda aberta o servidor AVISA (409 + aviso 'entregas_abertas'); confirmado, reenvia com confirmarEntregasAbertas
        const enviar = confirmarAbertas => fetch(`${cfg.apiBase}/ped_orc/Pedido/${enc(x.numero)}/situacao`, { method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.token() }, body: JSON.stringify({ situacao: nome, ...(manterData ? { manterData: true } : {}), ...(usarDataPronto ? { usarDataPronto: true } : {}), ...(dataEscolhida ? { dataEntrega: dataEscolhida } : {}),
            ...(confirmarAbertas ? { confirmarEntregasAbertas: true } : {}) }) });
        let r = await enviar(false);
        if (r.status === 401) { localStorage.removeItem('auth'); location.href = cfg.loginUrl; return; }
        let d = await r.json().catch(() => ({}));
        if (r.status === 409 && d.aviso === 'entregas_abertas') {
          if (!await confirmarNoCentro(avisoEntregasAbertas(d.entregasAbertas, nome, d.entregasEncerrar, d.entregasEmCurso))) return;
          r = await enviar(true);
          if (r.status === 401) { localStorage.removeItem('auth'); location.href = cfg.loginUrl; return; }
          d = await r.json().catch(() => ({}));
        }
        if (!r.ok) throw new Error(d.error || `Erro HTTP: ${r.status}`);
        await cfg.recarregar();
        // só depois de gravado (a situação atual fica desativada no menu, então não era Pronto antes)
        if (nome === 'Pronto' && window.EtiquetaZebra) await window.EtiquetaZebra.perguntarDepoisDePronto(x.numero, { apiBase: cfg.apiBase, loginUrl: cfg.loginUrl, token: cfg.token, pode: cfg.pode });
      } catch (err) { alert(err.message); }
    }

    async function alterarDataPronto(x) {
      const nova = await window.AlterarDataPronto.perguntar({ tipo: 'Pedido', numero: x.numero, cliente: x.cliente, dataAtual: x.prontoEm });
      if (!nova) return;
      try {
        const r = await fetch(`${cfg.apiBase}/ped_orc/Pedido/${enc(x.numero)}/data_pronto`, { method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.token() }, body: JSON.stringify({ dataPronto: nova }) });
        if (r.status === 401) { localStorage.removeItem('auth'); location.href = cfg.loginUrl; return; }
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || `Erro HTTP: ${r.status}`);
        cfg.recarregar();
      } catch (err) { alert(err.message); }
    }

    function itensDoMenu(x) {
      const n = x.numero, L = [], cancelado = norm(x.situacao).includes('cancel');
      const add = (perm, icone, rotulo, fn, extra = {}) => { if (!perm || cfg.pode(perm)) L.push({ icone, rotulo, fn, ...extra }); };
      const sep = () => { if (L.length && !L[L.length - 1].sep) L.push({ sep: true }); };
      add('pedidos.pdf', '📄', 'Abrir PDF', () => window.abrirPdfAutenticado(urlPdf(n, false)));
      add('pedidos.pdf', '🏭', 'Guia de produção', () => window.abrirPdfAutenticado(urlPdf(n, true)));
      add('pedidos.checklist', '✅', 'Abrir checklist', () => window.ChecklistPedido.abrir(cfg));
      add('pedidos.pdf', '🪟', 'Vidros (PDF)', () => window.abrirPdfAutenticado(urlVidros(n)));
      add('pedidos.pdf', '🛠️', 'Folha de serralheria', () => window.FolhaSerralheria.abrir(n, cfg));
      // desenho (SketchUp) do pedido: PDF da pasta de rede, aberto pelo serviço local do PC da empresa (desenho_pedido.js)
      add('pedidos.pdf', '📐', 'Ver desenho', () => window.DesenhoPedido.ver(n));
      // nota fiscal (DANFE) do pedido; o servidor confere a permissão e os estados do usuário
      add('danfe.ver', '🧾', 'Abrir nota fiscal (DANFE)', () => window.DanfePedido.abrir(n, { apiBase: cfg.apiBase, loginUrl: cfg.loginUrl, token: cfg.token, pode: cfg.pode }));
      sep();
      // submenu "Imprimir" (menu_contexto.js): folhas seguidas com o mesmo `grupo` viram um item principal; cada uma mantém a sua permissão
      const imp = { grupo: 'Imprimir', iconeGrupo: '🖨️' };
      add('pedidos.pdf', '🖨️', 'Imprimir PDF', () => imprimirPdf(urlPdf(n, false)), imp);
      add('pedidos.pdf', '🖨️', 'Imprimir guia de produção', () => imprimirPdf(urlPdf(n, true)), imp);
      add('pedidos.pdf', '🖨️', 'Imprimir vidros', () => imprimirPdf(urlVidros(n)), imp);
      add('pedidos.pdf', '🏷️', 'Imprimir etiquetas (Zebra)', () => window.EtiquetaZebra.imprimir(n, { apiBase: cfg.apiBase, loginUrl: cfg.loginUrl, token: cfg.token }), imp);
      add('pedidos.pdf', '🏷️', 'Etiquetas Rio de Janeiro (Zebra)', () => window.EtiquetaZebra.imprimirRj(n, { apiBase: cfg.apiBase, loginUrl: cfg.loginUrl, token: cfg.token }), imp);
      add('pedidos.checklist', '✅', 'Imprimir checklist', () => imprimirPdf(`${cfg.apiBase}/checklist/pdf`), imp);
      sep();
      add('orcamentos.criar valores.ver', '✏️', 'Editar pedido', () => { location.href = `orcamentos.html?abrir=Pedido/${enc(n)}&voltar=${enc(cfg.voltar || 'inicio.html')}`; });
      if (!cancelado) add('pedidos.desconto valores.ver', '💲', 'Ajustar desconto adicional', () => window.AjustarDesconto.abrir({ numero: n, apiBase: cfg.apiBase, loginUrl: cfg.loginUrl, token: cfg.token, recarregar: cfg.recarregar }));
      if (!cancelado) {
        add('corte.ver', '✂️', 'Corte de perfil', () => { location.href = `corte.html?numero=${enc(n)}`; });
        add('corte.ver', '🔷', 'Corte de vidros', () => { location.href = `corte_vidros.html?numero=${enc(n)}`; });
      }
      if (!cancelado && cfg.pode('pedidos.data_pronto')) { sep(); add(null, '📅', 'Alterar data de pronto', () => alterarDataPronto(x)); }
      if (!cancelado && cfg.pode('pedidos.situacao')) {
        // submenu "Mudar situação": a situação atual continua marcada (✔) e desativada
        sep();
        for (const nome of SITUACOES) { const atual = norm(x.situacao) === norm(nome); L.push({ icone: atual ? '✔' : '', rotulo: nome, fn: () => mudarSituacao(x, nome), desativado: atual, grupo: 'Mudar situação', iconeGrupo: '🔄' }); }
      }
      // histórico do pedido (web_auditoria): quem mudou a situação/data de pronto e quando; o servidor confere permissão e estados
      sep(); add('pedidos.ver', '🕘', 'Histórico do pedido', () => window.HistoricoPedido.abrir({ numero: n, apiBase: cfg.apiBase, loginUrl: cfg.loginUrl, token: cfg.token }));
      if (x.entregaStatus && cfg.pode('entregas.ver')) {
        // com várias entregas abre a lista de TODAS as entregas do pedido (entregas.html?pedido=N)
        const andamento = andamentoEntregas(x);
        sep(); L.push({ icone: '🚚', rotulo: andamento ? `Ver entregas (${andamento})` : `Ver entrega (${ROT_ENTREGA[x.entregaStatus] || x.entregaStatus})`, fn: () => { location.href = `entregas.html?pedido=${enc(n)}`; } });
      }
      // pedido Pronto ou Em Produção ainda sem entrega: cria e programa a partir daqui (regra do dono, 2026-11-11)
      if (!x.entregaStatus && ['pronto', 'em producao'].includes(norm(x.situacao)) && cfg.pode('entregas.criar')) {
        sep(); L.push({ icone: '🚚', rotulo: 'Programar entrega', fn: () => { location.href = `entregas.html?criar=${enc(n)}`; } });
      }
      while (L.length && L[L.length - 1].sep) L.pop();
      return L;
    }

    function fechar(devolverFoco) {
      if (menu) { menu.remove(); menu = null; }
      if (linhaAberta) { linhaAberta.classList.remove('ctx'); if (devolverFoco) linhaAberta.focus?.({ preventScroll: true }); linhaAberta = null; }
    }

    function abrir(ev, li) {
      const x = cfg.docDe(li.dataset.numero);
      if (!x) return;
      ev.preventDefault();
      fechar();
      const itens = itensDoMenu(x);
      if (!itens.length) return;
      const m = document.createElement('div');
      m.id = 'menu-ctx'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', `Ações do pedido ${x.numero}`);
      const montado = window.MenuContexto.montar(itens, cfg.esc);
      m.innerHTML = `<div class="mc-cab">Pedido nº ${cfg.esc(x.numero)} · ${cfg.esc(x.cliente || '')}</div>` + montado.html;
      window.MenuContexto.ligar(m, { folhas: montado.folhas, fechar, aoEscolher: it => { if (it.fn) it.fn(); } });
      document.body.appendChild(m);
      const ref = li.getBoundingClientRect();
      const x0 = ev.clientX || ref.left, y0 = ev.clientY || ref.top + 20;
      m.style.left = Math.max(8, Math.min(x0, window.innerWidth - m.offsetWidth - 8)) + 'px';
      m.style.top = Math.max(8, Math.min(y0, window.innerHeight - m.offsetHeight - 8)) + 'px';
      menu = m; linhaAberta = li; li.classList.add('ctx');
      const primeiro = m.querySelector('button:not([disabled])');
      if (primeiro) primeiro.focus({ preventScroll: true });
    }

    document.addEventListener('contextmenu', e => { const li = e.target.closest('li[data-numero]'); if (li) abrir(e, li); });
    document.addEventListener('mousedown', e => { if (menu && !menu.contains(e.target)) fechar(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu) fechar(true); });
    document.addEventListener('scroll', () => fechar(), true);
    window.addEventListener('resize', () => fechar());
    window.addEventListener('blur', () => fechar());
    return { itensDoMenu, fechar };
  }

  window.InicioMenu = { iniciar, andamentoEntregas, avisoEntregasAbertas };
})();
