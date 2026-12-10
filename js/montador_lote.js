// ==========================================================================
// Montador de móveis: "Adicionar as restantes" (PURO, navegador e Node). Depois que a pessoa adiciona um grupo vindo do
// "Usar", as outras frentes do MESMO tipo podem entrar com a mesma configuração, cada uma como um item próprio.
// Aqui só se monta o item de cada grupo e se conduz o lote; quem preenche o formulário, espera o preço do servidor e
// adiciona (Livro de regras incluído) é o orcamentos.html, pelas dependências. Nenhum valor sai daqui.
// Decisões: docs/superpowers/specs/2026-12-05-montador-adicionar-todas-design.md
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./porta3d_regras.js') : raiz.Porta3DRegras, noNode ? require('../calculo/movel.js') : raiz.Movel);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MontadorLote = lib;
})(typeof self !== 'undefined' ? self : this, function (Regras, Movel) {
  'use strict';

  const copia = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const listaPos = p => String(p ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const ehLateral = n => /^lateral/i.test(n);
  const ehDeitado = n => /^(topo|base)/i.test(n);
  const inteiro = q => Math.abs(q - Math.round(q)) < 1e-9;
  // troca Esquerda/Direita no nome, mantendo a caixa das letras
  const comLado = (nome, lado) => nome.replace(/esquerda|direita/i, m => (m === m.toUpperCase() ? lado.toUpperCase() : lado));
  const espelhado = nome => comLado(nome, /esquerda/i.test(nome) ? 'Direita' : 'Esquerda');
  const rotulo = g => `${g.qtd} × ${g.frente} · ${Movel.textoTamanho(g)}` +
    (g.par ? ' · par' : g.dobradica ? ` · dobradiça ${g.dobradica}` : '') +
    (g.qtdDobradicas === undefined ? '' : ` · ${g.qtdDobradicas} dobradiças`);

  // o mesmo cálculo do "dividir furos por igual" do formulário (recalcularFurosAutomaticos): 1º a 100 mm, último a tamanho − 100
  function furosAutomaticos(tamanho, qtd) {
    if (qtd === 1) return [Math.round(tamanho / 2)];
    const gap = (tamanho - 200) / (qtd - 1);
    return Array.from({ length: qtd }, (_, i) => Math.round(100 + gap * i));
  }

  // o que do primeiro item vira configuração: nunca valor, observação, descrição, confirmações do Livro ou histórico
  function modeloDoItem(item) {
    const campos = ['frente', 'altura', 'largura', 'qtd', 'profundidade', 'soldas', 'qtdAltura', 'qtdLargura', 'qtdProfundidade', 'furos', 'detalhes', 'acessorios'];
    return Object.fromEntries(campos.map(c => [c, copia(item[c])]));
  }

  // dobradiça da folha i: no par, esquerda nas folhas ímpares (1ª, 3ª...) e direita nas outras, como o formulário espelha
  const dobradicaDa = (g, i) => (g.par ? (i % 2 ? 'direita' : 'esquerda') : g.dobradica);

  function furacaoDoGrupo(g) {
    const basc = g.frente === 'Porta basculante', tamanho = basc ? g.largura : g.altura, qtd = g.qtdDobradicas;
    const lados = Array.from({ length: g.qtd }, (_, i) => basc ? 'Superior' : dobradicaDa(g, i) === 'direita' ? 'Direito' : 'Esquerdo');
    const margem = Math.min(100, Math.floor(tamanho / 4), Math.floor((tamanho - qtd + 1) / 2));
    if (margem < 0) return null;
    const lista = tamanho > 250 ? furosAutomaticos(tamanho, qtd) :
      Array.from({ length: qtd }, (_, i) => Math.round(margem + (tamanho - 2 * margem) * i / (qtd - 1)));
    return { lista, lados, referenciaInvertida: false };
  }

  // item do grupo com a configuração do modelo: { ok, item, furosAuto, avisos } ou { ok: false, motivo }
  function planejar(modelo, g) {
    const falha = motivo => ({ ok: false, motivo });
    if (!modelo || !g || modelo.frente !== g.frente) return falha('não há configuração desta frente');
    const d = modelo.detalhes || {}, giro = g.frente === 'Porta de giro', basc = g.frente === 'Porta basculante';
    const n = g.qtd, A = g.altura, L = g.largura, avisos = [];
    const tam = Number(d.tamanhoPux) || 0, total = !!d.todaExt || /total/i.test(d.tipoPuxador || '');

    // puxador: mesma opção e mesma distância da 1ª folha; no giro, sempre do lado oposto à dobradiça de cada folha
    const pos0 = d.puxador ? listaPos((d.posicoesFolhas || [])[0] ?? d.posicao) : [];
    const dist0 = pos0.map((_, k) => { const v = (((d.distanciasPux || [])[0]) || [])[k]; return Number.isFinite(v) ? v : null; });
    if (d.puxador && !total && tam > 0) {
      const ref = basc || pos0.some(ehDeitado) ? L : A;
      if (tam > ref) return falha(`o puxador de ${tam} mm não cabe na porta de ${ref} mm`);
    }
    const posicoes = [], distancias = [];
    for (let i = 0; i < n; i++) {
      const dob = giro ? dobradicaDa(g, i) : null, nomes = [], ds = [];
      pos0.forEach((nome, k) => {
        let nm = nome, dd = dist0[k];
        if (dob && ehLateral(nome)) nm = comLado(nome, dob === 'esquerda' ? 'Direita' : 'Esquerda');
        else if (g.par && i % 2 === 1 && ehDeitado(nome)) { nm = espelhado(nome); if (dd !== null) dd = Math.max(0, Math.round(L - tam) - dd); }
        if (dd !== null && !total && !/total/i.test(nm)) {
          const lado = ehDeitado(nm) ? L : A;
          if (dd + tam > lado) throw falha(`o puxador a ${dd} mm ${ehDeitado(nm) ? 'da esquerda' : 'do topo'} não cabe na porta de ${lado} mm`);
          // o nome segue a distância nesta porta, como quando a pessoa digita a distância (porta3d_regras.js, sem encaixe)
          if (Regras && tam > 0 && tam < lado) ({ nome: nm, distancia: dd } = Regras.posicaoDaDistancia(nm, dd, lado, tam, nomes, 0));
        }
        nomes.push(nm); ds.push(dd);
      });
      posicoes.push(nomes.join(', ')); distancias.push(ds);
    }

    // furos: mesma medida = mesmos furos; divididos por igual = o modo automático refaz; digitados à mão = não são copiados
    let furos = { lista: [], lados: [], referenciaInvertida: false }, furosAuto = 0;
    if ((giro || basc) && g.qtdDobradicas !== undefined) {
      furos = furacaoDoGrupo(g);
      if (!furos) return falha('a frente não comporta a quantidade de furos em milímetros inteiros');
      if ((basc ? L : A) > 250) furosAuto = furos.lista.length;
    } else if (giro || basc) {
      const fu = modelo.furos || {}, lista = (fu.lista || []).map(Number);
      const refM = basc ? modelo.largura : modelo.altura, refG = basc ? L : A, eixo = basc ? 'largura' : 'altura';
      const lados = Array.from({ length: n }, (_, i) => (giro ? (dobradicaDa(g, i) === 'direita' ? 'Direito' : 'Esquerdo') : ((fu.lados || [])[0] || 'Superior')));
      let nova = [];
      if (lista.length) {
        if (refG === refM) nova = lista.slice();
        else if (JSON.stringify(lista) === JSON.stringify(furosAutomaticos(refM, lista.length))) {
          if (refG <= 250) avisos.push(`entrou sem furação: a porta (${refG} mm) é pequena demais para dividir os furos`);
          else { nova = furosAutomaticos(refG, lista.length); furosAuto = lista.length; }
        } else avisos.push(`entrou sem furação: os furos do primeiro item foram digitados à mão e esta frente tem outra ${eixo}; confira os furos`);
      }
      furos = { lista: nova, lados, referenciaInvertida: !!fu.referenciaInvertida };
    }

    // acessórios: a quantidade é do item inteiro (o servidor divide pela Qtd), então acompanha a quantidade de frentes
    const acessorios = [];
    for (const a of modelo.acessorios || []) {
      const q = a.qtd * n / (modelo.qtd || 1);
      if (!inteiro(q)) return falha(`o acessório ${a.nome} (${a.qtd} para ${modelo.qtd} frente(s)) não se divide por igual para ${n} frente(s)`);
      acessorios.push({ ...copia(a), qtd: Math.round(q) });
    }

    const detalhes = { ...copia(d), pares: !!g.par, posicoesFolhas: pos0.length ? posicoes : Array(n).fill(''), posicao: pos0.length ? posicoes[0] : '' };
    delete detalhes.distanciasPux;
    if (distancias.some(f => f.some(v => v !== null))) detalhes.distanciasPux = distancias;
    const item = { frente: g.frente, qtd: n, altura: A, largura: L, profundidade: modelo.profundidade || 0, soldas: modelo.soldas || 0,
      qtdAltura: modelo.qtdAltura || 1, qtdLargura: modelo.qtdLargura || 1, qtdProfundidade: modelo.qtdProfundidade || 1,
      complementos: [], furos, detalhes, acessorios, valor: 0, obs: '' };
    return { ok: true, item, furosAuto, avisos };
  }
  // o "throw falha(...)" de dentro do laço do puxador sai por aqui
  function planejarSeguro(modelo, g) {
    try { return planejar(modelo, g); } catch (e) { if (e && e.ok === false) return e; throw e; }
  }

  const soma = l => l.reduce((s, g) => s + g.qtd, 0);
  function textoPergunta(modelo, grupos) {
    const n = soma(grupos);
    const avisos = [];
    for (const g of grupos) {
      const p = planejarSeguro(modelo, g);
      if (!p.ok) avisos.push(`${rotulo(g)}: não vai entrar (${p.motivo})`);
      else p.avisos.forEach(a => avisos.push(`${rotulo(g)}: ${a}`));
    }
    return (n === 1 ? 'Adicionar também a outra frente com a mesma configuração?' : `Adicionar também as outras ${n} frentes com a mesma configuração?`) +
      '\n\nCada uma vira um item, com o preço calculado e o Livro de regras conferido como sempre.' +
      (avisos.length ? '\n\nAtenção:\n- ' + avisos.join('\n- ') : '');
  }

  // conduz o lote. deps: estado() -> { editando, cliente, ocupado }; situacao(g) -> 'pendente' | 'feito' | 'sumiu';
  // emUso(g|null); travar(); destravar(); preencher(item, plano); aguardarPreco() -> { valor, erro }; adicionar(g) -> { ok, motivo };
  // limpar(). Devolve { entraram: [{ grupo, avisos }], faltaram: [{ grupo, motivo }], abortado }.
  async function rodar({ grupos, modelo, deps }) {
    const r = { entraram: [], faltaram: [], abortado: null };
    const parar = () => {
      const e = deps.estado();
      if (e.editando) return 'há um item sendo editado; termine ou limpe o formulário antes';
      if (!e.cliente) return 'selecione o cliente antes';
      if (e.cliente !== cliente) return 'o cliente mudou no meio';
      if (e.ocupado) return 'o formulário está ocupado; tente de novo em instantes';
      return null;
    };
    const cliente = deps.estado().cliente;
    r.abortado = parar();
    if (r.abortado) { r.faltaram = grupos.map(grupo => ({ grupo, motivo: r.abortado })); return r; }
    deps.travar();
    let i = 0;
    try {
      for (; i < grupos.length; i++) {
        const g = grupos[i];
        const motivoParar = parar() || (deps.situacao(g) === 'sumiu' ? 'o móvel mudou no meio' : null);
        if (motivoParar) { r.abortado = motivoParar; break; }
        if (deps.situacao(g) === 'feito') continue;
        const plano = planejarSeguro(modelo, g);
        if (!plano.ok) { r.faltaram.push({ grupo: g, motivo: plano.motivo }); continue; }
        let entrou = false;
        try {
          deps.emUso(g);
          await deps.preencher(plano.item, plano);
          const preco = await deps.aguardarPreco();
          if (!(preco && preco.valor > 0)) throw new Error(`sem preço: ${(preco && preco.erro) || 'o servidor não devolveu valor'}`);
          const antes = parar() || (deps.situacao(g) !== 'pendente' ? 'o móvel mudou no meio' : null);
          if (antes) { r.abortado = antes; break; }
          const a = await deps.adicionar(g);
          if (!a || !a.ok) throw new Error((a && a.motivo) || 'o item não foi adicionado');
          entrou = true;
          r.entraram.push({ grupo: g, avisos: plano.avisos });
        } catch (e) {
          r.faltaram.push({ grupo: g, motivo: (e && e.message) || String(e) });
        } finally {
          deps.emUso(null);
          if (!entrou) deps.limpar();
        }
      }
    } finally {
      deps.destravar();
    }
    if (r.abortado) for (; i < grupos.length; i++) if (!r.faltaram.some(f => f.grupo === grupos[i])) r.faltaram.push({ grupo: grupos[i], motivo: r.abortado });
    return r;
  }

  function linhasResumo(r) {
    const entraram = soma(r.entraram.map(e => e.grupo)), total = entraram + soma(r.faltaram.map(f => f.grupo));
    const linhas = [`${entraram} de ${total} ${total === 1 ? 'frente entrou' : 'frentes entraram'} no orçamento.`];
    if (r.abortado) linhas.push(`Parou: ${r.abortado}.`);
    r.faltaram.forEach(f => linhas.push(`Faltou ${rotulo(f.grupo)}: ${f.motivo}`));
    r.entraram.forEach(e => e.avisos.forEach(a => linhas.push(`${rotulo(e.grupo)}: ${a}`)));
    return linhas;
  }

  return { furacaoDoGrupo, modeloDoItem, planejar: planejarSeguro, furosAutomaticos, textoPergunta, rodar, linhasResumo, rotulo };
});
