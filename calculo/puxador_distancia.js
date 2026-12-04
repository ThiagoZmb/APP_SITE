'use strict';
// Puxador em posição livre (funções puras): a distância (mm) vai do topo da folha, ou da esquerda no topo/base, até o começo do puxador.
// Gravada em web_puxador_posicao, uma linha por item: DADOS = { linha, linhas }. `linha` é o id da linha do item em ped_orc_lista_itens:
// se o VB regravar o documento, ou o número for reaproveitado, os ids mudam e a distância antiga deixa de valer. `linhas` segue as
// linhas do item em ped_orc_itens_v4 (folhas iguais ficam juntas): para cada uma, a distância de cada puxador (null = posição do nome).

const nomesDaPosicao = p => String(p ?? '').split(',').map(s => s.trim()).filter(Boolean);
const deitado = nome => /^(TOPO|BASE)/i.test(nome);
const temDistancia = lista => Array.isArray(lista) && lista.some(v => v !== null && v !== undefined);

// distâncias de uma folha alinhadas aos puxadores da posição dela; null quando nenhuma
function distanciasDaFolha(distancias, posicao) {
  const nomes = nomesDaPosicao(posicao);
  const alinhadas = nomes.map((_, k) => { const v = (distancias || [])[k]; return typeof v === 'number' && Number.isFinite(v) ? v : null; });
  return temDistancia(alinhadas) ? alinhadas : null;
}

// mensagem da primeira folha em que um puxador sai da folha (folhas no formato de folhasDoItem); null = todas cabem
function foraDaFolha(folhas) {
  for (const [i, f] of folhas.entries()) {
    const nomes = nomesDaPosicao(f.posicaoPuxador);
    for (const [k, v] of (f.distanciasPux || []).entries()) {
      if (v === null || /total/i.test(nomes[k])) continue;
      const lado = deitado(nomes[k]) ? f.largura : f.altura;
      if (!Number.isInteger(v) || v < 0 || (lado > 0 && v + (f.tamanhoPuxador || 0) > lado)) return `Folha ${i + 1}: o puxador a ${v} mm não cabe na folha.`;
    }
  }
  return null;
}

// texto de DADOS para os grupos de folhas gravados (gruposDoItem), ou null quando o item não tem distância nenhuma
function linhasParaGravar(grupos) {
  const linhas = grupos.map(g => g.folha.distanciasPux || []);
  return linhas.some(temDistancia) ? linhas : null;
}
const dadosDe = (linha, linhas) => JSON.stringify({ linha: Number(linha), linhas });

// distâncias gravadas do item `n` de um documento lido (linhas.lista + linhas.dist), uma lista por linha de itens_v4; null = não há (ou não vale)
function lerDoItem(linhas, n) {
  const gravada = (linhas.dist || []).find(r => Number(r.ITEM) === n);
  const lista = gravada && (linhas.lista || []).find(l => Number(l.ITEM) === n);
  if (!lista) return null;
  let dados;
  try { dados = JSON.parse(gravada.DADOS); } catch { return null; }
  if (!dados || Number(dados.linha) !== Number(lista.id) || !Array.isArray(dados.linhas)) return null;
  const limpas = dados.linhas.map(l => (Array.isArray(l) ? l.map(v => (Number.isInteger(v) && v >= 0 ? v : null)) : []));
  return limpas.some(temDistancia) ? limpas : null;
}

module.exports = { nomesDaPosicao, deitado, temDistancia, distanciasDaFolha, foraDaFolha, linhasParaGravar, dadosDe, lerDoItem };
