import { Fragment, useMemo, useState } from 'react';
import { alternarExcluido, esExcluido } from '@/core/materialesExcluidos';
import { Ban } from 'lucide-react';
import { ChevronDown, ChevronRight, Star } from 'lucide-react';
import { usePermissionsStore } from '@/store/permissionsStore';
import { toast } from '@/store/toastStore';
import { emailLocal } from '@/lib/sesionLocal';
import { loadConfigOferta, saveConfigOferta } from '@/services/ofertaClienteConfigService';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/feedback/EmptyState';
import { formatCurrency, formatNumber } from '@/lib/utils';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { useConfigOferta } from '@/services/ofertaClienteConfigService';
import { useCentrosFiltroStore } from '@/store/centrosFiltroStore';
import { CentrosFiltroBar } from '@/modules/analytics/panels/CentrosFiltroBar';
import { etiquetaDe, ORDEN_ETIQUETAS, type ClaveEtiqueta } from '@/core/etiquetasCliente';
import { avisoRastro, rastroPorMaterial, type Rastro } from '@/core/ofrecidoA';
import { cantidadValida, type ItemCarrito } from '@/core/carritoOferta';
import { claveCodigo } from '@/lib/text';
import { matchesQuery } from '@/modules/analytics/helpers';
import { esFilaPrecioNormal, filasOfertablesDe, llaveFila, precioDeFilaOferta } from '@/modules/analytics/filasOfertables';
import { condicionDeLote, condicionesDeTexto, fechaDeCaducidad } from '@/core/precioAutorizado';
import { quedanMenosDe } from '@/core/reglaCortaCaducidad';
import type { Envio } from '@/core/envioOfertas';
import { precioYaPedido, type Aviso } from '@/core/avisosOfertas';
import { crearAviso } from '@/services/avisosOfertasService';
import { CarritoOferta } from './CarritoOferta';

const TOPE = 200;

/** Inventario general de ofertas: materiales con sus lotes (centro, almacén, caducidad, condición, precio) para elegir qué ofrecer. Sale de la misma existencia que «Inventario con condición». */
export function InventarioOfertas({ envios, carrito, setCarrito, avisos, recargarAvisos }: { envios: Envio[]; carrito: ItemCarrito[]; setCarrito: (f: (x: ItemCarrito[]) => ItemCarrito[]) => void; avisos: Aviso[]; recargarAvisos: () => void }) {
  const a = useAnalytics();
  const config = useConfigOferta();
  const centros = useCentrosFiltroStore((s) => s.centros);
  const [q, setQ] = useState('');
  const [sector, setSector] = useState('');
  const [grupoArt, setGrupoArt] = useState('');
  const [clave, setClave] = useState<'' | ClaveEtiqueta>('');
  const [abierto, setAbierto] = useState<ReadonlySet<string>>(new Set());
  const esAdmin = usePermissionsStore((s) => !!s.perms?.isAdmin);
  // Ofertas especiales: materiales de desgaste rápido que decide el responsable (la lista «apoyo» de Administración → Ofertas).
  const [apoyoLocal, setApoyoLocal] = useState<string[] | null>(null);
  const apoyo = useMemo(() => new Set((apoyoLocal ?? config.apoyo).map(claveCodigo)), [apoyoLocal, config.apoyo]);
  const [excluidosLocal, setExcluidosLocal] = useState<typeof config.excluidos | null>(null);
  const excluidos = excluidosLocal ?? config.excluidos;
  const excluir = async (material: string) => {
    try {
      const cfg = await loadConfigOferta(true);
      const nuevo = alternarExcluido(cfg.excluidos, material);
      await saveConfigOferta({ ...cfg, excluidos: nuevo }, await emailLocal('desconocido'));
      setExcluidosLocal(nuevo);
      toast.success(esExcluido(material, nuevo) ? 'Excluido de las ofertas' : 'Vuelve a ofertarse');
    } catch { toast.error('No se pudo guardar la exclusión'); }
  };
  const marcarEspecial = async (material: string) => {
    try {
      const cfg = await loadConfigOferta(true);
      const k = claveCodigo(material);
      const nueva = cfg.apoyo.some((m) => claveCodigo(m) === k) ? cfg.apoyo.filter((m) => claveCodigo(m) !== k) : [...cfg.apoyo, material];
      await saveConfigOferta({ ...cfg, apoyo: nueva }, await emailLocal('desconocido'));
      setApoyoLocal(nueva);
    } catch { toast.error('No se pudo guardar la oferta especial'); }
  };

  const rastro = useMemo(() => rastroPorMaterial(
    envios.flatMap((e) => e.lineas.map((l) => ({ material: l.material, cliente: l.cliente, respuesta: l.respuesta }))),
    a.boSeg.flatMap((i) => (i.bo.bloqueado ? [] : [{ material: i.bo.materialSolicitado, cliente: i.bo.razonSocial || i.bo.destinatario }])),
  ), [envios, a.boSeg]);

  // Materiales que tienen algo ofertable (una fila por material); los lotes se leen al abrirlo.
  const materiales = useMemo(() => {
    const m = new Map<string, { material: string; texto: string; sector: string; grupo: string; claves: Set<ClaveEtiqueta>; cantidad: number; porClave: Map<ClaveEtiqueta, { cantidad: number; precios: number[] }> }>();
    for (const r of a.invCondicionLibros) {
      const et = etiquetaDe(r.condicion, config.etiquetas, config.condiciones);
      if (!et) continue;
      const cantidad = centros.length ? centros.reduce((t, c) => t + (r.invByCenter[c] ?? 0), 0) : r.invSuma;
      if (cantidad <= 0) continue;
      const x = m.get(r.material) ?? { material: r.material, texto: a.enrich.matTexto(r.material) || r.textoBreve, sector: a.enrich.matSector(r.material) || '', grupo: a.enrich.matGrupo(r.material) || '', claves: new Set<ClaveEtiqueta>(), cantidad: 0, porClave: new Map() };
      x.claves.add(et.clave); x.cantidad += cantidad;
      const g = x.porClave.get(et.clave) ?? { cantidad: 0, precios: [] };
      g.cantidad += cantidad;
      const precio = a.preciosAutorizados.precio(r.material, r.condicion) ?? a.preciosAutorizados.precio(r.material, condicionDeLote(r.condicion, '')) ?? 0;
      if (precio > 0) g.precios.push(precio);
      x.porClave.set(et.clave, g);
      m.set(r.material, x);
    }
    return [...m.values()].sort((x, y) => x.material.localeCompare(y.material));
  }, [a.invCondicionLibros, a.enrich, a.preciosAutorizados, config, centros]);

  const sectores = useMemo(() => [...new Set(materiales.map((f) => f.sector).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es')), [materiales]);
  const grupos = useMemo(() => [...new Set(materiales.map((f) => f.grupo).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es')), [materiales]);
  const visibles = useMemo(() => materiales.filter((f) => (!sector || f.sector === sector) && (!grupoArt || f.grupo === grupoArt) && (!clave || f.claves.has(clave))
    && (!q.trim() || matchesQuery(q, `${f.material} ${f.texto} ${f.sector} ${f.grupo}`))), [materiales, sector, grupoArt, clave, q]);

  // Bloques: primero las ofertas especiales y luego cada condición. Un material con lotes en dos condiciones sale en las dos, cada una con lo suyo.
  const secciones = useMemo(() => {
    const out: { id: string; titulo: string; nota?: string; items: typeof visibles }[] = [];
    const especiales = visibles.filter((f) => apoyo.has(claveCodigo(f.material)));
    if (especiales.length) out.push({ id: 'especial', titulo: 'Ofertas especiales', nota: 'Desgaste rápido: conviene ofrecerlos siempre', items: especiales });
    for (const c of ORDEN_ETIQUETAS) {
      const items = visibles.filter((f) => f.claves.has(c));
      if (items.length) out.push({ id: c, titulo: config.etiquetas[c], items });
    }
    return out;
  }, [visibles, apoyo, config.etiquetas]);

  const [cerradas, setCerradas] = useState<ReadonlySet<string>>(new Set());
  const alternarSeccion = (id: string) => setCerradas((x) => { const n = new Set(x); if (!n.delete(id)) n.add(id); return n; });
  const alternar = (m: string) => setAbierto((s) => { const n = new Set(s); if (!n.delete(m)) n.add(m); return n; });

  if (!materiales.length) return <EmptyState title="Sin inventario ofertable" description="Carga el inventario con condición para ver aquí las ofertas." />;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 pt-3">
        <section aria-labelledby="centros-inv">
          <h3 id="centros-inv" className="text-sm font-semibold">Centros</h3>
          <CentrosFiltroBar centroPedido="" sufijo="a considerar" />
        </section>
        <div className="flex flex-wrap items-center gap-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar material o descripción…" className="max-w-xs" aria-label="Buscar" />
          <Select value={clave} onChange={(e) => setClave(e.target.value as '' | ClaveEtiqueta)} className="w-auto" aria-label="Condición">
            <option value="">Todas las condiciones</option>
            {ORDEN_ETIQUETAS.map((c) => <option key={c} value={c}>{config.etiquetas[c]}</option>)}
          </Select>
          <Select value={sector} onChange={(e) => setSector(e.target.value)} className="w-auto" aria-label="Sector"><option value="">Todos los sectores</option>{sectores.map((s) => <option key={s}>{s}</option>)}</Select>
          <Select value={grupoArt} onChange={(e) => setGrupoArt(e.target.value)} className="w-auto" aria-label="Grupo de artículos"><option value="">Todos los grupos</option>{grupos.map((s) => <option key={s}>{s}</option>)}</Select>
          <span className="text-xs text-text-muted">{formatNumber(visibles.length)} materiales{visibles.length > TOPE ? ` · por bloque se muestran ${TOPE}` : ''}</span>
        </div>
      </div>
      <div className="mt-3 min-h-0 flex-1 overflow-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-[1] bg-bg-inset text-left text-xs text-text-muted">
            <tr><th className="w-8 px-2 py-2" /><th className="px-3 py-2 font-medium">Material</th><th className="px-3 py-2 font-medium">Sector · grupo</th><th className="px-3 py-2 text-right font-medium">Disponible</th><th className="px-3 py-2 text-right font-medium">Precio</th><th className="px-3 py-2 font-medium">Ya ofrecido / pedido</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {secciones.map((sec) => (
              <Fragment key={sec.id}>
                <tr className="border-y border-border-strong bg-accent-soft">
                  <th colSpan={6} scope="colgroup" className="p-0 text-left">
                    <button type="button" aria-expanded={!cerradas.has(sec.id)} onClick={() => alternarSeccion(sec.id)} className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent-soft/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                      {cerradas.has(sec.id) ? <ChevronRight className="size-5 shrink-0 text-accent" /> : <ChevronDown className="size-5 shrink-0 text-accent" />}
                      {sec.id === 'especial' && <Star className="size-4 shrink-0 fill-warning text-warning" aria-hidden />}
                      <span className="text-base font-semibold text-text">{sec.titulo}</span>
                      <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-xs font-semibold tabular-nums text-text-muted">{formatNumber(sec.items.length)} materiales</span>
                      {sec.nota && <span className="hidden text-xs text-text-muted sm:inline">{sec.nota}</span>}
                    </button>
                  </th>
                </tr>
                {!cerradas.has(sec.id) && sec.items.slice(0, TOPE).map((f) => {
              const r = rastro.get(claveCodigo(f.material));
              const kAb = `${sec.id}|${f.material}`;
              const abierta = abierto.has(kAb);
              const grupoSec = sec.id === 'especial' ? undefined : f.porClave.get(sec.id as ClaveEtiqueta);
              const precios = sec.id === 'especial' ? [...f.porClave.values()].flatMap((g) => g.precios) : grupoSec?.precios ?? [];
              const cant = grupoSec?.cantidad ?? f.cantidad;
              const elegidos = carrito.filter((i) => i.material === f.material).length;
              return (
                <Fragment key={`${sec.id}|${f.material}`}>
                  <tr className={`cursor-pointer hover:bg-bg-inset/50 ${esExcluido(f.material, excluidos) ? 'opacity-50' : ''}`} onClick={() => alternar(kAb)}>
                    <td className="px-2 py-1.5">
                      <button type="button" aria-expanded={abierta} aria-label={`${abierta ? 'Cerrar' : 'Ver'} lotes de ${f.material}`} className="grid min-h-8 min-w-8 place-items-center" onClick={(e) => { e.stopPropagation(); alternar(kAb); }}>
                        {abierta ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                      </button>
                    </td>
                    <td className="px-3 py-1.5"><span className="font-mono text-xs font-semibold">{f.material}</span> <span className="text-text-muted">{f.texto}</span>{elegidos > 0 && <span className="ml-2 rounded bg-accent-soft px-1.5 text-xs font-semibold text-accent">{elegidos} elegido(s)</span>}
                      {esExcluido(f.material, excluidos) && <span className="ml-2 rounded bg-danger/15 px-1.5 text-xs font-semibold text-danger">Excluido</span>}
                      {esAdmin && <button type="button" className="ml-1 inline-grid min-h-8 min-w-8 place-items-center align-middle" title={esExcluido(f.material, excluidos) ? 'Volver a ofertar' : 'Excluir de las ofertas (marca propia)'} aria-label={esExcluido(f.material, excluidos) ? `Volver a ofertar ${f.material}` : `Excluir ${f.material} de las ofertas`} aria-pressed={esExcluido(f.material, excluidos)} onClick={(e) => { e.stopPropagation(); void excluir(f.material); }}><Ban className={`size-4 ${esExcluido(f.material, excluidos) ? 'text-danger' : 'text-text-faint'}`} /></button>}
                      {esAdmin && <button type="button" className="ml-2 inline-grid min-h-8 min-w-8 place-items-center align-middle" title={apoyo.has(claveCodigo(f.material)) ? 'Quitar de ofertas especiales' : 'Marcar como oferta especial (desgaste rápido)'} aria-label={apoyo.has(claveCodigo(f.material)) ? `Quitar ${f.material} de ofertas especiales` : `Marcar ${f.material} como oferta especial`} aria-pressed={apoyo.has(claveCodigo(f.material))} onClick={(e) => { e.stopPropagation(); void marcarEspecial(f.material); }}><Star className={`size-4 ${apoyo.has(claveCodigo(f.material)) ? 'fill-warning text-warning' : 'text-text-faint'}`} /></button>}</td>
                    <td className="px-3 py-1.5 text-text-muted">{[f.sector, f.grupo].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatNumber(cant)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{precios.length ? <span className="font-semibold">{formatCurrency(Math.min(...precios))}{Math.max(...precios) > Math.min(...precios) ? <span className="font-normal text-text-muted"> – {formatCurrency(Math.max(...precios))}</span> : null}</span> : <span className="text-xs text-text-faint">Sin precio</span>}</td>
                    <td className="px-3 py-1.5 text-xs text-text-muted">{[r?.ofrecidoA.length ? `Ofrecido a ${r.ofrecidoA.length}` : '', r?.pedidoPor.length ? `Pedido por ${r.pedidoPor.length}` : ''].filter(Boolean).join(' · ') || '—'}</td>
                  </tr>
                  {abierta && <tr><td colSpan={6} className="bg-bg-inset/30 p-0"><Lotes material={f.material} soloClave={sec.id === 'especial' ? undefined : (sec.id as ClaveEtiqueta)} carrito={carrito} setCarrito={setCarrito} rastro={r} avisos={avisos} recargarAvisos={recargarAvisos} /></td></tr>}
                </Fragment>
              );
            })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <CarritoOferta items={carrito} setItems={setCarrito} rastro={rastro} />
    </div>
  );
}

/** Lotes de un material: dónde están (centro y almacén), caducidad, condición, precio autorizado y casilla para ofrecerlos. */
function Lotes({ material, soloClave, carrito, setCarrito, rastro, avisos, recargarAvisos }: { material: string; soloClave?: ClaveEtiqueta; carrito: ItemCarrito[]; setCarrito: (f: (x: ItemCarrito[]) => ItemCarrito[]) => void; rastro?: Rastro; avisos: Aviso[]; recargarAvisos: () => void }) {
  const a = useAnalytics();
  const config = useConfigOferta();
  const centros = useCentrosFiltroStore((s) => s.centros);
  const lotes = useMemo(() => {
    const { filas } = filasOfertablesDe(a, material);
    return filas.flatMap((f) => {
      const et = etiquetaDe(f.fuente, config.etiquetas, config.condiciones);
      if (!et || (soloClave && et.clave !== soloClave)) return [];
      if (centros.length && f.centroSugerido && !centros.includes(f.centroSugerido)) return [];
      const fecha = fechaDeCaducidad(f.fechaCaducidad);
      // Corta caducidad solo se ofrece hasta el tope de meses configurado (igual que en la liga).
      if (config.ccMaxMeses > 0 && condicionesDeTexto(f.fuente).cc && fecha && !quedanMenosDe(fecha, config.ccMaxMeses)) return [];
      if (esExcluido(material, config.excluidos)) return [];
      const normal = esFilaPrecioNormal(f);
      const item: ItemCarrito = {
        key: llaveFila(f), material, descripcion: a.enrich.matTexto(material) || f.descripcionSugerida, sector: a.enrich.matSector(material) || '', grupo: a.enrich.matGrupo(material) || '', um: a.enrich.matUm(material) || '',
        centro: f.centroSugerido, almacen: f.almacenSugerido, lote: f.lote, caducidad: f.fechaCaducidad, condicionTexto: f.fuente, cond: et.clave, nombre: et.nombre, grupoNombre: et.grupo,
        disponible: f.disponible, cantidad: f.disponible, precio: precioDeFilaOferta(a, f), precioNormal: normal,
      };
      return [item];
    });
  }, [a, material, soloClave, config, centros]);

  if (!lotes.length) return <p className="px-6 py-3 text-xs text-text-muted">Sin lotes ofertables con los centros elegidos.</p>;
  const aviso = avisoRastro(rastro, '');
  const pedirPrecio = async (l: ItemCarrito) => {
    try {
      await crearAviso({ tipo: 'precio', material, lote: l.lote, condicion: l.condicionTexto, centro: l.centro, texto: `Falta precio autorizado de ${l.nombre}.` }, await emailLocal('desconocido'));
      recargarAvisos();
      toast.success('Solicitud enviada al responsable', 'Te avisará aquí cuando el precio esté autorizado.');
    } catch { toast.error('No se pudo pedir el precio', 'Revisa la conexión o que esté aplicada la migración 0040.'); }
  };
  const alternarLote = (i: ItemCarrito) => setCarrito((x) => (x.some((y) => y.key === i.key) ? x.filter((y) => y.key !== i.key) : [...x, i]));
  return (
    <div className="px-3 py-2">
      {aviso && <p className="mb-1 text-xs text-warning">{aviso}</p>}
      <table className="w-full text-xs">
        <thead className="text-left text-text-muted">
          <tr><th className="w-8 py-1" /><th className="py-1 font-medium">Centro</th><th className="py-1 font-medium">Almacén</th><th className="py-1 font-medium">Lote</th><th className="py-1 font-medium">Caducidad</th><th className="py-1 font-medium">Condición</th><th className="py-1 text-right font-medium">Disponible</th><th className="py-1 text-right font-medium">Precio</th><th className="py-1 text-right font-medium">Ofrecer</th></tr>
        </thead>
        <tbody className="divide-y divide-border">
          {lotes.map((l) => {
            const en = carrito.find((y) => y.key === l.key);
            return (
              <tr key={l.key} className={en ? 'bg-accent-soft/40' : ''}>
                <td className="py-1"><input type="checkbox" checked={!!en} onChange={() => alternarLote(l)} aria-label={`Ofrecer lote ${l.lote || 'general'} de ${material} en ${l.centro || 'varios centros'}`} className="size-5" /></td>
                <td className="py-1 tabular-nums">{l.centro || '—'}</td>
                <td className="py-1 tabular-nums">{l.almacen}</td>
                <td className="py-1 font-mono">{l.lote || 'Sin lote'}</td>
                <td className="py-1"><Caducidad iso={l.caducidad} /></td>
                <td className="py-1">{l.nombre}</td>
                <td className="py-1 text-right tabular-nums">{formatNumber(l.disponible)}</td>
                <td className="py-1 text-right tabular-nums">{l.precio ? formatCurrency(l.precio) : l.precioNormal ? 'Precio normal' : precioYaPedido(avisos, material, l.condicionTexto)
                  ? <span className="text-warning">Precio solicitado</span>
                  : <button type="button" className="min-h-8 rounded border border-border px-2 text-xs font-medium hover:bg-bg-inset" onClick={() => void pedirPrecio(l)}>Pedir precio</button>}</td>
                <td className="py-1 text-right">
                  {en ? <input type="number" inputMode="numeric" min={1} max={l.disponible} value={en.cantidad} aria-label={`Cantidad a ofrecer del lote ${l.lote}`}
                    onChange={(e) => setCarrito((x) => x.map((y) => (y.key === l.key ? { ...y, cantidad: cantidadValida(Number(e.target.value), y.disponible) } : y)))}
                    className="h-8 w-20 rounded border border-border-strong bg-bg px-1 text-right tabular-nums" /> : <span className="text-text-faint">—</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const dmy = (iso: string): string => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso); return m ? `${m[3]}/${m[2]}/${m[1]}` : iso; };

/** Fecha dd/mm/aaaa y, resaltado, cuántos meses faltan (rojo ≤ 3, ámbar ≤ 6; vencida se marca aparte). */
function Caducidad({ iso }: { iso: string }) {
  const f = fechaDeCaducidad(iso);
  if (!f) return <span className="text-text-muted">Sin fecha</span>;
  const meses = Math.round(((f.getTime() - Date.now()) / 86_400_000 / 30.4375) * 10) / 10;
  const clase = meses < 0 ? 'bg-danger/15 text-danger' : meses <= 3 ? 'bg-danger/15 text-danger' : meses <= 6 ? 'bg-warning/15 text-warning' : 'bg-bg-elevated text-text-muted';
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      <span className="tabular-nums">{dmy(iso)}</span>
      <span className={`rounded px-1.5 py-0.5 font-semibold tabular-nums ${clase}`}>{meses < 0 ? 'Vencido' : `${meses.toLocaleString('es-MX', { maximumFractionDigits: 1 })} meses`}</span>
    </span>
  );
}
