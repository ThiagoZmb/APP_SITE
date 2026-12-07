// Banco simulado com estado para as rotas da biblioteca de móveis (rotas/moveis.js). ROLLBACK volta ao BEGIN.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const jwt = require('jsonwebtoken');
const { subir } = require('./servidor');
const { criarPoolFalso } = require('./poolFalso');
const { app, pool, acesso, sessoes } = require('../../index.js');
const { SID_TESTE, aceitarSidDeTeste } = require('./sessaoFalsa');
aceitarSidDeTeste(sessoes);

const PERFIS = { 'Administrador': ['orcamentos.criar', 'moveis_biblioteca.gerir'], 'Vendedor': ['orcamentos.criar'], 'Gestor': ['moveis_biblioteca.gerir'], 'Operador': ['pedidos.ver'] };
const chave = s => String(s ?? '').trim().toLowerCase();

function bancoMoveis() {
  const moveis = [], auditoria = [];
  const nomeLivre = (nome, id) => {
    if (moveis.some(k => k.id !== id && chave(k.nome) === chave(nome))) throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
  };
  const achar = id => moveis.find(k => k.id === Number(id));
  const semDados = ({ dados, ...k }) => k;
  const regras = [
    [/INSERT INTO web_auditoria/, (sql, [quando, quem, acao, alvo, detalhe]) => { auditoria.push({ quem, acao, alvo, detalhe: JSON.parse(detalhe) }); return { affectedRows: 1 }; }],
    [/^SELECT id, nome, tipo, ativo, versao, altura, largura, profundidade, criado_por, criado_nome, criado_em FROM web_moveis WHERE tipo = \?/, (sql, [tipo, criadoPor]) => moveis
      .filter(k => k.tipo === tipo)
      .filter(k => /criado_por = \?/.test(sql) ? k.ativo === 1 || k.criado_por === criadoPor : !/AND ativo = 1/.test(sql) || k.ativo === 1)
      .map(semDados).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))],
    [/^SELECT id, nome, tipo, ativo, versao, altura, largura, profundidade, criado_por, criado_nome, criado_em, dados FROM web_moveis WHERE id = \?/, (sql, [id]) => moveis.filter(k => k.id === Number(id)).map(k => ({ ...k }))],
    [/^SELECT id, ativo, tipo FROM web_moveis WHERE LOWER\(TRIM\(nome\)\) = LOWER\(\?\) AND id <> \?/, (sql, [nome, id]) =>
      moveis.filter(k => k.id !== id && chave(k.nome) === chave(nome)).map(k => ({ id: k.id, ativo: k.ativo, tipo: k.tipo }))],
    [/^INSERT INTO web_moveis/, (sql, [nome, tipo, ativo, versao, altura, largura, profundidade, dados, criado_por, criado_nome, criado_em]) => {
      nomeLivre(nome, 0);
      const id = moveis.reduce((m, k) => Math.max(m, k.id), 0) + 1;
      moveis.push({ id, nome, tipo, ativo, versao, altura, largura, profundidade, dados, criado_por, criado_nome, criado_em });
      return { insertId: id, affectedRows: 1 };
    }],
    [/^UPDATE web_moveis SET versao = \?, altura = \?/, (sql, [versao, altura, largura, profundidade, dados, por, em, id]) => { Object.assign(achar(id), { versao, altura, largura, profundidade, dados }); return { affectedRows: 1 }; }],
    [/^UPDATE web_moveis SET nome = \?/, (sql, [nome, versao, por, em, id]) => { nomeLivre(nome, id); Object.assign(achar(id), { nome, versao }); return { affectedRows: 1 }; }],
    [/^UPDATE web_moveis SET ativo = \?/, (sql, [ativo, versao, por, em, id]) => { Object.assign(achar(id), { ativo, versao }); return { affectedRows: 1 }; }]
  ];
  const f = criarPoolFalso(regras);
  const conectar = f.getConnection;
  f.getConnection = async () => {
    const conn = await conectar();
    let antes = null;
    const { beginTransaction, rollback } = conn;
    conn.beginTransaction = async () => { antes = JSON.stringify([moveis, auditoria]); await beginTransaction(); };
    conn.rollback = async () => {
      if (antes) { const [k, a] = JSON.parse(antes); moveis.splice(0, moveis.length, ...k); auditoria.splice(0, auditoria.length, ...a); }
      await rollback();
    };
    return conn;
  };
  return { f, moveis, auditoria };
}

const token = (id, nome) => jwt.sign({ id, nome, v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api', expiresIn: '1h' });

async function prepararMoveis(t) {
  const banco = bancoMoveis();
  pool.execute = banco.f.execute; pool.getConnection = banco.f.getConnection;
  const estado = { perfil: 'Vendedor', id: 7, nome: 'Caio' };
  t.mock.method(acesso, 'carregar', async id => ({ codigo: id, nome: estado.nome, cargo: '', empresa: 'ELEGANCE', perfil: { id: 1, nome: estado.perfil },
    estados: [], ativo: true, permissoes: new Set(PERFIS[estado.perfil]) }));
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  const s = await subir(app);
  t.after(s.fechar);
  const chamar = (caminho, metodo = 'GET', corpo) => fetch(s.url + caminho, {
    method: metodo, headers: { Authorization: 'Bearer ' + token(estado.id, estado.nome), 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  const como = (id, nome, perfil) => Object.assign(estado, { id, nome, perfil });
  return { banco, chamar, como };
}

module.exports = { bancoMoveis, prepararMoveis };
