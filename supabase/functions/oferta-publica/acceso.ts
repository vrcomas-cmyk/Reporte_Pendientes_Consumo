// Reglas puras de la liga pública: qué solicitud se admite y qué campos salen (lista blanca).
export interface RespuestaLinea { id: string; acepta: boolean; cantidad?: number }
export type Solicitud = { accion: "ver"; clave: string } | { accion: "responder"; clave: string; respuestas: RespuestaLinea[]; comentario: string };

const CLAVE = /^[A-Za-z0-9_-]{32,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function leerSolicitud(b: unknown): Solicitud | null {
  const o = b as Record<string, unknown> | null;
  if (!o || typeof o.clave !== "string" || !CLAVE.test(o.clave)) return null;
  if (o.accion === "ver") return { accion: "ver", clave: o.clave };
  if (o.accion !== "responder" || !Array.isArray(o.respuestas) || !o.respuestas.length || o.respuestas.length > 500) return null;
  const respuestas: RespuestaLinea[] = [];
  for (const r of o.respuestas as Record<string, unknown>[]) {
    if (!r || typeof r.id !== "string" || !UUID.test(r.id) || typeof r.acepta !== "boolean") return null;
    const c = r.cantidad;
    if (c !== undefined && !(typeof c === "number" && Number.isFinite(c) && c >= 0)) return null;
    respuestas.push({ id: r.id, acepta: r.acepta, ...(c !== undefined ? { cantidad: c } : {}) });
  }
  return { accion: "responder", clave: o.clave, respuestas, comentario: typeof o.comentario === "string" ? o.comentario.slice(0, 1000) : "" };
}

export const vigente = (e: { expira_en: string; revocado_en: string | null }, ahora = Date.now()): boolean =>
  !e.revocado_en && new Date(e.expira_en).getTime() > ahora;

const orden = (l: Record<string, unknown>): number => Number((l.extra as { orden?: number } | null)?.orden ?? 0);

const texto = (v: unknown): string => (typeof v === "string" ? v.slice(0, 80) : "");

export function vistaPublica(e: Record<string, unknown>, lineas: Record<string, unknown>[]) {
  const verPrecio = e.ver_precio === true;
  return {
    nombre: e.nombre, expiraEn: e.expira_en, puedeResponder: e.puede_responder === true,
    lineas: [...lineas].sort((a, b) => orden(a) - orden(b)).map((l) => {
      const x = (l.extra ?? {}) as Record<string, unknown>;
      return {
      id: l.id, cliente: l.cliente, material: l.material, descripcion: l.descripcion, lote: l.lote, caducidad: l.caducidad,
      condicion: l.condicion, cantidad: Number(l.cantidad), precio: verPrecio ? Number(l.precio) : null,
      respuesta: l.respuesta, cantidadAceptada: l.cantidad_aceptada === null ? null : Number(l.cantidad_aceptada),
        seccion: x.seccion === "pedidos" || x.seccion === "compras" || x.seccion === "mes" ? x.seccion : null,
        precioAnterior: verPrecio ? Number(x.precioAnterior) || 0 : 0,
        promo2x1: x.promo2x1 === true,
        precioNormal: x.precioNormal === true,
        meses: Number(x.meses) || null,
        sector: texto(x.sector), grupo: texto(x.grupo), um: texto(x.um),
        loCompra: x.loCompra === true,
        condicionClave: texto(x.cond),
        grupoNombre: texto(x.grupoNombre), promo: texto(x.promo),
        ultimoMes: texto(x.ultimoMes), ultimaCantidad: Number(x.ultimaCantidad) || 0, consumoMensual: Number(x.consumoMensual) || 0,
      };
    }),
  };
}
