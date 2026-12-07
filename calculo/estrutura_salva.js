// ==========================================================================
// Biblioteca de estruturas de alumínio (PURO, navegador e Node): o que pode ser guardado de uma estrutura.
// Mesmo papel de calculo/movel_salvo.js. A validação de base é a da restauração do rascunho (Estrutura.restaurar);
// o que se grava é uma cópia só com as chaves conhecidas do formato da versão 1 (sem o vínculo da tela, sem dinheiro).
// Regras: docs/regras/estrutura-aluminio.md
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode ? fabrica(require('./estrutura.js'), require('./movel_salvo.js')) : fabrica(raiz.Estrutura, raiz.MovelSalvo);
  if (noNode) module.exports = lib;
  else raiz.EstruturaSalva = lib;
})(typeof self !== 'undefined' ? self : this, function (Estrutura, MovelSalvo) {
  'use strict';

  // bytes fica abaixo do limite de corpo do servidor (100 KB)
  const LIMITES = { nome: 80, bytes: 60000, barras: 240, vidros: 80, leds: 40, acessorios: 60, secoesDigitadas: 30, numero: 100000 };
  const INVALIDA = 'A estrutura não pôde ser lida.';
  const GRANDE = 'A estrutura é grande demais para a biblioteca.';
  const QTD = `A biblioteca aceita até ${LIMITES.barras} barras, ${LIMITES.vidros} vidros, ${LIMITES.leds} LEDs e ${LIMITES.acessorios} acessórios por estrutura.`;

  const num = v => { if (!Number.isFinite(v) || Math.abs(v) > LIMITES.numero) throw new Error('número'); return v; };
  const talvezNum = v => v === null ? null : num(v);
  const ponta = p => ({ ref: p.ref === 'caixa' ? 'caixa' : num(p.ref), ligacao: p.ligacao });

  function barraLimpa(b) {
    const pos = Object.fromEntries(Estrutura.CRUZADOS[b.eixo].map(a => [a, { de: b.pos[a].de, mm: num(b.pos[a].mm) }]));
    const s = { id: num(b.id), eixo: b.eixo, produto: b.produto, acabamento: b.acabamento, giro: b.giro, virar: b.virar,
      pos, ini: ponta(b.ini), fim: ponta(b.fim) };
    // comprimento fixo (opcional): barra automática não ganha o campo (estruturas antigas continuam iguais)
    if (b.comprimento !== undefined) s.comprimento = num(b.comprimento);
    return s;
  }
  const vidroLimpo = v => ({ id: num(v.id), produto: v.produto, espessura: num(v.espessura), montagem: v.montagem,
    folga: num(v.folga), recuo: num(v.recuo), canal: talvezNum(v.canal),
    quadro: v.quadro === null ? null : { plano: v.quadro.plano, barras: v.quadro.barras.map(num) } });
  const ledLimpo = l => ({ id: num(l.id), produto: l.produto, acabamento: l.acabamento, barras: l.barras.map(num), comprimento: talvezNum(l.comprimento) });
  const acessorioLimpo = a => ({ id: num(a.id), produto: a.produto, quantidade: num(a.quantidade), ligadoA: null });

  function limpa(e) {
    const s = {
      versao: 1, tipo: 'estrutura',
      altura: e.altura, largura: e.largura, profundidade: e.profundidade,
      ligacaoPadrao: e.ligacaoPadrao,
      padrao: { produto: e.padrao.produto, acabamento: e.padrao.acabamento },
      secoesDigitadas: Object.fromEntries(Object.entries(e.secoesDigitadas).map(([k, v]) => [k, { largura: v.largura, altura: v.altura }])),
      barras: e.barras.map(barraLimpa), vidros: e.vidros.map(vidroLimpo), leds: e.leds.map(ledLimpo), acessorios: e.acessorios.map(acessorioLimpo),
      proximoId: num(e.proximoId)
    };
    // peças bloqueadas: só as que existem, sem repetição; estrutura sem bloqueio não ganha o campo
    const existentes = new Set([...s.barras, ...s.vidros, ...s.leds, ...s.acessorios].map(o => o.id));
    const bloqueadas = [...new Set(e.bloqueadas || [])].filter(i => existentes.has(i));
    if (bloqueadas.length) s.bloqueadas = bloqueadas;
    return s;
  }

  const bytes = t => new TextEncoder().encode(t).length;
  const tamanho = l => Array.isArray(l) ? l.length : 0;
  function validarEstrutura(v) {
    const recusa = erro => ({ ok: false, erros: [erro] });
    try {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return recusa(INVALIDA);
      if (tamanho(v.barras) > LIMITES.barras || tamanho(v.vidros) > LIMITES.vidros ||
        tamanho(v.leds) > LIMITES.leds || tamanho(v.acessorios) > LIMITES.acessorios) return recusa(QTD);
      const entrada = Estrutura.serializar(v);
      if (bytes(entrada) > LIMITES.bytes) return recusa(GRANDE);
      const lido = Estrutura.restaurar(entrada);
      if (!lido) return recusa(INVALIDA);
      if (Object.keys(lido.estrutura.secoesDigitadas).length > LIMITES.secoesDigitadas) return recusa(GRANDE);
      return { ok: true, estrutura: limpa(lido.estrutura) };
    } catch (_) { return recusa(INVALIDA); }
  }

  // forma comparável da estrutura (para saber se há mudança não salva)
  function texto(e) { const r = validarEstrutura(e); return r.ok ? JSON.stringify(r.estrutura) : JSON.stringify(e); }
  const resumo = e => ({ altura: e.altura, largura: e.largura, profundidade: e.profundidade,
    qtdBarras: e.barras.length, qtdVidros: e.vidros.length, qtdLeds: e.leds.length, qtdAcessorios: e.acessorios.length });

  return { LIMITES, validarNome: MovelSalvo.validarNome, validarEstrutura, texto, resumo,
    textoMedidas: MovelSalvo.textoMedidas, filtrar: MovelSalvo.filtrar };
});
