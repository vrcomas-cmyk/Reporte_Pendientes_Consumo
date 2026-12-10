-- «Mis ofertas» (ejecutivos): registra el módulo y limita cada envío a quien lo creó. El administrador sigue viendo todo.
-- Idempotente. La función pública `oferta-publica` usa service role y no cambia.
insert into degasa_modules (key, label, sort_order) values ('mis-ofertas', 'Mis ofertas', 18)
on conflict (key) do nothing;

drop policy if exists degasa_oferta_envios_rw on degasa_oferta_envios;
create policy degasa_oferta_envios_rw on degasa_oferta_envios for all to authenticated
  using ((select public.degasa_is_allowed()) and ((select public.degasa_is_admin()) or lower(creado_por) = lower(coalesce(auth.jwt() ->> 'email', ''))))
  with check ((select public.degasa_is_allowed()) and ((select public.degasa_is_admin()) or lower(creado_por) = lower(coalesce(auth.jwt() ->> 'email', ''))));

drop policy if exists degasa_oferta_envio_lineas_rw on degasa_oferta_envio_lineas;
create policy degasa_oferta_envio_lineas_rw on degasa_oferta_envio_lineas for all to authenticated
  using ((select public.degasa_is_allowed()) and exists (select 1 from degasa_oferta_envios e where e.id = envio_id))
  with check ((select public.degasa_is_allowed()) and exists (select 1 from degasa_oferta_envios e where e.id = envio_id));
