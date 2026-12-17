// ==========================================================================
// Helpers compartilhados das telas do calendário de pedidos (calendario.html = mês, calendario_dia.html = um dia).
// Funções puras (testadas no Node, test/calendario_tela.test.js) e a ligação do menu do botão direito (InicioMenu).
// Dado vindo da API só entra na tela por esc() ou textContent. O valor (dinheiro) só aparece se a API o mandou (valores.ver).
// Regras: docs/regras/calendario-pedidos.md
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.CalendarioComum = lib;
})(typeof self !== 'undefined' ? self : this, function (raiz) {
  'use strict';
  // esc, dataBR, dataValida, criarApi e criarToast vêm de entregas_comum.js (carregado antes no navegador)
  const C = typeof module === 'object' && module.exports ? require('./entregas_comum.js') : raiz.EntregasComum;
  const { esc, dataBR, dataValida } = C;
  // mapa único situação -> cor (situacoes.js, carregado antes no navegador)
  const S = typeof module === 'object' && module.exports ? require('./situacoes.js') : raiz.Situacoes;

  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const DIAS_EXTENSO = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const SITUACOES = [{ id: 'abertos', rotulo: 'Em aberto' }, { id: 'naoprontos', rotulo: 'Não prontos' }, { id: 'todos', rotulo: 'Todos' }];
  // classe do pedido (calculo/calendario.js) -> cor do selo, SEMPRE pelo mapa único (situação desconhecida = neutro); atrasado = perigo
  const COR_CLASSE = { producao: S.cor('pedido', 'em_producao'), pronto: S.cor('pedido', 'pronto'), entregue: S.cor('pedido', 'entregue'), retirado: S.cor('pedido', 'retirado'), cancelado: S.cor('pedido', 'cancelado'), outro: 'neutro' };
  const corPedido = p => (p.atrasado ? S.cor('pedido', 'atrasado') : COR_CLASSE[p.classe] || 'neutro');
  const SIGLA_CLASSE = { producao: 'Produção', pronto: 'Pronto', entregue: 'Entregue', retirado: 'Retirado', cancelado: 'Cancelado', outro: '' };
  const MAX_ETIQUETAS = 8;   // etiquetas por dia na grade; o resto vira "+N mais" (a célula cresce na vertical)
  const VISOES = [{ id: 'grade', rotulo: 'Calendário' }, { id: 'lista', rotulo: 'Lista' }];

  const dois = n => String(n).padStart(2, '0');
  const isoUTC = d => `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}`;
  const situacaoValida = v => (SITUACOES.some(s => s.id === v) ? v : 'abertos');
  const visaoValida = v => (VISOES.some(s => s.id === v) ? v : 'lista');

  // ---------- datas ----------
  const mesValido = v => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v ?? ''));
  const mesDe = iso => String(iso ?? '').slice(0, 7);
  function somarMeses(chave, n) { // 'AAAA-MM' + n meses (vira o ano)
    const [a, m] = chave.split('-').map(Number);
    const d = new Date(Date.UTC(a, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}`;
  }
  function somarDias(iso, n) {
    const [a, m, d] = iso.split('-').map(Number);
    return isoUTC(new Date(Date.UTC(a, m - 1, d + n)));
  }
  const nomeMes = chave => `${MESES[Number(chave.slice(5, 7)) - 1]} de ${chave.slice(0, 4)}`;
  function dataExtenso(iso) { // 'quinta-feira, 5 de novembro de 2026'
    const [a, m, d] = iso.split('-').map(Number);
    return `${DIAS_EXTENSO[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]}, ${d} de ${MESES[m - 1].toLowerCase()} de ${a}`;
  }
  function hojeISO(win) {
    const d = new win.Date();
    return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
  }

  // ---------- grade do mês ----------
  // Semanas (domingo a sábado) que cobrem o mês `chave` ('AAAA-MM'). Célula: { dia, num, doMes, hoje, qtdPedidos, qtdAtrasados, pedidos }.
  // `dias` = [{ data, qtdPedidos, qtdAtrasados, pedidos }] como a API devolve. Dias de outros meses ficam vazios.
  function montarGrade(dias, chave, hoje) {
    const porDia = new Map((Array.isArray(dias) ? dias : []).map(d => [d.data, d]));
    const [ano, mes] = chave.split('-').map(Number);
    const inicio = new Date(Date.UTC(ano, mes - 1, 1 - new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay()));
    const ultimo = new Date(Date.UTC(ano, mes, 0));
    const semanas = [];
    for (let d = new Date(inicio); d <= ultimo || d.getUTCDay() !== 0; d.setUTCDate(d.getUTCDate() + 1)) {
      if (d.getUTCDay() === 0) semanas.push([]);
      const dia = isoUTC(d), doMes = d.getUTCMonth() === mes - 1, dado = doMes ? porDia.get(dia) : null;
      semanas[semanas.length - 1].push({ dia, num: d.getUTCDate(), doMes, hoje: dia === hoje,
        qtdPedidos: dado ? dado.qtdPedidos : 0, qtdAtrasados: dado ? dado.qtdAtrasados : 0, pedidos: dado ? dado.pedidos : [] });
    }
    return semanas;
  }

  // ---------- pesquisa (só destaca; nunca tira pedido da tela) ----------
  // Sem acento, sem diferença de maiúscula, espaços repetidos viram um. "#123" e "P 123" valem como "123".
  const normalizarBusca = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/^(p ?|#)(?=\d)/, '');
  // `termo` pode vir cru: é normalizado aqui. Casa por parte do número, do cliente ou do cliente final. Termo vazio nunca casa.
  function pedidoCasa(p, termo) {
    const t = normalizarBusca(termo);
    if (!t || !p) return false;
    return [p.numero, p.cliente, p.clienteFinal].some(v => normalizarBusca(v).includes(t));
  }
  // `celulas` = células de montarGrade (ou [{ dia, pedidos }]). Devolve { numeros (na ordem da tela), qtdPedidos, qtdDias }.
  function localizar(celulas, termo) {
    const numeros = []; let qtdDias = 0;
    for (const c of Array.isArray(celulas) ? celulas : []) {
      const achados = (c.pedidos || []).filter(p => pedidoCasa(p, termo));
      if (achados.length) { qtdDias++; achados.forEach(p => numeros.push(String(p.numero))); }
    }
    return { numeros, qtdPedidos: numeros.length, qtdDias };
  }
  function textoBusca(termo, achou, situacao) {
    if (!normalizarBusca(termo)) return '';
    if (!achou.qtdPedidos) return `Nenhum pedido encontrado no mês exibido${situacao === 'abertos' ? ' (mostrando só os em aberto; use "Todos" para incluir os finalizados)' : ''}.`;
    return `${achou.qtdPedidos} pedido(s) encontrado(s) em ${achou.qtdDias} dia(s).`;
  }
  // Pesquisa no servidor (sem limite de mês): a API devolve `dias` de vários meses; viram "células" de um único bloco (uma "semana") para as mesmas funções html*.
  const celulasDeBusca = (dias, hoje) => [(Array.isArray(dias) ? dias : []).map(d => ({ dia: d.data, num: Number(String(d.data).slice(8, 10)), doMes: true, hoje: d.data === hoje,
    qtdPedidos: d.qtdPedidos, qtdAtrasados: d.qtdAtrasados, pedidos: d.pedidos || [] }))];
  function textoBuscaServidor(achou, situacao, limitado, limite) {
    if (!achou.qtdPedidos) return `Nenhum pedido encontrado em nenhuma data${situacao === 'abertos' ? ' (mostrando só os em aberto; use "Todos" para incluir os finalizados)' : ''}.`;
    return `${achou.qtdPedidos} pedido(s) encontrado(s) em ${achou.qtdDias} dia(s), em qualquer data.${limitado ? ` Mostrando os ${limite} de data mais recente; refine a pesquisa.` : ''}`;
  }
  // Rolagem automática depois da digitação: só quando o termo (normalizado) é novo em relação ao último já levado à tela e há destaque visível.
  const deveRolarBusca = (termoRolado, termo, qtdVisiveis) => {
    const t = normalizarBusca(termo);
    return !!t && t !== normalizarBusca(termoRolado) && qtdVisiveis > 0;
  };
  const comportamentoRolagem = reduzirMovimento => (reduzirMovimento ? 'auto' : 'smooth');
  // altura medida da barra fixa -> valor da variável CSS --cal-fixo-altura; vazio quando a medida não presta (barra escondida, 0, NaN)
  const alturaBarraFixa = px => (Number.isFinite(px) && px > 0 ? `${Math.ceil(px)}px` : '');
  const classeAchou = (p, termo) => (pedidoCasa(p, termo) ? ' achou' : '');
  const rotuloAchou = (p, termo) => (pedidoCasa(p, termo) ? ', encontrado na pesquisa' : '');

  // ---------- textos e HTML ----------
  function abreviar(nome, max = 16) {
    const t = String(nome ?? '').trim().replace(/\s+/g, ' ');
    return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
  }
  const moeda = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const urlDia = (data, situacao) => `calendario_dia.html?data=${encodeURIComponent(data)}&situacao=${encodeURIComponent(situacao)}`;
  const urlMes = (mes, situacao, visao) => `calendario.html?mes=${encodeURIComponent(mes)}&situacao=${encodeURIComponent(situacao)}${visao === 'grade' ? '&visao=grade' : ''}`;
  // Balão (title) e rótulo de acessibilidade: o mesmo texto nas três visões e na página do dia. Os itens do pedido vêm de textoItens (entregas_comum.js).
  const { textoItens } = C;
  const rotuloPedido = p => `Pedido: ${p.numero}${p.reagendado ? ' (RA = data de pronto reagendada)' : ''}\nCliente: ${p.cliente || '—'}\nCliente final: ${p.clienteFinal || '—'}\n▶ SITUAÇÃO: ${String(p.situacao || 'sem situação').toUpperCase()}${p.atrasado ? ' ⚠ ATRASADO' : ''}${textoItens(p)}`;
  // Entrega do pedido (só vem na API para quem tem entregas.ver; sem `p.entrega` nada aparece). Cores só do mapa único (situacoes.js, grupo entrega).
  // marcada = "Entrega 14/11" (Retirada / Envio conforme o tipo; "+N" quando há outras entregas ativas); a_agendar = "Entrega a agendar";
  // concluida = "Entrega concluída"; nenhuma = "Sem entrega" (aviso se o pedido está Pronto, neutro se ainda em produção). Pedido fechado não manda `entrega`.
  const NOME_ENTREGA = { retirada: 'Retirada', outro_estado: 'Envio' };
  function infoEntrega(p) {
    const e = p && p.entrega;
    if (!e || !e.estado) return null;
    const nome = NOME_ENTREGA[e.tipo] || 'Entrega';
    const mais = Number(e.qtdMais) > 0 ? ` +${Number(e.qtdMais)}` : '';
    if (e.estado === 'marcada' && dataValida(e.data)) {
      return { cor: S.cor('entrega', 'agendada'), curto: `${nome === 'Entrega' ? 'Ent.' : nome} ${dataBR(e.data).slice(0, 5)}${mais}`, texto: `${nome} ${dataBR(e.data).slice(0, 5)}${mais}`,
        dica: `${nome} marcada para ${dataBR(e.data)}${mais ? `; mais ${Number(e.qtdMais)} entrega(s) do pedido` : ''}` };
    }
    if (e.estado === 'marcada' || e.estado === 'a_agendar') return { cor: S.cor('entrega', 'a_agendar'), curto: `${nome === 'Entrega' ? 'Ent.' : nome} a agendar${mais}`, texto: `${nome} a agendar${mais}`, dica: `${nome} na fila, ainda sem data${mais ? `; mais ${Number(e.qtdMais)} entrega(s)` : ''}` };
    if (e.estado === 'concluida') return { cor: S.cor('entrega', 'concluida'), curto: 'Entrega feita', texto: 'Entrega concluída', dica: 'As entregas deste pedido já foram concluídas' };
    if (e.estado === 'nenhuma') return { cor: p.classe === 'pronto' ? S.cor('entrega', 'a_programar') : 'neutro', curto: 'Sem entrega', texto: 'Sem entrega', dica: 'Este pedido ainda não tem entrega marcada' };
    return null;
  }
  // Ícone de caminhão do selo de entrega (SVG inline, stroke currentColor, como o menu lateral; tamanho em calendario.css). Só decorativo: o texto e o title já dizem tudo.
  const ICONE_CAMINHAO = '<svg class="selo-ent-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-3"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>';
  const seloEntrega = p => { const i = infoEntrega(p); return i ? `<span class="selo ${i.cor} selo-ent" title="${esc(i.dica)}">${ICONE_CAMINHAO}${esc(i.texto)}</span>` : ''; };
  const etqEntrega = p => { const i = infoEntrega(p); return i ? ` <span class="etq-ent" title="${esc(i.dica)}">${esc(i.curto)}</span>` : ''; };

  // ---------- arrastar o pedido para outro dia = mudar a data de pronto (calendario.html) ----------
  // Cancelado não muda de data (a mesma regra do menu do botão direito e da rota).
  const podeArrastarPedido = p => !!p && p.classe !== 'cancelado' && !normalizarBusca(p.situacao).includes('cancel');
  // data a gravar quando o pedido é solto no dia `dia`; vazio = nada a fazer (mesmo dia, dia inválido, cancelado)
  const destinoArraste = (p, dia) => (podeArrastarPedido(p) && dataValida(dia) && dia !== String(p.prontoEm || '').slice(0, 10) ? dia : '');
  // Grava pela MESMA rota do menu "Alterar data de pronto" (permissão e auditoria de lá; é a auditoria que dá o "RA"). Um envio por vez.
  // Erro (inclusive 409): avisa e não recarrega, o pedido fica onde estava. Sucesso: avisa e recarrega.
  function criarMovedor({ chamar, toast, recarregar }) {
    let enviando = false;
    async function mover(p, dia) {
      const nova = destinoArraste(p, dia);
      if (!nova || enviando) return false;
      enviando = true;
      try {
        try {
          await chamar(`/ped_orc/Pedido/${encodeURIComponent(p.numero)}/data_pronto`, { metodo: 'POST', corpo: { dataPronto: nova } });
        } catch (err) {
          toast(`O pedido ${p.numero} não mudou de data: ${err.message}`, 'erro');
          return false;
        }
        toast(`Pedido ${p.numero}: data de pronto alterada para ${dataBR(nova)}.`, 'info');
        await recarregar();
        return true;
      } finally { enviando = false; }
    }
    return { mover, ocupado: () => enviando };
  }
  // alça de arraste (como nas agendas): só com a alça o clique, a caixa de seleção, o menu e a rolagem por toque continuam iguais
  const htmlAlca = (p, arrastar) => (arrastar && podeArrastarPedido(p) ? '<span class="cal-alca" title="Arraste para outro dia" aria-hidden="true"></span>' : '');
  const attrSoltar = (dia, arrastar) => (arrastar ? ` data-soltar="${esc(dia)}"` : '');
  // "RA 123" = data de pronto já reagendada
  const numeroComRA = (p, prefixo) => (p.reagendado ? 'RA ' : prefixo) + esc(p.numero);

  // Etiqueta do pedido no calendário (classe etq: "chip" já é do tema.css). É um <li data-numero> focável: o InicioMenu abre o menu pelo botão direito, pela tecla de menu e por Shift+F10.
  function htmlEtiqueta(p, situacao, busca, arrastar) {
    const sit = situacao === 'todos' && SIGLA_CLASSE[p.classe] ? ` <span class="etq-sit">${esc(SIGLA_CLASSE[p.classe])}</span>` : '';
    const rot = rotuloPedido(p) + rotuloAchou(p, busca);
    return `<li class="etq ${corPedido(p)}${p.atrasado ? ' atraso' : ''}${classeAchou(p, busca)}" data-numero="${esc(p.numero)}" tabindex="0" title="${esc(rot)}" aria-label="${esc(rot)}">` +
      `${htmlAlca(p, arrastar)}<span class="etq-num">${numeroComRA(p, '#')}</span> <span class="etq-cli">${esc(abreviar(p.cliente))}</span>${sit}${etqEntrega(p)}` +
      (p.atrasado ? ' <span class="etq-atraso">Atrasado</span>' : '') + '</li>';
  }
  function htmlCelula(c, situacao, busca, arrastar) {
    // quem casou com a pesquisa nunca fica escondido em "+N mais"
    const vistos = c.pedidos.filter((p, i) => i < MAX_ETIQUETAS || pedidoCasa(p, busca)), mais = c.pedidos.length - vistos.length;
    const achou = c.doMes && c.pedidos.some(p => pedidoCasa(p, busca));
    const rotulo = `${dataBR(c.dia)}${c.qtdPedidos ? `: ${c.qtdPedidos} pedido(s)${c.qtdAtrasados ? `, ${c.qtdAtrasados} atrasado(s)` : ''}` : ''}`;
    return `<div class="cel${c.doMes ? '' : ' fora'}${c.hoje ? ' hoje' : ''}${achou ? ' dia-achou' : ''}"${c.doMes ? ` data-dia="${esc(c.dia)}"${attrSoltar(c.dia, arrastar)}` : ''}>` +
      (c.doMes ? `<a class="num" href="${esc(urlDia(c.dia, situacao))}" aria-label="${esc(rotulo + (achou ? ', tem pedido encontrado na pesquisa' : ''))}"${c.hoje ? ' aria-current="date"' : ''}>${c.num}</a>` : `<span class="num">${c.num}</span>`) +
      (vistos.length ? `<ul class="etqs">${vistos.map(p => htmlEtiqueta(p, situacao, busca, arrastar)).join('')}</ul>` : '') +
      (mais > 0 ? `<a class="mais" href="${esc(urlDia(c.dia, situacao))}">+${mais} mais</a>` : '') + '</div>';
  }
  function htmlGrade(semanas, situacao, busca, arrastar) {
    return `<div class="cal"><div class="cal-sem">${DIAS_SEMANA.map(d => `<span>${d}</span>`).join('')}</div>` +
      semanas.map(sem => `<div class="cal-linha">${sem.map(c => htmlCelula(c, situacao, busca, arrastar)).join('')}</div>`).join('') + '</div>';
  }
  // Segunda-feira da semana (segunda a domingo, como a lista de Pedidos e Orçamentos) de um dia 'AAAA-MM-DD'; vazio se inválido
  function inicioSemana(dia) {
    const d = new Date(String(dia) + 'T00:00:00Z');
    if (Number.isNaN(d.getTime())) return '';
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  }
  // classe 'divisor-semana' nos dias que abrem uma nova semana (linha dividindo as semanas); dias = células já filtradas e em ordem
  function classesSemana(dias) {
    let anterior = '';
    return dias.map(c => { const sem = inicioSemana(c.dia); const nova = !!(sem && anterior && sem !== anterior); if (sem) anterior = sem; return nova ? ' divisor-semana' : ''; });
  }
  // Celular: em vez da grade, uma lista só dos dias que têm pedido
  function htmlListaDias(semanas, situacao, busca, arrastar) {
    const dias = semanas.flat().filter(c => c.doMes && c.pedidos.length);
    if (!dias.length) return '<p class="vazio">Nenhum pedido previsto neste mês.</p>';
    const sem = classesSemana(dias);
    return dias.map((c, i) => `<section class="dia-lista${sem[i]}${c.hoje ? ' hoje' : ''}${c.pedidos.some(p => pedidoCasa(p, busca)) ? ' dia-achou' : ''}"${attrSoltar(c.dia, arrastar)}><h3><a href="${esc(urlDia(c.dia, situacao))}">${esc(DIAS_SEMANA[new Date(c.dia + 'T00:00:00Z').getUTCDay()])}, ${esc(dataBR(c.dia).slice(0, 5))}</a>` +
      `<span class="cinza">${c.qtdPedidos} pedido(s)${c.qtdAtrasados ? ` · ${c.qtdAtrasados} atrasado(s)` : ''}</span></h3>` +
      `<ul class="etqs">${c.pedidos.map(p => htmlEtiqueta(p, situacao, busca, arrastar)).join('')}</ul></section>`).join('');
  }
  // Visão em lista, como a folha de papel da produção: cada dia com pedido vira um bloco (data e dia da semana) e uma linha por pedido
  // "P 23392 - Cliente | Cliente final". A linha é <li data-numero>: o menu do botão direito funciona como no calendário.
  // `marcados` (Set de números como texto) só vem quando a seleção em lote está ligada (o usuário pode mudar data de pronto ou situação): aí a linha ganha a caixa de seleção.
  function htmlLinhaFolha(p, situacao, busca, marcados, arrastar) {
    const sel = marcados ? marcados.has(String(p.numero)) : false;
    const caixa = marcados ? `<input type="checkbox" class="sel-pedido" data-sel="${esc(p.numero)}" aria-label="Selecionar o pedido ${esc(p.numero)}"${sel ? ' checked' : ''}> ` : '';
    const sit = situacao === 'todos' && SIGLA_CLASSE[p.classe] ? ` <span class="folha-sit">(${esc(SIGLA_CLASSE[p.classe])})</span>` : '';
    const rot = rotuloPedido(p) + rotuloAchou(p, busca);
    return `<li class="folha-linha${p.atrasado ? ' atraso' : ''}${classeAchou(p, busca)}${sel ? ' sel' : ''}" data-numero="${esc(p.numero)}" tabindex="0" title="${esc(rot)}" aria-label="${esc(rot)}">` + htmlAlca(p, arrastar) + caixa +
      `<span class="folha-p">${numeroComRA(p, '')}</span> - <span class="folha-cli">${esc(p.cliente || '—')}</span>${p.clienteFinal ? ` | <span class="folha-final">${esc(p.clienteFinal)}</span>` : ''}${sit} ${seloSituacao(p)}${seloEntrega(p) ? ' ' + seloEntrega(p) : ''}` +
      (p.atrasado ? ' <span class="folha-atraso">Atrasado</span>' : '') + '</li>';
  }
  // Texto de acessibilidade do bloco da semana na Lista: "Semana de 30/11 a 06/12" (segunda a domingo). Na tela só aparece o colchete, sem texto.
  function rotuloSemana(dia) {
    const seg = inicioSemana(dia);
    return `Semana de ${dataBR(seg).slice(0, 5)} a ${dataBR(somarDias(seg, 6)).slice(0, 5)}`;
  }
  function htmlFolhaDia(c, situacao, busca, marcados, arrastar) {
    return `<section class="folha-dia${c.hoje ? ' hoje' : ''}${c.pedidos.some(p => pedidoCasa(p, busca)) ? ' dia-achou' : ''}"${attrSoltar(c.dia, arrastar)}><h3><a href="${esc(urlDia(c.dia, situacao))}">${esc(dataBR(c.dia))} (${DIAS_EXTENSO[new Date(c.dia + 'T00:00:00Z').getUTCDay()]})</a></h3>` +
      `<ul>${c.pedidos.map(p => htmlLinhaFolha(p, situacao, busca, marcados, arrastar)).join('')}</ul></section>`;
  }
  // Os dias de uma mesma semana (segunda a domingo) ficam num bloco com um colchete lateral na cor primária (sem texto), para ver de relance o que cai em cada semana.
  function htmlFolha(semanas, situacao, busca, marcados, arrastar) {
    const dias = semanas.flat().filter(c => c.doMes && c.pedidos.length);
    if (!dias.length) return '<p class="vazio">Nenhum pedido previsto neste mês.</p>';
    const grupos = [];
    for (const c of dias) {
      const sem = inicioSemana(c.dia);
      const ult = grupos[grupos.length - 1];
      if (ult && ult.sem === sem) ult.dias.push(c); else grupos.push({ sem, dias: [c] });
    }
    return grupos.map(g => {
      const rot = rotuloSemana(g.dias[0].dia);
      return `<div class="folha-semana" role="group" aria-label="${esc(rot)}">` +
        `<div class="folha-semana-chave" title="${esc(rot)}" aria-hidden="true"></div>` +
        `<div class="folha-semana-dias">${g.dias.map(c => htmlFolhaDia(c, situacao, busca, marcados, arrastar)).join('')}</div></div>`;
    }).join('');
  }
  // alternador "Calendário | Lista" ao lado do título: só os botões (o contêiner #cal-visao é o .tipo-toggle do tema.css, o mesmo de Pedidos | Orçamentos no Início)
  function htmlVisao(visao) {
    return VISOES.map(s => `<button type="button" class="toggle-btn${s.id === visao ? ' active' : ''}" data-visao="${s.id}" aria-pressed="${s.id === visao}">${s.rotulo}</button>`).join('');
  }
  const seloSituacao = p => `<span class="selo ${COR_CLASSE[p.classe] || 'neutro'}">${esc(p.situacao || '—')}</span>`;
  const seloAtraso = p => (p.atrasado ? S.selo('pedido', 'atrasado', 'Atrasado') : '');
  // Linha do pedido na página do dia. `valor` só existe se a API o mandou (valores.ver).
  function htmlLinhaDia(p) {
    const temValor = Object.prototype.hasOwnProperty.call(p, 'valor');
    return `<li class="linha-dia${p.atrasado ? ' atraso' : ''}" data-numero="${esc(p.numero)}" tabindex="0" title="${esc(rotuloPedido(p))}" aria-label="${esc(rotuloPedido(p))}">` +
      `<span class="ld-num">${numeroComRA(p, '#')}</span>` +
      `<div class="ld-meio"><b>${esc(p.cliente || '—')}</b>${p.clienteFinal ? `<small>${esc(p.clienteFinal)}</small>` : ''}</div>` +
      `<div class="ld-sit">${seloSituacao(p)} ${seloEntrega(p)} ${seloAtraso(p)}</div>` +
      (temValor ? `<span class="ld-valor" data-valor>${esc(moeda(p.valor))}</span>` : '') +
      `<button type="button" class="btn btn-mini btn-secondary ld-acoes" aria-haspopup="menu" aria-label="Ações do pedido ${esc(p.numero)}">Ações</button></li>`;
  }

  // ---------- menu do botão direito (inicio_menu.js, o mesmo da página Início) ----------
  // Os itens e as permissões são os de lá. `docDe(numero)` devolve o pedido da tela; `recarregar()` busca de novo (o pedido muda de dia/situação).
  function ligarMenu(win, { auth, recarregar, docDe }) {
    if (!win.InicioMenu || !win.Acesso || !win.Acesso.pode('pedidos.ver')) return null;
    return win.InicioMenu.iniciar({
      apiBase: C.API_BASE, loginUrl: C.LOGIN_URL, token: () => (auth() ? auth().token : ''), pode: p => win.Acesso.pode(p),
      docDe, recarregar, esc, voltar: win.location.pathname.split('/').pop() + win.location.search
    });
  }
  // botão "Ações" da linha: dispara o mesmo evento de contexto (celular e quem não usa o botão direito)
  function abrirMenuDaLinha(win, li) {
    const r = li.getBoundingClientRect();
    li.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: Math.round(r.right - 24), clientY: Math.round(r.top + r.height / 2) }));
  }

  function iniciarComum(win) {
    const doc = win.document, $ = id => doc.getElementById(id);
    const { getAuth, chamar } = C.criarApi(win);
    const toast = C.criarToast(doc, win);
    const auth = getAuth();
    if (!auth) { win.location.href = C.LOGIN_URL; return null; }
    $('user-empresa').textContent = auth.user.empresa || 'Elegance';
    $('user-name').textContent = auth.user.nome || '';
    $('user-cargo').textContent = auth.user.cargo || '';
    $('user-avatar').textContent = (auth.user.nome || 'E').charAt(0).toUpperCase();
    if (win.Acesso && !win.Acesso.paginaLiberada()) return null; // sem permissão: o layout.js já mostrou "Sem acesso"
    return { doc, $, getAuth, chamar, toast };
  }

  // combobox "Em aberto | Não prontos | Todos"; a tela ouve o `change` de [data-sit-select]
  function htmlSituacao(situacao) {
    return `<label class="sit-combo"><span class="sr-only">Quais pedidos mostrar</span><select data-sit-select aria-label="Quais pedidos mostrar">${SITUACOES.map(s =>
      `<option value="${s.id}"${s.id === situacao ? ' selected' : ''}>${s.rotulo}</option>`).join('')}</select></label>`;
  }

  return { MESES, DIAS_SEMANA, SITUACOES, VISOES, COR_CLASSE, MAX_ETIQUETAS, esc, dataBR, dataValida, situacaoValida, visaoValida, htmlFolha, htmlLinhaFolha, htmlVisao, mesValido, mesDe, somarMeses, somarDias, nomeMes, dataExtenso, hojeISO,
    normalizarBusca, pedidoCasa, localizar, textoBusca, celulasDeBusca, textoBuscaServidor,deveRolarBusca, comportamentoRolagem, alturaBarraFixa, montarGrade, inicioSemana, rotuloSemana, abreviar, moeda, urlDia, urlMes, htmlEtiqueta, htmlCelula, rotuloPedido, textoItens, infoEntrega, seloEntrega, htmlGrade, htmlListaDias, htmlLinhaDia, htmlSituacao, podeArrastarPedido, destinoArraste, criarMovedor, ligarMenu, abrirMenuDaLinha, iniciarComum, C };
});
