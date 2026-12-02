// ==========================================================================
// Apresentação 3D: ambientes das divisórias de correr (PURO, sem DOM). Cada cenário = par de ambientes x
// instalação (trilho no gesso ou em portal). Peças em mm: caixa, cilindro ou plano de uma face só (forro,
// paredes do cômodo e céu somem quando vistos por fora). Vão centrado em x = 0, parede divisória em z = 0;
// o primeiro ambiente do par fica na frente (z > 0), o segundo atrás da porta (z < 0).
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.ApresentacaoAmbientes = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FUNDO = 3500, PAREDE = 120, PORTAL = 150, PROF_PORTAL = 200;
  const MEIA_MOVEIS = 1500; // meia-largura para a qual os móveis são desenhados; cômodo mais estreito os aperta
  const RECUO = 800;        // de parede a parede, os móveis da frente ficam mais longe do vão (fora da passagem)
  const INSTALACOES = [{ id: 'gesso', rotulo: 'No gesso' }, { id: 'portal', rotulo: 'Em portal' }];
  const PARES = [
    { id: 'varanda-sala', rotulo: 'Varanda ↔ Sala', frente: 'varanda', fundo: 'sala' },
    { id: 'cozinha-servico', rotulo: 'Cozinha ↔ Área de serviço', frente: 'cozinha', fundo: 'servico' },
    { id: 'cozinha-sala', rotulo: 'Cozinha ↔ Sala', frente: 'cozinha', fundo: 'sala' }
  ];
  const PISOS = { varanda: 'piso-deck', sala: 'piso-madeira', cozinha: 'piso-porcelanato', servico: 'piso-porcelanato' };

  const idCenario = (par, instalacao) => `${par}:${instalacao}`;
  const IDS = PARES.flatMap(p => INSTALACOES.map(i => idCenario(p.id, i.id)));
  function ler(id) {
    if (!IDS.includes(id)) return null;
    const [par, instalacao] = id.split(':');
    return { par, instalacao };
  }
  // distância da divisória até a frente do vão, para folhas que correm por fora
  const face = instalacao => (instalacao === 'portal' ? PROF_PORTAL / 2 : PAREDE / 2);

  // ----- móveis de cada ambiente. m = { V, meia, forro, add(id, material, x, y, z, w, h, d, extra), pe(...) } -----
  // pe = apoiado: x, z no centro e y0 = altura da base
  const MOVEIS = {
    sala(m) {
      const z = -2550, larg = 2200;
      m.pe('tapete', 'tapete', 0, 0, -2100, 2600, 12, 1900, { papel: 'objeto' });
      m.pe('sofa-assento', 'tecido', 0, 80, z, larg, 340, 900);
      m.pe('sofa-encosto', 'tecido', 0, 420, z - 340, larg, 420, 220);
      m.pe('sofa-braco-esq', 'tecido', -larg / 2 + 90, 420, z + 110, 180, 200, 680);
      m.pe('sofa-braco-dir', 'tecido', larg / 2 - 90, 420, z + 110, 180, 200, 680);
      m.pe('sofa-almofada-esq', 'almofada', -520, 420, z - 170, 420, 320, 140);
      m.pe('sofa-almofada-dir', 'almofada', 520, 420, z - 170, 420, 320, 140);
      m.pe('mesa-centro', 'madeira', 0, 300, -1500, 1000, 50, 550);
      m.pe('mesa-centro-pe', 'preto', 0, 0, -1500, 700, 300, 350);
      // estante com nichos na parede direita
      const x = m.meia - 220, ze = -2000;
      m.pe('estante-fundo', 'madeira', m.meia - 20, 0, ze, 40, 2100, 2200);
      [-1100, -370, 370, 1100].forEach((d, i) => m.pe(`estante-lado${i}`, 'madeira', x, 0, ze + d * 0.98, 360, 2100, 36));
      [0, 700, 1400, 2064].forEach((y, i) => m.pe(`estante-prateleira${i}`, 'madeira', x, y, ze, 360, 36, 2192));
      m.pe('estante-tv', 'preto', x, 800, ze, 60, 520, 660);
      m.pe('estante-vaso', 'branco', x, 1436, ze - 720, 160, 260, 160, { forma: 'cilindro' });
      m.pe('estante-livros', 'almofada', x, 1436, ze + 720, 220, 240, 420);
      m.add('quadro', 'almofada', -m.meia * 0.45, 1500, -FUNDO + 30, 900, 650, 30, { papel: 'movel' });
    },
    cozinha(m) {
      const x = m.meia - 300, z = 1300, comp = 2000;
      m.pe('gabinete', 'cinza', x, 100, z, 600, 760, comp);
      m.pe('gabinete-rodape', 'preto', x + 30, 0, z, 540, 100, comp);
      m.pe('tampo', 'pedra', x - 10, 860, z, 620, 40, comp + 20);
      m.pe('cooktop', 'preto', x - 20, 900, z + 500, 480, 14, 600);
      m.pe('cuba', 'inox', x - 20, 900, z - 480, 400, 20, 520);
      m.pe('torneira', 'inox', x + 220, 900, z - 480, 40, 320, 40, { forma: 'cilindro' });
      m.pe('forno', 'preto', x - 305, 250, z + 500, 20, 520, 580);
      m.pe('aereo', 'branco', m.meia - 180, 1450, z, 360, Math.min(700, m.forro - 1500), comp);
      // geladeira na parede esquerda
      m.pe('geladeira', 'inox', -m.meia + 360, 0, 1500, 700, 1850, 720);
      m.pe('geladeira-puxador', 'preto', -m.meia + 725, 900, 1250, 30, 700, 30);
      m.pe('despensa', 'branco', -m.meia + 330, 0, 2300, 640, Math.min(2100, m.forro - 50), 800);
    },
    servico(m) {
      const z = -FUNDO + 340;
      m.pe('tanque-gabinete', 'branco', -650, 0, z, 700, 800, 600);
      m.pe('tanque-cuba', 'inox', -650, 800, z, 620, 120, 520);
      m.pe('tanque-torneira', 'inox', -650, 920, z - 220, 40, 260, 40, { forma: 'cilindro' });
      m.pe('maquina', 'branco', 250, 0, z, 680, 960, 640);
      m.add('maquina-visor', 'preto', 250, 470, z + 335, 420, 420, 30, { papel: 'movel', forma: 'cilindro', eixo: 'z' });
      m.pe('maquina-painel', 'cinza', 250, 790, z + 330, 620, 110, 20);
      m.pe('prateleira', 'madeira', -200, 1550, -FUNDO + 180, 1900, 40, 320);
      m.pe('prateleira-frascos', 'almofada', -500, 1590, -FUNDO + 180, 500, 260, 200);
      [-2300, -2050, -1800].forEach((zv, i) => m.pe(`varal${i}`, 'inox', 0, m.forro - 380, zv, 1500, 24, 24));
      [-750, 750].forEach((xv, i) => m.pe(`varal-haste${i}`, 'inox', xv, m.forro - 380, -2050, 16, 380, 16));
    },
    varanda(m) {
      const z = FUNDO - 80;
      m.pe('guarda-corpo', 'vidro-guarda', 0, 80, z, m.meia * 2, 960, 20, { papel: 'guarda' });
      m.pe('guarda-corpo-corrimao', 'inox', 0, 1040, z, m.meia * 2, 50, 70, { papel: 'guarda' });
      m.pe('guarda-corpo-base', 'cinza', 0, 0, z, m.meia * 2, 80, 90, { papel: 'guarda' });
      const x = m.meia - 650;
      m.pe('mesa-tampo', 'branco', x, 720, 1300, 700, 30, 700, { forma: 'cilindro' });
      m.pe('mesa-pe', 'preto', x, 0, 1300, 80, 720, 80, { forma: 'cilindro' });
      [-620, 620].forEach((dz, i) => {
        m.pe(`cadeira${i}-assento`, 'madeira', x, 420, 1300 + dz, 450, 50, 450);
        m.pe(`cadeira${i}-base`, 'preto', x, 0, 1300 + dz, 360, 420, 360);
        m.pe(`cadeira${i}-encosto`, 'madeira', x, 470, 1300 + dz * 1.32, 450, 420, 50);
      });
      [[-m.meia + 300, 1100, 'vaso-a'], [-m.meia + 300, 2200, 'vaso-b']].forEach(([xv, zv, id]) => {
        m.pe(id, 'cinza', xv, 0, zv, 360, 420, 360, { forma: 'cilindro' });
        m.pe(`${id}-planta`, 'planta', xv, 420, zv, 480, 720, 480, { forma: 'cilindro' });
      });
    }
  };

  // montar({ id, vao:{altura,largura}, raias, passo, zs, porFora, paredeAParede }) -> { pecas, forro, face }
  function montar({ id, vao, raias, passo, zs, porFora, paredeAParede }) {
    const c = ler(id), par = PARES.find(p => p.id === c.par), portal = c.instalacao === 'portal';
    const V = vao.largura, A = vao.altura;
    const borda = V / 2 + (portal ? PORTAL : 0);
    const meia = paredeAParede ? borda : V / 2 + Math.max(1200, V); // de parede a parede o cômodo tem a largura do vão
    const forro = portal ? Math.max(2700, A + 450) : A;
    const pecas = [];
    const add = (pid, material, x, y, z, w, h, d, extra) => pecas.push({ id: pid, papel: 'movel', material, x, y, z, w, h, d, ...extra });
    const pe = (pid, material, x, y0, z, w, h, d, extra) => add(pid, material, x, y0 + h / 2, z, w, h, d, extra);

    // cômodos: piso, forro, paredes laterais e de fundo (a varanda tem céu no lugar da parede de fundo)
    [['frente', 1], ['fundo', -1]].forEach(([lado, s]) => {
      const amb = par[lado], meioZ = s * FUNDO / 2, e = { forma: 'plano', ambiente: lado };
      add(`piso-${lado}`, PISOS[amb], 0, 0, meioZ, meia * 2, 0, FUNDO, { ...e, papel: 'piso', normal: '+y' });
      add(`forro-${lado}`, 'gesso', 0, forro, meioZ, meia * 2, 0, FUNDO, { ...e, papel: 'forro', normal: '-y' });
      add(`lateral-esq-${lado}`, 'parede', -meia, forro / 2, meioZ, 0, forro, FUNDO, { ...e, papel: 'parede', normal: '+x' });
      add(`lateral-dir-${lado}`, 'parede', meia, forro / 2, meioZ, 0, forro, FUNDO, { ...e, papel: 'parede', normal: '-x' });
      const ceu = amb === 'varanda';
      add(`${ceu ? 'ceu' : 'fundo-parede'}-${lado}`, ceu ? 'ceu' : 'parede', 0, forro / 2, s * FUNDO, meia * 2, forro, 0,
        { ...e, papel: ceu ? 'ceu' : 'parede', normal: s > 0 ? '-z' : '+z' });
    });

    // parede divisória em volta do vão
    const larg = meia - borda;
    const parede = (pid, x, y, w, h) => add(pid, 'parede', x, y, 0, w, h, PAREDE, { papel: 'parede' });
    if (larg > 0) {
      parede('parede-esq', -borda - larg / 2, forro / 2, larg, forro);
      parede('parede-dir', borda + larg / 2, forro / 2, larg, forro);
    }

    const meio = (Math.min(...zs) + Math.max(...zs)) / 2, profRaias = raias * passo + 20;
    if (portal) {
      // pórtico largo e revestido, avançando da parede; as folhas dentro do vão correm escondidas na verga
      const alcance = porFora ? 0 : Math.max(...zs.map(Math.abs));
      const prof = porFora ? PROF_PORTAL : Math.max(PROF_PORTAL, 2 * alcance + passo + 40);
      const p = { papel: 'portal' };
      add('portal-esq', 'portal', -V / 2 - PORTAL / 2, A / 2, 0, PORTAL, A, prof, p);
      add('portal-dir', 'portal', V / 2 + PORTAL / 2, A / 2, 0, PORTAL, A, prof, p);
      add('portal-verga', 'portal', 0, A + PORTAL / 2, 0, V + 2 * PORTAL, PORTAL, prof, p);
      parede('parede-acima', 0, (A + PORTAL + forro) / 2, V + 2 * PORTAL, forro - A - PORTAL);
      if (porFora) add('trilho-fora', 'trilho', 0, A + 20, meio, V, 40, profRaias, { papel: 'trilho' });
    } else {
      // trilho embutido: só o rasgo no forro, sobre as raias
      add('rasgo', 'rasgo', 0, A - 2, meio, V, 4, profRaias, { papel: 'rasgo' });
    }

    const meiaMoveis = paredeAParede ? Math.max(meia, MEIA_MOVEIS) : meia, inicio = pecas.length;
    const m = { V, meia: meiaMoveis, forro, add, pe };
    MOVEIS[par.frente](m);
    MOVEIS[par.fundo](m);
    if (paredeAParede) {
      const aperto = meia / meiaMoveis;
      pecas.slice(inicio).forEach(p => { p.x *= aperto; p.w *= aperto; if (p.z > 0 && p.papel !== 'guarda') p.z += RECUO; });
      // o que é alto vai para perto da câmera (sai da frente da porta); a despensa não cabe
      pecas.filter(p => p.id.startsWith('geladeira')).forEach(p => { p.z += 700; });
      const despensa = pecas.findIndex(p => p.id === 'despensa');
      if (despensa >= 0) pecas.splice(despensa, 1);
    }
    return { pecas, forro, face: face(c.instalacao) };
  }

  return { PARES, INSTALACOES, IDS, idCenario, ler, face, montar };
});
