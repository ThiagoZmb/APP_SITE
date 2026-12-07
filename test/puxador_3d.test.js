// Puxador desenhado no 3D (desenho3d.js, apresentacao_cena.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D3 = require('../js/desenho3d.js');
const PS = require('../calculo/perfil_secoes');
const Cena = require('../js/apresentacao_cena.js');

const APOIO = { versao: 2, tipo: 'puxador', modelo: 'SOB', largura: 24, altura: 30, parede: 1.5, contorno: [[0, 0], [24, 0], [24, 30], [0, 30]], vazados: [], apoio: [4, 10] };
const TOTAL = { versao: 2, tipo: 'puxador', modelo: '1013', largura: 20, altura: 50, parede: 1.5, contorno: [[0, 0], [20, 0], [20, 50], [0, 50]], vazados: [], canalVidro: { x0: 2, x1: 8, y0: 30 } };
const porta = (pux, posicoes, extra = {}) => ({ altura: 1000, largura: 400, folhas: [{ largura: 400, posicoes }], puxador: { tem: true, tipo: 'sobreposto', tamanho: 200, ...pux }, ...extra });
const caixa = (r, id) => r.caixas.find(c => c.id === id);

test('apoio: presa à face da frente nos quatro lados', () => {
  const casos = {
    'LATERAL ESQUERDA CENTRO': { origem: [-210, 400, 16], sy: [1, 0, 0], sz: [0, 1, 0], x: -195, y: 500, w: 30, h: 200 },
    'LATERAL DIREITA CENTRO': { origem: [210, 600, 16], sy: [-1, 0, 0], sz: [0, -1, 0], x: 195, y: 500, w: 30, h: 200 },
    'TOPO CENTRO': { origem: [-100, 1010, 16], sy: [0, -1, 0], sz: [1, 0, 0], x: 0, y: 995, w: 200, h: 30 },
    'BASE CENTRO': { origem: [100, -10, 16], sy: [0, 1, 0], sz: [-1, 0, 0], x: 0, y: 5, w: 200, h: 30 }
  };
  for (const [nome, e] of Object.entries(casos)) {
    const c = caixa(D3.montarCaixas(porta({ secao: APOIO }, [nome])), 'f1-pux1');
    assert.deepEqual(c.origem, e.origem, nome);
    assert.deepEqual([c.eixos.sy, c.eixos.sz, c.comprimento], [e.sy, e.sz, 200], nome);
    assert.deepEqual([c.x, c.y, c.z, c.w, c.h, c.d], [e.x, e.y, 28, e.w, e.h, 24], nome);
  }
});

test('Total troca a barra do perfil daquele lado e alinha o canal com o vidro', () => {
  const r = D3.montarCaixas(porta({ secao: TOTAL, tipo: 'outro', total: true }, ['LATERAL ESQUERDA TOTAL']));
  assert.equal(caixa(r, 'f1-perfil-esq'), undefined);
  const p = caixa(r, 'f1-pux1');
  assert.deepEqual([p.origem, p.comprimento, p.eixos.sy], [[-200, 0, -5], 1000, [1, 0, 0]]);
  const v = caixa(r, 'f1-vidro'); assert.deepEqual([v.x, v.w, v.h, v.z], [-7.5, 325, 910, 0]);
  const t = caixa(r, 'f1-perfil-topo'); assert.deepEqual([t.x, t.w], [2.5, 305]);
  const com = D3.montarCaixas(porta({ secao: TOTAL, tipo: 'outro', total: true }, ['LATERAL ESQUERDA TOTAL'], { perfil: '1036' }));
  assert.ok(Math.abs(caixa(com, 'f1-pux1').origem[2] - (-10.7)) < 1e-9);
  assert.equal(caixa(com, 'f1-pux1').junta, 'meia_esquadria');
  assert.equal(caixa(com, 'f1-pux1').secao.junta, 'meia_esquadria');
});

test('desenho que não combina com o tipo atual não vale: volta o bloco', () => {
  const bloco = D3.montarCaixas(porta({}, ['LATERAL ESQUERDA CENTRO'])).caixas;
  assert.deepEqual(D3.montarCaixas(porta({ secao: TOTAL }, ['LATERAL ESQUERDA CENTRO'])).caixas, bloco);
  assert.equal(caixa(D3.montarCaixas(porta({ secao: APOIO, total: true }, ['LATERAL ESQUERDA CENTRO'])), 'f1-pux1').secao, undefined);
});

test('busca pelo modelo e cor: acabamento do desenho, senão o escuro', () => {
  PS.registrar({ ...APOIO, codigo: 81, cores: { porAcabamento: { Preto: '#101010' } } });
  assert.equal(caixa(D3.montarCaixas(porta({ modelo: 'sob', acabamento: 'preto' }, ['LATERAL ESQUERDA CENTRO'])), 'f1-pux1').cor, '#101010');
  assert.equal(caixa(D3.montarCaixas(porta({ modelo: 'SOB' }, ['LATERAL ESQUERDA CENTRO'])), 'f1-pux1').cor, D3.CORES.puxador);
});

test('correr: saliência limitada; folha estreita não gera medida negativa', () => {
  const c = caixa(D3.montarCaixas(porta({ secao: APOIO }, ['LATERAL ESQUERDA CENTRO'], { salienciaMax: 6 })), 'f1-pux1');
  assert.equal(c.d, 10);
  assert.equal(Math.max(...c.secao.contorno.map(p => p[0])), 10);
  const e = porta({ secao: TOTAL, tipo: 'outro', total: true }, ['LATERAL ESQUERDA TOTAL', 'LATERAL DIREITA TOTAL'], { divH: 1, divV: 1 });
  e.largura = e.folhas[0].largura = 80;
  assert.ok(D3.montarCaixas(e).caixas.every(x => x.tipo === 'furo' || (x.w >= 0 && x.h >= 0)));
});

test('apresentação: no correr com 2 folhas o puxador não invade a vizinha; no giro sai inteiro', () => {
  const dados = (frente, n) => ({
    frente, qtd: n, pares: false,
    geo: { correr: frente === 'Porta de Correr', altura: 1000, largura: 400, folhas: Array.from({ length: n }, () => ({ largura: 400, posicoes: ['LATERAL ESQUERDA CENTRO'], puxadorTotal: false, ladoFuro: '' })),
      gap: 0, sobraVao: 0, divH: 0, divV: 0, puxador: { tem: true, tipo: 'sobreposto', tamanho: 200, secao: APOIO }, furos: { lista: [] }, trilhoSup: null, trilhoInf: null },
    lados: Array(n).fill('Esquerda'), vao: { altura: 1000, largura: 400 * n }, correr: { comSistema: false, trilhos: [] }, revestimento: '', corRevestimento: ''
  });
  const puxadores = d => { const r = Cena.montar(d, {}); assert.ok(r.ok, r.motivo); return r.folhas.flatMap(f => f.caixas).filter(c => c.tipo === 'puxador'); };
  const correr = puxadores(dados('Porta de Correr', 2));
  assert.equal(correr.length, 2);
  assert.ok(correr.every(c => c.secao && c.d <= 10), JSON.stringify(correr.map(c => c.d)));
  const giro = puxadores(dados('Porta de giro', 1));
  assert.equal(giro[0].d, 24);
});

test('a página manda ao 3D o modelo, o acabamento e se o puxador é Total', () => {
  const h = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8');
  const t = h.slice(h.indexOf('function geometria3D()'), h.indexOf('// a aba 3D só aparece'));
  for (const s of ["modelo: val('f-puxador')", "acabamento: val('f-acab-pux')", 'total: nativoTotal()']) assert.ok(t.includes(s), s);
});
