-- Registro de cada vez que un envío se compartió (WhatsApp, correo, liga copiada): [{canal, por, at}]. Seguro de repetir.
alter table degasa_oferta_envios add column if not exists avisos jsonb not null default '[]'::jsonb;
