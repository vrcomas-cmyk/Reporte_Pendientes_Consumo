import { describe, expect, it } from 'vitest';
import { abiertos, pedidosParaAsociar, precioYaPedido, type Aviso } from './avisosOfertas';

const av = (o: Partial<Aviso>): Aviso => ({ id: 1, tipo: 'precio', estado: 'abierto', material: '0100', lote: '', condicion: 'Corta caducidad', centro: '', cliente: '', cantidad: null, texto: '', pedido: '', ofertaId: null, creadoPor: 'a@b.c', creadoEn: '', mensajes: [], ...o });

describe('avisos de ofertas', () => {
  it('detecta una solicitud de precio abierta aunque cambien ceros y mayúsculas', () => {
    expect(precioYaPedido([av({})], '100', 'corta caducidad')).toBeTruthy();
    expect(precioYaPedido([av({ estado: 'resuelto' })], '100', 'Corta caducidad')).toBeUndefined();
    expect(precioYaPedido([av({})], '100', 'PNC')).toBeUndefined();
  });
  it('ofrece primero los pedidos del cliente con ese material, sin repetir', () => {
    const r = pedidosParaAsociar([
      { pedido: 'P2', cliente: 'Hospital X', material: '200', pendiente: 1 }, { pedido: 'P1', cliente: 'hospital x', material: '100', pendiente: 5 },
      { pedido: 'P1', cliente: 'Hospital X', material: '300', pendiente: 2 }, { pedido: 'P9', cliente: 'Otro', material: '100', pendiente: 1 },
    ], 'Hospital X', '0100');
    expect(r.map((p) => p.pedido)).toEqual(['P1', 'P2']);
  });
  it('cuenta los abiertos', () => expect(abiertos([av({}), av({ estado: 'resuelto' })])).toBe(1));
});
