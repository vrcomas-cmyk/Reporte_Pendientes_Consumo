import { describe, expect, it } from 'vitest';
import { avisoRastro, rastroPorMaterial } from './ofrecidoA';

describe('rastroPorMaterial', () => {
  const r = rastroPorMaterial(
    [{ material: '0100', cliente: 'A', respuesta: null }, { material: '100', cliente: 'B', respuesta: 'rechazado' }, { material: '100', cliente: 'C', respuesta: 'aceptado' }],
    [{ material: '100', cliente: 'D' }],
  );
  it('junta ceros a la izquierda y excluye lo rechazado', () => expect(r.get('100')).toEqual({ ofrecidoA: ['A', 'C'], pedidoPor: ['D'] }));
  it('el aviso omite al propio cliente', () => {
    expect(avisoRastro(r.get('100'), 'A')).toBe('Ya ofrecido a 1 cliente(s) · Pedido por 1 cliente(s)');
    expect(avisoRastro(undefined, 'A')).toBe('');
  });
});
