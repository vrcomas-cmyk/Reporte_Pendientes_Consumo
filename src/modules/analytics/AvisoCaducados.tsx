import { TriangleAlert, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exportXlsx, stamp } from '@/lib/exportXlsx';
import { formatFechaCaducidad, formatNumber } from '@/lib/utils';
import { useAnalytics } from './AnalyticsContext';

/** Lotes ya caducados que siguen con existencia: no se muestran ni se ofrecen; hay que bloquearlos en SAP o cancelarlos. */
export function AvisoCaducados() {
  const { lotesCaducados } = useAnalytics();
  if (!lotesCaducados.length) return null;
  const accion = (libre: number) => (libre > 0 ? 'Bloquear en SAP o dar de baja' : 'Ya sin libre: cancelar o dar de baja');
  const porBloquear = lotesCaducados.filter((l) => l.libre > 0).length;
  const descargar = () => void exportXlsx(`Lotes_caducados_${stamp()}.xlsx`, lotesCaducados.map((l) => ({
    Material: l.material, Descripción: l.textoBreve, Centro: l.centro, Almacén: l.almacen, Lote: l.lote, Caducidad: l.fechaCaducidad ?? '',
    'Libre utilización': l.libre, Tránsito: l.transito, Bloqueado: l.bloqueado, Acción: accion(l.libre),
  })), 'Caducados');
  return (
    <details className="rounded-lg border border-warning/40 bg-warning/10 text-sm">
      <summary className="cursor-pointer px-3 py-2 font-medium">
        <TriangleAlert className="mr-1.5 inline size-4 text-warning" />
        {formatNumber(lotesCaducados.length)} lote(s) caducados con existencia · {formatNumber(porBloquear)} aún en libre utilización
      </summary>
      <div className="border-t border-warning/40 p-3 text-xs">
        <p className="mb-2">No se muestran ni se ofrecen. Bloquéalos en SAP o cancélalos.</p>
        <Button size="sm" variant="outline" onClick={descargar}><Download className="size-4" /> Descargar lista</Button>
        <ul className="mt-2 max-h-60 divide-y divide-border overflow-y-auto">
          {lotesCaducados.map((l, i) => (
            <li key={i} className="py-1">
              <span className="font-mono font-semibold">{l.material}</span> {l.textoBreve} · centro {l.centro}/{l.almacen} · lote {l.lote} · caducó {formatFechaCaducidad(l.fechaCaducidad ?? '')} · libre {formatNumber(l.libre)}, bloqueado {formatNumber(l.bloqueado)}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
