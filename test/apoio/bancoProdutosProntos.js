// Banco simulado com estado para as rotas de produtos prontos (rotas/produtos_prontos.js).
// Cada regra imita um SQL da rota (e os do leitor de preços); as listas em memória são o "banco". ROLLBACK volta ao BEGIN.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const jwt = require('jsonwebtoken');
const { subir } = require('./servidor');
const { criarPoolFalso } = require('./poolFalso');
const { app, pool, acesso, sessoes } = require('../../index.js');
const { SID_TESTE, aceitarSidDeTeste } = require('./sessaoFalsa');
const { MODELO_ESPELHO, PRECOS_ESPELHO, linhaModelo } = require('./ppEspelho');
aceitarSidDeTeste(sessoes);

const PERFIS = {
  'Administrador': ['produtos_prontos.gerir', 'orcamentos.criar', 'valores.ver'],
  'Vendedor': ['orcamentos.criar', 'valores.ver'],
  'Operador': ['pedidos.ver'],
  'Sem valores': ['orcamentos.criar'],
  'Gerir sem valores': ['produtos_prontos.gerir']
};

const chave = s => String(s ?? '').trim().toLowerCase();
const copia = o => ({ ...o });

// LIKE do MySQL com "\" como escape: % = qualquer trecho, _ = um caractere
function comoLike(padrao) {
  let re = '';
  const literal = c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (let i = 0; i < padrao.length; i++) {
    const c = padrao[i];
    if (c === '\\' && i + 1 < padrao.length) re += literal(padrao[++i]);
    else if (c === '%') re += '[\\s\\S]*';
    else if (c === '_') re += '[\\s\\S]';
    else re += literal(c);
  }
  return new RegExp(`^${re}$`, 'i');
}

function bancoProdutosProntos() {
  const estado = { modelos: [], produtos: [], acabamentos: [{ ACABAMENTO: 'Anodizado', VALOR: 10 }], auditoria: [], ppItens: [] };
  const { modelos, produtos, acabamentos, auditoria, ppItens } = estado;
  const porId = id => modelos.filter(m => m.id === Number(id)).map(copia);
  const nomeLivre = (nome, id) => {
    if (modelos.some(m => m.id !== id && chave(m.nome) === chave(nome))) throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
  };

  const regras = [
    [/INSERT INTO web_auditoria/, (sql, [quando, quem, acao, alvo, detalhe]) => { auditoria.push({ quando, quem, acao, alvo, detalhe: JSON.parse(detalhe) }); return { affectedRows: 1 }; }],
    [/^SELECT id, nome, ativo, percentual, versao FROM web_pp_modelos/, sql =>
      modelos.filter(m => !/WHERE ativo = 1/.test(sql) || m.ativo === 1).map(({ definicao, ...m }) => m).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))],
    [/^SELECT id, nome, ativo, percentual, versao, definicao FROM web_pp_modelos WHERE id = \?/, (sql, [id]) => porId(id)],
    [/^SELECT id, nome, ativo, percentual, versao, definicao FROM web_pp_modelos WHERE id IN/, (sql, ids) => modelos.filter(m => ids.includes(m.id)).map(copia)],
    [/^SELECT id FROM web_pp_modelos WHERE LOWER\(TRIM\(nome\)\) = LOWER\(\?\) AND id <> \?/, (sql, [nome, id]) =>
      modelos.filter(m => m.id !== id && chave(m.nome) === chave(nome)).map(m => ({ id: m.id }))],
    [/^INSERT INTO web_pp_modelos/, (sql, [nome, ativo, percentual, versao, definicao, criado_em, criado_por]) => {
      nomeLivre(nome, 0);
      const id = modelos.reduce((m, x) => Math.max(m, x.id), 0) + 1;
      modelos.push({ id, nome, ativo, percentual: Number(percentual).toFixed(2), versao, definicao, criado_em, criado_por });
      return { insertId: id, affectedRows: 1 };
    }],
    [/^UPDATE web_pp_modelos SET nome = \?/, (sql, [nome, percentual, versao, definicao, alterado_em, alterado_por, id]) => {
      nomeLivre(nome, id);
      Object.assign(modelos.find(m => m.id === id), { nome, percentual: Number(percentual).toFixed(2), versao, definicao, alterado_em, alterado_por });
      return { affectedRows: 1 };
    }],
    [/^UPDATE web_pp_modelos SET ativo = \?/, (sql, [ativo, alterado_em, alterado_por, id]) => {
      Object.assign(modelos.find(m => m.id === id), { ativo, alterado_em, alterado_por });
      return { affectedRows: 1 };
    }],
    [/^SELECT 1 FROM web_pp_itens WHERE MODELO_ID = \? LIMIT 1/, (sql, [id]) => ppItens.filter(i => i.MODELO_ID === id).slice(0, 1).map(() => ({ 1: 1 }))],
    // busca de produto da tela do modelo
    [/^SELECT DISTINCT TRIM\(MODELO\) AS nome, CLASSE AS classe FROM cadastro_de_produtos/, (sql, [padrao]) => {
      const re = comoLike(padrao);
      const limite = Number(/LIMIT (\d+)/.exec(sql)[1]);
      return produtos.filter(p => p.SITUACAO === 'Ativo' && re.test(p.MODELO)).map(p => ({ nome: p.MODELO, classe: p.CLASSE }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, limite);
    }],
    // leitor de preços (calculo/precos.js)
    [/SELECT CODIGO, MODELO, VALOR_FIXO[\s\S]*FROM cadastro_de_produtos/, (sql, [nome]) => produtos.filter(p => chave(p.MODELO) === chave(nome)).slice(0, 1).map(copia)],
    [/^SELECT VALOR FROM acabamentos/, (sql, [nome]) => acabamentos.filter(a => chave(a.ACABAMENTO) === chave(nome)).map(a => ({ VALOR: a.VALOR }))]
  ];

  const f = criarPoolFalso(regras);
  const conectar = f.getConnection;
  f.getConnection = async () => {
    const conn = await conectar();
    let antes = null;
    const foto = () => JSON.stringify([modelos, auditoria]);
    const { beginTransaction, rollback } = conn;
    conn.beginTransaction = async () => { antes = foto(); await beginTransaction(); };
    conn.rollback = async () => {
      if (antes) {
        const [m, a] = JSON.parse(antes);
        modelos.splice(0, modelos.length, ...m);
        auditoria.splice(0, auditoria.length, ...a);
      }
      await rollback();
    };
    return conn;
  };

  const semear = {
    modelo: ({ id, nome, ativo, percentual, versao, definicao } = {}) => {
      const r = linhaModelo({ ...MODELO_ESPELHO, id: id ?? modelos.reduce((m, x) => Math.max(m, x.id), 0) + 1, nome: nome ?? MODELO_ESPELHO.nome,
        ativo: ativo === undefined ? true : !!ativo, percentual: percentual ?? MODELO_ESPELHO.percentual, versao: versao ?? MODELO_ESPELHO.versao,
        definicao: definicao ?? MODELO_ESPELHO.definicao });
      modelos.push(r); return r;
    },
    produto: (x = {}) => { const r = { CODIGO: produtos.length + 1, MODELO: 'Produto', CLASSE: 'Acessórios', SITUACAO: 'Ativo', VALOR_FIXO: 10, ...x }; produtos.push(r); return r; }
  };
  for (const [nome, preco] of Object.entries(PRECOS_ESPELHO)) semear.produto({ MODELO: nome, VALOR_FIXO: preco });
  return { f, estado, ...estado, semear };
}

const token = (id, nome) => jwt.sign({ id, nome, v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api', expiresIn: '1h' });

async function prepararProdutosProntos(t, { perfil = 'Administrador', usuario = { codigo: 7, nome: 'Caio' }, banco = bancoProdutosProntos() } = {}) {
  pool.execute = banco.f.execute; pool.getConnection = banco.f.getConnection;
  t.mock.method(acesso, 'carregar', async id => ({ codigo: id, nome: usuario.nome, cargo: '', empresa: 'ELEGANCE', perfil: { id: 1, nome: perfil },
    estados: [], ativo: true, permissoes: new Set(PERFIS[perfil]) }));
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  const s = await subir(app);
  t.after(s.fechar);
  const chamar = (caminho, metodo = 'GET', corpo) => fetch(s.url + caminho, {
    method: metodo, headers: { Authorization: 'Bearer ' + token(usuario.codigo, usuario.nome), 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  return { banco, chamar };
}

module.exports = { bancoProdutosProntos, prepararProdutosProntos, PERFIS };
