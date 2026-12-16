// ==========================================================================
// funcionarios.html — cadastro de funcionários (tabela do VB funcionarios).
// Rotas: GET /funcionarios, GET /funcionarios/cargos, GET /funcionarios/:codigo, POST /funcionarios/salvar, PUT /funcionarios/insalubridade.
// Salário e encargos só aparecem (e só são enviados) para quem tem `valores.ver`; o servidor também confere.
// A senha do VB nunca vem para a web. Dado vindo da API só entra na tela por esc() ou value/textContent.
// ==========================================================================
(function (raiz, fabrica) {
  const lib = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else raiz.Funcionarios = lib;
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => lib.iniciar(raiz));
})(typeof self !== 'undefined' ? self : this, function (raiz) {
  'use strict';
  const C = typeof module === 'object' && module.exports ? require('./entregas_comum.js') : raiz.EntregasComum;
  const SIT = typeof module === 'object' && module.exports ? require('./situacoes.js') : raiz.Situacoes;
  const { esc, txt, dataValida, dataBR, consultarCep } = C;

  const SITUACOES = ['Ativo', 'Inativo', 'Demitido'];
  const CAMPOS = ['nome', 'situacao', 'cargo', 'cpf', 'identidade', 'telefone', 'admissao', 'demissao', 'cep', 'endereco', 'bairro', 'cidade', 'uf'];
  // chave da API -> rótulo (mesmos campos de DINHEIRO_FUNCIONARIO em calculo/cadastros.js)
  const DINHEIRO = [['salarioBase', 'Salário base'], ['fgts', 'FGTS'], ['ferias', 'Férias (1/12)'], ['feriasFgts', 'FGTS das férias'], ['decimo', '13º (1/12)'],
    ['decimoFgts', 'FGTS do 13º'], ['almoco', 'Almoço'], ['transporte', 'Transporte'], ['planoSaude', 'Plano de saúde'], ['segVida', 'Seguro de vida'], ['outros', 'Outros'], ['insalubridadeValor', 'Insalubridade']];

  // calculados na tela e recalculados pelo servidor (calculo/cadastros.js: calcularEncargos); desabilitados e obrigatórios
  const CALCULADOS = ['fgts', 'ferias', 'feriasFgts', 'decimo', 'decimoFgts', 'insalubridadeValor'];
  const arred = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const numero = v => { const n = Number(String(v ?? '').trim().replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
  // insalubridade = valor único que vem do servidor (tabela dados_gerais); sem ele = null (pendente)
  const valorValido = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
  function calcularEncargos(salarioBase, recebeInsalubridade, valorInsalubridade) {
    const sb = numero(salarioBase);
    const ferias = arred(sb / 12 * 4 / 3), decimo = arred(sb / 12);
    return { fgts: arred(sb * 0.08), ferias, feriasFgts: arred(ferias * 0.08), decimo, decimoFgts: arred(decimo * 0.08), insalubridadeValor: !recebeInsalubridade ? 0 : valorValido(valorInsalubridade) ? arred(valorInsalubridade) : null };
  }

  // sinalizador 0/1 do VB: aceita true/false, número e texto ('0', '0.0', '1'); qualquer coisa que não seja positiva é "não"
  const sinalizado = v => v === true || Number(v) > 0;

  // custo total mensal = soma de todos os campos de dinheiro (espelha custoTotalMensal de calculo/cadastros.js); só leitura
  function custoTotalMensal(v) {
    return DINHEIRO.reduce((t, [k]) => t + Math.round(numero(v[k]) * 100), 0) / 100;
  }
  const brl = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  // espelha as regras do servidor (o servidor continua decidindo)
  function validarForm(f, { comValores = false } = {}) {
    const erros = [];
    if (!txt(f.nome)) erros.push('Informe o nome.');
    if (!SITUACOES.includes(txt(f.situacao))) erros.push('Escolha a situação.');
    if (!txt(f.cargo)) erros.push('Informe o cargo.');
    if (!dataValida(txt(f.admissao))) erros.push('Informe a data de admissão.');
    if (txt(f.situacao) === 'Demitido' && !dataValida(txt(f.demissao))) erros.push('Informe a data de demissão.');
    if (txt(f.demissao) && !dataValida(txt(f.demissao))) erros.push('Data de demissão inválida.');
    if (txt(f.uf) && !/^[A-Za-z]{2}$/.test(txt(f.uf))) erros.push('UF deve ter 2 letras.');
    if (comValores) {
      for (const [k, rotulo] of DINHEIRO) {
        if (CALCULADOS.includes(k)) continue;
        const v = txt(f[k]);
        if (v !== '' && !(Number.isFinite(Number(v)) && Number(v) >= 0)) erros.push(`${rotulo}: informe um número maior ou igual a zero.`);
      }
    }
    return erros;
  }
  function corpoSalvar(f, codigo, { comValores = false, valorInsalubridade = null } = {}) {
    const b = {};
    for (const c of CAMPOS) b[c] = txt(f[c]);
    b.insalubridade = sinalizado(f.insalubridade);
    if (comValores) {
      for (const [k] of DINHEIRO) b[k] = txt(f[k]);
      Object.assign(b, calcularEncargos(f.salarioBase, sinalizado(f.insalubridade), valorInsalubridade)); // o servidor recalcula; isto só espelha o que a tela mostra
    }
    if (codigo) b.codigo = codigo;
    return b;
  }
  const seloSituacao = s => SIT.selo('cadastro', s || 'Ativo');

  // ============ TELA (só no navegador) ============
  function iniciar(win) {
    const doc = win.document;
    const $ = id => doc.getElementById(id);
    const estado = { lista: [], situacao: 'Ativo', busca: '', atual: null, valorInsalubridade: null, custoParcial: false, ocupado: false, temporizador: null };
    const { chamar } = C.criarApi(win);
    const toast = C.criarToast(doc, win);
    const pode = p => !!(win.Acesso && win.Acesso.pode(p));
    const comValores = () => pode('valores.ver');
    const documentos = win.FuncionarioDocumentos.iniciar(win, chamar, pode);
    let selecao = 0;

    async function carregar() {
      const q = new win.URLSearchParams();
      if (estado.situacao) q.set('situacao', estado.situacao);
      if (estado.busca) q.set('busca', estado.busca);
      try {
        const d = await chamar('/funcionarios' + (q.toString() ? '?' + q : ''));
        estado.lista = Array.isArray(d.funcionarios) ? d.funcionarios : [];
        estado.custoTotal = typeof d.custoTotal === 'number' ? d.custoTotal : null;
        if ('valorInsalubridade' in d) mostrarInsalubridade(d.valorInsalubridade);
        estado.custoParcial = !!d.custoParcial;
      } catch (err) { toast(err.message, 'erro'); estado.lista = []; estado.custoTotal = null; }
      desenharLista();
    }
    function desenharLista() {
      const alvo = $('lista');
      $('qtd').textContent = estado.lista.length ? `${estado.lista.length} funcionário(s)` : '';
      const cl = $('custo-lista'); // custo total mensal dos listados: o servidor só manda com valores.ver
      cl.textContent = estado.lista.length && typeof estado.custoTotal === 'number' ? 'Custo total: ' + brl(estado.custoTotal) + (estado.custoParcial ? ' (parcial: insalubridade sem valor)' : '') : '';
      cl.hidden = !cl.textContent;
      if (!estado.lista.length) { alvo.innerHTML = '<p class="vazio">Nenhum funcionário encontrado.</p>'; return; }
      alvo.innerHTML = '<table><thead><tr><th>Nome</th><th>Cargo</th><th>Telefone</th><th>Admissão</th><th>Situação</th></tr></thead><tbody>' +
        estado.lista.map(f => `<tr data-id="${esc(f.codigo)}"${estado.atual && estado.atual.codigo === f.codigo ? ' class="selecionado"' : ''}>` +
          `<td><b>${esc(f.nome)}</b></td><td>${esc(f.cargo)}</td><td>${esc(f.telefone)}</td><td>${esc(dataBR(f.admissao))}</td><td>${seloSituacao(f.situacao)}</td></tr>`).join('') + '</tbody></table>';
    }

    // valor único da insalubridade (quadro acima da lista)
    function mostrarInsalubridade(valor) {
      estado.valorInsalubridade = typeof valor === 'number' ? valor : null;
      const el = $('valor-insalubridade');
      if (el && !estado.editandoInsalubridade) el.value = estado.valorInsalubridade === null ? '' : estado.valorInsalubridade.toFixed(2);
    }
    async function salvarInsalubridade(ev) {
      ev.preventDefault();
      const botao = $('btn-insalubridade'), valor = Number($('valor-insalubridade').value);
      if (!valorValido(valor)) { toast('Informe o valor da insalubridade (maior que zero).', 'erro'); return; }
      botao.disabled = true;
      try {
        const r = await chamar('/funcionarios/insalubridade', { metodo: 'PUT', corpo: { valor } });
        estado.editandoInsalubridade = false;
        mostrarInsalubridade(r.valorInsalubridade);
        if (!$('form').hidden) recalcular();
        toast('Valor da insalubridade salvo.', 'ok');
        await carregar();
      } catch (err) { toast(err.message, 'erro'); }
      finally { botao.disabled = false; }
    }

    // ---------- formulário ----------
    const ID = c => 'f-' + c;
    const todosOsCampos = () => [...CAMPOS, ...DINHEIRO.map(([k]) => k)];
    function travarForm() {
      const ok = pode('funcionarios.editar');
      doc.querySelectorAll('#form input, #form select').forEach(el => { el.disabled = !ok || el.hasAttribute('data-calc'); });
      $('btn-cep').disabled = !ok;
      $('btn-salvar').hidden = !ok;
    }
    function recalcular() {
      const marcado = $(ID('insalubridade')).checked;
      const c = calcularEncargos($(ID('salarioBase')).value, marcado, estado.valorInsalubridade);
      for (const k of CALCULADOS) { const el = $(ID(k)); if (el) el.value = c[k] === null ? '' : c[k].toFixed(2); }
      const pendente = c.insalubridadeValor === null; // recebe insalubridade e não há valor definido: pendência visível, nunca 0
      $('aviso-insalubridade').hidden = !pendente;
      const v = {};
      for (const [k] of DINHEIRO) { const el = $(ID(k)); if (el) v[k] = el.value; }
      $('custo-total').textContent = 'Custo total: ' + brl(custoTotalMensal(v)) + (pendente ? ' (parcial)' : '');
    }
    function ajustarDemissao() { $('w-demissao').hidden = $(ID('situacao')).value !== 'Demitido'; }
    function mostrarForm(f) {
      estado.atual = f;
      $('vazio-painel').hidden = true; $('form').hidden = false;
      $('titulo-form').textContent = f ? f.nome : 'Novo funcionário';
      for (const c of todosOsCampos()) {
        const el = $(ID(c));
        if (!el) continue;
        el.value = f ? (f[c] ?? '') : (c === 'situacao' ? 'Ativo' : '');
      }
      $(ID('insalubridade')).checked = !!f && sinalizado(f.insalubridade);
      recalcular();
      $('erro-form').textContent = '';
      ajustarDemissao();
      travarForm();
      documentos.selecionar(f?.codigo);
      desenharLista();
    }
    async function abrir(codigo) {
      const pedido = ++selecao;
      documentos.selecionar(null);
      $('form').hidden = true;
      $('vazio-painel').hidden = false;
      try { const d = await chamar('/funcionarios/' + encodeURIComponent(codigo));
        if (pedido !== selecao) return;
        if ('valorInsalubridade' in d) mostrarInsalubridade(d.valorInsalubridade);
        mostrarForm(d.funcionario); }
      catch (err) { if (pedido === selecao) toast(err.message, 'erro'); }
    }
    function lerForm() {
      const f = {};
      for (const c of todosOsCampos()) { const el = $(ID(c)); if (el) f[c] = el.value; }
      f.insalubridade = $(ID('insalubridade')).checked;
      return f;
    }

    async function salvar(ev) {
      ev.preventDefault();
      if (estado.ocupado) return;
      const f = lerForm(), cv = comValores();
      const erros = validarForm(f, { comValores: cv });
      $('erro-form').textContent = erros.join(' ');
      if (erros.length) return;
      const pedido = selecao;
      estado.ocupado = true; $('btn-salvar').disabled = true;
      try {
        const r = await chamar('/funcionarios/salvar', { metodo: 'POST', corpo: corpoSalvar(f, estado.atual ? estado.atual.codigo : null, { comValores: cv, valorInsalubridade: estado.valorInsalubridade }) });
        toast(r.criado ? 'Funcionário cadastrado.' : 'Funcionário atualizado.', 'ok');
        await carregar();
        if (pedido === selecao) await abrir(r.codigo);
      } catch (err) { if (pedido === selecao) $('erro-form').textContent = err.message; }
      finally { estado.ocupado = false; $('btn-salvar').disabled = false; }
    }

    async function buscarCep() {
      const botao = $('btn-cep');
      botao.disabled = true;
      try {
        const e = await consultarCep(win, $(ID('cep')).value);
        if (!e) { toast('CEP não encontrado.', 'erro'); return; }
        $(ID('endereco')).value = e.rua; $(ID('bairro')).value = e.bairro; $(ID('cidade')).value = e.cidade; $(ID('uf')).value = e.uf;
      } catch (err) { toast(err.message, 'erro'); }
      finally { botao.disabled = !pode('funcionarios.editar'); }
    }
    async function carregarCargos() {
      try {
        const d = await chamar('/funcionarios/cargos');
        $('lista-cargos').innerHTML = (d.cargos || []).map(c => `<option value="${esc(c)}">`).join('');
      } catch { /* sem a lista, o cargo continua digitável */ }
    }

    // ---------- eventos ----------
    $('lista').addEventListener('click', ev => { const tr = ev.target.closest('tr[data-id]'); if (tr) abrir(tr.getAttribute('data-id')); });
    $('busca').addEventListener('input', ev => {
      estado.busca = ev.target.value.trim();
      win.clearTimeout(estado.temporizador);
      estado.temporizador = win.setTimeout(carregar, 250);
    });
    $('filtro-situacao').addEventListener('change', ev => { estado.situacao = ev.target.value; carregar(); });
    $('btn-novo').addEventListener('click', () => { selecao++; mostrarForm(null); });
    $('form').addEventListener('submit', salvar);
    $('form-insalubridade').addEventListener('submit', salvarInsalubridade);
    $('valor-insalubridade').addEventListener('input', () => { estado.editandoInsalubridade = true; }); // resposta atrasada não apaga o que foi digitado
    $('btn-cep').addEventListener('click', buscarCep);
    $(ID('cep')).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); buscarCep(); } });
    $(ID('situacao')).addEventListener('change', ajustarDemissao);
    $(ID('salarioBase')).addEventListener('input', recalcular);
    $(ID('insalubridade')).addEventListener('change', recalcular);
    for (const [k] of DINHEIRO) $(ID(k)).addEventListener('input', recalcular);
    $('btn-cancelar').addEventListener('click', () => { selecao++; documentos.selecionar(null); estado.atual = null; $('form').hidden = true; $('vazio-painel').hidden = false; desenharLista(); });
    // Cargo: o <datalist> do navegador só mostra as opções que casam com o texto já escrito. Ao focar/clicar no campo (ou na seta) com texto,
    // guarda o texto e esvazia o campo para a lista mostrar TODAS as opções; ao digitar, filtra normal; sem escolher nada, o texto volta ao sair.
    const cargo = $(ID('cargo'));
    let cargoGuardado = null;
    const mostrarTodosCargos = () => { if (cargo.value && !cargo.disabled) { cargoGuardado = cargo.value; cargo.value = ''; } };
    const restaurarCargo = () => { if (cargoGuardado !== null && !cargo.value) cargo.value = cargoGuardado; cargoGuardado = null; };
    cargo.addEventListener('focus', mostrarTodosCargos);
    cargo.addEventListener('click', mostrarTodosCargos);
    cargo.addEventListener('input', () => { cargoGuardado = null; }); // digitou ou escolheu uma opção: vale o que está no campo
    cargo.addEventListener('blur', restaurarCargo);
    carregarCargos();
    carregar();
  }

  return { SITUACOES, CAMPOS, DINHEIRO, CALCULADOS, calcularEncargos, valorValido, custoTotalMensal, brl, validarForm, corpoSalvar, iniciar };
});
