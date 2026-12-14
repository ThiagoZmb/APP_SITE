(function (raiz) {
  'use strict';

  function iniciar(win, chamar, pode) {
    const doc = win.document;
    const $ = id => doc.getElementById(id);
    const secao = $('documentos');
    const lista = $('documentos-lista');
    const status = $('documentos-status');
    const dialogo = $('documento-ampliado');
    const imagemGrande = $('documento-imagem');
    const arquivo = $('documentos-arquivo');
    const camera = $('documentos-camera');
    const tentar = $('documentos-tentar');
    const botoes = [$('documentos-escolher'), $('documentos-fotografar'), tentar];
    const urls = new Set();
    let atual = null;
    let sessaoEscolha;

    function limparLista() {
      dialogo.close();
      imagemGrande.removeAttribute('src');
      lista.replaceChildren();
      for (const url of urls) win.URL.revokeObjectURL(url);
      urls.clear();
    }

    function botao(texto, acao, classe = 'btn-secondary') {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-mini ' + classe;
      b.textContent = texto;
      b.addEventListener('click', acao);
      return b;
    }

    async function listar(sessao) {
      if (!pode('funcionarios.documentos')) return;
      const revisao = ++sessao.revisao;
      const vigente = () => atual === sessao && sessao.revisao === revisao;
      limparLista();
      lista.textContent = 'Carregando documentos…';
      try {
        const { documentos } = await chamar(sessao.base);
        if (!vigente()) return;
        lista.textContent = documentos.length ? '' : 'Nenhuma foto cadastrada.';
        for (const f of documentos) {
          const caminho = sessao.base + '/' + encodeURIComponent(f.id);
          const item = doc.createElement('article');
          const img = doc.createElement('img');
          img.alt = '';
          img.hidden = true;
          const titulo = doc.createElement('strong');
          titulo.textContent = f.tipo;
          const detalhes = doc.createElement('p');
          detalhes.textContent = [f.data_documento && 'Documento de ' + String(f.data_documento).slice(0, 10).split('-').reverse().join('/'),
            'Enviado em ' + raiz.EntregasComum.dataHoraBR(f.criado_em), f.criado_por, f.descricao].filter(Boolean).join(' · ');
          const acoes = doc.createElement('div');
          acoes.className = 'documento-acoes';
          const ampliar = botao('Ampliar', () => {
            imagemGrande.src = img.src;
            imagemGrande.alt = f.tipo;
            $('documento-titulo').textContent = f.tipo;
            dialogo.showModal();
          });
          ampliar.disabled = true;
          acoes.append(ampliar);
          if (pode('funcionarios.documentos_editar')) {
            const remover = botao('Remover', async () => {
              if (!win.confirm('Remover esta foto da lista de documentos?')) return;
              remover.disabled = true;
              try {
                await chamar(caminho, { metodo: 'DELETE' });
                if (atual === sessao) {
                  status.textContent = 'Foto removida.';
                  await listar(sessao);
                }
              } catch (err) {
                if (atual === sessao) status.textContent = err.message;
              } finally {
                remover.disabled = false;
              }
            }, 'btn-perigo');
            remover.dataset.perm = 'funcionarios.ver funcionarios.documentos_editar';
            acoes.append(remover);
          }
          item.append(img, titulo, detalhes, acoes);
          lista.append(item);
          chamar(caminho, { blob: true }).then(blob => {
            if (!vigente()) return;
            const url = win.URL.createObjectURL(blob);
            urls.add(url);
            img.src = url;
            img.hidden = false;
            ampliar.disabled = false;
          }).catch(() => {
            if (vigente()) detalhes.append(' · Foto indisponível.');
          });
        }
      } catch (err) {
        if (vigente()) lista.textContent = err.message;
      }
    }

    function selecionar(codigo) {
      atual = null;
      sessaoEscolha = null;
      limparLista();
      secao.hidden = !codigo || !pode('funcionarios.ver') ||
        !(pode('funcionarios.documentos') || pode('funcionarios.documentos_editar'));
      arquivo.value = camera.value = $('documentos-descricao').value = $('documentos-data').value = '';
      $('documentos-tipo').selectedIndex = 0;
      status.textContent = '';
      tentar.hidden = true;
      for (const b of botoes) b.disabled = false;
      if (secao.hidden) return;
      atual = { base: '/funcionarios/' + encodeURIComponent(codigo) + '/documentos', revisao: 0, pendentes: [], enviando: false };
      listar(atual);
    }

    async function enviar(sessao) {
      if (!sessao || sessao.enviando || !sessao.pendentes.length) return;
      sessao.enviando = true;
      for (const b of botoes) b.disabled = true;
      const falhas = [];
      let enviadas = 0;
      let erro = '';
      for (const job of sessao.pendentes) {
        if (atual !== sessao) return;
        status.textContent = 'Enviando fotos…';
        try {
          job.blob ??= await raiz.EntregasComum.reduzirImagem(win, job.arquivo);
          if (atual !== sessao) return;
          await chamar(sessao.base, {
            metodo: 'PUT', binario: job.blob, mime: 'image/jpeg',
            cabecalhos: { 'X-Documento': encodeURIComponent(JSON.stringify(job.meta)) }
          });
          enviadas++;
        } catch (err) {
          erro = err.message;
          falhas.push(job);
        }
      }
      if (atual !== sessao) return;
      sessao.pendentes = falhas;
      sessao.enviando = false;
      for (const b of botoes) b.disabled = false;
      tentar.hidden = !falhas.length;
      status.textContent = enviadas + (enviadas === 1 ? ' foto enviada.' : ' fotos enviadas.');
      if (falhas.length) status.textContent += ' Falhas: ' + falhas.length + '. ' + erro;
      if (enviadas) listar(sessao);
    }

    function abrirSeletor(input) {
      sessaoEscolha = atual;
      input.value = '';
      input.click();
    }
    function aoEscolher(ev) {
      if (!atual || atual !== sessaoEscolha || atual.enviando || !ev.target.files.length) return;
      const tipo = $('documentos-tipo').value;
      const descricao = $('documentos-descricao').value;
      const data = $('documentos-data').value;
      atual.pendentes = Array.from(ev.target.files, arquivo => ({
        arquivo, meta: { tipo, descricao, data, chave: raiz.CameraCaptura.novaChave(win) }
      }));
      ev.target.value = '';
      enviar(atual);
    }
    $('documentos-escolher').addEventListener('click', () => abrirSeletor(arquivo));
    $('documentos-fotografar').addEventListener('click', () => abrirSeletor(camera));
    arquivo.addEventListener('change', aoEscolher);
    camera.addEventListener('change', aoEscolher);
    tentar.addEventListener('click', () => enviar(atual));
    $('documento-fechar').addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('close', () => {
      if (!dialogo.open) imagemGrande.removeAttribute('src');
    });
    return { selecionar };
  }

  raiz.FuncionarioDocumentos = { iniciar };
})(window);
