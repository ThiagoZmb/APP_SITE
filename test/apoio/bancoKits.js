// Banco simulado com estado para as rotas de kits de porta de correr (rotas/kits_correr.js). ROLLBACK volta ao BEGIN.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const jwt = require('jsonwebtoken');
const { subir } = require('./servidor');
const { criarPoolFalso } = require('./poolFalso');
const { app, pool, acesso, sessoes } = require('../../index.js');
const { SID_TESTE, aceitarSidDeTeste } = require('./sessaoFalsa');
aceitarSidDeTeste(sessoes);

const PERFIS = { 'Administrador': ['kits_correr.gerir', 'orcamentos.criar'], 'Vendedor': ['orcamentos.criar'], 'Operador': ['pedidos.ver'] };
const chave = s => String(s ?? '').trim().toLowerCase();

function bancoKits() {
  const kits = [], auditoria = [];
  const nomeLivre = (nome, id) => {
    if (kits.some(k => k.id !== id && chave(k.nome) === chave(nome))) throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
  };
  const achar = id => kits.find(k => k.id === Number(id));
  const regras = [
    [/INSERT INTO web_auditoria/, (sql, [quando, quem, acao, alvo, detalhe]) => { auditoria.push({ quem, acao, alvo, detalhe: JSON.parse(detalhe) }); return { affectedRows: 1 }; }],
    [/^SELECT id, nome, ativo, versao FROM web_correr_kits/, sql => kits.filter(k => !/WHERE ativo = 1/.test(sql) || k.ativo === 1)
      .map(({ dados, ...k }) => k).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))],
    [/^SELECT id, nome, ativo, versao, dados FROM web_correr_kits WHERE id = \?/, (sql, [id]) => kits.filter(k => k.id === Number(id)).map(k => ({ ...k }))],
    [/^SELECT id, versao FROM web_correr_kits WHERE LOWER\(TRIM\(nome\)\) = LOWER\(\?\) AND id <> \?/, (sql, [nome, id]) =>
      kits.filter(k => k.id !== id && chave(k.nome) === chave(nome)).map(k => ({ id: k.id, versao: k.versao }))],
    [/^INSERT INTO web_correr_kits/, (sql, [nome, ativo, versao, dados, criado_em, criado_por]) => {
      nomeLivre(nome, 0);
      const id = kits.reduce((m, k) => Math.max(m, k.id), 0) + 1;
      kits.push({ id, nome, ativo, versao, dados, criado_em, criado_por });
      return { insertId: id, affectedRows: 1 };
    }],
    [/^UPDATE web_correr_kits SET versao = \?, dados = \?/, (sql, [versao, dados, em, por, id]) => { Object.assign(achar(id), { versao, dados }); return { affectedRows: 1 }; }],
    [/^UPDATE web_correr_kits SET nome = \?/, (sql, [nome, versao, em, por, id]) => { nomeLivre(nome, id); Object.assign(achar(id), { nome, versao }); return { affectedRows: 1 }; }],
    [/^UPDATE web_correr_kits SET ativo = \?/, (sql, [ativo, versao, em, por, id]) => { Object.assign(achar(id), { ativo, versao }); return { affectedRows: 1 }; }]
  ];
  const f = criarPoolFalso(regras);
  const conectar = f.getConnection;
  f.getConnection = async () => {
    const conn = await conectar();
    let antes = null;
    const { beginTransaction, rollback } = conn;
    conn.beginTransaction = async () => { antes = JSON.stringify([kits, auditoria]); await beginTransaction(); };
    conn.rollback = async () => {
      if (antes) { const [k, a] = JSON.parse(antes); kits.splice(0, kits.length, ...k); auditoria.splice(0, auditoria.length, ...a); }
      await rollback();
    };
    return conn;
  };
  return { f, kits, auditoria };
}

const token = (id, nome) => jwt.sign({ id, nome, v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api', expiresIn: '1h' });

async function prepararKits(t, { perfil = 'Administrador', banco = bancoKits() } = {}) {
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
    body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  return { banco, chamar, trocarPerfil: p => { estado.perfil = p; } };
}

module.exports = { bancoKits, prepararKits };
