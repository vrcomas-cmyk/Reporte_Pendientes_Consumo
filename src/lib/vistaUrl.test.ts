// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { exportarVista, importarVista, prefijoDeRuta } from './vistaUrl';

describe('vistaUrl', () => {
  beforeEach(() => localStorage.clear());

  it('lleva los filtros de la página y reemplaza los que hubiera', () => {
    localStorage.setItem('filter-state:invDisp.q', JSON.stringify('guantes ñ'));
    localStorage.setItem('filter-state:invLibros.q', JSON.stringify('otra página'));
    const v = exportarVista('invDisp');
    localStorage.clear();
    localStorage.setItem('filter-state:invDisp.centro', '"1031"');
    expect(importarVista('invDisp', v)).toBe(true);
    expect(localStorage.getItem('filter-state:invDisp.q')).toBe('"guantes ñ"');
    expect(localStorage.getItem('filter-state:invDisp.centro')).toBeNull();
    expect(localStorage.getItem('filter-state:invLibros.q')).toBeNull();
  });
  it('rechaza claves de otra página o basura sin tocar nada', () => {
    localStorage.setItem('filter-state:invLibros.q', '"x"');
    const ajena = exportarVista('invLibros');
    localStorage.setItem('filter-state:invDisp.q', '"mío"');
    expect(importarVista('invDisp', ajena)).toBe(false);
    expect(importarVista('invDisp', '%%%')).toBe(false);
    expect(localStorage.getItem('filter-state:invDisp.q')).toBe('"mío"');
  });
  it('conoce las rutas con filtros', () => {
    expect(prefijoDeRuta('/inv-disponibilidad')).toBe('invDisp');
    expect(prefijoDeRuta('/carga')).toBeNull();
  });
});
