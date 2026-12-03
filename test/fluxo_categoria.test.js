// Bloco "Categoria" da gaveta do Fluxo de caixa: se a leitura da árvore de categorias falhar na abertura da página,
// os quatro selects não podem ficar vazios para sempre ("categorias não abrem para escolha").
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'financeiro.html'), 'utf8');
const trecho = html.slice(html.indexOf('// ============ CATEGORIA'), html.indexOf('// ============ GAVETA'));
const ARVORE = [{ id: 7, tipo: 'Saída', classe1: 'A', classe2: 'B', classe3: 'C' }];

// monta o trecho da página com campos falsos; "falhas" = quantas leituras da árvore falham antes de dar certo
function tela(falhas) {
    const campos = {};
    const $ = id => campos[id] || (campos[id] = {
        value: '', innerHTML: '', textContent: '', disabled: false, ouvintes: {},
        addEventListener(tipo, fn) { this.ouvintes[tipo] = fn; }
    });
    const chamadas = { arvore: 0 };
    const ctx = vm.createContext({
        $, escapeHtml: t => String(t), toast: () => {}, marcarAlterado: () => {},
        api: async caminho => {
            if (caminho !== '/fluxo/classificacoes') return { id: null, travado: false };
            if (++chamadas.arvore <= falhas) throw new Error('Erro ao carregar as categorias');
            return ARVORE;
        }
    });
    vm.runInContext(`let classificacoes = [], idClassificacao = null, buscaClassif = 0, movimento = 'Saída';\n${trecho}`, ctx);
    const rodar = codigo => vm.runInContext(codigo, ctx);
    return { $, chamadas, rodar };
}
const opcoesDe = campo => (campo.innerHTML.match(/<option/g) || []).length - 1; // sem o rótulo

test('categoria: a árvore que falhou na abertura é lida de novo ao informar o nome', async () => {
    const t = tela(1);
    await t.rodar('carregarClassificacoes()');
    t.$('f-nome').value = 'Fornecedor';
    await t.rodar('sugerirCategoria(false)');
    assert.strictEqual(opcoesDe(t.$('cat-tipo')), 1);
    assert.strictEqual(t.$('cat-tipo').disabled, false);
    assert.match(t.$('cat-status').textContent, /escolha os 4 níveis/);
});

test('categoria: se continuar falhando, avisa; focar o campo tenta de novo e preenche', async () => {
    const t = tela(2);
    await t.rodar('carregarClassificacoes()');
    t.$('f-nome').value = 'Fornecedor';
    await t.rodar('sugerirCategoria(false)');
    assert.strictEqual(opcoesDe(t.$('cat-tipo')), 0);
    assert.match(t.$('cat-status').textContent, /Não foi possível carregar as categorias/);
    await t.$('cat-tipo').ouvintes.focus();
    assert.strictEqual(opcoesDe(t.$('cat-tipo')), 1);
    assert.match(t.$('cat-status').textContent, /escolha os 4 níveis/);
});

test('categoria: o id já gravado no movimento não se perde quando a árvore chega depois', async () => {
    const t = tela(2);
    await t.rodar('carregarClassificacoes()');
    t.rodar("idClassificacao = 7");
    t.$('f-nome').value = 'Fornecedor';
    await t.rodar('sugerirCategoria(true)');
    await t.$('cat-c1').ouvintes.focus();
    assert.strictEqual(t.rodar('idClassificacao'), 7);
    assert.strictEqual(t.$('cat-c3').value, 'C');
});

test('categoria: árvore já carregada não é lida outra vez', async () => {
    const t = tela(0);
    await t.rodar('carregarClassificacoes()');
    t.$('f-nome').value = 'Fornecedor';
    await t.rodar('sugerirCategoria(false)');
    await t.$('cat-tipo').ouvintes.focus();
    assert.strictEqual(t.chamadas.arvore, 1);
});
