// ==========================================================================
// ELEGANCE — casca comum das páginas: menu lateral único, avatar e menu móvel.
// Também aplica as permissões na tela: menu, "Sem acesso", data-perm e data-valor.
// Quem decide de verdade é o backend; aqui a tela só deixa de mostrar o que não vale.
// ==========================================================================
(function () {
    // Atalho no celular (PWA): pwa.js põe as tags do manifesto, se faltarem, e registra o sw.js (que não guarda dados).
    try { const s = document.createElement("script"); s.src = new URL("pwa.js", (document.currentScript && document.currentScript.src) || location.href).href; document.head.appendChild(s); } catch (e) { /* sem o atalho o sistema funciona igual */ }
    // Alarmes das semanas EM STAND BY até o sistema ir para o HostGator (decisão do dono); nada foi apagado.
    // Para religar: trocar para true e subir o ?v= (do layout.js, tarefas.js e tarefas_admin.js nos .html).
    const ALARMES_ATIVOS = false;
    window.ALARMES_ATIVOS = ALARMES_ATIVOS;   // tarefas.js e tarefas_admin.js: sino, horário, editor e campo alarme
    // Alarmes das semanas (janela com som em qualquer tela): alarmes.js, com a mesma versão ?v= do layout.js.
    if (ALARMES_ATIVOS) try { const base = (document.currentScript && document.currentScript.src) || location.href; const u = new URL("alarmes.js", base); u.search = new URL(base).search; const s = document.createElement("script"); s.src = u.href; document.head.appendChild(s); } catch (e) { /* sem os alarmes o sistema funciona igual */ }
    const LOGIN_URL = 'https://thiagozmb.github.io/APP_SITE/login.html';
    const API = 'https://elegance-server-backend.onrender.com';
    const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const ICONES = {
        inicio: ic('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>'),
        pedidos: ic('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 11h6M9 15h4"/>'),
        novo: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 12v6M9 15h6"/>'),
        clientes: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6 6 0 0 1 3.5 5.5"/>'),
        entregas: ic('<path d="M2 6a1 1 0 0 1 1-1h11v11H2z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>'),
        calendario: ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
        etapas: ic('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11"/><circle cx="5" cy="18" r="1.5"/>'),
        graficos: ic('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
        estoque: ic('<path d="m21 8-9-5-9 5 9 5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>'),
        produtos: ic('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
        financeiro: ic('<rect x="2.5" y="6" width="19" height="13" rx="2.5"/><path d="M2.5 10.5h19M6.5 15h3"/>'),
        sair: ic('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>'),
        menu: ic('<path d="M4 6h16M4 12h16M4 18h16"/>'),
        usuarios: ic('<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/><path d="m16.5 3.5 1.5 1.5 3-3"/>'),
        fornecedores: ic('<path d="M3 21V9l6 4V9l6 4V4h6v17z"/><path d="M7 17h2M12 17h2M17 17h1"/>'),
        tintas: ic('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
        funcionarios: ic('<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M17 8h4M17 12h4"/>'),
        epis: ic('<path d="M4 17a8 8 0 0 1 16 0"/><path d="M10 9.5V5h4v4.5M2 17h20v3H2z"/>'),
        corte: ic('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>'),
        gestao: ic('<path d="M3 20h18"/><rect x="5" y="11" width="3.5" height="9"/><rect x="10.25" y="6" width="3.5" height="14"/><rect x="15.5" y="3" width="3.5" height="17"/>'),
        precos: ic('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
        tarefas: ic('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 9 1.5 1.5L12 8M14 10h3M8 15h9"/>')
    };
    const MENU = [
        // O logo Elegance leva à primeira página liberada; Pedidos e Orçamentos é o destino padrão.
        { secao: 'Pessoal' },
        { href: 'tarefas.html', texto: 'Minha semana', icone: 'tarefas' },   // caderno pessoal: sem permissão (fora de PAGINAS, não vira a primeira página de ninguém)
        { href: 'tarefas_admin.html', texto: 'Semana compartilhada', icone: 'tarefas' },   // o mesmo caderno, compartilhado (tarefas_admin.usar)
        { secao: 'Comercial' },
        { href: 'painel_inicial.html', texto: 'Pedidos e Orçamentos', icone: 'pedidos' },
        { href: 'orcamentos.html', texto: 'Novo orçamento', icone: 'novo', sub: true },
        { href: 'corte.html', texto: 'Corte de perfil', icone: 'corte', sub: true },   // subitem de Pedidos (corte de perfis por pedido e retalhos)
        { href: 'corte_vidros.html', texto: 'Corte de vidros', icone: 'corte', sub: true },   // subitem de Pedidos (corte de vidros por pedido, chapas e retalhos)
        { href: 'calendario.html', texto: 'Calendário de pedidos', icone: 'calendario' },   // previsão de finalização (DATA_PRONTO) em mês; fica logo abaixo de Corte de vidros
        { href: 'etapas_producao.html', texto: 'Etapas de produção', icone: 'etapas' },   // OK de cada setor por pedido (corte, pintura, montagem, finalizado); logo depois do Calendário
        { href: 'clientes.html', texto: 'Clientes', icone: 'clientes' },
        { href: 'entregas.html', texto: 'Entregas', icone: 'entregas' },
        { href: 'minhas_entregas.html', texto: 'Minhas entregas', icone: 'entregas', sub: true },   // subitem de Entregas (tela do motorista)
        { secao: 'Gestão' },
        { href: 'estoque.html', texto: 'Estoque', icone: 'estoque' },
        { href: 'custos.html', texto: 'Custos e preços', icone: 'precos', sub: true },   // subitem do Estoque (o custo vem das compras)
        { href: 'tintas.html', texto: 'Tintas', icone: 'tintas', sub: true },   // subitem do Estoque (cadastro de tintas e insumos de pintura)
        { href: 'baixa_qr.html', texto: 'Baixa por QR', icone: 'estoque', sub: true },   // subitem do Estoque (baixa lendo o QR da etiqueta pelo celular)
        { href: 'etiquetas_qr.html', texto: 'Etiquetas de QR', icone: 'estoque', sub: true },   // subitem do Estoque (impressão das etiquetas com QR)
        { href: 'notas_compra.html', texto: 'Notas de compra (SEFAZ)', icone: 'estoque', sub: true },   // subitem do Estoque (NF-e de compra pelo serviço local do PC)
        { href: 'produtos.html', texto: 'Produtos', icone: 'produtos' },
        { href: 'pesos.html', texto: 'Pesos', icone: 'produtos', sub: true },   // subitem de Produtos (peso por produto, para o peso das portas)
        { href: 'produtos_prontos.html', texto: 'Produtos prontos', icone: 'produtos', sub: true },   // subitem de Produtos (modelos parametrizados com Testar; produtos_prontos.gerir)
        { href: 'ambientes.html', texto: 'Ambientes do 3D', icone: 'produtos', sub: true },   // subitem de Produtos (ambientes importados para a aba 3D do orçamento; ambientes.gerir)
        { href: 'acabamentos.html', texto: 'Acabamentos', icone: 'produtos', sub: true },   // subitem de Produtos (aparência de acabamentos e revestimentos no 3D; acabamentos.gerir)
        { href: 'fornecedores.html', texto: 'Fornecedores', icone: 'fornecedores' },
        { href: 'funcionarios.html', texto: 'Funcionários', icone: 'funcionarios' },
        { href: 'epis.html', texto: 'EPIs', icone: 'epis', sub: true },   // subitem de Funcionários (entrega de EPI, estoque e foto da ficha assinada; epi.ver)
        { href: 'financeiro.html', texto: 'Financeiro', icone: 'financeiro' },
        { href: 'notas_fiscais.html', texto: 'Notas fiscais', icone: 'financeiro', sub: true },   // subitem do Financeiro (notas de entrada e saída, só cabeçalho)
        { href: 'danfe_envio.html', texto: 'Enviar arquivos', icone: 'financeiro', sub: true },   // subitem do Financeiro (envio dos PDFs das notas fiscais e vínculo com o pedido)
        { href: 'gestao.html', texto: 'Central de Gestão', icone: 'gestao', sub: true },   // subitem do Financeiro (metas, caixa e orçamento)
        { href: 'usuarios.html', texto: 'Usuários', icone: 'usuarios' },
        { href: 'portal_admin.html', texto: 'Portal do cliente', icone: 'usuarios', sub: true },   // subitem de Usuários (liberar empresas do portal e convidar)
        { href: 'regras.html', texto: 'Livro de regras', icone: 'usuarios', sub: true }   // subitem de Usuários (regras que o sistema confere ao salvar; só leitura)
    ];
    // ----- Modo atendimento: o cliente acompanha o orçamento na tela, então o vendedor não mostra dados gerais da empresa -----
    // Quem tem 'atendimento.modo' começa cada sessão com o modo ligado e pode desligar/ligar a qualquer momento (botão no topo).
    // É um recurso de tela (privacidade na frente do cliente), não uma barreira de segurança: quem decide o acesso continua sendo o servidor.
    const ATEND_CHAVE = 'atendimento', ATEND_CLIENTE = 'atendimento_cliente';
    const ATEND_BLOQUEADAS = ['inicio.html', 'graficos_pedidos.html', 'financeiro.html', 'custos.html', 'gestao.html', 'tarefas.html', 'tarefas_admin.html'];
    const ss = { ler: k => { try { return sessionStorage.getItem(k); } catch { return null; } },
        gravar: (k, v) => { try { if (v === null || v === '') sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* sem armazenamento: vale só nesta página */ } } };
    const atendTem = acesso => (acesso?.permissoes || []).includes('atendimento.modo');
    const atendAtivoPara = acesso => atendTem(acesso) && ss.ler(ATEND_CHAVE) !== '0';
    // as agendas só ficam escondidas de quem não é administrativo (decisão do dono, 2026-11-26)
    const ATEND_LIVRES_ADMIN = ['tarefas.html', 'tarefas_admin.html'];
    const atendBloqueia = (arquivo, acesso) => {
        const a = String(arquivo || '').toLowerCase();
        return ATEND_BLOQUEADAS.includes(a) && !(ATEND_LIVRES_ADMIN.includes(a) && (acesso?.permissoes || []).includes('administrativo.ver'));
    };
    window.Atendimento = {
        disponivel: () => atendTem(auth()?.acesso),
        ativo: () => atendAtivoPara(auth()?.acesso),
        cliente: () => ss.ler(ATEND_CLIENTE) || '',
        definirCliente: nome => ss.gravar(ATEND_CLIENTE, String(nome || '').trim()),
        get paginasBloqueadas() { return ATEND_BLOQUEADAS.filter(p => atendBloqueia(p, auth()?.acesso)); },   // as deste usuário
        alternar: () => { ss.gravar(ATEND_CHAVE, atendAtivoPara(auth()?.acesso) ? '0' : '1'); window.dispatchEvent?.(new CustomEvent('atendimento-mudou')); }
    };
    // página → permissões exigidas (todas; um item { algum: [...] } é atendido por qualquer uma da lista). A ordem define a página padrão após o login.
    // Página nova: acrescentar aqui e no MENU.
    const PAGINAS = {
        'painel_inicial.html': ['pedidos.ver'],
        'inicio.html': ['paineis.ver'],
        'graficos_pedidos.html': ['pedidos.ver', 'administrativo.ver'],
        'clientes.html': ['clientes.ver'],
        'cliente_analise.html': ['clientes.ver', 'valores.ver', 'administrativo.ver'],
        'entregas.html': ['entregas.ver'],
        'calendario.html': ['pedidos.ver'],
        'calendario_dia.html': ['pedidos.ver'],
        'estoque.html': ['estoque.ver'],
        'movimentacao_estoque.html': ['estoque.ver', { algum: ['estoque.movimentar', 'estoque.desfazer', 'estoque.ajustar'] }],
        'baixa_qr.html': ['estoque.ver', 'estoque.movimentar'],
        'etiquetas_qr.html': ['estoque.ver', 'estoque.editar'],
        'pedidos_compra.html': ['estoque.ver', 'compras.ver'],
        'produtos.html': ['produtos.ver'],
        'fornecedores.html': ['fornecedores.ver'],
        'notas_fiscais.html': ['notas.ver'],
        'danfe_envio.html': [{ algum: ['danfe.enviar', 'danfe.vincular', 'checklist.enviar'] }],
        'tintas.html': ['tintas.ver'],
        'notas_compra.html': ['compras_nfe.ver'],
        'pesos.html': ['pesos.ver'],
        'produtos_prontos.html': ['produtos_prontos.gerir'],
        'ambientes.html': ['ambientes.gerir'],
        'acabamentos.html': ['acabamentos.gerir'],
        'funcionarios.html': ['funcionarios.ver'],
        'epis.html': ['epi.ver'],
        'orcamentos.html': ['orcamentos.criar', 'valores.ver'],
        'custos.html': ['precos.ver', 'valores.ver'],
        'financeiro.html': ['financeiro.ver', 'valores.ver'],
        'gestao.html': ['gestao.ver', 'valores.ver'],
        'corte.html': ['corte.ver'],
        'corte_vidros.html': ['corte.ver'],
        'usuarios.html': ['admin.usuarios'],
        'portal_admin.html': ['portal.gerir'],
        'regras.html': ['administrativo.ver'],
        'tarefas_admin.html': ['tarefas_admin.usar'],   // nunca é a primeira página (ver primeiraPaginaDe)
        'etapas_producao.html': ['etapas.ver'],   // antes de minhas_entregas: quem só tem as etapas (chão de fábrica) cai aqui depois do login
        'minhas_entregas.html': [{ algum: ['entregas.baixar', 'administrativo.ver'] }]   // por último: quem tem só entregas.baixar (motorista) cai aqui; os demais mantêm a primeira página de sempre; o administrativo (+ entregas.ver, o servidor confere) vê todas as entregas e dá a baixa
    };
    window.ACESSO_PAGINAS = PAGINAS;

    function auth() {
        try { return JSON.parse(localStorage.getItem('auth') || 'null'); } catch { return null; }
    }
    // Lista leve de clientes compartilhada pelas páginas e abas deste navegador (localStorage, ligada ao login atual).
    // Só nomes e códigos ficam no cache. Depois do TTL ela ainda aparece na hora e é renovada em segundo plano;
    // passada a idade máxima, a tela espera a lista nova.
    const CLIENTES_CACHE = 'clientes-lista-v2', CLIENTES_CACHE_TTL = 10 * 60 * 1000, CLIENTES_CACHE_MAX = 12 * 60 * 60 * 1000;
    try { sessionStorage.removeItem('clientes-lista-v1'); } catch { /* sem armazenamento */ }
    let clientesMemoria = null, clientesCarregando = null, clientesVersao = 0;
    const chaveDaSessao = () => {
        const a = auth(), acesso = a?.acesso || {};
        const escopo = JSON.stringify([...(acesso.estados || [])].sort()) + '|' + JSON.stringify([...(acesso.permissoes || [])].sort());
        const texto = String(a?.token || '') + '|' + escopo;
        let h = 2166136261;
        for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619); }
        return (h >>> 0).toString(36);
    };
    function lerClientesCache() {
        const sessao = chaveDaSessao();
        if (!sessao) return null;
        try {
            const salvo = JSON.parse(localStorage.getItem(CLIENTES_CACHE) || 'null');
            if (!salvo || salvo.sessao !== sessao || !Array.isArray(salvo.lista) || Date.now() - salvo.atualizado > CLIENTES_CACHE_MAX) {
                localStorage.removeItem(CLIENTES_CACHE); return null;
            }
            clientesMemoria = salvo;
            return salvo;
        } catch { return null; }
    }
    function gravarClientesCache(lista) {
        const salvo = { sessao: chaveDaSessao(), atualizado: Date.now(), lista: (Array.isArray(lista) ? lista : []).map(c => ({
            codigo: c.codigo, razaoSocial: c.razaoSocial, fantasia: c.fantasia || '', estado: c.estado || ''
        })) };
        clientesMemoria = salvo;
        try { localStorage.setItem(CLIENTES_CACHE, JSON.stringify(salvo)); } catch { /* indisponibilidade de armazenamento não bloqueia a tela */ }
        return salvo.lista;
    }
    async function carregarListaClientes() {
        const a = auth();
        if (!a?.token) return [];
        if (clientesCarregando?.versao === clientesVersao) return clientesCarregando.promessa;
        const sessao = chaveDaSessao();
        const versao = clientesVersao;
        const promessa = fetch(API + '/clientes/lista', { headers: { Authorization: 'Bearer ' + a.token } })
            .then(async r => {
                if (!r.ok) throw new Error(`Erro ao carregar a lista de clientes (${r.status}).`);
                const lista = await r.json();
                if (chaveDaSessao() !== sessao || clientesVersao !== versao) return [];
                return gravarClientesCache(lista);
            }).finally(() => { if (clientesCarregando?.versao === versao) clientesCarregando = null; });
        clientesCarregando = { versao, promessa };
        return promessa;
    }
    // Cache genérico de respostas de catálogo, ligado ao login atual (mesma chave da lista de clientes).
    // obter(nome, buscar, ttl): devolve o guardado na hora (e renova em segundo plano se passou do ttl) ou espera a busca.
    const CS_PREFIXO = 'cs:', CS_MAX = 12 * 60 * 60 * 1000, csEmVoo = {};
    function csLer(nome) {
        try {
            const v = JSON.parse(localStorage.getItem(CS_PREFIXO + nome) || 'null');
            if (!v || v.sessao !== chaveDaSessao() || Date.now() - v.atualizado > CS_MAX) { localStorage.removeItem(CS_PREFIXO + nome); return null; }
            return v;
        } catch { return null; }
    }
    function csBuscar(nome, buscar) {
        const sessao = chaveDaSessao();
        if (csEmVoo[nome]) return csEmVoo[nome];
        const p = Promise.resolve().then(buscar).then(dados => {
            if (chaveDaSessao() === sessao) { try { localStorage.setItem(CS_PREFIXO + nome, JSON.stringify({ sessao, atualizado: Date.now(), dados })); } catch { /* sem armazenamento */ } }
            return dados;
        }).finally(() => { delete csEmVoo[nome]; });
        csEmVoo[nome] = p;
        return p;
    }
    window.CacheSessao = {
        async obter(nome, buscar, ttl) {
            const v = csLer(nome);
            if (v) { if (Date.now() - v.atualizado > (ttl || 10 * 60 * 1000)) csBuscar(nome, buscar).catch(() => {}); return v.dados; }
            return csBuscar(nome, buscar);
        },
        limpar() {
            try { Object.keys(localStorage).filter(k => k.startsWith(CS_PREFIXO)).forEach(k => localStorage.removeItem(k)); } catch { /* segue */ }
        }
    };
    window.ClientesSessao = {
        async obter() {
            const salvo = clientesMemoria || lerClientesCache();
            if (salvo) {
                if (Date.now() - salvo.atualizado > CLIENTES_CACHE_TTL) carregarListaClientes().catch(() => {});
                return salvo.lista;
            }
            return carregarListaClientes();
        },
        atualizar: gravarClientesCache,
        invalidar() {
            clientesVersao++;
            clientesMemoria = null;
            clientesCarregando = null;
            try { localStorage.removeItem(CLIENTES_CACHE); } catch { /* sem armazenamento: o próximo acesso carrega do servidor */ }
            carregarListaClientes().catch(() => {});
        },
        limpar() {
            clientesVersao++; clientesMemoria = null; clientesCarregando = null;
            try { localStorage.removeItem(CLIENTES_CACHE); } catch { /* segue a saída */ }
            window.CacheSessao?.limpar();
        }
    };
    // Entrar sem sessão remove qualquer lista deixada por uma sessão anterior nesta aba.
    if (!auth()?.token) window.ClientesSessao.limpar();
    function aquecerListaClientes() {
        const permissoes = auth()?.acesso?.permissoes || [];
        if (!auth()?.token || !['clientes.ver', 'pedidos.ver', 'orcamentos.criar', 'paineis.ver'].some(p => permissoes.includes(p))) return;
        const iniciar = () => { const salvo = clientesMemoria || lerClientesCache(); if (!salvo || Date.now() - salvo.atualizado > CLIENTES_CACHE_TTL) carregarListaClientes().catch(() => {}); };
        if (window.requestIdleCallback) window.requestIdleCallback(iniciar, { timeout: 4000 });
        else setTimeout(iniciar, 1200);
    }
    if (document.readyState === 'complete') aquecerListaClientes();
    else window.addEventListener('load', aquecerListaClientes, { once: true });
    // Logout real: revoga a sessão no servidor (sem esperar a resposta; falha não impede a saída).
    function encerrarSessao() {
        try {
            const token = auth()?.token;
            if (!token) return;
            fetch(API + '/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, keepalive: true }).catch(() => {});
        } catch { /* sem rede ou sem fetch: a saída segue */ }
    }
    // Perfis com limite de inatividade (acesso.inatividadeMin, definido por perfil em Usuários > Perfis): sem uso do mouse, teclado ou
    // toque por esse tempo, a sessão é encerrada e volta ao login. A última atividade fica no localStorage para valer entre abas.
    // Perfis com horário/bloqueio (acesso.restrito) conferem o servidor a cada minuto para sair na hora em que o acesso fecha.
    let vigia = null;
    function armarVigia() {
        const ac = auth()?.acesso || {};
        const min = Number(ac.inatividadeMin) || 0, restrito = !!ac.restrito;
        const chave = min + '|' + restrito;
        if (vigia && vigia.chave === chave) return;
        if (vigia) { vigia.parar(); vigia = null; }
        if (!min && !restrito) return;
        const CH = 'atividade-ts';
        const marcar = () => { try { localStorage.setItem(CH, String(Date.now())); } catch { /* sem armazenamento: só esta aba conta */ } };
        let local = Date.now(), ultimoMarcado = 0;
        const ativ = () => { local = Date.now(); if (local - ultimoMarcado > 2000) { ultimoMarcado = local; marcar(); } };
        const eventos = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'];
        if (min) eventos.forEach(e => window.addEventListener(e, ativ, { passive: true, capture: true }));
        const sair = () => { encerrarSessao(); try { localStorage.removeItem('auth'); } catch { /* segue */ } location.href = LOGIN_URL; };
        const tique = setInterval(() => {
            if (!min) return;
            let outra = 0; try { outra = Number(localStorage.getItem(CH)) || 0; } catch { /* ignora */ }
            if (Date.now() - Math.max(local, outra) >= min * 60000) sair();
        }, 5000);
        const conferir = restrito ? setInterval(async () => {
            const a = auth(); if (!a?.token) return;
            try { const r = await fetch(API + '/auth/verify', { headers: { Authorization: 'Bearer ' + a.token } }); if (r.status === 401) { try { localStorage.removeItem('auth'); } catch { /* segue */ } location.href = LOGIN_URL; } } catch { /* sem rede: tenta no próximo minuto */ }
        }, 60000) : null;
        vigia = { chave, parar: () => { clearInterval(tique); if (conferir) clearInterval(conferir); eventos.forEach(e => window.removeEventListener(e, ativ, { capture: true })); } };
        marcar();
    }
    const arquivoAtual = () => (location.pathname.split('/').pop() || 'inicio.html').toLowerCase();
    // pode('a') ou pode('a b'): todos os códigos exigidos
    const pode = codigos => {
        const tem = auth()?.acesso?.permissoes || [];
        return String(codigos || '').split(/\s+/).filter(Boolean).every(c => tem.includes(c));
    };
    const atendeItem = (item, tem) => typeof item === 'string' ? tem.includes(item) : (item?.algum || []).some(c => tem.includes(c));
    // primeira página do mapa que o acesso abre (graficos_pedidos só redireciona; a semana compartilhada não é destino de login); null = nenhuma
    // Estoquista: só estoque.ver + estoque.movimentar (e nenhuma outra) entra direto na leitura de QR; qualquer permissão a mais mantém a primeira página de sempre
    const PERMISSOES_BAIXA_QR = ['estoque.ver', 'estoque.movimentar'];
    const somenteBaixa = acesso => {
        const tem = acesso?.permissoes || [];
        return tem.length === PERMISSOES_BAIXA_QR.length && PERMISSOES_BAIXA_QR.every(c => tem.includes(c));
    };
    const primeiraPaginaDe = acesso => somenteBaixa(acesso) && !(atendAtivoPara(acesso) && atendBloqueia('baixa_qr.html', acesso)) ? 'baixa_qr.html' : Object.keys(PAGINAS).find(p => p !== 'graficos_pedidos.html' && p !== 'tarefas_admin.html'
        && !(atendAtivoPara(acesso) && atendBloqueia(p, acesso))
        && PAGINAS[p].every(item => atendeItem(item, acesso?.permissoes || []))) || null;
    // Destino da logo do menu: o Início, se este acesso pode vê-lo (permissão da página e modo atendimento); senão a primeira página de sempre
    const INICIO = 'inicio.html';
    const paginaDaMarcaDe = acesso => PAGINAS[INICIO].every(item => atendeItem(item, acesso?.permissoes || [])) && !(atendAtivoPara(acesso) && atendBloqueia(INICIO, acesso)) ? INICIO : primeiraPaginaDe(acesso);
    const podePagina = arquivo => {
        const exige = PAGINAS[String(arquivo || '').toLowerCase()];
        if (atendAtivoPara(auth()?.acesso) && atendBloqueia(arquivo, auth()?.acesso)) return false;
        return !exige || exige.every(item => atendeItem(item, auth()?.acesso?.permissoes || []));
    };
    // Permissões do usuário para a tela se montar (quem decide de verdade é o backend)
    window.Acesso = {
        atual: () => auth()?.acesso || null,
        pode,
        podePagina,
        primeiraPagina: () => primeiraPaginaDe(auth()?.acesso),
        primeiraPaginaDe,
        paginaDaMarca: () => paginaDaMarcaDe(auth()?.acesso),
        paginaDaMarcaDe,
        paginaLiberada: () => podePagina(arquivoAtual()),
        aplicar
    };

    // ----- elementos: data-perm="a b", data-valor, data-sem-valor e links para páginas proibidas -----
    const OCULTO = 'acesso-oculto';
    function aplicar(raiz = document) {
        if (!raiz.querySelectorAll) return;
        const SEL = '[data-perm], [data-valor], [data-sem-valor], a[href]';
        const els = [...raiz.querySelectorAll(SEL)];
        if (raiz.matches?.(SEL)) els.push(raiz);
        const verValores = pode('valores.ver');
        for (const el of els) {
            if (el.closest('nav.sidebar')) continue; // o menu se desenha sozinho
            let ok = true;
            if (el.hasAttribute('data-perm')) ok = pode(el.getAttribute('data-perm'));
            if (ok && el.hasAttribute('data-perm-algum')) ok = String(el.getAttribute('data-perm-algum')).split(/\s+/).filter(Boolean).some(c => pode(c)); // basta UMA das permissões
            if (ok && el.hasAttribute('data-valor')) ok = verValores;
            if (ok && el.hasAttribute('data-sem-valor')) ok = !verValores; // texto alternativo para quem não vê valores
            if (ok && el.tagName === 'A') {
                const alvo = (el.getAttribute('href') || '').split(/[?#]/)[0].split('/').pop().toLowerCase();
                if (PAGINAS[alvo]) ok = podePagina(alvo);
            }
            el.classList.toggle(OCULTO, !ok);
        }
    }
    function observar() {
        const css = document.createElement('style');
        css.textContent = `.${OCULTO} { display: none !important; }
            body.modo-atendimento .so-geral { display: none !important; }
            .btn-atendimento { margin-left: auto; margin-right: 14px; display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--border-strong, #3a424e); background: var(--surface-2, #1f242c); color: var(--danger-color, #ef6f7b); font-weight: 700; font-size: 13px; cursor: pointer; white-space: nowrap; }
            .btn-atendimento svg { width: 18px; height: 18px; }
            .btn-atendimento.ligado { color: var(--success-color, #54c18b); }
            .btn-atendimento.flutuante { position: fixed; right: 16px; bottom: 16px; z-index: 60; margin: 0; box-shadow: 0 2px 10px rgba(0,0,0,.5); border-color: var(--border-strong, #3a424e); }
            @media (max-width: 768px) { .btn-atendimento span { display: none; } .btn-atendimento { margin-right: 8px; } }
            #sem-acesso-pagina { text-align: center; padding: 80px 20px; color: var(--text-light, #666); }
            #sem-acesso-pagina h2 { color: var(--text-dark, #222); margin-bottom: 8px; }
            #sem-acesso-pagina a { display: inline-block; margin-top: 18px; color: var(--primary-color, #e8895a); font-weight: 700; }`;
        document.head.appendChild(css);
        aplicar();
        new MutationObserver(lista => {
            for (const m of lista) for (const n of m.addedNodes) if (n.nodeType === 1) aplicar(n);
        }).observe(document.body, { childList: true, subtree: true });
    }

    // ----- página sem permissão: esconde o conteúdo e oferece a primeira página permitida -----
    function semAcesso() {
        const main = document.querySelector('main');
        if (!main || document.getElementById('sem-acesso-pagina')) return;
        [...main.children].forEach(el => el.classList.add(OCULTO));
        const destino = window.Acesso.primeiraPagina();
        const bloco = document.createElement('section');
        bloco.id = 'sem-acesso-pagina';
        const pelaModo = atendAtivoPara(auth()?.acesso) && atendBloqueia(arquivoAtual(), auth()?.acesso);
        bloco.innerHTML = (pelaModo ? '<h2>Modo atendimento ligado</h2><p>Esta tela mostra dados gerais da empresa e fica escondida enquanto há cliente acompanhando.</p><button type="button" class="btn btn-primary" id="atend-desligar">Desligar modo atendimento</button><br>' : '<h2>Sem acesso</h2><p>Seu usuário não tem permissão para esta página.</p>') +
            (destino ? `<a href="${destino}">Ir para o início</a>` : '<a href="login.html" class="sair">Sair</a>');
        bloco.querySelector('#atend-desligar')?.addEventListener('click', () => { window.Atendimento.alternar(); location.reload(); });
        bloco.querySelector('.sair')?.addEventListener('click', () => { encerrarSessao(); localStorage.removeItem('auth'); });
        main.appendChild(bloco);
    }
    const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function montar() {
        const container = document.querySelector('.container');
        if (!container) return;
        const nav = container.querySelector(':scope > nav, :scope > .sidebar');
        const header = container.querySelector(':scope > header');
        const a = auth();
        const PAGINA_PAI = { 'cliente_analise.html': 'clientes.html', 'graficos_pedidos.html': 'painel_inicial.html', 'movimentacao_estoque.html': 'estoque.html', 'pedidos_compra.html': 'estoque.html', 'calendario_dia.html': 'calendario.html' };   // subpáginas acendem o item do menu de origem
        const arquivo = arquivoAtual();
        const atual = PAGINA_PAI[arquivo] || arquivo;
        observar();
        document.body.classList.toggle('modo-atendimento', window.Atendimento.ativo());
        if (!podePagina(arquivo)) semAcesso();

        // ----- menu lateral -----
        if (nav) {
            nav.removeAttribute('style');
            nav.classList.add('sidebar');
            desenharMenu(nav, atual);
            const fundo = document.createElement('div');
            fundo.className = 'sb-fundo';
            fundo.addEventListener('click', () => document.body.classList.remove('menu-aberto'));
            container.appendChild(fundo);
            armarVigia();
            atualizarAcesso(nav, atual);
        }
        montarTopo(container, header, a);
        montarBotaoAtendimento(container, header);
    }

    function montarBotaoAtendimento(container, header) {
        if (!window.Atendimento.disponivel() || document.getElementById('btn-atendimento')) return;
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'btn-atendimento';
        const ligado = window.Atendimento.ativo();
        b.className = 'btn-atendimento' + (ligado ? ' ligado' : '');
        b.setAttribute('aria-pressed', String(ligado));
        b.title = ligado ? 'Há cliente acompanhando: dados gerais da empresa estão escondidos. Clique para desligar.' : 'Sem cliente acompanhando. Clique para esconder os dados gerais da empresa.';
        b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ligado ? '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>' : '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>') + '</svg><span>Modo atendimento: ' + (ligado ? 'ligado' : 'desligado') + '</span>';
        b.addEventListener('click', () => {
            window.Atendimento.alternar();
            // ligando numa tela que o modo esconde, vai para a primeira tela permitida
            if (window.Atendimento.ativo() && !podePagina(arquivoAtual())) location.href = window.Acesso.primeiraPagina() || 'login.html';
            else location.reload();
        });
        const perfil = header && header.querySelector('.user-profile');
        if (perfil) perfil.before(b); else { b.classList.add('flutuante'); document.body.appendChild(b); }
    }

    function desenharMenu(nav, atual) {
            // seção aparece só se tiver ao menos uma página liberada até a próxima seção
            const visivel = MENU.map(m => m.href ? podePagina(m.href) : null);
            MENU.forEach((m, i) => {
                if (!m.secao) return;
                const fim = MENU.findIndex((x, j) => j > i && x.secao);
                visivel[i] = visivel.slice(i + 1, fim < 0 ? MENU.length : fim).some(Boolean);
            });
            // linha divisória (classe "grupo") antes de cada item de 1º nível que vem depois de outro da mesma seção visível
            let temTopoNaSecao = false;
            // linha acima do título de seção: só se já houve seção antes e a seção imediatamente anterior ficou visível
            let secoesVistas = 0, secaoAnteriorVisivel = false;
            nav.innerHTML =
                `<a class="sb-marca" href="${window.Acesso.paginaDaMarca() || 'inicio.html'}" aria-label="${window.Acesso.paginaDaMarca() === 'inicio.html' ? 'Ir para o Início' : 'Ir para a tela principal'}"><img class="sb-logo" src="imagens/icone_elegance.png" alt="Elegance"><span><b>Elegance</b><small>Sistema de gestão</small></span></a>` +
                MENU.map((m, i) => {
                    const oculto = visivel[i] ? '' : ' hidden';
                    if (m.secao) {
                        temTopoNaSecao = false;
                        const linha = secoesVistas > 0 && secaoAnteriorVisivel ? ' grupo' : '';
                        secoesVistas++; secaoAnteriorVisivel = visivel[i];
                        return `<div class="sb-secao${linha}"${oculto}>${m.secao}</div>`;
                    }
                    const grupo = !m.sub && visivel[i] && temTopoNaSecao ? ' grupo' : '';
                    if (!m.sub && visivel[i]) temTopoNaSecao = true;
                    const ativo = m.href === atual ? ' active' : '';
                    return `<a class="menu-item${m.sub ? ' sub' : ''}${grupo}${ativo}" href="${m.href}"${oculto}${ativo ? ' aria-current="page"' : ''}>${ICONES[m.icone]}<span>${m.texto}</span></a>`;
                }).join('') +
                `<div class="sb-rodape"><button type="button" class="sb-sair">${ICONES.sair}<span>Sair</span></button></div>`;
            nav.querySelector('.sb-sair').addEventListener('click', () => {
                encerrarSessao();
                localStorage.removeItem('auth');
                location.href = LOGIN_URL;
            });
    }

    // Atualiza perfil/permissões/estados pelo /auth/verify (sessões antigas e mudanças feitas pelo administrador)
    async function atualizarAcesso(nav, atual) {
        const a = auth();
        if (!a?.token) return;
        try {
            const r = await fetch(API + '/auth/verify', { headers: { Authorization: 'Bearer ' + a.token } });
            if (r.status === 401) { localStorage.removeItem('auth'); location.href = LOGIN_URL; return; }
            if (!r.ok) return;
            const d = await r.json();
            const novo = auth();
            if (!novo || !d.acesso || novo.token !== a.token) return;
            const chave = x => JSON.stringify([[...(x?.permissoes || [])].sort(), [...(x?.estados || [])].sort()]);
            const mudou = chave(novo.acesso) !== chave(d.acesso);
            novo.acesso = d.acesso;
            localStorage.setItem('auth', JSON.stringify(novo));
            armarVigia();
            // a página já se montou com o acesso antigo: recarrega uma vez para refletir o novo
            if (mudou) { location.reload(); return; }
            desenharMenu(nav, atual);
            document.dispatchEvent(new CustomEvent('acesso-atualizado', { detail: d.acesso }));
        } catch { /* sem rede: mantém o que já tem */ }
    }

    function montarTopo(container, header, a) {

        // ----- topo: botão do menu móvel + avatar -----
        if (header) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-menu-mobile';
            btn.setAttribute('aria-label', 'Abrir menu');
            btn.innerHTML = ICONES.menu;
            btn.addEventListener('click', () => document.body.classList.toggle('menu-aberto'));
            header.prepend(btn);
            const perfil = header.querySelector('.user-profile');
            if (perfil && !perfil.querySelector('.user-avatar')) {
                const av = document.createElement('div');
                av.className = 'user-avatar';
                av.textContent = (a?.user?.nome || 'E').charAt(0).toUpperCase();
                perfil.prepend(av);
            }
            if (perfil && !perfil.querySelector('.user-cargo') && a?.user?.cargo) {
                const nome = perfil.querySelector('#user-name');
                if (nome) {
                    const info = document.createElement('div');
                    info.className = 'user-info';
                    nome.replaceWith(info);
                    info.appendChild(nome);
                    info.insertAdjacentHTML('beforeend', `<span class="user-cargo">${esc(a.user.cargo)}</span>`);
                }
            }
        }
        document.addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('menu-aberto'); });

        // texto cortado com "…" nas listas: mostra o conteúdo inteiro ao passar o mouse
        document.addEventListener('mouseover', e => {
            const el = e.target.closest('.nome-mov .nm, tbody td, .obs-linha, .prod-forn, .prod-nome, .lista .meio b, .ranking .nome');
            if (!el || el.hasAttribute('title')) return;
            if (el.scrollWidth > el.clientWidth + 1) el.title = el.textContent.replace(/\s+/g, ' ').trim();
        });
    }

    // Abre um PDF do backend sem token na URL: baixa com o cabeçalho Authorization e mostra numa aba nova.
    // A aba é aberta já no clique (depois de um await o navegador bloquearia o pop-up).
    // ----- gravar o PDF em "C:\Programa Elegance\<pasta>\<nº>_<cliente>.PDF", como o VB -----
    // O navegador não escreve em qualquer lugar do disco: a pasta "Programa Elegance" é escolhida UMA vez (Chrome/Edge), o
    // navegador guarda a escolha e, depois, cada PDF aberto é gravado direto na subpasta certa (Pedidos(PDF), Orçamentos(PDF), Produção).
    const PastaPdf = (() => {
        const abrirDb = () => new Promise((ok, falha) => {
            const r = indexedDB.open('elegance_pdf', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('pastas');
            r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error);
        });
        const ler = async () => { const db = await abrirDb(); return new Promise((ok, falha) => { const q = db.transaction('pastas').objectStore('pastas').get('raiz'); q.onsuccess = () => ok(q.result || null); q.onerror = () => falha(q.error); }); };
        const guardar = async h => { const db = await abrirDb(); return new Promise((ok, falha) => { const t = db.transaction('pastas', 'readwrite'); t.objectStore('pastas').put(h, 'raiz'); t.oncomplete = ok; t.onerror = () => falha(t.error); }); };
        const suportado = () => typeof window.showDirectoryPicker === 'function' && typeof indexedDB !== 'undefined';
        // pasta já escolhida com permissão de gravação (pede a permissão ao usuário se o navegador a esqueceu; precisa de um clique recente)
        async function pronta() {
            if (!suportado()) return null;
            const h = await ler();
            if (!h) return null;
            const opc = { mode: 'readwrite' };
            if ((await h.queryPermission(opc)) === 'granted') return h;
            return (await h.requestPermission(opc)) === 'granted' ? h : null;
        }
        async function escolher() {
            const h = await window.showDirectoryPicker({ id: 'programa-elegance', mode: 'readwrite' });
            await guardar(h);
            return h;
        }
        async function salvar(raiz, pasta, nome, blob) {
            const dir = await raiz.getDirectoryHandle(pasta, { create: true });
            const arq = await dir.getFileHandle(nome, { create: true });
            const w = await arq.createWritable();
            await w.write(blob); await w.close();
            return `${raiz.name}\\${pasta}\\${nome}`;
        }
        return { suportado, pronta, escolher, salvar };
    })();

    // Serviço local do PC (local/salvador_pdf.js): grava direto em C:\Programa Elegance\<pasta>, criando a pasta, sem perguntar.
    // Se não estiver rodando, tudo cai na escolha de pasta do navegador (PastaPdf).
    const SalvadorLocal = (() => {
        const BASE = 'http://127.0.0.1:3917';
        async function disponivel() {
            try {
                const r = await fetch(BASE + '/ping', { signal: AbortSignal.timeout(800) });
                return r.ok;
            } catch { return false; }
        }
        async function salvar(pasta, nome, blob) {
            const r = await fetch(`${BASE}/pdf?pasta=${encodeURIComponent(pasta)}&nome=${encodeURIComponent(nome)}`, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: blob });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
            return j.caminho;
        }
        return { disponivel, salvar };
    })();

    // aviso discreto no canto da tela (some sozinho, ou fica até o clique quando traz botão)
    function avisoCanto(texto, { botao, aoClicar, tipo } = {}) {
        let el = document.getElementById('aviso-pdf');
        if (!el) {
            el = document.createElement('div'); el.id = 'aviso-pdf';
            el.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:10000;max-width:360px;padding:12px 14px;border-radius:12px;font:13px/1.45 sans-serif;color:var(--text-dark);box-shadow:var(--shadow-heavy);display:flex;gap:10px;align-items:center';
            document.body.appendChild(el);
        }
        el.style.background = tipo === 'erro' ? 'var(--danger-solid)' : 'var(--surface-3)';
        el.textContent = '';
        const t = document.createElement('span'); t.textContent = texto; el.appendChild(t);
        const fechar = () => { el.remove(); };
        if (botao) {
            const b = document.createElement('button'); b.type = 'button'; b.textContent = botao;
            b.style.cssText = 'flex:none;padding:6px 10px;border:none;border-radius:8px;background:var(--primary-color);color:var(--on-primary);font-weight:700;cursor:pointer';
            b.addEventListener('click', async () => { try { await aoClicar(); } finally { fechar(); } });
            el.appendChild(b);
        } else setTimeout(fechar, 7000);
    }

    window.abrirPdfAutenticado = async function (url) {
        const aba = window.open('', '_blank');
        const aviso = t => { if (aba) aba.document.body.innerHTML = `<p style="font:15px sans-serif;padding:24px;color:#444">${esc(t)}</p>`; };
        aviso('Gerando PDF…');
        // a permissão de gravar na pasta só pode ser pedida enquanto o clique é recente: antes de esperar o servidor
        const local = await SalvadorLocal.disponivel();
        let raiz = null;
        if (!local) { try { raiz = await PastaPdf.pronta(); } catch { raiz = null; } }
        try {
            const r = await fetch(url, { headers: { Authorization: 'Bearer ' + (auth()?.token || '') } });
            if (r.status === 401) {
                if (aba) aba.close();
                localStorage.removeItem('auth');
                location.href = LOGIN_URL;
                return;
            }
            if (!r.ok) {
                // a rota de vidros explica o 404 ("Este pedido não tem vidros."); as demais caem nos textos padrão
                let msg = ''; try { msg = (await r.json()).error || ''; } catch { /* sem corpo JSON */ }
                throw new Error(r.status === 404 && /vidros/i.test(msg) ? msg : r.status === 404 ? 'Pedido não encontrado.' : r.status === 403 ? 'Acesso restrito.' : `Erro ${r.status} no servidor.`);
            }
            const pdf = await r.blob();
            const link = URL.createObjectURL(pdf);
            if (aba) aba.location.href = link; else location.href = link;
            setTimeout(() => URL.revokeObjectURL(link), 120000);
            // nome e pasta vêm do servidor (mesma regra do VB)
            const nome = decodeURIComponent(r.headers.get('X-Pdf-Nome') || ''), pasta = decodeURIComponent(r.headers.get('X-Pdf-Pasta') || '');
            if (nome && pasta && local) {
                try { avisoCanto('PDF salvo em ' + await SalvadorLocal.salvar(pasta, nome, pdf)); }
                catch (e) { avisoCanto('O PDF abriu, mas não foi possível salvá-lo na pasta: ' + e.message, { tipo: 'erro' }); }
            } else if (nome && pasta && PastaPdf.suportado()) {
                if (raiz) {
                    try { avisoCanto('PDF salvo em ' + await PastaPdf.salvar(raiz, pasta, nome, pdf)); }
                    catch (e) { avisoCanto('O PDF abriu, mas não foi possível salvá-lo na pasta: ' + e.message, { tipo: 'erro' }); }
                } else {
                    avisoCanto(`Quer salvar os PDFs em "Programa Elegance\\${pasta}"? Escolha a pasta C:\\Programa Elegance (uma vez só).`, {
                        botao: 'Escolher pasta',
                        aoClicar: async () => {
                            try { const h = await PastaPdf.escolher(); avisoCanto('PDF salvo em ' + await PastaPdf.salvar(h, pasta, nome, pdf)); }
                            catch (e) { if (e.name !== 'AbortError') avisoCanto('Não foi possível salvar: ' + e.message, { tipo: 'erro' }); }
                        }
                    });
                }
            }
        } catch (e) {
            if (aba) aviso('Não foi possível gerar o PDF: ' + e.message); else alert('Não foi possível gerar o PDF: ' + e.message);
        }
    };

    // ----- indicação de processamento: vale para qualquer página e qualquer botão, sem mexer nas páginas -----
    // Toda chamada ao servidor (fetch) é contada. Com espera > 0,3 s aparece o ícone animado no centro da tela; o elemento clicado
    // logo antes do pedido fica "ocupado" (indicador girando, desabilitado) até a resposta; espera > 5 s mostra
    // o aviso de servidor iniciando (o Render "dorme" e pode levar até 1 minuto para acordar).
    function iniciarIndicadores() {
        const ATRASO_BARRA = 300, ATRASO_AVISO = 5000, JANELA_CLIQUE = 400;
        const css = document.createElement('style');
        css.textContent = `
            #carregando-global { position: fixed; inset: 0; z-index: 9999; pointer-events: none; display: none; }
            #carregando-global.ativo { display: block; animation: carregando-entrada .18s ease-out; }
            /* uma PORTA DE CORRER em miniatura (a cara da fábrica): duas folhas de vidro deslizam no trilho, um brilho passa pelo vidro,
               a sombra no chão acompanha e o "Carregando" ganha pontinhos. Cartão no centro da tela, sem bloquear cliques. */
            #carregando-global .cg-porta { position: absolute; top: 50%; left: 50%; width: 84px; height: 62px; margin: -46px 0 0 -42px; }
            #carregando-global .cg-trilho { position: absolute; top: 0; left: -4px; right: -4px; height: 6px; border-radius: 3px; background: linear-gradient(180deg, #667180, #3a424e); }
            #carregando-global .cg-folha { position: absolute; top: 8px; width: 42px; height: 52px; box-sizing: border-box; border: 3px solid #6b7685; border-radius: 3px;
                background: linear-gradient(115deg, rgba(255,255,255,0) 38%, rgba(255,255,255,.28) 50%, rgba(255,255,255,0) 62%) 130% 0 / 260% 100% no-repeat, linear-gradient(180deg, #2c3a48, #212c37);
                box-shadow: 0 2px 6px rgba(0,0,0,.4); }
            #carregando-global .cg-folha::after { content: ''; position: absolute; top: 12px; width: 3px; height: 20px; border-radius: 2px; background: var(--primary-color, #e8895a); }
            #carregando-global .cg-f1 { left: 0; z-index: 1; animation: cg-brilho 2.6s ease-in-out infinite; }
            #carregando-global .cg-f1::after { right: 2px; }
            #carregando-global .cg-f2 { left: 42px; z-index: 2; animation: cg-desliza 2.6s ease-in-out infinite, cg-brilho 2.6s ease-in-out .18s infinite; }
            #carregando-global .cg-f2::after { left: 2px; }
            #carregando-global .cg-sombra { position: absolute; left: 50%; bottom: -8px; width: 72px; height: 7px; margin-left: -36px; border-radius: 50%; background: rgba(0,0,0,.35); animation: cg-sombra 2.6s ease-in-out infinite; }
            #carregando-global .cg-texto { position: absolute; top: 50%; left: 50%; width: 148px; margin: 33px 0 0 -74px; text-align: center; font: 700 10.5px/1 'Plus Jakarta Sans', 'Segoe UI', sans-serif;
                letter-spacing: .14em; text-transform: uppercase; color: #8d97a5; }
            #carregando-global .cg-texto b { display: inline-block; width: 3px; height: 3px; margin-left: 3px; border-radius: 50%; background: var(--primary-color, #e8895a); opacity: .25; animation: cg-ponto 1.2s ease-in-out infinite; }
            #carregando-global .cg-texto b:nth-child(2) { animation-delay: .2s; }
            #carregando-global .cg-texto b:nth-child(3) { animation-delay: .4s; }
            @keyframes carregando-entrada { from { opacity: 0; } to { opacity: 1; } }
            @keyframes cg-desliza { 0%, 10% { transform: translateX(0); } 42%, 60% { transform: translateX(-34px); } 92%, 100% { transform: translateX(0); } }
            @keyframes cg-brilho { 0%, 14% { background-position: 130% 0, 0 0; } 52%, 100% { background-position: -40% 0, 0 0; } }
            @keyframes cg-sombra { 0%, 10%, 92%, 100% { transform: scaleX(1); opacity: .13; } 42%, 60% { transform: scaleX(.78); opacity: .2; } }
            @keyframes cg-ponto { 0%, 100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-2px); } }
            @media (prefers-reduced-motion: reduce) { #carregando-global .cg-f1, #carregando-global .cg-f2, #carregando-global .cg-sombra { animation-duration: 6s; } #carregando-global .cg-texto b { animation-duration: 3s; } }
            .processando { cursor: progress !important; }
            button.processando, a.processando { position: relative; opacity: .75; }
            button.processando::after, a.processando::after { content: ''; display: inline-block; width: 12px; height: 12px; margin-left: 8px; vertical-align: -2px;
                border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: carregando-giro .7s linear infinite; }
            tr.processando td { opacity: .6; }
            @keyframes carregando-giro { to { transform: rotate(360deg); } }
            #aviso-servidor { position: fixed; left: 50%; transform: translateX(-50%); bottom: 24px; z-index: 9998; background: var(--surface-3); color: var(--text-dark); border: 1px solid var(--border-strong);
                padding: 12px 18px; border-radius: 12px; font: 600 14px 'Segoe UI', sans-serif; box-shadow: var(--shadow-heavy); max-width: calc(100vw - 32px); }`;
        document.head.appendChild(css);
        const barra = document.createElement('div');
        barra.id = 'carregando-global';
        barra.setAttribute('role', 'progressbar'); barra.setAttribute('aria-label', 'Carregando');
        // porta de correr em miniatura (as classes cg-* estão no CSS acima); texto fixo, sem dados de fora
        barra.innerHTML = '<div class="cg-porta"><span class="cg-trilho"></span><span class="cg-folha cg-f1"></span><span class="cg-folha cg-f2"></span><span class="cg-sombra"></span></div>' +
            '<div class="cg-texto">Carregando<b></b><b></b><b></b></div>';
        document.body.appendChild(barra);
        let aviso = null;

        let emAndamento = 0, gravacoes = 0, timerBarra = null, timerAviso = null;
        // "Salvando" enquanto houver pelo menos uma gravação; só consultas = "Carregando". Troca só o nó de texto (os 3 <b> ficam)
        function mostrarTexto() {
            const t = gravacoes > 0 ? 'Salvando' : 'Carregando';
            const noTexto = barra.querySelector('.cg-texto').firstChild;
            noTexto.nodeValue = t;
            barra.setAttribute('aria-label', t);
        }
        let ultimoClique = null, quandoClique = 0;
        document.addEventListener('click', e => {
            ultimoClique = e.target.closest('button, a[href], [role="button"], tr[data-i], tr[data-codigo], tr[data-numero]');
            quandoClique = Date.now();
        }, true);

        const ocupados = new Map(); // elemento → { pedidos, desabilitadoAntes }
        function ocupar(el) {
            const o = ocupados.get(el) || { pedidos: 0, desabilitadoAntes: el.disabled };
            o.pedidos++;
            ocupados.set(el, o);
            el.classList.add('processando'); el.setAttribute('aria-busy', 'true');
            if ('disabled' in el) el.disabled = true;
        }
        function liberar(el) {
            const o = ocupados.get(el); if (!o) return;
            if (--o.pedidos > 0) return;
            ocupados.delete(el);
            el.classList.remove('processando'); el.removeAttribute('aria-busy');
            if ('disabled' in el) el.disabled = o.desabilitadoAntes;
        }
        function comecou(gravacao) {
            if (gravacao) gravacoes++;
            mostrarTexto();
            if (emAndamento++ > 0) return;
            timerBarra = setTimeout(() => barra.classList.add('ativo'), ATRASO_BARRA);
            timerAviso = setTimeout(() => {
                aviso = document.createElement('div');
                aviso.id = 'aviso-servidor'; aviso.setAttribute('role', 'status');
                aviso.textContent = 'O servidor está iniciando, isso pode levar até 1 minuto…';
                document.body.appendChild(aviso);
            }, ATRASO_AVISO);
        }
        function terminou(gravacao) {
            if (gravacao) gravacoes--;
            mostrarTexto();
            if (--emAndamento > 0) return;
            clearTimeout(timerBarra); clearTimeout(timerAviso);
            barra.classList.remove('ativo');
            aviso?.remove(); aviso = null;
        }
        const fetchOriginal = window.fetch.bind(window);
        // consultas automáticas em segundo plano (preço, peso, ping do salvador de PDF, alarmes e atualização da semana compartilhada) não mostram o ícone
        const SEGUNDO_PLANO = /\/(peso\/itens|calcular_preco|clientes\/lista|ped_orc\/sistema_correr|alarmes)(\?|$)|\/semana_admin\?[^#]*&auto=1|127\.0\.0\.1:3917/;
        // gravação = POST/PUT/PATCH que muda dados; não contam as chamadas que só consultam ou autenticam
        const METODOS_GRAVACAO = /^(POST|PUT|PATCH)$/;
        const SO_CONSULTA = /\/(login|logout|regras\/verificar_item|leitura_pdf|ler_imagem|calcular_preco|peso\/itens|danfe\/existentes|estoque\/codigo_barras)(\/|\?|$)/;
        function ehGravacao(alvo, args) {
            const init = args[1] || {};
            const req = args[0];
            const metodo = String(init.method || (req && typeof req === 'object' && req.method) || 'GET').toUpperCase();
            return METODOS_GRAVACAO.test(metodo) && !SO_CONSULTA.test(alvo);
        }
        window.fetch = (...args) => {
            const alvo = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
            if (SEGUNDO_PLANO.test(alvo)) return fetchOriginal(...args);
            const el = ultimoClique && Date.now() - quandoClique < JANELA_CLIQUE && ultimoClique.isConnected ? ultimoClique : null;
            const gravacao = ehGravacao(alvo, args);
            comecou(gravacao);
            if (el) ocupar(el);
            const p = fetchOriginal(...args);
            if (/\/clientes\/salvar(?:\?|$)/.test(alvo) && gravacao) p.then(r => { if (r.ok) window.ClientesSessao?.invalidar(); }).catch(() => {});
            p.finally(() => { terminou(gravacao); if (el) liberar(el); }).catch(() => {});
            return p;
        };
    }
    iniciarIndicadores();

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
    else montar();
})();

// Campos com lista de opções (input + datalist): ao receber o foco ou o clique, a lista abre sozinha,
// sem esperar digitar. showPicker só funciona com gesto do usuário; foco por script (ex.: autofocus) não abre e não dá erro.
(function () {
    function abrirLista(e) {
        const el = e.target;
        if (!el || el.tagName !== 'INPUT' || !el.getAttribute('list') || el.readOnly || el.disabled) return;
        try { el.showPicker(); } catch { /* sem gesto do usuário ou navegador sem suporte: segue o comportamento normal */ }
    }
    document.addEventListener('focusin', abrirLista);
    document.addEventListener('click', abrirLista);
})();

// Foco inicial na pesquisa: o campo marcado com data-foco-busca recebe o foco ao abrir a página (computador, com mouse),
// se estiver visível e nenhum diálogo estiver aberto. No celular o teclado não abre sozinho. window.focarBusca(el) vale
// para campos que aparecem depois (aba, painel) com a mesma regra.
(function () {
    function focarBusca(el) {
        try {
            if (!el || el.disabled || el.readOnly || el.offsetParent === null) return;
            if (window.matchMedia && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
            if (document.querySelector('dialog[open]')) return;
            if (document.activeElement && document.activeElement !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
            el.focus();
        } catch { /* sem foco automático: a página segue normal */ }
    }
    window.focarBusca = focarBusca;
    function inicial() { focarBusca(document.querySelector('[data-foco-busca]')); }
    // depois da carga inicial da página (o layout e os scripts da tela já montaram o que precisavam)
    if (typeof window.addEventListener !== 'function') return;
    if (document.readyState === 'complete') setTimeout(inicial, 0);
    else window.addEventListener('load', () => setTimeout(inicial, 0));
})();
