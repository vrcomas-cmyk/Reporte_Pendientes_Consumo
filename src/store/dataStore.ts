import { claveCodigo } from '@/lib/text';
import { create } from 'zustand';
import type { CatalogSnapshot, AnalysisResult, ProcessingProgress, AppSettings } from '@/core/types';
import { DEFAULT_SETTINGS } from '@/core/types';

interface DataState {
  catalog: CatalogSnapshot | null;
  catalogLoading: boolean;
  /** Último error de la sincronización automática/manual del catálogo (`null` = OK).
   * El catálogo cacheado sigue usándose; esto solo hace visible que está desactualizado. */
  catalogError: string | null;
  activeAnalysis: AnalysisResult | null;
  progress: ProcessingProgress;
  settings: AppSettings;
  /** True once `AppShell`'s one-time IndexedDB restore (catalog + last
   * analysis + settings) has settled. Before that, `activeAnalysis` being
   * `null` doesn't mean "no data" — it means "hasn't loaded from disk yet".
   * Pages with a hard `rows.length === 0 -> EmptyState "sube un archivo"`
   * check need this to avoid flashing that message during the brief restore
   * window on every cold load, even when a report IS cached. */
  bootstrapped: boolean;

  setCatalog: (c: CatalogSnapshot | null) => void;
  setCatalogLoading: (v: boolean) => void;
  setCatalogError: (e: string | null) => void;
  setActiveAnalysis: (a: AnalysisResult | null) => void;
  setProgress: (p: ProcessingProgress) => void;
  setSettings: (s: AppSettings) => void;
  setBootstrapped: (v: boolean) => void;
}

export { DEFAULT_SETTINGS };

const conClave = <T extends { material: string }>(filas: T[]): T[] => filas.map((f) => ({ ...f, material: claveCodigo(f.material) }));
const normalizarCodigos = (c: CatalogSnapshot): CatalogSnapshot => ({ ...c, materiales: conClave(c.materiales ?? []), invConsolidado: conClave(c.invConsolidado ?? []), invDetalle: conClave(c.invDetalle ?? []) });

export const useDataStore = create<DataState>((set) => ({
  catalog: null,
  catalogLoading: false,
  catalogError: null,
  activeAnalysis: null,
  progress: { phase: 'idle', percent: 0, message: '' },
  settings: DEFAULT_SETTINGS,
  bootstrapped: false,

  // También normaliza los códigos de un catálogo ya guardado en el navegador (anterior a `claveCodigo`).
  setCatalog: (c) => set({ catalog: c && normalizarCodigos(c) }),
  setCatalogLoading: (v) => set({ catalogLoading: v }),
  setCatalogError: (e) => set({ catalogError: e }),
  setActiveAnalysis: (a) => set({ activeAnalysis: a }),
  setProgress: (p) => set({ progress: p }),
  setSettings: (s) => set({ settings: s }),
  setBootstrapped: (v) => set({ bootstrapped: v }),
}));
