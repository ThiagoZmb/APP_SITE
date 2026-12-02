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
  const INSTALACOES = [{ id: 'gesso', rotulo: 'No gesso' }, { id: 'portal', rotulo: 'Em portal' }];
  const PARES = [
    { id: 'varanda-sala', rotulo: 'Varanda ↔ Sala', frente: 'varanda', fundo: 'sala' },
    { id: 'cozinha-servico', rotulo: 'Cozinha ↔ Área de serviço', frente: 'cozinha', fundo: 'servico' },
    { id: 'cozinha-sala', rotulo: 'Cozinha ↔ Sala', frente: 'cozinha', fundo: 'sala' }
  ];
  const NOMES = { varanda: 'varanda', sala: 'sala', cozinha: 'cozinha', servico: 'área de serviço' };
  const nomes = id => { const p = PARES.find(x => x.id === id); return { frente: NOMES[p.frente], fundo: NOMES[p.fundo] }; };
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

  const LADOS = [{ id: 'torres', rotulo: 'Armários altos' }, { id: 'balcao', rotulo: 'Balcão e ripado claro' }, { id: 'gaveteiro', rotulo: 'Gaveteiro e ripado escuro' }];
  const PADRAO = { peDireito: 2600, compFrente: 3000, compFundo: { servico: 1500, sala: 3000 } };
  const PASSAGEM = 500; // largura livre mínima entre os móveis dos dois lados

  // medida digitada, dentro de limites razoáveis; vazia ou inválida = padrão
  const medida = (v, padrao, min, max) => (Number(v) > 0 ? Math.min(max, Math.max(min, Math.round(Number(v)))) : padrao);

  // tamanhos de móvel que existem de verdade: o maior que cabe (0 = nenhum); o móvel nunca estica com o cômodo
  const caber = (tamanhos, livre) => tamanhos.find(v => v <= livre) || 0;

  // ripas verticais encostadas na parede direita, de z0 a z1 e de y0 até y1
  function ripado(m, id, material, z0, z1, y0, y1) {
    for (let k = 0, z = z0 + 20; z + 20 <= z1; k++, z += 90) m.pe(`${id}${k}`, material, m.meia - 15, y0, z, 30, y1 - y0, 40);
  }

  // ----- móveis de cada ambiente, em tamanho REAL. m = { meia, comp, forro, z0, add, pe, grupo, lado }; s = lado em z (+1 frente, -1 fundo) -----
  const MOVEIS = {
    cozinha(m) {
      const z0 = m.z0, L = caber([2400, 1500], m.comp - z0 - 50), x = -m.meia, forro = m.forro, alto = Math.min(forro, 2400);
      m.add('luz', 'luz', 0, forro - 6, m.comp / 2, 90, 8, m.comp * 0.7, { papel: 'luz' });
      m.grupo('a bancada com cooktop', L >= 1500 && 2 * m.meia >= 600 + PASSAGEM, () => {
        m.pe('bancada-rodape', 'preto', x + 270, 0, z0 + L / 2, 540, 100, L);
        m.pe('bancada-gabinete', 'cinza', x + 290, 100, z0 + L / 2, 580, 760, L);
        m.pe('bancada-tampo', 'pedra', x + 300, 860, z0 + L / 2, 600, 40, L);
        m.pe('bancada-frontao', 'pedra', x + 10, 900, z0 + L / 2, 20, 600, L);
        m.pe('cooktop', 'preto', x + 310, 900, z0 + 450, 480, 10, 620);
        [[-110, -150], [110, -150], [-110, 150], [110, 150]].forEach(([dx, dz], i) => m.pe(`cooktop-boca${i}`, 'inox', x + 310 + dx, 910, z0 + 450 + dz, 130, 22, 130, { forma: 'cilindro' }));
        m.pe('forno', 'inox', x + 585, 180, z0 + 450, 20, 600, 590);
        m.pe('forno-vidro', 'preto', x + 598, 240, z0 + 450, 8, 400, 480);
        m.pe('coifa', 'inox', x + 260, 1600, z0 + 450, 520, 90, 700);
        m.pe('coifa-duto', 'inox', x + 140, 1690, z0 + 450, 280, forro - 1690, 280);
        m.pe('cuba', 'inox', x + 310, 900, z0 + L - 420, 420, 14, 480);
        m.pe('torneira', 'inox', x + 90, 900, z0 + L - 420, 35, 320, 35, { forma: 'cilindro' });
        const topo = Math.min(forro, 2300), ini = z0 + 830, comp = z0 + L - ini;
        m.pe('aereo', 'branco', x + 175, 1850, ini + comp / 2, 350, topo - 1850, comp);
        // micro-ondas no meio do aéreo de baixo, para aparecer na vista
        const zm = Math.min(ini + 780, z0 + L - 280), antes = zm - 280 - ini, depois = z0 + L - zm - 280;
        if (antes > 50) m.pe('aereo-baixo-a', 'branco', x + 175, 1500, ini + antes / 2, 350, 350, antes);
        m.pe('microondas', 'preto', x + 190, 1500, zm, 380, 340, 560);
        if (depois > 50) m.pe('aereo-baixo-b', 'branco', x + 175, 1500, zm + 280 + depois / 2, 350, 350, depois);
      });
      const prof = { torres: 550, balcao: 400, gaveteiro: 600 }[m.lado];
      m.grupo('os móveis do lado direito', L >= 1500 && 2 * m.meia >= 600 + prof + PASSAGEM, () => {
        const cx = m.meia - prof / 2, face = m.meia - prof;
        if (m.lado === 'torres') {
          const meio = L - 1200;
          m.pe('torre-fundo', 'branco', cx, 0, z0 + 300, prof, alto, 600);
          m.pe('torre-frente', 'branco', cx, 0, z0 + L - 300, prof, alto, 600);
          m.pe('nicho-base', 'branco', cx, 0, z0 + 600 + meio / 2, prof, 720, meio);
          m.pe('nicho-tampo', 'cinza', cx, 720, z0 + 600 + meio / 2, prof, 40, meio);
          m.pe('nicho-fundo', 'cinza', m.meia - 10, 760, z0 + 600 + meio / 2, 20, 940, meio);
          m.pe('nicho-superior', 'branco', cx, 1700, z0 + 600 + meio / 2, prof, alto - 1700, meio);
        } else if (m.lado === 'balcao') {
          const c = L - 400, zc = z0 + 400 + c / 2;
          m.pe('balcao-base', 'branco', cx, 0, zc, prof, 880, c);
          m.pe('balcao-tampo', 'madeira-clara', cx - 40, 880, zc, prof + 80 > m.meia ? prof : prof + 80, 45, c);
          m.pe('balcao-vaso', 'branco', cx, 925, zc - c / 3, 140, 130, 140, { forma: 'cilindro' });
          m.pe('balcao-planta', 'planta', cx, 1055, zc - c / 3, 220, 200, 220, { forma: 'esfera' });
          ripado(m, 'ripa', 'madeira-clara', z0 - 80, z0 + L, 925, forro);
          [-250, 300].forEach((d, i) => {
            m.pe(`luminaria${i}`, 'luz', cx, 1750, zc + d, 220, 220, 220, { forma: 'esfera' });
            m.pe(`luminaria${i}-fio`, 'preto', cx, 1970, zc + d, 8, forro - 1970, 8);
          });
        } else {
          const ini = z0 + 500, c = L - 500;
          m.pe('gaveteiro-rodape', 'preto', cx + 30, 0, ini + c / 2, prof - 60, 100, c);
          m.pe('gaveteiro', 'cinza', cx, 100, ini + c / 2, prof, 760, c);
          [290, 480, 670].forEach((y, i) => m.pe(`gaveta-friso${i}`, 'inox', face - 8, y, ini + c / 2, 16, 16, c - 80));
          m.pe('gaveteiro-tampo', 'pedra', cx - 15, 860, ini + c / 2, prof + 30 > m.meia ? prof : prof + 30, 45, c);
          ripado(m, 'ripa', 'madeira-escura', z0 - 80, ini - 20, 0, forro);
        }
      });
    },
    sala(m) {
      const c = m.comp, sw = caber([2200, 1600], 2 * m.meia - 100), zs = -c + 500;
      m.grupo('o sofá', sw > 0 && c >= 1200, () => {
        m.pe('sofa-assento', 'tecido', 0, 80, zs, sw, 340, 900);
        m.pe('sofa-encosto', 'tecido', 0, 420, zs - 340, sw, 420, 220);
        m.pe('sofa-braco-esq', 'tecido', -sw / 2 + 90, 420, zs + 110, 180, 200, 680);
        m.pe('sofa-braco-dir', 'tecido', sw / 2 - 90, 420, zs + 110, 180, 200, 680);
        [-1, 1].forEach((l, i) => m.pe(`sofa-almofada${i}`, 'almofada', l * sw * 0.23, 420, zs - 170, 420, 320, 140));
        m.add('quadro', 'almofada', 0, 1500, -c + 30, 900, 600, 30, { noFundo: true });
      });
      if (c >= 2200) {
        m.pe('tapete', 'tapete', 0, 0, zs + 450, caber([2000, 1200, 800], 2 * m.meia - 100) || 600, 12, 1500, { papel: 'objeto' });
        m.pe('mesa-centro', 'madeira', 0, 300, zs + 950, 900, 50, 500);
        m.pe('mesa-centro-pe', 'preto', 0, 0, zs + 950, 600, 300, 300);
      }
      if (2 * m.meia >= 3000 && c >= 1600) {
        const comp = caber([1800, 1100], c - 500), zc = -c + comp / 2 + 100, x = m.meia - 220;
        m.pe('estante-fundo', 'madeira', m.meia - 20, 0, zc, 40, 2100, comp);
        [-0.5, -0.17, 0.17, 0.5].forEach((f, i) => m.pe(`estante-lado${i}`, 'madeira', x, 0, zc + f * (comp - 36), 360, 2100, 36));
        [0, 700, 1400, 2064].forEach((y, i) => m.pe(`estante-prateleira${i}`, 'madeira', x, y, zc, 360, 36, comp));
        m.pe('estante-tv', 'preto', x, 800, zc, 60, 520, 600);
      }
    },
    servico(m) {
      const c = m.comp, z = -c + 340, jan = caber([1400, 900], 2 * m.meia - 100) || 600;
      m.add('janela', 'luz', 0, 1600, -c + 12, jan, 900, 20, { noFundo: true });
      [-0.5, 0, 0.5].forEach((f, i) => m.add(`janela-montante${i}`, 'branco', f * (jan - 40), 1600, -c + 28, 40, 940, 14, { noFundo: true }));
      m.grupo('a máquina de lavar', 2 * m.meia >= 720 && c >= 700 + m.z0 - 250, () => {
        const x = m.meia - 370;
        m.pe('maquina', 'branco', x, 0, z, 680, 960, 640);
        m.add('maquina-visor', 'preto', x, 470, z + 335, 400, 400, 30, { forma: 'cilindro', eixo: 'z' });
        m.pe('maquina-painel', 'cinza', x, 790, z + 330, 620, 110, 20);
      });
      m.grupo('o tanque', 2 * m.meia >= 1350 && c >= 700, () => {
        const x = -m.meia + 320;
        m.pe('tanque-gabinete', 'branco', x, 0, z - 40, 600, 800, 550);
        m.pe('tanque-cuba', 'inox', x, 800, z - 40, 540, 110, 480);
        m.pe('tanque-torneira', 'inox', x, 910, z - 240, 35, 220, 35, { forma: 'cilindro' });
      });
      if (c >= 800) [-120, 80].forEach((d, i) => m.pe(`varal${i}`, 'inox', 0, m.forro - 330, -c / 2 + d, caber([1400, 800], 2 * m.meia - 60) || 600, 22, 22));
    },
    varanda(m) {
      const c = m.comp, z = c - 80, g = { papel: 'guarda' };
      m.pe('guarda-corpo', 'vidro-guarda', 0, 80, z, m.meia * 2, 960, 20, g);
      m.pe('guarda-corpo-corrimao', 'inox', 0, 1040, z, m.meia * 2, 50, 70, g);
      m.pe('guarda-corpo-base', 'cinza', 0, 0, z, m.meia * 2, 80, 90, g);
      m.grupo('a mesa da varanda', 2 * m.meia >= 2000 && c >= 1900, () => {
        const x = m.meia - 450, zc = m.z0 + 750;
        m.pe('mesa-tampo', 'branco', x, 720, zc, 600, 30, 600, { forma: 'cilindro' });
        m.pe('mesa-pe', 'preto', x, 0, zc, 70, 720, 70, { forma: 'cilindro' });
        [-1, 1].forEach((l, i) => {
          m.pe(`cadeira${i}-assento`, 'madeira', x, 420, zc + l * 480, 420, 50, 420);
          m.pe(`cadeira${i}-base`, 'preto', x, 0, zc + l * 480, 340, 420, 340);
          m.pe(`cadeira${i}-encosto`, 'madeira', x, 470, zc + l * 665, 420, 420, 50);
        });
      });
      m.grupo('os vasos', 2 * m.meia >= 1600 && c >= 1500, () => {
        [[m.z0 + 850, 'vaso-a'], [c - 450, 'vaso-b']].forEach(([zv, id]) => {
          m.pe(id, 'cinza', -m.meia + 220, 0, zv, 300, 380, 300, { forma: 'cilindro' });
          m.pe(`${id}-planta`, 'planta', -m.meia + 220, 380, zv, 420, 520, 420, { forma: 'esfera' });
        });
      });
    }
  };

  // montar({ id, vao:{altura,largura}, raias, passo, zs, porFora, paredeAParede, medidas:{peDireito,largura,compFrente,compFundo}, lado })
  //   -> { pecas, forro, face, paredeAParede, medidas (as usadas), lado, avisos }
  function montar({ id, vao, raias, passo, zs, porFora, paredeAParede, medidas, lado }) {
    const c = ler(id), par = PARES.find(p => p.id === c.par), portal = c.instalacao === 'portal';
    const V = vao.largura, A = vao.altura, q = medidas || {}, avisos = [];
    const borda = V / 2 + (portal ? PORTAL : 0), automatica = V / 2 + Math.max(1200, V);
    let meia = medida(q.largura, 0, 2 * borda, 15000) / 2;
    if (porFora) meia = Math.max(meia, automatica); // porta que sai do vão precisa de parede dos lados
    else if (!meia) meia = paredeAParede ? borda : automatica;
    const peDireito = medida(q.peDireito, PADRAO.peDireito, 2000, 6000);
    const forro = portal ? Math.max(peDireito, A + PORTAL) : A;
    if (portal && forro > peDireito) avisos.push(`Teto elevado para ${forro} mm: a porta com portal não cabe em ${peDireito} mm.`);
    const comp = {
      frente: medida(q.compFrente, PADRAO.compFrente, 1500, 10000),
      fundo: medida(q.compFundo, PADRAO.compFundo[par.fundo], 600, 10000)
    };
    const direito = LADOS.some(l => l.id === lado) ? lado : 'torres';
    const pecas = [];
    const add = (pid, material, x, y, z, w, h, d, extra) => pecas.push({ id: pid, papel: 'movel', material, x, y, z, w, h, d, ...extra });
    const pe = (pid, material, x, y0, z, w, h, d, extra) => add(pid, material, x, y0 + h / 2, z, w, h, d, extra);

    // cômodos: piso, forro, paredes laterais e de fundo (a varanda tem céu no lugar da parede de fundo)
    [['frente', 1], ['fundo', -1]].forEach(([nome, s]) => {
      const amb = par[nome], fundo = comp[nome], meioZ = s * fundo / 2, e = { forma: 'plano', ambiente: nome };
      const piso = amb === 'cozinha' && direito === 'gaveteiro' ? 'piso-madeira' : PISOS[amb];
      add(`piso-${nome}`, piso, 0, 0, meioZ, meia * 2, 0, fundo, { ...e, papel: 'piso', normal: '+y' });
      add(`forro-${nome}`, 'gesso', 0, forro, meioZ, meia * 2, 0, fundo, { ...e, papel: 'forro', normal: '-y' });
      add(`lateral-esq-${nome}`, 'parede', -meia, forro / 2, meioZ, 0, forro, fundo, { ...e, papel: 'parede', normal: '+x' });
      add(`lateral-dir-${nome}`, 'parede', meia, forro / 2, meioZ, 0, forro, fundo, { ...e, papel: 'parede', normal: '-x' });
      const ceu = amb === 'varanda';
      add(`${ceu ? 'ceu' : 'fundo-parede'}-${nome}`, ceu ? 'ceu' : 'parede', 0, forro / 2, s * fundo, meia * 2, forro, 0,
        { ...e, papel: ceu ? 'ceu' : 'parede', normal: s > 0 ? '-z' : '+z' });
    });

    // parede divisória em volta do vão
    const larg = meia - borda;
    const parede = (pid, x, y, w, h) => add(pid, 'parede', x, y, 0, w, h, PAREDE, { papel: 'parede' });
    if (larg > 0.5) {
      parede('parede-esq', -borda - larg / 2, forro / 2, larg, forro);
      parede('parede-dir', borda + larg / 2, forro / 2, larg, forro);
    }

    const meio = (Math.min(...zs) + Math.max(...zs)) / 2, profRaias = raias * passo + 20;
    let profPortal = 0;
    if (portal) {
      // pórtico largo e revestido, avançando da parede; as folhas dentro do vão correm escondidas na verga
      const alcance = porFora ? 0 : Math.max(...zs.map(Math.abs));
      profPortal = porFora ? PROF_PORTAL : Math.max(PROF_PORTAL, 2 * alcance + passo + 40);
      const p = { papel: 'portal' };
      add('portal-esq', 'portal', -V / 2 - PORTAL / 2, A / 2, 0, PORTAL, A, profPortal, p);
      add('portal-dir', 'portal', V / 2 + PORTAL / 2, A / 2, 0, PORTAL, A, profPortal, p);
      add('portal-verga', 'portal', 0, A + PORTAL / 2, 0, V + 2 * PORTAL, PORTAL, profPortal, p);
      if (forro - A - PORTAL > 0.5) parede('parede-acima', 0, (A + PORTAL + forro) / 2, V + 2 * PORTAL, forro - A - PORTAL);
      if (porFora) add('trilho-fora', 'trilho', 0, A + 20, meio, V, 40, profRaias, { papel: 'trilho' });
    } else {
      // trilho embutido: só o rasgo no forro, sobre as raias
      add('rasgo', 'rasgo', 0, A - 2, meio, V, 4, profRaias, { papel: 'rasgo' });
    }

    // os móveis começam afastados das folhas e do pórtico
    const z0 = Math.max(250, profPortal / 2 + 60);
    [['frente', par.frente], ['fundo', par.fundo]].forEach(([nome, amb]) => {
      const grupo = (rotulo, cabe, fn) => { if (cabe) fn(); else avisos.push(`Não coube: ${rotulo}.`); };
      MOVEIS[amb]({ meia, comp: comp[nome], forro, z0, add, pe, grupo, lado: direito });
    });
    return {
      pecas, forro, face: face(c.instalacao), paredeAParede: !porFora && meia - borda < 0.5, lado: direito, avisos,
      medidas: { peDireito: forro, largura: Math.round(2 * meia), compFrente: comp.frente, compFundo: comp.fundo }
    };
  }

  return { nomes, PARES, INSTALACOES, LADOS, PADRAO, IDS, idCenario, ler, face, montar };
});
