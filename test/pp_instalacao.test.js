const test = require('node:test');
const assert = require('node:assert/strict');
const { criarPoolFalso } = require('./apoio/poolFalso');
const { instalarTabelas, acrescentarPermissoesProdutosProntos } = require('../seguranca/instalacao');
const { CATALOGO, PERFIS_INICIAIS, PERMISSOES_ADMINISTRATIVAS, permissoesFinais } = require('../seguranca/permissoes');

test('instalação: web_pp_modelos (nome único) e web_pp_itens (um por item do documento)', async () => {
  const pool = criarPoolFalso([]);
  await instalarTabelas(pool);
  const de = nome => pool.chamadas.map(c => c.sql).find(s => s.includes('`' + nome + '`'));
  assert.match(de('web_pp_modelos'), /UNIQUE KEY uq_pp_modelo_nome \(nome\)/);
  assert.match(de('web_pp_modelos'), /definicao MEDIUMTEXT NOT NULL/);
  assert.match(de('web_pp_itens'), /UNIQUE KEY uq_pp_item \(TIPO, NUMERO, ITEM\)/);
  assert.match(de('web_pp_itens'), /DADOS MEDIUMTEXT NOT NULL/);
  // "o modelo já tem item gravado?" (SELECT 1 ... WHERE MODELO_ID = ? LIMIT 1, em rotas/produtos_prontos.js) usa o índice
  assert.match(de('web_pp_itens'), /KEY ix_pp_modelo \(MODELO_ID\)/);
});

test('permissão: administrativa, só o Administrador começa com ela; migração roda uma vez', async () => {
  const p = CATALOGO.find(x => x.codigo === 'produtos_prontos.gerir');
  assert.ok(p && p.area === 'Produtos' && p.descricao.length >= 15 && p.administrativa);
  assert.ok(PERMISSOES_ADMINISTRATIVAS.includes('produtos_prontos.gerir'));
  for (const perfil of PERFIS_INICIAIS) assert.equal(perfil.permissoes.includes('produtos_prontos.gerir'), perfil.nome === 'Administrador', perfil.nome);
  assert.ok(!permissoesFinais({ permissoesPerfil: ['produtos_prontos.gerir'], excecoes: [], ativo: true }).has('produtos_prontos.gerir'), 'sem a chave some');
  const pool = criarPoolFalso([[/SELECT id FROM web_perfis WHERE nome = 'Administrador'/, [{ id: 1 }]]]);
  assert.deepEqual(await acrescentarPermissoesProdutosProntos(pool), { feito: true });
  assert.deepEqual(pool.chamadas.filter(c => /INSERT IGNORE INTO web_perfil_permissoes/.test(c.sql)).map(c => c.params), [[1, 'produtos_prontos.gerir']]);
  const feito = criarPoolFalso([[/acao = 'permissoes_produtos_prontos'/, [{ id: 1 }]]]);
  assert.deepEqual(await acrescentarPermissoesProdutosProntos(feito), { feito: false });
});
