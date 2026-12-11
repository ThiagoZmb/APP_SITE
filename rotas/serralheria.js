const { carregarCabecalhoPedOrc } = require('../pdf/carregar_ped_orc');
const { desenharFolha } = require('../pdf/serralheria');
const { lerLinhasCores, nomesCoresPermitidas } = require('../calculo/cores');

function lerCampos(corpo) {
  const { data = '', materiais = [], cor = '', qtd = '', medicao = '', obs = '', esmalte = false, tapaFuro = false } = corpo || {};
  const texto = (valor, limite) => typeof valor === 'string' && valor.length <= limite;
  if (!texto(data, 10) || (data && !/^\d{4}-\d{2}-\d{2}$/.test(data)) ||
      !Array.isArray(materiais) || materiais.length > 40 || materiais.some(m => !texto(m, 180) || !m.trim()) ||
      !texto(cor, 180) || !texto(qtd, 8) || !/^\d*$/.test(qtd) || !texto(medicao, 500) || !texto(obs, 3000) ||
      typeof esmalte !== 'boolean' || typeof tapaFuro !== 'boolean') return null;
  const lista = materiais.map(m => m.trim());
  if (new Set(lista).size !== lista.length) return null;
  return { data: data.split('-').reverse().join('/'), materiais: lista, cor, qtd, medicao, obs, esmalte, tapaFuro };
}

function registrarSerralheria({ rota, pool, foraDosEstados }) {
  const caminho = '/pedidos/:numero/folha-serralheria';
  const permissoes = ['pedidos.pdf'];

  async function carregarPedido(req, res) {
    const numero = req.params.numero;
    const cab = await carregarCabecalhoPedOrc(pool, numero, 'Pedido');
    if (!cab) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return null;
    }
    const [[cliente]] = await pool.execute(
      'SELECT ESTADO, MEDICAO FROM cadastro_clientes WHERE RAZAO_SOCIAL = ? LIMIT 1', [cab.RAZAO_SOCIAL]);
    if (foraDosEstados(req, res, cliente?.ESTADO)) return null;
    return { numero, cliente: cab.RAZAO_SOCIAL ?? '', medicao: cliente?.MEDICAO ?? '' };
  }

  rota('get', caminho, permissoes, async (req, res) => {
    try {
      const pedido = await carregarPedido(req, res);
      if (!pedido) return;
      const [[perfis], cores] = await Promise.all([
        pool.execute("SELECT DISTINCT MODELO FROM cadastro_de_produtos WHERE SITUACAO = 'Ativo' AND CLASSE = 'Perfil AC' ORDER BY MODELO"),
        lerLinhasCores(pool)
      ]);
      res.json({ ...pedido, materiais: perfis.map(p => p.MODELO).filter(Boolean), cores: nomesCoresPermitidas(cores) });
    } catch (err) {
      console.error('GET folha de serralheria:', err.message);
      res.status(500).json({ error: 'Não foi possível carregar a folha de serralheria.' });
    }
  });

  rota('post', caminho, permissoes, async (req, res) => {
    const campos = lerCampos(req.body);
    if (!campos) return res.status(400).json({ error: 'Confira os campos da folha de serralheria.' });
    try {
      const pedido = await carregarPedido(req, res);
      if (!pedido) return;
      const bytes = await desenharFolha({ ...pedido, ...campos });
      const numero = pedido.numero.replace(/[^a-z0-9_-]/gi, '_');
      res.type('application/pdf').set('Cache-Control', 'no-store')
        .set('Content-Disposition', `inline; filename="Controle_Serralheria_${numero}.pdf"`).send(bytes);
    } catch (err) {
      console.error('POST folha de serralheria:', err.message);
      res.status(500).json({ error: 'Não foi possível gerar o PDF da serralheria.' });
    }
  });
}

module.exports = { registrarSerralheria };
