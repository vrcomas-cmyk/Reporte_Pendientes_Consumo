// Descripción de material legible para quien recibe la oferta: SAP las trae en mayúsculas, con espacios dobles y abreviaturas. Puro.
export type Abreviaturas = Record<string, string>;

/** Reglas seguras que no dependen del producto: «S/POLVO» → «sin polvo», «C/TAPA» → «con tapa» (C/100 se respeta). */
const SIN = /\bS\/(?=[A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/gi;
const CON = /\bC\/(?=[A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/gi;

const esMayuscula = (t: string): boolean => {
  const letras = t.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  return letras.length >= 4 && letras === letras.toUpperCase();
};

/** `texto` limpio: sin espacios dobles ni código inicial repetido, minúsculas con mayúscula inicial si venía en mayúsculas, y el diccionario aplicado palabra por palabra. */
export function normalizarDescripcion(texto: string, abreviaturas: Abreviaturas = {}, codigo = ''): string {
  let t = (texto ?? '').replace(/\s+/g, ' ').trim();
  if (codigo) t = t.replace(new RegExp(`^0*${codigo.replace(/^0+/, '').replace(/[^\w]/g, '')}\\s*[-–:·]?\\s+`, 'i'), '');
  if (!t) return '';
  if (esMayuscula(t)) t = t.toLowerCase();
  t = t.replace(SIN, 'sin ').replace(CON, 'con ');
  const dic = new Map(Object.entries(abreviaturas).map(([k, v]) => [k.trim().toUpperCase(), v]));
  if (dic.size) {
    t = t.split(' ').map((p) => {
      const m = /^(.*?)([.,;:)]*)$/.exec(p);
      const v = dic.get((m?.[1] ?? p).toUpperCase());
      return v === undefined ? p : `${v}${m?.[2] ?? ''}`;
    }).join(' ');
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
}
