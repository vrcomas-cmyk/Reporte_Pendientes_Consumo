// ---------------------------------------------------------------------------
// parecidos.ts · "Buscar parecidos": materiales del mismo Sector / Grupo Artículo que se le pueden ofrecer a quien pide otro.
// Más amplio que un sustituto (que es una equivalencia exacta aprobada a mano): aquí se ordena por parecido y por existencia.
// Puro: sin React ni stores; la UI le pasa el catálogo, el inventario y los sustitutos ya aprobados.
// ---------------------------------------------------------------------------

/** Lo mínimo que se necesita de un material del catálogo. */
export interface MaterialBase {
  material: string;
  texto: string;
  sector: string;
  grupo: string;
  /** Piezas por caja (presentación/empaque); 0 si no se conoce. */
  piezasPorCaja: number;
}

export type ClaseMedida = 'volumen' | 'masa' | 'longitud' | 'piezas';

/** Una medida leída del texto ("500 ML", "1 L", "100 PZ"), llevada a una unidad base para poder compararla. */
export interface Medida {
  /** Como aparece en el texto, para mostrarla ("500 ml"). */
  etiqueta: string;
  clase: ClaseMedida;
  /** Valor en unidad base: ml, g, mm o piezas. */
  base: number;
}

const UNIDADES: Record<string, { clase: ClaseMedida; factor: number; mostrar: string }> = {
  ml: { clase: 'volumen', factor: 1, mostrar: 'ml' },
  l: { clase: 'volumen', factor: 1000, mostrar: 'L' },
  lt: { clase: 'volumen', factor: 1000, mostrar: 'L' },
  lts: { clase: 'volumen', factor: 1000, mostrar: 'L' },
  g: { clase: 'masa', factor: 1, mostrar: 'g' },
  gr: { clase: 'masa', factor: 1, mostrar: 'g' },
  grs: { clase: 'masa', factor: 1, mostrar: 'g' },
  kg: { clase: 'masa', factor: 1000, mostrar: 'kg' },
  mm: { clase: 'longitud', factor: 1, mostrar: 'mm' },
  cm: { clase: 'longitud', factor: 10, mostrar: 'cm' },
  m: { clase: 'longitud', factor: 1000, mostrar: 'm' },
  mt: { clase: 'longitud', factor: 1000, mostrar: 'm' },
  mts: { clase: 'longitud', factor: 1000, mostrar: 'm' },
  pz: { clase: 'piezas', factor: 1, mostrar: 'pz' },
  pza: { clase: 'piezas', factor: 1, mostrar: 'pz' },
  pzas: { clase: 'piezas', factor: 1, mostrar: 'pz' },
  pieza: { clase: 'piezas', factor: 1, mostrar: 'pz' },
  piezas: { clase: 'piezas', factor: 1, mostrar: 'pz' },
};

const RE_MEDIDA = /(\d+(?:[.,]\d+)?)\s*(ml|lts|lt|l|kg|grs|gr|g|mm|cm|mts|mt|m|pzas|pza|pz|piezas|pieza)(?![a-z0-9])/i;

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Primera medida que trae la descripción, o null. "GEL 500 ML PRES 1" → 500 ml. */
export function extraerMedida(texto: string): Medida | null {
  const m = RE_MEDIDA.exec(sinAcentos(texto));
  if (!m) return null;
  const valor = Number(m[1].replace(',', '.'));
  const u = UNIDADES[m[2]];
  if (!u || !Number.isFinite(valor) || valor <= 0) return null;
  return { etiqueta: `${m[1].replace(',', '.')} ${u.mostrar}`, clase: u.clase, base: valor * u.factor };
}

const PALABRAS_VACIAS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'con', 'para', 'por', 'una', 'uno', 'sin', 'y', 'en', 'pres', 'presentacion']);

/** Palabras que distinguen a un material: sin acentos, sin la medida, sin artículos ni números sueltos. */
export function palabrasClave(texto: string): string[] {
  const t = sinAcentos(texto).replace(RE_MEDIDA, ' ');
  const set = new Set<string>();
  for (const w of t.split(/[^a-z0-9]+/)) {
    if (w.length < 2 || /^\d+$/.test(w) || PALABRAS_VACIAS.has(w)) continue;
    set.add(w);
  }
  return [...set];
}

/** Similitud de Jaccard entre dos listas de palabras (0–1). */
function jaccard(a: readonly string[], b: readonly string[]): number {
  if (!a.length || !b.length) return 0;
  const sb = new Set(b);
  const inter = a.filter((w) => sb.has(w)).length;
  return inter / (a.length + b.length - inter);
}

export interface OpcionesParecidos {
  /** Exige el mismo sector (por defecto sí). */
  mismoSector: boolean;
  /** Exige el mismo grupo de artículos (por defecto sí). */
  mismoGrupo: boolean;
  /** Exige la misma medida (500 ml = 500 ml). */
  mismaMedida: boolean;
  /** Exige la misma presentación (piezas por caja). */
  mismaPresentacion: boolean;
  /** Oculta lo que no tiene existencia. */
  soloConDisponible: boolean;
  /** Solo estos centros cuentan para el disponible; vacío = todos. */
  centros: readonly string[];
  /** Texto libre para refinar (todas las palabras deben aparecer en código o descripción). */
  busqueda: string;
}

export const OPCIONES_PARECIDOS: OpcionesParecidos = {
  mismoSector: true,
  mismoGrupo: true,
  mismaMedida: false,
  mismaPresentacion: false,
  soloConDisponible: true,
  centros: [],
  busqueda: '',
};

export type NivelParecido = 'sustituto' | 'muy' | 'parecido' | 'grupo' | 'sector';

export interface Parecido {
  material: string;
  texto: string;
  sector: string;
  grupo: string;
  /** 0–100. */
  puntaje: number;
  nivel: NivelParecido;
  /** Por qué se parece: "500 ml", "mismo grupo", "distinta medida (1 L)"… */
  razones: string[];
  /** Existencia sumando los centros considerados. */
  disponible: number;
  porCentro: Record<string, number>;
  /** ¿Ya es un sustituto aprobado del material pedido? */
  sustitutoAprobado: boolean;
  /** ¿Alcanza para cubrir lo pendiente? */
  cubre: boolean;
  medida: Medida | null;
}

export interface EntradaParecidos {
  objetivo: MaterialBase;
  universo: readonly MaterialBase[];
  /** Existencia por material y centro. */
  inventario: ReadonlyMap<string, Readonly<Record<string, number>>>;
  /** Códigos que ya son sustitutos aprobados del objetivo. */
  sustitutos: ReadonlySet<string>;
  /** Cantidad pendiente/pedida, para saber qué opciones la cubren. */
  pendiente: number;
  opciones: OpcionesParecidos;
}

const mismaMedida = (a: Medida | null, b: Medida | null) => !!a && !!b && a.clase === b.clase && Math.abs(a.base - b.base) < 1e-9;
const medidaCercana = (a: Medida | null, b: Medida | null) => !!a && !!b && a.clase === b.clase && Math.abs(a.base - b.base) / Math.max(a.base, b.base) <= 0.25;

function nivelDe(puntaje: number, sustituto: boolean, mismoGrupo: boolean): NivelParecido {
  if (sustituto) return 'sustituto';
  if (puntaje >= 70) return 'muy';
  if (puntaje >= 45) return 'parecido';
  return mismoGrupo ? 'grupo' : 'sector';
}

/** Materiales parecidos al pedido, del más parecido al menos; a igual parecido, primero lo que cubre lo pendiente y lo que más existencia tiene. */
export function buscarParecidos(e: EntradaParecidos): Parecido[] {
  const { objetivo, opciones: o } = e;
  const medidaObj = extraerMedida(objetivo.texto);
  const palabrasObj = palabrasClave(objetivo.texto);
  const consulta = palabrasClave(o.busqueda);
  const centros = new Set(o.centros);
  const out: Parecido[] = [];

  for (const m of e.universo) {
    if (m.material === objetivo.material) continue;
    const sustituto = e.sustitutos.has(m.material);
    const igualSector = !!objetivo.sector && m.sector === objetivo.sector;
    const igualGrupo = !!objetivo.grupo && m.grupo === objetivo.grupo;
    // Un sustituto aprobado se muestra siempre: ya es una equivalencia decidida a mano.
    if (!sustituto) {
      if (o.mismoSector && !igualSector) continue;
      if (o.mismoGrupo && !igualGrupo) continue;
    }

    const porCentro: Record<string, number> = {};
    let disponible = 0;
    for (const [c, q] of Object.entries(e.inventario.get(m.material) ?? {})) {
      const n = Number(q) || 0;
      if (n <= 0 || (centros.size && !centros.has(c))) continue;
      porCentro[c] = n;
      disponible += n;
    }
    if (o.soloConDisponible && disponible <= 0 && !sustituto) continue;

    const medida = extraerMedida(m.texto);
    const igualMedida = mismaMedida(medidaObj, medida);
    const igualPres = objetivo.piezasPorCaja > 0 && m.piezasPorCaja === objetivo.piezasPorCaja;
    if (!sustituto) {
      if (o.mismaMedida && !igualMedida) continue;
      if (o.mismaPresentacion && !igualPres) continue;
    }
    if (consulta.length) {
      const hay = `${m.material} ${sinAcentos(m.texto)}`;
      if (!consulta.every((w) => hay.includes(w))) continue;
    }

    const sim = jaccard(palabrasObj, palabrasClave(m.texto));
    let puntaje = (igualGrupo ? 35 : 0) + Math.round(sim * 30) + (igualPres ? 10 : 0);
    const razones: string[] = [];
    if (sustituto) razones.push('sustituto aprobado');
    if (igualGrupo) razones.push('mismo grupo'); else if (igualSector) razones.push('mismo sector');
    if (igualMedida) { puntaje += 20; razones.push(`${medida!.etiqueta} igual`); }
    else if (medidaCercana(medidaObj, medida)) { puntaje += 10; razones.push(`medida cercana (${medida!.etiqueta})`); }
    else if (medidaObj && medida && medida.clase === medidaObj.clase) razones.push(`otra medida (${medida.etiqueta})`);
    if (igualPres) razones.push('misma presentación');
    else if (objetivo.piezasPorCaja > 0 && m.piezasPorCaja > 0) razones.push(`otra presentación (${m.piezasPorCaja} pz/caja)`);
    if (sim >= 0.5) razones.push('descripción muy similar');
    puntaje = Math.min(100, puntaje);

    out.push({
      material: m.material, texto: m.texto, sector: m.sector, grupo: m.grupo,
      puntaje, nivel: nivelDe(puntaje, sustituto, igualGrupo), razones,
      disponible, porCentro, sustitutoAprobado: sustituto,
      cubre: e.pendiente > 0 && disponible >= e.pendiente, medida,
    });
  }

  return out.sort((a, b) =>
    Number(b.sustitutoAprobado) - Number(a.sustitutoAprobado)
    || b.puntaje - a.puntaje
    || Number(b.cubre) - Number(a.cubre)
    || b.disponible - a.disponible
    || a.material.localeCompare(b.material, 'es', { numeric: true }));
}
