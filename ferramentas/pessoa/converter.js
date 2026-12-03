// Ferramenta (não vai para as páginas): converte um avatar Rocketbox (FBX + texturas TGA) no arquivo de
// dados de modelos3d/. Roda no navegador com three 0.147 (THREE, FBXLoader). Ver LEIA-ME.txt.
(function (raiz) {
  'use strict';
  const ALTURA = 1700; // mm
  // para onde cada osso passa a apontar (x é espelhado pelo lado do osso)
  const POSE = [['UpperArm', 'Forearm', [0.13, -1, 0]], ['Forearm', 'Hand', [0.05, -1, 0.1]]];

  function baixarBracos(grupo) {
    const osso = nome => grupo.getObjectByName(nome);
    for (const lado of ['L', 'R']) {
      for (const [de, ate, alvo] of POSE) {
        grupo.updateMatrixWorld(true);
        const a = osso(`Bip01_${lado}_${de}`), b = osso(`Bip01_${lado}_${ate}`);
        const pa = a.getWorldPosition(new THREE.Vector3()), pb = b.getWorldPosition(new THREE.Vector3());
        const atual = pb.sub(pa).normalize();
        const novo = new THREE.Vector3(alvo[0] * Math.sign(pa.x), alvo[1], alvo[2]).normalize();
        const giro = new THREE.Quaternion().setFromUnitVectors(atual, novo);
        const mundo = a.getWorldQuaternion(new THREE.Quaternion()), pai = a.parent.getWorldQuaternion(new THREE.Quaternion());
        a.quaternion.copy(pai.invert().multiply(giro).multiply(mundo));
      }
    }
    grupo.updateMatrixWorld(true);
  }

  // posições e normais já deformadas pela pose, no sistema do mundo
  function assar(malha) {
    malha.skeleton.update();
    const pos = malha.geometry.attributes.position, nor = malha.geometry.attributes.normal;
    const n = pos.count, p = new Float32Array(n * 3), normais = new Float32Array(n * 3);
    const original = pos.array.slice(), v = new THREE.Vector3(), w = new THREE.Vector3();
    const deformar = (i, destino) => { destino.fromBufferAttribute(pos, i); malha.boneTransform(i, destino); return destino.applyMatrix4(malha.matrixWorld); };
    for (let i = 0; i < n; i++) deformar(i, v).toArray(p, i * 3);
    for (let i = 0; i < pos.array.length; i++) pos.array[i] = original[i] + nor.array[i];
    for (let i = 0; i < n; i++) deformar(i, w).sub(v.fromArray(p, i * 3)).normalize().toArray(normais, i * 3);
    pos.array.set(original);
    return { p, normais };
  }

  // TGA sem compressão (tipo 2), origem embaixo -> canvas de pé
  function lerTga(buffer) {
    const b = new Uint8Array(buffer);
    const largura = b[12] | (b[13] << 8), altura = b[14] | (b[15] << 8), canais = b[16] / 8, emCima = !!(b[17] & 32);
    if (b[2] !== 2 || (canais !== 3 && canais !== 4)) throw new Error('TGA não esperado');
    const cv = document.createElement('canvas');
    cv.width = largura; cv.height = altura;
    const img = new ImageData(largura, altura), inicio = 18 + b[0];
    for (let y = 0; y < altura; y++) {
      const linha = emCima ? y : altura - 1 - y;
      for (let x = 0; x < largura; x++) {
        const o = inicio + (linha * largura + x) * canais, d = (y * largura + x) * 4;
        img.data[d] = b[o + 2]; img.data[d + 1] = b[o + 1]; img.data[d + 2] = b[o]; img.data[d + 3] = canais === 4 ? b[o + 3] : 255;
      }
    }
    cv.getContext('2d').putImageData(img, 0, 0);
    return cv;
  }
  function reduzir(cv, lado, qualidade) {
    let atual = cv;
    while (atual.width > lado) { // pela metade a cada passo, para não serrilhar
      const menor = document.createElement('canvas');
      menor.width = menor.height = Math.max(lado, atual.width / 2);
      const g = menor.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(atual, 0, 0, menor.width, menor.height);
      atual = menor;
    }
    return atual.toDataURL('image/webp', qualidade);
  }

  function base64(array) {
    const b = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function converter({ id, origem, fbx, texturas, lados, qualidade }) {
    const grupo = new THREE.FBXLoader().parse(fbx, '');
    baixarBracos(grupo);
    let malha = null;
    grupo.traverse(o => { if (o.isSkinnedMesh && !malha) malha = o; });
    const { p, normais } = assar(malha);
    const uv = malha.geometry.attributes.uv.array;

    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    p.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
    const escala = ALTURA / (max[1] - min[1]), zero = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];

    const materiais = [].concat(malha.material).map(m => (/opacity/i.test(m.name) ? 'recorte' : /head/i.test(m.name) ? 'cabeca' : 'corpo'));
    const partes = {};
    malha.geometry.groups.forEach(g => {
      const nome = materiais[g.materialIndex];
      const parte = partes[nome] || (partes[nome] = { vistos: new Map(), p: [], n: [], uv: [], i: [] });
      for (let k = g.start; k < g.start + g.count; k++) {
        const pos = [0, 1, 2].map(e => Math.round((p[k * 3 + e] - zero[e]) * escala * 10)); // décimos de mm
        const nor = [0, 1, 2].map(e => Math.round(normais[k * 3 + e] * 127));
        const t = [uv[k * 2], uv[k * 2 + 1]];
        const chave = `${pos}|${nor}|${t[0].toFixed(4)},${t[1].toFixed(4)}`;
        let n = parte.vistos.get(chave);
        if (n === undefined) { n = parte.vistos.size; parte.vistos.set(chave, n); parte.p.push(...pos); parte.n.push(...nor); parte.uv.push(...t); }
        parte.i.push(n);
      }
    });

    const dados = { versao: 1, texturas: {}, malhas: [] };
    Object.entries(partes).forEach(([nome, m]) => {
      const i32 = m.vistos.size > 65535;
      dados.texturas[nome] = reduzir(lerTga(texturas[nome]), lados[nome], qualidade);
      dados.malhas.push({ textura: nome, recorte: nome === 'recorte', p: base64(Int16Array.from(m.p)), n: base64(Int8Array.from(m.n)), uv: base64(Float32Array.from(m.uv)), i: base64((i32 ? Uint32Array : Uint16Array).from(m.i)), i32 });
    });
    return `// ${origem} - Microsoft Rocketbox Avatar Library, MIT (ver LICENCA-Rocketbox.txt). Convertido: ferramentas/pessoa.\n`
      + `ApresentacaoPessoa.registrar('${id}', ${JSON.stringify(dados)});\n`;
  }

  raiz.converterPessoa = converter;
})(window);
