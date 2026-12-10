import { Send } from 'lucide-react';
import { acotarOferta, agrupar, ofertaParaCliente, SECCIONES, type LineaCliente, type ModoEnvio, type Seccion } from '@/core/ofertaCliente';
import { ORDEN_ETIQUETAS } from '@/core/etiquetasCliente';
import { useConfigOferta } from '@/services/ofertaClienteConfigService';
import type { NuevoEnvio } from '@/services/envioOfertasService';
import { estatusDeOferta } from '@/core/types';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { matchesQuery } from '@/modules/analytics/helpers';
import type { TipoDestinatario } from '@/core/envioOfertas';
import { NuevoEnvioDialog } from './Envios';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Download, ClipboardCheck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { EmptyState } from '@/components/feedback/EmptyState';
import { toast } from '@/store/toastStore';
import { formatCurrency, formatNumber } from '@/lib/utils';
import { usePersistedState } from '@/hooks/usePersistedState';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { filasOfertablesDe } from '@/modules/analytics/filasOfertables';
import { CentrosFiltroBar } from '@/modules/analytics/panels/CentrosFiltroBar';
import { EjecutivoZonaFilter, type ModoEjecutivo } from '@/modules/sugerencias/EjecutivoZonaFilter';
import { useCentrosFiltroStore } from '@/store/centrosFiltroStore';
import { useConocimientoStore } from '@/store/conocimientoStore';
import { agruparPorEjecutivo, aceptacionesPrevias, ofertaDeLinea, textoAceptacionPrevia, textoOrigenes, type GrupoEjecutivo, type LineaOferta } from '@/core/ofertasEjecutivo';
import { descargarOfertaEjecutivo } from '@/lib/ofertaEjecutivoXlsx';
import * as XLSX from 'xlsx';
import { exportXlsx, exportXlsxMultiSheet, libroDeHojas, stamp } from '@/lib/exportXlsx';
import { descargarZip, type ArchivoZip } from '@/lib/zipStore';
import { pickField } from '@/modules/analytics/helpers';
import type { ConsumoRow } from '@/core/types';
import { useFacFuenteStore } from '@/store/facFuenteStore';
import { condicionesDeMaterial } from '@/core/invCondicionLibros';
import { condicionesElegibles, hojaEnvios, type CaducidadMaxMeses, hojasReporteEjecutivo, type EnvioEjecutivo, nombreArchivoReporteEjecutivo, p50Mensual } from '@/core/reporteEjecutivo';
import { serieMatDest } from '@/core/resumenFac';
import { etiquetaCentro } from '@/lib/nombres';
import { useNombresStore } from '@/store/nombresStore';
import { emailLocal } from '@/lib/sesionLocal';

const VISTA_PREVIA = 80;
/** Gpo. Vdor. de un renglón de Consumo (con el mismo respaldo que el módulo Consumo cuando viene vacío). */
const zonaVendedorConsumo = (r: ConsumoRow): string => r.gpoVdor || pickField(r.raw, ['Gpo. Vdor.', 'Gpo.Vdor.', 'Grupo de vendedor']);
const nombreCliente = (bo: { razonSocial: string; destinatario: string }): string => bo.razonSocial || bo.destinatario;
const CENTROS_INFORME = ['1001', '1003', '1004', '1017', '1018', '1022', '1036'];

/** Pestaña «Generar ofertas»: elige centros y ejecutivos, genera la oferta (una línea por pedido × lote) y descarga un Excel por ejecutivo/zona. */
export function GenerarOfertas({ onRegistradas, soloClientes = false }: { onRegistradas: () => void; /** «Mis ofertas»: solo para clientes, con el Excel de oferta. */ soloClientes?: boolean }) {
  const a = useAnalytics();
  const centros = useCentrosFiltroStore((s) => s.centros);
  const nombresCentros = useNombresStore((s) => s.centros);
  // Reporte por ejecutivo: centros que se INFORMAN (columnas de inventario) y condiciones que se mandan; vacío = todos. Independientes de «Considerar centros».
  const [centrosInforme, setCentrosInforme] = usePersistedState<string[]>('ofertas.reporte.centrosInforme', []);
  const [condicionesSel, setCondicionesSel] = usePersistedState<string[]>('ofertas.reporte.condiciones', []);
  // Tope de meses de caducidad por condición, solo para lo que se manda (p. ej. Corta caducidad < 12 meses); vacío = sin tope.
  const [caducidadMax, setCaducidadMax] = usePersistedState<CaducidadMaxMeses>('ofertas.reporte.caducidadMax', {});
  const opcionesCondicion = useMemo(() => condicionesElegibles(a.invCondicionLibros), [a.invCondicionLibros]);
  const ofertas = useConocimientoStore((s) => s.ofertas);
  const registrarOfertasLote = useConocimientoStore((s) => s.registrarOfertasLote);
  const [zonas, setZonas] = useState<string[]>([]);
  const [modo, setModo] = usePersistedState<ModoEjecutivo>('ofertas.ejecModo', 'varios');
  const [incluirBloqueados, setIncluirBloqueados] = useState(false);
  const [generado, setGenerado] = useState<{ lineas: LineaCliente[]; centros: string[]; en: string } | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [registrando, setRegistrando] = useState(false);
  const [armandoTodos, setArmandoTodos] = useState(false);
  const [progresoTodos, setProgresoTodos] = useState('');

  const pedidos = useMemo(() => a.boSeg.map((i) => i.bo), [a.boSeg]);
  const hayPedidos = pedidos.length > 0;

  const ponerTope = (con: string, txt: string) => {
    const n = Math.floor(Number(txt));
    const { [con]: _quita, ...resto } = caducidadMax;
    setCaducidadMax(n > 0 ? { ...resto, [con]: n } : resto);
  };
  // «Para quién»: define el filtro previo, cómo se agrupan los resultados y qué se descarga o envía.
  const [vista, setVista] = useState<TipoDestinatario>(soloClientes ? 'cliente' : 'ejecutivo');
  const [clientesSel, setClientesSel] = useState<string[]>([]);
  const [buscarCliente, setBuscarCliente] = useState('');
  const [tipoExcel, setTipoExcel] = usePersistedState<'oferta' | 'reporte'>('ofertas.tipoExcel', 'oferta');
  const [buscar, setBuscar] = useState('');
  const clientes = useMemo(() => [...new Set([...pedidos, ...(a.result?.consumo ?? [])].map(nombreCliente).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es')), [pedidos, a.result]);
  const config = useConfigOferta();
  const [secciones, setSecciones] = usePersistedState<Seccion[]>('ofertas.secciones', ['pedidos', 'compras', 'mes']);
  const [tope, setTope] = usePersistedState('ofertas.tope', 15);
  // Qué se manda: clientes → top de materiales; ejecutivos → todo (sus pedidos no se recortan salvo que se pida).
  const [modoCli, setModoCli] = usePersistedState<ModoEnvio>('ofertas.modoEnvio.cliente', 'materiales');
  const [modoEj, setModoEj] = usePersistedState<ModoEnvio>('ofertas.modoEnvio.ejecutivo', 'todo');
  const modoEnvio = vista === 'cliente' ? modoCli : modoEj;
  const setModoEnvio = vista === 'cliente' ? setModoCli : setModoEj;
  const [quitadas, setQuitadas] = useState<ReadonlySet<string>>(new Set());
  const [preparadas, setPreparadas] = useState<NuevoEnvio['lineas'] | undefined>(undefined);
  const [enviarA, setEnviarA] = useState<{ tipo: TipoDestinatario; nombre: string } | null>(null);

  const generar = () => {
    setCalculando(true);
    // Cede el paso al navegador para pintar el estado «Generando…» antes del cálculo (miles de materiales).
    setTimeout(() => {
      const zonaSet = new Set(zonas);
      const cliSet = new Set(clientesSel);
      const elegidos = vista === 'cliente'
        ? (cliSet.size ? pedidos.filter((bo) => cliSet.has(nombreCliente(bo))) : pedidos)
        : (zonas.length ? pedidos.filter((bo) => zonaSet.has(a.enrich.zonaDeEjecutivo(bo.gpoVdor))) : pedidos);
      const consumoTodo = a.result?.consumo ?? [];
      const consumo = vista === 'cliente'
        ? (cliSet.size ? consumoTodo.filter((r) => cliSet.has(nombreCliente(r))) : consumoTodo)
        : (zonas.length ? consumoTodo.filter((r) => zonaSet.has(a.enrich.zonaDeEjecutivo(zonaVendedorConsumo(r)))) : consumoTodo);
      // «Ofertas del mes» se arma por cliente: solo con clientes elegidos (todos a la vez serían millones de combinaciones).
      const materialesEnOferta = vista === 'cliente' && cliSet.size
        ? [...new Set([...a.lotesLibros.map((l) => l.material), ...a.invCondicionLibros.map((r) => r.material)])]
        : [];
      const cache = ofertableCompartido();
      const lineas = ofertaParaCliente({
        pedidos: elegidos.filter((bo) => incluirBloqueados || !bo.bloqueado),
        consumo: consumo.map((r) => ({ ...r, gpoVdor: zonaVendedorConsumo(r) })),
        materialesEnOferta,
        filasDe: cache,
        secciones: new Set(vista === 'cliente' ? secciones : (['pedidos', 'compras'] as Seccion[])),
        config, descripcionDe: a.enrich.matTexto,
        opciones: { centros, ejecutivoDe: (g) => a.enrich.ejecutivoNombre(g), zonaDe: (g) => a.enrich.zonaDeEjecutivo(g), incluirBloqueados },
      });
      setQuitadas(new Set());
      setGenerado({ lineas, centros: [...centros], en: new Date().toLocaleString('es-MX') });
      setCalculando(false);
    }, 30);
  };

  // El consumo de los clientes sale de la facturación de los libros: se pide mientras esta pestaña está abierta.
  useEffect(() => useFacFuenteStore.getState().pedir(), []);

  /** Reporte completo de UN renglón (zona del ejecutivo, o cliente). `ofertableDe` se comparte: lo ofertable depende solo del material. */
  const armarReporte = (g: GrupoEjecutivo, ofertableDe: (m: string) => ReturnType<typeof filasOfertablesDe>) => {
    const consumoTodo = a.result?.consumo ?? [];
    const zona = g.zona;
    const destinatarios = new Set(g.lineas.map((l) => l.destinatario));
    const pedidosZona = pedidos.filter((bo) => (vista === 'cliente' ? nombreCliente(bo) === g.ejecutivo : a.enrich.zonaDeEjecutivo(bo.gpoVdor) === zona));
    const consumoZona = consumoTodo.filter((r) => (vista === 'cliente' ? destinatarios.has(r.destinatario) : a.enrich.zonaDeEjecutivo(zonaVendedorConsumo(r)) === zona));
    const gpo = pedidosZona[0]?.gpoVdor ?? (consumoZona[0] ? zonaVendedorConsumo(consumoZona[0]) : '');
    const ejecutivo = gpo ? a.enrich.ejecutivoNombre(gpo) : '';
    const hojas = hojasReporteEjecutivo({
      ejecutivo, zona, pedidos: pedidosZona, consumo: consumoZona, rssDisp: a.rssDisp, invCondicion: a.invCondicionLibros,
      condicionesDe: (m) => condicionesDeMaterial(m, { filas: a.invCondicionLibros, lotes: a.lotesLibros, detalle: a.detalleLotesLibros, sustituciones: a.sustitucionesLibros, invRevision: a.invRevisionLibros }),
      ofertableDe,
      etiquetaCentro: (c) => etiquetaCentro(c, nombresCentros, true),
      centrosInforme, centrosOferta: centros, condiciones: condicionesSel, caducidadMaxMeses: caducidadMax,
      p50De: (r) => p50Mensual(serieMatDest(a.facturacion.rf, r.destinatario, r.material), a.facturacion.rf?.curmes ?? ''),
    });
    return { ejecutivo, hojas, archivo: nombreArchivoReporteEjecutivo(vista === 'cliente' ? g.ejecutivo : ejecutivo, zona, stamp()) };
  };
  const ofertableCompartido = () => {
    const cache = new Map<string, ReturnType<typeof filasOfertablesDe>>();
    return (m: string) => { let r = cache.get(m); if (!r) { r = filasOfertablesDe(a, m); cache.set(m, r); } return r; };
  };

  /** Varios reportes completos van juntos en un ZIP; por ejecutivo incluye la lista de correos para el envío masivo. */
  const descargarReportes = async (lista: GrupoEjecutivo[]) => {
    if (a.facturacionCalculando) { toast.info('Calculando el consumo…', 'Intenta de nuevo en unos segundos.'); return; }
    const ofertableDe = ofertableCompartido();
    if (lista.length === 1) {
      const r = armarReporte(lista[0]!, ofertableDe);
      void exportXlsxMultiSheet(r.archivo, r.hojas);
      return;
    }
    setArmandoTodos(true);
    try {
      const archivos: ArchivoZip[] = [];
      const usados = new Set<string>();
      const envios: EnvioEjecutivo[] = [];
      for (const [i, g] of lista.entries()) {
        // Cede el paso al navegador entre reportes para que la pantalla no se trabe y se vea el avance.
        await new Promise((r) => setTimeout(r, 20));
        setProgresoTodos(`${i + 1}/${lista.length}`);
        const r = armarReporte(g, ofertableDe);
        const data = XLSX.write(libroDeHojas(r.hojas), { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
        let name = r.archivo;
        for (let n = 2; usados.has(name); n++) name = r.archivo.replace(/\.xlsx$/, `_${n}.xlsx`);
        usados.add(name);
        archivos.push({ name, data: new Uint8Array(data) });
        envios.push({ zona: g.zona, ejecutivo: r.ejecutivo, correos: a.enrich.correosDeZona(g.zona), archivo: name });
      }
      if (vista === 'ejecutivo') {
        const hoja = hojaEnvios(envios, new Date().toLocaleDateString('es-MX'));
        archivos.push({ name: 'Envios_Correo.xlsx', data: new Uint8Array(XLSX.write(libroDeHojas([hoja]), { type: 'array', bookType: 'xlsx' }) as ArrayBuffer) });
      }
      descargarZip(`Reportes_${stamp()}.zip`, archivos);
      toast.success(`ZIP con ${envios.length} reporte(s)`);
    } catch (e) {
      toast.error('No se pudo generar el ZIP', e instanceof Error ? e.message : String(e));
    } finally { setArmandoTodos(false); setProgresoTodos(''); }
  };

  // Se quitan renglones a mano y, según «Enviar», van los N primeros materiales o lotes (en orden de prioridad) o todo.
  const lineasVigentes = useMemo(() => {
    const ls = (generado?.lineas ?? []).filter((l) => !quitadas.has(llaveLinea(l)));
    return acotarOferta(ls, modoEnvio, tope, nombreCliente);
  }, [generado, quitadas, modoEnvio, tope]);
  const grupos = useMemo(() => agruparPorEjecutivo(lineasVigentes), [lineasVigentes]);
  const alerta = (l: LineaOferta): string => {
    const previa = aceptacionesPrevias(ofertas, l.destinatario, l.materialOfertado)[0];
    return previa ? textoAceptacionPrevia(previa) : '';
  };

  const filasVista = useMemo(() => {
    let base: GrupoEjecutivo[] = grupos;
    if (vista === 'cliente') {
      const porCliente = new Map<string, LineaOferta[]>();
      for (const l of lineasVigentes) {
        const n = l.razonSocial || l.destinatario;
        porCliente.set(n, [...(porCliente.get(n) ?? []), l]);
      }
      base = [...porCliente].sort((x, y) => x[0].localeCompare(y[0])).map(([n, ls]) => ({
        ejecutivo: n, zona: ls[0]!.zona, lineas: ls, pedidos: new Set(ls.map((l) => l.pedido)).size, clientes: 1,
      }));
    }
    // La búsqueda mira el nombre del renglón y también sus clientes y ejecutivo.
    return buscar.trim() ? base.filter((g) => matchesQuery(buscar, `${g.ejecutivo} ${g.zona} ${g.lineas.map((l) => `${l.razonSocial} ${l.destinatario} ${l.ejecutivo}`).join(' ')}`)) : base;
  }, [grupos, lineasVigentes, vista, buscar]);

  /** Registra las líneas como Ofertado (las repetidas se omiten) y abre el envío para ese destinatario. */
  const enviar = async (g: GrupoEjecutivo) => {
    setRegistrando(true);
    try {
      const por = await emailLocal('desconocido');
      const ahora = new Date().toISOString();
      await registrarOfertasLote(g.lineas.map((l) => aOferta(l, por, ahora)));
      if (vista === 'cliente') {
        // Se liga cada renglón a su oferta registrada. Las que ya existían de antes (otro estatus) o que reúnen varios centros también cuentan; las 'ofertado' tienen preferencia.
        const registradas = useConocimientoStore.getState().ofertas;
        const usadas = new Set<number>();
        const ofertaId = (l: LineaCliente): number | null => {
          const mismas = registradas.filter((o) => o.id != null && !usadas.has(o.id) && o.dest === l.destinatario && (o.pedido ?? '') === l.pedido && o.material === l.materialOfertado && (o.lote ?? '') === l.lote);
          const o = [...mismas].sort((x, y) => Number(estatusDeOferta(y) === 'ofertado') - Number(estatusDeOferta(x) === 'ofertado') || Number((y.centroOrigen ?? '') === l.centroOrigen) - Number((x.centroOrigen ?? '') === l.centroOrigen))[0];
          if (o?.id != null) usadas.add(o.id);
          return o?.id ?? null;
        };
        setPreparadas((g.lineas as LineaCliente[]).map((l, orden) => ({
          ofertaId: ofertaId(l), cliente: nombreCliente(l), material: l.materialOfertado, descripcion: l.descripcionOfertada, lote: l.lote,
          caducidad: /^\d{4}-\d{2}-\d{2}/.test(l.caducidad) ? l.caducidad.slice(0, 10) : null, condicion: l.etiqueta, cantidad: l.disponible, precio: l.precio,
          extra: { orden, cond: l.cond, grupoNombre: l.grupoNombre, promo: l.promo, sector: a.enrich.matSector(l.materialOfertado) || '', grupo: a.enrich.matGrupo(l.materialOfertado) || '', um: a.enrich.matUm(l.materialOfertado) || '', loCompra: l.loCompra, ultimoMes: l.ultimoMes, ultimaCantidad: l.ultimaCantidad, consumoMensual: l.consumoMensual, seccion: l.seccion, precioAnterior: l.precioAnterior, promo2x1: l.promo2x1, meses: l.meses, precioNormal: l.precioNormal },
        })));
      } else setPreparadas(undefined);
      setEnviarA({ tipo: vista, nombre: g.ejecutivo });
    } finally { setRegistrando(false); }
  };

  /** Descarga los renglones dados con el tipo de Excel elegido. */
  const descargar = (lista: GrupoEjecutivo[]) => {
    if (tipoExcel === 'reporte') { void descargarReportes(lista); return; }
    if (vista === 'cliente') {
      // Excel para el cliente: sus palabras, sin condiciones internas ni centros.
      lista.forEach((g, i) => setTimeout(() => void exportXlsx(`Oferta_${g.ejecutivo.replace(/[^\w ]+/g, '').slice(0, 40)}_${stamp()}.xlsx`,
        agrupar(g.lineas as LineaCliente[], (l) => `${l.seccion}|${l.materialOfertado}`).flat().map((l) => ({
          Sección: SECCIONES.find((x) => x.clave === l.seccion)!.titulo, Material: l.materialOfertado, Descripción: l.descripcionOfertada,
          Oferta: l.promo2x1 ? `${l.etiqueta} · 2x1` : l.etiqueta, Lote: l.lote, Caducidad: l.caducidad || 'Sin fecha', Centros: textoOrigenes(l.origenes), Disponible: l.disponible,
          'Precio anterior': l.precioAnterior || '', Precio: l.precio || (l.precioNormal ? 'Precio normal' : ''),
        })), 'Oferta'), i * 400));
      return;
    }
    // Un archivo por renglón; el navegador puede pedir permiso para descargar varios.
    lista.forEach((g, i) => setTimeout(() => descargarOfertaEjecutivo(g, { centros: generado?.centros ?? [], alerta }, lista.length > 1), i * 400));
  };

  const registrar = async (ls: LineaOferta[]) => {
    setRegistrando(true);
    try {
      const por = await emailLocal('desconocido');
      const ahora = new Date().toISOString();
      const hechas = await registrarOfertasLote(ls.map((l) => aOferta(l, por, ahora)));
      if (hechas) {
        toast.success(`${hechas} oferta(s) registradas como Ofertado`, ls.length - hechas > 0 ? `${ls.length - hechas} ya estaban registradas.` : undefined);
        onRegistradas();
      } else toast.info('Nada nuevo que registrar', 'Esas ofertas ya estaban registradas.');
    } finally { setRegistrando(false); }
  };

  return (
    <div className="flex flex-col gap-4 pt-3">
      <section aria-labelledby="centros-oferta">
        <h3 id="centros-oferta" className="text-sm font-semibold">Centros de oferta</h3>
        <p className="text-xs text-text-muted">Siempre el centro de donde salen los pedidos (o el del consumo), <strong>más</strong> los que marques aquí. Sin marcar, solo ese centro.</p>
        <CentrosFiltroBar centroPedido="" sufijo="además del de cada pedido" />
      </section>
      <div className="flex flex-wrap items-start gap-3">
        {!soloClientes && (
        <Select value={vista} onChange={(e) => { setVista(e.target.value as TipoDestinatario); setGenerado(null); setAbierto(null); setBuscar(''); }} className="w-auto" aria-label="Para quién es la oferta">
          <option value="ejecutivo">Para ejecutivos</option>
          <option value="cliente">Para clientes</option>
        </Select>
        )}
        {vista === 'ejecutivo' ? (
          <EjecutivoZonaFilter opciones={a.enrich.ejecutivosZona} seleccion={zonas} onChange={setZonas} modo={modo} onModo={setModo} />
        ) : (
          <div className="w-80">
            <Input value={buscarCliente} onChange={(e) => setBuscarCliente(e.target.value)} placeholder="Buscar cliente por nombre…" aria-label="Buscar cliente" />
            {buscarCliente.trim() && (
              <ul className="mt-1 max-h-48 overflow-y-auto rounded-md border border-border bg-bg-elevated p-1 text-xs">
                {clientes.filter((c) => matchesQuery(buscarCliente, c)).slice(0, 30).map((c) => (
                  <li key={c}>
                    <label className="flex items-center gap-2 px-1 py-0.5"><input type="checkbox" checked={clientesSel.includes(c)} onChange={() => setClientesSel(alternar(clientesSel, c))} className="size-3.5 accent-success" />{c}</label>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1 text-[11px] text-text-muted">
              {clientesSel.length ? <>{clientesSel.join(' · ')} <button type="button" className="text-accent hover:underline" onClick={() => setClientesSel([])}>Quitar</button></> : 'Sin elegir = todos los clientes con pedidos.'}
            </p>
          </div>
        )}
        {vista === 'cliente' && (
          <fieldset className="flex flex-wrap items-center gap-3 pt-2 text-xs">
            <legend className="sr-only">Qué mandar al cliente</legend>
            {SECCIONES.map((x) => (
              <label key={x.clave} className="flex items-center gap-1.5">
                <input type="checkbox" checked={secciones.includes(x.clave)} onChange={() => { setSecciones(secciones.includes(x.clave) ? secciones.filter((y) => y !== x.clave) : [...secciones, x.clave]); setGenerado(null); }} className="size-3.5 accent-success" />
                {x.titulo}
              </label>
            ))}
            {secciones.includes('mes') && !clientesSel.length && <span className="text-warning">«Ofertas del mes» necesita elegir clientes.</span>}
          </fieldset>
        )}
        <label className="flex items-center gap-1.5 pt-2 text-xs">Enviar
          <Select value={modoEnvio} onChange={(e) => setModoEnvio(e.target.value as ModoEnvio)} className="w-auto" aria-label="Qué se envía">
            <option value="materiales">Top de materiales</option>
            <option value="lotes">Top de lotes</option>
            <option value="todo">Todo</option>
          </Select>
          {modoEnvio !== 'todo' && <input type="number" min={1} max={500} value={tope} onChange={(e) => setTope(Math.max(1, Number(e.target.value) || 1))} aria-label="Cuántos" className="w-16 rounded-md border border-border bg-bg px-1.5 py-1 text-right" />}
        </label>
        <label className="flex items-center gap-1.5 pt-2 text-xs text-text-muted">
          <input type="checkbox" checked={incluirBloqueados} onChange={(e) => setIncluirBloqueados(e.target.checked)} /> Incluir pedidos bloqueados
        </label>
        <Button onClick={generar} disabled={!hayPedidos || calculando}>
          {calculando ? <><Loader2 className="size-4 animate-spin" /> Generando…</> : 'Generar ofertas'}
        </Button>
      </div>
      {tipoExcel === 'reporte' && (
      <details className="rounded-lg border border-border bg-bg-elevated">
        <summary className="cursor-pointer px-3 py-2 text-sm">
          <span className="font-medium">Qué incluye el reporte completo</span>
          <span className="ml-2 text-xs text-text-muted">
            {centrosInforme.length ? `${centrosInforme.length} centro(s)` : 'todos los centros'} · {condicionesSel.length ? `${condicionesSel.length} condición(es)` : 'todas las condiciones'}
            {Object.keys(caducidadMax).length ? ` · tope de caducidad en ${Object.keys(caducidadMax).length}` : ''}
          </span>
        </summary>
        <div className="grid gap-4 border-t border-border p-3 md:grid-cols-2">
          <fieldset>
            <legend className="text-xs font-semibold">Centros con columna de inventario</legend>
            <p className="mb-2 text-[11px] text-text-muted">No cambia qué se ofrece. Sin marcar ninguno = todos.</p>
            {CENTROS_INFORME.map((cen) => (
              <label key={cen} className="flex items-center gap-2 py-0.5 text-xs">
                <input type="checkbox" checked={centrosInforme.includes(cen)} onChange={() => setCentrosInforme(alternar(centrosInforme, cen))} className="size-3.5 accent-success" />
                {etiquetaCentro(cen, nombresCentros, true)}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend className="text-xs font-semibold">Condiciones que se mandan</legend>
            <p className="mb-2 text-[11px] text-text-muted">Sin marcar ninguna = todas. El tope deja solo lotes que vencen antes de esos meses.</p>
            <table className="text-xs">
              <thead className="text-text-faint"><tr><th className="text-left font-medium">Condición</th><th className="pl-4 text-right font-medium">Tope (meses)</th></tr></thead>
              <tbody>
                {opcionesCondicion.map((con) => (
                  <tr key={con}>
                    <td className="py-0.5">
                      <label className="flex items-center gap-2"><input type="checkbox" checked={condicionesSel.includes(con)} onChange={() => setCondicionesSel(alternar(condicionesSel, con))} className="size-3.5 accent-success" />{con}</label>
                    </td>
                    <td className="pl-4 text-right">
                      <input type="number" min={1} inputMode="numeric" value={caducidadMax[con] ?? ''} onChange={(e) => ponerTope(con, e.target.value)} placeholder="sin tope" aria-label={`Meses máximos de caducidad para ${con}`} className="w-20 rounded-md border border-border bg-bg px-1.5 py-0.5 text-right text-text" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </fieldset>
          {(centrosInforme.length > 0 || condicionesSel.length > 0 || Object.keys(caducidadMax).length > 0) && (
            <button type="button" className="justify-self-start text-xs text-accent hover:underline" onClick={() => { setCentrosInforme([]); setCondicionesSel([]); setCaducidadMax({}); }}>Restablecer: incluir todo</button>
          )}
        </div>
      </details>
      )}

      {!hayPedidos ? (
        <EmptyState title="Sin pedidos cargados" description="Sincroniza Seg. de pedidos (y los libros de inventario) para poder generar ofertas." />
      ) : !generado ? (
        <p className="text-sm text-text-muted">Elige para quién y los centros que se tomarán en cuenta; después pulsa «Generar ofertas». Ahí podrás descargar, registrar o enviar.</p>
      ) : grupos.length === 0 ? (
        <EmptyState title="No hay material ofertable para esos pedidos" description="Prueba con otros centros, ejecutivos o clientes." />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
            <Input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Filtrar por cliente o ejecutivo…" className="max-w-xs" />
            <span className="text-xs text-text-muted">
              {filasVista.length} {vista === 'cliente' ? 'cliente(s)' : 'ejecutivo(s)'} · {formatNumber(filasVista.reduce((t, g) => t + g.lineas.length, 0))} líneas · {generado.en}
              {generado.centros.length ? ` · centro del pedido + ${generado.centros.join(', ')}` : ' · solo el centro del pedido'}
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" disabled={registrando || !filasVista.length} onClick={() => void registrar(filasVista.flatMap((g) => g.lineas))} title="Guarda lo que ves como Ofertado, sin enviarlo (lo ya registrado se omite)">
                <ClipboardCheck className="size-4" /> Registrar sin enviar
              </Button>
              {!soloClientes && <Select value={tipoExcel} onChange={(e) => setTipoExcel(e.target.value as 'oferta' | 'reporte')} className="w-auto" aria-label="Tipo de Excel">
                <option value="oferta">Excel de oferta (pedido y lote)</option>
                <option value="reporte">Reporte completo (con consumo e inventario)</option>
              </Select>}
              <Button size="sm" disabled={armandoTodos || !filasVista.length} onClick={() => descargar(filasVista)}>
                {armandoTodos ? <><Loader2 className="size-4 animate-spin" /> Armando {progresoTodos}…</> : <><Download className="size-4" /> Descargar {filasVista.length}</>}
              </Button>
            </div>
          </div>
          <Table wrapperClassName="rounded-lg border border-border">
            <TableHeader>
              <TableRow>
                <TableHead></TableHead><TableHead>{vista === 'cliente' ? 'Cliente' : 'Ejecutivo'}</TableHead><TableHead>Zona</TableHead>
                <TableHead className="text-right">Pedidos</TableHead><TableHead className="text-right">Clientes</TableHead><TableHead className="text-right">Líneas</TableHead><TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filasVista.map((g) => {
                const k = `${g.ejecutivo}|${g.zona}`;
                const isOpen = abierto === k;
                return (
                  <Fragment key={k}>
                    <TableRow className="cursor-pointer" onClick={() => setAbierto(isOpen ? null : k)}>
                      <TableCell><ChevronDown className={`size-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} /></TableCell>
                      <TableCell className="font-medium">{g.ejecutivo}</TableCell>
                      <TableCell className="tabular-nums">{g.zona || '—'}</TableCell>
                      <TableCell className="text-right tabular-nums">{g.pedidos}</TableCell>
                      <TableCell className="text-right tabular-nums">{g.clientes}</TableCell>
                      <TableCell className="text-right tabular-nums">{g.lineas.length}</TableCell>
                      <TableCell className="text-right">
                        <span className="inline-flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <Button size="sm" variant="outline" disabled={armandoTodos} onClick={() => descargar([g])}><Download className="size-4" /> Excel</Button>
                          <Button size="sm" disabled={registrando} onClick={() => void enviar(g)} title="Registra la oferta y crea la liga para mandarla por WhatsApp o correo"><Send className="size-4" /> Enviar</Button>
                        </span>
                      </TableCell>
                    </TableRow>
                    {isOpen && (
                      <TableRow>
                        <TableCell colSpan={7} className="bg-bg-inset/40 p-0">
                          {vista === 'cliente' ? <VistaCliente lineas={g.lineas as LineaCliente[]} onQuitar={(l) => setQuitadas((s) => new Set(s).add(llaveLinea(l)))} /> : <VistaPrevia g={g} alerta={alerta} />}
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </>
      )}
      {enviarA && <NuevoEnvioDialog inicial={enviarA} preparadas={preparadas} onClose={() => setEnviarA(null)} onCreado={() => setEnviarA(null)} />}
    </div>
  );
}

const alternar = (lista: string[], v: string) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

/** La oferta registrada lleva el desglose por centro cuando el renglón junta varios. */
const aOferta = (l: LineaOferta, por: string, ahora: string) => {
  const o = ofertaDeLinea(l, por, ahora);
  return (l.origenes?.length ?? 0) > 1 ? { ...o, comentario: `Centros de origen: ${textoOrigenes(l.origenes!)}` } : o;
};

const llaveLinea = (l: LineaOferta) => `${l.destinatario}|${l.pedido}|${l.materialOfertado}|${l.lote}|${l.centroOrigen}|${l.almacenOrigen}`;

/** Lo que va a leer el cliente, para revisar y quitar antes de enviar: bloques por condición → material (una fila, colapsable) → lotes. */
function VistaCliente({ lineas, onQuitar }: { lineas: LineaCliente[]; onQuitar: (l: LineaCliente) => void }) {
  return (
    <div className="space-y-4 p-3 text-sm">
      {ORDEN_ETIQUETAS.map((cond) => {
        const ls = lineas.filter((l) => l.cond === cond);
        if (!ls.length) return null;
        const materiales = agrupar(ls, (l) => `${l.destinatario}|${l.materialOfertado}`);
        return (
          <section key={cond}>
            <h4 className="font-semibold">{ls[0]!.grupoNombre} <span className="font-normal text-text-muted">· {materiales.length} material(es)</span></h4>
            <ul className="mt-1 divide-y divide-border/60">
              {materiales.map((lotes) => {
                const m = lotes[0]!;
                return (
                  <li key={llaveLinea(m)}>
                    <details className="group py-1.5">
                      <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-2">
                        <span className="font-mono font-semibold">{m.materialOfertado}</span>
                        <span className="min-w-0 flex-1">{m.descripcionOfertada}</span>
                        <span className="tabular-nums text-text-muted">{formatNumber(lotes.reduce((t, l) => t + l.disponible, 0))} pz · {lotes.length} lote(s)</span>
                        {m.apoyo && <span className="rounded bg-warning/15 px-1.5 text-warning">Apoyo</span>}
                      </summary>
                      <ul className="ml-4 mt-1">
                        {lotes.map((l) => (
                          <li key={llaveLinea(l)} className="flex flex-wrap items-center gap-x-3 py-0.5">
                            {l.etiqueta !== l.grupoNombre && <span className="rounded bg-bg-inset px-1.5">{l.etiqueta}</span>}
                            {l.promo && <span className="rounded bg-success/15 px-1.5 text-success">{l.promo}</span>}
                            <span className="min-w-0 flex-1">{l.lote ? `Lote ${l.lote}` : 'Existencia'} · {l.caducidad ? `cad. ${l.caducidad.slice(0, 10)}` : 'sin fecha de caducidad'}
                              {l.origenes.length > 1 && <span className="block text-xs text-text-faint">Centros: {textoOrigenes(l.origenes)}</span>}
                            </span>
                            <span className="tabular-nums">{formatNumber(l.disponible)} pz{l.meses ? ` · ${formatNumber(l.meses)} meses` : ''}</span>
                            <span className="font-mono">{l.precioAnterior > 0 && <s className="mr-1 text-text-faint">{formatCurrency(l.precioAnterior)}</s>}{l.precio ? formatCurrency(l.precio) : l.precioNormal ? 'Precio normal' : 'sin precio'}</span>
                            <button type="button" className="text-text-faint hover:text-danger" onClick={() => onQuitar(l)}>Quitar</button>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function VistaPrevia({ g, alerta }: { g: GrupoEjecutivo; alerta: (l: LineaOferta) => string }) {
  const ls = g.lineas.slice(0, VISTA_PREVIA);
  return (
    <div className="p-3">
      <Table wrapperClassName="max-h-96 rounded-md border border-border bg-bg">
        <TableHeader>
          <TableRow>
            <TableHead>Pedido / Cliente</TableHead><TableHead>Solicitado</TableHead><TableHead>Ofertado</TableHead><TableHead>Condición</TableHead>
            <TableHead>Origen · Lote</TableHead><TableHead className="text-right">Disp.</TableHead><TableHead className="text-right">Precio</TableHead><TableHead>Alerta</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ls.map((l, i) => {
            const al = alerta(l);
            return (
              <TableRow key={`${l.pedido}|${l.materialOfertado}|${l.lote}|${l.centroOrigen}|${i}`} className="text-xs">
                <TableCell><span className="font-medium tabular-nums">{l.pedido}</span><div className="max-w-52 truncate text-text-muted" title={l.razonSocial}>{l.destinatario} · {l.razonSocial}</div></TableCell>
                <TableCell><span className="tabular-nums">{l.materialSolicitado}</span><div className="max-w-44 truncate text-text-faint" title={l.descripcionSolicitada}>{l.descripcionSolicitada}</div></TableCell>
                <TableCell><span className="tabular-nums">{l.materialOfertado}</span> {l.relacion === 'Sustituto' && <span className="rounded border border-border px-1 text-[11px]">sustituto</span>}<div className="max-w-44 truncate text-text-faint" title={l.descripcionOfertada}>{l.descripcionOfertada}</div></TableCell>
                <TableCell>{l.condicion || '—'}</TableCell>
                <TableCell className="tabular-nums">{(l.origenes?.length ?? 0) > 1 ? textoOrigenes(l.origenes!) : l.centroOrigen ? `${l.centroOrigen}/${l.almacenOrigen}` : l.almacenOrigen}{l.lote && <div className="text-text-faint">{l.lote}{l.caducidad ? ` · ${l.caducidad}` : ''}</div>}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(l.disponible)}</TableCell>
                <TableCell className="text-right tabular-nums" title={l.precio > 0 ? undefined : 'Sin precio autorizado para esta condición'}>{l.precio > 0 ? formatCurrency(l.precio) : '-'}</TableCell>
                <TableCell className="max-w-56 text-warning">{al}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {g.lineas.length > VISTA_PREVIA && <p className="mt-1 text-[11px] text-text-faint">Vista previa de {VISTA_PREVIA} de {g.lineas.length} líneas; el Excel trae todas.</p>}
    </div>
  );
}
