// ==========================================================================
// Gizmo de mover em 3 eixos (como no 3ds Max), comum ao montador de móveis (MDF) e à estrutura de alumínio.
//  PURA (testada no Node, sem DOM nem THREE): qual peça leva o gizmo, projeção do raio do ponteiro na reta do eixo,
//  qual seta está sob o raio (com tolerância), tamanho constante na tela e rótulos.
//  NAVEGADOR: montar(T, opcoes) devolve o grupo Three.js das setas, desenhado por cima de tudo.
// Eixos da cena (os mesmos das linhas de eixo do montador, "como no SketchUp"): x = largura (vermelho),
// y = altura, o vertical (azul), z = profundidade (verde). Seta sob o ponteiro (ou em arraste) = amarela.
// O gizmo só mostra e escolhe o eixo; quem move é a função de mover de sempre (Movel.mover / Estrutura.mover).
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.Gizmo3D = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // as mesmas cores das linhas de eixo (Montador3D.CORES.eixoLargura / eixoAltura / eixoProfundidade)
  const CORES = { x: '#d93025', y: '#2f7bf5', z: '#1e9e4a', destaque: '#ffd400', centro: '#e8eaed' };
  const VETORES = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };
  // Altura antes da largura nas exibições
  const ORDEM = ['y', 'x', 'z'];
  const NOMES = { y: 'altura', x: 'largura', z: 'profundidade' };
  const COMPRIMENTO_PX = 72;            // tamanho da seta na tela, qualquer que seja a distância da câmera
  const TOLERANCIA_PX = { mouse: 9, toque: 24 };
  const INICIO_SETA = 0.18;             // perto do centro as três setas se juntam: ali nenhuma é escolhida
  const MIN_ANGULO = 0.06;              // raio quase ao longo do eixo (seno): o ponto fugiria para o infinito

  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const soma = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
  const pe = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const norma = a => Math.sqrt(pe(a, a));
  const unit = a => { const n = norma(a); return n ? { x: a.x / n, y: a.y / n, z: a.z / n } : null; };
  const vetorDe = eixo => typeof eixo === 'string' ? VETORES[eixo] : unit(eixo);

  // a peça que leva o gizmo: UMA só escolhida (sem contar o fantasma), que se arrasta e não está bloqueada
  function pecaDoGizmo(caixas, arrastavel, caixaDaPeca) {
    const escolhidas = (caixas || []).filter(k => k.selecionada && !k.fantasma);
    const k = escolhidas[0];
    if (!k || escolhidas.some(q => q.id !== k.id || q.bloqueada ||
      (typeof arrastavel === 'function' && !arrastavel(q)))) return null;
    if (escolhidas.length === 1) return k;
    return caixaDaPeca ? caixaDaPeca(escolhidas, k.id) : null;
  }

  // Quanto o ponto (pontoInicial) anda ao longo do eixo para ficar sob o raio do ponteiro (mm, com sinal).
  // O raio corta o plano que contém o eixo e está o mais de frente possível para a câmera (normal = a parte da
  // direção do raio perpendicular ao eixo); o ponto de corte é projetado no eixo. null: raio ao longo do eixo ou plano atrás.
  function deslocamentoNoEixo(raioOrigem, raioDir, pontoInicial, eixo) {
    const a = vetorDe(eixo), d = unit(raioDir);
    if (!a || !d) return null;
    const n = soma(d, a, -pe(d, a)); // d sem a componente do eixo
    const nn = norma(n);
    if (nn < MIN_ANGULO) return null;
    const t = pe(sub(pontoInicial, raioOrigem), n) / pe(d, n);
    if (!Number.isFinite(t) || t <= 0) return null;
    return pe(sub(soma(raioOrigem, d, t), pontoInicial), a);
  }

  // menor distância entre o raio (s >= 0) e o segmento a-b; u = onde no segmento (0..1)
  function distanciaRaioSegmento(o, dir, a, b) {
    const d = unit(dir), e = sub(b, a), w = sub(o, a);
    const ee = pe(e, e), de = pe(d, e), dw = pe(d, w), ew = pe(e, w);
    const den = ee - de * de; // d é unitário
    const preso = v => Math.min(1, Math.max(0, v));
    let s, u;
    if (ee < 1e-12) { u = 0; s = Math.max(0, -dw); }
    else {
      // ótimo sem limites; depois, com u ou s presos, o outro se ajusta (problema convexo: poucas voltas bastam)
      u = preso(den > 1e-9 * ee ? (ew - de * dw) / den : 0);
      for (let i = 0; i < 4; i++) {
        s = Math.max(0, pe(sub(soma(a, e, u), o), d));
        u = preso(pe(sub(soma(o, d, s), a), e) / ee);
      }
      s = Math.max(0, pe(sub(soma(a, e, u), o), d));
    }
    const p = soma(o, d, s), q = soma(a, e, u);
    return { dist: norma(sub(p, q)), s, u };
  }

  // a seta (eixo) sob o raio: a mais perto dentro da tolerância (mm na distância do gizmo); só as dos eixos ativos
  function setaNoRaio(raioOrigem, raioDir, centro, comprimento, eixos, tolerancia) {
    let melhor = null;
    for (const eixo of eixos || []) {
      const v = VETORES[eixo];
      if (!v) continue;
      const r = distanciaRaioSegmento(raioOrigem, raioDir, soma(centro, v, comprimento * INICIO_SETA), soma(centro, v, comprimento));
      if (r.dist <= tolerancia && (!melhor || r.dist < melhor.dist)) melhor = { eixo, dist: r.dist };
    }
    return melhor ? melhor.eixo : null;
  }

  // mm por pixel no ponto do gizmo: câmera ortográfica (altura da vista em mm) ou em perspectiva (fov em graus)
  function mmPorPixel({ ortografica, alturaMm, alturaPx, fov, zoom = 1, distancia }) {
    const h = Math.max(1, alturaPx || 1);
    if (ortografica) return alturaMm / h;
    return 2 * distancia * Math.tan(fov * Math.PI / 360) / (Math.max(zoom, 1e-6) * h);
  }

  // rótulo do modo: parado sobre a seta ('mover' | 'copiar') ou em arraste ('movendo' | 'copiando')
  function rotulo(eixo, modo = 'mover') {
    const verbo = { mover: 'Mover', copiar: 'Copiar', movendo: 'Movendo', copiando: 'Copiando' }[modo] || 'Mover';
    return NOMES[eixo] ? `${verbo} na ${NOMES[eixo]}` : null;
  }

  // ---------------------------------------------------------------- navegador
  // { centro, comprimento (mm), ativos: ['x', 'y'], destaque: 'x' | null }: setas dos três eixos; a de eixo que a
  // peça não anda fica apagada (e não é escolhida). Por cima de tudo: depthTest desligado e renderOrder alto.
  function montar(T, { centro, comprimento, ativos, destaque }) {
    const g = new T.Group();
    g.position.set(centro.x, centro.y, centro.z);
    const L = comprimento, raio = L * 0.028, ponta = L * 0.24, raioPonta = L * 0.085;
    const material = (cor, ativo) => new T.MeshBasicMaterial({ color: new T.Color(cor), depthTest: false, depthWrite: false, transparent: true, opacity: ativo ? 1 : 0.28 });
    for (const eixo of ['x', 'y', 'z']) {
      const ativo = (ativos || []).includes(eixo);
      const cor = ativo && destaque === eixo ? CORES.destaque : CORES[eixo];
      const seta = new T.Group();
      const haste = new T.Mesh(new T.CylinderGeometry(raio, raio, L - ponta, 10), material(cor, ativo));
      haste.position.y = (L - ponta) / 2;
      const cone = new T.Mesh(new T.ConeGeometry(raioPonta, ponta, 18), material(cor, ativo));
      cone.position.y = L - ponta / 2;
      seta.add(haste, cone);
      // o cilindro e o cone do Three.js nascem em pé (y): deitam para x e z
      if (eixo === 'x') seta.rotation.z = -Math.PI / 2;
      if (eixo === 'z') seta.rotation.x = Math.PI / 2;
      for (const m of [haste, cone]) { m.renderOrder = 40; m.userData.gizmo = eixo; }
      g.add(seta);
    }
    const meio = new T.Mesh(new T.SphereGeometry(raio * 2.4, 14, 10), material(CORES.centro, true));
    meio.renderOrder = 41;
    g.add(meio);
    return g;
  }

  return { CORES, VETORES, ORDEM, NOMES, COMPRIMENTO_PX, TOLERANCIA_PX, INICIO_SETA, pecaDoGizmo, deslocamentoNoEixo, distanciaRaioSegmento, setaNoRaio, mmPorPixel, rotulo, montar };
});
