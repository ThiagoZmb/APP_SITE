// Estrutura de alumínio: comprimento fixo da barra (Estrutura.definirComprimento), o campo "Comprimento (mm)" das
// Propriedades (js/estrutura_paineis.js), a biblioteca (calculo/estrutura_salva.js) e a formatação dos mm no painel.
// Caixa 800 × 1200 × 400, seção 20 × 20. Ids: montantes 1 a 4 (y), travessas 5 a 8 (x), profundidade 9 a 12 (z).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../calculo/estrutura.js');
const S = require('../calculo/estrutura_salva.js');
const Paineis = require('../js/estrutura_paineis.js');
const { domFalso } = require('./apoio/telaMontador.js');

const semSecao = () => null;
const caixa = () => E.novo({ altura: '800', largura: '1200', profundidade: '400', inicio: 'caixa', ligacao: '90', produto: 'P20', acabamento: 'Bronze', secao: { largura: 20, altura: 20 } }, semSecao).estrutura;
const barra = (est, id, secaoDe = semSecao) => E.resolver(est, secaoDe).barras.find(b => b.id === id);
const catalogo = { barras: [{ produto: 'P20', classe: 'Perfil' }], vidros: [], leds: [], acessorios: [] };

function painel(est, sel, secaoDe = semSecao) {
  const { no, doc, todos } = domFalso();
  const estado = { est, aplicados: [] };
  const ctx = {
    estrutura: () => estado.est, selecionado: () => sel, catalogo: () => catalogo, secaoDe,
    aplicar(r) { estado.aplicados.push(r); if (r && r.ok) estado.est = r.estrutura; },
    selecionar() {}, acabamentos: () => Promise.resolve([])
  };
  const ctl = Paineis.ligar({ doc, ctx });
  const nos = () => todos(no(Paineis.IDS.corpo));
  const textos = () => nos().map(n => n.textContent).filter(Boolean);
  const campo = rotulo => {
    const l = nos().find(n => n.tag === 'label' && n.children[0] && n.children[0].textContent === rotulo);
    assert.ok(l, `campo ${rotulo}`);
    return l.children[1];
  };
  const botao = texto => nos().find(n => n.tag === 'button' && n.textContent === texto);
  const mudar = (c, v) => { c.value = v; c.disparar('change'); };
  return { estado, ctl, textos, campo, botao, mudar };
}

test('definirComprimento: 500 na travessa mantém o início e encurta o fim; corte = 500', () => {
  const est = caixa();
  const antes = barra(est, 5);
  assert.equal(antes.x0, 20); assert.equal(antes.x1, 1180); assert.equal(antes.corte, 1160);
  const r = E.definirComprimento(est, 5, '500', semSecao);
  assert.equal(r.ok, true);
  assert.equal(r.estrutura.barras.find(b => b.id === 5).comprimento, 500);
  const depois = barra(r.estrutura, 5);
  assert.equal(depois.x0, 20); assert.equal(depois.x1, 520); assert.equal(depois.corte, 500); assert.equal(depois.erro, null);
  // as outras medidas não mudam
  assert.equal(depois.y0, antes.y0); assert.equal(depois.z1, antes.z1);
  // a entrada não muda
  assert.equal(est.barras.find(b => b.id === 5).comprimento, undefined);
});

test('definirComprimento: vírgula ou ponto, arredonda a 0,1 mm', () => {
  const r = E.definirComprimento(caixa(), 5, '500,46', semSecao);
  assert.equal(r.estrutura.barras.find(b => b.id === 5).comprimento, 500.5);
  assert.equal(barra(r.estrutura, 5).corte, 500.5);
  assert.equal(E.definirComprimento(caixa(), 5, '300.04', semSecao).estrutura.barras.find(b => b.id === 5).comprimento, 300);
});

test('definirComprimento: maior que a caixa, zero ou texto é recusado sem mudar nada', () => {
  const est = caixa();
  // medidas elásticas (2026-12-08): passar do vão não é recusado; a face do fim anda junto
  const r1181 = E.definirComprimento(est, 5, '1181', semSecao);
  assert.deepEqual([r1181.ok, r1181.estrutura.largura], [true, 1221]);
  // medidas elásticas (2026-12-08): 1180 também empurra a face
  assert.equal(E.definirComprimento(est, 5, '1180', semSecao).estrutura.largura, 1220);
  for (const v of ['0', '-5', 'abc', '1,2,3']) assert.equal(E.definirComprimento(est, 5, v, semSecao).ok, false, v);
  // bloqueada não edita
  assert.deepEqual(E.definirComprimento(E.bloquear(est, 5), 5, '500', semSecao), { ok: false, erro: 'Barra bloqueada: desbloqueie antes de mudar.' });
});

test('definirComprimento vazio volta ao automático: os apoios voltam a mandar', () => {
  const fixa = E.definirComprimento(caixa(), 5, '500', semSecao).estrutura;
  const r = E.definirComprimento(fixa, 5, '', semSecao);
  assert.equal(r.ok, true);
  assert.equal('comprimento' in r.estrutura.barras.find(b => b.id === 5), false);
  assert.equal(barra(r.estrutura, 5).x1, 1180);
  assert.equal(barra(r.estrutura, 5).corte, 1160);
});

test('comprimento fixo: entra no Desfazer, vai junto no duplicar e passa pelo rascunho', () => {
  const est = caixa();
  const h = E.historico(est);
  h.aplicar(E.definirComprimento(est, 5, '500', semSecao).estrutura);
  assert.equal(barra(h.atual(), 5).corte, 500);
  h.desfazer();
  assert.equal(barra(h.atual(), 5).corte, 1160);
  const fixa = E.definirComprimento(est, 5, '500', semSecao).estrutura;
  const d = E.duplicar(fixa, 5, semSecao);
  assert.equal(d.estrutura.barras.find(b => b.id === d.id).comprimento, 500);
  assert.equal(E.restaurar(E.serializar(fixa)).estrutura.barras.find(b => b.id === 5).comprimento, 500);
  // comprimento inválido no rascunho = rascunho recusado
  const ruim = JSON.parse(JSON.stringify(fixa)); ruim.barras[4].comprimento = -1;
  assert.equal(E.restaurar(E.serializar(ruim)), null);
});

test('biblioteca: salvar e abrir preserva o comprimento; estrutura sem ele continua igual', () => {
  const fixa = E.definirComprimento(caixa(), 5, '500,5', semSecao).estrutura;
  const r = S.validarEstrutura(fixa);
  assert.equal(r.ok, true);
  assert.equal(r.estrutura.barras.find(b => b.id === 5).comprimento, 500.5);
  assert.deepEqual(S.validarEstrutura(r.estrutura), r);
  // sem comprimento: o campo não aparece
  const semFixo = S.validarEstrutura(caixa()).estrutura;
  assert.ok(semFixo.barras.every(b => !('comprimento' in b)));
  const ruim = JSON.parse(JSON.stringify(fixa)); ruim.barras[4].comprimento = 'x';
  assert.deepEqual(S.validarEstrutura(ruim), { ok: false, erros: ['A estrutura não pôde ser lida.'] });
});

test('painel: campo Comprimento (mm) mostra o atual; 500 fixa; Automático volta; inválido avisa no painel', () => {
  const t = painel(caixa(), 5);
  t.ctl.mostrar('peca');
  assert.equal(t.campo('Comprimento (mm)').value, '1160');
  assert.equal(t.botao('Automático'), undefined);
  t.mudar(t.campo('Comprimento (mm)'), '500');
  assert.equal(t.estado.aplicados.at(-1).ok, true);
  t.ctl.mostrar('peca');
  assert.equal(t.campo('Comprimento (mm)').value, '500');
  assert.ok(t.textos().includes('500 mm'));                    // corte em Dados
  assert.ok(t.botao('Automático'));
  // maior que a caixa: recusado, o texto digitado fica e o motivo aparece junto do campo
  t.mudar(t.campo('Comprimento (mm)'), '9999'); // medidas elásticas (2026-12-08)
  assert.equal(t.estado.aplicados.at(-1).ok, false);
  t.ctl.mostrar('peca');
  assert.equal(t.campo('Comprimento (mm)').value, '9999'); // medidas elásticas (2026-12-08)
  assert.ok(t.textos().includes('A estrutura passaria de 10000 mm.')); // medidas elásticas (2026-12-08)
  assert.equal(t.estado.est.barras.find(b => b.id === 5).comprimento, 500);
  // Automático
  t.botao('Automático').disparar('click');
  t.ctl.mostrar('peca');
  assert.equal(t.campo('Comprimento (mm)').value, '1160');
  // bloqueada: campo desligado
  t.estado.est = E.bloquear(t.estado.est, 5);
  t.ctl.mostrar('peca');
  assert.equal(t.campo('Comprimento (mm)').disabled, true);
});

test('painel: medidas com no máximo uma casa e vírgula (18,9), na ordem Altura × Largura × Profundidade', () => {
  assert.equal(Paineis.mm(18.899999999999977), '18,9');
  assert.equal(Paineis.mm(1160), '1160');
  assert.equal(Paineis.mm(20.04), '20');
  assert.equal(Paineis.mm(500.5), '500,5');
  const desenho = { largura: 18.9, altura: 20, contorno: [[0, 0], [18.9, 0], [18.9, 20], [0, 20]], vazados: [] };
  const secaoDe = p => (p === 'P20' ? desenho : null);
  // montante nº 2: na frente (z no fim), então z0 = 400 − 18,9 e a profundidade sai 18.899999999999977 sem formatar
  const t = painel(caixa(), 2, secaoDe);
  t.ctl.mostrar('peca');
  const medidas = t.textos().find(x => x.startsWith('Altura '));
  assert.equal(medidas, 'Altura 800 × Largura 20 × Profundidade 18,9 mm');
});
