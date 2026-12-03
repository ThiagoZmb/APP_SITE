// ==========================================================================
// Apresentação 3D: AMBIENTES IMPORTADOS. Que ambientes servem para a porta, leitura (uma vez por abertura da
// tela), passeio em primeira pessoa (contas) e os controles próprios do painel. Textos sempre por textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('./calculo/ambiente_formato.js') : raiz.AmbienteFormato,
    noNode ? require('./calculo/ambiente_moveis.js') : raiz.AmbienteMoveis,
    noNode ? require('./calculo/ambiente_passeio.js') : raiz.AmbientePasseio);
  if (noNode) module.exports = lib;
  else raiz.ApresentacaoImportados = lib;
})(typeof self !== 'undefined' ? self : this, function (Formato, Moveis, Passeio) {
  'use strict';

  const VELOCIDADE = 2000, FOV = 70, OLHAR_MAX = 60, GRAUS_POR_PIXEL = 0.2, PRAZO_LISTA = 2500; // mm/s; ms
  const ROTULO_TIPO = { armario: 'armário', divisoria: 'divisória', vao: 'vão' };
  const PISOS = [['', 'Do ambiente'], ['piso-madeira', 'Madeira'], ['piso-porcelanato', 'Porcelanato'], ['piso-deck', 'Deck']];
  const CAMPOS = [['teto', 'Altura do teto'], ['largura', 'Largura'], ['frente', 'Profundidade da frente'], ['fundo', 'Profundidade do fundo']];
  const TECLAS = { KeyW: 'frente', ArrowUp: 'frente', KeyS: 'tras', ArrowDown: 'tras', KeyA: 'esquerda', ArrowLeft: 'esquerda', KeyD: 'direita', ArrowRight: 'direita' };

  // cenarios = os do sistema para a frente; um encaixe de divisória serve também às divisórias do correr
  function compativeis(lista, cenarios) {
    const aceita = t => (t === 'divisoria' ? cenarios.some(c => c === 'divisoria' || c.includes(':')) : cenarios.includes(t));
    return (lista || []).flatMap(a => {
      const tipos = (a.tipos || []).filter(aceita);
      return tipos.map(tipo => ({ cenario: `amb:${a.id}:${tipo}`, id: a.id, tipo, rotulo: tipos.length > 1 ? `${a.nome} · ${ROTULO_TIPO[tipo]}` : a.nome }));
    });
  }

  // lerAmbiente(id) devolve a definição; só o que passa na conferência fica guardado
  function leitor(lerAmbiente) {
    const guardados = new Map();
    const ler = async id => {
      try {
        const r = Formato.validar(await lerAmbiente(id), Moveis.CATALOGO);
        if (r.ok) return { ok: true, ambiente: r.ambiente };
      } catch (_) { /* rede ou servidor: quem chamou avisa */ }
      guardados.delete(id);
      return { ok: false };
    };
    return {
      carregar(id) {
        if (!guardados.has(id)) guardados.set(id, Promise.resolve().then(() => ler(id)));
        return guardados.get(id);
      }
    };
  }

  // a lista não segura a abertura do 3D: espera no máximo o prazo e, já tendo uma boa, devolve na hora e atualiza por trás
  function listador(listar, prazoMs = PRAZO_LISTA) {
    let boa = null, pendente = null;
    const pedir = () => {
      pendente = pendente || Promise.resolve().then(listar)
        .then(l => { if (Array.isArray(l)) boa = l; })
        .catch(() => { /* fica a última boa */ })
        .finally(() => { pendente = null; });
      return pendente;
    };
    return async () => {
      const pedido = pedir();
      if (!boa) {
        let relogio;
        await Promise.race([pedido, new Promise(r => { relogio = setTimeout(r, prazoMs); })]);
        clearTimeout(relogio);
      }
      return boa || [];
    };
  }

  // ----- passeio: az 0 = olhando para -z (para dentro da cena); az positivo vira à esquerda -----
  const rad = g => g * Math.PI / 180;
  function iniciarPasseio(partida, obstaculos) {
    const p = Passeio.partida(partida, obstaculos);
    return { x: p.x, z: p.z, az: Math.atan2(-(partida.olharX - partida.x), -(partida.olharZ - partida.z)) * 180 / Math.PI, el: 0 };
  }
  function andarPasseio(p, teclas, segundos, obstaculos) {
    const f = (teclas.has('frente') ? 1 : 0) - (teclas.has('tras') ? 1 : 0);
    const l = (teclas.has('direita') ? 1 : 0) - (teclas.has('esquerda') ? 1 : 0);
    if (!f && !l) return p;
    const d = VELOCIDADE * segundos / Math.hypot(f, l), s = Math.sin(rad(p.az)), c = Math.cos(rad(p.az));
    return { ...p, ...Passeio.andar(p, (-s * f + c * l) * d, (-c * f - s * l) * d, obstaculos) };
  }
  const olharPasseio = (p, dx, dy) => ({ ...p, az: p.az + dx * GRAUS_POR_PIXEL, el: Math.max(-OLHAR_MAX, Math.min(OLHAR_MAX, p.el + dy * GRAUS_POR_PIXEL)) });
  // mouse preso (passeio como num jogo): a vista vai para onde o mouse vai; saltos que alguns navegadores soltam são ignorados
  const SALTO_DO_MOUSE = 300; // px num único evento
  function olharComMouse(p, mx, my) {
    if (![mx, my].every(n => Number.isFinite(n) && Math.abs(n) <= SALTO_DO_MOUSE)) return p;
    return olharPasseio(p, -mx, -my);
  }
  function mira(p) {
    const h = Math.cos(rad(p.el)), posicao = { x: p.x, y: Passeio.OLHOS, z: p.z };
    return { posicao, alvo: { x: p.x - Math.sin(rad(p.az)) * h * 1000, y: Passeio.OLHOS + Math.sin(rad(p.el)) * 1000, z: p.z - Math.cos(rad(p.az)) * h * 1000 } };
  }
  const tecla = codigo => TECLAS[codigo] || null;

  // ----- seleção de móveis (Ctrl + clique) -----
  const alternarSelecao = (sel, id) => (!id ? sel : sel.includes(id) ? sel.filter(x => x !== id) : sel.concat(id));
  const selecaoValida = (sel, moveis) => sel.filter(id => (moveis || []).some(m => m.id === id && m.visivel));
  // acertos do raio, do mais perto ao mais longe: porta, vidro e pessoa não atrapalham; parede e piso seguram o clique
  function movelDoAcerto(acertos) {
    for (const { object: o } of acertos) {
      if (!o.isMesh || o.visible === false) continue;
      const d = o.userData || {};
      if (d.movel) return d.movel;
      if (d.folha !== undefined || d.pessoa || d.contorno || (o.material && o.material.transparent)) continue;
      return null;
    }
    return null;
  }
  function rotulos(moveis) {
    const total = new Map(), vez = new Map();
    moveis.forEach(m => total.set(m.rotulo, (total.get(m.rotulo) || 0) + 1));
    return moveis.map(m => {
      if (total.get(m.rotulo) < 2) return m.rotulo;
      vez.set(m.rotulo, (vez.get(m.rotulo) || 0) + 1);
      return `${m.rotulo} ${vez.get(m.rotulo)}`;
    });
  }

  // ----- mover e apagar: só enquanto a apresentação está aberta; estado = { deslocados: { id: { dx, dz } }, ocultos: [id] } -----
  function deslocar(estado, ids, dx, dz, moveis) {
    const deslocados = { ...estado.deslocados };
    ids.forEach(id => {
      const m = (moveis || []).find(x => x.id === id);
      const de = (m && m.desloc) || deslocados[id] || { dx: 0, dz: 0 }; // parte de onde o móvel está de fato
      deslocados[id] = { dx: de.dx + dx, dz: de.dz + dz };
    });
    return { deslocados, ocultos: estado.ocultos.slice() };
  }
  const apagar = (estado, ids) => ({ deslocados: { ...estado.deslocados }, ocultos: estado.ocultos.concat(ids.filter(id => !estado.ocultos.includes(id))) });
  const mudou = estado => !!(estado && (estado.ocultos.length || Object.keys(estado.deslocados || {}).length));
  function historico(maximo = 50) {
    const passos = [];
    return {
      guardar(e) { passos.push({ deslocados: { ...e.deslocados }, ocultos: e.ocultos.slice() }); if (passos.length > maximo) passos.shift(); },
      desfazer: () => passos.pop() || null,
      vazio: () => !passos.length,
      limpar: () => { passos.length = 0; }
    };
  }

  // ----- controles (só no navegador); el/botao vêm da apresentação -----
  function controles({ el, botao, aoMedida, aoPiso, aoMovel, aoSelecionar, teclas, aoAndar }) {
    const campos = {};
    const medidas = el('div', { classe: 'ap3d-medidas' }, CAMPOS.map(([chave, rotulo]) => {
      const i = el('input', { attrs: { type: 'number', step: '50', min: '0', inputmode: 'numeric', 'aria-label': `${rotulo} (mm)` } });
      i.addEventListener('change', () => aoMedida(chave, Math.round(Number(i['value']))));
      campos[chave] = i;
      return el('label', { classe: 'ap3d-campo ap3d-medida' }, [el('span', { texto: rotulo }), i]);
    }));
    const selPiso = el('select', { attrs: { 'aria-label': 'Piso' } }, PISOS.map(([id, rotulo]) => el('option', { texto: rotulo, attrs: { value: id } })));
    selPiso.addEventListener('change', () => aoPiso(selPiso['value']));
    const piso = el('label', { classe: 'ap3d-campo' }, [el('span', { texto: 'Piso' }), selPiso]);
    const listaMoveis = el('div', { classe: 'ap3d-moveis' });
    const caixas = new Map(); // id -> { linha, caixa, nome }; refeitas só quando a lista muda (o foco do teclado fica)
    let chaveLista = '', marcados = [];

    // botões de andar: valem enquanto segurados
    const andar = [['frente', '▲', 'Andar para a frente'], ['esquerda', '◀', 'Andar para a esquerda'], ['tras', '▼', 'Andar para trás'], ['direita', '▶', 'Andar para a direita']]
      .map(([direcao, desenho, nome]) => {
        const b = botao(desenho, () => {}, `btn-mini ap3d-andar-${direcao}`);
        b.setAttribute('aria-label', nome);
        const segurar = e => { e.preventDefault(); teclas.add(direcao); aoAndar(); };
        const soltar = () => teclas.delete(direcao);
        b.addEventListener('pointerdown', segurar);
        ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach(t => b.addEventListener(t, soltar));
        b.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') segurar(e); });
        b.addEventListener('keyup', soltar);
        return b;
      });
    const cruzeta = el('div', { classe: 'ap3d-andar' }, andar);
    cruzeta.hidden = true;

    function mostrar(importado, escolhido) {
      medidas.hidden = piso.hidden = !importado;
      if (!importado) return;
      CAMPOS.forEach(([chave]) => { campos[chave]['value'] = String(importado.medidas[chave]); });
      selPiso['value'] = escolhido.piso || '';
      const chave = `${importado.id}:${importado.moveis.map(m => m.id).join(',')}`;
      if (chave !== chaveLista) {
        chaveLista = chave;
        caixas.clear();
        listaMoveis.replaceChildren(...importado.moveis.map(m => {
          const caixa = el('input', { attrs: { type: 'checkbox' } }), nome = el('span');
          caixa.addEventListener('change', () => aoMovel(m.id, !!caixa['checked']));
          const linha = el('label', { classe: 'ap3d-marcar' }, [caixa, nome]);
          linha.addEventListener('click', e => { // com Ctrl, a linha seleciona; sem Ctrl, continua ligando e desligando
            if (!e.ctrlKey && !e.metaKey) return;
            e.preventDefault();
            aoSelecionar(m.id);
          });
          caixas.set(m.id, { linha, caixa, nome });
          return linha;
        }));
      }
      const nomes = rotulos(importado.moveis);
      importado.moveis.forEach((m, i) => {
        const c = caixas.get(m.id);
        c.caixa['checked'] = m.visivel;
        c.caixa.disabled = !m.coube;
        c.nome.textContent = m.coube ? nomes[i] : `${nomes[i]} (não coube)`;
      });
    }

    function destacar(sel) {
      caixas.forEach(({ linha }, id) => {
        const ligado = sel.includes(id);
        linha.classList.toggle('selecionado', ligado);
        if (ligado) linha.setAttribute('aria-current', 'true'); else linha.removeAttribute('aria-current');
        if (ligado && !marcados.includes(id) && linha.scrollIntoView) linha.scrollIntoView({ block: 'nearest' });
      });
      marcados = sel.slice();
    }

    return { medidas, piso, listaMoveis, cruzeta, mostrar, destacar };
  }

  return { VELOCIDADE, FOV, alternarSelecao, selecaoValida, movelDoAcerto, rotulos, deslocar, apagar, mudou, historico, compativeis, leitor, listador, iniciarPasseio, andarPasseio, olharPasseio, olharComMouse, mira, tecla, controles };
});
