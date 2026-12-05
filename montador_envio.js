// ==========================================================================
// Montador de móveis: lista das frentes calculadas e envio ao formulário do orçamento. Não calcula preço nem
// grava nada: "Usar" preenche o formulário (deps.aplicar) e a pessoa adiciona pelo botão de sempre.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MontadorEnvio = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // escolhas repetidas no grupo seguinte (nunca valor, furos nem posição do puxador)
  const MEMORIA = ['perfil', 'acabamento', 'cor', 'puxador', 'acabPux', 'corPux', 'tamanhoPux', 'todaExt', 'revestimento', 'corRevest', 'divisor'];
  const MUDOU = 'O móvel mudou: itens já adicionados ao orçamento não se atualizam sozinhos.';

  function ligar({ doc, deps }) {
    let grupos = [], comErro = 0, emUso = null, memoria = null, mudou = false, falha = '', ocupado = false;
    const marcados = new Map(); // chave -> qtd adicionada

    const linha = g => `${g.qtd} × ${g.frente} · Altura ${g.altura} × Largura ${g.largura}` +
      (g.par ? ' · par' : g.dobradica ? ` · dobradiça ${g.dobradica}` : '');

    function criar(tag, classe, texto) {
      const n = doc.createElement(tag);
      if (classe) n.className = classe;
      if (texto) n.textContent = texto;
      return n;
    }

    async function usar(g) {
      if (ocupado) return;
      ocupado = true; falha = ''; emUso = g;
      try { await deps.aplicar(g, memoria); }
      catch (e) { emUso = null; falha = `Não foi possível levar ao orçamento: ${e.message}`; desenhar(); }
      finally { ocupado = false; }
    }

    function desenhar() {
      const alvo = doc.getElementById('mv-pendentes');
      if (!alvo) return;
      alvo.replaceChildren();
      const aviso = texto => alvo.appendChild(criar('p', 'mv-aviso', texto));
      if (mudou) aviso(MUDOU);
      if (comErro) aviso(`${comErro} frente(s) com erro não vão ao orçamento.`);
      if (falha) aviso(falha);
      if (!grupos.length) alvo.appendChild(criar('p', 'mv-vazio', 'Nenhuma frente no móvel ainda.'));
      for (const g of grupos) {
        const div = alvo.appendChild(criar('div', 'mv-pendente'));
        div.appendChild(criar('span', '', linha(g)));
        (g.avisos || []).forEach(a => div.appendChild(criar('span', 'mv-aviso', a)));
        if (marcados.has(g.chave)) div.appendChild(criar('span', 'mv-feito', 'Adicionado ✓'));
        else {
          const b = div.appendChild(criar('button', 'btn-mini', 'Usar'));
          b.type = 'button';
          b.addEventListener('click', () => usar(g));
        }
      }
    }

    function definir(novos, qtdComErro = 0) {
      grupos = novos; comErro = qtdComErro;
      for (const [chave, qtd] of marcados) {
        if (!grupos.some(g => g.chave === chave && g.qtd === qtd)) { marcados.delete(chave); mudou = true; }
      }
      if (emUso && !grupos.some(g => g.chave === emUso.chave && g.qtd === emUso.qtd)) emUso = null;
      desenhar();
    }

    function itemAdicionado(item) {
      if (!emUso || !item || item.frente !== emUso.frente || Number(item.altura) !== emUso.altura ||
        Number(item.largura) !== emUso.largura || Number(item.qtd) !== emUso.qtd) return;
      const d = item.detalhes || {};
      memoria = { detalhes: Object.fromEntries(MEMORIA.map(c => [c, d[c] ?? ''])) };
      marcados.set(emUso.chave, emUso.qtd);
      emUso = null; falha = '';
      desenhar();
    }

    const feitos = () => [...marcados].map(([chave, qtd]) => ({ chave, qtd }));
    function restaurarFeitos(lista) {
      marcados.clear(); mudou = false; emUso = null; falha = '';
      for (const f of lista || []) if (f && typeof f.chave === 'string' && Number.isInteger(f.qtd)) marcados.set(f.chave, f.qtd);
      desenhar();
    }

    return { definir, itemAdicionado, feitos, restaurarFeitos };
  }

  return { ligar, MEMORIA };
});
