import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFileSync } from 'fs';

const buf = readFileSync('Z:\\MAPA DEL DELITO\\DENUNCIAS 2026\\UNIDAD REGIONAL CAPITAL\\COMISARIA 12\\03-MARZO\\A-592837-2026.pdf');
const pdf = await getDocument({ data: new Uint8Array(buf) }).promise;
let txt = '';
for (let i = 1; i <= pdf.numPages; i++) {
  const page = await pdf.getPage(i);
  const c = await page.getTextContent();
  txt += c.items.map(it => it.str).join(' ') + '\n';
}
console.log(txt.substring(0, 800));
