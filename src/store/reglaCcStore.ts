import { create } from 'zustand';
import { fijarReglaCc, reglaCc, type ReglaCc } from '@/core/reglaCortaCaducidad';
import { loadReglaCc } from '@/services/reglaCcService';

interface ReglaCcState {
  regla: ReglaCc;
  hydrate: () => Promise<void>;
  /** Fija la regla en memoria (cálculos puros) y en el store (para recalcular las pantallas). */
  aplicar: (r: ReglaCc) => void;
}

export const useReglaCcStore = create<ReglaCcState>()((set, get) => ({
  regla: reglaCc(),
  aplicar: (r) => { fijarReglaCc(r); set({ regla: r }); },
  hydrate: async () => {
    try { get().aplicar(await loadReglaCc()); } catch { /* sin conexión: rige la última en memoria */ }
  },
}));
