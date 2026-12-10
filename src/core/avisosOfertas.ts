// Avisos entre usuarios de «Mis ofertas» y el responsable. Puro.
export type TipoAviso = 'aceptacion' | 'precio' | 'comentario';
export interface Aviso {
  id: number; tipo: TipoAviso; estado: 'abierto' | 'resuelto'; material: string; lote: string; condicion: string; centro: string; cliente: string;
  cantidad: number | null; texto: string; pedido: string; ofertaId: number | null; creadoPor: string; creadoEn: string; mensajes: Mensaje[];
}
export interface Mensaje { id: number; autor: string; texto: string; creadoEn: string }

export const TITULO_AVISO: Record<TipoAviso, string> = { aceptacion: 'Aceptación', precio: 'Pedir precio', comentario: 'Comentario' };

const clave = (m: string) => m.trim().replace(/^0+/, '');
const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** ¿Ya hay una solicitud de precio abierta para ese material y condición? (evita pedirlo dos veces) */
export const precioYaPedido = (avisos: readonly Aviso[], material: string, condicion: string): Aviso | undefined =>
  avisos.find((a) => a.tipo === 'precio' && a.estado === 'abierto' && clave(a.material) === clave(material) && norm(a.condicion) === norm(condicion));

export interface PedidoCandidato { pedido: string; cliente: string; material: string; pendiente: number }

/** Pedidos abiertos del cliente con ese material primero, luego los demás del cliente. */
export function pedidosParaAsociar(pedidos: readonly PedidoCandidato[], cliente: string, material: string): PedidoCandidato[] {
  const suyos = pedidos.filter((p) => norm(p.cliente) === norm(cliente));
  const con = suyos.filter((p) => clave(p.material) === clave(material));
  const vistos = new Set<string>();
  return [...con, ...suyos].filter((p) => (vistos.has(p.pedido) ? false : (vistos.add(p.pedido), true)));
}

export const abiertos = (avisos: readonly Aviso[]): number => avisos.filter((a) => a.estado === 'abierto').length;
