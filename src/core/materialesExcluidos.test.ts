import { describe, expect, it } from 'vitest';
import { alternarExcluido, esExcluido, leerListaExcluidos, sinExcluidos } from './materialesExcluidos';

describe('materiales excluidos', () => {
  const e = leerListaExcluidos('0100, 200\n9100* ;  abc');
  it('lee códigos y prefijos', () => expect(e).toEqual({ codigos: ['100', '200', 'ABC'], prefijos: ['9100'] }));
  it('compara sin ceros a la izquierda ni mayúsculas', () => {
    expect(esExcluido('000100', e)).toBe(true);
    expect(esExcluido('abc', e)).toBe(true);
    expect(esExcluido('1000', e)).toBe(false);
  });
  it('el prefijo cubre todo lo que empieza igual', () => {
    expect(esExcluido('91001234', e)).toBe(true);
    expect(esExcluido('91011234', e)).toBe(false);
  });
  it('lista vacía no excluye nada', () => expect(sinExcluidos([{ m: '1' }], (x) => x.m, leerListaExcluidos(''))).toHaveLength(1));
  it('filtra y alterna', () => {
    expect(sinExcluidos([{ m: '100' }, { m: '300' }], (x) => x.m, e).map((x) => x.m)).toEqual(['300']);
    expect(alternarExcluido(e, '0300').codigos).toContain('300');
    expect(alternarExcluido(e, '0100').codigos).not.toContain('100');
  });
});
