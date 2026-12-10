import { describe, expect, it } from 'vitest';
import { estadoEnvio, nuevaClave, ofertasParaEnvio, resumenEnvios, type Envio } from './envioOfertas';
import type { Oferta } from './types';
import { leerSolicitud, vigente, vistaPublica } from '../../supabase/functions/oferta-publica/acceso';

const o = (id: number, centroPedido: string, centroOrigen: string, extra: Partial<Oferta> = {}) =>
  ({ id, ejecutivo: 'Ana', centroPedido, centroOrigen, resultado: 'pendiente', ...extra }) as Oferta;
const envio = (extra: Partial<Envio> = {}) =>
  ({ expiraEn: '2030-01-01', revocadoEn: null, abiertoEn: null, lineas: [{ respuesta: null, precio: 10, cantidadAceptada: null }], ...extra }) as Envio;

describe('envíos de oferta', () => {
  it('solo incluye lo pendiente de sus centros y de los compartidos', () => {
    const l = [o(1, '1004', '1004'), o(2, '1004', '1018'), o(3, '1004', '1031'), o(4, '1004', ''), o(5, '1004', '1004', { resultado: 'aceptada' })];
    expect(ofertasParaEnvio(l, 'ejecutivo', 'Ana', ['1031']).map((x) => x.id)).toEqual([1, 3, 4]);
  });
  it('estado y resumen', () => {
    const ahora = Date.parse('2029-12-30');
    expect(estadoEnvio(envio(), ahora).estado).toBe('sin-abrir');
    expect(estadoEnvio(envio({ expiraEn: '2020-01-01' }), ahora).estado).toBe('vencido');
    expect(resumenEnvios([envio()], ahora)).toEqual({ porResponder: 1, vencenPronto: 1, importeAceptado: 0 });
    expect(nuevaClave()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('la liga rechaza lo mal formado, vencido o revocado', () => {
    expect(leerSolicitud({ accion: 'ver', clave: 'corta' })).toBeNull();
    expect(leerSolicitud({ accion: 'responder', clave: nuevaClave(), respuestas: [{ id: 'x', acepta: true }] })).toBeNull();
    expect(vigente({ expira_en: '2020-01-01', revocado_en: null })).toBe(false);
    expect(vigente({ expira_en: '2030-01-01', revocado_en: '2029-01-01' })).toBe(false);
  });
  it('la liga no filtra costo, correo ni clave, y puede ocultar el precio', () => {
    const v = vistaPublica({ nombre: 'Ana', clave: 'secreta', correo: 'a@x', ver_precio: false }, [{ id: '1', cantidad: 2, precio: 9, costo: 5, oferta_id: 7, cantidad_aceptada: null }]);
    expect(JSON.stringify(v)).not.toMatch(/secreta|a@x|costo|oferta_id/);
    expect(v.lineas[0]!.precio).toBeNull();
  });
});
