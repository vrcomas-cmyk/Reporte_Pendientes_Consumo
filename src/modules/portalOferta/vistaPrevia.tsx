import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { vistaPublica } from '../../../supabase/functions/oferta-publica/acceso';
import { PortalOferta } from './PortalOferta';
import type { NuevoEnvio } from '@/services/envioOfertasService';
import type { LineaEnvio } from '@/core/envioOfertas';

type LineaPrevia = Omit<LineaEnvio, 'id' | 'respuesta' | 'cantidadAceptada'> & Partial<Pick<LineaEnvio, 'id' | 'respuesta' | 'cantidadAceptada'>>;

/** La misma vista que entrega la función pública (misma lista blanca de campos), armada con lo que se va a enviar: sin servidor, sin marcar la liga como abierta. */
export function vistaDeLineas(nombre: string, lineas: readonly (NuevoEnvio['lineas'][number] | LineaPrevia)[], o: { verPrecio: boolean; puedeResponder: boolean; expiraEn: string }) {
  return vistaPublica(
    { nombre, expira_en: o.expiraEn, puede_responder: o.puedeResponder, ver_precio: o.verPrecio },
    lineas.map((l, i) => ({
      id: (l as LineaPrevia).id ?? `previa-${i}`, cliente: l.cliente, material: l.material, descripcion: l.descripcion, lote: l.lote, caducidad: l.caducidad,
      condicion: l.condicion, cantidad: l.cantidad, precio: l.precio, extra: l.extra, respuesta: (l as LineaPrevia).respuesta ?? null, cantidad_aceptada: (l as LineaPrevia).cantidadAceptada ?? null,
    })),
  );
}

/** Ventana con la liga tal como la verá el cliente. Lo que se marque o envíe aquí no se guarda. */
export function VistaPreviaLiga({ nombre, lineas, verPrecio, puedeResponder, expiraEn, onClose }: {
  nombre: string; lineas: readonly (NuevoEnvio['lineas'][number] | LineaPrevia)[]; verPrecio: boolean; puedeResponder: boolean; expiraEn: string; onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="h-[92vh] max-w-4xl overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-4 py-3">
          <DialogTitle>Vista previa de la liga</DialogTitle>
          <DialogDescription>Así la verá el cliente. Puedes marcar y probar el Excel; nada se envía ni se guarda.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto">
          <PortalOferta previa={vistaDeLineas(nombre, lineas, { verPrecio, puedeResponder, expiraEn })} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
