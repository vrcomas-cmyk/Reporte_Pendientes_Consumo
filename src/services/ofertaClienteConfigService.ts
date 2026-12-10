import { useEffect, useState } from 'react';
import { listConnectors, setConnectorValue } from '@/services/permissionsService';
import { CONFIG_BASE, leerConfigOferta, type ConfigOfertaCliente } from '@/core/ofertaCliente';

const KEY = 'filtros_ofertas_cliente';

export async function loadConfigOferta(forzar = false): Promise<ConfigOfertaCliente> {
  const rows = await listConnectors({ forzar });
  return leerConfigOferta(rows.find((r) => r.key === KEY)?.value);
}

// Al guardar, todas las pantallas que leen la configuración se actualizan al instante (la lista de excluidos, p. ej.).
const oyentes = new Set<(c: ConfigOfertaCliente) => void>();

export async function saveConfigOferta(cfg: ConfigOfertaCliente, por: string): Promise<void> {
  await setConnectorValue(KEY, JSON.stringify(cfg), por, 'Filtros · Ofertas al cliente');
  oyentes.forEach((f) => f(cfg));
}

export function useConfigOferta(): ConfigOfertaCliente {
  const [cfg, setCfg] = useState(CONFIG_BASE);
  useEffect(() => {
    let vivo = true;
    void loadConfigOferta().then((c) => { if (vivo) setCfg(c); }).catch(() => undefined);
    const f = (c: ConfigOfertaCliente) => setCfg(c);
    oyentes.add(f);
    return () => { vivo = false; oyentes.delete(f); };
  }, []);
  return cfg;
}
