// Mensagem da tela de login quando o servidor recusa: não pode culpar a senha se o problema é do servidor.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CODIGO = fs.readFileSync(path.join(__dirname, '..', 'js/login.js'), 'utf8');

// Roda o login.js com uma tela mínima e devolve o texto mostrado depois de enviar o formulário.
async function mensagemPara(status, corpo) {
  let enviar;
  const resultado = { textContent: '', className: '' };
  const elementos = {
    loginForm: { addEventListener: (_, fn) => { enviar = fn; } },
    username: { value: 'fulano' },
    password: { value: 'senha' },
    result: resultado
  };
  vm.runInNewContext(CODIGO, {
    document: { getElementById: id => elementos[id], querySelector: () => null },
    fetch: async () => ({ ok: status < 400, status, json: async () => corpo }),
    AbortController, setTimeout, clearTimeout, console
  });
  await enviar({ preventDefault() {} });
  return resultado.textContent;
}

test('503 do servidor iniciando mostra o aviso do servidor, não erro de senha', async () => {
  const aviso = 'Sistema iniciando: o banco de dados ainda não respondeu. Tente de novo em instantes.';
  assert.strictEqual(await mensagemPara(503, { error: aviso, codigo: 'banco_indisponivel' }), aviso);
});

test('erro do servidor sem texto não culpa a senha', async () => {
  assert.strictEqual(await mensagemPara(500, {}), 'Servidor indisponível no momento. Tente de novo em instantes.');
});

test('senha errada continua com a mensagem do servidor', async () => {
  assert.strictEqual(await mensagemPara(401, { success: false, message: 'Usuário ou senha inválidos.' }), 'Usuário ou senha inválidos.');
});

test('recusa sem texto continua como usuário ou senha inválidos', async () => {
  assert.strictEqual(await mensagemPara(401, {}), 'Usuário ou senha inválidos.');
});
