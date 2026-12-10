// ---------------------------------------------------------------------------
// inventarioPorCentro.ts · Inventario de UN material, centro por centro, para la vista de detalle. Puro.
// Disponible = almacenes 1030 + 1031 + 1060 (`invGen`); el 1032 (corta caducidad) va aparte.
// ---------------------------------------------------------------------------
import { claveCodigo } from '@/lib/text';
import { invGen, type RSSMaterial } from './resumenSin';
import { CENTERS } from './types';
import type { LoteHoja } from './invCondicionLibros';

export interface FilaCentro {
  centro: string;
  alm1030: number;
  alm1031: number;
  alm1060: number;
  disponible: number;
  alm1032: number;
  transito: number;
  pendiente: number;
  promedio: number;
  /** Meses que alcanza el disponible al consumo promedio; `null` sin consumo. */
  cobertura: number | null;
  lotes: LoteHoja[];
}

/** Hub de distribución: siempre aparece primero, tenga o no inventario. */
const HUB = '1031';

export function filasPorCentro(rss: RSSMaterial | undefined, lotes: readonly LoteHoja[], material: string, promedioDe: (centro: string) => number): FilaCentro[] {
  const mat = claveCodigo(material);
  const delMaterial = lotes.filter((l) => claveCodigo(l.material) === mat);
  const centros = new Set<string>([HUB, ...CENTERS, ...(rss?.centros.keys() ?? []), ...delMaterial.map((l) => l.centro)]);
  centros.delete('');
  const filas = [...centros].map((centro): FilaCentro => {
    const co = rss?.centros.get(centro);
    const disponible = invGen(co);
    const promedio = promedioDe(centro);
    return {
      centro,
      alm1030: co?.invAlm['1030'] ?? 0,
      alm1031: co?.invAlm['1031'] ?? 0,
      alm1060: co?.invAlm['1060'] ?? 0,
      disponible,
      alm1032: co?.invAlm['1032'] ?? 0,
      transito: co?.transito ?? 0,
      pendiente: co?.pend ?? 0,
      promedio,
      cobertura: promedio > 0 ? disponible / promedio : null,
      lotes: delMaterial.filter((l) => l.centro === centro).sort((x, y) => (x.fechaCaducidad || '9999').localeCompare(y.fechaCaducidad || '9999')),
    };
  });
  return filas.sort((x, y) => Number(y.centro === HUB) - Number(x.centro === HUB) || y.disponible - x.disponible || x.centro.localeCompare(y.centro));
}

/** Sin inventario, tránsito, pendiente ni lotes: se puede ocultar. */
export const centroVacio = (f: FilaCentro): boolean => !f.disponible && !f.alm1032 && !f.transito && !f.pendiente && !f.lotes.some((l) => l.cantidadDisp > 0 || l.bloqueado > 0);

export function totalCentros(filas: readonly FilaCentro[]): Omit<FilaCentro, 'centro' | 'lotes'> {
  const s = (f: (x: FilaCentro) => number) => filas.reduce((t, x) => t + f(x), 0);
  const disponible = s((x) => x.disponible);
  const promedio = s((x) => x.promedio);
  return {
    alm1030: s((x) => x.alm1030), alm1031: s((x) => x.alm1031), alm1060: s((x) => x.alm1060), disponible,
    alm1032: s((x) => x.alm1032), transito: s((x) => x.transito), pendiente: s((x) => x.pendiente), promedio,
    cobertura: promedio > 0 ? disponible / promedio : null,
  };
}
