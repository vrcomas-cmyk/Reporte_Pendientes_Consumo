import { afterEach, describe, expect, it } from 'vitest';
import { fijarReglaCc, leerReglaCc, pidePrecio, REGLA_CC_DEFECTO } from './reglaCortaCaducidad';
import { clasificarLote } from './invCondicionLibros';
import { condicionDeLote } from './precioAutorizado';

const hoy = new Date(2026, 11, 8);
const larga = new Date(2029, 5, 1);
const corta = new Date(2027, 2, 1);
afterEach(() => fijarReglaCc(REGLA_CC_DEFECTO));

describe('regla de corta caducidad', () => {
  it('1032 con vigencia larga es corta caducidad pero no pide precio', () => {
    expect(clasificarLote({ libre: 5, almacen: '1032', fecha: larga }, hoy)).toBe('ALMACEN_1032');
    expect(pidePrecio({ material: '1', lote: 'A', fecha: larga }, hoy)).toBe(false);
    expect(pidePrecio({ material: '1', lote: 'A', fecha: corta }, hoy)).toBe(true);
    expect(pidePrecio({ material: '1', fecha: null }, hoy)).toBe(true);
  });
  it('la excepción de lote manda sobre la de material', () => {
    fijarReglaCc({ ...REGLA_CC_DEFECTO, excepciones: [{ material: '1', lote: '', pide: true }, { material: '1', lote: 'B', pide: false }] });
    expect(pidePrecio({ material: '1', lote: 'A', fecha: larga }, hoy)).toBe(true);
    expect(pidePrecio({ material: '1', lote: 'b', fecha: corta }, hoy)).toBe(false);
  });
  it('los almacenes y meses configurados cambian la clasificación', () => {
    fijarReglaCc({ ...REGLA_CC_DEFECTO, almacenes: [], meses: 3, mesesPrecio: 3 });
    expect(clasificarLote({ libre: 5, almacen: '1032', fecha: larga }, hoy)).toBeNull();
    expect(condicionDeLote('PNC', '2027-06-01', hoy)).toBe('PNC');
    expect(condicionDeLote('PNC', '2027-01-01', hoy)).toBe('PNC/Corta caducidad');
  });
  it('un valor guardado inválido cae en el de omisión', () => {
    expect(leerReglaCc('no')).toEqual(REGLA_CC_DEFECTO);
  });
});
