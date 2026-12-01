// Dados de apoio dos produtos prontos: o modelo "Espelho iluminado" usado nos testes.
const comp = (id, nome, papel, e = {}) => ({ id, nome, papel, tipo: 'produto', origem: e.origem || 'cadastro', produto: e.produto || '',
  pergunta: e.pergunta || '', acabamento: e.acabamento || '', cor: e.cor || '', cobranca: e.cobranca || 'unidade',
  formulas: { quantidade: e.quantidade || '1', comprimento: e.comprimento || '', largura: e.largura || '', espessura: e.espessura || '', condicao: e.condicao || '' },
  posicao: { x: null, y: null, z: null, orientacao: null } });

const DEF_ESPELHO = {
  esquema: 1,
  medidas: { L: { min: 400, max: 1600, padrao: 800 }, A: { min: 400, max: 1200, padrao: 600 }, P: { usa: false } },
  perguntas: [
    { codigo: 'led', rotulo: 'LED', tipo: 'escolha', padrao: '3000k',
      opcoes: [{ codigo: '3000k', rotulo: '3000K', produto: 'Fita LED 3000K' }, { codigo: '6000k', rotulo: '6000K', produto: 'Fita LED 6000K' }] },
    { codigo: 'tem_touch', rotulo: 'Touch de acionamento', tipo: 'simnao', padrao: true }
  ],
  cores: [{ codigo: 'cor_perfil', rotulo: 'Cor do perfil' }],
  calculos: [{ codigo: 'metros_led', formula: '2*(L+A)/1000' }],
  componentes: [
    comp('perfil', 'Perfil do quadro', 'perfil', { produto: 'Perfil Espelho', acabamento: 'Anodizado', cor: 'cor_perfil', cobranca: 'metro', comprimento: '2*(L+A)' }),
    comp('espelho', 'Espelho', 'vidro', { produto: 'Espelho 4mm', cobranca: 'm2', comprimento: 'L-20', largura: 'A-20' }),
    comp('fita_led', 'Fita de LED', 'eletrico', { origem: 'pergunta', pergunta: 'led', cobranca: 'metro', comprimento: 'metros_led*1000' }),
    comp('fonte', 'Fonte', 'eletrico', { produto: 'Fonte 24V' }),
    comp('touch', 'Touch', 'eletrico', { produto: 'Touch', condicao: 'tem_touch' })
  ],
  frase: 'Espelho iluminado {L} x {A} mm com LED {led}[#touch: , touch de acionamento] e fonte 24V'
};

const MODELO_ESPELHO = { id: 3, nome: 'Espelho iluminado', ativo: true, versao: 2, percentual: 20, definicao: DEF_ESPELHO };
const PRECOS_ESPELHO = { 'Perfil Espelho': 50, 'Espelho 4mm': 200, 'Fita LED 3000K': 30, 'Fita LED 6000K': 32, 'Fonte 24V': 80, 'Touch': 45 };

// forma da linha de web_pp_modelos como o banco devolve
const linhaModelo = (modelo = MODELO_ESPELHO) => ({ id: modelo.id, nome: modelo.nome, ativo: modelo.ativo === false ? 0 : 1,
  percentual: Number(modelo.percentual).toFixed(2), versao: modelo.versao, definicao: JSON.stringify(modelo.definicao) });

// põe o espelho no banco simulado de pedidos/orçamentos (bancoPedOrc): produtos, acabamento e modelo
function semearEspelho(banco) {
  for (const [MODELO, VALOR_FIXO] of Object.entries(PRECOS_ESPELHO)) {
    banco.estado.produtos.push({ MODELO, VALOR_FIXO, DESCONTO_VIDRO: 0, DESC_PERF_PUX: 0, TIPO_PUXADOR: '', SITUACAO: 'Ativo' });
  }
  banco.estado.acabamentos.push({ ACABAMENTO: 'Anodizado', VALOR: 10 });
  banco.estado.ppModelos.push(linhaModelo(MODELO_ESPELHO));
}

module.exports = { comp, DEF_ESPELHO, MODELO_ESPELHO, PRECOS_ESPELHO, linhaModelo, semearEspelho };
