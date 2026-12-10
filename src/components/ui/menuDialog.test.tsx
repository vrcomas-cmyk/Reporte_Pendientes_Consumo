// @vitest-environment happy-dom
// Menú contextual y diálogo deben compartir la misma copia de @radix-ui/react-dismissable-layer: con dos copias,
// el diálogo guarda `pointer-events: none` (puesto por el menú) como valor original y al cerrarse deja la app sin clics.
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from './context-menu';
import { Dialog, DialogContent, DialogTitle } from './dialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Caso() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger id="fila">fila</ContextMenuTrigger>
        <ContextMenuContent><ContextMenuItem id="abrir" onSelect={() => setOpen(true)}>abrir</ContextMenuItem></ContextMenuContent>
      </ContextMenu>
      <Dialog open={open} onOpenChange={setOpen}><DialogContent aria-describedby={undefined}><DialogTitle>modal</DialogTitle></DialogContent></Dialog>
    </>
  );
}

const tick = () => act(() => new Promise<void>((r) => setTimeout(r, 20)));
afterEach(() => { document.body.innerHTML = ''; });

describe('menú contextual → diálogo', () => {
  it('al cerrar el diálogo la página vuelve a recibir clics', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    await act(async () => root.render(<Caso />));
    await act(async () => { document.getElementById('fila')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); });
    await tick();
    await act(async () => { document.getElementById('abrir')!.click(); });
    await tick();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => { document.querySelector<HTMLElement>('[aria-label="Cerrar"]')!.click(); });
    await tick();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.pointerEvents).not.toBe('none');
    await act(async () => root.unmount());
  });
});
