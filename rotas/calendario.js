// ==========================================================================
// Calendário de previsão de finalização dos pedidos (somente leitura).
//   GET /calendario/pedidos?mes=AAAA-MM&situacao=abertos|todos   pedidos do mês agrupados por dia
//   GET /calendario/dia?data=AAAA-MM-DD&situacao=abertos|todos   pedidos de um dia
//   GET /calendario/pedidos?busca=TEXTO&situacao=...  pesquisa em TODAS as datas (nº, cliente, cliente final; até 200 pedidos)
// A data é ped_orc.DATA_PRONTO (tipo Pedido). Pedidos em 1 consulta + itens/cores (ped_orc_lista_itens, ped_orc_itens_v4, ped_orc_serralheria) e entregas (web_entregas, só com entregas.ver), todas com IN e em paralelo: sem N+1; "em aberto" e "atrasado" saem de calculo/calendario.js.
// Permissão pedidos.ver (a mesma de /dados_lista); estados restritos do usuário filtram pelo cliente; valor só com valores.ver.
// Regras: docs/regras/calendario-pedidos.md
// ==========================================================================
const { filtroEstados } = require('../seguranca/acesso');
const { semValores } = require('../seguranca/valores');
const { hojeLocal } = require('./transacao');
const { validarData, validarMes, validarSituacao, somarDias, montarPedido, agruparPorDia, validarBusca, dataISO, passaFiltro, MAX_PEDIDOS_BUSCA } = require('../calculo/calendario');
const { carregarItensPedidos } = require('./pedido_itens');

const VER = ['pedidos.ver'];

function registrarCalendario({ rota, pool }) {
  const carregarItens = numeros => carregarItensPedidos(pool, numeros, { cores: true }); // itens (e cores) dos pedidos do período, uma consulta IN por tabela; só texto, nunca UNITARIO/TOTAL
  // pedidos com DATA_PRONTO em [de, ate) ; a ordem final é a do agrupamento
  async function buscar(req, de, ate) {
    const est = filtroEstados(req, 'c.ESTADO');
    const [linhas] = await pool.execute(
      `SELECT p.NUMERO AS numero, p.RAZAO_SOCIAL AS cliente, p.CLIENTE_FINAL AS cliente_final, p.SITUACAO AS situacao, p.TOTAL AS valor,
              CAST(p.DATA_PRONTO AS CHAR) AS pronto_em, CAST(p.DATA_ENTREGA AS CHAR) AS data_entrega
       FROM ped_orc p
       ${est.sql ? 'INNER JOIN cadastro_clientes c ON p.RAZAO_SOCIAL = c.RAZAO_SOCIAL' : ''}
       WHERE p.TIPO = 'Pedido' AND p.DATA_PRONTO >= ? AND p.DATA_PRONTO < ? ${est.sql ? 'AND ' + est.sql : ''}
       ORDER BY p.DATA_PRONTO, p.NUMERO`, [de, ate, ...est.params]);
    return linhas;
  }
  // entregas dos pedidos do período em UMA consulta (IN), só para quem tem entregas.ver; falha só tira o selo de entrega
  async function carregarEntregas(numeros) {
    const [linhas] = await pool.execute(
      `SELECT id, numero, status, tipo, CAST(data_agendada AS CHAR) AS data_agendada FROM web_entregas WHERE numero IN (${numeros.map(() => '?').join(',')}) ORDER BY numero, id`, numeros);
    const mapa = new Map();
    for (const e of linhas) { const n = Number(e.numero); if (!mapa.has(n)) mapa.set(n, []); mapa.get(n).push(e); }
    return mapa;
  }
  // pedidos cuja data de pronto já foi trocada (web_auditoria 'data_pronto_alterada' com data anterior): ganham "RA" no lugar do "P". UMA consulta IN; só a web registra (o VB não aparece)
  async function carregarReagendados(numeros) {
    const [linhas] = await pool.execute(
      `SELECT alvo, detalhe FROM web_auditoria WHERE acao = 'data_pronto_alterada' AND alvo IN (${numeros.map(() => '?').join(',')})`, numeros.map(n => `Pedido ${n}`));
    const set = new Set();
    for (const l of linhas) {
      let d = null; try { d = JSON.parse(l.detalhe); } catch { /* detalhe ilegível: ignora */ }
      if (d && d.de) set.add(Number(String(l.alvo).replace(/^Pedido\s+/, '')));
    }
    return set;
  }
  const podeVerEntregas = req => !!(req.acesso && req.acesso.permissoes && req.acesso.permissoes.has('entregas.ver'));
  // itens do balão (com cores) e entregas saem JUNTOS (ida e volta ao banco ~190 ms); falha em qualquer um só tira aquele enfeite, nunca a lista
  async function enriquecer(req, linhas) {
    if (!linhas.length) return [];
    const numeros = linhas.map(r => r.numero);
    const comEntregas = podeVerEntregas(req);
    const [itens, entregas, reagendados] = await Promise.all([
      carregarItens(numeros).catch(err => { console.error('Erro itens do calendário:', err.message); return new Map(); }),
      comEntregas ? carregarEntregas(numeros.map(Number)).catch(err => { console.error('Erro entregas do calendário:', err.message); return null; }) : null,
      carregarReagendados(numeros.map(Number)).catch(err => { console.error('Erro reagendados do calendário:', err.message); return new Set(); })
    ]);
    return linhas.map(r => ({ ...r, ...(itens.get(Number(r.numero)) || {}), reagendado: reagendados.has(Number(r.numero)), ...(entregas ? { entregas: entregas.get(Number(r.numero)) || [] } : {}) }));
  }
  const resumo = dias => ({ qtdPedidos: dias.reduce((n, d) => n + d.qtdPedidos, 0), qtdAtrasados: dias.reduce((n, d) => n + d.qtdAtrasados, 0) });

  // pesquisa sem limite de data: número, cliente ou cliente final contêm o termo (LIKE parametrizado); só pedidos com data de pronto
  async function buscarPorTexto(req, like) {
    const est = filtroEstados(req, 'c.ESTADO');
    const [linhas] = await pool.execute(
      `SELECT p.NUMERO AS numero, p.RAZAO_SOCIAL AS cliente, p.CLIENTE_FINAL AS cliente_final, p.SITUACAO AS situacao, p.TOTAL AS valor,
              CAST(p.DATA_PRONTO AS CHAR) AS pronto_em, CAST(p.DATA_ENTREGA AS CHAR) AS data_entrega
       FROM ped_orc p
       ${est.sql ? 'INNER JOIN cadastro_clientes c ON p.RAZAO_SOCIAL = c.RAZAO_SOCIAL' : ''}
       WHERE p.TIPO = 'Pedido' AND p.DATA_PRONTO >= '2000-01-01'
         AND (CAST(p.NUMERO AS CHAR) LIKE ? OR p.RAZAO_SOCIAL LIKE ? OR p.CLIENTE_FINAL LIKE ?) ${est.sql ? 'AND ' + est.sql : ''}
       ORDER BY p.DATA_PRONTO DESC, p.NUMERO DESC LIMIT ${MAX_PEDIDOS_BUSCA * 5}`, [like, like, like, ...est.params]);
    return linhas;
  }

  rota('get', '/calendario/pedidos', VER, async (req, res) => {
    const busca = validarBusca(req.query.busca);
    if (busca) {
      const situacao = validarSituacao(req.query.situacao);
      if (!situacao) return res.status(400).json({ error: 'Situação inválida. Use abertos, naoprontos ou todos.' });
      try {
        const hoje = hojeLocal();
        // o filtro "em aberto" é em JS (acentos); só depois o teto de pedidos, para o teto valer para o que será mostrado
        const todas = (await buscarPorTexto(req, busca.like)).filter(r => dataISO(r.pronto_em) && passaFiltro(r.situacao, situacao));
        const linhas = todas.slice(0, MAX_PEDIDOS_BUSCA);
        const dias = agruparPorDia((await enriquecer(req, linhas)).map(r => montarPedido(r, hoje)), situacao);
        res.json(semValores(req, { busca: busca.texto, situacao, hoje, limitado: todas.length > MAX_PEDIDOS_BUSCA, limite: MAX_PEDIDOS_BUSCA, ...resumo(dias), dias }, ['valor']));
      } catch (err) {
        console.error('Erro GET /calendario/pedidos (busca):', err.message);
        if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
      }
      return;
    }
    const mes = validarMes(req.query.mes);
    if (!mes) return res.status(400).json({ error: 'Mês inválido. Use o formato AAAA-MM.' });
    const situacao = validarSituacao(req.query.situacao);
    if (!situacao) return res.status(400).json({ error: 'Situação inválida. Use abertos, naoprontos ou todos.' });
    try {
      const hoje = hojeLocal();
      const linhas = await buscar(req, mes.inicio, mes.fim);
      const dias = agruparPorDia((await enriquecer(req, linhas)).map(r => montarPedido(r, hoje)), situacao);
      res.json(semValores(req, { mes: mes.chave, situacao, hoje, ...resumo(dias), dias }, ['valor']));
    } catch (err) {
      console.error('Erro GET /calendario/pedidos:', err.message);
      if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  // Balão da lista de Pedidos e Orçamentos (painel_inicial.html): itens e cores de até 300 documentos de uma vez, só texto (sem dinheiro).
  // GET /pedidos/balao?tipo=Pedido|Orçamento&numeros=1,2,3  -> { itens: { "<numero>": { itens, qtdItens } } }; estados restritos filtram pelo cliente.
  rota('get', '/pedidos/balao', VER, async (req, res) => {
    const tipo = req.query.tipo === 'Orçamento' ? 'Orçamento' : 'Pedido';
    const numeros = [...new Set(String(req.query.numeros ?? '').split(',').map(s => s.trim()).filter(s => /^\d{1,9}$/.test(s)).map(Number))];
    if (!numeros.length || numeros.length > 300) return res.status(400).json({ error: 'Informe de 1 a 300 números.' });
    try {
      let permitidos = numeros;
      const est = filtroEstados(req, 'c.ESTADO');
      if (est.sql) {
        const [ok] = await pool.execute(
          `SELECT p.NUMERO AS numero FROM ped_orc p INNER JOIN cadastro_clientes c ON p.RAZAO_SOCIAL = c.RAZAO_SOCIAL
           WHERE p.TIPO = ? AND p.NUMERO IN (${numeros.map(() => '?').join(',')}) AND ${est.sql}`, [tipo, ...numeros, ...est.params]);
        permitidos = ok.map(r => Number(r.numero));
      }
      const mapa = permitidos.length ? await carregarItensPedidos(pool, permitidos, { cores: true, tipo }) : new Map();
      res.json({ itens: Object.fromEntries([...mapa.entries()].map(([n, v]) => [String(n), v])) });
    } catch (err) {
      console.error('Erro GET /pedidos/balao:', err.message);
      if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
    }
  });

  rota('get', '/calendario/dia', VER, async (req, res) => {
    const data = validarData(req.query.data);
    if (!data) return res.status(400).json({ error: 'Data inválida. Use o formato AAAA-MM-DD.' });
    const situacao = validarSituacao(req.query.situacao);
    if (!situacao) return res.status(400).json({ error: 'Situação inválida. Use abertos, naoprontos ou todos.' });
    try {
      const hoje = hojeLocal();
      const linhas = await buscar(req, data, somarDias(data, 1));
      const dias = agruparPorDia((await enriquecer(req, linhas)).map(r => montarPedido(r, hoje)), situacao);
      const pedidos = dias.length ? dias[0].pedidos : [];
      res.json(semValores(req, { data, situacao, hoje, ...resumo(dias), pedidos }, ['valor']));
    } catch (err) {
      console.error('Erro GET /calendario/dia:', err.message);
      if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
    }
  });
}

module.exports = { registrarCalendario };
