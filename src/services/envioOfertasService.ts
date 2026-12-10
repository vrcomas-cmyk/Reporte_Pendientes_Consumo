import { listConnectors, setConnectorValue } from '@/services/permissionsService';
import { supabase } from '@/lib/supabaseClient';
import type { Aviso, Envio, LineaEnvio } from '@/core/envioOfertas';

type Fila = Record<string, unknown>;
const txt = (v: unknown) => (v == null ? '' : String(v));
const nul = (v: unknown) => (v == null ? null : String(v));

const linea = (l: Fila): LineaEnvio => ({
  id: txt(l.id), ofertaId: l.oferta_id == null ? null : Number(l.oferta_id), cliente: txt(l.cliente), material: txt(l.material), descripcion: txt(l.descripcion),
  lote: txt(l.lote), caducidad: nul(l.caducidad), condicion: txt(l.condicion), cantidad: Number(l.cantidad), precio: Number(l.precio), extra: (l.extra as LineaEnvio['extra']) ?? {},
  respuesta: (l.respuesta as LineaEnvio['respuesta']) ?? null, cantidadAceptada: l.cantidad_aceptada == null ? null : Number(l.cantidad_aceptada),
});

export async function listarEnvios(): Promise<Envio[]> {
  const { data, error } = await supabase.from('degasa_oferta_envios').select('*, degasa_oferta_envio_lineas(*)').order('creado_en', { ascending: false });
  if (error) throw error;
  return (data as Fila[]).map((e) => ({
    id: txt(e.id), clave: txt(e.clave), tipo: e.tipo as Envio['tipo'], nombre: txt(e.nombre), correo: txt(e.correo), puedeResponder: !!e.puede_responder,
    verPrecio: !!e.ver_precio, creadoPor: txt(e.creado_por), creadoEn: txt(e.creado_en), expiraEn: txt(e.expira_en), revocadoEn: nul(e.revocado_en), abiertoEn: nul(e.abierto_en),
    recordadoEn: nul(e.recordado_en), comentario: txt(e.comentario_respuesta), lineas: (e.degasa_oferta_envio_lineas as Fila[]).map(linea).sort((a, b) => (a.extra.orden ?? 0) - (b.extra.orden ?? 0)),
    avisos: Array.isArray(e.avisos) ? (e.avisos as Envio['avisos']) : [],
  }));
}

export interface NuevoEnvio {
  clave: string; tipo: Envio['tipo']; nombre: string; correo: string; puedeResponder: boolean; verPrecio: boolean; expiraEn: string; creadoPor: string;
  lineas: Omit<LineaEnvio, 'id' | 'respuesta' | 'cantidadAceptada'>[];
}

export async function crearEnvio(n: NuevoEnvio): Promise<void> {
  const { data, error } = await supabase.from('degasa_oferta_envios').insert({
    clave: n.clave, tipo: n.tipo, nombre: n.nombre, correo: n.correo, puede_responder: n.puedeResponder, ver_precio: n.verPrecio, expira_en: n.expiraEn, creado_por: n.creadoPor,
  }).select('id').single();
  if (error) throw error;
  const r = await supabase.from('degasa_oferta_envio_lineas').insert(n.lineas.map((l) => ({
    envio_id: data.id, oferta_id: l.ofertaId, cliente: l.cliente, material: l.material, descripcion: l.descripcion, lote: l.lote,
    caducidad: l.caducidad || null, condicion: l.condicion, cantidad: l.cantidad, precio: l.precio, extra: l.extra,
  })));
  if (r.error) {
    await supabase.from('degasa_oferta_envios').delete().eq('id', data.id);
    throw r.error;
  }
}

/** Borra la liga y sus renglones (caen en cascada). */
export async function eliminarEnvio(id: string): Promise<void> {
  const { error } = await supabase.from('degasa_oferta_envios').delete().eq('id', id);
  if (error) throw error;
}

export async function cambiarEnvio(id: string, cambio: { expira_en?: string; revocado_en?: string }): Promise<void> {
  const { error } = await supabase.from('degasa_oferta_envios').update(cambio).eq('id', id);
  if (error) throw error;
}

const KEY_CENTROS = 'filtros_envio_centros_compartidos';

export async function centrosCompartidos(): Promise<string[]> {
  const fila = (await listConnectors()).find((r) => r.key === KEY_CENTROS);
  try { const v = JSON.parse(fila?.value ?? '["1031"]'); return Array.isArray(v) ? v.map(String) : ['1031']; } catch { return ['1031']; }
}

export const guardarCentrosCompartidos = (centros: string[], por: string) =>
  setConnectorValue(KEY_CENTROS, JSON.stringify(centros), por, 'Filtros · Centros de envío compartidos');

export async function registrarAviso(e: Envio, aviso: Aviso): Promise<void> {
  const { error } = await supabase.from('degasa_oferta_envios').update({ avisos: [...e.avisos, aviso] }).eq('id', e.id);
  if (error) throw error;
}
