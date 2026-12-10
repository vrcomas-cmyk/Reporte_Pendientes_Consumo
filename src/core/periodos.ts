// ---------------------------------------------------------------------------
// periodos.ts · Periodo de análisis elegido por el usuario ("MM/AAAA" a "MM/AAAA").
// Vivía en core/incremento.ts (módulo retirado); lo usa Análisis directivo.
// ---------------------------------------------------------------------------
import { mesKey } from './resumenFac';

export interface PeriodoAnalisis {
  desde: string; // "MM/AAAA"
  hasta: string; // "MM/AAAA"
  kIni: number;
  kFin: number;
  /** Meses completos en el rango (inclusive) — divisor de toda anualización. */
  meses: number;
}

export function buildPeriodo(desde: string, hasta: string): PeriodoAnalisis {
  const kIni = mesKey(desde);
  const kFin = mesKey(hasta);
  const meses = kIni && kFin && kFin >= kIni ? kFin - kIni + 1 : 0;
  return { desde, hasta, kIni, kFin, meses };
}
