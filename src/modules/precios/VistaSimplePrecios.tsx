import { useMemo, useState } from 'react';
import { Download, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { StatePill } from '@/modules/analytics/ui';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { exportXlsx, stamp } from '@/lib/exportXlsx';
import { norm } from '@/lib/text';
import { formatCurrency } from '@/lib/utils';

export interface FilaSimple {
  k: string; material: string; texto: string; sector: string; grupo: string; condicion: string;
  autorizado: number | null;
  estatus: { txt: string; cls: string; ayuda: string };
  /** Hay algo que mandar: nunca se mandó, se rechazó, quedó bajo costo o cambió. */
  porMandar: boolean;
  seleccionable: boolean;
  /** Comentario del director cuando se rechazó. */
  nota: string;
}

const MAX = 500;

/** Consulta rápida de precios: lo esencial, con filtros y envío a autorización de lo que falta. */
export function VistaSimplePrecios({ filas, sel, setSel, ocupado, onEnviar }: {
  filas: FilaSimple[]; sel: Set<string>; setSel: (s: Set<string>) => void; ocupado: boolean; onEnviar: () => void;
}) {
  const [q, setQ] = useState('');
  const [sector, setSector] = useState('');
  const [grupo, setGrupo] = useState('');
  const [condicion, setCondicion] = useState('');
  const [estado, setEstado] = useState<'todos' | 'mandar' | 'autorizado' | 'sin'>('todos');

  const opciones = (get: (f: FilaSimple) => string, base: FilaSimple[]) => [...new Set(base.map(get).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const delSector = sector ? filas.filter((f) => f.sector === sector) : filas;
  const visibles = useMemo(() => {
    const tokens = norm(q).toLowerCase().split(' ').filter(Boolean);
    return filas.filter((f) => (!sector || f.sector === sector) && (!grupo || f.grupo === grupo) && (!condicion || f.condicion === condicion)
      && (estado === 'todos' || (estado === 'mandar' ? f.porMandar : estado === 'autorizado' ? f.autorizado != null : f.autorizado == null))
      && tokens.every((t) => `${f.material} ${f.texto}`.toLowerCase().includes(t)));
  }, [filas, q, sector, grupo, condicion, estado]);
  const enviables = visibles.filter((f) => f.porMandar && f.seleccionable);
  const todas = enviables.length > 0 && enviables.every((f) => sel.has(f.k));
  const marcar = (ks: string[], si: boolean) => { const n = new Set(sel); for (const k of ks) { if (si) n.add(k); else n.delete(k); } setSel(n); };

  const filtros: [string, string, (v: string) => void, string[]][] = [
    ['Sector', sector, (v) => { setSector(v); setGrupo(''); }, opciones((f) => f.sector, filas)],
    ['Grupo', grupo, setGrupo, opciones((f) => f.grupo, delSector)],
    ['Condición', condicion, setCondicion, opciones((f) => f.condicion, filas)],
  ];

  return (
    <Card className="p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input type="search" aria-label="Buscar material" className="w-60" placeholder="Material o descripción…" value={q} onChange={(e) => setQ(e.target.value)} />
        {filtros.map(([nombre, valor, set, ops]) => (
          <Select key={nombre} aria-label={nombre} value={valor} onChange={(e) => set(e.target.value)} className="max-w-52">
            <option value="">{nombre}: todos</option>
            {ops.map((o) => <option key={o} value={o}>{o}</option>)}
          </Select>
        ))}
        <Select aria-label="Qué ver" value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)}>
          <option value="todos">Todos ({filas.length})</option>
          <option value="mandar">Por mandar a autorizar ({filas.filter((f) => f.porMandar).length})</option>
          <option value="autorizado">Con precio autorizado</option>
          <option value="sin">Sin precio autorizado</option>
        </Select>
        <span className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" disabled={!visibles.length} onClick={() => exportXlsx(`precios-simple-${stamp()}.xlsx`, visibles.map((f) => ({ Material: f.material, Descripción: f.texto, Sector: f.sector, Grupo: f.grupo, Condición: f.condicion, 'Precio autorizado': f.autorizado ?? '', Estatus: f.estatus.txt })), 'Precios')}><Download className="size-4" /> Exportar</Button>
          <Button size="sm" disabled={ocupado || !sel.size} onClick={onEnviar}><Send className="size-4" /> Enviar a autorizar ({sel.size})</Button>
        </span>
      </div>
      {!visibles.length ? <p className="py-6 text-center text-sm text-text-muted">Ningún renglón coincide con los filtros.</p> : (
        <Table wrapperClassName="max-h-[70vh] rounded-lg border border-border">
          <TableHeader className="sticky top-0 z-20 bg-bg-elevated shadow-[0_1px_0_var(--border)]"><TableRow>
            <TableHead className="w-8"><input type="checkbox" aria-label="Seleccionar lo que falta mandar" checked={todas} disabled={!enviables.length} onChange={() => marcar(enviables.map((f) => f.k), !todas)} /></TableHead>
            <TableHead>Material</TableHead><TableHead>Descripción</TableHead><TableHead>Sector</TableHead><TableHead>Grupo</TableHead><TableHead>Condición</TableHead>
            <TableHead className="text-right">Precio autorizado</TableHead><TableHead>Estatus</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {visibles.slice(0, MAX).map((f) => (
              <TableRow key={f.k}>
                <TableCell><input type="checkbox" aria-label={`Seleccionar ${f.material}`} checked={sel.has(f.k)} disabled={!f.seleccionable} onChange={(e) => marcar([f.k], e.target.checked)} /></TableCell>
                <TableCell className="font-mono text-xs">{f.material}</TableCell>
                <TableCell className="max-w-72 truncate text-xs" title={f.texto}>{f.texto}</TableCell>
                <TableCell className="text-xs">{f.sector}</TableCell>
                <TableCell className="text-xs">{f.grupo}</TableCell>
                <TableCell className="text-xs">{f.condicion}</TableCell>
                <TableCell className="text-right tabular-nums">{f.autorizado != null ? formatCurrency(f.autorizado) : '—'}</TableCell>
                <TableCell><span title={f.nota || f.estatus.ayuda}><StatePill label={f.estatus.txt} cls={f.estatus.cls} /></span>{f.nota && <div className="max-w-56 truncate text-[11px] text-text-faint" title={f.nota}>{f.nota}</div>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {visibles.length > MAX && <p className="mt-2 text-xs text-text-faint">Mostrando {MAX} de {visibles.length}; filtra para ver el resto.</p>}
    </Card>
  );
}
