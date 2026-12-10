// Condición interna → la etiqueta que lee quien recibe la oferta. Una por renglón; si hay varias gana la primera de `ORDEN`. Puro.
export type ClaveEtiqueta = 'danado' | 'calidad' | 'caducidad' | 'oferta' | 'alternativa' | 'disponible';

export const ETIQUETAS_BASE: Record<ClaveEtiqueta, string> = {
  danado: 'Empaque dañado',
  calidad: 'Oferta especial calidad',
  caducidad: 'Próximo a caducar',
  oferta: 'Oferta',
  alternativa: 'Alternativa',
  disponible: 'Disponible',
};
export const ORDEN_ETIQUETAS = Object.keys(ETIQUETAS_BASE) as ClaveEtiqueta[];
const ORDEN = ORDEN_ETIQUETAS;

/** Lo que el usuario decide de una condición leída: cómo se llama y/o a qué grupo va (`ninguno` = no se envía). */
export interface AsignacionCondicion { nombre?: string; grupo?: ClaveEtiqueta | 'ninguno' }
export type MapaCondiciones = Record<string, AsignacionCondicion>;

/** Clave estable de una condición leída (sin acentos, minúsculas, sin espacios sobrantes). */
export const tokenCondicion = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const tokensDe = (condicion: string): string[] => condicion.split(/[/+]/).map(tokenCondicion).filter(Boolean);

/** Grupo que le toca a una condición SIN asignación del usuario. */
function claveBase(t: string): ClaveEtiqueta | null {
  if (!t || t === 'revision liz') return null;
  if (/\bpnc\b/.test(t)) return 'danado';
  if (t.includes('calidad')) return 'calidad';
  if (/corta\s+caducidad|^cc$/.test(t)) return 'caducidad';
  if (t === 'sustituto') return 'alternativa';
  if (t === 'general') return 'disponible';
  return 'oferta';
}

const claveDe = (t: string, mapa: MapaCondiciones): ClaveEtiqueta | null => {
  const g = mapa[t]?.grupo;
  return g === 'ninguno' ? null : g ?? claveBase(t);
};

/** Grupo de un renglón (null = no se envía). Con varias condiciones gana el de más arriba. */
export function claveEtiqueta(condicion: string, mapa: MapaCondiciones = {}): ClaveEtiqueta | null {
  const claves = new Set(tokensDe(condicion).map((t) => claveDe(t, mapa)));
  return ORDEN.find((c) => claves.has(c)) ?? (condicion.trim() ? null : 'disponible');
}

/** Grupo y nombre que lee el cliente: el nombre propio de la condición ganadora si lo definió; si no, el del grupo. */
export function etiquetaDe(condicion: string, nombresGrupo: Record<ClaveEtiqueta, string>, mapa: MapaCondiciones = {}): { clave: ClaveEtiqueta; nombre: string; grupo: string } | null {
  const clave = claveEtiqueta(condicion, mapa);
  if (!clave) return null;
  const propio = tokensDe(condicion).find((t) => claveDe(t, mapa) === clave && mapa[t]?.nombre?.trim());
  return { clave, grupo: nombresGrupo[clave], nombre: propio ? mapa[propio]!.nombre!.trim() : nombresGrupo[clave] };
}
