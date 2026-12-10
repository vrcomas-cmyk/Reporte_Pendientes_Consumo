import { describe, expect, it } from 'vitest';
import { cantidadValida, lineaDeItem, matrizCarrito, ofertaDeItem, totalCarrito, type ItemCarrito } from './carritoOferta';

const item = (o: Partial<ItemCarrito> = {}): ItemCarrito => ({
  key: 'k', material: '100', descripcion: 'Guante', sector: 'S', grupo: 'G', um: 'PZ', centro: '1004', almacen: '1032', lote: 'A1', caducidad: '2027-03-01',
  condicionTexto: 'Corta caducidad', cond: 'caducidad', nombre: 'Próximo a caducar', grupoNombre: 'Próximo a caducar', disponible: 50, cantidad: 10, precio: 12.5, precioNormal: false, ...o,
});
const cli = { dest: '777', razonSocial: 'Hospital X' };

describe('carrito de oferta', () => {
  it('limita la cantidad a lo disponible y rechaza no numéricos', () => {
    expect(cantidadValida(80, 50)).toBe(50);
    expect(cantidadValida(7.9, 50)).toBe(7);
    expect(cantidadValida(-2, 50)).toBe(0);
    expect(cantidadValida(NaN, 50)).toBe(0);
  });
  it('suma piezas e importe', () => expect(totalCarrito([item(), item({ cantidad: 5, precio: 2 })])).toEqual({ piezas: 15, importe: 135 }));
  it('arma la oferta registrada con centro, almacén y condición', () => {
    const o = ofertaDeItem(item(), cli, 'a@b.c', '2026-12-09T00:00:00Z');
    expect(o).toMatchObject({ dest: '777', material: '100', lote: 'A1', condicion: 'corta-caducidad', centroOrigen: '1004', almacenOrigen: '1032', cantidadOfertada: 10, estatus: 'ofertado' });
  });
  it('la línea de envío no lleva centro ni almacén', () => {
    const l = lineaDeItem(item(), cli, 5, 0);
    expect(l).toMatchObject({ ofertaId: 5, cliente: 'Hospital X', lote: 'A1', cantidad: 10 });
    expect(JSON.stringify(l)).not.toContain('1004');
  });
  it('el Excel interno trae centro y almacén y el total', () => {
    const m = matrizCarrito([item()]);
    expect(m[1]).toEqual(['100', 'Guante', '1004', '1032', 'A1', '2027-03-01', 'Próximo a caducar', 10, 12.5, 125]);
    expect(m[2]!.slice(-2)).toEqual(['Total', 125]);
  });
});
