import { describe, expect, it } from 'vitest';
import { claveEtiqueta } from './etiquetasCliente';
import { acotarOferta, caducado, CONFIG_BASE, ofertaParaCliente, type EntradaOfertaCliente } from './ofertaCliente';
import type { ConsumoRow, Sugerencia } from './types';

const lote = (centroSugerido: string, loteId: string, fuente: string, disponible = 100) =>
  ({ materialSugerido: '100', materialSolicitado: '100', materialBase: '100', fuente, centroSugerido, almacenSugerido: '1030', lote: loteId, fechaCaducidad: '', disponible, descripcionSugerida: 'X', invByCenter: {} }) as unknown as Sugerencia;
const consumo = { destinatario: 'D', razonSocial: 'Cliente', centro: '1004', material: '100', consumoPromedioMensual: 10, precioUnitarioUltima: 20, gpoVdor: '', solicitante: '', textoMaterial: 'X' } as ConsumoRow;
const entrada = (x: Partial<EntradaOfertaCliente> = {}): EntradaOfertaCliente => ({
  pedidos: [], consumo: [consumo], materialesEnOferta: ['100'], secciones: new Set(['compras', 'mes']), config: CONFIG_BASE,
  filasDe: () => ({ filas: [lote('1004', 'A', 'OBSOLETO'), lote('1018', 'B', 'PNC'), lote('1004', 'C', 'Revision Liz')], precioDe: () => 15 }),
  opciones: { centros: [], ejecutivoDe: () => '', zonaDe: () => '' },
  ...x,
});

describe('oferta para cliente', () => {
  it('traduce las condiciones con precedencia', () => {
    expect(claveEtiqueta('LENTO MOV + Lic-25/LENTO MOV + SI-CALIDAD + PNC')).toBe('danado');
    expect(claveEtiqueta('Sustituto/Corta caducidad')).toBe('caducidad');
    expect(claveEtiqueta('LENTO MOV (CALIDAD)')).toBe('calidad');
    expect(claveEtiqueta('Hasta agotar existencia')).toBe('oferta');
    expect(claveEtiqueta('Revision Liz')).toBeNull();
  });
  it('solo el centro propio, sin repetir lote, con ahorro y meses', () => {
    const r = ofertaParaCliente(entrada());
    expect(r.map((l) => [l.lote, l.seccion, l.etiqueta, l.precioAnterior, l.meses])).toEqual([['A', 'compras', 'Oferta', 20, 10]]);
  });
  it('suma «Considerar centros» y aplica 2x1', () => {
    const r = ofertaParaCliente(entrada({ opciones: { centros: ['1018'], ejecutivoDe: () => '', zonaDe: () => '' }, config: { ...CONFIG_BASE, promos: [{ material: '100', lote: 'b', texto: '2x1' }] } }));
    expect(r.find((l) => l.lote === 'B')).toMatchObject({ promo2x1: true, disponible: 50 });
    expect(r.find((l) => l.lote === 'A')?.promo2x1).toBe(false);
  });
  it('no muestra ahorro si no baja el precio', () => {
    expect(ofertaParaCliente(entrada({ consumo: [{ ...consumo, precioUnitarioUltima: 10 }] }))[0]!.precioAnterior).toBe(0);
  });
  it('caducado no es lo mismo que sin fecha', () => {
    expect(caducado('2020-01-01')).toBe(true);
    expect(caducado('')).toBe(false);
    expect(caducado('2999-01-01')).toBe(false);
  });
  it('quita caducados, incluye apoyo aunque no se compre y acota por material', () => {
    const filas = [lote('1004', 'A', 'OBSOLETO'), lote('1004', 'B', 'OBSOLETO'), { ...lote('1004', 'V', 'OBSOLETO'), fechaCaducidad: '2020-01-01' }];
    const filasDe = (m: string) => ({ filas: filas.map((f) => ({ ...f, materialSugerido: m })), precioDe: () => 15 });
    const r = ofertaParaCliente(entrada({ filasDe, materialesEnOferta: [], config: { ...CONFIG_BASE, apoyo: ['999'] } }));
    expect(r.map((l) => `${l.materialOfertado}${l.lote}`)).toEqual(['999A', '999B', '100A', '100B']);
    expect(acotarOferta(r, 'materiales', 0, () => 'c').map((l) => l.materialOfertado)).toEqual(['999', '999']);
    expect(acotarOferta(r, 'materiales', 1, () => 'c')).toHaveLength(4);
    expect(acotarOferta(r, 'lotes', 1, () => 'c').map((l) => `${l.materialOfertado}${l.lote}`)).toEqual(['999A', '999B', '100A']);
    expect(acotarOferta(r, 'todo', 1, () => 'c')).toHaveLength(4);
  });
});

describe('fechas raras', () => {
  it('un valor que no es texto ni fecha no rompe ni cuenta como caducado', () => {
    expect(caducado(45000)).toBe(false);
    expect(caducado({})).toBe(false);
    expect(caducado(new Date('2020-01-01'))).toBe(true);
  });
});

describe('lote en varios centros', () => {
  it('sale un renglón con el acumulado y el desglose', () => {
    const filas = [lote('1004', 'A', 'OBSOLETO', 10), lote('1017', 'A', 'OBSOLETO', 20), lote('1018', 'A', 'OBSOLETO', 30), lote('1018', 'B', 'OBSOLETO', 5)];
    const r = ofertaParaCliente(entrada({ filasDe: () => ({ filas, precioDe: () => 15 }), opciones: { centros: ['1017', '1018'], ejecutivoDe: () => '', zonaDe: () => '' } }));
    const a = r.find((l) => l.lote === 'A')!;
    expect(r.filter((l) => l.lote === 'A')).toHaveLength(1);
    expect(a.disponible).toBe(60);
    expect(a.origenes.map((o) => [o.centro, o.cantidad])).toEqual([['1004', 10], ['1017', 20], ['1018', 30]]);
    expect(a.meses).toBe(6);
    expect(r.find((l) => l.lote === 'B')!.disponible).toBe(5);
  });
});

describe('condiciones, promociones y corta caducidad', () => {
  const hoy = new Date();
  const en = (meses: number) => { const d = new Date(hoy.getFullYear(), hoy.getMonth() + meses, hoy.getDate() + 3); return d.toISOString().slice(0, 10); };
  const con = (fuente: string, caducidad = '') => ({ ...lote('1004', 'Z', fuente), fechaCaducidad: caducidad });

  it('el usuario asigna nombre y grupo a una condición', () => {
    const cfg = { ...CONFIG_BASE, condiciones: { 'lento mov': { nombre: 'Lento movimiento', grupo: 'caducidad' as const }, 'obsoleto': { grupo: 'ninguno' as const } } };
    const r = ofertaParaCliente(entrada({ config: cfg, filasDe: () => ({ filas: [con('LENTO MOV'), { ...con('OBSOLETO'), lote: 'O' }], precioDe: () => 15 }) }));
    expect(r.map((l) => [l.lote, l.etiqueta, l.grupoNombre])).toEqual([['Z', 'Lento movimiento', 'Próximo a caducar']]);
  });
  it('una promoción 3x2 es leyenda y no cambia cantidades; el 2x1 sí', () => {
    const cfg = { ...CONFIG_BASE, promos: [{ material: '100', lote: 'Z', texto: '3x2' }] };
    const r = ofertaParaCliente(entrada({ config: cfg, filasDe: () => ({ filas: [con('OBSOLETO')], precioDe: () => 15 }) }));
    expect(r[0]).toMatchObject({ promo: '3x2', promo2x1: false, disponible: 100, etiqueta: 'Oferta' });
  });
  it('corta caducidad con más de N meses no se manda; sin fecha sí; PNC sin corta sí', () => {
    const filas = [{ ...con('Corta caducidad', en(6)), lote: 'C6' }, { ...con('Corta caducidad', en(20)), lote: 'C20' }, { ...con('Corta caducidad'), lote: 'CS' }, { ...con('PNC', en(20)), lote: 'P20' }];
    const lotes = (cfg = CONFIG_BASE) => ofertaParaCliente(entrada({ config: cfg, filasDe: () => ({ filas, precioDe: () => 15 }) })).map((l) => l.lote).sort();
    expect(lotes()).toEqual(['C6', 'CS', 'P20']);
    expect(lotes({ ...CONFIG_BASE, ccMaxMeses: 0 })).toEqual(['C20', 'C6', 'CS', 'P20']);
  });
});
