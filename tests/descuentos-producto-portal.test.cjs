const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../App.jsx'), 'utf8');
const start = source.indexOf('function DescuentosPorCodigoCard(');
const end = source.indexOf('\nfunction ', start + 1);
const card = source.slice(start, end > start ? end : undefined);
const options = card.match(/const OPCIONES\s*=\s*(\[[^\]]+\])/);

test('portal de marca ofrece porcentajes por producto de 5 en 5 entre 10 y 50', () => {
  assert.ok(options, 'falta la lista de opciones del portal');
  assert.deepEqual(JSON.parse(options[1]), [10, 15, 20, 25, 30, 35, 40, 45, 50]);
  assert.match(card, /OPCIONES\.map\(o=>\(/);
  assert.match(card, /pct:pctSel/);
});

test('los nuevos porcentajes se aplican sin alterar el límite de caja ni el descuento de marca', () => {
  const a = source.indexOf('function descCodigoVigente(');
  const b = source.indexOf('\nfunction descEfectivoCodigo(', a);
  const fragment = source.slice(a, b);
  const sandbox = { hoy: () => '2026-11-20' };
  vm.createContext(sandbox);
  vm.runInContext(`${fragment}; this.vigente=descCodigoVigente`, sandbox);
  for (const pct of [15, 25, 45]) {
    assert.equal(sandbox.vigente({ SKU: { activo: true, pct } }, 'SKU'), pct);
  }
  assert.equal(sandbox.vigente({ SKU: { activo: true, pct: 55 } }, 'SKU'), 50);
  assert.equal(sandbox.vigente({ SKU: { activo: false, pct: 25 } }, 'SKU'), 0);
  assert.equal(sandbox.vigente({ SKU: { activo: true, pct: 25, hasta: '2026-11-19' } }, 'SKU'), 0);
});
