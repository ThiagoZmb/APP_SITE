// Ambiente de exemplo usado pelos testes: sala 5000 x 6000 com divisória, vão de referência 2400 x 1800.
const parede = (id, x1, x2, y1, y2, z1, z2) => ({ id, classe: 'parede', material: 'parede', x1, x2, y1, y2, z1, z2 });

function exemplo() {
  return {
    formato: 'elegance-ambiente', versao: 1, nome: 'Closet',
    encaixes: [{
      tipo: 'divisoria', x: 0, z: 0, giro: 0, altura: 2400, largura: 1800, parede: 120,
      comodo: { esq: -2500, dir: 2500, frente: 3000, fundo: -3000, teto: 2700 },
      camera: { az: 18, el: 6, distancia: 3500, mira: 1200 },
      passeio: { x: 0, z: 2000, olharX: 0, olharZ: 0 }
    }],
    estrutura: [
      { id: 'piso', classe: 'piso', material: 'piso-madeira', x1: -2500, x2: 2500, y1: 0, y2: 0, z1: -3000, z2: 3000 },
      parede('div-esq', -2500, -900, 0, 2700, -60, 60),
      parede('div-dir', 900, 2500, 0, 2700, -60, 60),
      parede('verga', -900, 900, 2400, 2700, -60, 60),
      parede('lat-esq', -2620, -2500, 0, 2700, -3000, 3000),
      parede('lat-dir', 2500, 2620, 0, 2700, -3000, 3000)
    ],
    moveis: [{ id: 'cama1', tipo: 'cama', tamanho: 'casal', x: -1435, y: 0, z: -2000, giro: 90 }]
  };
}

module.exports = { exemplo };
