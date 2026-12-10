-- Envíos de oferta con liga de clave (sin cuenta). NO hay columnas de costo: lo que no está aquí no se puede filtrar por la liga.
-- El portal nunca lee tablas: pasa por la función Edge `oferta-publica` (service role). Idempotente.
create table if not exists degasa_oferta_envios (
  id uuid primary key default gen_random_uuid(),
  clave text not null unique check (length(clave) >= 32),
  tipo text not null check (tipo in ('ejecutivo', 'cliente')),
  nombre text not null,
  correo text not null default '',
  puede_responder boolean not null default true,
  ver_precio boolean not null default true,
  creado_en timestamptz not null default now(),
  creado_por text not null default '',
  expira_en timestamptz not null,
  revocado_en timestamptz,
  abierto_en timestamptz,
  recordado_en timestamptz,
  comentario_respuesta text not null default ''
);
create table if not exists degasa_oferta_envio_lineas (
  id uuid primary key default gen_random_uuid(),
  envio_id uuid not null references degasa_oferta_envios(id) on delete cascade,
  oferta_id bigint,
  cliente text not null default '',
  material text not null,
  descripcion text not null default '',
  lote text not null default '',
  caducidad date,
  condicion text not null default '',
  cantidad numeric not null default 0,
  precio numeric not null default 0,
  respuesta text check (respuesta in ('aceptado', 'rechazado')),
  cantidad_aceptada numeric,
  respondido_en timestamptz
);
create index if not exists degasa_oferta_envio_lineas_envio_idx on degasa_oferta_envio_lineas(envio_id);

alter table degasa_oferta_envios enable row level security;
alter table degasa_oferta_envio_lineas enable row level security;
revoke all on degasa_oferta_envios, degasa_oferta_envio_lineas from anon;
drop policy if exists degasa_oferta_envios_rw on degasa_oferta_envios;
create policy degasa_oferta_envios_rw on degasa_oferta_envios for all to authenticated
  using ((select public.degasa_is_allowed())) with check ((select public.degasa_is_allowed()));
drop policy if exists degasa_oferta_envio_lineas_rw on degasa_oferta_envio_lineas;
create policy degasa_oferta_envio_lineas_rw on degasa_oferta_envio_lineas for all to authenticated
  using ((select public.degasa_is_allowed())) with check ((select public.degasa_is_allowed()));

-- Respuesta del portal, en una sola transacción. Cada renglón se responde UNA vez; la oferta ligada recibe estatus e historial.
create or replace function public.degasa_responder_envio(p_clave text, p_respuestas jsonb, p_comentario text)
returns integer language plpgsql security definer set search_path = public as $$
declare e degasa_oferta_envios; r jsonb; l degasa_oferta_envio_lineas; v_cant numeric; v_estatus text; n integer := 0;
begin
  select * into e from degasa_oferta_envios where clave = p_clave for update;
  if e.id is null or e.revocado_en is not null or e.expira_en <= now() or not e.puede_responder then
    raise exception 'liga no disponible';
  end if;
  for r in select * from jsonb_array_elements(p_respuestas) loop
    select * into l from degasa_oferta_envio_lineas where id = (r->>'id')::uuid and envio_id = e.id and respuesta is null;
    continue when l.id is null;
    if (r->>'acepta')::boolean then
      v_cant := least(greatest(coalesce((r->>'cantidad')::numeric, l.cantidad), 0), l.cantidad);
      continue when v_cant <= 0;
      v_estatus := case when v_cant < l.cantidad then 'aceptado-parcial' else 'aceptado' end;
    else
      v_cant := null; v_estatus := 'rechazado';
    end if;
    update degasa_oferta_envio_lineas set respuesta = case when v_cant is null then 'rechazado' else 'aceptado' end,
      cantidad_aceptada = v_cant, respondido_en = now() where id = l.id;
    update degasa_ofertas set
      estatus = v_estatus,
      resultado = case v_estatus when 'aceptado' then 'aceptada' when 'aceptado-parcial' then 'parcial' else 'rechazada' end,
      cantidad_aceptada = v_cant,
      lote_aceptado = case when v_cant is null then lote_aceptado else l.lote end,
      fecha_respuesta = now(), updated_at = now(),
      historial = historial || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'estatus', v_estatus, 'at', now(), 'por', e.nombre || ' (liga)', 'cantidad', v_cant,
        'comentario', nullif(p_comentario, ''))))
    where local_id = l.oferta_id;
    n := n + 1;
  end loop;
  if n > 0 and coalesce(p_comentario, '') <> '' then
    update degasa_oferta_envios set comentario_respuesta = left(p_comentario, 1000) where id = e.id;
  end if;
  return n;
end $$;
revoke all on function public.degasa_responder_envio(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.degasa_responder_envio(text, jsonb, text) to service_role;

-- Centros de envío compartidos (los cambia un admin desde Envíos; todos los leen).
insert into degasa_connectors (key, label, value) values ('filtros_envio_centros_compartidos', 'Filtros · Centros de envío compartidos', '["1031"]')
on conflict (key) do nothing;
drop policy if exists degasa_connectors_read on degasa_connectors;
create policy degasa_connectors_read on degasa_connectors for select to authenticated
  using (degasa_is_admin() or key in ('filtros_grupos_excluidos', 'filtros_regla_corta_caducidad', 'filtros_envio_centros_compartidos'));
