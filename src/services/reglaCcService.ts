import { listConnectors, setConnectorValue } from '@/services/permissionsService';
import { leerReglaCc, type ReglaCc } from '@/core/reglaCortaCaducidad';

/** La regla vive como una fila de `degasa_connectors` (mismo patrón que los grupos excluidos); el prefijo `filtros_` la oculta del listado de Conectores. */
const KEY = 'filtros_regla_corta_caducidad';

export async function loadReglaCc(forzar = false): Promise<ReglaCc> {
  const rows = await listConnectors({ forzar });
  return leerReglaCc(rows.find((r) => r.key === KEY)?.value);
}

export async function saveReglaCc(regla: ReglaCc, updatedBy: string): Promise<void> {
  await setConnectorValue(KEY, JSON.stringify(regla), updatedBy, 'Filtros · Regla de corta caducidad');
}
