// ==========================================================================
// Produtos prontos: definição do modelo (validação, limites de medida, atalhos de fórmula e frase do PDF). Funções puras.
// Usado pelo servidor e pela tela. A definição chega pela rede e é tratada como entrada não confiável: tipo errado vira
// mensagem de erro, nunca exceção, e a definição devolvida só leva os campos conhecidos.
// ==========================================================================
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./pp_formula'));
  else raiz.PPDefinicao = fabrica(raiz.PPFormula);
})(typeof self !== 'undefined' ? self : this, function (PPFormula) {
  'use strict';
  const PAPEIS = ['perfil', 'vidro', 'chapa', 'ferragem', 'eletrico', 'servico'];
  const COBRANCAS = ['unidade', 'metro', 'm2'];
  const TIPOS_PERGUNTA = ['numero', 'escolha', 'simnao'];
  const ESPESSURA_VIDRO_MM = 4;
  const LIMITES = { componentes: 60, perguntas: 20, calculos: 20, cores: 10, opcoes: 30, frase: 400, nome: 80, rotulo: 60,
    percentualMax: 300, medidaMax: 10000, extras: 20 };
  const MAX_PRODUTO = 200, MAX_ACABAMENTO = 60;
  const NOMES_MEDIDA = { L: 'Largura (L)', A: 'Altura (A)', P: 'Profundidade (P)' };

  const CODIGO = /^[a-z][a-z0-9_]{0,29}$/;
  const CODIGO_OPCAO = /^[a-z0-9_]{1,30}$/;   // a opção só aparece entre aspas na fórmula: pode começar com número ("3000k")
  const RESERVADAS = new Set(PPFormula.PALAVRAS_RESERVADAS);
  const DO_PROTOTIPO = new Set([...Object.getOwnPropertyNames(Object.prototype), 'prototype']);

  const ehObjeto = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const tem = (o, chave) => ehObjeto(o) && Object.prototype.hasOwnProperty.call(o, chave);
  const texto = v => (typeof v === 'string' ? v.trim() : '');

  // texto obrigatório (ou não) com tamanho máximo; devolve '' quando não serve
  function campoTexto(valor, quem, campo, maximo, erros, obrigatorio = true) {
    if (valor !== undefined && valor !== null && typeof valor !== 'string') { erros.push(`${quem}: ${campo} precisa ser um texto.`); return ''; }
    const t = texto(valor);
    if (!t && obrigatorio) erros.push(`${quem}: informe ${campo}.`);
    if (t.length > maximo) erros.push(`${quem}: ${campo} com mais de ${maximo} caracteres.`);
    return t;
  }

  function lista(valor, nome, maximo, erros) {
    if (valor === undefined || valor === null) return [];
    if (!Array.isArray(valor)) { erros.push(`A lista de ${nome} é inválida.`); return []; }
    if (valor.length > maximo) { erros.push(`O modelo pode ter no máximo ${maximo} ${nome}.`); return []; }
    return valor;
  }

  // código usado nas fórmulas e na frase: um só espaço de nomes para perguntas, cores, cálculos e componentes
  function registrarCodigo(codigo, quem, usados, erros) {
    if (typeof codigo !== 'string' || !codigo) { erros.push(`${quem}: informe o código.`); return ''; }
    if (RESERVADAS.has(codigo) || DO_PROTOTIPO.has(codigo)) erros.push(`${quem}: código "${codigo}" é reservado.`);
    else if (!CODIGO.test(codigo)) erros.push(`${quem}: código "${codigo.slice(0, 40)}" inválido (comece com letra minúscula e use só letras minúsculas, números e "_", até 30).`);
    else if (usados.has(codigo)) erros.push(`${quem}: código "${codigo}" repetido.`);
    usados.add(codigo);
    return codigo;
  }

  const apelido = (tipo, nome, codigo, indice) => {
    const n = texto(nome) || texto(codigo);
    return n ? `${tipo} "${n.slice(0, LIMITES.nome)}"` : `${tipo} ${indice + 1}`;
  };

  function validarMedidas(medidas, erros) {
    const m = ehObjeto(medidas) ? medidas : {};
    const saida = {};
    for (const k of ['A', 'L', 'P']) {
      const d = ehObjeto(m[k]) ? m[k] : null;
      if (k === 'P') {
        if (!d || typeof d.usa !== 'boolean') { erros.push(`${NOMES_MEDIDA.P}: informe se o modelo usa a profundidade.`); saida.P = { usa: false }; continue; }
        if (!d.usa) { saida.P = { usa: false }; continue; }
      } else if (!d) { erros.push(`${NOMES_MEDIDA[k]}: informe o mínimo, o máximo e o padrão.`); continue; }
      const { min, max, padrao } = d;
      if (![min, max, padrao].every(v => Number.isInteger(v) && v >= 1 && v <= LIMITES.medidaMax)) {
        erros.push(`${NOMES_MEDIDA[k]}: mínimo, máximo e padrão são inteiros de 1 a ${LIMITES.medidaMax} mm.`);
      } else if (!(min <= padrao && padrao <= max)) {
        erros.push(`${NOMES_MEDIDA[k]}: o padrão precisa ficar entre o mínimo e o máximo.`);
      }
      saida[k] = k === 'P' ? { usa: true, min, max, padrao } : { min, max, padrao };
    }
    // a conferência segue a ordem da tela (altura primeiro); a definição devolvida mantém L, A, P
    return { ...(saida.L ? { L: saida.L } : {}), ...(saida.A ? { A: saida.A } : {}), P: saida.P };
  }

  function validarOpcoes(opcoes, quem, erros) {
    if (!Array.isArray(opcoes) || opcoes.length < 1 || opcoes.length > LIMITES.opcoes) {
      erros.push(`${quem}: a escolha precisa de 1 a ${LIMITES.opcoes} opções.`);
      return [];
    }
    const vistos = new Set();
    return opcoes.map((o, i) => {
      const onde = `${quem}, opção ${i + 1}`;
      if (!ehObjeto(o)) { erros.push(`${onde}: formato inválido.`); return { codigo: '', rotulo: '', produto: '' }; }
      const codigo = typeof o.codigo === 'string' ? o.codigo : '';
      if (!CODIGO_OPCAO.test(codigo) || DO_PROTOTIPO.has(codigo)) erros.push(`${onde}: código inválido (letras minúsculas, números e "_", até 30).`);
      else if (vistos.has(codigo)) erros.push(`${onde}: código "${codigo}" repetido.`);
      vistos.add(codigo);
      return { codigo, rotulo: campoTexto(o.rotulo, onde, 'o rótulo', LIMITES.rotulo, erros),
        produto: campoTexto(o.produto, onde, 'o produto', MAX_PRODUTO, erros, false) };
    });
  }

  function validarPerguntas(valor, usados, erros) {
    return lista(valor, 'perguntas', LIMITES.perguntas, erros).map((p, i) => {
      if (!ehObjeto(p)) { erros.push(`Pergunta ${i + 1}: formato inválido.`); return null; }
      const quem = apelido('Pergunta', p.rotulo, p.codigo, i);
      const codigo = registrarCodigo(p.codigo, quem, usados, erros);
      const rotulo = campoTexto(p.rotulo, quem, 'o rótulo', LIMITES.rotulo, erros);
      const base = { codigo, rotulo, tipo: p.tipo };
      if (p.tipo === 'numero') {
        const { min, max, padrao, inteiro } = p;
        if (typeof inteiro !== 'boolean') erros.push(`${quem}: informe se o número é inteiro.`);
        if (![min, max, padrao].every(Number.isFinite) || !(min <= padrao && padrao <= max)) erros.push(`${quem}: informe mínimo, padrão e máximo em ordem.`);
        else if (inteiro === true && !Number.isInteger(padrao)) erros.push(`${quem}: o padrão precisa ser um número inteiro.`);
        return { ...base, min, max, padrao, inteiro: inteiro === true };
      }
      if (p.tipo === 'escolha') {
        const opcoes = validarOpcoes(p.opcoes, quem, erros);
        if (opcoes.length && !opcoes.some(o => o.codigo === p.padrao)) erros.push(`${quem}: o padrão precisa ser o código de uma das opções.`);
        return { ...base, padrao: p.padrao, opcoes };
      }
      if (p.tipo === 'simnao') {
        if (typeof p.padrao !== 'boolean') erros.push(`${quem}: o padrão precisa ser sim ou não.`);
        return { ...base, padrao: p.padrao === true };
      }
      erros.push(`${quem}: tipo de pergunta inválido.`);
      return base;
    }).filter(Boolean);
  }

  function validarCores(valor, usados, erros) {
    return lista(valor, 'cores', LIMITES.cores, erros).map((c, i) => {
      if (!ehObjeto(c)) { erros.push(`Cor ${i + 1}: formato inválido.`); return null; }
      const quem = apelido('Cor', c.rotulo, c.codigo, i);
      return { codigo: registrarCodigo(c.codigo, quem, usados, erros), rotulo: campoTexto(c.rotulo, quem, 'o rótulo', LIMITES.rotulo, erros) };
    }).filter(Boolean);
  }

  const IGUALDADES = ['=', '==', '<>', '!='];

  // percorre a árvore atrás do que só falharia na hora de orçar: escolha comparada com texto que não é opção, ou usada em conta
  function conferirEscolhas(ast, quem, campo, escolhas, erros) {
    const escolhaDe = no => (no.tipo === 'var' ? escolhas.get(no.nome) : undefined);
    const emConta = no => {
      const p = escolhaDe(no);
      if (p) erros.push(`${quem}: ${campo} usa a pergunta de escolha "${p.rotulo}" numa conta; compare com o código de uma opção.`);
    };
    const visitar = no => {
      if (no.tipo === 'neg' || no.tipo === 'nao') { emConta(no.a); visitar(no.a); }
      else if (no.tipo === 'bin') {
        if (IGUALDADES.includes(no.op)) {
          for (const [lado, outro] of [[no.a, no.b], [no.b, no.a]]) {
            const p = escolhaDe(lado);
            if (p && outro.tipo === 'valor' && typeof outro.valor === 'string' && !p.opcoes.has(outro.valor)) {
              erros.push(`${quem}: ${campo} compara a pergunta "${p.rotulo}" com "${outro.valor}", que não é o código de nenhuma opção.`);
            }
          }
        } else { emConta(no.a); emConta(no.b); }
        visitar(no.a);
        visitar(no.b);
      } else if (no.tipo === 'func') {
        // no "se" só a condição entra em conta; os dois ramos podem devolver texto
        (no.nome === 'se' ? no.args.slice(0, 1) : no.args).forEach(emConta);
        no.args.forEach(visitar);
      }
    };
    visitar(ast);
  }

  // compila a fórmula e confere se só usa variáveis conhecidas neste ponto do modelo
  function conferirFormula(formula, quem, campo, { variaveis, escolhas, usaP, erros }) {
    const c = PPFormula.compilar(formula);
    if (!c.ok) { erros.push(`${quem}: ${campo}: ${c.erro}`); return; }
    conferirEscolhas(c.ast, quem, campo, escolhas, erros);
    for (const v of c.variaveis) {
      if (v === 'P' && !usaP) erros.push(`${quem}: ${campo} usa "P", mas o modelo não usa profundidade.`);
      else if (!variaveis.has(v)) erros.push(`${quem}: ${campo} usa a variável "${v}", que não existe ou vem depois.`);
    }
  }

  function validarCalculos(valor, contexto) {
    const { usados, variaveis, erros } = contexto;
    return lista(valor, 'cálculos', LIMITES.calculos, erros).map((c, i) => {
      if (!ehObjeto(c)) { erros.push(`Cálculo ${i + 1}: formato inválido.`); return null; }
      const quem = apelido('Cálculo', c.codigo, '', i);
      const codigo = registrarCodigo(c.codigo, quem, usados, erros);
      const formula = campoTexto(c.formula, quem, 'a fórmula', PPFormula.MAX_TAMANHO, erros);
      if (formula && formula.length <= PPFormula.MAX_TAMANHO) conferirFormula(formula, quem, 'fórmula', contexto);
      if (codigo) variaveis.add(codigo);   // só os cálculos seguintes (e os componentes) enxergam este
      return { codigo, formula };
    }).filter(Boolean);
  }

  function validarComponente(c, i, contexto) {
    const { usados, perguntas, cores, erros } = contexto;
    if (!ehObjeto(c)) { erros.push(`Componente ${i + 1}: formato inválido.`); return null; }
    const quem = apelido('Componente', c.nome, c.id, i);
    const id = registrarCodigo(c.id, quem, usados, erros);
    const nome = campoTexto(c.nome, quem, 'o nome', LIMITES.nome, erros);
    if (c.tipo === 'modelo') erros.push(`${quem}: componente do tipo modelo ainda não disponível nesta etapa.`);
    else if (c.tipo !== 'produto') erros.push(`${quem}: tipo de componente inválido.`);
    if (!PAPEIS.includes(c.papel)) erros.push(`${quem}: papel inválido.`);

    let produto = '', pergunta = '';
    if (c.origem === 'cadastro') produto = campoTexto(c.produto, quem, 'o produto', MAX_PRODUTO, erros);
    else if (c.origem === 'pergunta') {
      pergunta = texto(c.pergunta);
      const p = perguntas.find(x => x.codigo === pergunta);
      if (!p || p.tipo !== 'escolha') erros.push(`${quem}: indique uma pergunta do tipo escolha para o produto.`);
      else if (p.opcoes.some(o => !o.produto)) erros.push(`${quem}: todas as opções da pergunta "${p.rotulo}" precisam de um produto.`);
    } else erros.push(`${quem}: informe de onde vem o produto (cadastro ou pergunta).`);

    const acabamento = campoTexto(c.acabamento, quem, 'o acabamento', MAX_ACABAMENTO, erros, false);
    const cor = campoTexto(c.cor, quem, 'a cor', LIMITES.nome, erros, false);
    if (cor && !cores.some(x => x.codigo === cor)) erros.push(`${quem}: a cor "${cor.slice(0, 40)}" não está nas cores do modelo.`);
    if (!COBRANCAS.includes(c.cobranca)) erros.push(`${quem}: forma de cobrança inválida.`);

    if (!ehObjeto(c.formulas)) erros.push(`${quem}: informe as fórmulas.`);
    const f = ehObjeto(c.formulas) ? c.formulas : {};
    const obrigatorias = {
      quantidade: true,
      comprimento: c.cobranca === 'metro' || c.cobranca === 'm2',
      largura: c.cobranca === 'm2'
    };
    const formulas = {};
    for (const [campo, rotulo] of [['quantidade', 'a fórmula de quantidade'], ['comprimento', 'a fórmula de comprimento'],
      ['largura', 'a fórmula de largura'], ['espessura', 'a fórmula de espessura'], ['condicao', 'a condição']]) {
      if (campo === 'espessura' && c.papel === 'vidro') {
        const e = f.espessura === undefined || f.espessura === null ? '' : f.espessura;
        if ((typeof e !== 'string' && typeof e !== 'number') || !['', String(ESPESSURA_VIDRO_MM)].includes(String(e).trim())) {
          erros.push(`${quem}: Vidro é sempre ${ESPESSURA_VIDRO_MM} mm.`);
        }
        formulas.espessura = String(ESPESSURA_VIDRO_MM);
        continue;
      }
      const valor = campoTexto(f[campo], quem, rotulo, PPFormula.MAX_TAMANHO, erros, !!obrigatorias[campo]);
      formulas[campo] = valor;
      // fórmula vazia não é compilada: quando é obrigatória, a falta já foi apontada
      if (valor && valor.length <= PPFormula.MAX_TAMANHO) conferirFormula(valor, quem, campo === 'condicao' ? 'condição' : campo, contexto);
    }

    return { id, nome, papel: c.papel, tipo: 'produto', origem: c.origem, produto, pergunta, acabamento, cor, cobranca: c.cobranca, formulas,
      posicao: { x: null, y: null, z: null, orientacao: null } };
  }

  // ---------------- frase do PDF ----------------
  const NOME_NA_FRASE = /^[A-Za-z0-9_]{1,30}$/;

  // partes: {tipo:'texto'} | {tipo:'campo', codigo} | {tipo:'se', codigo, partes} | {tipo:'seComponente', id, partes}
  function analisarFrase(frase) {
    const falha = erro => ({ ok: false, erro });
    if (typeof frase !== 'string' || !frase.trim()) return falha('Frase: escreva o texto do PDF.');
    if (frase.length > LIMITES.frase) return falha(`Frase com mais de ${LIMITES.frase} caracteres.`);
    const partes = [];
    let trecho = null, atual = partes, solto = '', i = 0;
    const descarregar = () => { if (solto) atual.push({ tipo: 'texto', texto: solto }); solto = ''; };
    while (i < frase.length) {
      const c = frase[i];
      if (c === '{') {
        const fim = frase.indexOf('}', i + 1);
        const codigo = fim < 0 ? '' : frase.slice(i + 1, fim);
        if (!NOME_NA_FRASE.test(codigo)) return falha('Frase: use {código} para um campo, fechando as chaves.');
        descarregar();
        atual.push({ tipo: 'campo', codigo });
        i = fim + 1;
      } else if (c === '[') {
        if (trecho) return falha('Frase: não pode haver um trecho "[...]" dentro de outro.');
        const doisPontos = frase.indexOf(':', i + 1);
        const alvo = doisPontos < 0 ? '' : frase.slice(i + 1, doisPontos);
        const componente = alvo.startsWith('#');
        const nome = componente ? alvo.slice(1) : alvo;
        if (!NOME_NA_FRASE.test(nome)) return falha('Frase: o trecho condicional é [código: texto] ou [#componente: texto].');
        descarregar();
        trecho = componente ? { tipo: 'seComponente', id: nome, partes: [] } : { tipo: 'se', codigo: nome, partes: [] };
        partes.push(trecho);
        atual = trecho.partes;
        i = doisPontos + 1;
        if (frase[i] === ' ') i++;
      } else if (c === ']') {
        if (!trecho) return falha('Frase: "]" sem "[" antes.');
        descarregar();
        trecho = null;
        atual = partes;
        i++;
      } else if (c === '}') {
        return falha('Frase: "}" sem "{" antes.');
      } else {
        solto += c;
        i++;
      }
    }
    if (trecho) return falha('Frase: falta fechar um trecho com "]".');
    descarregar();
    return { ok: true, partes };
  }

  // `valores`: L, A, P e perguntas de número; `rotulos`: rótulo da opção escolhida; `verdade`: respostas que ligam trechos.
  // Um campo procura nessa ordem (rótulo, valor, sim/não); sim/não não entra em `valores`.
  function montarFrase(partes, { valores, rotulos, verdade, presentes }) {
    const campo = codigo => {
      if (tem(rotulos, codigo)) return String(rotulos[codigo]);
      if (tem(valores, codigo)) return String(valores[codigo]);
      if (tem(verdade, codigo)) return verdade[codigo] ? 'Sim' : 'Não';
      return '';
    };
    const montar = itens => itens.map(p => {
      if (p.tipo === 'texto') return p.texto;
      if (p.tipo === 'campo') return campo(p.codigo);
      const entra = p.tipo === 'se' ? tem(verdade, p.codigo) && !!verdade[p.codigo] : !!presentes && presentes.has(p.id);
      return entra ? montar(p.partes) : '';
    }).join('');
    return montar(partes);
  }

  function conferirFrase(frase, { perguntas, componentes, usaP }, erros) {
    const r = analisarFrase(frase);
    if (!r.ok) { erros.push(r.erro); return; }
    const codigos = new Set(perguntas.map(p => p.codigo));
    const ids = new Set(componentes.map(c => c.id));
    const medidas = new Set(usaP ? ['L', 'A', 'P'] : ['L', 'A']);
    const conferir = itens => {
      for (const p of itens) {
        if (p.tipo === 'campo' && !medidas.has(p.codigo) && !codigos.has(p.codigo)) erros.push(`Frase: o campo "${p.codigo}" não é uma medida nem uma pergunta do modelo.`);
        if (p.tipo === 'se' && !codigos.has(p.codigo)) erros.push(`Frase: "${p.codigo}" não é uma pergunta do modelo.`);
        if (p.tipo === 'seComponente' && !ids.has(p.id)) erros.push(`Frase: o componente "${p.id}" não existe no modelo.`);
        if (p.partes) conferir(p.partes);
      }
    };
    conferir(r.partes);
  }

  // ---------------- definição, cabeçalho, medidas e atalhos ----------------
  function validarDefinicao(def) {
    if (!ehObjeto(def)) return { ok: false, erros: ['Definição do modelo inválida.'] };
    const erros = [];
    if (def.esquema !== undefined && def.esquema !== 1) erros.push('Versão do formato do modelo desconhecida.');
    const medidas = validarMedidas(def.medidas, erros);
    const usaP = medidas.P.usa;
    const usados = new Set();
    const perguntas = validarPerguntas(def.perguntas, usados, erros);
    const cores = validarCores(def.cores, usados, erros);
    const variaveis = new Set(['L', 'A', ...(usaP ? ['P'] : []), ...perguntas.map(p => p.codigo).filter(Boolean)]);
    // pergunta de escolha: a variável vale o código (texto) da opção
    const escolhas = new Map(perguntas.filter(p => p.tipo === 'escolha' && p.opcoes.length)
      .map(p => [p.codigo, { rotulo: p.rotulo || p.codigo, opcoes: new Set(p.opcoes.map(o => o.codigo)) }]));
    const contexto = { usados, perguntas, cores, variaveis, escolhas, usaP, erros };
    const calculos = validarCalculos(def.calculos, contexto);

    if (!Array.isArray(def.componentes) || !def.componentes.length) erros.push('O modelo precisa de pelo menos um componente.');
    const componentes = lista(Array.isArray(def.componentes) ? def.componentes : [], 'componentes', LIMITES.componentes, erros)
      .map((c, i) => validarComponente(c, i, contexto)).filter(Boolean);

    // com a lista de componentes recusada por tamanho, os trechos [#id] não têm como ser conferidos
    const listaRecusada = Array.isArray(def.componentes) && def.componentes.length > LIMITES.componentes;
    if (!listaRecusada) conferirFrase(def.frase, { perguntas, componentes, usaP }, erros);

    if (erros.length) return { ok: false, erros };
    return { ok: true, definicao: { esquema: 1, medidas, perguntas, cores, calculos, componentes, frase: def.frase } };
  }

  function validarCabecalho(cabecalho) {
    const { nome, percentual } = ehObjeto(cabecalho) ? cabecalho : {};
    const n = texto(nome);
    if (!n) return { ok: false, erro: 'Informe o nome do modelo.' };
    if (n.length > LIMITES.nome) return { ok: false, erro: `Nome do modelo com mais de ${LIMITES.nome} caracteres.` };
    const t = typeof percentual === 'number' || typeof percentual === 'string' ? String(percentual).trim() : '';
    const valor = /^\d+([.,]\d{1,2})?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
    if (!(valor >= 0 && valor <= LIMITES.percentualMax)) {
      return { ok: false, erro: `Percentual do modelo: use de 0 a ${LIMITES.percentualMax}, com até 2 casas.` };
    }
    return { ok: true, nome: n, percentual: valor };
  }

  function medidasForaDoModelo(definicao, informadas) {
    const erros = [];
    for (const k of ['A', 'L', 'P']) {
      const limite = definicao && definicao.medidas && definicao.medidas[k];
      if (k === 'P' && !(limite && limite.usa)) continue;
      const bruto = informadas ? informadas[k] : undefined;
      const valor = typeof bruto === 'number' ? bruto : typeof bruto === 'string' && /^\s*\d+\s*$/.test(bruto) ? Number(bruto) : NaN;
      if (!Number.isInteger(valor) || valor <= 0) erros.push(`${NOMES_MEDIDA[k]}: informe um número inteiro de milímetros maior que zero.`);
      else if (!limite || !(valor >= limite.min && valor <= limite.max)) {
        erros.push(limite ? `${NOMES_MEDIDA[k]} fora do modelo: use de ${limite.min} a ${limite.max} mm.` : `${NOMES_MEDIDA[k]}: o modelo não tem limites cadastrados.`);
      }
    }
    return erros;
  }

  const ATALHOS = {
    unidade: { cobranca: 'unidade', comprimento: '', largura: '' },
    largura: { cobranca: 'metro', comprimento: 'L', largura: '' },
    altura: { cobranca: 'metro', comprimento: 'A', largura: '' },
    perimetro: { cobranca: 'metro', comprimento: '2*(L+A)', largura: '' },
    area: { cobranca: 'm2', comprimento: 'L', largura: 'A' }
  };

  // folga em milímetros inteiros (número ou texto, com ponto ou vírgula); vazia = 0, e o que não servir é erro, nunca 0
  function lerFolga(folga) {
    if (folga === undefined || folga === null) return 0;
    const t = typeof folga === 'string' ? folga.trim() : null;
    if (t === '') return 0;
    const n = typeof folga === 'number' ? folga : t !== null && /^[+-]?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
    if (!Number.isSafeInteger(n)) throw new Error('Folga inválida: informe um número inteiro de milímetros.');
    return n;
  }

  // a folga (mm, pode ser negativa) é somada a cada medida preenchida pelo atalho
  function formulasDoAtalho(atalho, folgaMm = 0) {
    if (!Object.prototype.hasOwnProperty.call(ATALHOS, atalho)) throw new Error(`Atalho de fórmula desconhecido: ${atalho}`);
    const { cobranca, comprimento, largura } = ATALHOS[atalho];
    const folga = lerFolga(folgaMm);
    const comFolga = f => (f && folga ? `${f}${folga > 0 ? '+' : ''}${folga}` : f);
    return { cobranca, quantidade: '1', comprimento: comFolga(comprimento), largura: comFolga(largura) };
  }

  return { PAPEIS, COBRANCAS, TIPOS_PERGUNTA, ESPESSURA_VIDRO_MM, LIMITES,
    validarCabecalho, validarDefinicao, medidasForaDoModelo, formulasDoAtalho, analisarFrase, montarFrase };
});
