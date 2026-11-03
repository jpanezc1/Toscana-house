const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const src=fs.readFileSync('App.jsx','utf8');
function extract(name){const start=src.indexOf('function '+name+'(');let p=src.indexOf('{',start),n=1;for(let i=p+1;i<src.length;i++){if(src[i]==='{')n++;if(src[i]==='}'&&!--n)return src.slice(start,i+1);}}
const c={leerCfgLiq:()=>({pctTarjeta:1.8,pctComision:3,alquiler:0}),leerGastosLiq:()=>[{desc:'Contabilidad',monto:15},{desc:'Reintegro',monto:-20}],getManualDescPct:v=>v.descPct||0};
vm.createContext(c);
['netItemSub','getDisplayTotal','parseMixtoXls','calcLiqMarca','retirosPortalMes'].forEach(n=>vm.runInContext(extract(n),c));
const venta={mk:'2026-10',metodoPago:'mixto|efectivo:90|tarjeta:100',items:[{marcaId:14,precioUnit:100,cantidad:1,descPct:10},{marcaId:7,precioUnit:100,cantidad:1,descPct:0}]};
test('liquidación prorratea cobro mixto sin cargar venta ajena',()=>{const l=c.calcLiqMarca([venta],14,'2026-10');assert.equal(l.bruto,90);assert(Math.abs(l.brutoTJ-100*90/190)<1e-9);assert.equal(l.totalGastos,-5);assert.equal(l.neto,l.subBanco-l.comision+5);});
test('admin y portal usan mismo cálculo con gastos explícitos',()=>{const a=c.calcLiqMarca([venta],14,'2026-10'),b=c.calcLiqMarca([venta],14,'2026-10',{cfg:c.leerCfgLiq(),gastos:c.leerGastosLiq()});assert.equal(a.neto,b.neto);assert(src.includes('const calculo=calcLiqMarca(vMarca,marcaId,MK,{cfg,gastos})'));});
test('anuladas y Loop no liquidan dinero de Toscana',()=>{const l=c.calcLiqMarca([{...venta,anulada:true},{...venta,canal:'loop'}],14,'2026-10');assert.equal(l.bruto,0);});
test('retiros filtran mes, marca y anulaciones; no asignan código ajeno',()=>{const rows=[{id:1,fecha:'2026-10-05',marcaId:14},{id:2,fecha:'2026-09-05',marcaId:14},{id:3,fecha:'2026-10-06',marcaId:7,codigo:'M'},{id:4,fecha:'2026-10-07',marcaId:14,anulada:true},{id:5,fecha:'2026-10-08',codigo:'M'}];const r=c.retirosPortalMes(rows,[{codigo:'M',marcaId:14}],14,9,2026);assert.equal(r.map(x=>x.id).join(','),'5,1');});
test('sincronización del portal solo consulta y cubre cambios de items y gastos',()=>{const s=src.slice(src.indexOf('// Lectura periódica independiente'),src.indexOf('// Ventas filtradas por marca',src.indexOf('function BrandPortal')));assert(!/\.upsert\(|\.insert\(|\.update\(|\.delete\(|sbGuardar|sbKVGuardar|resyncDesdeNube/.test(s));for(const t of ['venta_items','retiros','kv_sync','cierres'])assert(s.includes('"'+t+'"'));assert(s.includes('setInterval(refresh,15000)'));assert(s.includes('ajuste.data?.[0]?.data??[]'));});
test('portal no abre nota de venta completa ni factura del comprador',()=>{const s=src.slice(src.indexOf('function BrandPortal('),src.indexOf('const MARCA_EMOJIS'));assert(!s.includes('<BrandVentaModal'));assert(!s.includes('imprimirNotaVenta('));assert(s.includes('exportarMovimientosPortal("retiros")'));});
