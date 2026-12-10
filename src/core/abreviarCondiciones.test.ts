import { describe, expect, it } from 'vitest';
import { abreviarCondiciones } from './abreviarCondiciones';

describe('abreviarCondiciones', () => {
  it('abrevia y cuenta el resto', () => {
    expect(abreviarCondiciones('Hasta agotar existencia + LENTO MOV + OBSOLETO + PNC')).toBe('Agotar exist. · Lento +2');
    expect(abreviarCondiciones('PNC')).toBe('PNC');
    expect(abreviarCondiciones('')).toBe('');
  });
});
