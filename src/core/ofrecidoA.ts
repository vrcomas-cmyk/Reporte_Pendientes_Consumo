// Para evitar dobles: de cada material, a qué clientes ya se les ofreció (liga sin rechazo) y quién lo tiene pedido. Puro.
export interface LineaOfrecida { material: string; cliente: string; respuesta: 'aceptado' | 'rechazado' | null }
export interface PedidoAbierto { material: string; cliente: string }
export interface Rastro { ofrecidoA: string[]; pedidoPor: string[] }

const clave = (m: string) => m.trim().replace(/^0+/, '');

export function rastroPorMaterial(lineas: readonly LineaOfrecida[], pedidos: readonly PedidoAbierto[]): Map<string, Rastro> {
  const mapa = new Map<string, { o: Set<string>; p: Set<string> }>();
  const de = (m: string) => { const k = clave(m); let r = mapa.get(k); if (!r) { r = { o: new Set(), p: new Set() }; mapa.set(k, r); } return r; };
  for (const l of lineas) if (l.respuesta !== 'rechazado' && l.cliente) de(l.material).o.add(l.cliente);
  for (const p of pedidos) if (p.cliente) de(p.material).p.add(p.cliente);
  return new Map([...mapa].map(([k, v]) => [k, { ofrecidoA: [...v.o].sort(), pedidoPor: [...v.p].sort() }]));
}

/** Aviso corto para el ejecutivo que arma una oferta a `cliente` (vacío si nadie más lo tiene). */
export function avisoRastro(r: Rastro | undefined, cliente: string): string {
  if (!r) return '';
  const otros = (xs: string[]) => xs.filter((x) => x !== cliente);
  const o = otros(r.ofrecidoA), p = otros(r.pedidoPor);
  return [o.length ? `Ya ofrecido a ${o.length} cliente(s)` : '', p.length ? `Pedido por ${p.length} cliente(s)` : ''].filter(Boolean).join(' · ');
}
