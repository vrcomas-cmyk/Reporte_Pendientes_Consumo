// Qué se le ofrece a un cliente (o a los clientes de un ejecutivo): para sus pedidos, para lo que compra y las ofertas del mes. Puro.
import { lineasOfertaPorPedido, type LineaOferta, type Origen, type OpcionesLineas } from './ofertasEjecutivo';
import { normalizarDescripcion, type Abreviaturas } from './descripcionMaterial';
import { esExcluido, SIN_EXCLUIDOS, type Excluidos } from './materialesExcluidos';
import { etiquetaDe, ETIQUETAS_BASE, type ClaveEtiqueta, type MapaCondiciones } from './etiquetasCliente';
import { condicionesDeTexto, fechaDeCaducidad } from './precioAutorizado';
import { pidePrecio, quedanMenosDe } from './reglaCortaCaducidad';
import { claveCodigo } from '@/lib/text';
import type { ConsumoRow, Sugerencia } from './types';

export type Seccion = 'pedidos' | 'compras' | 'mes';
export const SECCIONES: { clave: Seccion; titulo: string }[] = [
  { clave: 'pedidos', titulo: 'Para tus pedidos' },
  { clave: 'compras', titulo: 'Para lo que compras' },
  { clave: 'mes', titulo: 'Ofertas del mes' },
];

export interface ConfigOfertaCliente {
  etiquetas: Record<ClaveEtiqueta, string>;
  /** Cómo se llama y a qué grupo va cada condición leída del inventario. */
  condiciones: MapaCondiciones;
  /** Ofertas especiales por material (o lote): leyenda libre; solo `2x1` cambia las cantidades. */
  promos: { material: string; lote?: string; texto: string }[];
  /** Corta caducidad se manda solo si le quedan este número de meses o menos (0 = sin tope). */
  ccMaxMeses: number;
  /** Materiales que hay que desplazar: se incluyen siempre que haya existencia vigente en los centros del cliente. */
  apoyo: string[];
  /** Marcas propias que no se ofertan: no las ven los usuarios que no son administradores ni se mandan en ofertas. */
  excluidos: Excluidos;
  /** Diccionario para limpiar descripciones (palabra → como se lee). */
  abreviaturas: Abreviaturas;
}
export const CONFIG_BASE: ConfigOfertaCliente = { etiquetas: ETIQUETAS_BASE, condiciones: {}, promos: [], ccMaxMeses: 12, apoyo: [], excluidos: SIN_EXCLUIDOS, abreviaturas: {} };

export function leerConfigOferta(texto: string | undefined | null): ConfigOfertaCliente {
  try {
    const v = JSON.parse(texto ?? '') as Partial<ConfigOfertaCliente>;
    const viejas = (v as { dosPorUno?: { material: string; lote?: string }[] }).dosPorUno;
    const promos = [...(Array.isArray(v.promos) ? v.promos : []), ...(Array.isArray(viejas) ? viejas.map((d) => ({ ...d, texto: '2x1' })) : [])].filter((x) => x?.material && x.texto);
    return {
      etiquetas: { ...ETIQUETAS_BASE, ...v.etiquetas }, condiciones: v.condiciones && typeof v.condiciones === 'object' ? v.condiciones : {}, promos,
      ccMaxMeses: typeof v.ccMaxMeses === 'number' && v.ccMaxMeses >= 0 ? v.ccMaxMeses : 12, apoyo: Array.isArray(v.apoyo) ? v.apoyo.filter(Boolean) : [], excluidos: { codigos: Array.isArray(v.excluidos?.codigos) ? v.excluidos.codigos.map(String) : [], prefijos: Array.isArray(v.excluidos?.prefijos) ? v.excluidos.prefijos.map(String) : [] }, abreviaturas: v.abreviaturas && typeof v.abreviaturas === 'object' ? v.abreviaturas : {} };
  } catch {
    return CONFIG_BASE;
  }
}

/** Leyenda de la oferta especial de un material/lote ('' = ninguna). El lote concreto manda sobre «todos los lotes». */
export function promoDe(cfg: ConfigOfertaCliente, material: string, lote: string): string {
  const suyas = cfg.promos.filter((d) => claveCodigo(d.material) === claveCodigo(material));
  const p = suyas.find((d) => d.lote && d.lote.trim().toLowerCase() === lote.trim().toLowerCase()) ?? suyas.find((d) => !d.lote);
  return p?.texto.trim() ?? '';
}
export const esDosPorUno = (texto: string): boolean => /^2\s*x\s*1$/i.test(texto.trim());

export interface LineaCliente extends LineaOferta {
  seccion: Seccion;
  etiqueta: string;
  /** Último precio que pagó, solo si la oferta es más barata; 0 = no hay ahorro que mostrar. */
  precioAnterior: number;
  promo2x1: boolean;
  /** Leyenda de la oferta especial (vacía = ninguna). */
  promo: string;
  /** Nombre del grupo en el que se muestra (la `etiqueta` es el nombre propio de su condición). */
  grupoNombre: string;
  /** Meses que le alcanza lo ofrecido según su consumo; null sin consumo. */
  meses: number | null;
  precioNormal: boolean;
  apoyo: boolean;
  /** El cliente ya compra ESTE material (no solo el que sustituye). */
  loCompra: boolean;
  /** Su historial con este material, para mostrárselo. */
  ultimoMes: string;
  ultimaCantidad: number;
  consumoMensual: number;
  /** Condición normalizada (clave estable; el texto puede renombrarse). */
  cond: ClaveEtiqueta;
  origenes: Origen[];
}

/** Caducado = tiene fecha y ya pasó. Sin fecha (o ilegible) NO es caducado. */
export function caducado(caducidad: unknown, hoy: Date = new Date()): boolean {
  const f = fechaDeCaducidad(caducidad as string | Date | null | undefined);
  return !!f && f.getTime() < new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
}

/** Junta renglones por la llave dada (material) conservando el orden en que aparece cada grupo: para mostrar el material y, dentro, sus lotes. */
export function agrupar<T>(lineas: readonly T[], llave: (l: T) => string): T[][] {
  const m = new Map<string, T[]>();
  for (const l of lineas) m.set(llave(l), [...(m.get(llave(l)) ?? []), l]);
  return [...m.values()];
}

/** Un mismo lote con la misma condición, precio y promoción se junta aunque esté en varios centros: un renglón con el acumulado (el desglose queda en `origenes`). */
export function unirCentros(lineas: readonly LineaCliente[]): LineaCliente[] {
  const m = new Map<string, LineaCliente>();
  for (const l of lineas) {
    const k = [l.destinatario, l.materialOfertado, l.lote, l.cond, l.etiqueta, l.precio, l.promo].join('|');
    const g = m.get(k);
    if (!g) { m.set(k, { ...l, origenes: l.origenes.map((o) => ({ ...o })) }); continue; }
    g.disponible += l.disponible;
    for (const o of l.origenes) {
      const ya = g.origenes.find((x) => x.centro === o.centro && x.almacen === o.almacen);
      if (ya) ya.cantidad += o.cantidad; else g.origenes.push({ ...o });
    }
    if (l.meses !== null) g.meses = Math.round(((g.meses ?? 0) + l.meses) * 10) / 10;
    const t = (c: string) => fechaDeCaducidad(c)?.getTime() ?? Infinity;
    if (t(l.caducidad) < t(g.caducidad)) g.caducidad = l.caducidad;
    if (g.centroOrigen !== l.centroOrigen) g.centroOrigen = '';
    if (g.almacenOrigen !== l.almacenOrigen) g.almacenOrigen = '';
  }
  return [...m.values()];
}

export type ModoEnvio = 'materiales' | 'lotes' | 'todo';

/** Qué se manda: los N primeros materiales (con todos sus lotes), los N primeros lotes, o todo. Siempre en el orden de prioridad que traen las líneas;
 * los materiales de apoyo entran siempre y no cuentan. */
export function acotarOferta(lineas: readonly LineaCliente[], modo: ModoEnvio, n: number, cliente: (l: LineaCliente) => string): LineaCliente[] {
  if (modo === 'todo') return [...lineas];
  const vistos = new Map<string, Set<string>>();
  return lineas.filter((l) => {
    if (l.apoyo) return true;
    const s = vistos.get(cliente(l)) ?? new Set<string>();
    vistos.set(cliente(l), s);
    const clave = modo === 'lotes' ? `${l.materialOfertado}|${l.lote}|${l.cond}|${l.precio}|${l.promo2x1}` : l.materialOfertado;
    if (!s.has(clave) && s.size >= n) return false;
    s.add(clave);
    return true;
  });
}

export interface EntradaOfertaCliente {
  pedidos: readonly Sugerencia[];
  consumo: readonly ConsumoRow[];
  /** Materiales con alguna condición, para «Ofertas del mes» (vacío = sin esa sección). */
  materialesEnOferta: readonly string[];
  filasDe: (material: string) => { filas: Sugerencia[]; precioDe: (f: Sugerencia) => number };
  secciones: ReadonlySet<Seccion>;
  opciones: OpcionesLineas;
  config: ConfigOfertaCliente;
  /** Descripción del catálogo por material (si no, la de la fila). */
  descripcionDe?: (material: string) => string;
}

const BLANCO: Sugerencia = {
  gpoCte: '', fecha: '', oc: '', pedido: '', gpoVdor: '', solicitante: '', destinatario: '', razonSocial: '', centroPedido: '', almacen: '',
  materialSolicitado: '', materialBase: '', descripcionSolicitada: '', cantidadPedido: 0, cantidadPendiente: 1, cantidadOfertar: 0, precio: 0,
  consumoPromedio: 0, fuente: '', materialSugerido: '', descripcionSugerida: '', centroSugerido: '', almacenSugerido: '', disponible: 0, lote: '',
  fechaCaducidad: '', mesesVigenciaLote: 0, centroInv: '', mesesInventario: 0, promedioConsumo12M: 0, cantTransito: 0, bloqueado: '', invByCenter: {}, raw: {},
};

const llaveLote = (l: LineaOferta) => `${l.destinatario}|${l.materialOfertado}|${l.lote}|${l.centroOrigen}|${l.almacenOrigen}`;

/** Arma las líneas ya etiquetadas, sin repetir lote por destinatario y en orden de prioridad. */
export function ofertaParaCliente(e: EntradaOfertaCliente): LineaCliente[] {
  // Centro permitido: el del pedido/consumo + «Considerar centros» (sin ninguno marcado, solo el propio).
  const armar = (bo: Sugerencia, propios: readonly string[]) =>
    lineasOfertaPorPedido([bo], (x) => e.filasDe(x.materialBase || x.materialSolicitado), { ...e.opciones, centros: [...propios, ...e.opciones.centros] });

  const consumoDe = new Map(e.consumo.map((c) => [`${c.destinatario}|${claveCodigo(c.material)}`, c]));
  const vistas = new Set<string>();
  const esApoyo = new Set(e.config.apoyo.map(claveCodigo));
  const out: LineaCliente[] = [];

  const agregar = (seccion: Seccion, lineas: LineaOferta[]) => {
    for (const l of lineas) {
      const et = etiquetaDe(l.condicion, e.config.etiquetas, e.config.condiciones);
      const clave = et?.clave;
      if (!et || !clave || caducado(l.caducidad) || vistas.has(llaveLote(l)) || esExcluido(l.materialOfertado, e.config.excluidos)) continue;
      // Corta caducidad: solo se manda lo que vence en N meses o menos (un lote del 1032 con más tiempo no se ofrece). Sin fecha se conserva.
      if (e.config.ccMaxMeses > 0 && condicionesDeTexto(l.condicion).cc) {
        const f = fechaDeCaducidad(l.caducidad);
        if (f && !quedanMenosDe(f, e.config.ccMaxMeses)) continue;
      }
      const precioNormal = !l.precio && condicionesDeTexto(l.condicion).cc && !pidePrecio({ material: l.materialOfertado, lote: l.lote, fecha: fechaDeCaducidad(l.caducidad) });
      const apoyo = esApoyo.has(claveCodigo(l.materialOfertado));
      if (seccion === 'compras' && !apoyo && !l.precio && !precioNormal) continue;
      if (seccion === 'mes' && !apoyo && (!l.precio || clave === 'disponible' || clave === 'alternativa')) continue;
      const promo = promoDe(e.config, l.materialOfertado, l.lote);
      const promo2x1 = esDosPorUno(promo);
      const disponible = promo2x1 ? Math.floor(l.disponible / 2) : l.disponible;
      if (disponible <= 0) continue;
      vistas.add(llaveLote(l));
      const c = consumoDe.get(`${l.destinatario}|${claveCodigo(l.materialOfertado)}`) ?? consumoDe.get(`${l.destinatario}|${claveCodigo(l.materialSolicitado)}`);
      // El ahorro se compara solo contra el MISMO material: contra el que sustituye sería engañoso.
      const mismo = consumoDe.get(`${l.destinatario}|${claveCodigo(l.materialOfertado)}`);
      const anterior = mismo?.precioUnitarioUltima ?? 0;
      const mensual = c?.consumoPromedioMensual ?? 0;
      out.push({
        ...l, disponible, seccion, apoyo, cond: clave, promo, grupoNombre: et.grupo, origenes: [{ centro: l.centroOrigen, almacen: l.almacenOrigen, cantidad: disponible }],
        descripcionOfertada: normalizarDescripcion(e.descripcionDe?.(l.materialOfertado) || l.descripcionOfertada, e.config.abreviaturas, l.materialOfertado), loCompra: !!mismo, ultimoMes: mismo?.ultimoMesFacturacion ?? '', ultimaCantidad: mismo?.cantidadUltima ?? 0, consumoMensual: Math.round(mismo?.consumoPromedioMensual ?? 0), etiqueta: et.nombre, promo2x1, precioNormal,
        precioAnterior: l.precio > 0 && anterior > l.precio ? anterior : 0,
        meses: mensual > 0 ? Math.round(((promo2x1 ? disponible * 2 : disponible) / mensual) * 10) / 10 : null,
      });
    }
  };

  if (e.secciones.has('pedidos')) agregar('pedidos', e.pedidos.flatMap((bo) => armar(bo, [bo.centroPedido])));

  // Un renglón «virtual» por cliente + material consumido (sin pedido).
  const virtual = (c: ConsumoRow, material: string, texto: string): Sugerencia => ({
    ...BLANCO, gpoVdor: c.gpoVdor, solicitante: c.solicitante, destinatario: c.destinatario, razonSocial: c.razonSocial,
    centroPedido: c.centro, materialSolicitado: material, materialBase: material, descripcionSolicitada: texto,
  });
  const sinPedido = (l: LineaOferta): LineaOferta => ({ ...l, pendiente: 0 });

  if (e.secciones.has('compras')) {
    agregar('compras', e.consumo.filter((c) => c.consumoPromedioMensual > 0).flatMap((c) => armar(virtual(c, c.material, c.textoMaterial), [c.centro])).map(sinPedido));
  }

  const delMes = [...new Set([...e.config.apoyo, ...(e.secciones.has('mes') ? e.materialesEnOferta : [])])];
  if (delMes.length) {
    const porCliente = new Map<string, { base: ConsumoRow; centros: Set<string> }>();
    const anotar = (base: ConsumoRow) => {
      const x = porCliente.get(base.destinatario) ?? { base, centros: new Set<string>() };
      x.centros.add(base.centro);
      porCliente.set(base.destinatario, x);
    };
    for (const c of e.consumo) anotar(c);
    for (const p of e.pedidos) anotar({ destinatario: p.destinatario, razonSocial: p.razonSocial, solicitante: p.solicitante, gpoVdor: p.gpoVdor, centro: p.centroPedido } as ConsumoRow);
    for (const { base, centros } of porCliente.values()) {
      agregar('mes', delMes.flatMap((m) => armar(virtual(base, m, ''), [...centros])).map(sinPedido));
    }
  }

  const orden = SECCIONES.map((s) => s.clave);
  const compra = (l: LineaCliente) => (l.meses === null ? 1 : 0);
  return unirCentros(out.sort((x, y) => Number(y.apoyo) - Number(x.apoyo) || orden.indexOf(x.seccion) - orden.indexOf(y.seccion) || compra(x) - compra(y) || (x.caducidad || '9999').localeCompare(y.caducidad || '9999')));
}
