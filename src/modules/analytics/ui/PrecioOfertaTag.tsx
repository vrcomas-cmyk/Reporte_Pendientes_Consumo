import { etiquetaCombinacion } from '@/core/enrich';
import { formatCurrency } from '@/lib/utils';
import { useAnalytics } from '../AnalyticsContext';

/** Precio de oferta AUTORIZADO de un material cuando la fila no dice la condición: se nombra la condición; con varias, el menor y cuántas son. */
export function PrecioOfertaTag({ material }: { material: string }) {
  const lista = useAnalytics().preciosAutorizados.deMaterial(material);
  if (!lista.length) return null;
  const orden = [...lista].sort((x, y) => x.precio - y.precio);
  const detalle = orden.map((p) => `${etiquetaCombinacion(p.combinacion)}: ${formatCurrency(p.precio)}`).join('\n');
  return (
    <div className="text-[11px] text-text" title={detalle}>
      Of. {orden.length > 1 ? 'desde ' : ''}{formatCurrency(orden[0]!.precio)}
      <span className="text-text-faint"> · {orden.length > 1 ? `${orden.length} condiciones` : etiquetaCombinacion(orden[0]!.combinacion)}</span>
    </div>
  );
}
