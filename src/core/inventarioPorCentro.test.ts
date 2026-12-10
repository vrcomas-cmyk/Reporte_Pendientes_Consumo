import { describe, expect, it } from 'vitest';
import { centroVacio, filasPorCentro, totalCentros } from './inventarioPorCentro';
import type { RSSCentro, RSSMaterial } from './resumenSin';
import type { LoteHoja } from './invCondicionLibros';

const centro = (c: string, a1030: number, a1032: number, pend = 0): RSSCentro => ({
  centro: c, invAlm: { '1030': a1030, '1031': 0, '1032': a1032, '1060': 0 }, pend, transito: 0, impPend: 0, pedidos: 0, ultMesK: 0, status: new Set(), alm: new Map(),
});
const rss: RSSMaterial = { material: '5', desc: '', fuentes: new Set(), disp1030: 0, disp1032: 0, sumaInv: 0, sumaPend: 0, centros: new Map([['1017', centro('1017', 100, 7, 4)], ['1004', centro('1004', 300, 0)]]) };
const lote = (c: string, l: string, f: string): LoteHoja => ({ material: '0005', textoBreve: '', centro: c, almacen: '1032', lote: l, fechaCaducidad: f, cantidadDisp: 1, motivo: 'ALMACEN_1032', transito: 0, bloqueado: 0 });

describe('inventarioPorCentro', () => {
  const filas = filasPorCentro(rss, [lote('1017', 'B', ''), lote('1017', 'A', '2027-01-01'), lote('1050', 'C', '2027-01-01')], '5', (c) => (c === '1004' ? 100 : 0));
  it('el 1031 va primero y el resto por disponible', () => {
    expect(filas.slice(0, 3).map((f) => f.centro)).toEqual(['1031', '1004', '1017']);
  });
  it('separa el 1032 del disponible y calcula cobertura solo con consumo', () => {
    const f17 = filas.find((f) => f.centro === '1017')!;
    expect([f17.disponible, f17.alm1032, f17.pendiente, f17.cobertura]).toEqual([100, 7, 4, null]);
    expect(filas.find((f) => f.centro === '1004')?.cobertura).toBe(3);
  });
  it('incluye centros que solo tienen lotes y ordena por caducidad, sin fecha al final', () => {
    expect(filas.some((f) => f.centro === '1050')).toBe(true);
    expect(filas.find((f) => f.centro === '1017')?.lotes.map((l) => l.lote)).toEqual(['A', 'B']);
  });
  it('totaliza y detecta centros vacíos', () => {
    expect(totalCentros(filas).disponible).toBe(400);
    expect(centroVacio(filas[0]!)).toBe(true);
  });
});
