// ==========================================================================
// Visualizador 3D da porta (somente leitura) para orcamentos.html.
// Duas partes:
//  1) PURA (sem DOM, testada no Node em test/desenho3d.test.js): montarCaixas(geo) calcula, em mm,
//     as caixas (perfis, vidro, divisores, puxadores, trilhos) e os furos; posicaoCamera/distanciaEnquadrar
//     calculam a câmera. As regras de medida espelham o desenho 2D (desenharVisualizacao em orcamentos.html);
//     quem lê o formulário é geometria3D() lá, o mesmo estado que o 2D usa.
//  2) NAVEGADOR: criar(container, opcoes) monta a cena Three.js (carregada sob demanda, com SRI) e controles
//     próprios de girar/deslocar/zoom (gestos3d.js). Não grava nada, não toca no 2D, no PNG do PDF nem no rascunho.
// Trilhos do correr: com seção cadastrada (tipo 'trilho', pelo modelo do acessório) são extrudados no comprimento; sem ela, bloco.
// Eixos da cena: x = direita, y = para cima (base da porta em y = 0), z = para o observador. Unidade: mm.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.Desenho3D = lib;
})(typeof self !== 'undefined' ? self : this, function (raiz) {
  'use strict';

  // seções transversais dos perfis (calculo/perfil_secoes.js): require no Node, global PerfilSecoes no navegador
  let SECOES = raiz.PerfilSecoes || null;
  if (!SECOES && typeof require === 'function') { try { SECOES = require('../calculo/perfil_secoes.js'); } catch (_) { SECOES = null; } }

  // controles das vistas 3D (gestos3d.js): require no Node, global Gestos3D no navegador
  let GESTOS = raiz.Gestos3D || null;
  if (!GESTOS && typeof require === 'function') { try { GESTOS = require('./gestos3d.js'); } catch (_) { GESTOS = null; } }

  // ----- constantes (as mesmas do 2D quando existem lá) -----
  const PERFIL_MM = 45;          // largura do perfil (fixa no 2D)
  const DIVISOR_MM = 15;         // espessura do divisor (2D)
  const FURO_DIAM_MM = 35;       // diâmetro do furo (2D)
  const FURO_ESP_MM = 1;         // no 3D o furo é só a marca na parede de trás do perfil
  const FURO_SALTA_MM = 0.3;     // o quanto passa da face, para não se misturar com ela
  const TRILHO_MM = 60, FOLGA_MM = 45; // trilho e folga do correr com sistema (2D)
  const PUX_TAM_PADRAO_MM = 120; // 2D: tamanho do puxador quando o campo está vazio
  const ESP_PORTA_MM = 40;       // ESPESSURA da porta: o 2D não tem profundidade; valor só visual do 3D
  const ESP_VIDRO_MM = 4;        // regra do dono: vidro SEMPRE com 4 mm
  const SALIENCIA_PUX_MM = 18;   // quanto o puxador sobreposto/total sai de cada face (só visual)
  const AFASTO_CORRER_MM = 22;   // folhas de correr em trilhos diferentes: afastamento em z (só visual)

  // vidro: azul-esverdeado saturado, bem distinto do perfil (#c3c8cd, cinza claro) e do fundo escuro; borda mais escura do mesmo tom
  const CORES = { perfil: '#c3c8cd', puxador: '#2b2f33', vidro: '#5fc9e8', vidroBorda: '#1f7f9c', furo: '#1f2d2d', trilho: '#5f6670', contorno: '#6b7178' };
  const OPACIDADE_VIDRO = 0.5;
  // seções extrudadas: abaixo deste ângulo duas facetas são a mesma superfície curva (sombreado contínuo)
  const ANGULO_VIVO = 40;
  // linha ao longo da peça só nas bordas das faces externas (face = trecho reto deste tamanho, encostado na caixa da seção)
  const FACE_MIN_MM = 1.5, ENCOSTO_MM = 1;

  const VISTAS = {
    frontal: { az: 0, el: 0 },
    perspectiva: { az: 35, el: 18 }
  };

  // bibliotecas externas: versão exata + SRI (hash sha384 do arquivo baixado do jsDelivr)
  const BIBLIOTECAS = {
    three: {
      url: 'https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js',
      integrity: 'sha384-RRHfJ6w1mTlKUBMYT/hvnRiOzEB/vyRV3DrQOseb6oYfvaZSfdd0byS4bHps0k2R'
    }
  };

  const num = (v, pad = 0) => { const n = Number(v); return Number.isFinite(n) ? n : pad; };
  const rad = g => g * Math.PI / 180;

  // ----------------------------------------------------------------------
  // PARTE PURA
  // ----------------------------------------------------------------------

  // Comprimento do puxador (2D: comp): total ou tamanho >= lado = lado inteiro; senão o tamanho, com piso de 28 mm ou 10% do lado
  function comprimentoPuxador(tam, lado, total) {
    if (total || tam >= lado) return lado;
    return Math.min(Math.max(tam, Math.max(28, lado * 0.1)), lado);
  }

  // Espessura do puxador no plano da folha (2D: esp, em mm, sem o piso de pixels)
  function espessuraPuxador(tipo) {
    const emb = tipo === 'embutido', sob = tipo === 'sobreposto';
    const e = emb ? Math.max(2.5, PERFIL_MM * 0.28) : sob ? Math.max(4, PERFIL_MM * 0.36) : Math.max(3.5, PERFIL_MM * 0.34);
    return Math.min(e, PERFIL_MM * 0.55);
  }

  // Retângulo do puxador na folha, em mm com origem no canto SUPERIOR ESQUERDO da folha e y para baixo (como no 2D):
  // devolve [x, y, w, h] ou null se o nome não for reconhecido. Mesma regra do geo() do 2D.
  // distancia (mm): começo do puxador a partir do topo (laterais) ou da esquerda (topo/base); sem ela, a posição do nome.
  // real: comprimento verdadeiro, sem o piso de leitura do 2D (sempre assim quando há distância).
  function retanguloPuxador(nome, L, H, esp, recuo, tam, distancia, real) {
    const u = String(nome || '').toUpperCase();
    const total = u.includes('TOTAL');
    if (u.startsWith('LATERAL')) {
      const livre = Number.isFinite(distancia);
      const compV = total ? H : (real || livre) ? Math.min(tam, H) : comprimentoPuxador(tam, H, false);
      const x = u.includes('ESQUERD') ? -recuo : L - esp + recuo;
      if (total) return [x, 0, esp, H];
      const y = livre ? Math.min(Math.max(distancia, 0), H - compV) : u.includes('SUPERIOR') ? 0 : u.includes('INFERIOR') ? H - compV : (H - compV) / 2;
      return [x, y, esp, compV];
    }
    if (u.startsWith('TOPO') || u.startsWith('BASE')) {
      const livre = Number.isFinite(distancia);
      const compH = total ? L : (real || livre) ? Math.min(tam, L) : comprimentoPuxador(tam, L, false);
      const y = u.startsWith('TOPO') ? -recuo : H - esp + recuo;
      if (total) return [0, y, L, esp];
      const x = livre ? Math.min(Math.max(distancia, 0), L - compH) : u.includes('ESQUERD') ? 0 : u.includes('DIREIT') ? L - compH : (L - compH) / 2;
      return [x, y, compH, esp];
    }
    return null;
  }

  // trilho pedido pela tela: nome exibido e, para achar a seção desenhada, o modelo do cadastro e a quantidade
  const dadosTrilho = (t, nomePadrao) => ({
    nome: String(t.nome || nomePadrao),
    ...(t.modelo ? { modelo: String(t.modelo) } : {}),
    ...(num(t.qtd) > 0 ? { qtd: num(t.qtd) } : {})
  });
  const secaoDoTrilho = modelo => (SECOES && SECOES.trilhoPorModelo && modelo ? SECOES.trilhoPorModelo(modelo) : null);

  // Trilho com seção desenhada, extrudado ao longo de x. x da seção (profundidade) -> +z da cena (x=0 do lado de trás),
  // y da seção -> para cima, como no corte do cadastro (superior e inferior sem virar). o: { id, comprimento, x (centro),
  // y (face de baixo), z (centro), qtd, passo (mínimo entre centros), nome, acabamento }. Quantidade > 1 repete lado a lado.
  function caixasTrilho(secao, o) {
    const n = Math.min(12, Math.max(1, Math.floor(num(o.qtd, 1))));
    const passo = Math.max(secao.largura, num(o.passo));
    const cor = (SECOES && SECOES.corDoPerfil(secao, o.acabamento)) || CORES.trilho;
    return Array.from({ length: n }, (_, k) => {
      const z = num(o.z) + (k - (n - 1) / 2) * passo;
      return {
        id: k ? `${o.id}-${k + 1}` : o.id, tipo: 'trilho', nome: o.nome, cor, secao, comprimento: o.comprimento, junta: 'reta',
        origem: [o.x + o.comprimento / 2, o.y, z - secao.largura / 2], eixos: { sx: [0, 0, 1], sy: [0, 1, 0], sz: [-1, 0, 0] },
        x: o.x, y: o.y + secao.altura / 2, z, w: o.comprimento, h: secao.altura, d: secao.largura
      };
    });
  }

  // Valida e normaliza o objeto de geometria. Devolve { ok, motivo, geo }.
  function normalizarGeometria(geo) {
    if (!geo || typeof geo !== 'object') return { ok: false, motivo: 'sem geometria' };
    const altura = num(geo.altura), largura = num(geo.largura);
    if (!(altura > 0) || !(largura > 0)) return { ok: false, motivo: 'informe altura e largura' };
    const folhas = (Array.isArray(geo.folhas) && geo.folhas.length ? geo.folhas : [{}]).map(f => ({
      largura: num(f && f.largura) > 0 ? num(f.largura) : largura,
      posicoes: Array.isArray(f && f.posicoes) ? f.posicoes.map(p => String(p).toUpperCase()) : [],
      puxadorTotal: !!(f && f.puxadorTotal),
      distancias: Array.isArray(f && f.distancias) ? f.distancias.map(d => (typeof d === 'number' && Number.isFinite(d) ? d : null)) : [], // alinhada a posicoes
      ladoFuro: String((f && f.ladoFuro) || '')
    }));
    const pux = geo.puxador || {};
    const furos = geo.furos || {};
    return {
      ok: true,
      geo: {
        perfil: String(geo.perfil || ''),
        acabamento: String(geo.acabamento || ''), // acabamento do perfil: define a cor (cores.porAcabamento da seção)
        secao: geo.secao && typeof geo.secao === 'object' && geo.secao.tipo !== 'trilho' && geo.secao.tipo !== 'puxador' ? geo.secao : null, // injeção direta (teste/futuro traçador); senão busca pelo perfil. Trilho e puxador nunca são perfil de porta
        salienciaMax: num(geo.salienciaMax) > 0 ? num(geo.salienciaMax) : null,
        correr: !!geo.correr,
        puxadorReal: !!geo.puxadorReal, // 3D com cotas: puxador no comprimento verdadeiro
        vidroNaFrente: !!geo.vidroNaFrente, // seção virada: vidro na face +z, alumínio largo atrás
        altura, largura,
        folhas,
        gap: Math.max(0, num(geo.gap)),
        sobraVao: Math.max(0, num(geo.sobraVao)),
        divH: Math.max(0, Math.floor(num(geo.divH))),
        divV: Math.max(0, Math.floor(num(geo.divV))),
        puxador: {
          tem: !!pux.tem,
          tipo: pux.tipo === 'embutido' || pux.tipo === 'sobreposto' ? pux.tipo : 'outro',
          tamanho: num(pux.tamanho) > 0 ? num(pux.tamanho) : PUX_TAM_PADRAO_MM,
          // desenho do puxador: pelo modelo (biblioteca) ou injetado (prévia do editor); total = o cadastro é puxador Total
          modelo: String(pux.modelo || ''), acabamento: String(pux.acabamento || ''), total: !!pux.total,
          secao: pux.secao && typeof pux.secao === 'object' && pux.secao.tipo === 'puxador' ? pux.secao : null
        },
        furos: {
          lista: Array.isArray(furos.lista) ? furos.lista.map(Number).filter(Number.isFinite) : [],
          referenciaInvertida: !!furos.referenciaInvertida
        },
        trilhoSup: geo.trilhoSup ? dadosTrilho(geo.trilhoSup, 'Trilho superior') : null,
        trilhoInf: geo.trilhoInf ? dadosTrilho(geo.trilhoInf, 'Trilho inferior') : null
      }
    };
  }

  // lado da folha ocupado por uma posição de puxador ('esq' | 'dir' | 'topo' | 'base' | null)
  function ladoDaPosicao(nome) {
    const u = String(nome || '').toUpperCase();
    if (u.startsWith('LATERAL')) return u.includes('ESQUERD') ? 'esq' : 'dir';
    return u.startsWith('TOPO') ? 'topo' : u.startsWith('BASE') ? 'base' : null;
  }

  // puxador de apoio no correr: o que passa da face da porta é achatado até `max` mm (senão atravessaria a folha vizinha)
  function achatarSaliencia(s, max) {
    const ax = s.apoio[0], sai = s.largura - ax;
    if (!(sai > max)) return s;
    const anel = a => a.map(p => [p[0] <= ax ? p[0] : ax + (p[0] - ax) * max / sai, p[1]]);
    return { ...s, largura: ax + max, contorno: anel(s.contorno), vazados: (s.vazados || []).map(anel) };
  }

  // a mesma seção espelhada na espessura (x -> largura - x): troca a face da frente com a de trás
  function virarSecao(s) {
    const x = v => s.largura - v;
    const anel = a => a.map(p => [x(p[0]), p[1]]);
    return { ...s, contorno: anel(s.contorno), vazados: (s.vazados || []).map(anel), canalVidro: { ...s.canalVidro, x0: x(s.canalVidro.x1), x1: x(s.canalVidro.x0) } };
  }

  // Monta as caixas da cena. Cada caixa: { id, tipo, x, y, z, w, h, d, cor, opacidade? } (centro e dimensões, mm);
  // furo: { tipo:'furo', x, y, z, raio, d }. Também devolve os limites e o rótulo das folhas.
  function montarCaixas(entrada) {
    const avulso = entrada && entrada.trilhoAvulso;
    if (avulso && avulso.secao) { // prévia do editor: o trilho sozinho, sem porta
      const caixas = caixasTrilho(avulso.secao, { id: 'trilho', comprimento: num(avulso.comprimento, 300), x: 0, y: 0, z: 0, nome: avulso.secao.modelo, acabamento: avulso.acabamento });
      return { ok: true, caixas, limites: calcularLimites(caixas), folhas: 0, secao: avulso.secao.modelo, espessuraPorta: avulso.secao.largura };
    }
    const nrm = normalizarGeometria(entrada);
    if (!nrm.ok) return { ok: false, motivo: nrm.motivo, caixas: [], limites: null };
    const g = nrm.geo;
    const n = g.folhas.length;
    // seção transversal real do perfil escolhido (se cadastrada); sem ela, o bloco liso de antes
    const cadastrada = g.secao || (SECOES && g.perfil ? SECOES.porModelo(g.perfil) : null);
    const sec = cadastrada && g.vidroNaFrente ? virarSecao(cadastrada) : cadastrada;
    const H = g.altura, P = sec ? sec.altura : PERFIL_MM, T = sec ? sec.largura : ESP_PORTA_MM;
    const miter = !!(sec && sec.junta === 'meia_esquadria');
    // cor do perfil: cores.porAcabamento[acabamento] -> cores.padrao -> cinza de sempre
    const corPerfil = (sec && SECOES && SECOES.corDoPerfil && SECOES.corDoPerfil(sec, g.acabamento)) || CORES.perfil;
    const caixas = [];
    const add = c => { caixas.push(c); return c; };

    // desenho do puxador (calculo/perfil_secoes.js): só vale se o encaixe combina com o tipo atual (Total <-> canal do vidro)
    const desenhoPux = g.puxador.tem ? g.puxador.secao || (SECOES && SECOES.puxadorPorModelo && g.puxador.modelo ? SECOES.puxadorPorModelo(g.puxador.modelo) : null) : null;
    const puxVale = !!desenhoPux && (desenhoPux.canalVidro ? g.puxador.total : !!desenhoPux.apoio && !g.puxador.total);
    const puxTotal = puxVale && desenhoPux.canalVidro ? (g.vidroNaFrente ? virarSecao(desenhoPux) : desenhoPux) : null;
    const puxApoio = puxVale && !puxTotal ? (g.salienciaMax ? achatarSaliencia(desenhoPux, g.salienciaMax) : desenhoPux) : null;
    const corPux = (puxVale && SECOES && SECOES.corDoPerfil(desenhoPux, g.puxador.acabamento)) || CORES.puxador;

    const somaL = g.folhas.reduce((a, f) => a + f.largura, 0);
    const totalW = somaL + g.gap * (n - 1) + g.sobraVao;
    const xIni = -totalW / 2; // centraliza em x = 0

    let xCursor = xIni;
    g.folhas.forEach((f, i) => {
      const L = f.largura;
      const x0 = xCursor;
      xCursor += L + g.gap;
      const zc = g.correr && n > 1 ? (i % 2 === 0 ? -AFASTO_CORRER_MM : AFASTO_CORRER_MM) : 0;
      const idf = `f${i + 1}`;
      // lados em que o puxador Total desenhado ocupa o lugar da barra do perfil: lado -> nome da posição
      const doPux = {};
      if (puxTotal) f.posicoes.forEach(nome => { const l = ladoDaPosicao(nome); if (l && !doPux[l]) doPux[l] = nome; });
      const porLado = fn => ({ esq: fn('esq'), dir: fn('dir'), topo: fn('topo'), base: fn('base') });
      const larg = porLado(l => (doPux[l] ? puxTotal.altura : P));                                      // largura visível da barra
      const rec = porLado(l => (doPux[l] ? puxTotal.canalVidro.y0 : sec ? sec.canalVidro.y0 : P));      // onde o vidro começa
      // perfis: 2 montantes inteiros + travessas entre eles (esquadro simples)
      const gw = Math.max(0, L - larg.esq - larg.dir), gh = Math.max(0, H - larg.topo - larg.base);
      const meioX = x0 + (larg.esq + L - larg.dir) / 2, meioY = (larg.base + H - larg.topo) / 2;
      const zPerfil = zc - T / 2;
      const zVidro = sec ? zPerfil + (sec.canalVidro.x0 + sec.canalVidro.x1) / 2 : zc;
      // extrusão da seção: sx = espessura -> z da cena (y=0 da seção na borda externa), sy = para dentro da folha, sz = ao longo do comprimento.
      // Os três eixos formam rotação própria (sem espelhamento); o pé (x = 0) fica sempre do lado -z, nos quatro lados.
      // No lado do puxador Total, o meio do canal dele cai no plano do vidro e os cantos seguem a junta do perfil.
      const barra = (lado, comp, origemXY, sy, sz) => {
        const nome = doPux[lado];
        const s = nome ? { ...puxTotal, junta: miter ? 'meia_esquadria' : 'reta' } : sec;
        const zIni = nome ? zVidro - (s.canalVidro.x0 + s.canalVidro.x1) / 2 : zPerfil;
        const origem = [origemXY[0], origemXY[1], zIni], Ps = larg[lado];
        const c = {
          ...(nome ? { id: `${idf}-pux${f.posicoes.indexOf(nome) + 1}`, tipo: 'puxador', posicao: nome, cor: corPux }
            : { id: `${idf}-perfil-${lado}`, tipo: 'perfil', cor: corPerfil }),
          folha: i, secao: s, comprimento: comp, origem, eixos: { sx: [0, 0, 1], sy, sz }, junta: miter ? 'meia_esquadria' : 'reta'
        };
        c.x = origem[0] + sy[0] * Ps / 2 + sz[0] * comp / 2;
        c.y = origem[1] + sy[1] * Ps / 2 + sz[1] * comp / 2;
        c.z = zIni + s.largura / 2;
        c.w = Math.abs(sy[0]) * Ps + Math.abs(sz[0]) * comp;
        c.h = Math.abs(sy[1]) * Ps + Math.abs(sz[1]) * comp;
        c.d = s.largura;
        return add(c);
      };
      const bloco = (lado, x, y, w, h) => add({ id: `${idf}-perfil-${lado}`, tipo: 'perfil', folha: i, x, y, z: zc, w, h, d: T, cor: CORES.perfil });
      const comSecao = lado => !!(sec || doPux[lado]);
      if (comSecao('esq')) barra('esq', H, [x0, 0], [1, 0, 0], [0, 1, 0]); else bloco('esq', x0 + P / 2, H / 2, P, H);
      if (comSecao('dir')) barra('dir', H, [x0 + L, H], [-1, 0, 0], [0, -1, 0]); else bloco('dir', x0 + L - P / 2, H / 2, P, H);
      // meia-esquadria: as 4 peças têm o comprimento EXTERNO (L nas travessas) e as pontas cortadas a 45°
      // (ver PerfilSecoes.pontasPeca); o contorno externo da moldura fecha limpo nos cantos
      if (comSecao('topo')) barra('topo', miter ? L : gw, [miter ? x0 : x0 + larg.esq, H], [0, -1, 0], [1, 0, 0]); else bloco('topo', meioX, H - P / 2, gw, P);
      if (comSecao('base')) barra('base', miter ? L : gw, [miter ? x0 + L : x0 + L - larg.dir, 0], [0, 1, 0], [-1, 0, 0]); else bloco('base', meioX, P / 2, gw, P);
      // vidro (translúcido): no canal; começa a rec da borda externa em cada lado
      add({ id: `${idf}-vidro`, tipo: 'vidro', folha: i, x: x0 + (rec.esq + L - rec.dir) / 2, y: (rec.base + H - rec.topo) / 2, z: zVidro, w: Math.max(0, L - rec.esq - rec.dir), h: Math.max(0, H - rec.topo - rec.base), d: ESP_VIDRO_MM, cor: CORES.vidro, opacidade: OPACIDADE_VIDRO });
      // divisores (15 mm), igualmente espaçados na área do vidro
      for (let d = 1; d <= g.divH; d++) {
        const yDown = larg.topo + gh / (g.divH + 1) * d;
        add({ id: `${idf}-divh${d}`, tipo: 'divisor', folha: i, x: meioX, y: H - yDown, z: zc, w: gw, h: DIVISOR_MM, d: T / 2, cor: CORES.perfil });
      }
      for (let d = 1; d <= g.divV; d++) {
        const xx = x0 + larg.esq + gw / (g.divV + 1) * d;
        add({ id: `${idf}-divv${d}`, tipo: 'divisor', folha: i, x: xx, y: meioY, z: zc, w: DIVISOR_MM, h: gh, d: T / 2, cor: CORES.perfil });
      }
      // puxador: um sólido por posição escolhida na folha
      if (puxApoio) {
        // sobreposto/embutido desenhado: o ponto de apoio encosta no canto onde a face da frente (+z) encontra a borda
        const [ax, ay] = puxApoio.apoio, z = zc + T / 2 - ax;
        f.posicoes.forEach((nome, k) => {
          const lado = ladoDaPosicao(nome), r = lado && retanguloPuxador(nome, L, H, 0, 0, g.puxador.tamanho, f.distancias[k], g.puxadorReal);
          if (!r) return;
          const emPe = lado === 'esq' || lado === 'dir', comp = emPe ? r[3] : r[2];
          const yb = H - (r[1] + r[3]), xl = x0 + r[0];
          const [origem, sy, sz] = lado === 'esq' ? [[x0 - ay, yb, z], [1, 0, 0], [0, 1, 0]]
            : lado === 'dir' ? [[x0 + L + ay, yb + comp, z], [-1, 0, 0], [0, -1, 0]]
              : lado === 'topo' ? [[xl, H + ay, z], [0, -1, 0], [1, 0, 0]]
                : [[xl + comp, -ay, z], [0, 1, 0], [-1, 0, 0]];
          add({
            id: `${idf}-pux${k + 1}`, tipo: 'puxador', folha: i, posicao: nome, cor: corPux, secao: puxApoio, comprimento: comp, origem, eixos: { sx: [0, 0, 1], sy, sz }, junta: 'reta',
            x: origem[0] + sy[0] * puxApoio.altura / 2 + sz[0] * comp / 2, y: origem[1] + sy[1] * puxApoio.altura / 2 + sz[1] * comp / 2, z: z + puxApoio.largura / 2,
            w: Math.abs(sy[0]) * puxApoio.altura + Math.abs(sz[0]) * comp, h: Math.abs(sy[1]) * puxApoio.altura + Math.abs(sz[1]) * comp, d: puxApoio.largura
          });
        });
      } else if (g.puxador.tem && !puxTotal) {
        const tipo = g.puxador.tipo;
        const esp = espessuraPuxador(tipo);
        const recuo = (tipo === 'embutido' || f.puxadorTotal) ? 0 : esp / 2;
        const prof = tipo === 'embutido' ? T + 2 : T + 2 * SALIENCIA_PUX_MM;
        f.posicoes.forEach((nome, k) => {
          const r = retanguloPuxador(nome, L, H, esp, recuo, g.puxador.tamanho, f.distancias[k], g.puxadorReal);
          if (!r) return;
          add({ id: `${idf}-pux${k + 1}`, tipo: 'puxador', folha: i, posicao: nome, x: x0 + r[0] + r[2] / 2, y: H - (r[1] + r[3] / 2), z: zc, w: r[2], h: r[3], d: prof, cor: CORES.puxador });
        });
      }
      // furos (mesma lista em todas as folhas, no lado de cada uma, no centro do perfil), só na parede de trás (-z)
      if (g.furos.lista.length && f.ladoFuro) {
        const lado = f.ladoFuro;
        g.furos.lista.forEach((m, k) => {
          let cx, cy;
          if (lado === 'Topo' || lado === 'Base') {
            if (m < 0 || m > L) return;
            cx = x0 + m; cy = lado === 'Topo' ? H - larg.topo / 2 : larg.base / 2;
          } else {
            if (m < 0 || m > H) return;
            const yDown = g.furos.referenciaInvertida ? H - m : m;
            cy = H - yDown;
            cx = lado === 'Direita' ? x0 + L - larg.dir / 2 : x0 + larg.esq / 2;
          }
          add({ id: `${idf}-furo${k + 1}`, tipo: 'furo', folha: i, x: cx, y: cy, z: zc - T / 2 - FURO_SALTA_MM + FURO_ESP_MM / 2, raio: FURO_DIAM_MM / 2, d: FURO_ESP_MM, cor: CORES.furo });
        });
      }
    });

    // trilhos da porta de correr com sistema: cobrem o vão todo, com folga sobre/sob a porta
    const profTrilho = T + 2 * AFASTO_CORRER_MM + 10;
    const trilho = (t, id, acima) => {
      if (!t) return;
      const s = secaoDoTrilho(t.modelo);
      if (!s) return add({ id, tipo: 'trilho', nome: t.nome, x: xIni + totalW / 2, y: acima ? H + FOLGA_MM + TRILHO_MM / 2 : -(FOLGA_MM + TRILHO_MM / 2), z: 0, w: totalW, h: TRILHO_MM, d: profTrilho, cor: CORES.trilho });
      caixasTrilho(s, { id, comprimento: totalW, x: xIni + totalW / 2, y: acima ? H + FOLGA_MM : -FOLGA_MM - s.altura, z: 0, qtd: t.qtd, passo: 2 * AFASTO_CORRER_MM, nome: t.nome, acabamento: g.acabamento }).forEach(add);
    };
    trilho(g.trilhoSup, 'trilho-sup', true);
    trilho(g.trilhoInf, 'trilho-inf', false);

    return { ok: true, caixas, limites: calcularLimites(caixas), folhas: n, secao: sec ? sec.modelo : null, espessuraPorta: T };
  }

  // normais das laterais, por anel (contorno anti-horário e buracos horários: (dy, -dx) aponta para fora do material).
  // Devolve, para cada aresta i, as normais do início e do fim dela: unidas à vizinha quando a dobra é suave.
  function normaisDoAnel(anel) {
    const n = anel.length, suave = Math.cos(rad(ANGULO_VIVO));
    const faces = anel.map((a, i) => {
      const b = anel[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [dy / l, -dx / l];
    });
    const unir = (propria, vizinha) => {
      if (propria[0] * vizinha[0] + propria[1] * vizinha[1] < suave) return [propria[0], propria[1], 0];
      const x = propria[0] + vizinha[0], y = propria[1] + vizinha[1], l = Math.hypot(x, y) || 1;
      return [x / l, y / l, 0];
    };
    return faces.map((f, i) => [unir(f, faces[(i + n - 1) % n]), unir(f, faces[(i + 1) % n])]);
  }

  // vértices do contorno que levam linha ao longo da peça. Uma por ponto da seção seria um feixe de listras: seção
  // traçada tem dezenas de pontos a menos de 1 mm, e numa peça de metros as linhas caem no mesmo pixel.
  function cantosPrincipais(anel) {
    const xs = anel.map(p => p[0]), ys = anel.map(p => p[1]);
    const lados = [[0, Math.min(...xs)], [0, Math.max(...xs)], [1, Math.min(...ys)], [1, Math.max(...ys)]];
    const cantos = new Set();
    anel.forEach((a, i) => {
      const j = (i + 1) % anel.length, b = anel[j];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < FACE_MIN_MM) return;
      if (lados.some(([e, v]) => Math.abs(a[e] - v) <= ENCOSTO_MM && Math.abs(b[e] - v) <= ENCOSTO_MM)) { cantos.add(i); cantos.add(j); }
    });
    return Array.from(cantos, i => anel[i]);
  }

  // Malha de uma peça de perfil em coordenadas LOCAIS (x,y = seção; z = ao longo da peça, 0..comprimento), com as pontas
  // conforme a junta da seção (PerfilSecoes.pontasPeca): reta = tampas planas; meia_esquadria = tampas no plano de 45°.
  // `triangular(contorno, buracos)` devolve triângulos [i,j,k] sobre contorno+buracos concatenados (no navegador:
  // THREE.ShapeUtils.triangulateShape). Devolve { posicoes, normais } ([x,y,z,...], 3 vértices por triângulo, enrolamento
  // voltado para fora: contorno anti-horário, buracos horários) e { arestas } (pares de pontos das linhas de contorno:
  // o contorno inteiro nas duas pontas e, ao longo da peça, só os cantos principais). `pontasDadas(q) => [inicio, fim]`
  // (opcional) substitui a regra da junta (PerfilSecoes.pontasPeca); sem ele, o resultado é o de sempre.
  function montarMalhaPeca(secao, comprimento, triangular, pontasDadas) {
    const area2 = r => r.reduce((a, q, i) => { const w = r[(i + 1) % r.length]; return a + q[0] * w[1] - w[0] * q[1]; }, 0);
    const horario = r => area2(r) < 0 ? r : r.slice().reverse();
    const anti = r => area2(r) > 0 ? r : r.slice().reverse();
    const contorno = anti(secao.contorno);
    const buracos = (secao.vazados || []).map(horario);
    const pontas = pontasDadas || (q => (SECOES ? SECOES.pontasPeca(secao, q[1], comprimento) : [0, comprimento]));
    const pos = [], nor = [], arestas = [];
    const tri = (a, b, c, na, nb, nc) => { pos.push(...a, ...b, ...c); nor.push(...na, ...(nb || na), ...(nc || na)); };
    const v0 = q => [q[0], q[1], pontas(q)[0]], v1 = q => [q[0], q[1], pontas(q)[1]];
    // laterais: um quad por aresta de cada anel
    [contorno, ...buracos].forEach(anel => {
      const normais = normaisDoAnel(anel);
      for (let i = 0; i < anel.length; i++) {
        const a = anel[i], b = anel[(i + 1) % anel.length], [na, nb] = normais[i];
        tri(v0(a), v0(b), v1(b), na, nb, nb); tri(v0(a), v1(b), v1(a), na, nb, na);
        arestas.push(...v0(a), ...v0(b), ...v1(a), ...v1(b));
      }
    });
    cantosPrincipais(contorno).forEach(q => arestas.push(...v0(q), ...v1(q)));
    // tampas: a de z crescente (fim) sai com enrolamento anti-horário em xy; a do início, invertida
    const todos = contorno.concat(...buracos);
    triangular(contorno, buracos).forEach(([i, j, k]) => {
      let A = todos[i], B = todos[j], C = todos[k];
      if ((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]) < 0) { const t = B; B = C; C = t; } // força anti-horário
      tri(v1(A), v1(B), v1(C), [0, 0, 1]);
      tri(v0(A), v0(C), v0(B), [0, 0, -1]);
    });
    // na meia-esquadria as tampas são inclinadas: a normal delas sai dos próprios vértices
    if (secao.junta === 'meia_esquadria') {
      for (let i = 0; i < pos.length; i += 9) {
        if (Math.abs(nor[i + 2]) < 0.5) continue; // lateral
        const u = [0, 1, 2].map(k => pos[i + 3 + k] - pos[i + k]), w = [0, 1, 2].map(k => pos[i + 6 + k] - pos[i + k]);
        const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...x) || 1;
        for (let k = 0; k < 9; k++) nor[i + k] = x[k % 3] / l;
      }
    }
    return { posicoes: pos, normais: nor, arestas };
  }

  function calcularLimites(caixas) {
    const mn = { x: Infinity, y: Infinity, z: Infinity }, mx = { x: -Infinity, y: -Infinity, z: -Infinity };
    caixas.forEach(c => {
      const hw = c.tipo === 'furo' ? c.raio : c.w / 2, hh = c.tipo === 'furo' ? c.raio : c.h / 2, hd = c.d / 2;
      mn.x = Math.min(mn.x, c.x - hw); mx.x = Math.max(mx.x, c.x + hw);
      mn.y = Math.min(mn.y, c.y - hh); mx.y = Math.max(mx.y, c.y + hh);
      mn.z = Math.min(mn.z, c.z - hd); mx.z = Math.max(mx.z, c.z + hd);
    });
    if (!caixas.length) return null;
    return {
      min: mn, max: mx,
      centro: { x: (mn.x + mx.x) / 2, y: (mn.y + mx.y) / 2, z: (mn.z + mx.z) / 2 },
      tamanho: { x: mx.x - mn.x, y: mx.y - mn.y, z: mx.z - mn.z }
    };
  }

  // Distância da câmera para a cena caber na tela (com margem), pelo maior de largura/altura
  function distanciaEnquadrar(limites, fovGraus, aspecto) {
    if (!limites) return 3000;
    const a = aspecto > 0 ? aspecto : 1;
    const meioV = rad(fovGraus) / 2;
    const meioH = Math.atan(Math.tan(meioV) * a);
    const raioY = limites.tamanho.y / 2, raioX = limites.tamanho.x / 2, prof = limites.tamanho.z / 2;
    const dY = raioY / Math.tan(meioV), dX = raioX / Math.tan(meioH);
    return (Math.max(dX, dY) + prof) * 1.12;
  }

  // Posição da câmera em órbita em volta do alvo (az/el em graus; az 0 = de frente, +az gira para a direita)
  function posicaoCamera(alvo, az, el, dist) {
    const a = rad(az), e = rad(el);
    return {
      x: alvo.x + dist * Math.sin(a) * Math.cos(e),
      y: alvo.y + dist * Math.sin(e),
      z: alvo.z + dist * Math.cos(a) * Math.cos(e)
    };
  }

  const limitar = (v, a, b) => Math.min(Math.max(v, a), b);

  // ----------------------------------------------------------------------
  // PARTE DO NAVEGADOR (WebGL). Nada abaixo roda no Node.
  // ----------------------------------------------------------------------
  let promessaThree = null;
  function carregarThree() {
    if (raiz.THREE) return Promise.resolve(raiz.THREE);
    if (promessaThree) return promessaThree;
    promessaThree = new Promise((ok, erro) => {
      const sc = document.createElement('script');
      sc.src = BIBLIOTECAS.three.url;
      sc.integrity = BIBLIOTECAS.three.integrity;
      sc.crossOrigin = 'anonymous';
      sc.onload = () => raiz.THREE ? ok(raiz.THREE) : erro(new Error('Three.js não carregou'));
      sc.onerror = () => { promessaThree = null; erro(new Error('Não foi possível carregar o Three.js')); };
      document.head.appendChild(sc);
    });
    return promessaThree;
  }

  function webglDisponivel() {
    try {
      const c = document.createElement('canvas');
      return !!(raiz.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (_) { return false; }
  }

  // malhas Three.js de uma lista de caixas de montarCaixas (também usadas pela apresentação no ambiente)
  function criarMalhas(T, caixas) {
    const grupo = new T.Group();
    caixas.forEach(cx => {
      let geom, mat, contornoDaPeca = null;
      const cor = new T.Color(cx.cor);
      if (cx.secao) {
        // extrusão da seção real ao longo do comprimento, depois orientada pelos eixos calculados em montarCaixas
        // malha própria (pontas em 45° quando a junta é meia_esquadria; tampas trianguladas, nada de oco aberto)
        const pt = q => new T.Vector2(q[0], q[1]);
        const triangular = (cont, bur) => T.ShapeUtils.triangulateShape(cont.map(pt), bur.map(b => b.map(pt)));
        const malhaPeca = montarMalhaPeca(cx.secao, cx.comprimento, triangular);
        geom = new T.BufferGeometry();
        geom.setAttribute('position', new T.Float32BufferAttribute(malhaPeca.posicoes, 3));
        geom.setAttribute('normal', new T.Float32BufferAttribute(malhaPeca.normais, 3));
        contornoDaPeca = new T.BufferGeometry();
        contornoDaPeca.setAttribute('position', new T.Float32BufferAttribute(malhaPeca.arestas, 3));
        const e = cx.eixos;
        const m = new T.Matrix4().makeBasis(new T.Vector3(...e.sx), new T.Vector3(...e.sy), new T.Vector3(...e.sz));
        m.setPosition(cx.origem[0], cx.origem[1], cx.origem[2]);
        geom.applyMatrix4(m);
        contornoDaPeca.applyMatrix4(m);
        mat = new T.MeshStandardMaterial({ color: cor, roughness: num(cx.rugosidade, 0.55), metalness: num(cx.metal, 0.45) });
      } else if (cx.tipo === 'furo') {
        geom = new T.CylinderGeometry(cx.raio, cx.raio, cx.d, 20);
        geom.rotateX(Math.PI / 2); // eixo do furo ao longo de z
        mat = new T.MeshStandardMaterial({ color: cor, roughness: 0.9, metalness: 0 });
      } else {
        geom = new T.BoxGeometry(Math.max(cx.w, 0.1), Math.max(cx.h, 0.1), Math.max(cx.d, 0.1));
        mat = cx.tipo === 'vidro'
          ? new T.MeshStandardMaterial({ color: cor, roughness: num(cx.rugosidade, 0.1), metalness: num(cx.metal, 0), transparent: cx.opacidade < 1, opacity: cx.opacidade, depthWrite: !(cx.opacidade < 1) })
          : new T.MeshStandardMaterial({ color: cor, roughness: num(cx.rugosidade, cx.tipo === 'puxador' ? 0.5 : 0.55), metalness: num(cx.metal, cx.tipo === 'puxador' ? 0.3 : 0.45) });
      }
      const malha = new T.Mesh(geom, mat);
      if (cx.biblioteca) malha.userData.biblioteca = true; // material escolhido no cadastro de acabamentos
      if (cx.madeira) malha.userData.madeira = true;
      if (cx.reflexo !== undefined) malha.userData.reflexo = cx.reflexo; // vidro: força do reflexo pedida pelo revestimento
      if (cx.listras) malha.userData.listras = cx.w; // vidro canelado: a apresentação desenha as estrias
      if (cx.trama) malha.userData.trama = { w: cx.w, h: cx.h }; // palha: a apresentação desenha a trama
      if (cx.secao) malha.position.set(0, 0, 0); // a geometria já está na posição final
      else malha.position.set(cx.x, cx.y, cx.z);
      if (cx.tipo === 'vidro') malha.renderOrder = 2;
      grupo.add(malha);
      if (cx.tipo === 'vidro' && !cx.trama) {
        // borda realçada do vidro: linhas mais escuras, desenhadas depois (renderOrder 3), sem escrever profundidade
        const borda = new T.LineSegments(new T.EdgesGeometry(geom), new T.LineBasicMaterial({ color: new T.Color(CORES.vidroBorda), transparent: true, opacity: 0.9, depthWrite: false }));
        borda.position.copy(malha.position);
        borda.renderOrder = 3;
        grupo.add(borda);
      }
      if (cx.tipo === 'perfil' || cx.tipo === 'divisor' || cx.tipo === 'trilho' || cx.tipo === 'puxador') {
        const linhas = new T.LineSegments(contornoDaPeca || new T.EdgesGeometry(geom), new T.LineBasicMaterial({ color: new T.Color(CORES.contorno) }));
        linhas.position.copy(malha.position);
        grupo.add(linhas);
      }
    });
    return grupo;
  }

  // criar(container, { aoErro }) -> controlador. O container é um <div>; o canvas é criado dentro dele.
  function criar(container, opcoes) {
    const aoErro = (opcoes && opcoes.aoErro) || (() => {});
    const c = {
      geo: null, visivel: false, THREE: null,
      renderer: null, cena: null, camera: null, grupo: null,
      az: VISTAS.perspectiva.az, el: VISTAS.perspectiva.el, dist: 3000, distBase: 3000,
      auto: false, raf: 0, sujo: false, obs: null, ponteiros: new Map(), limites: null, vistaAtual: 'perspectiva', pan: [0, 0, 0]
    };

    function tamanhoCanvas() {
      const r = container.getBoundingClientRect();
      return { w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) };
    }

    function corFundo() {
      let cor = '';
      try { cor = getComputedStyle(container).backgroundColor; } catch (_) { /* usa o fallback */ }
      return cor && cor !== 'rgba(0, 0, 0, 0)' ? cor : '#1f242c';
    }

    function limparCena() {
      if (!c.grupo || !c.cena) return;
      c.grupo.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
      c.cena.remove(c.grupo);
      c.grupo = null;
    }

    function construirCena() {
      const T = c.THREE;
      limparCena();
      const res = c.geo ? montarCaixas(c.geo) : { ok: false };
      if (!res.ok) { c.limites = null; return false; }
      c.limites = res.limites;
      const grupo = criarMalhas(T, res.caixas);
      c.cena.add(grupo);
      c.grupo = grupo;
      return true;
    }

    function aplicarCamera() {
      if (!c.camera || !c.limites) return;
      const m = c.limites.centro, alvo = { x: m.x + c.pan[0], y: m.y + c.pan[1], z: m.z + c.pan[2] };
      const p = posicaoCamera(alvo, c.az, c.el, c.dist);
      c.camera.position.set(p.x, p.y, p.z);
      c.camera.lookAt(alvo.x, alvo.y, alvo.z);
    }

    function enquadrar() {
      if (!c.camera) return;
      const t = tamanhoCanvas();
      c.distBase = distanciaEnquadrar(c.limites, c.camera.fov, t.w / t.h);
      c.dist = c.distBase;
      c.pan = [0, 0, 0];
    }

    function desenhar() {
      c.raf = 0;
      if (!c.visivel || !c.renderer) return;
      if (c.auto) c.az += 0.6;
      aplicarCamera();
      c.renderer.render(c.cena, c.camera);
      c.sujo = false;
      if (c.auto) c.raf = requestAnimationFrame(desenhar); // só continua em loop se estiver girando
    }
    function pedirQuadro() {
      if (!c.visivel || !c.renderer || c.raf) return;
      c.raf = requestAnimationFrame(desenhar);
    }

    function ajustarTamanho() {
      if (!c.renderer) return;
      const t = tamanhoCanvas();
      c.renderer.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, 2));
      c.renderer.setSize(t.w, t.h, false);
      c.renderer.domElement.style.width = '100%';
      c.renderer.domElement.style.height = '100%';
      c.camera.aspect = t.w / t.h;
      c.camera.updateProjectionMatrix();
    }

    // ----- controles próprios: botão do meio ou Alt + arrastar gira (com Shift desloca); um dedo gira; roda/pinça dá zoom -----
    function aoPressionar(e) {
      const gesto = GESTOS.classificar(e);
      if (gesto !== 'toque' && !GESTOS.ehCamera(gesto)) return; // aqui não há o que pegar: o esquerdo sozinho não faz nada
      if (GESTOS.ehCamera(gesto)) e.preventDefault();
      if (e.altKey) GESTOS.usouAlt(document);
      c.ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY, gesto });
      try { e.target.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ }
    }
    function aoMover(e) {
      const ant = c.ponteiros.get(e.pointerId);
      if (!ant) return;
      if (c.ponteiros.size === 2) {
        const [a, b] = Array.from(c.ponteiros.values());
        const antes = Math.hypot(a.x - b.x, a.y - b.y);
        c.ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY, gesto: ant.gesto });
        const [a2, b2] = Array.from(c.ponteiros.values());
        const agora = Math.hypot(a2.x - b2.x, a2.y - b2.y);
        if (antes > 0 && agora > 0) c.dist = limitar(c.dist * antes / agora, c.distBase * 0.25, c.distBase * 4);
      } else {
        if (ant.gesto === 'deslocar') {
          const d = GESTOS.deslocarVista(c.az, c.el, c.dist, c.camera.fov, tamanhoCanvas().h, e.clientX - ant.x, e.clientY - ant.y);
          c.pan = c.pan.map((x, i) => limitar(x + d[i], -8000, 8000));
        } else {
          c.az -= (e.clientX - ant.x) * 0.5;
          c.el = limitar(c.el + (e.clientY - ant.y) * 0.5, -85, 85);
        }
        c.ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY, gesto: ant.gesto });
      }
      pedirQuadro();
    }
    function aoSoltar(e) { c.ponteiros.delete(e.pointerId); }
    function aoRolar(e) {
      e.preventDefault();
      c.dist = limitar(c.dist * (e.deltaY > 0 ? 1.1 : 0.9), c.distBase * 0.25, c.distBase * 4);
      pedirQuadro();
    }

    function ligarEventos(el) {
      el.style.touchAction = 'none';
      el.addEventListener('pointerdown', aoPressionar);
      el.addEventListener('pointermove', aoMover);
      el.addEventListener('pointerup', aoSoltar);
      el.addEventListener('pointercancel', aoSoltar);
      GESTOS.semRolagemDoMeio(el);
      el.addEventListener('wheel', aoRolar, { passive: false });
    }

    // cria o renderer (ao mostrar); se o WebGL falhar, avisa e o 2D segue
    function montarRenderer() {
      const T = c.THREE;
      try {
        c.renderer = new T.WebGLRenderer({ antialias: true });
      } catch (err) { c.renderer = null; aoErro('Não foi possível iniciar o 3D neste navegador (WebGL).'); return false; }
      c.cena = new T.Scene();
      c.cena.background = new T.Color(corFundo());
      c.camera = new T.PerspectiveCamera(35, 1, 10, 100000);
      c.cena.add(new T.AmbientLight(0xffffff, 0.75));
      const l1 = new T.DirectionalLight(0xffffff, 0.8); l1.position.set(1500, 3000, 4000); c.cena.add(l1);
      const l2 = new T.DirectionalLight(0xffffff, 0.35); l2.position.set(-2500, 1000, -2000); c.cena.add(l2);
      container.appendChild(c.renderer.domElement);
      ligarEventos(c.renderer.domElement);
      ajustarTamanho();
      return true;
    }

    function liberar() {
      if (c.raf) { cancelAnimationFrame(c.raf); c.raf = 0; }
      if (c.obs) { c.obs.disconnect(); c.obs = null; }
      limparCena();
      if (c.renderer) {
        const el = c.renderer.domElement;
        c.renderer.dispose();
        try { c.renderer.forceContextLoss(); } catch (_) { /* já perdido */ }
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }
      c.renderer = null; c.cena = null; c.camera = null; c.ponteiros.clear();
    }

    const api = {
      suportado: webglDisponivel,
      // mostra o 3D: carrega o Three.js na 1ª vez, cria o renderer e desenha o último estado
      async mostrar() {
        if (c.visivel) return true;
        if (!webglDisponivel()) { aoErro('Este navegador não tem WebGL: o 3D não está disponível (o 2D continua normal).'); return false; }
        try { c.THREE = await carregarThree(); } catch (err) { aoErro(err.message || 'Falha ao carregar o 3D.'); return false; }
        if (c.visivel) return true;
        c.visivel = true;
        if (!montarRenderer()) { c.visivel = false; return false; }
        if (typeof ResizeObserver === 'function') {
          c.obs = new ResizeObserver(() => { ajustarTamanho(); pedirQuadro(); });
          c.obs.observe(container);
        }
        if (construirCena()) { enquadrar(); }
        pedirQuadro();
        return true;
      },
      // esconde o 3D e libera o WebGL (dispose); o estado (geo, vista) fica guardado
      esconder() { c.visivel = false; liberar(); },
      // recebe a geometria nova (o que geometria3D() lê do formulário); só redesenha se estiver visível
      atualizar(geo) {
        c.geo = geo;
        if (!c.visivel || !c.renderer) return;
        const tinha = !!c.limites;
        if (construirCena()) { if (!tinha) enquadrar(); }
        pedirQuadro();
      },
      vista(nome) {
        const v = VISTAS[nome]; if (!v) return;
        c.az = v.az; c.el = v.el; c.vistaAtual = nome;
        c.dist = c.distBase;
        c.pan = [0, 0, 0];
        pedirQuadro();
      },
      girarAuto(ligado) { c.auto = !!ligado; pedirQuadro(); },
      resetar() { c.auto = false; enquadrar(); api.vista('perspectiva'); },
      estado() { return { visivel: c.visivel, auto: c.auto, vista: c.vistaAtual, temRenderer: !!c.renderer }; },
      destruir() { c.visivel = false; liberar(); }
    };
    return api;
  }

  return {
    CORES, VISTAS, BIBLIOTECAS, PERFIL_MM, DIVISOR_MM, FURO_DIAM_MM, TRILHO_MM, FOLGA_MM, ESP_PORTA_MM,
    comprimentoPuxador, espessuraPuxador, retanguloPuxador, normalizarGeometria, montarCaixas, caixasTrilho, secaoDoTrilho, montarMalhaPeca, calcularLimites,
    distanciaEnquadrar, posicaoCamera, criar, webglDisponivel, carregarThree, criarMalhas
  };
});
