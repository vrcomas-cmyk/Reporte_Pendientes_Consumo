import { useState } from 'react';
import { Check, Link2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { etiquetaCombinacion } from '@/core/enrich';
import { analisisPrecio, precioValido } from '@/core/politicaPrecios';
import { formatCurrency, formatFraccion, formatNumber } from '@/lib/utils';
import { resolverPropuestas, type Propuesta } from '@/services/preciosService';
import { toast } from '@/store/toastStore';
import type { Analytics } from '@/modules/analytics/AnalyticsContext';
import type { useFiltroPropuestas } from './useFiltroPropuestas';

/** Bandeja del director: ajustar precios viendo el margen al instante y autorizar o rechazar varios a la vez; lo no marcado queda en revisión. */
export function PorAutorizar({ a, filtro, isAdmin, email, costoVisible, inventarioDe, onResuelto }: {
  a: Analytics; filtro: ReturnType<typeof useFiltroPropuestas>; isAdmin: boolean; email: string; costoVisible: boolean;
  /** Existencia actual de ese material + condición (0 si no se conoce). */
  inventarioDe: (p: Propuesta) => number;
  onResuelto: () => Promise<void> | void;
}) {
  const [ajuste, setAjuste] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [confirmar, setConfirmar] = useState<'autorizado' | 'rechazado' | null>(null);
  const [comentario, setComentario] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const precioDe = (p: Propuesta) => { const t = ajuste[p.id]; return t != null && t !== '' ? Number(t) : p.precioPropuesto; };
  const visibles = filtro.visibles;
  // Solo cuenta lo marcado que se ve: nunca se resuelve algo oculto por un filtro.
  const marcadas = visibles.filter((p) => sel.has(p.id));
  const invalidas = marcadas.filter((p) => !precioValido(precioDe(p), p.costoAlEnviar));
  const resumen = (marcadas.length ? marcadas : visibles).reduce((r, p) => {
    const precio = precioDe(p);
    if (!precioValido(precio, p.costoAlEnviar)) return r;
    const inv = inventarioDe(p);
    return { venta: r.venta + precio * inv, ganancia: r.ganancia + (precio - p.costoAlEnviar) * inv, margen: r.margen + (precio - p.costoAlEnviar) / precio, n: r.n + 1 };
  }, { venta: 0, ganancia: 0, margen: 0, n: 0 });

  const marcar = (id: string, si: boolean) => { setConfirmar(null); setSel((s) => { const n = new Set(s); if (si) n.add(id); else n.delete(id); return n; }); };
  const todas = visibles.length > 0 && marcadas.length === visibles.length;

  async function resolver(lista: Propuesta[], estado: 'autorizado' | 'rechazado') {
    setOcupado(true);
    try {
      const precios = Object.fromEntries(lista.map((p) => [p.id, precioDe(p)]));
      await resolverPropuestas(lista, estado, email, { precios, comentario: comentario.trim() || undefined });
      toast.success(estado === 'autorizado' ? 'Autorizado' : 'Rechazado', `${lista.length} precio(s).`);
      setSel(new Set()); setComentario(''); setConfirmar(null);
    } catch (e) {
      toast.error('No se pudo resolver', e instanceof Error ? e.message : String(e));
    } finally {
      await onResuelto();
      setOcupado(false);
    }
  }

  async function copiarLiga() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/precios?tab=aut`);
      toast.success('Liga copiada', 'El director entra con su cuenta (rol Director) y llega a «Por autorizar».');
    } catch { toast.error('No se pudo copiar la liga'); }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        {costoVisible && (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm" aria-live="polite">
            {[
              [marcadas.length ? 'Marcados' : 'A la vista', formatNumber(marcadas.length || visibles.length)],
              ['Margen promedio', resumen.n ? formatFraccion(resumen.margen / resumen.n) : '—'],
              ['Ganancia si se vende el inventario', formatCurrency(resumen.ganancia)],
              ['Venta', formatCurrency(resumen.venta)],
            ].map(([t, v]) => <div key={t}><dt className="text-[11px] text-text-faint">{t}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
          </dl>
        )}
        <Button size="sm" variant="outline" className="ml-auto" onClick={copiarLiga}><Link2 className="size-4" /> Copiar liga para el director</Button>
      </div>
      {filtro.barra}
      {isAdmin && marcadas.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-sm">
          {confirmar ? (
            <>
              <span className="font-medium">¿{confirmar === 'autorizado' ? 'Autorizar' : 'Rechazar'} {marcadas.length} precio(s)?</span>
              <input aria-label="Comentario (opcional)" placeholder="Comentario (opcional)" value={comentario} onChange={(e) => setComentario(e.target.value)} className="h-8 w-64 rounded border border-border bg-bg px-2" />
              <Button size="sm" disabled={ocupado} onClick={() => void resolver(marcadas, confirmar)}>Sí, confirmar</Button>
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => setConfirmar(null)}>Cancelar</Button>
            </>
          ) : (
            <>
              <Button size="sm" disabled={ocupado || invalidas.length > 0} onClick={() => setConfirmar('autorizado')}><Check className="size-4" /> Autorizar {marcadas.length}</Button>
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => setConfirmar('rechazado')}><X className="size-4" /> Rechazar {marcadas.length}</Button>
              <span className="text-xs text-text-muted">{invalidas.length ? `${invalidas.length} no superan el costo: corrígelos o desmárcalos.` : 'Lo que no marques se queda en revisión.'}</span>
            </>
          )}
        </div>
      )}
      {!visibles.length ? <p className="py-6 text-center text-sm text-text-muted">Ningún renglón coincide con la búsqueda o los filtros.</p> : (
        <Table wrapperClassName="max-h-[70vh] rounded-lg border border-border">
          <TableHeader className="sticky top-0 z-20 bg-bg-elevated shadow-[0_1px_0_var(--border)]">
            <TableRow>
              {isAdmin && <TableHead className="w-8"><input type="checkbox" aria-label="Marcar todos los visibles" checked={todas} onChange={() => { setConfirmar(null); setSel(todas ? new Set() : new Set(visibles.map((p) => p.id))); }} /></TableHead>}
              {filtro.th('material', 'Material')}{filtro.th('sector', 'Sector / Grupo')}{filtro.th('condicion', 'Condición')}
              {costoVisible && filtro.th('costo', 'Costo', true)}{filtro.th('base', 'Base', true)}{filtro.th('calculado', 'Calculado', true)}
              {filtro.th('precio', 'Precio', true)}{filtro.th('margen', 'Margen', true)}
              {costoVisible && <TableHead className="text-right" title="(Precio − costo) × existencia actual">Ganancia</TableHead>}
              {filtro.th('descuento', 'Descuento', true)}{filtro.th('cede', 'Cede del margen', true)}{filtro.th('solicito', 'Solicitó')}<TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map((p) => {
              const precio = precioDe(p);
              const mal = !precioValido(precio, p.costoAlEnviar);
              const an = p.baseAlEnviar ? analisisPrecio(precio, p.baseAlEnviar, p.costoAlEnviar) : null;
              const inv = inventarioDe(p);
              return (
                <TableRow key={p.id}>
                  {isAdmin && <TableCell><input type="checkbox" aria-label={`Marcar ${p.material}`} checked={sel.has(p.id)} onChange={(e) => marcar(p.id, e.target.checked)} /></TableCell>}
                  <TableCell><div className="font-mono text-xs">{p.material}</div><div className="max-w-64 truncate text-[11px] text-text-faint">{a.enrich.matTexto(p.material)}</div></TableCell>
                  <TableCell className="text-xs"><div>{a.enrich.matSector(p.material)}</div><div className="text-text-faint">{a.enrich.matGrupo(p.material)}</div></TableCell>
                  <TableCell>{etiquetaCombinacion(p.condicion)}</TableCell>
                  {costoVisible && <TableCell className="text-right tabular-nums">{formatCurrency(p.costoAlEnviar)}</TableCell>}
                  <TableCell className="text-right tabular-nums">{p.baseAlEnviar ? formatCurrency(p.baseAlEnviar) : '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(p.precioCalculado)}</TableCell>
                  <TableCell className="text-right">
                    {isAdmin ? (
                      <input aria-label={`Precio a autorizar ${p.material}`} inputMode="decimal" title={mal ? 'Debe ser mayor al costo' : undefined}
                        className={`w-24 rounded border bg-bg px-1 py-0.5 text-right tabular-nums ${mal ? 'border-danger text-danger' : 'border-border'}`} value={ajuste[p.id] ?? p.precioPropuesto.toFixed(2)}
                        onChange={(e) => setAjuste((s) => ({ ...s, [p.id]: e.target.value }))} />
                    ) : <span className="tabular-nums">{formatCurrency(p.precioPropuesto)}</span>}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{!mal ? formatFraccion((precio - p.costoAlEnviar) / precio) : '—'}</TableCell>
                  {costoVisible && <TableCell className="text-right tabular-nums">{!mal && inv > 0 ? formatCurrency((precio - p.costoAlEnviar) * inv) : '—'}</TableCell>}
                  <TableCell className="text-right tabular-nums">{an && !mal ? formatFraccion(an.descuento) : '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{an && !mal ? formatFraccion(an.cede) : '—'}</TableCell>
                  <TableCell className="text-xs">{p.solicitadoPor}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {isAdmin ? (
                      <>
                        <Button size="sm" variant="outline" disabled={ocupado || mal} onClick={() => void resolver([p], 'autorizado')}><Check className="size-4" /> Autorizar</Button>{' '}
                        <Button size="sm" variant="outline" disabled={ocupado} onClick={() => void resolver([p], 'rechazado')}><X className="size-4" /> Rechazar</Button>
                      </>
                    ) : <span className="text-xs text-text-faint">Pendiente de autorización</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </>
  );
}
