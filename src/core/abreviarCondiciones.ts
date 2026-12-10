// Etiqueta corta para celdas: las dos primeras condiciones abreviadas y cuántas más hay. El texto completo va en el `title`.
const CORTAS: Record<string, string> = {
  'hasta agotar existencia': 'Agotar exist.', 'lento mov': 'Lento', 'lento mov (calidad)': 'Lento cal.', 'lic-25/lento mov': 'Lic-25/Lento',
  obsoleto: 'Obsoleto', 'revision liz': 'Rev. Liz', 'si-calidad': 'Calidad',
};
const corta = (c: string) => CORTAS[c.toLowerCase()] ?? c;

export function abreviarCondiciones(texto: string): string {
  const partes = texto.split('+').map((p) => p.trim()).filter(Boolean);
  const vistas = partes.slice(0, 2).map(corta).join(' · ');
  return partes.length > 2 ? `${vistas} +${partes.length - 2}` : vistas;
}
