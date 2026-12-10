// ==========================================================================
// Biblioteca de móveis (PURO, navegador e Node): o que pode ser guardado de um móvel do montador.
// A validação de base é a mesma da restauração do rascunho (Movel.restaurar); o que se grava é uma cópia
// só com as chaves conhecidas (sem o vínculo da tela, sem dinheiro). Regras: docs/regras/montador-movel.md
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode ? fabrica(require('./movel.js'), require('./movel_frentes.js')) : fabrica(raiz.Movel, raiz.MovelFrentes);
  if (noNode) module.exports = lib;
  else raiz.MovelSalvo = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes) {
  'use strict';

  // bytes fica abaixo do limite de corpo do servidor (100 KB)
  const LIMITES = { nome: 80, bytes: 60000, pecas: 200, frentes: 60, numero: 100000, cores: 20 };
  const INVALIDO = 'O móvel não pôde ser lido.';

  function validarNome(v) {
    const nome = typeof v === 'string' ? v.trim() : '';
    if (!nome) return { ok: false, erro: 'Informe o nome do móvel.' };
    if (nome.length > LIMITES.nome) return { ok: false, erro: `O nome do móvel tem no máximo ${LIMITES.nome} caracteres.` };
    return { ok: true, nome };
  }

  const num = v => { if (!Number.isFinite(v) || Math.abs(v) > LIMITES.numero) throw new Error('número'); return v; };
  const um = (v, opcoes) => { if (!opcoes.includes(v)) throw new Error('opção'); return v; };
  const ref = v => v === 'caixa' ? v : num(v);
  const limite = l => l.mm === undefined ? { ref: ref(l.ref) } : { mm: num(l.mm) };
  const ferragem = f => f === null || f === undefined ? null : f.t === undefined || f.t === null ? { tipo: f.tipo } : { tipo: f.tipo, t: num(f.t) };

  function pecaLimpa(p) {
    const s = { id: num(p.id), tipo: p.tipo, espessura: num(p.espessura), pos: { de: um(p.pos.de, ['inicio', 'fim']), mm: num(p.pos.mm) },
      ini: limite(p.ini), fim: limite(p.fim), recuoFrente: num(p.recuoFrente), divideFrente: p.divideFrente === true };
    if (p.tipo === 'fundo') Object.assign(s, { ini2: limite(p.ini2), fim2: limite(p.fim2) });
    if (p.recuoTras) s.recuoTras = num(p.recuoTras);
    return s;
  }
  function frenteLimpa(f) {
    return { id: num(f.id), tipo: f.tipo, vao: Object.fromEntries(Movel.LADOS.map(l => [l, ref(f.vao[l])])), ordem: num(f.ordem),
      fixo: f.fixo || null, dobradica: um(f.dobradica, ['esquerda', 'direita']), ferragem: ferragem(f.ferragem),
      bordas: Object.fromEntries(Movel.LADOS.map(l => [l, ferragem(f.bordas[l])])),
      ...(f.qtdDobradicas === undefined ? {} : { qtdDobradicas: f.qtdDobradicas }) };
  }
  function limpo(m) {
    const t = m.tamponado;
    const lado = l => ({ ligado: t[l].ligado === true, espessura: num(t[l].espessura) });
    const s = {
      versao: 1, altura: m.altura, largura: m.largura, profundidade: m.profundidade,
      tamponado: { esquerdo: lado('esquerdo'), direito: lado('direito'), cima: lado('cima'), baixo: lado('baixo'), recuo: num(t.recuo) },
      ferragem: ferragem(m.ferragem), ferragemGaveta: ferragem(m.ferragemGaveta), folgaEmbutida: num(m.folgaEmbutida), folgaEntre: num(m.folgaEntre),
      rodape: m.rodape ? { altura: num(m.rodape.altura), recuo: num(m.rodape.recuo) } : null,
      pecas: m.pecas.map(pecaLimpa), frentes: m.frentes.map(frenteLimpa), proximoId: num(m.proximoId)
    };
    if (m.ferragemBasculante) s.ferragemBasculante = ferragem(m.ferragemBasculante);
    const cores = Object.entries(m.cores || {})
      .filter(([k, v]) => /^[a-z]{1,20}$/.test(k) && typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)).slice(0, LIMITES.cores);
    if (cores.length) s.cores = Object.fromEntries(cores);
    // peças bloqueadas: só as que existem (rodapé e tamponamento são texto); móvel sem bloqueio não ganha o campo
    const existentes = new Set([...s.pecas, ...s.frentes].map(p => p.id));
    const bloqueadas = [...new Set(m.bloqueadas || [])].filter(i => typeof i === 'string' || existentes.has(i));
    if (bloqueadas.length) s.bloqueadas = bloqueadas;
    if (Array.isArray(m.encaixes)) s.encaixes = Movel.limparEncaixes(m);
    // nomes dados às peças: só quando há algum (móvel antigo não ganha o campo)
    const nomes = Movel.limparNomes(m);
    if (Object.keys(nomes).length) s.nomes = nomes;
    return s;
  }

  const bytes = t => new TextEncoder().encode(t).length;
  function validarMovel(v) {
    const recusa = erro => ({ ok: false, erros: [erro] });
    try {
      const entrada = JSON.stringify({ versao: 1, movel: v });
      if (bytes(entrada) > LIMITES.bytes) return recusa('O móvel é grande demais para a biblioteca.');
      const lido = Movel.restaurar(entrada);
      if (!lido) return recusa(INVALIDO);
      const m = lido.movel;
      if (m.pecas.length > LIMITES.pecas || m.frentes.length > LIMITES.frentes) {
        return recusa(`A biblioteca aceita até ${LIMITES.pecas} peças e ${LIMITES.frentes} frentes por móvel.`);
      }
      const movel = limpo(Frentes.limparDobradicas(m)), ids = [...movel.pecas, ...movel.frentes].map(p => p.id);
      if (new Set(ids).size !== ids.length || ids.some(i => !Number.isInteger(i) || i < 1 || i >= movel.proximoId)) return recusa(INVALIDO);
      Movel.resolver(movel); Frentes.medir(movel);
      return { ok: true, movel };
    } catch (_) { return recusa(INVALIDO); }
  }

  // forma comparável do móvel (para saber se há mudança não salva)
  function texto(m) { const r = validarMovel(m); return r.ok ? JSON.stringify(r.movel) : JSON.stringify(m); }
  const resumo = m => ({ altura: m.altura, largura: m.largura, profundidade: m.profundidade, qtdPecas: m.pecas.length, qtdFrentes: m.frentes.length });
  const textoMedidas = m => `Altura ${m.altura} × Largura ${m.largura} × Profundidade ${m.profundidade} mm`;
  const semAcento = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const filtrar = (lista, busca) => lista.filter(k => semAcento(k.nome).includes(semAcento(busca)));

  return { LIMITES, validarNome, validarMovel, texto, resumo, textoMedidas, filtrar };
});
