// Validação dos cadastros de fornecedores e de funcionários (funções puras, testáveis sem banco).
// Regras tiradas dos formulários do VB (frm_Cadastro_Fornecedores e frm_Funcionários); o que o VB deixa livre continua livre.
const { cpfValido, formatarCpf, documentoFormatado, soDigitos } = require('./documentos');

const CLASSES_FORNECEDOR = ['Matéria prima', 'Insumos', 'Serviços', 'Geral'];
const STATUS_FORNECEDOR = ['Ativo', 'Inativo'];
const SITUACOES_FUNCIONARIO = ['Ativo', 'Inativo', 'Demitido'];

// campos de dinheiro do funcionário: chave da API -> coluna da tabela `funcionarios`, com o rótulo para as mensagens
const DINHEIRO_FUNCIONARIO = [
  ['salarioBase', 'SALARIO_BASE', 'Salário base'], ['fgts', 'FGTS', 'FGTS'], ['ferias', 'FERIAS_1_12', 'Férias (1/12)'],
  ['feriasFgts', 'FERIAS_FGTS_1_12', 'FGTS das férias'], ['decimo', 'DECIMO_1_12', '13º (1/12)'], ['decimoFgts', 'DECIMO_1_12_FGTS', 'FGTS do 13º'],
  ['almoco', 'ALMOCO', 'Almoço'], ['transporte', 'TRANSPORTE', 'Transporte'], ['planoSaude', 'PLANO_SAUDE', 'Plano de saúde'],
  ['segVida', 'SEG_VIDA', 'Seguro de vida'], ['outros', 'OCIOSIDADE', 'Outros']
];
// Insalubridade (R$): a coluna `funcionarios.INSALUBRIDADE` é só um sinalizador 0/1; o valor em reais é UM só para todos, digitado na tela de
// funcionários e gravado em `dados_gerais` (NOME = 'Insalubridade'). Enquanto essa linha não existir vale 20% do salário mínimo.
const CAMPOS_DINHEIRO_FUNCIONARIO = [...DINHEIRO_FUNCIONARIO.map(([k]) => k), 'insalubridadeValor'];
const CALCULADOS = ['fgts', 'ferias', 'feriasFgts', 'decimo', 'decimoFgts', 'insalubridadeValor'];
const ALIQUOTA_FGTS = 0.08;
const ALIQUOTA_INSALUBRIDADE = 0.2;
const arred = n => Math.round((n + Number.EPSILON) * 100) / 100;

// Encargos calculados (nunca vêm do cliente):
// FGTS = 8% do salário; férias (1/12) = salário/12 + 1/3 disso; FGTS das férias = 8% das férias; 13º (1/12) = salário/12; FGTS do 13º = 8% do 13º; insalubridade = o valor de `valorInsalubridade`, não depende do salário base.
// A insalubridade só vale se o funcionário recebe (sinalizador 0/1, `recebeInsalubridade`); sem ele é 0. Se recebe mas não há valor digitado nem
// salário mínimo, o valor é `null` = PENDÊNCIA (nunca 0 nem estimativa).
const valorValido = v => Number.isFinite(Number(v)) && Number(v) > 0 && v !== null && v !== '';
// valor em vigor: o digitado (dados_gerais, 'Insalubridade'); sem ele, 20% do salário mínimo; sem os dois, null
const valorInsalubridade = (digitado, salarioMinimo) =>
  valorValido(digitado) ? arred(Number(digitado)) : valorValido(salarioMinimo) ? arred(Number(salarioMinimo) * ALIQUOTA_INSALUBRIDADE) : null;
// true quando o funcionário recebe insalubridade mas não há valor para ela
const insalubridadePendente = (recebeInsalubridade, valor) => !!recebeInsalubridade && !valorValido(valor);
function calcularEncargos(salarioBase, recebeInsalubridade = false, insalubridade = null) {
  const sb = Number(salarioBase) || 0;
  const ferias = arred(sb / 12 * 4 / 3), decimo = arred(sb / 12);
  return { fgts: arred(sb * ALIQUOTA_FGTS), ferias, feriasFgts: arred(ferias * ALIQUOTA_FGTS), decimo, decimoFgts: arred(decimo * ALIQUOTA_FGTS),
    insalubridadeValor: !recebeInsalubridade ? 0 : valorValido(insalubridade) ? arred(Number(insalubridade)) : null };
}

const t = v => String(v ?? '').trim();
const LIMITE_DINHEIRO = 9999999.99;

function dataIso(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t(v));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 1900 ? t(v) : null;
}

// número >= 0 com 2 casas; vazio = 0; aceita "1234,56" ou "1234.56"; fora disso NaN
function dinheiro(v) {
  if (v === undefined || v === null || t(v) === '') return 0;
  let s = t(v);
  if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  const n = typeof v === 'number' ? v : Number(s);
  if (!Number.isFinite(n) || n < 0 || n > LIMITE_DINHEIRO) return NaN;
  return Math.round(n * 100) / 100;
}

// confere tamanho; devolve o texto cortado nas pontas
function campo(erros, valor, rotulo, max, { obrigatorio = false } = {}) {
  const s = t(valor);
  if (obrigatorio && !s) erros.push(`${rotulo} é obrigatório.`);
  else if (s.length > max) erros.push(`${rotulo} muito longo (máximo ${max} caracteres).`);
  return s;
}

function lerUf(erros, valor, { obrigatorio }) {
  const s = t(valor).toUpperCase();
  if (!s) { if (obrigatorio) erros.push('UF é obrigatória.'); return ''; }
  if (!/^[A-Z]{2}$/.test(s)) erros.push('UF deve ter 2 letras.');
  return s;
}

function validarFornecedor(b = {}) {
  const erros = [];
  const razao = campo(erros, b.razao, 'Razão social', 120, { obrigatorio: true });
  if (razao === '.') erros.push('Razão social inválida.');
  const dados = {
    razao,
    fantasia: campo(erros, b.fantasia, 'Nome fantasia', 120),
    endereco: campo(erros, b.endereco, 'Endereço', 120),
    numero: campo(erros, b.numero, 'Número', 20),
    bairro: campo(erros, b.bairro, 'Bairro', 80),
    cidade: campo(erros, b.cidade, 'Cidade', 80, { obrigatorio: true }),
    uf: lerUf(erros, b.uf, { obrigatorio: true }),
    cep: campo(erros, b.cep, 'CEP', 12),
    email: campo(erros, b.email, 'E-mail', 120),
    telefone: campo(erros, b.telefone, 'Telefone', 40),
    inscricaoEstadual: campo(erros, b.inscricaoEstadual, 'Inscrição estadual', 30),
    classe: t(b.classe),
    status: t(b.status) || 'Ativo'
  };
  if (dados.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) erros.push('E-mail inválido.');
  const doc = t(b.cnpj);
  if (doc) {
    const f = documentoFormatado(doc);
    if (!f) erros.push('CNPJ/CPF inválido.'); else dados.cnpj = f;
  } else dados.cnpj = '';
  if (!CLASSES_FORNECEDOR.includes(dados.classe)) erros.push(`Escolha a classe (${CLASSES_FORNECEDOR.join(', ')}).`);
  if (!STATUS_FORNECEDOR.includes(dados.status)) erros.push('Situação inválida (Ativo ou Inativo).');
  return { erros, dados };
}

// podeValores: sem `valores.ver` os campos de dinheiro nem são lidos (a rota mantém os que já estão gravados)
// Custo total mensal = soma de todos os campos de dinheiro da seção (em centavos, para não acumular erro de ponto flutuante). Só leitura: não é gravado.
function custoTotalMensal(v = {}) {
  const centavos = x => { const n = Number(String(x ?? '').trim().replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
  return CAMPOS_DINHEIRO_FUNCIONARIO.reduce((t, k) => t + centavos(v[k]), 0) / 100;
}

// Custo total mensal de um funcionário a partir do que o servidor guarda (salário e benefícios digitados); os encargos são recalculados, como no formulário.
function custoTotalFuncionario(v = {}, insalubridade = null) {
  return custoTotalMensal({ ...v, ...calcularEncargos(dinheiro(v.salarioBase) || 0, !!Number(v.insalubridade), insalubridade) });
}

function validarFuncionario(b = {}, { podeValores = false, insalubridade = null } = {}) {
  const erros = [];
  const dados = {
    nome: campo(erros, b.nome, 'Nome', 120, { obrigatorio: true }),
    situacao: t(b.situacao) || 'Ativo',
    endereco: campo(erros, b.endereco, 'Endereço', 120),
    bairro: campo(erros, b.bairro, 'Bairro', 80),
    cidade: campo(erros, b.cidade, 'Cidade', 80),
    uf: lerUf(erros, b.uf, { obrigatorio: false }),
    cep: campo(erros, b.cep, 'CEP', 12),
    telefone: campo(erros, b.telefone, 'Telefone', 40),
    identidade: campo(erros, b.identidade, 'Identidade', 30),
    cargo: campo(erros, b.cargo, 'Cargo', 60, { obrigatorio: true }),
    insalubridade: b.insalubridade === true || b.insalubridade === 1 || b.insalubridade === '1' ? 1 : 0
  };
  if (!SITUACOES_FUNCIONARIO.includes(dados.situacao)) erros.push('Situação inválida (Ativo, Inativo ou Demitido).');
  const cpf = t(b.cpf);
  if (cpf) { if (cpfValido(cpf)) dados.cpf = formatarCpf(cpf); else erros.push('CPF inválido.'); } else dados.cpf = '';
  dados.admissao = dataIso(b.admissao);
  if (!dados.admissao) erros.push('Informe a data de admissão (AAAA-MM-DD).');
  const dem = t(b.demissao);
  dados.demissao = dem ? dataIso(dem) : null;
  if (dem && !dados.demissao) erros.push('Data de demissão inválida (AAAA-MM-DD).');
  if (dados.situacao === 'Demitido' && !dem) erros.push('Informe a data de demissão.');
  if (dados.admissao && dados.demissao && dados.demissao < dados.admissao) erros.push('A demissão não pode ser anterior à admissão.');
  if (podeValores) {
    for (const [chave, , rotulo] of DINHEIRO_FUNCIONARIO) {
      if (CALCULADOS.includes(chave)) continue; // vêm do cálculo abaixo, nunca do cliente
      const n = dinheiro(b[chave]);
      if (Number.isNaN(n)) erros.push(`${rotulo}: informe um número de 0 a ${LIMITE_DINHEIRO.toLocaleString('pt-BR')}.`); else dados[chave] = n;
    }
    if (Number.isFinite(dados.salarioBase)) Object.assign(dados, calcularEncargos(dados.salarioBase, dados.insalubridade === 1, insalubridade));
  }
  return { erros, dados };
}

module.exports = { CLASSES_FORNECEDOR, STATUS_FORNECEDOR, SITUACOES_FUNCIONARIO, DINHEIRO_FUNCIONARIO, CAMPOS_DINHEIRO_FUNCIONARIO,
  CALCULADOS, ALIQUOTA_FGTS, ALIQUOTA_INSALUBRIDADE, insalubridadePendente, valorInsalubridade, valorValido, calcularEncargos, custoTotalMensal, custoTotalFuncionario, dataIso, dinheiro, validarFornecedor, validarFuncionario, soDigitos };
