import { create } from 'zustand';

/** Lo que se está pidiendo y para lo que se buscan parecidos. */
export interface PedidoParecidos {
  material: string;
  /** Descripción que ya trae la fila (si no, se toma del catálogo). */
  texto?: string;
  /** Cantidad pendiente/pedida: sirve para marcar qué opciones la cubren. */
  pendiente?: number;
}

interface ParecidosState {
  pedido: PedidoParecidos | null;
  abrir: (p: PedidoParecidos) => void;
  cerrar: () => void;
}

/** Estado del modal "Buscar parecidos": se abre desde el clic derecho de cualquier fila con material y se monta una sola vez en App. */
export const useParecidosStore = create<ParecidosState>((set) => ({
  pedido: null,
  abrir: (pedido) => set({ pedido }),
  cerrar: () => set({ pedido: null }),
}));
