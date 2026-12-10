// ==========================================================================
// Montador de móveis: as dobradiças de caneco no 3D (reta, curva e super-curva). Só desenho: não mudam medida,
// preço nem o que vai ao orçamento.
//  1) PURA (testada no Node): daFrente() devolve cada dobradiça como barras e discos em mm, no referencial do móvel.
//  2) NAVEGADOR: desenhar(T, lista, grupo) cria as malhas (decoração: não recebem clique).
// Cada uma tem o calço e o braço na chapa (parados), o caneco com a aba na porta (giram com ela) e um elo entre os dois.
// Referencial local: a = ao longo da borda da dobradiça; n = da face interna da chapa para dentro do vão; z = fundo → frente.
// ==========================================================================
(function (raiz, fabrica) {
  const noNode = typeof module === 'object' && module.exports;
  const lib = fabrica(noNode ? require('../calculo/movel.js') : raiz.Movel, noNode ? require('../calculo/movel_frentes.js') : raiz.MovelFrentes);
  if (noNode) module.exports = lib;
  else raiz.Dobradica3D = lib;
})(typeof self !== 'undefined' ? self : this, function (Movel, Frentes) {
  'use strict';

  // quanto o braço sobe (mm) no joelho: é o que distingue os três tipos
  const JOELHO = { reta: 2, curva: 9, superCurva: 17 };
  const DA_PONTA = 100, CANECO_DA_BORDA = 22.5, MAX_DA_CHAPA = 40;
  const CORES = { aco: '#d4d6d6', claro: '#e8e9e8', parafuso: '#b4b8ba', fenda: '#4d5154', fundo: '#aeb2b4', aresta: '#6c7175' };

  // contorno [[u, v]] com os cantos arredondados (raio limitado a meio lado)
  function arredondado(pontos, raio) {
    return pontos.flatMap((p, i) => {
      const lado = q => {
        const d = [q[0] - p[0], q[1] - p[1]], c = Math.hypot(...d), r = Math.min(raio, c / 2);
        return [p[0] + d[0] / c * r, p[1] + d[1] / c * r];
      };
      const a = lado(pontos[(i - 1 + pontos.length) % pontos.length]), b = lado(pontos[(i + 1) % pontos.length]);
      return [0, 0.25, 0.5, 0.75, 1].map(k => [0, 1].map(e => (1 - k) * (1 - k) * a[e] + 2 * k * (1 - k) * p[e] + k * k * b[e]));
    });
  }
  // calço em cruz: u = profundidade, v = ao longo da borda
  const CALCO = [[-26, -9], [-11, -9], [-11, -25], [12, -25], [12, -9], [25, -9], [25, 9], [12, 9], [12, 25], [-11, 25], [-11, 9], [-26, 9]];
  // aba do caneco: u = ao longo da borda, v = para longe da borda da porta
  const ABA = [[-32, -9], [-19, -17], [19, -17], [32, -9], [32, 7], [22, 10], [-22, 10], [-32, 7]];
  const CAPA = [[-11, -10], [11, -10], [11, 10], [-11, 10]];

  const quantidade = Frentes.qtdAutomatica;
  function posicoes(inicio, fim, n = quantidade(fim - inicio)) {
    const total = fim - inicio, ponta = Math.min(DA_PONTA, total / 4);
    return Array.from({ length: n }, (_, i) => Math.round(inicio + ponta + (total - 2 * ponta) * i / (n - 1)));
  }

  function girar(ponto, rotacao) {
    if (!rotacao) return ponto;
    const { eixo, pivo, graus } = rotacao, a = graus * Math.PI / 180, cos = Math.cos(a), sen = Math.sin(a);
    const centro = [eixo === 'y' ? pivo.x : 0, eixo === 'x' ? pivo.y : 0, pivo.z];
    const v = ponto.map((q, i) => q - centro[i]);
    const r = eixo === 'y' ? [v[0] * cos + v[2] * sen, v[1], -v[0] * sen + v[2] * cos] : [v[0], v[1] * cos - v[2] * sen, v[1] * sen + v[2] * cos];
    return r.map((q, i) => Math.round((q + centro[i]) * 100) / 100);
  }

  // uma dobradiça na posição `a`; `em(a, n, z)` leva ao referencial do móvel; `borda` = onde a porta termina (n);
  // `zp` = face de trás da porta fechada
  function uma(tipo, a, borda, zp, em, ao, normal, face, rotacao) {
    const fixas = [], naPorta = [];
    const frente = [0, 0, 1], atras = [0, 0, -1];
    // `largo` = direção da largura (a espessura fica na outra perpendicular)
    const barra = (lista, parte, de, ate, largura, espessura, cor = CORES.aco, largo = ao) => lista.push({ forma: 'barra', parte, de, ate, largura, espessura, ao: largo, cor });
    const disco = (lista, parte, c, raio, altura, eixo, cor = CORES.parafuso) => lista.push({ forma: 'disco', parte, c, raio, altura, eixo, cor });
    // chapa estampada: contorno nos eixos u e v, furos ovais { u, v, ru, rv }
    const placa = (lista, parte, c, u, v, contorno, espessura, furos = [], cor = CORES.aco, raio = 4) => lista.push({ forma: 'placa', parte, c, u, v, contorno: arredondado(contorno, raio), espessura, furos, cor });
    const aro = (lista, parte, c, raio, tubo, eixo, cor = CORES.claro) => lista.push({ forma: 'aro', parte, c, raio, tubo, eixo, cor });
    // parafuso: cabeça redonda com a fenda em cruz, virada para `eixo`; `u` e `v` = os eixos da cabeça
    const parafuso = (lista, parte, c, raio, eixo, u, v) => {
      disco(lista, parte, c, raio, 2.6, eixo);
      const topo = c.map((q, i) => q + eixo[i] * 1.5);
      for (const [ao1, ao2] of [[u, v], [v, u]]) barra(lista, parte, topo.map((q, i) => q - ao1[i] * raio * 0.65), topo.map((q, i) => q + ao1[i] * raio * 0.65), raio * 0.28, 0.6, CORES.fenda, ao2);
    };

    // calço na chapa: cruz com um furo oblongo e um parafuso em cada asa
    placa(fixas, 'calco', em(a, 1.5, zp - 38), frente, ao, CALCO, 3, [{ u: -3, v: -17, ru: 6, rv: 2.8 }, { u: -3, v: 17, ru: 6, rv: 2.8 }]);
    for (const lado of [-1, 1]) parafuso(fixas, 'calco', em(a + lado * 17, 3.6, zp - 37), 3.6, normal, ao, frente);

    // braço em U: trecho reto sobre o calço, joelho e ponta, com as duas abas laterais
    const topo = 7 + JOELHO[tipo];
    const pontos = [[7, zp - 70], [7, zp - 33], [topo, zp - 23], [topo, zp - 14]];
    for (let i = 1; i < pontos.length; i++) {
      const [n0, z0] = pontos[i - 1], [n1, z1] = pontos[i];
      barra(fixas, 'braco', em(a, n0, z0), em(a, n1, z1), 12, 3.4, CORES.claro);
      for (const lado of [-6, 6]) barra(fixas, 'braco', em(a + lado, n0 + 0.8, z0), em(a + lado, n1 + 0.8, z1), 1.8, 6.4);
    }
    // os dois parafusos de regulagem, a mola e o pino da junta
    parafuso(fixas, 'regulagem', em(a, 10, zp - 62), 3, normal, ao, frente);
    disco(fixas, 'regulagem', em(a, 10, zp - 41), 5.4, 2.4, normal, CORES.claro);
    parafuso(fixas, 'regulagem', em(a, 12.2, zp - 41), 4, normal, ao, frente);
    for (let k = -4; k <= 4; k += 2) aro(fixas, 'mola', em(a + k, topo + 2.4, zp - 22), 2.4, 0.7, ao, CORES.fundo);
    disco(fixas, 'pino', em(a, topo, zp - 14), 3, 17, ao);
    for (const lado of [-9, 9]) disco(fixas, 'pino', em(a + lado, topo, zp - 14), 3.8, 1.4, ao, CORES.claro);

    // caneco na porta: aba com dois parafusos, o copo redondo e a capa onde o braço chega
    const caneco = borda + CANECO_DA_BORDA;
    placa(naPorta, 'aba', em(a, caneco + 9, zp - 1), ao, normal, ABA, 2, [], CORES.aco, 6);
    for (const lado of [-1, 1]) parafuso(naPorta, 'aba', em(a + lado * 24, caneco + 8, zp - 2.8), 3.8, atras, ao, normal);
    disco(naPorta, 'caneco', em(a, caneco, zp - 1.8), 17.5, 2.4, frente, CORES.fundo);
    aro(naPorta, 'caneco', em(a, caneco, zp - 3), 17, 1.5, frente);
    placa(naPorta, 'capa', em(a, caneco, zp - 5.5), normal, ao, CAPA, 5, [], CORES.claro, 7);

    // elo: da ponta do braço (parada) até o caneco (onde quer que a porta esteja)
    barra(fixas, 'elo', em(a, topo, zp - 14), girar(em(a, caneco, zp - 6), rotacao), 10, 4);
    for (const lado of [-5.5, 5.5]) barra(fixas, 'elo2', em(a + lado, topo, zp - 14), girar(em(a + lado, caneco, zp - 6), rotacao), 1.6, 6.4, CORES.claro);
    disco(fixas, 'pino', girar(em(a, caneco, zp - 7), rotacao), 3, 15, ao);
    return { tipo, face, normal, fixas, naPorta, rotacao };
  }

  // as dobradiças de uma frente já medida (`medida` de Frentes.medir); `faixa` = [z0, z1] da porta fechada
  function daFrente(movel, resolvido, medida, faixa, rotacao) {
    const frente = movel.frentes.find(f => f.id === medida.id);
    if (!frente || medida.erro || frente.tipo === 'gaveta') return [];
    const lado = frente.tipo === 'basculante' ? 'cima' : frente.dobradica === 'direita' ? 'dir' : 'esq';
    const chapa = Frentes.faces(movel, resolvido, frente.vao)[lado];
    const peca = movel.pecas.find(p => p.id === chapa.ref);
    if (!peca || !peca.espessura) return []; // sem chapa desse lado não há onde prender
    const face = chapa.mm;
    const borda = lado === 'esq' ? medida.x0 - face : lado === 'dir' ? face - medida.x1 : face - medida.y1;
    if (Math.abs(borda) > MAX_DA_CHAPA) return []; // porta do meio: a borda dela não chega à chapa
    const escolha = frente.bordas[lado] || frente.ferragem || Movel.ferragemPadrao(movel, frente.tipo);
    const tipo = JOELHO[escolha.tipo] === undefined ? 'reta' : escolha.tipo;
    const normal = lado === 'esq' ? [1, 0, 0] : lado === 'dir' ? [-1, 0, 0] : [0, -1, 0];
    const ao = lado === 'cima' ? [1, 0, 0] : [0, 1, 0];
    const em = lado === 'esq' ? (a, n, z) => [face + n, a, z] : lado === 'dir' ? (a, n, z) => [face - n, a, z] : (a, n, z) => [a, face - n, z];
    const [ini, fim] = lado === 'cima' ? [medida.x0, medida.x1] : [medida.y0, medida.y1];
    return posicoes(ini, fim, medida.qtdDobradicas).map(a => uma(tipo, a, borda, faixa[0], em, ao, normal, face, rotacao || null));
  }

  // ---------------------------------------------------------------- navegador
  function geometria(T, p, geometrias) {
    const segmentos = p.raio > 10 ? 20 : 12;
    const chave = p.forma === 'placa' ? JSON.stringify([p.contorno, p.furos, p.espessura])
      : JSON.stringify([p.forma, p.forma === 'aro' ? [p.raio, p.tubo] : p.forma === 'disco' ? segmentos : null]);
    if (geometrias.has(chave)) return geometrias.get(chave);
    let geom;
    if (p.forma === 'disco') geom = new T.CylinderGeometry(1, 1, 1, segmentos);
    else if (p.forma === 'aro') geom = new T.TorusGeometry(p.raio, p.tubo, 6, segmentos);
    else if (p.forma === 'placa') {
      const forma = new T.Shape(p.contorno.map(q => new T.Vector2(q[0], q[1])));
      for (const f of p.furos) { const furo = new T.Path(); furo.absellipse(f.u, f.v, f.ru, f.rv, 0, Math.PI * 2, true); forma.holes.push(furo); }
      geom = new T.ExtrudeGeometry(forma, { depth: p.espessura, bevelEnabled: false, curveSegments: 6 });
      geom.translate(0, 0, -p.espessura / 2);
    } else geom = new T.BoxGeometry(1, 1, 1);
    const arestas = new T.EdgesGeometry(geom, 35);
    const modelo = { geom, arestas, porCor: new Map() };
    geometrias.set(chave, modelo);
    return modelo;
  }

  function matrizDaParte(T, p) {
    const v = a => new T.Vector3(...a);
    const no = new T.Object3D();
    if (p.forma === 'disco' || p.forma === 'aro') {
      no.position.copy(v(p.c));
      const eixo = p.forma === 'disco' ? [0, 1, 0] : [0, 0, 1];
      no.quaternion.setFromUnitVectors(v(eixo), v(p.eixo).normalize());
      if (p.forma === 'disco') no.scale.set(p.raio, p.altura, p.raio);
    } else if (p.forma === 'placa') {
      const x = v(p.u), y = v(p.v), z = new T.Vector3().crossVectors(x, y);
      no.position.copy(v(p.c));
      no.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
    } else {
      const de = v(p.de), ate = v(p.ate), dir = ate.clone().sub(de), comprimento = Math.max(dir.length(), 0.5);
      dir.normalize();
      const x = v(p.ao).normalize(), y = new T.Vector3().crossVectors(dir, x);
      if (y.lengthSq() < 1e-6) y.set(0, 0, 1);
      y.normalize();
      x.crossVectors(y, dir);
      no.position.copy(de.add(ate).multiplyScalar(0.5));
      no.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, dir));
      no.scale.set(p.largura, p.espessura, comprimento);
    }
    no.updateMatrix();
    return no.matrix;
  }

  function matrizDaPorta(T, { eixo, pivo, graus }) {
    const centro = new T.Vector3(eixo === 'y' ? pivo.x : 0, eixo === 'x' ? pivo.y : 0, pivo.z);
    const giro = new T.Matrix4();
    const angulo = graus * Math.PI / 180;
    if (eixo === 'y') giro.makeRotationY(angulo);
    else giro.makeRotationX(angulo);
    return giro.multiply(new T.Matrix4().makeTranslation(-centro.x, -centro.y, -centro.z)).premultiply(
      new T.Matrix4().makeTranslation(centro.x, centro.y, centro.z));
  }

  // Os lotes pertencem ao grupo da cena. O montador descarta cada recurso compartilhado uma só vez.
  function desenhar(T, lista, grupo) {
    if (!lista.length) return;
    const geometrias = new Map(), materiais = new Map(), contornos = [];
    const ponto = new T.Vector3();
    function incluir(p, giro) {
      const { arestas, porCor } = geometria(T, p, geometrias);
      const matriz = matrizDaParte(T, p);
      if (giro) matriz.premultiply(giro);
      if (!porCor.has(p.cor)) porCor.set(p.cor, []);
      porCor.get(p.cor).push(matriz);
      const pos = arestas.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        ponto.fromBufferAttribute(pos, i).applyMatrix4(matriz);
        contornos.push(ponto.x, ponto.y, ponto.z);
      }
    }
    for (const d of lista) {
      const giro = d.rotacao && matrizDaPorta(T, d.rotacao);
      for (const p of d.fixas) incluir(p, null);
      for (const p of d.naPorta) incluir(p, giro);
    }
    for (const { geom, arestas, porCor } of geometrias.values()) {
      arestas.dispose();
      for (const [cor, matrizes] of porCor) {
        if (!materiais.has(cor)) {
          const emissive = new T.Color(cor).multiplyScalar(0.22);
          materiais.set(cor, new T.MeshStandardMaterial({ color: cor, emissive, roughness: 0.38, metalness: 0.25 }));
        }
        const lote = new T.InstancedMesh(geom, materiais.get(cor), matrizes.length);
        matrizes.forEach((m, i) => lote.setMatrixAt(i, m));
        lote.instanceMatrix.needsUpdate = true;
        grupo.add(lote);
      }
    }
    const bordas = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(contornos, 3));
    grupo.add(new T.LineSegments(bordas, new T.LineBasicMaterial({ color: CORES.aresta, transparent: true, opacity: 0.55 })));
  }

  return { JOELHO, CORES, quantidade, posicoes, daFrente, desenhar };
});
