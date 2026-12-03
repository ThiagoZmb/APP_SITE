// ==========================================================================
// Painel da apresentação 3D: regras (grupos dos objetos, busca, seleção, resumos) e peças de tela (seções que
// abrem, abas e árvore de objetos). Nada é gravado; textos de fora entram só por textContent.
// Spec: docs/superpowers/specs/2026-12-03-painel-3d-design.md
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ApresentacaoPainel = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GRUPOS = [
    ['cozinha', 'Cozinha', ['bancada', 'geladeira', 'torre']],
    ['mesa', 'Mesa e cadeiras', ['mesa', 'cadeira']],
    ['sala', 'Sala', ['sofa', 'poltrona', 'tv', 'tapete', 'estante']],
    ['quarto', 'Quarto', ['cama', 'criado', 'guarda-roupa']],
    ['banheiro', 'Banheiro', ['vaso-sanitario', 'pia', 'box']],
    ['servico', 'Área de serviço', ['maquina-lavar', 'tanque']],
    ['decoracao', 'Decoração', ['planta', 'luminaria']],
    ['outros', 'Outros', []]
  ].map(([id, rotulo, tipos]) => ({ id, rotulo, tipos }));

  const grupoDoTipo = tipo => (GRUPOS.find(g => g.tipos.includes(tipo)) || GRUPOS[GRUPOS.length - 1]).id;
  function agrupar(moveis, nomes) {
    const itens = (moveis || []).map((m, i) => ({ grupo: grupoDoTipo(m.tipo), item: { id: m.id, nome: nomes[i], visivel: !!m.visivel, coube: m.coube !== false } }));
    return GRUPOS.map(g => ({ id: g.id, rotulo: g.rotulo, itens: itens.filter(x => x.grupo === g.id).map(x => x.item) })).filter(g => g.itens.length);
  }

  const chave = v => String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  function filtrar(grupos, busca) {
    const t = chave(busca);
    if (!t) return grupos;
    return grupos.map(g => (chave(g.rotulo).includes(t) ? g : { ...g, itens: g.itens.filter(i => chave(i.nome).includes(t)) })).filter(g => g.itens.length);
  }

  const selecionarNome = (sel, id, somar) => (somar ? (sel.includes(id) ? sel.filter(x => x !== id) : sel.concat(id))
    : sel.length === 1 && sel[0] === id ? [] : [id]);
  const queCabem = g => g.itens.filter(i => i.coube);
  function selecionarGrupo(sel, grupo, somar) {
    const ids = queCabem(grupo).filter(i => i.visivel).map(i => i.id);
    return somar ? sel.concat(ids.filter(id => !sel.includes(id))) : ids;
  }
  const visibilidadeDoGrupo = grupo => ({ ids: queCabem(grupo).map(i => i.id), ligar: !queCabem(grupo).some(i => i.visivel) });

  const mm = n => Math.round(Number(n));
  function resumoMedidas(cena) {
    const c = cena || {};
    if (c.importado) return `Teto ${mm(c.importado.medidas.teto)} × L ${mm(c.importado.medidas.largura)}`;
    if (c.divisoria) return `Teto ${mm(c.divisoria.medidas.peDireito)} × L ${mm(c.divisoria.medidas.largura)}`;
    return c.vao ? `Vão A ${mm(c.vao.altura)} × L ${mm(c.vao.largura)}` : '';
  }

  return { GRUPOS, agrupar, filtrar, selecionarNome, selecionarGrupo, visibilidadeDoGrupo, resumoMedidas };
});
