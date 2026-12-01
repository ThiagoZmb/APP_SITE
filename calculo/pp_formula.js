// ==========================================================================
// Produtos prontos: fórmulas dos componentes, funções puras (sem executar o texto como código).
// Usado pelo servidor e pela tela. O texto da fórmula é digitado por um administrador e é tratado como entrada não confiável:
// tokenizador + descida recursiva geram uma árvore, e `avaliar` só lê as variáveis que são propriedades do próprio objeto.
// Nenhum erro vira zero: variável ausente, texto em conta, divisão por zero e resultado não finito lançam ErroFormula.
// Gramática (da menor para a maior precedência): ou, e, nao, comparação, + -, * /, "-" unário, primário.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.PPFormula = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MAX_TAMANHO = 300;       // caracteres da fórmula
  const MAX_PROFUNDIDADE = 50;   // parênteses, funções, "-" e "nao" um dentro do outro
  const MAX_TEXTO = 60;          // texto entre aspas
  const MAX_CASAS = 10;
  const PALAVRAS_RESERVADAS = ['e', 'ou', 'nao', 'se', 'min', 'max', 'arredondar', 'arredondar_cima', 'arredondar_baixo', 'L', 'A', 'P'];
  const OPERADORES_PALAVRA = ['e', 'ou', 'nao'];
  const COMPARADORES = ['=', '==', '<>', '!=', '<', '<=', '>', '>='];
  // nome -> [mínimo, máximo] de argumentos (Map: "constructor" e afins não são funções)
  const FUNCOES = new Map([
    ['se', [3, 3]], ['min', [1, Infinity]], ['max', [1, Infinity]],
    ['arredondar', [1, 2]], ['arredondar_cima', [1, 2]], ['arredondar_baixo', [1, 2]]
  ]);
  const USE_PONTO = 'Vírgula fora de lugar: use ponto como separador decimal.';
  // "0,5" dentro de função viraria dois valores (0 e 5) sem ninguém perceber
  const VIRGULA_COLADA = 'Vírgula entre dois números: use ponto para decimais (0.5) e, para separar valores, ponha um espaço depois da vírgula (min(1, 2)).';

  class ErroFormula extends Error {
    constructor(mensagem) { super(mensagem); this.name = 'ErroFormula'; }
  }

  function tokenizar(texto) {
    const re = /\s+|(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|"([^"]*)"|'([^']*)'|(==|<>|!=|<=|>=|[=<>+\-*/(),])/y;
    const tokens = [];
    while (re.lastIndex < texto.length) {
      const posicao = re.lastIndex;
      const r = re.exec(texto);
      if (!r) {
        const c = texto[posicao];
        throw new ErroFormula(c === '"' || c === "'" ? 'Texto sem fechar as aspas.' : `Caractere "${c}" não é aceito.`);
      }
      const [trecho, numero, nome, aspas, apostrofos, simbolo] = r;
      const cadeia = aspas !== undefined ? aspas : apostrofos;
      if (numero !== undefined) {
        if (!Number.isFinite(Number(numero))) throw new ErroFormula('Número grande demais.');
        tokens.push({ tipo: 'num', valor: Number(numero), trecho });
      } else if (nome !== undefined) tokens.push({ tipo: 'nome', valor: nome, trecho });
      else if (cadeia !== undefined) {
        if (cadeia.length > MAX_TEXTO) throw new ErroFormula(`Texto entre aspas com mais de ${MAX_TEXTO} caracteres.`);
        tokens.push({ tipo: 'texto', valor: cadeia, trecho });
      } else if (simbolo !== undefined) {
        if (simbolo === ',' && /\d/.test(texto.charAt(posicao - 1)) && /\d/.test(texto.charAt(posicao + 1))) throw new ErroFormula(VIRGULA_COLADA);
        tokens.push({ tipo: 'op', valor: simbolo, trecho });
      }
    }
    return tokens;
  }

  function analisar(tokens) {
    let i = 0, nivel = 0;
    const variaveis = new Set();
    const eh = (tipo, valor) => i < tokens.length && tokens[i].tipo === tipo && tokens[i].valor === valor;
    const comer = (tipo, valor) => (eh(tipo, valor) ? (i++, true) : false);
    const descer = fn => {
      if (++nivel > MAX_PROFUNDIDADE) throw new ErroFormula('Fórmula com níveis demais.');
      const no = fn();
      nivel--;
      return no;
    };
    const fechar = () => {
      if (comer('op', ')')) return;
      if (i >= tokens.length) throw new ErroFormula('Falta fechar parênteses ")".');
      throw new ErroFormula(`Esperava ")" antes de "${tokens[i].trecho}".`);
    };
    const binario = (op, a, b) => ({ tipo: 'bin', op, a, b });

    function ou() {
      let no = e();
      while (comer('nome', 'ou')) no = binario('ou', no, e());
      return no;
    }
    function e() {
      let no = nao();
      while (comer('nome', 'e')) no = binario('e', no, nao());
      return no;
    }
    function nao() {
      if (comer('nome', 'nao')) return descer(() => ({ tipo: 'nao', a: nao() }));
      return comparacao();
    }
    function comparacao() {
      const no = soma();
      const t = tokens[i];
      if (!t || t.tipo !== 'op' || !COMPARADORES.includes(t.valor)) return no;
      i++;
      return binario(t.valor, no, soma());
    }
    function soma() {
      let no = produto();
      while (eh('op', '+') || eh('op', '-')) { const op = tokens[i++].valor; no = binario(op, no, produto()); }
      return no;
    }
    function produto() {
      let no = unario();
      while (eh('op', '*') || eh('op', '/')) { const op = tokens[i++].valor; no = binario(op, no, unario()); }
      return no;
    }
    function unario() {
      if (comer('op', '-')) return descer(() => ({ tipo: 'neg', a: unario() }));
      return primario();
    }
    function primario() {
      const t = tokens[i++];
      if (!t) throw new ErroFormula('A fórmula termina antes da hora.');
      if (t.tipo === 'num' || t.tipo === 'texto') return { tipo: 'valor', valor: t.valor };
      if (t.tipo === 'op') {
        if (t.valor === ',') throw new ErroFormula(USE_PONTO);
        if (t.valor !== '(') throw new ErroFormula(`"${t.trecho}" fora de lugar.`);
        const no = descer(ou);
        if (eh('op', ',')) throw new ErroFormula(USE_PONTO);
        fechar();
        return no;
      }
      if (OPERADORES_PALAVRA.includes(t.valor)) throw new ErroFormula(`"${t.valor}" fora de lugar.`);
      if (comer('op', '(')) return chamada(t.valor);
      if (FUNCOES.has(t.valor)) throw new ErroFormula(`A função "${t.valor}" precisa de parênteses.`);
      variaveis.add(t.valor);
      return { tipo: 'var', nome: t.valor };
    }
    function chamada(nome) {
      const aridade = FUNCOES.get(nome);
      if (!aridade) throw new ErroFormula(`A função "${nome}" não existe.`);
      const args = [];
      if (!eh('op', ')')) {
        do args.push(descer(ou)); while (comer('op', ','));
      }
      fechar();
      const [minimo, maximo] = aridade;
      if (args.length < minimo || args.length > maximo) {
        const pede = minimo === maximo ? `${minimo}` : maximo === Infinity ? `pelo menos ${minimo}` : `de ${minimo} a ${maximo}`;
        throw new ErroFormula(`A função "${nome}" pede ${pede} valor(es), mas recebeu ${args.length}.`);
      }
      return { tipo: 'func', nome, args };
    }

    const ast = ou();
    if (i < tokens.length) {
      if (tokens[i].valor === ',') throw new ErroFormula(USE_PONTO);
      throw new ErroFormula(`"${tokens[i].trecho}" sobrando na fórmula.`);
    }
    return { ast, variaveis: [...variaveis] };
  }

  function compilar(texto) {
    try {
      if (typeof texto !== 'string' || !texto.trim()) throw new ErroFormula('Fórmula vazia.');
      if (texto.length > MAX_TAMANHO) throw new ErroFormula(`Fórmula com mais de ${MAX_TAMANHO} caracteres.`);
      return { ok: true, ...analisar(tokenizar(texto)) };
    } catch (err) {
      if (!(err instanceof ErroFormula)) throw err;
      return { ok: false, erro: err.message };
    }
  }

  // resultado de conta: finito, e sem "-0"
  const finito = n => {
    if (!Number.isFinite(n)) throw new ErroFormula('O resultado da conta não é um número finito.');
    return n + 0;
  };
  // tira o resto binário (1.005 * 100 = 100.49999999999999) antes de arredondar ou comparar
  const limpar = n => Number(n.toPrecision(15));

  function arredondamento(nome, x, segundo) {
    if (nome === 'arredondar') {
      const casas = segundo === undefined ? 0 : segundo;
      if (!Number.isInteger(casas) || casas < 0 || casas > MAX_CASAS) throw new ErroFormula(`"arredondar": as casas vão de 0 a ${MAX_CASAS}.`);
      const fator = 10 ** casas;
      // metade se afasta do zero (2.5 -> 3; -2.5 -> -3)
      return finito(Math.sign(x) * Math.round(limpar(Math.abs(x) * fator)) / fator);
    }
    const multiplo = segundo === undefined ? 1 : segundo;
    if (!(multiplo > 0)) throw new ErroFormula(`"${nome}": o múltiplo precisa ser maior que zero.`);
    const inteiro = nome === 'arredondar_cima' ? Math.ceil : Math.floor;
    return finito(limpar(inteiro(limpar(x / multiplo)) * multiplo));
  }

  function avaliar(ast, valores) {
    const dados = valores || {};

    function numero(no) {
      const v = valor(no);
      if (typeof v === 'string') throw new ErroFormula(`Conta com texto: "${v}" não é número.`);
      return v;
    }
    function variavel(nome) {
      if (!Object.prototype.hasOwnProperty.call(dados, nome)) throw new ErroFormula(`A variável "${nome}" não existe.`);
      const v = dados[nome];
      if (typeof v === 'string') return v;
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new ErroFormula(`A variável "${nome}" não tem um número ou texto válido.`);
      return v;
    }
    function binaria(no) {
      const op = no.op;
      if (op === '=' || op === '==' || op === '<>' || op === '!=') {
        let a = valor(no.a), b = valor(no.b);
        if (typeof a !== typeof b) throw new ErroFormula(`Conta com texto: não dá para comparar "${a}" com "${b}".`);
        if (typeof a === 'number') { a = limpar(a); b = limpar(b); }
        return (a === b) === (op === '=' || op === '==') ? 1 : 0;
      }
      let a = numero(no.a), b = numero(no.b);   // os dois lados são sempre calculados: erro não fica escondido
      if (COMPARADORES.includes(op)) { a = limpar(a); b = limpar(b); }   // 0.1+0.2 = 0.3
      switch (op) {
        case '+': return finito(a + b);
        case '-': return finito(a - b);
        case '*': return finito(a * b);
        case '/':
          if (b === 0) throw new ErroFormula('A fórmula tem divisão por zero.');
          return finito(a / b);
        case '<': return a < b ? 1 : 0;
        case '<=': return a <= b ? 1 : 0;
        case '>': return a > b ? 1 : 0;
        case '>=': return a >= b ? 1 : 0;
        case 'e': return a !== 0 && b !== 0 ? 1 : 0;
        case 'ou': return a !== 0 || b !== 0 ? 1 : 0;
        default: throw new ErroFormula(`Operação "${op}" desconhecida.`);
      }
    }
    function funcao(no) {
      const { nome, args } = no;
      if (nome === 'se') return valor(numero(args[0]) !== 0 ? args[1] : args[2]);
      const n = args.map(numero);
      if (nome === 'min') return Math.min(...n) + 0;
      if (nome === 'max') return Math.max(...n) + 0;
      return arredondamento(nome, n[0], n[1]);
    }
    function valor(no) {
      switch (no && no.tipo) {
        case 'valor': return no.valor;
        case 'var': return variavel(no.nome);
        case 'neg': return finito(-numero(no.a));
        case 'nao': return numero(no.a) === 0 ? 1 : 0;
        case 'bin': return binaria(no);
        case 'func': return funcao(no);
        default: throw new ErroFormula('Fórmula inválida.');
      }
    }

    return valor(ast);
  }

  return { compilar, avaliar, ErroFormula, MAX_TAMANHO, MAX_PROFUNDIDADE, PALAVRAS_RESERVADAS };
});
