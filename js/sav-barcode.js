import ITF from 'jsbarcode/src/barcodes/ITF/ITF.js';
import Code128 from 'jsbarcode/src/barcodes/CODE128/CODE128_AUTO.js';

// Always keep the reference as text, including leading zeroes. Do not pad,
// truncate or calculate an extra check digit for the store's ITF labels.
export function encodeProduct(digits, format) {
  if (!digits) return null;
  const storeLabel = format === 'ITF';
  if (!(storeLabel ? /^[0-9]{12}$/ : /^[0-9]{1,24}$/).test(digits)) return null;

  const Encoder = storeLabel ? ITF : Code128;
  const bits = new Encoder(digits, {}).encode().data;
  // Group adjacent black modules to avoid seams when printing the vector PDF.
  const bars = Array.from(bits.matchAll(/1+/g), match => [match.index, match[0].length]);
  return { digits, bars, modules: bits.length };
}

export function previewProduct(canvas, code) {
  canvas.hidden = !code;
  if (!code) return;
  const quiet = 14;
  canvas.width = (code.modules + quiet * 2) * 3;
  canvas.height = 75;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'black';
  for (const [offset, span] of code.bars) {
    ctx.fillRect((quiet + offset) * 3, 5, span * 3, 65);
  }
}
