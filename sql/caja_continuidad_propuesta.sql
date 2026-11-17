-- Aplicado en Toscana el 17/11/2026 mediante SQL Editor autenticado.
-- Probado en PostgreSQL aislado. No contiene correcciones de turnos reales.
begin;
alter table public.th_caja_turnos
  add column if not exists apertura_anterior_id uuid references public.th_caja_turnos(id),
  add column if not exists apertura_contado numeric(12,2),
  add column if not exists apertura_motivo text,
  add column if not exists apertura_diferencia numeric(12,2),
  add column if not exists apertura_movimiento_id uuid references public.th_caja_movimientos(id);

create or replace function public.caja_abrir_conciliada(
  p_contado numeric, p_anterior uuid, p_motivo text default null,
  p_salida_categoria text default null
) returns public.th_caja_turnos
language plpgsql security definer set search_path='' as $$
declare
  actor text; previo public.th_caja_turnos; nuevo public.th_caja_turnos;
  base numeric; diferencia numeric; mov public.th_caja_movimientos;
begin
  actor:=public.caja_actor();
  if p_contado is null or p_contado<0 or p_contado>1000000 or round(p_contado,2)<>p_contado then
    raise exception 'Efectivo contado inválido';
  end if;
  perform pg_advisory_xact_lock(17382841);
  if exists(select 1 from public.th_caja_turnos where estado='abierto') then
    raise exception 'Ya hay un turno abierto';
  end if;
  select * into previo from public.th_caja_turnos where estado='cerrado'
    order by cerrado_at desc,id desc limit 1 for update;
  if previo.id is distinct from p_anterior then
    raise exception 'Cambió el último cierre. Actualizá la caja antes de abrir';
  end if;
  base:=coalesce(previo.efectivo_contado,p_contado);
  diferencia:=p_contado-base;
  if diferencia<>0 and (length(trim(coalesce(p_motivo,'')))<5 or length(p_motivo)>300) then
    raise exception 'Justificá la diferencia con el cierre anterior';
  end if;
  if p_salida_categoria is not null and
     (p_salida_categoria not in ('gasto','retiro','deposito') or diferencia>=0) then
    raise exception 'La salida previa requiere un faltante y una categoría válida';
  end if;
  insert into public.th_caja_turnos
    (abierto_por,abierto_usuario,efectivo_apertura,apertura_anterior_id,
     apertura_contado,apertura_motivo,apertura_diferencia)
    values(auth.uid(),actor,base,previo.id,p_contado,nullif(trim(p_motivo),''),diferencia)
    returning * into nuevo;
  if p_salida_categoria is not null then
    -- Se registra una sola salida dentro de la misma transacción.
    mov:=public.caja_movimiento_detallado(nuevo.id,p_salida_categoria,'efectivo',-diferencia,
      'Salida previa a apertura: '||trim(p_motivo),'Según justificación de apertura');
    update public.th_caja_turnos set apertura_movimiento_id=mov.id,
      apertura_diferencia=0 where id=nuevo.id returning * into nuevo;
  end if;
  -- Si no hay movimiento documentado, la diferencia permanece visible;
  -- nunca se convierte automáticamente en un gasto ni en un aporte.
  return nuevo;
end $$;
revoke all on function public.caja_abrir_conciliada(numeric,uuid,text,text) from public,anon;
grant execute on function public.caja_abrir_conciliada(numeric,uuid,text,text) to authenticated;

-- Las sesiones viejas tampoco podrán abrir con un saldo discordante.
create or replace function public.caja_abrir(p_efectivo numeric)
returns public.th_caja_turnos language plpgsql security definer set search_path='' as $$
declare previo uuid;
begin
  perform public.caja_actor();
  perform pg_advisory_xact_lock(17382841);
  select id into previo from public.th_caja_turnos where estado='cerrado'
    order by cerrado_at desc,id desc limit 1;
  return public.caja_abrir_conciliada(p_efectivo,previo,null,null);
end $$;
revoke all on function public.caja_abrir(numeric) from public,anon;
grant execute on function public.caja_abrir(numeric) to authenticated;
commit;
