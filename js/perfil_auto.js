// ==========================================================================
// Desenho do perfil EXTRAÍDO DA IMAGEM (topo da aba "Desenho 3D" de produtos.html). Vale também para os trilhos e puxadores
// (puxador Total: canal do vidro, como o perfil; Sobreposto/Embutido: clique no ponto de apoio no lugar do canal).
// Três passos: (1) imagem do corte (a do produto, um arquivo, arrastada ou colada); (2) digitar ALTURA e LARGURA da seção e
// "Extrair da imagem"; (3) conferir: clicar dentro do canal do vidro (se não for detectado sozinho), ver o desenho por cima da
// imagem e a prévia 3D, e "Aceitar e salvar" (o salvar do editor = PUT /perfil_secoes/:codigo) ou "Ajustar manualmente".
// A extração é feita NO NAVEGADOR pelos pixels (calculo/perfil_pixels.js): sem IA, a imagem não é enviada a lugar nenhum.
// Sem innerHTML com dado vindo da API; cores do canvas vêm do tema. As funções puras são testadas no Node.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.PerfilAuto = lib;
})(typeof self !== 'undefined' ? self : this, function (raiz) {
  'use strict';

  let PP = raiz.PerfilPixels || null;
  if (!PP && typeof require === 'function') { try { PP = require('../calculo/perfil_pixels.js'); } catch (_) { PP = null; } }

  let S = raiz.PerfilSecoes || null;
  if (!S && typeof require === 'function') { try { S = require('../calculo/perfil_secoes.js'); } catch (_) { S = null; } }

  const MAX_BYTES = 3 * 1024 * 1024;
  const TIPOS = ['image/png', 'image/jpeg'];
  const LADO_MAX_LEITURA = 3000;   // imagem maior é lida reduzida (a calibração é convertida de volta)

  // ----------------------------------------------------------------------------------------------------------------
  // funções puras
  // ----------------------------------------------------------------------------------------------------------------
  const fmtMm = v => (typeof v === 'number' && Number.isFinite(v) ? String(Math.round(v * 100) / 100).replace('.', ',') : '—');

  function validarArquivo(arq) {
    if (!arq) return 'Escolha um arquivo.';
    if (!TIPOS.includes(arq.type)) return 'Escolha uma imagem PNG ou JPEG.';
    if (arq.size > MAX_BYTES) return 'A imagem passa de 3 MB. Reduza o tamanho e tente de novo.';
    if (arq.size <= 0) return 'O arquivo está vazio.';
    return '';
  }
  // linhas da tabela "medidas do desenho" (altura sempre antes da largura)
  function linhasMedidas(s) {
    if (!s) return [];
    const l = [['Altura', `${fmtMm(s.altura)} mm`], ['Largura', `${fmtMm(s.largura)} mm`]];
    if (s.apoio) l.push(['Ponto de apoio (x; y)', `${fmtMm(s.apoio[0])}; ${fmtMm(s.apoio[1])} mm`]);
    if (s.canalVidro) l.push(['Canal do vidro (largura)', `${fmtMm(s.canalVidro.x1 - s.canalVidro.x0)} mm`], ['Fundo do canal (a partir de baixo)', `${fmtMm(s.canalVidro.y0)} mm`]);
    l.push(['Parede (estimada)', `${fmtMm(s.parede)} mm`], ['Vazados', String((s.vazados || []).length)]);
    return l;
  }
  // o que cada controle deve fazer agora
  function estadoControles(e) {
    const editor = !!e.podeEditar, livre = editor && !e.ocupado;
    return {
      extrair: livre && !!e.temImagem,
      escolher: livre,
      conferir: !!e.temDesenho,
      aceitar: livre && !!e.temProposta,
      ajustar: livre && (!!e.temProposta || !!e.temRascunho),
      junta: editor && !!e.temProposta,
    };
  }
  // resultado da extração -> o que dizer: { situacao (passo 3), erro (caixa vermelha) }
  // especie: 'perfil' (padrão) | 'trilho' (ou true) | 'pux-total' | 'pux-apoio'
  function textoResultado(r, especie) {
    if (!r) return { situacao: '', erro: '' };
    if (r.ok) {
      const canal = especie === true || especie === 'trilho' ? 'Desenho extraído.' : especie === 'pux-apoio' ? 'Ponto de apoio marcado. Para refazer, clique de novo no desenho.' : r.canalAuto ? 'Canal do vidro detectado sozinho. Se estiver errado, clique dentro do canal certo.' : 'Canal do vidro marcado. Para refazer, clique de novo dentro do canal.';
      return { situacao: canal + ' Nada foi salvo ainda.', erro: '' };
    }
    if (r.etapa === 'canal' || r.etapa === 'apoio') return { situacao: r.erros[0], erro: '' };
    if (r.componente !== undefined) return { situacao: 'Nada foi proposto. Se o desenho marcado não é o perfil, clique no perfil na imagem.', erro: r.erros.join(' ') };
    return { situacao: '', erro: r.erros.join(' ') };
  }
  // calibração calculada sobre a imagem lida reduzida -> pixels da imagem original
  function calibracaoOriginal(cal, f) {
    return cal ? { mmPorPx: cal.mmPorPx * f, origem: { px: cal.origem.px / f, py: cal.origem.py / f } } : null;
  }

  // ----------------------------------------------------------------------------------------------------------------
  // tela
  // ----------------------------------------------------------------------------------------------------------------
  let ctx = null, ed = null;
  let el = {};
  let produto = null;
  let imagem = null;            // { blob, tipo, url, pixels: {data,width,height,fator}|null }
  let resultado = null;         // última extração
  let analise = null;           // análise da imagem com o limiar atual
  let escolha = { componente: null, ponto: null, clique: null };   // perfil escolhido por clique e ponto do canal
  let ocupado = false, juntaEscolhida = null, assinatura = null, codigoImagem = null, tokenImg = 0;

  const $ = id => document.getElementById(id);
  function h(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const k of Object.keys(attrs || {})) {
      const v = attrs[k];
      if (v === false || v === null || v === undefined) continue;
      if (k === 'texto') e.textContent = v; else if (k === 'classe') e.className = v; else e.setAttribute(k, v === true ? '' : v);
    }
    for (const f of filhos) if (f) e.appendChild(typeof f === 'string' ? document.createTextNode(f) : f);
    return e;
  }
  const podeEditar = () => !!(ctx && ctx.pode('perfis.desenho'));
  // o que se desenha para o produto aberto, pelo Tipo de puxador SALVO: 'perfil' | 'trilho' | 'pux-total' | 'pux-apoio' | 'pux-sem-tipo'
  const especie = () => (produto && S ? S.especieDoDesenho(produto.classe, produto.tipoPuxadorSalvo) : null) || 'perfil';
  const ehTrilho = () => especie() === 'trilho';
  const noApoio = () => especie() === 'pux-apoio';

  function atualizarControles() {
    if (!el.extrair) return;
    const s = estadoControles({ podeEditar: podeEditar(), ocupado, temImagem: !!imagem, temDesenho: !!(resultado && resultado.sobreposicao), temProposta: !!(resultado && resultado.ok), temRascunho: !!(resultado && resultado.rascunho) });
    el.extrair.disabled = !s.extrair;
    el.extrair.textContent = ocupado ? 'Extraindo…' : 'Extrair da imagem';
    el.usarProduto.disabled = !s.escolher || !(produto && produto.salvo && produto.temImagem);
    el.enviar.disabled = el.colar.disabled = !s.escolher;
    el.passo3.hidden = !s.conferir;
    el.aceitar.disabled = !s.aceitar;
    el.ajustar.disabled = !s.ajustar;
    el.junta45.disabled = el.juntaReta.disabled = !s.junta;
  }

  function soltarImagem() {
    if (imagem && imagem.url) URL.revokeObjectURL(imagem.url);
    imagem = null;
    el.mini.hidden = true; el.mini.removeAttribute('src'); el.miniVazio.hidden = false;
  }
  function limparResultado() {
    resultado = null; analise = null;
    escolha = { componente: null, ponto: null, clique: null };
    erro('');
    atualizarControles();
  }
  function mostrarImagem(blob, tipo) {
    if (imagem && imagem.url) URL.revokeObjectURL(imagem.url);
    const url = URL.createObjectURL(blob);
    imagem = { blob, tipo, url, pixels: null };
    el.mini.onerror = () => { if (imagem && imagem.url === url) { soltarImagem(); limparResultado(); erro('Não foi possível exibir esta imagem (use PNG ou JPEG).'); } };
    el.mini.src = url; el.mini.hidden = false; el.miniVazio.hidden = true;
    el.limiar.value = '0';
    limparResultado();
  }
  function erro(texto) {
    el.erro.textContent = texto || '';
    el.erro.hidden = !texto;
  }

  async function carregarImagemDoProduto(silencioso) {
    if (!produto || !produto.salvo || !produto.temImagem || !podeEditar()) return false;
    const tk = ++tokenImg;
    try {
      const blob = await ctx.api('/produtos/imagem/' + encodeURIComponent(produto.codigo), {}, true);
      if (tk !== tokenImg) return false;
      codigoImagem = produto.codigo;
      mostrarImagem(blob, blob.type || 'image/jpeg');
      return true;
    } catch (e) { if (!silencioso) ctx.toast('Não foi possível carregar a imagem do produto: ' + e.message, 'erro'); return false; }
  }
  function usarArquivo(arq) {
    const msg = validarArquivo(arq);
    if (msg) { ctx.toast(msg, 'erro'); return; }
    tokenImg++;
    mostrarImagem(arq, arq.type);
  }

  // colar com o mouse (botão ou quadro da miniatura); o Ctrl + V continua pelo evento 'paste'
  async function colar() {
    if (!ctx || !produto || !podeEditar() || ocupado) return;
    const area = ctx.areaDeTransferencia || (raiz.navigator && raiz.navigator.clipboard);
    let arq = null;
    try {
      for (const item of await area.read()) {
        const tipo = item.types.find(t => TIPOS.includes(t));
        if (tipo) { arq = await item.getType(tipo); break; }
      }
    } catch (_) { ctx.toast('O navegador não liberou a área de transferência. Aperte Ctrl + V, ou permita o acesso no ícone ao lado do endereço do site.', 'erro'); return; }
    if (!arq) { ctx.toast('Não há imagem na área de transferência. Copie o desenho (ou recorte a tela com Win + Shift + S) e tente de novo.', 'erro'); return; }
    usarArquivo(arq);
  }

  // ---------- extração ----------
  const imagemPronta = () => new Promise((ok, falhou) => {
    if (el.mini.complete && el.mini.naturalWidth) { ok(); return; }
    el.mini.addEventListener('load', () => ok(), { once: true });
    el.mini.addEventListener('error', () => falhou(new Error('imagem inválida')), { once: true });
  });
  function lerPixelsDaImagem(im) {
    const f = Math.min(1, LADO_MAX_LEITURA / Math.max(im.naturalWidth, im.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(im.naturalWidth * f)); cv.height = Math.max(1, Math.round(im.naturalHeight * f));
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(im, 0, 0, cv.width, cv.height);
    const d = c.getImageData(0, 0, cv.width, cv.height);
    return { data: d.data, width: d.width, height: d.height, fator: f };
  }
  // há no editor algo que a extração não pôs lá? Então pergunta antes de substituir.
  async function podeSubstituir() {
    if (!ed.temAlteracao() || (assinatura !== null && ed.assinatura() === assinatura)) return true;
    return ctx.confirmar('Substituir o desenho em edição?', 'Há alterações não salvas no desenho. O desenho extraído da imagem vai substituí-las.');
  }
  async function carregarNoEditor(secao, calibracao) {
    await ed.carregarProposta(secao, { blob: imagem.blob, calibracao: calibracaoOriginal(calibracao, imagem.pixels.fator || 1) });
    if (juntaEscolhida && especie() === 'perfil') ed.definirJunta(juntaEscolhida);
    assinatura = ed.assinatura();
  }
  // roda a extração com as escolhas dadas; só troca o que está na tela se a pessoa aceitar substituir o que editou
  async function rodar(nova, refazerAnalise) {
    if (ocupado || !imagem || !produto || !podeEditar() || especie() === 'pux-sem-tipo') return;
    const origem = imagem;
    ocupado = true; atualizarControles();
    try {
      await imagemPronta();
      await new Promise(r => setTimeout(r, 0));   // deixa o botão mostrar "Extraindo…"
      if (imagem !== origem) return;
      if (!origem.pixels) origem.pixels = (ctx.lerPixels || lerPixelsDaImagem)(el.mini);
      const an = refazerAnalise || !analise ? PP.analisar(origem.pixels, { ajusteLimiar: Number(el.limiar.value) || 0 }) : analise;
      let componente = nova.componente;
      if (refazerAnalise) { const c = an.ok && nova.ponto ? PP.componenteNoPonto(an, nova.ponto) : null; componente = c ? c.id : null; }   // os números dos desenhos mudam a cada análise
      const r = PP.extrair(an, {
        alturaMm: el.altura.value, larguraMm: el.largura.value, codigo: Number(produto.codigo), modelo: produto.modelo,
        ...(ehTrilho() ? { tipo: 'trilho' } : {}),
        ...(especie().startsWith('pux-') ? { tipo: 'puxador', encaixe: noApoio() ? 'apoio' : 'canal' } : {}),
        componente, ...(noApoio() ? { cliqueApoio: nova.clique } : { cliqueCanal: nova.clique })
      });
      if (r.ok && !(await podeSubstituir())) return;
      if (imagem !== origem) return;
      analise = an.ok ? an : null; resultado = r;
      escolha = { componente: r.componente === undefined ? null : r.componente, ponto: nova.ponto, clique: nova.clique };
      if (r.ok) await carregarNoEditor(r.secao, r.calibracao);
    } catch (e) {
      if (imagem === origem) { resultado = null; analise = null; }
      ocupado = false; render();
      erro('Não foi possível ler esta imagem: ' + ((e && e.message) || 'erro desconhecido'));
      return;
    } finally { ocupado = false; atualizarControles(); }
    render();
  }
  const extrair = () => rodar({ ...escolha }, true);

  async function cliqueNaImagem(ev) {
    if (!resultado || resultado.componente === undefined || !analise || ocupado || !podeEditar()) return;
    const r = el.canvas.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return;
    const ponto = [(ev.clientX - r.left) / r.width * resultado.imagem.largura, (ev.clientY - r.top) / r.height * resultado.imagem.altura];
    const c = PP.classificarClique(analise, resultado.componente, ponto);
    if (!c) return;
    if (c.tipo === 'perfil') await rodar({ componente: c.id, ponto, clique: null }, false);
    else if (!ehTrilho()) await rodar({ componente: resultado.componente, ponto: escolha.ponto, clique: ponto }, false);
  }

  // ---------- conferência ----------
  function paleta() {
    const cs = getComputedStyle(document.documentElement);
    const v = n => cs.getPropertyValue(n).trim() || 'white';
    return { contorno: v('--primary-color'), vazado: v('--info-color'), ok: v('--success-color'), aviso: v('--warning-color') };
  }
  function desenharSobreposicao() {
    if (!resultado || !resultado.sobreposicao || !imagem || !el.mini.naturalWidth) return;
    const W = resultado.imagem.largura, H = resultado.imagem.altura;
    const cw = Math.min(1400, Math.max(600, W));
    const f = cw / W;
    const cv = el.canvas; cv.width = Math.round(cw); cv.height = Math.round(H * f);
    const c = cv.getContext('2d'), P = paleta();
    c.fillStyle = 'white'; c.fillRect(0, 0, cv.width, cv.height);   // imagem transparente precisa de fundo claro
    c.drawImage(el.mini, 0, 0, cv.width, cv.height);
    const lw = Math.max(2, cw / 450);
    const poli = (pts, cor, tracejado) => {
      if (!pts || !pts.length) return;
      c.save(); if (tracejado) c.setLineDash([lw * 3, lw * 2]);
      c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0] * f, p[1] * f) : c.moveTo(p[0] * f, p[1] * f))); c.closePath();
      if (!tracejado) { c.globalAlpha = 0.18; c.fillStyle = cor; c.fill(); c.globalAlpha = 1; }
      c.strokeStyle = cor; c.lineWidth = lw; c.stroke();
      if (!tracejado) pts.forEach(p => { c.beginPath(); c.arc(p[0] * f, p[1] * f, lw * 1.4, 0, Math.PI * 2); c.fillStyle = cor; c.fill(); });
      c.restore();
    };
    const s = resultado.sobreposicao;
    if (!resultado.ok) poli(s.caixa, P.aviso, true);
    poli(s.contorno, P.contorno);
    (s.vazados || []).forEach(v => poli(v, P.vazado));
    if (s.canal) poli([[s.canal.x0, s.canal.y0], [s.canal.x1, s.canal.y0], [s.canal.x1, s.canal.y1], [s.canal.x0, s.canal.y1]], P.ok, true);
    if (s.apoio) { c.beginPath(); c.arc(s.apoio[0] * f, s.apoio[1] * f, lw * 2.5, 0, Math.PI * 2); c.fillStyle = P.ok; c.fill(); c.beginPath(); c.arc(s.apoio[0] * f, s.apoio[1] * f, lw * 5, 0, Math.PI * 2); c.strokeStyle = P.ok; c.lineWidth = lw; c.stroke(); }
    if (!resultado.ok && escolha.clique) { c.beginPath(); c.arc(escolha.clique[0] * f, escolha.clique[1] * f, lw * 2.5, 0, Math.PI * 2); c.strokeStyle = P.aviso; c.lineWidth = lw; c.stroke(); }
  }
  function render() {
    const t = textoResultado(resultado, especie());
    erro(t.erro);
    el.situacao.textContent = t.situacao;
    el.situacao.className = 'pa-situacao ' + (resultado && resultado.ok ? 'ok' : 'pendente');
    const corpo = el.medidas.querySelector('tbody'); corpo.textContent = '';
    const linhas = resultado && resultado.ok ? linhasMedidas(resultado.secao) : [];
    linhas.forEach(([a, b]) => corpo.appendChild(h('tr', null, h('td', { texto: a }), h('td', { classe: 'num', texto: b }))));
    el.medidasBox.hidden = !linhas.length;
    el.avisos.textContent = '';
    const avisos = (resultado && resultado.avisos) || [];
    avisos.forEach(a => el.avisos.appendChild(h('li', { texto: a })));
    el.avisosBox.hidden = !avisos.length;
    renderJunta();
    atualizarControles();
    desenharSobreposicao();
  }
  function renderJunta() {
    el.junta45.classList.toggle('ativo', juntaEscolhida === 'meia_esquadria');
    el.juntaReta.classList.toggle('ativo', juntaEscolhida === 'reta');
    el.juntaBox.classList.toggle('definida', !!juntaEscolhida);
    el.juntaDica.textContent = juntaEscolhida ? 'Junta definida. Você pode mudar enquanto não salvar.' : 'O corte da seção não mostra como as peças se encontram nos cantos: confirme. Enquanto não escolher, vale corte reto.';
  }
  function escolherJunta(j) {
    if (!ed || !resultado || !resultado.ok) return;
    const intacto = ed.assinatura() === assinatura;
    if (!ed.definirJunta(j)) return;
    juntaEscolhida = j;
    if (intacto) assinatura = ed.assinatura();
    renderJunta();
  }

  async function aceitar() {
    if (!resultado || !resultado.ok || ocupado) return;
    if (especie() === 'perfil' && !juntaEscolhida && !(await ctx.confirmar('Salvar com a junta sem confirmar?', 'A imagem não diz se o corte é a 45° ou reto: o desenho vai com junta reta. Se não tiver certeza, volte e escolha. Salvar assim mesmo?'))) return;
    el.aceitar.disabled = true;
    const ok = await ed.salvar();
    if (ok) { assinatura = null; limparResultado(); ctx.toast('Desenho aceito e salvo.', 'ok'); }
    else atualizarControles();
  }
  async function ajustar() {
    if (!resultado || ocupado || !podeEditar()) return;
    if (!resultado.ok) { // sem o canal (ou sem o ponto de apoio): leva o contorno e os vazados para o traçador, onde o canal pode ser marcado à mão
      if (!resultado.rascunho || !(await podeSubstituir())) return;
      await carregarNoEditor(resultado.rascunho, resultado.calibracao);
    }
    ed.abrirManual();
  }

  // ---------- eventos ----------
  const IDS = {
    raiz: 'pa-raiz', mini: 'pa-mini', miniVazio: 'pa-mini-vazio', usarProduto: 'pa-usar-produto', enviar: 'pa-enviar', colar: 'pa-colar', miniatura: 'pa-miniatura', arq: 'pa-arq', solta: 'pa-solta',
    altura: 'pa-altura', largura: 'pa-largura', extrair: 'pa-extrair', limiar: 'pa-limiar', erro: 'pa-erro', passo3: 'pa-passo3', canvas: 'pa-canvas', situacao: 'pa-situacao',
    medidasBox: 'pa-medidas-box', medidas: 'pa-medidas', avisosBox: 'pa-avisos-box', avisos: 'pa-avisos', juntaBox: 'pa-junta-box', juntaDica: 'pa-junta-dica', junta45: 'pa-junta-45', juntaReta: 'pa-junta-reta',
    aceitar: 'pa-aceitar', ajustar: 'pa-ajustar'
  };
  function ligarEventos() {
    el.usarProduto.addEventListener('click', () => carregarImagemDoProduto(false));
    el.enviar.addEventListener('click', () => el.arq.click());
    el.colar.addEventListener('click', colar);
    el.miniatura.addEventListener('click', colar);
    el.miniatura.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return colar(); } });
    el.arq.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) usarArquivo(f); });
    el.solta.addEventListener('click', () => { if (!el.enviar.disabled) el.arq.click(); });
    el.solta.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !el.enviar.disabled) { e.preventDefault(); el.arq.click(); } });
    ['dragenter', 'dragover'].forEach(n => el.solta.addEventListener(n, e => { e.preventDefault(); el.solta.classList.add('sobre'); }));
    ['dragleave', 'drop'].forEach(n => el.solta.addEventListener(n, e => { e.preventDefault(); el.solta.classList.remove('sobre'); }));
    el.solta.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f && !el.enviar.disabled) usarArquivo(f); });
    if (document.addEventListener) document.addEventListener('paste', e => {
      if (!podeAba() || !podeEditar() || ocupado || !e.clipboardData) return;
      const item = Array.from(e.clipboardData.items || []).find(i => i.kind === 'file' && TIPOS.includes(i.type));
      const f = item && item.getAsFile();
      if (f) { e.preventDefault(); usarArquivo(f); }
    });
    el.extrair.addEventListener('click', extrair);
    // medidas novas: a proposta anterior deixa de valer (o perfil e o ponto do canal escolhidos continuam)
    [el.altura, el.largura].forEach(i => {
      i.addEventListener('input', () => { if (resultado) { resultado = null; erro(''); atualizarControles(); } });
      i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!el.extrair.disabled) return extrair(); } });
    });
    el.limiar.addEventListener('change', () => { if (imagem && el.altura.value && el.largura.value) return extrair(); });   // vale também depois de uma falha
    el.canvas.addEventListener('click', cliqueNaImagem);
    el.aceitar.addEventListener('click', aceitar);
    el.ajustar.addEventListener('click', ajustar);
    el.junta45.addEventListener('click', () => escolherJunta('meia_esquadria'));
    el.juntaReta.addEventListener('click', () => escolherJunta('reta'));
    // ao abrir a aba: carrega a imagem do produto (uma vez por produto)
    document.querySelectorAll('.aba').forEach(a => a.addEventListener('click', () => { if (a.dataset.aba === 'desenho3d') aoAtivarAba(); }));
  }
  async function aoAtivarAba() {
    if (!ctx || !produto || !podeEditar()) return;
    if (!imagem && codigoImagem !== produto.codigo) await carregarImagemDoProduto(true);
    atualizarControles();
  }

  function produtoMudou(info) {
    if (!ctx) return;
    const outro = !produto || produto.codigo !== info.codigo || info.recarregar;
    produto = info;
    if (outro) {
      tokenImg++; codigoImagem = null; juntaEscolhida = null; assinatura = null;
      el.altura.value = ''; el.largura.value = '';
      soltarImagem(); limparResultado();
    }
    atualizarControles();
    if (outro && info.salvo && ['Perfil', 'Trilhos', 'Puxador'].includes(info.classeSalva) && podeAba()) aoAtivarAba();
  }
  const podeAba = () => { const a = document.querySelector('.aba.ativa'); return !!a && a.dataset.aba === 'desenho3d'; };

  function iniciar(contexto) {
    if (ctx || !PP) return;
    ctx = contexto; ed = contexto.editor;
    for (const k of Object.keys(IDS)) {
      el[k] = $(IDS[k]);
      if (!el[k]) { console.error('PerfilAuto: elemento ausente no HTML:', IDS[k]); ctx = null; return; }
    }
    ligarEventos();
    atualizarControles();
  }

  return { iniciar, produtoMudou, validarArquivo, linhasMedidas, estadoControles, textoResultado, calibracaoOriginal, MAX_BYTES, TIPOS };
});
