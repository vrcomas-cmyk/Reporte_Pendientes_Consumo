import { create } from 'zustand';

/** Cuántos avisos de «Mis ofertas» siguen abiertos (para el contador del menú). */
export const useAvisosStore = create<{ abiertos: number; poner: (n: number) => void }>((set) => ({ abiertos: 0, poner: (n) => set({ abiertos: n }) }));
