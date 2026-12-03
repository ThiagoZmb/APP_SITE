// Banco simulado com estado para rotas/aparencias.js. ROLLBACK volta ao BEGIN.
process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const jwt = require('jsonwebtoken');
const { subir } = require('./servidor');
const { criarPoolFalso } = require('./poolFalso');
const { app, pool, acesso, sessoes } = require('../../index.js');
const { SID_TESTE, aceitarSidDeTeste } = require('./sessaoFalsa');
aceitarSidDeTeste(sessoes);

const PERFIS = { 'Administrador': ['acabamentos.gerir', 'orcamentos.criar'], 'Vendedor': ['orcamentos.criar'], 'Operador': ['pedidos.ver'] };
const chave = s => String(s ?? '').trim().toLowerCase();

const CORES = [{ NOME_COR: 'Berlim', TIPO: 'Sólida', REF_SISTEMA: 'FFC62B2B' }, { NOME_COR: 'Bronzita', TIPO: 'Metálica', REF_SISTEMA: 'B8860B' },
  { NOME_COR: '185C PERFIL VIDRO', TIPO: '', REF_SISTEMA: 'FF000000' }, { NOME_COR: 'Quebrada', TIPO: 'Sólida', REF_SISTEMA: 'azul' }];
const ACABAMENTOS = [{ ACABAMENTO: 'Anodizado Preto', CLASSE: 'Porcentagem AL', SITUACAO: 'Ativo' },
  { ACABAMENTO: 'Pintura Sólida Alumínio', CLASSE: 'Porcentagem AL', SITUACAO: 'Ativo' },
  { ACABAMENTO: 'Pintura Antiga', CLASSE: 'Pintura ML', SITUACAO: 'Inativo' }];
const REVESTIMENTOS = ['Vidro Fumê', 'Espelho Prata'];

function bancoAparencias() {
  const linhas = [], auditoria = [];
  const achar = (lista, nome) => linhas.find(l => l.lista === lista && chave(l.nome) === chave(nome));
  const regras = [
    [/INSERT INTO web_auditoria/, (sql, [quando, quem, acao, alvo, detalhe]) => { auditoria.push({ quem, acao, alvo, detalhe: JSON.parse(detalhe) }); return { affectedRows: 1 }; }],
    [/^SELECT NOME_COR, TIPO, REF_SISTEMA FROM cores/, () => CORES.map(c => ({ ...c }))],
    [/^SELECT ACABAMENTO, CLASSE, SITUACAO FROM acabamentos/, () => ACABAMENTOS.map(a => ({ ...a }))],
    [/^SELECT DISTINCT REVESTIMENTO_PERMITIDO AS nome FROM revestimentos_permitidos/, () => REVESTIMENTOS.map(nome => ({ nome }))],
    [/^SELECT .+ FROM web_acabamentos WHERE lista = \? AND nome = \? FOR UPDATE/, (sql, [lista, nome]) => { const l = achar(lista, nome); return l ? [{ ...l }] : []; }],
    [/^SELECT .+ FROM web_acabamentos/, () => linhas.map(l => ({ ...l }))],
    [/^INSERT INTO web_acabamentos/, (sql, [lista, nome, tipo, cor, brilho, transparencia]) => {
      if (achar(lista, nome)) throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
      linhas.push({ id: linhas.length + 1, lista, nome, tipo, cor, brilho, transparencia, ativo: 1, versao: 1 });
      return { insertId: linhas.length, affectedRows: 1 };
    }],
    [/^UPDATE web_acabamentos SET nome = \?, tipo = \?/, (sql, [nome, tipo, cor, brilho, transparencia, versao, em, por, id]) => {
      Object.assign(linhas.find(l => l.id === id), { nome, tipo, cor, brilho, transparencia, versao, ativo: 1 });
      return { affectedRows: 1 };
    }],
    [/^UPDATE web_acabamentos SET ativo = 0/, (sql, [versao, em, por, id]) => { Object.assign(linhas.find(l => l.id === id), { ativo: 0, versao }); return { affectedRows: 1 }; }]
  ];
  const f = criarPoolFalso(regras);
  const sqls = [];
  const anotar = alvo => { const original = alvo.execute; alvo.execute = (sql, p) => { sqls.push(sql); return original.call(alvo, sql, p); }; };
  anotar(f);
  const conectar = f.getConnection;
  f.getConnection = async () => {
    const conn = await conectar();
    anotar(conn);
    let antes = null;
    const { beginTransaction, rollback } = conn;
    conn.beginTransaction = async () => { antes = JSON.stringify([linhas, auditoria]); await beginTransaction(); };
    conn.rollback = async () => {
      if (antes) { const [m, a] = JSON.parse(antes); linhas.splice(0, linhas.length, ...m); auditoria.splice(0, auditoria.length, ...a); }
      await rollback();
    };
    return conn;
  };
  return { f, linhas, auditoria, sqls };
}

const token = (id, nome) => jwt.sign({ id, nome, v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api', expiresIn: '1h' });

async function prepararAparencias(t, { perfil = 'Administrador' } = {}) {
  const banco = bancoAparencias();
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

module.exports = { prepararAparencias };
