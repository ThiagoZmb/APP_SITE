// Tela do desenho pela imagem (perfil_auto.js + HTML da aba "Desenho 3D"): conferência estática do HTML e do script, funções puras e o
// FLUXO num DOM de mentira (sem navegador): imagem → altura/largura → extrair → clicar no canal → junta → aceitar / ajustar à mão.
// A extração é a de verdade (calculo/perfil_pixels.js) sobre uma imagem sintética; só a leitura dos pixels do canvas é injetada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const D = require('./apoio/desenhoPerfil');
const PS = require('../calculo/perfil_secoes');

const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');   // checkout com CRLF (autocrlf) nao quebra os trechos com \n
const html = ler('produtos.html');
const auto = ler('perfil_auto.js');
const editor = ler('perfil_editor.js');
const PA = require('../perfil_auto.js');

// ================= HTML =================
test('HTML: os 3 passos existem, vêm ANTES do traçador (recolhido) e não sobrou nada da leitura por IA', () => {
  const iAuto = html.indexOf('id="pa-raiz"'), iManual = html.indexOf('<details class="pe-manual" id="pe-manual">'), iGrade = html.indexOf('<div class="pe-grade">');
  assert.ok(iAuto > 0 && iManual > iAuto && iGrade > iManual, 'ordem: automático, manual (recolhido), configurações/prévia');
  assert.doesNotMatch(html.slice(iManual, iManual + 80), /\sopen[\s>]/, 'recolhido por padrão');
  const manual = html.slice(iManual, html.indexOf('</details>', iManual));
  for (const id of ['pe-canvas', 'pe-tabelas', 'pe-calibrar', 'pe-img-produto', 'pe-msg']) assert.ok(manual.includes(`id="${id}"`), `${id} dentro do manual`);
  assert.ok(!html.slice(iAuto, iManual).includes('id="pe-canvas"'));
  const fluxo = html.slice(iAuto, iManual);
  assert.match(fluxo, /<span class="pa-num">1<\/span> Imagem do corte/);
  assert.match(fluxo, /<span class="pa-num">2<\/span> Medidas da seção e extração/);
  assert.match(fluxo, /<span class="pa-num">3<\/span> Conferir/);
  assert.ok(fluxo.indexOf('id="pa-altura"') < fluxo.indexOf('id="pa-largura"'), 'altura antes da largura');
  assert.match(fluxo, />Extrair da imagem</);
  assert.match(fluxo, /Aceitar e salvar/);
  assert.match(fluxo, /Ajustar manualmente/);
  assert.match(fluxo, /Corte a 45° ou reto\?/);
  assert.match(fluxo, /Clique dentro do canal do vidro/);
  assert.doesNotMatch(fluxo, /Tentar de novo|Confiança|Gerar desenho automaticamente|pa-selo|pa-cotas|20 a 60 segundos/);
  assert.match(fluxo, /id="pa-raiz" data-pe-edita/, 'quem só pode ler não vê o fluxo (regra .pe-leitura [data-pe-edita])');
  assert.match(fluxo, /accept="image\/png,image\/jpeg"/);
  const abaixo = html.slice(iGrade, html.indexOf('id="pe-salvar"'));
  for (const id of ['pe-parede', 'pe-junta', 'pe-cor-padrao', 'pe-cena']) assert.ok(abaixo.includes(`id="${id}"`), id);
});

test('HTML: todo id do perfil_auto.js existe uma vez só; scripts na ordem; CSP sem mudança; nenhum script inline novo', () => {
  const bloco = auto.slice(auto.indexOf('const IDS = {'), auto.indexOf('function ligarEventos'));
  const ids = [...bloco.matchAll(/'(pa-[a-z0-9-]+)'/g)].map(m => m[1]);
  assert.ok(ids.length >= 25);
  for (const id of ids) assert.equal(html.split(`id="${id}"`).length, 2, `id ${id}: presente exatamente uma vez`);
  const pos = f => { const i = html.indexOf(`<script src="${f}?v=`); assert.ok(i > 0, f); return i; };
  const ordem = ['calculo/perfil_secoes.js', 'calculo/perfil_imagem.js', 'calculo/perfil_pixels.js', 'calculo/perfil_traco.js', 'perfil_editor.js', 'perfil_auto.js'].map(pos);
  assert.ok(ordem[0] < ordem[1] && ordem[1] < ordem[2] && ordem[2] < ordem[5] && ordem[4] < ordem[5]);
  assert.ok(ordem[5] < html.indexOf('<script>\n        const API_BASE'));
  assert.equal((html.match(/<script(?![^>]*\ssrc=)[^>]*>/g) || []).length, 1);
  assert.match(html, /PerfilAuto\.iniciar\(\{ api, toast, confirmar, pode: c => Acesso\.pode\(c\), editor: PerfilEditor \}\)/);
  assert.match(html, /if \(window\.PerfilAuto\) PerfilAuto\.produtoMudou\(info\)/);
});

test('CSS do fluxo: fundos sólidos do tema, nada de cor solta; sem faixa colorida lateral', () => {
  const ini = html.indexOf('/* --- desenho automático a partir da imagem'), fim = html.indexOf('</style>', ini);
  const css = html.slice(ini, fim);
  assert.ok(css.length > 1500);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css) && !/rgba?\(|hsla?\(|transparent/.test(css));
  for (const sel of ['.pa-fluxo', '.pa-palco', '.pa-bloco', '.pa-junta', '.pa-erro', '.pa-situacao', 'details.pe-manual']) {
    const m = css.match(new RegExp(sel.replace('.', '\\.') + ' \\{[^}]*\\}'));
    assert.ok(m && /background: var\(--(bg|surface-2)\)/.test(m[0]), `${sel} com fundo sólido`);
  }
  assert.ok(!/border-(left|right): [2-9]px/.test(css));
});

test('perfil_auto.js: compila, não chama a leitura por IA nem envia a imagem, sem innerHTML nem cor solta; editor expõe o que ele usa', () => {
  assert.doesNotThrow(() => new vm.Script(auto, { filename: 'perfil_auto.js' }));
  const semComentario = auto.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(semComentario));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(semComentario) && !/rgba?\(|hsla?\(/.test(semComentario));
  assert.doesNotMatch(semComentario, /ler_imagem|leitura_imagem|method: 'POST'|method: 'PUT'|fetch\(/);
  assert.match(auto, /'\/produtos\/imagem\/'/);
  assert.match(auto, /ed\.salvar\(\)/, '"Aceitar e salvar" usa o salvar do editor (PUT /perfil_secoes/:codigo)');
  for (const f of ['carregarProposta', 'definirJunta', 'juntaAtual', 'assinatura', 'salvar', 'abrirManual']) assert.match(editor, new RegExp(`return \\{[^}]*\\b${f}\\b`));
  assert.match(editor, /manual: 'pe-manual'/);
});

// ================= funções puras =================
test('puras: arquivo, medidas (altura primeiro), estado dos botões, textos e calibração da imagem reduzida', () => {
  assert.equal(PA.validarArquivo({ type: 'image/png', size: 1000 }), '');
  assert.match(PA.validarArquivo({ type: 'image/gif', size: 1000 }), /PNG ou JPEG/);
  assert.match(PA.validarArquivo({ type: 'image/png', size: 4 * 1024 * 1024 }), /3 MB/);
  const l = PA.linhasMedidas({ altura: 23, largura: 19.5, canalVidro: { x0: 1.5, x1: 6.4, y0: 18 }, parede: 1.1, vazados: [[]] });
  assert.deepEqual(l.slice(0, 3), [['Altura', '23 mm'], ['Largura', '19,5 mm'], ['Canal do vidro (largura)', '4,9 mm']]);
  assert.equal(PA.linhasMedidas(null).length, 0);
  const base = { podeEditar: true, temImagem: true };
  assert.equal(PA.estadoControles(base).extrair, true);
  assert.equal(PA.estadoControles({ ...base, temImagem: false }).extrair, false);
  assert.equal(PA.estadoControles({ ...base, ocupado: true }).extrair, false);
  assert.equal(PA.estadoControles({ ...base, podeEditar: false }).extrair, false);
  assert.equal(PA.estadoControles(base).aceitar, false);
  assert.equal(PA.estadoControles({ ...base, temRascunho: true }).aceitar, false);
  assert.equal(PA.estadoControles({ ...base, temRascunho: true }).ajustar, true);
  assert.equal(PA.estadoControles({ ...base, temProposta: true }).aceitar, true);
  assert.match(PA.textoResultado({ ok: false, etapa: 'canal', erros: ['Clique dentro do canal'], componente: 0 }).situacao, /Clique dentro/);
  assert.equal(PA.textoResultado({ ok: false, etapa: 'canal', erros: ['x'] }).erro, '');
  assert.match(PA.textoResultado({ ok: false, etapa: 'escala', componente: 0, erros: ['não batem'] }).erro, /não batem/);
  assert.match(PA.textoResultado({ ok: true, canalAuto: true }).situacao, /detectado sozinho.*Nada foi salvo/);
  assert.deepEqual(PA.calibracaoOriginal({ mmPorPx: 0.1, origem: { px: 10, py: 20 } }, 0.5), { mmPorPx: 0.05, origem: { px: 20, py: 40 } });
});

// ================= fluxo num DOM de mentira =================
class Elem {
  constructor(tag = 'div', id = '') { this.tag = tag; this.id = id; this.hidden = false; this.disabled = false; this._filhos = []; this._texto = ''; this.attrs = {}; this.ou = {}; this.dataset = {}; this.value = ''; this.files = [];
    const cls = new Set(); this.classList = { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { if (on === undefined ? !cls.has(c) : on) cls.add(c); else cls.delete(c); } }; this._cls = cls; }
  get className() { return [...this._cls].join(' '); } set className(v) { this._cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this._cls.add(c)); }
  get textContent() { return this._texto + this._filhos.map(f => f.textContent).join(''); } set textContent(v) { this._texto = String(v); this._filhos = []; }
  get children() { return this._filhos; }
  appendChild(f) { this._filhos.push(f); return f; }
  setAttribute(k, v) { this.attrs[k] = v; } removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.ou[t] ||= []).push(f); }
  async disparar(t, ev = {}) { for (const f of this.ou[t] || []) await f({ preventDefault() {}, target: this, ...ev }); }
  click() { return this.disparar('click'); }
  querySelector(sel) { return sel === 'tbody' ? (this._tbody ||= new Elem('tbody')) : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.largura || 0, height: this.altura || 0 }; }
  getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } }); }
}
const IDS_FLUXO = ['pa-raiz', 'pa-mini', 'pa-mini-vazio', 'pa-usar-produto', 'pa-enviar', 'pa-arq', 'pa-solta', 'pa-altura', 'pa-largura', 'pa-extrair', 'pa-limiar', 'pa-erro', 'pa-passo3', 'pa-canvas', 'pa-situacao', 'pa-medidas-box', 'pa-medidas', 'pa-avisos-box', 'pa-avisos', 'pa-junta-box', 'pa-junta-dica', 'pa-junta-45', 'pa-junta-reta', 'pa-aceitar', 'pa-ajustar'];

// perfil de teste: canal detectado sozinho. perfil 1036: canal aberto também para o lado, precisa do clique
const IMG_PERFIL = D.perfil(8);
const S1036 = PS.semente1036();
const IMG_1036 = D.desenhar({ escala: 6, largura: 18.9, altura: 45, contorno: S1036.contorno, vazados: S1036.vazados });

async function montarTela({ pode = () => true, imagem = IMG_PERFIL, classe = 'Perfil', respostaApi } = {}) {
  const els = {}; IDS_FLUXO.forEach(i => { els[i] = new Elem('div', i); });
  Object.assign(els['pa-mini'], { complete: true, naturalWidth: imagem.width, naturalHeight: imagem.height });
  Object.assign(els['pa-canvas'], { largura: imagem.width, altura: imagem.height });   // 1 px de tela = 1 px da imagem
  els['pa-passo3'].hidden = true;
  const globais = { document: global.document, getComputedStyle: global.getComputedStyle };
  global.document = { getElementById: id => els[id] || null, querySelectorAll: () => [], querySelector: () => null, createElement: t => new Elem(t), createTextNode: t => { const e = new Elem('#text'); e.textContent = t; return e; }, documentElement: {} };
  global.getComputedStyle = () => ({ getPropertyValue: () => 'white' });
  const chamadas = [], toasts = [], confirmacoes = [];
  const ed = { carregou: [], salvou: 0, juntas: [], manual: 0, alterado: false, junta: 'reta', salvarOk: true, mexida: 0,
    temAlteracao() { return this.alterado; }, assinatura() { return JSON.stringify([this.carregou.length && this.carregou[this.carregou.length - 1].secao, this.junta, this.mexida]); },
    async carregarProposta(secao, o) { this.carregou.push({ secao, o }); this.junta = secao.junta; this.alterado = true; return true; },
    definirJunta(j) { this.junta = j; this.juntas.push(j); return true; }, juntaAtual() { return this.junta; }, async salvar() { this.salvou++; if (this.salvarOk) this.alterado = false; return this.salvarOk; }, abrirManual() { this.manual++; } };
  const sim = { confirma: true };
  const ctx = { pode, editor: ed, toast: (m, t) => toasts.push([m, t]), confirmar: async a => { confirmacoes.push(a); return sim.confirma; }, lerPixels: () => ({ ...imagem, fator: 1 }),
    api: async (caminho, opts = {}, comoBlob = false) => { chamadas.push({ caminho, opts, comoBlob }); return respostaApi || new Blob(['x'], { type: 'image/png' }); } };
  delete require.cache[require.resolve('../perfil_auto.js')];
  const tela = require('../perfil_auto.js');
  tela.iniciar(ctx);
  tela.produtoMudou({ codigo: 13, modelo: 'T', classe, classeSalva: classe, salvo: true, temImagem: true, acabamentos: [], recarregar: true });
  const esperar = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 1)); };
  const escolherArquivo = async (blob = new Blob(['x'], { type: 'image/png' })) => { els['pa-arq'].files = [blob]; await els['pa-arq'].disparar('change', { target: { files: [blob], value: '' } }); await esperar(); };
  const extrair = async (altura = '23', largura = '19,5') => { els['pa-altura'].value = altura; els['pa-largura'].value = largura; await els['pa-extrair'].click(); await esperar(); };
  const clicar = async (x, y) => { const p = imagem.paraPx(x, y); await els['pa-canvas'].disparar('click', { clientX: p[0], clientY: p[1] }); await esperar(); };
  const restaurar = () => { global.document = globais.document; global.getComputedStyle = globais.getComputedStyle; };
  return { els, ed, chamadas, toasts, confirmacoes, sim, escolherArquivo, extrair, clicar, esperar, restaurar };
}

test('fluxo: sem imagem não extrai; escolher imagem + medidas + extrair mostra a conferência e carrega a proposta, sem chamar o servidor', async t => {
  const T = await montarTela(); t.after(T.restaurar);
  const { els } = T;
  assert.equal(els['pa-extrair'].disabled, true);
  await T.escolherArquivo();
  assert.equal(els['pa-extrair'].disabled, false);
  assert.equal(els['pa-passo3'].hidden, true);
  await T.extrair();
  assert.equal(T.ed.carregou.length, 1);
  const { secao, o } = T.ed.carregou[0];
  assert.equal(secao.altura, 23); assert.equal(secao.largura, 19.5); assert.equal(secao.codigo, 13); assert.ok(secao.canalVidro);
  assert.ok(o.blob && o.calibracao.mmPorPx > 0);
  assert.equal(T.ed.salvou, 0, 'extrair NÃO salva');
  assert.equal(els['pa-passo3'].hidden, false);
  assert.match(els['pa-situacao'].textContent, /detectado sozinho/);
  assert.match(els['pa-medidas'].querySelector('tbody').textContent, /^Altura23 mmLargura19,5 mm/);
  assert.equal(els['pa-aceitar'].disabled, false);
  assert.equal(T.chamadas.length, 0, 'a imagem não vai para o servidor');
});

test('fluxo: medidas em branco ou que não batem: erro claro, nada vai ao editor e não dá para salvar', async t => {
  const T = await montarTela(); t.after(T.restaurar);
  const { els } = T;
  await T.escolherArquivo(); await T.extrair('', '19,5');
  assert.match(els['pa-erro'].textContent, /Digite a altura e a largura/);
  assert.equal(els['pa-passo3'].hidden, true);
  await T.extrair('40', '19,5');
  assert.match(els['pa-erro'].textContent, /não batem com o desenho/);
  assert.equal(els['pa-passo3'].hidden, false, 'mostra o que foi achado');
  assert.equal(els['pa-aceitar'].disabled, true);
  assert.equal(els['pa-ajustar'].disabled, true);
  assert.equal(T.ed.carregou.length, 0);
  await T.extrair('23', '19,5');
  assert.equal(els['pa-erro'].hidden, true);
  assert.equal(els['pa-aceitar'].disabled, false);
  // mudar uma medida invalida a proposta
  els['pa-altura'].value = '24'; await els['pa-altura'].disparar('input');
  assert.equal(els['pa-aceitar'].disabled, true);
  assert.equal(els['pa-passo3'].hidden, true);
});

test('fluxo: sem canal detectado pede o clique; clique no oco explica; clique no canal libera; clicar de novo refaz', async t => {
  const T = await montarTela({ imagem: IMG_1036 }); t.after(T.restaurar);
  const { els } = T;
  await T.escolherArquivo(); await T.extrair('45', '18,9');
  assert.match(els['pa-situacao'].textContent, /Clique dentro do canal/);
  assert.equal(els['pa-aceitar'].disabled, true);
  assert.equal(els['pa-ajustar'].disabled, false);
  await T.clicar(12, 20);
  assert.match(els['pa-situacao'].textContent, /oco fechado/);
  await T.clicar(4, 20);
  assert.equal(els['pa-aceitar'].disabled, false);
  assert.match(els['pa-situacao'].textContent, /Canal do vidro marcado/);
  assert.equal(T.ed.carregou.length, 1);
  assert.ok(Math.abs(T.ed.carregou[0].secao.canalVidro.x0 - 1.5) < 0.3);
  await T.clicar(3, 12);
  assert.equal(T.ed.carregou.length, 2);
  assert.equal(T.confirmacoes.length, 0, 'refazer o canal sem ter editado não pergunta');
});

test('fluxo: "Ajustar manualmente" sem canal leva o contorno ao traçador', async t => {
  const T = await montarTela({ imagem: IMG_1036 }); t.after(T.restaurar);
  await T.escolherArquivo(); await T.extrair('45', '18,9');
  await T.els['pa-ajustar'].click(); await T.esperar();
  assert.equal(T.ed.carregou.length, 1);
  assert.ok(!T.ed.carregou[0].secao.canalVidro);
  assert.ok(T.ed.carregou[0].o.calibracao.mmPorPx > 0);
  assert.equal(T.ed.manual, 1);
});

test('fluxo: junta é pergunta destacada; salvar sem escolher pede confirmação; a escolha sobrevive a uma nova extração', async t => {
  const T = await montarTela(); t.after(T.restaurar);
  const { els } = T;
  await T.escolherArquivo(); await T.extrair();
  assert.equal(els['pa-junta-box'].classList.contains('definida'), false);
  T.sim.confirma = false;
  await els['pa-aceitar'].click(); await T.esperar();
  assert.deepEqual(T.confirmacoes, ['Salvar com a junta sem confirmar?']);
  assert.equal(T.ed.salvou, 0);
  await els['pa-junta-45'].click();
  assert.equal(els['pa-junta-45'].classList.contains('ativo'), true);
  await T.clicar(4, 20);
  assert.deepEqual(T.ed.juntas, ['meia_esquadria', 'meia_esquadria'], 'reaplicada depois de marcar o canal');
  assert.equal(T.confirmacoes.length, 1);
  await els['pa-aceitar'].click(); await T.esperar();
  assert.equal(T.ed.salvou, 1);
  assert.equal(els['pa-passo3'].hidden, true);
  assert.ok(T.toasts.some(([m]) => /aceito e salvo/.test(m)));
});

test('fluxo: se a pessoa editou depois da extração, uma nova extração pergunta antes de substituir; salvar que falha mantém a conferência', async t => {
  const T = await montarTela(); t.after(T.restaurar);
  await T.escolherArquivo(); await T.extrair();
  T.ed.mexida = 1; T.sim.confirma = false;
  await T.clicar(4, 20);
  assert.deepEqual(T.confirmacoes, ['Substituir o desenho em edição?']);
  assert.equal(T.ed.carregou.length, 1, 'recusou: o desenho editado fica');
  T.sim.confirma = true;
  await T.els['pa-junta-reta'].click();
  T.ed.salvarOk = false;
  await T.els['pa-aceitar'].click(); await T.esperar();
  assert.equal(T.els['pa-passo3'].hidden, false);
  assert.equal(T.els['pa-aceitar'].disabled, false);
});

test('fluxo: trilho não pede canal nem junta', async t => {
  const T = await montarTela({ classe: 'Trilhos' }); t.after(T.restaurar);
  await T.escolherArquivo(); await T.extrair();
  assert.equal(T.ed.carregou[0].secao.tipo, 'trilho');
  await T.els['pa-aceitar'].click(); await T.esperar();
  assert.equal(T.confirmacoes.length, 0);
  assert.equal(T.ed.salvou, 1);
});

test('fluxo: imagem do produto, arquivo inválido e sem permissão perfis.desenho', async t => {
  const T = await montarTela(); t.after(T.restaurar);
  await T.els['pa-usar-produto'].click(); await T.esperar();
  assert.equal(T.chamadas[0].caminho, '/produtos/imagem/13');
  assert.equal(T.els['pa-extrair'].disabled, false);
  const U = await montarTela(); t.after(U.restaurar);
  await U.escolherArquivo(new Blob(['gif'], { type: 'image/gif' }));
  assert.ok(U.toasts.some(([m]) => /PNG ou JPEG/.test(m)));
  assert.equal(U.els['pa-extrair'].disabled, true);
  const L = await montarTela({ pode: () => false }); t.after(L.restaurar);
  await L.escolherArquivo();
  assert.equal(L.els['pa-extrair'].disabled, true);
  assert.equal(L.els['pa-enviar'].disabled, true);
});
