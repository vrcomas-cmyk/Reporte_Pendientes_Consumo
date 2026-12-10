import { Sparkles } from 'lucide-react';
import { ContextMenuItem } from '@/components/ui/context-menu';
import { useParecidosStore, type PedidoParecidos } from '@/store/parecidosStore';

interface CopyLike { label: string; value: string }

/** Material de la fila: el `parecidos` explícito, o la entrada «Material» de sus `copyItems` (casi todas las tablas ya la traen). */
export function materialDeFila(copyItems?: readonly CopyLike[], parecidos?: PedidoParecidos): PedidoParecidos | null {
  if (parecidos?.material) return parecidos;
  const m = copyItems?.find((c) => c.label === 'Material' && c.value.trim());
  if (!m) return null;
  const desc = copyItems?.find((c) => c.label === 'Descripción')?.value;
  return { material: m.value.trim(), texto: desc || undefined };
}

/** Entrada «Buscar parecidos…» del clic derecho: abre el modal global con el material de la fila. */
export function BuscarParecidosItem({ copyItems, parecidos }: { copyItems?: readonly CopyLike[]; parecidos?: PedidoParecidos }) {
  const abrir = useParecidosStore((s) => s.abrir);
  const pedido = materialDeFila(copyItems, parecidos);
  if (!pedido) return null;
  return (
    <ContextMenuItem onSelect={() => abrir(pedido)}>
      <Sparkles className="size-3.5" /> Buscar parecidos…
    </ContextMenuItem>
  );
}
