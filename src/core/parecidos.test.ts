import { describe, expect, it } from 'vitest';
import { buscarParecidos, extraerMedida, OPCIONES_PARECIDOS, palabrasClave, type EntradaParecidos, type MaterialBase } from './parecidos';

const mat = (material: string, texto: string, sector = 'S1', grupo = 'G1', piezasPorCaja = 12): MaterialBase => ({ material, texto, sector, grupo, piezasPorCaja });

const objetivo = mat('100', 'GEL ANTIBACTERIAL 500 ML PRES 1');
const universo = [
  objetivo,
  mat('101', 'GEL ANTIBACTERIAL 500 ML PRES 2'),
  mat('102', 'GEL ANTIBACTERIAL 1 L', 'S1', 'G1', 6),
  mat('103', 'JABON LIQUIDO 500 ML', 'S1', 'G2'),
  mat('104', 'GEL ANTIBACTERIAL 500 ML', 'S2', 'G1'),
  mat('105', 'GEL ANTIBACTERIAL 250 ML', 'S1', 'G1'),
];
const inventario = new Map<string, Record<string, number>>([
  ['101', { '1030': 80 }], ['102', { '1030': 500, '1031': 10 }], ['103', { '1030': 40 }], ['104', { '1030': 99 }], ['105', { '1030': 0 }],
]);
const base = (p: Partial<EntradaParecidos> = {}): EntradaParecidos => ({
  objetivo, universo, inventario, sustitutos: new Set(), pendiente: 60, opciones: { ...OPCIONES_PARECIDOS }, ...p,
});

describe('extraerMedida', () => {
  it('lee la medida y la lleva a unidad base', () => {
    expect(extraerMedida('GEL 500 ML')?.base).toBe(500);
    expect(extraerMedida('GEL 1 L')?.base).toBe(1000);
    expect(extraerMedida('ARROZ 1,5 KG')?.base).toBe(1500);
    expect(extraerMedida('CAJA 100 PZ')?.clase).toBe('piezas');
  });
  it('no confunde letras de palabras con unidades', () => {
    expect(extraerMedida('GEL ANTIBACTERIAL')).toBeNull();
    expect(extraerMedida('MODELO 5 LIMPIADOR')).toBeNull();
  });
});

describe('palabrasClave', () => {
  it('quita medida, números y palabras vacías', () => {
    expect(palabrasClave('GEL de MANOS 500 ML PRES 1')).toEqual(['gel', 'manos']);
  });
});

describe('buscarParecidos', () => {
  it('nunca incluye el propio material ni otros sectores', () => {
    const r = buscarParecidos(base());
    expect(r.map((x) => x.material)).not.toContain('100');
    expect(r.map((x) => x.material)).not.toContain('104');
  });

  it('con mismo grupo: GEL 500 ml sale antes que GEL 1 L, y se ocultan los sin existencia', () => {
    const r = buscarParecidos(base());
    expect(r.map((x) => x.material)).toEqual(['101', '102']);
    expect(r[0].razones).toContain('500 ml igual');
  });

  it('al aflojar el grupo aparece el otro grupo del mismo sector, abajo', () => {
    const r = buscarParecidos(base({ opciones: { ...OPCIONES_PARECIDOS, mismoGrupo: false } }));
    expect(r.map((x) => x.material)).toEqual(['101', '102', '103']);
  });

  it('exigir misma medida deja solo las de 500 ml', () => {
    const r = buscarParecidos(base({ opciones: { ...OPCIONES_PARECIDOS, mismaMedida: true } }));
    expect(r.map((x) => x.material)).toEqual(['101']);
  });

  it('un sustituto aprobado va siempre primero aunque no tenga existencia ni sea del grupo', () => {
    const r = buscarParecidos(base({ sustitutos: new Set(['105']) }));
    expect(r[0].material).toBe('105');
    expect(r[0].sustitutoAprobado).toBe(true);
  });

  it('marca si la existencia cubre lo pendiente y respeta el filtro de centros', () => {
    const r = buscarParecidos(base({ opciones: { ...OPCIONES_PARECIDOS, centros: ['1030'] } }));
    expect(r.find((x) => x.material === '101')?.cubre).toBe(true);
    expect(r.find((x) => x.material === '102')?.disponible).toBe(500);
  });

  it('la búsqueda libre exige todas las palabras', () => {
    const r = buscarParecidos(base({ opciones: { ...OPCIONES_PARECIDOS, mismoGrupo: false, busqueda: 'jabon' } }));
    expect(r.map((x) => x.material)).toEqual(['103']);
  });
});
