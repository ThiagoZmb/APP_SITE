const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const pdfPedOrc = require('./pdf/ped_orc');
const { carregarCabecalhoPedOrc, carregarCorpoPedOrc } = require('./pdf/carregar_ped_orc');
const { criarAcesso } = require('./seguranca/acesso');
const { criarSessoes } = require('./seguranca/sessoes');
const { opcoesSsl } = require('./seguranca/mysql_ssl');
const { criarRegistro } = require('./seguranca/rotas');
const { tratadorDeErros } = require('./seguranca/erros');
const { comRepeticao, criarPortao, descobrirIpDeSaida } = require('./seguranca/subida');
const { criarLimiteLogin, HASH_FALSO, CUSTO_BCRYPT } = require('./seguranca/login_limite');
const { bcryptLimitado, ErroOcupado, responderOcupado } = require('./seguranca/limite_bcrypt');
const { chaveAdminConfere, limitadorAdmin } = require('./seguranca/chave_admin');
const { redeDeValores, semValores, preservarValores, podeVerValores } = require('./seguranca/valores');
const { filtroEstados } = require('./seguranca/acesso');
const { acrescentarPermissoesFuncionarioDocumentos, acrescentarPermissoesCompras, acrescentarPermissoesAdministrativo, acrescentarPermissoesIndicadores, acrescentarPermissoesEtapas, acrescentarPermissoesPerfisDesenho, acrescentarPermissoesProdutosDependencias, semearPerfilSecoes, acrescentarPermissoesChecklist, acrescentarPermissoesPortal, acrescentarPermissoesOrcSituacao, instalarTabelas, migrarAcessos, garantirAdministrador, acrescentarPermissoesEstoque, acrescentarPermissoesEntregas, acrescentarPermissoesPedOrc, acrescentarPermissoesPrecos, acrescentarPermissoesPrecosGravar, acrescentarPermissoesCancelarExcluir, acrescentarPermissoesSituacao, acrescentarPermissoesCadastros, acrescentarPermissoesTintas, acrescentarPermissoesNotas, acrescentarPermissoesComprasNfe, acrescentarPermissoesPesos, acrescentarPermissoesDanfe, acrescentarPermissoesGestao, acrescentarPermissoesCorte, acrescentarPermissoesAtendimento, acrescentarPermissoesChecklistEntregas, acrescentarPermissoesEntregasAcoes, acrescentarPermissoesPedidosAcoes, acrescentarPermissoesTarefasAdmin, acrescentarPermissoesEpi, acrescentarPermissoesProdutosProntos, acrescentarPermissoesKitsCorrer, acrescentarPermissoesAmbientes, acrescentarPermissoesAcabamentos, acrescentarPermissoesMoveisBiblioteca } = require('./seguranca/instalacao');
const { limparPortal } = require('./portal/limpeza');
const { criarMedidor } = require('./desempenho/medidor');
const { lerConfigPortal, avisarPortalDesativado } = require('./portal/config');
const { criarSessoesPortal } = require('./portal/sessoes');
const { criarAcessoPortal } = require('./portal/acesso');
const { cabecalhosPortal } = require('./portal/cabecalhos');
const { criarOpcoesCors } = require('./portal/cors');
const { registrarAdmin } = require('./rotas/admin');
const { registrarPortalAdmin } = require('./rotas/portal_admin');
const { registrarPortalAuth } = require('./rotas/portal_auth');
const { registrarPortalPedidos } = require('./rotas/portal_pedidos');
const { registrarPortalFinanceiro } = require('./rotas/portal_financeiro');
const { registrarPortalDocumentos } = require('./rotas/portal_documentos');
const { registrarPortalUsuarios } = require('./rotas/portal_usuarios');
const { criarCripto } = require('./portal/cripto');
const { criarEmail } = require('./portal/email');
const { registrarEstoqueMovimentos } = require('./rotas/estoque_movimentos');
const { registrarPedidosCompra } = require('./rotas/pedidos_compra');
const { aCaminhoPorProduto } = require('./rotas/pedidos_compra_banco');
const { registrarEstoqueQr } = require('./rotas/estoque_qr');
const { registrarEstoqueImagem, temImagemEstoque, apagarImagemEstoque } = require('./rotas/estoque_imagem');
const { emTransacao } = require('./rotas/transacao');
const { registrarRegras } = require('./rotas/regras');
const { registrarEstoqueAnalises } = require('./rotas/estoque_analises');
const composicaoPedido = require('./calculo/composicao_pedido');
const coresRegra = require('./calculo/cores');
const { carregarComposicao } = require('./calculo/composicao_documentos');
const { criarLeitor, lerCliente, calcularPrecoItem, precoComAcessorios, precificarAcessorios, precoSerralheria, ErroPreco, ErroCadastro, novoRastro, leitorRegistrado } = require('./calculo/precos');
const { registrarPedOrc } = require('./rotas/ped_orc');
const { registrarEntregas, sincronizarFila } = require('./rotas/entregas');
const { statusNaLista } = require('./calculo/entregas');
const { juntarBancos } = require('./calculo/fluxo_bancos');
const { juntarEntregaPrincipal, colunasQtdEntregas } = require('./rotas/entregas_resumo');
const { registrarCalendario } = require('./rotas/calendario');
const { registrarIndicadores } = require('./rotas/indicadores');
const { registrarTotalPeriodo } = require('./rotas/total_periodo');
const { registrarEtapasProducao } = require('./rotas/etapas_producao');
const { registrarFornecedores } = require('./rotas/fornecedores');
const { registrarTintas } = require('./rotas/tintas');
const { registrarProdutosProntos, lerModelo } = require('./rotas/produtos_prontos');
const { registrarKitsCorrer } = require('./rotas/kits_correr');
const { registrarMoveis } = require('./rotas/moveis');
const { registrarAmbientes } = require('./rotas/ambientes');
const { registrarAparencias } = require('./rotas/aparencias');
const { calcularProdutoPronto, FRENTE_PP } = require('./calculo/pp_motor');
const { registrarPesos } = require('./rotas/pesos');
const { registrarDanfe } = require('./rotas/danfe');
const { registrarChecklist } = require('./rotas/checklist');
const { registrarSerralheria } = require('./rotas/serralheria');
const { registrarMinhaSemana } = require('./rotas/minha_semana');
const { registrarSemanaAdmin } = require('./rotas/semana_admin');
const { registrarAlarmes } = require('./rotas/alarmes');
const { registrarEntregaChecklist } = require('./rotas/entrega_checklist');
const { registrarFluxoVarios } = require('./rotas/fluxo_varios');
const { registrarPerfilSecoes } = require('./rotas/perfil_secoes');
const { registrarProdutosDependencias } = require('./rotas/produtos_dependencias');
const { registrarPesoItens } = require('./rotas/peso_itens');
const { registrarNotas } = require('./rotas/notas_fiscais');
const { registrarImportacaoNotas } = require('./rotas/notas_importacao');
const { registrarImportacaoPesos } = require('./rotas/pesos_importacao');
const { registrarGestao } = require('./rotas/gestao');
const { criarDisparador: criarMarcadorAtrasados } = require('./rotas/recebimentos_atrasados');
const { registrarCorte } = require('./rotas/corte');
const { registrarCorteVidros } = require('./rotas/corte_vidros');
const { registrarFuncionarios } = require('./rotas/funcionarios');
const { registrarEpis } = require('./rotas/epis');
const { registrarCustos } = require('./rotas/custos');
const { registrarPrecosFormacao } = require('./rotas/precos_formacao');
const { registrarEtiquetas } = require('./rotas/etiquetas');
const { registrarLeituraPdf } = require('./leitura/rotas');
const { registrarLeituraImagemPerfil } = require('./leitura/perfil_imagem');

const app = express();
// Render fica atrás de proxy: sem isto, req.ip seria o IP do proxy e o limite de login
// valeria para todos os usuários juntos. TRUST_PROXY_HOPS permite ajustar sem mudar código.
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 1));
const PORT = process.env.PORT || 3000;

// ================= VALIDAÇÃO DE AMBIENTE =================
const JWT_SECRET = process.env.JWT_SECRET;
// nos testes automáticos o banco é simulado, então só o JWT_SECRET é obrigatório
const OBRIGATORIAS = process.env.NODE_ENV === 'test' ? [] : ['DB_HOST', 'DB_USER', 'DB_PASS', 'DB_NAME'];
const faltando = OBRIGATORIAS.filter(k => !process.env[k]);
if (!JWT_SECRET || faltando.length > 0) {
  console.error('FATAL: variáveis de ambiente ausentes:', [...faltando, ...(JWT_SECRET ? [] : ['JWT_SECRET'])]);
  process.exit(1);
}

// TLS opcional (DB_SSL=1); padrão desligado. Falha ao ler o certificado = FATAL, sem o caminho na mensagem.
let sslBanco;
try {
  sslBanco = opcoesSsl();
} catch (e) {
  console.error('FATAL:', e.message);
  process.exit(1);
}

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  port: parseInt(process.env.DB_PORT || '3306', 10),
  database: process.env.DB_NAME,
  connectionLimit: 10,
  waitForConnections: true,
  dateStrings: true,
  multipleStatements: false,
  // Conexões quentes: o mysql2 fecha a conexão parada há 60 s (idleTimeout padrão) e a próxima requisição paga uma conexão nova, ~1 s
  // a ~190 ms de ida e volta até o HostGator (wait_timeout dele = 3600 s). 20 min fica bem antes do corte do servidor; o keep-alive
  // TCP evita que o caminho (NAT/firewall) derrube uma conexão ociosa sem avisar.
  idleTimeout: 20 * 60 * 1000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  ssl: sslBanco
});

// Medidor de desempenho (desempenho/medidor.js): conta consultas e tempo no banco por requisição e, no log do Render, mostra só as
// requisições lentas, o resumo por hora e a ida e volta ao banco. Nunca nos testes (eles trocam os métodos do pool).
const medidor = process.env.NODE_ENV === 'test' ? null : criarMedidor();
if (medidor) medidor.instrumentarPool(pool);

app.use(helmet());
// Configuração do portal do cliente: lida uma vez; sem ela o portal responde 503 e o resto não muda.
const configPortal = lerConfigPortal();
avisarPortalDesativado(configPortal);
app.use(cors(criarOpcoesCors(configPortal)));
// Cabeçalhos do portal (páginas e API em /portal): sem cache, sem referrer, CSP estrita (nada de script/estilo inline).
app.use(cabecalhosPortal);
// o arquivo de ambiente do 3D passa de 100 KB: leitor próprio, antes do geral (o limite do arquivo é conferido na rota)
app.use('/ambientes', express.json({ limit: '300kb' }));
app.use(express.json({ limit: '100kb' }));
if (medidor) app.use(medidor.middleware); // depois do express.json: a leitura do corpo perde o contexto da requisição
// Portão da subida (seguranca/subida.js): só fecha quando o servidor sobe de verdade (iniciar); nos testes fica sempre aberto.
const portaoBanco = criarPortao();
app.use(portaoBanco.middleware);
// Páginas do portal (login, convite, termo, início) na mesma origem da API. Só GET/HEAD; arquivo inexistente segue para as
// rotas (/portal/api/*) e depois 404. cacheControl desligado: vale o no-store de cabecalhosPortal (o static poria max-age=0).
app.use('/portal', express.static(path.join(__dirname, 'portal', 'public'), {
  index: false, dotfiles: 'deny', redirect: false, fallthrough: true, cacheControl: false
}));

// ================= RATE LIMIT =================
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { success: false, message: 'Muitas tentativas. Aguarde 15 minutos.' },
  standardHeaders: true,
  legacyHeaders: false
});

// ================= JWT + ACESSO =================
// O token só identifica o usuário (v: 2). Perfil, permissões, estados e se está
// ativo vêm do banco a cada requisição (cache de 60 s, limpo pela administração).
const acesso = criarAcesso({ pool });
const sessoes = criarSessoes({ pool });
// Sessões do portal do cliente: tabela, cookie e guardas próprios (não reaproveitam os de funcionário).
const sessoesPortal = criarSessoesPortal({ pool });
const acessoPortal = criarAcessoPortal({ pool, sessoes: sessoesPortal, config: configPortal });
// Envio do convite do portal por e-mail: criado uma vez (sem SMTP configurado, a equipe copia o link à mão).
const emailPortal = criarEmail({ smtp: configPortal.smtp });

// Hash bcrypt completo (versão, custo e 53 caracteres); texto puro de 60 caracteres não passa.
const REGEX_HASH_BCRYPT = /^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/;
const ehHashBcrypt = v => typeof v === 'string' && REGEX_HASH_BCRYPT.test(v);

function gerarToken(usuario, sid) {
  return jwt.sign(
    { id: usuario.CODIGO, nome: usuario.NOME, v: 2, tipo: 'funcionario', sid },
    JWT_SECRET,
    { expiresIn: '8h', issuer: 'elegance-api' }
  );
}
const resumoAcesso = a => ({ perfil: a.perfil, permissoes: [...a.permissoes], estados: a.estados, inatividadeMin: a.inatividadeMin || null, restrito: !!a.restricao });

async function autenticar(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Não autenticado' });
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET, { issuer: 'elegance-api' });
  } catch {
    return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  }
  if (payload.v !== 2) return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  // Token de outro tipo (ex.: cliente do portal) nunca vale aqui; sem `tipo` também é recusado.
  if (payload.tipo !== 'funcionario') return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  // Sessão conferida no banco (chave primária) com cache de 30 s só dos resultados certos (seguranca/sessoes.js): logout e troca de senha
  // limpam o cache na hora, então continuam valendo na hora.
  // Token sem `sid` (emitido antes das sessões) é recusado.
  try {
    if (!(await sessoes.valida(payload.sid, payload.id))) return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
    req.sid = payload.sid;
    req.acesso = await acesso.carregar(payload.id);
  } catch (err) {
    console.error('Erro ao carregar acesso:', err.code || 'sem código');
    return res.status(500).json({ error: 'Erro de servidor' });
  }
  if (req.acesso && req.acesso.bloqueio) return res.status(401).json({ error: req.acesso.bloqueio.mensagem, bloqueio: req.acesso.bloqueio.motivo });
  if (!req.acesso || !req.acesso.ativo) return res.status(401).json({ error: 'Sessão encerrada. Faça login novamente.' });
  req.user = { id: payload.id, nome: req.acesso.nome, cargo: req.acesso.cargo };
  next();
}
const registro = criarRegistro(app, {
  autenticado: [autenticar, redeDeValores],
  portalPublico: [acessoPortal.portalAtivo],
  portalAutenticado: [acessoPortal.portalAtivo, acessoPortal.portalAutenticar]
});
// Estados (região) do usuário decidem o filtro — o navegador não consegue ampliar.
// Sem restrição, o ?estado= da tela ainda pode filtrar; com restrição, só os estados dele.
function condicaoEstado(req, coluna) {
  const f = filtroEstados(req, coluna);
  if (f.sql) return f;
  const pedido = String(req.query?.estado || '').trim().toUpperCase();
  return pedido ? { sql: `${coluna} = ?`, params: [pedido] } : { sql: '', params: [] };
}
// cliente fora dos estados do usuário → 403 (true = bloqueado e resposta já enviada)
function foraDosEstados(req, res, estadoDoCliente) {
  const estados = req.acesso?.estados || [];
  if (!estados.length || estados.includes(String(estadoDoCliente || '').trim().toUpperCase())) return false;
  res.status(403).json({ error: 'Acesso restrito' });
  return true;
}
const JOIN_CLIENTE = 'INNER JOIN cadastro_clientes c ON p.RAZAO_SOCIAL = c.RAZAO_SOCIAL';

// Gravação em cliente: o cliente atual — e, ao salvar, o estado novo — precisam estar nos estados do usuário.
function clienteNosEstados({ verificarEstadoNovo = false } = {}) {
  return async (req, res, next) => {
    if (!(req.acesso?.estados || []).length) return next();
    try {
      const codigo = parseInt(req.body?.codigo, 10) || 0;
      const [r] = codigo ? await pool.execute('SELECT ESTADO FROM cadastro_clientes WHERE CODIGO = ? LIMIT 1', [codigo]) : [[]];
      if (r.length && foraDosEstados(req, res, r[0].ESTADO)) return;
      if (verificarEstadoNovo && foraDosEstados(req, res, req.body?.estado)) return;
      next();
    } catch (err) {
      console.error('Erro ao conferir o estado do cliente:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  };
}

// Gravação sem `valores.ver`: os campos de valor vêm do banco, nunca da tela.
// Registro novo: com `mensagemNovo` é recusado (403); sem ela, os valores entram zerados.
//   mapa = { campoDoCorpo: 'COLUNA_NO_BANCO' }
function preservarDoBanco({ sql, chave, mapa, mensagemNovo }) {
  const campos = Object.keys(mapa);
  return async (req, res, next) => {
    if (podeVerValores(req)) return next();
    try {
      const corpo = req.body || {};
      const id = chave(corpo);
      const [linhas] = id ? await pool.execute(sql, [id]) : [[]];
      if (!linhas.length) {
        if (mensagemNovo) return res.status(403).json({ error: mensagemNovo });
        req.body = preservarValores(req, corpo, Object.fromEntries(campos.map(c => [c, 0])), campos);
      } else {
        req.body = preservarValores(req, corpo, Object.fromEntries(campos.map(c => [c, linhas[0][mapa[c]]])), campos);
      }
      next();
    } catch (err) {
      console.error('Erro ao preservar valores:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  };
}

// ================= LOGIN =================
const limiteLogin = criarLimiteLogin();
// recebimentos A Receber vencidos -> Atrasado (escrita em fluxo_de_caixa do VB); no máx. 1x por hora, sem await
const marcarAtrasados = criarMarcadorAtrasados(pool);
// Varredura da fila de Entregas SÓ por ação do usuário (decisão do dono, 2026-11-11: nada roda sozinho por tempo nem em segundo plano):
// o botão "Atualizar" das listas manda ?varrer=1 e a rota varre ANTES de montar a lista, aguardando. Falha da varredura não derruba a lista.
// Assim mudanças feitas pelo VB (ex.: pedido Retirado) chegam a web_entregas; entre um clique e outro vale a projeção statusNaLista.
async function varrerSePedido(req) {
  if (req.query.varrer !== '1') return;
  try { await sincronizarFila(pool); } catch (err) { console.error('Erro na varredura de entregas (Atualizar):', err?.code || 'sem código'); }
}
// Nome tentado em forma canônica (o MySQL, utf8mb4_unicode_ci, ignora caixa, acento, largura e invisíveis).
const nomeCanonico = s => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[­​-‏⁠﻿]/g, '').toLowerCase().trim();
// Auditoria do login: quem = nome da conta no banco, ou '(inexistente)' (o texto digitado pode ser
// uma senha, nunca é gravado; nome inexistente vai só como HMAC curto para agrupar tentativas).
// detalhe só com IP. Falha ao gravar não derruba o login.
async function auditarLogin(acao, user, ip, nomeDigitado) {
  try {
    const detalhe = { ip };
    if (!user) detalhe.nome = crypto.createHmac('sha256', JWT_SECRET).update(nomeCanonico(nomeDigitado)).digest('hex').slice(0, 12);
    await pool.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (NOW(), ?, ?, ?, ?)',
      [user ? String(user.NOME).slice(0, 100) : '(inexistente)', acao, '', JSON.stringify(detalhe)]);
  } catch (err) {
    console.error('Erro ao auditar o login:', err.code || 'sem código');
  }
}
registro.publica('post', '/login', loginLimiter, async (req, res) => {
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!username || !password || username.length > 100 || password.length > 200) {
    return res.status(400).json({ success: false, message: 'Usuário ou senha inválidos.' });
  }
  try {
    // o SELECT vem antes do limite: o banco resolve a equivalência de nomes (Caio = Cáio = Ｃａｉｏ)
    const [rows] = await pool.execute(
      'SELECT CODIGO, NOME, RAZAO_SOCIAL, CARGO, SENHA FROM cliente_usuarios WHERE NOME = ? LIMIT 1',
      [username]
    );
    const user = rows[0];
    const chave = user ? 'c:' + user.CODIGO : 'n:' + nomeCanonico(username);
    const bloqueio = limiteLogin.bloqueado(chave);
    if (bloqueio.bloqueado) {
      await auditarLogin('login_bloqueado', user, req.ip, username);
      res.set('Retry-After', String(bloqueio.segundos));
      return res.status(429).json({ success: false, message: 'Muitas tentativas para este usuário. Aguarde alguns minutos.' });
    }
    // sempre compara (hash falso se não existe ou se a senha gravada não é bcrypt): o tempo não revela a conta
    const hashReal = user && ehHashBcrypt(user.SENHA) ? user.SENHA : null;
    const senhaOk = await bcryptLimitado.compare(password, hashReal || HASH_FALSO);
    if (!hashReal || !senhaOk) {
      limiteLogin.falhou(chave);
      await auditarLogin('login_falha', user, req.ip, username);
      return res.status(401).json({ success: false, message: 'Usuário ou senha inválidos.' });
    }
    limiteLogin.limpar(chave);
    const a = await acesso.carregar(user.CODIGO);
    if (!a || !a.ativo) {
      await auditarLogin('login_negado', user, req.ip, username);
      return res.status(403).json({ success: false, message: a && a.bloqueio ? a.bloqueio.mensagem : 'Acesso à web não liberado. Fale com o administrador.' });
    }
    const sid = await sessoes.criar(user.CODIGO, req.ip);
    await auditarLogin('login_ok', user, req.ip, username);
    marcarAtrasados(); // sem await: não atrasa nem derruba o login (a função nunca lança)
    res.json({
      success: true,
      token: gerarToken(user, sid),
      user: { nome: user.NOME, empresa: user.RAZAO_SOCIAL, cargo: user.CARGO },
      acesso: resumoAcesso(a)
    });
  } catch (err) {
    if (err instanceof ErroOcupado) return responderOcupado(res, 'login'); // limite global de bcrypt: não conta como falha de senha
    console.error('Erro no login:', err.code || 'sem código');
    res.status(500).json({ success: false, message: 'Erro de servidor.' });
  }
});

// ================= LOGOUT =================
// Revoga a sessão do token. Token inválido, expirado ou já revogado nem chega aqui (401 do autenticar).
registro.rota('post', '/logout', [], async (req, res) => {
  try {
    await sessoes.revogar(req.sid);
    res.json({ ok: true });
  } catch (err) {
    console.error('Erro no logout:', err.code || 'sem código');
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ================= VERIFICAÇÃO DE SESSÃO =================
registro.rota('get', '/auth/verify', [], (req, res) => {
  res.json({ valid: true, user: { nome: req.user.nome, cargo: req.user.cargo }, acesso: resumoAcesso(req.acesso) });
});

// Datas de pronto/entrega: a coluna pode ser DATE/DATETIME ou texto "dd/mm/aaaa" (herança do VB).
// DATE_FORMAT em texto "dd/mm/aaaa" gera datas absurdas, então normalizamos aqui.
function dataBRSegura(v) {
  const t = String(v ?? '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  // ano < 1900 = data vazia (o VB grava 01/01/0001, o DateTime.MinValue do .NET)
  if (m) return Number(m[1]) < 1900 ? '' : `${m[3]}/${m[2]}/${m[1]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (m) return Number(m[3]) < 1900 ? '' : `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;
  return '';
}
const comDatasSeguras = rows => rows.map(r => ({ ...r, prontoEm: dataBRSegura(r.prontoEm), dataEntrega: dataBRSegura(r.dataEntrega) }));

// Ícones da lista do Início (Perfil, Vidro, Serralheria, Pintura): 4 leituras por tipo de documento; se falharem, a lista sai sem ícones (nunca derruba a lista)
async function composicaoDosDocumentos(tipo) {
  try {
    return await carregarComposicao(pool, tipo);
  } catch (err) {
    console.error('Erro composição da lista:', err.message);
    return new Map();
  }
}

// entrega do pedido nas listas: UMA linha por pedido (a entrega principal + contagens), mesmo com várias entregas (rotas/entregas_resumo.js)
const ENTREGA_DO_PEDIDO = juntarEntregaPrincipal({ condicao: " AND p.TIPO = 'Pedido'" });

// ================= LISTA ÚNICA (Pedido ou Orçamento) =================
registro.rota('get', '/dados_lista', ['pedidos.ver'], async (req, res) => {
  await varrerSePedido(req); // só com ?varrer=1 (botão Atualizar)
  try {
    const tipo = req.query.tipo === 'Orçamento' ? 'Orçamento' : 'Pedido';
    const est = condicaoEstado(req, 'c.ESTADO');
    const sql = `
      SELECT 
        p.NUMERO as numero, p.RAZAO_SOCIAL as cliente, p.CLIENTE_FINAL as clienteFinal,
        DATE_FORMAT(p.DATA, '%d/%m/%Y') as data,
        CAST(p.DATA_PRONTO AS CHAR) as prontoEm,
        p.TOTAL as valor, p.OBS_GERAL as observacao, p.SITUACAO as situacao,
        p.FINANCEIRO as financeiro,
        CAST(p.DATA_ENTREGA AS CHAR) as dataEntrega,
        en.status as entregaStatus, DATE_FORMAT(en.data_agendada, '%Y-%m-%d') as dataAgendada, ${colunasQtdEntregas()}
      FROM ped_orc p
      ${ENTREGA_DO_PEDIDO}
      ${est.sql ? JOIN_CLIENTE : ''}
      WHERE p.TIPO = ? ${est.sql ? 'AND ' + est.sql : ''}
      ORDER BY p.NUMERO DESC`;
    // a lista e a composição (ícones) não dependem uma da outra: saem juntas (cada ida ao banco custa ~190 ms no Render)
    const [[rows], composicao] = await Promise.all([
      pool.execute(sql, [tipo, ...est.params]),
      composicaoDosDocumentos(tipo)
    ]);
    const comIcones = comDatasSeguras(rows).map(r => ({ ...r, entregaStatus: statusNaLista(r.situacao, r.entregaStatus), ...(composicao.get(Number(r.numero)) || composicaoPedido.SEM_COMPOSICAO) }));
    res.json(semValores(req, comIcones, ['valor']));
  } catch (err) {
    console.error('Erro /dados_lista:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Mantidos por compatibilidade
registro.rota('get', '/dados_pedidos', ['pedidos.ver'], async (req, res) => {
  await varrerSePedido(req); // só com ?varrer=1 (botão Atualizar)
  try {
    const est = condicaoEstado(req, 'c.ESTADO');
    const where = est.sql ? `${JOIN_CLIENTE} WHERE ${est.sql} AND p.TIPO='Pedido'` : `WHERE p.TIPO='Pedido'`;
    const [rows] = await pool.execute(`
      SELECT p.NUMERO as numero, p.RAZAO_SOCIAL as cliente, p.CLIENTE_FINAL as clienteFinal,
             DATE_FORMAT(p.DATA, '%d/%m/%Y') as data, CAST(p.DATA_PRONTO AS CHAR) as prontoEm,
             p.TOTAL as valor, p.OBS_GERAL as observacao, p.SITUACAO as situacao, p.FINANCEIRO as financeiro,
             CAST(p.DATA_ENTREGA AS CHAR) as dataEntrega,
             en.status as entregaStatus, DATE_FORMAT(en.data_agendada, '%Y-%m-%d') as dataAgendada, ${colunasQtdEntregas()}
      FROM ped_orc p ${ENTREGA_DO_PEDIDO} ${where} ORDER BY p.NUMERO DESC`, est.params);
    res.json(semValores(req, comDatasSeguras(rows).map(r => ({ ...r, entregaStatus: statusNaLista(r.situacao, r.entregaStatus) })), ['valor']));
  } catch (err) {
    console.error('Erro /dados_pedidos:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

registro.rota('get', '/dados_pedidos_rj', ['pedidos.ver'], async (req, res) => {
  await varrerSePedido(req); // só com ?varrer=1 (botão Atualizar)
  try {
    const [rows] = await pool.execute(`
      SELECT p.NUMERO as numero, p.RAZAO_SOCIAL as cliente, p.CLIENTE_FINAL as clienteFinal,
             DATE_FORMAT(p.DATA, '%d/%m/%Y') as data, CAST(p.DATA_PRONTO AS CHAR) as prontoEm,
             p.TOTAL as valor, p.OBS_GERAL as observacao, p.SITUACAO as situacao, p.FINANCEIRO as financeiro,
             CAST(p.DATA_ENTREGA AS CHAR) as dataEntrega,
             en.status as entregaStatus, DATE_FORMAT(en.data_agendada, '%Y-%m-%d') as dataAgendada, ${colunasQtdEntregas()}
      FROM ped_orc p
      ${ENTREGA_DO_PEDIDO}
      ${JOIN_CLIENTE}
      WHERE c.ESTADO = 'RJ' AND p.TIPO='Pedido' ${filtroEstados(req, 'c.ESTADO').sql ? 'AND ' + filtroEstados(req, 'c.ESTADO').sql : ''}
      ORDER BY p.DATA DESC`, filtroEstados(req, 'c.ESTADO').params);
    res.json(semValores(req, comDatasSeguras(rows).map(r => ({ ...r, entregaStatus: statusNaLista(r.situacao, r.entregaStatus) })), ['valor']));
  } catch (err) {
    console.error('Erro /dados_pedidos_rj:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ================= CLIENTES =================
registro.rota('get', '/dados_clientes', [{ algum: ['clientes.ver', 'pedidos.ver', 'orcamentos.criar', 'paineis.ver'] }], async (req, res) => {
  try {
    const est = condicaoEstado(req, 'ESTADO');
    const sql = `
      SELECT CODIGO as codigo, RAZAO_SOCIAL as razaoSocial, FANTASIA as fantasia,
             TIPO as tipo, CNPJ_CPF as cnpjCpf, IE_RG as ieRg,
             CEP as cep, ENDERECO as endereco, NUMERO as numero,
             BAIRRO as bairro, CIDADE as cidade, ESTADO as estado,
             SITUACAO as situacao, CONDICAO as condicao,
             CREDITO as credito, DESCONTO as desconto,
             OBSERVACAO as observacao, CONTATO as contato,
             TELEFONE as telefone, EMAIL as email, REPRESENTANTE as representante
      FROM cadastro_clientes ${est.sql ? 'WHERE ' + est.sql : ''}
      ORDER BY RAZAO_SOCIAL ASC`;
    const [rows] = await pool.execute(sql, est.params);
    res.json(semValores(req, rows, ['credito', 'desconto']));
  } catch (err) {
    console.error('Erro /dados_clientes:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Lista leve para seletores: pode ser mantida em cache no navegador durante a sessão.
// O filtro de estados continua vindo do token, nunca da consulta enviada pelo cliente.
registro.rota('get', '/clientes/lista', [{ algum: ['clientes.ver', 'pedidos.ver', 'orcamentos.criar', 'paineis.ver'] }], async (req, res) => {
  try {
    const est = condicaoEstado(req, 'ESTADO');
    const [rows] = await pool.execute(`
      SELECT CODIGO AS codigo, RAZAO_SOCIAL AS razaoSocial, FANTASIA AS fantasia, ESTADO AS estado
      FROM cadastro_clientes ${est.sql ? 'WHERE ' + est.sql : ''}
      ORDER BY RAZAO_SOCIAL ASC`, est.params);
    res.json(rows);
  } catch (err) {
    console.error('Erro /clientes/lista:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// observações do cadastro, para a janela que abre em orcamentos.html ao escolher o cliente
registro.rota('get', '/clientes/observacao/:codigo', [{ algum: ['clientes.ver', 'orcamentos.criar'] }], async (req, res) => {
  try {
    const [r] = await pool.execute('SELECT OBSERVACAO, ESTADO FROM cadastro_clientes WHERE CODIGO = ? LIMIT 1', [req.params.codigo]);
    if (!r.length) return res.status(404).json({ error: 'Cliente não encontrado' });
    if (foraDosEstados(req, res, r[0].ESTADO)) return;
    res.json({ observacao: String(r[0].OBSERVACAO ?? '').trim() });
  } catch (err) {
    console.error('Erro /clientes/observacao:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ================= RANKINGS DOS ÚLTIMOS 12 MESES (só pedidos) =================
// filtro comum: pedidos dos últimos 12 meses, nos estados do usuário; opcional por cliente
function filtroPedidos12m(req) {
  const est = condicaoEstado(req, 'c.ESTADO');
  const cliente = req.query.cliente ? String(req.query.cliente) : null;
  const where = ["p.TIPO = 'Pedido'", 'p.DATA >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)'];
  const params = [];
  if (est.sql) { where.push(est.sql); params.push(...est.params); }
  if (cliente) { where.push('p.RAZAO_SOCIAL = ?'); params.push(cliente); }
  return { join: est.sql ? JOIN_CLIENTE : '', where: where.join(' AND '), params };
}

// Tipos de produto mais vendidos (itens dos pedidos)
registro.rota('get', '/ranking_produtos', [{ algum: ['paineis.ver', 'pedidos.ver', 'clientes.ver'] }, 'administrativo.ver'], async (req, res) => {
  try {
    const f = filtroPedidos12m(req);
    const [rows] = await pool.execute(
      `SELECT COALESCE(NULLIF(TRIM(i.TIPO_PRODUTO), ''), 'Sem tipo') AS nome,
              SUM(i.TOTAL) AS valor, SUM(i.QTD) AS qtd, COUNT(DISTINCT p.NUMERO) AS pedidos
       FROM ped_orc_lista_itens i
       INNER JOIN ped_orc p ON p.NUMERO = i.NUMERO AND p.TIPO = i.TIPO
       ${f.join}
       WHERE ${f.where}
       GROUP BY nome`, f.params);
    res.json(semValores(req, rows.map(r => ({ nome: r.nome, valor: numEstq(r.valor), qtd: numEstq(r.qtd), pedidos: Number(r.pedidos) || 0 })), ['valor']));
  } catch (err) {
    console.error('Erro /ranking_produtos:', err.message);
    res.status(500).json({ error: 'Erro ao calcular os produtos mais vendidos' });
  }
});

// Clientes que mais compraram
registro.rota('get', '/ranking_clientes', [{ algum: ['paineis.ver', 'pedidos.ver', 'clientes.ver'] }, 'administrativo.ver'], async (req, res) => {
  try {
    const f = filtroPedidos12m(req);
    const [rows] = await pool.execute(
      `SELECT p.RAZAO_SOCIAL AS nome, SUM(p.TOTAL) AS valor, COUNT(*) AS pedidos, MAX(p.DATA) AS ultimo
       FROM ped_orc p ${f.join}
       WHERE ${f.where}
       GROUP BY p.RAZAO_SOCIAL`, f.params);
    res.json(semValores(req, rows.map(r => ({ nome: r.nome || '—', valor: numEstq(r.valor), pedidos: Number(r.pedidos) || 0, ultimo: dataBRSegura(r.ultimo) })), ['valor']));
  } catch (err) {
    console.error('Erro /ranking_clientes:', err.message);
    res.status(500).json({ error: 'Erro ao calcular os clientes que mais compraram' });
  }
});

// ================= CADASTRO DE CLIENTES — fiel ao frm_Clientes.vb (equipe interna) =================
const CLASSES_CLIENTE = ['Arquiteto', 'Cliente Final', 'Esquadria', 'Loja Planejados', 'Marcenaria', 'Marmoraria', 'Representante', 'Vidraçaria'];
const listaSimples = async (sql, params = []) => {
  try { const [r] = await pool.execute(sql, params); return r.map(x => x.v).filter(v => v != null && String(v).trim() !== ''); }
  catch { return []; }
};
async function razaoDoCodigo(codigo) {
  const [r] = await pool.execute('SELECT RAZAO_SOCIAL FROM cadastro_clientes WHERE CODIGO = ? LIMIT 1', [codigo]);
  return r.length ? r[0].RAZAO_SOCIAL : null;
}
// razão social do cliente, já respondendo 404/403 quando não existe ou está fora dos estados do usuário
async function razaoPermitida(req, res, codigo) {
  const [r] = await pool.execute('SELECT RAZAO_SOCIAL, ESTADO FROM cadastro_clientes WHERE CODIGO = ? LIMIT 1', [codigo]);
  if (!r.length) { res.status(404).json({ error: 'Cliente não encontrado' }); return null; }
  if (foraDosEstados(req, res, r[0].ESTADO)) return null;
  return r[0].RAZAO_SOCIAL;
}

// Combos do cadastro + próximo código (Contar_Registros)
registro.rota('get', '/clientes/opcoes', ['clientes.ver'], async (req, res) => {
  const [[mx]] = await pool.execute('SELECT MAX(CODIGO) AS m FROM cadastro_clientes').catch(() => [[{ m: 0 }]]);
  res.json({
    proximoCodigo: (parseInt(mx.m, 10) || 0) + 1,
    classes: CLASSES_CLIENTE,
    estados: await listaSimples('SELECT DISTINCT ESTADO AS v FROM cidades ORDER BY ESTADO'),
    representantes: await listaSimples('SELECT REPRESENTANTE AS v FROM representantes ORDER BY REPRESENTANTE'),
    condicoes: await listaSimples("SELECT DISTINCT CONDICAO AS v FROM cadastro_clientes WHERE CONDICAO <> '' ORDER BY CONDICAO")
  });
});
// Cascata Estado → Cidade → Bairro
registro.rota('get', '/clientes/cidades', ['clientes.ver'], async (req, res) => {
  res.json(await listaSimples('SELECT CIDADE AS v FROM cidades WHERE ESTADO = ? ORDER BY CIDADE ASC', [txtEstq(req.query.estado, 10)]));
});
registro.rota('get', '/clientes/bairros', ['clientes.ver'], async (req, res) => {
  res.json(await listaSimples('SELECT BAIRRO AS v FROM bairros WHERE CIDADE = ? ORDER BY BAIRRO ASC', [txtEstq(req.query.cidade, 120)]));
});
// cmb_Representante_SelectedIndexChanged: comissão do representante
registro.rota('get', '/clientes/comissao', ['clientes.ver'], async (req, res) => {
  try {
    const [r] = await pool.execute('SELECT COMISSAO FROM representantes WHERE REPRESENTANTE = ? LIMIT 1', [txtEstq(req.query.representante)]);
    res.json(semValores(req, { comissao: r.length ? numEstq(r[0].COMISSAO) : null }, ['comissao']));
  } catch { res.json({ comissao: null }); }
});

// cmb_Cliente_SelectedIndexChanged: ficha completa
registro.rota('get', '/clientes/item/:codigo', ['clientes.ver'], async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM cadastro_clientes WHERE CODIGO = ? LIMIT 1', [req.params.codigo]);
    if (!rows.length) return res.status(404).json({ error: 'Cliente não encontrado' });
    const r = rows[0];
    if (foraDosEstados(req, res, r.ESTADO)) return;
    const t = k => (r[k] == null ? '' : String(r[k]));
    res.json(semValores(req, {
      codigo: r.CODIGO, tipo: t('TIPO'), razaoSocial: t('RAZAO_SOCIAL'), fantasia: t('FANTASIA'), cnpjCpf: t('CNPJ_CPF'), ieRg: t('IE_RG'),
      endereco: t('ENDERECO'), numero: t('NUMERO'), cep: t('CEP'), bairro: t('BAIRRO'), cidade: t('CIDADE'), estado: t('ESTADO'),
      complemento: t('COMPLEMENTO'), telefone: t('TELEFONE'), contato: t('CONTATO'), email: t('EMAIL'), classe: t('CLASSE'),
      desconto: numEstq(r.DESCONTO), descontoAdicional: numEstq(r.DESCONTO_ADICIONAL), condicao: t('CONDICAO'), medicao: t('MEDICAO'),
      credito: numEstq(r.CREDITO), observacao: t('OBSERVACAO'), comissao: numEstq(r.COMISSAO), representante: t('REPRESENTANTE'),
      fretePortas: numEstq(r.FRETE_PORTAS), freteMetalon: numEstq(r.FRETE_METALON),
      tipoDesconto: t('TIPO_DESCONTO'), situacao: t('SITUACAO'), permissao: t('PERMISSAO')
    }, ['desconto', 'descontoAdicional', 'credito', 'comissao', 'fretePortas', 'freteMetalon']));
  } catch (err) {
    console.error('Erro /clientes/item:', err.message);
    res.status(500).json({ error: 'Erro ao carregar o cliente' });
  }
});

// Salvar: INSERT se o código não existe, senão UPDATE (campos * obrigatórios da tela)
registro.rota('post', '/clientes/salvar', ['clientes.editar'], clienteNosEstados({ verificarEstadoNovo: true }), preservarDoBanco({
  sql: 'SELECT DESCONTO, DESCONTO_ADICIONAL, COMISSAO, FRETE_PORTAS, FRETE_METALON FROM cadastro_clientes WHERE CODIGO = ? LIMIT 1',
  chave: b => parseInt(b.codigo, 10) || 0,
  mapa: { desconto: 'DESCONTO', descontoAdicional: 'DESCONTO_ADICIONAL', comissao: 'COMISSAO', fretePortas: 'FRETE_PORTAS', freteMetalon: 'FRETE_METALON' }
}), async (req, res) => {
  const b = req.body || {};
  const erro = msg => res.status(400).json({ error: msg });
  const d = {
    razao: txtEstq(b.razaoSocial), classe: txtEstq(b.classe, 60), medicao: txtEstq(b.medicao, 60), telefone: txtEstq(b.telefone, 60)
  };
  if (!d.razao) return erro('Favor inserir a Razão Social!');
  if (!d.classe) return erro('Favor escolher a Classe do cliente!');
  if (!d.medicao) return erro('Favor escolher o Tipo de Medição!');
  if (!d.telefone) return erro('Favor inserir o Telefone!');
  const codigo = parseInt(b.codigo, 10) || 0;
  if (!codigo) return erro('Código do cliente inválido.');
  try {
    // Razão Social identifica o cliente nos pedidos e no fluxo de caixa: não pode repetir
    const [dup] = await pool.execute('SELECT CODIGO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? AND CODIGO <> ? LIMIT 1', [d.razao, codigo]);
    if (dup.length) return erro('Já existe outro cliente com esta Razão Social!');
    // REPRESENTANTE tem chave estrangeira para `representantes`: "sem representante" (tela manda vazio) não pode ir como texto vazio.
    // Grava "Nenhum" (como o VB) se existir no cadastro de representantes; senão NULL.
    let representante = txtEstq(b.representante, 120);
    if (!representante) {
      const [nenhum] = await pool.execute('SELECT 1 AS x FROM representantes WHERE REPRESENTANTE = ? LIMIT 1', ['Nenhum']);
      representante = nenhum.length ? 'Nenhum' : null;
    }
    const campos = {
      TIPO: txtEstq(b.tipo, 30), RAZAO_SOCIAL: d.razao, FANTASIA: txtEstq(b.fantasia), CNPJ_CPF: txtEstq(b.cnpjCpf, 30), IE_RG: txtEstq(b.ieRg, 30),
      ENDERECO: txtEstq(b.endereco), NUMERO: txtEstq(b.numero, 20), CEP: txtEstq(b.cep, 12), BAIRRO: txtEstq(b.bairro, 120),
      CIDADE: txtEstq(b.cidade, 120), ESTADO: txtEstq(b.estado, 4), COMPLEMENTO: txtEstq(b.complemento, 500), TELEFONE: d.telefone,
      CONTATO: txtEstq(b.contato, 120), EMAIL: txtEstq(b.email, 160), CLASSE: d.classe, DESCONTO: numEstq(b.desconto),
      DESCONTO_ADICIONAL: numEstq(b.descontoAdicional), CONDICAO: txtEstq(b.condicao, 120), MEDICAO: d.medicao,
      OBSERVACAO: txtEstq(b.observacao, 2000), COMISSAO: numEstq(b.comissao), REPRESENTANTE: representante,
      FRETE_PORTAS: numEstq(b.fretePortas), FRETE_METALON: numEstq(b.freteMetalon),
      TIPO_DESCONTO: ['Desconto progressivo', 'Desconto fixo'].includes(b.tipoDesconto) ? b.tipoDesconto : '',
      SITUACAO: b.situacao === 'Inativo' ? 'Inativo' : 'Ativo'
    };
    const cols = Object.keys(campos), vals = Object.values(campos);
    const [ex] = await pool.execute('SELECT CODIGO, RAZAO_SOCIAL FROM cadastro_clientes WHERE CODIGO = ? LIMIT 1', [codigo]);
    if (ex.length) {
      // Renomear: pedidos e lançamentos só guardam a razão social, então o histórico do nome antigo fica para trás.
      // "Renomear" = texto diferente do gravado por igualdade estrita (após trim); só o booleano true confirma.
      const antigo = String(ex[0].RAZAO_SOCIAL ?? '').trim();
      const renomeando = antigo !== d.razao;
      if (renomeando && b.confirmarRenomear !== true) {
        const [ped] = await pool.execute('SELECT 1 AS x FROM ped_orc WHERE RAZAO_SOCIAL = ? LIMIT 1', [antigo]);
        let historico = ped.length > 0;
        if (!historico) {
          const [fluxo] = await pool.execute('SELECT 1 AS x FROM fluxo_de_caixa WHERE RAZAO_SOCIAL = ? LIMIT 1', [antigo]);
          historico = fluxo.length > 0;
        }
        if (historico) return res.status(409).json({ error: 'Este cliente tem histórico no nome atual. Confirme para renomear.', codigo: 'renomear_confirmar' });
      }
      await pool.execute(`UPDATE cadastro_clientes SET ${cols.map(c => c + ' = ?').join(', ')} WHERE CODIGO = ?`, [...vals, codigo]);
      if (renomeando) {
        // auditoria sem os nomes (pode ser pessoa física); falha ao auditar não desfaz a gravação
        await pool.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (NOW(), ?, ?, ?, ?)',
          [String(req.acesso?.nome || '').slice(0, 100), 'cliente_renomeado', String(codigo), null])
          .catch(e => console.error('Erro ao auditar a renomeação do cliente:', e.code || 'sem código'));
      }
      return res.json({ ok: true, codigo, mensagem: 'Cliente atualizado com sucesso!' });
    }
    await pool.execute(
      `INSERT INTO cadastro_clientes (CODIGO, ${cols.join(', ')}, CREDITO, PERMISSAO) VALUES (?, ${cols.map(() => '?').join(', ')}, 0, 'Liberado')`,
      [codigo, ...vals]);
    res.json({ ok: true, codigo, mensagem: 'Cliente cadastrado com sucesso!' });
  } catch (err) {
    console.error('Erro /clientes/salvar:', err.code, err.message);
    res.status(500).json({ error: err.code === 'ER_DUP_ENTRY' ? 'Este código já existe!' : 'Erro ao salvar o cliente.' + (/^ER_[A-Z_]+$/.test(err.code || '') ? ' (' + err.code + ')' : '') });
  }
});

// Relatório de nomes ambíguos: a ligação pedido/caixa <-> cliente é por Razão Social (JOIN_CLIENTE, mesma comparação do banco).
// Etapa 2 (portal): só libera uma empresa que NÃO apareça aqui. Com estados restritos, só entram grupos com 2+ cadastros
// DENTRO dos estados do usuário e só esses códigos: cadastro de outro estado nunca aparece (nem a contagem).
registro.rota('get', '/clientes/nomes_duplicados', ['clientes.editar'], async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT MIN(RAZAO_SOCIAL) AS razao, COUNT(*) AS qtd, GROUP_CONCAT(CODIGO ORDER BY CODIGO) AS codigos,
              GROUP_CONCAT(UPPER(TRIM(IFNULL(ESTADO, ''))) ORDER BY CODIGO) AS estados
       FROM cadastro_clientes GROUP BY RAZAO_SOCIAL HAVING COUNT(*) > 1 ORDER BY razao`);
    const estados = req.acesso?.estados || [];
    const duplicados = [];
    for (const r of rows) {
      let codigos = String(r.codigos ?? '').split(',').map(Number).filter(Number.isInteger);
      if (estados.length) {
        const ufs = String(r.estados ?? '').split(',');
        codigos = codigos.filter((_, i) => estados.includes(ufs[i]));
        if (codigos.length < 2) continue;
      }
      duplicados.push({ razaoSocial: String(r.razao ?? ''), qtdCadastros: codigos.length, codigos });
    }
    res.json({ duplicados });
  } catch (err) {
    console.error('Erro /clientes/nomes_duplicados:', err.code || 'sem código');
    res.status(500).json({ error: 'Erro ao procurar nomes duplicados' });
  }
});

// btn_Crédito: soma o valor ao crédito existente
registro.rota('post', '/clientes/credito', ['clientes.credito', 'valores.ver'], clienteNosEstados(), async (req, res) => {
  const codigo = parseInt(req.body?.codigo, 10) || 0;
  const valor = numEstq(req.body?.valor);
  if (!codigo) return res.status(400).json({ error: 'Favor escolher um cliente!' });
  if (!(valor > 0)) return res.status(400).json({ error: 'Nenhum valor foi adicionado!' });
  try {
    await pool.execute('UPDATE cadastro_clientes SET CREDITO = COALESCE(CREDITO, 0) + ? WHERE CODIGO = ?', [valor, codigo]);
    const [[r]] = await pool.execute('SELECT CREDITO FROM cadastro_clientes WHERE CODIGO = ?', [codigo]);
    res.json({ ok: true, credito: numEstq(r?.CREDITO) });
  } catch (err) {
    console.error('Erro /clientes/credito:', err.message);
    res.status(500).json({ error: 'Erro ao registrar o crédito' });
  }
});

// btn_Bloquear: alterna Bloqueado / Liberado
registro.rota('post', '/clientes/permissao', ['clientes.permissao'], clienteNosEstados(), async (req, res) => {
  const codigo = parseInt(req.body?.codigo, 10) || 0;
  try {
    const [[r]] = await pool.execute('SELECT PERMISSAO FROM cadastro_clientes WHERE CODIGO = ?', [codigo]);
    if (!r) return res.status(404).json({ error: 'Selecione um cliente primeiro!' });
    const nova = String(r.PERMISSAO) === 'Bloqueado' ? 'Liberado' : 'Bloqueado';
    await pool.execute('UPDATE cadastro_clientes SET PERMISSAO = ? WHERE CODIGO = ?', [nova, codigo]);
    res.json({ ok: true, permissao: nova });
  } catch (err) {
    console.error('Erro /clientes/permissao:', err.message);
    res.status(500).json({ error: 'Erro ao alterar a permissão' });
  }
});

// Aba Financeiro: pedidos e fluxo de caixa (em aberto ou todos) + Carregar_Resumo
registro.rota('get', '/clientes/financeiro/:codigo', ['clientes.receber', 'valores.ver'], async (req, res) => {
  await varrerSePedido(req); // só com ?varrer=1 (botão Atualizar)
  try {
    const razao = await razaoPermitida(req, res, req.params.codigo);
    if (!razao) return;
    const todos = req.query.todos === '1';
    const [pedidos] = await pool.execute(
      `SELECT p.NUMERO, p.CLIENTE_FINAL, DATE_FORMAT(p.DATA, '%Y-%m-%d') AS DATA, CAST(p.DATA_PRONTO AS CHAR) AS DATA_PRONTO, p.TOTAL, p.OBS_GERAL, p.SITUACAO, p.FINANCEIRO,
            en.status AS ENTREGA_STATUS, ${colunasQtdEntregas('QTD_ENTREGAS', 'QTD_ENTREGAS_CONCLUIDAS')}
       FROM ped_orc p ${juntarEntregaPrincipal()}
       WHERE p.RAZAO_SOCIAL = ? AND p.TIPO = 'Pedido'
       ${todos ? '' : "AND p.SITUACAO IN ('Em Produção', 'Pronto', 'Entregue', 'Retirado') AND p.FINANCEIRO IN ('A Receber', 'Atrasado', 'Protestado')"}
       ORDER BY p.NUMERO DESC`, [razao]);
    // entregas ainda em andamento (todos os pedidos do cliente, não só os listados); só leitura
    const [[pend]] = await pool.execute(
      `SELECT COUNT(*) AS qtd_entregas_pendentes FROM web_entregas en JOIN ped_orc p ON p.NUMERO = en.numero AND p.TIPO = 'Pedido'
       WHERE p.RAZAO_SOCIAL = ? AND (en.status IN ('em_rota', 'enviada')
         OR (en.status IN ('a_programar', 'agendada', 'ocorrencia') AND COALESCE(p.SITUACAO, '') NOT IN ('Entregue', 'Retirado')))`, [razao]);
    // (pedido já Entregue/Retirado: as que só esperavam não contam; a varredura as encerra — statusNaLista em calculo/entregas.js)
    const [fluxo] = await pool.execute(
      `SELECT ID, DATE_FORMAT(DATA, '%Y-%m-%d') AS DATA, PEDIDO, NOTA_FISCAL, VALOR, OBSERVACAO_GERAL, SITUACAO
       FROM fluxo_de_caixa WHERE RAZAO_SOCIAL = ? ${todos ? '' : "AND SITUACAO IN ('A Receber', 'Atrasado', 'Protestado')"}
       ORDER BY DATA DESC`, [razao]);
    const [[res1]] = await pool.execute(
      `SELECT SUM(IF(SITUACAO IN ('A Receber', 'Atrasado', 'Protestado'), VALOR, 0)) AS receber,
              SUM(IF(SITUACAO IN ('Atrasado', 'Protestado'), VALOR, 0)) AS atrasado
       FROM fluxo_de_caixa WHERE RAZAO_SOCIAL = ?`, [razao]);
    const [[res2]] = await pool.execute(
      `SELECT SUM(IF(SITUACAO <> 'Cancelado' AND FINANCEIRO IN ('A Receber', 'Atrasado'), TOTAL, 0)) AS receber
       FROM ped_orc WHERE RAZAO_SOCIAL = ? AND TIPO = 'Pedido'`, [razao]);
    const [[cli]] = await pool.execute('SELECT CREDITO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [razao]);
    const receberFluxo = numEstq(res1.receber), receberPedidos = numEstq(res2.receber), credito = numEstq(cli?.CREDITO);
    res.json({
      pedidos: pedidos.map(p => ({ numero: p.NUMERO, clienteFinal: p.CLIENTE_FINAL || '', data: p.DATA, entrega: dataBRSegura(p.DATA_PRONTO),
        valor: numEstq(p.TOTAL), observacao: p.OBS_GERAL || '', situacao: p.SITUACAO || '', financeiro: p.FINANCEIRO || '', entregaStatus: statusNaLista(p.SITUACAO, p.ENTREGA_STATUS),
        qtdEntregas: Number(p.QTD_ENTREGAS) || 0, qtdEntregasConcluidas: Number(p.QTD_ENTREGAS_CONCLUIDAS) || 0 })),
      qtdEntregasPendentes: Number(pend?.qtd_entregas_pendentes ?? pend?.qtd) || 0,
      fluxo: fluxo.map(f => ({ id: f.ID, data: f.DATA, pedido: f.PEDIDO ?? '', notaFiscal: f.NOTA_FISCAL ?? '', valor: numEstq(f.VALOR),
        observacao: f.OBSERVACAO_GERAL || '', situacao: f.SITUACAO || '' })),
      resumo: { receberFluxo, receberPedidos, credito, atrasado: numEstq(res1.atrasado), saldoDevedor: receberFluxo + receberPedidos - credito }
    });
  } catch (err) {
    console.error('Erro /clientes/financeiro:', err.message);
    res.status(500).json({ error: 'Erro ao carregar o financeiro do cliente' });
  }
});

// btn_Recebimento: zera o crédito (opcional) e marca os pedidos como Recebido (opcional)
registro.rota('post', '/clientes/receber', ['clientes.receber', 'valores.ver'], clienteNosEstados(), async (req, res) => {
  const b = req.body || {};
  const codigo = parseInt(b.codigo, 10) || 0;
  const pedidos = (Array.isArray(b.pedidos) ? b.pedidos : []).map(n => parseInt(n, 10)).filter(n => n > 0).slice(0, 300);
  try {
    const razao = await razaoDoCodigo(codigo);
    if (!razao) return res.status(404).json({ error: 'Não existe nenhum cliente selecionado!' });
    if (b.zerarCredito) await pool.execute('UPDATE cadastro_clientes SET CREDITO = 0 WHERE CODIGO = ?', [codigo]);
    let marcados = 0;
    if (b.marcarRecebido && pedidos.length) {
      const [r] = await pool.execute(
        `UPDATE ped_orc SET FINANCEIRO = 'Recebido' WHERE TIPO = 'Pedido' AND RAZAO_SOCIAL = ? AND NUMERO IN (${pedidos.map(() => '?').join(',')})`,
        [razao, ...pedidos]);
      marcados = r.affectedRows;
    }
    res.json({ ok: true, marcados });
  } catch (err) {
    console.error('Erro /clientes/receber:', err.message);
    res.status(500).json({ error: 'Erro ao registrar o recebimento' });
  }
});

// ================= ANÁLISE DO CLIENTE (visão de diretoria) =================
// Junta, num só pedido, tudo que a página de análise precisa; os indicadores são calculados na tela.
registro.rota('get', '/clientes/analise/:codigo', ['clientes.ver', 'administrativo.ver'], async (req, res) => {
  try {
    const [cliRows] = await pool.execute('SELECT * FROM cadastro_clientes WHERE CODIGO = ? LIMIT 1', [req.params.codigo]);
    if (!cliRows.length) return res.status(404).json({ error: 'Cliente não encontrado' });
    const c = cliRows[0];
    if (foraDosEstados(req, res, c.ESTADO)) return;
    const razao = c.RAZAO_SOCIAL;
    const t = k => (c[k] == null ? '' : String(c[k]));

    // pedidos e orçamentos dos últimos 36 meses (base para tendência, ciclo de compra, prazo e conversão)
    const [docs] = await pool.execute(
      `SELECT NUMERO, TIPO, DATE_FORMAT(DATA, '%Y-%m-%d') AS DATA, CAST(DATA_PRONTO AS CHAR) AS DATA_PRONTO, TOTAL, SITUACAO, FINANCEIRO, CLIENTE_FINAL
       FROM ped_orc WHERE RAZAO_SOCIAL = ? AND DATA >= DATE_SUB(CURDATE(), INTERVAL 36 MONTH)
       ORDER BY DATA DESC, NUMERO DESC LIMIT 3000`, [razao]);
    const [[desde]] = await pool.execute(
      `SELECT DATE_FORMAT(MIN(DATA), '%Y-%m-%d') AS primeiro, COUNT(*) AS qtd, SUM(TOTAL) AS total
       FROM ped_orc WHERE RAZAO_SOCIAL = ? AND TIPO = 'Pedido'`, [razao]);

    // contexto da empresa nos últimos 12 meses: faturamento total, conversão média e posição do cliente
    // (nos estados do usuário: quem é restrito a uma região não vê o faturamento das outras)
    const estEmp = filtroEstados(req, 'c.ESTADO');
    const joinEmp = estEmp.sql ? JOIN_CLIENTE : '';
    const andEmp = estEmp.sql ? 'AND ' + estEmp.sql : '';
    const [[emp]] = await pool.execute(
      `SELECT SUM(IF(p.TIPO = 'Pedido', p.TOTAL, 0)) AS pedidos, SUM(IF(p.TIPO = 'Orçamento', p.TOTAL, 0)) AS orcamentos,
              COUNT(DISTINCT IF(p.TIPO = 'Pedido', p.RAZAO_SOCIAL, NULL)) AS clientes
       FROM ped_orc p ${joinEmp} WHERE p.DATA >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH) ${andEmp}`, estEmp.params);
    const [[rank]] = await pool.execute(
      `SELECT COUNT(*) + 1 AS posicao FROM (
         SELECT p.RAZAO_SOCIAL, SUM(p.TOTAL) AS t FROM ped_orc p ${joinEmp}
         WHERE p.TIPO = 'Pedido' AND p.DATA >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH) ${andEmp} GROUP BY p.RAZAO_SOCIAL
       ) x WHERE x.t > (SELECT COALESCE(SUM(TOTAL), 0) FROM ped_orc
                        WHERE TIPO = 'Pedido' AND RAZAO_SOCIAL = ? AND DATA >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH))`,
      [...estEmp.params, razao]);

    // recebíveis em aberto (para aging) e recebimentos dos últimos 12 meses (pontualidade)
    const [receber] = await pool.execute(
      `SELECT ID, DATE_FORMAT(DATA, '%Y-%m-%d') AS DATA, VALOR, SITUACAO, PEDIDO FROM fluxo_de_caixa
       WHERE RAZAO_SOCIAL = ? AND SITUACAO IN ('A Receber', 'Atrasado', 'Protestado') ORDER BY DATA`, [razao]);
    const [[recebido]] = await pool.execute(
      `SELECT SUM(VALOR) AS total, COUNT(*) AS qtd FROM fluxo_de_caixa
       WHERE RAZAO_SOCIAL = ? AND SITUACAO = 'Recebido' AND DATA >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)`, [razao]);

    res.json(semValores(req, {
      cliente: {
        codigo: c.CODIGO, razaoSocial: razao, fantasia: t('FANTASIA'), classe: t('CLASSE'), cidade: t('CIDADE'), estado: t('ESTADO'),
        situacao: t('SITUACAO'), permissao: t('PERMISSAO'), representante: t('REPRESENTANTE'), desconto: numEstq(c.DESCONTO),
        tipoDesconto: t('TIPO_DESCONTO'), condicao: t('CONDICAO'), credito: numEstq(c.CREDITO), telefone: t('TELEFONE'), contato: t('CONTATO'),
        primeiroPedido: desde.primeiro || '', pedidosVida: Number(desde.qtd) || 0, totalVida: numEstq(desde.total)
      },
      documentos: docs.map(d => ({
        numero: d.NUMERO, tipo: d.TIPO, data: d.DATA, pronto: dataBRSegura(d.DATA_PRONTO), valor: numEstq(d.TOTAL),
        situacao: d.SITUACAO || '', financeiro: d.FINANCEIRO || '', clienteFinal: d.CLIENTE_FINAL || ''
      })),
      empresa: { pedidos12m: numEstq(emp.pedidos), orcamentos12m: numEstq(emp.orcamentos), clientesAtivos12m: Number(emp.clientes) || 0, posicao: Number(rank.posicao) || null },
      receber: receber.map(r => ({ id: r.ID, vencimento: r.DATA, valor: numEstq(r.VALOR), situacao: r.SITUACAO, pedido: r.PEDIDO ?? '' })),
      recebido12m: { total: numEstq(recebido.total), qtd: Number(recebido.qtd) || 0 }
    }, ['desconto', 'credito', 'totalVida', 'valor', 'pedidos12m', 'orcamentos12m', 'receber', 'recebido12m']));
  } catch (err) {
    console.error('Erro /clientes/analise:', err.code, err.message);
    res.status(500).json({ error: 'Erro ao montar a análise do cliente' });
  }
});

// Aba Histórico (Carrega_Grafico): pedidos por mês nos últimos 180 dias
registro.rota('get', '/clientes/historico/:codigo', ['clientes.ver'], async (req, res) => {
  try {
    const razao = await razaoPermitida(req, res, req.params.codigo);
    if (!razao) return;
    const [rows] = await pool.execute(
      `SELECT DATE_FORMAT(DATA, '%Y-%m') AS mes, SUM(TOTAL) AS total, COUNT(*) AS qtd FROM ped_orc
       WHERE TIPO = 'Pedido' AND RAZAO_SOCIAL = ? AND DATA >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 180 DAY), '%Y-%m-01')
       GROUP BY DATE_FORMAT(DATA, '%Y-%m')`, [razao]);
    const porMes = Object.fromEntries(rows.map(r => [r.mes, r]));
    const ini = new Date(); ini.setDate(ini.getDate() - 180);
    const meses = [];
    for (let m = new Date(ini.getFullYear(), ini.getMonth(), 1); m <= new Date(); m.setMonth(m.getMonth() + 1)) {
      const k = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
      meses.push({ mes: k, total: numEstq(porMes[k]?.total), qtd: Number(porMes[k]?.qtd) || 0 });
    }
    res.json(semValores(req, meses, ['total']));
  } catch (err) {
    console.error('Erro /clientes/historico:', err.message);
    res.status(500).json({ error: 'Erro ao carregar o histórico' });
  }
});

// ================= GRÁFICO: ORÇAMENTOS x PEDIDOS (últimos 6 meses) =================
registro.rota('get', '/dados_compras_orcamentos', [{ algum: ['paineis.ver', 'pedidos.ver'] }, 'valores.ver', 'administrativo.ver'], async (req, res) => {
  try {
    const cliente = req.query.cliente;
    const est = condicaoEstado(req, 'c.ESTADO');
    let filtroExtra = 'WHERE p.DATA >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 6 MONTH), \'%Y-%m-01\')';
    const params = [];
    if (est.sql) { filtroExtra += ' AND ' + est.sql; params.push(...est.params); }
    if (cliente) { filtroExtra += ' AND p.RAZAO_SOCIAL = ?'; params.push(cliente); }
    const sql = `
      SELECT DATE_FORMAT(p.DATA, '%m/%Y') as mes,
             SUM(CASE WHEN p.TIPO = 'Orçamento' THEN p.TOTAL ELSE 0 END) as orcamentos,
             SUM(CASE WHEN p.TIPO = 'Pedido' THEN p.TOTAL ELSE 0 END) as pedidos
      FROM ped_orc p
      INNER JOIN cadastro_clientes c ON p.RAZAO_SOCIAL = c.RAZAO_SOCIAL
      ${filtroExtra}
      GROUP BY DATE_FORMAT(p.DATA, '%m/%Y'), YEAR(p.DATA), MONTH(p.DATA)
      ORDER BY YEAR(p.DATA) ASC, MONTH(p.DATA) ASC`;
    const [rows] = await pool.execute(sql, params);
    res.json(rows.map(r => ({
      mes: r.mes,
      orcamentos: parseFloat(r.orcamentos) || 0,
      pedidos: parseFloat(r.pedidos) || 0
    })));
  } catch (err) {
    console.error('Erro /dados_compras_orcamentos:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ================= PDF =================
// Layout fiel ao VB (Gerar_PDF_PedOrc) em pdf/ped_orc.js. Sem valores.ver (ou com ?producao=1,
// a "Guia de Produção" do VB, só para Pedido) a tabela sai sem Unitário/Total e sem os totais.
registro.rota('get', '/dados_pdf', ['pedidos.pdf'], async (req, res) => {
  const { numero, tipo } = req.query;
  if (!numero || !tipo) return res.status(400).json({ error: 'Informe numero e tipo' });
  const producao = tipo === 'Pedido' && /^(1|true|sim)$/i.test(String(req.query.producao || ''));
  try {
    const cab = await carregarCabecalhoPedOrc(pool, numero, tipo);
    if (!cab) return res.status(404).json({ error: 'Pedido não encontrado' });
    // só abre PDF de cliente dentro dos estados do usuário (mesma regra das listas)
    if ((req.acesso.estados || []).length) {
      const [est] = await pool.execute(
        'SELECT ESTADO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [cab.RAZAO_SOCIAL]);
      if (foraDosEstados(req, res, est[0]?.ESTADO)) return;
    }
    const verValores = podeVerValores(req);
    const { itens, v4, serr, comps, compSerr, furos, medicao, desenhos, pp, dist } = await carregarCorpoPedOrc(pool, { numero, tipo, cab, producao });

    res.setHeader('Content-Type', 'application/pdf');
    // nome e pasta iguais aos do VB; a tela usa X-Pdf-Pasta/X-Pdf-Nome para gravar em "C:\Programa Elegance\<pasta>\"
    const destino = pdfPedOrc.destinoPdf({ tipo, numero, razaoSocial: cab.RAZAO_SOCIAL, producao });
    const semAcento = destino.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
    res.setHeader('Content-Disposition', `inline; filename="${semAcento}"; filename*=UTF-8''${encodeURIComponent(destino.nome)}`);
    res.setHeader('X-Pdf-Nome', encodeURIComponent(destino.nome));
    res.setHeader('X-Pdf-Pasta', encodeURIComponent(destino.pasta));
    const doc = pdfPedOrc.novoDocumento();
    doc.pipe(res);
    // dinheiro só para quem tem valores.ver (o desenho também omite as colunas)
    const camposDinheiro = ['SUB_TOTAL', 'TOTAL', 'DESCONTO', 'UNITARIO', 'VALOR_UNITARIO', 'VALOR_TOTAL', 'VALOR'];
    pdfPedOrc.desenharPedOrc(doc, {
      tipo, numero, cab: semValores(req, cab, camposDinheiro), itens: semValores(req, itens, camposDinheiro),
      v4, complementos: comps, serralheria: serr, compSerralheria: semValores(req, compSerr, camposDinheiro), furos, dist, medicao, desenhos, pp
    }, { verValores, producao });
    doc.end();
  } catch (err) {
    console.error('Erro ao gerar PDF:', err.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
  }
});

// PDF de Vidros (Gerar_PDF_Vidros do VB): imprime a tabela `vidros`, que a gravação do pedido já preenche com os tamanhos.
// Só existe para Pedido (a tabela não tem TIPO). Dado técnico, sem dinheiro. Pedido sem vidros responde 404 com mensagem
// (o VB geraria um PDF só com o cabeçalho).
registro.rota('get', '/dados_pdf_vidros', ['pedidos.pdf'], async (req, res) => {
  const numero = String(req.query.numero ?? '').trim();
  if (!numero) return res.status(400).json({ error: 'Informe o numero' });
  try {
    const [cabs] = await pool.execute("SELECT RAZAO_SOCIAL FROM ped_orc WHERE NUMERO = ? AND TIPO = 'Pedido'", [numero]);
    if (cabs.length === 0) return res.status(404).json({ error: 'Pedido não encontrado' });
    const razao = cabs[0].RAZAO_SOCIAL;
    if ((req.acesso.estados || []).length) {
      const [est] = await pool.execute('SELECT ESTADO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [razao]);
      if (foraDosEstados(req, res, est[0]?.ESTADO)) return;
    }
    const [vidros] = await pool.execute(
      'SELECT MEDICAO, ITEM, QTD, MODELO, COR_REVESTIMENTO, TAMANHO FROM vidros WHERE NUMERO = ? ORDER BY id', [numero]);
    if (vidros.length === 0) return res.status(404).json({ error: 'Este pedido não tem vidros.' });
    // como o VB: vale a medição da última linha; se vier vazia, a do cadastro do cliente
    let medicao = String(vidros[vidros.length - 1].MEDICAO ?? '').trim();
    if (!medicao) {
      const [med] = await pool.execute('SELECT MEDICAO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [razao]);
      medicao = med[0]?.MEDICAO ?? '';
    }
    const destino = pdfPedOrc.destinoPdf({ tipo: 'Pedido', numero, razaoSocial: razao, vidros: true });
    const semAcento = destino.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${semAcento}"; filename*=UTF-8''${encodeURIComponent(destino.nome)}`);
    res.setHeader('X-Pdf-Nome', encodeURIComponent(destino.nome));
    res.setHeader('X-Pdf-Pasta', encodeURIComponent(destino.pasta));
    const doc = pdfPedOrc.novoDocumento({ margin: 2 });
    doc.pipe(res);
    pdfPedOrc.desenharVidros(doc, { numero, medicao, linhas: vidros });
    doc.end();
  } catch (err) {
    console.error('Erro ao gerar PDF de vidros:', err.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ================= ADMIN: definir/trocar senha =================
registro.publica('post', '/admin/definir_senha', limitadorAdmin, async (req, res) => {
  if (!chaveAdminConfere(req)) return res.status(403).json({ error: 'Acesso negado' });
  const { username, novaSenha } = req.body;
  if (!username || !novaSenha || novaSenha.length < 8) {
    return res.status(400).json({ error: 'Usuário obrigatório e senha com no mínimo 8 caracteres' });
  }
  try {
    const hash = await bcrypt.hash(novaSenha, CUSTO_BCRYPT);
    const [r] = await pool.execute(
      'UPDATE cliente_usuarios SET SENHA = ? WHERE NOME = ?', [hash, username]);
    if (r.affectedRows === 0) return res.status(404).json({ error: 'Usuário não encontrado' });
    // senha nova derruba as sessões abertas do usuário (aqui ele vem pelo nome: busca os códigos)
    // o UPDATE acima vale para todas as linhas com o nome: revoga as sessões de cada uma
    const [alvos] = await pool.execute('SELECT CODIGO FROM cliente_usuarios WHERE NOME = ?', [username]);
    for (const alvo of alvos) await sessoes.revogarTodas(alvo.CODIGO);
    res.json({ success: true, message: 'Senha atualizada com hash bcrypt' });
  } catch (err) {
    console.error('Erro /admin/definir_senha:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ================= MIGRAÇÃO DE SENHAS =================
// Converte para bcrypt as senhas ainda em texto puro (ex.: usuário criado pelo VB).
// POST com a chave no cabeçalho x-admin-key — nunca na URL. Só funciona com ADMIN_ROTAS=1 (desligada por padrão).
registro.publica('post', '/migrar_senhas', limitadorAdmin, async (req, res) => {
  if (!chaveAdminConfere(req)) return res.status(403).json({ error: 'Acesso negado' });
  try {
    const [rows] = await pool.execute('SELECT CODIGO, SENHA FROM cliente_usuarios');
    let convertidos = 0, jaHash = 0, ignorados = 0;
    for (const r of rows) {
      // Senha nula ou vazia não é texto puro a converter: hashear "" ou "null" criaria uma senha válida.
      if (r.SENHA === null || r.SENHA === undefined || r.SENHA === '') { ignorados++; continue; }
      if (!String(r.SENHA || '').startsWith('$2')) {
        const hash = await bcrypt.hash(String(r.SENHA), CUSTO_BCRYPT);
        await pool.execute('UPDATE cliente_usuarios SET SENHA = ? WHERE CODIGO = ?', [hash, r.CODIGO]);
        convertidos++;
      } else {
        jaHash++;
      }
    }
    res.json({ success: true, convertidos, jaHash, ignorados, total: rows.length });
  } catch (err) {
    console.error('Erro /migrar_senhas:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ================= CATÁLOGOS PARA COMBOS DO ORÇAMENTO =================
const TABELAS_CATALOGO = {
  perfis:        ['cadastro_de_produtos', 'MODELO', "WHERE SITUACAO = 'Ativo' AND CLASSE = 'Perfil'"],
  puxadores:     ['cadastro_de_produtos', 'MODELO', "WHERE SITUACAO = 'Ativo' AND CLASSE = 'Puxador'"],
  revestimentos: ['cadastro_de_produtos', 'MODELO', "WHERE SITUACAO = 'Ativo' AND CLASSE = 'Revestimento'"],
  // ✅ sistemas vem da tabela PRÓPRIA, como o VB lê (RepositorioProdutos.vb)
  sistemas:      ['sistema_correr', 'NOME', ''],
  divisores:     ['cadastro_de_produtos', 'MODELO', "WHERE SITUACAO = 'Ativo' AND CLASSE = 'Divisor'"],
  materiais_serr: ['cadastro_de_produtos', 'MODELO', "WHERE SITUACAO = 'Ativo' AND CLASSE = 'Perfil AC'"],
  acabamentos:   ['acabamentos',          'ACABAMENTO', "WHERE SITUACAO = 'Ativo'"],
  produtos_serr: ['serralheria_produtos', 'nome_modelo', 'WHERE ativo = 1'],
  cores:         null // lista de cores: só TIPO Metálica/Sólida (calculo/cores.js), lida à parte
};
registro.rota('get', '/catalogos', ['orcamentos.criar'], async (req, res) => {
  // As leituras de cada catálogo são independentes: saem JUNTAS (eram ~13 idas ao banco em série, ~190 ms cada no Render = mais de 2 s).
  // A ordem das chaves da resposta é a de TABELAS_CATALOGO, como antes.
  const entradas = Object.entries(TABELAS_CATALOGO);
  const listas = await Promise.all(entradas.map(async ([, def]) => {
    try {
      if (!def) return coresRegra.nomesCoresPermitidas(await coresRegra.lerLinhasCores(pool)); // chave 'cores'
      const [tabela, coluna, where] = def;
      const [rows] = await pool.execute(
        `SELECT DISTINCT ${coluna} AS nome FROM ${tabela} ${where || ''} ORDER BY ${coluna}`);
      return rows.map(r => r.nome).filter(n => n);
    } catch (e) {
      return []; // tabela ausente → combo vazio, página continua
    }
  }));
  const saida = {};
  entradas.forEach(([chave], i) => { saida[chave] = listas[i]; });
  res.json(saida);
});

// MOTOR FINANCEIRO — calculo/precos.js (o cadastro chega pelo leitor)
const leitorBase = criarLeitor(pool);
const buscarDadosProduto = nome => leitorBase.produto(nome);

// Auditoria do cálculo (painel lateral de orcamentos.html, docs/regras/auditoria-calculo.md): só com `auditoria: true` no corpo
// E a chave `administrativo.ver`. O rastro só anota; os valores devolvidos são os mesmos com e sem ela.
function respostaAuditoria(aud, cliente, b) {
  return {
    versao: 1,
    frente: String(b.frente || ''),
    cliente: cliente ? { encontrado: true, codigo: cliente.codigo, razaoSocial: cliente.razaoSocial, isFixo: cliente.isFixo, desconto: cliente.desconto }
      : { encontrado: false },
    leituras: aud.leituras.slice(0, 200),
    passos: aud.passos.slice(0, 400)
  };
}
registro.rota('post', '/calcular_preco', ['orcamentos.criar', 'valores.ver'], async (req, res) => {
  const b = req.body || {};
  const aud = b.auditoria === true && req.acesso && req.acesso.permissoes.has('administrativo.ver') ? novoRastro() : null;
  const leitorCadastro = aud ? leitorRegistrado(leitorBase, aud) : leitorBase;
  const comAuditoria = cliente => (aud ? { auditoria: respostaAuditoria(aud, cliente, b) } : {});
  try {
    const ehProdutoPronto = b.frente === FRENTE_PP;
    const [cliente, modelo] = await Promise.all([lerCliente(pool, { clienteCodigo: b.clienteCodigo, cliente: b.cliente }),
      ehProdutoPronto ? lerModelo(pool, b.pp?.modeloId) : null]);
    // produto pronto: antes das outras frentes (frente que ninguém reconhece cai nas portas).
    // O % do modelo (e a soma) só sai, na resposta e na auditoria, para quem gere os modelos.
    if (ehProdutoPronto) {
      const mostrarPercentual = !!req.acesso?.permissoes.has('produtos_prontos.gerir');
      const r = await calcularProdutoPronto({ modelo, item: b }, cliente, leitorCadastro, { aud, mostrarPercentual });
      // diag (com `debug`, como nas outras frentes): só o tipo de desconto do cliente, para a tela travar o desconto geral do cliente de desconto
      // fixo (que já está no item); nunca dinheiro nem o % do modelo
      const diag = { isFixo: !!(cliente && cliente.isFixo), descontoCliente: cliente ? Number(cliente.desconto) || 0 : 0 };
      return res.json({ unitario: r.unitario, total: r.total, componentes: r.componentes, frase: r.frase, versao: r.versao, modeloNome: r.modeloNome,
        avisos: r.avisos, ...(mostrarPercentual ? { soma: r.soma, percentual: modelo.percentual } : {}), ...(b.debug ? { diag } : {}), ...comAuditoria(cliente) });
    }
    // portas: acessórios somam ao item (frmPortasAbrir: base = portas + acessórios)
    const acessorios = Array.isArray(b.acessorios) && b.frente !== 'Serralheria' && b.frente !== 'Avulso'
      ? b.acessorios.slice(0, 100).filter(a => a && typeof a.nome === 'string').map(a => ({ nome: a.nome, qtd: Math.min(9999, Math.max(1, parseInt(a.qtd) || 1)),
          tamanho: Math.min(100000, Math.max(0, parseFloat(a.tamanho) || 0)),
          origem: a.origem === 'SISTEMA DE CORRER' ? 'SISTEMA DE CORRER' : 'MANUAL',
          // classe do item do sistema: diz o que é pintado no acabamento do perfil (trilho, bandeira)
          ...(a.origem === 'SISTEMA DE CORRER' && typeof a.classe === 'string' ? { classe: a.classe.slice(0, 100) } : {}) }))
      : [];
    if (b.frente === 'Serralheria') {
      const comps = (Array.isArray(b.complementos) ? b.complementos : []).slice(0, 100)
        .filter(c => c && Number.isInteger(Number(c.id))).map(c => ({ id: Number(c.id), qtd: Math.min(99999, Math.max(0, parseFloat(c.qtd) || 0)) }));
      const pecas = Array.isArray(b.pecas) ? b.pecas.slice(0, 50).filter(p => p && typeof p === 'object') : undefined;
      const r = await precoSerralheria({ ...b, pecas }, cliente, leitorCadastro, comps, aud);
      return res.json({ unitario: r.unitario, total: r.total, complementos: r.complementos, pecas: r.pecasDetalhe, ...(b.debug ? { diag: r.diag } : {}), ...comAuditoria(cliente) });
    }
    // porta ainda incompleta (sem perfil/medidas): só o preço dos acessórios já escolhidos
    if (b.somenteAcessorios === true && acessorios.length) {
      const { precificados } = await precificarAcessorios(cliente, leitorCadastro, acessorios, aud, { frente: b.frente, acabPerfil: b.acabPerfil });
      return res.json({ acessorios: precificados, ...comAuditoria(cliente) });
    }
    if (acessorios.length) {
      const r = await precoComAcessorios(b, cliente, leitorCadastro, acessorios, aud);
      return res.json({ unitario: r.unitario, total: r.total, acessorios: r.acessorios, ...(b.debug ? { diag: r.diag } : {}), ...comAuditoria(cliente) });
    }
    const r = await calcularPrecoItem(b, cliente, leitorCadastro, aud);
    res.json({ unitario: r.unitario, total: r.total, ...(b.debug ? { diag: r.diag } : {}), ...comAuditoria(cliente) });
  } catch (err) {
    if (err instanceof ErroPreco) return res.status(400).json({ error: err.message });
    // falha real ao ler o cadastro: o cálculo PARA (nunca vira preço 0); 503 é distinto do 400 "item sem preço"
    if (err instanceof ErroCadastro) {
      console.error('Erro /calcular_preco (cadastro):', err.origem, err.codigoBanco || '');
      return res.status(503).json({ error: 'Não foi possível calcular: erro ao ler o cadastro.', codigo: 'erro_cadastro' });
    }
    console.error('Erro /calcular_preco:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ============================================================
// CATÁLOGOS EM CASCATA — fiel ao RepositorioProdutos.vb
// ============================================================
const QUERIES_FILTRO = {
  perfis: `SELECT DISTINCT c.MODELO AS nome
           FROM cadastro_de_produtos c
           INNER JOIN perfis_permitidos p ON c.MODELO = p.MODELO
           WHERE c.SITUACAO = 'Ativo' AND p.TIPO_PRODUTO = ?
           ORDER BY c.MODELO`,
  acabamentos: `SELECT a.ACABAMENTO AS nome
                FROM acabamentos a
                INNER JOIN acabamentos_permitidos p ON a.ACABAMENTO = p.ACABAMENTO
                WHERE p.MODELO = ?
                ORDER BY a.ACABAMENTO`,
  puxadores: `SELECT c.MODELO AS nome
              FROM cadastro_de_produtos c
              INNER JOIN puxadores_permitidos p ON c.MODELO = p.PUXADOR_PERMITIDO
              WHERE p.MODELO = ? AND c.SITUACAO = 'Ativo'
              ORDER BY c.MODELO`,
  revestimentos: `SELECT c.MODELO AS nome
                  FROM cadastro_de_produtos c
                  INNER JOIN revestimentos_permitidos p ON c.MODELO = p.REVESTIMENTO_PERMITIDO
                  WHERE p.MODELO = ? AND c.SITUACAO = 'Ativo'
                  ORDER BY c.MODELO`,
  divisores: `SELECT c.MODELO AS nome
              FROM cadastro_de_produtos c
              INNER JOIN divisores_permitidos p ON c.MODELO = p.DIVISOR
              WHERE p.MODELO = ? AND c.SITUACAO = 'Ativo'
              ORDER BY c.MODELO`,
  materiais: `SELECT DISTINCT c.MODELO AS nome
              FROM cadastro_de_produtos c
              INNER JOIN modelos_permitidos_serralheria p ON c.MODELO = p.MODELO
              WHERE c.SITUACAO = 'Ativo' AND p.PRODUTO = ?
              ORDER BY c.MODELO`
};

// ✅ Resolve a família da frente por SEMELHANÇA (imune à grafia: giro/Abrir/Giro...)
function resolverAliasesFrente(chave) {
  const c = String(chave || '').toLowerCase();
  if (c.includes('correr')) return ['Porta de Correr', 'Porta de correr', 'Correr'];
  if (c.includes('bascul')) return ['Porta basculante', 'Porta Basculante', 'Basculante'];
  if (c.includes('gaveta')) return ['Frente de gaveta', 'Frente de Gaveta', 'Gaveta'];
  // giro / abrir / qualquer outra porta → mesma família
  return ['Porta de giro', 'Porta de Giro', 'Porta de Abrir', 'Porta de abrir', 'Giro', 'Abrir'];
}

// Itens de venda avulsa (frmServicos): categoria do pedido → CLASSE do cadastro_de_produtos
const CLASSES_AVULSO = {
  'Perfil': ['Perfil', 'Perfil Composto'],
  'Puxador': ['Puxador'],
  'Revestimento': ['Revestimento'],
  'Trilhos': ['Trilhos'],
  // frmServicos.CarregarListaProdutos: Serviço = CLASSE 'Acessórios' OU 'Sistema de correr' (não existe CLASSE "Serviço" no banco)
  'Serviço': ['Acessórios', 'Sistema de correr'],
  'Acessório': ['Acessórios', 'Acessório']
};
registro.rota('get', '/catalogos_filtro', ['orcamentos.criar'], async (req, res) => {
  const { campo, chave } = req.query;
  if (campo === 'avulsos') {
    const classes = CLASSES_AVULSO[chave];
    if (!classes) return res.status(400).json({ error: 'Categoria inválida' });
    try {
      const [rows] = await pool.execute(
        `SELECT DISTINCT MODELO AS nome FROM cadastro_de_produtos
         WHERE SITUACAO = 'Ativo' AND CLASSE IN (${classes.map(() => '?').join(',')}) ORDER BY MODELO`, classes);
      return res.json(rows.map(r => r.nome).filter(n => n));
    } catch (err) {
      console.error('Erro /catalogos_filtro (avulsos):', err.message);
      return res.status(500).json({ error: 'Erro de servidor' });
    }
  }
  const sql = QUERIES_FILTRO[campo];
  if (!sql) return res.status(400).json({ error: 'Campo inválido' });
  try {
    let params = [chave || ''];
    let sqlFinal = sql;
    if (campo === 'perfis') {
      const aliases = resolverAliasesFrente(chave);
      sqlFinal = sql.replace('p.TIPO_PRODUTO = ?', `p.TIPO_PRODUTO IN (${aliases.map(() => '?').join(',')})`);
      params = aliases;
    }
    const [rows] = await pool.execute(sqlFinal, params);
    const lista = rows.map(r => r.nome).filter(n => n);
    // ✅ SEM FALLBACK: filtragem estrita. Lista vazia = problema de dados (visível)
    if (lista.length === 0 && campo === 'perfis') {
      console.warn(`PERFIS: nenhum perfil para '${chave}' — verifique TIPO_PRODUTO em perfis_permitidos.`);
    }
    res.json(lista);
  } catch (err) {
    console.error(`Erro /catalogos_filtro (${campo}):`, err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Tipo nativo do puxador (repo.BuscarDadosProduto → TipoPuxador) — sem expor preços
registro.rota('get', '/dados_produto', ['orcamentos.criar'], async (req, res) => {
  try {
    const dados = await buscarDadosProduto(String(req.query.nome || ''));
    if (!dados) return res.status(404).json({ error: 'Produto não encontrado' });
    res.json({ tipoPuxador: dados.tipoPuxador });
  } catch (err) {
    console.error('Erro /dados_produto:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Cores agrupadas pela coluna TIPO: somente Sólida e Metálica
registro.rota('get', '/cores_por_tipo', ['orcamentos.criar'], async (req, res) => {
  try {
    // regra do dono (2026-11-12): só TIPO Metálica ou Sólida (calculo/cores.js); vazio/Eletrostática/outros nunca saem
    res.json(await coresRegra.carregarCoresPermitidas(pool));
  } catch (err) {
    console.error('Erro /cores_por_tipo:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ============================================================
// ESTOQUE — fiel ao frm_Estoque.vb (somente equipe interna)
// ============================================================
const numEstq = v => {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const t = String(v ?? '').trim().replace(/[R$\s]/g, '');
  if (!t) return 0;
  const n = parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return isFinite(n) ? n : 0;
};
const txtEstq = (v, max = 255) => String(v ?? '').trim().slice(0, max);

// Carregar_Estoque + cmb_Filtro: busca por CODIGO/NOME (LIKE) ou por CLASSE
registro.rota('get', '/estoque', ['estoque.ver'], async (req, res) => {
  try {
    const busca = txtEstq(req.query.busca, 100);
    const classe = txtEstq(req.query.classe, 100);
    const where = [], params = [];
    if (classe) { where.push('CLASSE = ?'); params.push(classe); }
    if (busca) { where.push('(CAST(CODIGO AS CHAR) LIKE ? OR NOME_PRODUTO LIKE ?)'); params.push(`%${busca}%`, `%${busca}%`); }
    const [[rows], aCaminho] = await Promise.all([
      pool.execute(
        `SELECT CODIGO, NOME_PRODUTO, NOME_PRODUTO_FORNECEDOR, QTD_ESTOQUE, AGUARDANDO, MIN_ESTOQUE, SITUACAO, CLASSE, UNIDADE
       FROM estoque ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY SITUACAO ASC, NOME_PRODUTO ASC`, params),
      aCaminhoPorProduto(pool)
    ]);
    res.json(rows.map(r => ({
      codigo: r.CODIGO, produto: r.NOME_PRODUTO, prodFornecedor: r.NOME_PRODUTO_FORNECEDOR,
      qtd: numEstq(r.QTD_ESTOQUE), aguardando: r.AGUARDANDO ?? '', minimo: numEstq(r.MIN_ESTOQUE),
      situacao: r.SITUACAO, classe: r.CLASSE, unidade: r.UNIDADE,
      ...(aCaminho.has(Number(r.CODIGO)) ? { aCaminho: aCaminho.get(Number(r.CODIGO)) } : {})   // pedidos ao fornecedor
    })));
  } catch (err) {
    console.error('Erro /estoque:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Combos (classes/unidades/fornecedores já usados) + Contar_Valor_Estoque + contadores
registro.rota('get', '/estoque/resumo', ['estoque.ver'], async (req, res) => {
  try {
    const distintos = async col => {
      const [r] = await pool.execute(`SELECT DISTINCT ${col} AS v FROM estoque WHERE ${col} IS NOT NULL AND ${col} <> '' ORDER BY ${col}`);
      return r.map(x => x.v);
    };
    // Totais e contagens (valor em estoque, ativos, em falta, abaixo do mínimo) são RESUMO administrativo: só com a chave `administrativo.ver`.
    // O operador recebe só os filtros que a tela precisa (classes, unidades, fornecedores) para listar os itens e dar baixa.
    const administrativo = req.acesso.permissoes.has('administrativo.ver');
    // ?parte=filtros (o que a tela usa para trabalhar: classes, unidades, fornecedores) ou ?parte=totais (resumo, só com a chave,
    // buscado pela tela só quando o olho dos resumos abre); sem o parâmetro vem tudo, como sempre.
    const parte = req.query.parte === 'filtros' || req.query.parte === 'totais' ? req.query.parte : 'tudo';
    const querTotais = administrativo && parte !== 'filtros';
    const querFiltros = parte !== 'totais';
    // as leituras são independentes: saem JUNTAS (cada ida ao banco custa ~190 ms no Render)
    const [[[tot]], classes, unidades, fornecedores] = await Promise.all([
      querTotais ? pool.execute(
        `SELECT SUM(CASE WHEN CLASSE = 'Revestimento' THEN (TAMANHO * VALOR * QTD_ESTOQUE) ELSE (VALOR * QTD_ESTOQUE) END) AS total,
                SUM(SITUACAO = 'Ativo') AS ativos,
                SUM(SITUACAO = 'Ativo' AND QTD_ESTOQUE <= 0) AS falta,
                SUM(SITUACAO = 'Ativo' AND QTD_ESTOQUE > 0 AND MIN_ESTOQUE > 0 AND QTD_ESTOQUE <= MIN_ESTOQUE) AS minimo
         FROM estoque`) : Promise.resolve([[{}]]),
      querFiltros ? distintos('CLASSE') : [], querFiltros ? distintos('UNIDADE') : [], querFiltros ? distintos('FORNECEDOR') : []
    ]);
    const filtros = querFiltros ? { classes, unidades, fornecedores } : {};
    const totais = { valorTotal: numEstq(tot.total), ativos: Number(tot.ativos) || 0, falta: Number(tot.falta) || 0, minimo: Number(tot.minimo) || 0 };
    res.json(querTotais ? semValores(req, { ...totais, ...filtros }, ['valorTotal']) : filtros);
  } catch (err) {
    console.error('Erro /estoque/resumo:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// txt_codigo_TextChanged: ficha completa do produto
registro.rota('get', '/estoque/item/:codigo', ['estoque.ver'], async (req, res) => {
  try {
    const [[rows], temImagem] = await Promise.all([
      pool.execute('SELECT * FROM estoque WHERE CODIGO = ? LIMIT 1', [req.params.codigo]),
      temImagemEstoque(pool, req.params.codigo)
    ]);
    if (!rows.length) return res.status(404).json({ error: 'Produto não encontrado' });
    const r = rows[0];
    res.json(semValores(req, {
      codigo: r.CODIGO, codBarras: r.CODIGO_BARRA ?? '', fornecedor: r.FORNECEDOR ?? '', codFornecedor: r.COD_FORNECEDOR ?? '',
      prodFornecedor: r.NOME_PRODUTO_FORNECEDOR ?? '', produto: r.NOME_PRODUTO ?? '', classe: r.CLASSE ?? '',
      unidade: r.UNIDADE ?? '', situacao: r.SITUACAO ?? '', qtd: numEstq(r.QTD_ESTOQUE), minimo: numEstq(r.MIN_ESTOQUE),
      frete: numEstq(r.FRETE), ipi: numEstq(r.IPI), perda: numEstq(r.PERDA), valor: numEstq(r.VALOR),
      altura: numEstq(r.ALTURA), largura: numEstq(r.LARGURA), tamanho: numEstq(r.TAMANHO),
      aguardando: r.AGUARDANDO ?? '', observacao: r.OBSERVACAO ?? '', temImagem
    }, ['valor', 'frete', 'ipi']));
  } catch (err) {
    console.error('Erro /estoque/item:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Salvar_Estoque: mesmas validações do VB; INSERT se o código não existe, senão UPDATE
registro.rota('post', '/estoque/salvar', ['estoque.editar'], preservarDoBanco({
  sql: 'SELECT VALOR, FRETE, IPI FROM estoque WHERE CODIGO = ? LIMIT 1',
  chave: b => parseInt(b.codigo, 10) || 0,
  mapa: { valor: 'VALOR', frete: 'FRETE', ipi: 'IPI' },
  mensagemNovo: 'Cadastrar item novo exige permissão de valores.'
}), async (req, res) => {
  const b = req.body || {};
  const d = {
    codBarras: txtEstq(b.codBarras, 20), fornecedor: txtEstq(b.fornecedor), codFornecedor: txtEstq(b.codFornecedor, 100),
    prodFornecedor: txtEstq(b.prodFornecedor), produto: String(b.produto ?? '').trim(), classe: txtEstq(b.classe, 100),
    unidade: txtEstq(b.unidade, 50), situacao: b.situacao === 'Inativo' ? 'Inativo' : 'Ativo',
    qtd: numEstq(b.qtd), minimo: numEstq(b.minimo), frete: numEstq(b.frete), ipi: numEstq(b.ipi), perda: numEstq(b.perda),
    valor: numEstq(b.valor), altura: numEstq(b.altura), largura: numEstq(b.largura), tamanho: numEstq(b.tamanho),
    observacao: txtEstq(b.observacao, 2000)
  };
  const erro = msg => res.status(400).json({ error: msg });
  if (d.produto.length < 1 || d.produto.length > 255) return erro('O nome do produto precisa conter no mínimo 1 e no máximo 255 caracteres !');
  if (!d.codBarras) return erro('Este produto está sem código de barras!');
  if (d.fornecedor && !d.prodFornecedor) return erro('Você deve fornecer um nome do produto do fornecedor!');
  if (!d.classe) return erro('Você deve inserir uma classe para este produto!');
  if (!d.unidade) return erro('Você deve inserir um tipo de unidade para este produto!');
  if (!(d.valor > 0)) return erro('O valor do produto precisa ser maior que 0!');
  try {
    const codigo = parseInt(b.codigo, 10) || 0;
    const [existe] = codigo ? await pool.execute('SELECT CODIGO FROM estoque WHERE CODIGO = ? LIMIT 1', [codigo]) : [[]];
    const [dup] = await pool.execute('SELECT CODIGO FROM estoque WHERE NOME_PRODUTO = ? AND CODIGO <> ? LIMIT 1', [d.produto, existe.length ? codigo : 0]);
    if (dup.length) return erro('Este nome de produto já existe!');
    const valores = [d.codBarras, d.fornecedor, d.codFornecedor, d.prodFornecedor, d.produto, d.classe, d.unidade, d.situacao,
      d.qtd, d.minimo, d.frete, d.ipi, d.perda, d.valor, d.altura, d.largura, d.tamanho, d.observacao];
    if (existe.length) {
      await pool.execute(
        `UPDATE estoque SET CODIGO_BARRA=?, FORNECEDOR=?, COD_FORNECEDOR=?, NOME_PRODUTO_FORNECEDOR=?, NOME_PRODUTO=?, CLASSE=?,
         UNIDADE=?, SITUACAO=?, QTD_ESTOQUE=?, MIN_ESTOQUE=?, FRETE=?, IPI=?, PERDA=?, VALOR=?, ALTURA=?, LARGURA=?, TAMANHO=?, OBSERVACAO=?
         WHERE CODIGO = ?`, [...valores, codigo]);
      return res.json({ ok: true, codigo, acao: 'atualizado', mensagem: 'O registro foi atualizado com sucesso !' });
    }
    // item e limpeza de foto antiga no mesmo código entram juntos (ou nenhum dos dois)
    const novo = await emTransacao(pool, res, '/estoque/salvar', async conn => {
      const [r] = await conn.execute(
        `INSERT INTO estoque (CODIGO_BARRA, FORNECEDOR, COD_FORNECEDOR, NOME_PRODUTO_FORNECEDOR, NOME_PRODUTO, CLASSE, UNIDADE, SITUACAO,
         QTD_ESTOQUE, MIN_ESTOQUE, FRETE, IPI, PERDA, VALOR, ALTURA, LARGURA, TAMANHO, AGUARDANDO, OBSERVACAO)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'',?)`, valores);
      await apagarImagemEstoque(conn, r.insertId);
      return r.insertId;
    });
    if (novo === undefined) return; // emTransacao já respondeu o erro
    res.json({ ok: true, codigo: novo, acao: 'inserido', mensagem: 'O registro foi inserido com sucesso !' });
  } catch (err) {
    console.error('Erro /estoque/salvar:', err.message);
    res.status(500).json({ error: 'Ocorreu um erro ao salvar o produto!' });
  }
});

// Gerar_Codigo_Barras: mantém o EAN-13 do produto ou gera um novo, único na tabela
function digitoEAN13(doze) {
  const soma = [...doze].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return String((10 - (soma % 10)) % 10);
}
registro.rota('post', '/estoque/codigo_barras', ['estoque.editar'], async (req, res) => {
  try {
    const atual = txtEstq(req.body?.atual, 20);
    const produto = txtEstq(req.body?.produto);
    if (/^\d{13}$/.test(atual) && produto) {
      const [r] = await pool.execute('SELECT CODIGO FROM estoque WHERE CODIGO_BARRA = ? AND NOME_PRODUTO = ? LIMIT 1', [atual, produto]);
      if (r.length) return res.json({ jaPossui: true, codigo: atual, mensagem: 'Este produto já possui um código de barras' });
    }
    for (let i = 0; i < 20; i++) {
      const doze = '789' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
      const ean = doze + digitoEAN13(doze);
      const [r] = await pool.execute('SELECT CODIGO FROM estoque WHERE CODIGO_BARRA = ? LIMIT 1', [ean]);
      if (!r.length) return res.json({ jaPossui: false, codigo: ean });
    }
    res.status(500).json({ error: 'Não foi possível gerar um código de barras único.' });
  } catch (err) {
    console.error('Erro /estoque/codigo_barras:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// BackgroundWorker2: entradas x saídas dos últimos 12 meses + médias dos meses com movimento
registro.rota('get', '/estoque/movimentacao', ['estoque.ver', 'administrativo.ver'], async (req, res) => {
  const produto = txtEstq(req.query.produto);
  if (!produto) return res.json([]);
  const porMes = async tabela => {
    try {
      const [r] = await pool.execute(
        `SELECT DATE_FORMAT(DATA, '%Y-%m') AS mes, SUM(QTD) AS qtd FROM ${tabela}
         WHERE NOME_PRODUTO = ? AND DATA >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 11 MONTH), '%Y-%m-01')
         GROUP BY DATE_FORMAT(DATA, '%Y-%m')`, [produto]);
      return Object.fromEntries(r.map(x => [x.mes, numEstq(x.qtd)]));
    } catch { return {}; }
  };
  const [ent, sai] = await Promise.all([porMes('entrada_estoque'), porMes('saida_estoque')]);
  const hoje = new Date();
  const meses = [];
  for (let x = -11; x <= 0; x++) {
    const m = new Date(hoje.getFullYear(), hoje.getMonth() + x, 1);
    const chave = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    meses.push({ mes: chave, entrada: ent[chave] || 0, saida: sai[chave] || 0 });
  }
  res.json(meses);
});

// ============================================================
// CADASTRO DE PRODUTOS (venda) — fiel ao frm_Cadastro_Produtos.vb
// ============================================================
// Carrega_Treenodes: classes → produtos (exceto situação 'Consulta') + próximo código
registro.rota('get', '/produtos', ['produtos.ver'], async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT CODIGO, MODELO, CLASSE, SITUACAO FROM cadastro_de_produtos
       WHERE SITUACAO <> 'Consulta' OR SITUACAO IS NULL ORDER BY CLASSE, MODELO`);
    const [[mx]] = await pool.execute('SELECT MAX(CODIGO) AS m FROM cadastro_de_produtos');
    res.json({
      proximoCodigo: (parseInt(mx.m, 10) || 0) + 1,
      produtos: rows.map(r => ({ codigo: r.CODIGO, modelo: r.MODELO, classe: r.CLASSE || '', situacao: r.SITUACAO || '' }))
    });
  } catch (err) {
    console.error('Erro /produtos:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Combos: classes existentes, classes de acabamento e acessórios (complementos)
registro.rota('get', '/produtos/opcoes', ['produtos.ver'], async (req, res) => {
  const lista = async sql => { try { const [r] = await pool.execute(sql); return r.map(x => x.v).filter(Boolean); } catch { return []; } };
  res.json({
    classes: await lista('SELECT DISTINCT CLASSE AS v FROM cadastro_de_produtos ORDER BY CLASSE'),
    classesAcabamento: await lista('SELECT DISTINCT CLASSE AS v FROM acabamentos ORDER BY CLASSE ASC'),
    complementos: await lista("SELECT MODELO AS v FROM cadastro_de_produtos WHERE CLASSE = 'Acessórios' ORDER BY MODELO")
  });
});

// txt_Codigo_TextChanged: ficha do produto + o que ele tem permitido
registro.rota('get', '/produtos/item/:codigo', ['produtos.ver'], async (req, res) => {
  try {
    // SELECT * como no VB: colunas ausentes na tabela não derrubam a ficha
    const [rows] = await pool.execute('SELECT * FROM cadastro_de_produtos WHERE CODIGO = ? LIMIT 1', [req.params.codigo]);
    if (!rows.length) return res.status(404).json({ error: 'Produto não encontrado' });
    const r = rows[0];
    const modelo = r.MODELO || '';
    const permitidos = async sql => { try { const [x] = await pool.execute(sql, [modelo]); return x.map(y => y.v).filter(Boolean); } catch { return []; } };
    res.json(semValores(req, {
      codigo: r.CODIGO, modelo, classe: r.CLASSE || '', tipoPuxador: r.TIPO_PUXADOR || '',
      descontoVidro: numEstq(r.DESCONTO_VIDRO), descPerfPux: numEstq(r.DESC_PERF_PUX),
      valorFixo: numEstq(r.VALOR_FIXO),
      observacao: r.OBSERVACAO || '', complementos: r.COMPLEMENTOS || '', classeAcabamento: r.CLASSE_ACABAMENTOS || '',
      situacao: r.SITUACAO || '', temImagem: r.IMAGEM != null && r.IMAGEM.length > 0,
      permitidos: {
        tiposProduto: await permitidos('SELECT TIPO_PRODUTO AS v FROM perfis_permitidos WHERE MODELO = ? ORDER BY TIPO_PRODUTO'),
        acabamentos: await permitidos('SELECT ACABAMENTO AS v FROM acabamentos_permitidos WHERE MODELO = ? ORDER BY ACABAMENTO'),
        puxadores: await permitidos('SELECT PUXADOR_PERMITIDO AS v FROM puxadores_permitidos WHERE MODELO = ? ORDER BY PUXADOR_PERMITIDO'),
        revestimentos: await permitidos('SELECT REVESTIMENTO_PERMITIDO AS v FROM revestimentos_permitidos WHERE MODELO = ? ORDER BY REVESTIMENTO_PERMITIDO'),
        divisores: await permitidos('SELECT DIVISOR AS v FROM divisores_permitidos WHERE MODELO = ? ORDER BY DIVISOR')
      }
    }, ['valorFixo']));
  } catch (err) {
    console.error('Erro /produtos/item:', err.code, err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Imagem do produto (coluna IMAGEM, a mesma que o VB lê)
registro.rota('get', '/produtos/imagem/:codigo', ['produtos.ver'], async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT IMAGEM FROM cadastro_de_produtos WHERE CODIGO = ? LIMIT 1', [req.params.codigo]);
    if (!rows.length || !rows[0].IMAGEM) return res.status(404).json({ error: 'Sem imagem' });
    res.set('Content-Type', 'image/jpeg').set('Cache-Control', 'no-store').send(rows[0].IMAGEM);
  } catch (err) {
    if (err.code === 'ER_BAD_FIELD_ERROR') return res.status(404).json({ error: 'Sem imagem' });
    console.error('Erro /produtos/imagem:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});
registro.rota('put', '/produtos/imagem/:codigo', ['produtos.editar'], express.raw({ type: ['image/jpeg', 'image/png'], limit: '3mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Imagem inválida' });
  try {
    const [r] = await pool.execute('UPDATE cadastro_de_produtos SET IMAGEM = ? WHERE CODIGO = ?', [req.body, req.params.codigo]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Salve o produto antes de enviar a imagem.' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Erro PUT /produtos/imagem:', err.message);
    if (err.code === 'ER_BAD_FIELD_ERROR') return res.status(400).json({ error: 'A tabela cadastro_de_produtos não tem a coluna IMAGEM.' });
    res.status(500).json({ error: 'Erro ao salvar a imagem' });
  }
});

// Salvar_Registro: mesmas validações; INSERT (sempre Ativo) ou UPDATE pela existência do CODIGO
registro.rota('post', '/produtos/salvar', ['produtos.editar'], preservarDoBanco({
  sql: 'SELECT VALOR_FIXO FROM cadastro_de_produtos WHERE CODIGO = ? LIMIT 1',
  chave: b => String(b.codigo ?? '').trim(),
  mapa: { valorFixo: 'VALOR_FIXO' },
  mensagemNovo: 'Cadastrar produto novo exige permissão de valores.'
}), async (req, res) => {
  const b = req.body || {};
  const erro = msg => res.status(400).json({ error: msg });
  const codigo = String(b.codigo ?? '').trim();
  const modelo = String(b.modelo ?? '').trim();
  const classe = txtEstq(b.classe, 100);
  const tipoPuxador = txtEstq(b.tipoPuxador, 50);
  const classeAcabamento = txtEstq(b.classeAcabamento, 100);
  const vazioParaNull = v => (v ? v : null);
  if (!/^\d+$/.test(codigo)) return erro('Favor inserir o CÓDIGO do produto');
  if (!modelo) return erro('Favor inserir o MODELO do produto');
  if (modelo.length > 255) return erro('Dados muito longos para o campo. Reduza o tamanho do texto.');
  if (classe === 'Puxador' && !tipoPuxador) return erro('Favor escolher o tipo de puxador !');
  if (!classeAcabamento) return erro('Favor inserir a CLASSE do ACABAMENTO');
  if (String(b.valorFixo ?? '').trim() === '') return erro('Favor inserir o VALOR FIXO do produto');
  // a web só usa o VALOR_FIXO; o VALOR_CHEIO (coluna do VB) não é editado aqui
  const valorFixo = numEstq(b.valorFixo);
  const campos = [modelo, valorFixo, numEstq(b.descontoVidro), vazioParaNull(tipoPuxador), vazioParaNull(classe),
    numEstq(b.descPerfPux)];
  const obs = vazioParaNull(txtEstq(b.observacao, 2000));
  const compl = vazioParaNull(txtEstq(b.complementos));
  let con;
  try {
    con = await pool.getConnection();
    await con.beginTransaction();
    const [ex] = await con.execute('SELECT COUNT(*) AS n FROM cadastro_de_produtos WHERE CODIGO = ?', [codigo]);
    const existe = Number(ex[0].n) > 0;
    if (existe) {
      const situacao = b.situacao === 'Ativo' ? 'Ativo' : 'Inativo';
      await con.execute(
        `UPDATE cadastro_de_produtos SET MODELO = ?, VALOR_FIXO = ?, DESCONTO_VIDRO = ?, TIPO_PUXADOR = ?,
         CLASSE = ?, DESC_PERF_PUX = ?, SITUACAO = ?, OBSERVACAO = ?, COMPLEMENTOS = ?, CLASSE_ACABAMENTOS = ? WHERE CODIGO = ?`,
        [...campos, situacao, obs, compl, classeAcabamento, codigo]);
    } else {
      // produto novo: o VB ainda lê VALOR_CHEIO → grava igual ao VALOR_FIXO para nunca ficar vazio
      await con.execute(
        `INSERT INTO cadastro_de_produtos (CODIGO, MODELO, VALOR_FIXO, VALOR_CHEIO, DESCONTO_VIDRO, TIPO_PUXADOR, CLASSE,
         DESC_PERF_PUX, SITUACAO, OBSERVACAO, COMPLEMENTOS, CLASSE_ACABAMENTOS) VALUES (?,?,?,?,?,?,?,?,'Ativo',?,?,?)`,
        [codigo, modelo, valorFixo, valorFixo, ...campos.slice(2), obs, compl, classeAcabamento]);
    }
    await con.commit();
    res.json({ ok: true, codigo: Number(codigo), mensagem: existe ? 'Registro atualizado com sucesso!' : 'Registro inserido com sucesso!' });
  } catch (err) {
    if (con) await con.rollback().catch(() => {});
    console.error('Erro /produtos/salvar:', err.message);
    const msgs = {
      ER_DUP_ENTRY: 'Código já existe no sistema!',
      ER_NO_REFERENCED_ROW_2: 'Erro de integridade referencial. Verifique os dados relacionados.',
      ER_DATA_TOO_LONG: 'Dados muito longos para o campo. Reduza o tamanho do texto.',
      ER_BAD_FIELD_ERROR: 'Erro na estrutura da tabela. Contate o suporte técnico.'
    };
    res.status(msgs[err.code] ? 400 : 500).json({ error: msgs[err.code] || 'Erro inesperado ao salvar o produto.' });
  } finally {
    if (con) con.release();
  }
});

// ============================================================
// FINANCEIRO — FLUXO DE CAIXA (fiel ao frm_Fluxo_Caixa.vb)
// ============================================================
const SITUACOES_FLUXO = ['Recebido', 'A Receber', 'Pago', 'A Pagar', 'Faturado', 'Protestado', 'Atrasado'];
const COLUNAS_FLUXO = `ID, DATE_FORMAT(DATA, '%Y-%m-%d') AS DATA, RAZAO_SOCIAL, RAZAO_FABRICANTE, PEDIDO, PDV, PRE_NOTA_FISCAL,
  NOTA_FISCAL, FORMA_PGTO, BANCO, SITUACAO, VALOR, OBSERVACAO_GERAL, COD_CLASSIFICACAO`;
const linhaFluxo = r => ({
  id: r.ID, data: r.DATA, cliente: r.RAZAO_SOCIAL || '', fornecedor: r.RAZAO_FABRICANTE || '', pedido: r.PEDIDO ?? '',
  pdv: r.PDV ?? '', preNota: r.PRE_NOTA_FISCAL ?? '', notaFiscal: r.NOTA_FISCAL ?? '', formaPgto: r.FORMA_PGTO || '',
  banco: r.BANCO || '', situacao: r.SITUACAO || '', valor: numEstq(r.VALOR), observacao: r.OBSERVACAO_GERAL || '',
  codClassificacao: r.COD_CLASSIFICACAO == null ? null : Number(r.COD_CLASSIFICACAO)
});
function limitesMes(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  const hoje = new Date();
  const ano = m ? +m[1] : hoje.getFullYear(), mes = m ? +m[2] : hoje.getMonth() + 1;
  const ultimo = new Date(ano, mes, 0).getDate();
  const p2 = n => String(n).padStart(2, '0');
  return [`${ano}-${p2(mes)}-01`, `${ano}-${p2(mes)}-${p2(ultimo)}`];
}

// Carregar_Dados (cmb_pesquisa), meses anterior/próximo, filtro por situação e pesquisa
registro.rota('get', '/fluxo', ['financeiro.ver', 'valores.ver'], async (req, res) => {
  try {
    const modo = String(req.query.modo || 'mes');
    const where = [], params = [];
    const [ini, fim] = limitesMes(req.query.mes);
    const busca = txtEstq(req.query.busca, 100);
    const situacao = txtEstq(req.query.situacao, 50);
    if (parseInt(req.query.id, 10) > 0) {
      where.push('ID = ?'); params.push(parseInt(req.query.id, 10));   // abrir um registro específico
    } else if (busca) {
      const campos = ['PEDIDO', 'PDV', 'PRE_NOTA_FISCAL', 'NOTA_FISCAL', 'VALOR', 'BANCO', 'SITUACAO', 'RAZAO_FABRICANTE',
                      'RAZAO_SOCIAL', 'FORMA_PGTO', 'OBSERVACAO_GERAL'];
      where.push('(' + campos.map(c => `CAST(${c} AS CHAR) LIKE ?`).join(' OR ') + ')');
      campos.forEach(() => params.push(`%${busca}%`));
    } else if (modo === 'todos') {
      // sem filtro
    } else if (['recebido', 'a_receber', 'pago', 'a_pagar'].includes(modo)) {
      where.push('SITUACAO = ?');
      params.push({ recebido: 'Recebido', a_receber: 'A receber', pago: 'Pago', a_pagar: 'A pagar' }[modo]);
    } else if (modo === 'hoje') {
      where.push('DATA = CURDATE()');
    } else if (modo === 'atrasados') {
      where.push("(SITUACAO = 'Atrasado' OR SITUACAO = 'Protestado')");
    } else {
      where.push('DATA BETWEEN ? AND ?');
      params.push(ini, fim);
      if (situacao) { where.push('SITUACAO = ?'); params.push(situacao); }
    }
    const [rows] = await pool.execute(
      `SELECT ${COLUNAS_FLUXO} FROM fluxo_de_caixa ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY DATA DESC, ID DESC`, params);
    res.json(rows.map(linhaFluxo));
  } catch (err) {
    console.error('Erro /fluxo:', err.message);
    res.status(500).json({ error: 'Erro ao carregar o fluxo de caixa' });
  }
});

// Carregar_Resumo_Mes (mês atual) — mesmas somas do VB
registro.rota('get', '/fluxo/resumo', ['financeiro.ver', 'valores.ver'], async (req, res) => {
  try {
    const [[r]] = await pool.execute(`SELECT
      SUM(IF(MONTH(DATA)=MONTH(NOW()) AND YEAR(DATA)=YEAR(NOW()) AND SITUACAO='Pago', VALOR, 0)) AS pago,
      SUM(IF(MONTH(DATA)=MONTH(NOW()) AND YEAR(DATA)=YEAR(NOW()) AND SITUACAO='Recebido', VALOR, 0)) AS recebido,
      SUM(IF(MONTH(DATA)=MONTH(NOW()) AND YEAR(DATA)=YEAR(NOW()) AND SITUACAO='A pagar', VALOR, 0)) AS a_pagar,
      SUM(IF(MONTH(DATA)=MONTH(NOW()) AND YEAR(DATA)=YEAR(NOW()) AND SITUACAO='A receber', VALOR, 0)) AS a_receber,
      SUM(IF(DATA < CURDATE() AND SITUACAO='A receber', VALOR, 0)) AS atrasado,
      -- recebimentos já marcados como Atrasado/Protestado (entradas: tem cliente e não tem fornecedor)
      SUM(IF(SITUACAO IN ('Atrasado', 'Protestado') AND COALESCE(RAZAO_SOCIAL, '') <> ''
             AND COALESCE(RAZAO_FABRICANTE, '') = '', VALOR, 0)) AS marcados_atrasado
      FROM fluxo_de_caixa`);
    const v = k => numEstq(r[k]);
    // saldo idêntico ao VB: desconta só o "a receber" vencido, que já estava somado em a_receber
    const saldo = v('recebido') + v('a_receber') - v('atrasado') - v('pago') - v('a_pagar');
    res.json({
      pago: v('pago'), recebido: v('recebido'), aPagar: v('a_pagar'), aReceber: v('a_receber'),
      atrasado: v('atrasado') + v('marcados_atrasado'),
      aReceberVencido: v('atrasado'), marcadosAtrasado: v('marcados_atrasado'), saldo
    });
  } catch (err) {
    console.error('Erro /fluxo/resumo:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// Tabela do cadastro de bancos (colunas NUMERO, NOME). NOME pendente de confirmação no banco real (SHOW TABLES LIKE '%banc%').
const TABELA_BANCOS_CADASTRO = 'bancos';

// Combos: situações existentes, formas de pagamento, bancos, clientes, fornecedores e próximo ID
registro.rota('get', '/fluxo/opcoes', ['financeiro.ver', 'valores.ver'], async (req, res) => {
  const lista = async sql => { try { const [r] = await pool.execute(sql); return r.map(x => x.v).filter(Boolean); } catch { return []; } };
  // Bancos = cadastro de bancos (NUMERO, NOME) + bancos já usados em movimentos (DISTINCT BANCO). Antes só havia
  // o DISTINCT: banco cadastrado sem movimento nunca aparecia. A tabela do cadastro é lida à parte: se faltar ou
  // falhar, a lista continua só com os bancos dos movimentos (o erro vai ao log, só com o código).
  const bancosCadastrados = pool.execute(`SELECT NOME AS v FROM ${TABELA_BANCOS_CADASTRO} WHERE TRIM(NOME) <> '' ORDER BY NOME`)
    .then(([r]) => r.map(x => x.v))
    .catch(err => { console.error('Erro /fluxo/opcoes (cadastro de bancos):', err.code || 'sem código'); return []; });
  // as leituras são independentes: saem JUNTAS (cada ida ao banco custa ~190 ms no Render; eram 6 em série)
  const [[[mx]], situacoes, formas, bancosMovimentos, cadastrados, clientes, fornecedores] = await Promise.all([
    pool.execute('SELECT MAX(ID) AS m FROM fluxo_de_caixa').catch(() => [[{ m: 0 }]]),
    lista('SELECT DISTINCT SITUACAO AS v FROM fluxo_de_caixa ORDER BY SITUACAO ASC'),
    lista("SELECT DISTINCT FORMA_PGTO AS v FROM fluxo_de_caixa WHERE FORMA_PGTO <> '' ORDER BY FORMA_PGTO"),
    lista("SELECT DISTINCT BANCO AS v FROM fluxo_de_caixa WHERE BANCO <> '' ORDER BY BANCO"),
    bancosCadastrados,
    lista('SELECT RAZAO_SOCIAL AS v FROM cadastro_clientes ORDER BY RAZAO_SOCIAL'),
    lista(`SELECT RAZAO_FABRICANTE AS v FROM cadastro_fornecedores WHERE RAZAO_FABRICANTE <> ''
           UNION SELECT DISTINCT RAZAO_FABRICANTE FROM fluxo_de_caixa WHERE RAZAO_FABRICANTE <> '' ORDER BY v`)
  ]);
  const bancos = juntarBancos(cadastrados, bancosMovimentos);
  res.json({ proximoId: (parseInt(mx.m, 10) || 0) + 1, situacoes, formas, bancos, clientes, fornecedores });
});

// Árvore de categorias (fluxo_de_caixa_classificacao: TIPO > CLASSE1 > CLASSE2 > CLASSE3)
registro.rota('get', '/fluxo/classificacoes', ['financeiro.ver', 'valores.ver'], async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, TIPO, CLASSE1, CLASSE2, CLASSE3 FROM fluxo_de_caixa_classificacao ORDER BY TIPO, CLASSE1, CLASSE2, CLASSE3');
    res.json(rows.map(r => ({ id: Number(r.id), tipo: r.TIPO || '', classe1: r.CLASSE1 || '', classe2: r.CLASSE2 || '', classe3: r.CLASSE3 || '' })));
  } catch (err) {
    console.error('Erro /fluxo/classificacoes:', err.message);
    res.status(500).json({ error: 'Erro ao carregar as categorias' });
  }
});

// BuscarClassificacaoFornecedor / BuscarClassificacaoCliente
// fornecedor com CF_CV → categoria travada nela; cliente cadastrado → categoria 1; senão o usuário escolhe
registro.rota('get', '/fluxo/classificacao_sugerida', ['financeiro.ver', 'valores.ver'], async (req, res) => {
  const nome = txtEstq(req.query.nome);
  if (!nome) return res.json({ id: null, travado: false });
  try {
    if (req.query.movimento === 'Saída') {
      const [r] = await pool.execute('SELECT CF_CV FROM cadastro_fornecedores WHERE RAZAO_FABRICANTE = ? LIMIT 1', [nome]);
      const v = r.length ? String(r[0].CF_CV ?? '').trim() : '';
      return res.json(v && Number(v) > 0 ? { id: Number(v), travado: true } : { id: null, travado: false });
    }
    const [r] = await pool.execute('SELECT CODIGO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [nome]);
    res.json(r.length ? { id: 1, travado: true } : { id: null, travado: false });
  } catch (err) {
    console.error('Erro /fluxo/classificacao_sugerida:', err.message);
    res.status(500).json({ error: 'Erro ao buscar CF_CV' });
  }
});

// Maiores gastos do mês: saídas (com fornecedor) agrupadas por fornecedor ou por categoria
registro.rota('get', '/fluxo/gastos', ['financeiro.ver', 'valores.ver'], async (req, res) => {
  try {
    const [ini, fim] = limitesMes(req.query.mes);
    const porCategoria = req.query.agrupar === 'categoria';
    const rotulo = porCategoria
      ? "COALESCE(NULLIF(CONCAT_WS(' › ', NULLIF(c.CLASSE2, ''), NULLIF(c.CLASSE3, '')), ''), 'Sem categoria')"
      : 'f.RAZAO_FABRICANTE';
    const [rows] = await pool.execute(
      `SELECT ${rotulo} AS nome, SUM(f.VALOR) AS total, COUNT(*) AS qtd,
              SUM(IF(f.SITUACAO = 'Pago', f.VALOR, 0)) AS pago
       FROM fluxo_de_caixa f
       ${porCategoria ? 'LEFT JOIN fluxo_de_caixa_classificacao c ON c.id = f.COD_CLASSIFICACAO' : ''}
       WHERE f.DATA BETWEEN ? AND ? AND COALESCE(f.RAZAO_FABRICANTE, '') <> ''
       GROUP BY nome ORDER BY total DESC`, [ini, fim]);
    const itens = rows.map(r => ({ nome: r.nome || '—', total: numEstq(r.total), qtd: Number(r.qtd) || 0, pago: numEstq(r.pago) }));
    res.json({ total: itens.reduce((s, i) => s + i.total, 0), itens });
  } catch (err) {
    console.error('Erro /fluxo/gastos:', err.message);
    res.status(500).json({ error: 'Erro ao calcular os gastos do mês' });
  }
});

// Histórico: recebido x pago dos últimos 12 meses
registro.rota('get', '/fluxo/historico', ['financeiro.ver', 'valores.ver'], async (req, res) => {
  try {
    const [rows] = await pool.execute(`SELECT DATE_FORMAT(DATA, '%Y-%m') AS mes,
        SUM(IF(SITUACAO = 'Recebido', VALOR, 0)) AS entrada, SUM(IF(SITUACAO = 'Pago', VALOR, 0)) AS saida
      FROM fluxo_de_caixa WHERE DATA >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 11 MONTH), '%Y-%m-01')
      GROUP BY DATE_FORMAT(DATA, '%Y-%m')`);
    const porMes = Object.fromEntries(rows.map(r => [r.mes, r]));
    const hoje = new Date(), saida = [];
    for (let x = -11; x <= 0; x++) {
      const m = new Date(hoje.getFullYear(), hoje.getMonth() + x, 1);
      const k = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
      saida.push({ mes: k, entrada: numEstq(porMes[k]?.entrada), saida: numEstq(porMes[k]?.saida) });
    }
    res.json(saida);
  } catch (err) {
    console.error('Erro /fluxo/historico:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// SalvarToolStripMenuItem_Click: mesmas validações. Com id = edição: UPDATE só daquele ID (sumiu = 404). Sem id = inclusão: INSERT simples
// com ID = MAX(ID)+1; se outro lançamento pegou o mesmo ID ao mesmo tempo, tenta o seguinte (nunca sobrescreve uma linha existente).
const TENTATIVAS_ID_FLUXO = 3;
registro.rota('post', '/fluxo/salvar', ['financeiro.lancar', 'valores.ver'], async (req, res) => {
  const b = req.body || {};
  const erro = msg => res.status(400).json({ error: msg });
  const formaPgto = txtEstq(b.formaPgto, 100);
  if (!formaPgto) return erro('Favor escolher uma forma de pagamento!');
  const data = String(b.data || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || isNaN(new Date(data + 'T00:00:00'))) return erro('Favor inserir uma data válida!');
  const valor = numEstq(b.valor);
  if (valor === 0) return erro('Favor inserir um valor!');
  const situacao = txtEstq(b.situacao, 50);
  if (!situacao) return erro('Favor escolher a situação desse registro!');
  const classificacao = parseInt(b.codClassificacao, 10);
  if (!(classificacao > 0)) return erro('Favor escolher uma categoria!');
  const nome = txtEstq(b.nome) || null;
  const fabricante = b.movimento === 'Saída' ? nome : null;
  const social = b.movimento === 'Entrada' ? nome : null;
  // mesmos valores, na mesma ordem, para o UPDATE e para o INSERT (o ID vai no fim ou no começo)
  const campos = [data, fabricante, social, txtEstq(b.pedido, 50), txtEstq(b.pdv, 50), txtEstq(b.preNota, 50), txtEstq(b.notaFiscal, 50),
    formaPgto, txtEstq(b.banco, 100), situacao, valor, txtEstq(b.observacao, 2000), classificacao];
  try {
    // id: vazio/0/ausente = inclusão; qualquer outra coisa precisa ser um inteiro positivo (nunca "12abc" virando 12 nem lixo virando inclusão)
    const idTexto = b.id === undefined || b.id === null ? '' : String(b.id).trim();
    if (idTexto !== '' && idTexto !== '0' && !/^[1-9]\d{0,9}$/.test(idTexto)) return erro('Registro inválido: reabra o movimento e tente de novo.');
    const idEdicao = idTexto === '' ? 0 : Number(idTexto);
    if (idEdicao) {
      const [r] = await pool.execute(
        `UPDATE fluxo_de_caixa SET DATA = ?, RAZAO_FABRICANTE = ?, RAZAO_SOCIAL = ?, PEDIDO = ?, PDV = ?, PRE_NOTA_FISCAL = ?, NOTA_FISCAL = ?,
           FORMA_PGTO = ?, BANCO = ?, SITUACAO = ?, VALOR = ?, OBSERVACAO_GERAL = ?, COD_CLASSIFICACAO = ? WHERE ID = ?`, [...campos, idEdicao]);
      // mysql2 conta as linhas que casaram (não só as que mudaram): 0 = o registro não existe mais
      if (!r || !r.affectedRows) return res.status(404).json({ error: 'Registro não encontrado. Ele pode ter sido excluído; atualize a lista e tente de novo.' });
      return res.json({ ok: true, id: idEdicao, mensagem: 'Registro salvo com sucesso!' });
    }
    for (let tentativa = 1; ; tentativa++) {
      const [[mx]] = await pool.execute('SELECT MAX(ID) AS m FROM fluxo_de_caixa');
      const id = (parseInt(mx?.m, 10) || 0) + 1;   // Contar_Registros
      try {
        await pool.execute(
          `INSERT INTO fluxo_de_caixa (ID, DATA, RAZAO_FABRICANTE, RAZAO_SOCIAL, PEDIDO, PDV, PRE_NOTA_FISCAL, NOTA_FISCAL, FORMA_PGTO,
             BANCO, SITUACAO, VALOR, OBSERVACAO_GERAL, COD_CLASSIFICACAO)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [id, ...campos]);
        return res.json({ ok: true, id, mensagem: 'Registro salvo com sucesso!' });
      } catch (err) {
        if (!(err && err.errno === 1062)) throw err;
        if (tentativa >= TENTATIVAS_ID_FLUXO) {
          return res.status(409).json({ error: 'Outro lançamento foi gravado ao mesmo tempo e o registro não foi salvo. Tente de novo.' });
        }
      }
    }
  } catch (err) {
    console.error('Erro /fluxo/salvar:', err.message);
    res.status(500).json({ error: 'Erro ao salvar no fluxo de caixa.' });
  }
});

// Menu "Alterar para ..." — aceita vários registros de uma vez
registro.rota('post', '/fluxo/situacao', ['financeiro.lancar', 'valores.ver'], async (req, res) => {
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(n => parseInt(n, 10)).filter(n => n > 0).slice(0, 500);
  const situacao = String(req.body?.situacao || '');
  if (!ids.length) return res.status(400).json({ error: 'Favor escolher um item para ser alterado!' });
  if (!SITUACOES_FLUXO.includes(situacao)) return res.status(400).json({ error: 'Situação inválida' });
  try {
    // mysql2 conta como affectedRows as linhas que CASARAM, não as que mudaram; por isso o filtro
    // "SITUACAO diferente" faz o contador valer só para quem realmente trocou de situação.
    const [r] = await pool.execute(
      `UPDATE fluxo_de_caixa SET SITUACAO = ? WHERE ID IN (${ids.map(() => '?').join(',')}) AND (SITUACAO IS NULL OR SITUACAO <> ?)`,
      [situacao, ...ids, situacao]);
    res.json({ ok: true, alterados: r.affectedRows });
  } catch (err) {
    console.error('Erro /fluxo/situacao:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

registro.rota('delete', '/fluxo/:id', ['financeiro.excluir', 'valores.ver'], async (req, res) => {
  try {
    const [r] = await pool.execute('DELETE FROM fluxo_de_caixa WHERE ID = ?', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Registro não encontrado' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Erro DELETE /fluxo:', err.message);
    res.status(500).json({ error: 'Erro de servidor' });
  }
});

// ================= ADMINISTRAÇÃO DE USUÁRIOS E PERMISSÕES =================
registrarAdmin({ rota: registro.rota, pool, acesso, bcrypt, sessoes });
registrarPortalAdmin({ rota: registro.rota, pool, sessoes: sessoesPortal, email: emailPortal, config: configPortal });
// Autenticação do portal (convite, login com 2º fator, logout, /eu). O cifrador só existe com o portal configurado; sem ele as rotas respondem 503.
const cifraPortal = configPortal.ativo ? criarCripto(configPortal.chaveCripto) : null;
registrarPortalAuth({ portal: registro.portal, portalPublica: registro.portalPublica, pool, sessoes: sessoesPortal, cripto: cifraPortal, config: configPortal });
registrarPortalPedidos({ portal: registro.portal, pool });
registrarPortalFinanceiro({ portal: registro.portal, pool });
registrarPortalDocumentos({ portal: registro.portal, pool });
registrarPortalUsuarios({ portal: registro.portal, pool, sessoes: sessoesPortal, email: emailPortal, config: configPortal });
registrarEstoqueMovimentos({ rota: registro.rota, pool });
registrarPedidosCompra({ rota: registro.rota, pool });
registrarEstoqueQr({ rota: registro.rota, pool });
registrarEstoqueImagem({ rota: registro.rota, pool });
registrarRegras({ rota: registro.rota, pool });
registrarPedOrc({ rota: registro.rota, pool });
registrarEntregas({ rota: registro.rota, pool });
registrarEntregaChecklist({ rota: registro.rota, pool });
registrarCalendario({ rota: registro.rota, pool });
registrarIndicadores({ rota: registro.rota, pool });
registrarTotalPeriodo({ rota: registro.rota, pool });
registrarEtapasProducao({ rota: registro.rota, pool });
registrarFornecedores({ rota: registro.rota, pool });
registrarFuncionarios({ rota: registro.rota, pool });
registrarEpis({ rota: registro.rota, pool });
registrarTintas({ rota: registro.rota, pool });
registrarProdutosProntos({ rota: registro.rota, pool });
registrarKitsCorrer({ rota: registro.rota, pool });
registrarMoveis({ rota: registro.rota, pool });
registrarAmbientes({ rota: registro.rota, pool });
registrarAparencias({ rota: registro.rota, pool });
registrarPesos({ rota: registro.rota, pool });
registrarDanfe({ rota: registro.rota, pool, foraDosEstados });
registrarChecklist({ rota: registro.rota, pool });
registrarSerralheria({ rota: registro.rota, pool, foraDosEstados });
registrarMinhaSemana({ rota: registro.rota, pool });
registrarSemanaAdmin({ rota: registro.rota, pool });
registrarAlarmes({ rota: registro.rota, pool });
registrarFluxoVarios({ rota: registro.rota, pool });
registrarPerfilSecoes({ rota: registro.rota, pool });
registrarProdutosDependencias({ rota: registro.rota, pool });
registrarPesoItens({ rota: registro.rota, pool });
registrarNotas({ rota: registro.rota, pool, foraDosEstados });
registrarImportacaoNotas({ publica: registro.publica, pool });
registrarImportacaoPesos({ publica: registro.publica, pool });
registrarGestao({ rota: registro.rota, pool });
registrarCorte({ rota: registro.rota, pool });
registrarCorteVidros({ rota: registro.rota, pool });
registrarEtiquetas({ rota: registro.rota, pool, foraDosEstados });
registrarCustos({ rota: registro.rota, pool });
registrarPrecosFormacao({ rota: registro.rota, pool });
registrarEstoqueAnalises({ rota: registro.rota, pool });
// leitura de projeto técnico em PDF pela API do Claude (ANTHROPIC_API_KEY; sem chave a rota responde 503 com mensagem clara)
const leituraPdf = registrarLeituraPdf({ rota: registro.rota, pool });
// desenho automático da seção do perfil a partir da imagem (mesma chave da API; só propõe, quem grava é o PUT /perfil_secoes/:codigo)
registrarLeituraImagemPerfil({ rota: registro.rota, pool });

// tratador global: depois de todas as rotas (erro sem detalhe interno na resposta)
app.use(tratadorDeErros);

// ================= SUBIDA =================
// Ordem: todas as rotas precisam estar no registro (senão o servidor não sobe) → escutar a porta (com o portão fechado: 503) →
// preparar o banco (tabelas web_, migrações), repetindo com espera crescente se o banco não responder → abrir o portão.
// Não encerrar por falha de conexão: o Render reiniciaria em loop e o firewall do HostGator bloquearia o IP (seguranca/subida.js).
async function prepararBanco() {
  await instalarTabelas(pool);
  const m = await migrarAcessos(pool, { adminInicial: process.env.WEB_ADMIN_INICIAL || '' });
  if (!m.jaFeita) console.log(`[permissões] migração inicial: ${m.criados} usuário(s) receberam perfil`);
  if ((await acrescentarPermissoesEstoque(pool)).feito) console.log('[permissões] estoque.desfazer e estoque.ajustar acrescentadas aos perfis completos');
  if ((await acrescentarPermissoesPedOrc(pool)).feito) console.log('[permissões] orcamentos.salvar e pedidos.criar acrescentadas');
  if ((await acrescentarPermissoesPrecos(pool)).feito) console.log('[permissões] precos.ver e precos.editar acrescentadas');
  if ((await acrescentarPermissoesPrecosGravar(pool)).feito) console.log('[permissões] precos.gravar acrescentada');
  if ((await acrescentarPermissoesCancelarExcluir(pool)).feito) console.log('[permissões] pedidos.cancelar e pedidos.excluir acrescentadas ao Administrador');
  if ((await acrescentarPermissoesCadastros(pool)).feito) console.log('[permissões] fornecedores.* e funcionarios.* acrescentadas ao Administrador (fornecedores também ao Interno completo)');
  if ((await acrescentarPermissoesTintas(pool)).feito) console.log('[permissões] tintas.* acrescentadas ao Administrador e Interno completo');
  if ((await acrescentarPermissoesNotas(pool)).feito) console.log('[permissões] notas.* acrescentadas ao Administrador e Interno completo');
  if ((await acrescentarPermissoesComprasNfe(pool)).feito) console.log('[permissões] compras_nfe.* acrescentadas ao Administrador e Interno completo');
  if ((await acrescentarPermissoesPesos(pool)).feito) console.log('[permissões] pesos.* acrescentadas ao Administrador e Interno completo');
  if ((await acrescentarPermissoesDanfe(pool)).feito) console.log('[permissões] danfe.ver acrescentada ao Administrador e Interno completo; danfe.enviar e danfe.vincular ao Administrador');
  if ((await acrescentarPermissoesGestao(pool)).feito) console.log('[permissões] gestao.ver e gestao.editar acrescentadas ao Administrador');
  if ((await acrescentarPermissoesCorte(pool)).feito) console.log('[permissões] corte.* acrescentadas ao Administrador e ao Interno completo');
  if ((await acrescentarPermissoesAtendimento(pool)).feito) console.log('[permissões] atendimento.modo acrescentada ao Interno completo e ao Vendedor');
  if ((await acrescentarPermissoesSituacao(pool)).feito) console.log('[permissões] pedidos.situacao acrescentada ao Administrador');
  if ((await acrescentarPermissoesEntregas(pool)).feito) console.log('[permissões] entregas.ver e entregas.programar acrescentadas ao Administrador e Interno completo');
  if ((await acrescentarPermissoesOrcSituacao(pool)).feito) console.log('[permissões] orcamentos.situacao acrescentada ao Administrador, Interno completo e Representante');
  if ((await acrescentarPermissoesChecklist(pool)).feito) console.log('[permissões] pedidos.checklist acrescentada ao Administrador, Interno completo e auxiliares; checklist.enviar ao Administrador e Interno completo');
  if ((await acrescentarPermissoesPerfisDesenho(pool)).feito) console.log('[permissões] perfis.desenho acrescentada ao Administrador e Interno completo');
  if ((await acrescentarPermissoesProdutosDependencias(pool)).feito) console.log('[permissões] produtos.dependencias acrescentada ao Administrador');
  if ((await acrescentarPermissoesEtapas(pool)).feito) console.log('[permissões] etapas.* acrescentadas ao Administrador; etapas.ver e as 5 etapas de produção ao Interno completo');
  try {
    const sem = await semearPerfilSecoes(pool);
    if (sem.feito) console.log(`[banco] biblioteca de seções de perfil: inseridas ${sem.inseridas.join(',') || '-'}; atualizadas ${sem.atualizadas.join(',') || '-'}`);
  } catch (err) { console.error('[banco] não foi possível semear web_perfil_secoes:', err.code || 'sem código'); }
  // coluna IMAGEM (foto do produto): falha não derruba o servidor; só o envio da foto continua recusado
  try {
    if ((await require('./seguranca/coluna_imagem').garantirColunaImagemProduto(pool)).feito) console.log('[banco] coluna cadastro_de_produtos.IMAGEM criada');
  } catch (err) { console.error('[banco] não foi possível criar a coluna IMAGEM:', err.code || 'sem código'); }
  if ((await acrescentarPermissoesPortal(pool)).feito) console.log('[permissões] portal.gerir acrescentada ao Administrador');
  if ((await acrescentarPermissoesIndicadores(pool)).feito) console.log('[permissões] indicadores.ver acrescentada ao Administrador');
  { const a = await acrescentarPermissoesAdministrativo(pool); if (a.feito) console.log(`[permissões] administrativo.ver concedida a ${a.perfis} perfil(is) e ${a.usuarios} usuário(s) por exceção; perfil Operador ${a.operadorCriado ? 'criado' : 'já existia'}`); }
  { const c = await acrescentarPermissoesChecklistEntregas(pool); if (c.feito) console.log(`[permissões] entregas.checklist concedida a ${c.perfis} perfil(is) e ${c.usuarios} usuário(s) que já viam as entregas`); }
  // permissões por ação (2026-11-17): depois da chave administrativa, porque o reagendar só vai a quem já é administrativo
  if ((await acrescentarPermissoesEntregasAcoes(pool)).feito) console.log('[permissões] entregas.programar desdobrada por ação (reagendar só para perfis administrativos)');
  if ((await acrescentarPermissoesPedidosAcoes(pool)).feito) console.log('[permissões] pedidos.data_pronto (de pedidos.situacao) e pedidos.desconto (de orcamentos.criar) acrescentadas');
  if ((await acrescentarPermissoesCompras(pool)).feito) console.log('[permissões] compras.ver e compras.criar concedidas a quem tem estoque.editar');
  if ((await acrescentarPermissoesTarefasAdmin(pool)).feito) console.log('[permissões] tarefas_admin.usar acrescentada ao Administrador');
  if ((await acrescentarPermissoesFuncionarioDocumentos(pool)).feito) console.log('[permissões] Documentos de funcionários acrescentados ao Administrador');
  if ((await acrescentarPermissoesEpi(pool)).feito) console.log('[permissões] epi.ver, epi.registrar e epi.gerir acrescentadas ao Administrador');
  if ((await acrescentarPermissoesProdutosProntos(pool)).feito) console.log('[permissões] produtos_prontos.gerir acrescentada ao Administrador');
  if ((await acrescentarPermissoesKitsCorrer(pool)).feito) console.log('[permissões] kits_correr.gerir acrescentada ao Administrador');
  if ((await acrescentarPermissoesMoveisBiblioteca(pool)).feito) console.log('[permissões] moveis_biblioteca.gerir acrescentada ao Administrador');
  if ((await acrescentarPermissoesAmbientes(pool)).feito) console.log('[permissões] ambientes.gerir acrescentada ao Administrador');
  if ((await acrescentarPermissoesAcabamentos(pool)).feito) console.log('[permissões] acabamentos.gerir acrescentada ao Administrador');
  await garantirAdministrador(pool, { adminInicial: process.env.WEB_ADMIN_INICIAL || '' });
}

async function iniciar() {
  registro.verificar();
  portaoBanco.fechar();
  app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT} (aguardando o banco)`));
  await comRepeticao(prepararBanco, {
    // só o código do erro vai para o log, nunca a mensagem (pode ter endereço do banco)
    aoFalhar: (err, n, ms) => console.error(`[subida] banco indisponível (${err.code}); tentativa ${n} falhou, nova em ${Math.round(ms / 1000)} s`) || (n === 1 ? logarIp() : null)
  });
  portaoBanco.abrir();
  console.log('[subida] banco preparado; sistema liberado');
  // retenção do portal do cliente: na subida e a cada 24 h (nunca nos testes); falha só é registrada, sem detalhe do banco
  if (process.env.NODE_ENV !== 'test') {
    const limpar = () => limparPortal(pool).catch(err => console.error('[portal] limpeza falhou:', err.code || 'sem código'));
    await limpar();
    setInterval(limpar, 24 * 60 * 60 * 1000).unref();
    marcarAtrasados(); // na subida (sem await); o login repete no máximo 1x por hora
    medidor.iniciarRelatorio(pool); // ida e volta ao banco na subida e a cada hora, com o resumo das rotas (log do Render)
  }
}

if (require.main === module) {
  iniciar().catch(err => {
    console.error('FATAL na subida:', err.message);
    process.exit(1);
  });
}

module.exports = { app, pool, acesso, sessoes, configPortal, sessoesPortal, emailPortal, registro, leituraPdf, colunasPdf: pdfPedOrc.colunasPdf };
