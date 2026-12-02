// ==========================================================================
// Kits de porta de correr (web_correr_kits): montagem salva da frente Portas de correr, aplicada depois num orçamento.
// O kit não tem preço nem medidas (calculo/kit_correr.js) e não é apagado: só ativar e inativar.
// Spec: docs/superpowers/specs/2026-12-02-kits-de-correr-design.md
// ==========================================================================
const { emTransacao, ErroUsuario, agoraLocal } = require('./transacao');
const { validarNome, validarConteudo } = require('../calculo/kit_correr');

const VER = [{ algum: ['orcamentos.criar', 'kits_correr.gerir'] }];
const GERIR = ['kits_correr.gerir'];

function idValido(v) {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
const recusar = (res, erros) => res.status(400).json({ error: erros.join(' '), erros });
const naoEncontrado = res => res.status(404).json({ error: 'Kit não encontrado.' });
const nomeRepetido = (nome, outro) => new ErroUsuario(409, `Já existe um kit chamado "${nome}".`,
  { erro: 'nome_repetido', ...(outro ? { id: Number(outro.id), versao: Number(outro.versao) } : {}) });

async function conferirNome(conn, nome, id) {
  const [[outro]] = await conn.execute('SELECT id, versao FROM web_correr_kits WHERE LOWER(TRIM(nome)) = LOWER(?) AND id <> ?', [nome, id]);
  if (outro) throw nomeRepetido(nome, outro);
}
// o índice único decide quando duas pessoas gravam o mesmo nome ao mesmo tempo
async function gravarNome(conn, nome, sql, params) {
  try { return (await conn.execute(sql, params))[0]; }
  catch (err) { if (err.code === 'ER_DUP_ENTRY') throw nomeRepetido(nome); throw err; }
}
async function travar(conn, id) {
  const [[kit]] = await conn.execute('SELECT id, nome, ativo, versao, dados FROM web_correr_kits WHERE id = ? FOR UPDATE', [id]);
  if (!kit) throw new ErroUsuario(404, 'Kit não encontrado.');
  return kit;
}

function registrarKitsCorrer({ rota, pool }) {
  const quem = req => req.acesso?.nome || '';
  const gere = req => !!req.acesso?.permissoes?.has('kits_correr.gerir');
  const auditar = (conn, req, acao, alvo, detalhe) => conn.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)',
    [agoraLocal(), quem(req), acao, alvo, JSON.stringify(detalhe)]);
  const falha = (res, rotulo, err) => {
    console.error(`Erro ${rotulo}:`, err.code || err.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
  };

  rota('get', '/kits_correr', VER, async (req, res) => {
    try {
      const where = req.query.todos === '1' && gere(req) ? '' : ' WHERE ativo = 1';
      const [linhas] = await pool.execute(`SELECT id, nome, ativo, versao FROM web_correr_kits${where} ORDER BY nome`);
      res.json({ kits: linhas.map(l => ({ id: Number(l.id), nome: l.nome, ativo: !!Number(l.ativo), versao: Number(l.versao) })) });
    } catch (err) { falha(res, 'GET /kits_correr', err); }
  });

  rota('get', '/kits_correr/:id', VER, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    try {
      const [[l]] = await pool.execute('SELECT id, nome, ativo, versao, dados FROM web_correr_kits WHERE id = ?', [id]);
      if (!l || (!Number(l.ativo) && !gere(req))) return naoEncontrado(res);
      res.json({ kit: { id: Number(l.id), nome: l.nome, ativo: !!Number(l.ativo), versao: Number(l.versao), conteudo: JSON.parse(l.dados) } });
    } catch (err) { falha(res, 'GET /kits_correr/:id', err); }
  });

  rota('post', '/kits_correr', GERIR, async (req, res) => {
    const nome = validarNome(req.body?.nome);
    const c = validarConteudo(req.body?.conteudo);
    if (!nome.ok || !c.ok) return recusar(res, [...(nome.ok ? [] : [nome.erro]), ...(c.ok ? [] : c.erros)]);
    const r = await emTransacao(pool, res, 'POST /kits_correr', async conn => {
      await conferirNome(conn, nome.nome, 0);
      const { insertId } = await gravarNome(conn, nome.nome,
        'INSERT INTO web_correr_kits (nome, ativo, versao, dados, criado_em, criado_por) VALUES (?, ?, ?, ?, ?, ?)',
        [nome.nome, 1, 1, JSON.stringify(c.conteudo), agoraLocal(), quem(req)]);
      await auditar(conn, req, 'kit_correr_criado', nome.nome, { id: insertId, qtd: c.conteudo.qtd, qtdAcessorios: c.conteudo.acessorios.length });
      return { id: insertId, versao: 1 };
    });
    if (r) res.status(201).json(r);
  });

  // a versão enviada é a que a pessoa viu: se outra gravou no meio, nada é sobrescrito
  rota('put', '/kits_correr/:id', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const c = validarConteudo(req.body?.conteudo);
    if (!c.ok) return recusar(res, c.erros);
    if (!Number.isInteger(req.body.versao)) return recusar(res, ['Informe a versão do kit que está sendo substituído.']);
    const r = await emTransacao(pool, res, 'PUT /kits_correr/:id', async conn => {
      const kit = await travar(conn, id);
      if (Number(kit.versao) !== req.body.versao) throw new ErroUsuario(409, 'O kit foi alterado por outra pessoa. Tente salvar de novo.', { erro: 'alterado' });
      const versao = req.body.versao + 1;
      await conn.execute('UPDATE web_correr_kits SET versao = ?, dados = ?, alterado_em = ?, alterado_por = ? WHERE id = ?',
        [versao, JSON.stringify(c.conteudo), agoraLocal(), quem(req), id]);
      await auditar(conn, req, 'kit_correr_alterado', kit.nome, { id, versaoPara: versao, antes: JSON.parse(kit.dados), depois: c.conteudo });
      return { id, versao };
    });
    if (r) res.json(r);
  });

  rota('post', '/kits_correr/:id/renomear', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const nome = validarNome(req.body?.nome);
    if (!nome.ok) return recusar(res, [nome.erro]);
    const r = await emTransacao(pool, res, 'POST /kits_correr/:id/renomear', async conn => {
      const kit = await travar(conn, id);
      await conferirNome(conn, nome.nome, id);
      await gravarNome(conn, nome.nome, 'UPDATE web_correr_kits SET nome = ?, versao = ?, alterado_em = ?, alterado_por = ? WHERE id = ?',
        [nome.nome, Number(kit.versao) + 1, agoraLocal(), quem(req), id]);
      await auditar(conn, req, 'kit_correr_renomeado', nome.nome, { id, de: kit.nome });
      return { id };
    });
    if (r) res.json(r);
  });

  rota('post', '/kits_correr/:id/ativo', GERIR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const ativo = req.body?.ativo;
    if (typeof ativo !== 'boolean') return recusar(res, ['Informe se o kit fica ativo.']);
    const r = await emTransacao(pool, res, 'POST /kits_correr/:id/ativo', async conn => {
      const kit = await travar(conn, id);
      await conn.execute('UPDATE web_correr_kits SET ativo = ?, versao = ?, alterado_em = ?, alterado_por = ? WHERE id = ?',
        [ativo ? 1 : 0, Number(kit.versao) + 1, agoraLocal(), quem(req), id]);
      await auditar(conn, req, 'kit_correr_ativo', kit.nome, { id, ativo });
      return { id };
    });
    if (r) res.json(r);
  });
}

module.exports = { registrarKitsCorrer };
