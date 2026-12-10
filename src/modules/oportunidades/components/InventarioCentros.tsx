import { Fragment, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn, formatFechaCaducidad, formatNumber } from '@/lib/utils';
import { centroVacio, totalCentros, type FilaCentro } from '@/core/inventarioPorCentro';
import { loteVencido } from '@/core/invCondicionLibros';
import { fechaLocalDeIso } from '@/core/ajusteCaducidad';
import { etiquetaAlmacen } from '@/lib/nombres';
import { useNombresStore } from '@/store/nombresStore';
import { buildFromInventarioMaterial } from '@/services/solicitudService';
import { useSolicitarDialog } from '@/modules/solicitudes/useSolicitarDialog';
import { SolicitarDialog } from '@/modules/solicitudes/SolicitarDialog';
import { SolicitarContextMenu } from '@/modules/solicitudes/SolicitarContextMenu';
import { usePanelStore } from '@/store/panelStore';
import type { Analytics } from '@/modules/analytics/AnalyticsContext';

const TH = 'px-3 py-1.5 text-right font-medium';
const TD = 'px-3 py-2 text-right align-middle font-mono tabular-nums';
/** Separa los grupos de columnas: disponible · aparte · demanda. */
const GRUPO = 'border-l border-border';
/** La columna Centro se queda a la vista al desplazar en pantallas angostas. */
const FIJA = 'sticky left-0 z-10 px-3 text-left';
const num = (n: number) => (n ? formatNumber(n) : <span className="text-text-faint">0</span>);
const meses = (c: number | null) => (c === null ? <span className="text-text-faint">NA</span> : formatNumber(Math.round(c * 10) / 10));

function estadoLote(l: FilaCentro['lotes'][number]): { texto: string; cls: string } {
  if (loteVencido({ fecha: fechaLocalDeIso(l.fechaCaducidad ?? '') })) return { texto: 'Vencido', cls: 'text-danger' };
  if (l.motivo) return { texto: 'Corta caducidad', cls: 'text-warning' };
  return { texto: 'Vigente', cls: 'text-text-muted' };
}

/** Inventario de un material con un renglón por centro; al abrirlo salen sus lotes. Clic derecho en el renglón = Solicitar. */
export function InventarioCentros({ a, material, filas, calculando }: { a: Analytics; material: string; filas: FilaCentro[]; calculando: boolean }) {
  const nombres = useNombresStore((s) => s.centros);
  const nombresAlm = useNombresStore((s) => s.almacenes);
  const push = usePanelStore((s) => s.push);
  const solicitar = useSolicitarDialog();
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set());
  const [verVacios, setVerVacios] = useState(false);
  // El 1031 (hub) se muestra siempre, aunque esté en cero.
  const ocultable = (f: FilaCentro) => f.centro !== '1031' && centroVacio(f);
  const vacios = filas.filter(ocultable).length;
  const visibles = verVacios ? filas : filas.filter((f) => !ocultable(f));
  const total = totalCentros(filas);
  const alternar = (c: string) => setAbiertos((s) => { const n = new Set(s); if (!n.delete(c)) n.add(c); return n; });
  const pedirDrp = (f: FilaCentro) => solicitar.abrir(buildFromInventarioMaterial(material, f.centro, '1030', f.alm1030, a.enrich));

  return (
    <section>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Inventario por centro</h3>
        {vacios > 0 && (
          <button type="button" onClick={() => setVerVacios((v) => !v)} className="text-xs text-accent hover:underline">
            {verVacios ? 'Ocultar centros sin movimiento' : `Mostrar ${vacios} centro(s) sin movimiento`}
          </button>
        )}
      </div>
      <p className="mb-2 max-w-[75ch] text-xs text-text-muted">Clic en un centro para ver sus lotes; clic derecho para solicitar. El total disponible suma los almacenes 1030, 1031 y 1060.</p>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="bg-bg-inset text-xs text-text-muted">
            <tr className="text-[11px]">
              <th rowSpan={2} className={cn(FIJA, 'bg-bg-inset py-1.5 align-bottom font-medium')}>Centro</th>
              <th colSpan={4} className={cn(GRUPO, 'px-3 pt-2 text-center font-semibold text-text')}>Disponible para surtir</th>
              <th colSpan={2} className={cn(GRUPO, 'px-3 pt-2 text-center font-semibold text-text')}>Aparte</th>
              <th colSpan={3} className={cn(GRUPO, 'px-3 pt-2 text-center font-semibold text-text')}>Demanda</th>
            </tr>
            <tr>
              <th className={cn(TH, GRUPO, 'text-text')}>Total</th>
              {['1030', '1031', '1060'].map((al) => <th key={al} className={TH} title={etiquetaAlmacen(al, nombresAlm)}>Alm {al}</th>)}
              <th className={cn(TH, GRUPO)} title={`${etiquetaAlmacen('1032', nombresAlm)} · corta caducidad`}>Alm 1032</th>
              <th className={TH}>Tránsito</th>
              <th className={cn(TH, GRUPO)}>Pendiente</th>
              <th className={TH} title="Consumo promedio mensual, 12 meses cerrados">Consumo/mes</th>
              <th className={TH} title="Meses que alcanza el disponible al consumo promedio">Meses</th>
            </tr>
          </thead>
          <tbody>
            {visibles.length === 0 && <tr><td colSpan={10} className="px-2 py-4 text-center text-text-muted">Ningún centro tiene inventario, tránsito ni pendiente de este material.</td></tr>}
            {visibles.map((f) => {
              const abierto = abiertos.has(f.centro);
              const falta = f.pendiente > f.disponible;
              return (
                <Fragment key={f.centro}>
                  <SolicitarContextMenu label={`${material} · Centro ${f.centro}`} onSolicitar={() => pedirDrp(f)} copyItems={[{ label: 'Centro', value: f.centro }]}>
                    <tr onClick={() => alternar(f.centro)} className="group cursor-pointer border-t border-border hover:bg-bg-inset">
                      <td className={cn(FIJA, 'py-2 group-hover:bg-bg-inset', abierto ? 'bg-bg-inset' : 'bg-bg-elevated')}>
                        <button type="button" aria-expanded={abierto} className="flex items-center gap-2 text-left">
                          {abierto ? <ChevronDown className="size-3.5 shrink-0" /> : <ChevronRight className="size-3.5 shrink-0" />}
                          <span className="min-w-0">
                            <span className="block whitespace-nowrap font-semibold">
                              <span className="font-mono">{f.centro}</span>
                              {nombres[f.centro] && <span className="ml-1.5 font-normal">{nombres[f.centro]}</span>}
                            </span>
                            <span className="block text-[11px] text-text-muted">{f.lotes.length === 1 ? '1 lote' : `${f.lotes.length} lotes`}</span>
                          </span>
                        </button>
                      </td>
                      <td className={cn(TD, GRUPO, 'text-[15px] font-semibold', f.disponible > 0 && 'text-success')}>{num(f.disponible)}</td>
                      <td className={cn(TD, 'text-text-muted')}>{num(f.alm1030)}</td>
                      <td className={cn(TD, 'text-text-muted')}>{num(f.alm1031)}</td>
                      <td className={cn(TD, 'text-text-muted')}>{num(f.alm1060)}</td>
                      <td className={cn(TD, GRUPO, f.alm1032 > 0 && 'text-warning')}>{num(f.alm1032)}</td>
                      <td className={TD}>{num(f.transito)}</td>
                      <td className={cn(TD, GRUPO, falta && 'font-semibold text-danger')} title={falta ? 'El pendiente supera al disponible de este centro' : undefined}>{num(f.pendiente)}</td>
                      <td className={TD}>{calculando ? '…' : num(Math.round(f.promedio))}</td>
                      <td className={TD}>{calculando ? '…' : meses(f.cobertura)}</td>
                    </tr>
                  </SolicitarContextMenu>
                  {abierto && (
                    <tr className="border-t border-border bg-bg">
                      <td colSpan={10} className="py-3 pl-9 pr-3">
                        {f.lotes.length === 0 ? <p className="text-xs text-text-muted">La hoja de lotes no trae lotes de este centro.</p> : (
                          <table className="w-full max-w-3xl text-xs tabular-nums">
                            <thead className="text-text-faint">
                              <tr><th className="py-1 text-left font-medium">Lote</th><th className="text-left font-medium">Almacén</th><th className="text-left font-medium">Caducidad</th><th className="text-left font-medium">Estado</th><th className="text-right font-medium">Libre</th><th className="text-right font-medium">Bloqueado</th></tr>
                            </thead>
                            <tbody>
                              {f.lotes.map((l, i) => {
                                const e = estadoLote(l);
                                return (
                                  <tr key={`${l.lote}-${l.almacen}-${i}`} className="border-t border-border/60">
                                    <td className="py-1"><button type="button" className="font-mono text-accent hover:underline" onClick={() => push({ type: 'lote', material, lote: l.lote })}>{l.lote || 'NA'}</button></td>
                                    <td>{etiquetaAlmacen(l.almacen, nombresAlm)}</td>
                                    <td>{formatFechaCaducidad(l.fechaCaducidad)}</td>
                                    <td className={e.cls}>{e.texto}</td>
                                    <td className="text-right font-mono">{formatNumber(l.cantidadDisp)}</td>
                                    <td className="text-right font-mono">{formatNumber(l.bloqueado)}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot className="border-t-2 border-border bg-bg-inset text-sm font-semibold">
            <tr>
              <td className={cn(FIJA, 'bg-bg-inset py-2')}>Total</td>
              <td className={cn(TD, GRUPO, 'text-[15px]')}>{num(total.disponible)}</td>
              <td className={TD}>{num(total.alm1030)}</td>
              <td className={TD}>{num(total.alm1031)}</td>
              <td className={TD}>{num(total.alm1060)}</td>
              <td className={cn(TD, GRUPO)}>{num(total.alm1032)}</td>
              <td className={TD}>{num(total.transito)}</td>
              <td className={cn(TD, GRUPO)}>{num(total.pendiente)}</td>
              <td className={TD}>{calculando ? '…' : num(Math.round(total.promedio))}</td>
              <td className={TD}>{calculando ? '…' : meses(total.cobertura)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <SolicitarDialog draft={solicitar.dialogDraft} loteOptions={solicitar.dialogLoteOptions} onClose={solicitar.cerrar} />
    </section>
  );
}
