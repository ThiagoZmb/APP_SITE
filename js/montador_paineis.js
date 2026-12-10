// ==========================================================================
// Montador de móveis: o conteúdo do painel "Ferramentas – Propriedades" (informações da peça escolhida ou resumo do
// móvel, configurações do móvel e lista de peças) e o resumo das frentes. Só mostra e pede as mudanças a montador_tela.js (ctx). Textos na tela só por textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode
    ? fabrica(require('../calculo/movel.js'), require('../calculo/movel_frentes.js'), require('./montador3d.js'), require('../calculo/movel_info.js'), require('../calculo/movel_aberturas.js'), require('./montador_encaixe_desenho.js'))
    : fabrica(raiz.Movel, raiz.MovelFrentes, raiz.Montador3D, raiz.MovelInfo, raiz.MovelAberturas, raiz.MontadorEncaixeDesenho);
  if (noNode) module.exports = lib;
  else raiz.MontadorPaineis = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes, Cena, Info, Aberturas, Desenho) {
  'use strict';

  const { NOME_PECA, nomeDoLado } = Info;
  const { NOME_FRENTE } = Movel;
  const DE_PORTA = ['reta', 'curva', 'superCurva'], DE_GAVETA = ['sobreposta', 'embutida'];
  const BORDAS = [['cima', 'Borda de cima'], ['baixo', 'Borda de baixo'], ['esq', 'Borda esquerda'], ['dir', 'Borda direita']];
  const LADOS_TAMPONADO = [['cima', 'Em cima'], ['baixo', 'Embaixo'], ['esquerdo', 'À esquerda'], ['direito', 'À direita']];
  const DA_CAIXA = ['lateral', 'tampo', 'base', 'fundo'];
  const TITULOS = { peca: 'Propriedades', movel: 'Móvel', lista: 'Peças do móvel', aberturas: 'Aberturas', encaixes: 'Encaixes' };
  // botão da lista de ferramentas de cada conteúdo
  const FERRAMENTAS = { peca: 'mv-ver-propriedades', movel: 'mv-ver-movel', lista: 'mv-ver-pecas', aberturas: 'mv-ver-aberturas', encaixes: 'mv-ver-encaixes' };
  const SECOES_ABERTAS = ['Medidas', 'p:Dimensões', 'p:Cotas', 'p:Materiais / Área', 'p:Outras', 'r:Dimensões', 'r:Materiais / Área', 'r:Peças', 'r:Portas e gavetas'];
  const copia = o => JSON.parse(JSON.stringify(o));
  // 'tamp-<lado>' -> lado; outros ids -> null
  const ladoTamponado = id => String(id).startsWith('tamp-') ? String(id).slice(5) : null;
  const textoDaFrente = (movel, f) => `${Info.nomeDe(movel, f.id)}: ${f.erro ? 'com erro' : Movel.textoTamanho(f)}`;

  // tudo o que dá para escolher no móvel, por grupo
  function arvore(movel, comMedidas = false) {
    const item = (id, texto = Info.nomeDe(movel, id)) => Movel.bloqueada(movel, id) ? { id, texto, bloqueada: true } : { id, texto };
    const peca = p => item(p.id);
    const caixa = movel.pecas.filter(p => DA_CAIXA.includes(p.tipo)).map(peca);
    for (const [lado] of LADOS_TAMPONADO) if (movel.tamponado[lado].ligado) caixa.push(item('tamp-' + lado));
    if (movel.rodape) caixa.push(item('rodape'));
    const mdf = movel.pecas.filter(p => !DA_CAIXA.includes(p.tipo)).map(peca);
    if (comMedidas) {
      const resolvido = Movel.resolver(movel);
      for (const i of [...caixa, ...mdf]) {
        const medida = Info.peca(movel, i.id, resolvido);
        if (medida && medida.altura != null) i.texto += `: ${Movel.textoTamanho(medida)}`;
      }
    }
    return [
      { grupo: 'Caixa', itens: caixa },
      { grupo: 'MDF', itens: mdf },
      { grupo: 'Portas', itens: Frentes.medir(movel).map(f => item(f.id, textoDaFrente(movel, f))) }
    ];
  }

  function ligar({ doc, ctx }) {
    const no = id => doc.getElementById(id);
    const abertas = new Set(SECOES_ABERTAS);
    let anguloAtual = null; // { id, no } da frente mostrada: a abertura muda sem redesenhar o painel

    const mudar = fn => { const m = copia(ctx.movel()); fn(m); return { ok: true, movel: m }; };
    // mudança no tamponamento só vale se o móvel continuar cabendo
    const caber = r => r.ok ? Movel.redimensionar(r.movel, r.movel) : r;
    function comNumero(texto, min, max, nome, fn) {
      const v = Movel.inteiro(texto);
      return v >= min && v <= max ? mudar(m => fn(m, v)) : { ok: false, erro: `Informe ${nome}: número inteiro de ${min} a ${max}.` };
    }

    // ---------- controles ----------
    function elem(tag, classe, texto) {
      const n = doc.createElement(tag);
      if (classe) n.className = classe;
      if (texto !== undefined) n.textContent = texto;
      return n;
    }
    function botao(alvo, texto, aoClicar, classe) {
      const b = alvo.appendChild(elem('button', classe || 'btn-mini', texto));
      b.type = 'button';
      b.addEventListener('click', aoClicar);
      return b;
    }
    const idDe = (alvo, rotulo) => 'mvc-' + (alvo.id || '') + '-' + rotulo.replace(/\W+/g, '-');
    function campo(alvo, rotulo, controle) {
      const l = alvo.appendChild(elem('label', 'mv-campo'));
      l.appendChild(elem('span', '', rotulo));
      l.appendChild(controle);
      controle.id = controle.id || idDe(alvo, rotulo);
      return controle;
    }
    function entrada(alvo, rotulo, valor, aoMudar) {
      const i = elem('input'); i.type = 'text'; i.setAttribute('inputmode', 'numeric'); i.value = String(valor);
      i.addEventListener('change', () => ctx.tentar(aoMudar(i.value)));
      return campo(alvo, rotulo, i);
    }
    function escolha(alvo, rotulo, opcoes, valor, aoMudar) {
      const s = elem('select');
      for (const [v, t] of opcoes) { const o = elem('option', '', t); o.value = String(v); s.appendChild(o); }
      s.value = String(valor);
      s.addEventListener('change', () => ctx.tentar(aoMudar(s.value)));
      return campo(alvo, rotulo, s);
    }
    function marca(alvo, rotulo, ligado, aoMudar) {
      const i = elem('input'); i.type = 'checkbox'; i.checked = !!ligado;
      i.addEventListener('change', () => ctx.tentar(aoMudar(i.checked)));
      return campo(alvo, rotulo, i);
    }
    // espessura de MDF em combobox; aoEscolher recebe o número
    function espessuras(alvo, atual, aoEscolher) {
      escolha(alvo, 'Espessura (mm)', Movel.ESPESSURAS.map(e => [e, String(e)]), atual, v => aoEscolher(Number(v)));
    }
    function campoCor(alvo, m, chave, rotulo) {
      const i = elem('input'); i.type = 'color'; i.value = (m.cores && m.cores[chave]) || Cena.CORES[chave];
      i.addEventListener('change', () => ctx.tentar(mudar(n => { n.cores = { ...n.cores, [chave]: i.value }; })));
      campo(alvo, rotulo, i);
    }
    // dobradiça/tampagem: `herdar` = texto da opção "igual à de cima" (null = não pode herdar)
    function ferragem(alvo, rotulo, rotuloT, tipos, valorAtual, herdar, gravar) {
      const opcoes = (herdar ? [['', herdar]] : []).concat(tipos.map(t => [t, Movel.FERRAGENS[t].rotulo]));
      const nova = tipo => !tipo ? null : Movel.FERRAGENS[tipo].embutida ? { tipo } : { tipo, t: Movel.FERRAGENS[tipo].padrao };
      escolha(alvo, rotulo, opcoes, valorAtual ? valorAtual.tipo : '', v => mudar(m => gravar(m, nova(v))));
      const def = valorAtual && Movel.FERRAGENS[valorAtual.tipo];
      if (def && !def.embutida) {
        entrada(alvo, rotuloT, valorAtual.t === undefined ? def.padrao : valorAtual.t,
          texto => comNumero(texto, def.min, def.max, 'a tampagem em mm', (m, v) => gravar(m, { tipo: valorAtual.tipo, t: v })));
      }
    }
    const recuoDaCaixa = (alvo, m) => entrada(alvo, 'Recuo da caixa interna (mm)', m.tamponado.recuo,
      t => caber(comNumero(t, 0, 100, 'o recuo em mm', (n, v) => { n.tamponado.recuo = v; })));
    function medidasDoRodape(alvo, m) {
      entrada(alvo, 'Altura do rodapé (mm)', m.rodape.altura, t => comNumero(t, 1, 1000, 'a altura do rodapé em mm', (n, v) => { n.rodape.altura = v; }));
      entrada(alvo, 'Recuo do rodapé (mm)', m.rodape.recuo, t => comNumero(t, 0, 500, 'o recuo do rodapé em mm', (n, v) => { n.rodape.recuo = v; }));
      alvo.appendChild(elem('p', 'mv-dica', `Altura total com rodapé: ${m.altura + m.rodape.altura} mm (não entra nas contas).`));
    }

    // ---------- informações ----------
    function dado(alvo, rotulo, valor) {
      const d = alvo.appendChild(elem('div', 'mv-info'));
      d.appendChild(elem('span', '', rotulo));
      return d.appendChild(elem('strong', '', String(valor)));
    }
    const mm = v => `${v} mm`;
    const bloco = (alvo, titulo, prefixo = 'p') => secao(alvo, titulo, prefixo);
    function limites(alvo, l) {
      if (!l) return;
      alvo.appendChild(elem('p', 'mv-dica', 'Distâncias até os limites externos do móvel (o piso é o fundo do móvel, sem o rodapé).'));
      for (const [chave, rotulo] of [['esquerda', 'Até a esquerda'], ['direita', 'Até a direita'], ['piso', 'Até o piso'], ['topo', 'Até o topo'], ['frente', 'Até a frente'], ['fundo', 'Até o fundo']]) {
        if (l[chave] !== undefined) dado(alvo, rotulo, mm(l[chave]));
      }
    }
    function areas(alvo, i) {
      if (i.areaChapa === null || i.areaChapa === undefined) { alvo.appendChild(elem('p', 'mv-dica', 'Não conta como chapa de MDF.')); return; }
      dado(alvo, 'Área vista de frente', Info.m2(i.areaFrente));
      dado(alvo, 'Área de chapa (face maior)', Info.m2(i.areaChapa));
      dado(alvo, 'Volume', Info.m3(i.volume));
      dado(alvo, 'Perímetro da chapa', Info.metros(i.perimetro));
      if (i.fita !== null) dado(alvo, 'Fita na borda da frente', Info.metros(i.fita));
      alvo.appendChild(elem('p', 'mv-dica', 'Áreas, volume e fita são estimativas pelo desenho, sem perda de corte.'));
    }
    // nome da peça: vazio = o automático (que aparece apagado no campo)
    function campoNome(alvo, id) {
      const m = ctx.movel(), i = elem('input');
      i.type = 'text'; i.maxLength = Movel.NOME_MAX; i.value = Movel.nomeProprio(m, id);
      i.setAttribute('placeholder', Info.nomeAutomatico(m, id));
      i.addEventListener('change', () => ctx.tentar(Movel.renomear(ctx.movel(), id, i.value)));
      campo(alvo, 'Nome', i);
    }
    function titulo(alvo, nome, i) {
      alvo.appendChild(elem('h4', '', nome));
      campoNome(alvo, i.id);
      alvo.appendChild(elem('p', 'mv-dica', i.nome));
      for (const corte of i.cortes || []) alvo.appendChild(elem('p', 'mv-medida', corte));
    }

    // ---------- a peça escolhida ----------
    const nomeDaPeca = (m, id) => m.pecas.some(q => q.id === id) ? Info.nomeDe(m, id) : 'Borda do móvel';
    const { nomeCurto } = Movel;
    function linhasDeEncaixes(alvo, m, encontros, vazio = 'Nenhum encontro.') {
      alvo.replaceChildren();
      if (!encontros.length) alvo.appendChild(elem('p', 'mv-dica', vazio));
      for (const encontro of encontros) {
        const { chave, a, b, atual, tiposPossiveis } = encontro;
        const nomeA = nomeCurto(m, a), nomeB = nomeCurto(m, b);
        const rotulos = { a: `${nomeA} passa`, b: `${nomeB} passa`, '45': 'Meia-esquadria 45°',
          canal: 'Fundo em canal', sobreposto: 'Fundo sobreposto' };
        const linha = alvo.appendChild(elem('div', 'mv-encaixe'));
        linha.id = `${alvo.id}-${chave.replaceAll('|', '-')}`;
        const nome = linha.appendChild(elem('span', 'mv-encaixe-par', `${nomeA} × ${nomeB}`));
        nome.id = `${linha.id}-par`;
        linha.setAttribute('role', 'group');
        linha.setAttribute('aria-labelledby', nome.id);
        linha.addEventListener('mouseenter', () => ctx.destacarEncaixe([a, b]));
        linha.addEventListener('mouseleave', () => ctx.destacarEncaixe([]));
        const editar = mudanca => Movel.encaixar(ctx.movel(), chave, { ...atual, ...mudanca });
        // onde é, de que cor é cada peça e um cartão desenhado para cada tipo que vale aqui
        const d = Desenho.descrever(m, encontro);
        if (d) {
          linha.appendChild(elem('span', 'mv-encaixe-local', d.rotulo));
          const cores = linha.appendChild(elem('div', 'mv-encaixe-cores'));
          d.pecas.forEach((p, i) => cores.appendChild(elem('span', `mv-encaixe-cor mv-encaixe-cor${i + 1}`, nomeCurto(m, p.id))));
        }
        const cartoes = linha.appendChild(elem('div', 'mv-encaixe-tipos'));
        cartoes.setAttribute('role', 'group');
        cartoes.setAttribute('aria-label', `Tipo de encaixe: ${nomeA} e ${nomeB}`);
        for (const tipo of tiposPossiveis) {
          const cartaoDoTipo = botao(cartoes, '', () => ctx.tentar(editar({ tipo, folga: tipo === '45' ? 0 : atual.folga })), 'mv-encaixe-tipo');
          cartaoDoTipo.id = `mvc-${linha.id}-${tipo}`;
          cartaoDoTipo.value = tipo;
          cartaoDoTipo.setAttribute('aria-pressed', String(atual.tipo === tipo));
          const figura = d && Desenho.svg(doc, Desenho.formas(d, tipo));
          if (figura) cartaoDoTipo.appendChild(figura);
          cartaoDoTipo.appendChild(elem('span', '', rotulos[tipo]));
        }
        entrada(linha, 'Folga (mm)', atual.folga, v => editar({ folga: Movel.inteiro(v) })).disabled = atual.tipo === '45';
        if (atual.tipo === 'canal') entrada(linha, 'Canal (mm)', atual.canal, v => editar({ canal: Movel.inteiro(v) }));
      }
    }
    // a guia Encaixes: com duas peças escolhidas, só o encontro delas; com uma, os dela; sem seleção, todos
    function guiaDeEncaixes(m, id, outra) {
      const alvo = no('mv-painel-encaixes');
      alvo.replaceChildren();
      const todos = Movel.encontros(m);
      const deId = (e, i) => e.a === i || e.b === i;
      alvo.appendChild(elem('p', 'mv-dica', id === null ? 'Todos os encaixes do móvel. Escolha uma peça para ver só os dela.'
        : outra !== null ? `Encaixe entre ${nomeCurto(m, id)} e ${nomeCurto(m, outra)}.`
        : `Encaixes de ${nomeCurto(m, id)}. Ctrl + clique em outra peça mostra só o encaixe das duas.`));
      const linhas = alvo.appendChild(elem('div', outra !== null ? 'mv-encaixe-dupla' : ''));
      linhas.id = 'mv-painel-encaixes-linhas';
      const quais = id === null ? todos : todos.filter(e => deId(e, id) && (outra === null || deId(e, outra)));
      linhasDeEncaixes(linhas, m, quais, id === null ? 'Nenhum encontro entre as peças.'
        : outra !== null ? 'Estas duas peças não se encostam: não há encaixe entre elas.'
        : 'Esta peça não encosta em outra: não há encaixes.');
    }
    function propriedadesDaPeca(alvo, m, p) {
      const i = Info.peca(m, p.id);
      const eixo = Movel.eixoDe(p.tipo);
      titulo(alvo, NOME_PECA[p.tipo], i);
      if (i.erro) alvo.appendChild(elem('p', 'mv-aviso', i.erro));
      else if (i.altura !== null) alvo.appendChild(elem('p', 'mv-medida mv-destaque', Movel.textoTamanho(i)));
      const editar = nome => texto => Movel.editar(ctx.movel(), p.id, nome, texto);
      const dimensoes = bloco(alvo, 'Dimensões');
      if (eixo !== 'y') entrada(dimensoes, 'Altura (mm)', i.altura ?? '', editar('altura'));
      if (eixo !== 'x') entrada(dimensoes, 'Largura (mm)', i.largura ?? '', editar('largura'));
      if (eixo !== 'z') entrada(dimensoes, 'Profundidade (mm)', i.profundidade ?? '', editar('profundidade'));
      if (p.espessura) espessuras(dimensoes, p.espessura, e => Movel.editar(ctx.movel(), p.id, 'espessura', String(e)));
      if (i.partes) {
        dimensoes.appendChild(elem('p', 'mv-medida', `Partes para corte: ${i.partes.length}`));
        const lista = dimensoes.appendChild(elem('ul', 'mv-medida'));
        for (const { altura, largura, profundidade } of i.partes) {
          lista.appendChild(elem('li', '', Movel.textoTamanho({ altura, largura, profundidade })));
        }
      }
      const cotas = bloco(alvo, 'Cotas');
      const de = eixo === 'x' ? (p.pos.de === 'fim' ? 'Da direita' : 'Da esquerda') : eixo === 'y' ? (p.pos.de === 'fim' ? 'Do topo' : 'Do piso do móvel') : 'Do fundo';
      entrada(cotas, `${de} (mm)`, p.pos.mm, editar('posicao'));
      if (eixo !== 'z') entrada(cotas, 'Recuo na frente (mm)', p.recuoFrente, editar('recuoFrente'));
      if (eixo !== 'z') entrada(cotas, 'Recuo atrás (mm)', p.recuoTras || 0, editar('recuoTras'));
      limites(cotas, i.limites);
      areas(bloco(alvo, 'Materiais / Área'), i);
      if (p.tipo === 'prateleira') marca(bloco(alvo, 'Outras'), 'Divide a frente', p.divideFrente, v => mudar(n => { n.pecas.find(q => q.id === p.id).divideFrente = v; }));
    }
    const textoDaAbertura = (m, id) => {
      const mov = Aberturas.movimento(m, id);
      return mov ? Aberturas.texto(mov, ctx.abertura(id)) : '—';
    };
    function propriedadesDaFrente(alvo, m, f) {
      const medida = Frentes.medir(m).find(q => q.id === f.id), i = Info.peca(m, f.id);
      const tipos = f.tipo === 'gaveta' ? DE_GAVETA : DE_PORTA;
      const na = n => n.frentes.find(q => q.id === f.id);
      titulo(alvo, NOME_FRENTE[f.tipo], i);
      alvo.appendChild(elem('p', 'mv-medida mv-destaque', medida.erro ? medida.erro : Movel.textoTamanho(medida)));
      medida.avisos.forEach(a => alvo.appendChild(elem('p', 'mv-aviso', a)));
      const dimensoes = bloco(alvo, 'Dimensões');
      const rotuloFixo = f.tipo === 'porta' ? 'Largura fixa (mm)' : 'Altura fixa (mm)';
      entrada(dimensoes, rotuloFixo, f.fixo || '', texto => String(texto).trim() === ''
        ? mudar(n => { na(n).fixo = null; })
        : comNumero(texto, 1, Movel.MEDIDA_MAX, 'a medida fixa em mm (vazio = dividir)', (n, v) => { na(n).fixo = v; }));
      if (i.limites) limites(bloco(alvo, 'Cotas'), i.limites);
      const material = bloco(alvo, 'Materiais / Área');
      dado(material, 'Tipo', NOME_FRENTE[f.tipo]);
      if (i.areaFrente !== null) {
        dado(material, 'Área da frente', Info.m2(i.areaFrente));
        dado(material, 'Perímetro (perfil)', Info.metros(i.perimetro));
      }
      dado(material, f.tipo === 'gaveta' ? 'Montagem' : 'Dobradiça', i.ferragem + (f.tipo === 'porta' ? `, lado ${f.dobradica === 'direita' ? 'direito' : 'esquerdo'}` : f.tipo === 'basculante' ? ', no topo' : ''));
      i.bordas.forEach(b2 => dado(material, `Borda: ${b2.lado.toLowerCase()}`, b2.texto));
      dado(material, 'Folga entre frentes', mm(i.folgaEntre));
      anguloAtual = { id: f.id, no: dado(material, f.tipo === 'gaveta' ? 'Aberta agora' : 'Ângulo atual', textoDaAbertura(m, f.id)) };
      material.appendChild(elem('p', 'mv-dica', 'Área e perímetro são estimativas pelo desenho.'));
      const outras = bloco(alvo, 'Outras');
      if (f.tipo === 'porta') escolha(outras, 'Lado da dobradiça', [['esquerda', 'Esquerda'], ['direita', 'Direita']], f.dobradica, v => mudar(n => { na(n).dobradica = v; }));
      if (f.tipo !== 'gaveta') {
        const automatica = medida.erro ? null : Frentes.qtdAutomatica(Frentes.eixoDobradicas(medida));
        entrada(outras, 'Quantidade de dobradiças', f.qtdDobradicas ?? automatica ?? '', texto =>
          comNumero(texto, 2, Movel.DOBRADICAS_MAX, 'a quantidade de dobradiças', (n, v) => {
            if (v === automatica) delete na(n).qtdDobradicas;
            else na(n).qtdDobradicas = v;
          }));
        if (f.qtdDobradicas !== undefined) {
          botao(outras, 'Voltar ao automático', () => ctx.tentar(mudar(n => { delete na(n).qtdDobradicas; })));
        } else outras.appendChild(elem('p', 'mv-dica', 'Quantidade automática'));
      }
      ferragem(outras, f.tipo === 'gaveta' ? 'Montagem da gaveta' : 'Dobradiça', 'Tampagem (mm)', tipos, f.ferragem, 'Como o móvel', (n, v) => { na(n).ferragem = v; });
      for (const [lado, rotulo] of BORDAS) {
        ferragem(outras, rotulo, `Tampagem: ${rotulo.toLowerCase()} (mm)`, tipos, f.bordas[lado], 'Como a frente', (n, v) => { na(n).bordas[lado] = v; });
        const eixo = lado === 'esq' || lado === 'dir' ? 'x' : 'y';
        const alvos = [['caixa', 'Borda do móvel']].concat(m.pecas.filter(p => Movel.eixoDe(p.tipo) === eixo).map(p => [p.id, nomeDaPeca(m, p.id)]));
        escolha(outras, `${rotulo}: presa em`, alvos, f.vao[lado], v => ({ ok: true, movel: Movel.prender(ctx.movel(), f.id, lado, v === 'caixa' ? v : Number(v)) }));
      }
    }
    function propriedadesDoRevestimento(alvo, m, id) {
      const lado = ladoTamponado(id), i = Info.peca(m, id);
      if (!i) return;
      titulo(alvo, lado ? nomeDoLado(lado) : 'Rodapé', i);
      const dimensoes = bloco(alvo, 'Dimensões');
      dimensoes.appendChild(elem('p', 'mv-medida', Movel.textoTamanho(i)));
      if (lado) espessuras(dimensoes, m.tamponado[lado].espessura, e => caber(mudar(n => { n.tamponado[lado].espessura = e; })));
      else medidasDoRodape(dimensoes, m);
      limites(bloco(alvo, 'Cotas'), i.limites);
      const material = bloco(alvo, 'Materiais / Área');
      areas(material, i);
      campoCor(material, m, 'revestimento', 'Cor do revestimento e rodapé');
      if (lado) {
        const outras = bloco(alvo, 'Outras');
        recuoDaCaixa(outras, m);
        outras.appendChild(elem('p', 'mv-dica', 'O recuo vale para o móvel inteiro. Altura e largura acompanham o móvel.'));
      }
    }
    // nada escolhido: o móvel em números
    function resumoDoMovel(alvo, m) {
      const r = Info.resumo(m);
      alvo.appendChild(elem('h4', '', 'Resumo do móvel'));
      alvo.appendChild(elem('p', 'mv-dica', 'Escolha uma peça no desenho ou na lista para ver os dados dela.'));
      const dimensoes = bloco(alvo, 'Dimensões', 'r');
      dimensoes.appendChild(elem('p', 'mv-medida', Movel.textoTamanho(r)));
      if (r.rodape !== null) dado(dimensoes, 'Rodapé (fora das medidas)', mm(r.rodape));
      const pecas = bloco(alvo, 'Peças', 'r');
      r.pecas.forEach(([nome, n]) => dado(pecas, nome, n));
      if (!r.pecas.length) pecas.appendChild(elem('p', 'mv-dica', 'Nenhuma peça ainda.'));
      const material = bloco(alvo, 'Materiais / Área', 'r');
      r.mdf.forEach(x => dado(material, `MDF ${x.espessura} mm`, Info.m2(x.area)));
      dado(material, 'Fita nas bordas da frente', Info.metros(r.fita));
      material.appendChild(elem('p', 'mv-dica', 'Estimativa: soma da face maior de cada chapa, sem perda de corte, sem rodapé e sem caixa de gaveta.'));
      const frentes = bloco(alvo, 'Portas e gavetas', 'r');
      dado(frentes, 'Portas (giro e basculante)', r.portas);
      r.frentes.forEach(([nome, n]) => dado(frentes, nome, n));
      if (r.comErro) dado(frentes, 'Com erro', r.comErro);
    }
    function propriedades(m, id) {
      const alvo = no('mv-propriedades');
      alvo.replaceChildren();
      anguloAtual = null;
      if (id === null) return resumoDoMovel(alvo, m);
      const p = m.pecas.find(q => q.id === id), f = m.frentes.find(q => q.id === id);
      if (p) propriedadesDaPeca(alvo, m, p);
      else if (f) propriedadesDaFrente(alvo, m, f);
      else if (typeof id === 'string') propriedadesDoRevestimento(alvo, m, id);
      else return;
      const acoes = alvo.appendChild(elem('div', 'mv-acoes'));
      if (p || f) botao(acoes, 'Duplicar', () => ctx.duplicar());
      const pode = ctx.copiavel(id), armada = ctx.armada();
      const copiar = (texto, todas, dica) => {
        const b = botao(acoes, texto, () => ctx.copiar(todas));
        b.title = dica;
        b.setAttribute('aria-pressed', String(!!armada && armada.todas === todas));
      };
      if (pode) copiar('Copiar', false, 'Copiar arrastando. No teclado: Shift + arrastar.');
      if (pode && pode.todas) copiar('Copiar todas', true, 'Copiar as prateleiras deste lado. No teclado: Ctrl + Shift + arrastar.');
      botao(acoes, 'Apagar', () => ctx.apagar(), 'btn-mini mv-perigo');
    }

    // ---------- cartão: o móvel ----------
    // prefixo separa seções de mesmo nome (peça 'p', resumo 'r'); pedir a mesma de novo devolve o corpo já criado
    function secao(alvo, titulo, prefixo) {
      const chave = prefixo ? `${prefixo}:${titulo}` : titulo, id = 'mvs-' + chave.replace(/\W+/g, '-');
      const ja = [...(alvo.children || [])].find(n => n.mvChave === chave);
      if (ja) return ja.mvCorpo;
      const d = alvo.appendChild(elem('details', 'mv-secao'));
      d.appendChild(elem('summary', '', titulo));
      d.open = abertas.has(chave);
      d.addEventListener('toggle', () => { if (d.open) abertas.add(chave); else abertas.delete(chave); });
      const corpo = d.appendChild(elem('div', 'mv-secao-corpo'));
      corpo.id = id;
      d.mvChave = chave; d.mvCorpo = corpo;
      return corpo;
    }
    function configuracoes(m) {
      const alvo = no('mv-movel');
      alvo.replaceChildren();
      const medidas = secao(alvo, 'Medidas');
      for (const [chave, rotulo] of [['altura', 'Altura (mm)'], ['largura', 'Largura (mm)'], ['profundidade', 'Profundidade (mm)']]) {
        entrada(medidas, rotulo, m[chave], texto => {
          const h = ctx.movel();
          return Movel.redimensionar(h, { altura: h.altura, largura: h.largura, profundidade: h.profundidade, [chave]: texto });
        });
      }
      medidas.appendChild(elem('p', 'mv-dica', 'Ao mudar a medida total, as peças se ajustam na proporção.'));
      if (m.frentes.length) {
        const dobradicas = secao(alvo, 'Dobradiças e folgas');
        const tipos = new Set(m.frentes.map(f => f.tipo));
        const blocos = [
          ['porta', 'Portas de giro', 'Dobradiça das portas', 'Tampagem das portas (mm)', DE_PORTA, 'ferragem'],
          ['basculante', 'Basculantes', 'Dobradiça dos basculantes', 'Tampagem dos basculantes (mm)', DE_PORTA, 'ferragemBasculante'],
          ['gaveta', 'Gavetas', 'Montagem das gavetas', 'Tampagem das gavetas (mm)', DE_GAVETA, 'ferragemGaveta']
        ];
        for (const [tipo, titulo, rotulo, tampagem, opcoes, chave] of blocos) {
          if (!tipos.has(tipo)) continue;
          dobradicas.appendChild(elem('h4', '', titulo));
          ferragem(dobradicas, rotulo, tampagem, opcoes, Movel.ferragemPadrao(m, tipo), null, (n, v) => {
            if (tipo === 'porta' && !n.ferragemBasculante) n.ferragemBasculante = n.ferragem;
            n[chave] = v;
          });
        }
        entrada(dobradicas, 'Folga entre frentes (mm)', m.folgaEntre, t => comNumero(t, 0, 20, 'a folga entre frentes em mm', (n, v) => { n.folgaEntre = v; }));
        if (m.frentes.some(f => Movel.LADOS.some(l => Frentes.ferragemDa(m, f, l).embutida))) {
          entrada(dobradicas, 'Folga da embutida em cada borda (mm)', m.folgaEmbutida, t => comNumero(t, 0, 20, 'a folga da embutida em mm', (n, v) => { n.folgaEmbutida = v; }));
        }
      }

      const tamponamento = secao(alvo, 'Tamponamento');
      for (const [lado, rotulo] of LADOS_TAMPONADO) {
        const t = m.tamponado[lado];
        marca(tamponamento, rotulo, t.ligado, v => caber(mudar(n => { n.tamponado[lado].ligado = v; })));
        if (t.ligado) escolha(tamponamento, `${rotulo}: espessura (mm)`, Movel.ESPESSURAS.map(e => [e, String(e)]), t.espessura, v => caber(mudar(n => { n.tamponado[lado].espessura = Number(v); })));
      }
      recuoDaCaixa(tamponamento, m);

      const rodape = secao(alvo, 'Rodapé');
      marca(rodape, 'Com rodapé', !!m.rodape, v => mudar(n => { n.rodape = v ? { altura: 100, recuo: 50 } : null; }));
      if (m.rodape) medidasDoRodape(rodape, m);

      const cores = secao(alvo, 'Cores (só no desenho)');
      campoCor(cores, m, 'interior', 'Cor do MDF');
      campoCor(cores, m, 'revestimento', 'Cor do revestimento e rodapé');
    }

    // ---------- cartão: lista de peças ----------
    function lista(m) {
      const alvo = no('mv-lista');
      alvo.replaceChildren();
      if ((m.bloqueadas || []).length) botao(alvo, 'Desbloquear tudo', () => ctx.desbloquear(null), 'btn-mini mv-solta');
      for (const g of arvore(m, true)) {
        if (!g.itens.length) continue;
        alvo.appendChild(elem('h4', '', g.grupo));
        for (const i of g.itens) {
          // Ctrl (ou Cmd) + clique soma a peça à escolhida, como no desenho
          const b = botao(alvo, i.bloqueada ? `🔒 ${i.texto}` : i.texto, e => e && (e.ctrlKey || e.metaKey) ? ctx.somar(i.id) : ctx.selecionar(i.id), 'mv-item');
          b.setAttribute('aria-pressed', String(i.id === ctx.sel() || i.id === ctx.par()));
          if (i.bloqueada) botao(alvo, Number.isInteger(i.id) && !Movel.nomeProprio(m, i.id) ? `Desbloquear nº ${i.id}` : `Desbloquear ${Info.nomeDe(m, i.id)}`, () => ctx.desbloquear(i.id), 'btn-mini mv-solta');
        }
      }
    }

    // ---------- resumo das frentes (no canto do 3D) e botão de levar ----------
    function resumo(m) {
      const alvo = no('mv-resumo');
      alvo.replaceChildren();
      const medidas = Frentes.medir(m), grupos = Frentes.agrupar(medidas);
      const igual = (a, b) => a.frente === b.frente && a.altura === b.altura && a.largura === b.largura;
      for (const g of grupos) {
        const primeira = medidas.find(f => !f.erro && NOME_FRENTE[f.tipo] === g.frente && f.altura === g.altura && f.largura === g.largura &&
          f.qtdDobradicas === g.qtdDobradicas && !!f.par === !!g.par && (g.par || (f.dobradica || null) === (g.dobradica || null)));
        // mesma frente e medida em dois grupos: o nome diz qual é qual
        const qual = grupos.filter(o => igual(o, g)).length > 1 ? (g.par ? ' · par' : g.dobradica ? ` · dobradiça ${g.dobradica}` : '') : '';
        botao(alvo, `${g.qtd} × ${g.frente}: ${Movel.textoTamanho(g)}${qual}${g.qtdDobradicas === undefined ? '' : ` · ${g.qtdDobradicas} dobradiças`}`, () => ctx.selecionar(primeira.id), 'mv-chip');
        g.avisos.forEach(a => alvo.appendChild(elem('p', 'mv-aviso', a)));
      }
      for (const f of medidas.filter(q => q.erro)) botao(alvo, textoDaFrente(m, f), () => ctx.selecionar(f.id), 'mv-chip mv-chip-erro');
      alvo.hidden = !medidas.length;
      const total = grupos.reduce((s, g) => s + g.qtd, 0), levar = no('mv-levar');
      levar.textContent = total ? `Levar ao orçamento (${total})` : 'Levar ao orçamento';
      levar.disabled = !total;
    }

    return {
      // modo: 'peca' (propriedades, ou o resumo sem seleção) | 'movel' | 'lista' | 'aberturas' | 'encaixes'
      desenhar(modo) {
        const m = ctx.movel();
        no('mv-cartao-titulo').textContent = TITULOS[modo] || '';
        no('mv-propriedades').hidden = modo !== 'peca';
        no('mv-movel').hidden = modo !== 'movel';
        no('mv-lista').hidden = modo !== 'lista';
        no('mv-aberturas').hidden = modo !== 'aberturas';
        no('mv-painel-encaixes').hidden = modo !== 'encaixes';
        for (const [qual, id] of Object.entries(FERRAMENTAS)) no(id).setAttribute('aria-pressed', String(modo === qual));
        propriedades(m, ctx.sel());
        configuracoes(m);
        lista(m);
        if (modo === 'encaixes') guiaDeEncaixes(m, ctx.sel(), ctx.par());
        else no('mv-painel-encaixes').replaceChildren();
        resumo(m);
      },
      encaixes() {
        const m = ctx.movel();
        linhasDeEncaixes(no('mv-encaixes'), m, Movel.encontros(m));
      },
      atualizarAbertura() { if (anguloAtual) anguloAtual.no.textContent = textoDaAbertura(ctx.movel(), anguloAtual.id); }
    };
  }

  return { ligar, arvore, ladoTamponado, NOME_FRENTE };
});
