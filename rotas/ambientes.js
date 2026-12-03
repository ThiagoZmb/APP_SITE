// ==========================================================================
// Ambientes importados do 3D (web_ambientes): o arquivo de ambiente (dados, nunca código) validado por
// calculo/ambiente_formato.js. Grava só a cópia limpa; não é apagado: só ativar e inativar.
// Spec: docs/superpowers/specs/2026-12-03-ambientes-importados-design.md
// ==========================================================================
const { emTransacao, ErroUsuario, agoraLocal } = require('./transacao');
const Formato = require('../calculo/ambiente_formato');
const { CATALOGO } = require('../calculo/ambiente_moveis');
const { tiposDe } = require('../calculo/ambiente_motor');

const VER = [{ algum: ['orcamentos.criar', 'ambientes.gerir'] }];
const GERIR = ['ambientes.gerir'];
const LER = 'SELECT id, nome, ativo, versao, definicao FROM web_ambientes';

function idValido(v) {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
// lerTexto confere também o tamanho do arquivo; listas aninhadas demais estouram a pilha já no stringify
function validar(definicao) {
  let texto;
  try { texto = JSON.stringify(definicao ?? null); }
  catch { return { ok: false, erros: ['O ambiente tem listas aninhadas demais.'] }; }
  return Formato.lerTexto(texto, CATALOGO);
}
const recusar = (res, erros) => res.status(400).json({ error: erros.join(' '), erros });
const naoEncontrado = res => res.status(404).json({ error: 'Ambiente não encontrado.' });
const nomeRepetido = (nome, outro) => new ErroUsuario(409, `Já existe um ambiente chamado "${nome}".`,
  { erro: 'nome_repetido', ...(outro ? { id: Number(outro.id), versao: Number(outro.versao) } : {}) });
// a lista não lê as definições (até 200 KB cada): os encaixes ficam gravados na própria linha
const LISTAR = 'SELECT id, nome, ativo, versao, tipos FROM web_ambientes';
const tiposGravados = ambiente => tiposDe(ambiente).join(',');
const resumo = l => ({ id: Number(l.id), nome: l.nome, ativo: !!Number(l.ativo), versao: Number(l.versao) });

async function conferirNome(conn, nome, id) {
  const [[outro]] = await conn.execute('SELECT id, versao FROM web_ambientes WHERE LOWER(TRIM(nome)) = LOWER(?) AND id <> ?', [nome, id]);
  if (outro) throw nomeRepetido(nome, outro);
}
// o índice único decide quando duas pessoas gravam o mesmo nome ao mesmo tempo
async function gravarNome(conn, nome, sql, params) {
  try { return (await conn.execute(sql, params))[0]; }
  catch (err) { if (err.code === 'ER_DUP_ENTRY') throw nomeRepetido(nome); throw err; }
}
async function travar(conn, id) {
  const [[l]] = await conn.execute(`${LER} WHERE id = ? FOR UPDATE`, [id]);
  if (!l) throw new ErroUsuario(404, 'Ambiente não encontrado.');
  return l;
}

function registrarAmbientes({ rota, pool }) {
  const quem = req => req.acesso?.nome || '';
  const gere = req => !!req.acesso?.permissoes?.has('ambientes.gerir');
  const auditar = (conn, req, acao, alvo, detalhe) => conn.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)',
    [agoraLocal(), quem(req), acao, alvo, JSON.stringify(detalhe)]);
  const falha = (res, rotulo, err) => {
    console.error(`Erro ${rotulo}:`, err.code || err.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
  };
  const atualizar = (conn, req, id, nome, versao, definicao) => gravarNome(conn, nome,
    'UPDATE web_ambientes SET nome = ?, versao = ?, definicao = ?, tipos = ?, alterado_em = ?, alterado_por = ? WHERE id = ?',
    [nome, versao, JSON.stringify(definicao), tiposGravados(definicao), agoraLocal(), quem(req), id]);

  rota('get', '/ambientes', VER, async (req, res) => {
    try {
      const where = req.query.todos === '1' && gere(req) ? '' : ' WHERE ativo = 1';
      const [linhas] = await pool.execute(`${LISTAR}${where} ORDER BY nome`);
      res.json({ ambientes: linhas.map(l => ({ ...resumo(l), tipos: String(l.tipos || '').split(',').filter(Boolean) })) });
    } catch (err) { falha(res, 'GET /ambientes', err); }
  });

  rota('get', '/ambientes/:id', VER, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    try {
      const [[l]] = await pool.execute(`${LER} WHERE id = ?`, [id]);
      if (!l || (!Number(l.ativo) && !gere(req))) return naoEncontrado(res);
      res.json({ ambiente: { ...resumo(l), definicao: JSON.parse(l.definicao) } });
    } catch (err) { falha(res, 'GET /ambientes/:id', err); }
  });

  rota('post', '/ambientes', GERIR, async (req, res) => {
    const v = validar(req.body?.definicao);
    if (!v.ok) return recusar(res, v.erros);
    const { nome } = v.ambiente;
    const r = await emTransacao(pool, res, 'POST /ambientes', async conn => {
      await conferirNome(conn, nome, 0);
      const { insertId } = await gravarNome(conn, nome,
        'INSERT INTO web_ambientes (nome, ativo, versao, definicao, tipos, criado_em, criado_por) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [nome, 1, 1, JSON.stringify(v.ambiente), tiposGravados(v.ambiente), agoraLocal(), quem(req)]);
      await auditar(conn, req, 'ambiente_criado', nome, { id: insertId });
      return { id: insertId, versao: 1 };
    });
    if (r) res.status(201).json(r);
  });

  // a versão enviada é a que a pessoa viu: se outra gravou no meio, nada é sobrescrito
  rota('put', '/ambientes/:id', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const v = validar(req.body?.definicao);
    if (!v.ok) return recusar(res, v.erros);
    if (!Number.isInteger(req.body.versao)) return recusar(res, ['Informe a versão do ambiente que está sendo substituído.']);
    const { nome } = v.ambiente;
    const r = await emTransacao(pool, res, 'PUT /ambientes/:id', async conn => {
      const l = await travar(conn, id);
      if (Number(l.versao) !== req.body.versao) throw new ErroUsuario(409, 'O ambiente foi alterado por outra pessoa. Tente salvar de novo.', { erro: 'alterado' });
      await conferirNome(conn, nome, id);
      const versao = req.body.versao + 1;
      await atualizar(conn, req, id, nome, versao, v.ambiente);
      await auditar(conn, req, 'ambiente_alterado', nome, { id, de: l.nome, versaoPara: versao });
      return { id, versao };
    });
    if (r) res.json(r);
  });

  rota('post', '/ambientes/:id/renomear', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const bruto = req.body?.nome;
    const nome = typeof bruto === 'string' ? bruto.trim() : '';
    if (!nome || nome.length > Formato.LIMITES.nome) return recusar(res, [`Nome: texto de 1 a ${Formato.LIMITES.nome} caracteres.`]);
    const r = await emTransacao(pool, res, 'POST /ambientes/:id/renomear', async conn => {
      const l = await travar(conn, id);
      await conferirNome(conn, nome, id);
      await atualizar(conn, req, id, nome, Number(l.versao) + 1, { ...JSON.parse(l.definicao), nome });
      await auditar(conn, req, 'ambiente_renomeado', nome, { id, de: l.nome });
      return { id };
    });
    if (r) res.json(r);
  });

  rota('post', '/ambientes/:id/ativo', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const ativo = req.body?.ativo;
    if (typeof ativo !== 'boolean') return recusar(res, ['Informe se o ambiente fica ativo.']);
    const r = await emTransacao(pool, res, 'POST /ambientes/:id/ativo', async conn => {
      const l = await travar(conn, id);
      await conn.execute('UPDATE web_ambientes SET ativo = ?, versao = ?, alterado_em = ?, alterado_por = ? WHERE id = ?',
        [ativo ? 1 : 0, Number(l.versao) + 1, agoraLocal(), quem(req), id]);
      await auditar(conn, req, 'ambiente_ativo', l.nome, { id, ativo });
      return { id };
    });
    if (r) res.json(r);
  });
}

module.exports = { registrarAmbientes };
