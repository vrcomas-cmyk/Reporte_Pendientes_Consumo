import { useEffect, useMemo, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/feedback/EmptyState';
import { toast } from '@/store/toastStore';
import { emailLocal } from '@/lib/sesionLocal';
import { formatNumber } from '@/lib/utils';
import { usePermissionsStore } from '@/store/permissionsStore';
import { useConocimientoStore } from '@/store/conocimientoStore';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { condicionDeLote } from '@/core/precioAutorizado';
import { pedidosParaAsociar, TITULO_AVISO, type Aviso } from '@/core/avisosOfertas';
import { crearAviso, reabrirAviso, resolverAviso, responderAviso } from '@/services/avisosOfertasService';

const CLASE = { aceptacion: 'bg-success/15 text-success', precio: 'bg-warning/15 text-warning', comentario: 'bg-accent-soft text-accent' } as const;
const fecha = (iso: string) => new Date(iso).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Bandeja de avisos: aceptaciones de las ligas, solicitudes de precio y comentarios, cada uno con su hilo. El responsable ve todo y los cierra; cada usuario ve lo suyo. */
export function AvisosOfertas({ avisos, recargar }: { avisos: Aviso[]; recargar: () => void }) {
  const a = useAnalytics();
  const esAdmin = usePermissionsStore((s) => !!s.perms?.isAdmin);
  const asociarPedido = useConocimientoStore((s) => s.asociarPedido);
  const [ver, setVer] = useState<'abierto' | 'resuelto'>('abierto');
  const [nuevo, setNuevo] = useState('');
  const [escribiendo, setEscribiendo] = useState(false);

  const tienePrecio = (v: Aviso) => v.tipo === 'precio' && (a.preciosAutorizados.precio(v.material, condicionDeLote(v.condicion, '')) ?? 0) > 0;
  // El responsable ya autorizó el precio en Precios: la solicitud se cierra sola.
  useEffect(() => {
    if (!esAdmin) return;
    const listos = avisos.filter((v) => v.estado === 'abierto' && tienePrecio(v));
    if (!listos.length) return;
    void emailLocal('sistema').then((por) => Promise.all(listos.map((v) => resolverAviso(v.id, `${por} (precio autorizado)`)))).then(recargar).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avisos, esAdmin]);

  const pedidos = useMemo(() => a.boSeg.map((i) => ({ pedido: i.bo.pedido, cliente: i.bo.razonSocial || i.bo.destinatario, material: i.bo.materialSolicitado, pendiente: i.bo.cantidadPendiente })), [a.boSeg]);
  const lista = avisos.filter((v) => v.estado === ver);
  const fallo = () => toast.error('No se pudo guardar', 'Revisa la conexión o que esté aplicada la migración 0040.');

  const comentar = async () => {
    if (!nuevo.trim()) return;
    try { await crearAviso({ tipo: 'comentario', texto: nuevo.trim() }, await emailLocal('desconocido')); setNuevo(''); setEscribiendo(false); recargar(); toast.success('Mensaje enviado al responsable'); } catch { fallo(); }
  };

  return (
    <div className="flex flex-col gap-3 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={ver} onChange={(e) => setVer(e.target.value as 'abierto' | 'resuelto')} className="w-auto" aria-label="Estado de los avisos">
          <option value="abierto">Abiertos ({avisos.filter((v) => v.estado === 'abierto').length})</option>
          <option value="resuelto">Resueltos</option>
        </Select>
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => setEscribiendo((x) => !x)}><MessageSquarePlus className="size-4" /> Escribir al responsable</Button>
      </div>
      {escribiendo && (
        <div className="flex gap-2">
          <Input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Comentario, duda o solicitud…" aria-label="Mensaje al responsable" maxLength={1000} />
          <Button disabled={!nuevo.trim()} onClick={() => void comentar()}>Enviar</Button>
        </div>
      )}
      {!lista.length ? <EmptyState title={ver === 'abierto' ? 'Sin avisos abiertos' : 'Sin avisos resueltos'} description="Aquí llegan las aceptaciones, las solicitudes de precio y los comentarios." /> : (
        <ul className="flex flex-col gap-2">
          {lista.map((v) => <AvisoFila key={v.id} v={v} esAdmin={esAdmin} pedidos={pedidos} tienePrecio={tienePrecio(v)} recargar={recargar} asociar={asociarPedido} fallo={fallo} />)}
        </ul>
      )}
    </div>
  );
}

function AvisoFila({ v, esAdmin, pedidos, tienePrecio, recargar, asociar, fallo }: {
  v: Aviso; esAdmin: boolean; pedidos: { pedido: string; cliente: string; material: string; pendiente: number }[]; tienePrecio: boolean;
  recargar: () => void; asociar: (id: number, pedido: string) => Promise<void>; fallo: () => void;
}) {
  const [msg, setMsg] = useState('');
  const [pedido, setPedido] = useState(v.pedido);
  const candidatos = useMemo(() => (v.tipo === 'aceptacion' ? pedidosParaAsociar(pedidos, v.cliente, v.material) : []), [pedidos, v]);

  const responder = async () => {
    if (!msg.trim()) return;
    try { await responderAviso(v.id, msg.trim(), await emailLocal('desconocido')); setMsg(''); recargar(); } catch { fallo(); }
  };
  const cerrar = async (conPedido: boolean) => {
    try {
      const por = await emailLocal('desconocido');
      if (conPedido && pedido.trim()) { if (v.ofertaId != null) await asociar(v.ofertaId, pedido.trim()); await resolverAviso(v.id, por, pedido.trim()); }
      else await resolverAviso(v.id, por);
      recargar();
      if (conPedido) toast.success('Pedido asociado', `La oferta quedó ligada al pedido ${pedido.trim()}.`);
    } catch { fallo(); }
  };

  return (
    <li className="rounded-lg border border-border bg-bg-elevated p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-1.5 text-xs font-semibold ${CLASE[v.tipo]}`}>{TITULO_AVISO[v.tipo]}</span>
        {v.material && <span className="font-mono text-xs font-semibold">{v.material}</span>}
        {v.lote && <span className="text-xs text-text-muted">lote {v.lote}</span>}
        {v.centro && <span className="text-xs text-text-muted">centro {v.centro}</span>}
        {v.condicion && <span className="text-xs text-text-muted">{v.condicion}</span>}
        {v.cliente && <span className="font-medium">{v.cliente}</span>}
        {v.cantidad != null && <span className="tabular-nums">{formatNumber(v.cantidad)} pzas</span>}
        <span className="ml-auto text-xs text-text-muted">{v.creadoPor} · {fecha(v.creadoEn)}</span>
      </div>
      {v.texto && <p className="mt-1">{v.texto}</p>}
      {tienePrecio && <p className="mt-1 text-xs text-success">Ya tiene precio autorizado.</p>}
      {v.pedido && <p className="mt-1 text-xs text-success">Asociado al pedido {v.pedido}.</p>}
      {v.mensajes.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 border-l-2 border-border pl-3">
          {v.mensajes.map((m) => <li key={m.id}><span className="text-xs text-text-muted">{m.autor} · {fecha(m.creadoEn)}</span><p>{m.texto}</p></li>)}
        </ul>
      )}
      {v.estado === 'abierto' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Responder…" aria-label="Responder el aviso" className="max-w-sm" maxLength={1000} />
          <Button size="sm" variant="outline" disabled={!msg.trim()} onClick={() => void responder()}>Responder</Button>
        </div>
      )}
      {esAdmin && v.estado === 'abierto' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2">
          {v.tipo === 'aceptacion' && (
            <>
              <Select value={candidatos.some((c) => c.pedido === pedido) ? pedido : ''} onChange={(e) => setPedido(e.target.value)} className="w-56" aria-label="Pedido del cliente">
                <option value="">Pedidos del cliente…</option>
                {candidatos.map((c) => <option key={c.pedido} value={c.pedido}>{c.pedido}{c.material.replace(/^0+/, '') === v.material.replace(/^0+/, '') ? ` · pide ${formatNumber(c.pendiente)}` : ''}</option>)}
              </Select>
              <Input value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="o escribe el pedido" aria-label="Número de pedido" className="w-40" />
              <Button size="sm" disabled={!pedido.trim()} onClick={() => void cerrar(true)}>Asociar a pedido y cerrar</Button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={() => void cerrar(false)}>Marcar resuelto</Button>
        </div>
      )}
      {esAdmin && v.estado === 'resuelto' && <Button size="sm" variant="ghost" className="mt-2" onClick={() => void reabrirAviso(v.id).then(recargar).catch(fallo)}>Reabrir</Button>}
    </li>
  );
}
