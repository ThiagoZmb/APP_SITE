// Banco simulado com estado para as rotas de ambientes do 3D (rotas/ambientes.js). ROLLBACK volta ao BEGIN.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const jwt = require('jsonwebtoken');
const { subir } = require('./servidor');
const { criarPoolFalso } = require('./poolFalso');
const { app, pool, acesso, sessoes } = require('../../index.js');
const { SID_TESTE, aceitarSidDeTeste } = require('./sessaoFalsa');
aceitarSidDeTeste(sessoes);

const PERFIS = { 'Administrador': ['ambientes.gerir', 'orcamentos.criar'], 'Vendedor': ['orcamentos.criar'], 'Operador': ['pedidos.ver'] };
const chave = s => String(s ?? '').trim().toLowerCase();

function bancoAmbientes() {
  const ambientes = [], auditoria = [];
  const nomeLivre = (nome, id) => {
    if (ambientes.some(a => a.id !== id && chave(a.nome) === chave(nome))) throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
  };
  const achar = id => ambientes.find(a => a.id === Number(id));
  const regras = [
    [/INSERT INTO web_auditoria/, (sql, [quando, quem, acao, alvo, detalhe]) => { auditoria.push({ quem, acao, alvo, detalhe: JSON.parse(detalhe) }); return { affectedRows: 1 }; }],
    [/^SELECT id, nome, ativo, versao, definicao FROM web_ambientes WHERE id = \?/, (sql, [id]) => ambientes.filter(a => a.id === Number(id)).map(a => ({ ...a }))],
    [/^SELECT id, nome, ativo, versao, tipos FROM web_ambientes/, sql => ambientes.filter(a => !/WHERE ativo = 1/.test(sql) || a.ativo === 1)
      .map(({ definicao, ...a }) => a).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))],
    [/^SELECT id, versao FROM web_ambientes WHERE LOWER\(TRIM\(nome\)\) = LOWER\(\?\) AND id <> \?/, (sql, [nome, id]) =>
      ambientes.filter(a => a.id !== id && chave(a.nome) === chave(nome)).map(a => ({ id: a.id, versao: a.versao }))],
    [/^INSERT INTO web_ambientes/, (sql, [nome, ativo, versao, definicao, tipos, criado_em, criado_por]) => {
      nomeLivre(nome, 0);
      const id = ambientes.reduce((m, a) => Math.max(m, a.id), 0) + 1;
      ambientes.push({ id, nome, ativo, versao, definicao, tipos, criado_em, criado_por });
      return { insertId: id, affectedRows: 1 };
    }],
    [/^UPDATE web_ambientes SET nome = \?, versao = \?, definicao = \?/, (sql, [nome, versao, definicao, tipos, em, por, id]) => { nomeLivre(nome, id); Object.assign(achar(id), { nome, versao, definicao, tipos }); return { affectedRows: 1 }; }],
    [/^UPDATE web_ambientes SET ativo = \?/, (sql, [ativo, versao, em, por, id]) => { Object.assign(achar(id), { ativo, versao }); return { affectedRows: 1 }; }]
  ];
  const f = criarPoolFalso(regras);
  const conectar = f.getConnection;
  f.getConnection = async () => {
    const conn = await conectar();
    let antes = null;
    const { beginTransaction, rollback } = conn;
    conn.beginTransaction = async () => { antes = JSON.stringify([ambientes, auditoria]); await beginTransaction(); };
    conn.rollback = async () => {
      if (antes) { const [m, a] = JSON.parse(antes); ambientes.splice(0, ambientes.length, ...m); auditoria.splice(0, auditoria.length, ...a); }
      await rollback();
    };
    return conn;
  };
  return { f, ambientes, auditoria };
}

const token = (id, nome) => jwt.sign({ id, nome, v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api', expiresIn: '1h' });

// corpo em texto vai como está (para testar o limite de tamanho)
async function prepararAmbientes(t, { perfil = 'Administrador' } = {}) {
  const banco = bancoAmbientes();
  pool.execute = banco.f.execute; pool.getConnection = banco.f.getConnection;
  const estado = { perfil };
  t.mock.method(acesso, 'carregar', async id => ({ codigo: id, nome: 'Caio', cargo: '', empresa: 'ELEGANCE', perfil: { id: 1, nome: estado.perfil },
    estados: [], ativo: true, permissoes: new Set(PERFIS[estado.perfil]) }));
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  const s = await subir(app);
  t.after(s.fechar);
  const chamar = (caminho, metodo = 'GET', corpo) => fetch(s.url + caminho, {
    method: metodo, headers: { Authorization: 'Bearer ' + token(7, 'Caio'), 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
  return { banco, chamar, trocarPerfil: p => { estado.perfil = p; } };
}

module.exports = { bancoAmbientes, prepararAmbientes };
