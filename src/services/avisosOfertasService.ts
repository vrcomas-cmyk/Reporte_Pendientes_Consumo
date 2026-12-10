import { supabase } from '@/lib/supabaseClient';
import type { Aviso, TipoAviso } from '@/core/avisosOfertas';

type Fila = Record<string, unknown>;
const txt = (v: unknown) => (v == null ? '' : String(v));

const aviso = (r: Fila): Aviso => ({
  id: Number(r.id), tipo: r.tipo as TipoAviso, estado: r.estado === 'resuelto' ? 'resuelto' : 'abierto', material: txt(r.material), lote: txt(r.lote), condicion: txt(r.condicion),
  centro: txt(r.centro), cliente: txt(r.cliente), cantidad: r.cantidad == null ? null : Number(r.cantidad), texto: txt(r.texto), pedido: txt(r.pedido),
  ofertaId: r.oferta_id == null ? null : Number(r.oferta_id), creadoPor: txt(r.creado_por), creadoEn: txt(r.creado_en),
  mensajes: ((r.degasa_ofertas_avisos_mensajes as Fila[] | null) ?? []).map((m) => ({ id: Number(m.id), autor: txt(m.autor), texto: txt(m.texto), creadoEn: txt(m.creado_en) })).sort((a, b) => a.id - b.id),
});

export async function listarAvisos(): Promise<Aviso[]> {
  const { data, error } = await supabase.from('degasa_ofertas_avisos').select('*, degasa_ofertas_avisos_mensajes(*)').order('creado_en', { ascending: false }).limit(500);
  if (error) throw error;
  return (data as Fila[]).map(aviso);
}

/** Solo cuenta los abiertos (consulta ligera para el contador del menú). */
export async function contarAvisosAbiertos(): Promise<number> {
  const { count, error } = await supabase.from('degasa_ofertas_avisos').select('id', { count: 'exact', head: true }).eq('estado', 'abierto');
  if (error) throw error;
  return count ?? 0;
}

export async function crearAviso(a: { tipo: 'precio' | 'comentario'; material?: string; lote?: string; condicion?: string; centro?: string; cliente?: string; texto: string }, por: string): Promise<void> {
  const { error } = await supabase.from('degasa_ofertas_avisos').insert({
    tipo: a.tipo, material: a.material ?? '', lote: a.lote ?? '', condicion: a.condicion ?? '', centro: a.centro ?? '', cliente: a.cliente ?? '', texto: a.texto, creado_por: por,
  });
  if (error) throw error;
}

export async function responderAviso(avisoId: number, texto: string, autor: string): Promise<void> {
  const { error } = await supabase.from('degasa_ofertas_avisos_mensajes').insert({ aviso_id: avisoId, autor, texto });
  if (error) throw error;
}

/** Solo el responsable: cierra el aviso (con el pedido asociado, si es una aceptación). */
export async function resolverAviso(id: number, por: string, pedido?: string): Promise<void> {
  const { error } = await supabase.from('degasa_ofertas_avisos').update({ estado: 'resuelto', resuelto_por: por, resuelto_en: new Date().toISOString(), ...(pedido !== undefined ? { pedido } : {}) }).eq('id', id);
  if (error) throw error;
}

export async function reabrirAviso(id: number): Promise<void> {
  const { error } = await supabase.from('degasa_ofertas_avisos').update({ estado: 'abierto', resuelto_por: null, resuelto_en: null }).eq('id', id);
  if (error) throw error;
}
