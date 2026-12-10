import { useMemo, useState } from 'react';
import { Download, Send, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { toast } from '@/store/toastStore';
import { formatCurrency, formatNumber } from '@/lib/utils';
import { emailLocal } from '@/lib/sesionLocal';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { useConocimientoStore } from '@/store/conocimientoStore';
import { cantidadValida, lineaDeItem, matrizCarrito, ofertaDeItem, totalCarrito, type ClienteOferta, type ItemCarrito } from '@/core/carritoOferta';
import type { NuevoEnvio } from '@/services/envioOfertasService';
import { NuevoEnvioDialog } from '@/modules/ofertasTraslados/Envios';
import { avisoRastro, type Rastro } from '@/core/ofrecidoA';
import { claveCodigo } from '@/lib/text';

/** Barra de lo elegido: cliente, total, y las dos salidas (liga con seguimiento o Excel interno con centro y almacén). */
export function CarritoOferta({ items, setItems, rastro }: { items: ItemCarrito[]; setItems: (f: (x: ItemCarrito[]) => ItemCarrito[]) => void; rastro: Map<string, Rastro> }) {
  const a = useAnalytics();
  const registrar = useConocimientoStore((s) => s.registrarOfertasLote);
  const [dest, setDest] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [paraLiga, setParaLiga] = useState<{ cliente: ClienteOferta; lineas: NuevoEnvio['lineas'] } | null>(null);

  const clientes = useMemo<ClienteOferta[]>(() => {
    const m = new Map<string, ClienteOferta>();
    const alta = (r: { destinatario: string; razonSocial: string; gpoVdor?: string }) => {
      if (!r.destinatario || m.has(r.destinatario)) return;
      m.set(r.destinatario, { dest: r.destinatario, razonSocial: r.razonSocial || r.destinatario, ...(r.gpoVdor ? { ejecutivo: a.enrich.ejecutivoNombre(r.gpoVdor), zona: a.enrich.zonaDeEjecutivo(r.gpoVdor) } : {}) });
    };
    a.boSeg.forEach((i) => alta(i.bo));
    (a.result?.consumo ?? []).forEach((r) => alta(r));
    return [...m.values()].sort((x, y) => x.razonSocial.localeCompare(y.razonSocial, 'es'));
  }, [a.boSeg, a.result, a.enrich]);

  if (!items.length) return null;
  const cliente = clientes.find((c) => c.dest === dest);
  const { piezas, importe } = totalCarrito(items);
  const avisos = cliente ? [...new Set(items.map((i) => avisoRastro(rastro.get(claveCodigo(i.material)), cliente.razonSocial)).filter(Boolean))] : [];

  const excel = async () => {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.aoa_to_sheet(matrizCarrito(items));
    ws['!cols'] = [{ wch: 14 }, { wch: 42 }, { wch: 8 }, { wch: 9 }, { wch: 14 }, { wch: 12 }, { wch: 22 }, { wch: 10 }, { wch: 12 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Oferta');
    const nombre = (cliente?.razonSocial ?? 'oferta').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40);
    XLSX.writeFile(wb, `Oferta_${nombre}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const crearLiga = async () => {
    if (!cliente) return;
    setGuardando(true);
    try {
      const por = await emailLocal('desconocido');
      const ahora = new Date().toISOString();
      await registrar(items.map((i) => ofertaDeItem(i, cliente, por, ahora)));
      // Cada lote se liga a su oferta registrada (también si ya existía) para que la respuesta llegue a «Respuestas y seguimiento».
      const todas = useConocimientoStore.getState().ofertas;
      const usadas = new Set<number>();
      const lineas = items.map((i, orden) => {
        const o = todas.find((x) => x.id != null && !usadas.has(x.id) && x.dest === cliente.dest && x.material === i.material && (x.lote ?? '') === i.lote && (x.centroOrigen ?? '') === i.centro);
        if (o?.id != null) usadas.add(o.id);
        return lineaDeItem(i, cliente, o?.id ?? null, orden);
      });
      setParaLiga({ cliente, lineas });
    } catch (e) { toast.error('No se pudo registrar la oferta', e instanceof Error ? e.message : String(e)); } finally { setGuardando(false); }
  };

  return (
    <>
      <section aria-label="Oferta que estás armando" className="sticky bottom-0 z-10 border-t border-border bg-bg-elevated shadow-lg">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-semibold tabular-nums">{items.length} lote(s) · {formatNumber(piezas)} pzas · {importe ? formatCurrency(importe) : 'sin precio'}</p>
            <Select value={dest} onChange={(e) => setDest(e.target.value)} className="w-64 max-w-full" aria-label="Cliente de la oferta">
              <option value="">Elige el cliente…</option>
              {clientes.map((c) => <option key={c.dest} value={c.dest}>{c.razonSocial}</option>)}
            </Select>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button variant="ghost" size="sm" onClick={() => setItems(() => [])}><Trash2 className="size-4" /> Vaciar</Button>
              <Button variant="outline" onClick={() => void excel()}><Download className="size-4" /> Descargar Excel</Button>
              <Button disabled={!cliente || guardando} onClick={() => void crearLiga()}><Send className="size-4" /> {guardando ? 'Registrando…' : 'Crear liga para el cliente'}</Button>
            </div>
          </div>
          {avisos.length > 0 && <p className="text-xs text-warning">{avisos.join(' · ')}</p>}
          <ul className="flex max-h-24 flex-wrap gap-2 overflow-y-auto text-xs">
            {items.map((i) => (
              <li key={i.key} className="flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-1">
                <span className="font-mono font-semibold">{i.material}</span> <span className="text-text-muted">{i.lote || 'sin lote'} · {i.centro}</span>
                <input type="number" inputMode="numeric" min={1} max={i.disponible} value={i.cantidad} aria-label={`Cantidad de ${i.material} lote ${i.lote}`}
                  onChange={(e) => setItems((x) => x.map((y) => (y.key === i.key ? { ...y, cantidad: cantidadValida(Number(e.target.value), y.disponible) } : y)))}
                  className="h-8 w-20 rounded border border-border-strong bg-bg px-1 text-right tabular-nums" />
                <button type="button" aria-label={`Quitar ${i.material} lote ${i.lote}`} className="min-h-8 min-w-8 text-text-faint hover:text-danger" onClick={() => setItems((x) => x.filter((y) => y.key !== i.key))}>×</button>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {paraLiga && (
        <NuevoEnvioDialog inicial={{ tipo: 'cliente', nombre: paraLiga.cliente.razonSocial }} preparadas={paraLiga.lineas}
          onClose={() => setParaLiga(null)} onCreado={() => { setParaLiga(null); setItems(() => []); }} />
      )}
    </>
  );
}
