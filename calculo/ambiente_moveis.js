// ==========================================================================
// Ambientes importados do 3D: BIBLIOTECA DE MÓVEIS (PURO; servidor e navegador). Cada móvel é centrado em
// x = z = 0, com a base em y = 0 e a frente em +z. h = altura, w = largura, d = profundidade, em mm.
// Peças no formato de apresentacao_ambientes.js (centro + medidas, forma opcional).
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.AmbienteMoveis = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const t = (rotulo, h, w, d) => ({ rotulo, h, w, d });
  const item = (rotulo, tamanhos, desenho) => ({ rotulo, tamanhos, desenho });
  const unico = (h, w, d) => ({ unico: t('Padrão', h, w, d) });
  const unica = (h, w, d) => ({ unica: t('Padrão', h, w, d) });

  // quatro pés nos cantos
  function pes(c, mat, W, D, altura, lado, recuo) {
    [-1, 1].forEach(i => [-1, 1].forEach(j => c(`pe${i}${j}`, mat, i * (W / 2 - recuo - lado / 2), 0, j * (D / 2 - recuo - lado / 2), lado, altura, lado)));
  }

  const BIBLIOTECA = {
    cama: item('Cama', { solteiro: t('Solteiro', 1050, 900, 1980), casal: t('Casal', 1050, 1580, 2080), king: t('King', 1050, 1980, 2130) }, (c, { w, d }) => {
      c('base', 'madeira', 0, 80, 40, w, 240, d - 80);
      c('colchao', 'branco', 0, 320, 40, w - 60, 200, d - 120);
      c('cabeceira', 'tecido', 0, 0, -d / 2 + 40, w, 1050, 80);
      c('manta', 'almofada', 0, 520, d * 0.18, w - 40, 30, d * 0.22);
      (w > 1200 ? [-1, 1] : [0]).forEach(i => c(`travesseiro${i}`, 'branco', i * w / 4, 520, -d / 2 + 330, Math.min(600, w - 200), 110, 330));
    }),
    criado: item('Criado-mudo', unico(550, 500, 450), (c, { h, w, d }) => {
      pes(c, 'preto', w, d, 90, 40, 20);
      c('caixa', 'madeira', 0, 90, 0, w, h - 90, d);
    }),
    'guarda-roupa': item('Guarda-roupa', { p: t('Pequeno', 2200, 1200, 600), m: t('Médio', 2200, 1800, 600), g: t('Grande', 2200, 2400, 600) }, (c, { h, w, d }) => {
      c('caixa', 'branco', 0, 0, -10, w, h, d - 20);
      const n = Math.round(w / 600), passo = w / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + passo * (i + 0.5);
        c(`porta${i}`, 'madeira-clara', x, 60, d / 2 - 10, passo - 12, h - 100, 18);
        c(`puxador${i}`, 'inox', x + (i % 2 ? -1 : 1) * (passo / 2 - 60), h / 2 - 150, d / 2 - 1, 14, 300, 2);
      }
    }),
    sofa: item('Sofá', { dois: t('2 lugares', 850, 1600, 900), tres: t('3 lugares', 850, 2200, 900) }, (c, { w, d }) => {
      c('assento', 'tecido', 0, 0, 0, w, 420, d);
      c('encosto', 'tecido', 0, 420, -d / 2 + 110, w, 430, 220);
      [-1, 1].forEach(l => {
        c(`braco${l}`, 'tecido', l * (w / 2 - 90), 420, 110, 180, 200, d - 220);
        c(`almofada${l}`, 'almofada', l * w * 0.22, 420, -d / 2 + 290, 420, 320, 140);
      });
    }),
    poltrona: item('Poltrona', unica(850, 800, 800), (c, { w, d }) => {
      pes(c, 'madeira-escura', w, d, 100, 50, 30);
      c('assento', 'tecido', 0, 100, 0, w, 320, d);
      c('encosto', 'almofada', 0, 420, -d / 2 + 90, w, 430, 180);
      [-1, 1].forEach(l => c(`braco${l}`, 'almofada', l * (w / 2 - 70), 420, 90, 140, 200, d - 180));
    }),
    mesa: item('Mesa', { redonda: t('Redonda', 760, 1100, 1100), retangular: t('Retangular', 760, 1600, 900), reuniao: t('Reunião', 760, 2400, 1100) }, (c, { h, w, d }, tam) => {
      if (tam === 'redonda') {
        c('tampo', 'branco', 0, h - 40, 0, w, 40, d, { forma: 'cilindro' });
        c('pe', 'preto', 0, 0, 0, 120, h - 40, 120, { forma: 'cilindro' });
      } else {
        c('tampo', 'madeira', 0, h - 40, 0, w, 40, d);
        pes(c, 'preto', w, d, h - 40, 70, 80);
      }
    }),
    cadeira: item('Cadeira', unica(900, 450, 450), (c, { h, w, d }) => {
      pes(c, 'madeira-escura', w, d, 420, 35, 15);
      c('assento', 'tecido', 0, 420, 0, w, 60, d);
      c('encosto', 'tecido', 0, 480, -d / 2 + 25, w, h - 480, 50);
    }),
    tapete: item('Tapete', { p: t('Pequeno', 12, 1200, 800), m: t('Médio', 12, 2000, 1500), g: t('Grande', 12, 3000, 2000) }, (c, { h, w, d }) => {
      c('tapete', 'tapete', 0, 0, 0, w, h, d);
    }),
    estante: item('Estante', { p: t('Pequena', 2100, 800, 360), g: t('Grande', 2100, 1800, 360) }, (c, { h, w, d }) => {
      c('fundo', 'madeira', 0, 0, -d / 2 + 10, w, h, 20);
      const n = w > 1000 ? 3 : 1;
      for (let i = 0; i <= n; i++) c(`lado${i}`, 'madeira', -w / 2 + 18 + i * (w - 36) / n, 0, 0, 36, h, d);
      [0, 520, 1040, 1560, h - 36].forEach((y, i) => c(`prateleira${i}`, 'madeira', 0, y, 0, w, 36, d));
    }),
    tv: item('TV', { media: t('Padrão', 720, 1250, 60) }, (c, { h, w, d }) => {
      c('tela', 'preto', 0, 0, 0, w, h, d);
    }),
    bancada: item('Bancada de cozinha', { p: t('Pequena', 900, 1500, 600), g: t('Grande', 900, 2400, 600) }, (c, { w, d }) => {
      c('rodape', 'preto', 0, 0, -30, w, 100, d - 60);
      c('gabinete', 'cinza', 0, 100, -10, w, 760, d - 20);
      c('tampo', 'pedra', 0, 860, 0, w, 40, d);
      c('cooktop', 'preto', -w / 4, 888, 0, Math.min(620, w / 2 - 60), 12, 480);
      c('cuba', 'inox', w / 4, 888, 0, Math.min(480, w / 2 - 60), 12, 420);
    }),
    torre: item('Torre de armários', unica(2200, 600, 600), (c, { h, w, d }) => {
      c('caixa', 'branco', 0, 0, -10, w, h, d - 20);
      c('forno', 'inox', 0, 800, d / 2 - 10, w - 80, 450, 18);
      c('microondas', 'preto', 0, 1300, d / 2 - 10, w - 80, 340, 18);
    }),
    geladeira: item('Geladeira', unica(1850, 700, 700), (c, { h, w, d }) => {
      c('corpo', 'inox', 0, 0, -15, w, h, d - 30);
      c('porta-baixo', 'inox', 0, 20, d / 2 - 15, w - 12, h * 0.66, 28);
      c('porta-cima', 'inox', 0, h * 0.66 + 35, d / 2 - 15, w - 12, h * 0.34 - 50, 28);
    }),
    'maquina-lavar': item('Máquina de lavar', unica(960, 680, 640), (c, { h, w, d }) => {
      c('corpo', 'branco', 0, 0, -20, w, h, d - 40);
      c('visor', 'preto', 0, 270, d / 2 - 20, 400, 400, 30, { forma: 'cilindro', eixo: 'z' });
      c('painel', 'cinza', 0, h - 170, d / 2 - 30, w - 60, 110, 20);
    }),
    tanque: item('Tanque', unico(910, 600, 550), (c, { w, d }) => {
      c('gabinete', 'branco', 0, 0, 0, w, 800, d);
      c('cuba', 'inox', 0, 800, 0, w - 60, 110, d - 70);
    }),
    'vaso-sanitario': item('Vaso sanitário', unico(800, 380, 650), (c, { h, w, d }) => {
      c('base', 'branco', 0, 0, 90, w - 40, 420, d - 180, { forma: 'cilindro' });
      c('caixa', 'branco', 0, 0, -d / 2 + 90, w, h, 180);
    }),
    pia: item('Pia de banheiro', unica(900, 600, 450), (c, { w, d }) => {
      c('coluna', 'branco', 0, 0, -15, 180, 350, 180, { forma: 'cilindro' });
      c('gabinete', 'madeira-clara', 0, 350, -15, w - 20, 500, d - 30);
      c('tampo', 'pedra', 0, 850, 0, w, 50, d);
    }),
    box: item('Box de banho', unico(1900, 900, 900), (c, { h, w, d }) => {
      c('base', 'pedra', 0, 0, 0, w, 40, d);
      c('vidro-frente', 'vidro-guarda', 0, 40, d / 2 - 4, w, h - 40, 8);
      c('vidro-lado', 'vidro-guarda', w / 2 - 4, 40, -4, 8, h - 40, d - 8);
    }),
    planta: item('Planta', { p: t('Pequena', 700, 300, 300), g: t('Grande', 1200, 500, 500) }, (c, { h, w, d }) => {
      c('vaso', 'cinza', 0, 0, 0, w * 0.6, h * 0.35, d * 0.6, { forma: 'cilindro' });
      c('folhas', 'planta', 0, h * 0.35, 0, w, h * 0.65, d, { forma: 'esfera' });
    }),
    luminaria: item('Luminária', { pendente: t('Pendente', 600, 220, 220) }, (c, { h, w, d }) => {
      c('fio', 'preto', 0, 220, 0, 8, h - 220, 8);
      c('globo', 'luz', 0, 0, 0, w, 220, d, { forma: 'esfera' });
    })
  };

  const CATALOGO = Object.fromEntries(Object.entries(BIBLIOTECA).map(([k, v]) => [k, { rotulo: v.rotulo, tamanhos: v.tamanhos }]));
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // montar(tipo, tamanho) -> peças; y0 = base da peça
  function montar(tipo, tamanho) {
    if (!tem(BIBLIOTECA, tipo) || !tem(BIBLIOTECA[tipo].tamanhos, tamanho)) return [];
    const pecas = [];
    const c = (id, material, x, y0, z, w, h, d, extra) => pecas.push({ id, material, x, y: y0 + h / 2, z, w, h, d, ...extra });
    BIBLIOTECA[tipo].desenho(c, BIBLIOTECA[tipo].tamanhos[tamanho], tamanho);
    return pecas;
  }

  return { CATALOGO, montar };
});
