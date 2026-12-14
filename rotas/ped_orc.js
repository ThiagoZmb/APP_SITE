// ==========================================================================
// Orçamentos e pedidos — gravação igual ao VB (ModPedOrc.Gravar_Pedido_Com_DNA_Transacional)
// e listas de apoio da tela (acessórios permitidos, itens do sistema de correr).
// ==========================================================================
const { semValores } = require('../seguranca/valores');
const { CATALOGO } = require('../seguranca/permissoes');
const { criarLeitor, lerCliente, precoAcessorio, valoresAcessorio, pintadoComOPerfil, dadosPintados, precoComAcessorios, precoSerralheria, fatorHistorico, ErroPreco, ErroCadastro } = require('../calculo/precos');
const { larguraRealDoVao, acessoriosDoSistema, folhasDoItem, agruparFolhas, medidasVidro, medidasPerfil, exigePerfil, temSistemaCorrer, ErroEngenharia } = require('../calculo/engenharia');
const { linhaComercial } = require('../calculo/linhas_vb');
const Regras = require('../calculo/regras_item');
const DescontoPedido = require('../calculo/desconto_pedido');
const OrcamentoPedido = require('../calculo/orcamento_pedido');
const Distancia = require('../calculo/puxador_distancia');
const { ACOES_HISTORICO, LIMITE_HISTORICO, montarHistorico } = require('../calculo/historico_pedido');
const express = require('express');
const { validarPng } = require('../calculo/png');
const { traduzirDocumento, impressaoDigital, carimboItens, puxadoresComTipoLateral } = require('../calculo/leitura_vb');
const { emTransacao, ErroUsuario, ehDuplicado, agoraLocal, hojeLocal, validarData } = require('./estoque_movimentos');
const { FRENTE_PP, calcularProdutoPronto, entradaDoItem, dadosParaGravar } = require('../calculo/pp_motor');
const { lerModelos } = require('./produtos_prontos');
const { liberarPlanosDoPedido } = require('./corte');
const { liberarPlanosVidroDoPedido } = require('./corte_vidros');
const { desmarcarEtapasDoCorte, apagarEtapasDoPedido } = require('./etapas_banco');
const { encerrarEntregasDoPedido } = require('./entregas');   // menu Entregue/Retirado: encerra junto as entregas que esperavam
const { STATUS_ENCERRAVEIS, STATUS_EM_CURSO } = require('../calculo/entregas');   // etapas de produção: cancelar desmarca o automático do corte; excluir apaga (número reaproveitado)

const TIPOS = ['Orçamento', 'Pedido'];
// 'Pronto' é gravado pela web (menu de situação, etapa "Pedido finalizado"): salvar mantendo Pronto continua Pronto
const SITUACOES_PEDIDO = ['Em Produção', 'Pronto', 'Entregue', 'Cancelado', 'Retirado'];
const FINANCEIROS = ['Recebido', 'A Receber', 'Atrasado', 'Sem custo'];
// "Transformar em pedido": pedido novo nasce Em Produção (Entregue/Retirado exigem DATA_ENTREGA e a baixa das entregas; Cancelado não faz sentido; Pronto passa pelo menu de situação)
const SITUACOES_VIRAR_PEDIDO = ['Em Produção'];
const FRENTES_PORTA = ['Porta de giro', 'Porta basculante', 'Frente de gaveta', 'Porta de Correr'];
// o banco/VB pode guardar "A receber", "em produção" ou com espaço sobrando: acha o valor canônico da lista sem diferenciar caixa
const canonico = (lista, v) => { const t = String(v ?? '').trim().toLowerCase(); return lista.find(x => x.toLowerCase() === t); };
const MAX_ITENS = 200;
const MAX_QTD_ITEM = 500; // folhas/peças por item (cada folha vira um objeto na engenharia)
const corta = (v, n) => String(v ?? '').trim().slice(0, n);
const nulo = v => (String(v ?? '').trim() === '' ? null : v);
// tabelas apagadas por NUMERO + TIPO antes de regravar (Gravar_Pedido_Com_DNA_Transacional, passo 2)
// web_pp_itens (fotografia do produto pronto) fica FORA: o salvar só a apaga quando precisa (ver `apagarPP` em gravarDocumento) e o excluir a
// apaga à parte. Assim um documento sem produto pronto não paga mais uma ida ao banco (~190 ms, em fila na transação) a cada gravação.
const TABELAS_ITENS = ['ped_orc_lista_itens', 'ped_orc_itens_v4', 'ped_orc_complementos', 'furacao_pedidos_orcamentos', 'ped_orc_serralheria', 'ped_orc_serralheria_complementos'];

const SEM_CLIENTE = { isFixo: false, desconto: 0 };
const arred2 = v => Math.round(v * 100) / 100;

// tabelas do documento: nome no banco → chave em Linhas (calculo/leitura_vb.js)
const TABELAS_DOC = { ped_orc_lista_itens: 'lista', ped_orc_itens_v4: 'itensV4', ped_orc_complementos: 'complementos', furacao_pedidos_orcamentos: 'furacao',
  ped_orc_serralheria: 'serralheria', ped_orc_serralheria_complementos: 'serralheriaComp', web_pp_itens: 'pp' };
const MSG_SEM_ACESSO = 'Sem acesso a este documento.';
const MSG_ALTERADO = 'Este documento foi alterado por outra pessoa desde que você abriu. Recarregue para ver a versão atual.';
// itens abertos que o servidor copia do banco (a tela só diz qual item e o estado)
const ESTADOS_COPIA = ['intacto', 'so_pct', 'travado'];
const ehCopia = it => !!it && !!it.origem && ESTADOS_COPIA.includes(it.origem.estado);
// coluna que guarda o nº do item em cada tabela (Linhas → tabela no banco)
const COPIA_TABELAS = [['lista', 'ped_orc_lista_itens', 'ITEM'], ['itensV4', 'ped_orc_itens_v4', 'ITEM_PEDIDO'], ['complementos', 'ped_orc_complementos', 'ITEM_PEDIDO'],
  ['furacao', 'furacao_pedidos_orcamentos', 'ITEM'], ['serralheria', 'ped_orc_serralheria', 'ITEM_PEDIDO'],
  ['serralheriaComp', 'ped_orc_serralheria_complementos', 'ITEM_PEDIDO'], ['vidros', 'vidros', 'ITEM'], ['perfis', 'perfis', 'ITEM'], ['pp', 'web_pp_itens', 'ITEM']];
// usuário com estados (representante) só mexe em clientes desses estados
const foraDosEstados = (req, estado) => {
  const estados = req.acesso?.estados || [];
  return estados.length > 0 && !estados.includes(String(estado || '').trim().toUpperCase());
};

// Todas as linhas de um documento (Carregar_Pedido_Com_DNA). travar: FOR UPDATE no cabeçalho (dentro de transação).
// comPP: false pula web_pp_itens (linhas.pp = []) para quem não calcula a impressão digital, não copia nem traduz itens
// (ações do botão direito, carimbo dos desenhos): dentro de uma transação cada leitura é mais uma ida ao banco em fila (~190 ms).
// comPP: 'se_houver' (leitura dentro da transação do salvar) só lê web_pp_itens DEPOIS, e só se a lista tem algum item 'Produto pronto'.
// O resultado é o mesmo da leitura completa para a impressão digital, a tradução e a cópia, que já ignoram a fotografia sem item
// 'Produto pronto' na lista (linha órfã); só que documento sem produto pronto não paga a ida ao banco a mais.
async function lerDocumento(db, tipo, numero, { travar = false, comPP = true } = {}) {
  const [cab] = await db.execute(`SELECT * FROM ped_orc WHERE NUMERO = ? AND TIPO = ?${travar ? ' FOR UPDATE' : ''}`, [numero, tipo]);
  if (!cab.length) return null;
  const linhas = { cab: cab[0], vidros: [], perfis: [], pp: [], dist: [] };
  const lerDist = () => db.execute('SELECT * FROM web_puxador_posicao WHERE NUMERO = ? AND TIPO = ? ORDER BY id', [numero, tipo]);
  // As leituras das tabelas do documento são independentes: saem JUNTAS (cada ida ao banco custa ~190 ms no Render). Dentro de uma transação
  // (`db` = uma conexão) o mysql2 as enfileira na mesma conexão, então nada muda ali; no pool elas usam conexões diferentes.
  const pedidos = Object.entries(TABELAS_DOC).filter(([tabela]) => comPP === true || tabela !== 'web_pp_itens').map(([tabela, chave]) => [chave, db.execute(`SELECT * FROM ${tabela} WHERE NUMERO = ? AND TIPO = ? ORDER BY id`, [numero, tipo])]);
  // vidros/perfis não têm TIPO: só pertencem ao pedido (spec da parte 1, §5.5)
  if (tipo === 'Pedido') for (const t of ['vidros', 'perfis']) pedidos.push([t, db.execute(`SELECT * FROM ${t} WHERE NUMERO = ? ORDER BY id`, [numero])]);
  if (comPP === true) pedidos.push(['dist', lerDist()]);
  const resultados = await Promise.all(pedidos.map(([, p]) => p));
  pedidos.forEach(([chave], i) => { [linhas[chave]] = resultados[i]; });
  if (comPP === 'se_houver' && linhas.lista.some(l => l.TIPO_PRODUTO === FRENTE_PP))
    [linhas.pp] = await db.execute('SELECT * FROM web_pp_itens WHERE NUMERO = ? AND TIPO = ? ORDER BY id', [numero, tipo]);
  // distância do puxador: na transação do salvar, só vale a ida ao banco se o documento tem puxador
  if (comPP === 'se_houver' && linhas.itensV4.some(c => String(c.PUXADOR ?? '').trim())) [linhas.dist] = await lerDist();
  return linhas;
}

// ---- ações sobre um documento já gravado (cancelar, situação, data de pronto, excluir) ----
// Compartilhadas com a etapa "Pedido finalizado" (rotas/etapas_producao.js): a mesma regra, a mesma auditoria, dentro da transação de quem chama.
const auditarDoc = (conn, req, acao, tipo, numero, detalhe) => conn.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)',
  [agoraLocal(), req.acesso?.nome || req.usuario?.nome || '', acao, `${tipo} ${numero}`, JSON.stringify(detalhe)]);
// usuário com estados restritos: o cliente do documento precisa ser de um desses estados (senão 403)
async function conferirEstadosDoCliente(conn, req, razaoSocial) {
  if (!(req.acesso?.estados || []).length) return;
  const [cli] = await conn.execute('SELECT ESTADO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [razaoSocial]);
  if (foraDosEstados(req, cli[0]?.ESTADO)) throw new ErroUsuario(403, MSG_SEM_ACESSO);
}
// documento travado + conferência de estado do cliente; devolve as linhas ou lança ErroUsuario (sem web_pp_itens: nenhuma ação usa a fotografia)
async function docParaAcao(conn, req, tipo, numero) {
  const linhas = await lerDocumento(conn, tipo, numero, { travar: true, comPP: false });
  if (!linhas) throw new ErroUsuario(404, `${tipo} nº ${numero} não encontrado.`);
  await conferirEstadosDoCliente(conn, req, linhas.cab.RAZAO_SOCIAL);
  return linhas;
}

// Muda a situação de um PEDIDO cujo cabeçalho (cab) já está travado (FOR UPDATE) e conferido (estados) pela transação de quem chama.
// Regra do menu do botão direito (POST /ped_orc/:tipo/:numero/situacao): Cancelado não muda; mesma situação = 409; Entregue/Retirado gravam
// DATA_ENTREGA (hoje, a escolhida ou a de pronto); manterData não toca na data gravada; as demais limpam DATA_ENTREGA. Audita pedido_situacao.
// `origem` (opcional) entra na auditoria (ex.: 'etapas_producao'). Devolve { antes, dataEntrega }.
async function aplicarSituacaoPedido(conn, req, alvo, cab, { nova, manterData = false, usarDataPronto = false, escolhida = null, origem = null }) {
  const antes = String(cab.SITUACAO || '');
  if (antes === 'Cancelado') throw new ErroUsuario(409, `O pedido nº ${alvo.numero} está cancelado e não muda de situação.`);
  if (antes === nova) throw new ErroUsuario(409, `O pedido nº ${alvo.numero} já está "${nova}".`);
  let dataEntrega = nova === 'Entregue' || nova === 'Retirado' ? hojeLocal() : null;
  if (escolhida) {
    dataEntrega = escolhida;
    await conn.execute('UPDATE ped_orc SET SITUACAO = ?, DATA_ENTREGA = ? WHERE NUMERO = ? AND TIPO = ?', [nova, dataEntrega, alvo.numero, alvo.tipo]);
  } else if (usarDataPronto) {
    const pronto = String(cab.DATA_PRONTO ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pronto)) throw new ErroUsuario(400, `O pedido nº ${alvo.numero} não tem data de pronto.`);
    dataEntrega = pronto;
    await conn.execute('UPDATE ped_orc SET SITUACAO = ?, DATA_ENTREGA = ? WHERE NUMERO = ? AND TIPO = ?', [nova, dataEntrega, alvo.numero, alvo.tipo]);
  } else if (manterData) {
    await conn.execute('UPDATE ped_orc SET SITUACAO = ? WHERE NUMERO = ? AND TIPO = ?', [nova, alvo.numero, alvo.tipo]);
    dataEntrega = cab.DATA_ENTREGA ?? null;
  } else {
    await conn.execute('UPDATE ped_orc SET SITUACAO = ?, DATA_ENTREGA = ? WHERE NUMERO = ? AND TIPO = ?', [nova, dataEntrega, alvo.numero, alvo.tipo]);
  }
  await auditarDoc(conn, req, 'pedido_situacao', alvo.tipo, alvo.numero, { cliente: cab.RAZAO_SOCIAL, de: antes, para: nova,
    ...(escolhida ? { dataEscolhida: true } : usarDataPronto ? { usarDataPronto: true } : manterData ? { manterData: true } : {}), ...(origem ? { origem } : {}) });
  cab.SITUACAO = nova;
  return { antes, dataEntrega };
}

// Grava SÓ ped_orc.DATA_PRONTO de um documento já travado (regra de POST /ped_orc/:tipo/:numero/data_pronto): cancelado não muda; mesma data = 409.
// Audita data_pronto_alterada. `origem` (opcional) entra na auditoria.
async function aplicarDataPronto(conn, req, alvo, cab, nova, { origem = null } = {}) {
  if (String(cab.SITUACAO || '') === 'Cancelado') throw new ErroUsuario(409, `O pedido nº ${alvo.numero} está cancelado e não muda de data.`);
  const antes = String(cab.DATA_PRONTO ?? '').slice(0, 10);
  if (antes === nova) throw new ErroUsuario(409, `A data de pronto do ${alvo.tipo === 'Pedido' ? 'pedido' : 'orçamento'} nº ${alvo.numero} já é ${nova.split('-').reverse().join('/')}.`);
  await conn.execute('UPDATE ped_orc SET DATA_PRONTO = ? WHERE NUMERO = ? AND TIPO = ?', [nova, alvo.numero, alvo.tipo]);
  await auditarDoc(conn, req, 'data_pronto_alterada', alvo.tipo, alvo.numero, { cliente: cab.RAZAO_SOCIAL, de: antes || null, para: nova, ...(origem ? { origem } : {}) });
  cab.DATA_PRONTO = nova;
}

// sistemas de correr citados nas descrições ("Sist: X") — a tradução precisa do desconto e dos itens de cada um
async function sistemasDoDocumento(db, linhas) {
  const sistemas = {};
  // cada sistema distinto é lido uma vez; as leituras de sistemas diferentes saem juntas (cada ida ao banco custa ~190 ms no Render)
  const nomes = new Set();
  for (const l of linhas.lista) {
    const m = /Sist:\s*([^|]*?)\s*(\||$)/.exec(String(l.DESCRICAO || ''));
    if (!m || !m[1] || m[1] === 'Sem sistema') continue;
    nomes.add(m[1]);
  }
  const lidos = await Promise.all([...nomes].map(nome => lerSistemaCorrer(db, nome, 2)));
  [...nomes].forEach((nome, i) => { const s = lidos[i]; if (s) sistemas[nome] = { descontoAltura: s.descontoAltura, itens: s.itens }; });
  return sistemas;
}

// ---- salvar um PEDIDO não contorna as ações com permissão própria (situação, cancelar, receber, desconto adicional) ----
// Só MUDAR exige a permissão: manter o gravado (atualizar) ou o padrão do pedido novo (Em Produção, A Receber, desconto do documento de
// origem ou 0) passa com pedidos.criar. Editar pedido já Cancelado, Entregue/Retirado ou Recebido/Sem custo exige a permissão daquele estado.
const PERMS_ACOES_PEDIDO = ['pedidos.situacao', 'pedidos.cancelar', 'clientes.receber', 'pedidos.desconto'];
const PADRAO_PEDIDO_NOVO = { situacao: 'Em Produção', financeiro: 'A Receber' };
const semCaixa = v => String(v ?? '').trim().toLowerCase();
const nomePermissao = codigo => (CATALOGO.find(p => p.codigo === codigo) || {}).nome || codigo;
const exigir = (codigo, msg) => new ErroUsuario(403, `${msg} É preciso a permissão "${nomePermissao(codigo)}".`, { faltando: [codigo] });
// gravado: cabeçalho travado (atualizar) ou null (pedido novo); descontoBase: desconto que pode ser mantido sem pedidos.desconto
// pedido já Cancelado, Entregue/Retirado ou Recebido/Sem custo: editar (itens, cabeçalho ou desenho) exige a permissão daquele estado
function conferirEstadoFechado(permissoes, numero, gravado) {
  const tem = c => permissoes.has(c);
  const sit = semCaixa(gravado.SITUACAO), fin = semCaixa(gravado.FINANCEIRO);
  if (sit === 'cancelado' && !tem('pedidos.cancelar')) return exigir('pedidos.cancelar', `O pedido nº ${numero} está Cancelado e não pode ser editado por você.`);
  if ((sit === 'entregue' || sit === 'retirado') && !tem('pedidos.situacao'))
    return exigir('pedidos.situacao', `O pedido nº ${numero} já está "${String(gravado.SITUACAO).trim()}" e não pode ser editado por você.`);
  if ((fin === 'recebido' || fin === 'sem custo') && !tem('clientes.receber'))
    return exigir('clientes.receber', `O financeiro do pedido nº ${numero} está "${String(gravado.FINANCEIRO).trim()}" e o pedido não pode ser editado por você.`);
  return null;
}
function conferirAcoesDoPedido(permissoes, { numero, gravado, situacao, financeiro, desconto, descontoBase }) {
  const tem = c => permissoes.has(c);
  if (gravado) { const fechado = conferirEstadoFechado(permissoes, numero, gravado); if (fechado) return fechado; }
  // gravado vazio (pedido antigo do VB) vale como o padrão: escolher "Em Produção"/"A Receber" nele não é mudança
  const sitBase = String(gravado?.SITUACAO ?? '').trim() || PADRAO_PEDIDO_NOVO.situacao;
  if (semCaixa(situacao) !== semCaixa(sitBase)) {
    const codigo = semCaixa(situacao) === 'cancelado' || semCaixa(sitBase) === 'cancelado' ? 'pedidos.cancelar' : 'pedidos.situacao';
    if (!tem(codigo)) return exigir(codigo, `Para salvar o pedido com a situação "${situacao}" (${gravado ? 'gravada' : 'padrão do pedido novo'}: "${sitBase}"), volte a situação para "${sitBase}".`);
  }
  const finBase = String(gravado?.FINANCEIRO ?? '').trim() || PADRAO_PEDIDO_NOVO.financeiro;
  if (semCaixa(financeiro) !== semCaixa(finBase) && !tem('clientes.receber'))
    return exigir('clientes.receber', `Para salvar o pedido com o financeiro "${financeiro}" (${gravado ? 'gravado' : 'padrão do pedido novo'}: "${finBase}"), volte o financeiro para "${finBase}".`);
  if (Math.abs(desconto - descontoBase) > 0.00005 && !tem('pedidos.desconto')) {
    const pct = v => String(Math.round(v * 10000) / 10000).replace('.', ',');
    return exigir('pedidos.desconto', `Para mudar o desconto adicional do pedido de ${pct(descontoBase)}% para ${pct(desconto)}%, volte o desconto para ${pct(descontoBase)}%.`);
  }
  return null;
}

class ErroItem extends Error {
  constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; }
}

// complemento das recusas do livro de regras (validar e o produto pronto em prepararProdutoPronto)
const comoResolverItem = n => ` Para resolver, abra o item ${n} (✏️) e clique em Atualizar.`;

// Validação do corpo, na ordem e com as mensagens do VB (SalvarPedidoOrçamentoToolStripMenuItem_Click)
// itensDoServidor (opção INTERNA, nunca lida do corpo): posições dos itens que o próprio servidor montou a partir de um documento já
// gravado (virar_pedido e a conversão da tela); são cópias sem mudança e não passam de novo pelo livro de regras (mesma razão do 'intacto').
function validar(b, { itensDoServidor = new Set() } = {}) {
  const erroDoc = Regras.avaliarDocumento(b).find(r => r.nivel === Regras.NIVEIS.BLOQUEIA);   // fonte única: itens_minimo (mesma mensagem do VB)
  if (erroDoc) return erroDoc.mensagem;
  if (!Array.isArray(b.itens)) return 'Favor inserir pelomenos 1 item no pedido!';   // guarda: nunca 500, qualquer que seja o nível de itens_minimo
  if (b.itens.length > MAX_ITENS) return `No máximo ${MAX_ITENS} itens por documento.`;
  if (!String(b.clienteCodigo ?? '').trim()) return 'Favor selecionar um cliente!';
  if (!TIPOS.includes(b.tipo)) return "Favor escolher entre 'Pedido' ou 'Orçamento' !";
  if (b.tipo === 'Pedido') {
    if (!validarData(b.dataEntrega)) return 'Favor inserir a data de entrega!';
    if (!SITUACOES_PEDIDO.includes(b.situacao)) return 'Favor escolher uma situação do pedido!';
    if (!FINANCEIROS.includes(b.financeiro)) return 'Favor escolher a situação financeira do pedido!';
  }
  if (b.modo !== 'novo' && b.modo !== 'atualizar') return 'Modo de gravação inválido.';
  if (b.modo === 'atualizar' && !(Number.isInteger(b.numero) && b.numero > 0)) return 'Número inválido para atualizar.';
  const copias = b.itens.filter(ehCopia);
  if (copias.length) {
    const od = b.origemDocumento;
    if (b.modo === 'novo' && !(od && od.tipo === b.tipo && Number.isInteger(od.numero) && od.numero > 0)) return 'Documento de origem não informado.';
    if (typeof b.impressao !== 'string' || !b.impressao) return 'Documento de origem não informado.';
  }
  for (const [i, it] of b.itens.entries()) {
    if (ehCopia(it)) {
      if (!(Number.isInteger(it.origem.item) && it.origem.item > 0)) return `Item ${i + 1}: origem inválida.`;
      continue;
    }
    if (!it || typeof it !== 'object') return `Item ${i + 1}: inválido.`;
    if (!it.detalhes || typeof it.detalhes !== 'object') {
      return `Item ${i + 1}: faltam os dados do item (campo 'detalhes'). ` +
        (b.modo === 'novo' || b.tipo === 'Pedido' ? 'Se ele aparece com cadeado (🔒), só o VB o edita: o item não pode ser refeito aqui; exclua-o da lista ou use o VB.' : 'Reabra o documento e tente de novo.');
    }
    const q = Number(it.qtd);
    if (!(Number.isInteger(q) && q >= 1 && q <= MAX_QTD_ITEM)) return `Item ${i + 1}: quantidade inválida (1 a ${MAX_QTD_ITEM}).`;
    if (it.frente === FRENTE_PP && !(it.pp && typeof it.pp === 'object' && !Array.isArray(it.pp) && Number.isInteger(it.pp.modeloId) && it.pp.modeloId > 0)) {
      return `Item ${i + 1}: faltam os dados do produto pronto.`;
    }
    if (it.frente === 'Serralheria' && Array.isArray(it.pecas)) {
      for (const [j, p] of it.pecas.entries()) {
        if (p && p.qtd !== undefined && p.qtd !== null && p.qtd !== '' &&
            !(Number.isInteger(Number(p.qtd)) && Number(p.qtd) >= 1 && Number(p.qtd) <= MAX_QTD_ITEM)) {
          return `Item ${i + 1}, peça ${j + 1}: quantidade inválida (1 a ${MAX_QTD_ITEM}).`;
        }
      }
    }
    // livro de regras (calculo/regras_item.js): bloqueia sempre recusa; confirma exige o código em item.confirmacoes; avisa nunca bloqueia
    if (itensDoServidor.has(i)) continue;
    const achados = Regras.avaliar(it);
    const comoResolver = comoResolverItem(i + 1);
    const bloqueio = achados.find(r => r.nivel === Regras.NIVEIS.BLOQUEIA);
    if (bloqueio) return `Item ${i + 1}: ${bloqueio.mensagem}${comoResolver}`;
    const confirmadas = Array.isArray(it.confirmacoes) ? it.confirmacoes : [];
    const pendente = achados.find(r => r.nivel === Regras.NIVEIS.CONFIRMA && !confirmadas.includes(r.codigo));
    if (pendente) return `Item ${i + 1}: confirmação pendente — ${pendente.mensagem}${comoResolver}`;
  }
  return null;
}

// Peças do conjunto de serralheria (frmSerralheria.listaItens); sem `pecas`, o próprio item é a única peça (forma antiga)
const MAX_PECAS_SERR = 50;
function pecasDoItem(item) {
  const d = item.detalhes || {};
  const lista = Array.isArray(item.pecas) && item.pecas.length ? item.pecas.slice(0, MAX_PECAS_SERR)
    : [{ produto: d.produto, material: d.material, acabSerr: d.acabSerr, corSerr: d.corSerr, altura: item.altura, largura: item.largura,
      profundidade: item.profundidade, soldas: item.soldas, qtdAltura: item.qtdAltura, qtdLargura: item.qtdLargura, qtdProfundidade: item.qtdProfundidade }];
  return lista.map(p => ({ produto: corta(p && p.produto, 190), material: corta(p && p.material, 190), acabSerr: corta(p && p.acabSerr, 190), corSerr: corta(p && p.corSerr, 190),
    altura: parseFloat(p && p.altura) || 0, largura: parseFloat(p && p.largura) || 0, profundidade: parseFloat(p && p.profundidade) || 0,
    qtd: Math.max(1, parseInt(p && p.qtd) || parseInt(item.qtd) || 1),
    soldas: Math.max(0, parseInt(p && p.soldas) || 0), qtdAltura: p && p.qtdAltura, qtdLargura: p && p.qtdLargura, qtdProfundidade: p && p.qtdProfundidade }));
}

// Item da tela → entrada do motor de preço (mesmos campos que a tela manda ao /calcular_preco)
function entradaPreco(item, folhas) {
  const d = item.detalhes || {};
  if (item.frente === 'Serralheria') return { frente: 'Serralheria', produto: d.produto, qtd: item.qtd,
    pecas: pecasDoItem(item).map(p => ({ ...p, acabamento: p.acabSerr })) };
  if (item.frente === 'Avulso') return { frente: 'Avulso', categoria: d.categoria, produto: d.avProduto,
    acabamento: ['Perfil', 'Trilhos', 'Puxador'].includes(d.categoria) ? d.avAcab : '', altura: item.altura, largura: item.largura, qtd: item.qtd };
  // cada folha com a sua largura e a sua posição do puxador (as mesmas que a gravação escreve por linha de itens_v4);
  // folhas que dão a mesma conta seguem o preço de uma porta × qtd (calculo/precos.js)
  const f = folhas[0] || {};
  return { frente: item.frente, altura: f.altura, largura: f.largura, qtd: folhas.length,
    largurasFolhas: folhas.map(x => x.largura), posicoesFolhas: folhas.map(x => x.posicaoPuxador || ''),
    perfil: d.perfil, acabPerfil: d.acabamento, puxador: d.puxador, acabPuxador: d.acabPux, tipoPuxador: d.tipoPuxador,
    posicaoPuxador: f.posicaoPuxador || '', tamanhoPuxador: d.tamanhoPux, revestimento: d.revestimento,
    divisor: d.divisor, qtdDivH: parseInt(d.divH) || 0, qtdDivV: parseInt(d.divV) || 0 };
}

// Folhas iguais agrupadas, com as medidas do vidro e do perfil já descontadas (as mesmas que o pedido grava em `vidros` e `perfis`).
// Usada pela gravação (prepararItem) e pela consulta de peso (rotas/peso_itens.js): uma só montagem.
async function gruposDoItem(leitor, item, folhas, n) {
  const grupos = [];
  for (const g of agruparFolhas(folhas)) {
    const f = g.folha;
    if (exigePerfil(item.frente) && !f.perfil) throw new ErroItem(422, `Item ${n}: Perfil não informado.`, { item: n });
    const perfil = f.perfil ? await leitor.produto(f.perfil) : null;
    if (f.perfil && !perfil && exigePerfil(item.frente)) throw new ErroItem(422, `Item ${n}: Dados do perfil não encontrados.`, { item: n });
    const puxador = f.puxador ? await leitor.produto(f.puxador) : null;
    if (f.puxador && !puxador) throw new ErroItem(422, `Item ${n}: Dados do puxador não encontrados.`, { item: n });
    try { grupos.push({ folha: f, qtd: g.qtd, vidro: medidasVidro(f, perfil, puxador), perfil: f.perfil ? medidasPerfil(f, puxador) : null }); }
    catch (err) { if (err instanceof ErroEngenharia) throw new ErroItem(422, `Item ${n}: ${err.message}`, { item: n }); throw err; }
  }
  return grupos;
}

// Valor gravado do item: o da tela quando válido (nada de recalcular ao salvar/converter em pedido); sem ele, o calculado.
// Valor da tela diferente do preço que o servidor calcula para a configuração gravada (com a % da lista): AVISA, nunca bloqueia
// nem troca o valor gravado (decisão do dono, 2026-11-11; caso Orçamento 21440 item 3). Tolerância: 1 centavo.
function valorDoItem(item, n, valorCalculado) {
  const valorTela = Number(item.valorTela);
  const temValorTela = item.valorTela !== null && item.valorTela !== '' && Number.isFinite(valorTela) && valorTela > 0 && valorTela < 1e9;
  const valor = temValorTela ? arred2(valorTela) : valorCalculado;
  const diferenca = arred2(valor - valorCalculado);
  const divergencia = temValorTela && Math.round(Math.abs(diferenca) * 100) > 1
    ? { item: n, valorTela: valor, valorCalculado, diferenca } : null;
  return { valor, divergencia };
}

// Produto pronto: o motor recalcula a partir do modelo (lido antes, em `modelos`) e devolve a fotografia que vai para web_pp_itens.
// A % da linha (historico) é aplicada aqui, fora do motor: o item.percentuais da tela não entra (unitarioBase = unitário do motor).
async function prepararProdutoPronto(leitor, cliente, item, n, { modelos = new Map(), doServidor = false } = {}) {
  // item que o servidor remontou de um documento gravado (transformar em pedido): a fotografia é COPIADA, nunca recalculada
  if (doServidor && item.ppGravado) return produtoProntoDaFotografia(item, n);
  const modelo = modelos.get(item.pp.modeloId);
  if (!modelo) throw new ErroItem(422, `Item ${n}: modelo de produto pronto não encontrado.`, { item: n });
  // a versão vem primeiro: com o modelo mudado, os limites do Livro também podem ter mudado (o item precisa ser recalculado de qualquer jeito)
  const versao = Number(item.pp.versao);
  if (versao !== modelo.versao) {
    const vista = item.pp.versao !== null && item.pp.versao !== '' && Number.isFinite(versao) ? versao : '?';
    throw new ErroItem(409, `Item ${n}: o modelo "${modelo.nome}" mudou (versão ${vista} → ${modelo.versao}) desde o cálculo deste item. Abra o item (✏️) e clique em "Recalcular valor".`,
      { item: n, erro: 'modelo_mudou' });
  }
  // itens que o próprio servidor montou de um documento gravado não passam de novo pelo livro (como em validar)
  if (!doServidor) {
    const bloqueio = Regras.avaliar(item, { modelo }).find(r => r.nivel === Regras.NIVEIS.BLOQUEIA);
    if (bloqueio) throw new ErroItem(400, `Item ${n}: ${bloqueio.mensagem}${comoResolverItem(n)}`, { item: n });
  }
  const semPct = { ...item, percentuais: '' };
  let r, entrada;
  try {
    r = await calcularProdutoPronto({ modelo, item: semPct }, cliente, leitor);
    entrada = entradaDoItem(semPct);
  } catch (err) { if (err instanceof ErroPreco) throw new ErroItem(422, `Item ${n}: ${err.message}`, { item: n }); throw err; }
  const historico = corta(item.historico, 500);
  const { valor, divergencia } = valorDoItem(item, n, arred2(r.unitario * fatorHistorico(historico)));
  const qtd = Math.max(1, parseInt(item.qtd) || 1);
  return { item, n, historico, valor, divergencia, totalItem: arred2(valor * qtd), acessorios: [], folhas: [], grupos: [],
    linha: { tipoProduto: FRENTE_PP, produto: modelo.nome, qtd, descricao: r.frase },
    pp: { modeloId: modelo.id, versao: modelo.versao, modeloNome: modelo.nome, temPerfil: r.temPerfil, temVidro: r.temVidro, dados: dadosParaGravar(r, entrada, modelo) } };
}

// Produto pronto a partir da fotografia gravada (`item.ppGravado` = linha de web_pp_itens do documento de origem, posta SÓ pelo servidor):
// transformar orçamento em pedido copia a composição combinada com o cliente, mesmo que o modelo tenha mudado ou sumido depois (decisão do
// plano; as outras frentes regeneram os itens). Não lê o modelo nem roda o motor nem o livro. Valor: o da tela (valorDoItem); a divergência
// é contra o unitário base da fotografia com a % da linha.
function produtoProntoDaFotografia(item, n) {
  const g = item.ppGravado;
  let dados = null;
  try { dados = typeof g.DADOS === 'string' ? JSON.parse(g.DADOS) : g.DADOS; } catch { dados = null; }
  const base = dados && typeof dados === 'object' ? Number(dados.unitarioBase) : NaN;
  if (!Number.isFinite(base)) throw new ErroItem(422, `Item ${n}: composição do produto pronto ilegível.`, { item: n });
  const historico = corta(item.historico, 500);
  const { valor, divergencia } = valorDoItem(item, n, arred2(base * fatorHistorico(historico)));
  const qtd = Math.max(1, parseInt(item.qtd) || 1);
  return { item, n, historico, valor, divergencia, totalItem: arred2(valor * qtd), acessorios: [], folhas: [], grupos: [],
    linha: { tipoProduto: FRENTE_PP, produto: g.MODELO_NOME, qtd, descricao: typeof dados.frase === 'string' ? dados.frase : '' },
    pp: { modeloId: Number(g.MODELO_ID), versao: Number(g.MODELO_VERSAO), modeloNome: g.MODELO_NOME, temPerfil: Number(g.TEM_PERFIL) === 1,
      temVidro: Number(g.TEM_VIDRO) === 1, dados, dadosTexto: typeof g.DADOS === 'string' ? g.DADOS : JSON.stringify(g.DADOS) } };
}

// Preço + engenharia de um item, sem gravar nada. Erros viram ErroItem com o nº do item.
// opcoes (produto pronto): modelos = Map id → modelo lido em gravarDocumento; doServidor = item montado pelo servidor (não passa no livro de novo)
async function prepararItem(db, leitor, cliente, item, n, opcoes = {}) {
  if (item.frente === FRENTE_PP) return prepararProdutoPronto(leitor, cliente, item, n, opcoes);
  const d = item.detalhes || {};
  const ehPorta = FRENTES_PORTA.includes(item.frente);
  if (!ehPorta && item.frente !== 'Serralheria' && item.frente !== 'Avulso') throw new ErroItem(400, `Item ${n}: tipo de produto inválido.`);
  let folhas = [], acessorios = [];
  if (ehPorta) {
    const manuais = (Array.isArray(item.acessorios) ? item.acessorios : []).filter(a => a && a.origem !== 'SISTEMA DE CORRER');
    if (manuais.length) {
      // sem trava de compatibilidade acessório x tipo de porta (decisão do dono): a lista da tela é só sugestão
      for (const a of manuais) {
        const qtd = parseInt(a.qtd);
        if (!(qtd >= 1 && qtd <= 9999)) throw new ErroItem(400, `Item ${n}: quantidade inválida do acessório '${a.nome}'.`);
        acessorios.push({ nome: a.nome, qtd, tamanho: parseInt(a.tamanho) || 0, origem: 'MANUAL' });
      }
    }
    let descontoAlturaSistema = 0;
    if (item.frente === 'Porta de Correr' && temSistemaCorrer(d.sistema)) {
      const n0 = Math.max(1, parseInt(item.qtd) || 1);
      const sis = await lerSistemaCorrer(db, String(d.sistema), n0);
      if (!sis) throw new ErroItem(422, `Item ${n}: sistema de correr '${d.sistema}' não encontrado.`, { item: n });
      descontoAlturaSistema = sis.descontoAltura;
      const larguraVao = larguraRealDoVao(item, folhasDoItem(item, { descontoAlturaSistema: sis.descontoAltura }));
      const doSistema = acessoriosDoSistema(sis.itens, sis.config, { larguraVao, folhas: n0, incluirDesempenador: !!d.desempenador });
      // quantidade editada pelo usuário em QUALQUER linha do sistema (decisão do dono, 2026-11-12): vale a enviada (inteiro 1 a 9999);
      // sem quantidade válida, vale a da tabela do sistema. Só a quantidade muda: preço unitário, tamanho e desconto são os de sempre.
      const editadas = new Map();
      for (const a of Array.isArray(item.acessorios) ? item.acessorios : []) {
        if (a && a.origem === 'SISTEMA DE CORRER' && !editadas.has(a.nome)) editadas.set(a.nome, Number(a.qtd));
      }
      acessorios = [...doSistema.map(a => {
        const pedida = editadas.get(a.nome);
        const qtd = Number.isInteger(pedida) && pedida >= 1 && pedida <= 9999 ? pedida : a.qtd;
        return { nome: a.nome, classe: a.classe, qtd, tamanho: a.tamanho, origem: 'SISTEMA DE CORRER' };
      }), ...acessorios];
    }
    folhas = folhasDoItem(item, { descontoAlturaSistema, acabPuxadorDoPerfil: true });
    const fora = !opcoes.doServidor && Distancia.foraDaFolha(folhas);
    if (fora) throw new ErroItem(400, `Item ${n}: ${fora}${comoResolverItem(n)}`, { item: n });
  }
  let preco;
  const complementosSerr = item.frente === 'Serralheria' ? (Array.isArray(item.complementos) ? item.complementos : []).slice(0, 100)
    .map(c => ({ id: Number(c && c.id), qtd: Math.min(99999, Math.max(0, parseFloat(c && c.qtd) || 0)) })) : [];
  try {
    preco = item.frente === 'Serralheria'
      ? await precoSerralheria(entradaPreco(item, folhas), cliente, leitor, complementosSerr)
      : await precoComAcessorios(entradaPreco(item, folhas), cliente, leitor, acessorios);
  }
  catch (err) { if (err instanceof ErroPreco) throw new ErroItem(422, `Item ${n}: ${err.message}`, { item: n }); throw err; }
  const historico = corta(item.historico, 500);
  // O valor mostrado na tela (orçamento aberto ou item conferido) é o que vale: nada de recalcular ao salvar/converter em pedido.
  // Só sem valor de tela válido (item novo vindo de fora, importação) o servidor usa o preço calculado (valorDoItem).
  const { valor, divergencia } = valorDoItem(item, n, arred2(preco.unitario * fatorHistorico(historico)));
  const qtdTela = Math.max(1, parseInt(item.qtd) || 1);
  const r = { item, n, historico, valor, divergencia, totalItem: arred2(valor * qtdTela), acessorios: preco.acessorios || [], folhas, grupos: [],
    fator: fatorHistorico(historico), pecasSerr: preco.pecas, pecasDetalhe: preco.pecasDetalhe || [], complementosSerr: preco.complementos || [] };

  if (ehPorta) {
    for (const f of folhas) f.valorUnitario = valor;
    r.grupos = await gruposDoItem(leitor, item, folhas, n);
  }
  r.linha = linhaComercial(item, { folhas, acessorios: preco.acessorios });
  return r;
}

// Linhas de um item do documento de origem, como estão no banco
function linhasDoItem(src, origemItem) {
  const r = {};
  for (const [chave, , coluna] of COPIA_TABELAS) r[chave] = (src[chave] || []).filter(l => Number(l[coluna]) === origemItem);
  // fotografia só acompanha item de produto pronto (linha órfã de um número reaproveitado pelo VB fica para trás)
  if (!r.lista.some(l => l.TIPO_PRODUTO === FRENTE_PP)) r.pp = [];
  r.dist = Distancia.lerDoItem(src, origemItem);   // listas por linha de itens_v4 (a linha nova ganha outro id)
  return r;
}

// Fotografia gravada (linha de web_pp_itens) de um item de produto pronto traduzido do documento `linhas` (item da tela, com origem.item);
// null para as outras frentes ou sem fotografia. Usada só pelo servidor (remontarConversao e virar_pedido): o corpo nunca a traz.
function ppGravadoDe(linhas, item) {
  if (!item || item.frente !== FRENTE_PP || !item.origem || !Number.isInteger(item.origem.item)) return null;
  return linhasDoItem(linhas, item.origem.item).pp[0] || null;
}

// "só %": nova porcentagem sobre o valor original salvo (UNITARIO ÷ fator da % antiga), como o MotorPercentual do VB
function aplicarSoPct(linhas, historico) {
  const l0 = linhas.lista[0];
  const fator = fatorHistorico(historico) / (fatorHistorico(l0.PORCENTAGEM) || 1);
  const novo = v => arred2((parseFloat(v) || 0) * fator);
  linhas.lista = linhas.lista.map(l => { const u = novo(l.UNITARIO); return { ...l, PORCENTAGEM: historico, UNITARIO: u, TOTAL: arred2(u * (parseFloat(l.QTD) || 0)) }; });
  linhas.itensV4 = linhas.itensV4.map(l => { const u = novo(l.UNITARIO); return { ...l, UNITARIO: u, TOTAL: arred2(u * (parseFloat(l.QTD) || 0)) }; });
  return linhas;
}

// Copia as linhas de um item para o documento/nº de item de destino (id novo; vidros/perfis só em pedido)
async function gravarCopia(conn, linhas, { tipo, numero, n, origemItem }) {
  for (const [chave, tabela, coluna] of COPIA_TABELAS) {
    if ((chave === 'vidros' || chave === 'perfis') && tipo !== 'Pedido') continue;
    for (const l of linhas[chave]) {
      const nova = Object.fromEntries(Object.entries(l).filter(([k]) => k !== 'id' && k !== 'ID'));
      nova.NUMERO = numero;
      if ('TIPO' in nova) nova.TIPO = tipo;
      nova[coluna] = n;
      if (chave === 'serralheriaComp' && Number(nova.ITEM_SERRALHERIA) === origemItem) nova.ITEM_SERRALHERIA = n;
      const [res] = await inserir(conn, tabela, nova);
      if (chave === 'lista' && linhas.dist) await gravarDistancia(conn, { tipo, numero, n }, res.insertId, linhas.dist);
    }
  }
}

const gravarDistancia = (conn, { tipo, numero, n }, linha, listas) => inserir(conn, 'web_puxador_posicao',
  { TIPO: tipo, NUMERO: numero, ITEM: n, DADOS: Distancia.dadosDe(linha, listas), CRIADO_EM: agoraLocal() });

const inserir = (conn, tabela, linha) => conn.execute(
  `INSERT INTO ${tabela} (${Object.keys(linha).join(', ')}) VALUES (${Object.keys(linha).map(() => '?').join(', ')})`, Object.values(linha));

// Gravação de um item (ModPedOrc: lista comercial + ProcessarPortas/Serralheria/ItemAvulsa)
async function gravarItem(conn, { tipo, numero, medicao }, p) {
  const { item, n, linha, valor, totalItem } = p;
  const d = item.detalhes || {};
  const ehCorrer = item.frente === 'Porta de Correr';
  // correr: 1 conjunto (QTD 1, unitário = total); demais: QTD da tela
  const unitLinha = ehCorrer ? totalItem : valor;
  const [lista] = await inserir(conn, 'ped_orc_lista_itens', { TIPO: tipo, NUMERO: numero, ITEM: n, TIPO_PRODUTO: linha.tipoProduto, PRODUTO: linha.produto,
    QTD: linha.qtd, DESCRICAO: linha.descricao, UNITARIO: unitLinha, TOTAL: totalItem, OBSERVACAO: nulo(corta(item.obs, 2000)), PORCENTAGEM: p.historico });

  // produto pronto: só a linha da lista + a fotografia (nada em itens_v4, vidros, perfis)
  if (item.frente === FRENTE_PP) {
    await inserir(conn, 'web_pp_itens', { TIPO: tipo, NUMERO: numero, ITEM: n, MODELO_ID: p.pp.modeloId, MODELO_VERSAO: p.pp.versao, MODELO_NOME: p.pp.modeloNome,
      TEM_PERFIL: p.pp.temPerfil ? 1 : 0, TEM_VIDRO: p.pp.temVidro ? 1 : 0, DADOS: p.pp.dadosTexto ?? JSON.stringify(p.pp.dados), CRIADO_EM: agoraLocal() });
    return;
  }
  if (item.frente === 'Serralheria') {
    // ProcessarSerralheriaNoBanco: uma linha por peça (ITEM 1..n), com o valor da própria peça;
    // com complementos (ou várias peças), a linha da peça leva só o valor dela (os complementos vão para a tabela deles)
    const comps = p.complementosSerr;
    const qtdEixo = v => Math.max(1, parseInt(v) || 1);
    const pecas = pecasDoItem(item);
    const valorProprio = !comps.length && pecas.length === 1;
    for (const [i, pc] of pecas.entries()) {
      const totalPeca = (p.pecasDetalhe[i] || {}).total || 0;
      const qtdPeca = Math.max(1, parseInt(pc.qtd) || linha.qtd);
      await inserir(conn, 'ped_orc_serralheria', { TIPO: tipo, NUMERO: numero, ITEM_PEDIDO: n, ITEM: i + 1, QTD_ITENS: qtdPeca,
        PRODUTO: corta(pc.produto, 190), MATERIAL: corta(pc.material, 190), ACABAMENTO: corta(pc.acabSerr, 190), COR: corta(pc.corSerr, 190),
        QTD_ALTURA: qtdEixo(pc.qtdAltura), ALTURA: Math.round(pc.altura), QTD_LARGURA: qtdEixo(pc.qtdLargura), LARGURA: Math.round(pc.largura),
        QTD_PROFUNDIDADE: qtdEixo(pc.qtdProfundidade), PROFUNDIDADE: Math.round(pc.profundidade), QTD_SOLDAS: pc.soldas,
        UNITARIO: valorProprio ? valor : arred2(totalPeca / qtdPeca * p.fator), TOTAL: valorProprio ? totalItem : arred2(totalPeca * p.fator), OBS: corta(item.obs, 2000) });
    }
    // frmSerralheria.EnviarParaPedido: complementos com a % do item aplicada no valor unitário
    let sub = 1;
    for (const c of comps) {
      const vu = arred2(c.valorUnitario * p.fator);
      await inserir(conn, 'ped_orc_serralheria_complementos', { TIPO: tipo, NUMERO: numero, ITEM_PEDIDO: n, ITEM_SERRALHERIA: n, SUB_ITEM: sub++,
        TIPO_COMPONENTE: corta(c.tipo, 190), DESCRICAO: corta(c.descricao, 190), UNIDADE: corta(c.unidade, 10), QUANTIDADE: c.qtd, VALOR_UNITARIO: vu, VALOR_TOTAL: arred2(vu * c.qtd) });
    }
    return;
  }
  if (item.frente === 'Avulso') {
    const ehRev = d.categoria === 'Revestimento';
    await inserir(conn, 'ped_orc_itens_v4', { TIPO: tipo, NUMERO: numero, TIPO_PRODUTO: corta(d.categoria, 190), ITEM_PEDIDO: n, ITEM: 1, PORTA: 1,
      QTD: linha.qtd, ALTURA: Math.round(parseFloat(item.altura) || 0), LARGURA: Math.round(parseFloat(item.largura) || 0),
      PERFIL: nulo(corta(d.avProduto, 190)), ACABAMENTO_PERFIL: nulo(corta(d.avAcab, 190)), COR_PERFIL: nulo(corta(d.avCor, 190)), USINAGEM_PERFIL: null,
      REVESTIMENTO: ehRev ? nulo(corta(d.avProduto, 190)) : null, COR_REVESTIMENTO: ehRev ? nulo(corta(d.avCor, 190)) : null,
      PUXADOR: null, ACABAMENTO_PUXADOR: null, COR_PUXADOR: null, TAM_PUXADOR: 0, USINAGEM_PUXADOR: null, TIPO_PUXADOR: null, QTD_PUXADOR: 0, POSICAO_PUXADOR: null,
      DIVISOR: null, ACABAMENTO_DIVISOR: null, COR_DIVISOR: null, QTD_HORIZONTAL: 0, QTD_VERTICAL: 0, TAM_DIV_HORIZONTAL: 0, TAM_DIV_VERTICAL: 0,
      OBS: nulo(corta(item.obs, 2000)), UNITARIO: valor, TOTAL: totalItem });
    return;
  }
  const distancias = Distancia.linhasParaGravar(p.grupos);
  if (distancias) await gravarDistancia(conn, { tipo, numero, n }, lista.insertId, distancias);
  let numFolha = 1;
  for (const g of p.grupos) {
    const f = g.folha;
    if (g.vidro && tipo === 'Pedido') {
      await inserir(conn, 'vidros', { id: null, MEDICAO: medicao, ITEM: n, NUMERO: numero, QTD: g.qtd, MODELO: f.revestimento, COR_REVESTIMENTO: f.corRevestimento,
        TAMANHO: `${g.vidro.altura}x${g.vidro.largura}`, M2: arred2(g.vidro.altura * g.vidro.largura / 1000000) });
    }
    await inserir(conn, 'ped_orc_itens_v4', { TIPO: tipo, NUMERO: numero, TIPO_PRODUTO: linha.tipoProduto, ITEM_PEDIDO: n, ITEM: numFolha, PORTA: `Folha ${numFolha}`,
      QTD: g.qtd, ALTURA: f.altura, LARGURA: f.largura, ALTURA_VAO: ehCorrer ? f.alturaVao : 0, LARGURA_VAO: ehCorrer ? f.larguraVao : 0,
      PERFIL: nulo(f.perfil), ACABAMENTO_PERFIL: nulo(f.acabPerfil), COR_PERFIL: nulo(f.corPerfil), USINAGEM_PERFIL: nulo(f.usinagemPerfil),
      REVESTIMENTO: nulo(f.revestimento), COR_REVESTIMENTO: nulo(f.corRevestimento), PUXADOR: nulo(f.puxador), ACABAMENTO_PUXADOR: nulo(f.acabPuxador),
      COR_PUXADOR: nulo(f.corPuxador), TAM_PUXADOR: Math.round(f.tamanhoPuxador), USINAGEM_PUXADOR: nulo(f.usinagemPuxador), TIPO_PUXADOR: nulo(f.tipoPuxador),
      QTD_PUXADOR: f.qtdPuxador, POSICAO_PUXADOR: nulo(f.posicaoPuxador), DIVISOR: nulo(f.divisor), ACABAMENTO_DIVISOR: nulo(f.acabDivisor), COR_DIVISOR: nulo(f.corDivisor),
      QTD_HORIZONTAL: f.qtdDivH, QTD_VERTICAL: f.qtdDivV, TAM_DIV_HORIZONTAL: f.tamDivH, TAM_DIV_VERTICAL: f.tamDivV,
      OBS: nulo(corta(f.obs, 2000)), UNITARIO: valor, TOTAL: arred2(valor * g.qtd) });
    if (g.perfil && tipo === 'Pedido') {
      await inserir(conn, 'perfis', { ITEM: n, DATA: hojeLocal(), NUMERO: numero, QTD_PORTAS: g.qtd, PERFIL: f.perfil,
        QTD_ALTURA: g.perfil.qtdAltura, TAM_ALTURA: g.perfil.tamAltura, QTD_LARGURA: g.perfil.qtdLargura, TAM_LARGURA: g.perfil.tamLargura,
        PUXADOR: nulo(f.puxador), QTD_PUXADOR: f.qtdPuxador, TAM_PUXADOR: f.tamanhoPuxador });
    }
    let furo = 1;
    for (const tam of f.furos) {
      await inserir(conn, 'furacao_pedidos_orcamentos', { NUMERO: numero, TIPO: tipo, ITEM: n, FURO: furo++, LADO: f.posicaoFuros || 'Esquerdo', TAMANHO: Math.round(tam) });
    }
    numFolha++;
  }
  let k = 1;
  for (const a of p.acessorios) {
    await inserir(conn, 'ped_orc_complementos', { TIPO: tipo, NUMERO: numero, ITEM_PEDIDO: n, ITEM: k++, QTD: a.qtd, COMPLEMENTO: a.nome,
      TAMANHO: Math.round(a.tamanho || 0), UNITARIO: a.valorTabela });
  }
}

// sistema_correr + itens + config para o nº de folhas (CarregarDadosProdutos.BuscarItensSistemaCorrer / BuscarConfigSistemaCorrer)
async function lerSistemaCorrer(db, nome, folhas) {
  const [sis] = await db.execute('SELECT NOME, DESCONTO_ALTURA FROM sistema_correr WHERE NOME = ? LIMIT 1', [nome]);
  if (!sis.length) return null;
  const [itens] = await db.execute('SELECT MODELO, QTD, MULTIPLICADOR, CLASSE FROM itens_sistema_correr WHERE NOME = ? ORDER BY ID', [nome]);
  const [cfg] = await db.execute('SELECT QTD_TRILHO_SUP, QTD_TRILHO_INF FROM config_sistema_correr WHERE NOME = ? AND QTD_PORTAS = ? LIMIT 1', [nome, folhas]);
  return {
    descontoAltura: parseFloat(sis[0].DESCONTO_ALTURA) || 0,
    itens: itens.map(i => ({ modelo: i.MODELO, qtd: i.QTD, multiplicador: i.MULTIPLICADOR, classe: i.CLASSE })),
    config: cfg.length ? { qtdTrilhoSup: cfg[0].QTD_TRILHO_SUP ?? 1, qtdTrilhoInf: cfg[0].QTD_TRILHO_INF ?? 1 } : null
  };
}

// Documento lido do banco → formato da tela (cabeçalho + itens), com o cliente (CODIGO, ESTADO). Usado por GET /ped_orc/:tipo/:numero e por virar_pedido.
// Cliente, componentes da serralheria, sistemas de correr (e, só para o formato antigo de TIPO_PUXADOR, o cadastro do puxador) são independentes entre si: saem JUNTOS (cada ida ao banco custa ~190 ms).
async function traduzirDoBanco(db, leitor, linhas) {
  const produtosSerr = [...new Set(linhas.serralheria.map(s => s.PRODUTO))];
  const nomesPux = puxadoresComTipoLateral(linhas);
  const [[cli], componentes, sistemas, cadastroPux] = await Promise.all([
    db.execute('SELECT CODIGO, ESTADO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [linhas.cab.RAZAO_SOCIAL]),
    Promise.all(produtosSerr.map(p => leitor.componentesSerralheria(p))),
    sistemasDoDocumento(db, linhas),
    Promise.all(nomesPux.map(p => leitor.produto(p)))
  ]);
  const componentesSerr = {};
  produtosSerr.forEach((p, i) => { componentesSerr[p] = componentes[i]; });
  const puxadores = {};
  nomesPux.forEach((p, i) => { puxadores[p] = cadastroPux[i]?.tipoPuxador || ''; });
  return { cli: cli[0], ...traduzirDocumento(linhas, { sistemas, componentesSerr, puxadores }) };
}

function registrarPedOrc({ rota, pool }) {
  const leitor = criarLeitor(pool);

  rota('get', '/ped_orc/acessorios_permitidos', ['orcamentos.criar'], async (req, res) => {
    try {
      const cliente = (await lerCliente(pool, { clienteCodigo: req.query.clienteCodigo })) || SEM_CLIENTE;
      const [rows] = await pool.execute('SELECT MODELO FROM acessorios_permitidos WHERE TIPO_PRODUTO = ? ORDER BY MODELO ASC', [String(req.query.tipo || '')]);
      const lista = [];
      for (const r of rows) lista.push({ nome: r.MODELO, valorUnitario: arred2(precoAcessorio(await leitor.produto(r.MODELO), cliente, 'MANUAL')) });
      res.json(semValores(req, lista, ['valorUnitario']));
    } catch (err) {
      console.error('Erro GET /ped_orc/acessorios_permitidos:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  rota('get', '/ped_orc/sistema_correr', ['orcamentos.criar'], async (req, res) => {
    try {
      const folhas = Math.max(1, parseInt(req.query.folhas) || 2);
      // o sistema e o cliente são independentes; depois, o cadastro de cada acessório também: tudo que pode sair junto sai junto
      // (cada ida ao banco custa ~190 ms no Render; os acessórios eram lidos um por um)
      const [sis, clienteLido, taxaPerfil] = await Promise.all([
        lerSistemaCorrer(pool, String(req.query.nome || ''), folhas),
        lerCliente(pool, { clienteCodigo: req.query.clienteCodigo }),
        leitor.taxaAcabamento(String(req.query.acabPerfil || '')) // trilhos e bandeira são pintados no acabamento do perfil
      ]);
      if (!sis) return res.status(404).json({ error: 'Sistema de correr não encontrado.' });
      const cliente = clienteLido || SEM_CLIENTE;
      const lista = acessoriosDoSistema(sis.itens, sis.config, {
        larguraVao: parseFloat(req.query.larguraVao) || 0, folhas, incluirDesempenador: req.query.desempenador === '1' });
      const produtos = await Promise.all(lista.map(a => leitor.produto(a.nome)));
      const acessorios = lista.map((a, i) => ({ ...a, ...valoresAcessorio(
        pintadoComOPerfil({ ...a, origem: 'SISTEMA DE CORRER' }, 'Porta de Correr') ? dadosPintados(produtos[i], taxaPerfil) : produtos[i], cliente, a) }));
      res.json(semValores(req, {
        descontoAltura: sis.descontoAltura,
        temDesempenador: sis.itens.some(i => i.classe === 'Desempenador'),
        acessorios
      }, ['valorTabela', 'valorUnitario', 'valorTotal']));
    } catch (err) {
      console.error('Erro GET /ped_orc/sistema_correr:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  rota('get', '/ped_orc/serralheria_componentes', ['orcamentos.criar'], async (req, res) => {
    try {
      res.json(semValores(req, await leitor.componentesSerralheria(String(req.query.produto || '')), ['valorUnitario']));
    } catch (err) {
      console.error('Erro GET /ped_orc/serralheria_componentes:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  rota('get', '/ped_orc/buscar', ['pedidos.ver', 'orcamentos.criar'], async (req, res) => {
    try {
      const tipo = req.query.tipo === 'Pedido' ? 'Pedido' : 'Orçamento';
      const q = String(req.query.q || '').trim().slice(0, 100);
      const estados = req.acesso?.estados || [];
      const params = [tipo];
      let filtro = '';
      if (/^\d+$/.test(q)) { filtro += ' AND p.NUMERO = ?'; params.push(Number(q)); }
      else if (q) { filtro += ' AND (p.RAZAO_SOCIAL LIKE ? OR p.CLIENTE_FINAL LIKE ?)'; params.push(`%${q}%`, `%${q}%`); }
      if (estados.length) { filtro += ` AND c.ESTADO IN (${estados.map(() => '?').join(',')})`; params.push(...estados); }
      const [rows] = await pool.execute(
        `SELECT p.TIPO AS tipo, p.NUMERO AS numero, p.RAZAO_SOCIAL AS cliente, DATE_FORMAT(p.DATA, '%d/%m/%Y') AS data, p.CLIENTE_FINAL AS clienteFinal
         FROM ped_orc p ${estados.length ? 'INNER JOIN cadastro_clientes c ON p.RAZAO_SOCIAL = c.RAZAO_SOCIAL' : ''}
         WHERE p.TIPO = ?${filtro} ORDER BY p.NUMERO DESC LIMIT 20`, params);
      res.json(rows);
    } catch (err) {
      console.error('Erro GET /ped_orc/buscar:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  rota('get', '/ped_orc/:tipo/:numero', ['pedidos.ver', 'orcamentos.criar', 'valores.ver'], async (req, res) => {
    const tipo = req.params.tipo, numero = Number(req.params.numero);
    if (!TIPOS.includes(tipo) || !(Number.isInteger(numero) && numero > 0)) return res.status(400).json({ error: 'Documento inválido.' });
    try {
      const linhas = await lerDocumento(pool, tipo, numero);
      if (!linhas) return res.status(404).json({ error: `${tipo} nº ${numero} não encontrado.` });
      const { cli, cabecalho, itens } = await traduzirDoBanco(pool, leitor, linhas);
      if (foraDosEstados(req, cli?.ESTADO)) return res.status(403).json({ error: MSG_SEM_ACESSO });
      const p = req.acesso.permissoes;
      res.json({ cabecalho: { ...cabecalho, clienteCodigo: cli?.CODIGO ?? null }, itens, impressao: impressaoDigital(linhas, tipo),
        podeEditar: p.has('orcamentos.salvar') && (tipo === 'Orçamento' || p.has('pedidos.criar')) });
    } catch (err) {
      console.error('Erro GET /ped_orc/:tipo/:numero:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  // Desenho da porta (PNG capturado na tela ao configurar o item) para a coluna Imagem do PDF. Sobe depois do salvar, separado do JSON
  // (o corpo do salvar é limitado a 100 kb). Guarda o carimbo do documento: se o VB mudar os itens depois, o PDF deixa de usar a imagem.
  const LIMITE_DESENHO = 150 * 1024;
  // erro do leitor de corpo (grande demais, etc.) vira JSON, não a página HTML padrão do Express
  const lerPng = (req, res, next) => express.raw({ type: 'image/png', limit: LIMITE_DESENHO })(req, res, err => {
    if (err) return res.status(err.status === 413 ? 413 : 400).json({ error: 'Desenho inválido ou maior que 150 kb.' });
    next();
  });
  rota('put', '/ped_orc/:tipo/:numero/desenho/:item', ['orcamentos.criar', 'orcamentos.salvar'], lerPng, async (req, res) => {
      const tipo = req.params.tipo, numero = Number(req.params.numero), item = Number(req.params.item);
      if (!TIPOS.includes(tipo) || !(Number.isInteger(numero) && numero > 0) || !(Number.isInteger(item) && item > 0)) return res.status(400).json({ error: 'Documento ou item inválido.' });
      // desenho de PEDIDO sai no PDF e na Guia de Produção: mesma permissão de gravar o pedido (gravarDocumento)
      if (tipo === 'Pedido' && !req.acesso?.permissoes?.has('pedidos.criar'))
        return res.status(403).json({ error: 'Sem permissão para alterar o desenho de um pedido.', faltando: ['pedidos.criar'] });
      const png = req.body;
      // não basta a assinatura: o pdfkit decodifica o PNG de forma assíncrona e uma exceção ali derruba o servidor (ver calculo/png.js)
      const v = validarPng(png);
      if (!v.ok) return res.status(400).json({ error: 'Envie o desenho como imagem PNG válida.' });
      try {
        const linhas = await lerDocumento(pool, tipo, numero, { comPP: false });   // só o carimbo e os itens da lista
        const naoAchou = () => res.status(404).json({ error: 'Item não encontrado.' });
        if (!linhas || !linhas.lista.some(l => Number(l.ITEM) === item)) return naoAchou();
        if ((req.acesso?.estados || []).length) {
          const [cli] = await pool.execute('SELECT ESTADO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [linhas.cab.RAZAO_SOCIAL]);
          if (foraDosEstados(req, cli[0]?.ESTADO)) return res.status(403).json({ error: MSG_SEM_ACESSO });
        }
        // pedido fechado: a mesma autorização de editar o pedido pelo salvar
        if (tipo === 'Pedido') {
          const fechado = conferirEstadoFechado(req.acesso.permissoes, numero, linhas.cab);
          if (fechado) return res.status(fechado.status).json({ error: fechado.message, ...fechado.extra });
        }
        await pool.execute(
          `INSERT INTO web_item_desenhos (tipo, numero, item, png, carimbo, criado_em) VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE png = VALUES(png), carimbo = VALUES(carimbo), criado_em = VALUES(criado_em)`,
          [tipo, numero, item, png, carimboItens(linhas), agoraLocal()]);
        res.json({ ok: true });
      } catch (err) {
        console.error('Erro PUT /ped_orc/desenho:', err.message);
        if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
      }
    });

  // Salvar_Ped_Orc_Blindado: novo número ou atualizar, tudo numa transação
  // `aoGravar(conn, numero, tipo)` (opcional): roda DENTRO da mesma transação, depois de tudo gravado (ex.: auditoria de "orçamento virou pedido")
  // Orçamento aberto na tela com o tipo trocado e salvo ("converte" de gravar() em orcamentos.html): cada item que veio do banco SEM edição
  // chega com `conversaoDe` = { item, estado: 'intacto' | 'so_pct' } e é REMONTADO aqui a partir do documento gravado (conferido pela impressão
  // digital em `origemConversao`), como faz virar_pedido; do corpo só vêm a % e o valor do 'so_pct'. Os itens são gerados do zero depois
  // (vidros/perfis do pedido), não copiados. Devolve as posições remontadas (o livro de regras não as revalida) ou lança ErroUsuario.
  async function remontarConversao(req, b) {
    const posicoes = new Set();
    const marcados = (Array.isArray(b.itens) ? b.itens : []).map((it, i) => [it, i]).filter(([it]) => it && typeof it === 'object' && it.conversaoDe != null);
    if (!marcados.length) return posicoes;
    const oc = b.origemConversao;
    if (!(oc && TIPOS.includes(oc.tipo) && oc.tipo !== b.tipo && Number.isInteger(oc.numero) && oc.numero > 0 && typeof oc.impressao === 'string' && oc.impressao))
      throw new ErroUsuario(400, 'Documento de origem não informado.');
    const linhas = await lerDocumento(pool, oc.tipo, oc.numero);
    if (!linhas || impressaoDigital(linhas, oc.tipo) !== oc.impressao) throw new ErroUsuario(409, MSG_ALTERADO, { erro: 'alterado' });
    const { cli, itens: doBanco } = await traduzirDoBanco(pool, leitor, linhas);
    if (foraDosEstados(req, cli?.ESTADO)) throw new ErroUsuario(403, MSG_SEM_ACESSO);
    for (const [it, i] of marcados) {
      const c = it.conversaoDe;
      const k = c && c.item;
      const src = c && ['intacto', 'so_pct'].includes(c.estado) && Number.isInteger(k) && k > 0
        ? doBanco.find(x => x.origem && x.origem.estado === 'intacto' && x.origem.item === k) : null;
      if (!src) throw new ErroUsuario(400, `Item ${i + 1}: não pertence a este documento.`);
      const ppGravado = ppGravadoDe(linhas, src);
      b.itens[i] = { ...OrcamentoPedido.itemParaGravar(src), desenhoDe: k,
        ...(c.estado === 'so_pct' ? { historico: it.historico || '', valorTela: it.valorTela } : {}), ...(ppGravado ? { ppGravado } : {}) };
      posicoes.add(i);
    }
    return posicoes;
  }

  async function gravarDocumento(req, res, b, { aoGravar, origemServidor = false } = {}) {
    if (b.tipo === 'Pedido' && !req.acesso.permissoes.has('pedidos.criar'))
      return res.status(403).json({ error: 'Sem permissão para salvar como pedido.', faltando: ['pedidos.criar'] });
    if (b.tipo === 'Pedido') { b.situacao = canonico(SITUACOES_PEDIDO, b.situacao) ?? b.situacao; b.financeiro = canonico(FINANCEIROS, b.financeiro) ?? b.financeiro; }
    // origemServidor: só virar_pedido passa (o corpo inteiro foi montado aqui a partir do orçamento gravado); nunca vem da requisição
    let itensDoServidor;
    try {
      itensDoServidor = origemServidor ? new Set((Array.isArray(b.itens) ? b.itens : []).map((_, i) => i)) : await remontarConversao(req, b);
    } catch (err) {
      if (err instanceof ErroUsuario) return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
      if (err instanceof ErroCadastro) return res.status(503).json({ error: 'Não foi possível salvar: erro ao ler o cadastro. Nada foi gravado; tente de novo.', codigo: 'erro_cadastro' });
      console.error('Erro POST /ped_orc/salvar (conversão):', err.message);
      return res.status(500).json({ error: 'Erro de servidor' });
    }
    const erro = validar(b, { itensDoServidor });
    if (erro) return res.status(400).json({ error: erro });

    // a fotografia de um produto pronto só pode vir do servidor (Task 8: itens remontados de um documento gravado); a do corpo é descartada
    b.itens.forEach((it, i) => { if (it && typeof it === 'object' && !itensDoServidor.has(i)) delete it.ppGravado; });

    let cliente, preparados = [];
    try {
      // modelos dos produtos prontos que serão recalculados: uma consulta só, junto com a do cliente (modelo inativo continua valendo aqui)
      // (o item com a fotografia copiada pelo servidor não lê o modelo)
      const idsPP = b.itens.filter((it, i) => !ehCopia(it) && it.frente === FRENTE_PP && !(itensDoServidor.has(i) && it.ppGravado)).map(it => it.pp.modeloId);
      let modelos;
      [cliente, modelos] = await Promise.all([lerCliente(pool, { clienteCodigo: b.clienteCodigo }), idsPP.length ? lerModelos(pool, idsPP) : new Map()]);
      if (!cliente) return res.status(400).json({ error: 'Favor selecionar um cliente!' });
      if (foraDosEstados(req, cliente.estado)) return res.status(403).json({ error: MSG_SEM_ACESSO });
      for (let i = 0; i < b.itens.length; i++) {
        const it = b.itens[i];
        preparados.push(ehCopia(it)
          ? { copia: true, item: it, n: i + 1, estado: it.origem.estado, origemItem: it.origem.item, historico: corta(it.historico, 500) }
          : await prepararItem(pool, leitor, cliente, it, i + 1, { modelos, doServidor: itensDoServidor.has(i) }));
      }
    } catch (err) {
      if (err instanceof ErroItem) return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
      if (err instanceof ErroCadastro) {
        console.error('Erro POST /ped_orc/salvar (cadastro):', err.origem, err.codigoBanco || '');
        return res.status(503).json({ error: 'Não foi possível salvar: erro ao ler o cadastro. Nada foi gravado; tente de novo.', codigo: 'erro_cadastro' });
      }
      console.error('Erro POST /ped_orc/salvar (preparo):', err.message);
      return res.status(500).json({ error: 'Erro de servidor' });
    }
    // o valor da tela é gravado como está (prepararItem), então não há mais aviso de preço recalculado
    const mudaram = [];
    // ...mas quando ele difere do preço calculado agora para a configuração gravada, a resposta avisa (e a auditoria registra)
    const divergentes = preparados.filter(p => !p.copia && p.divergencia).map(p => p.divergencia);

    // cliente com desconto fixo já tem o desconto no preço (a tela trava o desconto geral)
    // desconto adicional (txt_Desconto_Adicional do VB): sempre editável, por cima do desconto do cliente que já está nos itens
    const descontoPct = Math.min(100, Math.max(0, parseFloat(b.descontoPct) || 0));
    const tipo = b.tipo;

    const resultado = await emTransacao(pool, res, 'POST /ped_orc/salvar', async conn => {
      // documento de origem (atualizar, ou cópia a partir de um aberto): travado, conferido pela impressão digital
      const src = b.modo === 'atualizar' ? { tipo, numero: b.numero } : b.origemDocumento;
      let linhasSrc = null;
      if (src) {
        linhasSrc = await lerDocumento(conn, src.tipo, src.numero, { travar: true, comPP: 'se_houver' });
        if (!linhasSrc && b.modo === 'atualizar') throw new ErroUsuario(404, `${tipo} nº ${b.numero} não encontrado. Salve com novo número.`);
        if (!linhasSrc || (b.impressao && impressaoDigital(linhasSrc, src.tipo) !== b.impressao)) throw new ErroUsuario(409, MSG_ALTERADO, { erro: 'alterado' });
        // o documento de origem também precisa ser de um cliente dos estados do usuário (cópia ou atualização forjada)
        if ((req.acesso?.estados || []).length) {
          const [cli] = await conn.execute('SELECT ESTADO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [linhasSrc.cab.RAZAO_SOCIAL]);
          if (foraDosEstados(req, cli[0]?.ESTADO)) throw new ErroUsuario(403, MSG_SEM_ACESSO);
        }
      }
      // pedido: situação, financeiro e desconto só MUDAM com a permissão de cada ação (quem tem todas não paga leitura a mais)
      const perms = req.acesso?.permissoes || new Set();
      if (tipo === 'Pedido' && !PERMS_ACOES_PEDIDO.every(c => perms.has(c))) {
        const gravado = b.modo === 'atualizar' ? linhasSrc.cab : null;
        // desconto que pode ser mantido: o gravado, o do documento de origem (cópia ou orçamento virando pedido) ou 0; o corpo montado
        // pelo próprio servidor (virar_pedido) já traz o desconto do orçamento gravado
        // origem de outro cliente (ou inexistente) não empresta desconto: só o documento atualizado ou uma origem do MESMO cliente
        const mesmoCliente = c => !!c && String(c.RAZAO_SOCIAL ?? '').trim() === String(cliente.razaoSocial ?? '').trim();
        let descontoBase = origemServidor ? descontoPct : 0;
        if (linhasSrc && (gravado || mesmoCliente(linhasSrc.cab))) descontoBase = parseFloat(linhasSrc.cab.DESCONTO) || 0;
        else if (!origemServidor && descontoPct !== 0 && !perms.has('pedidos.desconto')) {
          const oc = [b.origemConversao, b.origemDesenhos].find(o => o && o.tipo === 'Orçamento' && Number.isInteger(o.numero) && o.numero > 0);
          if (oc) {
            const [[orc]] = await conn.execute('SELECT * FROM ped_orc WHERE NUMERO = ? AND TIPO = ?', [oc.numero, 'Orçamento']);
            if (mesmoCliente(orc)) { await conferirEstadosDoCliente(conn, req, orc.RAZAO_SOCIAL); descontoBase = parseFloat(orc.DESCONTO) || 0; }
          }
        }
        const recusa = conferirAcoesDoPedido(perms, { numero: b.numero, gravado, situacao: b.situacao, financeiro: b.financeiro, desconto: descontoPct, descontoBase });
        if (recusa) throw recusa;
      }
      // transformar Orçamento em Pedido: os itens são gerados do zero (sem `origem`), mas os desenhos do orçamento acompanham os itens que não
      // mudaram (`desenhoDe` = item de origem). Lidos ANTES de gravar; só valem se o carimbo do orçamento ainda bate com os itens dele.
      let desenhosConv = [];
      const od = b.origemDesenhos;
      if (od && od.tipo === 'Orçamento' && tipo === 'Pedido' && Number.isInteger(od.numero) && od.numero > 0 && preparados.some(x => !x.copia && Number.isInteger(x.item.desenhoDe))) {
        const linhasOd = await lerDocumento(conn, 'Orçamento', od.numero, { comPP: false });   // só para o carimbo
        if (linhasOd) {
          let liberado = true;
          if ((req.acesso?.estados || []).length) {
            const [cli] = await conn.execute('SELECT ESTADO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [linhasOd.cab.RAZAO_SOCIAL]);
            liberado = !foraDosEstados(req, cli[0]?.ESTADO);
          }
          if (liberado) {
            [desenhosConv] = await conn.execute('SELECT item, png, carimbo FROM web_item_desenhos WHERE tipo = ? AND numero = ?', ['Orçamento', od.numero]);
            const carimboOd = carimboItens(linhasOd);
            desenhosConv = desenhosConv.filter(d => d.carimbo === carimboOd);
          }
        }
      }
      // desenhos guardados do documento de origem, lidos ANTES de apagar; só valem se o carimbo ainda bate com os itens de origem
      let desenhosSrc = [];
      if (linhasSrc) {
        const carimboSrc = carimboItens(linhasSrc);
        [desenhosSrc] = await conn.execute('SELECT item, png, carimbo FROM web_item_desenhos WHERE tipo = ? AND numero = ?', [src.tipo, src.numero]);
        desenhosSrc = desenhosSrc.filter(d => d.carimbo === carimboSrc);
      }
      // itens copiados: linhas lidas ANTES de apagar
      for (const p of preparados.filter(x => x.copia)) {
        if (!linhasSrc.lista.some(l => Number(l.ITEM) === p.origemItem)) throw new ErroUsuario(400, `Item ${p.n}: não pertence a este documento.`);
        p.linhas = linhasDoItem(linhasSrc, p.origemItem);
        if (p.estado === 'so_pct') aplicarSoPct(p.linhas, p.historico);
        p.totalItem = arred2(p.linhas.lista.reduce((s, l) => s + (parseFloat(l.TOTAL) || 0), 0));
      }
      const subTotal = arred2(preparados.reduce((s, p) => s + p.totalItem, 0));
      const cab = {
        RAZAO_SOCIAL: cliente.razaoSocial, CLIENTE_FINAL: corta(b.clienteFinal, 190),
        DATA: b.modo === 'atualizar' && b.manterData && linhasSrc.cab.DATA ? linhasSrc.cab.DATA : agoraLocal(),
        DATA_PRONTO: tipo === 'Pedido' || validarData(b.dataEntrega) ? b.dataEntrega : hojeLocal(), SUB_TOTAL: subTotal, DESCONTO: descontoPct, TOTAL: arred2(subTotal * (100 - descontoPct) / 100),
        OBS_GERAL: corta(b.obsGeral, 5000), SITUACAO: tipo === 'Pedido' ? b.situacao : 'Aguardando resposta',
        FINANCEIRO: tipo === 'Pedido' ? b.financeiro : '', REPRESENTANTE: cliente.representante,
        // atualizar mantendo a mesma situação (ex.: Entregue/Retirado) não apaga a data de entrega gravada
        DATA_ENTREGA: b.modo === 'atualizar' && tipo === 'Pedido' && semCaixa(b.situacao) === semCaixa(linhasSrc.cab.SITUACAO) ? (linhasSrc.cab.DATA_ENTREGA ?? null) : null
      };
      // data de pronto anterior (cabeçalho travado), capturada ANTES do UPDATE/regravação
      const dataAntes = b.modo === 'atualizar' && linhasSrc ? String(linhasSrc.cab.DATA_PRONTO ?? '').slice(0, 10) : '';
      let numero;
      if (b.modo === 'atualizar') {
        numero = b.numero;
        const cols = Object.keys(cab);
        await conn.execute(`UPDATE ped_orc SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE NUMERO = ? AND TIPO = ?`, [...cols.map(c => cab[c]), numero, tipo]);
        for (const tabela of TABELAS_ITENS) await conn.execute(`DELETE FROM ${tabela} WHERE NUMERO = ? AND TIPO = ?`, [numero, tipo]);
        // vidros/perfis não têm TIPO: só o pedido mexe neles (spec §5.5)
        if (tipo === 'Pedido') for (const tabela of ['vidros', 'perfis']) await conn.execute(`DELETE FROM ${tabela} WHERE NUMERO = ?`, [numero]);
      } else {
        // Contar_Ped_Orc: maior número do tipo + 1; se o VB pegar o mesmo número no mesmo instante, tenta o seguinte
        for (let tentativa = 1; ; tentativa++) {
          // FOR UPDATE: leitura com trava enxerga o que já foi gravado (a leitura comum do InnoDB repetiria a foto do início)
          const [[m]] = await conn.execute('SELECT MAX(NUMERO) AS m FROM ped_orc WHERE TIPO = ? FOR UPDATE', [tipo]);
          numero = (parseInt(m?.m) || 0) + 1;
          try { await inserir(conn, 'ped_orc', { TIPO: tipo, NUMERO: numero, ...cab }); break; }
          catch (err) {
            if (!ehDuplicado(err)) throw err;
            if (tentativa >= 3) throw new ErroUsuario(409, 'Não foi possível reservar um número. Tente de novo.');
          }
        }
      }
      // desenhos: o número é regravado por inteiro (apaga também sobras de um número reaproveitado)
      await conn.execute('DELETE FROM web_item_desenhos WHERE tipo = ? AND numero = ?', [tipo, numero]);
      // Fotografias de produto pronto (web_pp_itens), apagadas SÓ quando precisa (cada DELETE é mais uma ida ao banco em fila na transação):
      // - o documento gravado tinha fotografias lidas (atualizar com item 'Produto pronto' na lista): elas são regravadas abaixo ou deixam de valer;
      // - alguma linha nova vai para web_pp_itens (item de produto pronto preparado ou copiado com a fotografia): o VB exclui documentos sem
      //   limpar web_pp_itens e reaproveita o número (MAX + 1), então pode haver linha órfã do mesmo TIPO/NUMERO/ITEM, que colidiria com a
      //   chave única uq_pp_item. Vale para número novo e para atualizar que ACRESCENTA produto pronto a um documento que não tinha.
      // Fora isso uma órfã pode ficar: tradução, impressão digital, cópia, PDF e etapas só olham a fotografia de item 'Produto pronto' da lista.
      const gravaPP = preparados.some(p => (p.copia ? p.linhas.pp.length > 0 : p.item.frente === FRENTE_PP));
      const apagarPP = gravaPP || (b.modo === 'atualizar' && linhasSrc.pp.length > 0);
      if (apagarPP) await conn.execute('DELETE FROM web_pp_itens WHERE NUMERO = ? AND TIPO = ?', [numero, tipo]);
      // distância do puxador: mesmo cuidado (pode haver linha órfã de número reaproveitado, que colidiria com a chave única)
      const gravaDist = preparados.some(p => (p.copia ? !!p.linhas.dist : !!Distancia.linhasParaGravar(p.grupos || [])));
      if (gravaDist || (b.modo === 'atualizar' && linhasSrc.dist.length)) await conn.execute('DELETE FROM web_puxador_posicao WHERE NUMERO = ? AND TIPO = ?', [numero, tipo]);
      for (const p of preparados) {
        if (p.copia) await gravarCopia(conn, p.linhas, { tipo, numero, n: p.n, origemItem: p.origemItem });
        else await gravarItem(conn, { tipo, numero, medicao: cliente.medicao }, p);
      }
      // item sem alteração leva o desenho do item de origem para a posição nova, com o carimbo do documento recém-gravado
      const comDesenho = preparados.filter(x => x.copia && desenhosSrc.some(d => Number(d.item) === x.origemItem));
      if (comDesenho.length) {
        const carimbo = carimboItens(await lerDocumento(conn, tipo, numero, { comPP: false }));   // carimbo não usa web_pp_itens
        for (const p of comDesenho) {
          const d = desenhosSrc.find(x => Number(x.item) === p.origemItem);
          await conn.execute('INSERT INTO web_item_desenhos (tipo, numero, item, png, carimbo, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
            [tipo, numero, p.n, d.png, carimbo, agoraLocal()]);
        }
      }
      const conv = preparados.filter(x => !x.copia && Number.isInteger(x.item.desenhoDe) && desenhosConv.some(d => Number(d.item) === x.item.desenhoDe));
      if (conv.length) {
        const carimbo = carimboItens(await lerDocumento(conn, tipo, numero, { comPP: false }));   // carimbo não usa web_pp_itens
        for (const p of conv) {
          const d = desenhosConv.find(x => Number(x.item) === p.item.desenhoDe);
          await conn.execute('INSERT INTO web_item_desenhos (tipo, numero, item, png, carimbo, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
            [tipo, numero, p.n, d.png, carimbo, agoraLocal()]);
        }
      }
      // Pedido existente salvo com outra data de pronto: registra a anterior (lida do cabeçalho travado, antes do UPDATE) e a nova
      if (b.modo === 'atualizar' && tipo === 'Pedido') {
        const dataDepois = String(cab.DATA_PRONTO ?? '').slice(0, 10);
        if (dataAntes !== dataDepois) await auditarDoc(conn, req, 'data_pronto_alterada', tipo, numero, { cliente: cliente.razaoSocial, de: dataAntes || null, para: dataDepois || null, origem: 'edicao' });
      }
      if (divergentes.length) await auditarDoc(conn, req, 'preco_divergente', tipo, numero, { itens: divergentes });
      if (aoGravar) await aoGravar(conn, numero, tipo);
      return { numero };
    });
    const avisos = { ...(mudaram.length ? { precoMudou: mudaram } : {}), ...(divergentes.length ? { precoDivergente: divergentes } : {}) };
    if (resultado) res.json({ ok: true, tipo, numero: resultado.numero, ...(Object.keys(avisos).length ? { avisos } : {}) });
  }
  rota('post', '/ped_orc/salvar', ['orcamentos.criar', 'orcamentos.salvar', 'valores.ver'], (req, res) => gravarDocumento(req, res, req.body || {}));

  // ---- transformar ORÇAMENTO em PEDIDO (menu do botão direito / botão da tela de orçamentos) ----
  // Mesmo caminho do "trocar o tipo para Pedido e salvar" da tela (converte: itens gerados do zero, valor da tela = valor gravado do orçamento,
  // vidros e perfis do pedido gerados pela engenharia, número novo com a trava de sempre), só que o servidor monta o corpo a partir do orçamento
  // gravado. O orçamento NÃO muda. Corpo: { dataPronto, financeiro?, situacao?, confirmarDuplicado? } (padrões: 'A Receber' e 'Em Produção').
  // Orçamento já transformado antes (web_auditoria) = 409 { aviso: 'ja_convertido', pedido } até vir confirmarDuplicado: true.
  rota('post', '/ped_orc/orcamentos/:numero/virar_pedido', ['orcamentos.criar', 'orcamentos.salvar', 'pedidos.criar', 'valores.ver'], async (req, res) => {
    const numero = Number(req.params.numero);
    if (!(Number.isInteger(numero) && numero > 0)) return res.status(400).json({ error: 'Documento inválido.' });
    const p = OrcamentoPedido.validarPedido(req.body || {}, { canonico, SITUACOES: SITUACOES_VIRAR_PEDIDO, FINANCEIROS, validarData });
    if (!p.ok) return res.status(400).json({ error: p.erro });
    try {
      const linhas = await lerDocumento(pool, 'Orçamento', numero);
      if (!linhas) return res.status(404).json({ error: `Orçamento nº ${numero} não encontrado.` });
      const { cli, cabecalho, itens } = await traduzirDoBanco(pool, leitor, linhas);
      if (foraDosEstados(req, cli?.ESTADO)) return res.status(403).json({ error: MSG_SEM_ACESSO });
      const corpo = OrcamentoPedido.montarCorpo({ cabecalho, itens, clienteCodigo: cli?.CODIGO ?? null, numeroOrcamento: numero, ...p.valores });
      if (!corpo.ok) return res.status(422).json({ error: corpo.erro });
      // produto pronto: a fotografia do orçamento vai junto (montarCorpo mantém a ordem dos itens)
      corpo.corpo.itens.forEach((ci, i) => { const g = ppGravadoDe(linhas, itens[i]); if (g) ci.ppGravado = g; });
      if (!(req.body || {}).confirmarDuplicado) {
        const [antes] = await pool.execute('SELECT detalhe FROM web_auditoria WHERE alvo = ? AND acao = ? ORDER BY id DESC LIMIT 1', [`Orçamento ${numero}`, 'orcamento_virou_pedido']);
        if (antes.length) {
          let pedido = null; try { pedido = JSON.parse(antes[0].detalhe).pedido ?? null; } catch { /* detalhe ilegível: avisa mesmo assim */ }
          return res.status(409).json({ error: `O orçamento nº ${numero} já foi transformado em pedido${pedido ? ` (nº ${pedido})` : ''}. Transformar de novo cria outro pedido.`, aviso: 'ja_convertido', pedido });
        }
      }
      const detalhe = { cliente: cabecalho.razaoSocial, dataPronto: p.valores.dataPronto, financeiro: p.valores.financeiro, situacao: p.valores.situacao };
      // origemServidor: corpo montado AQUI a partir do orçamento gravado; os itens não passam de novo pelo livro de regras (só itens_minimo)
      await gravarDocumento(req, res, corpo.corpo, { origemServidor: true, aoGravar: async (conn, novo) => {
        await auditarDoc(conn, req, 'orcamento_virou_pedido', 'Pedido', novo, { orcamento: numero, ...detalhe });
        await auditarDoc(conn, req, 'orcamento_virou_pedido', 'Orçamento', numero, { pedido: novo, ...detalhe });
      } });
    } catch (err) {
      if (err instanceof ErroItem) return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
      if (err instanceof ErroCadastro) return res.status(503).json({ error: 'Não foi possível transformar: erro ao ler o cadastro. Nada foi gravado; tente de novo.', codigo: 'erro_cadastro' });
      console.error('Erro POST /ped_orc/orcamentos/virar_pedido:', err.message);
      if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  // ---- cancelar / excluir (a tela sempre pergunta antes; aqui só o servidor decide e registra) ----
  // auditarDoc, docParaAcao, aplicarSituacaoPedido e aplicarDataPronto ficam no nível do módulo (compartilhados com as etapas de produção)
  const validarAlvo = (req, res) => {
    const tipo = req.params.tipo, numero = Number(req.params.numero);
    if (!TIPOS.includes(tipo) || !(Number.isInteger(numero) && numero > 0)) { res.status(400).json({ error: 'Documento inválido.' }); return null; }
    return { tipo, numero };
  };

  // cancelar: só pedido; a situação vira "Cancelado" (o documento e os itens continuam, como o VB)
  rota('post', '/ped_orc/:tipo/:numero/cancelar', ['pedidos.cancelar'], async (req, res) => {
    const alvo = validarAlvo(req, res); if (!alvo) return;
    if (alvo.tipo !== 'Pedido') return res.status(400).json({ error: 'Só pedidos podem ser cancelados. Orçamento: use Excluir.' });
    const r = await emTransacao(pool, res, 'POST /ped_orc/cancelar', async conn => {
      const linhas = await docParaAcao(conn, req, alvo.tipo, alvo.numero);
      const antes = String(linhas.cab.SITUACAO || '');
      if (antes === 'Cancelado') throw new ErroUsuario(409, `O pedido nº ${alvo.numero} já está cancelado.`);
      await conn.execute('UPDATE ped_orc SET SITUACAO = ? WHERE NUMERO = ? AND TIPO = ?', ['Cancelado', alvo.numero, alvo.tipo]);
      await liberarPlanosDoPedido(conn, alvo.numero, req.acesso?.nome || '');   // plano de corte: cancela o plano gerado e solta os retalhos reservados
      await liberarPlanosVidroDoPedido(conn, alvo.numero, req.acesso?.nome || '');   // plano de corte de vidros: idem
      await desmarcarEtapasDoCorte(conn, alvo.numero, req.acesso?.nome || '', 'Pedido cancelado');   // etapas de produção: o OK automático do corte volta a pendente (OK manual fica)
      await auditarDoc(conn, req, 'pedido_cancelado', alvo.tipo, alvo.numero, { cliente: linhas.cab.RAZAO_SOCIAL, situacaoAnterior: antes });
      return { ok: true };
    });
    if (r) res.json({ ok: true, tipo: alvo.tipo, numero: alvo.numero, situacao: 'Cancelado' });
  });

  // situação do ORÇAMENTO (menu do botão direito da lista): Fechado / Aguardando resposta, como "Alterar situação para..." do VB
  // (frm_Controle_de_Orçamentos). Registrada ANTES da rota genérica /ped_orc/:tipo/:numero/situacao, que é só de pedido.
  // "Baixado" não existe no VB (pedido do dono): pode ser marcado por quem tem orcamentos.situacao (ex.: Representante, que não edita) ou orcamentos.salvar;
  // Fechado / Aguardando resposta continuam exigindo orcamentos.salvar.
  const SITUACOES_ORCAMENTO = ['Fechado', 'Aguardando resposta', 'Baixado'];
  rota('post', '/ped_orc/orcamentos/:numero/situacao', [{ algum: ['orcamentos.salvar', 'orcamentos.situacao'] }], async (req, res) => {
    const numero = Number(req.params.numero);
    if (!(Number.isInteger(numero) && numero > 0)) return res.status(400).json({ error: 'Documento inválido.' });
    const nova = String((req.body || {}).situacao ?? '');
    if (!SITUACOES_ORCAMENTO.includes(nova)) return res.status(400).json({ error: `Situação inválida. Use: ${SITUACOES_ORCAMENTO.join(', ')}.` });
    if (nova !== 'Baixado' && !req.acesso.permissoes.has('orcamentos.salvar')) return res.status(403).json({ error: MSG_SEM_ACESSO });
    const r = await emTransacao(pool, res, 'POST /ped_orc/orcamentos/situacao', async conn => {
      const linhas = await docParaAcao(conn, req, 'Orçamento', numero);
      const antes = String(linhas.cab.SITUACAO || '');
      if (antes === nova) throw new ErroUsuario(409, `O orçamento nº ${numero} já está "${nova}".`);
      await conn.execute('UPDATE ped_orc SET SITUACAO = ? WHERE NUMERO = ? AND TIPO = ?', [nova, numero, 'Orçamento']);
      await auditarDoc(conn, req, 'orcamento_situacao', 'Orçamento', numero, { cliente: linhas.cab.RAZAO_SOCIAL, de: antes, para: nova });
      return { ok: true };
    });
    if (r) res.json({ ok: true, tipo: 'Orçamento', numero, situacao: nova });
  });

  // mudar a situação do pedido (menu do botão direito da lista). Entregue/Retirado gravam DATA_ENTREGA = hoje, como Pedido_Entregue/Pedido_Retirado do VB;
  // sair de Entregue/Retirado limpa a data. Com `manterData: true` a DATA_ENTREGA que já está gravada NÃO é tocada (o usuário escolhe na tela).
  // Pedido Cancelado não muda por aqui. Entregue/Retirado encerra junto (na mesma transação) as entregas que esperavam; o resto da fila
  // acompanha pela varredura quando o usuário abre Entregas ou clica em Atualizar numa lista (Pronto entra; sair de Pronto antes de agendar
  // cancela; voltar de Entregue/Retirado reabre as encerradas). Nada roda sozinho em segundo plano (decisão do dono, 2026-11-11).
  const SITUACOES_MUDAR = ['Em Produção', 'Pronto', 'Entregue', 'Retirado'];
  rota('post', '/ped_orc/:tipo/:numero/situacao', ['pedidos.situacao'], async (req, res) => {
    const alvo = validarAlvo(req, res); if (!alvo) return;
    if (alvo.tipo !== 'Pedido') return res.status(400).json({ error: 'Só pedidos têm situação (Em Produção, Pronto, Entregue, Retirado).' });
    const nova = String((req.body || {}).situacao ?? '');
    if (!SITUACOES_MUDAR.includes(nova)) return res.status(400).json({ error: `Situação inválida. Use: ${SITUACOES_MUDAR.join(', ')}.` });
    const manterData = (req.body || {}).manterData === true;
    // `usarDataPronto: true` (só Entregue/Retirado): a data de entrega passa a ser a data de pronto do pedido (DATA_PRONTO), não a de hoje
    const usarDataPronto = (req.body || {}).usarDataPronto === true && (nova === 'Entregue' || nova === 'Retirado');
    // `dataEntrega: 'AAAA-MM-DD'` (só Entregue/Retirado): o usuário escolheu a data; precisa ser válida e não pode ser futura
    const escolhida = (nova === 'Entregue' || nova === 'Retirado') && (req.body || {}).dataEntrega !== undefined ? validarData((req.body || {}).dataEntrega) : null;
    if ((nova === 'Entregue' || nova === 'Retirado') && (req.body || {}).dataEntrega !== undefined && !escolhida) return res.status(400).json({ error: 'Data de entrega inválida.' });
    if (escolhida && escolhida > hojeLocal()) return res.status(400).json({ error: 'A data de entrega não pode ser futura.' });
    // Várias entregas por pedido (decisão do dono): marcar Entregue/Retirado à mão com entrega ainda aberta AVISA, não bloqueia.
    // Sem `confirmarEntregasAbertas: true` a resposta é 409 com { aviso: 'entregas_abertas', entregasAbertas: n, entregasEncerrar: a,
    // entregasEmCurso: b } e nada é gravado; a tela pergunta e reenvia com a confirmação (auditada à parte: pedido_situacao_entregas_abertas).
    // Aberta = A programar, Agendada, Em rota, Ocorrência ou Enviada. Confirmado (2026-11-11, "pedido entregue não tem o que entregar"):
    // na MESMA transação, as A programar/Agendada/Ocorrência são encerradas como concluídas do tipo do pedido (evento 'encerrada');
    // Em rota/Enviada continuam abertas (a carga está com o motorista/transportadora: ele conclui ou a equipe cancela).
    const confirmarAbertas = (req.body || {}).confirmarEntregasAbertas === true;
    let dataEntrega = null;
    const r = await emTransacao(pool, res, 'POST /ped_orc/situacao', async conn => {
      const linhas = await docParaAcao(conn, req, alvo.tipo, alvo.numero);
      let abertas = [];
      if ((nova === 'Entregue' || nova === 'Retirado') && linhas.cab.SITUACAO !== nova && linhas.cab.SITUACAO !== 'Cancelado') {
        // ped_orc já está travado (docParaAcao): trava as entregas do número depois dele (ordem ped_orc -> web_entregas)
        const [ents] = await conn.execute('SELECT id, status FROM web_entregas WHERE numero = ? FOR UPDATE', [alvo.numero]);
        abertas = ents.filter(e => STATUS_ENCERRAVEIS.includes(e.status) || STATUS_EM_CURSO.includes(e.status));
        if (abertas.length && !confirmarAbertas) {
          const encerrar = abertas.filter(e => STATUS_ENCERRAVEIS.includes(e.status)).length;
          throw new ErroUsuario(409, `O pedido nº ${alvo.numero} tem ${abertas.length} entrega(s) em aberto. Marcar como ${nova} mesmo assim?`,
            { aviso: 'entregas_abertas', entregasAbertas: abertas.length, entregasEncerrar: encerrar, entregasEmCurso: abertas.length - encerrar });
        }
      }
      ({ dataEntrega } = await aplicarSituacaoPedido(conn, req, alvo, linhas.cab, { nova, manterData, usarDataPronto, escolhida }));
      if (abertas.length) {
        const encerradas = await encerrarEntregasDoPedido(conn, { situacao: nova, quem: req.acesso?.nome || '', entregas: abertas });
        await auditarDoc(conn, req, 'pedido_situacao_entregas_abertas', alvo.tipo, alvo.numero,
          { para: nova, entregasAbertas: abertas.length, entregasEncerradas: encerradas });
      }
      return { ok: true };
    });
    if (r) res.json({ ok: true, tipo: alvo.tipo, numero: alvo.numero, situacao: nova, dataEntrega });
  });

  // alterar a DATA DE PRONTO (ped_orc.DATA_PRONTO = "Pronto em" do PDF / data prometida; é o campo "data de entrega" da tela de orçamentos) pelo menu do botão direito.
  // Grava SÓ essa coluna: não muda situação, DATA_ENTREGA nem itens/valores, e não toca em web_entregas (a fila de Entregas só LÊ a data prometida).
  // Pedido exige pedidos.data_pronto (até 2026-11-17 era pedidos.situacao; a migração permissoes_pedidos_acoes deu a nova a quem tinha a antiga);
  // Orçamento exige orcamentos.salvar (quem só tem orcamentos.situacao, ex.: Representante, não edita). Pedido cancelado não muda.
  rota('post', '/ped_orc/:tipo/:numero/data_pronto', [{ algum: ['pedidos.data_pronto', 'orcamentos.salvar'] }], async (req, res) => {
    const alvo = validarAlvo(req, res); if (!alvo) return;
    if (!req.acesso.permissoes.has(alvo.tipo === 'Pedido' ? 'pedidos.data_pronto' : 'orcamentos.salvar')) return res.status(403).json({ error: MSG_SEM_ACESSO });
    const nova = validarData((req.body || {}).dataPronto);
    if (!nova) return res.status(400).json({ error: 'Data de pronto inválida. Use o formato AAAA-MM-DD.' });
    const r = await emTransacao(pool, res, 'POST /ped_orc/data_pronto', async conn => {
      const linhas = await docParaAcao(conn, req, alvo.tipo, alvo.numero);
      await aplicarDataPronto(conn, req, alvo, linhas.cab, nova);
      return { ok: true };
    });
    if (r) res.json({ ok: true, tipo: alvo.tipo, numero: alvo.numero, dataPronto: nova });
  });

  // Histórico do pedido (menu do botão direito): o que a web registrou em web_auditoria sobre o pedido (situação, data de pronto, cancelamento, desconto, aviso de preço),
  // do mais novo para o mais antigo, até LIMITE_HISTORICO linhas. Somente leitura, SEM dinheiro (o texto é montado em calculo/historico_pedido.js). Mudanças feitas no VB não aparecem.
  // Permissão pedidos.ver + estados do usuário (mesma checagem das rotas de documento).
  rota('get', '/ped_orc/Pedido/:numero/historico', ['pedidos.ver'], async (req, res) => {
    const numero = Number(req.params.numero);
    if (!(Number.isInteger(numero) && numero > 0)) return res.status(400).json({ error: 'Documento inválido.' });
    try {
      const [[cab]] = await pool.execute('SELECT * FROM ped_orc WHERE NUMERO = ? AND TIPO = ?', [numero, 'Pedido']);
      if (!cab) return res.status(404).json({ error: `Pedido nº ${numero} não encontrado.` });
      await conferirEstadosDoCliente(pool, req, cab.RAZAO_SOCIAL);
      const marcas = ACOES_HISTORICO.map(() => '?').join(', ');
      const [linhas] = await pool.execute(`SELECT id, DATE_FORMAT(quando, '%Y-%m-%d %H:%i:%s') AS quando, quem, acao, detalhe FROM web_auditoria WHERE alvo = ? AND acao IN (${marcas}) ORDER BY id DESC LIMIT ${LIMITE_HISTORICO}`,
        [`Pedido ${numero}`, ...ACOES_HISTORICO]);
      res.json({ numero, eventos: montarHistorico(linhas) });
    } catch (err) {
      if (err instanceof ErroUsuario) return res.status(err.status).json({ error: err.message });
      console.error('Erro GET /ped_orc/historico:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  // valores atuais para a janela "Ajustar desconto adicional" (só leitura; uma consulta): subtotal, desconto, total e situações. Mesma permissão do ajuste.
  rota('get', '/ped_orc/:tipo/:numero/desconto', ['pedidos.desconto', 'valores.ver'], async (req, res) => {
    const alvo = validarAlvo(req, res); if (!alvo) return;
    if (alvo.tipo !== 'Pedido') return res.status(400).json({ error: 'O ajuste de desconto vale só para Pedido. Para orçamento, abra para editar.' });
    try {
      const [[cab]] = await pool.execute('SELECT * FROM ped_orc WHERE NUMERO = ? AND TIPO = ?', [alvo.numero, alvo.tipo]);
      if (!cab) return res.status(404).json({ error: `Pedido nº ${alvo.numero} não encontrado.` });
      await conferirEstadosDoCliente(pool, req, cab.RAZAO_SOCIAL);
      res.json({ numero: alvo.numero, cliente: cab.RAZAO_SOCIAL || '', subTotal: parseFloat(cab.SUB_TOTAL) || 0, descontoPct: parseFloat(cab.DESCONTO) || 0,
        total: parseFloat(cab.TOTAL) || 0, financeiro: cab.FINANCEIRO || '', situacao: cab.SITUACAO || '' });
    } catch (err) {
      if (err instanceof ErroUsuario) return res.status(err.status).json({ error: err.message });
      console.error('Erro GET /ped_orc/desconto:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  // ajustar o DESCONTO ADICIONAL de um Pedido já feito (cliente que decide a forma de pagar depois, ex.: à vista), pelo menu do botão direito.
  // Grava SÓ ped_orc.DESCONTO e ped_orc.TOTAL (TOTAL = SUB_TOTAL × (100 − DESCONTO) ÷ 100, ou o total exato digitado); itens, caixa e entrega não mudam.
  // Corpo: { descontoPct } ou { totalFinal } + { conferencia: { descontoPct, total } } (o que a tela viu; mudou no meio = 409). Cancelado e Recebido são recusados.
  // Permissão própria pedidos.desconto + valores.ver (até 2026-11-17 era orcamentos.criar; a migração permissoes_pedidos_acoes deu a nova a quem
  // tinha a antiga). Audita desconto_adicional_alterado (antes e depois).
  rota('post', '/ped_orc/:tipo/:numero/desconto', ['pedidos.desconto', 'valores.ver'], async (req, res) => {
    const alvo = validarAlvo(req, res); if (!alvo) return;
    if (alvo.tipo !== 'Pedido') return res.status(400).json({ error: 'O ajuste de desconto vale só para Pedido. Para orçamento, abra para editar.' });
    const b = req.body || {};
    const conf = b.conferencia;
    if (!conf || isNaN(DescontoPedido.numeroBR(conf.descontoPct)) || isNaN(DescontoPedido.numeroBR(conf.total))) return res.status(400).json({ error: 'Reabra o ajuste: faltam os valores vistos na tela.' });
    const r = await emTransacao(pool, res, 'POST /ped_orc/desconto', async conn => {
      const { cab } = await docParaAcao(conn, req, alvo.tipo, alvo.numero);
      if (String(cab.SITUACAO || '') === 'Cancelado') throw new ErroUsuario(409, `O pedido nº ${alvo.numero} está cancelado e não muda de desconto.`);
      if (String(cab.FINANCEIRO || '').trim().toLowerCase() === 'recebido') {
        throw new ErroUsuario(409, `O pedido nº ${alvo.numero} já está como Recebido: mudar o total agora desencontra o caixa. Ajuste o financeiro antes.`);
      }
      const sub = parseFloat(cab.SUB_TOTAL) || 0, descAtual = parseFloat(cab.DESCONTO) || 0, totalAtual = parseFloat(cab.TOTAL) || 0;
      if (Math.abs(descAtual - DescontoPedido.numeroBR(conf.descontoPct)) > 0.00005 || Math.abs(totalAtual - DescontoPedido.numeroBR(conf.total)) > 0.004) {
        throw new ErroUsuario(409, `O pedido nº ${alvo.numero} foi alterado por outra pessoa. Feche e abra o ajuste de novo.`, { erro: 'alterado' });
      }
      const c = DescontoPedido.calcular({ subTotal: sub, descontoPct: b.descontoPct, totalFinal: b.totalFinal });
      if (!c.ok) throw new ErroUsuario(400, c.erro);
      if (c.total === DescontoPedido.arred2(totalAtual) && Math.abs(c.descontoPct - descAtual) < 0.00005) throw new ErroUsuario(409, `O pedido nº ${alvo.numero} já está com esse desconto.`);
      await conn.execute('UPDATE ped_orc SET DESCONTO = ?, TOTAL = ? WHERE NUMERO = ? AND TIPO = ?', [c.descontoPct, c.total, alvo.numero, alvo.tipo]);
      await auditarDoc(conn, req, 'desconto_adicional_alterado', alvo.tipo, alvo.numero, { cliente: cab.RAZAO_SOCIAL, modo: c.modo, subTotal: sub,
        de: { descontoPct: descAtual, total: totalAtual }, para: { descontoPct: c.descontoPct, total: c.total } });
      return { ok: true, subTotal: sub, descontoPct: c.descontoPct, total: c.total, totalAnterior: totalAtual };
    });
    if (r) res.json({ ...r, tipo: alvo.tipo, numero: alvo.numero });
  });

  // excluir: apaga o cabeçalho e todas as linhas do documento (mesmas tabelas que o salvar regrava); sem desfazer
  rota('delete', '/ped_orc/:tipo/:numero', ['pedidos.excluir'], async (req, res) => {
    const alvo = validarAlvo(req, res); if (!alvo) return;
    const r = await emTransacao(pool, res, 'DELETE /ped_orc', async conn => {
      const linhas = await docParaAcao(conn, req, alvo.tipo, alvo.numero);
      const resumo = { cliente: linhas.cab.RAZAO_SOCIAL, data: String(linhas.cab.DATA || '').slice(0, 10), total: linhas.cab.TOTAL, situacao: linhas.cab.SITUACAO, financeiro: linhas.cab.FINANCEIRO,
        itens: linhas.lista.length };
      for (const tabela of TABELAS_ITENS) await conn.execute(`DELETE FROM ${tabela} WHERE NUMERO = ? AND TIPO = ?`, [alvo.numero, alvo.tipo]);
      // fotografias de produto pronto (fora de TABELAS_ITENS): o excluir sempre as leva junto, com ou sem item 'Produto pronto' na lista,
      // para não deixar sobra para o número reaproveitado (ação rara; a ida ao banco a mais não pesa)
      await conn.execute('DELETE FROM web_pp_itens WHERE NUMERO = ? AND TIPO = ?', [alvo.numero, alvo.tipo]);
      await conn.execute('DELETE FROM web_puxador_posicao WHERE NUMERO = ? AND TIPO = ?', [alvo.numero, alvo.tipo]);
      await conn.execute('DELETE FROM web_item_desenhos WHERE tipo = ? AND numero = ?', [alvo.tipo, alvo.numero]);
      if (alvo.tipo === 'Pedido') for (const tabela of ['vidros', 'perfis']) await conn.execute(`DELETE FROM ${tabela} WHERE NUMERO = ?`, [alvo.numero]);
      // Entregas: o NUMERO é reaproveitado (MAX+1), então a entrega do pedido excluído sai junto, na mesma transação
      // (só exclusão feita pela web passa por aqui; exclusão feita direto no VB não limpa web_entregas).
      if (alvo.tipo === 'Pedido') {
        await liberarPlanosDoPedido(conn, alvo.numero, req.acesso?.nome || '', { excluindo: true });   // plano de corte: idem; o conferido fica de histórico, mas solto do número (reaproveitado)
        await liberarPlanosVidroDoPedido(conn, alvo.numero, req.acesso?.nome || '', { excluindo: true });   // plano de corte de vidros: idem
        await apagarEtapasDoPedido(conn, alvo.numero, req.acesso?.nome || req.usuario?.nome || '');   // etapas de produção: o número é reaproveitado, as etapas e o histórico saem juntos
        const [entregas] = await conn.execute('SELECT id FROM web_entregas WHERE numero = ? FOR UPDATE', [alvo.numero]);
        for (const { id } of entregas) {
          await conn.execute('DELETE FROM web_entrega_anexos WHERE entrega_id = ?', [id]);
          await conn.execute('DELETE FROM web_entrega_itens WHERE entrega_id = ?', [id]); // itens da entrega (entrega parcial)
          await conn.execute('DELETE FROM web_entrega_checklist WHERE entrega_id = ?', [id]); // edição do checklist externo da entrega
          await conn.execute('DELETE FROM web_entrega_eventos WHERE entrega_id = ?', [id]);
          await conn.execute('DELETE FROM web_entregas WHERE id = ?', [id]);
        }
        await conn.execute('DELETE FROM web_entrega_sobras_encerradas WHERE numero = ?', [alvo.numero]); // sobra encerrada do pedido dividido
        if (entregas.length) {
          await conn.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)',
            [agoraLocal(), req.acesso?.nome || req.usuario?.nome || '', 'entrega_removida_com_pedido', String(alvo.numero), JSON.stringify({ entregaIds: entregas.map(e => e.id) })]);
        }
      }
      await conn.execute('DELETE FROM ped_orc WHERE NUMERO = ? AND TIPO = ?', [alvo.numero, alvo.tipo]);
      await auditarDoc(conn, req, 'documento_excluido', alvo.tipo, alvo.numero, resumo);
      return { ok: true };
    });
    if (r) res.json({ ok: true, tipo: alvo.tipo, numero: alvo.numero });
  });
}

module.exports = { pecasDoItem, registrarPedOrc, lerSistemaCorrer, lerDocumento, gruposDoItem, ErroItem, FRENTES_PORTA, MAX_QTD_ITEM, auditarDoc, conferirEstadosDoCliente, docParaAcao, aplicarSituacaoPedido, aplicarDataPronto };
