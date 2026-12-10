import { useEffect, useMemo, useRef, useState } from 'react';
import { rutaRetirada } from '@/lib/modoLibros';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Search, CornerDownLeft, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCommandPaletteStore } from '@/store/commandPaletteStore';
import { useUiStore } from '@/store/uiStore';
import { useNavigate } from 'react-router-dom';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { usePanelStore } from '@/store/panelStore';
import { useParecidosStore } from '@/store/parecidosStore';
import { useDataStore } from '@/store/dataStore';
import { useFacturacionStore } from '@/store/facturacionStore';
import { buscar, construirIndice, type EntradaBusqueda, type TipoResultado } from '@/core/busquedaGlobal';
import {
  Package, FileText, Building2, Layers, LayoutDashboard, Sunrise, UploadCloud, Table2, ClipboardList, Activity, Grid3x3,
  Boxes, LineChart, Target, HandCoins, Truck, History, ScrollText, Settings, Moon, Sun,
  type LucideIcon,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// CommandPalette · Ctrl+K overlay. Combines:
//   1. Page navigation (g d → Dashboard, g s → Sugerencias, etc.)
//   2. App actions (toggle theme, focus search, close panel)
//   3. Datos: materiales, pedidos, clientes y lotes, con su acción rápida (Shift+Enter)
// The list is rebuilt statically — small enough that filtering 30 entries by
// substring is instant; no virtualization or backend lookup needed.
// ---------------------------------------------------------------------------

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  icon?: LucideIcon;
  group: 'Navegación' | 'Acciones' | 'Materiales' | 'Pedidos' | 'Clientes' | 'Lotes';
  keywords?: string;
  detalle?: string;
  /** Acción rápida del resultado: botón a la derecha y Shift+Enter. */
  extra?: { label: string; run: () => void };
  run: () => void;
}

const GRUPOS: { tipo: TipoResultado; group: Cmd['group']; icon: LucideIcon }[] = [
  { tipo: 'material', group: 'Materiales', icon: Package },
  { tipo: 'pedido', group: 'Pedidos', icon: FileText },
  { tipo: 'cliente', group: 'Clientes', icon: Building2 },
  { tipo: 'lote', group: 'Lotes', icon: Layers },
];

function comandoDe(e: EntradaBusqueda, group: Cmd['group'], icon: LucideIcon): Cmd {
  const abrir = usePanelStore.getState().open;
  const base = { id: e.id, label: e.titulo, detalle: e.detalle, group, icon };
  const material = e.material ?? e.codigo;
  if (e.tipo === 'material') {
    return { ...base, run: () => abrir({ type: 'materialHub', material }), extra: { label: 'Buscar parecidos', run: () => useParecidosStore.getState().abrir({ material, texto: e.detalle || undefined }) } };
  }
  if (e.tipo === 'pedido') {
    const { boKey, bloqueado } = e;
    return { ...base, run: () => abrir({ type: 'pedido', pedido: e.codigo, fuente: 'seg' }), ...(bloqueado && boKey ? { extra: { label: 'Solicitar traslado/DRP', run: () => abrir({ type: 'sugDetalle', boKey }) } } : {}) };
  }
  if (e.tipo === 'cliente') return { ...base, run: () => abrir({ type: 'clienteDetalle', dest: e.codigo }) };
  return {
    ...base,
    run: () => abrir({ type: 'lote', material, lote: e.codigo }),
    ...(e.porVencer ? { extra: { label: 'Proponer oferta', run: () => abrir({ type: 'loteCandidatos', material, lote: e.codigo, centro: e.centro ?? '', almacen: e.almacen ?? '' }) } } : {}),
  };
}

/** Resultados de datos para la consulta; el índice solo se arma con la paleta abierta. */
function useResultados(q: string, open: boolean): Cmd[] {
  const a = useAnalytics();
  const catalog = useDataStore((s) => s.catalog);
  const resumenFac = useFacturacionStore((s) => s.resumenFac);
  const indice = useMemo(() => {
    if (!open) return [];
    const pedidos = a.boSeg.map((it) => ({ k: it.k, pedido: it.bo.pedido, destinatario: it.bo.destinatario, razonSocial: it.bo.razonSocial, bloqueado: it.bo.bloqueado }));
    return construirIndice({
      materiales: [
        ...(catalog?.materiales ?? []).map((m) => ({ material: m.material, texto: m.textoBreve })),
        ...[...(a.rssDisp?.mats.values() ?? [])].map((m) => ({ material: m.material, texto: m.desc })),
      ],
      pedidos,
      clientes: [...pedidos, ...(resumenFac ?? [])],
      lotes: a.lotesTodosLibros,
    });
  }, [open, a.boSeg, a.rssDisp, a.lotesTodosLibros, catalog, resumenFac]);

  return useMemo(() => {
    const r = buscar(indice, q);
    return GRUPOS.flatMap((g) => r[g.tipo].map((e) => comandoDe(e, g.group, g.icon)));
  }, [indice, q]);
}

const PAGES_TODAS: { to: string; label: string; icon: LucideIcon; hint: string }[] = [
  { to: '/', label: 'Panel', icon: LayoutDashboard, hint: 'g d' },
  { to: '/hoy', label: 'Hoy', icon: Sunrise, hint: 'g y' },
  { to: '/carga', label: 'Carga', icon: UploadCloud, hint: 'g c' },
  { to: '/resultados', label: 'Resultados', icon: Table2, hint: 'g t' },
  { to: '/sugerencias', label: 'Pedidos', icon: ClipboardList, hint: 'g s' },
  { to: '/consumo', label: 'Consumo', icon: Activity, hint: 'g o' },
  { to: '/resumen-sin', label: 'Inventario general', icon: Grid3x3, hint: 'g n' },
  { to: '/inventario', label: 'Inventario por condición', icon: Boxes, hint: 'g i' },
  { to: '/analisis', label: 'Análisis', icon: LineChart, hint: 'g a' },
  { to: '/oportunidades', label: 'Oportunidades', icon: Target, hint: 'g p' },
  { to: '/comparativo', label: 'Comparativo de periodos', icon: LineChart, hint: 'g r' },
  { to: '/comodato-libros', label: 'Comodato (libros)', icon: HandCoins, hint: 'g b' },
  { to: '/comodato', label: 'Comodato vs. facturación', icon: HandCoins, hint: 'g m' },
  { to: '/solicitudes', label: 'Solicitudes DRP', icon: Truck, hint: 'g q' },
  { to: '/historial', label: 'Historial', icon: History, hint: 'g h' },
  { to: '/registros', label: 'Registros', icon: ScrollText, hint: 'g l' },
  { to: '/ajustes', label: 'Ajustes', icon: Settings, hint: 'g x' },
];

// Etapa "solo libros": sin los módulos que leían el reporte anterior (ver lib/modoLibros.ts).
const PAGES = PAGES_TODAS.filter((p) => !rutaRetirada(p.to));

function useCommands(): Cmd[] {
  const navigate = useNavigate();
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const theme = useUiStore((s) => s.theme);

  return useMemo(() => {
    const pages: Cmd[] = PAGES.map((p) => ({
      id: `nav:${p.to}`,
      label: p.label,
      hint: p.hint,
      icon: p.icon,
      group: 'Navegación',
      keywords: `ir ${p.label}`,
      run: () => navigate(p.to),
    }));
    const actions: Cmd[] = [
      {
        id: 'act:theme',
        label: theme === 'dark' ? 'Tema claro' : 'Tema oscuro',
        icon: theme === 'dark' ? Sun : Moon,
        group: 'Acciones',
        hint: 't',
        keywords: 'tema dark light toggle dark mode',
        run: toggleTheme,
      },
      {
        id: 'act:focus-search',
        label: 'Enfocar búsqueda de la página',
        icon: Search,
        group: 'Acciones',
        hint: '/',
        keywords: 'search focus filter buscar',
        run: () => {
          const el = document.querySelector<HTMLInputElement>(
            'input[type="text"], input[type="search"], input[placeholder*="Buscar"], input[placeholder*="Filtrar"]',
          );
          el?.focus();
          el?.select();
        },
      },
    ];
    return [...pages, ...actions];
  }, [navigate, theme, toggleTheme]);
}

const strip = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function CommandPalette() {
  const open = useCommandPaletteStore((s) => s.open);
  const closePalette = useCommandPaletteStore((s) => s.closePalette);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const cmds = useCommands();
  const [q, setQ] = useState('');
  const resultados = useResultados(q, open);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset query and selection whenever the palette opens or closes.
  useEffect(() => { if (open) { setQ(''); setActive(0); setTimeout(() => inputRef.current?.focus(), 0); } }, [open]);

  const filtered = useMemo(() => {
    const nq = strip(q);
    if (!nq) return cmds;
    return [...resultados, ...cmds.filter((c) =>
      strip(c.label).includes(nq) ||
      (c.keywords && strip(c.keywords).includes(nq)) ||
      (c.hint && strip(c.hint).includes(nq)),
    )];
  }, [cmds, resultados, q]);

  // Keep active index in range when filtered set changes.
  useEffect(() => { if (active >= filtered.length) setActive(Math.max(0, filtered.length - 1)); }, [filtered.length, active]);

  const run = (c?: Cmd, rapida = false) => {
    if (!c) return;
    closePalette();
    if (rapida && c.extra) c.extra.run();
    else c.run();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => (o ? useCommandPaletteStore.getState().openPalette() : closePalette())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-black/40 backdrop-blur-sm" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-[12vh] z-[91] w-[92vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-bg-elevated shadow-2xl"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(filtered.length - 1, i + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); run(filtered[active], e.shiftKey); }
          }}
        >
          <DialogPrimitive.Title className="sr-only">Paleta de comandos</DialogPrimitive.Title>
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-4 text-text-faint" aria-hidden />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => { setQ(e.target.value); setActive(0); }}
              placeholder="Busca material, pedido, cliente, lote o página…"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-text-faint"
              autoComplete="off"
              spellCheck={false}
            />
            <kbd className="rounded border border-border bg-bg-inset px-1.5 py-0.5 text-[11px] text-text-faint">Esc</kbd>
          </div>
          <div className="max-h-[60vh] overflow-y-auto py-1">
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-text-faint">Sin coincidencias.</p>
            )}
            {filtered.map((c, i) => {
              const Icon = c.icon;
              return (
                <div key={c.id}>
                  {q && c.group !== filtered[i - 1]?.group && <p className="px-3 pb-0.5 pt-2 text-[11px] font-medium text-text-faint">{c.group}</p>}
                  <div onMouseEnter={() => setActive(i)} className={cn('flex items-center gap-2 pr-3 transition-colors', i === active ? 'bg-bg-inset text-text' : 'text-text-muted')}>
                    <button type="button" onClick={() => run(c)} className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-left text-sm">
                      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{c.label}</span>
                        {c.detalle && <span className="block truncate text-[11px] text-text-faint">{c.detalle}</span>}
                      </span>
                      {c.hint && <kbd className="rounded border border-border bg-bg px-1.5 py-0.5 text-[11px] text-text-faint">{c.hint}</kbd>}
                    </button>
                    {c.extra && (
                      <button type="button" onClick={() => run(c, true)} title="Shift + Enter" className="shrink-0 rounded-md border border-border bg-bg px-2 py-1 text-[11px] text-text hover:border-accent hover:text-accent">
                        {c.extra.label}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px] text-text-faint">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1"><ArrowUp className="size-3" /><ArrowDown className="size-3" /> navegar</span>
              <span className="flex items-center gap-1"><CornerDownLeft className="size-3" /> abrir</span>
              <span>Shift+Enter: acción rápida</span>
            </div>
            <button onClick={() => { toggleSidebar(); }} className="hover:text-text">⌘B colapsa barra</button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
