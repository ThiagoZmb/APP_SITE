// ==========================================================================
// Biblioteca de móveis do montador (web_moveis): móveis salvos, compartilhados pela empresa.
// Ler e salvar um móvel novo: orcamentos.criar. Alterar (salvar por cima, renomear, desativar/reativar): o autor
// (com orcamentos.criar) ou moveis_biblioteca.gerir. Nada é apagado; não há dinheiro nem tabela do VB.
// Dois tipos na mesma tabela (coluna tipo): mdf (montador de móveis) e estrutura (alumínio + vidro); o nome é único entre os dois.
// O corpo sempre manda o desenho no campo movel; cada tipo tem o seu validador; o tipo de uma linha nunca muda.
// Regras: docs/regras/montador-movel.md
// ==========================================================================
const { emTransacao, ErroUsuario, agoraLocal } = require('./transacao');
const MovelSalvo = require('../calculo/movel_salvo');
const EstruturaSalva = require('../calculo/estrutura_salva');
const { validarNome } = MovelSalvo;

// adaptador por tipo: os dois validadores devolvem o desenho em chaves diferentes
const TIPOS = {
  mdf: { validar: MovelSalvo.validarMovel, chave: 'movel', resumo: MovelSalvo.resumo },
  estrutura: { validar: EstruturaSalva.validarEstrutura, chave: 'estrutura', resumo: EstruturaSalva.resumo }
};
const TIPO_INVALIDO = 'Tipo de móvel inválido.';
// ausente = mdf; outro valor (ou nome herdado do Object) = null
const tipoDe = v => v === undefined ? 'mdf' : (typeof v === 'string' && Object.hasOwn(TIPOS, v) ? v : null);
// valida o desenho pelo tipo: { ok, desenho } | { ok:false, erros }
function validarDesenho(tipo, v) {
  const t = TIPOS[tipo], r = t.validar(v);
  return r.ok ? { ok: true, desenho: r[t.chave] } : r;
}

const VER = ['orcamentos.criar'];
const ALTERAR = [{ algum: ['orcamentos.criar', 'moveis_biblioteca.gerir'] }];
const COLUNAS = 'id, nome, tipo, ativo, versao, altura, largura, profundidade, criado_por, criado_nome, criado_em';

function idValido(v) {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
const recusar = (res, erros) => res.status(400).json({ error: erros.join(' '), erros });
const naoEncontrado = res => res.status(404).json({ error: 'Móvel não encontrado.' });
const SEM_VERSAO = 'Informe a versão do móvel que está sendo alterado.';
// o nome é único entre os tipos: se o outro é do outro tipo (fora da lista que a pessoa vê), a mensagem diz qual é
const DO_OUTRO_TIPO = {
  estrutura: (nome, desativado) => `Já existe uma estrutura de alumínio chamada "${nome}"${desativado ? ' (desativada)' : ''}. Escolha outro nome.`,
  mdf: (nome, desativado) => `Já existe um móvel de MDF chamado "${nome}"${desativado ? ' (desativado)' : ''}. Escolha outro nome.`
};
const nomeRepetido = (nome, desativado, tipoOutro, tipo) => new ErroUsuario(409,
  tipo && tipoOutro && tipoOutro !== tipo && DO_OUTRO_TIPO[tipoOutro] ? DO_OUTRO_TIPO[tipoOutro](nome, desativado)
    : `Já existe um móvel chamado "${nome}"${desativado ? ' (desativado)' : ''}. Escolha outro nome.`, { erro: 'nome_repetido' });

const gere = req => !!req.acesso?.permissoes?.has('moveis_biblioteca.gerir');
const podeAlterar = (req, linha) => gere(req) ||
  (!!req.acesso?.permissoes?.has('orcamentos.criar') && Number(linha.criado_por) === Number(req.user.id));
const publico = (req, l) => ({ id: Number(l.id), nome: l.nome, tipo: l.tipo, ativo: !!Number(l.ativo), versao: Number(l.versao),
  altura: Number(l.altura), largura: Number(l.largura), profundidade: Number(l.profundidade),
  autor: l.criado_nome, criadoEm: l.criado_em, podeAlterar: podeAlterar(req, l) });

async function conferirNome(conn, nome, id, tipo) {
  const [[outro]] = await conn.execute('SELECT id, ativo, tipo FROM web_moveis WHERE LOWER(TRIM(nome)) = LOWER(?) AND id <> ?', [nome, id]);
  if (outro) throw nomeRepetido(nome, !Number(outro.ativo), outro.tipo, tipo);
}
// o índice único decide quando duas pessoas gravam o mesmo nome ao mesmo tempo
async function gravarNome(conn, nome, sql, params) {
  try { return (await conn.execute(sql, params))[0]; }
  catch (err) { if (err.code === 'ER_DUP_ENTRY') throw nomeRepetido(nome); throw err; }
}
// trava a linha e confere quem pode alterar e, se pedida, a versão que a pessoa viu
async function travar(conn, req, id, versao) {
  const [[l]] = await conn.execute(`SELECT ${COLUNAS}, dados FROM web_moveis WHERE id = ? FOR UPDATE`, [id]);
  if (!l) throw new ErroUsuario(404, 'Móvel não encontrado.');
  if (!podeAlterar(req, l)) throw new ErroUsuario(403, 'Só quem salvou este móvel (ou quem gerencia a biblioteca) pode alterá-lo.');
  if (versao !== undefined && Number(l.versao) !== versao) {
    throw new ErroUsuario(409, 'O móvel foi alterado por outra pessoa. Nada foi gravado: abra-o de novo na biblioteca ou salve como novo.', { erro: 'alterado' });
  }
  return l;
}

function registrarMoveis({ rota, pool }) {
  const quem = req => req.acesso?.nome || '';
  // a auditoria leva só o resumo do móvel, nunca o JSON inteiro
  const auditar = (conn, req, acao, alvo, detalhe) => conn.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)',
    [agoraLocal(), quem(req), acao, alvo, JSON.stringify(detalhe)]);
  const falha = (res, rotulo, err) => {
    console.error(`Erro ${rotulo}:`, err.code || err.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
  };

  rota('get', '/moveis', VER, async (req, res) => {
    const tipo = tipoDe(req.query.tipo);
    if (!tipo) return recusar(res, [TIPO_INVALIDO]);
    try {
      let where = ' WHERE tipo = ? AND ativo = 1', params = [tipo];
      if (req.query.todos === '1') {
        if (gere(req)) where = ' WHERE tipo = ?';
        else { where = ' WHERE tipo = ? AND (ativo = 1 OR criado_por = ?)'; params = [tipo, req.user.id]; }
      }
      const [linhas] = await pool.execute(`SELECT ${COLUNAS} FROM web_moveis${where} ORDER BY nome`, params);
      res.json({ moveis: linhas.map(l => publico(req, l)) });
    } catch (err) { falha(res, 'GET /moveis', err); }
  });

  rota('get', '/moveis/:id', VER, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    try {
      const [[l]] = await pool.execute(`SELECT ${COLUNAS}, dados FROM web_moveis WHERE id = ?`, [id]);
      if (!l || (!Number(l.ativo) && !podeAlterar(req, l))) return naoEncontrado(res);
      res.json({ movel: { ...publico(req, l), dados: JSON.parse(l.dados) } });
    } catch (err) { falha(res, 'GET /moveis/:id', err); }
  });

  rota('post', '/moveis', VER, async (req, res) => {
    const tipo = tipoDe(req.body?.tipo);
    if (!tipo) return recusar(res, [TIPO_INVALIDO]);
    const nome = validarNome(req.body?.nome);
    const m = validarDesenho(tipo, req.body?.movel);
    if (!nome.ok || !m.ok) return recusar(res, [...(nome.ok ? [] : [nome.erro]), ...(m.ok ? [] : m.erros)]);
    const r = await emTransacao(pool, res, 'POST /moveis', async conn => {
      await conferirNome(conn, nome.nome, 0, tipo);
      const { altura, largura, profundidade } = m.desenho;
      const { insertId } = await gravarNome(conn, nome.nome,
        'INSERT INTO web_moveis (nome, tipo, ativo, versao, altura, largura, profundidade, dados, criado_por, criado_nome, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [nome.nome, tipo, 1, 1, altura, largura, profundidade, JSON.stringify(m.desenho), req.user.id, quem(req), agoraLocal()]);
      await auditar(conn, req, 'movel_biblioteca_criado', nome.nome, { id: insertId, ...TIPOS[tipo].resumo(m.desenho) });
      return { id: insertId, versao: 1 };
    });
    if (r) res.status(201).json(r);
  });

  // a versão enviada é a que a pessoa viu: se outra gravou no meio, nada é sobrescrito.
  // O desenho é validado pelo tipo da LINHA (o tipo do corpo é ignorado; uma linha nunca muda de tipo).
  rota('put', '/moveis/:id', ALTERAR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    if (!Number.isInteger(req.body?.versao)) return recusar(res, [SEM_VERSAO]);
    const r = await emTransacao(pool, res, 'PUT /moveis/:id', async conn => {
      const l = await travar(conn, req, id, req.body.versao);
      const tipo = Object.hasOwn(TIPOS, l.tipo) ? l.tipo : 'mdf';
      const m = validarDesenho(tipo, req.body.movel);
      if (!m.ok) throw new ErroUsuario(400, m.erros.join(' '), { erros: m.erros });
      const versao = req.body.versao + 1, { altura, largura, profundidade } = m.desenho;
      await conn.execute('UPDATE web_moveis SET versao = ?, altura = ?, largura = ?, profundidade = ?, dados = ?, alterado_por = ?, alterado_em = ? WHERE id = ?',
        [versao, altura, largura, profundidade, JSON.stringify(m.desenho), quem(req), agoraLocal(), id]);
      const resumo = TIPOS[tipo].resumo;
      await auditar(conn, req, 'movel_biblioteca_alterado', l.nome, { id, versaoPara: versao, antes: resumo(JSON.parse(l.dados)), depois: resumo(m.desenho) });
      return { id, versao };
    });
    if (r) res.json(r);
  });

  rota('post', '/moveis/:id/renomear', ALTERAR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const nome = validarNome(req.body?.nome);
    if (!nome.ok) return recusar(res, [nome.erro]);
    if (!Number.isInteger(req.body.versao)) return recusar(res, [SEM_VERSAO]);
    const r = await emTransacao(pool, res, 'POST /moveis/:id/renomear', async conn => {
      const l = await travar(conn, req, id, req.body.versao);
      await conferirNome(conn, nome.nome, id, Object.hasOwn(TIPOS, l.tipo) ? l.tipo : 'mdf');
      const versao = req.body.versao + 1;
      await gravarNome(conn, nome.nome, 'UPDATE web_moveis SET nome = ?, versao = ?, alterado_por = ?, alterado_em = ? WHERE id = ?',
        [nome.nome, versao, quem(req), agoraLocal(), id]);
      await auditar(conn, req, 'movel_biblioteca_renomeado', nome.nome, { id, de: l.nome });
      return { id, versao };
    });
    if (r) res.json(r);
  });

  rota('post', '/moveis/:id/ativo', ALTERAR, async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return naoEncontrado(res);
    const ativo = req.body?.ativo;
    if (typeof ativo !== 'boolean') return recusar(res, ['Informe se o móvel fica ativo.']);
    const r = await emTransacao(pool, res, 'POST /moveis/:id/ativo', async conn => {
      const l = await travar(conn, req, id);
      const versao = Number(l.versao) + 1;
      await conn.execute('UPDATE web_moveis SET ativo = ?, versao = ?, alterado_por = ?, alterado_em = ? WHERE id = ?',
        [ativo ? 1 : 0, versao, quem(req), agoraLocal(), id]);
      await auditar(conn, req, 'movel_biblioteca_ativo', l.nome, { id, ativo });
      return { id, versao };
    });
    if (r) res.json(r);
  });
}

module.exports = { registrarMoveis };
