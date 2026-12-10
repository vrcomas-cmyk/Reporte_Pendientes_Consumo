import { useMemo, useState } from 'react';
import type { ActiveFilter } from '@/modules/analytics/ui/ColumnFilterBar';
import { useGruposExcluidos } from '@/hooks/useGruposPorDefecto';
import { gruposPorDefecto } from '@/lib/gruposCliente';

/** Grupo de cliente en las tablas maestras, donde vive como filtro por columna (`grupocli`): mientras no se toque, el filtro arranca en
 * «todos menos» los grupos excluidos en Administración (igual que en el resto de los módulos) y NO se guarda. Devuelve los filtros
 * efectivos, su setter y la selección/setter del grupo para el `GrupoClienteFilter`. */
export function useGrupoClienteQuick(quickGuardado: ActiveFilter[], setQuickGuardado: (v: ActiveFilter[]) => void, opciones: string[]) {
  const excluidos = useGruposExcluidos();
  const porDefecto = useMemo(() => gruposPorDefecto(opciones, excluidos), [opciones, excluidos]);
  const [tocado, setTocado] = useState(() => /[?&]f=[^&]*grupocli/.test(window.location.search));
  const quick = useMemo<ActiveFilter[]>(
    () => (tocado || !porDefecto.length ? quickGuardado : [{ col: 'grupocli', values: porDefecto }, ...quickGuardado.filter((f) => f.col !== 'grupocli')]),
    [quickGuardado, tocado, porDefecto],
  );
  const setQuick = (v: ActiveFilter[]) => {
    if (!tocado && porDefecto.length) {
      const g = v.find((f) => f.col === 'grupocli');
      if (g && g.values.length === porDefecto.length && g.values.every((x) => porDefecto.includes(x))) { setQuickGuardado(v.filter((f) => f.col !== 'grupocli')); return; }
      setTocado(true);
    }
    setQuickGuardado(v);
  };
  const seleccion = quick.find((f) => f.col === 'grupocli')?.values ?? [];
  const setSeleccion = (v: string[]) => setQuick([...quick.filter((f) => f.col !== 'grupocli'), ...(v.length ? [{ col: 'grupocli', values: v }] : [])]);
  /** «Limpiar filtros»: vuelve al valor predefinido. */
  const reiniciar = () => { setTocado(false); setQuickGuardado([]); };
  return { quick, setQuick, seleccion: [...seleccion], setSeleccion, reiniciar };
}
