// ==========================================================================
// Aparência dos materiais (biblioteca de acabamentos): tipos prontos, validação da receita, cor e composição.
// Usado pelo servidor, pela tela Acabamentos e pelo 3D. O tom vem da tabela `cores` (só lida); a receita
// guarda o que o banco antigo não tem (superfície, brilho, transparência). Puro: sem DOM e sem banco.
// Spec: docs/superpowers/specs/2026-12-03-biblioteca-acabamentos-design.md
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.Aparencia = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const t = (id, rotulo, metal, rugosidade, opacidade, extra) => Object.freeze({ id, rotulo, metal, rugosidade, opacidade, ...extra });
  const TIPOS = Object.freeze([
    t('pintura-fosca', 'Pintura fosca', 0.1, 0.75, 1),
    t('pintura-brilhante', 'Pintura brilhante', 0.15, 0.22, 1),
    t('anodizado', 'Anodizado', 0.65, 0.42, 1),
    t('metalico', 'Metálico / inox', 0.9, 0.28, 1),
    t('espelho', 'Espelho', 1, 0.05, 1),
    t('vidro-transparente', 'Vidro transparente', 0, 0.05, 0.35),
    t('vidro-fume', 'Vidro fumê ou colorido', 0, 0.08, 0.65),
    t('acrilico', 'Acrílico leitoso', 0, 0.35, 0.9),
    t('madeira', 'Madeira', 0, 0.55, 1, { madeira: true })
  ]);
  const LISTAS = Object.freeze(['acabamento', 'revestimento']);
  const NOME_MAXIMO = 100;

  const chave = v => String(v == null ? '' : v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const tipoDe = id => TIPOS.find(x => x.id === id) || null;
  const corValida = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

  // REF_SISTEMA da tabela `cores`: ARGB (8 dígitos, o alfa é ignorado) ou RGB (6)
  function hexDeRef(ref) {
    const m = /^(?:[0-9a-f]{2})?([0-9a-f]{6})$/i.exec(String(ref == null ? '' : ref).trim());
    return m ? '#' + m[1].toLowerCase() : null;
  }

  const vazio = v => v === undefined || v === null || v === '';
  function inteiro(v, maximo, rotulo, erros) {
    if (vazio(v)) return null;
    if (Number.isInteger(v) && v >= 0 && v <= maximo) return v;
    erros.push(`${rotulo}: número inteiro de 0 a ${maximo}.`);
    return null;
  }

  function validar(entrada) {
    const e = entrada && typeof entrada === 'object' ? entrada : {};
    const erros = [];
    if (!LISTAS.includes(e.lista)) erros.push('Lista: acabamento ou revestimento.');
    const nome = typeof e.nome === 'string' ? e.nome.trim() : '';
    if (!nome || nome.length > NOME_MAXIMO) erros.push(`Nome: texto de 1 a ${NOME_MAXIMO} caracteres.`);
    const tipo = tipoDe(e.tipo);
    if (!tipo) erros.push('Tipo de superfície desconhecido.');
    let cor = null;
    if (!vazio(e.cor)) {
      if (corValida(e.cor)) cor = e.cor.toLowerCase();
      else erros.push('Cor: use o formato #rrggbb.');
    }
    const brilho = inteiro(e.brilho, 100, 'Brilho', erros);
    const transparencia = inteiro(e.transparencia, 95, 'Transparência', erros);
    if (erros.length) return { ok: false, erros };
    return { ok: true, receita: { lista: e.lista, nome, tipo: tipo.id, cor, brilho, transparencia: tipo.opacidade < 1 ? transparencia : null } };
  }

  function material(receita, hexDaCor) {
    const tipo = receita && tipoDe(receita.tipo);
    if (!tipo) return null;
    const cor = corValida(hexDaCor) ? hexDaCor : corValida(receita.cor) ? receita.cor : null;
    const rugosidade = vazio(receita.brilho) ? tipo.rugosidade : Math.min(1, Math.max(0.02, 1 - receita.brilho / 100));
    const opacidade = vazio(receita.transparencia) || tipo.opacidade >= 1 ? tipo.opacidade : 1 - receita.transparencia / 100;
    const arredondar = n => Math.round(n * 1000) / 1000;
    return { tipo: tipo.id, cor, metal: tipo.metal, rugosidade: arredondar(rugosidade), opacidade: arredondar(opacidade), madeira: !!tipo.madeira };
  }

  function criarBiblioteca(dados) {
    const lista = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
    const receitas = new Map(), cores = new Map();
    lista(dados && dados.aparencias).forEach(r => receitas.set(`${r.lista}|${chave(r.nome)}`, r));
    // nome repetido na tabela de cores: vale a que pode ser escolhida no sistema (Sólida ou Metálica)
    lista(dados && dados.cores).forEach(c => {
      const k = chave(c.nome), atual = cores.get(k);
      if (k && corValida(c.hex) && (!atual || (c.listavel && !atual.listavel))) cores.set(k, c);
    });
    return {
      material(qual, nome, nomeCor) {
        const k = chave(nome);
        const receita = k ? receitas.get(`${qual}|${k}`) : null;
        if (!receita) return null;
        const cor = cores.get(chave(nomeCor));
        return material(receita, cor ? cor.hex : null);
      }
    };
  }

  // esfera de amostra desenhada só com CSS (valor de `background`)
  function amostra(m, corPadrao) {
    const hex = (m && m.cor) || (corValida(corPadrao) ? corPadrao : '#c3c8cd');
    const n = parseInt(hex.slice(1), 16);
    const rgb = [n >> 16 & 255, n >> 8 & 255, n & 255];
    const tom = (fator, alfa) => `rgba(${rgb.map(v => Math.round(fator >= 1 ? v + (255 - v) * (fator - 1) : v * fator)).join(', ')}, ${alfa})`;
    const metal = m ? m.metal : 0, rugosidade = m ? m.rugosidade : 0.5, alfa = m ? m.opacidade : 1;
    const forca = Math.round((1 - rugosidade * 0.85) * 100) / 100, ponto = Math.round(6 + rugosidade * 38);
    const camadas = [`radial-gradient(circle at 32% 28%, rgba(255, 255, 255, ${forca}) 0, rgba(255, 255, 255, 0) ${ponto}%)`];
    if (metal >= 0.6) camadas.push(`linear-gradient(165deg, rgba(255, 255, 255, 0) 35%, rgba(255, 255, 255, ${Math.round(metal * 45) / 100}) 52%, rgba(0, 0, 0, ${Math.round(metal * 35) / 100}) 66%, rgba(255, 255, 255, 0) 85%)`);
    if (m && m.madeira) camadas.push('repeating-linear-gradient(96deg, rgba(0, 0, 0, 0) 0 5px, rgba(0, 0, 0, 0.22) 5px 7px, rgba(255, 255, 255, 0.08) 7px 11px)');
    camadas.push(`radial-gradient(circle at 38% 34%, ${tom(1.25, alfa)} 0, ${tom(1, alfa)} 45%, ${tom(0.45, alfa)} 100%)`);
    return camadas.join(', ');
  }

  return { TIPOS, LISTAS, NOME_MAXIMO, chave, hexDeRef, validar, material, criarBiblioteca, amostra };
});
