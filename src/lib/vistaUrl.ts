// ---------------------------------------------------------------------------
// vistaUrl.ts · Compartir los filtros de una página por enlace: `?vista=` lleva las claves `filter-state:<prefijo>.*`.
// ---------------------------------------------------------------------------

export const PARAM_VISTA = 'vista';
/** Un enlace más largo suele cortarse al pegarlo en chat o correo. */
export const LARGO_MAX_ENLACE = 6000;
const STORAGE = 'filter-state:';

const PREFIJOS: Record<string, string> = {
  '/seg-pedidos': 'segPedidos',
  '/inv-disponibilidad': 'invDisp',
  '/inv-con-condicion': 'invLibros',
  '/facturacion': 'facturacion',
  '/analisis': 'analisis',
  '/analisis-directivo': 'analisisDirectivo',
  '/comparativo': 'comparativo',
  '/oportunidades': 'oportunidades',
  '/precios': 'precios',
  '/ofertas-traslados': 'ofertas',
  '/mis-ofertas': 'misOfertas',
  '/comodato-libros': 'comodatoLibros',
  '/solicitudes': 'solicitudes',
};

export const prefijoDeRuta = (ruta: string): string | null => PREFIJOS[ruta] ?? null;

function clavesDe(prefijo: string): string[] {
  const inicio = `${STORAGE}${prefijo}.`;
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(inicio)) out.push(k);
  }
  return out;
}

const aBase64Url = (s: string): string =>
  btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deBase64Url = (s: string): string =>
  new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function exportarVista(prefijo: string): string {
  const estado: Record<string, string> = {};
  for (const k of clavesDe(prefijo).sort()) estado[k.slice(STORAGE.length)] = localStorage.getItem(k) ?? 'null';
  return aBase64Url(JSON.stringify(estado));
}

/** Reemplaza los filtros guardados de esa página por los del enlace. `false` si el enlace no es válido (no toca nada). */
export function importarVista(prefijo: string, valor: string): boolean {
  try {
    if (valor.length > LARGO_MAX_ENLACE) return false;
    const estado: unknown = JSON.parse(deBase64Url(valor));
    if (!estado || typeof estado !== 'object' || Array.isArray(estado)) return false;
    const entradas: [string, string][] = [];
    for (const [k, v] of Object.entries(estado as Record<string, unknown>)) {
      if (!k.startsWith(`${prefijo}.`) || typeof v !== 'string') return false;
      JSON.parse(v);
      entradas.push([k, v]);
    }
    for (const k of clavesDe(prefijo)) localStorage.removeItem(k);
    for (const [k, v] of entradas) localStorage.setItem(STORAGE + k, v);
    return true;
  } catch {
    return false;
  }
}
