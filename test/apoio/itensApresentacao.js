// Itens de exemplo (formato de dadosApresentacao de orcamentos.html) para os testes de ambientes importados.
const folha = () => ({ largura: 800, posicoes: [], puxadorTotal: false, ladoFuro: '' });
const dados = (extra = {}) => ({
  frente: 'Porta de giro', qtd: 1, pares: false,
  geo: { correr: false, altura: 2100, largura: 800, folhas: [folha()], gap: 0, sobraVao: 0, divH: 0, divV: 0,
    puxador: { tem: false, tipo: 'sobreposto', tamanho: 0 }, furos: { lista: [], referenciaInvertida: false }, trilhoSup: null, trilhoInf: null },
  lados: ['Esquerda'], vao: { altura: 2100, largura: 800 }, correr: { comSistema: false, trilhos: [] },
  revestimento: '', corRevestimento: '', ...extra
});
function correr(n, extra = {}) {
  const d = dados({ frente: 'Porta de Correr', ...extra });
  d.qtd = n; d.geo.correr = true; d.geo.folhas = Array.from({ length: n }, folha); d.lados = Array(n).fill('Esquerda');
  d.vao = { altura: 2133, largura: 800 * n - 30 * (n - 1) };
  return d;
}

module.exports = { dados, correr };
