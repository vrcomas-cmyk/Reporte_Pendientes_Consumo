import { describe, expect, it } from 'vitest';
import { claveCodigo } from './text';
import { claveMaterial } from '@/core/pedidos';
import { normalizarMaterial } from '@/core/facturacionLibros';
import { normCode } from '@/core/enrich';
import { matchesCodes } from '@/modules/analytics/ui/PasteCodesFilter';

describe('claveCodigo', () => {
  it('el mismo material escrito de distintas formas cruza', () => {
    for (const v of ['511010', '0511010', '000511010', ' 511010.0 ', 511010]) {
      for (const f of [claveCodigo, claveMaterial, normCode]) expect(f(v)).toBe('511010');
      expect(normalizarMaterial(String(v))).toBe('511010');
    }
  });
  it('no toca los alfanuméricos ni vacía el cero', () => {
    expect(claveCodigo('00AB-12')).toBe('00AB-12');
    expect(claveCodigo('000')).toBe('0');
    expect(claveCodigo(null)).toBe('');
  });
  it('los códigos pegados cruzan con o sin ceros', () => {
    expect(matchesCodes(['000511010'], '511010')).toBe(true);
  });
});
