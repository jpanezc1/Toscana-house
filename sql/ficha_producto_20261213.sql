-- Ficha de producto para Loop (13/12/2026)
-- Datos que la marca manda en la planilla de carga y que la tienda online muestra al cliente:
-- tela, calce, largo, ocasion y medidas. Una fila por codigo de producto.
-- Tabla aparte: no toca inventario, stock, ventas ni caja. Loop solo la lee.
-- Modelo permisivo, igual que el resto del sistema (anon key + login de la app).
-- Volver atras: drop table producto_ficha;

create table if not exists producto_ficha (
  codigo         text primary key,
  marca_id       integer,
  tela           text,
  calce          text,
  largo          text,
  ocasion        text,
  medidas        text,
  actualizado_at timestamptz not null default now()
);

create index if not exists producto_ficha_marca on producto_ficha (marca_id);

alter table producto_ficha disable row level security;
grant all on producto_ficha to anon, authenticated, service_role;
