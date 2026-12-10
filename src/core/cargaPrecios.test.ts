import { describe, expect, it } from 'vitest';
import { combinacionDeTexto, leerMatriz, leerPegadoCarga } from './cargaPrecios';
import { BANDERA_CC, combinacionDe } from './politicaPrecios';

describe('carga de precios', () => {
  it('lee las 3 columnas aunque haya un título arriba', () => {
    expect(leerMatriz([['Precios'], ['Código', 'Condición', 'Precio oferta'], [131000, 'Corta caducidad', '$1,200.50'], ['', '', '']]))
      .toEqual([{ material: '131000', condicion: 'Corta caducidad', precio: 1200.5 }]);
  });
  it('avisa si falta la condición', () => {
    expect(() => leerMatriz([['Material', 'Precio']])).toThrow(/Condición/);
  });
  it('pegado de 3 o 2 columnas', () => {
    expect(leerPegadoCarga('100\tPNC\t5\n200 7')).toEqual([{ material: '100', condicion: 'PNC', precio: 5 }, { material: '200', condicion: '', precio: 7 }]);
  });
  it('traduce la condición a la combinación de Precios', () => {
    expect(combinacionDeTexto('corta caducidad + lento mov', ['Lento mov'])).toBe(combinacionDe([BANDERA_CC, 'Lento mov']));
    expect(combinacionDeTexto('dañado', [])).toBeNull();
    // Un Status puede llevar diagonal en su nombre: no se parte.
    expect(combinacionDeTexto('Lic-25/LENTO MOV + PNC', ['Lic-25', 'LENTO MOV', 'Lic-25/LENTO MOV'])).toContain('Lic-25/LENTO MOV');
  });
});
