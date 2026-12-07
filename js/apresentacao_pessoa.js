// ==========================================================================
// Pessoa realista da apresentação 3D (modelos Microsoft Rocketbox, MIT, convertidos para modelos3d/).
// O arquivo de cada pessoa é um <script> de dados, carregado só com o 3D aberto; se falhar, a apresentação
// continua com o boneco. Spec: docs/superpowers/specs/2026-12-03-pessoa-realista-design.md
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ApresentacaoPessoa = lib;
})(typeof self !== 'undefined' ? self : this, function (raiz) {
  'use strict';

  const VERSAO = '202612040600';
  const PESSOAS = [['homem', 'Homem'], ['mulher', 'Mulher']].map(([id, rotulo]) => ({ id, rotulo, arquivo: `modelos3d/pessoa-${id}.js?v=${VERSAO}` }));
  const escolhida = id => (PESSOAS.some(p => p.id === id) ? id : PESSOAS[0].id);

  const ALTURA_TRONCO = 1180; // centro do tronco do boneco (apresentacao_cena.js), contado do piso
  function posicao(partes) {
    const t = (partes || []).find(p => p.id === 'pessoa-tronco');
    return t ? { x: t.x, y: t.y - ALTURA_TRONCO, z: t.z } : null;
  }

  function bytes(texto) {
    if (typeof atob !== 'function') return Uint8Array.from(Buffer.from(texto, 'base64')).buffer;
    const bruto = atob(texto), v = new Uint8Array(bruto.length);
    for (let i = 0; i < bruto.length; i++) v[i] = bruto.charCodeAt(i);
    return v.buffer;
  }
  function malha(m, texturas) {
    const posicoes = Float32Array.from(new Int16Array(bytes(m.p)), n => n / 10);
    const normais = Float32Array.from(new Int8Array(bytes(m.n)), n => n / 127);
    const uvs = new Float32Array(bytes(m.uv));
    const indices = new (m.i32 ? Uint32Array : Uint16Array)(bytes(m.i));
    const n = posicoes.length / 3;
    const certa = Number.isInteger(n) && n > 0 && normais.length === n * 3 && uvs.length === n * 2
      && indices.length > 0 && indices.length % 3 === 0 && indices.every(i => i < n)
      && String(texturas[m.textura] || '').startsWith('data:image/');
    return certa ? { posicoes, normais, uvs, indices, textura: m.textura, recorte: !!m.recorte } : null;
  }
  function decodificar(dados) {
    if (!dados || dados.versao !== 1 || !Array.isArray(dados.malhas) || !dados.malhas.length) return null;
    try {
      const malhas = dados.malhas.map(m => malha(m, dados.texturas || {}));
      return malhas.every(Boolean) ? { malhas, texturas: dados.texturas } : null;
    } catch (_) { return null; }
  }

  const registrados = new Map();
  const registrar = (id, dados) => { registrados.set(id, dados); };

  function carregador(documento) {
    const pedidos = new Map();
    return function carregar(id) {
      const pessoa = PESSOAS.find(p => p.id === escolhida(id));
      if (!pedidos.has(pessoa.id)) {
        pedidos.set(pessoa.id, new Promise(resolver => {
          const script = documento.createElement('script');
          const falhar = () => { pedidos.delete(pessoa.id); script.remove(); resolver(null); };
          script.src = pessoa.arquivo;
          script.onerror = falhar;
          script.onload = () => { const lido = decodificar(registrados.get(pessoa.id)); if (lido) resolver(lido); else falhar(); };
          documento.head.appendChild(script);
        }));
      }
      return pedidos.get(pessoa.id);
    };
  }

  // grupo do Three com os pés na origem; as texturas ficam no cache de quem chama (userData.manter)
  function montar(T, dados, opcoes) {
    const { cache = new Map(), aoCarregar, srgb = true } = opcoes || {};
    const textura = nome => {
      if (!cache.has(nome)) {
        const t = new T.TextureLoader().load(dados.texturas[nome], () => { if (aoCarregar) aoCarregar(); });
        if (srgb) t.encoding = T.sRGBEncoding;
        t.anisotropy = 8;
        t.userData = { ...t.userData, manter: true };
        cache.set(nome, t);
      }
      return cache.get(nome);
    };
    const grupo = new T.Group();
    dados.malhas.forEach(m => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(m.posicoes, 3));
      g.setAttribute('normal', new T.BufferAttribute(m.normais, 3));
      g.setAttribute('uv', new T.BufferAttribute(m.uvs, 2));
      g.setIndex(new T.BufferAttribute(m.indices, 1));
      const material = new T.MeshStandardMaterial({ map: textura(m.textura), roughness: 0.85, metalness: 0,
        ...(m.recorte ? { alphaTest: 0.5, side: T.DoubleSide } : {}) });
      const peca = new T.Mesh(g, material);
      peca.castShadow = true; peca.receiveShadow = true;
      peca.userData.pessoa = true;
      grupo.add(peca);
    });
    return grupo;
  }

  return { PESSOAS, escolhida, posicao, decodificar, registrar, carregador, montar };
});
