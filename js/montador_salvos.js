// ==========================================================================
// Montador de móveis: biblioteca de móveis salvos (janelas "Salvar na biblioteca" e "Biblioteca" da camada).
// Rotas: GET /moveis(?todos=1), GET /moveis/:id, POST /moveis, PUT /moveis/:id, POST /moveis/:id/renomear e /ativo.
// A mesma janela serve a estrutura de alumínio (tipo 'estrutura'): lista em /moveis?tipo=estrutura, POST com `tipo`,
// janela e ligação próprias (prefixo e chave) e o módulo de validação dela; sem parâmetros = móvel de MDF de sempre.
// Cada móvel em montagem tem um `vinculo` que anda com ele no histórico e no rascunho; a ligação com a entrada da
// biblioteca fica aqui, por vínculo: assim o Desfazer nunca faz "Atualizar" cair no móvel errado.
// Textos na tela só por textContent. Regras: docs/regras/montador-movel.md
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = noNode ? fabrica(require('../calculo/movel.js'), require('../calculo/movel_salvo.js')) : fabrica(raiz.Movel, raiz.MovelSalvo);
  if (noNode) module.exports = lib;
  else raiz.MontadorSalvos = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Salvo) {
  'use strict';

  const CHAVES = { mdf: 'montador_movel_biblioteca', estrutura: 'montador_estrutura_biblioteca' };
  const CHAVE = CHAVES.mdf;
  const OUTRO_TIPO = 'Este móvel é de outro tipo.';
  // módulo padrão: MovelSalvo; `chave` = nome do desenho validado no resultado de validar; restaurar(dados) = desenho ou null
  const MODULO_MDF = { validar: Salvo.validarMovel, chave: 'movel', texto: Salvo.texto, textoMedidas: Salvo.textoMedidas,
    validarNome: Salvo.validarNome, filtrar: Salvo.filtrar, LIMITES: Salvo.LIMITES,
    restaurar: d => { const l = Movel.restaurar(Movel.serializar(d)); return l ? l.movel : null; } };
  const SEM_SERVIDOR = 'Não foi possível falar com o servidor. Confira a conexão e tente de novo.';
  const novoVinculo = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const dataBr = t => /^(\d{4})-(\d{2})-(\d{2})/.test(String(t)) ? String(t).slice(0, 10).split('-').reverse().join('/') : '';
  const origemValida = o => !!o && Number.isInteger(o.id) && Number.isInteger(o.versao) && typeof o.nome === 'string' && typeof o.dados === 'string';

  // deps.api.enviar(metodo, caminho, corpo) -> { status, json }; deps.movel() = móvel em montagem ou null;
  // deps.carregar(movel) -> string = põe o móvel na tela como um passo do Desfazer; devolve o aviso do ajuste ao
  // contorno das peças ('' quando nada mudou)
  function ligar({ doc, armazem, deps, prefixo = 'mv', tipo = 'mdf', modulo = MODULO_MDF }) {
    const no = id => doc.getElementById(id);
    const Salvo = modulo; // daqui em diante, o módulo da instância (MovelSalvo ou EstruturaSalva)
    const chave = CHAVES[tipo] || `montador_${tipo}_biblioteca`;
    const mdf = tipo === 'mdf';
    const caminhoLista = todos => mdf ? (todos ? '/moveis?todos=1' : '/moveis') : `/moveis?tipo=${encodeURIComponent(tipo)}${todos ? '&todos=1' : ''}`;
    const fundo = no(`${prefixo}-salvos`);
    const origens = new Map(); // vinculo -> { id, versao, nome, podeAlterar, dados }
    let geracao = 0, ocupado = false;
    try {
      const g = JSON.parse(armazem.getItem(chave));
      if (g && typeof g.vinculo === 'string' && origemValida(g.origem)) origens.set(g.vinculo, g.origem);
    } catch (_) { /* sem ligação guardada */ }

    const origemDe = m => (m && origens.get(m.vinculo)) || null;
    function persistir() {
      const m = deps.movel();
      if (!m) return;
      const origem = origemDe(m);
      try { armazem.setItem(chave, JSON.stringify(origem ? { vinculo: m.vinculo, origem } : null)); } catch (_) { /* sem armazenamento */ }
    }
    const naoSalvo = m => { const o = origemDe(m); return !!m && (!o || o.dados !== Salvo.texto(m)); };

    async function chamar(metodo, caminho, corpo) {
      try {
        const r = await deps.api.enviar(metodo, caminho, corpo);
        return { ok: r.status >= 200 && r.status < 300, status: r.status, json: r.json || {} };
      } catch (_) { return { ok: false, status: 0, json: {} }; }
    }
    const erroDe = (r, padrao) => r.status === 0 ? SEM_SERVIDOR : r.json.error || padrao;

    // ---------- janela ----------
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
    function campo(alvo, rotulo, tipo, valor) {
      const l = alvo.appendChild(elem('label', tipo === 'checkbox' ? 'mv-campo mvs-marca' : 'mv-campo'));
      l.appendChild(elem('span', '', rotulo));
      const i = l.appendChild(elem('input'));
      i.type = tipo;
      if (tipo === 'checkbox') i.checked = !!valor; else i.value = valor || '';
      i.setAttribute('aria-label', rotulo);
      return i;
    }
    const focar = n => { if (n && n.focus) n.focus(); };
    function fechar() {
      geracao++;
      fundo.hidden = true;
      fundo.replaceChildren();
    }
    function janela(titulo) {
      fechar();
      const caixa = fundo.appendChild(elem('div', 'mvs-caixa'));
      caixa.setAttribute('role', 'dialog');
      caixa.setAttribute('aria-modal', 'true');
      caixa.setAttribute('aria-label', titulo);
      const topo = caixa.appendChild(elem('div', 'mv-cartao-topo mvs-topo'));
      topo.appendChild(elem('span', '', titulo));
      botao(topo, '✕', fechar, 'mvs-x').setAttribute('aria-label', 'Fechar a janela');
      const corpo = caixa.appendChild(elem('div', 'mvs-corpo'));
      fundo.hidden = false;
      return { corpo, vez: geracao };
    }

    // ---------- salvar ----------
    function salvar() {
      const m = deps.movel();
      if (!m) return;
      const j = janela('Salvar na biblioteca'), lido = Salvo.validar(m), origem = origemDe(m);
      const msg = elem('p', 'mv-aviso');
      msg.setAttribute('role', 'alert');
      if (!lido.ok) { msg.textContent = lido.erros.join(' '); j.corpo.appendChild(msg); return; }
      const dados = lido[Salvo.chave], vinculo = m.vinculo, botoes = [];
      j.corpo.appendChild(elem('p', 'mv-medida', Salvo.textoMedidas(dados)));

      async function gravar(metodo, caminho, corpo, nome) {
        if (ocupado) return;
        ocupado = true;
        botoes.forEach(b => { b.disabled = true; });
        msg.textContent = 'Salvando…';
        const r = await chamar(metodo, caminho, corpo);
        ocupado = false;
        botoes.forEach(b => { b.disabled = false; });
        if (r.ok) {
          origens.set(vinculo, { id: r.json.id, versao: r.json.versao, nome, podeAlterar: true, dados: JSON.stringify(dados) });
          persistir();
          if (j.vez === geracao) fechar();
          deps.avisar(`Móvel “${nome}” salvo na biblioteca.`);
        } else if (j.vez === geracao) msg.textContent = erroDe(r, 'Não foi possível salvar o móvel.');
        else deps.avisar(erroDe(r, 'Não foi possível salvar o móvel.'));
      }

      if (origem && origem.podeAlterar) {
        j.corpo.appendChild(elem('p', 'mv-dica', `Este móvel veio da biblioteca como “${origem.nome}”.`));
        botoes.push(botao(j.corpo, `Atualizar “${origem.nome}”`, () => gravar('PUT', `/moveis/${origem.id}`, { versao: origem.versao, movel: dados }, origem.nome), 'btn-mini mvs-principal'));
      } else if (origem) j.corpo.appendChild(elem('p', 'mv-dica', `“${origem.nome}” foi salvo por outra pessoa: salve o seu como novo.`));
      const nome = campo(j.corpo, 'Nome do móvel', 'text', '');
      nome.maxLength = Salvo.LIMITES.nome;
      const novo = () => {
        const v = Salvo.validarNome(nome.value);
        if (!v.ok) { msg.textContent = v.erro; return focar(nome); }
        gravar('POST', '/moveis', mdf ? { nome: v.nome, movel: dados } : { nome: v.nome, tipo, movel: dados }, v.nome);
      };
      nome.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); novo(); } });
      j.corpo.appendChild(msg);
      const acoes = j.corpo.appendChild(elem('div', 'mv-acoes'));
      botao(acoes, 'Cancelar', fechar);
      botoes.push(botao(acoes, origem ? 'Salvar como novo' : 'Salvar', novo, origem && origem.podeAlterar ? 'btn-mini' : 'btn-mini mvs-principal'));
      focar(nome);
    }

    // ---------- biblioteca ----------
    function abrir() {
      const j = janela('Biblioteca de móveis');
      let lista = null, pedido = 0, renomeando = null, nomeNovo = '';
      const busca = campo(j.corpo, 'Buscar por nome', 'search', '');
      const desativados = campo(j.corpo, 'Mostrar desativados', 'checkbox', false);
      const msg = j.corpo.appendChild(elem('p', 'mv-aviso'));
      msg.setAttribute('role', 'alert');
      const area = j.corpo.appendChild(elem('div', 'mvs-lista'));
      const viva = () => j.vez === geracao;
      busca.addEventListener('input', desenhar);
      desativados.addEventListener('change', () => carregar());

      async function carregar() {
        const meu = ++pedido;
        lista = null; renomeando = null; msg.textContent = '';
        area.replaceChildren(elem('p', 'mv-dica', 'Carregando…'));
        const r = await chamar('GET', caminhoLista(desativados.checked));
        if (!viva() || meu !== pedido) return;
        if (!r.ok || !Array.isArray(r.json.moveis)) {
          area.replaceChildren(elem('p', 'mv-aviso', 'Não foi possível carregar a biblioteca. O móvel em montagem continua aqui.'));
          botao(area, 'Tentar de novo', carregar);
          return;
        }
        lista = r.json.moveis;
        desenhar();
      }

      function desenhar() {
        if (!lista) return;
        area.replaceChildren();
        const visiveis = Salvo.filtrar(lista, busca.value);
        if (!visiveis.length) area.appendChild(elem('p', 'mv-dica', lista.length ? 'Nenhum móvel com esse nome.' : 'Nenhum móvel salvo ainda.'));
        for (const k of visiveis) linha(k);
      }

      function linha(k) {
        const div = area.appendChild(elem('div', 'mvs-item' + (k.ativo ? '' : ' mvs-inativo')));
        const info = div.appendChild(elem('div', 'mvs-info'));
        info.appendChild(elem('strong', '', k.nome + (k.ativo ? '' : ' (desativado)')));
        info.appendChild(elem('span', '', Salvo.textoMedidas(k)));
        info.appendChild(elem('span', 'mv-dica', `Salvo por ${k.autor} em ${dataBr(k.criadoEm)}`));
        const acoes = div.appendChild(elem('div', 'mvs-acoes'));
        if (renomeando === k.id) {
          const nome = campo(info, 'Novo nome', 'text', nomeNovo);
          nome.maxLength = Salvo.LIMITES.nome;
          nome.addEventListener('input', () => { nomeNovo = nome.value; });
          const gravar = () => renomear(k, nome.value);
          nome.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); gravar(); } });
          botao(acoes, 'Salvar nome', gravar, 'btn-mini mvs-principal');
          botao(acoes, 'Cancelar', () => { renomeando = null; msg.textContent = ''; desenhar(); });
          focar(nome);
          return;
        }
        if (k.ativo) botao(acoes, 'Abrir', () => carregarMovel(k), 'btn-mini mvs-principal');
        if (!k.podeAlterar) return;
        botao(acoes, 'Renomear', () => { renomeando = k.id; nomeNovo = k.nome; msg.textContent = ''; desenhar(); });
        botao(acoes, k.ativo ? 'Desativar' : 'Reativar', () => {
          if (k.ativo && !deps.confirmar(`Desativar “${k.nome}”? Ele sai da lista e pode ser reativado depois.`)) return;
          alterar(k, 'ativo', { ativo: !k.ativo });
        }, k.ativo ? 'btn-mini mv-perigo' : 'btn-mini');
      }

      // a ligação do móvel em montagem acompanha o nome e a versão, só se ela estava em dia
      function acompanhar(k, versao, nome) {
        for (const o of origens.values()) {
          if (o.id !== k.id) continue;
          if (nome) o.nome = nome;
          if (o.versao === k.versao) o.versao = versao;
        }
        persistir();
      }
      async function alterar(k, caminho, corpo, nome) {
        if (ocupado) return;
        ocupado = true;
        msg.textContent = '';
        const r = await chamar('POST', `/moveis/${k.id}/${caminho}`, corpo);
        ocupado = false;
        if (r.ok) acompanhar(k, r.json.versao, nome);
        if (!viva()) return;
        // nome repetido: a linha continua em edição; nos demais casos a lista é lida de novo
        if (!r.ok && r.json.erro !== 'alterado') { msg.textContent = erroDe(r, 'Não foi possível alterar o móvel.'); return; }
        await carregar();
        if (!r.ok && viva()) msg.textContent = erroDe(r, 'Não foi possível alterar o móvel.');
      }
      function renomear(k, valor) {
        const v = Salvo.validarNome(valor);
        if (!v.ok) { msg.textContent = v.erro; return; }
        if (v.nome === k.nome) { renomeando = null; return desenhar(); }
        alterar(k, 'renomear', { nome: v.nome, versao: k.versao }, v.nome);
      }

      async function carregarMovel(k) {
        if (ocupado) return;
        ocupado = true;
        msg.textContent = 'Abrindo…';
        const r = await chamar('GET', `/moveis/${k.id}`);
        ocupado = false;
        if (!viva()) return; // a janela foi fechada enquanto o móvel vinha
        const s = r.ok && r.json.movel;
        // móvel salvo antes da coluna tipo vem sem ela: vale o da instância
        if (s && s.tipo !== undefined && s.tipo !== null && s.tipo !== tipo) { msg.textContent = OUTRO_TIPO; return; }
        const lido = s ? Salvo.restaurar(s.dados) : null;
        if (!lido) { msg.textContent = r.ok ? 'Este móvel não pôde ser lido.' : erroDe(r, 'Não foi possível abrir o móvel.'); return; }
        msg.textContent = '';
        const atual = deps.movel();
        if (naoSalvo(atual) && !deps.confirmar(`O móvel em montagem tem mudanças que não estão na biblioteca. Abrir “${s.nome}” assim mesmo? (Desfazer volta.)`)) return;
        const movel = { ...lido, vinculo: novoVinculo() };
        origens.set(movel.vinculo, { id: s.id, versao: s.versao, nome: s.nome, podeAlterar: s.podeAlterar === true, dados: Salvo.texto(movel) });
        fechar();
        // a origem fica com o texto de antes do ajuste: móvel ajustado = mudança não salva
        const extra = deps.carregar(movel);
        deps.avisar(`Cópia de “${s.nome}” aberta.` + (typeof extra === 'string' && extra ? ' ' + extra : ''));
      }

      focar(busca);
      carregar();
    }

    fechar();
    return { salvar, abrir, fechar, persistir, aberto: () => !fundo.hidden };
  }

  return { ligar, novoVinculo, CHAVE, CHAVES };
});
