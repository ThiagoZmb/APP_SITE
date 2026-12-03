// ==========================================================================
// Biblioteca de acabamentos (web_acabamentos): a aparência de cada acabamento e revestimento, usada pelo 3D.
// `acabamentos`, `revestimentos_permitidos` e `cores` são só lidas. Nada é apagado: "limpar" desativa.
// Spec: docs/superpowers/specs/2026-12-03-biblioteca-acabamentos-design.md
// ==========================================================================
const { emTransacao, ErroUsuario, agoraLocal } = require('./transacao');
const Aparencia = require('../calculo/aparencia');
const { tipoCorPermitido } = require('../calculo/cores');

const VER = [{ algum: ['orcamentos.criar', 'acabamentos.gerir'] }];
const GERIR = ['acabamentos.gerir'];
const CAMPOS = 'id, lista, nome, tipo, cor, brilho, transparencia, ativo, versao';
const TODAS = `SELECT ${CAMPOS} FROM web_acabamentos`;
const CORES = 'SELECT NOME_COR, TIPO, REF_SISTEMA FROM cores ORDER BY NOME_COR';
const ACABAMENTOS = 'SELECT ACABAMENTO, CLASSE, SITUACAO FROM acabamentos ORDER BY ACABAMENTO';
const REVESTIMENTOS = 'SELECT DISTINCT REVESTIMENTO_PERMITIDO AS nome FROM revestimentos_permitidos ORDER BY REVESTIMENTO_PERMITIDO';

const texto = v => String(v == null ? '' : v).trim();
const numero = v => (v === null || v === undefined ? null : Number(v));
const receitaDe = l => ({ lista: l.lista, nome: l.nome, tipo: l.tipo, cor: l.cor || null, brilho: numero(l.brilho), transparencia: numero(l.transparencia) });
const coresDe = linhas => linhas.map(c => ({ nome: texto(c.NOME_COR), hex: Aparencia.hexDeRef(c.REF_SISTEMA), listavel: tipoCorPermitido(c.TIPO) !== null }))
  .filter(c => c.nome && c.hex);
const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
// um nome por chave: o sistema tem nomes que só diferem em caixa ou espaço
function semRepetir(itens) {
  const vistos = new Map();
  itens.forEach(i => { const k = Aparencia.chave(i.nome); if (k && !vistos.has(k)) vistos.set(k, i); });
  return [...vistos.values()].sort(porNome);
}
const recusar = (res, erros) => res.status(400).json({ error: erros.join(' '), erros });
const mudou = () => new ErroUsuario(409, 'Esta aparência foi alterada por outra pessoa. Confira e salve de novo.', { erro: 'alterado' });

function registrarAparencias({ rota, pool }) {
  const quem = req => req.acesso?.nome || '';
  const auditar = (conn, req, acao, alvo, detalhe) => conn.execute('INSERT INTO web_auditoria (quando, quem, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)',
    [agoraLocal(), quem(req), acao, alvo, JSON.stringify(detalhe)]);
  const falha = (res, rotulo, err) => {
    console.error(`Erro ${rotulo}:`, err.code || err.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erro de servidor' });
  };
  const travar = async (conn, lista, nome) => (await conn.execute(`${TODAS} WHERE lista = ? AND nome = ? FOR UPDATE`, [lista, nome]))[0][0] || null;

  // nome exatamente como o sistema o escreve; null = não existe na lista de origem
  async function nomeDoSistema(conn, lista, nome) {
    const [linhas] = await conn.execute(lista === 'acabamento' ? ACABAMENTOS : REVESTIMENTOS);
    const procurado = Aparencia.chave(nome);
    const achado = linhas.map(l => texto(lista === 'acabamento' ? l.ACABAMENTO : l.nome)).find(n => Aparencia.chave(n) === procurado);
    return achado || null;
  }

  rota('get', '/aparencias', VER, async (req, res) => {
    try {
      const [[receitas], [cores]] = await Promise.all([pool.execute(TODAS), pool.execute(CORES)]);
      res.json({ aparencias: receitas.filter(l => Number(l.ativo)).map(receitaDe), cores: coresDe(cores) });
    } catch (err) { falha(res, 'GET /aparencias', err); }
  });

  rota('get', '/aparencias/gestao', GERIR, async (req, res) => {
    try {
      const [[receitas], [cores], [acabamentos], [revestimentos]] = await Promise.all(
        [pool.execute(TODAS), pool.execute(CORES), pool.execute(ACABAMENTOS), pool.execute(REVESTIMENTOS)]);
      const gravadas = new Map(receitas.map(l => [`${l.lista}|${Aparencia.chave(l.nome)}`, l]));
      const comReceita = (lista, item) => {
        const l = gravadas.get(`${lista}|${Aparencia.chave(item.nome)}`);
        return { ...item, versao: l ? Number(l.versao) : 0, receita: l && Number(l.ativo) ? receitaDe(l) : null };
      };
      res.json({
        acabamentos: semRepetir(acabamentos.map(a => ({ nome: texto(a.ACABAMENTO), classe: texto(a.CLASSE), situacao: texto(a.SITUACAO) })))
          .map(a => comReceita('acabamento', a)).filter(a => a.situacao === 'Ativo' || a.receita),
        revestimentos: semRepetir(revestimentos.map(r => ({ nome: texto(r.nome) }))).map(r => comReceita('revestimento', r)),
        cores: coresDe(cores)
      });
    } catch (err) { falha(res, 'GET /aparencias/gestao', err); }
  });

  // a versão enviada é a que a pessoa viu (0 = ainda sem cadastro)
  rota('put', '/aparencias', GERIR, async (req, res) => {
    const v = Aparencia.validar(req.body);
    if (!v.ok) return recusar(res, v.erros);
    const versaoVista = req.body.versao;
    if (!Number.isInteger(versaoVista) || versaoVista < 0) return recusar(res, ['Informe a versão que está sendo alterada.']);
    const r = await emTransacao(pool, res, 'PUT /aparencias', async conn => {
      const nome = await nomeDoSistema(conn, v.receita.lista, v.receita.nome);
      if (!nome) throw new ErroUsuario(400, `"${v.receita.nome}" não existe no cadastro de ${v.receita.lista}s.`);
      const nova = { ...v.receita, nome };
      const l = await travar(conn, nova.lista, nome);
      if ((l ? Number(l.versao) : 0) !== versaoVista) throw mudou();
      const versao = versaoVista + 1;
      const valores = [nova.tipo, nova.cor, nova.brilho, nova.transparencia];
      if (l) {
        await conn.execute('UPDATE web_acabamentos SET nome = ?, tipo = ?, cor = ?, brilho = ?, transparencia = ?, versao = ?, ativo = 1, alterado_em = ?, alterado_por = ? WHERE id = ?',
          [nome, ...valores, versao, agoraLocal(), quem(req), l.id]);
      } else {
        try {
          await conn.execute('INSERT INTO web_acabamentos (lista, nome, tipo, cor, brilho, transparencia, ativo, versao, criado_em, criado_por) VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)',
            [nova.lista, nome, ...valores, agoraLocal(), quem(req)]);
        } catch (err) { if (err.code === 'ER_DUP_ENTRY') throw mudou(); throw err; }
      }
      await auditar(conn, req, 'aparencia_salva', nome, { antes: l && Number(l.ativo) ? receitaDe(l) : null, depois: nova });
      return { versao };
    });
    if (r) res.json(r);
  });

  rota('post', '/aparencias/limpar', GERIR, async (req, res) => {
    const { lista, nome, versao } = req.body || {};
    if (!Aparencia.LISTAS.includes(lista) || typeof nome !== 'string' || !nome.trim() || !Number.isInteger(versao)) return recusar(res, ['Informe a lista, o nome e a versão.']);
    const r = await emTransacao(pool, res, 'POST /aparencias/limpar', async conn => {
      const l = await travar(conn, lista, nome.trim());
      if (!l || !Number(l.ativo)) throw new ErroUsuario(404, 'Este nome não tem aparência cadastrada.');
      if (Number(l.versao) !== versao) throw mudou();
      await conn.execute('UPDATE web_acabamentos SET ativo = 0, versao = ?, alterado_em = ?, alterado_por = ? WHERE id = ?', [versao + 1, agoraLocal(), quem(req), l.id]);
      await auditar(conn, req, 'aparencia_limpa', l.nome, { antes: receitaDe(l), depois: null });
      return { versao: versao + 1 };
    });
    if (r) res.json(r);
  });
}

module.exports = { registrarAparencias };
