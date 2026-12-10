// Vigencia de un precio autorizado: UNA sola regla para la Calculadora, Autorizados, Histórico y los demás reportes. Puro.

/** aaaa-mm-dd de una fecha en hora local. */
export const diaIso = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type EstadoVigencia = 'vigente' | 'programado' | 'vencido';

/** ¿Está dentro de su ventana de fechas? (`vigenteHasta` incluye ese día). */
export function estadoVigencia(p: { vigenteDesde?: string | null; vigenteHasta?: string | null }, hoy: string = diaIso(new Date())): EstadoVigencia {
  if (p.vigenteDesde && p.vigenteDesde > hoy) return 'programado';
  if (p.vigenteHasta && p.vigenteHasta < hoy) return 'vencido';
  return 'vigente';
}
