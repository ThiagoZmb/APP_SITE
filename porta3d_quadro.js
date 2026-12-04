// ==========================================================================
// 3D no quadro "Visualização em tempo real" de orcamentos.html: SÓ as portas (folhas e, no correr, os trilhos).
// montarQuadro é puro (testado no Node); criar() é a parte do navegador (Three.js sob demanda). Não grava nada:
// o formulário da página continua sendo a única fonte, e mover furo ou escolher posição passa pelos retornos.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(raiz, noNode ? require('./apresentacao_cena.js') : raiz.ApresentacaoCena,
    noNode ? require('./desenho3d.js') : raiz.Desenho3D,
    noNode ? require('./porta3d_regras.js') : raiz.Porta3DRegras);
  if (noNode) module.exports = lib;
  else raiz.Porta3DQuadro = lib;
})(typeof self !== 'undefined' ? self : this, function (raiz, Cena, D3, R) {
  'use strict';

  const MAX_FOLHAS = 12;
  const COR_TRILHO = '#5f6670', COR_FANTASMA = '#e8895a';
  const FOV = 35, MS_ABRIR = 450;
  const VISTAS = { frente: { az: 0, el: 0 }, perspectiva: { az: 28, el: 12 } };

  // folhas e trilhos do item, em mm. Giro sem par, basculante e gaveta: cada folha é montada sozinha e posta lado a lado
  // (a apresentação mostra uma só; aqui aparecem todas, como no 2D). `indice` é o número da folha no formulário.
  function montarQuadro(dados) {
    if (!dados || !dados.geo) return { ok: false, motivo: (dados && dados.falta) || 'Informe a altura e a largura para ver o 3D.', folhas: [], trilhos: [] };
    const correr = dados.frente === 'Porta de Correr', par = dados.frente === 'Porta de giro' && !!dados.pares;
    const total = Math.min(MAX_FOLHAS, dados.geo.folhas.length);
    const grupos = [];
    if (correr) grupos.push(dados.geo.folhas.map((_, i) => i));
    else for (let i = 0; i < total; i += par ? 2 : 1) grupos.push(par && i + 1 < total ? [i, i + 1] : [i]);

    const montados = [];
    for (const indices of grupos) {
      const lados = indices.map(i => (dados.lados || [])[i]);
      const d = correr ? dados : { ...dados, pares: par && indices.length === 2, lados,
        geo: { ...dados.geo, folhas: indices.map(i => dados.geo.folhas[i]) } };
      const cena = Cena.montar(d, { cenario: 'armario', comFuros: !correr });
      if (!cena.ok) return { ok: false, motivo: cena.motivo, folhas: [], trilhos: [] };
      // a cena do par põe a folha de dobradiça esquerda primeiro
      const ordem = d.pares && lados[0] === 'Direita' && lados[1] === 'Esquerda' ? [indices[1], indices[0]] : indices;
      montados.push({ cena, ordem });
    }

    const folga = Math.max(150, (Number(dados.geo.largura) || 0) * 0.08);
    const larguraDe = m => m.cena.folhas.reduce((a, f) => a + f.largura, 0) + (m.cena.folhas.length - 1) * 3;
    const soma = montados.reduce((a, m) => a + larguraDe(m), 0) + folga * (montados.length - 1);
    let x = -soma / 2;
    const folhas = [], trilhos = [];
    montados.forEach(m => {
      const centro = correr ? 0 : x + larguraDe(m) / 2;
      x += larguraDe(m) + folga;
      const base = m.cena.vao.base;
      m.cena.folhas.forEach((f, k) => folhas.push({
        indice: m.ordem[k], cena: m.cena, k, largura: f.largura, altura: f.altura, espessura: f.espessura,
        origem: [f.origem[0] + centro, f.origem[1] - base, f.origem[2]], desloca: [centro, -base, 0],
        ladoFuro: f.caixas.some(c => c.tipo === 'furo') ? (dados.lados || [])[m.ordem[k]] : '',
        caixas: f.caixas.filter(c => c.tipo !== 'gaveta')
      }));
      m.cena.ambiente.filter(p => p.papel === 'trilho').forEach(p => trilhos.push({
        ...p, cor: p.cor || COR_TRILHO, y: p.y - base, ...(p.origem ? { origem: [p.origem[0], p.origem[1] - base, p.origem[2]] } : {})
      }));
    });
    return { ok: true, motivo: '', folhas, trilhos };
  }

  // toque numa folha de correr: fecha se está fora do lugar; senão leva até onde dá para ir (a folha que não se move na
  // abertura completa vai para o outro lado). Parte das posições atuais, para ninguém atravessar a vizinha do trilho.
  function tocarCorrer(cena, xs, i) {
    const f = cena.plano[i];
    let destino = f.xFechada;
    if (Math.abs(xs[i] - f.xFechada) < 1) {
      destino = Math.abs(f.xAberta - f.xFechada) >= 1 ? f.xAberta
        : f.xFechada + (f.xFechada + f.largura / 2 < cena.vao.largura / 2 ? f.largura : -f.largura);
    }
    return Cena.arrastarCorrer(cena, xs, i, destino);
  }

  // ícone do mouse conforme o que está sob ele: posição do puxador se clica; furo se arrasta no sentido dele; porta se pega
  // (menos enquanto se escolhe o puxador); no resto o arraste só mexe na vista
  function cursorSobre(peca, posicionando, pressionado) {
    if (!peca) return 'move';
    if (peca.tipo === 'fantasma') return 'pointer';
    if (peca.tipo === 'furo') return /^(Topo|Base)$/.test(peca.folha.ladoFuro) ? 'ew-resize' : 'ns-resize';
    if (posicionando) return 'move';
    return pressionado ? 'grabbing' : 'grab';
  }

  // contorno das peças, como num desenho técnico: linha escura; só na peça quase preta ela precisa ser clara
  function corDoContorno(cor) {
    const n = parseInt(String(cor || '').replace('#', ''), 16) || 0;
    const claridade = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
    return claridade < 0.2 ? '#cdd3da' : '#14171b';
  }
  const COM_CONTORNO = ['perfil', 'puxador', 'divisor', 'trilho'];
  function realcarContorno(grupo, caixa) {
    if (!COM_CONTORNO.includes(caixa.tipo)) return;
    grupo.traverse(o => {
      if (o.isLineSegments) o.material.color.set(corDoContorno(caixa.cor));
      // a face recua um nada na profundidade: sem isso a linha sobre ela sai falhada
      else if (o.isMesh) Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    });
  }

  // ----------------------------------------------------------------------
  // NAVEGADOR
  // ----------------------------------------------------------------------
  function criar(container, retornos) {
    const cb = retornos || {};
    const c = { T: null, renderer: null, cena: null, camera: null, grupo: null, obs: null, visivel: false, raf: 0,
      az: VISTAS.perspectiva.az, el: VISTAS.perspectiva.el, zoom: 1, distBase: 3000, centro: { x: 0, y: 500, z: 0 }, limites: null,
      quadro: null, entrada: null, chave: '', abertas: [], anim: new Map(), ponteiros: new Map(), mao: null, folhas: [], pan: [0, 0, 0], realce: null };

    const pedirQuadro = () => { if (c.visivel && c.renderer && !c.raf) c.raf = requestAnimationFrame(desenhar); };

    function limpar() {
      if (!c.grupo) return;
      c.grupo.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
      c.cena.remove(c.grupo);
      c.grupo = null; c.folhas = []; c.realce = null;
    }

    function marcar(objeto, dadosDoObjeto) { objeto.traverse(o => { o.userData.peca = dadosDoObjeto; }); }

    // c.abertas[i]: no giro/basculante/gaveta, 0 fechada a 1 aberta; no correr, mm fora do lugar fechado
    function pose(f) {
      const q = f.cena;
      if (!q.plano) return Cena.poses(q, q.folhas.map((_, k) => (k === f.k ? c.abertas[f.indice] || 0 : 0)))[f.k];
      return Cena.poses(q, null, Cena.posicoesFechadas(q).map((x, k) => x + (c.abertas[k] || 0)))[f.k];
    }
    // para onde cada folha está indo (a animação em curso conta como feita)
    const alvo = i => (c.anim.has(i) ? c.anim.get(i).ate : c.abertas[i] || 0);
    const animar = (i, ate) => c.anim.set(i, { de: c.abertas[i] || 0, ate, inicio: null });
    function tocar(f) {
      const q = f.cena;
      if (!q.plano) { animar(f.indice, alvo(f.indice) > 0.5 ? 0 : 1); return; }
      const fechadas = Cena.posicoesFechadas(q), atuais = fechadas.map((x, k) => x + alvo(k));
      tocarCorrer(q, atuais, f.k).forEach((x, k) => { if (Math.abs(x - atuais[k]) > 0.5) animar(k, x - fechadas[k]); });
    }

    function posar() {
      c.folhas.forEach(({ folha, pivo, dentro }) => {
        const p = pose(folha), d = folha.desloca;
        const [x, y, z] = folha.origem;
        pivo.rotation.set(0, 0, 0);
        if (p.tipo === 'deslizar') { pivo.position.set(p.dx, p.dy, p.dz); dentro.position.set(x, y, z); return; }
        const v = [p.pivo[0] + d[0], p.pivo[1] + d[1], p.pivo[2] + d[2]];
        pivo.position.set(v[0], v[1], v[2]);
        pivo.rotation[p.eixo] = p.angulo * Math.PI / 180;
        dentro.position.set(x - v[0], y - v[1], z - v[2]);
      });
    }

    const posicionando = () => !!(c.entrada && c.entrada.fantasmas && c.entrada.fantasmas.length);
    const fechar = () => { c.abertas = []; c.anim.clear(); };

    function construir() {
      const T = c.T;
      limpar();
      const q = montarQuadro(c.entrada && c.entrada.dados);
      // outro tipo de porta (ou, no correr, outras medidas): as posições guardadas deixam de valer
      const frente = (c.entrada && c.entrada.dados && c.entrada.dados.frente) || '';
      const chave = frente === 'Porta de Correr' ? JSON.stringify([frente, q.folhas.map(f => [f.largura, f.origem[0]])]) : frente;
      if (posicionando() || chave !== c.chave) fechar();
      c.chave = chave;
      c.quadro = q;
      if (!q.ok) { c.limites = null; return; }
      const grupo = new T.Group(), paraLimites = [];
      const dados = c.entrada.dados;
      const xs = q.folhas.flatMap(f => [f.origem[0] - f.largura / 2, f.origem[0] + f.largura / 2]);
      const minimo = R.ladoMinimoFantasma(Math.max(...xs) - Math.min(...xs), Math.max(...q.folhas.map(f => f.altura)));
      q.folhas.forEach(f => {
        const pivo = new T.Group(), dentro = new T.Group();
        pivo.add(dentro);
        f.caixas.forEach(cx => {
          const m = D3.criarMalhas(T, [cx]);
          realcarContorno(m, cx);
          const furo = cx.tipo === 'furo' ? Number((/furo(\d+)$/.exec(cx.id) || [0, 0])[1]) - 1 : -1;
          marcar(m, { tipo: cx.tipo, folha: f, furo });
          dentro.add(m);
          if (cx.tipo !== 'furo') paraLimites.push({ ...cx, x: cx.x + f.origem[0], y: cx.y + f.origem[1], z: cx.z + f.origem[2] });
        });
        // posições possíveis do puxador, em laranja (curtas, para não se sobreporem)
        (c.entrada.fantasmas || []).filter(g => g.folha === f.indice).forEach(g => {
          const emb = dados.geo.puxador.tipo === 'embutido', total = /TOTAL/i.test(g.nome);
          const esp = D3.espessuraPuxador(dados.geo.puxador.tipo);
          const deitado = /^(TOPO|BASE)/i.test(g.nome);
          const tam = Math.min(Number(dados.geo.puxador.tamanho) || 150, (deitado ? f.largura : f.altura) * 0.28);
          const r = D3.retanguloPuxador(g.nome, f.largura, f.altura, esp, emb || total ? 0 : esp / 2, tam);
          if (!r) return;
          const malha = new T.Mesh(new T.BoxGeometry(Math.max(r[2], minimo), Math.max(r[3], minimo), f.espessura + 14),
            new T.MeshBasicMaterial({ color: new T.Color(COR_FANTASMA), transparent: true, opacity: 0.65, depthWrite: false }));
          malha.position.set(-f.largura / 2 + r[0] + r[2] / 2, f.altura - (r[1] + r[3] / 2), 0);
          marcar(malha, { tipo: 'fantasma', folha: f, nome: g.nome, malha });
          dentro.add(malha);
        });
        grupo.add(pivo);
        c.folhas.push({ folha: f, pivo, dentro });
      });
      q.trilhos.forEach(t => { const m = D3.criarMalhas(T, [t]); realcarContorno(m, t); grupo.add(m); paraLimites.push(t); });
      c.grupo = grupo; c.cena.add(grupo);
      c.limites = D3.calcularLimites(paraLimites);
      c.centro = c.limites.centro;
      ajustarTamanho();
      posar();
    }

    function tamanho() {
      const r = container.getBoundingClientRect();
      return { w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) };
    }
    function ajustarTamanho() {
      if (!c.renderer) return;
      const t = tamanho();
      c.renderer.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, 2));
      c.renderer.setSize(t.w, t.h, false);
      c.camera.aspect = t.w / t.h;
      c.camera.updateProjectionMatrix();
      if (c.limites) c.distBase = D3.distanciaEnquadrar(c.limites, FOV, c.camera.aspect);
    }

    function desenhar(agora) {
      c.raf = 0;
      if (!c.visivel || !c.renderer) return;
      c.anim.forEach((a, i) => {
        if (a.inicio === null) a.inicio = agora;
        const u = Math.min(1, (agora - a.inicio) / MS_ABRIR);
        c.abertas[i] = a.de + (a.ate - a.de) * u * u * (3 - 2 * u);
        if (u >= 1) c.anim.delete(i);
      });
      if (c.grupo) posar();
      // com folha aberta a câmera se afasta o bastante para ela continuar no quadro
      let centro = c.centro, dist = c.distBase;
      if (c.grupo && c.limites && c.abertas.some(t => t)) {
        c.grupo.updateMatrixWorld(true);
        const l = R.unirLimites(c.limites, new c.T.Box3().setFromObject(c.grupo));
        centro = l.centro; dist = D3.distanciaEnquadrar(l, FOV, c.camera.aspect);
      }
      const alvoVista = { x: centro.x + c.pan[0], y: centro.y + c.pan[1], z: centro.z + c.pan[2] };
      const p = D3.posicaoCamera(alvoVista, c.az, c.el, dist * c.zoom);
      c.camera.position.set(p.x, p.y, p.z);
      c.camera.lookAt(alvoVista.x, alvoVista.y, alvoVista.z);
      c.renderer.render(c.cena, c.camera);
      if (c.anim.size) pedirQuadro();
    }

    function raio(e) {
      const r = c.renderer.domElement.getBoundingClientRect();
      const rc = new c.T.Raycaster();
      rc.setFromCamera(new c.T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), c.camera);
      return rc;
    }
    // o que está sob o ponteiro; furo e posição laranja ganham do que está à frente deles por pouco
    function sob(e) {
      if (!c.grupo) return null;
      c.camera.updateMatrixWorld(); c.grupo.updateMatrixWorld(true);
      const hits = raio(e).intersectObject(c.grupo, true).filter(h => h.object.isMesh && h.object.userData.peca);
      if (!hits.length) return null;
      const perto = hits.filter(h => h.distance <= hits[0].distance + 60);
      return (perto.find(h => h.object.userData.peca.tipo === 'fantasma') || perto.find(h => h.object.userData.peca.tipo === 'furo') || hits[0]).object.userData.peca;
    }
    // ponteiro no plano da folha: mm a partir do canto inferior esquerdo
    function naFolha(e, indice) {
      const alvo = c.folhas.find(x => x.folha.indice === indice);
      if (!alvo) return null;
      c.grupo.updateMatrixWorld(true);
      const local = raio(e).ray.clone().applyMatrix4(alvo.dentro.matrixWorld.clone().invert());
      const p = local.intersectPlane(new c.T.Plane(new c.T.Vector3(0, 0, 1), 0), new c.T.Vector3());
      return p ? { x: p.x + alvo.folha.largura / 2, y: p.y, folha: alvo.folha } : null;
    }

    // ícone do mouse e realce da posição laranja apontada
    function apontar(peca, pressionado) {
      if (!c.renderer) return;
      c.renderer.domElement.style.cursor = cursorSobre(peca, posicionando(), pressionado);
      const malha = peca && peca.tipo === 'fantasma' ? peca.malha : null;
      if (malha === c.realce) return;
      if (c.realce) c.realce.material.opacity = 0.65;
      if (malha) malha.material.opacity = 1;
      c.realce = malha;
      pedirQuadro();
    }

    function aoPressionar(e) {
      c.ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { e.target.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ }
      const soCamera = e.button === 1; // o botão do meio é só da câmera, como no 3D grande
      if (soCamera) e.preventDefault();
      if (c.ponteiros.size > 1) { c.mao = null; return; }
      const peca = e.button ? null : sob(e);
      c.mao = { x: e.clientX, y: e.clientY, peca, arrastou: false, ultima: null, meio: soCamera };
      apontar(peca, true);
    }
    function aoMover(e) {
      const ant = c.ponteiros.get(e.pointerId);
      if (!ant) { if (e.pointerType === 'mouse' && !e.buttons) apontar(sob(e), false); return; }
      if (c.ponteiros.size === 2) {
        const antes = distanciaEntre();
        c.ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const agora = distanciaEntre();
        if (antes > 0 && agora > 0) c.zoom = Math.min(4, Math.max(0.25, c.zoom * antes / agora));
        pedirQuadro();
        return;
      }
      c.ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const m = c.mao;
      if (!m) { girar(e, ant); return; }
      if (!m.arrastou && R.foiToque(e.clientX - m.x, e.clientY - m.y)) return;
      m.arrastou = true;
      if (m.peca && m.peca.tipo === 'furo') { arrastarFuro(e, m); return; }
      if (m.meio && e.shiftKey) { deslocar(e, ant); return; } // como no 3ds Max e no SketchUp: desloca a vista sem girar
      girar(e, ant);
    }
    function distanciaEntre() {
      const [a, b] = Array.from(c.ponteiros.values());
      return Math.hypot(a.x - b.x, a.y - b.y);
    }
    function girar(e, ant) {
      c.az -= (e.clientX - ant.x) * 0.5;
      c.el = Math.min(85, Math.max(-85, c.el + (e.clientY - ant.y) * 0.5));
      pedirQuadro();
    }
    function deslocar(e, ant) {
      const d = Cena.deslocarVista(c.az, c.el, c.distBase * c.zoom, FOV, tamanho().h, e.clientX - ant.x, e.clientY - ant.y);
      c.pan = c.pan.map((x, i) => Math.min(8000, Math.max(-8000, x + d[i])));
      pedirQuadro();
    }
    function arrastarFuro(e, m) {
      const p = naFolha(e, m.peca.folha.indice);
      if (!p || !cb.aoMoverFuro) return;
      const furos = c.entrada.dados.geo.furos;
      const medida = R.medidaDoFuro({ x: p.x, y: p.y, lado: p.folha.ladoFuro, altura: p.folha.altura, largura: p.folha.largura, referenciaInvertida: !!furos.referenciaInvertida });
      if (medida !== m.ultima) { m.ultima = medida; cb.aoMoverFuro(m.peca.furo, medida); }
    }
    function aoSoltar(e) {
      c.ponteiros.delete(e.pointerId);
      const m = c.mao; c.mao = null;
      if (e.type === 'pointerup' && e.pointerType === 'mouse') apontar(sob(e), false);
      if (!m || e.type !== 'pointerup') return;
      if (m.arrastou) { if (m.peca && m.peca.tipo === 'furo' && cb.aoSoltarFuro) cb.aoSoltarFuro(); return; }
      if (!m.peca) return;
      if (m.peca.tipo === 'fantasma') { if (cb.aoEscolherPosicao) cb.aoEscolherPosicao(m.peca.folha.indice, m.peca.nome); return; }
      if (posicionando()) return; // escolhendo o puxador, o toque não abre a folha
      tocar(m.peca.folha);
      pedirQuadro();
    }
    function aoRolar(e) {
      e.preventDefault();
      c.zoom = Math.min(4, Math.max(0.25, c.zoom * (e.deltaY > 0 ? 1.1 : 0.9)));
      pedirQuadro();
    }

    function montarRenderer() {
      const T = c.T;
      try { c.renderer = new T.WebGLRenderer({ antialias: true }); } catch (_) { c.renderer = null; return false; }
      c.cena = new T.Scene();
      const fundo = getComputedStyle(container).backgroundColor;
      c.cena.background = new T.Color(fundo && fundo !== 'rgba(0, 0, 0, 0)' ? fundo : '#1f242c');
      c.camera = new T.PerspectiveCamera(FOV, 1, 10, 100000);
      c.cena.add(new T.AmbientLight(0xffffff, 0.75));
      const l1 = new T.DirectionalLight(0xffffff, 0.8); l1.position.set(1500, 3000, 4000); c.cena.add(l1);
      const l2 = new T.DirectionalLight(0xffffff, 0.35); l2.position.set(-2500, 1000, -2000); c.cena.add(l2);
      const tela = c.renderer.domElement;
      tela.style.touchAction = 'none';
      container.appendChild(tela);
      tela.addEventListener('pointerdown', aoPressionar);
      tela.addEventListener('pointermove', aoMover);
      tela.addEventListener('pointerup', aoSoltar);
      tela.addEventListener('pointercancel', aoSoltar);
      tela.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); }); // sem a rolagem automática da página
      tela.addEventListener('pointerleave', () => { if (!c.mao) apontar(null, false); });
      tela.addEventListener('wheel', aoRolar, { passive: false });
      return true;
    }

    const falhar = msg => { if (cb.aoErro) cb.aoErro(msg); return false; };

    return {
      async mostrar() {
        if (c.visivel) return true;
        if (!D3.webglDisponivel()) return falhar('Este navegador não tem WebGL: o 3D não está disponível (o 2D continua normal).');
        try { c.T = await D3.carregarThree(); } catch (err) { return falhar(err.message || 'Falha ao carregar o 3D.'); }
        if (c.visivel) return true;
        c.visivel = true;
        if (!montarRenderer()) { c.visivel = false; return falhar('Não foi possível iniciar o 3D neste navegador (WebGL).'); }
        if (typeof ResizeObserver === 'function') {
          c.obs = new ResizeObserver(() => { ajustarTamanho(); pedirQuadro(); });
          c.obs.observe(container);
        }
        if (c.entrada) construir();
        pedirQuadro();
        return true;
      },
      esconder() {
        c.visivel = false;
        if (c.raf) { cancelAnimationFrame(c.raf); c.raf = 0; }
        if (c.obs) { c.obs.disconnect(); c.obs = null; }
        limpar();
        if (c.renderer) {
          const tela = c.renderer.domElement;
          c.renderer.dispose();
          try { c.renderer.forceContextLoss(); } catch (_) { /* já perdido */ }
          tela.remove();
        }
        c.renderer = null; c.cena = null; c.camera = null; c.ponteiros.clear(); c.anim.clear(); c.mao = null;
      },
      // ângulo, zoom e portas abertas ficam; devolve o motivo quando não há o que desenhar
      atualizar(entrada) {
        c.entrada = entrada;
        if (!c.visivel || !c.renderer) return '';
        construir();
        pedirQuadro();
        return c.quadro.motivo;
      },
      vista(nome) {
        const v = VISTAS[nome]; if (!v) return;
        c.az = v.az; c.el = v.el; c.zoom = 1; c.pan = [0, 0, 0];
        pedirQuadro();
      }
    };
  }

  return { montarQuadro, tocarCorrer, cursorSobre, corDoContorno, realcarContorno, criar };
});
