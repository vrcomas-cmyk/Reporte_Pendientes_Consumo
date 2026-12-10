import { describe, expect, it } from 'vitest';
import { pasaFiltroMeses } from './filtroMeses';

describe('pasaFiltroMeses', () => {
  it('sin operador pasa todo, incluso sin fecha', () => {
    expect(pasaFiltroMeses(null, '', 3)).toBe(true);
  });
  it('sin fecha no pasa ningún filtro activo', () => {
    expect(pasaFiltroMeses(null, 'gt', 0)).toBe(false);
  });
  it('igual = meses completos', () => {
    expect(pasaFiltroMeses(3, 'eq', 3)).toBe(true);
    expect(pasaFiltroMeses(3.9, 'eq', 3)).toBe(true);
    expect(pasaFiltroMeses(4, 'eq', 3)).toBe(false);
    expect(pasaFiltroMeses(2.99, 'eq', 3)).toBe(false);
  });
  it('menor / menor o igual / mayor / mayor o igual en el límite', () => {
    expect(pasaFiltroMeses(3, 'lt', 3)).toBe(false);
    expect(pasaFiltroMeses(3, 'le', 3)).toBe(true);
    expect(pasaFiltroMeses(3, 'gt', 3)).toBe(false);
    expect(pasaFiltroMeses(3, 'ge', 3)).toBe(true);
  });
  it('entre incluye extremos y acepta el rango invertido', () => {
    expect(pasaFiltroMeses(6, 'between', 3, 6)).toBe(true);
    expect(pasaFiltroMeses(3, 'between', 6, 3)).toBe(true);
    expect(pasaFiltroMeses(6.1, 'between', 3, 6)).toBe(false);
  });
  it('vencidos son negativos', () => {
    expect(pasaFiltroMeses(-1, 'lt', 0)).toBe(true);
    expect(pasaFiltroMeses(-1, 'ge', 0)).toBe(false);
  });
});
