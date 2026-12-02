// Kit de porta de correr: validação do que pode ser guardado (função pura).
// O kit é um ponto de partida para a frente Portas de correr: nunca guarda medidas do vão, larguras das folhas,
// furações nem dinheiro. Chave que não está aqui é descartada.
// Spec: docs/superpowers/specs/2026-12-02-kits-de-correr-design.md
const ORIGEM_SIS = 'SISTEMA DE CORRER';
const LIMITES = { nome: 80, texto: 190, obs: 1000, folhas: 50, divisores: 50, acessorios: 60, qtdAcessorio: 9999, tamanho: 100000, digitos: 5 };

const TEXTOS = ['perfil', 'acabamento', 'cor', 'puxador', 'tipoPuxador', 'tipoPuxadorNativo', 'acabPux', 'corPux',
  'revestimento', 'corRevest', 'divisor', 'sistema'];
const DIGITOS = ['tamanhoPux', 'transpasse'];

const ehObjeto = v => !!v && typeof v === 'object' && !Array.isArray(v);
const inteiro = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

function validarNome(v) {
  const nome = typeof v === 'string' ? v.trim() : '';
  if (!nome) return { ok: false, erro: 'Informe o nome do kit.' };
  if (nome.length > LIMITES.nome) return { ok: false, erro: `O nome do kit tem no máximo ${LIMITES.nome} caracteres.` };
  return { ok: true, nome };
}

function validarConteudo(v) {
  if (!ehObjeto(v) || !ehObjeto(v.detalhes)) return { ok: false, erros: ['Conteúdo do kit inválido.'] };
  const erros = [];
  const texto = (valor, campo, max = LIMITES.texto) => {
    if (valor === undefined || valor === null) return '';
    if (typeof valor !== 'string') { erros.push(`Campo "${campo}" inválido.`); return ''; }
    const t = valor.trim();
    if (t.length > max) erros.push(`Campo "${campo}" passa de ${max} caracteres.`);
    return t;
  };
  const numero = (valor, campo, min, max) => {
    if (!inteiro(valor, min, max)) { erros.push(`Campo "${campo}" precisa ser um número inteiro de ${min} a ${max}.`); return min; }
    return valor;
  };

  const d = v.detalhes;
  const detalhes = {};
  for (const k of TEXTOS) detalhes[k] = texto(d[k], k);
  for (const k of DIGITOS) {
    detalhes[k] = texto(d[k], k, LIMITES.digitos);
    if (!/^\d*$/.test(detalhes[k])) erros.push(`Campo "${k}" aceita só números inteiros.`);
  }
  const posicoes = d.posicoesFolhas === undefined ? [''] : d.posicoesFolhas;
  if (!Array.isArray(posicoes) || posicoes.length > LIMITES.folhas) erros.push('Posições do puxador inválidas.');
  detalhes.posicoesFolhas = Array.isArray(posicoes) ? posicoes.slice(0, LIMITES.folhas).map(p => texto(p, 'posição do puxador')) : [''];
  detalhes.divH = numero(d.divH ?? 0, 'divisores horizontais', 0, LIMITES.divisores);
  detalhes.divV = numero(d.divV ?? 0, 'divisores verticais', 0, LIMITES.divisores);
  for (const k of ['pares', 'todaExt', 'desempenador']) detalhes[k] = d[k] === true;
  if (!detalhes.perfil) erros.push('Escolha o perfil antes de salvar o kit.');

  const lista = v.acessorios === undefined ? [] : v.acessorios;
  if (!Array.isArray(lista) || lista.length > LIMITES.acessorios) erros.push(`O kit aceita até ${LIMITES.acessorios} acessórios.`);
  const acessorios = (Array.isArray(lista) ? lista.slice(0, LIMITES.acessorios) : []).map(a => {
    if (!ehObjeto(a)) { erros.push('Acessório inválido.'); return null; }
    const nome = texto(a.nome, 'nome do acessório');
    if (!nome) erros.push('Acessório sem nome.');
    return { nome, qtd: numero(a.qtd, `quantidade de ${nome || 'acessório'}`, 1, LIMITES.qtdAcessorio),
      tamanho: numero(a.tamanho ?? 0, `tamanho de ${nome || 'acessório'}`, 0, LIMITES.tamanho),
      origem: a.origem === ORIGEM_SIS ? ORIGEM_SIS : 'MANUAL' };
  }).filter(Boolean);

  const conteudo = { esquema: 1, qtd: numero(v.qtd, 'quantidade de folhas', 1, LIMITES.folhas), obs: texto(v.obs, 'observação', LIMITES.obs),
    detalhes: ordenar(detalhes), acessorios };
  return erros.length ? { ok: false, erros } : { ok: true, conteudo };
}

// ordem estável das chaves no JSON gravado
function ordenar(d) {
  const ordem = ['perfil', 'acabamento', 'cor', 'puxador', 'tipoPuxador', 'tipoPuxadorNativo', 'posicoesFolhas', 'acabPux', 'corPux',
    'tamanhoPux', 'revestimento', 'corRevest', 'divisor', 'divH', 'divV', 'pares', 'todaExt', 'sistema', 'transpasse', 'desempenador'];
  return Object.fromEntries(ordem.map(k => [k, d[k]]));
}

module.exports = { validarNome, validarConteudo, LIMITES, ORIGEM_SIS };
