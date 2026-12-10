import { describe, expect, it } from 'vitest';
import { normalizarDescripcion } from './descripcionMaterial';

describe('normalizarDescripcion', () => {
  it('limpia espacios y mayúsculas', () => {
    expect(normalizarDescripcion('  GUANTE   EXPLORACION NITRILO  ')).toBe('Guante exploracion nitrilo');
  });
  it('respeta lo que no venía en mayúsculas y cantidades C/100', () => {
    expect(normalizarDescripcion('Jeringa 5 ml c/100')).toBe('Jeringa 5 ml c/100');
  });
  it('aplica reglas seguras y el diccionario', () => {
    expect(normalizarDescripcion('GTE S/POLVO C/TAPA', { GTE: 'Guante' })).toBe('Guante sin polvo con tapa');
  });
  it('quita el código repetido al inicio', () => {
    expect(normalizarDescripcion('000100001 - GUANTE NITRILO', {}, '100001')).toBe('Guante nitrilo');
  });
});
