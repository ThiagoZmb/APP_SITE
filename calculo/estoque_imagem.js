// Foto do item de estoque: validações puras.

// Código do item (estoque.CODIGO): só inteiro positivo. Sem isso o MySQL converteria "12abc" em 12.
function codigoDoItem(v) {
  const s = String(v ?? '');
  const n = /^\d{1,10}$/.test(s) ? Number(s) : 0;
  return n > 0 ? n : null;
}

// Tipo pelos primeiros bytes do arquivo (o Content-Type enviado não prova nada). null = não é JPEG nem PNG.
function tipoDaImagem(b) {
  if (!Buffer.isBuffer(b) || b.length < 8) return null;
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png';
  return null;
}

module.exports = { codigoDoItem, tipoDaImagem };
