// ==========================================================================
// acabamentos.html — aparência de acabamentos e revestimentos (acabamentos.gerir), usada pelo 3D.
// O tom vem da tabela de cores do sistema (aqui só serve para ver a amostra); a tela não edita cores.
// Rotas: GET /aparencias/gestao, PUT /aparencias e POST /aparencias/limpar (com `versao`). Texto de fora só por textContent/value.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('../calculo/aparencia.js') : raiz.Aparencia);
  if (noNode) module.exports = lib;
  else {
    raiz.AcabamentosTela = lib;
    document.addEventListener('DOMContentLoaded', () => lib.iniciar(raiz));
  }
})(typeof self !== 'undefined' ? self : this, function (Aparencia) {
  'use strict';
  const COR_SEM_TOM = '#c3c8cd'; // cinza do 3D quando não há cor
  const NOMES = { acabamento: 'acabamentos', revestimento: 'revestimentos' };

  function filtrar(linhas, texto, soSem) {
    const palavras = Aparencia.chave(texto).split(' ').filter(Boolean);
    return linhas.filter(l => (!soSem || !l.receita) && palavras.every(p => Aparencia.chave(l.nome).includes(p)));
  }
  function camposDe(linha) {
    const r = linha.receita;
    return r ? { tipo: r.tipo, cor: r.cor, brilho: r.brilho, transparencia: r.transparencia } : { tipo: '', cor: null, brilho: null, transparencia: null };
  }
  const corpoSalvar = (lista, linha, c) => ({ lista, nome: linha.nome, tipo: c.tipo, cor: c.cor || null, brilho: c.brilho, transparencia: c.transparencia, versao: linha.versao });

  // ============ TELA (só no navegador) ============
  function iniciar(win) {
    const doc = win.document, $ = id => doc.getElementById(id);
    const C = win.EntregasComum;
    const { chamar } = C.criarApi(win);
    const toast = C.criarToast(doc, win);
    const estado = { dados: { acabamentos: [], revestimentos: [], cores: [] }, lista: 'acabamento', aberta: null, campos: null, sujo: false, ocupado: false };

    function el(tag, props = {}, filhos = []) {
      const e = doc.createElement(tag);
      if (props.classe) e.className = props.classe;
      if (props.texto != null) e.textContent = props.texto;
      if (tag === 'button') e.type = 'button';
      e.append(...filhos);
      return e;
    }
    const linhasDaAba = () => estado.dados[NOMES[estado.lista]];
    const rotuloTipo = id => (Aparencia.TIPOS.find(t => t.id === id) || {}).rotulo || id;
    const hexDaCor = nome => (estado.dados.cores.find(c => c.nome === nome) || {}).hex || null;
    function esfera(receita, hex) {
      const e = el('span', { classe: receita ? 'ac-esfera' : 'ac-esfera ac-sem' });
      if (receita) e.style.background = Aparencia.amostra(Aparencia.material(receita, hex), COR_SEM_TOM);
      return e;
    }
    const podeDescartar = () => !estado.sujo || win.confirm('Descartar as alterações que não foram salvas?');

    // ----- lista -----
    function desenharLista() {
      const comClasse = estado.lista === 'acabamento';
      const todas = linhasDaAba(), visiveis = filtrar(todas, $('ac-busca').value, $('ac-so-sem').checked);
      const semReceita = todas.filter(l => !l.receita).length;
      $('ac-contagem').textContent = `${visiveis.length} de ${todas.length} · ${semReceita} sem aparência`;
      if (!visiveis.length) { $('ac-lista').replaceChildren(el('p', { classe: 'vazio', texto: todas.length ? 'Nada encontrado com este filtro.' : 'Nenhum nome no cadastro.' })); return; }
      const cabecalho = el('tr', {}, ['Amostra', 'Nome', ...(comClasse ? ['Classe'] : []), 'Aparência'].map(t => el('th', { texto: t })));
      const corpo = visiveis.map(l => {
        const nome = el('button', { classe: 'ac-link', texto: l.nome });
        const tr = el('tr', { classe: estado.aberta && estado.aberta.nome === l.nome ? 'ac-aberta' : '' }, [
          el('td', {}, [esfera(l.receita)]), el('td', {}, [nome]), ...(comClasse ? [el('td', { texto: l.classe })] : []),
          el('td', { classe: l.receita ? '' : 'cinza', texto: l.receita ? rotuloTipo(l.receita.tipo) : 'Sem aparência' })]);
        tr.addEventListener('click', () => { if (podeDescartar()) abrir(l); });
        return tr;
      });
      $('ac-lista').replaceChildren(el('table', {}, [el('thead', {}, [cabecalho]), el('tbody', {}, corpo)]));
    }

    // ----- editor -----
    function abrir(linha) {
      estado.aberta = linha;
      estado.sujo = false;
      estado.campos = linha ? camposDe(linha) : null;
      $('ac-editor').hidden = !linha;
      $('ac-msg').textContent = '';
      if (linha) {
        $('ac-nome').textContent = linha.nome;
        $('ac-tipo').value = estado.campos.tipo;
        $('ac-ver').value = ''; // cada nome abre na própria cor
        $('ac-sem-cor').checked = !estado.campos.cor;
        $('ac-cor').value = estado.campos.cor || COR_SEM_TOM;
        $('ac-limpar').disabled = !linha.receita;
        desenharEditor();
      }
      desenharLista();
    }
    function desenharEditor() {
      const c = estado.campos, tipo = Aparencia.TIPOS.find(t => t.id === c.tipo);
      $('ac-cor').disabled = $('ac-sem-cor').checked;
      $('ac-ajustes').hidden = !tipo;
      $('ac-linha-transp').hidden = !tipo || tipo.opacidade >= 1;
      if (tipo) {
        const brilho = c.brilho === null ? Math.round((1 - tipo.rugosidade) * 100) : c.brilho;
        const transp = c.transparencia === null ? Math.round((1 - tipo.opacidade) * 100) : c.transparencia;
        $('ac-brilho').value = String(brilho);
        $('ac-brilho-valor').textContent = `${brilho}${c.brilho === null ? ' (padrão do tipo)' : ''}`;
        $('ac-transp').value = String(transp);
        $('ac-transp-valor').textContent = `${transp}${c.transparencia === null ? ' (padrão do tipo)' : ''}`;
      }
      const grande = $('ac-amostra');
      grande.classList.toggle('ac-sem', !tipo);
      grande.style.background = tipo ? Aparencia.amostra(Aparencia.material(c, hexDaCor($('ac-ver').value)), COR_SEM_TOM) : '';
      $('ac-salvar').disabled = !tipo;
    }
    function mudar(campos) {
      Object.assign(estado.campos, campos);
      estado.sujo = true;
      desenharEditor();
    }

    // ----- servidor -----
    function coresParaVer() {
      const opcao = (valor, texto) => { const o = el('option', { texto }); o.value = valor; return o; };
      $('ac-ver').replaceChildren(opcao('', 'A cor própria (ou cinza)'), ...estado.dados.cores.filter(c => c.listavel).map(c => opcao(c.nome, c.nome)));
    }
    async function carregar() {
      try {
        estado.dados = await chamar('/aparencias/gestao');
        coresParaVer();
        const nome = estado.aberta && estado.aberta.nome;
        abrir(linhasDaAba().find(l => l.nome === nome) || null);
      } catch (err) {
        const texto = err.status === 404 ? 'O servidor ainda não tem o cadastro de aparências. Atualize o servidor no Render.' : 'Não foi possível carregar o cadastro.';
        $('ac-lista').replaceChildren(el('p', { classe: 'vazio', texto }));
        toast(err.message, 'erro');
      }
    }
    // um envio por vez; no conflito, recarrega sem gravar por cima
    async function enviar(caminho, metodo, corpo, feito) {
      if (estado.ocupado) return;
      estado.ocupado = true;
      try {
        await chamar(caminho, { metodo, corpo });
        estado.sujo = false;
        toast(feito, 'ok');
        await carregar();
      } catch (err) {
        if (err.dados && err.dados.erro === 'alterado') { await carregar(); $('ac-msg').textContent = err.message; }
        else $('ac-msg').textContent = err.message;
      } finally { estado.ocupado = false; }
    }

    // ----- eventos -----
    ['acabamento', 'revestimento'].forEach(qual => $(`ac-aba-${qual}`).addEventListener('click', () => {
      if (qual === estado.lista || !podeDescartar()) return;
      estado.lista = qual;
      ['acabamento', 'revestimento'].forEach(q => { const b = $(`ac-aba-${q}`); b.classList.toggle('ativa', q === qual); b.setAttribute('aria-selected', String(q === qual)); });
      $('ac-busca').value = '';
      abrir(null);
    }));
    $('ac-tipo').replaceChildren(...[['', 'Escolha a superfície'], ...Aparencia.TIPOS.map(t => [t.id, t.rotulo])].map(([v, texto]) => { const o = el('option', { texto }); o.value = v; return o; }));
    $('ac-busca').addEventListener('input', desenharLista);
    $('ac-so-sem').addEventListener('change', desenharLista);
    // trocar a superfície volta o brilho e a transparência ao padrão dela
    $('ac-tipo').addEventListener('change', () => mudar({ tipo: $('ac-tipo').value, brilho: null, transparencia: null }));
    // mexer na cor própria volta a amostra para ela
    const corPropria = cor => { $('ac-ver').value = ''; mudar({ cor }); };
    $('ac-sem-cor').addEventListener('change', () => corPropria($('ac-sem-cor').checked ? null : $('ac-cor').value));
    $('ac-cor').addEventListener('input', () => corPropria($('ac-cor').value));
    $('ac-brilho').addEventListener('input', () => mudar({ brilho: Number($('ac-brilho').value) }));
    $('ac-transp').addEventListener('input', () => mudar({ transparencia: Number($('ac-transp').value) }));
    $('ac-padrao').addEventListener('click', () => mudar({ brilho: null, transparencia: null }));
    $('ac-ver').addEventListener('change', desenharEditor);
    $('ac-salvar').addEventListener('click', () => enviar('/aparencias', 'PUT', corpoSalvar(estado.lista, estado.aberta, estado.campos), 'Aparência salva.'));
    $('ac-limpar').addEventListener('click', () => {
      if (!win.confirm(`Limpar a aparência de "${estado.aberta.nome}"? O 3D volta a mostrar como antes.`)) return;
      enviar('/aparencias/limpar', 'POST', { lista: estado.lista, nome: estado.aberta.nome, versao: estado.aberta.versao }, 'Aparência removida.');
    });
    win.addEventListener('beforeunload', ev => { if (estado.sujo) { ev.preventDefault(); ev.returnValue = ''; } });
    carregar();
  }

  return { filtrar, camposDe, corpoSalvar, iniciar };
});
