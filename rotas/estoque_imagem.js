// ==========================================================================
// Foto do item de estoque, guardada só na web (web_estoque_imagens; a tabela
// antiga `estoque` não muda).
//   GET /estoque/imagem/:codigo  -> a imagem
//   PUT /estoque/imagem/:codigo  -> grava/troca (JPEG ou PNG, até 3 MB)
// Sem a tabela, a ficha e a lista continuam funcionando (item sem foto).
// ==========================================================================
const express = require('express');
const { codigoDoItem, tipoDaImagem } = require('../calculo/estoque_imagem');

async function temImagemEstoque(pool, codigo) {
  const n = codigoDoItem(codigo);
  if (!n) return false;
  try {
    const [linhas] = await pool.execute('SELECT codigo FROM web_estoque_imagens WHERE codigo = ? LIMIT 1', [n]);
    return linhas.length > 0;
  } catch (err) {
    console.error('Erro ao consultar a foto do estoque:', err.code || err.message);
    return false;
  }
}

// Item recém-criado não herda a foto de um código usado antes (item apagado por fora da web).
// Roda na transação do cadastro: só a falta da tabela é ignorada; outro erro desfaz o item.
async function apagarImagemEstoque(conn, codigo) {
  try {
    await conn.execute('DELETE FROM web_estoque_imagens WHERE codigo = ?', [codigo]);
  } catch (err) {
    if (err.code !== 'ER_NO_SUCH_TABLE') throw err;
  }
}

function registrarEstoqueImagem({ rota, pool }) {
  rota('get', '/estoque/imagem/:codigo', ['estoque.ver'], async (req, res) => {
    try {
      const codigo = codigoDoItem(req.params.codigo);
      const [linhas] = codigo ? await pool.execute('SELECT imagem FROM web_estoque_imagens WHERE codigo = ? LIMIT 1', [codigo]) : [[]];
      const imagem = linhas[0]?.imagem;
      if (!imagem) return res.status(404).json({ error: 'Sem imagem' });
      res.set('Content-Type', tipoDaImagem(imagem) || 'image/jpeg').set('Cache-Control', 'no-store').send(imagem);
    } catch (err) {
      if (err.code === 'ER_NO_SUCH_TABLE') return res.status(404).json({ error: 'Sem imagem' });
      console.error('Erro /estoque/imagem:', err.message);
      res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  rota('put', '/estoque/imagem/:codigo', ['estoque.editar'], express.raw({ type: ['image/jpeg', 'image/png'], limit: '3mb' }), async (req, res) => {
    if (!tipoDaImagem(req.body)) return res.status(400).json({ error: 'Imagem inválida' });
    try {
      const codigo = codigoDoItem(req.params.codigo);
      const [item] = codigo ? await pool.execute('SELECT CODIGO FROM estoque WHERE CODIGO = ? LIMIT 1', [codigo]) : [[]];
      if (!item.length) return res.status(404).json({ error: 'Salve o produto antes de enviar a imagem.' });
      await pool.execute(
        `INSERT INTO web_estoque_imagens (codigo, imagem, atualizado_em) VALUES (?, ?, NOW())
         ON DUPLICATE KEY UPDATE imagem = VALUES(imagem), atualizado_em = VALUES(atualizado_em)`, [codigo, req.body]);
      res.json({ ok: true });
    } catch (err) {
      console.error('Erro PUT /estoque/imagem:', err.message);
      if (err.code === 'ER_NO_SUCH_TABLE') return res.status(400).json({ error: 'A tabela de fotos do estoque ainda não foi criada no banco.' });
      res.status(500).json({ error: 'Erro ao salvar a imagem' });
    }
  });
}

module.exports = { registrarEstoqueImagem, temImagemEstoque, apagarImagemEstoque };
