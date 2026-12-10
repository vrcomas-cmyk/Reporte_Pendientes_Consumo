import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { esAlmacenCc, pidePrecio, quedanMenosDe, type ReglaCc } from '@/core/reglaCortaCaducidad';
import { fechaDeCaducidad } from '@/core/precioAutorizado';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { emailLocal } from '@/lib/sesionLocal';
import { formatNumber } from '@/lib/utils';
import { loadReglaCc, saveReglaCc } from '@/services/reglaCcService';
import { useReglaCcStore } from '@/store/reglaCcStore';
import { toast } from '@/store/toastStore';

export function ReglaCcTab() {
  const lotes = useAnalytics().lotesTodosLibros;
  const aplicar = useReglaCcStore((s) => s.aplicar);
  const [r, setR] = useState<ReglaCc>(useReglaCcStore.getState().regla);
  const [almacenes, setAlmacenes] = useState(r.almacenes.join(', '));
  const [nueva, setNueva] = useState({ material: '', lote: '', pide: 'si' });
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void loadReglaCc(true).then((x) => { setR(x); setAlmacenes(x.almacenes.join(', ')); }).catch(() => undefined);
  }, []);

  const regla: ReglaCc = { ...r, almacenes: almacenes.split(/[,\s]+/).filter(Boolean) };
  // Efecto de lo que está en pantalla sobre los lotes con existencia libre y no vencidos, antes de guardar.
  const hoy = new Date();
  const cuenta = { pide: { lotes: 0, piezas: 0 }, normal: { lotes: 0, piezas: 0 } };
  for (const l of lotes) {
    const fecha = fechaDeCaducidad(l.fechaCaducidad);
    if (!(l.cantidadDisp >= 1) || (fecha && quedanMenosDe(fecha, 0, hoy))) continue;
    if (!quedanMenosDe(fecha, regla.meses, hoy) && !esAlmacenCc(l.almacen, regla)) continue;
    const g = pidePrecio({ material: l.material, lote: l.lote, fecha }, hoy, regla) ? cuenta.pide : cuenta.normal;
    g.lotes++; g.piezas += l.cantidadDisp;
  }

  function agregar() {
    const material = nueva.material.trim();
    if (!material) return;
    const lote = nueva.lote.trim();
    setR({ ...r, excepciones: [...r.excepciones.filter((e) => !(e.material === material && e.lote === lote)), { material, lote, pide: nueva.pide === 'si' }] });
    setNueva({ material: '', lote: '', pide: nueva.pide });
  }

  async function guardar() {
    setOcupado(true);
    try {
      await saveReglaCc(regla, await emailLocal(''));
      aplicar(regla);
      toast.success('Regla guardada', 'Las demás sesiones la toman al recargar (puede tardar unos minutos).');
    } catch (e) {
      toast.error('No se pudo guardar', e instanceof Error ? e.message : String(e));
    } finally { setOcupado(false); }
  }

  const num = (k: 'meses' | 'mesesPrecio', etiqueta: string) => (
    <label className="flex flex-wrap items-center gap-2">{etiqueta}
      <Input type="number" min="1" max="120" className="w-20" value={r[k]} onChange={(e) => setR({ ...r, [k]: Number(e.target.value) || 1 })} /> meses
    </label>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Corta caducidad</CardTitle>
        <CardDescription>Qué lotes son de corta caducidad y cuáles de ellos se mandan a autorizar precio. Los demás se ofertan a precio normal.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {num('meses', 'Es corta caducidad si le quedan menos de')}
        <label className="flex flex-wrap items-center gap-2">…o si está en los almacenes
          <Input className="w-56" value={almacenes} onChange={(e) => setAlmacenes(e.target.value)} placeholder="1032" />
        </label>
        {num('mesesPrecio', 'Pide precio autorizado si le quedan menos de')}
        <label className="flex items-center gap-2"><input type="checkbox" checked={r.sinFechaPide} onChange={(e) => setR({ ...r, sinFechaPide: e.target.checked })} />Un lote sin fecha de caducidad también pide precio</label>

        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Excepciones</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Input aria-label="Material" className="w-36" placeholder="Material" value={nueva.material} onChange={(e) => setNueva({ ...nueva, material: e.target.value })} />
            <Input aria-label="Lote" className="w-44" placeholder="Lote (vacío = todos)" value={nueva.lote} onChange={(e) => setNueva({ ...nueva, lote: e.target.value })} />
            <Select aria-label="Qué hacer" value={nueva.pide} onChange={(e) => setNueva({ ...nueva, pide: e.target.value })}>
              <option value="si">Pide precio</option>
              <option value="no">Precio normal</option>
            </Select>
            <Button size="sm" variant="outline" disabled={!nueva.material.trim()} onClick={agregar}>Agregar</Button>
          </div>
          {r.excepciones.map((e) => (
            <div key={`${e.material}|${e.lote}`} className="flex items-center gap-3">
              <span className="font-mono text-xs">{e.material}</span><span className="text-text-muted">{e.lote || 'todos los lotes'}</span><span>{e.pide ? 'Pide precio' : 'Precio normal'}</span>
              <button type="button" aria-label={`Quitar excepción ${e.material} ${e.lote}`} onClick={() => setR({ ...r, excepciones: r.excepciones.filter((x) => x !== e) })}><Trash2 className="size-3.5 text-text-faint" /></button>
            </div>
          ))}
        </div>

        <p role="status" className="rounded-md border border-border bg-bg-inset px-3 py-2">
          {lotes.length
            ? <>Con esto: <b>{formatNumber(cuenta.pide.lotes)}</b> lotes ({formatNumber(cuenta.pide.piezas)} piezas) piden precio y <b>{formatNumber(cuenta.normal.lotes)}</b> ({formatNumber(cuenta.normal.piezas)} piezas) van a precio normal.</>
            : 'Sincroniza los libros de condición para ver cuántos lotes quedan en cada grupo.'}
        </p>
        <div><Button disabled={ocupado} onClick={() => void guardar()}>Guardar regla</Button></div>
      </CardContent>
    </Card>
  );
}
