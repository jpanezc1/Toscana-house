const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const s=fs.readFileSync(require('node:path').join(__dirname,'../App.jsx'),'utf8');
const sandbox={extraerTalla:d=>d?.match(/TALLA: ([^·]+)/)?.[1].trim(),extraerTallaCodigo:()=>'',tallaComparable:t=>t.toUpperCase().replace(/\s/g,'')};
vm.createContext(sandbox);
vm.runInContext(s.slice(s.indexOf('function resolverEtiquetaImportacion'),s.indexOf('function ImportarExcelModal')),sandbox);
const base={id:1,codigo:'GLO-16ML-002',marcaId:1,nombre:'Gel',descripcion:'TALLA: 16 ML'};
const variante={...base,id:2,codigo:base.codigo+'-A',descripcion:'COLOR: AMARILLO · TALLA: 16 ML'};
const f={sku:base.codigo,desc:'Gel',talla:'16 ML',color:'Amarillo',marcaId:1};
const resolve=(inv,row=f,sku=true)=>sandbox.resolverEtiquetaImportacion(inv,row,sku);
test('reposiciones idénticas con sufijo histórico van al código principal sin tocar stock',()=>{
 const b={...base,precio:300,stock:1},a={...b,id:3,codigo:base.codigo+'-A'};
 assert.equal(resolve([b,a],{...f,sku:a.codigo}).producto,b);
 assert.equal(b.stock,1);assert.equal(a.stock,1);
 assert.equal(resolve([b],{...f,sku:base.codigo+'-B'}).opciones[0],b);
 assert.equal(resolve([b,{...a,precio:310}],{...f,sku:a.codigo}).producto.codigo,a.codigo);
});
test('la etiqueta antigua y la variante impresa conservan cada una su ficha',()=>{
 assert.equal(resolve([base,variante]).producto,base);
 assert.equal(resolve([base,variante],{...f,sku:variante.codigo,color:'Dorado'}).producto,variante);
});
test('sin etiqueta no decide entre dos fichas ni interpreta color nuevo como variante',()=>{
 assert.equal(resolve([base,variante],f,false).opciones.length,2);
 assert.equal(resolve([base],f,false).opciones[0],base);
 assert.equal(resolve([variante],f,false).producto,variante);
 assert.equal(resolve([variante],{...f,color:'Oro'},false).opciones.length,1);
});
test('código ajeno, ambiguo o talla incompatible no se repone; otro nombre requiere revisión',()=>{
 assert.ok(resolve([{...base,marcaId:2}]).error);
 assert.ok(resolve([base,base]).error);
 assert.ok(resolve([base],{...f,talla:'30 ML'}).error);
 assert.ok(resolve([base],{...f,desc:'Otro gel'}).opciones);
});
test('confirmar dos veces el archivo en el mismo equipo despacha una sola reposición sin metadatos',async()=>{
 const m=new Map(),updates=[];
 const ctx={preview:[{...f,_dup:true,_prodExistente:base,_errs:[],_rows:[2],stock:3,precio:40}],
 confirmando:{current:false},archivoDigest:{current:'prueba'},localStorage:{getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)},
 onImportar:u=>updates.push(u),setEstado(){},alert(){},setStats(){},setVerif(){},extraerTalla:sandbox.extraerTalla};
 vm.createContext(ctx);vm.runInContext(s.slice(s.indexOf('  async function importar(){',s.indexOf('function ImportarExcelModal')),s.indexOf('  // ── Verificación post-carga')),ctx);
 await ctx.importar();ctx.confirmando.current=false;await ctx.importar();
 assert.equal(updates.length,1);assert.equal(updates[0].codigo,base.codigo);assert.equal(updates[0].stock,3);
 for(const k of ['descripcion','nombre','subcat'])assert.equal(updates[0][k],undefined);
});
