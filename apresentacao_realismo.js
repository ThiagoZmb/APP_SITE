// ==========================================================================
// Apresentação 3D: REALISMO (luz, reflexo, texturas e sombra de contato). Só acabamento: não muda medida,
// posição nem movimento. Tudo é desenhado na hora (sem arquivo externo). A conversão de cor é feita só na cena
// da apresentação: a configuração global do Three fica como está, porque o outro 3D da tela a usa.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ApresentacaoRealismo = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // piso desenhado: [tipo, mm cobertos por um desenho, rugosidade]
  const PISOS = { 'piso-madeira': ['madeira', 1400, 0.42], 'piso-deck': ['deck', 1300, 0.62], 'piso-porcelanato': ['porcelanato', 900, 0.16] };
  const MADEIRAS = { madeira: [26, 42, 45], 'madeira-clara': [32, 40, 58], 'madeira-escura': [20, 40, 31] }; // matiz, saturação, luz

  function acabamento(c) {
    const m = c.material;
    if (!m) return {};
    if (PISOS[m]) return c.forma === 'plano' ? { piso: m } : {};
    if (MADEIRAS[m]) return { madeira: MADEIRAS[m], rugosidade: 0.45 };
    if (m === 'ceu') return { semTom: true };
    if (m === 'gesso') return c.forma === 'plano' && c.normal === '-y' ? { teto: true } : {};
    if (m === 'inox') return { metal: 1, rugosidade: 0.28, reflexo: 1.1 };
    if (m === 'preto') return { rugosidade: 0.18, reflexo: 0.9 };
    if (m === 'vidro-guarda') return { rugosidade: 0.02, reflexo: 1.6 };
    if (m === 'tecido' || m === 'almofada' || m === 'tapete') return { rugosidade: 1, reflexo: 0.22 };
    if (m === 'luz') return { brilho: 2.2 };
    return {};
  }

  // móvel do cenário Armário: nas cores de madeira (índices 1 e 2 da paleta) tem veios; no branco e no grafite é laca
  function acabamentoMovel(indiceCor) {
    return indiceCor === 1 || indiceCor === 2 ? { veios: true, rugosidade: 0.55, reflexo: 0.35 } : { veios: false, rugosidade: 0.34, reflexo: 0.55 };
  }

  // contorno no chão de cada móvel apoiado, para a sombra de contato
  function sombras(pecas) {
    const grupos = new Map();
    pecas.forEach(c => {
      if (!c.movelId) return;
      const g = grupos.get(c.movelId) || { movelId: c.movelId, x1: Infinity, x2: -Infinity, y1: Infinity, y2: -Infinity, z1: Infinity, z2: -Infinity };
      g.x1 = Math.min(g.x1, c.x - c.w / 2); g.x2 = Math.max(g.x2, c.x + c.w / 2);
      g.y1 = Math.min(g.y1, c.y - c.h / 2); g.y2 = Math.max(g.y2, c.y + c.h / 2);
      g.z1 = Math.min(g.z1, c.z - c.d / 2); g.z2 = Math.max(g.z2, c.z + c.d / 2);
      grupos.set(c.movelId, g);
    });
    return Array.from(grupos.values()).filter(g => g.y1 < 60 && g.y2 - g.y1 > 40);
  }

  // as cores do projeto são escritas como se vê na tela; com saída sRGB, a conta de luz precisa delas lineares
  function converter(objeto, sRGB) {
    objeto.traverse(o => {
      [].concat(o.material || []).forEach(m => {
        m.userData = m.userData || {};
        if (m.userData.linear) return;
        m.userData.linear = true;
        if (m.color) m.color.convertSRGBToLinear();
        if (m.emissive) m.emissive.convertSRGBToLinear();
        if (m.map) m.map.encoding = sRGB;
        m.needsUpdate = true;
      });
    });
  }

  // ----- desenhos (um canvas por tipo, guardado enquanto a página vive) -----
  const desenhos = new Map();
  function guardado(chave, lado, pintar) {
    if (!desenhos.has(chave)) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = lado;
      let semente = 11;
      pintar(cv.getContext('2d'), () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; });
      desenhos.set(chave, cv);
    }
    return desenhos.get(chave);
  }
  const tabuas = (base, quantas) => guardado(`madeira:${base}:${quantas}`, 1024, (g, sorte) => {
    const alt = 1024 / quantas;
    for (let i = 0; i < quantas; i++) {
      let x = -sorte() * 700;
      while (x < 1024) {
        const comp = 420 + sorte() * 520, tom = (sorte() - 0.5) * 22;
        g.fillStyle = `hsl(${base[0] + (sorte() - 0.5) * 4}, ${base[1]}%, ${base[2] + tom * 0.45}%)`; g.fillRect(x, i * alt, comp, alt);
        for (let k = 0; k < 46; k++) { // veios
          const y = i * alt + sorte() * alt, amp = sorte() * 5;
          g.strokeStyle = `rgba(${sorte() > 0.3 ? '70,40,18' : '255,225,185'},${0.05 + sorte() * 0.13})`;
          g.lineWidth = 0.6 + sorte() * 1.8; g.beginPath();
          for (let p = 0; p <= comp; p += 30) g.lineTo(x + p, y + Math.sin(p / 90 + k) * amp);
          g.stroke();
        }
        g.fillStyle = 'rgba(35,18,6,.45)'; g.fillRect(x, i * alt, 2, alt);
        x += comp;
      }
      g.fillStyle = 'rgba(35,18,6,.42)'; g.fillRect(0, i * alt, 1024, 2);
    }
  });
  // folha de madeira do móvel: veios contínuos, em tom neutro (a cor escolhida multiplica)
  const folhaDeMadeira = () => guardado('folha-madeira', 512, (g, sorte) => {
    g.fillStyle = '#dedad4'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 170; i++) {
      const y = sorte() * 512, amp = 1 + sorte() * 5, fase = sorte() * 6, voltas = 1 + Math.floor(sorte() * 3); // voltas inteiras: o desenho se repete sem emenda
      g.strokeStyle = `rgba(${sorte() > 0.35 ? '95,62,36' : '255,250,240'},${0.07 + sorte() * 0.2})`;
      g.lineWidth = 0.6 + sorte() * 2.6; g.beginPath();
      for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin(x / 512 * Math.PI * 2 * voltas + fase) * amp);
      g.stroke();
    }
  });
  const porcelanato = () => guardado('porcelanato', 1024, (g, sorte) => {
    g.fillStyle = '#d9d4cb'; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 900; i++) {
      const x = sorte() * 1024, y = sorte() * 1024, r = 8 + sorte() * 70, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${sorte() > 0.5 ? '255,255,250' : '150,140,125'},${0.05 + sorte() * 0.07})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 14; i++) {
      let x = sorte() * 1024, y = sorte() * 1024;
      g.strokeStyle = `rgba(120,110,98,${0.08 + sorte() * 0.1})`; g.lineWidth = 0.7 + sorte(); g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 22; k++) { x += 18 + sorte() * 14; y += (sorte() - 0.45) * 30; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = 'rgba(90,82,72,.4)'; g.fillRect(0, 0, 1024, 3); g.fillRect(0, 0, 3, 1024);
  });
  const mancha = () => guardado('mancha', 256, g => {
    for (let i = 0; i < 24; i++) { g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(20 + i * 2.4, 20 + i * 2.4, 216 - i * 4.8, 216 - i * 4.8); }
  });
  const PINTAR_PISO = { madeira: () => tabuas([28, 42, 46], 8), deck: () => tabuas([24, 30, 40], 10), porcelanato };

  // sala clara com janela e luminárias: é o que aparece refletido no alumínio e no vidro
  // comJanela: lado de quem olha ganha janela, cortina e móvel, para espelho e Reflecta terem o que refletir
  function ambienteDeReflexo(T, renderer, comJanela) {
    const c = new T.Scene(), cor = (hex, forca) => new T.Color(hex).convertSRGBToLinear().multiplyScalar(forca);
    c.add(new T.Mesh(new T.BoxGeometry(20, 8, 20), new T.MeshBasicMaterial({ color: cor('#77706a', 1), side: T.BackSide })));
    const painel = (w, h, x, y, z, hex, forca) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: cor(hex, forca), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); c.add(m);
    };
    painel(9, 5, 0, 0.8, -9.9, '#cfe4ff', 3.2);   // janela grande
    painel(1.2, 5, -3, 0.8, -9.8, '#3a3430', 1);  // montantes: dão o risco no reflexo
    painel(1.2, 5, 3.2, 0.8, -9.8, '#3a3430', 1);
    painel(3, 3, 9.9, 1, 3, '#fff2dc', 2.2);
    painel(2.5, 2.5, -4, 3.95, 2, '#fff6e6', 3);
    painel(2.5, 2.5, 4, 3.95, -2, '#fff6e6', 3);
    painel(20, 20, 0, -3.9, 0, '#6b5a48', 1);
    if (comJanela) {
      painel(3.2, 5.6, -4.2, 0.2, 9.8, '#eef4ff', 2.6);                                   // janela
      [-5.3, -4.2, -3.1].forEach(x => painel(0.22, 5.6, x, 0.2, 9.7, '#4a423c', 1));      // montantes
      painel(1.5, 6.4, -1.7, 0.2, 9.8, '#e9e2d6', 1.1);                                   // cortina
      painel(0.35, 6.4, 1.2, 0.2, 9.8, '#fff2dc', 1.8);                                   // faixa de luz
      painel(3.4, 2.6, 4.6, -2.2, 9.8, '#3d2f25', 1);                                     // móvel escuro
      painel(2.2, 1.8, 4.6, 0.9, 9.8, '#cdbfae', 1);                                      // quadro
    }
    const gerador = new T.PMREMGenerator(renderer);
    const alvo = gerador.fromScene(c, 0.02);
    gerador.dispose();
    c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return alvo;
  }

  // superfície do cadastro: o espelho precisa de reflexo forte, senão a sala refletida o escurece como um vidro fumê
  const reflexoDoCadastro = (m, padrao) => (m.metalness >= 0.95 && m.roughness <= 0.2 ? 2.2 : padrao);

  // prepara renderizador e luzes; null = aparelho não dá conta, e a cena fica como sempre foi
  function criar(T, { renderer, mundo, sol, lado, leve } = {}) {
    let alvo;
    try { alvo = ambienteDeReflexo(T, renderer); } catch (_) { return null; }
    const env = alvo.texture, sRGB = T.sRGBEncoding;
    let alvoVidro = null; // criado só se algum vidro pedir reflexo
    const envVidro = () => (alvoVidro || (alvoVidro = ambienteDeReflexo(T, renderer, true))).texture;
    renderer.outputEncoding = sRGB;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    mundo.environment = env;
    const linear = (c, hex) => c.set(hex).convertSRGBToLinear();
    mundo.children.filter(o => o.isHemisphereLight).forEach(h => { h.intensity = 0.28; linear(h.color, '#eaf2ff'); linear(h.groundColor, '#7a6652'); });
    linear(sol.color, '#fff0dc'); sol.intensity = 1.25;
    sol.shadow.mapSize.set(leve ? 2048 : 4096, leve ? 2048 : 4096);
    linear(lado.color, '#dce8ff'); lado.intensity = 0.18;

    const textura = (cv, rx, ry) => {
      const t = new T.CanvasTexture(cv);
      t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry);
      t.encoding = sRGB; t.anisotropy = 16;
      return t;
    };
    const trocarDesenho = (m, t) => { if (m.map) m.map.dispose(); m.map = t; m.color.set('#ffffff'); };

    function peca(c, malha) {
      const m = malha.material, a = acabamento(c);
      if (a.piso) {
        const [tipo, mm, rugosidade] = PISOS[a.piso];
        trocarDesenho(m, textura(PINTAR_PISO[tipo](), c.w / mm, c.d / mm)); m.roughness = rugosidade; m.envMapIntensity = 0.55;
      } else if (a.madeira) trocarDesenho(m, textura(tabuas(a.madeira, 3), Math.max(c.w, c.d) / 900, Math.max(0.3, c.h / 600)));
      if (a.semTom) m.toneMapped = false;
      if (a.teto && m.emissive) m.emissive.setRGB(0.24, 0.245, 0.25);
      if (a.rugosidade !== undefined) m.roughness = a.rugosidade;
      if (a.metal !== undefined) m.metalness = a.metal;
      if (a.reflexo !== undefined) m.envMapIntensity = a.reflexo;
      if (a.brilho) m.color.multiplyScalar(a.brilho);
      m.needsUpdate = true;
    }

    function sombra(grupo, x1, x2, z1, z2, forca, deQuem) {
      const p = new T.Mesh(new T.PlaneGeometry((x2 - x1) * 1.25, (z2 - z1) * 1.25),
        new T.MeshBasicMaterial({ map: new T.CanvasTexture(mancha()), transparent: true, opacity: forca, depthWrite: false }));
      p.rotation.x = -Math.PI / 2; p.position.set((x1 + x2) / 2, 14, (z1 + z2) / 2);
      p.raycast = () => {};
      if (deQuem) p.userData.sombraDe = deQuem; // anda junto quando o móvel é arrastado
      grupo.add(p);
      return p;
    }
    // sombra de contato que muda de lugar (armário arrastado); sem contorno no chão (suspenso), some
    function apoio(grupo) {
      const p = sombra(grupo, -0.5, 0.5, -0.5, 0.5, 0.6);
      converter(p, sRGB);
      return onde => {
        p.visible = !!onde;
        if (!onde) return;
        p.position.set((onde.x1 + onde.x2) / 2, 14, (onde.z1 + onde.z2) / 2);
        p.scale.set(onde.x2 - onde.x1, onde.z2 - onde.z1, 1);
      };
    }

    // madeira do cadastro: tábuas em tom neutro, multiplicadas pela cor (peça sem coordenada de desenho fica lisa)
    function veios(o) {
      const g = o.geometry;
      if (!g.attributes.uv) return;
      const p = g.parameters || {};
      o.material.map = textura(tabuas([30, 6, 86], 3), Math.max(1, (p.width || 900) / 900), Math.max(1, (p.height || 600) / 600));
      o.material.needsUpdate = true;
    }

    function veiosDeMovel(o) {
      const g = o.geometry;
      if (!g.attributes.uv) return;
      const p = g.parameters || {};
      o.material.map = textura(folhaDeMadeira(), Math.max(0.5, (p.width || 900) / 900), Math.max(0.5, (p.height || 600) / 700));
      o.material.needsUpdate = true;
    }

    // alumínio com reflexo contido (a cor do acabamento manda) e vidro com reflexo por cima da transparência
    function porta(folha) {
      const vidros = [], feitos = new Set();
      folha.dentro.traverse(o => {
        if (!o.isMesh) return;
        const m = o.material;
        if (o.userData.madeira) veios(o);
        if (o.userData.reflexo !== undefined && !o.userData.biblioteca) m.envMap = envVidro();
        if (m.transparent) vidros.push(o);
        else if (o.userData.reflexo !== undefined && !o.userData.biblioteca) m.envMapIntensity = o.userData.reflexo; // espelho e pintado
        else if (o.userData.biblioteca) m.envMapIntensity = reflexoDoCadastro(m, 0.8); // superfície do cadastro: não é substituída
        else if (m.metalness >= 0.25 && m.metalness <= 0.5) { m.metalness = 0.55; m.roughness = 0.38; m.envMapIntensity = 0.8; }
      });
      vidros.forEach(o => {
        const m = o.material;
        if (!feitos.has(m)) {
          feitos.add(m); m.envMapIntensity = reflexoDoCadastro(m, 0.6);
          if (!o.userData.biblioteca && o.userData.reflexo !== undefined) m.envMapIntensity = o.userData.reflexo; // Reflecta
          else if (!o.userData.biblioteca) { m.roughness = Math.min(m.roughness, 0.1); if (m.opacity < 0.5) m.opacity *= 0.78; }
        }
        const brilho = new T.Mesh(o.geometry, new T.MeshStandardMaterial({ color: 0x000000, roughness: 0.015, metalness: 0, envMap: o.userData.reflexo !== undefined && !o.userData.biblioteca ? envVidro() : env, envMapIntensity: o.userData.reflexo !== undefined && !o.userData.biblioteca ? 0.35 : 1.15,
          transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
        brilho.material.userData.linear = true;
        brilho.position.copy(o.position); brilho.quaternion.copy(o.quaternion); brilho.renderOrder = 4;
        brilho.userData = { ...o.userData };
        brilho.raycast = () => {};
        o.parent.add(brilho);
      });
    }

    function construido({ grupo, pecas, porId, folhas }) {
      converter(grupo, sRGB);
      grupo.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.envMapIntensity = 0.38; });
      pecas.forEach(c => {
        const o = porId.get(c.id);
        if (o && o.isMesh && c.material) peca(c, o);
      });
      sombras(pecas).forEach(g => sombra(grupo, g.x1, g.x2, g.z1, g.z2, 0.72, g.movelId));
      pecas.filter(c => c.papel === 'detalhe' && c.y - c.h / 2 < 20 && c.h > 100 && c.w < 2000)
        .forEach(c => sombra(grupo, c.x - c.w / 2, c.x + c.w / 2, c.z - c.d / 2, c.z + c.d / 2, 0.6));
      folhas.forEach(porta);
    }

    // piso e móvel do cenário Armário (chamado depois de construido)
    function armario({ porId, pecas, piso, corMovel }) {
      const movel = acabamentoMovel(corMovel);
      pecas.forEach(c => {
        const ehPiso = c.id === 'piso';
        if (ehPiso ? piso === 'liso' : !c.id.startsWith('movel-')) return;
        const o = porId.get(c.id);
        if (!o) return;
        o.traverse(m => {
          if (!m.isMesh) return;
          if (ehPiso) {
            peca({ material: `piso-${piso}`, forma: 'plano', w: c.w, d: c.d }, m);
            // com o sol de lado, o piso muito polido vira um clarão que disputa com a porta
            m.material.roughness = piso === 'porcelanato' ? 0.52 : 0.62; m.material.envMapIntensity = piso === 'porcelanato' ? 0.18 : 0.28;
            return;
          }
          if (movel.veios) veiosDeMovel(m);
          m.material.roughness = movel.rugosidade;
          m.material.envMapIntensity = movel.reflexo;
        });
      });
    }

    return { construido, armario, apoio, converter: o => converter(o, sRGB), liberar: () => { alvo.dispose(); if (alvoVidro) alvoVidro.dispose(); } };
  }

  return { acabamento, acabamentoMovel, sombras, converter, reflexoDoCadastro, criar };
});
