const express = require('express');
const { emTransacao, ErroUsuario, agoraLocal } = require('./transacao');
const { validarAnexo } = require('../calculo/entregas');
const { chaveValida } = require('../calculo/epis');
const { dataValida } = require('../calculo/notas_fiscais');

const TIPOS = ['RG', 'CPF', 'CNH', 'Carteira de trabalho', 'Comprovante de residência', 'Título de eleitor',
  'Certidão', 'Exame (ASO)', 'Contrato', 'Outro'];
const VER = ['funcionarios.ver', 'funcionarios.documentos'];
const EDITAR = ['funcionarios.ver', 'funcionarios.documentos_editar'];
const LIMITE = 40;
const BASE = '/funcionarios/:codigo/documentos';
const NAO_ENCONTRADO = 'Documento não encontrado.';
const idDe = valor => /^\d{1,10}$/.test(valor) && Number(valor) > 0 ? Number(valor) : null;
const rawImagem = express.raw({ type: ['image/jpeg', 'image/png'], limit: '1mb' });

function lerImagem(req, res, next) {
  rawImagem(req, res, err => {
    if (!err) return next();
    const grande = err.type === 'entity.too.large';
    res.status(grande ? 413 : 400).json({ error: grande ? 'Arquivo muito grande (máximo 1 MB).' : 'Arquivo inválido.' });
  });
}

function lerMetadados(req) {
  try {
    const { tipo, descricao = '', data = '', chave } = JSON.parse(decodeURIComponent(req.get('X-Documento') || ''));
    if (TIPOS.includes(tipo) && typeof descricao === 'string' && descricao.length <= 120 && chaveValida(chave) && (data === '' || (typeof data === 'string' && dataValida(data)))) {
      return { tipo, descricao: descricao.trim() || null, data: data || null, chave };
    }
  } catch { /* metadados inválidos */ }
  return null;
}

async function travarFuncionario(conn, codigo) {
  const [[f]] = await conn.execute('SELECT CODIGO FROM funcionarios WHERE CODIGO = ? FOR UPDATE', [codigo]);
  if (!f) throw new ErroUsuario(404, 'Funcionário não encontrado.');
}

function auditar(conn, req, acao, funcionarioCodigo, documentoId, tipo) {
  return conn.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)',
    [agoraLocal(), req.acesso.nome, acao, String(funcionarioCodigo), JSON.stringify({ funcionarioCodigo, documentoId, tipo })]);
}

function registrarFuncionarioDocumentos({ rota, pool }) {
  const ler = (caminho, handler) => rota('get', caminho, VER, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const codigo = idDe(req.params.codigo);
    if (!codigo) return res.status(404).json({ error: NAO_ENCONTRADO });
    try {
      await handler(req, res, codigo);
    } catch {
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  ler(BASE, async (req, res, codigo) => {
    const [documentos] = await pool.execute(
      'SELECT id, tipo, descricao, data_documento, criado_em, criado_por FROM web_funcionario_documentos WHERE funcionario_codigo = ? AND removida_em IS NULL ORDER BY id DESC',
      [codigo]);
    res.json({ documentos });
  });

  ler(BASE + '/:id', async (req, res, codigo) => {
    const id = idDe(req.params.id);
    if (!id) return res.status(404).json({ error: NAO_ENCONTRADO });
    const [[foto]] = await pool.execute(
      'SELECT mime, dados FROM web_funcionario_documentos WHERE id = ? AND funcionario_codigo = ? AND removida_em IS NULL', [id, codigo]);
    if (!foto) return res.status(404).json({ error: NAO_ENCONTRADO });
    res.set('Content-Disposition', 'inline').type(foto.mime).send(foto.dados);
  });

  rota('put', BASE, EDITAR, lerImagem, async (req, res) => {
    const codigo = idDe(req.params.codigo);
    if (!codigo) return res.status(404).json({ error: 'Funcionário não encontrado.' });
    const meta = lerMetadados(req);
    if (!meta) return res.status(400).json({ error: 'Tipo, descrição, data ou chave de envio inválidos.' });
    const mime = req.get('Content-Type');
    const validacao = validarAnexo(req.body, mime);
    if (!validacao.ok) return res.status(400).json({ error: validacao.motivo });
    const r = await emTransacao(pool, res, 'PUT ' + BASE, async conn => {
      await travarFuncionario(conn, codigo);
      const [[ja]] = await conn.execute(
        'SELECT id FROM web_funcionario_documentos WHERE funcionario_codigo = ? AND chave = ?', [codigo, meta.chave]);
      if (ja) return { id: ja.id, repetido: true };
      const [[{ qtd }]] = await conn.execute(
        'SELECT COUNT(*) AS qtd FROM web_funcionario_documentos WHERE funcionario_codigo = ? AND removida_em IS NULL', [codigo]);
      if (Number(qtd) >= LIMITE) throw new ErroUsuario(409, 'Este funcionário já tem 40 fotos ativas.');
      const [ins] = await conn.execute(
        'INSERT INTO web_funcionario_documentos (funcionario_codigo, tipo, descricao, data_documento, mime, dados, chave, criado_em, criado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [codigo, meta.tipo, meta.descricao, meta.data, mime, req.body, meta.chave, agoraLocal(), req.acesso.nome]);
      await auditar(conn, req, 'funcionario_documento_enviado', codigo, ins.insertId, meta.tipo);
      return { id: ins.insertId };
    }, { logDetalhe: false });
    if (r) res.status(r.repetido ? 200 : 201).json(r);
  });

  rota('delete', BASE + '/:id', EDITAR, async (req, res) => {
    const codigo = idDe(req.params.codigo), id = idDe(req.params.id);
    if (!codigo || !id) return res.status(404).json({ error: NAO_ENCONTRADO });
    const r = await emTransacao(pool, res, 'DELETE ' + BASE, async conn => {
      await travarFuncionario(conn, codigo);
      const [[foto]] = await conn.execute(
        'SELECT tipo FROM web_funcionario_documentos WHERE id = ? AND funcionario_codigo = ? AND removida_em IS NULL', [id, codigo]);
      if (!foto) throw new ErroUsuario(404, NAO_ENCONTRADO);
      await conn.execute(
        'UPDATE web_funcionario_documentos SET removida_em = ?, removida_por = ? WHERE id = ? AND funcionario_codigo = ? AND removida_em IS NULL',
        [agoraLocal(), req.acesso.nome, id, codigo]);
      await auditar(conn, req, 'funcionario_documento_removido', codigo, id, foto.tipo);
      return { ok: true };
    }, { logDetalhe: false });
    if (r) res.json(r);
  });
}

module.exports = { registrarFuncionarioDocumentos };
