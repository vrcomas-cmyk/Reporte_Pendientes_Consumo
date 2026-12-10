// ---------------------------------------------------------------------------
// reglaCortaCaducidad.ts · Qué es «corta caducidad» y cuáles de esos lotes PIDEN precio autorizado. Se configura en Administración; la regla activa vive en
// memoria (la fija `reglaCcStore`, y el worker de análisis la recibe en cada trabajo). Puro y sin dependencias.
// ---------------------------------------------------------------------------

/** Excepción manual: manda sobre la regla. `lote` vacío = todo el material. */
export interface ExcepcionCc { material: string; lote: string; pide: boolean }

export interface ReglaCc {
  /** Es corta caducidad si le quedan menos de estos meses… */
  meses: number;
  /** …o si está en uno de estos almacenes. */
  almacenes: string[];
  /** Pide precio autorizado si le quedan menos de estos meses. */
  mesesPrecio: number;
  /** ¿Un lote sin fecha de caducidad pide precio? */
  sinFechaPide: boolean;
  excepciones: ExcepcionCc[];
}

export const REGLA_CC_DEFECTO: ReglaCc = { meses: 12, almacenes: ['1032'], mesesPrecio: 12, sinFechaPide: true, excepciones: [] };

let activa: ReglaCc = REGLA_CC_DEFECTO;
export const reglaCc = (): ReglaCc => activa;
export function fijarReglaCc(r: ReglaCc): void { activa = r; }

/** Valor guardado → regla completa; lo inválido cae en el valor por omisión (nunca lanza). */
export function leerReglaCc(texto: string | null | undefined): ReglaCc {
  try {
    const o = JSON.parse(texto ?? '') as Partial<ReglaCc>;
    const n = (v: unknown, d: number) => (typeof v === 'number' && v > 0 && v <= 120 ? v : d);
    return {
      meses: n(o.meses, REGLA_CC_DEFECTO.meses),
      almacenes: Array.isArray(o.almacenes) ? o.almacenes.map((x) => String(x).trim()).filter(Boolean) : [...REGLA_CC_DEFECTO.almacenes],
      mesesPrecio: n(o.mesesPrecio, REGLA_CC_DEFECTO.mesesPrecio),
      sinFechaPide: typeof o.sinFechaPide === 'boolean' ? o.sinFechaPide : true,
      excepciones: Array.isArray(o.excepciones)
        ? o.excepciones.filter((e) => e && typeof e.material === 'string' && e.material && typeof e.pide === 'boolean').map((e) => ({ material: e.material, lote: String(e.lote ?? ''), pide: e.pide }))
        : [],
    };
  } catch { return REGLA_CC_DEFECTO; }
}

/** 12 meses = 365 días. */
export const diasDeMeses = (meses: number): number => Math.round((meses * 365) / 12);

/** ¿A `fecha` le quedan menos de `meses`? (días calendario; una fecha vencida cuenta; sin fecha, no). */
export function quedanMenosDe(fecha: Date | null | undefined, meses: number, hoy: Date = new Date()): boolean {
  if (!fecha) return false;
  const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return (dia(fecha) - dia(hoy)) / 86_400_000 < diasDeMeses(meses);
}

export const esAlmacenCc = (almacen: string | null | undefined, r: ReglaCc = activa): boolean => r.almacenes.includes((almacen ?? '').toString().trim());

const clave = (t: string) => t.trim().replace(/\.0+$/, '').toUpperCase();

/** ¿Este lote de corta caducidad se tiene que mandar a autorizar? false = se oferta a precio normal. */
export function pidePrecio(l: { material: string; lote?: string; fecha: Date | null | undefined }, hoy: Date = new Date(), r: ReglaCc = activa): boolean {
  const suyas = r.excepciones.filter((e) => clave(e.material) === clave(l.material));
  const exc = suyas.find((e) => e.lote && clave(e.lote) === clave(l.lote ?? '')) ?? suyas.find((e) => !e.lote);
  if (exc) return exc.pide;
  return l.fecha ? quedanMenosDe(l.fecha, r.mesesPrecio, hoy) : r.sinFechaPide;
}
