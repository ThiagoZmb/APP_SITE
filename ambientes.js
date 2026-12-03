// ==========================================================================
// ambientes.html — ambientes importados do 3D (ambientes.gerir). Importar arquivo ou colar o texto, editar um salvo, conferir com a
// mesma validação do servidor, pré-visualizar com uma porta de teste e salvar. Nada é apagado: só ativar e inativar.
// Rotas: GET /ambientes?todos=1, GET /ambientes/:id, POST /ambientes, PUT /ambientes/:id (com `versao`),
// POST /ambientes/:id/renomear e /ambientes/:id/ativo. Todo texto de fora entra por textContent/value.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else {
    raiz.AmbientesTela = lib;
    document.addEventListener('DOMContentLoaded', () => lib.iniciar(raiz));
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ROTULO_TIPO = { armario: 'armário', divisoria: 'divisória', vao: 'vão' };

  // o texto colado pode vir com ```json e frases em volta: fica do primeiro "{" ao último "}"
  function extrairJson(texto) {
    const t = String(texto == null ? '' : texto).replace(/^﻿/, '').trim();
    const bloco = Array.from(t.matchAll(/```[a-z]*[ \t]*\r?\n([\s\S]*?)```/gi), m => m[1].trim()).find(b => b.startsWith('{'));
    const base = bloco || t;
    const de = base.indexOf('{'), ate = base.lastIndexOf('}');
    return de >= 0 && ate > de ? base.slice(de, ate + 1) : base;
  }

  // porta de exemplo da pré-visualização, no formato da fotografia do formulário de orçamentos
  function portaDeTeste(tipo) {
    const armario = tipo === 'armario';
    const n = armario ? 2 : 3, altura = armario ? 2100 : 2200, largura = armario ? 500 : 700;
    const folhas = Array.from({ length: n }, () => ({ largura, posicoes: [], puxadorTotal: false, ladoFuro: '' }));
    return {
      frente: armario ? 'Porta de giro' : 'Porta de Correr', qtd: n, pares: armario,
      geo: { correr: !armario, altura, largura, folhas, gap: 0, sobraVao: 0, divH: 0, divV: 0,
        puxador: { tem: false, tipo: 'sobreposto', tamanho: 0 }, furos: { lista: [], referenciaInvertida: false }, trilhoSup: null, trilhoInf: null },
      lados: armario ? ['Esquerda', 'Direita'] : Array(n).fill('Esquerda'),
      vao: { altura, largura: armario ? largura * 2 + 3 : largura * n - 30 * (n - 1) },
      correr: { comSistema: false, trilhos: [], sistema: '', acessorios: [] },
      revestimento: '', corRevestimento: ''
    };
  }

  // texto de um ambiente salvo para editar: uma peça por linha, como nos arquivos de exemplo
  function textoDoAmbiente(a) {
    const BARRA_N = '\n';
    const valor = v => (Array.isArray(v) && v.length ? '[' + BARRA_N + v.map(p => '    ' + JSON.stringify(p)).join(',' + BARRA_N) + BARRA_N + '  ]' : JSON.stringify(v));
    return '{' + BARRA_N + Object.keys(a).map(k => '  ' + JSON.stringify(k) + ': ' + valor(a[k])).join(',' + BARRA_N) + BARRA_N + '}';
  }

  // ============ TELA (só no navegador) ============
  function iniciar(win) {
    const doc = win.document, $ = id => doc.getElementById(id);
    const C = win.EntregasComum, Formato = win.AmbienteFormato, Moveis = win.AmbienteMoveis;
    const { chamar } = C.criarApi(win);
    const toast = C.criarToast(doc, win);
    const estado = { lista: [], conferido: null, alvo: null, sujo: false, ocupado: false };

    function el(tag, props = {}, filhos = []) {
      const e = doc.createElement(tag);
      if (props.classe) e.className = props.classe;
      if (props.texto != null) e.textContent = props.texto;
      if (props.ao) e.addEventListener('click', props.ao);
      if (tag === 'button') e.type = 'button';
      e.append(...filhos);
      return e;
    }
    const botao = (texto, ao, classe = 'btn-mini') => el('button', { texto, ao, classe });

    // um envio por vez
    async function ocupado(fn) {
      if (estado.ocupado) return;
      estado.ocupado = true;
      try { await fn(); } catch (err) { toast(err.message, 'erro'); }
      finally { estado.ocupado = false; }
    }

    // ----- pré-visualização no mesmo 3D do orçamento -----
    function ver(id, nome, tipo, lerAmbiente) {
      win.Apresentacao3D.abrir(portaDeTeste(tipo), {
        titulo: `${nome} · porta de teste`, ambientes: [{ id, nome, tipos: [tipo] }], lerAmbiente, cenarioInicial: `amb:${id}:${tipo}`,
        aoErro: msg => toast(msg, 'erro')
      });
    }
    const botoesVer = (id, nome, tipos, lerAmbiente) => tipos.map(tipo =>
      botao(tipos.length > 1 ? `Pré-visualizar ${ROTULO_TIPO[tipo]}` : 'Pré-visualizar', () => ver(id, nome, tipo, lerAmbiente)));
    const lerDoServidor = async id => (await chamar(`/ambientes/${id}`)).ambiente.definicao;

    // ----- importar -----
    function mostrarErros(erros) {
      $('amb-erros').replaceChildren(...erros.map(t => el('li', { texto: t })));
      $('amb-erros').hidden = !erros.length;
    }
    function limparConferido() {
      estado.conferido = null;
      $('amb-conferido').hidden = true;
      $('amb-ver').replaceChildren();
      mostrarErros([]);
    }
    function conferir(texto) {
      limparConferido();
      const r = Formato.lerTexto(extrairJson(texto), Moveis.CATALOGO);
      if (!r.ok) { mostrarErros(r.erros); return; }
      const a = r.ambiente, tipos = a.encaixes.map(e => e.tipo);
      estado.conferido = a;
      $('amb-resumo').textContent = `${a.nome}: encaixe ${tipos.map(t => ROTULO_TIPO[t]).join(', ')}; ${a.estrutura.length} peças de estrutura; ${a.moveis.length} ${a.moveis.length === 1 ? 'móvel' : 'móveis'}.`;
      $('amb-ver').replaceChildren(...botoesVer(1, a.nome, tipos, async () => a));
      $('amb-salvar').textContent = !estado.alvo ? 'Salvar ambiente' : estado.alvo.editando ? 'Salvar alterações' : 'Salvar no lugar do anterior';
      $('amb-outro').hidden = true;
      $('amb-conferido').hidden = false;
    }
    function substituir(alvo) {
      estado.alvo = alvo;
      estado.sujo = false;
      const editando = !!(alvo && alvo.editando);
      $('amb-alvo').textContent = !alvo ? '' : editando
        ? `Editando "${alvo.nome}" (medidas em milímetros): altere o texto, clique em Conferir texto e salve.`
        : `Substituindo "${alvo.nome}": importe o novo arquivo ou cole o texto.`;
      $('amb-cancelar').hidden = !alvo;
      $('amb-cancelar').textContent = editando ? 'Fechar a edição' : 'Cancelar a substituição';
      $('amb-texto').value = '';
      $('amb-texto').rows = editando ? 22 : 6;
      limparConferido();
      if (alvo) $('amb-importar').scrollIntoView({ block: 'start' });
    }
    // o que foi digitado no texto não some sem a pessoa confirmar
    const podeDescartar = () => !estado.sujo || win.confirm('Descartar as alterações que não foram salvas no texto?');
    // clicar num ambiente salvo traz o texto dele (e a versão lida) para editar e salvar por cima
    function editar(a) {
      if (!podeDescartar()) return;
      ocupado(async () => {
        const { ambiente } = await chamar(`/ambientes/${a.id}`);
        substituir({ id: a.id, versao: ambiente.versao, nome: ambiente.nome, editando: true });
        $('amb-texto').value = textoDoAmbiente(ambiente.definicao);
        conferir($('amb-texto').value);
        $('amb-ajuda').open = true;
      });
    }
    async function salvar() {
      const definicao = estado.conferido, alvo = estado.alvo;
      if (!definicao) return;
      try {
        if (alvo) await chamar(`/ambientes/${alvo.id}`, { metodo: 'PUT', corpo: { definicao, versao: alvo.versao } });
        else await chamar('/ambientes', { metodo: 'POST', corpo: { definicao } });
      } catch (err) {
        const d = err.dados || {};
        if (d.erros) { mostrarErros(d.erros); return; }
        if (d.erro === 'nome_repetido' && !alvo && d.id) { // oferece gravar por cima do que já existe
          mostrarErros([`${err.message} Para trocar o existente, use o botão abaixo; para manter os dois, mude o "nome" no texto.`]);
          $('amb-outro').hidden = false;
          $('amb-outro').onclick = () => { estado.alvo = { id: d.id, versao: d.versao, nome: definicao.nome }; $('amb-outro').hidden = true; ocupado(salvar); };
          return;
        }
        if (d.erro === 'alterado') { // o texto fica na tela
          mostrarErros(['Este ambiente foi alterado depois que você o abriu. Copie o que mudou e clique em Editar de novo para carregar a versão atual.']);
          await carregar();
          return;
        }
        throw err;
      }
      substituir(null);
      toast('Ambiente salvo.', 'ok');
      await carregar();
    }

    // ----- lista -----
    function linha(a) {
      const acoes = el('td', { classe: 'amb-acoes' }, [
        botao('Editar', () => editar(a)),
        ...botoesVer(a.id, a.nome, a.tipos, lerDoServidor),
        botao('Renomear', () => pedirNome(a)),
        botao('Substituir', () => { if (podeDescartar()) substituir({ id: a.id, versao: a.versao, nome: a.nome }); }),
        botao(a.ativo ? 'Desativar' : 'Ativar', () => ocupado(async () => {
          await chamar(`/ambientes/${a.id}/ativo`, { metodo: 'POST', corpo: { ativo: !a.ativo } });
          if (estado.alvo && estado.alvo.id === a.id && estado.alvo.versao === a.versao) estado.alvo.versao++; // a mudança foi desta tela
          toast(a.ativo ? 'Ambiente desativado.' : 'Ambiente ativado.', 'ok');
          await carregar();
        }))
      ]);
      const tr = el('tr', { classe: 'amb-item' }, [el('td', { texto: a.nome }), el('td', { texto: a.tipos.map(t => ROTULO_TIPO[t] || t).join(', ') }),
        el('td', { texto: a.ativo ? 'Ativo' : 'Desativado' }), acoes]);
      tr.addEventListener('click', ev => { if (!ev.target.closest('button')) editar(a); });
      return tr;
    }
    function desenhar() {
      const lista = $('amb-lista');
      if (!estado.lista.length) { lista.replaceChildren(el('p', { classe: 'vazio', texto: 'Nenhum ambiente importado ainda.' })); return; }
      const cabecalho = el('tr', {}, ['Nome', 'Encaixes', 'Situação', ''].map(t => el('th', { texto: t })));
      lista.replaceChildren(el('table', {}, [el('thead', {}, [cabecalho]), el('tbody', {}, estado.lista.map(linha))]));
    }
    async function carregar() {
      try {
        estado.lista = (await chamar('/ambientes?todos=1')).ambientes || [];
        desenhar();
      } catch (err) {
        $('amb-lista').replaceChildren(el('p', { classe: 'vazio', texto: 'Não foi possível carregar os ambientes.' }));
        toast(err.message, 'erro');
      }
    }

    // ----- renomear -----
    let renomeando = null;
    function pedirNome(a) {
      if (estado.alvo && estado.alvo.id === a.id && !podeDescartar()) return; // renomear fecha a edição
      renomeando = a;
      $('amb-nome').value = a.nome;
      $('amb-nome-msg').textContent = '';
      $('amb-dlg').showModal();
    }
    $('amb-nome-cancelar').addEventListener('click', () => $('amb-dlg').close());
    $('amb-dlg-form').addEventListener('submit', ev => {
      ev.preventDefault();
      ocupado(async () => {
        try { await chamar(`/ambientes/${renomeando.id}/renomear`, { metodo: 'POST', corpo: { nome: $('amb-nome').value } }); }
        catch (err) { $('amb-nome-msg').textContent = err.message; return; }
        $('amb-dlg').close();
        if (estado.alvo && estado.alvo.id === renomeando.id) substituir(null);
        toast('Ambiente renomeado.', 'ok');
        await carregar();
      });
    });

    // ----- eventos -----
    $('amb-escolher').addEventListener('click', () => $('amb-arquivo').click());
    $('amb-arquivo').addEventListener('change', () => ocupado(async () => {
      const arquivo = $('amb-arquivo').files[0];
      $('amb-arquivo').value = '';
      if (!arquivo) return;
      if (arquivo.size > Formato.LIMITES.bytes * 2) { limparConferido(); mostrarErros([`O arquivo passa de ${Formato.LIMITES.bytes / 1024} KB.`]); return; }
      $('amb-texto').value = await arquivo.text();
      estado.sujo = true;
      conferir($('amb-texto').value);
    }));
    $('amb-texto').addEventListener('input', () => { estado.sujo = true; limparConferido(); }); // o que se salva é sempre o que foi conferido
    $('amb-conferir').addEventListener('click', () => conferir($('amb-texto').value));
    $('amb-salvar').addEventListener('click', () => ocupado(salvar));
    $('amb-cancelar').addEventListener('click', () => substituir(null));
    $('amb-atualizar').addEventListener('click', () => ocupado(carregar));
    carregar();
  }

  return { extrairJson, portaDeTeste, textoDoAmbiente, iniciar };
});
