process.env.JWT_SECRET = 'teste';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { app, pool, acesso, sessoes, registro } = require('../index');
const { subir } = require('./apoio/servidor');
const { SID_TESTE, aceitarSidDeTeste } = require('./apoio/sessaoFalsa');
const { PERFIS_INICIAIS } = require('../seguranca/permissoes');

const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const BASE = '/funcionarios/1/documentos';
const VER = ['funcionarios.ver', 'funcionarios.documentos'];
const EDITAR = [...VER, 'funcionarios.documentos_editar'];
const JPEG = Buffer.from([255, 216, 255, 224]);

test('documentos: permissões iniciais e quatro rotas protegidas', () => {
  assert.equal(registro.rotasAutenticadas().filter(r => r.caminho.includes('/documentos') && r.caminho.startsWith('/funcionarios')).length, 4);
  for (const perfil of PERFIS_INICIAIS) {
    for (const permissao of EDITAR.slice(1)) {
      assert.equal(perfil.permissoes.includes(permissao), perfil.nome === 'Administrador');
    }
  }
});

test('documentos: validação, isolamento, idempotência, limite e remoção auditada', async t => {
  aceitarSidDeTeste(sessoes);
  let permissoes = EDITAR;
  let limite = false;
  const fotos = [], auditoria = [];
  t.mock.method(acesso, 'carregar', async () => ({ ativo: true, nome: 'Ana', permissoes: new Set(permissoes) }));
  const execute = async (sql, p) => {
    if (sql.startsWith('SELECT CODIGO FROM funcionarios')) {
      assert.match(sql, /FOR UPDATE/);
      return [p[0] === 1 ? [{ CODIGO: 1 }] : []];
    }
    if (sql.includes('web_auditoria')) { auditoria.push(p); return [{}]; }
    assert.match(sql, /web_funcionario_documentos/);
    if (sql.startsWith('INSERT')) {
      const [funcionario_codigo, tipo, descricao, data_documento, mime, dados, chave, criado_em, criado_por] = p;
      const id = fotos.length + 1;
      fotos.push({ id, funcionario_codigo, tipo, descricao, data_documento, mime, dados, chave, criado_em, criado_por });
      return [{ insertId: id }];
    }
    if (sql.includes('chave = ?')) return [fotos.filter(f => f.funcionario_codigo === p[0] && f.chave === p[1])];
    if (sql.includes('COUNT')) return [[{ qtd: limite ? 40 : fotos.filter(f => !f.removida_em).length }]];
    if (sql.includes('id = ?')) {
      const [id, codigo] = sql.startsWith('UPDATE') ? p.slice(2) : p;
      const f = fotos.find(f => f.id === id && f.funcionario_codigo === codigo && !f.removida_em);
      if (sql.startsWith('UPDATE')) {
        if (f) [f.removida_em, f.removida_por] = p;
        return [{ affectedRows: Number(!!f) }];
      }
      return [f ? [f] : []];
    }
    assert.doesNotMatch(sql, /\bdados\b|SELECT \*/);
    return [fotos.filter(f => f.funcionario_codigo === p[0] && !f.removida_em)
      .map(({ id, tipo, descricao, data_documento, criado_em, criado_por }) => ({ id, tipo, descricao, data_documento, criado_em, criado_por }))];
  };
  t.mock.method(pool, 'execute', execute);
  t.mock.method(pool, 'getConnection', async () => ({
    execute, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release() {}
  }));
  const servidor = await subir(app);
  t.after(servidor.fechar);
  const token = jwt.sign({ id: 7, nome: 'Ana', v: 2, tipo: 'funcionario', sid: SID_TESTE }, 'teste', { issuer: 'elegance-api' });
  const chamar = (path = BASE, method = 'GET', body, meta = {}, mime = 'image/jpeg') => fetch(servidor.url + path, {
    method, body, headers: { Authorization: 'Bearer ' + token, ...(body && {
      'Content-Type': mime,
      'X-Documento': encodeURIComponent(JSON.stringify({ tipo: 'RG', descricao: 'informação privada', data: '1996-02-29', chave: 'chave-teste-1', ...meta }))
    }) }
  });
  const enviar = (meta, body = JPEG, path = BASE, mime) => chamar(path, 'PUT', body, meta, mime);
  permissoes = EDITAR.slice(1);
  assert.equal((await chamar()).status, 403);
  assert.equal((await enviar()).status, 403);
  permissoes = VER;
  assert.equal((await enviar()).status, 403);
  assert.equal((await chamar(BASE + '/1', 'DELETE')).status, 403);
  permissoes = EDITAR;
  assert.equal((await enviar({ tipo: 'Inválido' })).status, 400);
  assert.equal((await enviar({ descricao: 'x'.repeat(121) })).status, 400);
  for (const data of ['2021-02-29', '29/02/2020', 20200229]) assert.equal((await enviar({ data })).status, 400);
  assert.equal((await enviar({}, Buffer.from('texto'))).status, 400);
  assert.equal((await enviar({}, JPEG, BASE, 'image/png')).status, 400);
  assert.equal((await enviar({}, Buffer.alloc(1024 * 1024 + 1))).status, 413);
  assert.equal((await enviar({}, JPEG, '/funcionarios/9/documentos')).status, 404);
  assert.equal((await enviar()).status, 201);
  limite = true;
  assert.equal((await enviar()).status, 200);
  assert.equal((await enviar({ chave: 'chave-teste-2' })).status, 409);
  assert.equal(fotos.length, 1);
  const lista = await chamar();
  assert.equal(lista.headers.get('cache-control'), 'no-store');
  const { documentos } = await lista.json();
  assert.equal(documentos[0].tipo, 'RG');
  assert.equal(documentos[0].criado_por, 'Ana');
  assert.equal(documentos[0].data_documento, '1996-02-29');
  assert.equal(documentos[0].dados, undefined);
  const imagem = await chamar(BASE + '/1');
  assert.equal(imagem.headers.get('cache-control'), 'no-store');
  assert.equal(imagem.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await imagem.arrayBuffer()), JPEG);
  const outro = '/funcionarios/2/documentos/1';
  assert.equal((await chamar(outro)).status, 404);
  assert.equal((await chamar(outro, 'DELETE')).status, 404);
  assert.equal((await chamar(BASE + '/1', 'DELETE')).status, 200);
  assert.equal((await chamar(BASE + '/1')).status, 404);
  assert.deepEqual((await (await chamar()).json()).documentos, []);
  assert.deepEqual(fotos[0].dados, JPEG);
  assert.equal(auditoria.length, 2);
  assert.ok(auditoria.every(a => !JSON.stringify(a).includes('informação privada')));
});

test('documentos na tela: descarta listas e miniaturas atrasadas e oculta funcionário novo', async () => {
  const pendentes = new Map();
  const elementos = new Map();
  const urlsRevogadas = [];
  function elemento() {
    return {
      filhos: [], dataset: {},
      append(...filhos) { this.filhos.push(...filhos); },
      replaceChildren() { this.filhos = []; },
      addEventListener() {},
      removeAttribute(chave) { delete this[chave]; },
      close() {}
    };
  }
  const el = id => {
    if (!elementos.has(id)) elementos.set(id, elemento());
    return elementos.get(id);
  };
  const win = {
    document: { getElementById: el, createElement: elemento },
    EntregasComum: { dataHoraBR: () => '14/12/2026' },
    URL: { createObjectURL: blob => 'blob:' + blob, revokeObjectURL: url => urlsRevogadas.push(url) }
  };
  runInNewContext(readFileSync(require.resolve('../js/funcionario_documentos'), 'utf8'), { window: win });
  const { selecionar } = win.FuncionarioDocumentos.iniciar(win, path => new Promise(resolve => pendentes.set(path, resolve)), () => true);
  const lista = el('documentos-lista');
  const base = codigo => '/funcionarios/' + codigo + '/documentos';
  const dados = tipo => ({ documentos: [{ id: 1, tipo, criado_por: 'Ana' }, { id: 2, tipo, criado_por: 'Ana' }] });

  selecionar(1);
  selecionar(2);
  pendentes.get(base(1))(dados('RG'));
  await new Promise(setImmediate);
  assert.equal(lista.filhos.length, 0);
  pendentes.get(base(2))(dados('CNH'));
  await new Promise(setImmediate);
  assert.equal(lista.filhos[0].filhos[1].textContent, 'CNH');
  pendentes.get(base(2) + '/1')('foto-2');
  await new Promise(setImmediate);
  assert.equal(lista.filhos[0].filhos[0].src, 'blob:foto-2');

  selecionar(null);
  pendentes.get(base(2) + '/2')('atrasada');
  await new Promise(setImmediate);
  assert.equal(lista.filhos.length, 0);
  assert.equal(el('documentos').hidden, true);
  assert.deepEqual(urlsRevogadas, ['blob:foto-2']);
});
