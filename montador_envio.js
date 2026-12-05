// ==========================================================================
// Montador de móveis: lista das frentes calculadas e envio ao formulário do orçamento. Não calcula preço nem
// grava nada: "Usar" preenche o formulário (deps.aplicar) e a pessoa adiciona pelo botão de sempre. Depois disso, as
// outras frentes do mesmo tipo podem entrar com a mesma configuração ("Adicionar as restantes", montador_lote.js,
// pelas dependências deps.lote; sem elas, só o "Usar").
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica(typeof module === 'object' && module.exports ? require('./montador_lote.js') : raiz.MontadorLote);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.MontadorEnvio = lib;
})(typeof self !== 'undefined' ? self : this, function (Lote) {
  'use strict';

  // escolhas repetidas no grupo seguinte (nunca valor, furos nem posição do puxador)
  const MEMORIA = ['perfil', 'acabamento', 'cor', 'puxador', 'acabPux', 'corPux', 'tamanhoPux', 'todaExt', 'revestimento', 'corRevest', 'divisor'];
  const MUDOU = 'O móvel mudou: itens já adicionados ao orçamento não se atualizam sozinhos.';

  function ligar({ doc, deps }) {
    let grupos = [], comErro = 0, emUso = null, memoria = null, mudou = false, falha = '', ocupado = false;
    let rodando = false, resumo = [];
    const marcados = new Map(); // chave -> qtd adicionada
    const modelos = new Map();  // frente -> configuração do item vindo do "Usar" (só nesta tela, não vai ao rascunho)
    const temLote = !!(deps.lote && Lote);
    const confirmar = deps.confirmar || (() => false);
    const avisar = deps.avisar || (() => {});
    const depois = deps.depois || (f => setTimeout(f, 0));

    const linha = g => `${g.qtd} × ${g.frente} · Altura ${g.altura} × Largura ${g.largura}` +
      (g.par ? ' · par' : g.dobradica ? ` · dobradiça ${g.dobradica}` : '');
    const pendentes = frente => grupos.filter(g => g.frente === frente && !marcados.has(g.chave));

    function criar(tag, classe, texto) {
      const n = doc.createElement(tag);
      if (classe) n.className = classe;
      if (texto) n.textContent = texto;
      return n;
    }

    async function usar(g) {
      if (ocupado) return;
      ocupado = true; falha = ''; resumo = []; emUso = g;
      try { await deps.aplicar(g, memoria); }
      catch (e) { emUso = null; falha = `Não foi possível levar ao orçamento: ${e.message}`; desenhar(); }
      finally { ocupado = false; }
    }

    function situacao(g) {
      const atual = grupos.find(x => x.chave === g.chave);
      if (!atual || atual.qtd !== g.qtd) return 'sumiu';
      return marcados.has(g.chave) ? 'feito' : 'pendente';
    }

    async function adicionarRestantes(frente) {
      if (ocupado || !modelos.has(frente)) return null;
      const alvo = pendentes(frente);
      if (!alvo.length) return null;
      ocupado = rodando = true; falha = ''; resumo = [];
      desenhar();
      let r;
      try {
        r = await Lote.rodar({ grupos: alvo, modelo: modelos.get(frente),
          deps: { ...deps.lote, situacao, emUso: g => { emUso = g; } } });
      } catch (e) {
        r = { entraram: [], faltaram: [], abortado: `erro inesperado: ${e && e.message}` };
      } finally {
        ocupado = rodando = false; emUso = null;
      }
      resumo = Lote.linhasResumo(r);
      desenhar();
      avisar(resumo.join('\n'));
      return r;
    }

    async function perguntar(frente) {
      if (ocupado || !modelos.has(frente)) return;
      const alvo = pendentes(frente);
      if (!alvo.length) return;
      if (!confirmar(Lote.textoPergunta(modelos.get(frente), alvo))) { desenhar(); return; }
      await adicionarRestantes(frente);
    }

    function desenhar() {
      const alvo = doc.getElementById('mv-pendentes');
      if (!alvo) return;
      alvo.replaceChildren();
      const aviso = texto => alvo.appendChild(criar('p', 'mv-aviso', texto));
      if (mudou) aviso(MUDOU);
      if (comErro) aviso(`${comErro} frente(s) com erro não vão ao orçamento.`);
      if (falha) aviso(falha);
      if (rodando) aviso('Adicionando as frentes ao orçamento, uma por vez (cada uma com o próprio preço)…');
      resumo.forEach(t => aviso(t));
      if (!grupos.length) alvo.appendChild(criar('p', 'mv-vazio', 'Nenhuma frente no móvel ainda.'));
      for (const g of grupos) {
        const div = alvo.appendChild(criar('div', 'mv-pendente'));
        div.appendChild(criar('span', '', linha(g)));
        (g.avisos || []).forEach(a => div.appendChild(criar('span', 'mv-aviso', a)));
        if (marcados.has(g.chave)) div.appendChild(criar('span', 'mv-feito', 'Adicionado ✓'));
        else {
          const b = div.appendChild(criar('button', 'btn-mini', 'Usar'));
          b.type = 'button';
          b.disabled = rodando;
          b.addEventListener('click', () => usar(g));
        }
      }
      if (!temLote) return;
      for (const [frente] of modelos) {
        const resto = pendentes(frente);
        if (!resto.length) continue;
        const n = resto.reduce((s, g) => s + g.qtd, 0);
        const div = alvo.appendChild(criar('div', 'mv-pendente mv-restantes'));
        div.appendChild(criar('span', '', `${frente}: mesma configuração do item adicionado`));
        const b = div.appendChild(criar('button', 'btn-mini', `Adicionar as restantes (${n})`));
        b.type = 'button';
        b.disabled = rodando;
        b.addEventListener('click', () => adicionarRestantes(frente));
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
      const g = emUso;
      marcados.set(g.chave, g.qtd);
      emUso = null;
      if (!rodando) { // no lote a configuração e a memória continuam as do item que começou
        const d = item.detalhes || {};
        memoria = { detalhes: Object.fromEntries(MEMORIA.map(c => [c, d[c] ?? ''])) };
        falha = '';
        if (temLote) {
          modelos.set(g.frente, Lote.modeloDoItem(item));
          if (pendentes(g.frente).length) depois(() => perguntar(g.frente));
        }
      }
      desenhar();
    }

    const feitos = () => [...marcados].map(([chave, qtd]) => ({ chave, qtd }));
    function restaurarFeitos(lista) {
      marcados.clear(); modelos.clear(); mudou = false; emUso = null; falha = ''; resumo = [];
      for (const f of lista || []) if (f && typeof f.chave === 'string' && Number.isInteger(f.qtd)) marcados.set(f.chave, f.qtd);
      desenhar();
    }

    return { definir, itemAdicionado, feitos, restaurarFeitos, adicionarRestantes };
  }

  return { ligar, MEMORIA };
});
