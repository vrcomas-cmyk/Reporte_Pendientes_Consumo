import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Copy, Eye, Search, Sparkles, X } from 'lucide-react';
import { cn, formatNumber } from '@/lib/utils';
import { useClipboard } from '@/hooks/useClipboard';
import { useDataStore } from '@/store/dataStore';
import { usePanelStore } from '@/store/panelStore';
import { useParecidosStore } from '@/store/parecidosStore';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { normCode } from '@/core/enrich';
import { CONDICION_PNC, indiceSustitutos } from '@/core/invCondicionLibros';
import { CENTERS } from '@/core/types';
import { invGen } from '@/core/resumenSin';
import {
  buscarParecidos, extraerMedida, OPCIONES_PARECIDOS,
  type MaterialBase, type NivelParecido, type OpcionesParecidos, type Parecido,
} from '@/core/parecidos';

/** Por encima de paneles laterales (z-50) y widgets flotantes (z-80). */
const Z_MODAL = 'z-[100]';
const MAX_FILAS = 60;

const NIVEL: Record<NivelParecido, { txt: string; cls: string; puntos: number }> = {
  sustituto: { txt: 'Sustituto aprobado', cls: 'text-accent', puntos: 4 },
  muy: { txt: 'Muy parecido', cls: 'text-success', puntos: 4 },
  parecido: { txt: 'Parecido', cls: 'text-success', puntos: 3 },
  grupo: { txt: 'Mismo grupo', cls: 'text-warning', puntos: 2 },
  sector: { txt: 'Mismo sector', cls: 'text-text-muted', puntos: 1 },
};

function Chip({ activo, onClick, children, title }: { activo: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        'rounded-full border px-2.5 py-1 text-xs transition-colors',
        activo ? 'border-accent bg-accent/10 font-medium text-accent' : 'border-border text-text-muted hover:bg-bg-subtle',
      )}
    >
      {children}
    </button>
  );
}

/** Modal "Buscar parecidos": materiales del mismo sector/grupo de lo que se pide, ordenados por parecido y existencia. */
export function ParecidosDialog() {
  const pedido = useParecidosStore((s) => s.pedido);
  const cerrar = useParecidosStore((s) => s.cerrar);
  return (
    <DialogPrimitive.Root open={!!pedido} onOpenChange={(v) => { if (!v) cerrar(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn('fixed inset-0 bg-black/50 backdrop-blur-sm ui-overlay', Z_MODAL)} />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn('fixed left-1/2 top-1/2 flex max-h-[88vh] w-[94vw] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-bg-elevated shadow-lg ui-dialog', Z_MODAL)}
        >
          {pedido && <Contenido material={pedido.material} texto={pedido.texto} pendiente={pedido.pendiente} onCerrar={cerrar} />}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Contenido({ material, texto, pendiente, onCerrar }: { material: string; texto?: string; pendiente?: number; onCerrar: () => void }) {
  const a = useAnalytics();
  const catalog = useDataStore((s) => s.catalog);
  const abrirPanel = usePanelStore((s) => s.open);
  const { copy } = useClipboard();
  const [op, setOp] = useState<OpcionesParecidos>(OPCIONES_PARECIDOS);
  const busqueda = useDeferredValue(op.busqueda);
  const set = (p: Partial<OpcionesParecidos>) => setOp((o) => ({ ...o, ...p }));

  // Cerrar el modal al presionar Esc ya lo hace Radix; al cambiar de material se reinician los criterios.
  useEffect(() => { setOp(OPCIONES_PARECIDOS); }, [material]);

  const universo = useMemo<MaterialBase[]>(
    () => (catalog?.materiales ?? []).map((m) => ({
      material: normCode(m.material), texto: m.textoBreve || '', sector: m.sector || m.descrSector || '',
      grupo: m.grupoArticulos || m.descrGrupoArt || '', piezasPorCaja: m.piezasUmvPorCaja || 0,
    })),
    [catalog],
  );

  // Existencia por material y centro: la de Inventario · Disponibilidad (1030+1031+1060, libre menos entrega).
  // Sin esos libros, la del inventario por condición menos PNC (no vendible tal cual).
  const inventario = useMemo(() => {
    const m = new Map<string, Record<string, number>>();
    if (a.rssDisp) {
      for (const mo of a.rssDisp.mats.values()) {
        const k = normCode(mo.material);
        const acum = m.get(k) ?? {};
        for (const [c, co] of mo.centros) { const q = invGen(co); if (q > 0) acum[c] = (acum[c] ?? 0) + q; }
        m.set(k, acum);
      }
      return m;
    }
    for (const r of a.invCondicion) {
      if (r.condicion === CONDICION_PNC) continue;
      const k = normCode(r.material);
      const acum = m.get(k) ?? {};
      for (const [c, q] of Object.entries(r.invByCenter)) if (q > 0) acum[c] = (acum[c] ?? 0) + q;
      m.set(k, acum);
    }
    return m;
  }, [a.rssDisp, a.invCondicion]);

  const clave = normCode(material);
  const objetivo = useMemo<MaterialBase>(() => {
    const en = universo.find((u) => u.material === clave);
    return en
      ? { ...en, texto: texto || en.texto }
      : { material: clave, texto: texto || a.enrich.matTexto(material), sector: '', grupo: '', piezasPorCaja: 0 };
  }, [universo, clave, texto, material, a.enrich]);

  const sustitutos = useMemo(
    () => new Set((indiceSustitutos(a.sustitucionesLibros).get(material) ?? indiceSustitutos(a.sustitucionesLibros).get(clave) ?? []).map((s) => normCode(s.material))),
    [a.sustitucionesLibros, material, clave],
  );

  const todos = useMemo(
    () => buscarParecidos({ objetivo, universo, inventario, sustitutos, pendiente: pendiente ?? 0, opciones: { ...op, busqueda } }),
    [objetivo, universo, inventario, sustitutos, pendiente, op, busqueda],
  );
  const filas = todos.slice(0, MAX_FILAS);
  const medida = extraerMedida(objetivo.texto);
  const sinClasificar = !objetivo.sector && !objetivo.grupo;
  const nombreSector = a.enrich.matSector(material);
  const nombreGrupo = a.enrich.matGrupo(material);

  const toggleCentro = (c: string) => set({ centros: op.centros.includes(c) ? op.centros.filter((x) => x !== c) : [...op.centros, c] });

  const verDetalle = (m: string) => { onCerrar(); abrirPanel({ type: 'materialHub', material: m }); };

  return (
    <>
      <header className="flex items-start gap-3 border-b border-border px-5 py-4">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <DialogPrimitive.Title className="font-display text-lg font-semibold">Buscar parecidos</DialogPrimitive.Title>
          <p className="mt-0.5 text-sm text-text-muted">
            Piden <span className="font-mono font-medium text-text">{material}</span> · {objetivo.texto || 'sin descripción'}
            {pendiente ? <> · pendiente <span className="font-medium tabular-nums text-text">{formatNumber(pendiente)}</span></> : null}
          </p>
          <p className="text-xs text-text-faint">
            {nombreSector || 'Sin sector'} › {nombreGrupo || 'sin grupo'}{medida ? ` · medida ${medida.etiqueta}` : ''}
          </p>
        </div>
        <DialogPrimitive.Close aria-label="Cerrar" className="rounded-sm p-1 opacity-60 transition-opacity hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <X className="size-4" />
        </DialogPrimitive.Close>
      </header>

      <div className="space-y-2.5 border-b border-border bg-bg-subtle/40 px-5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-text-faint">Debe coincidir</span>
          <Chip activo={op.mismoSector} onClick={() => set({ mismoSector: !op.mismoSector, ...(op.mismoSector ? { mismoGrupo: false } : {}) })}>Sector</Chip>
          <Chip activo={op.mismoGrupo} onClick={() => set({ mismoGrupo: !op.mismoGrupo, ...(!op.mismoGrupo ? { mismoSector: true } : {}) })}>Grupo artículo</Chip>
          <Chip activo={op.mismaMedida} onClick={() => set({ mismaMedida: !op.mismaMedida })} title={medida ? `Solo ${medida.etiqueta}` : 'El pedido no trae una medida legible'}>
            Misma medida{medida ? ` (${medida.etiqueta})` : ''}
          </Chip>
          <Chip activo={op.mismaPresentacion} onClick={() => set({ mismaPresentacion: !op.mismaPresentacion })} title="Mismas piezas por caja">Misma presentación</Chip>
          <span className="mx-1 h-4 w-px bg-border" />
          <Chip activo={op.soloConDisponible} onClick={() => set({ soloConDisponible: !op.soloConDisponible })}>Solo con disponible</Chip>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-text-faint">Centros</span>
          <Chip activo={!op.centros.length} onClick={() => set({ centros: [] })}>Todos</Chip>
          {CENTERS.map((c) => <Chip key={c} activo={op.centros.includes(c)} onClick={() => toggleCentro(c)}>{c}</Chip>)}
          <label className="relative ml-auto flex items-center">
            <Search className="pointer-events-none absolute left-2 size-3.5 text-text-faint" />
            <input
              value={op.busqueda}
              onChange={(e) => set({ busqueda: e.target.value })}
              placeholder="Refinar: nitrilo, 1 L…"
              className="h-8 w-52 rounded-md border border-border bg-bg pl-7 pr-2 text-xs outline-none focus:border-accent"
            />
          </label>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
        {sinClasificar && (
          <p className="mb-3 rounded-md bg-warning/10 px-3 py-2 text-xs text-warning">
            Este código no está en el catálogo de Materiales, así que no se conoce su sector ni grupo: la búsqueda solo puede apoyarse en la descripción. Quita «Sector» y «Grupo artículo» para ver resultados.
          </p>
        )}
        {!filas.length ? (
          <div className="py-10 text-center text-sm text-text-muted">
            <p className="font-medium text-text">No hay parecidos con estos criterios.</p>
            <p className="mt-1 text-xs">
              {op.soloConDisponible ? 'Prueba quitando «Solo con disponible» o ' : 'Prueba '}
              aflojando «Grupo artículo» o «Misma medida».
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filas.map((f) => <Fila key={f.material} f={f} onDetalle={verDetalle} onCopiar={(m) => void copy(m, 'Código copiado')} />)}
          </ul>
        )}
      </div>

      <footer className="flex items-center justify-between border-t border-border px-5 py-2 text-[11px] text-text-faint">
        <span>{todos.length ? `${formatNumber(todos.length)} resultado${todos.length === 1 ? '' : 's'}${todos.length > MAX_FILAS ? ` · mostrando los ${MAX_FILAS} más parecidos` : ''}` : '—'}</span>
        <span>Orden: sustitutos aprobados · parecido · cubre lo pendiente · más existencia</span>
      </footer>
    </>
  );
}

function Fila({ f, onDetalle, onCopiar }: { f: Parecido; onDetalle: (m: string) => void; onCopiar: (m: string) => void }) {
  const n = NIVEL[f.nivel];
  const centros = Object.entries(f.porCentro).sort((x, y) => y[1] - x[1]);
  return (
    <li className="flex items-start gap-3 py-2.5">
      <div className="w-24 shrink-0 pt-0.5" title={`Parecido ${f.puntaje}/100`}>
        <div className="flex gap-0.5" aria-hidden>
          {[1, 2, 3, 4].map((i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full', i <= n.puntos ? 'bg-current' : 'bg-border', n.cls)} />)}
        </div>
        <div className={cn('mt-1 text-[11px] font-medium', n.cls)}>{n.txt}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-sm font-medium">{f.material}</span>
          <span className="truncate text-sm">{f.texto || '—'}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          {f.razones.map((r) => (
            <span key={r} className={cn('rounded bg-bg-inset px-1.5 py-0.5 text-[11px]', /^(otra|medida cercana)/.test(r) ? 'text-warning' : 'text-text-muted')}>{r}</span>
          ))}
        </div>
      </div>
      <div className="w-40 shrink-0 text-right">
        <div className={cn('text-sm font-semibold tabular-nums', f.disponible <= 0 && 'text-text-faint')}>
          {formatNumber(f.disponible)}
          {f.cubre && <span className="ml-1.5 rounded bg-success/15 px-1 py-0.5 align-middle text-[10px] font-medium text-success">cubre</span>}
        </div>
        <div className="truncate text-[11px] tabular-nums text-text-faint" title={centros.map(([c, q]) => `${c}: ${formatNumber(q)}`).join(' · ')}>
          {centros.length ? centros.slice(0, 3).map(([c, q]) => `${c}: ${formatNumber(q)}`).join(' · ') + (centros.length > 3 ? ' …' : '') : 'sin existencia'}
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        <button type="button" title="Ver detalle" aria-label="Ver detalle" onClick={() => onDetalle(f.material)} className="rounded p-1.5 text-text-muted hover:bg-bg-subtle hover:text-text"><Eye className="size-4" /></button>
        <button type="button" title="Copiar código" aria-label="Copiar código" onClick={() => onCopiar(f.material)} className="rounded p-1.5 text-text-muted hover:bg-bg-subtle hover:text-text"><Copy className="size-4" /></button>
      </div>
    </li>
  );
}
