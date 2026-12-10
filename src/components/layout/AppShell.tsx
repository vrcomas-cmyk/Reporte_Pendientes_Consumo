import { useEffect, useState } from 'react';
import { INTERVALO_CATALOGO_MS } from '@/lib/frenosSync';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { importarVista, prefijoDeRuta, PARAM_VISTA } from '@/lib/vistaUrl';
import { motion } from 'framer-motion';
import { Sidebar } from './Sidebar';
import { Topbar, BannerVistaComo } from './Topbar';
import { ErrorBoundary } from './ErrorBoundary';
import { GlobalKeybindings } from '@/components/navigation/GlobalKeybindings';
import { CalculatorWidget } from '@/components/widgets/CalculatorWidget';
import { InventarioWidget } from '@/components/widgets/InventarioWidget';
import { useUiStore } from '@/store/uiStore';
import { useDataStore } from '@/store/dataStore';
import { getCachedCatalog, checkForCatalogUpdate } from '@/services/catalogService';
import { usePreciosStore } from '@/store/preciosStore';
import { restaurarPedidos } from '@/services/pedidosService';
import { restaurarFacturacion } from '@/services/facturacionLibrosService';
import { getLatestAnalysis } from '@/services/reportService';
import { reportRepository } from '@/repositories';
import { logWarn, logError } from '@/lib/logError';
import { toast } from '@/store/toastStore';
import { SOLO_LIBROS } from '@/lib/modoLibros';

export function AppShell() {
  const location = useLocation();
  const setLastViewPath = useUiStore((s) => s.setLastViewPath);
  const setCatalog = useDataStore((s) => s.setCatalog);
  const setSettings = useDataStore((s) => s.setSettings);
  const setActiveAnalysis = useDataStore((s) => s.setActiveAnalysis);
  const setBootstrapped = useDataStore((s) => s.setBootstrapped);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const navigate = useNavigate();
  // Enlace con filtros (`?vista=`): se aplica en el primer render, antes de que la página lea sus filtros guardados.
  const [vistaCompartida] = useState(() => {
    const valor = new URLSearchParams(window.location.search).get(PARAM_VISTA);
    if (!valor) return null;
    const prefijo = prefijoDeRuta(location.pathname);
    return prefijo !== null && importarVista(prefijo, valor);
  });
  useEffect(() => {
    if (vistaCompartida === null) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has(PARAM_VISTA)) return;
    params.delete(PARAM_VISTA);
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
    if (vistaCompartida) toast.info('Vista compartida aplicada', 'Los filtros de esta página se reemplazaron por los del enlace.');
    else toast.error('El enlace no es válido', 'No se cambiaron tus filtros.');
    // Solo al abrir la app.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remember the last "real" view so returning from Carga bounces back to
  // where the user was, instead of always landing on el Dashboard.
  useEffect(() => {
    if (location.pathname === '/carga') return;
    setLastViewPath(location.pathname);
  }, [location.pathname, setLastViewPath]);

  // Close the mobile drawer on every navigation — otherwise it'd stay open
  // over the newly-loaded page.
  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  // Single sequential bootstrap: restore catalog + last analysis + settings
  // from the browser BEFORE anything else runs, so any page mounted on boot
  // sees real data immediately (not just the Dashboard, which used to be the
  // only place that restored `activeAnalysis`). The report-sheets auto-check
  // below only starts once this settles, so it always diffs against the real
  // restored analysis instead of `null` — previously that race could wipe
  // `inventarioCondicion`/`lotesCortaCaducidad` on a cold boot.
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const [cached, analysis, cfg] = await Promise.all([
        getCachedCatalog().catch((e) => {
          logError('catalog-get-failed', e instanceof Error ? e.message : String(e));
          return null;
        }),
        // Etapa "solo libros": el reporte diario anterior ni se restaura (todo sale de los libros nuevos).
        SOLO_LIBROS ? Promise.resolve(null) : getLatestAnalysis().catch((e) => {
          logWarn('analysis-restore-failed', e instanceof Error ? e.message : String(e));
          return null;
        }),
        reportRepository.getSettings().catch((e) => {
          logWarn('settings-load-failed', e instanceof Error ? e.message : String(e));
          return null;
        }),
        // Seg. de pedidos: solo restaura la caché local (no pide red; el sync lo dispara el módulo).
        restaurarPedidos(),
      ]);
      if (cancelled) return;

      setCatalog(cached);
      if (analysis) setActiveAnalysis(analysis);
      if (cfg) setSettings(cfg);
      setBootstrapped(true);
      // Facturación (libros de Drive): solo restaura la caché local, DESPUÉS de pintar la app (no frena el arranque); el sync lo dispara el módulo o Carga.
      void restaurarFacturacion();
      // Precios autorizados (módulo Precios): sustituyen al "Precio oferta" de la hoja; sin tablas en Supabase queda vacío.
      void usePreciosStore.getState().load();

      startCatalogWatch();
    }

    // Catálogo maestro: se revisa al abrir, al volver a la pestaña y cada 10 min
    // mientras esté visible. Antes solo se descargaba si NO había cache, así que
    // los cambios del Sheet no llegaban nunca sin el botón manual. La revisión
    // es barata (`?meta=1` → modifiedTime) y solo descarga si algo cambió; ver
    // `checkForCatalogUpdate`. Si falla, se conserva el catálogo cacheado y el
    // error queda visible en el Topbar (`catalogError`).
    function startCatalogWatch() {
      const check = () => {
        const st = useDataStore.getState();
        const hadCatalog = !!st.catalog;
        // Solo el primer arranque sin cache muestra "Sincronizando…"; las
        // revisiones en segundo plano son silenciosas.
        if (!hadCatalog) st.setCatalogLoading(true);
        checkForCatalogUpdate({ cachedLoadedAt: st.catalog?.loadedAt })
          .then(({ changed, catalog }) => {
            if (cancelled) return;
            st.setCatalogError(null);
            if (changed && catalog) {
              st.setCatalog(catalog);
              if (hadCatalog) toast.info('Catálogo actualizado', 'Se sincronizó automáticamente desde Google Sheets.');
            }
          })
          .catch((e) => {
            const msg = e instanceof Error ? e.message : String(e);
            logError('catalog-sync-failed', msg);
            if (!cancelled) st.setCatalogError(msg);
          })
          .finally(() => {
            if (!hadCatalog) st.setCatalogLoading(false);
          });
      };

      const first = window.setTimeout(check, 0);
      const interval = window.setInterval(() => {
        if (document.visibilityState === 'visible') check();
      }, INTERVALO_CATALOGO_MS);
      const onVisible = () => {
        if (document.visibilityState === 'visible') check();
      };
      document.addEventListener('visibilitychange', onVisible);
      cleanupCatalog = () => {
        window.clearTimeout(first);
        window.clearInterval(interval);
        document.removeEventListener('visibilitychange', onVisible);
      };
    }

    let cleanupCatalog: (() => void) | undefined;
    void bootstrap();

    return () => {
      cancelled = true;
      cleanupCatalog?.();
    };
  }, [setCatalog, setSettings, setActiveAnalysis, setBootstrapped]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-bg text-text">
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <BannerVistaComo />
        <Topbar path={location.pathname} onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="min-h-0 flex-1 overflow-auto">
          {/* Navegar por el menú es lo más frecuente de la app: sin animación de salida ni espera (antes `mode="wait"` retrasaba cada cambio de página); solo una entrada breve. */}
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: [0.23, 1, 0.32, 1] }}
            className="h-full"
          >
            <ErrorBoundary resetKey={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </motion.div>
        </main>
      </div>
      <GlobalKeybindings />
      <CalculatorWidget />
      <InventarioWidget />
    </div>
  );
}
