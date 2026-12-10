import type { ReactNode } from 'react';
import { Copy, Eye } from 'lucide-react';
import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator } from '@/components/ui/context-menu';
import { useClipboard } from '@/hooks/useClipboard';
import { CopiarClicItems } from '@/components/navigation/CopiarClicItems';
import { BuscarParecidosItem, materialDeFila } from '@/modules/parecidos/BuscarParecidosItem';
import type { PedidoParecidos } from '@/store/parecidosStore';
import type { CopyItem } from '@/modules/solicitudes/SolicitarContextMenu';

/** Lightweight right-click menu for read-only report rows that have no
 * "Solicitar" flow (Resultados, Comodato, rankings…): "Ver detalle" +
 * "Copiar {campo}" only. Use `SolicitarContextMenu` instead wherever a row
 * can actually be solicited. */
export function RowContextMenu({ children, label, onVerDetalle, copyItems, parecidos, contentClassName }: {
  children: ReactNode;
  label?: string;
  onVerDetalle?: () => void;
  copyItems: CopyItem[];
  /** «Buscar parecidos…» con descripción y pendiente; por defecto toma «Material» de `copyItems`. */
  parecidos?: PedidoParecidos;
  /** Para subir el menú cuando la fila vive en una ventana flotante. */
  contentClassName?: string;
}) {
  const { copy } = useClipboard();
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className={contentClassName}>
        {label && <ContextMenuLabel>{label}</ContextMenuLabel>}
        {label && <ContextMenuSeparator />}
        {onVerDetalle && (
          <ContextMenuItem onSelect={onVerDetalle}>
            <Eye className="size-3.5" /> Ver detalle
          </ContextMenuItem>
        )}
        <BuscarParecidosItem copyItems={copyItems} parecidos={parecidos} />
        {(onVerDetalle || materialDeFila(copyItems, parecidos)) && copyItems.some((it) => it.value) && <ContextMenuSeparator />}
        {copyItems.filter((it) => it.value).map((it) => (
          <ContextMenuItem key={it.label} onSelect={() => void copy(it.value, `${it.label} copiado`)}>
            <Copy className="size-3.5" /> Copiar {it.label}
          </ContextMenuItem>
        ))}
        <CopiarClicItems ocultar={copyItems.map((it) => it.value)} />
      </ContextMenuContent>
    </ContextMenu>
  );
}
