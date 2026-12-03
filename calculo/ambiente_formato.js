// ==========================================================================
// Ambientes importados do 3D: FORMATO e VALIDAÇÃO do arquivo (PURO; servidor e navegador).
// Sistema do arquivo: x direita, y para cima (piso em 0), z para o observador, em mm. Cada encaixe define um sistema
// local (origem no centro do vão no piso, parede em z = 0, frente em +z); giro em torno de y.
// O arquivo é só dado: campo desconhecido é recusado e a validação devolve uma cópia limpa.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.AmbienteFormato = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LIMITES = { bytes: 204800, pecas: 600, nome: 80, coord: 30000 };
  const TIPOS = ['divisoria', 'armario', 'vao'];
  const CLASSES = ['piso', 'parede', 'forro', 'janela', 'detalhe'];
  const MATERIAIS = ['gesso', 'parede', 'piso-madeira', 'piso-porcelanato', 'piso-deck', 'madeira', 'madeira-clara', 'madeira-escura',
    'branco', 'cinza', 'pedra', 'preto', 'inox', 'tecido', 'almofada', 'luz', 'tapete', 'planta', 'vidro-guarda', 'ceu'];
  const GIROS = [0, 90, 180, 270];
  const MAX_ERROS = 20;
  const CAIXA = ['x1', 'x2', 'y1', 'y2', 'z1', 'z2'];

  const COS = { 0: 1, 90: 0, 180: -1, 270: 0 }, SEN = { 0: 0, 90: 1, 180: 0, 270: -1 };
  // ponto do arquivo -> sistema local do encaixe (desfaz o giro)
  function pontoLocal(x, z, e) {
    const dx = x - e.x, dz = z - e.z, c = COS[e.giro], s = SEN[e.giro];
    return [dx * c - dz * s, dx * s + dz * c];
  }
  function paraLocal(b, e) {
    const [ax, az] = pontoLocal(b.x1, b.z1, e), [bx, bz] = pontoLocal(b.x2, b.z2, e);
    return { x1: Math.min(ax, bx), x2: Math.max(ax, bx), y1: b.y1, y2: b.y2, z1: Math.min(az, bz), z2: Math.max(az, bz) };
  }

  const objeto = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const numero = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= LIMITES.coord;
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  function validar(entrada, catalogo) {
    const erros = [];
    const erro = t => { if (erros.length < MAX_ERROS) erros.push(t); };
    // confere os campos de um objeto contra { campo: conferidor } e devolve a cópia limpa
    function campos(o, onde, regras) {
      if (!objeto(o)) { erro(`${onde}: deveria ser um objeto.`); return null; }
      Object.keys(o).filter(k => !tem(regras, k)).forEach(k => erro(`${onde}: campo desconhecido "${String(k).slice(0, 40)}".`));
      const copia = {};
      Object.keys(regras).forEach(k => { copia[k] = regras[k](o[k], `${onde}.${k}`); });
      return copia;
    }
    const num = (v, onde) => { if (!numero(v)) erro(`${onde}: número inválido (use mm, entre -${LIMITES.coord} e ${LIMITES.coord}).`); return v; };
    const positivo = (v, onde) => { if (!numero(v) || v <= 0) erro(`${onde}: informe um número maior que zero.`); return v; };
    const um = (lista, nome) => (v, onde) => { if (!lista.includes(v)) erro(`${onde}: ${nome} desconhecido (${String(v).slice(0, 40)}). Use: ${lista.join(', ')}.`); return v; };
    const texto = max => (v, onde) => {
      if (typeof v !== 'string' || !v.trim() || v.trim().length > max) { erro(`${onde}: texto de 1 a ${max} caracteres.`); return ''; }
      return v.trim();
    };
    const lista = (v, onde) => { if (!Array.isArray(v)) { erro(`${onde}: deveria ser uma lista.`); return []; } return v; };

    const bruto = campos(entrada, 'ambiente', {
      formato: (v, o) => { if (v !== 'elegance-ambiente') erro(`${o}: formato não reconhecido.`); return v; },
      versao: (v, o) => { if (v !== 1) erro(`${o}: versão não suportada (use 1).`); return v; },
      nome: texto(LIMITES.nome),
      encaixes: lista, estrutura: lista, moveis: lista
    });
    if (!bruto) return { ok: false, erros };
    if (bruto.estrutura.length + bruto.moveis.length > LIMITES.pecas) return { ok: false, erros: [`O ambiente tem mais de ${LIMITES.pecas} peças.`] };

    const comodo = (v, o) => {
      const c = campos(v, o, { esq: num, dir: num, frente: num, fundo: num, teto: positivo });
      if (c && !(c.esq < c.dir && c.fundo < c.frente)) erro(`${o}: esq deve ser menor que dir e fundo menor que frente.`);
      return c;
    };
    const encaixes = bruto.encaixes.map((e, i) => campos(e, `encaixes[${i}]`, {
      tipo: um(TIPOS, 'tipo de encaixe'), x: num, z: num, giro: um(GIROS, 'giro'), altura: positivo, largura: positivo, parede: positivo, comodo,
      camera: (v, o) => campos(v, o, { az: num, el: num, distancia: positivo, mira: num }),
      passeio: (v, o) => campos(v, o, { x: num, z: num, olharX: num, olharZ: num })
    }));
    if (!encaixes.length) erro('Informe ao menos um encaixe.');
    if (new Set(encaixes.map(e => e && e.tipo)).size !== encaixes.length) erro('Há mais de um encaixe do mesmo tipo.');

    const ids = new Set();
    const id = (v, o) => {
      const t = texto(40)(v, o);
      if (t && ids.has(t)) erro(`${o}: id repetido (${t}).`);
      ids.add(t);
      return t;
    };
    const estrutura = bruto.estrutura.map((p, i) => {
      const c = campos(p, `estrutura[${i}]`, { id, classe: um(CLASSES, 'classe'), material: um(MATERIAIS, 'material'), x1: num, x2: num, y1: num, y2: num, z1: num, z2: num });
      if (!c || !CAIXA.every(k => numero(c[k]))) return c;
      const plana = c.classe === 'piso' || c.classe === 'forro';
      if (!(c.x2 > c.x1 && c.z2 > c.z1 && (plana ? c.y2 >= c.y1 : c.y2 > c.y1))) erro(`estrutura "${c.id}": cada medida final deve ser maior que a inicial.`);
      return c;
    });
    const tipos = objeto(catalogo) ? Object.keys(catalogo) : [];
    const moveis = bruto.moveis.map((m, i) => {
      const o = `moveis[${i}]`;
      const c = campos(m, o, { id, tipo: um(tipos, 'tipo de móvel'), tamanho: v => v, x: num, y: num, z: num, giro: um(GIROS, 'giro') });
      if (c && tipos.includes(c.tipo)) um(Object.keys(catalogo[c.tipo].tamanhos), `tamanho de ${c.tipo}`)(c.tamanho, `${o}.tamanho`);
      return c;
    });
    if (erros.length) return { ok: false, erros };

    encaixes.filter(e => e.tipo !== 'armario').forEach(e => {
      estrutura.filter(p => p.classe !== 'piso' && p.classe !== 'forro').forEach(p => {
        const b = paraLocal(p, e), meia = e.largura / 2, fundo = e.parede / 2;
        const invade = (a1, a2, v1, v2) => Math.min(a2, v2) - Math.max(a1, v1) > 1;
        if (invade(b.x1, b.x2, -meia, meia) && invade(b.y1, b.y2, 0, e.altura) && invade(b.z1, b.z2, -fundo, fundo)) {
          erro(`estrutura "${p.id}": está dentro do vão do encaixe ${e.tipo}.`);
        }
      });
    });
    if (erros.length) return { ok: false, erros };
    return { ok: true, ambiente: { formato: bruto.formato, versao: bruto.versao, nome: bruto.nome, encaixes, estrutura, moveis } };
  }

  function lerTexto(t, catalogo) {
    const s = String(t == null ? '' : t);
    if (new TextEncoder().encode(s).length > LIMITES.bytes) return { ok: false, erros: [`O arquivo passa de ${LIMITES.bytes / 1024} KB.`] };
    let o;
    try { o = JSON.parse(s); } catch (_) { return { ok: false, erros: ['O texto não é um JSON válido.'] }; }
    return validar(o, catalogo);
  }

  return { LIMITES, TIPOS, CLASSES, MATERIAIS, GIROS, pontoLocal, paraLocal, validar, lerTexto };
});
