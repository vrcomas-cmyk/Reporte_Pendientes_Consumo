import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/store/toastStore';
import { emailLocal } from '@/lib/sesionLocal';
import { formatCurrency } from '@/lib/utils';
import { claveCodigo } from '@/lib/text';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { claveEtiqueta, ETIQUETAS_BASE, ORDEN_ETIQUETAS, tokenCondicion, type AsignacionCondicion, type ClaveEtiqueta } from '@/core/etiquetasCliente';
import { esDosPorUno, type ConfigOfertaCliente } from '@/core/ofertaCliente';
import { loadConfigOferta, saveConfigOferta } from '@/services/ofertaClienteConfigService';
import { leerListaExcluidos } from '@/core/materialesExcluidos';

/** Administración → «Ofertas»: cómo se llaman las condiciones, a qué grupo van, qué ofertas especiales hay y qué se manda. */
export function OfertasClienteTab() {
  const a = useAnalytics();
  const [cfg, setCfg] = useState<ConfigOfertaCliente | null>(null);
  const [material, setMaterial] = useState('');
  const [lote, setLote] = useState('');
  const [texto, setTexto] = useState('2x1');
  const [deApoyo, setDeApoyo] = useState('');
  const [abrev, setAbrev] = useState('');
  const [como, setComo] = useState('');
  const [filtro, setFiltro] = useState('');
  const [pegados, setPegados] = useState('');
  useEffect(() => { void loadConfigOferta(true).then(setCfg).catch(() => toast.error('No se pudo leer la configuración')); }, []);

  // Todas las condiciones que trae el inventario (una por palabra), con cuántos materiales usan cada una.
  const leidas = useMemo(() => {
    const m = new Map<string, { texto: string; materiales: Set<string> }>();
    const anota = (t: string, mat: string) => {
      const k = tokenCondicion(t);
      if (!k) return;
      const x = m.get(k) ?? { texto: t.trim(), materiales: new Set<string>() };
      x.materiales.add(mat);
      m.set(k, x);
    };
    for (const r of a.invCondicionLibros) {
      for (const t of r.condicion.split(/[/+]/)) anota(t, r.material);
      for (const t of (r.detalle ?? '').split(',')) anota(t, r.material);
    }
    for (const [mat, v] of a.estadosRevisionLibros) for (const st of v.estados) anota(st, mat);
    for (const t of ['General', 'Sustituto', 'Corta caducidad', 'PNC']) anota(t, '');
    return [...m.entries()].map(([k, v]) => ({ k, texto: v.texto, n: [...v.materiales].filter(Boolean).length })).sort((x, y) => y.n - x.n || x.texto.localeCompare(y.texto, 'es'));
  }, [a.invCondicionLibros, a.estadosRevisionLibros]);

  if (!cfg) return <p className="pt-3 text-sm text-text-muted">Cargando…</p>;

  const guardar = () => void emailLocal('desconocido')
    .then((por) => saveConfigOferta(cfg, por))
    .then(() => toast.success('Configuración de ofertas guardada'))
    .catch(() => toast.error('No se pudo guardar'));
  const asigna = (k: string, cambio: Partial<AsignacionCondicion>) => {
    const nueva = { ...cfg.condiciones[k], ...cambio };
    if (!nueva.nombre?.trim()) delete nueva.nombre;
    const { [k]: _quita, ...resto } = cfg.condiciones;
    setCfg({ ...cfg, condiciones: nueva.nombre || nueva.grupo ? { ...resto, [k]: nueva } : resto });
  };
  const agregarPromo = () => {
    if (!material.trim() || !texto.trim()) return;
    setCfg({ ...cfg, promos: [...cfg.promos, { material: material.trim(), ...(lote.trim() ? { lote: lote.trim() } : {}), texto: texto.trim() }] });
    setMaterial(''); setLote('');
  };
  /** El 2x1 entrega dos piezas por el precio de una: avisa si la mitad queda bajo el costo. */
  const aviso = (m: string): string => {
    const costo = a.enrich.matCosto(m) || 0;
    const precios = ['Corta caducidad', 'PNC', 'General'].map((c) => a.preciosAutorizados.precio(m, c) ?? 0).filter((p) => p > 0);
    if (!costo || !precios.length) return 'Sin costo o precio autorizado cargado para verificar el margen.';
    const min = Math.min(...precios) / 2;
    return min < costo ? `Pérdida: ${formatCurrency(min)} por pieza entregada, costo ${formatCurrency(costo)}.` : '';
  };
  const visibles = leidas.filter((c) => !filtro.trim() || tokenCondicion(c.texto).includes(tokenCondicion(filtro)) || tokenCondicion(cfg.condiciones[c.k]?.nombre ?? '').includes(tokenCondicion(filtro)));

  return (
    <div className="flex max-w-3xl flex-col gap-8 pt-3">
      <section>
        <h3 className="text-sm font-semibold">Condiciones</h3>
        <p className="mb-2 text-xs text-text-muted">
          Cada condición que trae el inventario. Ponle el nombre que leerá el cliente y/o elige el grupo (bloque) en que se muestra; «No enviar» la deja fuera.
          Si un lote tiene varias condiciones, gana la del grupo de más arriba.
        </p>
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <Input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar condición…" className="max-w-xs" aria-label="Buscar condición" />
          <span className="text-xs text-text-muted">{leidas.length} condiciones leídas</span>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-bg-inset text-left text-xs text-text-muted">
              <tr><th className="px-3 py-2 font-medium">Condición leída</th><th className="px-3 py-2 font-medium">Nombre que lee el cliente</th><th className="px-3 py-2 font-medium">Grupo</th><th className="px-3 py-2 text-right font-medium">Materiales</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibles.map((c) => {
                const x = cfg.condiciones[c.k];
                const porOmision = claveEtiqueta(c.texto);
                return (
                  <tr key={c.k}>
                    <td className="px-3 py-1.5 font-mono text-xs font-semibold">{c.texto}</td>
                    <td className="px-3 py-1.5">
                      <Input value={x?.nombre ?? ''} onChange={(e) => asigna(c.k, { nombre: e.target.value })} placeholder={porOmision ? cfg.etiquetas[porOmision] : 'No se envía'} aria-label={`Nombre para ${c.texto}`} />
                    </td>
                    <td className="px-3 py-1.5">
                      <Select value={x?.grupo ?? ''} onChange={(e) => asigna(c.k, { grupo: (e.target.value || undefined) as AsignacionCondicion['grupo'] })} aria-label={`Grupo de ${c.texto}`}>
                        <option value="">Por omisión ({porOmision ? cfg.etiquetas[porOmision] : 'no se envía'})</option>
                        {ORDEN_ETIQUETAS.map((g) => <option key={g} value={g}>{cfg.etiquetas[g]}</option>)}
                        <option value="ninguno">No enviar</option>
                      </Select>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-text-muted">{c.n || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-medium">Nombre de cada grupo</summary>
          <div className="mt-2">
            {ORDEN_ETIQUETAS.map((k: ClaveEtiqueta) => (
              <label key={k} className="grid grid-cols-2 items-center gap-3 py-0.5 text-xs">
                <span className="text-text-muted">Grupo base «{ETIQUETAS_BASE[k]}»</span>
                <Input value={cfg.etiquetas[k]} onChange={(e) => setCfg({ ...cfg, etiquetas: { ...cfg.etiquetas, [k]: e.target.value } })} />
              </label>
            ))}
          </div>
        </details>
      </section>

      <section>
        <h3 className="text-sm font-semibold">Materiales excluidos (marcas propias)</h3>
        <p className="mb-2 text-xs text-text-muted">
          No se ofertan: los demás usuarios no los ven en Inventario con condición ni en Mis ofertas, y no entran en ninguna oferta. Tú, como administrador, los sigues viendo marcados.
          Pega códigos (uno por línea o separados por coma); con asterisco es un prefijo (<span className="font-mono">9100*</span>). También puedes excluir con un clic desde Mis ofertas.
        </p>
        <div className="flex flex-wrap items-start gap-2">
          <textarea value={pegados} onChange={(e) => setPegados(e.target.value)} rows={3} placeholder="Códigos o prefijos: 100234, 100235, 9100*" aria-label="Códigos a excluir"
            className="min-w-64 flex-1 rounded-md border border-border bg-bg-elevated p-2 font-mono text-sm" />
          <Button variant="outline" disabled={!pegados.trim()} onClick={() => {
            const n = leerListaExcluidos(pegados);
            setCfg({ ...cfg, excluidos: { codigos: [...new Set([...cfg.excluidos.codigos, ...n.codigos])], prefijos: [...new Set([...cfg.excluidos.prefijos, ...n.prefijos])] } });
            setPegados('');
          }}>Agregar</Button>
        </div>
        <ul className="mt-2 divide-y divide-border text-xs">
          {cfg.excluidos.prefijos.map((p) => (
            <li key={`p${p}`} className="flex items-center gap-3 py-1">
              <span className="font-mono font-semibold">{p}*</span><span className="flex-1 text-text-muted">Todos los códigos que empiezan así</span>
              <button type="button" aria-label={`Quitar prefijo ${p}`} onClick={() => setCfg({ ...cfg, excluidos: { ...cfg.excluidos, prefijos: cfg.excluidos.prefijos.filter((x) => x !== p) } })}><Trash2 className="size-4 text-text-faint hover:text-danger" /></button>
            </li>
          ))}
          {cfg.excluidos.codigos.map((m) => (
            <li key={m} className="flex items-center gap-3 py-1">
              <span className="font-mono font-semibold">{m}</span>
              <span className="min-w-0 flex-1 text-text-muted">{a.enrich.matTexto(claveCodigo(m))}</span>
              <button type="button" aria-label={`Quitar ${m}`} onClick={() => setCfg({ ...cfg, excluidos: { ...cfg.excluidos, codigos: cfg.excluidos.codigos.filter((x) => x !== m) } })}><Trash2 className="size-4 text-text-faint hover:text-danger" /></button>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-text-muted">{cfg.excluidos.codigos.length} código(s) y {cfg.excluidos.prefijos.length} prefijo(s). Se aplican al pulsar Guardar.</p>
      </section>

      <section>
        <h3 className="text-sm font-semibold">Corta caducidad en las ofertas</h3>
        <p className="mb-2 text-xs text-text-muted">
          Un lote de corta caducidad (menos de 12 meses o almacén 1032) solo se manda si le quedan estos meses o menos. Con más tiempo no se ofrece, aunque esté en el 1032. Sin fecha se manda. 0 = sin tope.
        </p>
        <label className="flex items-center gap-2 text-sm">Se manda si le quedan
          <Input type="number" min={0} max={120} className="w-20" value={cfg.ccMaxMeses} onChange={(e) => setCfg({ ...cfg, ccMaxMeses: Math.max(0, Number(e.target.value) || 0) })} aria-label="Meses máximos de corta caducidad" /> meses o menos
        </label>
      </section>

      <section>
        <h3 className="text-sm font-semibold">Promociones por material (2x1, 3x2…)</h3>
        <p className="mb-2 text-xs text-text-muted">
          La leyenda se muestra junto a la condición, sin cambiarla (un material «Oferta» puede llevar «2x1»). Sin lote, aplica a todos los del material.
          Solo <strong>2x1</strong> cambia las cantidades (pagan una pieza y llevan dos); cualquier otra leyenda («3x2», «Lleva 3 paga 2») es informativa.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Material" aria-label="Material con oferta especial" className="w-36" />
          <Input value={lote} onChange={(e) => setLote(e.target.value)} placeholder="Lote (opcional)" aria-label="Lote con oferta especial" className="w-36" />
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Leyenda (2x1)" aria-label="Leyenda de la oferta" className="w-44" />
          <Button variant="outline" onClick={agregarPromo} disabled={!material.trim() || !texto.trim()}>Agregar</Button>
        </div>
        <ul className="mt-2 divide-y divide-border text-xs">
          {cfg.promos.map((d, i) => (
            <li key={`${d.material}|${d.lote ?? ''}|${d.texto}`} className="flex items-center gap-3 py-1">
              <span className="font-mono font-semibold">{d.material}</span>
              <span>{d.lote ? `lote ${d.lote}` : 'todos los lotes'}</span>
              <span className="rounded bg-success/15 px-1.5 font-semibold text-success">{d.texto}</span>
              <span className="min-w-0 flex-1 text-text-muted">{a.enrich.matTexto(claveCodigo(d.material))}{esDosPorUno(d.texto) && aviso(d.material) ? <span className="block text-warning">{aviso(d.material)}</span> : null}</span>
              <button type="button" aria-label={`Quitar ${d.material}`} onClick={() => setCfg({ ...cfg, promos: cfg.promos.filter((_, j) => j !== i) })}><Trash2 className="size-4 text-text-faint hover:text-danger" /></button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-sm font-semibold">Abreviaturas en descripciones</h3>
        <p className="mb-2 text-xs text-text-muted">Las descripciones de SAP se limpian solas (espacios, mayúsculas, «S/» → «sin», «C/» → «con»). Aquí agregas cómo se lee cada abreviatura de producto.</p>
        <div className="flex gap-2">
          <Input value={abrev} onChange={(e) => setAbrev(e.target.value)} placeholder="Abreviatura (GTE)" aria-label="Abreviatura" />
          <Input value={como} onChange={(e) => setComo(e.target.value)} placeholder="Se lee (Guante)" aria-label="Cómo se lee" />
          <Button variant="outline" disabled={!abrev.trim() || !como.trim()} onClick={() => { setCfg({ ...cfg, abreviaturas: { ...cfg.abreviaturas, [abrev.trim().toUpperCase()]: como.trim() } }); setAbrev(''); setComo(''); }}>Agregar</Button>
        </div>
        <ul className="mt-2 divide-y divide-border text-xs">
          {Object.entries(cfg.abreviaturas).map(([k, v]) => (
            <li key={k} className="flex items-center gap-3 py-1">
              <span className="font-mono font-semibold">{k}</span><span className="flex-1">{v}</span>
              <button type="button" aria-label={`Quitar ${k}`} onClick={() => setCfg({ ...cfg, abreviaturas: Object.fromEntries(Object.entries(cfg.abreviaturas).filter(([x]) => x !== k)) })}><Trash2 className="size-4 text-text-faint hover:text-danger" /></button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-sm font-semibold">Ofertas especiales (materiales de desgaste rápido)</h3>
        <p className="mb-2 text-xs text-text-muted">Los decide el responsable. Salen en un bloque «Ofertas especiales» en Mis ofertas y van siempre en la oferta del cliente, primero y sin contar en el límite, si hay existencia vigente en sus centros. También se marcan con la estrella en Mis ofertas.</p>
        <div className="flex gap-2">
          <Input value={deApoyo} onChange={(e) => setDeApoyo(e.target.value)} placeholder="Material" aria-label="Material que necesita apoyo" />
          <Button variant="outline" disabled={!deApoyo.trim()} onClick={() => { setCfg({ ...cfg, apoyo: [...new Set([...cfg.apoyo, deApoyo.trim()])] }); setDeApoyo(''); }}>Agregar</Button>
        </div>
        <ul className="mt-2 divide-y divide-border text-xs">
          {cfg.apoyo.map((m) => (
            <li key={m} className="flex items-center gap-3 py-1">
              <span className="font-mono font-semibold">{m}</span>
              <span className="min-w-0 flex-1 text-text-muted">{a.enrich.matTexto(claveCodigo(m))}</span>
              <button type="button" aria-label={`Quitar ${m}`} onClick={() => setCfg({ ...cfg, apoyo: cfg.apoyo.filter((x) => x !== m) })}><Trash2 className="size-4 text-text-faint hover:text-danger" /></button>
            </li>
          ))}
        </ul>
      </section>

      <Button className="self-start" onClick={guardar}>Guardar</Button>
    </div>
  );
}
