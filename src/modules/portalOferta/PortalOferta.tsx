import { useEffect, useState, type ReactNode } from 'react';
import { agrupar } from '@/core/ofertaCliente';
import { ORDEN_ETIQUETAS } from '@/core/etiquetasCliente';
import { supabase } from '@/lib/supabaseClient';
import { Button } from '@/components/ui/button';
import { descargarPedido, type LineaPedido } from './pedidoExcel';
import { formatCurrency, formatFechaCaducidad, formatNumber } from '@/lib/utils';
import type { vistaPublica } from '../../../supabase/functions/oferta-publica/acceso';

type Vista = ReturnType<typeof vistaPublica>;
type Linea = Vista['lineas'][number];
type Respuestas = Record<string, { acepta: boolean; cantidad: string }>;

async function pedir(cuerpo: object): Promise<Vista> {
  const { data, error } = await supabase.functions.invoke('oferta-publica', { body: cuerpo });
  if (error) {
    const detalle = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detalle?.error ?? 'No se pudo conectar. Revisa tu internet y reintenta.');
  }
  return data as Vista;
}

const txt = (v: unknown) => (v ? String(v) : '');
const ORIGEN: Record<string, string> = { pedidos: 'Para tus pedidos', compras: 'Para lo que compras', mes: 'Ofertas del mes' };
const CAMPO = 'mt-1 block min-h-11 w-full rounded-lg border border-border-strong bg-bg-elevated px-3 text-base';

/** Ahorro por pieza frente a lo último que pagó; null si no hay ahorro que mostrar. */
const ahorroDe = (l: Linea) => (l.precio && l.precioAnterior > l.precio
  ? { importe: l.precioAnterior - l.precio, pct: Math.round((1 - l.precio / l.precioAnterior) * 100) }
  : null);

/** Posición del bloque: las condiciones conocidas en su orden; las de envíos anteriores (sin clave) al final. */
const rango = (clave: string) => { const i = (ORDEN_ETIQUETAS as readonly string[]).indexOf(clave); return i < 0 ? 99 : i; };
/** La condición con nombre propio (distinto del grupo en que se muestra). */
const nombrePropio = (l: Linea): boolean => !!txt(l.condicion) && !!txt(l.grupoNombre) && txt(l.condicion) !== txt(l.grupoNombre);
const llano = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Página pública de una liga de oferta: sin cuenta, sin menú; solo lo que la función `oferta-publica` entrega. */
export function PortalOferta({ clave = '', previa }: { clave?: string; /** Vista previa: se muestra esta vista sin pedirla al servidor y nada se envía. */ previa?: Vista }) {
  const [vista, setVista] = useState<Vista | null>(previa ?? null);
  const [error, setError] = useState('');
  const [resp, setResp] = useState<Respuestas>({});
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);
  const [buscar, setBuscar] = useState('');
  const [sector, setSector] = useState('');
  const [grupo, setGrupo] = useState('');
  const [origen, setOrigen] = useState('');

  useEffect(() => { if (!previa) pedir({ accion: 'ver', clave }).then(setVista).catch((e: Error) => setError(e.message)); }, [clave, previa]);

  if (!vista) return <main className="mx-auto max-w-lg p-6 text-base" role={error ? 'alert' : 'status'}>{error || 'Cargando oferta…'}</main>;

  const respuestas = Object.entries(resp).map(([id, r]) => ({ id, acepta: r.acepta, ...(r.acepta && r.cantidad ? { cantidad: Number(r.cantidad) } : {}) }));
  const enviar = async () => {
    setEnviando(true); setError('');
    if (previa) { setListo(true); setEnviando(false); return; }
    try {
      setVista(await pedir({ accion: 'responder', clave, respuestas, comentario }));
      setResp({}); setListo(true);
    } catch (e) { setError((e as Error).message); } finally { setEnviando(false); }
  };

  // Lo que el cliente pide: lo que marca ahora más lo que ya había aceptado en un envío anterior.
  const pedido: LineaPedido[] = vista.lineas.flatMap((l) => {
    const m = resp[String(l.id)];
    const cantidad = m ? (m.acepta ? Number(m.cantidad) || 0 : 0) : l.respuesta === 'aceptado' ? Number(l.cantidadAceptada) || 0 : 0;
    return cantidad > 0 ? [{ material: txt(l.material), descripcion: txt(l.descripcion), lote: txt(l.lote), caducidad: txt(l.caducidad), condicion: txt(l.grupoNombre) && txt(l.condicion) && txt(l.condicion) !== txt(l.grupoNombre) ? `${txt(l.grupoNombre)} · ${txt(l.condicion)}` : txt(l.grupoNombre) || txt(l.condicion), um: txt(l.um), cantidad, precio: l.precio }] : [];
  });
  const excel = () => void descargarPedido(txt(vista.nombre), pedido).catch(() => setError('No se pudo generar el Excel; reintenta.'));

  // Totales de lo que el cliente va marcando.
  const aceptadas = vista.lineas.filter((l) => resp[String(l.id)]?.acepta);
  const cantidadDe = (l: Linea) => Number(resp[String(l.id)]?.cantidad) || 0;
  const importe = aceptadas.reduce((t, l) => t + (l.precio ?? 0) * cantidadDe(l), 0);
  const ahorrado = aceptadas.reduce((t, l) => t + (ahorroDe(l)?.importe ?? 0) * cantidadDe(l), 0);
  const mayorPct = Math.max(0, ...vista.lineas.map((l) => ahorroDe(l)?.pct ?? 0));

  const opciones = (campo: 'sector' | 'grupo') => [...new Set(vista.lineas.map((l) => txt(l[campo])).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es'));
  const sectores = opciones('sector');
  const grupos = opciones('grupo');
  const origenes = [...new Set(vista.lineas.map((l) => txt(l.seccion)).filter(Boolean))];

  const todosMateriales = agrupar(vista.lineas, (l) => `${txt(l.cliente)}|${txt(l.material)}`).length;
  const visibles = vista.lineas.filter((l) => (!sector || l.sector === sector) && (!grupo || l.grupo === grupo) && (!origen || l.seccion === origen)
    && llano(`${txt(l.material)} ${txt(l.descripcion)}`).includes(llano(buscar.trim())));
  const filtrando = !!(buscar.trim() || sector || grupo || origen);
  const limpiar = () => { setBuscar(''); setSector(''); setGrupo(''); setOrigen(''); };
  const mostrados = agrupar(visibles, (l) => `${txt(l.cliente)}|${txt(l.material)}`).length;

  // Bloques por condición (clave estable; las ligas viejas, sin clave, se agrupan por su texto).
  const bloques = agrupar([...visibles].sort((x, y) => rango(txt(x.condicionClave)) - rango(txt(y.condicionClave))), (l) => txt(l.condicionClave) || `~${txt(l.condicion)}`);
  const pendientes = vista.lineas.some((l) => !l.respuesta);

  return (
    <div className="h-dvh overflow-y-auto bg-bg-inset text-text">
      <header className="border-b border-border bg-bg-elevated">
        <div className="mx-auto max-w-3xl px-4 py-6">
          <h1 className="text-balance font-display text-2xl font-semibold sm:text-3xl">Oferta para {txt(vista.nombre)}</h1>
          <p className="mt-2 text-base">
            Válida hasta el <strong>{new Date(txt(vista.expiraEn)).toLocaleDateString('es-MX', { dateStyle: 'long' })}</strong>, sujeta a existencia.
          </p>
          <p className="mt-1 text-sm text-text-muted">
            {todosMateriales} material(es){mayorPct > 0 ? <> · ahorros de hasta <strong className="text-success">{mayorPct}%</strong> sobre tu última compra</> : null}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-6">
        {listo && <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-base text-success"><span>{previa ? 'Vista previa: así se vería al enviar. No se guardó nada.' : 'Recibimos tu respuesta. Gracias.'}</span>{pedido.length > 0 && <span className="mt-2 block text-sm text-text">Descarga tu pedido en Excel para compartirlo con tu ejecutivo.</span>}</p>}
        {pedido.length > 0 && (!pendientes || listo) && <Button variant="outline" className="mt-3 min-h-11 w-full sm:w-auto" onClick={excel}>Descargar mi pedido en Excel ({pedido.length})</Button>}

        <search className="mt-4 flex flex-wrap items-end gap-2">
          <label className="min-w-0 basis-full text-sm font-medium sm:basis-0 sm:grow">Buscar material
            <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Nombre o código" className={`${CAMPO} font-normal`} />
          </label>
          {([['Sector', sector, setSector, sectores], ['Grupo de artículo', grupo, setGrupo, grupos]] as const).map(([titulo, valor, poner, lista]) => lista.length > 0 && (
            <label key={titulo} className="min-w-0 grow basis-0 text-sm font-medium">{titulo}
              <select value={valor} onChange={(e) => poner(e.target.value)} className={`${CAMPO} font-normal`}>
                <option value="">Todos</option>
                {lista.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          ))}
        </search>
        {origenes.length > 1 && (
          <div role="group" aria-label="Mostrar" className="mt-3 flex flex-wrap gap-2 text-sm">
            {['', ...origenes].map((o) => (
              <button key={o || 'todo'} type="button" aria-pressed={origen === o} onClick={() => setOrigen(o)}
                className="min-h-11 rounded-full border border-border-strong px-4 font-medium aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-fg">
                {o ? ORIGEN[o] : 'Todo'}
              </button>
            ))}
          </div>
        )}
        {filtrando && (
          <p role="status" className="mt-2 text-sm text-text-muted">
            {mostrados ? `Mostrando ${mostrados} de ${todosMateriales} materiales.` : 'Ningún material coincide.'}{' '}
            <button type="button" className="font-semibold text-accent underline underline-offset-2" onClick={limpiar}>Ver todo</button>
          </p>
        )}

        {bloques.map((lineas) => (
          <section key={txt(lineas[0]!.condicionClave) || txt(lineas[0]!.condicion)} className="mt-8">
            <h2 className="mb-3 font-display text-lg font-semibold">
              {txt(lineas[0]!.grupoNombre) || txt(lineas[0]!.condicion) || 'Oferta'} <span className="font-sans text-sm font-normal text-text-muted">· {agrupar(lineas, (l) => `${txt(l.cliente)}|${txt(l.material)}`).length} material(es)</span>
            </h2>
            <ul className="space-y-3">
              {agrupar(lineas, (l) => `${txt(l.cliente)}|${txt(l.material)}`).map((lotes) => (
                <Material key={String(lotes[0]!.id)} lotes={lotes} nombre={txt(vista.nombre)} abierto={todosMateriales === 1} puedeResponder={vista.puedeResponder} resp={resp} setResp={setResp} />
              ))}
            </ul>
          </section>
        ))}

        {vista.puedeResponder && pendientes && (
          <label className="mt-8 block text-sm font-medium">Comentario (opcional)
            <textarea value={comentario} maxLength={1000} onChange={(e) => setComentario(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-border bg-bg-elevated p-3 text-base font-normal" />
          </label>
        )}
      </main>

      {vista.puedeResponder && pendientes && (
        <footer className="sticky bottom-0 border-t border-border bg-bg-elevated">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div aria-live="polite" className="text-sm">
              {aceptadas.length ? (
                <>
                  <p className="text-base font-semibold tabular-nums">Tu pedido: {formatCurrency(importe)}</p>
                  {ahorrado > 0 && <p className="font-semibold tabular-nums text-success">Ahorras {formatCurrency(ahorrado)}</p>}
                </>
              ) : <p className="text-text-muted">Marca «Lo quiero» en lo que te interese.</p>}
              {error && <p role="alert" className="text-danger">{error}</p>}
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            {pedido.length > 0 && <Button variant="outline" className="min-h-11" onClick={excel}>Descargar Excel</Button>}
            <Button className="min-h-11 w-full sm:w-auto" disabled={!respuestas.length || enviando} onClick={() => void enviar()}>
              {enviando ? 'Enviando…' : `Enviar respuesta (${respuestas.length})`}
            </Button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

/** Un material: encabezado en una fila (código · descripción) con su resumen; al abrirlo, el detalle y sus lotes. */
function Material({ lotes, nombre, abierto, puedeResponder, resp, setResp }: {
  lotes: Linea[]; nombre: string; abierto: boolean; puedeResponder: boolean; resp: Respuestas; setResp: (f: (r: Respuestas) => Respuestas) => void;
}) {
  const [open, setOpen] = useState(abierto);
  const m = lotes[0]!;
  const um = txt(m.um) || 'pz';
  const total = lotes.reduce((t, l) => t + l.cantidad, 0);
  const precios = lotes.map((l) => l.precio ?? 0).filter((p) => p > 0);
  const [min, max] = [Math.min(...precios), Math.max(...precios)];
  // El mejor ahorro entre sus lotes es el que se anuncia; cada lote muestra el suyo.
  const mejor = lotes.map((l) => ({ l, a: ahorroDe(l) })).filter((x) => x.a).sort((x, y) => y.a!.pct - x.a!.pct)[0];
  const loCompra = lotes.some((l) => l.loCompra);
  const marcados = lotes.filter((l) => resp[String(l.id)]?.acepta).length;

  return (
    <li className="overflow-hidden rounded-xl border border-border bg-bg-elevated">
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="cursor-pointer px-4 py-3 marker:text-text-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
          <span className="inline-flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono text-sm font-semibold text-text-muted">{txt(m.material)}</span>
            <span className="text-pretty font-display text-lg font-semibold leading-snug">{txt(m.descripcion) || txt(m.material)}</span>
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
            {(m.sector || m.grupo) && <span>{[txt(m.sector), txt(m.grupo)].filter(Boolean).join(' · ')}</span>}
            <span>{lotes.length} lote(s) · {formatNumber(total)} {um}</span>
            {precios.length > 0 && <span className="font-semibold tabular-nums text-text">{min === max ? formatCurrency(min) : `${formatCurrency(min)} – ${formatCurrency(max)}`}</span>}
            {mejor && <span className="font-semibold text-success">Ahorras hasta {mejor.a!.pct}%</span>}
            {loCompra && <span className="rounded-full bg-success/10 px-2 py-0.5 font-medium text-success">Ya lo compras</span>}
            {marcados > 0 && <span className="rounded-full bg-accent px-2 py-0.5 font-medium text-accent-fg">{marcados} elegido(s)</span>}
          </span>
        </summary>

        {loCompra && (
          <div className="border-t border-border px-4 py-3 text-sm">
            <p className="rounded-lg bg-success/10 px-3 py-2">
              <strong>Ya compras este material.</strong>
              {mejor ? <> Ahorras <strong className="text-success">{mejor.a!.pct}% ({formatCurrency(mejor.a!.importe)} por {um})</strong> frente a tu último precio de {formatCurrency(mejor.l.precioAnterior)}{lotes.length > 1 && mejor.l.lote ? ` en el lote ${txt(mejor.l.lote)}` : ''}.</> : null}
            </p>
            {(m.ultimoMes || m.consumoMensual > 0) && (
              <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {m.ultimoMes ? <Dato titulo="Tu última compra">{txt(m.ultimoMes)}</Dato> : null}
                {m.ultimaCantidad > 0 ? <Dato titulo="Cantidad de esa compra">{formatNumber(m.ultimaCantidad)} {um}</Dato> : null}
                {m.consumoMensual > 0 ? <Dato titulo="Tu consumo mensual">{formatNumber(m.consumoMensual)} {um}</Dato> : null}
              </dl>
            )}
          </div>
        )}

        <ul className="divide-y divide-border border-t border-border">
          {lotes.map((l) => {
            const id = String(l.id);
            const r = resp[id];
            const a = ahorroDe(l);
            const cant = Number(r?.cantidad) || 0;
            return (
              <li key={id} className="px-4 py-3">
                {(l.promo || nombrePropio(l)) && (
                  <p className="mb-2 flex flex-wrap gap-2 text-sm font-semibold">
                    {nombrePropio(l) ? <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-accent">{txt(l.condicion)}</span> : null}
                    {l.promo ? <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-success">{l.promo2x1 ? `${txt(l.promo)}: pagas 1 y llevas 2` : txt(l.promo)}</span> : null}
                  </p>
                )}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                  <Dato titulo="Lote">{txt(l.lote) || 'Sin lote'}</Dato>
                  <Dato titulo="Caducidad">{l.caducidad ? formatFechaCaducidad(txt(l.caducidad)) : 'Sin fecha'}</Dato>
                  <Dato titulo="Disponible">{formatNumber(l.cantidad)} {um}</Dato>
                  <Dato titulo={`Precio por ${um}`}>
                    {a && <s className="mr-1.5 font-normal text-text-muted">{formatCurrency(l.precioAnterior)}</s>}
                    {l.precio ? <span className="text-lg">{formatCurrency(l.precio)}</span> : l.precioNormal ? 'Precio normal' : 'Por confirmar'}
                    {a && <span className="block text-success">Ahorras {a.pct}% · {formatCurrency(a.importe)}</span>}
                  </Dato>
                </dl>
                {l.meses ? <p className="mt-1 text-sm text-text-muted">Te alcanza para {formatNumber(l.meses)} meses según tu consumo.</p> : null}

                {l.respuesta ? (
                  <p className="mt-2 text-sm font-semibold">{l.respuesta === 'aceptado' ? `Pediste ${formatNumber(l.cantidadAceptada ?? 0)} ${um}` : 'No te interesó'}</p>
                ) : puedeResponder && (
                  <fieldset className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <legend className="sr-only">Respuesta para {txt(l.material)} lote {txt(l.lote)}</legend>
                    {([[true, 'Lo quiero'], [false, 'No, gracias']] as const).map(([acepta, texto]) => (
                      <label key={texto} className="relative flex min-h-11 cursor-pointer items-center rounded-lg border border-border-strong px-4 font-medium has-checked:border-accent has-checked:bg-accent has-checked:text-accent-fg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                        <input type="radio" name={id} className="sr-only" checked={r?.acepta === acepta} onChange={() => setResp((x) => ({ ...x, [id]: { acepta, cantidad: x[id]?.cantidad ?? String(l.cantidad) } }))} />
                        {texto}
                      </label>
                    ))}
                    {r?.acepta && (
                      <>
                        <label className="flex items-center gap-2">Cantidad
                          <input type="number" inputMode="numeric" min={1} max={l.cantidad} value={r.cantidad} onChange={(e) => setResp((x) => ({ ...x, [id]: { acepta: true, cantidad: e.target.value } }))} className="min-h-11 w-24 rounded-lg border border-border-strong bg-bg px-2 text-base tabular-nums" />
                        </label>
                        {l.precio && cant > 0 ? (
                          <span className="tabular-nums">= <strong>{formatCurrency(l.precio * cant)}</strong>{a ? <span className="text-success"> · ahorras {formatCurrency(a.importe * cant)}</span> : null}</span>
                        ) : null}
                      </>
                    )}
                  </fieldset>
                )}
              </li>
            );
          })}
        </ul>
      </details>
      {/* El nombre del cliente solo se repite cuando la liga junta a varios. */}
      {m.cliente && m.cliente !== nombre ? <p className="border-t border-border px-4 py-2 text-sm text-text-muted">Para {txt(m.cliente)}</p> : null}
    </li>
  );
}

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-text-muted">{titulo}</dt>
      <dd className="break-words font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
