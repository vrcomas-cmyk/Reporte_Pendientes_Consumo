import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { EmptyState } from '@/components/feedback/EmptyState';
import { exportXlsx, stamp } from '@/lib/exportXlsx';
import { formatCurrency, formatNumber } from '@/lib/utils';
import { matchesQuery } from '@/modules/analytics/helpers';
import { useConocimientoStore } from '@/store/conocimientoStore';
import { ESTATUS_OFERTA } from '@/core/types';

/** Pestaña «Histórico»: cada cambio de estatus de cada oferta, quién lo hizo y cuándo. */
export function Historico() {
  const ofertas = useConocimientoStore((s) => s.ofertas);
  const [q, setQ] = useState('');
  const todos = useMemo(() => ofertas.flatMap((o) => (o.historial ?? []).map((h) => ({
    at: h.at, estatus: ESTATUS_OFERTA.find((x) => x.key === h.estatus)?.label ?? h.estatus, por: h.por, cliente: o.razonSocial || o.dest,
    ejecutivo: o.ejecutivo ?? '', pedido: o.pedido ?? '', material: o.material, lote: h.lote || o.lote || '', cantidad: h.cantidad ?? o.cantidadOfertada,
    precio: o.precioOfertado, comentario: h.comentario ?? '',
  }))).sort((x, y) => y.at.localeCompare(x.at)), [ofertas]);
  const filas = q ? todos.filter((f) => matchesQuery(q, `${f.cliente} ${f.ejecutivo} ${f.pedido} ${f.material} ${f.lote} ${f.estatus} ${f.por}`)) : todos;
  if (!todos.length) return <EmptyState title="Sin movimientos" description="Aquí queda cada oferta registrada, aceptada o rechazada." />;
  return (
    <div className="flex flex-col gap-3 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente, ejecutivo, material, estatus…" className="max-w-xs" />
        <span className="text-xs text-text-faint">{filas.length} de {todos.length}{filas.length > 300 ? ' · se muestran 300' : ''}</span>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => void exportXlsx(`Historico_ofertas_${stamp()}.xlsx`, filas, 'Histórico')}><Download className="size-4" /> Excel</Button>
      </div>
      <Table wrapperClassName="rounded-lg border border-border">
        <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Estatus</TableHead><TableHead>Cliente / Ejecutivo</TableHead><TableHead>Material · Lote</TableHead><TableHead className="text-right">Cantidad · Precio</TableHead><TableHead>Registró</TableHead></TableRow></TableHeader>
        <TableBody>
          {filas.slice(0, 300).map((f, i) => (
            <TableRow key={i}>
              <TableCell>{new Date(f.at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}</TableCell>
              <TableCell>{f.estatus}</TableCell>
              <TableCell>{f.cliente}<div className="text-[11px] text-text-faint">{f.ejecutivo}{f.pedido ? ` · pedido ${f.pedido}` : ''}</div></TableCell>
              <TableCell>{f.material}<div className="text-[11px] text-text-faint">{f.lote}</div></TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(f.cantidad)}<div className="text-[11px] text-text-faint">{formatCurrency(f.precio)}</div></TableCell>
              <TableCell>{f.por}{f.comentario && <div className="text-[11px] text-text-faint">{f.comentario}</div>}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
