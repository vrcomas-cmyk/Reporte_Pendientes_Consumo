import { useEffect, useState, type ReactNode } from 'react';
import { Eye, Moon, Sun, Palette,CheckCircle2, AlertCircle, Search, RefreshCcw, Menu, UserRound, LogOut, Link2 } from 'lucide-react';
import { usePermissionsStore } from '@/store/permissionsStore';
import { cerrarSesion } from '@/services/sesionService';
import { syncPedidos } from '@/services/pedidosService';
import { syncFacturacion } from '@/services/facturacionLibrosService';
import { syncCatalogFromAppScript } from '@/services/catalogService';
import { usePreciosStore } from '@/store/preciosStore';
import { toast } from '@/store/toastStore';
import { exportarVista, prefijoDeRuta, PARAM_VISTA, LARGO_MAX_ENLACE } from '@/lib/vistaUrl';
import { SOLO_LIBROS } from '@/lib/modoLibros';
import { useUiStore } from '@/store/uiStore';
import { useDataStore } from '@/store/dataStore';
import { useReportSheetsSyncStore } from '@/store/reportSheetsSyncStore';
import { usePedidosStore } from '@/store/pedidosStore';
import { useFacturacionStore } from '@/store/facturacionStore';
import { useCommandPaletteStore } from '@/store/commandPaletteStore';
import { Button } from '@/components/ui/button';
import { useAnalytics } from '@/modules/analytics/AnalyticsContext';
import { Select } from '@/components/ui/select';
import { listAllowedUsers, listRoles, type AllowedUserRow } from '@/services/permissionsService';
import { cn, formatDateTime } from '@/lib/utils';
import { isMac } from '@/hooks/useKeybindings';
import { NAV, NAV_GROUPS, ADMIN_NAV_ITEM } from '@/components/layout/Sidebar';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import type { AnalysisResult, CatalogSnapshot, ProcessingProgress } from '@/core/types';

// A few routes read better with fuller copy than the Sidebar's short nav
// label ("Panel" -> "Panel general"). Anything NOT listed here falls back to
// NAV's label (single source of truth) instead of silently going blank — that
// fallback gap is exactly how Sugerencias/Consumo/Inventario/Análisis/
// Comodato/Solicitudes/Admin used to all show the bare "DEGASA" wordmark.
const TITLE_OVERRIDES: Record<string, string> = {
  '/oportunidades/clientes': 'Oportunidades — clientes',
  '/oportunidades/ofertas-cliente': 'Oportunidades — ofertas por cliente',
};

// Prefijo — /oportunidades/material/:material no está en NAV (es un
// deep-link, no una entrada de menú), así que titleFor necesita un match por
// prefijo para no caer al wordmark "DEGASA".
const TITLE_PREFIX_OVERRIDES: [string, string][] = [
  ['/oportunidades/material', 'Material 360'],
];

function titleFor(path: string): string {
  if (TITLE_OVERRIDES[path]) return TITLE_OVERRIDES[path];
  if (path === ADMIN_NAV_ITEM.to) return ADMIN_NAV_ITEM.label;
  const prefixMatch = TITLE_PREFIX_OVERRIDES.find(([prefix]) => path.startsWith(prefix));
  if (prefixMatch) return prefixMatch[1];
  return NAV.find((n) => n.to === path)?.label ?? 'DEGASA';
}

/** Grupo del menú al que pertenece la ruta (para la miga de pan); '' si no está en el menú. */
function groupFor(path: string): string {
  const base = '/' + (path.split('/')[1] ?? '');
  return NAV_GROUPS.find((g) => g.items.some((i) => i.to === path || i.to === base))?.label ?? '';
}

export function Topbar({ path, onOpenMobileNav }: { path: string; onOpenMobileNav: () => void }) {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const skin = useUiStore((s) => s.skin);
  const toggleSkin = useUiStore((s) => s.toggleSkin);
  const catalog = useDataStore((s) => s.catalog);
  const catalogError = useDataStore((s) => s.catalogError);
  const activeAnalysis = useDataStore((s) => s.activeAnalysis);
  const sheetsSyncing = useReportSheetsSyncStore((s) => s.syncing);
  const sheetsProgress = useReportSheetsSyncStore((s) => s.progress);
  const sheetsError = useReportSheetsSyncStore((s) => s.error);
  const librosSyncing = usePedidosStore((s) => s.syncing);
  const librosProgress = usePedidosStore((s) => s.progress);
  const librosError = usePedidosStore((s) => s.error);
  const librosFuentes = usePedidosStore((s) => s.fuentes);
  const facSyncing = useFacturacionStore((s) => s.syncing);
  const facProgress = useFacturacionStore((s) => s.progress);
  const facError = useFacturacionStore((s) => s.error);
  const facLeidoEn = useFacturacionStore((s) => s.leidoEn);
  // Una revisión sin cambios no mueve `leidoEn`: para saber si está al día cuenta también la última revisión.
  const librosRevision = usePedidosStore((s) => s.ultimaRevision);
  const facRevision = useFacturacionStore((s) => s.ultimaRevision);
  const openPalette = useCommandPaletteStore((s) => s.openPalette);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-bg-elevated/80 px-3 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Abrir menú"
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-bg-inset hover:text-text md:hidden"
        >
          <Menu className="size-5" />
        </button>
        <p className="truncate text-sm text-text-muted" aria-label="Ubicación">
          {groupFor(path) && <>{groupFor(path)} <span aria-hidden="true">›</span> </>}
          <span className="font-display font-semibold text-text">{titleFor(path)}</span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={openPalette}
          aria-label="Abrir paleta de comandos"
          title="Buscar páginas y acciones (Cmd/Ctrl + K)"
          className="hidden items-center gap-2 rounded-md border border-border bg-bg px-2 py-1 text-xs text-text-muted transition-colors hover:bg-bg-inset hover:text-text sm:inline-flex"
        >
          <Search className="size-3.5" aria-hidden />
          <span>Buscar…</span>
          <kbd className="rounded border border-border bg-bg-inset px-1 py-0.5 text-[11px] text-text-faint">
            {isMac ? '⌘' : 'Ctrl'}K
          </kbd>
        </button>
        {/* Report-sync status — deliberately global chrome (rendered by AppShell
            for every route), not gated by ModuleGuard: a role restricted to a
            single module (e.g. only Consumo) has no access to /carga and would
            otherwise have zero visibility into whether the daily report is
            still loading, done, or failed. Collapsed into ONE indicator
            (instead of two always-expanded badges) so it doesn't compete with
            the page title on every screen — detail lives in the popover. */}
        <SyncStatus
          sheetsSyncing={sheetsSyncing}
          sheetsProgress={sheetsProgress}
          sheetsError={sheetsError}
          activeAnalysis={activeAnalysis}
          catalog={catalog}
          catalogError={catalogError}
          librosSyncing={librosSyncing}
          librosProgress={librosProgress}
          librosError={librosError}
          librosActualizadoEn={Object.values(librosFuentes).map((f) => f.leidoEn).sort().pop() ?? null}
          facSyncing={facSyncing}
          facProgress={facProgress}
          facError={facError}
          facActualizadoEn={facLeidoEn}
          librosRevision={librosRevision}
          facRevision={facRevision}
        />
        <CopiarEnlace path={path} />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleSkin}
          aria-label="Cambiar estilo visual"
          title={skin === 'apple' ? 'Estilo Apple — clic para volver al clásico' : 'Estilo clásico — clic para probar Apple'}
          className={skin === 'apple' ? 'text-accent' : undefined}
        >
          <Palette className="size-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Cambiar tema">
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
        <MenuUsuario />
      </div>
    </header>
  );
}

/** Quién está dentro y cómo cambiar de usuario (útil para probar roles): cierra la sesión, limpia los datos del navegador y vuelve a pedir la cuenta de Google. */
function MenuUsuario() {
  const email = usePermissionsStore((s) => s.perms.datos.email);
  const rol = usePermissionsStore((s) => s.perms.roleName);
  const isAdmin = usePermissionsStore((s) => s.perms.isAdmin);
  // Solo el administrador REAL puede probar otras vistas (también mientras ya está viendo una).
  const adminReal = usePermissionsStore((s) => (s.real ?? s.perms).isAdmin);
  const [saliendo, setSaliendo] = useState(false);
  if (!email && !adminReal) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Usuario ${email}`} title={email}><UserRound className="size-4" /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3">
        <p className="truncate text-sm font-medium" title={email}>{email}</p>
        <p className="mb-3 text-xs text-text-muted">{rol ? `Rol: ${rol}` : 'Sin rol asignado'}{isAdmin ? ' · administrador' : ''}</p>
        <Button variant="outline" size="sm" className="w-full" disabled={saliendo} onClick={() => { setSaliendo(true); void cerrarSesion(); }}>
          <LogOut className="size-4" /> {saliendo ? 'Cerrando…' : 'Cerrar sesión / cambiar de usuario'}
        </Button>
        {adminReal && <VerComo />}
        <p className="mt-2 text-[11px] text-text-faint">También borra los datos guardados en este navegador, para que el siguiente usuario cargue los suyos.</p>
      </PopoverContent>
    </Popover>
  );
}

/** «Ver la app como…»: el administrador elige a otro usuario y la interfaz se arma con SUS permisos (módulos, columnas, exclusiones y zona), para comprobar qué verán los demás. */
function VerComo() {
  const verComo = usePermissionsStore((s) => s.verComo);
  const verComoRol = usePermissionsStore((s) => s.verComoRol);
  const [roles, setRoles] = useState<{ id: string; name: string }[]>([]);
  const [rolElegido, setRolElegido] = useState('');
  const yo = usePermissionsStore((s) => (s.real ?? s.perms).datos.email);
  const [usuarios, setUsuarios] = useState<AllowedUserRow[]>([]);
  const [elegido, setElegido] = useState('');
  const [cargando, setCargando] = useState(false);
  useEffect(() => { void listAllowedUsers().then(setUsuarios).catch(() => undefined); void listRoles().then((r) => setRoles(r.map((x) => ({ id: x.id, name: x.name })))).catch(() => undefined); }, []);
  const entrarRol = async () => {
    setCargando(true);
    try { if (await verComoRol(rolElegido)) toast.success('Vista de prueba del rol activa', 'Sin excepciones de usuario ni zona asignada. Sal desde la barra superior.'); }
    catch { toast.error('No se pudieron leer los permisos del rol'); } finally { setCargando(false); }
  };
  const entrar = async () => {
    setCargando(true);
    try { if (await verComo(elegido)) toast.success('Vista de prueba activa', 'Estás viendo la app como ese usuario. Sal desde la barra superior.'); }
    catch { toast.error('No se pudieron leer sus permisos'); } finally { setCargando(false); }
  };
  return (
    <div className="mb-3 border-b border-border pb-3">
      <p className="mb-1 flex items-center gap-1 text-xs font-medium"><Eye className="size-3.5" /> Ver la app como…</p>
      <Select value={elegido} onChange={(e) => setElegido(e.target.value)} className="w-full" aria-label="Usuario a probar">
        <option value="">Elige un usuario</option>
        {usuarios.filter((u) => u.email.toLowerCase() !== yo.toLowerCase()).map((u) => <option key={u.email} value={u.email}>{(u.displayName || u.email)}{u.roleName ? ` · ${u.roleName}` : ''}</option>)}
      </Select>
      <Button variant="outline" size="sm" className="mt-2 w-full" disabled={!elegido || cargando} onClick={() => void entrar()}>{cargando ? 'Leyendo…' : 'Ver como este usuario'}</Button>
      <Select value={rolElegido} onChange={(e) => setRolElegido(e.target.value)} className="mt-3 w-full" aria-label="Rol a probar">
        <option value="">O elige un rol</option>
        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </Select>
      <Button variant="outline" size="sm" className="mt-2 w-full" disabled={!rolElegido || cargando} onClick={() => void entrarRol()}>Ver como este rol</Button>
    </div>
  );
}

/** Franja fija mientras se prueba otra vista: quién es, y salir. Lo que se guarde en esta vista se firma con tu cuenta. */
export function BannerVistaComo() {
  const v = usePermissionsStore((s) => s.vistaComo);
  const restringido = usePermissionsStore((s) => s.perms.datos.restringirZona);
  const zonas = usePermissionsStore((s) => s.perms.datos.zonasManual);
  const fijar = usePermissionsStore((s) => s.fijarZonasPrueba);
  const { enrich } = useAnalytics();
  const salir = usePermissionsStore((s) => s.salirVerComo);
  if (!v) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-warning/40 bg-warning/15 px-4 py-2 text-sm">
      <Eye className="size-4 shrink-0 text-warning" />
      <span>Viendo la app como <strong>{v.email}</strong> · rol {v.rol}{v.email === 'Rol de prueba' ? ' (sin excepciones de usuario ni zona)' : ''}. Lo que guardes aquí se firma con tu cuenta, y los datos siguen siendo los de administrador.</span>
      {restringido && (
        <label className="flex items-center gap-2 text-xs">Zona de prueba
          <Select value={zonas[0] ?? ''} onChange={(e) => fijar(e.target.value ? [e.target.value] : [])} aria-label="Zona de prueba">
            <option value="">Elige una zona</option>
            {enrich.ejecutivosZona.map((z) => <option key={z.zona} value={z.zona}>{z.zona} · {z.nombre}</option>)}
          </Select>
        </label>
      )}
      <Button size="sm" variant="outline" className="ml-auto" onClick={salir}>Volver a mi vista</Button>
    </div>
  );
}

/** Horas sin revisar a partir de las cuales los libros o la facturación se marcan como desfasados. */
const HORAS_DESFASE = 24;

function desfasado(leidoEn: string | null, revision: number | null): boolean {
  const ultima = Math.max(leidoEn ? Date.parse(leidoEn) : 0, revision ?? 0);
  return ultima > 0 && Date.now() - ultima > HORAS_DESFASE * 3_600_000;
}

/** Copia la dirección de la página con sus filtros actuales, para que otra persona vea lo mismo. */
function CopiarEnlace({ path }: { path: string }) {
  const prefijo = prefijoDeRuta(path);
  if (!prefijo) return null;
  const copiar = async () => {
    const enlace = `${window.location.origin}${window.location.pathname}?${PARAM_VISTA}=${exportarVista(prefijo)}`;
    if (enlace.length > LARGO_MAX_ENLACE) {
      toast.error('Enlace demasiado largo', 'Quita parte de los filtros (por ejemplo, códigos pegados) y vuelve a intentar.');
      return;
    }
    try {
      await navigator.clipboard.writeText(enlace);
      toast.success('Enlace copiado', 'Quien lo abra verá esta página con tus filtros actuales.');
    } catch {
      toast.error('No se pudo copiar', 'El navegador no permitió usar el portapapeles.');
    }
  };
  return (
    <Button variant="ghost" size="icon" onClick={() => void copiar()} aria-label="Copiar enlace con estos filtros" title="Copiar enlace con estos filtros">
      <Link2 className="size-4" />
    </Button>
  );
}

async function actualizar(nombre: string, tarea: () => Promise<string | null>) {
  try {
    const error = await tarea();
    if (error) toast.error(`${nombre}: no se actualizó`, error);
    else toast.success(`${nombre}: actualizado`);
  } catch (e) {
    toast.error(`${nombre}: no se actualizó`, e instanceof Error ? e.message : String(e));
  }
}

const actualizarLibros = () => actualizar('Libros', async () => { await syncPedidos({ forzar: true }); return usePedidosStore.getState().error; });
const actualizarFacturacion = () => actualizar('Facturación', async () => { await syncFacturacion({ forzar: true }); return useFacturacionStore.getState().error; });
const actualizarCatalogo = () => actualizar('Catálogo', async () => {
  const catalogo = await syncCatalogFromAppScript();
  useDataStore.getState().setCatalog(catalogo);
  useDataStore.getState().setCatalogError(null);
  return null;
});
const actualizarPrecios = () => actualizar('Precios', async () => { await usePreciosStore.getState().load(); return usePreciosStore.getState().error; });

/** Un pilar de datos dentro del indicador, con su propio botón de refresco. */
function Fuente({ nombre, ocupado, onActualizar, children }: { nombre: string; ocupado: boolean; onActualizar: () => Promise<void>; children: ReactNode }) {
  const [pidiendo, setPidiendo] = useState(false);
  const activo = ocupado || pidiendo;
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-text">{nombre}</p>
        {children}
      </div>
      <Button variant="outline" size="sm" className="h-7 shrink-0 px-2 text-[11px]" disabled={activo} onClick={() => { setPidiendo(true); void onActualizar().finally(() => setPidiendo(false)); }}>
        <RefreshCcw className={cn('size-3', activo && 'animate-spin')} /> Actualizar
      </Button>
    </div>
  );
}

const TONE_CLS = {
  danger: 'border-danger/30 bg-danger/10 text-danger',
  warning: 'border-warning/30 bg-warning/10 text-warning',
  success: 'border-success/30 bg-success/10 text-success',
} as const;

interface SyncStatusProps {
  sheetsSyncing: boolean;
  sheetsProgress: ProcessingProgress | null;
  sheetsError: string | null;
  activeAnalysis: AnalysisResult | null;
  catalog: CatalogSnapshot | null;
  catalogError: string | null;
  /** Libros de Google Sheets (Seg pedidos, Disponibilidad, Inv_Condicion). */
  librosSyncing: boolean;
  librosProgress: { mensaje: string; porcentaje: number } | null;
  librosError: string | null;
  librosActualizadoEn: string | null;
  /** Libros trimestrales de facturación (módulo Facturación). */
  facSyncing: boolean;
  facProgress: { mensaje: string; porcentaje: number } | null;
  facError: string | null;
  facActualizadoEn: string | null;
  librosRevision: number | null;
  facRevision: number | null;
}

/** Single collapsed indicator for report + catalog sync state — replaces two
 * always-expanded badges that competed with the page title on every screen.
 * Worst-of-both tone/label up front; both lines of detail (with timestamps)
 * live in the popover, opened on demand instead of always on. */
function SyncStatus({ sheetsSyncing, sheetsProgress, sheetsError, activeAnalysis, catalog, catalogError, librosSyncing, librosProgress, librosError, librosActualizadoEn, facSyncing, facProgress, facError, facActualizadoEn, librosRevision, facRevision }: SyncStatusProps) {
  const precios = usePreciosStore();
  const librosViejos = desfasado(librosActualizadoEn, librosRevision);
  const facVieja = desfasado(facActualizadoEn, facRevision);
  // Etapa "solo libros": el reporte diario no se carga, así que su ausencia no es una advertencia.
  const sinReporte = !SOLO_LIBROS && !activeAnalysis;
  const sincronizando = sheetsSyncing || librosSyncing || facSyncing;
  const tone = sheetsError || librosError || facError ? 'danger' : sincronizando || catalogError || precios.error || librosViejos || facVieja || sinReporte || !catalog ? 'warning' : 'success';
  const summary = sheetsSyncing
    ? (sheetsProgress?.message ?? 'Sincronizando…')
    : librosSyncing
      ? (librosProgress?.mensaje ?? 'Sincronizando libros…')
      : facSyncing
        ? (facProgress?.mensaje ?? 'Sincronizando facturación…')
        : librosError
        ? 'Libros: error de sync'
        : facError
        ? 'Facturación: error de sync'
    : sheetsError
      ? 'Reporte: error de sync'
      : catalogError && catalog
        ? 'Catálogo sin actualizar'
        : sinReporte && !catalog
        ? 'Sin datos cargados'
        : sinReporte
          ? 'Reporte no cargado'
          : !catalog
            ? 'Catálogo no cargado'
            : precios.error
              ? 'Precios sin actualizar'
              : librosViejos
                ? 'Libros desfasados'
                : facVieja
                  ? 'Facturación desfasada'
                  : 'Todo sincronizado';

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
            TONE_CLS[tone],
          )}
        >
          {sincronizando ? (
            <RefreshCcw className="size-3 shrink-0 animate-spin" />
          ) : tone === 'success' ? (
            <CheckCircle2 className="size-3 shrink-0" />
          ) : (
            <AlertCircle className="size-3 shrink-0" />
          )}
          <span className="hidden sm:inline">{summary}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3 text-xs">
        <div className="flex flex-col gap-2.5">
          {!SOLO_LIBROS && <div>
            <p className="font-medium text-text">Reporte diario</p>
            {sheetsSyncing ? (
              <p className="text-text-muted">{sheetsProgress?.message ?? 'Sincronizando…'}{sheetsProgress ? ` · ${sheetsProgress.percent}%` : ''}</p>
            ) : sheetsError ? (
              <p className="text-danger">{sheetsError}</p>
            ) : activeAnalysis ? (
              <p className="text-text-muted">Actualizado · {formatDateTime(activeAnalysis.processedAt)}</p>
            ) : (
              <p className="text-text-muted">Aún no cargado</p>
            )}
          </div>}
          <Fuente nombre="Libros de Google Sheets" ocupado={librosSyncing} onActualizar={actualizarLibros}>
            {librosSyncing ? (
              <p className="text-text-muted">{librosProgress?.mensaje ?? 'Sincronizando…'}{librosProgress ? ` · ${librosProgress.porcentaje}%` : ''}</p>
            ) : librosError ? (
              <p className="text-danger">{librosError}</p>
            ) : librosActualizadoEn ? (
              <p className="text-text-muted">Sincronizado · {formatDateTime(librosActualizadoEn)}</p>
            ) : (
              <p className="text-text-muted">Aún no cargado</p>
            )}
            {librosViejos && !librosSyncing && <p className="text-warning">Desfasado: más de {HORAS_DESFASE} h sin revisar.</p>}
          </Fuente>
          <Fuente nombre="Facturación (libros de Drive)" ocupado={facSyncing} onActualizar={actualizarFacturacion}>
            {facSyncing ? (
              <p className="text-text-muted">{facProgress?.mensaje ?? 'Sincronizando…'}{facProgress ? ` · ${facProgress.porcentaje}%` : ''}</p>
            ) : facError ? (
              <p className="text-danger">{facError}</p>
            ) : facActualizadoEn ? (
              <p className="text-text-muted">Sincronizado · {formatDateTime(facActualizadoEn)}</p>
            ) : (
              <p className="text-text-muted">Aún no cargado</p>
            )}
            {facVieja && !facSyncing && <p className="text-warning">Desfasado: más de {HORAS_DESFASE} h sin revisar.</p>}
          </Fuente>
          <Fuente nombre="Catálogo" ocupado={false} onActualizar={actualizarCatalogo}>
            <p className="text-text-muted">
              {catalog ? <>Sincronizado · {formatDateTime(catalog.loadedAt)}</> : 'Aún no cargado'}
            </p>
            {catalogError && (
              <p className="mt-0.5 text-warning">
                No se pudo actualizar: {catalogError} Se usa el último catálogo guardado; se reintenta solo.
              </p>
            )}
          </Fuente>
          <Fuente nombre="Precios autorizados" ocupado={precios.cargando} onActualizar={actualizarPrecios}>
            <p className="text-text-muted">{precios.cargadoEn ? <>Cargado · {formatDateTime(precios.cargadoEn)}</> : 'Aún no cargado'}</p>
            {precios.error && <p className="mt-0.5 text-warning">No se pudo actualizar: {precios.error}</p>}
          </Fuente>
        </div>
      </PopoverContent>
    </Popover>
  );
}
