-- Rol que SOLO autoriza precios (el director): puede aceptar, ajustar o rechazar lo que está «enviado», sin ser administrador.
-- Seguro de re-ejecutar.

alter table degasa_roles add column if not exists autoriza_precios boolean not null default false;

create or replace function degasa_autoriza_precios()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select r.is_admin or r.autoriza_precios
    from degasa_allowed_users u
    join degasa_roles r on r.id = u.role_id
    where lower(u.email) = lower(auth.jwt() ->> 'email')
    limit 1
  ), false);
$$;
revoke all on function degasa_autoriza_precios() from public, anon;
grant execute on function degasa_autoriza_precios() to authenticated;

drop policy if exists degasa_precio_propuesta_autoriza on degasa_precio_propuesta;
create policy degasa_precio_propuesta_autoriza on degasa_precio_propuesta for update to authenticated
  using (estado = 'enviado' and degasa_autoriza_precios())
  with check (estado in ('autorizado','rechazado') and autorizado_por = (auth.jwt() ->> 'email') and degasa_autoriza_precios());

-- La política no limita columnas: quien no es administrador solo puede cambiar el precio y los datos de la resolución.
create or replace function degasa_precio_solo_resolucion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  libres text[] := array['estado','precio_propuesto','precio_enviado','autorizado_por','autorizado_en','comentario','archivo_autorizacion'];
begin
  if old.estado = 'enviado' and new.estado in ('autorizado','rechazado') and not degasa_is_admin()
     and (to_jsonb(new) - libres) is distinct from (to_jsonb(old) - libres) then
    raise exception 'Al autorizar solo se puede cambiar el precio y el comentario.';
  end if;
  return new;
end $$;
drop trigger if exists degasa_precio_solo_resolucion on degasa_precio_propuesta;
create trigger degasa_precio_solo_resolucion before update on degasa_precio_propuesta
  for each row execute function degasa_precio_solo_resolucion();

-- Rol listo para asignar: ve únicamente Precios.
insert into degasa_roles (name, autoriza_precios)
select 'Director', true where not exists (select 1 from degasa_roles where name = 'Director');
insert into degasa_permissions (subject_type, subject_id, module_key, scope, item_key, allowed)
select 'role', r.id::text, 'precios', 'module', '', true from degasa_roles r where r.name = 'Director'
on conflict (subject_type, subject_id, module_key, scope, item_key) do nothing;
