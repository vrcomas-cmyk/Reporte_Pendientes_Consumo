import { create } from 'zustand';
import { cargarPolitica, listarPropuestas, vigentes, type Propuesta } from '@/services/preciosService';
import { POLITICA_DEFECTO, type Politica } from '@/core/politicaPrecios';
import type { PrecioAutorizadoEntrada } from '@/core/precioAutorizado';

interface PreciosState {
  propuestas: Propuesta[];
  /** Política vigente: de ella salen los Status de Revision INCLUIDOS (cada Status incluido es una condición de Precios). */
  politica: Politica;
  cargado: boolean;
  cargando: boolean;
  /** Última carga correcta y error de la última que falló. */
  cargadoEn: string | null;
  error: string | null;
  load: () => Promise<void>;
}

export const usePreciosStore = create<PreciosState>((set) => ({
  propuestas: [],
  politica: POLITICA_DEFECTO,
  cargado: false,
  cargando: false,
  cargadoEn: null,
  error: null,
  load: async () => {
    set({ cargando: true });
    try {
      const [propuestas, politica] = await Promise.all([listarPropuestas(), cargarPolitica()]);
      set({ propuestas, politica, cargado: true, cargando: false, cargadoEn: new Date().toISOString(), error: null });
    } catch (e) {
      // Se conservan los precios anteriores; el indicador de la barra superior muestra la falla.
      set({ cargando: false, error: e instanceof Error ? e.message : String(e) });
    }
  },
}));

/** Ofertas autorizadas y vigentes, una por material + combinación de condiciones. */
export function autorizadosVigentes(propuestas: Propuesta[]): PrecioAutorizadoEntrada[] {
  return vigentes(propuestas)
    .filter((p) => p.concepto === 'oferta' && p.condicion.trim() !== '')
    .map((p) => ({ material: p.material, combinacion: p.condicion, precio: p.precioPropuesto }));
}
