// Carrito de «Mis ofertas»: lotes que el ejecutivo elige para un cliente. Puro: total, cantidades, y conversión a oferta registrada, línea de envío y Excel.
import { condicionesDeTexto } from './precioAutorizado';
import type { Oferta } from './types';
import type { NuevoEnvio } from '@/services/envioOfertasService';

export interface ItemCarrito {
  key: string; material: string; descripcion: string; sector: string; grupo: string; um: string;
  centro: string; almacen: string; lote: string; caducidad: string;
  /** Condición interna (texto de la fuente) y lo que lee el cliente. */
  condicionTexto: string; cond: string; nombre: string; grupoNombre: string;
  disponible: number; cantidad: number; precio: number; precioNormal: boolean;
}

/** Cantidad válida: entero entre 1 y lo disponible (0 si no es un número). */
export const cantidadValida = (n: number, disponible: number): number => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v > 0 ? Math.min(v, Math.max(0, Math.floor(disponible))) : 0;
};

export const totalCarrito = (items: readonly ItemCarrito[]): { piezas: number; importe: number } => ({
  piezas: items.reduce((t, i) => t + i.cantidad, 0),
  importe: Math.round(items.reduce((t, i) => t + i.cantidad * i.precio, 0) * 100) / 100,
});

export interface ClienteOferta { dest: string; razonSocial: string; ejecutivo?: string; zona?: string }

export function ofertaDeItem(i: ItemCarrito, c: ClienteOferta, por: string, ahora: string): Oferta {
  const cc = condicionesDeTexto(i.condicionTexto).cc;
  return {
    dest: c.dest, razonSocial: c.razonSocial, material: i.material, ...(i.lote ? { lote: i.lote } : {}),
    condicion: cc ? 'corta-caducidad' : 'normal', fechaCaducidad: i.caducidad || null,
    cantidadOfertada: i.cantidad, precioOfertado: i.precio, fechaOferta: ahora, resultado: 'pendiente', comentario: '', creadoPor: por,
    estatus: 'ofertado', materialSolicitado: i.material, centroOrigen: i.centro, almacenOrigen: i.almacen, condicionTexto: i.condicionTexto,
    ...(c.ejecutivo ? { ejecutivo: c.ejecutivo } : {}), ...(c.zona ? { zona: c.zona } : {}),
    historial: [{ estatus: 'ofertado', at: ahora, por }], updatedAt: ahora,
  } as Oferta;
}

export function lineaDeItem(i: ItemCarrito, c: ClienteOferta, ofertaId: number | null, orden: number): NuevoEnvio['lineas'][number] {
  return {
    ofertaId, cliente: c.razonSocial || c.dest, material: i.material, descripcion: i.descripcion, lote: i.lote,
    caducidad: /^\d{4}-\d{2}-\d{2}/.test(i.caducidad) ? i.caducidad.slice(0, 10) : null, condicion: i.nombre, cantidad: i.cantidad, precio: i.precio,
    extra: { orden, cond: i.cond, grupoNombre: i.grupoNombre, sector: i.sector, grupo: i.grupo, um: i.um, precioNormal: i.precioNormal },
  };
}

export const ENCABEZADO_INTERNO = ['Material', 'Descripción', 'Centro', 'Almacén', 'Lote', 'Caducidad', 'Condición', 'Cantidad', 'Precio unitario', 'Importe'];

/** Excel para el ejecutivo (con centro y almacén, para subir el pedido o armar el traslado). */
export function matrizCarrito(items: readonly ItemCarrito[]): (string | number)[][] {
  const filas = items.filter((i) => i.cantidad > 0).map((i) => [
    i.material, i.descripcion, i.centro, i.almacen, i.lote, i.caducidad, i.nombre, i.cantidad,
    i.precio || '', i.precio ? Math.round(i.precio * i.cantidad * 100) / 100 : '',
  ]);
  return [ENCABEZADO_INTERNO, ...filas, ['', '', '', '', '', '', '', '', 'Total', totalCarrito(items).importe]];
}
