// Pergunta "imprimir as etiquetas?" depois que um pedido passa a Pronto (etiqueta_zebra.js) e as telas que a chamam.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const L = require('../js/calendario_lote.js');
const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');

// ---------- função compartilhada ----------
// DOM falso mínimo para a janela própria da primeira pergunta (as do meio do lote seguem em window.confirm).
class El {
  constructor(tag, doc) { Object.assign(this, { tag, doc, children: [], listeners: {}, className: '', textContent: '', id: '', type: '', attrs: {}, removido: false, isConnected: true }); }
  append(...n) { this.children.push(...n); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  remove() { this.removido = true; this.isConnected = false; }
  focus() { this.doc.activeElement = this; }
}
const achar = (no, pred) => { if (pred(no)) return no; for (const f of no.children) { const r = achar(f, pred); if (r) return r; } return null; };
const turnos = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

// `abertas` = números cuja janela foi pedida (GET /itens). A API responde 404 nos itens, então cada "janela" termina com um alerta e sem DOM.
// `manual`: ninguém responde à janela própria; senão ela é respondida sozinha por `confirmar` (clique em OK ou em Não).
function carregar({ confirmar = () => true, servico = true, pode, manual = false } = {}) {
  const perguntas = [], abertas = [], avisos = [], nativas = [], janelas = [], ouvintes = [];
  const janela = { Acesso: { pode: () => true } };
  const botao = (no, txt) => achar(no, n => n.tag === 'button' && n.textContent === txt);
  const document = { activeElement: null, createElement: tag => new El(tag, document),
    addEventListener: (t, fn, captura) => ouvintes.push({ t, fn, captura }),
    removeEventListener: (t, fn) => { const i = ouvintes.findIndex(o => o.t === t && o.fn === fn); if (i >= 0) ouvintes.splice(i, 1); },
    body: { append(no) {
      janelas.push(no);
      perguntas.push(achar(no, n => n.id === 'pg-texto').textContent);
      const n = perguntas.length;
      if (!manual) setImmediate(() => botao(no, confirmar(perguntas[n - 1], n) ? 'OK' : 'Não').listeners.click[0]({}));
    } } };
  vm.runInNewContext(ler('js/etiqueta_zebra.js'), { window: janela, document, AbortController, setTimeout, clearTimeout, location: {}, localStorage: { removeItem() {} },
    alert: m => avisos.push(m), confirm: t => { perguntas.push(t); nativas.push(t); return confirmar(t, perguntas.length); },
    fetch: async url => {
      if (url.endsWith('/ping')) { if (!servico) throw new Error('recusado'); return { ok: true, status: 200 }; }
      abertas.push(/pedido\/(\d+)\/itens/.exec(url)[1]);
      return { ok: false, status: 404, json: async () => ({ error: 'sem itens' }) };
    } });
  const cfg = { apiBase: 'https://api', loginUrl: 'login.html', token: () => 'tk', ...(pode ? { pode } : {}) };
  const tecla = (key, extra = {}) => {
    const ev = { key, repeat: false, impedido: false, parado: false, preventDefault() { this.impedido = true; }, stopPropagation() { this.parado = true; }, ...extra };
    for (const o of ouvintes.filter(o => o.t === 'keydown')) o.fn(ev);
    return ev;
  };
  return { perguntas, abertas, avisos, nativas, janelas, ouvintes, document, botao, tecla, perguntar: n => janela.EtiquetaZebra.perguntarDepoisDePronto(n, cfg) };
}

test('um pedido: pergunta com o número; Sim abre o fluxo de etiquetas dele', async () => {
  const t = carregar();
  await t.perguntar('123');
  assert.deepEqual(t.perguntas, ['🏷️ Pedido 123 marcado como Pronto. Imprimir as etiquetas agora?']);
  assert.deepEqual(t.abertas, ['123']);
});

test('Não: nada acontece', async () => {
  const t = carregar({ confirmar: () => false });
  await t.perguntar(123);
  assert.equal(t.perguntas.length, 1);
  assert.deepEqual(t.abertas, []);
});

test('sem pedidos.pdf (ou sem pedido) não pergunta; sem cfg.pode usa window.Acesso', async () => {
  const sem = carregar({ pode: p => p !== 'pedidos.pdf' });
  await sem.perguntar('1');
  assert.deepEqual(sem.perguntas, []);
  const vazio = carregar();
  await vazio.perguntar([]);
  assert.deepEqual(vazio.perguntas, []);
  const acesso = carregar();
  await acesso.perguntar('5');
  assert.deepEqual(acesso.abertas, ['5']);
});

test('lote: UMA pergunta com os números; depois um pedido por vez, confirmando antes do próximo', async () => {
  const t = carregar();
  await t.perguntar(['10', '11', '12']);
  assert.equal(t.perguntas[0], '🏷️ Pedidos 10, 11, 12 marcados como Pronto. Imprimir as etiquetas agora?');
  assert.match(t.perguntas[1], /pedido 11 \(2 de 3\)/);
  assert.match(t.perguntas[2], /pedido 12 \(3 de 3\)/);
  assert.equal(t.perguntas.length, 3);
  assert.deepEqual(t.abertas, ['10', '11', '12']);
});

test('lote: dá para parar no meio', async () => {
  const t = carregar({ confirmar: (_, n) => n < 2 });
  await t.perguntar(['10', '11', '12']);
  assert.deepEqual(t.abertas, ['10']);
  assert.equal(t.perguntas.length, 2);
});

test('lote sem o serviço local: avisa uma vez e não insiste nos outros', async () => {
  const t = carregar({ servico: false });
  await t.perguntar(['10', '11']);
  assert.equal(t.perguntas.length, 1);
  assert.equal(t.avisos.length, 1);
});

test('duas chamadas seguidas esperam uma pela outra (nunca duas janelas juntas)', async () => {
  const t = carregar();
  await Promise.all([t.perguntar('1'), t.perguntar('2')]);
  assert.deepEqual(t.abertas, ['1', '2']);
});

test('numerosAlterados: só os que deram certo; sessão expirada = nenhum', () => {
  assert.deepEqual(L.numerosAlterados([1, 2, 3], { numerosFalha: ['2'], falhas: [{ numero: '2', erro: 'x' }] }), ['1', '3']);
  assert.deepEqual(L.numerosAlterados([1, 2], { numerosFalha: ['2'], falhas: [{ numero: '2', erro: 'Sessão expirada' }] }), []);
});

// ---------- a janela própria "OK / Não" ----------
test('janela própria (não é window.confirm): diálogo modal, texto por textContent, botões Não e OK, foco no OK', async () => {
  const t = carregar({ manual: true });
  const fim = t.perguntar('123');
  await turnos();
  assert.equal(t.nativas.length, 0);
  const [fundo] = t.janelas, caixa = fundo.children[0];
  assert.equal(fundo.className, 'dp-fundo');
  assert.equal(caixa.className, 'dp-caixa pg-caixa');
  assert.equal(caixa.attrs.role, 'dialog');
  assert.equal(caixa.attrs['aria-modal'], 'true');
  assert.equal(caixa.attrs['aria-labelledby'], 'pg-texto');
  assert.equal(caixa.children[0].textContent, '🏷️ Pedido 123 marcado como Pronto. Imprimir as etiquetas agora?');
  const botoes = caixa.children[1].children;
  assert.deepEqual(botoes.map(b => [b.textContent, b.className, b.type]), [['Não', 'dp-btn', 'button'], ['OK', 'dp-btn dp-btn-ok', 'button']]);
  assert.equal(t.document.activeElement, t.botao(fundo, 'OK'));
  assert.deepEqual(t.abertas, [], 'nada abre antes da resposta');
  t.botao(fundo, 'Não').listeners.click[0]({});
  await fim;
  assert.equal(fundo.removido, true);
  assert.deepEqual(t.ouvintes, [], 'ouvinte de teclado removido');
  assert.ok(!/innerHTML/.test(ler('js/etiqueta_zebra.js')));
});

test('a promessa só termina depois da resposta (a tela chamadora espera)', async () => {
  const t = carregar({ manual: true });
  let terminou = false;
  const fim = t.perguntar('1').then(() => { terminou = true; });
  await turnos();
  assert.equal(terminou, false);
  t.tecla('Escape');
  await fim;
  assert.equal(terminou, true);
});

test('Esc = Não (e não chega à tela de baixo); o foco volta para onde estava', async () => {
  const t = carregar({ manual: true });
  const antes = t.document.createElement('button'); antes.focus();
  const fim = t.perguntar('1');
  await turnos();
  const ev = t.tecla('Escape');
  await fim;
  assert.ok(ev.impedido && ev.parado);
  assert.deepEqual(t.abertas, []);
  assert.equal(t.document.activeElement, antes);
  assert.equal(t.ouvintes.length, 0);
});

test('Enter fica com o botão focado (clique nativo); Enter repetido (tecla presa) não responde; atalhos da tela não recebem as teclas', async () => {
  const t = carregar({ manual: true });
  const fim = t.perguntar('1');
  await turnos();
  assert.equal(t.ouvintes[0].captura, true);
  const enter = t.tecla('Enter');
  assert.ok(!enter.impedido && enter.parado);
  assert.ok(t.tecla('Enter', { repeat: true }).impedido);
  t.tecla('Escape');
  await fim;
});

test('Tab circula só entre OK e Não; clique no fundo não responde nem tira o foco', async () => {
  const t = carregar({ manual: true });
  const fim = t.perguntar('1');
  await turnos();
  const [fundo] = t.janelas, ok = t.botao(fundo, 'OK'), nao = t.botao(fundo, 'Não');
  t.tecla('Tab'); assert.equal(t.document.activeElement, nao);
  t.tecla('Tab'); assert.equal(t.document.activeElement, ok);
  t.tecla('Tab', { shiftKey: true }); assert.equal(t.document.activeElement, nao);
  let impedido = false;
  fundo.listeners.mousedown[0]({ target: fundo, preventDefault() { impedido = true; } });
  assert.ok(impedido);
  assert.equal(fundo.removido, false);
  t.tecla('Escape');
  await fim;
});

test('duas perguntas quase juntas nunca ficam sobrepostas', async () => {
  const t = carregar({ manual: true });
  const um = t.perguntar('1'), dois = t.perguntar('2');
  await turnos();
  assert.equal(t.janelas.length, 1);
  t.tecla('Escape');
  await um;
  await turnos();
  assert.equal(t.janelas.length, 2);
  assert.equal(t.janelas[0].removido, true);
  assert.match(t.perguntas[1], /^🏷️ Pedido 2 /);
  t.tecla('Escape');
  await dois;
});

// ---------- menu do botão direito (inicio_menu.js: Início, calendário mês e dia) ----------
function menuInicio({ status = 200, confirmar = true } = {}) {
  const log = [];
  const window = { addEventListener() {}, EscolhaDataEntrega: { perguntar: async () => 'hoje' },
    EtiquetaZebra: { perguntarDepoisDePronto: async (n, cfg) => { log.push(['etiquetas', n, typeof cfg.pode, cfg.apiBase]); } } };
  vm.runInNewContext(ler('js/inicio_menu.js'), { window, document: { addEventListener() {} }, confirm: () => confirmar, alert: m => log.push(['alerta', m]),
    encodeURIComponent, fetch: async () => ({ ok: status < 400, status, json: async () => ({ error: 'falhou' }) }), localStorage: {}, location: {} });
  const m = window.InicioMenu.iniciar({ apiBase: 'https://api', loginUrl: 'login', token: () => 't', docDe: () => null, esc: s => s,
    pode: () => true, recarregar: async () => { log.push(['recarregar']); } });
  const mudar = nome => m.itensDoMenu({ numero: 7, cliente: 'X', situacao: 'Em Produção' }).find(i => i.rotulo === nome).fn();
  return { log, mudar };
}

test('menu: Pronto com sucesso recarrega e depois pergunta', async () => {
  const t = menuInicio();
  await t.mudar('Pronto');
  assert.deepEqual(t.log.map(x => x[0]), ['recarregar', 'etiquetas']);
  assert.deepEqual(t.log[1], ['etiquetas', 7, 'function', 'https://api']);
});

test('menu: falha, cancelamento ou outra situação não perguntam', async () => {
  for (const [opcoes, nome] of [[{ status: 500 }, 'Pronto'], [{ confirmar: false }, 'Pronto'], [{}, 'Entregue']]) {
    const t = menuInicio(opcoes);
    await t.mudar(nome);
    assert.ok(!t.log.some(x => x[0] === 'etiquetas'), nome + JSON.stringify(opcoes));
  }
});

// ---------- menu da lista de Pedidos (painel_inicial.html) ----------
function menuPainel({ falha = false, confirmar = true } = {}) {
  const h = ler('painel_inicial.html');
  const ini = h.indexOf('async function mudarSituacao(numero, nome)'), fim = h.indexOf('// Imprimir sem sair da tela', ini);
  const log = [];
  const ctx = { docDe: () => ({ cliente: 'X' }), confirm: () => confirmar, alert: m => log.push(['alerta', m]), encodeURIComponent,
    window: { EscolhaDataEntrega: { perguntar: async () => 'hoje' }, EtiquetaZebra: { perguntarDepoisDePronto: async n => { log.push(['etiquetas', n]); } } },
    api: async () => { if (falha) throw new Error('x'); }, carregar: async () => { log.push(['recarregar']); },
    API_BASE: 'https://api', LOGIN_URL: 'login', getToken: () => 't', Acesso: { pode: () => true } };
  vm.runInNewContext(h.slice(ini, fim) + '\nthis.mudarSituacao = mudarSituacao;', ctx);
  return { log, mudar: nome => ctx.mudarSituacao('9', nome) };
}

test('lista de Pedidos: Pronto com sucesso pergunta depois de recarregar; falha, cancelamento e outra situação não', async () => {
  const ok = menuPainel();
  await ok.mudar('Pronto');
  assert.deepEqual(ok.log, [['recarregar'], ['etiquetas', '9']]);
  for (const [o, nome] of [[{ falha: true }, 'Pronto'], [{ confirmar: false }, 'Pronto'], [{}, 'Retirado']]) {
    const t = menuPainel(o);
    await t.mudar(nome);
    assert.ok(!t.log.some(x => x[0] === 'etiquetas'), nome);
  }
});

// ---------- lote do calendário, etapas e entregas (ligações) ----------
test('lote do calendário, lote da lista, etapas e baixa com marcarPronto chamam a pergunta só depois do sucesso', () => {
  const cal = ler('js/calendario.js');
  assert.match(cal, /const r = await executarAcao\(/);
  assert.match(cal, /nome === 'Pronto'[^\n]*perguntarDepoisDePronto\(L\.numerosAlterados\(numeros, r\)/);
  assert.match(ler('painel_inicial.html'), /aoPronto: [^\n]*perguntarDepoisDePronto/);
  const etapas = ler('js/etapas_producao.js');
  assert.match(etapas, /ficouPronto = !!d\.situacaoMudou && d\.situacao === 'Pronto'/);
  assert.match(etapas, /if \(ficouPronto[^\n]*perguntarDepoisDePronto\(p\.numero/);
  const entregas = ler('js/entregas.js');
  assert.match(entregas, /marcarPronto: true \} \}\);\n\s+marcouPronto = true;/);
  assert.match(entregas, /if \(marcouPronto[^\n]*perguntarDepoisDePronto\(e\.numero/);
});

test('todas as páginas que marcam Pronto carregam etiqueta_zebra.js (?v= novo) e a CSP libera o serviço local', () => {
  for (const f of ['inicio.html', 'painel_inicial.html', 'calendario.html', 'calendario_dia.html', 'etapas_producao.html', 'entregas.html']) {
    const h = ler(f);
    assert.match(h, /etiqueta_zebra\.js\?v=202612061500/, f);
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(h)[1];
    assert.match(csp, /connect-src[^;]*http:\/\/127\.0\.0\.1:3917/, f);
    assert.doesNotMatch(csp, /upgrade-insecure-requests/, f);
  }
});
