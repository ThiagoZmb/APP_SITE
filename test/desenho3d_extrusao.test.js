// Malha das seções extrudadas (trilhos e perfis): poucas linhas de contorno ao longo da peça e sombreado limpo.
// Seção traçada tem dezenas de pontos a menos de 1 mm (cantos arredondados): uma linha por ponto vira um feixe de listras.
const test = require('node:test');
const assert = require('node:assert/strict');
const D3 = require('../js/desenho3d.js');

// leque simples: as tampas não interessam aqui
const triangular = contorno => Array.from({ length: contorno.length - 2 }, (_, i) => [0, i + 1, i + 2]);
// retângulo 36 x 30 com os quatro cantos arredondados (raio 2, 7 pontos por canto), anti-horário
function arredondado() {
  const c = [[34, 2, -90], [34, 28, 0], [2, 28, 90], [2, 2, 180]];
  return c.flatMap(([cx, cy, ini]) => Array.from({ length: 7 }, (_, k) => {
    const a = (ini + k * 15) * Math.PI / 180;
    return [cx + 2 * Math.cos(a), cy + 2 * Math.sin(a)];
  }));
}
const secao = (contorno, vazados = []) => ({ tipo: 'trilho', largura: 36, altura: 30, contorno, vazados, junta: 'reta' });
const trios = v => Array.from({ length: v.length / 3 }, (_, i) => v.slice(i * 3, i * 3 + 3));
const segmentos = v => Array.from({ length: v.length / 6 }, (_, i) => [v.slice(i * 6, i * 6 + 3), v.slice(i * 6 + 3, i * 6 + 6)]);
const longitudinais = v => segmentos(v).filter(([a, b]) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9 && Math.abs(a[2] - b[2]) > 1);

test('linhas ao longo da peça: só nas bordas das faces externas, não uma por ponto da seção', () => {
  const c = arredondado(), r = D3.montarMalhaPeca(secao(c), 3000, triangular);
  const ao = longitudinais(r.arestas);
  assert.equal(c.length, 28);
  assert.equal(ao.length, 8, 'duas bordas por face externa');
  // as duas pontas continuam com o contorno inteiro, que é o que mostra a forma da seção
  assert.equal(segmentos(r.arestas).length - ao.length, 2 * c.length);
});

test('boca de canal ganha linha; parede interna do vazado não', () => {
  // U de ponta-cabeça: boca na face de baixo, entre x = 4 e x = 32
  const u = [[0, 0], [4, 0], [4, 26], [32, 26], [32, 0], [36, 0], [36, 30], [0, 30]];
  const furo = [[10, 27], [10, 29], [26, 29], [26, 27]];
  const ao = longitudinais(D3.montarMalhaPeca(secao(u, [furo]), 1000, triangular).arestas).map(([a]) => `${a[0]},${a[1]}`);
  ['4,0', '32,0', '0,0', '36,0', '0,30', '36,30'].forEach(p => assert.ok(ao.includes(p), p));
  assert.ok(!ao.some(p => p.startsWith('10,') || p.startsWith('26,')), 'vazado sem linha ao longo');
});

test('sombreado: facetas de um arredondamento são suavizadas; cantos vivos continuam chapados; normais para fora', () => {
  const r = D3.montarMalhaPeca(secao(arredondado()), 100, triangular);
  assert.equal(r.normais.length, r.posicoes.length);
  const p = trios(r.posicoes), n = trios(r.normais);
  n.forEach(v => assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-6));
  // nas laterais a normal aponta para longe do centro e, no ponto do meio de um canto, segue o raio
  p.forEach((v, i) => { if (Math.abs(n[i][2]) < 0.5) assert.ok(n[i][0] * (v[0] - 18) + n[i][1] * (v[1] - 15) > 0); });
  const meio = [34 + 2 * Math.cos(-Math.PI / 4), 2 + 2 * Math.sin(-Math.PI / 4)];
  const noMeio = n.filter((v, i) => Math.hypot(p[i][0] - meio[0], p[i][1] - meio[1]) < 1e-6 && Math.abs(v[2]) < 0.5);
  assert.ok(noMeio.length > 1);
  noMeio.forEach(v => { assert.ok(Math.abs(v[0] - Math.SQRT1_2) < 1e-6); assert.ok(Math.abs(v[1] + Math.SQRT1_2) < 1e-6); });
  // retângulo de cantos vivos: cada face lateral fica com a própria normal (nunca na diagonal)
  const q = D3.montarMalhaPeca(secao([[0, 0], [36, 0], [36, 30], [0, 30]]), 100, triangular);
  trios(q.normais).forEach(v => assert.equal(v.filter(x => Math.abs(x) > 0.999).length, 1));
});

test('apresentação: o trilho com seção projeta sombra mas não a recebe', () => {
  // o mapa de sombra tem uns 3 mm por ponto e o trilho tem paredes de 1,5 a 2 mm: recebendo sombra ele vira um borrão listrado
  const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'js/apresentacao3d.js'), 'utf8');
  const trecho = fonte.slice(fonte.indexOf('if (c.secao) {'), fonte.indexOf('return malhas;'));
  assert.match(trecho, /o\.castShadow = true; o\.receiveShadow = false;/);
});
