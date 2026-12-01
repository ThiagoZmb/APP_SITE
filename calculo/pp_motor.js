// ==========================================================================
// Produtos prontos: motor de componentes e preço (servidor).
// O item chega do navegador (não confiável): forma errada, resposta faltando, fórmula que falha, produto sem preço
// ou medida impossível lançam ErroPreco dizendo o quê e onde; nada vira zero nem some em silêncio.
// Preço de cada componente = arred2(quantidade × medida × VALOR_FIXO × (1 + % do acabamento) × (1 + % do modelo));
// a soma segue como o Avulso: desconto do cliente de desconto fixo, percentuais da linha, arredondamento.
// O % do modelo só aparece por número na auditoria de quem gere modelos (mostrarPercentual) e nunca vai para a tela.
// ==========================================================================
const PPFormula = require('./pp_formula');
const PPDefinicao = require('./pp_definicao');
const { ErroPreco, aplicarPercentuais } = require('./precos');

const FRENTE_PP = 'Produto pronto';
const { PAPEIS, COBRANCAS, ESPESSURA_VIDRO_MM, LIMITES } = PPDefinicao;
const MAX_AJUSTES = LIMITES.componentes;     // 60
const MAX_EXTRAS = LIMITES.extras;           // 20
const MAX_QTD_AJUSTE = 9999;
const MAX_ACABAMENTO = 60;
const MAX_PRODUTO = 200;
const MAX_COR = LIMITES.nome;                // 80
const MAX_FRASE = 500;
const ID_EXTRA = /^[a-z][a-z0-9_]{0,29}$/;

const ehObjeto = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const tem = (o, k) => ehObjeto(o) && Object.prototype.hasOwnProperty.call(o, k);
// tira o resto binário antes de arredondar (1.005 × 100 = 100.49999999999999)
const limpar = n => Number(n.toPrecision(15));
// resultado de fórmula em mm ou peças: além do resto relativo, o resto absoluto perto de zero (0.3-0.1-0.2 = -2.8e-17) vira 0
const semResto = n => { const v = Math.round(limpar(n) * 1e9) / 1e9; return v === 0 ? 0 : v; };
const arred2 = v => Math.round(limpar(v * 100)) / 100;
const r4 = v => (Number.isFinite(v) ? Math.round(v * 10000) / 10000 : v);   // só para exibir na auditoria

// inteiro vindo da tela: número inteiro ou texto só com dígitos; o resto = null
function inteiroDe(v) {
  if (typeof v === 'number') return Number.isInteger(v) ? v : null;
  if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) return Number(v);
  return null;
}
function textoOpcional(v, quem, campo, maximo) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new ErroPreco(`${quem}: ${campo} inválido.`);
  const t = v.trim();
  if (t.length > maximo) throw new ErroPreco(`${quem}: ${campo} com mais de ${maximo} caracteres.`);
  return t;
}

// ---------------- entrada do item ----------------
function lerAjuste(a, i) {
  const quem = `Ajuste ${i + 1}`;
  if (!ehObjeto(a) || typeof a.id !== 'string' || !a.id) throw new ErroPreco(`${quem}: formato inválido.`);
  const saida = { id: a.id };
  if (a.acabamento !== undefined && a.acabamento !== null) saida.acabamento = textoOpcional(a.acabamento, quem, 'acabamento', MAX_ACABAMENTO);
  if (a.quantidade !== undefined && a.quantidade !== null) {
    const q = inteiroDe(a.quantidade);
    if (q === null || q < 1 || q > MAX_QTD_AJUSTE) throw new ErroPreco(`${quem}: a quantidade é um número inteiro de 1 a ${MAX_QTD_AJUSTE}.`);
    saida.quantidade = q;
  }
  if (a.removido !== undefined && a.removido !== null) {
    if (typeof a.removido !== 'boolean') throw new ErroPreco(`${quem}: "removido" inválido.`);
    if (a.removido) saida.removido = true;
  }
  return saida;
}

function lerExtra(x, i) {
  const quem = `Item acrescentado ${i + 1}`;
  if (!ehObjeto(x)) throw new ErroPreco(`${quem}: formato inválido.`);
  if (typeof x.id !== 'string' || !ID_EXTRA.test(x.id)) throw new ErroPreco(`${quem}: identificador inválido.`);
  const produto = textoOpcional(x.produto, quem, 'produto', MAX_PRODUTO);
  if (!produto) throw new ErroPreco(`${quem}: informe o produto.`);
  const papel = x.papel === undefined || x.papel === null || x.papel === '' ? 'ferragem' : x.papel;
  if (!PAPEIS.includes(papel)) throw new ErroPreco(`${quem}: papel inválido.`);
  if (!COBRANCAS.includes(x.cobranca)) throw new ErroPreco(`${quem}: forma de cobrança inválida.`);
  const quantidade = inteiroDe(x.quantidade);
  if (quantidade === null || quantidade < 1 || quantidade > MAX_QTD_AJUSTE) throw new ErroPreco(`${quem}: a quantidade é um número inteiro de 1 a ${MAX_QTD_AJUSTE}.`);
  const medida = (v, campo) => {
    if (v === undefined || v === null || v === '') return 0;
    const n = inteiroDe(v);
    if (n === null || n < 0 || n > LIMITES.medidaMax) throw new ErroPreco(`${quem}: ${campo} é um número inteiro de milímetros de 0 a ${LIMITES.medidaMax}.`);
    return n;
  };
  return { id: x.id, produto, papel, acabamento: textoOpcional(x.acabamento, quem, 'acabamento', MAX_ACABAMENTO),
    cor: textoOpcional(x.cor, quem, 'cor', MAX_COR), cobranca: x.cobranca, quantidade,
    comprimento: medida(x.comprimento, 'o comprimento'), largura: medida(x.largura, 'a largura') };
}

function entradaDoItem(item) {
  if (!ehObjeto(item)) throw new ErroPreco('Item inválido.');
  const pp = item.pp;
  if (!ehObjeto(pp)) throw new ErroPreco('Produto pronto sem os dados do modelo.');
  const objeto = (v, nome) => {
    if (v === undefined || v === null) return {};
    if (!ehObjeto(v)) throw new ErroPreco(`Produto pronto: ${nome} em formato inválido.`);
    return v;
  };
  const lista = (v, nome, maximo) => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) throw new ErroPreco(`Produto pronto: ${nome} em formato inválido.`);
    if (v.length > maximo) throw new ErroPreco(`Produto pronto: no máximo ${maximo} ${nome}.`);
    return v;
  };
  const ajustes = lista(pp.ajustes, 'ajustes', MAX_AJUSTES).map(lerAjuste);
  const extras = lista(pp.extras, 'itens acrescentados', MAX_EXTRAS).map(lerExtra);
  const vistos = new Set();
  for (const a of ajustes) {
    if (vistos.has(a.id)) throw new ErroPreco(`Produto pronto: o componente "${a.id.slice(0, 40)}" foi ajustado duas vezes.`);
    vistos.add(a.id);
  }
  const idsExtras = new Set();
  for (const x of extras) {
    if (idsExtras.has(x.id)) throw new ErroPreco(`Produto pronto: item acrescentado "${x.id}" repetido.`);
    idsExtras.add(x.id);
  }
  return {
    medidas: { L: item.largura, A: item.altura, P: item.profundidade },
    qtd: parseFloat(item.qtd) > 0 ? parseFloat(item.qtd) : 1,
    percentuais: typeof item.percentuais === 'string' ? item.percentuais : '',
    respostas: objeto(pp.respostas, 'respostas'),
    cores: objeto(pp.cores, 'cores'),
    ajustes,
    extras
  };
}

// ---------------- componentes (puro) ----------------
function compilarOuFalhar(formula, onde) {
  const c = PPFormula.compilar(formula);
  if (!c.ok) throw new ErroPreco(`${onde} — ${c.erro}`);
  return c.ast;
}
function avaliarOuFalhar(formula, variaveis, onde) {
  const ast = compilarOuFalhar(formula, onde);
  try {
    return PPFormula.avaliar(ast, variaveis);
  } catch (err) {
    if (err instanceof PPFormula.ErroFormula) throw new ErroPreco(`${onde} — ${err.message}`);
    throw err;
  }
}
function numeroOuFalhar(formula, variaveis, onde) {
  const v = avaliarOuFalhar(formula, variaveis, onde);
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ErroPreco(`${onde} — o resultado precisa ser um número, não o texto "${String(v).slice(0, 40)}".`);
  return v;
}

function lerResposta(p, respostas) {
  const falta = () => new ErroPreco(`Responda a pergunta "${p.rotulo}".`);
  if (!tem(respostas, p.codigo)) throw falta();
  const r = respostas[p.codigo];
  if (p.tipo === 'simnao') {
    if (typeof r !== 'boolean') throw falta();
    return r;
  }
  if (p.tipo === 'escolha') {
    const opcao = typeof r === 'string' ? (p.opcoes || []).find(o => o.codigo === r) : null;
    if (!opcao) throw falta();
    return opcao;
  }
  if (p.tipo === 'numero') {
    const n = typeof r === 'number' ? r : typeof r === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(r) ? Number(r) : NaN;
    if (!Number.isFinite(n)) throw falta();
    if (p.inteiro && !Number.isInteger(n)) throw new ErroPreco(`Pergunta "${p.rotulo}": use um número inteiro.`);
    if (n < p.min || n > p.max) throw new ErroPreco(`Pergunta "${p.rotulo}": use de ${p.min} a ${p.max}.`);
    return n;
  }
  throw new ErroPreco(`Pergunta "${p.rotulo}": tipo desconhecido no modelo.`);
}

// medida em mm inteiros: negativa = erro; zero onde a cobrança precisa = erro; sem fórmula = null
function medidaDoComponente(c, campo, variaveis, precisa) {
  const onde = `Componente "${c.nome}": ${campo}`;
  const formula = c.formulas && c.formulas[campo];
  if (!formula) {
    if (precisa) throw new ErroPreco(`${onde} — o modelo não tem a fórmula.`);
    return null;
  }
  const v = semResto(numeroOuFalhar(formula, variaveis, onde));
  if (v < 0) throw new ErroPreco(`${onde} — deu negativo (${r4(v)} mm).`);
  const mm = Math.round(v);
  if (precisa && mm === 0) throw new ErroPreco(`${onde} — deu zero; a forma de cobrança precisa dessa medida.`);
  return mm;
}

// avalia o item inteiro: componentes (do modelo e acrescentados) e o contexto da frase
function avaliarItem(definicao, entrada) {
  if (!ehObjeto(definicao)) throw new ErroPreco('Modelo sem definição.');
  const foraDoModelo = PPDefinicao.medidasForaDoModelo(definicao, entrada.medidas);
  if (foraDoModelo.length) throw new ErroPreco(foraDoModelo.join(' '));
  const usaP = !!(definicao.medidas && definicao.medidas.P && definicao.medidas.P.usa);
  const medidas = { L: Number(entrada.medidas.L), A: Number(entrada.medidas.A), ...(usaP ? { P: Number(entrada.medidas.P) } : {}) };

  const variaveis = { ...medidas };
  const valores = { ...medidas };
  const rotulos = {};
  const verdade = {};
  const escolhidas = {};
  for (const p of definicao.perguntas || []) {
    const r = lerResposta(p, entrada.respostas);
    if (p.tipo === 'simnao') { variaveis[p.codigo] = r ? 1 : 0; verdade[p.codigo] = r; }
    else if (p.tipo === 'escolha') { variaveis[p.codigo] = r.codigo; rotulos[p.codigo] = r.rotulo; verdade[p.codigo] = true; escolhidas[p.codigo] = r; }
    else { variaveis[p.codigo] = r; valores[p.codigo] = r; verdade[p.codigo] = r !== 0; }
  }
  for (const c of definicao.calculos || []) variaveis[c.codigo] = avaliarOuFalhar(c.formula, variaveis, `Cálculo "${c.codigo}"`);

  const rotuloCor = new Map((definicao.cores || []).map(c => [c.codigo, c.rotulo]));
  const nomeDaCor = codigo => {
    const v = tem(entrada.cores, codigo) ? entrada.cores[codigo] : '';
    const nome = typeof v === 'string' ? v.trim() : '';
    if (!nome) throw new ErroPreco(`Escolha a cor "${rotuloCor.get(codigo) || codigo}".`);
    if (nome.length > MAX_COR) throw new ErroPreco(`Cor "${rotuloCor.get(codigo) || codigo}" com mais de ${MAX_COR} caracteres.`);
    return nome;
  };

  const doModelo = definicao.componentes || [];
  const idsModelo = new Set(doModelo.map(c => c.id));
  const idsExtras = new Set(entrada.extras.map(x => x.id));
  const ajustes = new Map();
  const avisos = [];
  for (const a of entrada.ajustes) {
    if (idsExtras.has(a.id)) throw new ErroPreco(`Ajuste do item acrescentado "${a.id}": um item acrescentado se edita direto, não por ajuste.`);
    // o componente saiu do modelo (nova versão): o ajuste é descartado e a tela avisa
    if (!idsModelo.has(a.id)) { avisos.push(`O componente "${a.id.slice(0, 40)}" saiu do modelo; o ajuste foi descartado.`); continue; }
    ajustes.set(a.id, a);
  }

  const componentes = [];
  for (const c of doModelo) {
    const aj = ajustes.get(c.id) || {};
    const produtoDe = () => {
      if (c.origem !== 'pergunta') return c.produto;
      const opcao = escolhidas[c.pergunta];
      if (!opcao) throw new ErroPreco(`Componente "${c.nome}": a pergunta do produto não existe no modelo.`);
      return opcao.produto;
    };
    const base = { id: c.id, nome: c.nome, papel: c.papel, cobranca: c.cobranca, acrescentado: false };
    if (aj.removido) {
      // removido pelo vendedor: aparece riscado e nada dele é calculado
      componentes.push({ ...base, produto: produtoDe(), acabamento: aj.acabamento !== undefined ? aj.acabamento : c.acabamento || '',
        cor: '', quantidade: null, comprimento: null, largura: null, espessura: null, removido: true, ajustado: false });
      continue;
    }
    if (c.formulas && c.formulas.condicao) {
      const ok = numeroOuFalhar(c.formulas.condicao, variaveis, `Componente "${c.nome}": condição`);
      if (ok === 0) continue;
    }
    let quantidade;
    if (aj.quantidade !== undefined) quantidade = aj.quantidade;
    else {
      const q = semResto(numeroOuFalhar(c.formulas && c.formulas.quantidade, variaveis, `Componente "${c.nome}": quantidade`));
      if (q === 0) continue;
      if (q < 0 || !Number.isInteger(q)) throw new ErroPreco(`Componente "${c.nome}": quantidade — a quantidade de peças precisa ser inteira (use arredondar_cima); deu ${r4(q)}.`);
      quantidade = q;
    }
    const comprimento = medidaDoComponente(c, 'comprimento', variaveis, c.cobranca === 'metro' || c.cobranca === 'm2');
    const largura = medidaDoComponente(c, 'largura', variaveis, c.cobranca === 'm2');
    const espessura = c.papel === 'vidro' ? ESPESSURA_VIDRO_MM : medidaDoComponente(c, 'espessura', variaveis, false);
    componentes.push({ ...base, produto: produtoDe(), acabamento: aj.acabamento !== undefined ? aj.acabamento : c.acabamento || '',
      cor: c.cor ? nomeDaCor(c.cor) : '', quantidade, comprimento, largura, espessura, removido: false,
      ajustado: aj.quantidade !== undefined || aj.acabamento !== undefined });
  }

  for (const x of entrada.extras) {
    if (idsModelo.has(x.id)) throw new ErroPreco(`Item acrescentado "${x.id}": o identificador já é de um componente do modelo.`);
    const quem = `Item acrescentado "${x.produto}"`;
    if ((x.cobranca === 'metro' || x.cobranca === 'm2') && !(x.comprimento > 0)) throw new ErroPreco(`${quem}: informe o comprimento.`);
    if (x.cobranca === 'm2' && !(x.largura > 0)) throw new ErroPreco(`${quem}: informe a largura.`);
    componentes.push({ id: x.id, nome: x.produto, papel: x.papel, produto: x.produto, acabamento: x.acabamento, cor: x.cor,
      cobranca: x.cobranca, quantidade: x.quantidade, comprimento: x.comprimento, largura: x.largura,
      espessura: x.papel === 'vidro' ? ESPESSURA_VIDRO_MM : null, removido: false, ajustado: false, acrescentado: true });
  }

  const presentes = new Set(componentes.filter(c => !c.acrescentado && !c.removido).map(c => c.id));
  return { componentes, avisos, contexto: { valores, rotulos, verdade, presentes } };
}

// lista dos componentes; o contexto da frase vai junto, numa propriedade que não aparece no JSON
function componentesDoItem(definicao, entrada) {
  const { componentes, contexto } = avaliarItem(definicao, entrada);
  Object.defineProperty(componentes, 'contextoFrase', { value: contexto, enumerable: false });
  return componentes;
}

// ---------------- preço ----------------
function percentualDoModelo(modelo) {
  const t = typeof modelo.percentual === 'number' || typeof modelo.percentual === 'string' ? String(modelo.percentual).trim() : '';
  const p = t === '' ? NaN : Number(t);
  if (!(Number.isFinite(p) && p >= 0 && p <= LIMITES.percentualMax)) throw new ErroPreco('Modelo com percentual inválido.');
  return p;
}

function medidaDaCobranca(c) {
  if (c.cobranca === 'unidade') return { fator: 1, texto: '1 (unidade)' };
  if (c.cobranca === 'metro') return { fator: c.comprimento / 1000, texto: `${c.comprimento}/1000 m` };
  if (c.cobranca === 'm2') return { fator: (c.comprimento / 1000) * (c.largura / 1000), texto: `${c.comprimento}/1000 × ${c.largura}/1000 m²` };
  throw new ErroPreco(`Componente "${c.nome}": forma de cobrança inválida.`);
}

async function calcularProdutoPronto({ modelo, item }, cliente, leitor, { aud = null, mostrarPercentual = false } = {}) {
  if (!ehObjeto(modelo)) throw new ErroPreco('Modelo de produto pronto não encontrado.');
  const definicao = modelo.definicao;
  const entrada = entradaDoItem(item);
  const percentual = percentualDoModelo(modelo);
  const { componentes, avisos, contexto } = avaliarItem(definicao, entrada);
  const ativos = componentes.filter(c => !c.removido);
  if (!ativos.length) throw new ErroPreco('O produto ficou sem nenhum componente.');

  // cada produto e cada acabamento distinto, lidos uma vez e todos juntos
  const produtos = [...new Set(ativos.map(c => c.produto))];
  const acabamentos = [...new Set(ativos.map(c => c.acabamento).filter(Boolean))];
  const lidos = await Promise.all([...produtos.map(p => leitor.produto(p)), ...acabamentos.map(a => leitor.taxaAcabamento(a))]);
  const dadosProduto = new Map(produtos.map((p, i) => [p, lidos[i]]));
  const taxas = new Map(acabamentos.map((a, i) => [a, lidos[produtos.length + i]]));
  taxas.set('', 0);

  const textoPct = mostrarPercentual ? `× (1 + ${percentual}% do modelo)` : '× (1 + % do modelo)';
  const comValor = componentes.map(c => {
    if (c.removido) {
      aud && aud.passos.push({ etapa: 'pp_componente', titulo: `Componente "${c.nome}" (removido)`, formula: 'removido pelo vendedor: não entra na soma', resultado: null });
      return { ...c, valor: null };
    }
    const dados = dadosProduto.get(c.produto);
    if (!dados) throw new ErroPreco(`Componente "${c.nome}": produto '${c.produto}' não encontrado.`);
    const valorFixo = Number(dados.valorFixo);
    if (!(Number.isFinite(valorFixo) && valorFixo > 0)) throw new ErroPreco(`Componente "${c.nome}": produto '${c.produto}' sem preço no cadastro.`);
    const taxa = Number(taxas.get(c.acabamento));
    if (!Number.isFinite(taxa)) throw new ErroPreco(`Componente "${c.nome}": percentual do acabamento '${c.acabamento}' inválido.`);
    const medida = medidaDaCobranca(c);
    const valor = arred2(c.quantidade * medida.fator * valorFixo * (1 + taxa / 100) * (1 + percentual / 100));
    aud && aud.passos.push({ etapa: 'pp_componente', titulo: `Componente "${c.nome}"${c.acrescentado ? ' (acrescentado)' : ''}`,
      formula: `arred2(${c.quantidade} × ${medida.texto} × ${valorFixo} (VALOR_FIXO de "${c.produto}") × (1 + ${taxa}% ${c.acabamento ? `"${c.acabamento}"` : '(sem acabamento)'}) ${textoPct})`,
      resultado: valor });
    return { ...c, valor };
  });

  const valores = comValor.filter(c => !c.removido).map(c => c.valor);
  const soma = arred2(valores.reduce((s, v) => s + v, 0));
  aud && aud.passos.push({ etapa: 'pp_soma', titulo: 'Soma dos componentes', formula: `arred2(${valores.join(' + ')})`, resultado: soma });

  let unit = soma;
  const isFixo = !!(cliente && cliente.isFixo);
  const descontoCliente = cliente ? Number(cliente.desconto) || 0 : 0;
  if (isFixo && descontoCliente > 0) unit *= (100 - descontoCliente) / 100;
  aud && aud.passos.push({ etapa: 'desconto_cliente', titulo: 'Desconto do cliente',
    formula: isFixo && descontoCliente > 0 ? `× (100 − ${descontoCliente})/100 (cliente de desconto fixo)` : (descontoCliente > 0 ? 'cliente não é de desconto fixo: desconto fica para o fechamento' : 'sem desconto'),
    resultado: r4(unit) });
  const antesPct = unit;
  unit = aplicarPercentuais(unit, entrada.percentuais);
  if (aud && entrada.percentuais.trim()) aud.passos.push({ etapa: 'percentuais', titulo: 'Percentuais da linha (compostos)', formula: `${r4(antesPct)} com "${entrada.percentuais}"`, resultado: r4(unit) });
  const unitario = arred2(unit);
  const total = arred2(unit * entrada.qtd);
  aud && aud.passos.push({ etapa: 'final', titulo: 'Resultado', formula: `unitário = arred2(${r4(unit)}); total = arred2(${r4(unit)} × ${entrada.qtd})`, unitario, total });

  const partes = PPDefinicao.analisarFrase(definicao.frase);
  if (!partes.ok) throw new ErroPreco(`Modelo com frase inválida: ${partes.erro}`);
  const frase = PPDefinicao.montarFrase(partes.partes, contexto).slice(0, MAX_FRASE);

  return { unitario, total, soma, componentes: comValor, frase, versao: modelo.versao, modeloNome: modelo.nome,
    temPerfil: ativos.some(c => c.papel === 'perfil'), temVidro: ativos.some(c => c.papel === 'vidro'), avisos };
}

// ---------------- fotografia (gravar) e volta para a tela ----------------
function dadosParaGravar(resultado, entrada, modelo) {
  const def = modelo.definicao || {};
  const usaP = !!(def.medidas && def.medidas.P && def.medidas.P.usa);
  const respostas = {};
  for (const p of def.perguntas || []) if (tem(entrada.respostas, p.codigo)) respostas[p.codigo] = entrada.respostas[p.codigo];
  const cores = {};
  for (const c of def.cores || []) if (tem(entrada.cores, c.codigo) && typeof entrada.cores[c.codigo] === 'string') cores[c.codigo] = entrada.cores[c.codigo].trim();
  return {
    esquema: 1,
    medidas: { L: Number(entrada.medidas.L), A: Number(entrada.medidas.A), P: usaP ? Number(entrada.medidas.P) : 0 },
    respostas,
    cores,
    // ajuste de componente que saiu do modelo foi descartado no cálculo: não entra na fotografia
    ajustes: entrada.ajustes.filter(a => (def.componentes || []).some(c => c.id === a.id)),
    extras: entrada.extras,
    componentes: resultado.componentes,
    frase: resultado.frase,
    unitarioBase: resultado.unitario,
    percentual: percentualDoModelo(modelo)
  };
}

const CAMPOS_COMPONENTE = ['id', 'nome', 'papel', 'produto', 'acabamento', 'cor', 'cobranca', 'quantidade', 'comprimento', 'largura',
  'espessura', 'removido', 'ajustado', 'acrescentado', 'valor'];

function ppParaTela(linha) {
  let dados;
  try {
    dados = typeof linha.DADOS === 'string' ? JSON.parse(linha.DADOS) : linha.DADOS;
  } catch {
    throw new ErroPreco('Dados do produto pronto ilegíveis.');
  }
  if (!ehObjeto(dados)) throw new ErroPreco('Dados do produto pronto ilegíveis.');
  const copiaCampos = (o, campos) => Object.fromEntries(campos.filter(k => tem(o, k)).map(k => [k, o[k]]));
  return {
    modeloId: Number(linha.MODELO_ID),
    versao: Number(linha.MODELO_VERSAO),
    modeloNome: linha.MODELO_NOME,
    respostas: ehObjeto(dados.respostas) ? dados.respostas : {},
    cores: ehObjeto(dados.cores) ? dados.cores : {},
    ajustes: Array.isArray(dados.ajustes) ? dados.ajustes.filter(ehObjeto).map(a => copiaCampos(a, ['id', 'acabamento', 'quantidade', 'removido'])) : [],
    extras: Array.isArray(dados.extras) ? dados.extras.filter(ehObjeto).map(x => copiaCampos(x, ['id', 'produto', 'papel', 'acabamento', 'cor', 'cobranca', 'quantidade', 'comprimento', 'largura'])) : [],
    componentes: Array.isArray(dados.componentes) ? dados.componentes.filter(ehObjeto).map(c => copiaCampos(c, CAMPOS_COMPONENTE)) : [],
    frase: typeof dados.frase === 'string' ? dados.frase : ''
  };
}

module.exports = { FRENTE_PP, entradaDoItem, componentesDoItem, calcularProdutoPronto, dadosParaGravar, ppParaTela };
