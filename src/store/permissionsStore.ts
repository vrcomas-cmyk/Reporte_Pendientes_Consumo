import { create } from 'zustand';
import { UNRESTRICTED_PERMISSIONS, type EffectivePermissions } from '@/core/permissions';
import { loadEffectivePermissions, permisosDeRol, permisosDeUsuario } from '@/services/permissionsService';
import { repararSesion } from '@/lib/sesion';
import { toast } from '@/store/toastStore';

/** `cargando`: aún no hay respuesta · `ok`: permisos leídos del servidor · `degradado`: el servidor no respondió y se usan los últimos permisos buenos ·
 * `error`: no respondió y no hay copia (no se concede ningún módulo; la pantalla lo explica y reintenta sola). */
export type EstadoPermisos = 'cargando' | 'ok' | 'degradado' | 'error';

/** Cada cuánto se reintenta en segundo plano mientras no se hayan podido leer del servidor. */
const REINTENTO_MS = 20_000;

interface PermissionsState {
  /** Starts unrestricted (same behavior as before this feature existed) —
   * only narrows once `load()` resolves with a real, non-admin role. */
  perms: EffectivePermissions;
  loaded: boolean;
  estado: EstadoPermisos;
  /** Permisos reales de quien inició sesión mientras se «ve como» otro usuario (null = no se está probando). */
  real: EffectivePermissions | null;
  vistaComo: { email: string; rol: string } | null;
  /** Solo el administrador real: muestra la app con los permisos de otro usuario. No cambia lo que el servidor entrega ni quién firma las acciones. */
  verComo: (email: string) => Promise<boolean>;
  /** Igual, pero con los permisos de un rol (sin excepciones de usuario ni zona), para probarlo antes de asignarlo. */
  verComoRol: (roleId: string) => Promise<boolean>;
  /** Zona(s) de prueba para una vista de rol restringido por zona (se guardan como zonas manuales de la vista). */
  fijarZonasPrueba: (zonas: string[]) => void;
  salirVerComo: () => void;
  load: (email: string) => Promise<void>;
  /** Reintento manual (botón de la pantalla de error). */
  reintentar: () => Promise<void>;
  reset: () => void;
}

let correo: string | null = null;
let temporizador: ReturnType<typeof setTimeout> | null = null;
let enVuelo: Promise<void> | null = null;
let avisoDegradadoMostrado = false;

function detenerReintento() {
  if (temporizador) { clearTimeout(temporizador); temporizador = null; }
}

export const usePermissionsStore = create<PermissionsState>((set, get) => ({
  perms: UNRESTRICTED_PERMISSIONS,
  loaded: false,
  estado: 'cargando',
  real: null,
  vistaComo: null,
  verComo: async (email) => {
    const real = get().real ?? get().perms;
    if (!real.isAdmin) return false;
    const p = await permisosDeUsuario(email);
    set({ real, perms: p, vistaComo: { email, rol: p.roleName ?? 'sin rol' } });
    return true;
  },
  verComoRol: async (roleId) => {
    const real = get().real ?? get().perms;
    if (!real.isAdmin) return false;
    const p = await permisosDeRol(roleId);
    set({ real, perms: p, vistaComo: { email: 'Rol de prueba', rol: p.roleName ?? 'sin nombre' } });
    return true;
  },
  fijarZonasPrueba: (zonas) => { const s = get(); if (s.vistaComo) set({ perms: { ...s.perms, datos: { ...s.perms.datos, zonasManual: zonas } } }); },
  salirVerComo: () => { const r = get().real; if (r) set({ perms: r, real: null, vistaComo: null }); },
  load: async (email) => {
    correo = email;
    // Una lectura a la vez: el reintento automático y el manual no se pisan.
    if (enVuelo) return enVuelo;
    detenerReintento();
    enVuelo = (async () => {
      let res = await loadEffectivePermissions(email);
      // El servidor rechazó el token: se intenta renovar la sesión; si el servidor confirma que ya no vale se cierra la sesión local (useAuth muestra el inicio de sesión) y si se
      // renovó se vuelve a leer una vez. Así una sesión mala no deja al usuario «verificando» hasta que borre el caché.
      if (res.origen === 'sesion') {
        const rep = await repararSesion();
        if (correo !== email) return;
        if (rep === 'cerrada') { get().reset(); return; }
        if (rep === 'ok') res = await loadEffectivePermissions(email);
      }
      const { perms, origen } = res;
      // Si mientras tanto cerró sesión (reset) o entró otro usuario, este resultado ya no aplica.
      if (correo !== email) return;
      const estado: EstadoPermisos = origen === 'servidor' || origen === 'reciente' ? 'ok' : origen === 'cache' ? 'degradado' : 'error';
      // Mientras se prueba otra vista, los permisos reales se guardan aparte y lo que se ve no cambia.
      if (get().vistaComo) set({ real: perms, loaded: true, estado });
      else set({ perms, loaded: true, estado });
      if (estado === 'ok') { avisoDegradadoMostrado = false; return; }
      if (estado === 'degradado' && !avisoDegradadoMostrado) {
        avisoDegradadoMostrado = true;
        toast.warning('Modo degradado', 'El servidor no responde: se usan tus últimos permisos guardados. Se reintentará solo.', 8000);
      }
      // Sigue sin poder leerse del servidor: reintenta en segundo plano hasta lograrlo (o hasta cerrar sesión).
      temporizador = setTimeout(() => { if (correo === email) void get().load(email); }, REINTENTO_MS);
    })().finally(() => { enVuelo = null; });
    return enVuelo;
  },
  reintentar: async () => {
    if (!correo) return;
    set({ estado: 'cargando' });
    await get().load(correo);
  },
  reset: () => {
    correo = null;
    enVuelo = null;
    avisoDegradadoMostrado = false;
    detenerReintento();
    set({ perms: UNRESTRICTED_PERMISSIONS, loaded: false, estado: 'cargando', real: null, vistaComo: null });
  },
}));
