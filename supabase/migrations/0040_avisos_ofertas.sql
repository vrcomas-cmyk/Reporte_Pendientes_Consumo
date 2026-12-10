-- Avisos entre los usuarios de «Mis ofertas» y el responsable: aceptaciones de la liga, solicitudes de precio y comentarios, cada uno con su hilo.
-- Idempotente. El responsable (administrador) ve todo; cada usuario ve lo que creó (en las aceptaciones, quien creó la liga).
create table if not exists degasa_ofertas_avisos (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('aceptacion', 'precio', 'comentario')),
  estado text not null default 'abierto' check (estado in ('abierto', 'resuelto')),
  material text not null default '',
  lote text not null default '',
  condicion text not null default '',
  centro text not null default '',
  cliente text not null default '',
  cantidad numeric,
  texto text not null default '',
  pedido text not null default '',
  oferta_id bigint,
  envio_id uuid,
  creado_por text not null default '',
  creado_en timestamptz not null default now(),
  resuelto_por text,
  resuelto_en timestamptz
);
create index if not exists degasa_ofertas_avisos_estado_idx on degasa_ofertas_avisos(estado, creado_en desc);
create table if not exists degasa_ofertas_avisos_mensajes (
  id bigint generated always as identity primary key,
  aviso_id bigint not null references degasa_ofertas_avisos(id) on delete cascade,
  autor text not null default '',
  texto text not null,
  creado_en timestamptz not null default now()
);
create index if not exists degasa_ofertas_avisos_mensajes_aviso_idx on degasa_ofertas_avisos_mensajes(aviso_id);

alter table degasa_ofertas_avisos enable row level security;
alter table degasa_ofertas_avisos_mensajes enable row level security;
revoke all on degasa_ofertas_avisos, degasa_ofertas_avisos_mensajes from anon;

drop policy if exists degasa_ofertas_avisos_sel on degasa_ofertas_avisos;
create policy degasa_ofertas_avisos_sel on degasa_ofertas_avisos for select to authenticated
  using ((select public.degasa_is_allowed()) and ((select public.degasa_is_admin()) or lower(creado_por) = lower(coalesce(auth.jwt() ->> 'email', ''))));
drop policy if exists degasa_ofertas_avisos_ins on degasa_ofertas_avisos;
create policy degasa_ofertas_avisos_ins on degasa_ofertas_avisos for insert to authenticated
  with check ((select public.degasa_is_allowed()) and tipo in ('precio', 'comentario') and lower(creado_por) = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists degasa_ofertas_avisos_upd on degasa_ofertas_avisos;
create policy degasa_ofertas_avisos_upd on degasa_ofertas_avisos for update to authenticated
  using ((select public.degasa_is_admin())) with check ((select public.degasa_is_admin()));

drop policy if exists degasa_ofertas_avisos_msj_sel on degasa_ofertas_avisos_mensajes;
create policy degasa_ofertas_avisos_msj_sel on degasa_ofertas_avisos_mensajes for select to authenticated
  using (exists (select 1 from degasa_ofertas_avisos a where a.id = aviso_id));
drop policy if exists degasa_ofertas_avisos_msj_ins on degasa_ofertas_avisos_mensajes;
create policy degasa_ofertas_avisos_msj_ins on degasa_ofertas_avisos_mensajes for insert to authenticated
  with check (lower(autor) = lower(coalesce(auth.jwt() ->> 'email', '')) and exists (select 1 from degasa_ofertas_avisos a where a.id = aviso_id));

-- La respuesta de la liga ahora también deja un aviso por cada aceptación (a nombre de quien creó la liga).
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
    if v_cant is not null then
      insert into degasa_ofertas_avisos (tipo, material, lote, condicion, centro, cliente, cantidad, texto, oferta_id, envio_id, creado_por)
      values ('aceptacion', l.material, l.lote, l.condicion, coalesce((select centro_origen from degasa_ofertas where local_id = l.oferta_id), ''),
        l.cliente, v_cant, left(coalesce(p_comentario, ''), 1000), l.oferta_id, e.id, e.creado_por);
    end if;
    n := n + 1;
  end loop;
  if n > 0 and coalesce(p_comentario, '') <> '' then
    update degasa_oferta_envios set comentario_respuesta = left(p_comentario, 1000) where id = e.id;
  end if;
  return n;
end $$;
revoke all on function public.degasa_responder_envio(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.degasa_responder_envio(text, jsonb, text) to service_role;
