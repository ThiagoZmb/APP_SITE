// ==========================================================================
// Apresentação 3D no ambiente: camada em tela inteira (aba 3D de orcamentos.html). Só desenha o que
// ApresentacaoCena calcula, a partir de uma fotografia do formulário. Não grava nada do item; a única
// coisa lembrada no navegador é a cor de parede e de móvel. Textos sempre por textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(raiz, noNode ? require('./apresentacao_cena.js') : raiz.ApresentacaoCena,
    noNode ? require('./desenho3d.js') : raiz.Desenho3D);
  if (noNode) module.exports = lib;
  else raiz.Apresentacao3D = lib;
})(typeof self !== 'undefined' ? self : this, function (raiz, Cena, D3) {
  'use strict';

  const CHAVE_CORES = 'apresentacao3d_cores';
  const PAREDES = ['#e8e4dc', '#c9d4d6', '#d9c7b4', '#5b626b'];
  const MOVEIS = ['#f1eee8', '#b98a5e', '#6b4a35', '#3a3f45'];
  const CORES_FIXAS = { piso: '#a8957c', objeto: '#8d97a5', pessoa: '#5f6d80', trilho: '#5f6670' };
  const ROTULO_CENARIO = { armario: 'Armário', divisoria: 'Divisória de ambientes', vao: 'Vão na parede' };
  const DURACAO_MS = 1200, FOV = 35;

  const limitar = (v, a, b) => Math.min(Math.max(v, a), b);

  function lerCores() {
    try {
      const c = JSON.parse(raiz.localStorage.getItem(CHAVE_CORES));
      return { parede: limitar(c.parede | 0, 0, PAREDES.length - 1), movel: limitar(c.movel | 0, 0, MOVEIS.length - 1) };
    } catch (_) { return { parede: 0, movel: 0 }; }
  }
  function guardarCores(c) {
    try { raiz.localStorage.setItem(CHAVE_CORES, JSON.stringify(c)); } catch (_) { /* navegador sem armazenamento */ }
  }

  function el(tag, props, filhos) {
    const e = document.createElement(tag);
    const p = props || {};
    if (p.classe) e.className = p.classe;
    if (p.texto != null) e.textContent = p.texto;
    Object.keys(p.attrs || {}).forEach(k => e.setAttribute(k, p.attrs[k]));
    if (p.ao) Object.keys(p.ao).forEach(k => e.addEventListener(k, p.ao[k]));
    (filhos || []).forEach(f => e.appendChild(f));
    return e;
  }
  const botao = (texto, ao, classe) => el('button', { texto, classe: classe || 'btn-mini', attrs: { type: 'button' }, ao: { click: ao } });
  const marcar = (b, ligado) => { b.classList.toggle('ativo', ligado); b.setAttribute('aria-pressed', String(ligado)); };

  let atual = null; // a apresentação aberta (no máximo uma)

  function abrir(dados, opcoes) {
    if (atual) return atual.pronto;
    const op = opcoes || {};
    const s = { fechado: false, limpar: [], dados };
    atual = s;
    const antes = document.activeElement;
    const fecharBtn = botao('✕', () => fechar(), 'btn-mini ap3d-fechar');
    fecharBtn.setAttribute('aria-label', 'Fechar a apresentação');
    const corpo = el('div', { classe: 'ap3d-corpo' });
    const raizEl = el('div', { classe: 'ap3d', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Apresentação 3D' } }, [
      el('div', { classe: 'ap3d-topo' }, [el('strong', { texto: op.titulo || 'Apresentação 3D' }), fecharBtn]),
      corpo
    ]);
    // o resto da página fica inerte enquanto a apresentação está aberta
    const outros = Array.from(document.body.children).map(f => [f, f.inert]);
    outros.forEach(([f]) => { f.inert = true; });
    document.body.appendChild(raizEl);
    const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', tecla, true);
    s.limpar.push(() => {
      document.removeEventListener('keydown', tecla, true);
      outros.forEach(([f, v]) => { f.inert = v; });
      raizEl.remove();
      if (antes && antes.focus) antes.focus();
    });
    fecharBtn.focus();

    if (dados && dados.falta) {
      corpo.appendChild(el('p', { classe: 'ap3d-falta', texto: dados.falta }));
      s.pronto = Promise.resolve(true);
      return s.pronto;
    }
    const falhar = msg => { if (!s.fechado) { fechar(); if (op.aoErro) op.aoErro(msg); } return false; };
    s.pronto = (async () => {
      if (!D3.webglDisponivel()) return falhar('Este navegador não tem WebGL: o 3D não está disponível (o 2D continua normal).');
      let T;
      try { T = await D3.carregarThree(); } catch (err) { return falhar(err.message || 'Falha ao carregar o 3D.'); }
      if (s.fechado) return false;
      try { montarTela(s, T, raizEl, corpo); } catch (err) { console.error('Apresentação 3D:', err); return falhar('Não foi possível iniciar o 3D neste navegador (WebGL).'); }
      return true;
    })();
    return s.pronto;
  }

  function fechar() {
    const s = atual;
    if (!s) return;
    atual = null;
    s.fechado = true;
    s.limpar.reverse().forEach(f => { try { f(); } catch (_) { /* já liberado */ } });
  }

  function montarTela(s, T, raizEl, corpo) {
    const escolhas = { cenario: null, abertura: null, folha: 0, invertido: false };
    const cores = lerCores();
    const v = { cena: null, estado: [], pessoa: true, az: 28, el: 12, dist: 4000, distBase: 4000, raf: 0, anim: null, grupo: null, folhas: [] };

    // ----- área do desenho e controles -----
    const palco = el('div', { classe: 'ap3d-palco' });
    const avisos = el('div', { classe: 'ap3d-avisos', attrs: { 'aria-live': 'polite' } });
    const linhaCenarios = el('div', { classe: 'ap3d-linha' });
    const selAbertura = el('select', { attrs: { 'aria-label': 'Abertura' } });
    const grupoAbertura = el('label', { classe: 'ap3d-campo', texto: '' }, [el('span', { texto: 'Abertura' }), selAbertura]);
    const selFolha = el('select', { attrs: { 'aria-label': 'Folha representada' } });
    const grupoFolha = el('label', { classe: 'ap3d-campo' }, [el('span', { texto: 'Folha' }), selFolha]);
    const bAbrir = botao('Abrir', () => animar(estaAberta() ? fechado() : aberto()), 'btn-mini ap3d-abrir');
    const dica = el('span', { classe: 'ap3d-dica', texto: 'Segure uma porta e arraste. Arraste fora dela para girar a vista.' });
    const bInverter = botao('Inverter lado', () => {
      escolhas.invertido = !escolhas.invertido; escolhas.abertura = null;
      if (s.dados.frente === 'Porta de Correr') v.estado = []; // outro lado: começa fechada
      reconstruir();
    });
    const bOutro = botao('Outro lado', () => { v.az += 180; pedirQuadro(); });
    const bPessoa = botao('Pessoa', () => { v.pessoa = !v.pessoa; marcar(bPessoa, v.pessoa); reconstruir(); });
    marcar(bPessoa, true);

    const bolinhas = (rotulo, lista, chave) => {
      const botoes = lista.map((cor, i) => {
        const b = botao('', () => { cores[chave] = i; guardarCores(cores); pintar(); reconstruir(); }, 'ap3d-cor');
        b.style.background = cor;
        b.setAttribute('aria-label', `${rotulo} ${i + 1}`);
        return b;
      });
      const pintar = () => botoes.forEach((b, i) => marcar(b, cores[chave] === i));
      pintar();
      return el('div', { classe: 'ap3d-cores' }, [el('span', { texto: rotulo })].concat(botoes));
    };

    const controles = el('div', { classe: 'ap3d-controles' }, [
      el('div', { classe: 'ap3d-linha' }, [bAbrir, bInverter, dica]),
      el('div', { classe: 'ap3d-linha' }, [
        botao('Frente', () => vista(0, 4)), botao('Perspectiva', () => { if (v.cena.ok) vista(v.cena.vista.az, v.cena.vista.el); }), bOutro, bPessoa,
        bolinhas('Parede', PAREDES, 'parede'), bolinhas('Móvel', MOVEIS, 'movel'),
        botao('Tela cheia', () => {
          if (document.fullscreenElement) document.exitFullscreen();
          else if (raizEl.requestFullscreen) raizEl.requestFullscreen().catch(() => { /* navegador recusou */ });
        })
      ])
    ]);
    corpo.append(el('div', { classe: 'ap3d-linha' }, [linhaCenarios, grupoAbertura, grupoFolha]), avisos, palco, controles);

    // ----- Three.js -----
    const renderer = new T.WebGLRenderer({ antialias: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const mundo = new T.Scene();
    mundo.background = new T.Color('#2a303a');
    const camera = new T.PerspectiveCamera(FOV, 1, 20, 200000);
    mundo.add(new T.HemisphereLight(0xffffff, 0x55504a, 0.75));
    const sol = new T.DirectionalLight(0xffffff, 0.6);
    sol.position.set(2200, 5000, 4200);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -6000, right: 6000, top: 6000, bottom: -6000, near: 500, far: 16000 });
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 4;
    mundo.add(sol);
    const lado = new T.DirectionalLight(0xffffff, 0.22);
    lado.position.set(-3500, 1800, -2500);
    mundo.add(lado);
    const tela = renderer.domElement;
    palco.appendChild(tela);

    function soltarGrupo() {
      if (!v.grupo) return;
      v.grupo.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
      mundo.remove(v.grupo);
      v.grupo = null;
      v.folhas = [];
    }
    s.limpar.push(() => {
      if (v.raf) cancelAnimationFrame(v.raf);
      v.raf = 0; v.anim = null;
      if (v.obs) v.obs.disconnect();
      if (document.fullscreenElement === raizEl) document.exitFullscreen();
      soltarGrupo();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch (_) { /* já perdido */ }
      if (tela.remove) tela.remove();
    });

    function caixaDoAmbiente(c) {
      const cor = c.papel === 'parede' ? PAREDES[cores.parede] : c.papel === 'movel' ? MOVEIS[cores.movel] : CORES_FIXAS[c.papel];
      const geom = new T.BoxGeometry(c.w, c.h, c.d);
      const m = new T.Mesh(geom, new T.MeshStandardMaterial({ color: new T.Color(cor), roughness: 0.9, metalness: c.papel === 'trilho' ? 0.35 : 0 }));
      m.position.set(c.x, c.y, c.z);
      m.receiveShadow = true;
      m.castShadow = c.papel !== 'parede' && c.papel !== 'piso';
      const g = new T.Group();
      g.add(m);
      if (c.papel === 'movel' || c.papel === 'objeto') {
        const l = new T.LineSegments(new T.EdgesGeometry(geom), new T.LineBasicMaterial({ color: 0x3a3f45, transparent: true, opacity: 0.45 }));
        l.position.copy(m.position);
        g.add(l);
      }
      return g;
    }

    function construir() {
      soltarGrupo();
      v.grupo = new T.Group();
      v.cena.ambiente.filter(c => v.pessoa || c.papel !== 'pessoa').forEach(c => v.grupo.add(caixaDoAmbiente(c)));
      v.cena.folhas.forEach((f, i) => {
        const pivo = new T.Group();
        const dentro = D3.criarMalhas(T, f.caixas.map(c => (c.papel === 'movel' ? { ...c, cor: MOVEIS[cores.movel] } : c)));
        dentro.traverse(o => { o.userData.folha = i; if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
        pivo.add(dentro);
        v.grupo.add(pivo);
        v.folhas.push({ pivo, dentro });
      });
      mundo.add(v.grupo);
      aplicarPoses();
    }

    const ehCorrer = () => !!(v.cena && v.cena.plano);
    const fechado = () => (ehCorrer() ? Cena.posicoesFechadas(v.cena) : v.cena.folhas.map(() => 0));
    const aberto = () => (ehCorrer() ? Cena.posicoesAbertas(v.cena) : v.cena.folhas.map(() => 1));
    const posesAtuais = estado => (ehCorrer() ? Cena.poses(v.cena, null, estado) : Cena.poses(v.cena, estado));
    const igual = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 0.5 / (ehCorrer() ? 1 : 1000));
    const estaAberta = () => igual(v.anim ? v.anim.para : v.estado, aberto());

    function aplicarPoses() {
      if (!v.cena || !v.cena.ok) return;
      posesAtuais(v.estado).forEach((p, i) => {
        const { pivo, dentro } = v.folhas[i], o = v.cena.folhas[i].origem;
        pivo.rotation.set(0, 0, 0);
        if (p.tipo === 'girar') {
          pivo.position.set(p.pivo[0], p.pivo[1], p.pivo[2]);
          dentro.position.set(o[0] - p.pivo[0], o[1] - p.pivo[1], o[2] - p.pivo[2]);
          pivo.rotation[p.eixo] = p.angulo * Math.PI / 180;
        } else {
          pivo.position.set(p.dx, p.dy, p.dz);
          dentro.position.set(o[0], o[1], o[2]);
        }
      });
    }

    function opcoesDe(select, itens, escolhido) {
      select.replaceChildren(...itens.map(([idOpcao, texto]) => el('option', { texto, attrs: { value: idOpcao } })));
      select['value'] = escolhido;
    }

    function reconstruir() {
      v.cena = Cena.montar(s.dados, escolhas);
      avisos.textContent = v.cena.ok ? v.cena.avisos.join(' ') : v.cena.motivo;
      if (!v.cena.ok) { soltarGrupo(); pedirQuadro(); return; }
      const c = v.cena, n = c.folhas.length;
      // mesma quantidade de folhas: mantém o que já estava aberto
      v.anim = null;
      if (v.estado.length !== n) v.estado = fechado();
      escolhas.cenario = c.cenario;
      linhaCenarios.replaceChildren(...c.cenarios.map(id => {
        const b = botao(ROTULO_CENARIO[id], () => { escolhas.cenario = id; reconstruir(); v.az = v.cena.vista.az; v.el = v.cena.vista.el; enquadrar(); });
        marcar(b, id === c.cenario);
        return b;
      }));
      grupoAbertura.hidden = !c.aberturas.length;
      opcoesDe(selAbertura, c.aberturas.map(a => [a.id, a.rotulo]), c.abertura || '');
      grupoFolha.hidden = c.folhasEscolhiveis < 2;
      opcoesDe(selFolha, Array.from({ length: c.folhasEscolhiveis }, (_, i) => [String(i), `Folha ${i + 1}`]), String(escolhas.folha));
      const giroSimples = s.dados.frente === 'Porta de giro' && n === 1;
      const correrSimples = s.dados.frente === 'Porta de Correr' && n === 1;
      bInverter.hidden = !(giroSimples || correrSimples);
      bOutro.hidden = c.cenario !== 'divisoria';
      const semMovimento = s.dados.frente === 'Porta de Correr' && !c.aberturas.length;
      bAbrir.disabled = semMovimento;
      construir();
      atualizarControles();
      pedirQuadro();
    }

    function atualizarControles() {
      bAbrir.textContent = v.cena && v.cena.ok && estaAberta() ? 'Fechar' : 'Abrir';
    }

    function animar(para) {
      v.anim = { de: v.estado.slice(), para, inicio: null };
      atualizarControles();
      pedirQuadro();
    }

    selAbertura.addEventListener('change', () => {
      escolhas.abertura = selAbertura['value']; escolhas.invertido = false;
      v.estado = []; // abertura nova começa fechada
      reconstruir();
    });
    selFolha.addEventListener('change', () => { escolhas.folha = Number(selFolha['value']); reconstruir(); });

    // ----- câmera -----
    function tamanho() {
      const r = palco.getBoundingClientRect();
      return { w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) };
    }
    function enquadrar() {
      if (!v.cena || !v.cena.ok) return;
      const t = tamanho();
      v.distBase = D3.distanciaEnquadrar(v.cena.limites, FOV, t.w / t.h) * 1.08;
      v.dist = v.distBase;
      pedirQuadro();
    }
    function vista(az, elevacao) { v.az = az; v.el = elevacao; v.dist = v.distBase; pedirQuadro(); }
    function ajustar() {
      const t = tamanho();
      renderer.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, 2));
      renderer.setSize(t.w, t.h, false);
      tela.style.width = '100%'; tela.style.height = '100%';
      camera.aspect = t.w / t.h;
      camera.updateProjectionMatrix();
    }

    function desenhar(agora) {
      v.raf = 0;
      if (s.fechado) return;
      if (v.anim) {
        if (v.anim.inicio === null) v.anim.inicio = agora;
        const k = limitar((agora - v.anim.inicio) / DURACAO_MS, 0, 1), suave = k * k * (3 - 2 * k);
        v.estado = v.anim.de.map((de, i) => de + (v.anim.para[i] - de) * suave);
        if (k >= 1) v.anim = null;
        aplicarPoses();
        atualizarControles();
      }
      if (v.cena && v.cena.ok) {
        // armário e vão são vistos de um lado só da parede; a divisória, de qualquer lado
        if (v.cena.cenario !== 'divisoria') v.az = limitar(v.az, -78, 78);
        const alvo = v.cena.limites.centro, p = D3.posicaoCamera(alvo, v.az, v.el, v.dist);
        camera.position.set(p.x, Math.max(p.y, 150), p.z);
        camera.lookAt(alvo.x, alvo.y, alvo.z);
      }
      renderer.render(mundo, camera);
      if (v.anim) pedirQuadro();
    }
    function pedirQuadro() { if (!v.raf && !s.fechado) v.raf = requestAnimationFrame(desenhar); }

    // ----- ponteiro: segurar uma folha e arrastar move a folha (como com a mão); fora dela gira a vista; pinça/roda aproxima -----
    const dedos = new Map();
    let toque = null, mao = null;
    tela.style.touchAction = 'none';

    function sobPonteiro(e) {
      if (!v.grupo || !v.cena || !v.cena.ok) return null;
      const r = tela.getBoundingClientRect();
      const raio = new T.Raycaster();
      raio.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const acerto = raio.intersectObject(v.grupo, true).find(h => h.object.isMesh);
      const i = acerto ? acerto.object.userData.folha : undefined;
      return i === undefined ? null : { i, ponto: [acerto.point.x, acerto.point.y, acerto.point.z] };
    }
    function naTela(p) {
      const q = new T.Vector3(p[0], p[1], p[2]).project(camera), r = tela.getBoundingClientRect();
      return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height];
    }
    function segurar(e) {
      if (bAbrir.disabled) return null;
      const h = sobPonteiro(e);
      if (!h) return null;
      v.anim = null;
      const base = { i: h.i, x: e.clientX, y: e.clientY, de: v.estado[h.i] };
      if (ehCorrer()) { // quantos pixels valem 100 mm de trilho, no ponto segurado
        const a = naTela(h.ponto), b = naTela([h.ponto[0] + 100, h.ponto[1], h.ponto[2]]);
        return { ...base, eixo: [b[0] - a[0], b[1] - a[1]] };
      }
      const pose = posesAtuais(v.estado)[h.i];
      const desfeita = pose.tipo === 'girar' ? { ...pose, angulo: -pose.angulo } : { ...pose, dx: -pose.dx, dy: -pose.dy, dz: -pose.dz };
      const fechadoNoPonto = Cena.aplicarPose(h.ponto, desfeita);
      const caminho = Array.from({ length: 41 }, (_, k) => naTela(Cena.aplicarPose(fechadoNoPonto, posesAtuais(v.estado.map(() => k / 40))[h.i])));
      return { ...base, caminho };
    }
    function arrastarFolha(e) {
      const d = [e.clientX - mao.x, e.clientY - mao.y];
      if (ehCorrer()) {
        const q = mao.eixo[0] * mao.eixo[0] + mao.eixo[1] * mao.eixo[1];
        if (q > 0) v.estado = Cena.arrastarCorrer(v.cena, v.estado, mao.i, mao.de + (d[0] * mao.eixo[0] + d[1] * mao.eixo[1]) / q * 100);
      } else {
        v.estado = v.estado.slice();
        v.estado[mao.i] = Cena.arrastarArco(mao.caminho, d, mao.de);
      }
      aplicarPoses();
      atualizarControles();
    }
    function tocarFolha(i) { // toque curto: abre ou fecha só aquela folha
      const para = v.estado.slice(), f = fechado()[i];
      const destino = Math.abs(v.estado[i] - f) < (ehCorrer() ? 1 : 0.01) ? aberto()[i] : f;
      para[i] = ehCorrer() ? Cena.arrastarCorrer(v.cena, v.estado, i, destino)[i] : destino;
      animar(para);
    }

    tela.addEventListener('pointerdown', e => {
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      mao = dedos.size === 1 ? segurar(e) : null;
      toque = dedos.size === 1 ? { x: e.clientX, y: e.clientY, andou: 0 } : null;
      if (mao) tela.style.cursor = 'grabbing';
      try { tela.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ }
    });
    tela.addEventListener('pointermove', e => {
      const ant = dedos.get(e.pointerId);
      if (!ant) { tela.style.cursor = !bAbrir.disabled && sobPonteiro(e) ? 'grab' : 'move'; return; }
      if (toque) toque.andou = Math.max(toque.andou, Math.hypot(e.clientX - toque.x, e.clientY - toque.y));
      const distancia = () => { const [a, b] = Array.from(dedos.values()); return Math.hypot(a.x - b.x, a.y - b.y); };
      if (dedos.size === 2) {
        const antes = distancia();
        dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const depois = distancia();
        if (antes > 0 && depois > 0) v.dist = limitar(v.dist * antes / depois, v.distBase * 0.3, v.distBase * 2.5);
      } else {
        dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (mao) { if (toque && toque.andou >= 6) arrastarFolha(e); }
        else {
          v.az -= (e.clientX - ant.x) * 0.4;
          v.el = limitar(v.el + (e.clientY - ant.y) * 0.3, -5, 75);
        }
      }
      pedirQuadro();
    });
    const soltar = e => {
      dedos.delete(e.pointerId);
      if (e.type === 'pointerup' && mao && toque && toque.andou < 6) tocarFolha(mao.i);
      mao = null; toque = null;
      tela.style.cursor = 'grab';
    };
    tela.addEventListener('pointerup', soltar);
    tela.addEventListener('pointercancel', soltar);
    tela.addEventListener('wheel', e => {
      e.preventDefault();
      v.dist = limitar(v.dist * (e.deltaY > 0 ? 1.1 : 0.9), v.distBase * 0.3, v.distBase * 2.5);
      pedirQuadro();
    }, { passive: false });

    reconstruir();
    if (v.cena.ok) { v.az = v.cena.vista.az; v.el = v.cena.vista.el; }
    ajustar();
    enquadrar();
    if (typeof ResizeObserver === 'function') {
      v.obs = new ResizeObserver(() => { ajustar(); pedirQuadro(); });
      v.obs.observe(palco);
    }
  }

  return { abrir, fechar };
});
