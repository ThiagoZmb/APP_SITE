// Lista de bancos do Novo movimento (combo "Banco" e datalist lista-bancos): função pura, testável sem banco.
// Junta os bancos CADASTRADOS (tabela de bancos, colunas NUMERO e NOME) com os bancos já usados em movimentos
// (DISTINCT BANCO de fluxo_de_caixa), para que um banco novo sem movimento ainda apareça e os antigos continuem aparecendo.
// Sem duplicar: a comparação ignora maiúsculas, acentos não mudam e espaços nas pontas são cortados.

function juntarBancos(...listas) {
  const vistos = new Map();
  for (const lista of listas) {
    for (const item of Array.isArray(lista) ? lista : []) {
      const nome = String(item ?? '').trim();
      if (!nome) continue;
      const chave = nome.toLowerCase();
      if (!vistos.has(chave)) vistos.set(chave, nome);
    }
  }
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

module.exports = { juntarBancos };
