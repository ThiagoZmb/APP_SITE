// Livro de regras (somente leitura): consulta das regras de item. Nada é gravado e a resposta nunca carrega dinheiro.
const { avaliar, livro, LIMITES } = require('../calculo/regras_item');
const { FRENTE_PP } = require('../calculo/pp_motor');
const { ErroCadastro } = require('../calculo/precos');
const { lerModelo } = require('./produtos_prontos');

// Mesma regra de ehCopia em rotas/ped_orc.js (estados de item copiado do banco): item assim não é refeito, então não tem regra a avaliar.
const ESTADOS_COPIA = ['intacto', 'so_pct', 'travado'];
const ehCopia = it => !!it.origem && ESTADOS_COPIA.includes(it.origem.estado);

function registrarRegras({ rota, pool }) {
  const erro500 = (res, rotulo, err) => { console.error(`Erro ${rotulo}:`, err.message); if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' }); };

  rota('post', '/regras/verificar_item', ['orcamentos.criar'], async (req, res) => {
    try {
      const item = req.body;
      if (!item || typeof item !== 'object' || Array.isArray(item)) return res.status(400).json({ error: 'Item inválido.' });
      if (ehCopia(item)) return res.json({ regras: [] });
      if (item.frente !== FRENTE_PP) return res.json({ regras: avaliar(item) });
      // produto pronto: as medidas são conferidas contra o modelo gravado (a resposta só traz as mensagens)
      const modelo = await lerModelo(pool, item.pp?.modeloId);
      if (!modelo) return res.status(400).json({ error: 'Modelo de produto pronto não encontrado.' });
      res.json({ regras: avaliar(item, { modelo }) });
    } catch (err) {
      if (err instanceof ErroCadastro) {
        console.error('Erro POST /regras/verificar_item (cadastro):', err.origem, err.codigoBanco || '');
        return res.status(503).json({ error: 'Não foi possível conferir: erro ao ler o cadastro.', codigo: 'erro_cadastro' });
      }
      erro500(res, 'POST /regras/verificar_item', err);
    }
  });

  rota('get', '/regras/livro', ['administrativo.ver'], async (req, res) => {
    try {
      res.json({ regras: livro(), limites: LIMITES });
    } catch (err) { erro500(res, 'GET /regras/livro', err); }
  });
}

module.exports = { registrarRegras };
