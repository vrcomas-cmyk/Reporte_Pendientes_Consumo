// Envíos de oferta: qué ofertas puede incluir cada destinatario y en qué estado está cada envío. Puro.
import { estatusDeOferta, type Oferta } from './types';

export type TipoDestinatario = 'ejecutivo' | 'cliente';

export interface ExtraLinea { cond?: string; grupoNombre?: string; promo?: string; orden?: number; sector?: string; grupo?: string; um?: string; loCompra?: boolean; ultimoMes?: string; ultimaCantidad?: number; consumoMensual?: number; seccion?: 'pedidos' | 'compras' | 'mes'; precioAnterior?: number; promo2x1?: boolean; meses?: number | null; precioNormal?: boolean }

export interface LineaEnvio {
  id: string; ofertaId: number | null; cliente: string; material: string; descripcion: string; lote: string; caducidad: string | null;
  condicion: string; cantidad: number; precio: number; extra: ExtraLinea; respuesta: 'aceptado' | 'rechazado' | null; cantidadAceptada: number | null;
}

export interface Aviso { canal: string; por: string; at: string }

export interface Envio {
  id: string; clave: string; tipo: TipoDestinatario; nombre: string; correo: string; puedeResponder: boolean; verPrecio: boolean; creadoPor: string;
  creadoEn: string; expiraEn: string; revocadoEn: string | null; abiertoEn: string | null; recordadoEn: string | null;
  comentario: string; lineas: LineaEnvio[];
  /** Cada vez que se compartió: canal, quién y cuándo. */
  avisos: Aviso[];
}

export const nombreDestinatario = (o: Oferta, tipo: TipoDestinatario): string => (tipo === 'ejecutivo' ? o.ejecutivo ?? '' : o.razonSocial || o.dest);

/** Ofertas aún sin respuesta del destinatario cuyo lote sale de SUS centros (los de sus pedidos) o de un centro de envío compartido.
 * La existencia general (sin centro de origen) siempre entra. */
export function ofertasParaEnvio(ofertas: readonly Oferta[], tipo: TipoDestinatario, nombre: string, compartidos: readonly string[]): Oferta[] {
  const suyas = ofertas.filter((o) => o.id != null && nombreDestinatario(o, tipo) === nombre);
  const centros = new Set([...suyas.map((o) => o.centroPedido ?? ''), ...compartidos]);
  return suyas.filter((o) => estatusDeOferta(o) === 'ofertado' && (!o.centroOrigen || centros.has(o.centroOrigen)));
}

export type EstadoEnvio = 'revocado' | 'respondido' | 'vencido' | 'parcial' | 'sin-abrir' | 'abierto';

export function estadoEnvio(e: Envio, ahora = Date.now()): { estado: EstadoEnvio; texto: string } {
  const respondidas = e.lineas.filter((l) => l.respuesta).length;
  if (e.revocadoEn) return { estado: 'revocado', texto: 'Revocado' };
  if (e.lineas.length && respondidas === e.lineas.length) return { estado: 'respondido', texto: 'Respondido' };
  if (new Date(e.expiraEn).getTime() <= ahora) return { estado: 'vencido', texto: respondidas ? `Vencido · ${respondidas} de ${e.lineas.length}` : 'Vencido' };
  if (respondidas) return { estado: 'parcial', texto: `${respondidas} de ${e.lineas.length} respondidos` };
  return e.abiertoEn ? { estado: 'abierto', texto: 'Abierto, sin respuesta' } : { estado: 'sin-abrir', texto: 'Sin abrir' };
}

const PENDIENTES: EstadoEnvio[] = ['sin-abrir', 'abierto', 'parcial'];
export const porResponder = (e: Envio, ahora = Date.now()): boolean => PENDIENTES.includes(estadoEnvio(e, ahora).estado);

export function resumenEnvios(envios: readonly Envio[], ahora = Date.now()) {
  const abiertos = envios.filter((e) => porResponder(e, ahora));
  return {
    porResponder: abiertos.length,
    vencenPronto: abiertos.filter((e) => new Date(e.expiraEn).getTime() - ahora <= 3 * 86_400_000).length,
    importeAceptado: envios.flatMap((e) => e.lineas).reduce((s, l) => s + (l.cantidadAceptada ?? 0) * l.precio, 0),
  };
}

/** Clave de la liga: 32 bytes aleatorios en base64url (43 caracteres). */
export function nuevaClave(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
