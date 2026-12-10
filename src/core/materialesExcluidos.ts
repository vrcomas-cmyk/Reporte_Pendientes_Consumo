// Materiales que no se ofertan (marcas propias). Código exacto o prefijo con comodín `*`. Puro.
export interface Excluidos { codigos: string[]; prefijos: string[] }
export const SIN_EXCLUIDOS: Excluidos = { codigos: [], prefijos: [] };

const quita = (m: string): string => m.trim().replace(/^0+/, '').toUpperCase();

/** Lee lo que el administrador pega: códigos separados por salto de línea, coma, punto y coma o espacio; los que terminan en `*` son prefijos. */
export function leerListaExcluidos(texto: string): Excluidos {
  const codigos = new Set<string>(), prefijos = new Set<string>();
  for (const t of texto.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean)) {
    if (t.endsWith('*')) { const p = quita(t.slice(0, -1)); if (p) prefijos.add(p); } else codigos.add(quita(t));
  }
  return { codigos: [...codigos].filter(Boolean), prefijos: [...prefijos] };
}

export const hayExcluidos = (e: Excluidos): boolean => e.codigos.length > 0 || e.prefijos.length > 0;

export function esExcluido(material: string, e: Excluidos): boolean {
  if (!hayExcluidos(e)) return false;
  const k = quita(material);
  return e.codigos.some((c) => quita(c) === k) || e.prefijos.some((p) => k.startsWith(quita(p)));
}

export const sinExcluidos = <T>(filas: readonly T[], material: (x: T) => string, e: Excluidos): T[] =>
  hayExcluidos(e) ? filas.filter((f) => !esExcluido(material(f), e)) : [...filas];

/** Agrega o quita un código de la lista (para la casilla por material). */
export function alternarExcluido(e: Excluidos, material: string): Excluidos {
  const k = quita(material);
  const ya = e.codigos.some((c) => quita(c) === k);
  return { ...e, codigos: ya ? e.codigos.filter((c) => quita(c) !== k) : [...e.codigos, k] };
}
