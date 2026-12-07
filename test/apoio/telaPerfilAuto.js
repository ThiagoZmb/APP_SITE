// DOM de mentira do desenho pela imagem (perfil_auto.js), usado pelos testes de perfil e de puxador.
const D = require('./desenhoPerfil');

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
const IDS_FLUXO = ['pa-raiz', 'pa-mini', 'pa-mini-vazio', 'pa-usar-produto', 'pa-enviar', 'pa-colar', 'pa-miniatura', 'pa-arq', 'pa-solta', 'pa-altura', 'pa-largura', 'pa-extrair', 'pa-limiar', 'pa-erro', 'pa-passo3', 'pa-canvas', 'pa-situacao', 'pa-medidas-box', 'pa-medidas', 'pa-avisos-box', 'pa-avisos', 'pa-junta-box', 'pa-junta-dica', 'pa-junta-45', 'pa-junta-reta', 'pa-aceitar', 'pa-ajustar'];

async function montarTela({ pode = () => true, imagem = D.perfil(8), classe = 'Perfil', produto = {}, respostaApi, areaDeTransferencia } = {}) {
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
  const ctx = { pode, editor: ed, toast: (m, t) => toasts.push([m, t]), confirmar: async a => { confirmacoes.push(a); return sim.confirma; }, lerPixels: () => ({ ...imagem, fator: 1 }), areaDeTransferencia,
    api: async (caminho, opts = {}, comoBlob = false) => { chamadas.push({ caminho, opts, comoBlob }); return respostaApi || new Blob(['x'], { type: 'image/png' }); } };
  delete require.cache[require.resolve('../../js/perfil_auto.js')];
  const tela = require('../../js/perfil_auto.js');
  tela.iniciar(ctx);
  tela.produtoMudou({ codigo: 13, modelo: 'T', classe, classeSalva: classe, salvo: true, temImagem: true, acabamentos: [], recarregar: true, ...produto });
  const esperar = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 1)); };
  const escolherArquivo = async (blob = new Blob(['x'], { type: 'image/png' })) => { els['pa-arq'].files = [blob]; await els['pa-arq'].disparar('change', { target: { files: [blob], value: '' } }); await esperar(); };
  const extrair = async (altura = '23', largura = '19,5') => { els['pa-altura'].value = altura; els['pa-largura'].value = largura; await els['pa-extrair'].click(); await esperar(); };
  const clicar = async (x, y) => { const p = imagem.paraPx(x, y); await els['pa-canvas'].disparar('click', { clientX: p[0], clientY: p[1] }); await esperar(); };
  const restaurar = () => { global.document = globais.document; global.getComputedStyle = globais.getComputedStyle; };
  return { els, ed, chamadas, toasts, confirmacoes, sim, escolherArquivo, extrair, clicar, esperar, restaurar };
}

module.exports = { Elem, montarTelaAuto: montarTela };
