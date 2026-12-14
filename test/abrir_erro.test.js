// Janela "Abrir" (orcamentos.html): a falha da busca diz o motivo, não só "Erro ao buscar".
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const html = readFileSync(require.resolve('../orcamentos.html'), 'utf8').replace(/\r\n/g, '\n');
const funcao = nome => html.match(new RegExp(`function ${nome}\\([^)]*\\) \\{[\\s\\S]*?\\n        \\}`))[0];

test('mensagemErroBusca: motivo e código do servidor; sem resposta = sem conexão', () => {
    const msg = new Function(`${funcao('mensagemErroBusca')}; return mensagemErroBusca;`)();
    assert.equal(msg({ status: 503, servidor: 'Sistema iniciando: tente de novo.' }), 'Erro ao buscar (503): Sistema iniciando: tente de novo.');
    assert.equal(msg({ status: 500 }), 'Erro ao buscar (500). Tente de novo em instantes.');
    assert.equal(msg(new TypeError('Failed to fetch')), 'Erro ao buscar: sem resposta do servidor. Confira a internet e tente de novo em um minuto.');
});

test('fetchAutenticado guarda o código e o motivo; a busca os mostra com escape', () => {
    assert.match(funcao('fetchAutenticado'), /status: res\.status, servidor:/);
    assert.match(funcao('buscarParaAbrir'), /escapeHtml\(mensagemErroBusca\(e\)\)/);
});
