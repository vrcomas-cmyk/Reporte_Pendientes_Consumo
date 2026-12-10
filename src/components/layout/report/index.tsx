import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ChevronDown, CircleHelp, Download, Settings2, SlidersHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { ClearFiltersButton } from '@/modules/analytics/ui';
import { usePersistedState } from '@/hooks/usePersistedState';
import { cn, formatCurrency, formatDelta } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Piezas de layout COMUNES de los reportes (Seg. de pedidos, Facturación, Inventario · Disponibilidad, Inv con Condición):
//   ReportPage → PageHeader (+ ExportButton) → KpiStrip → FilterBar (+ FilterSelect) → tabla → CollapsibleCard…
// Así las 4 vistas comparten estructura, espaciado, orden de filtros y altura de tabla.
// ---------------------------------------------------------------------------

/** Alto único de la tabla principal de los reportes: lo que queda de la ventana bajo la barra de filtros (`--alto-tabla`, que mide `FilterBar`),
 * para que al bajar la página los encabezados no queden tapados por la barra fija. */
export const ALTURA_TABLA = 'h-[var(--alto-tabla,max(20rem,calc(100dvh-13rem)))]';

/** Alto mínimo útil de la tabla en ventanas muy bajas. */
const ALTO_MINIMO_TABLA = 240;

/** Publica en la raíz del reporte el alto disponible bajo la barra fija; se recalcula si la barra crece (chips, «Más filtros») o cambia la ventana. */
function useAltoTabla(barra: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = barra.current;
    const pagina = el?.closest<HTMLElement>('[data-reporte]');
    if (!el || !pagina || typeof ResizeObserver === 'undefined') return;
    const medir = () => {
      const css = getComputedStyle(pagina);
      const libre = pagina.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - el.offsetHeight - (parseFloat(css.rowGap) || 0);
      pagina.style.setProperty('--alto-tabla', `${Math.max(ALTO_MINIMO_TABLA, Math.floor(libre))}px`);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    ro.observe(pagina);
    return () => { ro.disconnect(); pagina.style.removeProperty('--alto-tabla'); };
  }, [barra]);
}

/** Raíz de un reporte: columna con scroll, mismo padding y separación en todas las vistas. */
export function ReportPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div data-reporte className={cn('flex h-full flex-col gap-3 overflow-y-auto p-3 sm:p-5', className)}>{children}</div>;
}

/** Encabezado estándar: título, subtítulo/contador y acciones (Columnas, Vistas, Exportar…) a la derecha. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    // En móvil el título y las acciones se apilan (antes competían por el ancho y las acciones se desbordaban).
    <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-xl font-semibold sm:text-2xl">{title}</h1>
        {subtitle != null && <p className="text-sm text-text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">{actions}</div>}
    </div>
  );
}

/** Botón "Exportar a Excel" (mismo texto, tamaño e ícono en todos los reportes). */
export function ExportButton({ onClick, label = 'Exportar a Excel' }: { onClick: () => void; label?: string }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      <Download className="mr-1 size-3.5" />{label}
    </Button>
  );
}

/** Tira de KPIs: el dato principal (hero) primero y más grande, 3-4 de apoyo y, a un lado, el ranking. */
export function KpiStrip({ hero, children, aside }: { hero?: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-stretch gap-3">
      {hero}
      {children && <div className="inline-grid grid-cols-2 gap-2 lg:grid-cols-3">{children}</div>}
      {aside}
    </div>
  );
}

/** Envoltorio que deja los filtros siempre visibles (pegados arriba al hacer scroll de la página), en tamaño compacto. */
export function FiltrosFijos({ children }: { children: ReactNode }) {
  return <div className="sticky top-0 z-20 -mx-3 -mt-1 flex shrink-0 flex-col gap-1.5 border-b border-border bg-bg px-3 py-1.5 text-[13px] shadow-sm sm:-mx-5 sm:px-5">{children}</div>;
}

/** Barra de filtros estándar, con zonas fijas para que cada cosa esté siempre en el mismo lugar:
 *   arriba  → [Ver: vista] búsqueda · filtros principales · Más filtros ……… Columnas · Vistas · Opciones · Cómo usar
 *   abajo   → Filtrar por columna · chips activos · Limpiar filtros */
export function FilterBar({ vista, search, children, onClear, zoom, chips, columnFilters, mas, masActivos = 0, tools, opciones, ayuda }: {
  /** Cambia QUÉ se ve (por material / por lote, agrupado…): va primero. */
  vista?: ReactNode;
  search?: ReactNode;
  /** Filtros ESENCIALES de la vista (siempre a la vista): grupo de cliente, periodo… */
  children?: ReactNode;
  /** Filtros secundarios: van en el panel «Más filtros» (con el número de activos) para no saturar la barra. */
  mas?: ReactNode;
  /** Cuántos de los filtros de `mas` están activos (se muestra en el botón y lo resalta). */
  masActivos?: number;
  onClear?: () => void;
  zoom?: ReactNode;
  chips?: ReactNode;
  columnFilters?: ReactNode;
  /** Controles de la tabla: Columnas, Vistas guardadas. */
  tools?: ReactNode;
  /** Ajustes de presentación (casillas, alcance…): van en «Opciones», junto al tamaño de letra. */
  opciones?: ReactNode;
  /** Pasos y símbolos propios de la pantalla: van en «Cómo usar». */
  ayuda?: ReactNode;
}) {
  // En móvil los filtros ocupaban media pantalla pegados arriba: se pliegan detrás de un botón «Filtros» (la búsqueda queda a la vista).
  const [abierto, setAbierto] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);
  const hayFiltros = !!children || !!columnFilters || !!mas;
  const filaFiltros = !!columnFilters || !!chips;
  const limpiar = onClear && <ClearFiltersButton onClear={onClear} />;
  const barraRef = useRef<HTMLDivElement>(null);
  useAltoTabla(barraRef);
  return (
    <div ref={barraRef} className="sticky top-0 z-20 -mx-3 -mt-1 flex shrink-0 flex-col gap-1.5 border-b border-border bg-bg px-3 py-1.5 text-[13px] shadow-sm sm:-mx-5 sm:px-5">
      <div className="flex flex-wrap items-center gap-1.5">
        {vista && <div className="mr-1.5 flex items-center gap-1.5"><span className="text-xs text-text-muted">Ver</span>{vista}</div>}
        {search}
        {hayFiltros && (
          <Button variant="outline" size="sm" className="sm:hidden" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
            <SlidersHorizontal className="size-3.5" />Filtros
          </Button>
        )}
        <div className={cn('items-center gap-1.5 sm:contents', abierto ? 'flex basis-full flex-wrap' : 'hidden sm:contents')}>{children}</div>
        {mas && (
          <Button
            variant={masActivos > 0 ? 'default' : 'outline'} size="sm" aria-expanded={masAbierto}
            className={cn(!abierto && 'hidden sm:inline-flex')}
            onClick={() => setMasAbierto((v) => !v)}
            title={masActivos > 0 ? `${masActivos} filtro(s) adicionales activos` : 'Más filtros'}
          >
            <SlidersHorizontal className="size-3.5" />Más filtros{masActivos > 0 ? ` (${masActivos})` : ''}
            <ChevronDown className={cn('size-3.5 transition-transform', masAbierto && 'rotate-180')} aria-hidden />
          </Button>
        )}
        {!filaFiltros && limpiar}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {tools}
          {(opciones || zoom) && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" title="Cómo se muestra la tabla"><Settings2 className="size-3.5" />Opciones</Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="flex w-72 flex-col items-start gap-2.5 text-[13px]">
                {opciones}
                {zoom && <div className="flex items-center gap-2"><span className="text-xs text-text-muted">Tamaño de la tabla</span>{zoom}</div>}
              </PopoverContent>
            </Popover>
          )}
          {ayuda && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm"><CircleHelp className="size-3.5" />Cómo usar</Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="flex max-h-[70vh] w-96 max-w-[92vw] flex-col gap-2 overflow-auto text-[13px]">{ayuda}</PopoverContent>
            </Popover>
          )}
        </div>
      </div>
      {mas && masAbierto && <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-bg-elevated px-2 py-1.5">{mas}</div>}
      {filaFiltros && (
        <div className={cn('flex-wrap items-center gap-1.5', abierto ? 'flex' : 'hidden sm:flex')}>
          {columnFilters}
          {chips}
          {limpiar}
        </div>
      )}
    </div>
  );
}

/** Contenido de «Cómo usar»: cada renglón dice qué se quiere hacer y cómo. */
export function PasosAyuda({ pasos, children }: { pasos: readonly (readonly [string, ReactNode])[]; children?: ReactNode }) {
  return (
    <>
      <dl className="flex flex-col gap-2">
        {pasos.map(([que, como]) => (
          <div key={que}><dt className="font-medium">{que}</dt><dd className="text-text-muted">{como}</dd></div>
        ))}
      </dl>
      {children && <div className="flex flex-col gap-1 border-t border-border pt-2">{children}</div>}
    </>
  );
}

/** Pasos comunes a las tablas de reporte. */
export const PASOS_TABLA: readonly (readonly [string, ReactNode])[] = [
  ['Filtrar', 'Escribe en la búsqueda, usa los filtros de arriba o «Más filtros». Con «Filtrar por columna» eliges cualquier columna y sus valores. «Limpiar filtros» regresa todo.'],
  ['Ordenar', 'Clic en el encabezado de una columna.'],
  ['Acciones de un renglón', 'Clic derecho: ver detalle, buscar parecidos, copiar y, donde aplica, solicitar.'],
];

/** Lista desplegable de filtro con el mismo estilo/tamaño que el resto (reemplaza los `<select>` sueltos). La primera opción ("X (todos)") limpia. */
export function FilterSelect<T extends string>({ value, onChange, todos, options, title, className }: {
  value: T | '';
  onChange: (v: T | '') => void;
  /** Texto de la opción que limpia el filtro, p. ej. "Estado (todos)". */
  todos: string;
  options: readonly { value: T; label: string }[];
  title?: string;
  className?: string;
}) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value as T | '')} className={cn('w-auto', className)} title={title}>
      <option value="">{todos}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </Select>
  );
}

/** Interruptor segmentado (Agrupar/Desagrupar, Periodo corriente/anterior, Unidades/Riesgo…). */
export function SegmentedControl<T extends string>({ value, onChange, options, ariaLabel }: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string; title?: string }[];
  ariaLabel: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="inline-flex items-center gap-0.5 rounded-md border border-border bg-bg-elevated p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded px-2.5 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
            value === o.value ? 'bg-accent text-accent-fg' : 'text-text-muted hover:bg-bg-inset hover:text-text',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Sección plegable de página (cuadre, dispersión, grupos, lotes por vencer…). Recuerda si estaba abierta (`storageKey` único por vista). */
export function CollapsibleCard({ title, storageKey, defaultOpen = false, right, children }: {
  title: ReactNode;
  storageKey: string;
  defaultOpen?: boolean;
  /** Contenido a la derecha del título (contador, botones). */
  right?: ReactNode;
  children: ReactNode;
}) {
  const [abierto, setAbierto] = usePersistedState<boolean>(storageKey, defaultOpen);
  return (
    <div className="shrink-0 rounded-xl border border-border bg-bg-elevated">
      <div className="flex items-center justify-between gap-2 px-4 py-2.5">
        <button
          type="button"
          aria-expanded={abierto}
          onClick={() => setAbierto(!abierto)}
          className="flex min-w-0 items-center gap-1.5 rounded text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDown className={cn('size-4 shrink-0 text-text-faint transition-transform', !abierto && '-rotate-90')} aria-hidden />
          <span className="truncate">{title}</span>
        </button>
        {right}
      </div>
      {abierto && <div className="border-t border-border p-4">{children}</div>}
    </div>
  );
}

/** Resumen (banda de KPIs, comparativos, top) que se puede plegar para dar toda la altura a la tabla principal.
 * Plegado deja una sola línea con `linea` (la cifra principal). Recuerda su estado por `storageKey`. */
export function ResumenColapsable({ storageKey, linea, children }: { storageKey: string; linea: ReactNode; children: ReactNode }) {
  const [oculto, setOculto] = usePersistedState<boolean>(storageKey, false);
  if (oculto) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-border bg-bg-elevated px-4 py-2 text-sm">
        <span className="min-w-0 truncate tabular-nums">{linea}</span>
        <button type="button" onClick={() => setOculto(false)} aria-expanded={false} className="shrink-0 text-xs text-accent hover:underline">Mostrar resumen</button>
      </div>
    );
  }
  return (
    <div className="flex shrink-0 flex-col gap-3">
      <div className="-mb-1 flex justify-end">
        <button type="button" onClick={() => setOculto(true)} aria-expanded className="text-xs text-text-faint hover:text-accent hover:underline">Ocultar resumen</button>
      </div>
      {children}
    </div>
  );
}

/** Leyenda de lo que significan los símbolos de las celdas de inventario (misma en Disponibilidad e Inv con Condición). */
export function CellLegend({ children }: { children?: ReactNode }) {
  return <p className="text-xs text-text-faint">{children}</p>;
}

/** Mensaje y destino cuando faltan los libros de cada origen de datos (un solo lugar para los textos de "sin sincronizar"). */
export const SIN_DATOS: Record<'segPedidos' | 'facturacion' | 'inventario', { title: string; description: string; to: string; label: string }> = {
  segPedidos: { title: 'Aún no se han sincronizado los libros de Seg. de pedidos.', description: 'Sincroniza Seg pedidos, Disponibilidad e Inv_Condicion desde Carga.', to: '/carga', label: 'Ir a Carga' },
  facturacion: { title: 'Aún no se han sincronizado los libros de Facturación.', description: 'Sincroniza la facturación desde Carga.', to: '/carga', label: 'Ir a Carga' },
  inventario: { title: 'Aún no se han sincronizado los libros de Inventario.', description: 'Sincroniza Disponibilidad e Inv_Condicion desde Carga.', to: '/carga', label: 'Ir a Carga' },
};

/** Estado del plegado inicial de un grupo de filtros avanzados (por si una vista lo necesita). */
export function useAbierto(inicial = false): [boolean, () => void] {
  const [v, setV] = useState(inicial);
  return [v, () => setV((x) => !x)];
}

/** Tarjeta de comparativo contra el año anterior (importe actual, variación ▲▼ con tono y el importe previo). */
export function ComparisonCard({ titulo, actual, previo, pct }: { titulo: ReactNode; actual: number; previo: number; pct: number }) {
  const d = formatDelta(pct);
  const tono = d.tono === 'success' ? 'text-success' : d.tono === 'danger' ? 'text-danger' : 'text-text-muted';
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="text-xs font-medium text-text-faint">{titulo}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="font-display text-xl font-semibold tabular-nums">{formatCurrency(actual)}</span>
        <span className={cn('text-sm font-medium tabular-nums', tono)}>{d.texto}</span>
      </div>
      <div className="text-[11px] text-text-faint">vs {formatCurrency(previo)} año anterior</div>
    </div>
  );
}

/** Botón de filtro tipo interruptor (Ocultar pendiente 0, Solo accionables…): misma altura y estados que los demás controles. */
export function ToggleButton({ active, onClick, title, children }: { active: boolean; onClick: () => void; title?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cn(
        'flex h-9 items-center gap-1.5 rounded-md border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'border-accent bg-accent-soft text-accent' : 'border-border bg-bg-elevated text-text-muted hover:text-text',
      )}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// KpiBand · banda de KPIs ÚNICA de los reportes. Integra lo mejor de las tres bandas anteriores:
//   · Facturación  → cifra principal grande + métricas + pie de contexto (+ comparativos dentro de la banda);
//   · Inventario · Disponibilidad → estado con color (ícono, tinte), distribución en barra apilada clicable que filtra;
//   · Incremento de costos → impacto principal + métricas con ReactNode (p. ej. margen A → B) + tarjetas de contexto.
// Estructura (de arriba abajo): [ícono] título · cifra principal · sub   |   métricas a la derecha
//                                barra de distribución (opcional) · contexto (opcional) · extra (opcional) · pie
// ---------------------------------------------------------------------------
export interface MetricaKpi {
  etiqueta: string;
  valor: ReactNode;
  /** Línea pequeña bajo el valor (p. ej. "● libre · ● bloqueado" o unidades). */
  sub?: ReactNode;
  /** Solo se pinta cuando aporta información (p. ej. riesgo > 0). */
  tono?: 'danger' | 'success' | 'warning' | 'info';
  title?: string;
  /** Ícono pequeño junto a la etiqueta (solo en las métricas de contexto). */
  icono?: ReactNode;
}

const TONO_CLS: Record<NonNullable<MetricaKpi['tono']>, string> = {
  danger: 'text-danger',
  success: 'text-success',
  warning: 'text-warning',
  info: 'text-info',
};

/** Tinte de la banda según su estado: neutral usa el borde de acento; danger/warning/success tiñen la tarjeta (contrato de color del tema). */
export type EstadoBanda = 'neutral' | 'danger' | 'warning' | 'success';
const BANDA_CLS: Record<EstadoBanda, string> = {
  neutral: 'border-border border-t-2 border-t-accent bg-bg-elevated',
  danger: 'border-danger/25 bg-danger/5',
  warning: 'border-warning/25 bg-warning/5',
  success: 'border-success/25 bg-success/5',
};
const ICONO_CLS: Record<EstadoBanda, string> = {
  neutral: 'bg-accent-soft text-accent',
  danger: 'bg-danger/15 text-danger',
  warning: 'bg-warning/15 text-warning',
  success: 'bg-success/15 text-success',
};
const PRINCIPAL_TONO: Record<EstadoBanda, string> = { neutral: '', danger: 'text-danger', warning: 'text-warning', success: 'text-success' };

/** Un segmento de la barra de distribución (p. ej. cada estado de cobertura, libre/bloqueado, cada condición). */
export interface SegmentoKpi {
  clave: string;
  etiqueta: string;
  valor: number;
  /** Clase de color del segmento (p. ej. `bg-success`). */
  cls: string;
  /** Texto de ayuda al pasar el cursor. */
  title?: string;
}

function KpiMetric({ m, grande, derecha }: { m: MetricaKpi; grande?: boolean; derecha?: boolean }) {
  return (
    <div title={m.title} className={cn(derecha && 'text-right')}>
      <div className={cn('flex items-center gap-1 text-[11px] uppercase tracking-wide text-text-faint', derecha && 'justify-end')}>{m.icono}{m.etiqueta}</div>
      <span className={cn('font-display font-semibold tabular-nums', grande ? 'text-3xl tracking-tight' : 'text-2xl', m.tono && TONO_CLS[m.tono])}>{m.valor}</span>
      {m.sub != null && <div className="text-[11px] text-text-faint">{m.sub}</div>}
    </div>
  );
}

export function KpiBand({ titulo, estado = 'neutral', icono, principal, metricas = [], distribucion, contexto = [], contextoCols = 4, extra, pie, className, distribuir = false }: {
  /** Las métricas se reparten a lo largo de todo el ancho de la banda (en vez de agruparse a la derecha). */
  distribuir?: boolean;
  titulo: ReactNode;
  /** Tinte y color de la cifra principal; `neutral` = banda con borde de acento. */
  estado?: EstadoBanda;
  icono?: ReactNode;
  principal?: MetricaKpi;
  /** Métricas de apoyo, a la derecha de la cifra principal. */
  metricas?: readonly MetricaKpi[];
  /** Barra apilada (cobertura, libre/bloqueado, condiciones…). Con `onToggle` cada segmento filtra la tabla. */
  distribucion?: {
    titulo?: string;
    segmentos: readonly SegmentoKpi[];
    activo?: string;
    onToggle?: (clave: string) => void;
    formato?: (n: number) => string;
  };
  /** Tarjetas de contexto secundarias dentro de la misma banda (venta del periodo, % del portafolio…). */
  contexto?: readonly MetricaKpi[];
  /** Columnas de las tarjetas de contexto en pantallas anchas (2 para una banda de media ventana). */
  contextoCols?: 2 | 4;
  /** Contenido libre dentro de la banda (comparativos, controles). */
  extra?: ReactNode;
  pie?: ReactNode;
  className?: string;
}) {
  const grande = estado !== 'neutral';
  const total = distribucion ? distribucion.segmentos.reduce((s, x) => s + Math.max(0, x.valor), 0) : 0;
  const visibles = distribucion ? distribucion.segmentos.filter((s) => s.valor > 0) : [];
  const fmt = distribucion?.formato ?? ((n: number) => n.toLocaleString('es-MX'));
  return (
    <div className={cn('shrink-0 rounded-xl border p-4 shadow-sm', BANDA_CLS[estado], className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="flex min-w-0 items-start gap-3">
          {icono && <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', ICONO_CLS[estado])}>{icono}</div>}
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-wide text-text-muted">{titulo}</div>
            {principal && (
              <div className="mt-1" title={principal.title}>
                <div className="text-[11px] uppercase tracking-wide text-text-faint">{principal.etiqueta}</div>
                <span className={cn('font-display font-bold tabular-nums tracking-tight', grande ? 'text-4xl' : 'text-3xl', PRINCIPAL_TONO[estado])}>{principal.valor}</span>
                {principal.sub != null && <div className="mt-0.5 text-sm text-text-muted">{principal.sub}</div>}
              </div>
            )}
          </div>
        </div>
        {metricas.length > 0 && (
          <div className={cn('flex flex-wrap items-start gap-x-8 gap-y-2', distribuir ? 'min-w-0 flex-1 justify-between' : 'justify-end')}>
            {metricas.map((m) => <KpiMetric key={m.etiqueta} m={m} derecha={!distribuir} />)}
          </div>
        )}
      </div>

      {distribucion && total > 0 && (
        <div className="mt-4">
          {distribucion.titulo && <div className="mb-1.5 text-[11px] uppercase tracking-wide text-text-faint">{distribucion.titulo}</div>}
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-border/40" role="group" aria-label={distribucion.titulo ?? 'Distribución'}>
            {visibles.map((s) => (
              <button
                key={s.clave}
                type="button"
                disabled={!distribucion.onToggle}
                title={s.title ?? `${s.etiqueta}: ${fmt(s.valor)} (${((s.valor / total) * 100).toFixed(0)}%)`}
                aria-label={`${s.etiqueta}: ${fmt(s.valor)}`}
                aria-pressed={distribucion.activo === s.clave}
                onClick={() => distribucion.onToggle?.(s.clave)}
                className={cn('h-full transition-opacity disabled:cursor-default', s.cls, distribucion.activo && distribucion.activo !== s.clave && 'opacity-30')}
                style={{ width: `${(s.valor / total) * 100}%` }}
              />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-muted">
            {visibles.map((s) => (
              <button
                key={s.clave}
                type="button"
                disabled={!distribucion.onToggle}
                onClick={() => distribucion.onToggle?.(s.clave)}
                className={cn('inline-flex items-center gap-1.5 enabled:hover:text-text disabled:cursor-default', distribucion.activo === s.clave && 'font-semibold text-text')}
              >
                <span className={cn('inline-block size-2 rounded-full', s.cls)} />
                {s.etiqueta} <span className="tabular-nums">{fmt(s.valor)}</span>
              </button>
            ))}
            {distribucion.activo && distribucion.onToggle && (
              <button type="button" onClick={() => distribucion.onToggle?.(distribucion.activo ?? '')} className="text-accent hover:underline">Quitar filtro</button>
            )}
          </div>
        </div>
      )}

      {contexto.length > 0 && (
        <div className={cn('grid grid-cols-2 gap-3', contextoCols === 4 && 'lg:grid-cols-4', principal || metricas.length > 0 || distribucion ? 'mt-4 border-t border-border/60 pt-3' : 'mt-3')}>
          {contexto.map((m) => <KpiMetric key={m.etiqueta} m={m} />)}
        </div>
      )}

      {extra && <div className="mt-4">{extra}</div>}
      {pie != null && <div className="mt-2 text-[11px] text-text-faint">{pie}</div>}
    </div>
  );
}

/** Estado de espera mientras se arman los índices de un reporte (por tramos, sin trabar la pantalla): título, barra de avance y nota. */
export function CalculandoIndices({ titulo, progreso, nota }: { titulo: string; progreso: number; nota?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(progreso * 100)));
  return (
    <div className="flex h-full items-center justify-center p-8" role="status" aria-live="polite">
      <div className="w-full max-w-md rounded-xl border border-border bg-bg-elevated p-6 shadow-sm">
        <p className="font-display text-lg font-semibold">{titulo}</p>
        <p className="mt-1 text-sm text-text-muted">{nota ?? 'Estoy armando los índices con todos los libros; la pantalla sigue respondiendo.'}</p>
        <div className="mt-4 flex items-center gap-3">
          <Progress value={pct} />
          <span className="w-10 text-right font-mono text-xs tabular-nums text-text-muted">{pct}%</span>
        </div>
      </div>
    </div>
  );
}
