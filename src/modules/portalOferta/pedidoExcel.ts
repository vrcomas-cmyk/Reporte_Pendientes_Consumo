// Excel del pedido que arma el cliente en la liga: material, lote, condición y cantidad, para compartirlo con el ejecutivo y subirlo al sistema.
export interface LineaPedido {
  material: string; descripcion: string; lote: string; caducidad: string; condicion: string; um: string;
  cantidad: number; precio: number | null;
}

export const ENCABEZADO_PEDIDO = ['Material', 'Descripción', 'Lote', 'Caducidad', 'Condición', 'UM', 'Cantidad solicitada', 'Precio unitario', 'Importe'];

export function matrizPedido(lineas: LineaPedido[]): (string | number)[][] {
  const filas = lineas.filter((l) => l.cantidad > 0).map((l) => [
    l.material, l.descripcion, l.lote, l.caducidad, l.condicion, l.um, l.cantidad,
    l.precio ?? '', l.precio == null ? '' : Math.round(l.precio * l.cantidad * 100) / 100,
  ]);
  const conPrecio = lineas.some((l) => l.cantidad > 0 && l.precio != null);
  const total = filas.reduce((t, f) => t + (Number(f[8]) || 0), 0);
  return [ENCABEZADO_PEDIDO, ...filas, ...(conPrecio ? [['', '', '', '', '', '', '', 'Total', Math.round(total * 100) / 100]] : [])];
}

export async function descargarPedido(nombre: string, lineas: LineaPedido[]): Promise<void> {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet(matrizPedido(lineas));
  ws['!cols'] = [{ wch: 14 }, { wch: 42 }, { wch: 14 }, { wch: 12 }, { wch: 22 }, { wch: 6 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Pedido');
  const limpio = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'cliente';
  XLSX.writeFile(wb, `Pedido_${limpio}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
