// ==========================================================================
// Produtos prontos: modelos cadastrados (web_pp_modelos), busca de produto e "testar" (calcula sem gravar).
// Modelo nunca é apagado (orçamentos antigos precisam dele): só ativar/inativar. O percentual do modelo só sai
// para quem tem produtos_prontos.gerir; o nome e a definição chegam da rede e passam por calculo/pp_definicao.js.
// ==========================================================================
const { emTransacao, ErroUsuario, agoraLocal } = require('./transacao');
const { validarCabecalho, validarDefinicao } = require('../calculo/pp_definicao');
const { calcularProdutoPronto } = require('../calculo/pp_motor');
const { criarLeitor, ErroPreco, ErroCadastro } = require('../calculo/precos');

const VER = [{ algum: ['orcamentos.criar', 'produtos_prontos.gerir'] }];
const GERIR = ['produtos_prontos.gerir'];
const TESTAR = ['produtos_prontos.gerir', 'valores.ver'];
const LIMITE_PRODUTOS = 50;
const ORIGEM = 'produtos prontos';
const SELECT_MODELO = 'SELECT id, nome, ativo, percentual, versao, definicao FROM web_pp_modelos';

const like = s => '%' + String(s).replace(/[\\%_]/g, c => '\\' + c) + '%';

// id vindo da rota ou do item: inteiro positivo (número ou só dígitos); o resto = null
function idValido(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function modeloDaLinha(r) {
  let definicao;
  try { definicao = JSON.parse(r.definicao); } catch (err) { throw new ErroCadastro(ORIGEM, err); }
  if (!definicao || typeof definicao !== 'object' || Array.isArray(definicao)) throw new ErroCadastro(ORIGEM);
  return { id: Number(r.id), nome: r.nome, ativo: !!Number(r.ativo), percentual: Number(r.percentual), versao: Number(r.versao), definicao };
}

async function consultar(db, sql, params) {
  try {
    const [linhas] = await db.execute(sql, params);
    return linhas;
  } catch (err) { throw new ErroCadastro(ORIGEM, err); }
}

async function lerModelo(db, id) {
  const n = idValido(id);
  if (!n) return null;
  const [linha] = await consultar(db, `${SELECT_MODELO} WHERE id = ?`, [n]);
  return linha ? modeloDaLinha(linha) : null;
}

async function lerModelos(db, ids) {
  const lista = [...new Set((ids || []).map(idValido).filter(Boolean))];
  if (!lista.length) return new Map();
  const linhas = await consultar(db, `${SELECT_MODELO} WHERE id IN (${lista.map(() => '?').join(',')})`, lista);
  return new Map(linhas.map(l => [Number(l.id), modeloDaLinha(l)]));
}

// nome, percentual e definição do corpo (não confiável); devolve { erros } ou os valores limpos
function validarModelo(corpo) {
  const cab = validarCabecalho(corpo);
  const def = validarDefinicao(corpo.definicao);
  const erros = [...(cab.ok ? [] : [cab.erro]), ...(def.ok ? [] : def.erros)];
  return erros.length ? { erros } : { nome: cab.nome, percentual: cab.percentual, definicao: def.definicao };
}
const recusar = (res, erros) => res.status(400).json({ error: erros.join(' '), erros });

const nomeRepetido = nome => new ErroUsuario(409, `Já existe um modelo chamado "${nome}".`);
async function conferirNome(conn, nome, id) {
  const [iguais] = await conn.execute('SELECT id FROM web_pp_modelos WHERE LOWER(TRIM(nome)) = LOWER(?) AND id <> ?', [nome, id]);
  if (iguais.length) throw nomeRepetido(nome);
}
// o índice único é quem decide quando duas pessoas gravam o mesmo nome ao mesmo tempo
async function gravarNome(conn, nome, sql, params) {
  try {
    const [r] = await conn.execute(sql, params);
    return r;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw nomeRepetido(nome);
    throw err;
  }
}
const INSERIR = 'INSERT INTO web_pp_modelos (nome, ativo, percentual, versao, definicao, criado_em, criado_por) VALUES (?, ?, ?, ?, ?, ?, ?)';

// Códigos que orçamentos já gravados usam: pergunta (e o tipo dela), opção de escolha e cor. Num modelo já gravado eles não
// somem nem mudam; acrescentar e mudar rótulos, fórmulas e componentes continua livre. Devolve a lista de problemas (vazia = ok).
const CONSELHO_CODIGOS = 'Já usado em orçamentos: para mudar, duplique o modelo e inative este.';
function codigosGravadosAlterados(anterior, nova) {
  const erros = [];
  const lista = v => (Array.isArray(v) ? v : []);
  const novas = new Map(lista(nova && nova.perguntas).map(p => [p.codigo, p]));
  for (const p of lista(anterior && anterior.perguntas)) {
    if (!p || typeof p.codigo !== 'string') continue;
    const nome = `A pergunta "${p.rotulo || p.codigo}" (código "${p.codigo}")`;
    const q = novas.get(p.codigo);
    if (!q) { erros.push(`${nome} foi removida ou teve o código trocado.`); continue; }
    if (q.tipo !== p.tipo) { erros.push(`${nome} não pode mudar de tipo.`); continue; }
    if (p.tipo !== 'escolha') continue;
    const opcoes = new Set(lista(q.opcoes).map(o => o.codigo));
    for (const o of lista(p.opcoes)) {
      if (o && !opcoes.has(o.codigo)) erros.push(`A opção "${o.rotulo || o.codigo}" (código "${o.codigo}") da pergunta "${p.rotulo || p.codigo}" foi removida ou teve o código trocado.`);
    }
  }
  const cores = new Set(lista(nova && nova.cores).map(c => c.codigo));
  for (const c of lista(anterior && anterior.cores)) {
    if (c && !cores.has(c.codigo)) erros.push(`A cor "${c.rotulo || c.codigo}" (código "${c.codigo}") foi removida ou teve o código trocado.`);
  }
  return erros.length ? [...erros, CONSELHO_CODIGOS] : [];
}

// a cópia recém-duplicada (versão 1, inativa e sem nenhum item em orçamento) ainda é livre; o resto está travado
async function codigosTravados(db, linha) {
  if (Number(linha.versao) > 1 || Number(linha.ativo)) return true;
  const [usos] = await db.execute('SELECT 1 FROM web_pp_itens WHERE MODELO_ID = ? LIMIT 1', [Number(linha.id)]);
  return usos.length > 0;
}

async function travarModelo(conn, id) {
  const [[atual]] = await conn.execute('SELECT id, nome, ativo, percentual, versao, definicao FROM web_pp_modelos WHERE id = ? FOR UPDATE', [id]);
  if (!atual) throw new ErroUsuario(404, 'Modelo não encontrado.');
  return atual;
}

function registrarProdutosProntos({ rota, pool }) {
  const quem = req => req.acesso?.nome || '';
  const gere = req => !!req.acesso?.permissoes?.has('produtos_prontos.gerir');
  const auditar = (conn, req, acao, alvo, detalhe) => conn.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)',
    [agoraLocal(), quem(req), acao, alvo, JSON.stringify(detalhe)]);
  const naoEncontrado = res => res.status(404).json({ error: 'Modelo não encontrado.' });
  const falha = (res, rotulo, err) => {
    console.error(`Erro ${rotulo}:`, err.codigoBanco || err.message);
    if (res.headersSent) return;
    if (err instanceof ErroCadastro) return res.status(503).json({ error: err.message, erro: 'erro_cadastro' });
    res.status(500).json({ error: 'Erro de servidor' });
  };

  rota('get', '/produtos_prontos/modelos', VER, async (req, res) => {
    try {
      const where = req.query.ativos === '1' ? ' WHERE ativo = 1' : '';
      const [linhas] = await pool.execute(`SELECT id, nome, ativo, percentual, versao FROM web_pp_modelos${where} ORDER BY nome`);
      res.json({ modelos: linhas.map(l => ({ id: Number(l.id), nome: l.nome, ativo: !!Number(l.ativo), versao: Number(l.versao),
        ...(gere(req) ? { percentual: Number(l.percentual) } : {}) })) });
    } catch (err) { falha(res, 'GET /produtos_prontos/modelos', err); }
  });

  rota('get', '/produtos_prontos/modelos/:id', VER, async (req, res) => {
    try {
      const m = await lerModelo(pool, req.params.id);
      if (!m) return naoEncontrado(res);
      // quem gere recebe também se os códigos gravados já estão travados (a tela deixa só leitura)
      const extra = gere(req) ? { percentual: m.percentual, travado: await codigosTravados(pool, m) } : {};
      res.json({ modelo: { id: m.id, nome: m.nome, ativo: m.ativo, versao: m.versao, definicao: m.definicao, ...extra } });
    } catch (err) { falha(res, 'GET /produtos_prontos/modelos/:id', err); }
  });

  rota('post', '/produtos_prontos/modelos', GERIR, async (req, res) => {
    const d = validarModelo(req.body || {});
    if (d.erros) return recusar(res, d.erros);
    const r = await emTransacao(pool, res, 'POST /produtos_prontos/modelos', async conn => {
      await conferirNome(conn, d.nome, 0);
      const { insertId } = await gravarNome(conn, d.nome, INSERIR,
        [d.nome, 1, d.percentual, 1, JSON.stringify(d.definicao), agoraLocal(), quem(req)]);
      await auditar(conn, req, 'pp_modelo_criado', d.nome, { id: insertId, percentual: d.percentual, qtdComponentes: d.definicao.componentes.length });
      return { id: insertId, versao: 1 };
    });
    if (r) res.status(201).json(r);
  });

  // a versão enviada é a que a pessoa abriu: se outra gravou no meio, nada é sobrescrito
  rota('put', '/produtos_prontos/modelos/:id', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const corpo = req.body || {};
    const d = validarModelo(corpo);
    if (d.erros) return recusar(res, d.erros);
    if (!Number.isInteger(corpo.versao)) return recusar(res, ['Informe a versão do modelo que está sendo editado.']);
    const r = await emTransacao(pool, res, 'PUT /produtos_prontos/modelos/:id', async conn => {
      const atual = await travarModelo(conn, id);
      if (Number(atual.versao) !== corpo.versao) {
        throw new ErroUsuario(409, 'O modelo foi alterado por outra pessoa. Abra de novo antes de salvar.', { erro: 'alterado' });
      }
      if (await codigosTravados(conn, atual)) {
        const erros = codigosGravadosAlterados(modeloDaLinha(atual).definicao, d.definicao);
        if (erros.length) throw new ErroUsuario(400, erros.join(' '), { erros });
      }
      await conferirNome(conn, d.nome, id);
      const versao = corpo.versao + 1;
      await gravarNome(conn, d.nome,
        'UPDATE web_pp_modelos SET nome = ?, percentual = ?, versao = ?, definicao = ?, alterado_em = ?, alterado_por = ? WHERE id = ?',
        [d.nome, d.percentual, versao, JSON.stringify(d.definicao), agoraLocal(), quem(req), id]);
      await auditar(conn, req, 'pp_modelo_alterado', d.nome, { id, nome: d.nome, versaoDe: corpo.versao, versaoPara: versao,
        percentualDe: Number(atual.percentual), percentualPara: d.percentual, qtdComponentes: d.definicao.componentes.length });
      return { id, versao };
    });
    if (r) res.json(r);
  });

  rota('post', '/produtos_prontos/modelos/:id/ativo', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const ativo = req.body?.ativo;
    if (typeof ativo !== 'boolean') return recusar(res, ['Informe se o modelo fica ativo.']);
    const r = await emTransacao(pool, res, 'POST /produtos_prontos/modelos/:id/ativo', async conn => {
      const atual = await travarModelo(conn, id);
      await conn.execute('UPDATE web_pp_modelos SET ativo = ?, alterado_em = ?, alterado_por = ? WHERE id = ?',
        [ativo ? 1 : 0, agoraLocal(), quem(req), id]);
      await auditar(conn, req, 'pp_modelo_ativo', atual.nome, { id, ativo });
      return { id, ativo };
    });
    if (r) res.json(r);
  });

  // a cópia nasce inativa: só aparece para orçar depois de conferida
  rota('post', '/produtos_prontos/modelos/:id/duplicar', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const cab = validarCabecalho({ nome: req.body?.nome, percentual: 0 });
    if (!cab.ok) return recusar(res, [cab.erro]);
    const r = await emTransacao(pool, res, 'POST /produtos_prontos/modelos/:id/duplicar', async conn => {
      const original = await travarModelo(conn, id);
      await conferirNome(conn, cab.nome, 0);
      const { insertId } = await gravarNome(conn, cab.nome, INSERIR,
        [cab.nome, 0, original.percentual, 1, original.definicao, agoraLocal(), quem(req)]);
      await auditar(conn, req, 'pp_modelo_duplicado', cab.nome, { id: insertId, origem: id });
      return { id: insertId };
    });
    if (r) res.status(201).json(r);
  });

  // calcula um item com a definição ainda não salva, sem cliente (sem desconto); nada é gravado
  rota('post', '/produtos_prontos/testar', TESTAR, async (req, res) => {
    const corpo = req.body || {};
    const d = validarModelo({ nome: 'Teste', percentual: corpo.percentual, definicao: corpo.definicao });
    if (d.erros) return recusar(res, d.erros);
    try {
      const r = await calcularProdutoPronto({ modelo: { nome: d.nome, versao: 0, percentual: d.percentual, definicao: d.definicao }, item: corpo.item },
        null, criarLeitor(pool));
      res.json({ componentes: r.componentes, frase: r.frase, soma: r.soma, percentual: d.percentual, unitario: r.unitario, avisos: r.avisos });
    } catch (err) {
      if (err instanceof ErroPreco) return res.status(400).json({ error: err.message });
      falha(res, 'POST /produtos_prontos/testar', err);
    }
  });

  // produtos do cadastro para montar o modelo (só nome e classe)
  rota('get', '/produtos_prontos/produtos', VER, async (req, res) => {
    try {
      const busca = typeof req.query.busca === 'string' ? req.query.busca.trim().slice(0, 100) : '';
      const [linhas] = await pool.execute(
        `SELECT DISTINCT TRIM(MODELO) AS nome, CLASSE AS classe FROM cadastro_de_produtos
         WHERE SITUACAO = 'Ativo' AND TRIM(MODELO) <> '' AND MODELO LIKE ? ORDER BY nome LIMIT ${LIMITE_PRODUTOS}`, [like(busca)]);
      res.json({ produtos: linhas.map(l => ({ nome: l.nome, classe: l.classe || '' })) });
    } catch (err) { falha(res, 'GET /produtos_prontos/produtos', err); }
  });
}

module.exports = { registrarProdutosProntos, lerModelo, lerModelos, codigosGravadosAlterados };
