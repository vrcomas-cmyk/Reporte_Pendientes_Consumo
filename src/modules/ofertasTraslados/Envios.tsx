import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Ellipsis, Eye, Mail, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/EmptyState';
import { VistaPreviaLiga } from '@/modules/portalOferta/vistaPrevia';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { estatusDeOferta } from '@/core/types';
import { toast } from '@/store/toastStore';
import { useClipboard } from '@/hooks/useClipboard';
import { formatCurrency, formatFechaCaducidad, formatNumber } from '@/lib/utils';
import { emailLocal } from '@/lib/sesionLocal';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { useConocimientoStore } from '@/store/conocimientoStore';
import { usePermissionsStore } from '@/store/permissionsStore';
import { estadoEnvio, nombreDestinatario, nuevaClave, ofertasParaEnvio, resumenEnvios, type Envio, type TipoDestinatario } from '@/core/envioOfertas';
import { useConfigOferta } from '@/services/ofertaClienteConfigService';
import { agrupar, caducado } from '@/core/ofertaCliente';
import { claveEtiqueta } from '@/core/etiquetasCliente';
import { cambiarEnvio, centrosCompartidos, crearEnvio, eliminarEnvio, guardarCentrosCompartidos, listarEnvios, registrarAviso, type NuevoEnvio } from '@/services/envioOfertasService';

const DIAS = 15;
const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
const liga = (e: Pick<Envio, 'clave'>) => `${window.location.origin}/o/${e.clave}`;
const fallo = (e: unknown) => toast.error('No se pudo completar', e instanceof Error ? e.message : 'Revisa la conexión y que la migración de envíos esté aplicada.');

/** Pestaña «Envíos»: cada liga enviada a un ejecutivo o cliente, con lo que ha respondido. */
export function Envios({ soloMios = false }: { soloMios?: boolean } = {}) {
  const [todos, setEnvios] = useState<Envio[] | null>(null);
  const [yo, setYo] = useState<string | null>(soloMios ? null : '');
  useEffect(() => { if (soloMios) void emailLocal('').then((m) => setYo(m.toLowerCase())); }, [soloMios]);
  // «Mi seguimiento»: solo las ligas creadas por el usuario (el servidor ya las recorta; esto cubre al administrador).
  const envios = useMemo(() => (todos && yo !== null ? (soloMios ? todos.filter((e) => e.creadoPor.toLowerCase() === yo) : todos) : null), [todos, yo, soloMios]);
  const [error, setError] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [aEliminar, setAEliminar] = useState<Envio | null>(null);
  const [verPrevia, setVerPrevia] = useState<Envio | null>(null);
  const ofertas = useConocimientoStore((s) => s.ofertas);
  const eliminarOfertas = useConocimientoStore((s) => s.eliminarOfertas);
  const { copy } = useClipboard();

  const cargar = useCallback(() => listarEnvios().then((l) => { setEnvios(l); setError(false); void useConocimientoStore.getState().recargarOfertas(); }).catch(() => setError(true)), []);
  useEffect(() => { void cargar(); }, [cargar]);
  const resumen = useMemo(() => resumenEnvios(envios ?? []), [envios]);
  const cambiar = (id: string, c: Parameters<typeof cambiarEnvio>[1]) => void cambiarEnvio(id, c).then(cargar).catch(fallo);

  const anotar = (e: Envio, canal: string) => void emailLocal('desconocido')
    .then((por) => registrarAviso(e, { canal, por, at: new Date().toISOString() }))
    .then(cargar)
    .catch(() => toast.error('No quedó registrado', 'Falta aplicar la migración 0037 o no hay conexión.'));
  const compartir = (e: Envio, canal: 'whatsapp' | 'correo') => {
    const mejores = agrupar(e.lineas, (l) => l.material).slice(0, 3).map((g) => g[0]!).map((l) => `• ${l.descripcion || l.material}: ${l.condicion}${l.extra.promo2x1 ? ' · 2x1' : ''}${e.verPrecio && l.precio ? ` · ${formatCurrency(l.precio)}` : ''}${e.verPrecio && l.extra.precioAnterior ? ` (antes ${formatCurrency(l.extra.precioAnterior)})` : ''}`);
    const texto = [`Hola, ${e.nombre}. Estas son tus mejores ofertas:`, ...mejores, `Ver los ${agrupar(e.lineas, (l) => l.material).length} materiales y responder (hasta el ${fecha(e.expiraEn)}): ${liga(e)}`].join('\n');
    window.open(canal === 'whatsapp'
      ? `https://wa.me/?text=${encodeURIComponent(texto)}`
      : `mailto:${encodeURIComponent(e.correo)}?subject=${encodeURIComponent('Oferta de materiales')}&body=${encodeURIComponent(texto)}`, '_blank', 'noopener');
    anotar(e, canal);
  };

  /** Qué se quita al eliminar: la liga, sus renglones y las ofertas registradas por ella que nadie ha respondido (ni van en otra liga). */
  const alcance = (e: Envio) => {
    const enOtras = new Set((envios ?? []).filter((x) => x.id !== e.id).flatMap((x) => x.lineas.map((l) => l.ofertaId)));
    const ids = e.lineas
      .filter((l) => !l.respuesta && l.ofertaId != null && !enOtras.has(l.ofertaId))
      .map((l) => l.ofertaId as number)
      .filter((id) => { const o = ofertas.find((x) => x.id === id); return !!o && estatusDeOferta(o) === 'ofertado'; });
    return { ids, respondidos: e.lineas.filter((l) => l.respuesta).length };
  };
  const eliminar = async () => {
    const e = aEliminar;
    if (!e) return;
    const { ids } = alcance(e);
    try {
      await eliminarEnvio(e.id);
      const quitadas = ids.length ? await eliminarOfertas(ids) : 0;
      setAbierto(null);
      toast.success('Envío eliminado', quitadas ? `También se quitaron ${quitadas} oferta(s) sin respuesta de seguimiento.` : undefined);
      await cargar();
    } catch (x) { fallo(x); } finally { setAEliminar(null); }
  };

  if (error) return <EmptyState title="No se pudieron leer los envíos" description="Revisa la conexión. Si es la primera vez, falta aplicar la migración de envíos en Supabase." />;
  if (!envios) return <p className="pt-3 text-sm text-text-muted">Cargando envíos…</p>;

  return (
    <div className="flex flex-col gap-3 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-muted">
          Por responder <strong className="text-text">{resumen.porResponder}</strong> · Vencen en 3 días <strong className="text-text">{resumen.vencenPronto}</strong> · Aceptado <strong className="text-text">{formatCurrency(resumen.importeAceptado)}</strong>
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void cargar()}>Actualizar</Button>
          <Button size="sm" onClick={() => setNuevo(true)}><Plus className="size-4" /> Nuevo envío</Button>
        </div>
      </div>
      {envios.length === 0 ? <EmptyState title="Aún no hay envíos" description="Crea uno con las ofertas que ya registraste en «Generar»." /> : (
        <Table wrapperClassName="rounded-lg border border-border">
          <TableHeader><TableRow><TableHead>Destinatario</TableHead><TableHead className="text-right">Materiales</TableHead><TableHead>Enviado</TableHead><TableHead>Vence</TableHead><TableHead>Estado</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
          <TableBody>
            {envios.map((e) => {
              const ver = abierto === e.id;
              return (
                <Fragment key={e.id}>
                  <TableRow className="cursor-pointer" onClick={() => setAbierto(ver ? null : e.id)}>
                    <TableCell>
                      <button type="button" aria-expanded={ver} className="flex items-center gap-1.5 text-left font-medium">
                        {ver ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}{e.nombre}<span className="text-xs font-normal text-text-muted">{e.tipo}</span>
                      </button>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{e.lineas.length}</TableCell>
                    <TableCell>{fecha(e.creadoEn)}</TableCell>
                    <TableCell>{fecha(e.expiraEn)}</TableCell>
                    <TableCell>{estadoEnvio(e).texto}</TableCell>
                    <TableCell className="text-right" onClick={(ev) => ev.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        {!e.revocadoEn && (
                          <>
                            <Button size="sm" variant="ghost" className="px-2" title="Enviar por WhatsApp" aria-label={`Enviar por WhatsApp a ${e.nombre}`} onClick={() => compartir(e, 'whatsapp')}><MessageSquare className="size-4" /></Button>
                            <Button size="sm" variant="ghost" className="px-2" title="Enviar por correo" aria-label={`Enviar por correo a ${e.nombre}`} onClick={() => compartir(e, 'correo')}><Mail className="size-4" /></Button>
                            <Button size="sm" variant="ghost" className="px-2" title="Copiar liga" aria-label={`Copiar la liga de ${e.nombre}`} onClick={() => { void copy(liga(e), 'Liga copiada'); anotar(e, 'liga copiada'); }}><Copy className="size-4" /></Button>
                          </>
                        )}
                        <Popover open={menu === e.id} onOpenChange={(o) => setMenu(o ? e.id : null)}>
                          <PopoverTrigger asChild>
                            <Button size="sm" variant="ghost" className="px-2" title="Más acciones" aria-label={`Más acciones de ${e.nombre}`}><Ellipsis className="size-4" /></Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-52">
                            <button type="button" className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-bg-inset" onClick={() => { setMenu(null); setVerPrevia(e); }}><Eye className="size-4" /> Vista previa (sin marcarla vista)</button>
                            {!e.revocadoEn && (
                              <>
                                <button type="button" className="flex w-full rounded px-2 py-1.5 text-left text-sm hover:bg-bg-inset" onClick={() => { setMenu(null); cambiar(e.id, { expira_en: enDias(DIAS) }); }}>Ampliar {DIAS} días</button>
                                <button type="button" className="flex w-full rounded px-2 py-1.5 text-left text-sm hover:bg-bg-inset" onClick={() => { setMenu(null); cambiar(e.id, { revocado_en: new Date().toISOString() }); }}>Revocar liga</button>
                              </>
                            )}
                            <button type="button" className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-danger hover:bg-danger/10" onClick={() => { setMenu(null); setAEliminar(e); }}><Trash2 className="size-4" /> Eliminar envío</button>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableCell>
                  </TableRow>
                  {ver && (
                    <TableRow>
                      <TableCell colSpan={6} className="bg-bg-inset/40">
                        <ul className="divide-y divide-border/60 text-xs">
                          {e.lineas.map((l) => (
                            <li key={l.id} className="flex flex-wrap gap-x-4 py-1">
                              <span className="font-mono font-semibold">{l.material}</span>
                              <span className="min-w-0 flex-1 text-text-muted">{l.descripcion}{e.tipo === 'ejecutivo' && l.cliente ? ` · ${l.cliente}` : ''}</span>
                              <span>{l.lote ? `Lote ${l.lote}` : 'Existencia general'}</span>
                              <span className="tabular-nums">{formatNumber(l.cantidad)} pz</span>
                              <span className="font-mono">{l.precio ? formatCurrency(l.precio) : '—'}</span>
                              <span className={l.respuesta === 'aceptado' ? 'text-success' : l.respuesta === 'rechazado' ? 'text-danger' : 'text-text-faint'}>
                                {l.respuesta === 'aceptado' ? `Aceptado ${formatNumber(l.cantidadAceptada ?? 0)}` : l.respuesta === 'rechazado' ? 'Rechazado' : 'Sin respuesta'}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {e.avisos.length > 0 && <p className="mt-1 text-xs text-text-muted">Registro: {e.avisos.map((v) => `${v.canal} ${fecha(v.at)} (${v.por})`).join(' · ')}</p>}
                        {e.comentario && <p className="mt-1 text-xs">Comentario: {e.comentario}</p>}
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}
      {verPrevia && <VistaPreviaLiga nombre={verPrevia.nombre} lineas={verPrevia.lineas} verPrecio={verPrevia.verPrecio} puedeResponder={verPrevia.puedeResponder} expiraEn={verPrevia.expiraEn} onClose={() => setVerPrevia(null)} />}
      <ConfirmDialog
        open={!!aEliminar}
        title="¿Eliminar este envío?"
        description={aEliminar ? `Se borra la liga de ${aEliminar.nombre} y sus ${aEliminar.lineas.length} renglón(es); quien la abra ya no verá nada. ${alcance(aEliminar).ids.length} oferta(s) registradas sin respuesta se quitan de seguimiento${alcance(aEliminar).respondidos ? `; las ${alcance(aEliminar).respondidos} con respuesta se conservan` : ''}. No se puede deshacer.` : ''}
        confirmLabel="Eliminar"
        onConfirm={() => void eliminar()}
        onCancel={() => setAEliminar(null)}
      />
      {nuevo && <NuevoEnvioDialog onClose={() => setNuevo(false)} onCreado={() => { setNuevo(false); void cargar(); }} />}
    </div>
  );
}

export function NuevoEnvioDialog({ inicial, preparadas, onClose, onCreado }: { inicial?: { tipo: TipoDestinatario; nombre: string }; /** Líneas ya armadas en «Generar» (con secciones y etiquetas). */ preparadas?: NuevoEnvio['lineas']; onClose: () => void; onCreado: () => void }) {
  const a = useAnalytics();
  const ofertas = useConocimientoStore((s) => s.ofertas);
  const esAdmin = usePermissionsStore((s) => !!s.perms?.isAdmin);
  const [tipo, setTipo] = useState<TipoDestinatario>(inicial?.tipo ?? 'ejecutivo');
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [correo, setCorreo] = useState('');
  const [dias, setDias] = useState(DIAS);
  const [verPrecio, setVerPrecio] = useState(true);
  const [puedeResponder, setPuedeResponder] = useState(true);
  const [compartidos, setCompartidos] = useState('1031');
  const [fuera, setFuera] = useState<ReadonlySet<number>>(new Set());
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { void centrosCompartidos().then((c) => setCompartidos(c.join(', '))).catch(() => undefined); }, []);

  const centros = useMemo(() => compartidos.split(/[\s,]+/).filter(Boolean), [compartidos]);
  const conPedido = useMemo(() => ofertas.filter((o) => o.estatus), [ofertas]);
  const nombres = useMemo(() => [...new Set(conPedido.map((o) => nombreDestinatario(o, tipo)).filter(Boolean))].sort(), [conPedido, tipo]);
  const posibles = useMemo(() => (nombre ? ofertasParaEnvio(conPedido, tipo, nombre, centros) : []), [conPedido, tipo, nombre, centros]);
  const config = useConfigOferta();
  const elegidas = posibles.filter((o) => !fuera.has(o.id!) && !caducado(o.fechaCaducidad));
  const total = preparadas?.length ?? elegidas.length;
  const lineasEnvio = useMemo<NuevoEnvio['lineas']>(() => preparadas ?? elegidas.map((o) => ({
    ofertaId: o.id!, cliente: o.razonSocial || o.dest, material: o.material, descripcion: a.enrich.matTexto(o.material), lote: o.lote ?? '',
    caducidad: /^\d{4}-\d{2}-\d{2}/.test(o.fechaCaducidad ?? '') ? o.fechaCaducidad!.slice(0, 10) : null,
    condicion: config.etiquetas[claveEtiqueta(o.condicionTexto ?? '') ?? 'oferta'], cantidad: o.cantidadOfertada, precio: o.precioOfertado, extra: {},
  })), [preparadas, elegidas, a.enrich, config]);
  const [previa, setPrevia] = useState(false);

  const crear = async () => {
    setGuardando(true);
    try {
      await crearEnvio({
        clave: nuevaClave(), tipo, nombre, correo: correo.trim(), puedeResponder, verPrecio, expiraEn: enDias(dias), creadoPor: await emailLocal('desconocido'),
        lineas: lineasEnvio,
      });
      toast.success('Envío creado', 'En la pestaña Envíos mándalo por WhatsApp o correo.');
      onCreado();
    } catch (e) { fallo(e); } finally { setGuardando(false); }
  };

  const guardarCentros = () => void emailLocal('desconocido')
    .then((por) => guardarCentrosCompartidos(centros, por))
    .then(() => toast.success('Centros compartidos guardados'))
    .catch(fallo);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nuevo envío</DialogTitle>
          <DialogDescription>Crea una liga con ofertas registradas y sin respuesta. Quien la abra nunca ve costos.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs">Para
            <Select value={tipo} onChange={(e) => { setTipo(e.target.value as TipoDestinatario); setNombre(''); setFuera(new Set()); }}>
              <option value="ejecutivo">Ejecutivo</option><option value="cliente">Cliente</option>
            </Select>
          </label>
          <label className="text-xs">{tipo === 'ejecutivo' ? 'Ejecutivo' : 'Cliente'}
            <Select value={nombre} onChange={(e) => { setNombre(e.target.value); setFuera(new Set()); }}>
              <option value="">Elige…</option>
              {nombres.map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </label>
          <label className="text-xs">Correo (opcional)<Input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} /></label>
          <label className="text-xs">Vigencia (días)<Input type="number" min={1} max={90} value={dias} onChange={(e) => setDias(Math.min(90, Math.max(1, Number(e.target.value) || 1)))} /></label>
          <label className="text-xs sm:col-span-2">Centros de envío compartidos
            <span className="flex gap-2">
              <Input value={compartidos} onChange={(e) => setCompartidos(e.target.value)} />
              {esAdmin && <Button size="sm" variant="outline" onClick={guardarCentros}>Guardar para todos</Button>}
            </span>
          </label>
        </div>
        <div className="flex flex-wrap gap-4 text-xs">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={verPrecio} onChange={(e) => setVerPrecio(e.target.checked)} /> Mostrar precio</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={puedeResponder} onChange={(e) => setPuedeResponder(e.target.checked)} /> Puede aceptar o rechazar</label>
        </div>
        {preparadas && <p className="text-sm">{preparadas.length} renglón(es) listos para <strong>{nombre}</strong>, como los revisaste en «Generar».</p>}
        {nombre && !preparadas && (
          <ul className="max-h-56 overflow-y-auto rounded-lg border border-border p-2 text-xs">
            {posibles.length === 0 && <li className="text-text-muted">Sin ofertas pendientes en sus centros.</li>}
            {posibles.map((o) => (
              <li key={o.id}>
                <label className="flex items-center gap-2 py-0.5">
                  <input type="checkbox" checked={!fuera.has(o.id!)} onChange={() => setFuera((s) => { const n = new Set(s); if (!n.delete(o.id!)) n.add(o.id!); return n; })} />
                  <span className="font-mono font-semibold">{o.material}</span>
                  <span className="min-w-0 flex-1 truncate text-text-muted">{o.razonSocial || o.dest}{o.lote ? ` · lote ${o.lote} · cad. ${formatFechaCaducidad(o.fechaCaducidad ?? '')}` : ''}</span>
                  <span className="tabular-nums">{formatNumber(o.cantidadOfertada)}</span>
                  <span className="font-mono">{o.precioOfertado ? formatCurrency(o.precioOfertado) : 'sin precio'}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="outline" disabled={!total} onClick={() => setPrevia(true)}><Eye className="size-4" /> Vista previa</Button>
          <Button disabled={!total || guardando} onClick={() => void crear()}>{guardando ? 'Creando…' : `Crear liga (${total})`}</Button>
        </div>
      </DialogContent>
      {previa && <VistaPreviaLiga nombre={nombre} lineas={lineasEnvio} verPrecio={verPrecio} puedeResponder={puedeResponder} expiraEn={enDias(dias)} onClose={() => setPrevia(false)} />}
    </Dialog>
  );
}
