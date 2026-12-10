// ---------------------------------------------------------------------------
// busquedaGlobal.ts · Índice y búsqueda de la paleta Ctrl+K: materiales, pedidos, clientes y lotes. Puro.
// ---------------------------------------------------------------------------
import { claveCodigo, norm } from '@/lib/text';
import { fechaLocalDeIso } from './ajusteCaducidad';

export type TipoResultado = 'material' | 'pedido' | 'cliente' | 'lote';

export interface EntradaBusqueda {
  tipo: TipoResultado;
  id: string;
  /** Código principal (material, pedido, destinatario o lote). */
  codigo: string;
  titulo: string;
  detalle: string;
  material?: string;
  /** Pedido bloqueado: clave de su línea y motivo. */
  boKey?: string;
  bloqueado?: string;
  centro?: string;
  almacen?: string;
  /** Lote disponible que vence en ≤ `DIAS_POR_VENCER`. */
  porVencer?: boolean;
  codigoNorm: string;
  textoNorm: string;
}

export const DIAS_POR_VENCER = 30;

export interface FuentesBusqueda {
  materiales: readonly { material: string; texto: string }[];
  pedidos: readonly { k: string; pedido: string; destinatario: string; razonSocial: string; bloqueado: string }[];
  clientes: readonly { destinatario: string; razonSocial: string }[];
  lotes: readonly { material: string; textoBreve: string; centro: string; almacen: string; lote: string; fechaCaducidad: string | null; cantidadDisp: number }[];
}

const sinAcentos = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const codigoComparable = (v: unknown): string => sinAcentos(claveCodigo(v));

function entrada(e: Omit<EntradaBusqueda, 'codigoNorm' | 'textoNorm'>): EntradaBusqueda {
  return { ...e, codigoNorm: codigoComparable(e.codigo), textoNorm: sinAcentos(`${e.titulo} ${e.detalle}`) };
}

export function construirIndice(f: FuentesBusqueda, hoy: Date = new Date()): EntradaBusqueda[] {
  const mapa = new Map<string, EntradaBusqueda>();
  const poner = (e: EntradaBusqueda) => { if (!mapa.has(e.id)) mapa.set(e.id, e); };
  for (const m of f.materiales) {
    const codigo = claveCodigo(m.material);
    if (codigo) poner(entrada({ tipo: 'material', id: `m:${codigo}`, codigo, material: codigo, titulo: codigo, detalle: norm(m.texto) }));
  }
  // Un resultado por pedido; si alguna de sus líneas está bloqueada, esa es la que se ofrece.
  for (const p of f.pedidos) {
    const codigo = norm(p.pedido);
    if (!codigo) continue;
    const id = `p:${codigo}`;
    const previo = mapa.get(id);
    const bloqueado = norm(p.bloqueado);
    if (previo && (previo.bloqueado || !bloqueado)) continue;
    const detalle = [norm(p.razonSocial), norm(p.destinatario), bloqueado && `Bloqueado: ${bloqueado}`].filter(Boolean).join(' · ');
    mapa.set(id, entrada({ tipo: 'pedido', id, codigo, titulo: `Pedido ${codigo}`, detalle, boKey: p.k, ...(bloqueado ? { bloqueado } : {}) }));
  }
  for (const c of f.clientes) {
    const codigo = norm(c.destinatario);
    if (codigo) poner(entrada({ tipo: 'cliente', id: `c:${codigo}`, codigo, titulo: norm(c.razonSocial) || codigo, detalle: `Destinatario ${codigo}` }));
  }
  const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  for (const l of f.lotes) {
    const codigo = norm(l.lote);
    if (!codigo) continue;
    const material = claveCodigo(l.material);
    const fecha = fechaLocalDeIso(l.fechaCaducidad ?? '');
    const dias = fecha ? Math.round((dia(fecha) - dia(hoy)) / 86_400_000) : null;
    const vence = dias === null ? 'caducidad NA' : dias < 0 ? 'vencido' : `vence en ${dias} d`;
    poner(entrada({
      tipo: 'lote', id: `l:${material}|${codigo}|${l.centro}|${l.almacen}`, codigo, material, centro: l.centro, almacen: l.almacen,
      titulo: `Lote ${codigo}`,
      detalle: [material, norm(l.textoBreve), `${l.centro}·${l.almacen}`, vence].filter(Boolean).join(' · '),
      porVencer: dias !== null && dias >= 0 && dias <= DIAS_POR_VENCER && l.cantidadDisp >= 1,
    }));
  }
  return [...mapa.values()];
}

/** 0 = código exacto, 1 = el código empieza así, 2 = el código lo contiene, 3 = todas las palabras están en el texto. */
function rango(e: EntradaBusqueda, codigo: string, palabras: string[]): number | null {
  if (e.codigoNorm === codigo) return 0;
  if (e.codigoNorm.startsWith(codigo)) return 1;
  if (e.codigoNorm.includes(codigo)) return 2;
  return palabras.every((p) => e.textoNorm.includes(p)) ? 3 : null;
}

export function buscar(indice: readonly EntradaBusqueda[], consulta: string, { porGrupo = 6 }: { porGrupo?: number } = {}): Record<TipoResultado, EntradaBusqueda[]> {
  const salida: Record<TipoResultado, EntradaBusqueda[]> = { material: [], pedido: [], cliente: [], lote: [] };
  const q = consulta.trim();
  if (q.length < 2) return salida;
  const codigo = codigoComparable(q);
  const palabras = sinAcentos(q).split(/\s+/).filter(Boolean);
  const hallados: { e: EntradaBusqueda; r: number }[] = [];
  for (const e of indice) {
    const r = rango(e, codigo, palabras);
    if (r !== null) hallados.push({ e, r });
  }
  hallados.sort((a, b) => a.r - b.r || a.e.codigoNorm.localeCompare(b.e.codigoNorm));
  for (const { e } of hallados) if (salida[e.tipo].length < porGrupo) salida[e.tipo].push(e);
  return salida;
}
