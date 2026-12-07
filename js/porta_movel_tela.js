// ==========================================================================
// Quadro "Calcular pelo tamanho do móvel" de orcamentos.html (portas de giro e basculante). A conta é a de
// calculo/porta_movel.js; aqui só a ligação: mostra o resultado e, no botão, escreve Altura, Largura e Qtd do
// item e avisa o formulário como se a pessoa tivesse digitado (preço e desenho seguem o caminho de sempre).
// Nada é gravado no item; só as regras (montagem, chapa e folgas) são lembradas no navegador.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('../calculo/porta_movel.js') : raiz.PortaMovel);
  if (noNode) module.exports = lib;
  else raiz.PortaMovelTela = lib;
})(typeof self !== 'undefined' ? self : this, function (Conta) {
  'use strict';

  const CHAVE = 'porta_movel_regras';
  const FRENTES = ['Porta de giro', 'Porta basculante'];
  const REGRAS = { 'pm-montagem': 'montagem', 'pm-chapa': 'chapa', 'pm-folga-borda': 'folgaBorda', 'pm-folga-entre': 'folgaEntre' };

  function ligar({ doc, armazem }) {
    const no = id => doc.getElementById(id);
    let frente = '', ultimo = null;
    const lembradas = () => {
      try { return { ...Conta.PADRAO, ...JSON.parse(armazem.getItem(CHAVE)) }; } catch (_) { return { ...Conta.PADRAO }; }
    };
    Conta.MONTAGENS.forEach(m => {
      const o = doc.createElement('option');
      o.value = m.id; o.textContent = m.rotulo;
      no('pm-montagem').appendChild(o);
    });

    function atualizar() {
      ultimo = Conta.calcular({
        altura: no('pm-altura').value, largura: no('pm-largura').value, portas: no('pm-portas').value,
        montagem: no('pm-montagem').value, chapa: no('pm-chapa').value, folgaBorda: no('pm-folga-borda').value, folgaEntre: no('pm-folga-entre').value
      });
      no('pm-resultado').textContent = ultimo.ok
        ? `${ultimo.portas} ${ultimo.portas > 1 ? 'portas' : 'porta'} de Altura ${ultimo.altura} × Largura ${ultimo.largura} mm. ${ultimo.conta}`
        : ultimo.erro;
      no('pm-usar').disabled = !ultimo.ok;
    }

    // chamada a cada troca de frente: o formulário limpo esvazia os campos, então as regras voltam aqui
    function mostrar(novaFrente) {
      frente = novaFrente;
      no('pm-quadro').hidden = !FRENTES.includes(frente);
      const r = lembradas();
      Object.entries(REGRAS).forEach(([id, chave]) => { if (!no(id).value) no(id).value = String(r[chave]); });
      if (!no('pm-portas').value) no('pm-portas').value = '1';
      atualizar();
    }

    function avisar(id, ...tipos) {
      tipos.forEach(t => no(id).dispatchEvent(new Event(t, { bubbles: true })));
    }
    function usar() {
      atualizar();
      if (!ultimo.ok) return;
      const par = no('chk-pares');
      const comoPar = frente === 'Porta de giro' && ultimo.portas === 2 && !par.disabled; // par = dobradiças espelhadas
      if (par.checked !== comoPar) { par.checked = comoPar; avisar('chk-pares', 'change'); }
      no('f-qtd').value = String(ultimo.portas);
      avisar('f-qtd', 'input');
      no('f-altura').value = String(ultimo.altura);
      no('f-largura').value = String(ultimo.largura);
      avisar('f-altura', 'input', 'change');
      avisar('f-largura', 'input', 'change');
    }

    ['pm-altura', 'pm-largura', 'pm-portas', ...Object.keys(REGRAS)].forEach(id => {
      ['input', 'change'].forEach(t => no(id).addEventListener(t, () => {
        if (REGRAS[id] && no(id).value !== '') {
          try { armazem.setItem(CHAVE, JSON.stringify({ ...lembradas(), [REGRAS[id]]: no(id).value })); } catch (_) { /* sem armazenamento */ }
        }
        atualizar();
      }));
    });
    no('pm-usar').addEventListener('click', usar);
    return { mostrar };
  }

  return { ligar };
});
