import { describe, expect, it } from 'vitest';
import { cumplimiento, presupuestoEnRango, presupuestoFiltrado } from './presupuestoPeriodos';
import { mesKey } from './resumenFac';
import type { PtoFila } from './facturacionLibros';

const det: PtoFila[] = [
  ['01/2026', 'R1', 'G1', 'HOSP', 'V1', 'CURACION', 'GASAS', 100],
  ['02/2026', 'R1', 'G1', 'HOSP', 'V1', 'CURACION', 'GASAS', 200],
  ['02/2026', 'R1', 'G1', 'FARMA', 'V2', 'DIAGNOSTICO', 'TIRAS', 50],
];
const ctx = { sectorDeGerente: (s: string, g: string) => g === 'ANA' && s === 'CURACION', grupoCliente: (c: string) => c };

describe('presupuestoFiltrado', () => {
  it('sin filtros suma todo por mes', () => {
    const p = presupuestoFiltrado(det, {}, ctx);
    expect(presupuestoEnRango(p, mesKey('01/2026'), mesKey('02/2026'))).toBe(350);
  });
  it('respeta sector, grupo de cliente y gerente (por sector)', () => {
    expect(presupuestoEnRango(presupuestoFiltrado(det, { sectores: ['CURACION'] }, ctx), 0, Infinity)).toBe(300);
    expect(presupuestoEnRango(presupuestoFiltrado(det, { gruposCliente: ['FARMA'] }, ctx), 0, Infinity)).toBe(50);
    expect(presupuestoEnRango(presupuestoFiltrado(det, { gerente: 'ANA' }, ctx), 0, Infinity)).toBe(300);
  });
  it('con filtro de material/cliente no es aplicable (no se atribuye presupuesto)', () => {
    const p = presupuestoFiltrado(det, { conFiltroSinPresupuesto: true }, ctx);
    expect(p.aplicable).toBe(false);
    expect(presupuestoEnRango(p, 0, Infinity)).toBeNull();
  });
  it('rango sin presupuesto es null (faltante), no 0', () => {
    expect(presupuestoEnRango(presupuestoFiltrado(det, {}, ctx), mesKey('05/2026'), mesKey('06/2026'))).toBeNull();
  });
  it('cumplimiento', () => {
    expect(cumplimiento(150, 100)).toBe(1.5);
    expect(cumplimiento(150, null)).toBeNull();
    expect(cumplimiento(150, 0)).toBeNull();
  });
});
