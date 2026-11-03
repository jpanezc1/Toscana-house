const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const src=fs.readFileSync('App.jsx','utf8');
const code=src.slice(src.indexOf('function escucharSesionSinBloqueo('),src.indexOf('function useAuth()'));
function fixture(){
  let callback,locked=false,queries=0,user,unsub=false;
  const jobs=new Map();let id=0;
  const c={setTimeout:fn=>{jobs.set(++id,fn);return id;},clearTimeout:n=>jobs.delete(n),_perfilDesdeSession:async(db,s)=>{assert.equal(locked,false,'consulta fuera del bloqueo');queries++;return s.profile;}};
  vm.createContext(c);vm.runInContext(code,c);
  const db={auth:{onAuthStateChange:fn=>{callback=fn;return{data:{subscription:{unsubscribe:()=>{unsub=true;}}}};}}};
  const stop=c.escucharSesionSinBloqueo(db,u=>{user=u;});
  return {emit(event,session){locked=true;const r=callback(event,session);assert.equal(r,undefined);locked=false;},async flush(){for(const [k,f] of [...jobs]){jobs.delete(k);await f();}},stop,get user(){return user;},get queries(){return queries;},get unsub(){return unsub;}};
}
test('login libera callback antes de leer perfil; Ramona y Minimal',async()=>{for(const usuario of ['ramona','minimal']){const f=fixture();f.emit('SIGNED_IN',{profile:{usuario,rol:'marca',estado:'activo'}});assert.equal(f.queries,0);await f.flush();assert.equal(f.user.usuario,usuario);assert.equal(f.queries,1);}});
test('salir cancela perfil pendiente',async()=>{const f=fixture();f.emit('SIGNED_IN',{profile:{usuario:'ramona'}});f.emit('SIGNED_OUT',null);await f.flush();assert.equal(f.user,null);assert.equal(f.queries,0);});
test('desmontar cancela callback',async()=>{const f=fixture();f.emit('TOKEN_REFRESHED',{profile:{usuario:'ramona'}});f.stop();await f.flush();assert(f.unsub);assert.equal(f.queries,0);});
test('cuenta inactiva no obtiene acceso',async()=>{const f=fixture();f.emit('SIGNED_IN',{profile:{estado:'inactivo'}});await f.flush();assert.equal(f.user,null);});
