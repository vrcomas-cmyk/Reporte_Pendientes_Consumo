import { useMemo } from 'react';
import { MultiSelect } from '@/components/ui/multi-select';
import { useGruposExcluidos } from '@/hooks/useGruposPorDefecto';
import { etiquetaGrupos } from '@/lib/gruposCliente';

/** Filtro de Grupo de cliente ÚNICO para todos los módulos: mismo control, misma etiqueta y mismo valor predefinido
 * («todos menos» los grupos que Administración → Filtros excluye, p. ej. GOBIERNO). Cada módulo guarda su selección;
 * el estado y el valor por defecto los da `useGruposPorDefecto` (o el filtro por columna `grupocli` en las tablas maestras). */
export function GrupoClienteFilter({ opciones, seleccion, onChange }: {
  opciones: string[];
  seleccion: string[];
  onChange: (v: string[]) => void;
}) {
  const excluidos = useGruposExcluidos();
  const resumen = useMemo(() => etiquetaGrupos(seleccion, opciones, excluidos), [seleccion, opciones, excluidos]);
  return <MultiSelect label="Grupo cliente" allLabel="todos" options={opciones} selected={seleccion} onChange={onChange} summary={resumen} />;
}
