// Portas calculadas pelo tamanho do móvel: a conta (pura) e a ligação com o formulário do orçamento.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../calculo/porta_movel.js');
const T = require('../js/porta_movel_tela.js');

const movel = (extra = {}) => ({ altura: 1000, largura: 640, portas: 2, montagem: 'sobreposta', chapa: 18, folgaBorda: 2, folgaEntre: 3, ...extra });
const medidas = r => [r.altura, r.largura, r.portas];

test('sobreposta cobre as chapas; meia divide a chapa; embutida fica dentro do móvel', () => {
  assert.deepEqual(medidas(P.calcular(movel())), [996, 316, 2]);
  assert.deepEqual(medidas(P.calcular(movel({ montagem: 'meia' }))), [978, 307, 2]);
  assert.deepEqual(medidas(P.calcular(movel({ montagem: 'embutida' }))), [960, 298, 2]);
});

test('uma porta não tem folga entre portas; folga aceita vírgula; o resultado é inteiro e nunca maior que o que cabe', () => {
  assert.deepEqual(medidas(P.calcular(movel({ portas: 1 }))), [996, 636, 1]);
  assert.deepEqual(medidas(P.calcular(movel({ altura: '1000', largura: '640', portas: '3', folgaBorda: '1,5', folgaEntre: '2' }))), [997, 211, 3]);
});

test('dado faltando ou impossível é erro, nunca zero', () => {
  assert.match(P.calcular(movel({ altura: '' })).erro, /altura e a largura do móvel/);
  assert.match(P.calcular(movel({ portas: 0 })).erro, /portas/);
  assert.match(P.calcular(movel({ portas: 1.5 })).erro, /portas/);
  assert.match(P.calcular(movel({ folgaBorda: '' })).erro, /folga/i);
  assert.match(P.calcular(movel({ chapa: -1 })).erro, /chapa/i);
  assert.match(P.calcular(movel({ largura: 30, montagem: 'embutida' })).erro, /pequeno/);
  assert.equal(P.calcular(movel({ montagem: 'outra' })).ok, false);
});

// DOM de mentira: só o que a ligação usa
function tela(inicial = {}) {
  const nos = new Map(), eventos = [];
  const no = id => {
    if (!nos.has(id)) {
      const ouvintes = {};
      nos.set(id, {
        id, value: '', checked: false, disabled: false, hidden: false, textContent: '', children: [],
        addEventListener(t, f) { (ouvintes[t] = ouvintes[t] || []).push(f); },
        dispatchEvent(e) { eventos.push(`${id}:${e.type}`); if (id === 'chk-pares' && e.type === 'change') no('f-qtd').value = this.checked ? '2' : '1'; (ouvintes[e.type] || []).forEach(f => f(e)); return true; },
        appendChild(c) { this.children.push(c); return c; },
        disparar(t) { (ouvintes[t] || []).forEach(f => f({ type: t })); }
      });
    }
    return nos.get(id);
  };
  const guardado = new Map(Object.entries(inicial));
  const doc = { getElementById: no, createElement: () => ({ value: '', textContent: '' }) };
  const armazem = { getItem: k => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v) };
  return { no, eventos, guardado, ctl: T.ligar({ doc, armazem }) };
}
function preencher(t, portas) {
  Object.entries({ 'pm-altura': '1000', 'pm-largura': '640', 'pm-portas': String(portas) }).forEach(([id, v]) => { t.no(id).value = v; });
  t.no('pm-largura').disparar('input');
}

test('tela: só em porta de giro e basculante; repõe as regras que o formulário limpou e lembra as corrigidas', () => {
  const t = tela();
  t.ctl.mostrar('Porta de Correr'); assert.equal(t.no('pm-quadro').hidden, true);
  t.ctl.mostrar('Porta de giro');
  assert.equal(t.no('pm-quadro').hidden, false);
  assert.deepEqual(['pm-montagem', 'pm-chapa', 'pm-folga-borda', 'pm-folga-entre'].map(id => t.no(id).value), ['sobreposta', '18', '2', '3']);
  assert.equal(t.no('pm-montagem').children.length, 3);
  t.no('pm-chapa').value = '15'; t.no('pm-chapa').disparar('input');
  t.no('pm-chapa').value = ''; t.ctl.mostrar('Porta basculante');
  assert.equal(t.no('pm-chapa').value, '15');
});

test('tela: mostra a conta e só deixa usar com resultado válido', () => {
  const t = tela(); t.ctl.mostrar('Porta de giro');
  assert.equal(t.no('pm-usar').disabled, true);
  preencher(t, 2);
  assert.equal(t.no('pm-usar').disabled, false);
  assert.match(t.no('pm-resultado').textContent, /2 portas.*996.*316/);
});

test('tela: duas portas de giro viram par; três viram quantidade 3; os campos do item disparam o recálculo', () => {
  const t = tela(); t.ctl.mostrar('Porta de giro'); preencher(t, 2);
  t.no('pm-usar').disparar('click');
  assert.deepEqual([t.no('chk-pares').checked, t.no('f-qtd').value, t.no('f-altura').value, t.no('f-largura').value], [true, '2', '996', '316']);
  for (const e of ['f-altura:change', 'f-largura:change']) assert.ok(t.eventos.includes(e), e);
  preencher(t, 3); t.no('pm-usar').disparar('click');
  assert.deepEqual([t.no('chk-pares').checked, t.no('f-qtd').value], [false, '3']);
  assert.ok(t.eventos.includes('f-qtd:input'));
});

test('tela: basculante não tem par', () => {
  const t = tela(); t.no('chk-pares').disabled = true; t.ctl.mostrar('Porta basculante'); preencher(t, 2);
  t.no('pm-usar').disparar('click');
  assert.deepEqual([t.no('chk-pares').checked, t.no('f-qtd').value], [false, '2']);
});

test('orcamentos.html: o quadro existe, os scripts vêm na ordem e a frente decide se aparece', () => {
  const h = fs.readFileSync(path.join(__dirname, '..', 'orcamentos.html'), 'utf8');
  for (const id of ['pm-quadro', 'pm-altura', 'pm-largura', 'pm-portas', 'pm-montagem', 'pm-chapa', 'pm-folga-borda', 'pm-folga-entre', 'pm-resultado', 'pm-usar']) assert.ok(h.includes(`id="${id}"`), id);
  assert.ok(h.indexOf('<script src="calculo/porta_movel.js') > 0 && h.indexOf('<script src="calculo/porta_movel.js') < h.indexOf('<script src="js/porta_movel_tela.js'));
  assert.match(h, /portaMovel\.mostrar\(frenteAtual\)/);
  assert.ok(h.indexOf('id="pm-altura"') < h.indexOf('id="pm-largura"'));
});
