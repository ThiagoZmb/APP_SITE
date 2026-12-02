// Subida do servidor sem martelar o banco.
// O MySQL do HostGator é compartilhado e o firewall bloqueia o IP de quem abre conexões sucessivas, sem intervalo (2026-12-02: o
// Render reiniciou em loop com "connect ETIMEDOUT" e a porta 3306 ficou fechada para ele). Por isso, se o banco não responde na
// subida o servidor NÃO encerra: abre a porta, responde 503 e tenta de novo com espera crescente (uma conexão por vez).
// Erro que não é de conexão (SQL, permissão, configuração) continua sendo FATAL: repetir não adianta.

const CODIGOS_DE_CONEXAO = new Set([
  'ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN',
  'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR', 'ER_TOO_MANY_USER_CONNECTIONS', 'ER_USER_LIMIT_REACHED', 'ER_SERVER_SHUTDOWN'
]);

// Esperas entre as tentativas; depois da última, repete sempre a última (no máximo 1 tentativa a cada 2 minutos).
const ESPERAS_MS = [5000, 15000, 30000, 60000, 120000];

function erroDeConexao(err) {
  return !!err && typeof err.code === 'string' && CODIGOS_DE_CONEXAO.has(err.code);
}

function esperaDaTentativa(indice, esperas = ESPERAS_MS) {
  const i = Math.max(0, Math.min(Number(indice) || 0, esperas.length - 1));
  return esperas[i];
}

const dormirReal = ms => new Promise(r => setTimeout(r, ms));

// Executa fn até dar certo; só repete erro de conexão. aoFalhar(err, tentativa, esperaMs) serve para o log (nunca receba o texto do erro:
// só o código). Erro que não é de conexão sobe na hora.
async function comRepeticao(fn, { esperas = ESPERAS_MS, dormir = dormirReal, aoFalhar } = {}) {
  let tentativa = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (!erroDeConexao(err)) throw err;
      const espera = esperaDaTentativa(tentativa, esperas);
      tentativa += 1;
      if (aoFalhar) aoFalhar(err, tentativa, espera);
      await dormir(espera);
    }
  }
}

// Portão: enquanto fechado, toda requisição recebe 503 (com Retry-After). Nasce aberto, para os testes e para quem importa o app;
// quem sobe o servidor (iniciar) fecha, e abre quando o banco estiver preparado.
function criarPortao() {
  let aberto = true;
  return {
    fechar() { aberto = false; },
    abrir() { aberto = true; },
    get aberto() { return aberto; },
    middleware(req, res, next) {
      if (aberto) return next();
      res.set('Retry-After', '30');
      return res.status(503).json({ error: 'Sistema iniciando: o banco de dados ainda não respondeu. Tente de novo em instantes.', codigo: 'banco_indisponivel' });
    }
  };
}

// IP pelo qual este servidor sai para a internet (é o que o firewall do HostGator enxerga). Só devolve o IP de quem pergunta; falha = null.
// Serve para o log da subida: o IP de saída do Render pode mudar e o dono precisa dele para pedir o desbloqueio ao HostGator.
async function descobrirIpDeSaida({ buscar = globalThis.fetch, url = 'https://api.ipify.org', limiteMs = 5000 } = {}) {
  if (typeof buscar !== 'function') return null;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), limiteMs);
    try {
      const r = await buscar(url, { signal: ctl.signal });
      if (!r.ok) return null;
      const ip = String(await r.text()).trim();
      return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
    } finally { clearTimeout(t); }
  } catch (_) { return null; }
}

module.exports = { descobrirIpDeSaida, erroDeConexao, esperaDaTentativa, comRepeticao, criarPortao, CODIGOS_DE_CONEXAO, ESPERAS_MS };
