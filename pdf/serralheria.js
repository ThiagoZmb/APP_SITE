const PDFDocument = require('pdfkit');

async function desenharFolha(dados) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 20, info: { Title: 'Controle de Serralheria' } });
  const partes = [];
  const arquivo = new Promise((resolve, reject) => {
    doc.on('data', parte => partes.push(parte));
    doc.once('end', () => resolve(Buffer.concat(partes)));
    doc.once('error', reject);
  });
  const margem = 20;
  const largura = 210;
  let y = margem;

  function cabecalho() {
    y = margem;
    const celulas = [
      [140, `Nº pedido: ${dados.numero}`],
      [370, `Cliente: ${dados.cliente}`],
      [130, `Data: ${dados.data}`]
    ];
    doc.font('Helvetica').fontSize(10);
    const altura = Math.max(...celulas.map(([w, frase]) => doc.heightOfString(frase, { width: w - 16 }))) + 16;
    let x = margem;
    for (const [w, frase] of celulas) {
      doc.rect(x, y, w, altura).stroke();
      doc.text(frase, x + 8, y + 8, { width: w - 16 });
      x += w;
    }
    y += altura + 10;
  }

  function bloco(titulo, linhas, minimo, destaque = false) {
    const larguraTexto = largura - 16;
    const limite = doc.page.height - margem;
    const estilo = { width: larguraTexto };
    let texto = linhas.join('\n');
    doc.font('Helvetica').fontSize(10);
    const medir = valor => Math.max(minimo, 32 + (valor ? doc.heightOfString(valor, estilo) : 0));
    if (y + medir(texto) > limite) {
      doc.addPage();
      cabecalho();
    }
    do {
      let trecho = texto;
      if (y + medir(trecho) > limite) {
        let inicio = 1;
        let fim = trecho.length;
        while (inicio < fim) {
          const meio = Math.ceil((inicio + fim) / 2);
          if (y + medir(trecho.slice(0, meio)) <= limite) inicio = meio;
          else fim = meio - 1;
        }
        const quebra = Math.max(trecho.lastIndexOf(' ', inicio - 1), trecho.lastIndexOf('\n', inicio - 1));
        trecho = trecho.slice(0, quebra >= inicio - 40 && quebra > 0 ? quebra + 1 : inicio);
      }
      const altura = medir(trecho);
      const moldura = doc.rect(margem, y, largura, altura);
      if (destaque) moldura.fillAndStroke('#f0f0f0', '#000000');
      else moldura.stroke();
      doc.fillColor('#000000').font('Helvetica-Bold').fontSize(11).text(titulo, margem + 8, y + 8, estilo);
      doc.font('Helvetica').fontSize(10);
      if (trecho) doc.text(trecho, margem + 8, y + 24, estilo);
      y += altura + 8;
      texto = texto.slice(trecho.length);
      if (texto) {
        doc.addPage();
        cabecalho();
      }
    } while (texto);
  }

  cabecalho();
  bloco(`ESMALTE: ${dados.esmalte ? 'Enviar' : ''}`, [], 30, true);
  bloco(`TAPA FURO: ${dados.tapaFuro ? 'Enviar' : ''}`, [], 30, true);
  bloco('Material', [...dados.materiais.map(m => '- ' + m), '', `Cor material: ${dados.cor}`, `Qtd peças: ${dados.qtd}`], 85);
  bloco('Medição', dados.medicao.split('\n'), 35);
  bloco('Serralheiro: ___________________', ['', 'Data início: ___/___/_____  Início: ___:___', '', 'Data fim: ___/___/_____      Fim: ___:___'], 70);
  bloco('Observações', dados.obs.split('\n'), 90);
  doc.end();
  return arquivo;
}

module.exports = { desenharFolha };
