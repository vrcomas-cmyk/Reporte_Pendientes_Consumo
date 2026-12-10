-- Datos comerciales de cada renglón enviado (sección, ahorro, 2x1, meses; nunca costo) y configuración de etiquetas / 2x1. Seguro de repetir.
alter table degasa_oferta_envio_lineas add column if not exists extra jsonb not null default '{}'::jsonb;

insert into degasa_connectors (key, label, value) values ('filtros_ofertas_cliente', 'Filtros · Ofertas al cliente', '{}')
on conflict (key) do nothing;
drop policy if exists degasa_connectors_read on degasa_connectors;
create policy degasa_connectors_read on degasa_connectors for select to authenticated
  using (degasa_is_admin() or key in ('filtros_grupos_excluidos', 'filtros_regla_corta_caducidad', 'filtros_envio_centros_compartidos', 'filtros_ofertas_cliente'));
