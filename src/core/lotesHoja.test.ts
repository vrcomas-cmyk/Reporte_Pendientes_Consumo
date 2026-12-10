import { describe, expect, it } from 'vitest';
import { clasificarLote, loteEnCentros, lotesDeHoja, type LoteCondicion } from './invCondicionLibros';

const lote = (p: Partial<LoteCondicion>): LoteCondicion => ({ material: '1', textoBreve: 'X', centro: '1001', almacen: '1030', lote: 'L', fechaCaducidad: null, fecha: null, libre: 5, transito: 0, bloqueado: 0, motivo: null, ...p });

describe('descarga de lotes', () => {
  it('el centro 1031 entra aunque se acote a otros centros', () => {
    expect(loteEnCentros('1031', ['1001'])).toBe(true);
    expect(loteEnCentros('1003', ['1001'])).toBe(false);
    expect(loteEnCentros('1003', [])).toBe(true);
  });
  it('conserva todos los lotes de la hoja, sean o no de corta caducidad', () => {
    const r = lotesDeHoja([lote({}), lote({ centro: '1031', almacen: '1032', motivo: 'ALMACEN_1032' }), lote({ libre: 0, bloqueado: 3 })]);
    expect(r.map((x) => x.motivo)).toEqual([null, 'ALMACEN_1032', null]);
    expect(r[2]).toMatchObject({ cantidadDisp: 0, bloqueado: 3 });
  });
});

describe('lotes vencidos', () => {
  const hoy = new Date(2026, 11, 3, 15);
  const base = { libre: 5, almacen: '1032' };
  it('un lote vencido no es corta caducidad, ni en el 1032', () => {
    expect(clasificarLote({ ...base, fecha: new Date(2026, 11, 2) }, hoy)).toBeNull();
    expect(clasificarLote({ ...base, fecha: null, meses: -1 }, hoy)).toBeNull();
  });
  it('el que vence hoy o no tiene fecha se conserva', () => {
    expect(clasificarLote({ ...base, fecha: new Date(2026, 11, 3) }, hoy)).toBe('AMBOS');
    expect(clasificarLote({ ...base, fecha: null, meses: 0 }, hoy)).toBe('ALMACEN_1032');
  });
});

describe('lotes sin caducidad', () => {
  const sin = { libre: 5, fecha: null };
  it('solo son corta caducidad por el almacén 1032, diga lo que diga la columna Meses', () => {
    for (const meses of [null, 0, 6]) {
      expect(clasificarLote({ ...sin, almacen: '1030', meses })).toBeNull();
      expect(clasificarLote({ ...sin, almacen: '1032', meses })).toBe('ALMACEN_1032');
    }
  });
});
