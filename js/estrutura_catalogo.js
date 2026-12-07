// ==========================================================================
// Catálogo da estrutura de alumínio e vidro: os produtos que a camada oferece (barras, vidros, LED/acessórios)
// e os acabamentos de cada produto, lidos das rotas que já existem (/catalogos e /catalogos_filtro).
// As respostas dessas rotas são listas de nomes (MODELO do cadastro). Sem DOM e sem dinheiro.
// api.obter(caminho) -> JSON (mesmo estilo de js/kit_correr_tela.js).
// ==========================================================================
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.EstruturaCatalogo = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CAMINHO_CATALOGOS = '/catalogos';
  const CAMINHO_TRILHOS = '/catalogos_filtro?campo=avulsos&chave=Trilhos';
  // Decisão do dono confirmada: fonte e touch = classe 'Acessórios' (avulsos "Acessório", esta rota);
  // LED = classe 'Perfil' (lista `leds`, de catalogos.perfis; sem rota nova).
  const CAMINHO_ACESSORIOS = '/catalogos_filtro?campo=avulsos&chave=' + encodeURIComponent('Acessório');
  const MSG_FALHA = 'Não foi possível carregar os produtos do cadastro.';

  // ordem das fontes de barras: em nome repetido, a primeira vence
  const FONTES_BARRAS = [['perfis', 'Perfil'], ['materiais_serr', 'Perfil AC'], ['puxadores', 'Puxador']];

  const nomes = v => (Array.isArray(v) ? v.filter(n => typeof n === 'string' && n !== '') : []);
  const semAcento = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const comparar = (a, b) => {
    const x = semAcento(a), y = semAcento(b);
    return x < y ? -1 : x > y ? 1 : (a < b ? -1 : a > b ? 1 : 0);
  };
  // LED como palavra inteira, sem acento e sem caixa ('PELEDRO' não é LED)
  const ehLed = nome => /\bled\b/.test(semAcento(nome));

  function montar(entrada) {
    const { catalogos, trilhos, acessorios } = entrada || {};
    const cat = catalogos && typeof catalogos === 'object' ? catalogos : {};
    const vistos = new Set();
    const barras = [];
    const juntar = (lista, classe) => nomes(lista).forEach(produto => {
      if (vistos.has(produto)) return;
      vistos.add(produto);
      barras.push({ produto, classe });
    });
    FONTES_BARRAS.forEach(([chave, classe]) => juntar(cat[chave], classe));
    juntar(trilhos, 'Trilhos');
    barras.sort((a, b) => comparar(a.produto, b.produto));
    // LED vem de catalogos.perfis (classe Perfil); se nenhum nome tiver a palavra LED, vai a lista inteira
    // e as barras ficam como estavam
    const perfis = nomes(cat.perfis);
    const comLed = perfis.filter(ehLed);
    const leds = (comLed.length ? comLed : perfis).slice().sort(comparar);
    const tirar = new Set(comLed);
    return {
      barras: tirar.size ? barras.filter(b => !tirar.has(b.produto)) : barras,
      vidros: nomes(cat.revestimentos),
      acessorios: nomes(acessorios),
      acabamentosGerais: nomes(cat.acabamentos),
      leds
    };
  }

  function acabamentosDe(permitidos, gerais) {
    const p = nomes(permitidos);
    return p.length ? p : nomes(gerais);
  }

  function criar(api) {
    let promessa = null;           // uma leitura por sessão; apagada se falhar
    const porProduto = new Map();  // produto -> promessa dos acabamentos

    function carregar() {
      if (!promessa) {
        promessa = Promise.all([api.obter(CAMINHO_CATALOGOS), api.obter(CAMINHO_TRILHOS), api.obter(CAMINHO_ACESSORIOS)])
          .then(([catalogos, trilhos, acessorios]) => montar({ catalogos, trilhos, acessorios }))
          .catch(() => { promessa = null; throw new Error(MSG_FALHA); });
      }
      return promessa;
    }

    function acabamentos(produto) {
      const chave = String(produto == null ? '' : produto);
      if (!porProduto.has(chave)) {
        const caminho = '/catalogos_filtro?campo=acabamentos&chave=' + encodeURIComponent(chave);
        // espera as duas leituras terminarem antes de rejeitar: assim a próxima tentativa já encontra o catálogo
        // limpo (nunca a promessa que ainda vai falhar)
        const p = Promise.allSettled([api.obter(caminho), carregar()]).then(([permitidos, cat]) => {
          if (permitidos.status === 'rejected' || cat.status === 'rejected') {
            porProduto.delete(chave);
            throw new Error(MSG_FALHA);
          }
          return acabamentosDe(permitidos.value, cat.value.acabamentosGerais);
        });
        porProduto.set(chave, p);
      }
      return porProduto.get(chave);
    }

    return { carregar, acabamentos };
  }

  return { CAMINHO_CATALOGOS, CAMINHO_TRILHOS, CAMINHO_ACESSORIOS, MSG_FALHA, montar, acabamentosDe, criar };
});
