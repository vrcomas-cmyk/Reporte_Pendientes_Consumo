import { TriangleAlert } from 'lucide-react';
import { usePermissionsStore } from '@/store/permissionsStore';

/** Un rol restringido por zona sin ninguna zona asignada no ve nada: se explica en vez de dejar la tabla vacía. */
export function AvisoSinZona() {
  const prueba = usePermissionsStore((s) => !!s.vistaComo);
  return (
    <div role="status" className="m-4 flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
      <p>
        {prueba
          ? 'Este rol solo muestra la zona de cada usuario y la vista de prueba no tiene una. Elige una «Zona de prueba» en la franja amarilla de arriba.'
          : 'Tu rol solo muestra tu zona y no tienes una asignada. Pide al administrador que te asigne una en Administración → Usuarios.'}
      </p>
    </div>
  );
}
