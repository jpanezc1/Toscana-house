// Ficha para Loop (13/12/2026): columnas opcionales de la planilla (tela, calce, largo, ocasión, medidas).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'App.jsx'), 'utf8');
const inicio = src.indexOf('const FICHA_CAMPOS =');
const fin = src.indexOf('async function sbGuardarFichas(', inicio);
assert.ok(inicio >= 0 && fin > inicio, 'No se encontró la ficha para Loop');
const sandbox = { norm: s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '') };
vm.createContext(sandbox);
vm.runInContext(src.slice(inicio, fin) + ';this.fichaDeFila=fichaDeFila;', sandbox);
const ficha = v => { const f = sandbox.fichaDeFila(v); return f && { ...f }; };

// Una planilla sin las columnas nuevas no genera ficha: la carga sigue igual que siempre.
assert.equal(ficha({ tela: '', calce: '', largo: '', ocasion: '', medidas: '' }), null);
assert.equal(ficha({}), null);
// Solo se guardan los datos que vinieron.
assert.deepEqual(ficha({ tela: ' Algodón  peinado ', calce: '', largo: 'Corto' }), { tela: 'Algodón peinado', largo: 'Corto' });
// El calce se lleva a las cuatro opciones aunque lo escriban distinto.
assert.deepEqual(ficha({ calce: 'OVERSIZE' }), { calce: 'Oversize' });
assert.deepEqual(ficha({ calce: 'regular fit' }), { calce: 'Regular' });
assert.deepEqual(ficha({ calce: 'Suelto' }), { calce: 'Holgado' });
// Un calce que no se reconoce se guarda tal como vino, no se pierde.
assert.deepEqual(ficha({ calce: 'Ancho y largo' }), { calce: 'Ancho y largo' });

// La planilla modelo sigue siendo el padrón de siempre, con las columnas nuevas al final.
assert.match(src, /const PADRON_UNICO_HEADERS = \["MARCA","PRODUCTO","DESCRIPCIÓN","COLOR","CANTIDAD","TALLA","PRECIO VENTA"\];/);
// La ficha se guarda en su tabla, nunca dentro del guardado del inventario.
const guardado = src.slice(src.indexOf('async function sbGuardarProducto('), src.indexOf('// ── Ficha para Loop (13/12/2026)'));
assert.ok(!/ficha/i.test(guardado), 'el guardado del inventario no lleva la ficha');
console.log('ficha para Loop: ok');
