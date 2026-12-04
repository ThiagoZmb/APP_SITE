const API_BASE = 'https://elegance-server-backend.onrender.com';

// Mensagens de links secundários ("Esqueceu sua senha?", botões sociais)
function showMessage(msg, tipo) {
  const resDiv = document.getElementById('result');
  if (!resDiv) return;
  resDiv.textContent = msg;
  resDiv.className = `result ${tipo} show`;
}

document.getElementById('loginForm').addEventListener('submit', async function(e) {
  e.preventDefault();

  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value; // NÃO dar trim na senha
  const resDiv = document.getElementById('result');

  // Validação de entrada no cliente (o servidor valida de novo — defesa em camadas)
  if (!username || !password) {
    resDiv.textContent = 'Por favor, preencha todos os campos.';
    resDiv.className = 'result error show';
    return;
  }
  if (username.length > 100 || password.length > 200) {
    resDiv.textContent = 'Dados inválidos.';
    resDiv.className = 'result error show';
    return;
  }

  resDiv.textContent = 'Verificando credenciais...';
  resDiv.className = 'result show';
  showLoading(true);

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    const res = await fetch(`${API_BASE}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    const data = await res.json();

    if (res.ok && data.success && data.token) {
      // primeira página que o perfil pode abrir (mapa no layout.js)
      // cada login começa no Modo atendimento (para quem tem a permissão)
      try { sessionStorage.removeItem('atendimento'); sessionStorage.removeItem('atendimento_cliente'); } catch { /* sem armazenamento */ }
      const destino = window.Acesso.primeiraPaginaDe(data.acesso);
      if (!destino) {
        resDiv.textContent = 'Seu usuário não tem nenhuma página liberada. Fale com o administrador.';
        resDiv.className = 'result error show';
        showLoading(false);
        return;
      }
      // Guarda token + dados NÃO sensíveis (nunca a senha)
      localStorage.setItem('auth', JSON.stringify({
        token: data.token,
        user: data.user,
        acesso: data.acesso || null, // perfil, permissões e estados (a tela se monta; quem decide é o backend)
        exp: Date.now() + 8 * 60 * 60 * 1000 // 8h, igual ao JWT
      }));
      // Limpa formato antigo (evita conflito com o guard antigo)
      localStorage.removeItem('user');

      resDiv.textContent = 'Login bem-sucedido!';
      resDiv.className = 'result success show';
      mostrarBoasVindas(data.user ? data.user.nome : 'Usuário');
      setTimeout(() => {
        window.location.href = destino;
      }, 1000);
    } else {
      // o servidor manda o texto em `message` ou em `error` (ex.: 503 enquanto inicia); falha dele nunca vira "senha inválida"
      resDiv.textContent = data.message || data.error
        || (res.status >= 500 ? 'Servidor indisponível no momento. Tente de novo em instantes.' : 'Usuário ou senha inválidos.');
      resDiv.className = 'result error show';
      showLoading(false);
    }
  } catch (err) {
    resDiv.textContent = 'Erro ao conectar ao servidor. Tente novamente.';
    resDiv.className = 'result error show';
    showLoading(false);
    console.error('Erro no login:', err);
  }
});

function mostrarBoasVindas(userName) {
  const welcomeDiv = document.createElement('div');
  welcomeDiv.id = 'welcome-message';
  welcomeDiv.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.9);display:flex;align-items:center;justify-content:center;z-index:10000;backdrop-filter:blur(10px);';
  const box = document.createElement('div');
  box.style.cssText = 'background:#181c22;border:1px solid #2a303a;padding:40px;border-radius:10px;text-align:center;max-width:500px;box-shadow:0 24px 48px rgba(0,0,0,.6);';
  const h2 = document.createElement('h2');
  h2.textContent = `Bem-vindo, ${userName}!`; // textContent = seguro contra XSS
  h2.style.cssText = 'color:#e8895a;margin-bottom:20px;font-size:28px;';
  const p = document.createElement('p');
  p.textContent = 'Redirecionando para o painel principal...';
  p.style.cssText = 'font-size:18px;color:#adb5c0;margin-bottom:30px;';
  const spinner = document.createElement('div');
  spinner.style.cssText = 'width:50px;height:50px;border:5px solid rgba(232, 137, 90,.2);border-top:5px solid #e8895a;border-radius:50%;margin:0 auto;animation:spin 1s linear infinite;';
  box.appendChild(h2); box.appendChild(p); box.appendChild(spinner);
  welcomeDiv.appendChild(box);
  document.body.appendChild(welcomeDiv);
}

function showLoading(show) {
  const loading = document.querySelector('.loading');
  const btnText = document.querySelector('.btn-text');
  const btn = document.querySelector('.login-btn');
  if (loading) loading.style.display = show ? 'inline-block' : 'none';
  if (btnText) btnText.textContent = show ? 'Entrando...' : 'Entrar';
  if (btn) btn.disabled = show;
}

// Se já existe sessão válida, pula direto para o painel
async function checkExistingLogin() {
  const raw = localStorage.getItem('auth');
  if (!raw) return;
  try {
    const auth = JSON.parse(raw);
    if (!auth.token || Date.now() > auth.exp) { localStorage.removeItem('auth'); return; }
    const res = await fetch(`${API_BASE}/auth/verify`, {
      headers: { 'Authorization': 'Bearer ' + auth.token }
    });
    if (res.ok) {
      window.location.href = window.Acesso.primeiraPaginaDe(auth.acesso) || 'inicio.html';
    } else {
      localStorage.removeItem('auth');
    }
  } catch { localStorage.removeItem('auth'); }
}

//document.addEventListener('DOMContentLoaded', checkExistingLogin);
