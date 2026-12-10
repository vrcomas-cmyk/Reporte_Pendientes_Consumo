// ---------------------------------------------------------------------------
// cargaPrecios.ts · Lectura de una carga de precios (archivo o pegado) con 3 columnas: material, condición y precio de oferta. Puro.
// ---------------------------------------------------------------------------
import { numLoose } from '@/lib/text';
import { BANDERA_CC, BANDERA_PNC, combinacionDe } from './politicaPrecios';

export interface RenglonCarga { material: string; precio: number | null; /** Texto de la condición; '' = usar las elegidas en pantalla. */ condicion: string }

const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const precioDe = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : numLoose(String(v ?? '').replace(/[$\s]/g, ''));
  return n > 0 ? Math.round(n * 100) / 100 : null;
};

/** «Corta caducidad + Lento mov» → combinación de Precios («CC + Lento mov»). null si alguna parte no es una condición conocida. */
export function combinacionDeTexto(texto: string, estados: readonly string[]): string | null {
  const banderas: string[] = [];
  for (const parte of texto.split("+").map(plano).filter(Boolean)) {
    const b = parte === 'cc' || parte === 'corta caducidad' ? BANDERA_CC : parte === 'pnc' ? BANDERA_PNC : estados.find((e) => plano(e) === parte);
    if (!b) return null;
    banderas.push(b);
  }
  return banderas.length ? combinacionDe(banderas) : null;
}

const ENCABEZADOS = {
  material: /^(codigo|material|sku|clave|codigo de material)$/,
  condicion: /^(condicion|condiciones)$/,
  precio: /^(precio( de)? oferta|precio|precio autorizado)$/,
};

/** Filas de una hoja (matriz): busca el renglón de encabezados y lee material, condición y precio. Lanza si faltan columnas. */
export function leerMatriz(matriz: readonly (readonly unknown[])[]): RenglonCarga[] {
  for (let i = 0; i < Math.min(matriz.length, 10); i++) {
    const h = (matriz[i] ?? []).map((x) => plano(String(x ?? '')));
    const m = h.findIndex((x) => ENCABEZADOS.material.test(x));
    const c = h.findIndex((x) => ENCABEZADOS.condicion.test(x));
    const p = h.findIndex((x) => ENCABEZADOS.precio.test(x));
    if (m === -1 || p === -1) continue;
    if (c === -1) throw new Error('Falta la columna «Condición».');
    return matriz.slice(i + 1).flatMap((f) => {
      const material = String(f[m] ?? '').trim();
      return material ? [{ material, condicion: String(f[c] ?? '').trim(), precio: precioDe(f[p]) }] : [];
    });
  }
  throw new Error('No se encontraron las columnas «Material», «Condición» y «Precio oferta».');
}

/** Pegado desde Excel: 3 columnas (material, condición, precio) separadas por tabulador o «;», o 2 (material, precio). */
export function leerPegadoCarga(texto: string): RenglonCarga[] {
  const out: RenglonCarga[] = [];
  for (const linea of texto.split(/\r?\n/)) {
    const t = linea.trim();
    if (!t) continue;
    const celdas = t.split(/[\t;]+/).map((x) => x.trim()).filter(Boolean);
    if (celdas.length >= 3) {
      if (ENCABEZADOS.material.test(plano(celdas[0]!))) continue;
      out.push({ material: celdas[0]!, condicion: celdas[1]!, precio: precioDe(celdas[2]) });
    } else {
      const [material, ...resto] = t.split(/[\t;]+|\s+/).filter(Boolean);
      out.push({ material: material!, condicion: '', precio: precioDe(resto.join('')) });
    }
  }
  return out;
}
