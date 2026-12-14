// "Medidas e quantidade" (orcamentos.html) sempre começa minimizado; o título abre e fecha.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const html = readFileSync(require.resolve('../orcamentos.html'), 'utf8').replace(/\r\n/g, '\n');
const funcao = nome => html.match(new RegExp(`function ${nome}\\([^)]*\\) \\{[\\s\\S]*?\\n        \\}`))[0];

test('o quadro começa minimizado, com o título como botão', () => {
    assert.match(html, /<div class="secao-item recolhido" id="quadro-medidas">/);
    assert.match(html, /<h4><button type="button" id="tit-medidas" aria-expanded="false">/);
    assert.match(html, /html body #quadro-medidas\.recolhido > :not\(h4\) \{ display: none !important; \}/);
});

test('abrirMedidas abre e fecha o quadro e avisa o leitor de tela', () => {
    let recolhido = true, expandido = 'false';
    const nos = {
        'quadro-medidas': { classList: { toggle: (c, v) => { recolhido = v; } } },
        'tit-medidas': { setAttribute: (n, v) => { expandido = v; } }
    };
    const abrirMedidas = new Function('document', `${funcao('abrirMedidas')}; return abrirMedidas;`)({ getElementById: id => nos[id] });
    abrirMedidas();
    assert.equal(recolhido, false); assert.equal(expandido, 'true');
    abrirMedidas(false);
    assert.equal(recolhido, true); assert.equal(expandido, 'false');
});

test('Novo e abrir documento voltam a minimizar; editar item e medida faltando abrem', () => {
    assert.match(funcao('limparDocumento'), /abrirMedidas\(false\)/);
    assert.match(funcao('editarItem'), /abrirMedidas\(\)/);
    assert.match(html, /focarMedida: \(\) => \{ abrirMedidas\(\);/);
    assert.match(funcao('adicionarItem'), /item\.valor <= 0\) \{ abrirMedidas\(\);/);
    assert.match(funcao('adicionarItem'), /medidasSerrPreenchidas\(\)\) \{ abrirMedidas\(\);/);
});
