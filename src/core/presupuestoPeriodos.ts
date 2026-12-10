// ---------------------------------------------------------------------------
// presupuestoPeriodos.ts · Presupuesto de un periodo con los filtros que SÍ puede respetar (Comparativo de periodos, Análisis directivo).
// El presupuesto solo existe por mes × región × gerencia × gpo. cliente × gpo. vendedor × sector × grupo de material (ver core/facturacionLibros.ts):
// filtros de material o cliente NO se pueden aplicar — en ese caso se devuelve `aplicable: false` y la UI no muestra presupuesto (nunca lo atribuye a un
// nivel que la fuente no tiene).
// ---------------------------------------------------------------------------
import type { PtoFila } from './facturacionLibros';
import { filtrarPresupuestoDet, ptoPorMes, type FiltroActivo, type ResolverPto } from './ventasPto';

export interface FiltroPresupuesto {
  /** Gerencia de marca: se resuelve por sector (`sectorDeGerente`). */
  gerente?: string;
  sectores?: readonly string[];
  gruposArticulo?: readonly string[];
  /** Grupos de cliente tal como se ven en la página (nombre). Vacío = todos. */
  gruposCliente?: readonly string[];
  /** Hay filtro de material o de cliente: el presupuesto no tiene ese detalle. */
  conFiltroSinPresupuesto?: boolean;
}

export interface ContextoPresupuesto {
  sectorDeGerente: (sector: string, gerente: string) => boolean;
  grupoCliente: (gpoCte: string) => string;
}

export interface PresupuestoFiltrado {
  /** false = hay un filtro que el presupuesto no puede respetar. */
  aplicable: boolean;
  /** Presupuesto por mes (mesKey) que pasa los filtros. */
  porMes: Map<number, number>;
}

const SIN_RESOLVER = (ctx: ContextoPresupuesto): ResolverPto => ({ ejecutivo: (c) => c, grupoCli: (c) => ctx.grupoCliente(c) || c, ventas: () => ({}) });

/** Presupuesto (por mes) de las filas que pasan los filtros. */
export function presupuestoFiltrado(det: readonly PtoFila[], f: FiltroPresupuesto, ctx: ContextoPresupuesto): PresupuestoFiltrado {
  if (f.conFiltroSinPresupuesto || det.length === 0) return { aplicable: !f.conFiltroSinPresupuesto && det.length > 0, porMes: new Map() };
  const activos: FiltroActivo[] = [
    { col: 'sector', values: f.sectores ?? [] },
    { col: 'grupoart', values: f.gruposArticulo ?? [] },
    { col: 'grupocli', values: f.gruposCliente ?? [] },
  ];
  const { filas } = filtrarPresupuestoDet(det, activos, SIN_RESOLVER(ctx), { sectorPasa: f.gerente ? (s) => ctx.sectorDeGerente(s, f.gerente!) : undefined });
  return { aplicable: true, porMes: ptoPorMes(filas, -Infinity, Infinity) };
}

/** Suma del presupuesto en `lo..hi` (mesKey, inclusive). `null` si no hay ningún mes con presupuesto en el rango (≠ 0: dato faltante). */
export function presupuestoEnRango(p: PresupuestoFiltrado, lo: number, hi: number): number | null {
  if (!p.aplicable) return null;
  let total = 0;
  let hay = false;
  p.porMes.forEach((monto, k) => { if (k >= lo && k <= hi) { total += monto; hay = true; } });
  return hay ? total : null;
}

/** Cumplimiento = venta ÷ presupuesto; null sin presupuesto. */
export const cumplimiento = (venta: number, presupuesto: number | null): number | null => (presupuesto && presupuesto > 0 ? venta / presupuesto : null);
