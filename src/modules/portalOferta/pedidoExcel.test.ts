import { describe, expect, it } from 'vitest';
import { matrizPedido } from './pedidoExcel';

const l = (cantidad: number, precio: number | null) => ({ material: '100', descripcion: 'Guante', lote: 'A1', caducidad: '2027-01-01', condicion: 'Oferta', um: 'PZ', cantidad, precio });

describe('matrizPedido', () => {
  it('lista solo lo pedido, con importe y total', () => {
    const m = matrizPedido([l(3, 10), l(0, 5)]);
    expect(m).toHaveLength(3);
    expect(m[1]).toEqual(['100', 'Guante', 'A1', '2027-01-01', 'Oferta', 'PZ', 3, 10, 30]);
    expect(m[2]![8]).toBe(30);
  });
  it('sin precio visible no agrega importes ni total', () => {
    const m = matrizPedido([l(2, null)]);
    expect(m).toHaveLength(2);
    expect(m[1]!.slice(7)).toEqual(['', '']);
  });
});
