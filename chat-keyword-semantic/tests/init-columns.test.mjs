// node chat-keyword-semantic/tests/init-columns.test.mjs
// Simula _ensureColumns_ (Code.gs) sobre hojas: vacia -> arranca en A; parcial -> completa sin pisar.
import assert from 'node:assert';
function headerRow(values) { // fila 1 cruda -> solo textos
  return values.map(h => String(h == null ? '' : h).trim()).filter(Boolean);
}
function ensureColumns(lastCol, fila1, names) {
  const headers = headerRow(fila1);
  let anchoUtil = headers.length;
  let ancho = Math.max(lastCol, anchoUtil);
  if (ancho > anchoUtil && anchoUtil === 0) ancho = Math.max(lastCol - 1, 0);
  let col = ancho;
  const created = [];
  for (const name of names) {
    if (!headers.includes(name)) { col += 1; created.push([name, col]); headers.push(name); }
  }
  return created;
}
const COLS = ['id','pregunta','respuesta','tema','intenciones','palabras_clave'];
// Hoja vacia: getLastColumn()=1 pero A1 vacia -> id en A (col 1), NO en B.
let c = ensureColumns(1, [''], COLS);
assert.equal(c[0][0], 'id'); assert.equal(c[0][1], 1, 'id debe ir en A');
assert.deepEqual(c.map(x => x[1]), [1,2,3,4,5,6]);
// Hoja con id ya en A: el resto sigue en B..F sin duplicar.
c = ensureColumns(1, ['id'], COLS);
assert.deepEqual(c.map(x => x[0]), ['pregunta','respuesta','tema','intenciones','palabras_clave']);
assert.deepEqual(c.map(x => x[1]), [2,3,4,5,6]);
// Hoja parcial con 3 columnas: completa desde D.
c = ensureColumns(3, ['id','pregunta','respuesta'], COLS);
assert.deepEqual(c.map(x => x[1]), [4,5,6]);
// Hoja ya completa: nada que crear.
c = ensureColumns(6, COLS, COLS);
assert.equal(c.length, 0);
console.log('init-columns (empieza en A): OK (7 assertions)');
