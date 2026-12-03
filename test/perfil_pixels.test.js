// Extração determinística da seção a partir dos pixels (calculo/perfil_pixels.js), com imagens sintéticas desenhadas em mm.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const P = require('../calculo/perfil_pixels');
const PS = require('../calculo/perfil_secoes');
const D = require('./apoio/desenhoPerfil');

const OPC = { alturaMm: '23', larguraMm: '19,5', codigo: 7, modelo: 'TESTE' };
const extrair = (img, o = {}) => P.extrair(P.analisar(img), { ...OPC, ...o });
const perto = (a, b, tol, nome) => assert.ok(Math.abs(a - b) <= tol, `${nome}: ${a} deveria estar a até ${tol} de ${b}`);
const temPonto = (poli, x, y, tol) => poli.some(p => Math.hypot(p[0] - x, p[1] - y) <= tol);
function conferePerfil(r, tol) {
  assert.deepEqual(r.erros, []);
  assert.equal(r.ok, true);
  const s = r.secao;
  assert.deepEqual(PS.validar(s), []);
  assert.equal(s.altura, 23); assert.equal(s.largura, 19.5);
  perto(s.canalVidro.x0, 1.5, tol, 'canal x0'); perto(s.canalVidro.x1, 6.4, tol, 'canal x1'); perto(s.canalVidro.y0, 18, tol, 'fundo do canal');
  perto(s.parede, 1.1, tol, 'parede');
  assert.equal(s.vazados.length, 1);
  perto(PS.areaSolida(s), PS.areaSolida({ contorno: D.CONTORNO, vazados: [D.OCO] }), 14, 'área de material');
}

test('perfil oco com canal, prateleira e dentes: medidas exatas nas bordas, canal detectado sozinho, dentes preservados', () => {
  const r = extrair(D.perfil(10));
  conferePerfil(r, 0.25);
  assert.equal(r.canalAuto, true);
  assert.ok(r.avisos.some(a => /detectado sozinho/.test(a)));
  const oco = r.secao.vazados[0];
  for (const [x, y] of [[13.5, 8.4], [14.7, 8.4], [13.8, 18.6], [15, 18.6], [18.4, 21.9], [1.1, 1.1]]) assert.ok(temPonto(oco, x, y, 0.4), `vértice ${x},${y} do oco`);
  for (const [x, y] of [[0, 0], [19.5, 23], [6.4, 18], [1.5, 18], [1.5, 23]]) assert.ok(temPonto(r.secao.contorno, x, y, 0.3), `vértice ${x},${y} do contorno`);
  assert.deepEqual(r.secao.estimada.sort(), ['junta', 'parede']);
  assert.ok(r.avisos.some(a => /espessura do traço/.test(a)));
  // sobreposição em px da imagem original
  const img = D.perfil(10);
  assert.ok(temPonto(r.sobreposicao.contorno, ...img.paraPx(0, 0), 3));
  assert.ok(temPonto(r.sobreposicao.contorno, ...img.paraPx(19.5, 23), 3));
  assert.ok(r.calibracao.mmPorPx > 0.09 && r.calibracao.mmPorPx < 0.11);
});

test('linhas de cota e blocos de texto separados não entram no perfil', () => {
  const r = extrair(D.comCotas(10));
  conferePerfil(r, 0.25);
  perto(r.caixa.x1 - r.caixa.x0, 195, 3, 'caixa só da seção');
  perto(r.caixa.y1 - r.caixa.y0, 230, 3, 'caixa só da seção');
});

test('baixa resolução (~80 px de largura) ainda extrai a seção', () => {
  const img = D.perfil(4, { margem: 3 });
  assert.ok(img.width <= 90);
  const r = extrair(img);
  conferePerfil(r, 0.55);
});

test('parede fina (0,6 mm) é preservada: o oco não gruda no contorno', () => {
  const c = D.CONTORNO.map(p => p);
  const oco = [[0.6, 0.6], [18.9, 0.6], [18.9, 22.4], [7, 22.4], [7, 17.4], [0.6, 17.4]];
  const r = extrair(D.desenhar({ escala: 10, largura: 19.5, altura: 23, contorno: c, vazados: [oco] }));
  assert.equal(r.ok, true, r.erros.join());
  perto(r.secao.parede, 0.6, 0.2, 'parede');
  assert.equal(r.secao.vazados.length, 1);
  assert.ok(temPonto(r.secao.vazados[0], 0.6, 0.6, 0.2));
});

test('nervura que divide o oco: dois vazados', () => {
  const a = [[1.1, 1.1], [18.4, 1.1], [18.4, 9], [1.1, 9]], b = [[1.1, 9.8], [18.4, 9.8], [18.4, 21.9], [7.5, 21.9], [7.5, 16.9], [1.1, 16.9]];
  const r = extrair(D.desenhar({ escala: 10, largura: 19.5, altura: 23, contorno: D.CONTORNO, vazados: [a, b] }));
  assert.equal(r.ok, true, r.erros.join());
  assert.equal(r.secao.vazados.length, 2);
});

test('clique no canal: marca; clique no traço ou no oco explica; refazer é só clicar de novo', () => {
  const img = D.perfil(10);
  const ok = extrair(img, { cliqueCanal: img.paraPx(4, 20) });
  conferePerfil(ok, 0.25);
  assert.equal(ok.canalAuto, false);
  const acima = extrair(img, { cliqueCanal: img.paraPx(4, 23.4) });   // um pouco acima da boca também vale
  conferePerfil(acima, 0.25);
  for (const [pt, re] of [[[0.7, 20], /em cima do traço/], [[10, 12], /oco fechado/], [[-1.5, 10], /fora do perfil/]]) {
    const r = extrair(img, { cliqueCanal: img.paraPx(...pt) });
    assert.equal(r.ok, false); assert.equal(r.etapa, 'canal'); assert.match(r.erros[0], re);
    assert.ok(r.rascunho && !r.rascunho.canalVidro);
    assert.ok(r.sobreposicao.contorno.length > 4);
  }
});

test('canal aberto também para o lado (como o 1036): não adivinha, pede o clique; com o clique no pé em U acerta', () => {
  const S = PS.semente1036();
  const img = D.desenhar({ escala: 8, largura: 18.9, altura: 45, contorno: S.contorno, vazados: S.vazados });
  const o = { alturaMm: 45, larguraMm: 18.9 };
  const sem = extrair(img, o);
  assert.equal(sem.ok, false); assert.equal(sem.etapa, 'canal');
  assert.match(sem.erros[0], /Clique dentro do canal/);
  const com = extrair(img, { ...o, cliqueCanal: img.paraPx(4, 20) });   // acima da aba: mede pelo trecho de baixo, entre a aba e a caixa
  assert.equal(com.ok, true, com.erros.join());
  perto(com.secao.canalVidro.x0, 1.5, 0.25, 'x0'); perto(com.secao.canalVidro.x1, 6, 0.25, 'x1'); perto(com.secao.canalVidro.y0, 1.5, 0.25, 'y0');
});

test('altura e largura que não batem com o desenho: nada é proposto, com explicação (e aviso de troca)', () => {
  const r = extrair(D.perfil(10), { alturaMm: 30 });
  assert.equal(r.ok, false); assert.equal(r.etapa, 'escala');
  assert.equal(r.secao, undefined); assert.equal(r.rascunho, undefined);
  assert.match(r.erros[0], /altura e a largura digitadas não batem com o desenho/);
  assert.ok(r.sobreposicao.contorno.length > 4);
  assert.match(extrair(D.perfil(10), { alturaMm: 19.5, larguraMm: 23 }).erros[0], /trocadas/);
  assert.equal(extrair(D.perfil(10), { alturaMm: 23.5 }).ok, true, '2% de diferença passa');
  assert.equal(extrair(D.perfil(10), { alturaMm: 24.2 }).etapa, 'escala', '5% não passa em imagem grande');
  assert.equal(P.toleranciaEscala(500), 0.04); assert.equal(P.toleranciaEscala(10), 0.08);
});

test('medidas ausentes ou inválidas', () => {
  for (const o of [{ alturaMm: '' }, { larguraMm: 'abc' }, { alturaMm: 0 }, { larguraMm: 400 }]) {
    const r = extrair(D.perfil(8), o);
    assert.equal(r.etapa, 'medidas'); assert.match(r.erros[0], /altura e a largura/);
  }
});

test('imagem vazia, lisa, foto/degradê e só textos pequenos: erro claro', () => {
  assert.match(P.analisar({ data: new Uint8ClampedArray(0), width: 0, height: 0 }).erros[0], /vazia/);
  const liso = { width: 100, height: 100, data: new Uint8ClampedArray(40000).fill(255) };
  assert.match(P.analisar(liso).erros[0], /sem contraste/);
  const grad = { width: 200, height: 200, data: new Uint8ClampedArray(160000).fill(255) };
  for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) { const k = 4 * (y * 200 + x); grad.data[k] = grad.data[k + 1] = grad.data[k + 2] = Math.round((x + y) * 255 / 398); }
  assert.match(P.analisar(grad).erros[0], /foto/);
  const pontos = D.desenhar({ escala: 1, largura: 10, altura: 10, W: 200, H: 200, contorno: [[0, 0], [3, 0], [3, 3]], extra: [{ x: 100, y: 100, w: 5, h: 8 }] });
  assert.match(P.analisar(pontos).erros[0], /Não achei um perfil/);
  assert.equal(P.extrair(P.analisar(liso), OPC).ok, false);
});

test('fundo transparente e fundo escuro com linhas claras', () => {
  conferePerfil(extrair(D.perfil(10, { transparente: true })), 0.25);
  conferePerfil(extrair(D.perfil(10, { invertida: true })), 0.25);
});

test('moldura da captura de tela é ignorada', () => {
  const img = D.perfil(10, { extra: [{ x: 0, y: 0, w: 243, h: 2 }, { x: 0, y: 276, w: 243, h: 2 }, { x: 0, y: 0, w: 2, h: 278 }, { x: 241, y: 0, w: 2, h: 278 }] });
  conferePerfil(extrair(img), 0.25);
});

test('dois desenhos na imagem: o clique no outro troca o perfil; clique dentro do atual marca o canal', () => {
  const img = D.perfil(8, { W: 460, H: 240, extraSecoes: [{ dx: 250, contorno: [[0, 0], [12, 0], [12, 14], [0, 14]], vazados: [[[1, 1], [11, 1], [11, 13], [1, 13]]] }] });
  const an = P.analisar(img);
  const r = P.extrair(an, OPC);
  assert.equal(r.ok, true, r.erros.join());
  assert.deepEqual(P.classificarClique(an, r.componente, img.paraPx(4, 20)), { tipo: 'canal' });
  const noOutro = img.paraPx(0.5, 7); noOutro[0] += 250;
  const c = P.classificarClique(an, r.componente, noOutro);
  assert.equal(c.tipo, 'perfil');
  const o = P.extrair(an, { ...OPC, componente: c.id, alturaMm: 14, larguraMm: 12, tipo: 'trilho' });
  assert.equal(o.ok, true, o.erros.join());
  assert.equal(P.classificarClique(an, r.componente, [455, 5]), null);
});

test('trilho: sem canal do vidro e corte reto', () => {
  const r = extrair(D.perfil(10), { tipo: 'trilho' });
  assert.equal(r.ok, true, r.erros.join());
  assert.equal(r.secao.tipo, 'trilho'); assert.equal(r.secao.canalVidro, undefined); assert.equal(r.secao.junta, 'reta');
});

test('imagem grande é reduzida e continua nas coordenadas da original', () => {
  const img = D.perfil(72, { margem: 100, amostras: 1 });
  assert.ok(img.width > 1600);
  const r = extrair(img);
  conferePerfil(r, 0.25);
  perto(r.caixa.x1 - r.caixa.x0, 19.5 * 72, 12, 'caixa em px originais');
});

test('limiar ajustável: traço cinza claro só aparece puxando para o claro', () => {
  const img = D.perfil(10);
  const claro = { ...img, data: new Uint8ClampedArray(img.data) };
  for (let i = 0; i < claro.data.length; i += 4) if (claro.data[i] < 250) claro.data[i] = claro.data[i + 1] = claro.data[i + 2] = 255 - Math.round((255 - claro.data[i]) * 0.3);
  const r = P.extrair(P.analisar(claro, { ajusteLimiar: 20 }), OPC);
  assert.equal(r.ok, true, r.erros.join());
});

test('no navegador (globais): perfil_secoes -> perfil_imagem -> perfil_pixels, sem require e sem poluir o global', () => {
  const ctx = vm.createContext({});
  vm.runInContext('var self = this;', ctx);
  for (const f of ['perfil_secoes.js', 'perfil_imagem.js', 'perfil_pixels.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'calculo', f), 'utf8'), ctx, { filename: f });
  assert.equal(typeof ctx.PerfilPixels.extrair, 'function');
  assert.equal(typeof ctx.PerfilImagem.montarProposta, 'function');
  assert.equal(vm.runInContext('typeof montarProposta + typeof PS + typeof componentes', ctx), 'undefinedundefinedundefined');
  const img = D.perfil(8);
  const r = ctx.PerfilPixels.extrair(ctx.PerfilPixels.analisar(img), OPC);
  assert.equal(r.ok, true);
});
