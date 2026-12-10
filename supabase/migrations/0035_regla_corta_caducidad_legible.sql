-- La regla de corta caducidad (Administración) debe leerla cualquier usuario autenticado para que todos calculen igual; escribirla sigue siendo solo de administradores.
-- No es secreta (meses, almacenes y excepciones por material). Seguro de re-ejecutar.
insert into degasa_connectors (key, label, value) values
  ('filtros_regla_corta_caducidad', 'Filtros · Regla de corta caducidad', '{"meses":12,"almacenes":["1032"],"mesesPrecio":12,"sinFechaPide":true,"excepciones":[]}')
on conflict (key) do nothing;

drop policy if exists degasa_connectors_read on degasa_connectors;
create policy degasa_connectors_read on degasa_connectors for select to authenticated
  using (degasa_is_admin() or key in ('filtros_grupos_excluidos', 'filtros_regla_corta_caducidad'));
