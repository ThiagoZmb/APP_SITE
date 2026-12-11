(function () {
  'use strict';

  async function abrir(numero, cfg) {
    const url = `${cfg.apiBase}/pedidos/${encodeURIComponent(numero)}/folha-serralheria`;
    async function consultar(opcoes = {}) {
      const resposta = await fetch(url, { ...opcoes, headers: { ...opcoes.headers, Authorization: 'Bearer ' + cfg.token() } });
      if (resposta.status === 401) {
        localStorage.removeItem('auth');
        location.href = cfg.loginUrl;
      }
      if (!resposta.ok) {
        const dados = await resposta.json().catch(() => ({}));
        throw new Error(dados.error || 'Não foi possível acessar a folha de serralheria.');
      }
      return resposta;
    }

    const criar = (tag, texto) => {
      const elemento = document.createElement(tag);
      if (texto) elemento.textContent = texto;
      return elemento;
    };
    const janela = criar('dialog');
    janela.className = 'folha-serralheria';
    janela.setAttribute('aria-label', 'Folha de serralheria');
    const titulo = criar('h2', 'Folha de serralheria');
    const status = criar('p', 'Carregando pedido…');
    status.setAttribute('role', 'status');
    const fechar = criar('button', 'Fechar');
    fechar.type = 'button';
    fechar.addEventListener('click', () => janela.close());
    janela.append(titulo, status, fechar);
    janela.addEventListener('close', () => janela.remove(), { once: true });
    document.body.append(janela);
    janela.showModal();

    try {
      const dados = await (await consultar()).json();
      if (!janela.open) return;
      const form = criar('form');
      const campo = (nome, tipo, maximo) => {
        const label = criar('label', nome);
        const entrada = criar(tipo === 'textarea' ? 'textarea' : 'input');
        if (tipo !== 'textarea') entrada.type = tipo;
        if (maximo) entrada.maxLength = maximo;
        label.append(entrada);
        form.append(label);
        return entrada;
      };
      const data = campo('Data', 'date');
      data.value = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
      const material = campo('Material', 'text', 180);
      const adicionar = criar('button', 'Adicionar material');
      adicionar.type = 'button';
      const lista = criar('ul');
      lista.setAttribute('aria-label', 'Materiais incluídos');
      form.append(adicionar, lista);
      const cor = campo('Cor do material', 'text', 180);
      const qtd = campo('Quantidade de peças', 'text', 8);
      qtd.pattern = '[0-9]*';
      qtd.inputMode = 'numeric';
      const medicao = campo('Medição', 'textarea', 500);
      medicao.rows = 2;
      medicao.value = dados.medicao;
      const esmalte = campo('Enviar esmalte', 'checkbox');
      const tapaFuro = campo('Enviar tapa furo', 'checkbox');
      const obs = campo('Observações', 'textarea', 3000);
      obs.rows = 3;

      for (const [entrada, opcoes, id] of [[material, dados.materiais, 'serralheria-materiais'], [cor, dados.cores, 'serralheria-cores']]) {
        const sugestoes = criar('datalist');
        sugestoes.id = id;
        for (const valor of opcoes) {
          const item = criar('option');
          item.value = valor;
          sugestoes.append(item);
        }
        entrada.setAttribute('list', id);
        form.append(sugestoes);
      }

      const materiais = new Set();
      function incluirMaterial() {
        const nome = material.value.trim();
        if (!nome) return;
        if (materiais.has(nome) || materiais.size >= 40) {
          status.textContent = materiais.has(nome) ? 'Este material já foi incluído.' : 'A folha aceita até 40 materiais.';
          return;
        }
        materiais.add(nome);
        const linha = criar('li');
        const remover = criar('button', 'Remover');
        remover.type = 'button';
        remover.setAttribute('aria-label', 'Remover ' + nome);
        remover.addEventListener('click', () => { materiais.delete(nome); linha.remove(); material.focus(); });
        linha.append(criar('span', nome), remover);
        lista.append(linha);
        material.value = '';
        status.textContent = '';
        material.focus();
      }
      adicionar.addEventListener('click', incluirMaterial);
      material.addEventListener('keydown', evento => {
        if (evento.key === 'Enter' && !evento.isComposing) { evento.preventDefault(); incluirMaterial(); }
      });

      const acoes = criar('div');
      acoes.className = 'folha-serralheria-acoes';
      const visualizar = criar('button', 'Abrir PDF');
      visualizar.type = 'submit';
      const imprimir = criar('button', 'Imprimir');
      imprimir.type = 'submit';
      acoes.append(fechar, visualizar, imprimir);
      form.append(acoes);
      status.textContent = '';
      janela.append(criar('p', `Pedido nº ${dados.numero} · ${dados.cliente}`), status, form);
      data.focus();

      form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (visualizar.disabled) return;
        if (material.value.trim()) {
          status.textContent = 'Adicione o material digitado à lista ou limpe o campo.';
          material.focus();
          return;
        }
        const vaiImprimir = evento.submitter === imprimir;
        const aba = vaiImprimir ? null : window.open('', '_blank');
        if (!vaiImprimir && !aba) {
          status.textContent = 'Permita pop-ups nesta página para abrir o PDF.';
          return;
        }
        if (aba) aba.opener = null;
        visualizar.disabled = imprimir.disabled = true;
        status.textContent = 'Gerando PDF…';
        try {
          const resposta = await consultar({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: data.value, materiais: [...materiais], cor: cor.value, qtd: qtd.value,
              medicao: medicao.value, esmalte: esmalte.checked, tapaFuro: tapaFuro.checked, obs: obs.value })
          });
          const pdf = await resposta.blob();
          if (!janela.open) { aba?.close(); return; }
          if (pdf.type !== 'application/pdf') throw new Error('O servidor não devolveu um PDF.');
          if (vaiImprimir) {
            const resultado = await window.ImpressaoPdf.imprimirBlob(pdf);
            if (!resultado.ok) throw new Error(resultado.erro);
          } else {
            const link = URL.createObjectURL(pdf);
            aba.location.replace(link);
            setTimeout(() => URL.revokeObjectURL(link), 5 * 60 * 1000);
          }
          status.textContent = '';
        } catch (erro) {
          aba?.close();
          status.textContent = erro.message;
        } finally {
          visualizar.disabled = imprimir.disabled = false;
        }
      });
    } catch (erro) {
      status.textContent = erro.message;
    }
  }

  window.FolhaSerralheria = { abrir };
})();
