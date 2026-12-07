const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/apresentacao_cena.js');
const R = require('../js/apresentacao_regras.js');
const { exemplo } = require('./apoio/ambienteExemplo.js');
const { dados, correr } = require('./apoio/itensApresentacao.js');

const ambiente = (...tipos) => { const a = exemplo(); a.encaixes = tipos.map(tipo => ({ ...a.encaixes[0], tipo })); return a; };
const com = (tipo, amb = ambiente(tipo), extra = {}) => ({ cenario: `amb:7:${tipo}`, importado: { id: 7, ambiente: amb, ...extra } });

test('o id do cenário importado', () => {
  assert.deepEqual(R.cenarioImportado('amb:7:divisoria'), { id: 7, tipo: 'divisoria' });
  for (const x of ['amb:0:vao', 'amb:x:vao', 'amb:7:sala', 'armario', '', null]) assert.equal(R.cenarioImportado(x), null);
});

test('correr numa divisória importada: folhas como no vão e peças do arquivo', () => {
  const d = correr(3), vao = C.montar(d, { cenario: 'vao' }), r = C.montar(d, com('divisoria'));
  assert.equal(r.cenario, 'amb:7:divisoria');
  assert.deepEqual(r.folhas.map(f => f.origem[0]), vao.folhas.map(f => f.origem[0]));
  assert.ok(r.ambiente.some(p => p.id === 'div-esq'));
  assert.ok(r.ambiente.some(p => p.papel === 'pessoa'));
  assert.equal(r.ambiente.some(p => p.id === 'parede-esq'), false);
  assert.equal(r.importado.nome, 'Closet'); assert.equal(r.importado.tipo, 'divisoria');
  assert.equal(r.importado.medidas.teto, 2700 - 2400 + 2133);
  assert.equal(r.importado.moveis[0].id, 'cama1'); assert.ok(r.importado.passeio);
  assert.equal(r.vista.fov, 55); assert.deepEqual(r.vista.alvo, [0, 1200, 0]); assert.equal(r.divisoria, null);
});

test('giro num armário importado: móvel do sistema, sem a parede e o piso próprios', () => {
  const r = C.montar(dados(), com('armario'));
  assert.equal(r.cenario, 'amb:7:armario');
  assert.ok(r.ambiente.some(p => p.id === 'movel-lado-esq'));
  assert.equal(r.ambiente.some(p => p.id === 'parede-fundo'), false);
  assert.equal(r.ambiente.filter(p => p.id === 'piso').length, 1);
  assert.equal(r.ambiente.find(p => p.id === 'piso').material, 'piso-madeira');
  assert.deepEqual(r.folhas[0].origem, C.montar(dados(), { cenario: 'armario' }).folhas[0].origem);
});

test('ambiente sem encaixe compatível volta ao cenário padrão', () => {
  const basc = dados({ frente: 'Porta basculante', lados: ['Topo'] });
  const r = C.montar(basc, com('divisoria'));
  assert.equal(r.importado, null); assert.equal(r.cenario, 'armario');
  assert.equal(C.montar(correr(2), com('armario', ambiente('divisoria'))).importado, null);
  // o id do cenário tem de ser o do ambiente enviado
  assert.equal(C.montar(correr(2), { cenario: 'amb:9:divisoria', importado: { id: 7, ambiente: ambiente('divisoria') } }).importado, null);
});

test('abertura que sai do vão: folhas na frente da parede do encaixe', () => {
  const d = correr(2); d.correr = { comSistema: true, trilhos: [{ classe: 'sup', nome: 'Trilho superior', qtd: 1 }] }; d.vao.largura = 1600;
  const r = C.montar(d, { ...com('divisoria'), abertura: 'afastar' });
  assert.equal(r.abertura, 'afastar');
  assert.ok(r.folhas.every(f => f.origem[2] > 60), r.folhas.map(f => f.origem[2]).join());
});

test('medidas, piso e móveis desligados chegam ao motor', () => {
  const r = C.montar(correr(2), com('divisoria', undefined, { medidas: { largura: 7000 }, piso: 'piso-deck', ocultos: ['cama1'] }));
  assert.equal(r.importado.medidas.largura, 7000);
  assert.equal(r.ambiente.find(p => p.id === 'piso').material, 'piso-deck');
  assert.equal(r.ambiente.some(p => p.movelId === 'cama1'), false);
});
