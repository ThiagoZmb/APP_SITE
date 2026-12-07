// ==========================================================================
// Estrutura de alumínio e vidro (PURO, navegador e Node): barras de perfil, vidros, LEDs e acessórios, em mm.
// Eixos: x = largura (para a direita), y = altura (para cima), z de trás (0) para a frente.
// Cada barra corre ao longo de um eixo; a posição dela nos dois eixos cruzados (CRUZADOS[eixo] = [u, v])
// é { de: 'inicio'|'fim', mm } contada a partir da face da caixa. As pontas guardam a quem estão presas
// ({ ref: 'caixa' | idBarra, ligacao: '90'|'45' }).
// A seção do perfil vem da biblioteca (secaoDe, último argumento de toda função) ou, se o perfil não tem
// desenho, da largura/altura digitadas (secoesDigitadas). Nunca se inventa medida. Sem dinheiro.
// ==========================================================================
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./movel.js'));
  else raiz.Estrutura = fabrica(raiz.Movel);
})(typeof self !== 'undefined' ? self : this, function (Movel) {
  'use strict';

  const MEDIDA_MAX = 10000;
  const SECAO_MAX = 300; // PerfilSecoes.LIMITES.dimMax
  const LIGACOES = ['90', '45'];
  const GIROS = [0, 90, 180, 270];
  const CRUZADOS = { x: ['z', 'y'], y: ['z', 'x'], z: ['x', 'y'] };
  const EIXOS = ['x', 'y', 'z'];

  const falha = erro => ({ ok: false, erro });
  // inteiro em mm, digitado ou numérico; qualquer outra coisa = NaN (mesma regra de Movel.inteiro)
  const inteiro = v => /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()) ? Number(v) : NaN;

  // Caixa inicial: 4 montantes (y), 4 travessas (x) e 4 barras de profundidade (z).
  // A abertura da seção (giro 0) fica em +v; as barras com v no 'fim' (direita/cima) são viradas
  // para a abertura ficar voltada para dentro da caixa.
  function caixaInicial(est) {
    const lig = est.ligacaoPadrao;
    const barra = (eixo, posU, posV, ini, fim) => {
      const [u, v] = CRUZADOS[eixo];
      const b = {
        id: est.proximoId++, eixo, produto: est.padrao.produto, acabamento: est.padrao.acabamento,
        giro: 0, virar: posV === 'fim',
        pos: { [u]: { de: posU, mm: 0 }, [v]: { de: posV, mm: 0 } },
        ini: { ref: ini, ligacao: lig }, fim: { ref: fim, ligacao: lig }
      };
      est.barras.push(b);
      return b;
    };
    const lados = ['inicio', 'fim'];
    // montantes: eixo y, u = z, v = x; vão de ponta a ponta na caixa
    const montante = {};
    for (const x of lados) for (const z of lados) montante[x + z] = barra('y', z, x, 'caixa', 'caixa').id;
    // travessas: eixo x, u = z, v = y; presas ao montante da esquerda e ao da direita do mesmo z
    for (const y of lados) for (const z of lados) barra('x', z, y, montante['inicio' + z], montante['fim' + z]);
    // profundidade: eixo z, u = x, v = y; presas ao montante de trás e ao da frente do mesmo x
    for (const y of lados) for (const x of lados) barra('z', x, y, montante[x + 'inicio'], montante[x + 'fim']);
  }

  function novo({ altura, largura, profundidade, inicio, ligacao, produto, acabamento, secao } = {}, secaoDe) {
    const a = inteiro(altura), l = inteiro(largura), p = inteiro(profundidade);
    for (const [nome, v] of [['altura', a], ['largura', l], ['profundidade', p]]) {
      if (!(v > 0 && v <= MEDIDA_MAX)) return falha(`Informe a ${nome} da estrutura em mm (número inteiro de 1 a ${MEDIDA_MAX}).`);
    }
    if (!['caixa', 'vazio'].includes(inicio)) return falha('Escolha o ponto de partida da estrutura.');
    if (!LIGACOES.includes(String(ligacao))) return falha('Escolha a ligação dos cantos: 45° ou 90°.');
    const prod = typeof produto === 'string' ? produto.trim() : '';
    if (!prod) return falha('Escolha o perfil da estrutura.');
    const secoesDigitadas = {};
    const daBiblioteca = typeof secaoDe === 'function' ? secaoDe(prod) : null;
    if (!daBiblioteca) {
      if (!secao || secao.largura === undefined || secao.altura === undefined || secao.largura === '' || secao.altura === '') {
        return falha(`O perfil ${prod} não tem desenho na biblioteca: informe a largura e a altura da seção (mm).`);
      }
      const sl = inteiro(secao.largura), sa = inteiro(secao.altura);
      if (!(sl >= 1 && sl <= SECAO_MAX && sa >= 1 && sa <= SECAO_MAX)) {
        return falha(`A seção do perfil ${prod} precisa de largura e altura em mm (números inteiros de 1 a ${SECAO_MAX}).`);
      }
      secoesDigitadas[prod] = { largura: sl, altura: sa };
    }
    const estrutura = {
      versao: 1, tipo: 'estrutura',
      altura: a, largura: l, profundidade: p,
      ligacaoPadrao: String(ligacao),
      padrao: { produto: prod, acabamento: acabamento === undefined || acabamento === null ? null : String(acabamento) },
      secoesDigitadas,
      barras: [], vidros: [], leds: [], acessorios: [],
      proximoId: 1
    };
    if (inicio === 'caixa') caixaInicial(estrutura);
    return { ok: true, estrutura };
  }

  // Seção da barra: primeiro a biblioteca; depois a medida digitada (retângulo, sem canal do vidro).
  function secaoDaBarra(est, barra, secaoDe) {
    const daBiblioteca = typeof secaoDe === 'function' ? secaoDe(barra.produto) : null;
    if (daBiblioteca) return daBiblioteca;
    const d = est && est.secoesDigitadas && est.secoesDigitadas[barra.produto];
    if (!d) return null;
    const l = d.largura, a = d.altura;
    return { largura: l, altura: a, contorno: [[0, 0], [l, 0], [l, a], [0, a]], vazados: [] };
  }

  // Seção no plano (u, v) da barra. virar: sy -> altura - sy (antes do giro).
  // Giro 0: (sx, sy); 90: (sy, L - sx); 180: (L - sx, A - sy); 270: (A - sy, sx).
  // A abertura (lado sy = altura) fica em +v, +u, -v, -u (giros 0/90/180/270), sinal trocado com virar.
  const ABERTURA = { 0: ['v', 1], 90: ['u', 1], 180: ['v', -1], 270: ['u', -1] };
  function secaoOrientada(barra, secao) {
    const L = secao.largura, A = secao.altura;
    const giro = GIROS.includes(barra.giro) ? barra.giro : 0;
    const virar = barra.virar === true;
    const ponto = ([sx, y]) => {
      const sy = virar ? A - y : y;
      if (giro === 90) return [sy, L - sx];
      if (giro === 180) return [L - sx, A - sy];
      if (giro === 270) return [A - sy, sx];
      return [sx, sy];
    };
    const deitada = giro === 90 || giro === 270;
    const [eixo, sinal] = ABERTURA[giro];
    const r = {
      du: deitada ? A : L,
      dv: deitada ? L : A,
      contorno: (secao.contorno || []).map(ponto),
      vazados: (secao.vazados || []).map(v => v.map(ponto)),
      abertura: { eixo, sinal: virar ? -sinal : sinal }
    };
    const c = secao.canalVidro;
    if (c && typeof c === 'object') {
      // faixa x0..x1 a partir de y0 até a abertura (sy = altura), como retângulo no plano (u, v)
      const p1 = ponto([c.x0, c.y0]), p2 = ponto([c.x1, A]);
      r.canalVidro = { u0: Math.min(p1[0], p2[0]), u1: Math.max(p1[0], p2[0]), v0: Math.min(p1[1], p2[1]), v1: Math.max(p1[1], p2[1]) };
    }
    return r;
  }

  return {
    MEDIDA_MAX, LIGACOES, GIROS, CRUZADOS, EIXOS,
    inteiro, novo, secaoDaBarra, secaoOrientada,
    // reaproveitados do montador de móveis (usados pelas próximas etapas)
    historico: Movel && Movel.historico, ima: Movel && Movel.ima
  };
});
