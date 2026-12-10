import { describe, expect, it } from 'vitest';
import { buscar, construirIndice } from './busquedaGlobal';

const hoy = new Date(2026, 11, 4);
const lote = { material: '511010', textoBreve: 'GEL', centro: '1031', almacen: '1032', cantidadDisp: 5 };
const indice = construirIndice({
  materiales: [{ material: '000511010', texto: 'GEL ANTISÉPTICO' }, { material: '5110100', texto: 'OTRO' }, { material: '9511010', texto: 'TERCERO' }],
  pedidos: [
    { k: 'a', pedido: '4500001', destinatario: '70001', razonSocial: 'Hospital Ángeles', bloqueado: '' },
    { k: 'b', pedido: '4500001', destinatario: '70001', razonSocial: 'Hospital Ángeles', bloqueado: 'Crédito' },
  ],
  clientes: [{ destinatario: '70001', razonSocial: 'Hospital Ángeles' }],
  lotes: [
    { ...lote, lote: 'AB1', fechaCaducidad: '2026-12-20' },
    { ...lote, lote: 'AB2', fechaCaducidad: '2027-06-01' },
    { ...lote, lote: 'AB3', fechaCaducidad: '' },
  ],
}, hoy);

describe('busquedaGlobal', () => {
  it('encuentra el material con o sin ceros: exacto, antes que prefijo y que «contiene»', () => {
    for (const q of ['511010', '000511010']) {
      expect(buscar(indice, q).material.map((e) => e.codigo)).toEqual(['511010', '5110100', '9511010']);
    }
  });
  it('busca por texto sin acentos', () => {
    expect(buscar(indice, 'antiseptico gel').material).toHaveLength(1);
    expect(buscar(indice, 'angeles').cliente).toHaveLength(1);
  });
  it('un pedido sale una vez y ofrece su línea bloqueada', () => {
    const pedidos = buscar(indice, '4500001').pedido;
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]?.boKey).toBe('b');
  });
  it('solo marca por vencer los lotes a 30 días o menos', () => {
    expect(buscar(indice, 'AB').lote.map((e) => e.porVencer)).toEqual([true, false, false]);
  });
  it('con menos de 2 caracteres no busca', () => {
    expect(buscar(indice, '5').material).toEqual([]);
  });
});
