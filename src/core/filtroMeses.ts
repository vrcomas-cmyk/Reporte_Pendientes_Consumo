// ---------------------------------------------------------------------------
// filtroMeses.ts · Filtro de MESES HASTA LA CADUCIDAD de un lote (no antigüedad del inventario: los libros no traen fecha de entrada).
// meses = (fecha de caducidad − hoy) en días ÷ 30.44 (mismo mes promedio que Precios y la vista Por lote). Vencido = negativo.
// · «Igual a N» = le quedan N meses completos (N ≤ meses < N + 1).
// · «Entre A y B» incluye ambos extremos (en cualquier orden).
// · Un lote sin fecha de caducidad NO pasa ningún filtro activo (se cuenta aparte).
// ---------------------------------------------------------------------------
export type OpMeses = '' | 'eq' | 'lt' | 'le' | 'gt' | 'ge' | 'between';

export const OPCIONES_OP_MESES: { value: OpMeses; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'eq', label: 'Igual a' },
  { value: 'lt', label: 'Menor que' },
  { value: 'le', label: 'Menor o igual que' },
  { value: 'gt', label: 'Mayor que' },
  { value: 'ge', label: 'Mayor o igual que' },
  { value: 'between', label: 'Entre' },
];

export function pasaFiltroMeses(meses: number | null, op: OpMeses, a: number, b: number = a): boolean {
  if (!op) return true;
  if (meses === null || !Number.isFinite(meses)) return false;
  switch (op) {
    case 'eq': return meses >= a && meses < a + 1;
    case 'lt': return meses < a;
    case 'le': return meses <= a;
    case 'gt': return meses > a;
    case 'ge': return meses >= a;
    case 'between': return meses >= Math.min(a, b) && meses <= Math.max(a, b);
  }
}
