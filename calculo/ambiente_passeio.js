// ==========================================================================
// Ambientes importados do 3D: PASSEIO em primeira pessoa (PURO): o que barra a pessoa, como ela anda (desliza ao
// longo do obstáculo), onde começa, e que paredes tapam a vista de quem gira a cena por fora.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('../js/apresentacao_cena.js') : null, raiz);
  if (noNode) module.exports = lib;
  else raiz.AmbientePasseio = lib;
})(typeof self !== 'undefined' ? self : this, function (CenaNode, raiz) {
  'use strict';

  const RAIO = 170, OLHOS = 1600, PASSO = 100;
  const CORPO = [100, OLHOS]; // só barra o que cruza esta faixa de altura
  const SEM_BARRAR = ['piso', 'forro', 'pessoa'];

  const limites = p => ({ x1: p.x - p.w / 2, x2: p.x + p.w / 2, y1: p.y - p.h / 2, y2: p.y + p.h / 2, z1: p.z - p.d / 2, z2: p.z + p.d / 2 });
  const naAltura = b => Math.min(b.y2, CORPO[1]) - Math.max(b.y1, CORPO[0]) > 1;

  const obstaculos = (pecas, folhas) => pecas.filter(p => !SEM_BARRAR.includes(p.papel)).map(limites).concat(folhas || [])
    .filter(naAltura).map(({ x1, x2, z1, z2 }) => ({ x1, x2, z1, z2 }));

  // envolvente de cada folha na pose atual
  function folhasPosadas(cena, poses) {
    const Cena = CenaNode || raiz.ApresentacaoCena;
    return cena.folhas.map((f, i) => {
      const todas = f.caixas.map(limites);
      const faixa = e => [Math.min(...todas.map(b => b[`${e}1`])), Math.max(...todas.map(b => b[`${e}2`]))];
      const [xs, ys, zs] = ['x', 'y', 'z'].map(faixa);
      const cantos = [];
      xs.forEach(x => ys.forEach(y => zs.forEach(z => cantos.push(Cena.aplicarPose([f.origem[0] + x, f.origem[1] + y, f.origem[2] + z], poses[i])))));
      const de = k => [Math.min(...cantos.map(c => c[k])), Math.max(...cantos.map(c => c[k]))];
      const [a, b, c] = [de(0), de(1), de(2)];
      return { x1: a[0], x2: a[1], y1: b[0], y2: b[1], z1: c[0], z2: c[1] };
    });
  }

  const livre = (pos, obs) => !obs.some(o => {
    const dx = pos.x - Math.max(o.x1, Math.min(pos.x, o.x2)), dz = pos.z - Math.max(o.z1, Math.min(pos.z, o.z2));
    return dx * dx + dz * dz < RAIO * RAIO;
  });

  function andar(pos, dx, dz, obs) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / PASSO));
    let { x, z } = pos;
    for (let i = 0; i < n; i++) { // um eixo por vez: encostado num obstáculo, a pessoa desliza
      if (livre({ x: x + dx / n, z }, obs)) x += dx / n;
      if (livre({ x, z: z + dz / n }, obs)) z += dz / n;
    }
    return { x, z };
  }

  // o próprio ponto, ou o livre mais próximo (a pessoa nunca começa presa)
  function partida(pos, obs) {
    if (livre(pos, obs)) return { x: pos.x, z: pos.z };
    for (let r = PASSO; r <= 5000; r += PASSO) {
      for (let a = 0; a < 360; a += 15) {
        const p = { x: pos.x + r * Math.sin(a * Math.PI / 180), z: pos.z + r * Math.cos(a * Math.PI / 180) };
        if (livre(p, obs)) return p;
      }
    }
    return { x: pos.x, z: pos.z };
  }

  // o segmento de a até b atravessa a caixa?
  function corta(a, b, c) {
    let t0 = 0, t1 = 1;
    return [['x', 0], ['y', 1], ['z', 2]].every(([e, k]) => {
      const d = b[k] - a[k], min = c[`${e}1`], max = c[`${e}2`];
      if (Math.abs(d) < 1e-9) return a[k] >= min && a[k] <= max;
      const [p, q] = [(min - a[k]) / d, (max - a[k]) / d].sort((m, n) => m - n);
      t0 = Math.max(t0, p); t1 = Math.min(t1, q);
      return t0 <= t1;
    });
  }

  // paredes e janelas entre quem olha e o vão (a da própria divisória, no plano z = 0, fica)
  function tapando(pecas, olho, alvo) {
    return new Set(pecas.filter(p => p.papel === 'parede' || p.papel === 'janela').filter(p => {
      const c = limites(p);
      return !(c.z1 <= 100 && c.z2 >= -100 && p.d <= 600) && corta(olho, alvo, c);
    }).map(p => p.id));
  }

  return { RAIO, OLHOS, obstaculos, folhasPosadas, livre, andar, partida, tapando };
});
