// Tipos del resultado del análisis de Comodato (vistas del SQL en DuckDB). Los usa Comodato (libros);
// vivían en services/comodatoService.ts (Comodato vs. facturación, retirado).

/** Row de `v_seguimiento_360` (y vistas similares del script SQL de Comodato). El index signature
 * preserva cualquier columna extra que devuelva DuckDB. */
export interface SeguimientoRow {
  fecha: string;
  codigo_comodato: string;
  cliente: string;
  direccion?: string;
  cantidad_comodato: number;
  cantidad_facturado: number;
  razon_social?: string;
  material_comodato?: string;
  descripcion_comodato?: string;
  facturacion_total?: number;
  margen_total?: number;
  status_actividad?: string;
  [key: string]: unknown;
}

export interface ComodatoResult {
  seguimiento360: SeguimientoRow[];
  direccionTendencia: SeguimientoRow[];
  bolsasResumen: SeguimientoRow[];
}
