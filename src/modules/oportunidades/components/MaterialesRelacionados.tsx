import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { usePersistedState } from '@/hooks/usePersistedState';

export interface Relacionado { material: string; texto?: string; clientesEnComun: number }

/** Lateral izquierdo colapsable del detalle de material: qué otros materiales compran los mismos clientes. */
export function MaterialesRelacionados({ items, onAbrir }: { items: readonly Relacionado[]; onAbrir: (material: string) => void }) {
  const [abierto, setAbierto] = usePersistedState('panel.hub.relacionados', true);
  if (!items.length) return null;

  if (!abierto) {
    return (
      <aside className="shrink-0">
        <button
          type="button"
          onClick={() => setAbierto(true)}
          aria-expanded={false}
          title="Mostrar materiales relacionados"
          className="flex w-full items-center gap-2 rounded-lg border border-border bg-bg-elevated px-2 py-2 text-xs font-medium text-text-muted hover:border-accent hover:text-text lg:w-10 lg:flex-col lg:py-3"
        >
          <PanelLeftOpen className="size-4 shrink-0" aria-hidden />
          <span className="lg:[writing-mode:vertical-rl] lg:rotate-180">Relacionados ({items.length})</span>
        </button>
      </aside>
    );
  }

  return (
    <aside className="shrink-0 rounded-lg border border-border bg-bg-elevated lg:w-60">
      <div className="flex items-start justify-between gap-2 border-b border-border px-3 py-2">
        <div>
          <h3 className="text-sm font-semibold">Relacionados ({items.length})</h3>
          <p className="text-[11px] text-text-muted">Comparten clientes con este material</p>
        </div>
        <button type="button" onClick={() => setAbierto(false)} aria-expanded title="Ocultar materiales relacionados" aria-label="Ocultar materiales relacionados" className="rounded-md p-1 text-text-muted hover:bg-bg-inset hover:text-text">
          <PanelLeftClose className="size-4" />
        </button>
      </div>
      <ul className="max-h-64 overflow-y-auto lg:max-h-[calc(100dvh-14rem)]">
        {items.map((r) => (
          <li key={r.material} className="border-b border-border/60 last:border-b-0">
            <button type="button" onClick={() => onAbrir(r.material)} className="block w-full px-3 py-2 text-left hover:bg-bg-inset">
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-accent">{r.material}</span>
                <span className="whitespace-nowrap text-[11px] text-text-faint">{r.clientesEnComun === 1 ? '1 cliente' : `${r.clientesEnComun} clientes`}</span>
              </span>
              {r.texto && <span className="mt-0.5 block text-xs leading-snug text-text">{r.texto}</span>}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
